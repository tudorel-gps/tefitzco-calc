// Plot lines: turning "plot ..." into numbers ready to draw.
//
//   plot V_C(t) for t = 0 s to 2.5 s           a function over a range (lines)
//   plot V_C(t), V_in for t = 0 to 2.5 s       several curves on one axis
//   plot meas.V vs meas.I                      data against data (points)
//   plot meas.V vs meas.I with fit             plus a least-squares line
//   plot V_C(t), meas.V vs meas.t for t = 0 s to 2.5 s
//                                              a curve and measured points
//
// A series written as "y vs x" uses its own x; the others use the "for"
// variable, or, without "for", the x of the last "vs". A series that is just
// a name or a table column (meas.V) is data and is drawn as points; any other
// formula is drawn as a line. Everything plotted on one axis must be the same
// kind of quantity.

import type { MathNode } from 'mathjs';
import { math, type Scalar, type Value, isUnit, isVector, dimsOf, findDimension } from './units';
import { CalcError, evaluateParsed, parseExpression, described, type EvalContext } from './evaluate';
import { axisUnit, niceTicks, tickLabels, unitLabel } from './axis';
import { fitLine, fitLineNumbers, formatUncertain } from './fit';
import { formatNumber, formatValue, type FormatSettings } from './format';

/** Points along a "for" range. */
export const SAMPLES = 201;
export const MAX_SERIES = 8;

export interface PlotAxis {
  /** What the axis shows, as typed ("t", "meas.I"), or a kind of quantity ("voltage"). */
  label: string;
  /** "[ms]", "[10⁶ m/s]" or ''. */
  unitLabel: string;
  /** math.js unit of the axis numbers ('' for plain numbers). */
  unit: string;
  /** Power of ten taken out of the axis numbers. */
  exponent: number;
  min: number;
  max: number;
  ticks: number[];
  tickLabels: string[];
}

export interface PlotSeries {
  /** As typed, e.g. "V_C(t)". */
  label: string;
  /** Axis numbers; NaN where the formula has no value (a gap). */
  x: number[];
  y: number[];
  style: 'line' | 'points';
}

export interface PlotFit {
  /** Index of the series that was fitted. */
  series: number;
  /** Ends of the fitted line, in axis numbers. */
  x: [number, number];
  y: [number, number];
  /** Text: "(4.703 ± 0.052) kΩ". */
  slope: string;
  intercept: string;
  r2: string;
  n: number;
}

export interface PlotResult {
  x: PlotAxis;
  y: PlotAxis;
  series: PlotSeries[];
  fits: PlotFit[];
}

export interface PlotSpec {
  series: { y: string; x?: string }[];
  forVar?: { name: string; from: string; to: string };
  fit: boolean;
}

// ---- reading the line -------------------------------------------------------

/** Split at top-level occurrences of `sep` (a regex source), outside brackets. */
function splitTop(text: string, sep: RegExp): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (depth === 0) {
      sep.lastIndex = i;
      const m = sep.exec(text);
      if (m && m.index === i) {
        out.push(text.slice(start, i).trim());
        start = i + m[0].length;
        i = start - 1;
      }
    }
  }
  out.push(text.slice(start).trim());
  return out;
}

const NAME = '[A-Za-z_\\u00B5\\u0370-\\u03FF][A-Za-z0-9_\\u00B5\\u0370-\\u03FF]*';
const FOR = new RegExp(`\\s+for\\s+(${NAME})\\s*(?:=|\\s+from\\s+)\\s*(.+?)\\s+to\\s+(.+)$`);
const WITH_FIT = /\s+with\s+(?:a\s+)?(?:linear\s+|straight[- ]line\s+)?fit\s*$/i;

/** Read the text after "plot". Throws CalcError if it can't be read. */
export function parsePlotSpec(text: string): PlotSpec {
  let rest = text.trim();
  if (!rest) throw new CalcError('Say what to plot, like: plot sin(x) for x = 0 to 6.');
  const fit = WITH_FIT.test(rest);
  rest = rest.replace(WITH_FIT, '');
  let forVar: PlotSpec['forVar'];
  const m = FOR.exec(` ${rest}`);
  if (m) {
    forVar = { name: m[1].replace(/µ/g, 'μ'), from: m[2].trim(), to: m[3].trim() };
    rest = ` ${rest}`.slice(0, m.index).trim();
  } else if (/\sfor\s/.test(` ${rest} `)) {
    throw new CalcError('Write the range as "for x = start to end", like: plot x^2 for x = 0 to 5.');
  }
  const parts = splitTop(rest, /\s*,\s*/y);
  if (parts.some((p) => !p)) throw new CalcError('A curve is missing between two commas.');
  if (parts.length > MAX_SERIES) throw new CalcError(`At most ${MAX_SERIES} curves fit on one plot.`);
  const series = parts.map((p) => {
    const vs = splitTop(p, /\s+vs\.?\s+/y);
    if (vs.length > 2) throw new CalcError(`Use "vs" once per curve: ${p}`);
    return vs.length === 2 ? { y: vs[0], x: vs[1] } : { y: vs[0] };
  });
  if (!forVar) {
    const lastX = [...series].reverse().find((s) => s.x)?.x;
    if (!lastX) {
      throw new CalcError('Say what to plot against: "plot y vs x" for data, or "plot f(x) for x = 0 to 10" for a formula.');
    }
    for (const s of series) s.x ??= lastX;
  }
  return { series, forVar, fit };
}

// ---- evaluating -------------------------------------------------------------

function isData(tree: MathNode): boolean {
  const t = tree.type === 'ParenthesisNode' ? (tree as unknown as { content: MathNode }).content : tree;
  if (t.type === 'SymbolNode') return true;
  return t.type === 'AccessorNode' && !!(t as unknown as { index: { dotNotation?: boolean } }).index.dotNotation;
}

function scalarAt(text: string, what: string, ctx: EvalContext): Scalar {
  const v = evaluateParsed(parseExpression(text, false), ctx).value;
  if (isVector(v)) throw new CalcError(`The ${what} of the range must be one value, but it is ${described(v)}.`);
  return v;
}

/** SAMPLES evenly spaced values from `from` to `to`, in the start's unit. */
function samples(from: Scalar, to: Scalar, name: string): Scalar[] {
  // "for t = 0 to 5 s": a bare 0 takes the unit of the end.
  if (!isUnit(from) && from === 0 && isUnit(to)) from = math.unit(0, to.formatUnits());
  if (isUnit(from) !== isUnit(to) || (isUnit(from) && isUnit(to) && !from.equalBase(to))) {
    throw new CalcError(`The range for ${name} starts with ${described(from)} but ends with ${described(to)}; they must be the same kind of quantity.`);
  }
  const unit = isUnit(from) ? from.formatUnits() : '';
  const a = isUnit(from) ? from.toNumber(unit) : from;
  const b = isUnit(to) ? to.toNumber(unit) : (to as number);
  if (a === b) throw new CalcError(`The range for ${name} starts and ends at the same value.`);
  return Array.from({ length: SAMPLES }, (_, i) => {
    const x = a + ((b - a) * i) / (SAMPLES - 1);
    return unit ? math.unit(x, unit) : x;
  });
}

function asColumn(v: Value, n: number, label: string): Scalar[] {
  if (!isVector(v)) return Array(n).fill(v);
  if (v.length !== n) throw new CalcError(`${label} has ${v.length} values but its x has ${n}.`);
  return v;
}

/** y values of a formula along the "for" variable; failures at single points become gaps. */
function sweep(text: string, name: string, xs: Scalar[], ctx: EvalContext): (Scalar | undefined)[] {
  const p = parseExpression(text, false);
  const at = (x: Value) => evaluateParsed(p, { ...ctx, scope: new Map(ctx.scope).set(name, x) }).value;
  try {
    return asColumn(at(xs), xs.length, text);
  } catch (whole) {
    // e.g. 1/x at x = 0, or sqrt(x) for x < 0: leave a gap there.
    let firstError: unknown;
    const ys = xs.map((x) => {
      try {
        const v = at(x);
        if (isVector(v)) throw new CalcError(`${text} gives a vector at each point; plot one value per point.`);
        return v;
      } catch (e) {
        firstError ??= e;
        return undefined;
      }
    });
    if (ys.every((y) => y === undefined)) throw firstError ?? whole;
    return ys;
  }
}

function axisFrom(values: Scalar[], label: string, what: string, exactRange?: [Scalar, Scalar]) {
  const au = axisUnit(values, what);
  const nums = values.map(au.toAxis).filter(Number.isFinite);
  let lo = Math.min(...nums);
  let hi = Math.max(...nums);
  if (exactRange) [lo, hi] = exactRange.map(au.toAxis).sort((p, q) => p - q);
  const t = niceTicks(lo, hi, 6, !!exactRange);
  const axis: PlotAxis = {
    label,
    unitLabel: unitLabel(au),
    unit: au.unit,
    exponent: au.exponent,
    min: t.min,
    max: t.max,
    ticks: t.ticks,
    tickLabels: tickLabels(t.ticks, t.step),
  };
  return { axis, toAxis: au.toAxis };
}

/** Evaluate a plot line. */
export function evaluatePlot(spec: PlotSpec, ctx: EvalContext, settings: FormatSettings): PlotResult {
  let forXs: Scalar[] | undefined;
  let range: [Scalar, Scalar] | undefined;
  if (spec.forVar) {
    const from = scalarAt(spec.forVar.from, 'start', ctx);
    const to = scalarAt(spec.forVar.to, 'end', ctx);
    forXs = samples(from, to, spec.forVar.name);
    range = [forXs[0], forXs[forXs.length - 1]];
  }

  const raw = spec.series.map((s) => {
    const p = parseExpression(s.y, false);
    if (s.x !== undefined) {
      const xv = evaluateParsed(parseExpression(s.x, false), ctx).value;
      if (!isVector(xv)) throw new CalcError(`To plot against ${s.x} it must be a list of values (a vector or a table column), but it is ${described(xv)}.`);
      const ys = asColumn(evaluateParsed(p, ctx).value, xv.length, s.y);
      return { label: s.y, xs: xv as Scalar[], ys: ys as (Scalar | undefined)[], style: isData(p.tree) ? 'points' as const : 'line' as const, xText: s.x };
    }
    const xs = forXs!;
    return { label: s.y, xs, ys: sweep(s.y, spec.forVar!.name, xs, ctx), style: 'line' as const, xText: spec.forVar!.name };
  });

  const allX = raw.flatMap((r) => r.xs);
  const allY = raw.flatMap((r) => r.ys.filter((y): y is Scalar => y !== undefined));
  const xLabel = spec.forVar?.name ?? raw[0].xText;
  // Only stretch the x axis to the "for" range when no data series goes beyond it.
  const x = axisFrom(allX, xLabel, 'x axis', raw.every((r) => r.xText === spec.forVar?.name) ? range : undefined);
  const yKind = findDimension(dimsOf(allY[0] ?? 0));
  const labels = [...new Set(raw.map((r) => r.label))];
  const yLabel = labels.length === 1 ? labels[0] : yKind ? yKind.name : '';
  const y = axisFrom(allY, yLabel, 'y axis');

  const series: PlotSeries[] = raw.map((r) => {
    const pts = r.xs.map((xv, i) => {
      const yv = r.ys[i];
      return [x.toAxis(xv), yv === undefined ? NaN : y.toAxis(yv)] as [number, number];
    });
    if (r.style === 'line') pts.sort((a, b) => a[0] - b[0]);
    return { label: r.label, x: pts.map((q) => q[0]), y: pts.map((q) => q[1]), style: r.style };
  });

  const fits: PlotFit[] = [];
  if (spec.fit) {
    const targets = series.some((s) => s.style === 'points') ? series.flatMap((s, i) => (s.style === 'points' ? [i] : [])) : series.map((_, i) => i);
    for (const i of targets) {
      const r = raw[i];
      const pairs = r.xs.map((xv, k) => [xv, r.ys[k]] as const).filter((q): q is readonly [Scalar, Scalar] => q[1] !== undefined);
      let f;
      try {
        f = fitLine(pairs.map((q) => q[0]), pairs.map((q) => q[1]));
      } catch (e) {
        if (e instanceof CalcError) throw new CalcError(`Can't fit ${r.label}: ${e.message}`);
        throw e;
      }
      const s = series[i];
      const ok = s.x.map((_, k) => Number.isFinite(s.x[k]) && Number.isFinite(s.y[k]));
      const ax = s.x.filter((_, k) => ok[k]);
      const line = fitLineNumbers(ax, s.y.filter((_, k) => ok[k]));
      const x0 = Math.min(...ax);
      const x1 = Math.max(...ax);
      fits.push({
        series: i,
        x: [x0, x1],
        y: [line.slope * x0 + line.intercept, line.slope * x1 + line.intercept],
        slope: formatUncertain(f.slope, f.slopeU, settings),
        intercept: formatUncertain(f.intercept, f.interceptU, settings),
        r2: f.r2.toFixed(f.r2 > 0.999 ? 5 : 4),
        n: f.n,
      });
    }
  }
  return { x: x.axis, y: y.axis, series, fits };
}

/** A number on an axis as display text in the axis unit ("1.25 ms"), for the cursor readout. */
export function axisValueText(axis: Pick<PlotAxis, 'unit' | 'exponent'>, n: number, settings: FormatSettings): string {
  const x = n * 10 ** axis.exponent;
  if (!Number.isFinite(x)) return '—';
  // In the axis unit, so the readout matches the tick labels.
  return axis.unit ? formatValue(math.unit(x, axis.unit), settings, { target: axis.unit }) : formatNumber(x, settings);
}

