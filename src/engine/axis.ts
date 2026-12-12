// Plot axes: "nice" tick positions, and the unit an axis is labelled in.
//
// An axis gets one unit for all its ticks, with an SI prefix chosen from the
// largest value, so a time axis from 0 to 2.5 ms reads 0, 0.5, ... 2.5 with
// the label "t [ms]". Units that take no prefix (m/s, m²) or plain numbers
// that are very large or small get a common power of ten in the label
// instead: "v [10⁶ m/s]".

import { type Scalar, isUnit, dimsOf, sameDims, describeKind, prettyUnitText, superscript } from './units';
import { commonUnit } from './format';
import { CalcError } from './evaluate';

export interface Ticks {
  /** Tick positions, ascending. */
  ticks: number[];
  /** Distance between ticks. */
  step: number;
  /** Axis ends (the outer ticks, unless the range was kept exact). */
  min: number;
  max: number;
}

/** 1, 2 or 5 times a power of ten, the smallest such step not below `raw`. */
export function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  const m = f <= 1 + 1e-9 ? 1 : f <= 2 + 1e-9 ? 2 : f <= 5 + 1e-9 ? 5 : 10;
  return m * p;
}

/** Round away tiny floating-point errors (0.30000000000000004 -> 0.3). */
function clean(x: number, step: number): number {
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 2);
  const r = Number(x.toFixed(Math.min(20, decimals)));
  return Object.is(r, -0) ? 0 : r;
}

/**
 * Tick positions covering [min, max], about `target` of them (never more
 * than target + 3). With `exact`, the axis ends stay at min and max and only
 * the ticks inside are returned; otherwise the ends move out to a tick.
 */
export function niceTicks(min: number, max: number, target = 6, exact = false): Ticks {
  if (!Number.isFinite(min) || !Number.isFinite(max)) throw new Error('niceTicks needs finite numbers');
  if (min > max) [min, max] = [max, min];
  if (min === max) {
    // A flat line: give it some room around the value.
    const pad = min === 0 ? 1 : Math.abs(min) * 0.1;
    min -= pad;
    max += pad;
    exact = false;
  }
  let step = niceStep((max - min) / Math.max(1, target));
  let lo = Math.floor(min / step + 1e-9) * step;
  let hi = Math.ceil(max / step - 1e-9) * step;
  while ((hi - lo) / step > target + 3) {
    step = niceStep(step * 1.01);
    lo = Math.floor(min / step + 1e-9) * step;
    hi = Math.ceil(max / step - 1e-9) * step;
  }
  const first = exact ? Math.ceil(min / step - 1e-9) * step : lo;
  const last = exact ? Math.floor(max / step + 1e-9) * step : hi;
  const ticks: number[] = [];
  const count = Math.round((last - first) / step);
  for (let i = 0; i <= count; i++) ticks.push(clean(first + i * step, step));
  return exact ? { ticks, step, min, max } : { ticks, step, min: clean(lo, step), max: clean(hi, step) };
}

/** Text for each tick: just enough decimals for the step, and a real minus sign. */
export function tickLabels(ticks: number[], step: number): string[] {
  const decimals = Math.max(0, Math.min(15, -Math.floor(Math.log10(step) + 1e-9)));
  return ticks.map((t) => {
    const s = (Math.abs(t) < step * 1e-6 ? 0 : t).toFixed(decimals);
    return s.replace('-', '−');
  });
}

export interface AxisUnit {
  /** math.js unit text the numbers are in ('' for plain numbers). */
  unit: string;
  /** The same unit, pretty ("ms", "kΩ", "m/s²"); '' for plain numbers. */
  pretty: string;
  /** Power of ten taken out of every number (0 for none). */
  exponent: number;
  /** A value as a number on this axis (in `unit`, divided by 10^exponent). */
  toAxis: (v: Scalar) => number;
}

/**
 * Pick the unit for an axis showing these values, or throw a plain-language
 * error if they are not all the same kind of quantity.
 */
export function axisUnit(values: Scalar[], what: string): AxisUnit {
  const finite = values.filter((v) => Number.isFinite(isUnit(v) ? v.value : v));
  const first = finite[0] ?? values[0];
  if (first === undefined) throw new Error('axisUnit needs at least one value');
  for (const v of finite) {
    if (!sameDims(dimsOf(v), dimsOf(first))) {
      throw new CalcError(
        `Can't put ${describeKind(first)} and ${describeKind(v)} on the same ${what}: they are different kinds of quantity.`,
      );
    }
  }
  // Axes always use SI prefixes, whatever the notation setting.
  const unit = isUnit(first) ? commonUnit(finite.length ? finite : [first], { sigFigs: 3, notation: 'auto' }) ?? '' : '';
  const raw = (v: Scalar): number => (isUnit(v) ? (unit ? v.toNumber(unit) : v.toSI().toNumber()) : v);
  const largest = Math.max(0, ...finite.map((v) => Math.abs(raw(v))));
  let exponent = 0;
  if (largest > 0 && (largest >= 1e4 || largest < 1e-2)) exponent = Math.floor(Math.log10(largest) / 3) * 3;
  if (largest > 0 && largest < 1e-2 && exponent === 0) exponent = -3;
  return {
    unit,
    pretty: unit ? prettyUnitText(unit) : '',
    exponent,
    toAxis: (v) => raw(v) / 10 ** exponent,
  };
}

/** The bracket part of an axis label: "[ms]", "[10⁶ m/s]", "[10⁻³]", or ''. */
export function unitLabel(a: { pretty: string; exponent: number }): string {
  const pow = a.exponent ? `10${superscript(a.exponent)}` : '';
  const inside = [pow, a.pretty].filter(Boolean).join(' ');
  return inside ? `[${inside}]` : '';
}
