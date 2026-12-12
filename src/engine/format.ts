// Turning values into text: significant figures, notation, and picking a
// sensible unit to show a result in.

import type { Complex, Unit } from 'mathjs';
import { math } from './units';
import { isComplexScalar, siParts } from './complex';
import {
  type Scalar,
  type Value,
  isUnit,
  isVector,
  isMatrix,
  isDimensionless,
  dimsOf,
  findDimension,
  sameDims,
  siUnitText,
  prettyAtom,
  prettyUnitText,
  superscript,
} from './units';

export type Notation = 'auto' | 'engineering' | 'scientific';
/** How complex results are written: 3 + 4j (rectangular) or 5∠53.13° (polar). */
export type ComplexForm = 'rect' | 'polar';

export interface FormatSettings {
  /** Significant figures shown (1–15). */
  sigFigs: number;
  /**
   * auto: SI prefixes (4.7 kΩ, 1.064 mA), plain decimals for ordinary sizes.
   * engineering: unprefixed unit, exponent a multiple of 3 (1.064×10⁻³ A).
   * scientific: unprefixed unit, one digit before the point (1.064×10⁻³ A).
   */
  notation: Notation;
  /** Complex results: rectangular (default) or polar. */
  complex?: ComplexForm;
}

export const DEFAULT_SETTINGS: FormatSettings = { sigFigs: 4, notation: 'auto', complex: 'rect' };

const PREFIXES: Record<number, string> = {
  [-15]: 'f', [-12]: 'p', [-9]: 'n', [-6]: 'u', [-3]: 'm', 0: '', 3: 'k', 6: 'M', 9: 'G', 12: 'T',
};

// Units we re-express with our own choice of prefix. Anything else that a
// result already carries on its own (h, min, °C, psi, L, cm²...) is kept.
const SI_NAMES = new Set(['m', 'g', 's', 'A', 'K', 'cd', 'mol', 'Hz', 'N', 'Pa', 'J', 'W', 'C', 'V', 'ohm', 'S', 'F', 'H', 'Wb', 'T', 'rad']);

function clampSig(sig: number): number {
  return Math.min(15, Math.max(1, Math.round(sig)));
}

function exponentOf(x: number): number {
  return Math.floor(Math.log10(Math.abs(x)));
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

function mantissaText(x: number, sig: number, exp: number): string {
  const m = x / 10 ** exp;
  const digitsBeforePoint = exponentOf(m) + 1;
  const decimals = Math.max(0, sig - digitsBeforePoint);
  return trimZeros(m.toFixed(Math.min(20, decimals)));
}

function withExponent(mantissa: string, exp: number): string {
  return exp === 0 ? mantissa : `${mantissa}×10${superscript(exp)}`;
}

/** Mantissa text and power of ten for a number (exponent 0 means none). */
export function numberParts(x: number, settings: FormatSettings = DEFAULT_SETTINGS): { mantissa: string; exponent: number } {
  if (!Number.isFinite(x)) return { mantissa: String(x), exponent: 0 };
  if (x === 0) return { mantissa: '0', exponent: 0 };
  const sig = clampSig(settings.sigFigs);
  const r = Number(x.toPrecision(sig));
  const e = exponentOf(r);
  let n: number;
  switch (settings.notation) {
    case 'engineering':
      n = Math.floor(e / 3) * 3;
      break;
    case 'scientific':
      n = e;
      break;
    default:
      n = e >= -3 && e < 6 ? 0 : e;
  }
  return { mantissa: mantissaText(r, sig, n), exponent: n };
}

/** Format a plain number with the given significant figures and notation. */
export function formatNumber(x: number, settings: FormatSettings = DEFAULT_SETTINGS): string {
  const { mantissa, exponent } = numberParts(x, settings);
  return withExponent(mantissa, exponent);
}

export interface FormatOptions {
  /** Unit text the user asked for with "to". Shown exactly. */
  target?: string;
  /** Show the value in the units it was typed in (a plain literal like 4.7 kΩ). */
  asEntered?: boolean;
  /** "to polar" / "to rect" on the line: overrides the setting. */
  form?: ComplexForm;
}

function join(num: string, unit: string): string {
  if (!unit) return num;
  return unit === '°' ? num + unit : `${num} ${unit}`;
}

function ownUnitText(u: Unit): string {
  const parts = u.units.map((a) => {
    const atom = prettyAtom((a.prefix as unknown as { name: string }).name, a.unit.name);
    return { atom, power: a.power };
  });
  const pos = parts.filter((p) => p.power > 0).map((p) => p.atom + (p.power === 1 ? '' : superscript(p.power)));
  const neg = parts.filter((p) => p.power < 0).map((p) => p.atom + (p.power === -1 ? '' : superscript(-p.power)));
  const top = pos.length ? pos.join('·') : '1';
  if (!neg.length) return top;
  return `${top}/${neg.length > 1 ? `(${neg.join('·')})` : neg[0]}`;
}

function siValue(u: Unit): number {
  return u.toSI().toNumber();
}

interface Choice {
  x: number;
  /** Pretty unit text ("kΩ", "m/s²"), '' for a plain number. */
  unit: string;
  /** The same unit as math.js text ("kohm"), when it has one. */
  mathUnit?: string;
}

/** Decide which number and unit to show a scalar in. */
function choose(v: Scalar, settings: FormatSettings, opts: FormatOptions): Choice {
  if (!isUnit(v)) return { x: v as number, unit: '' };
  if (opts.target) return { x: v.toNumber(opts.target), unit: prettyUnitText(opts.target), mathUnit: opts.target };
  if (isDimensionless(v)) return { x: siValue(v), unit: '' };

  if (opts.asEntered && settings.notation === 'auto') {
    // Keep "4.7 kΩ" as typed, unless it would need an exponent (1e-12 F -> 1 pF).
    const x = v.toNumber();
    if (numberParts(x, settings).exponent === 0) return { x, unit: ownUnitText(v), mathUnit: v.formatUnits() };
  }

  // A single unit the result already carries, which isn't one we re-prefix:
  // keep it (2 h + 30 min = 2.5 h, 20 °C + 5 °C = 25 °C, 5 cm² · 2 = 10 cm²).
  if (v.units.length === 1) {
    const a = v.units[0];
    if (!SI_NAMES.has(a.unit.name) || a.power !== 1) return { x: v.toNumber(), unit: ownUnitText(v), mathUnit: v.formatUnits() };
  }

  const dim = findDimension(dimsOf(v));
  if (!dim) return powerOfNamed(v, settings) ?? perSecond(v, settings) ?? { x: siValue(v), unit: siUnitText(dimsOf(v)) };

  if (dim.prefixable && settings.notation === 'auto') {
    const base = dim.prefixUnit ?? dim.unit;
    const x = v.toNumber(base);
    if (x === 0) return { x: 0, unit: prettyUnitText(dim.unit), mathUnit: dim.unit };
    const sig = clampSig(settings.sigFigs);
    const e = exponentOf(Number(x.toPrecision(sig)));
    const wanted = Math.floor(e / 3) * 3;
    // Past the prefix range (q = 1.602×10⁻¹⁹ C, not 1.602×10⁻⁴ fC) show the
    // plain unit with a power of ten instead.
    if (wanted < -15 || (wanted > 12 && dim.maxPrefix === undefined)) {
      return { x: v.toNumber(dim.unit), unit: prettyUnitText(dim.unit), mathUnit: dim.unit };
    }
    const p = Math.min(dim.maxPrefix ?? 12, wanted);
    return { x: x / 10 ** p, unit: prettyUnitText(PREFIXES[p] + base), mathUnit: PREFIXES[p] + base };
  }

  return { x: v.toNumber(dim.unit), unit: prettyUnitText(dim.unit), mathUnit: dim.unit };
}

/**
 * A named quantity per second (V/s for a slew rate, A/s for di/dt), with the
 * prefix on the quantity: 10 kV/s, not 10000 kg·m²/(s⁴·A).
 */
function perSecond(v: Unit, settings: FormatSettings): Choice | undefined {
  const dims = dimsOf(v);
  const dim = findDimension(dims.map((x, i) => (i === 2 ? x + 1 : x)));
  if (!dim || !/^[A-Za-zΩ]+$/.test(dim.unit) || dim.name === 'time') return undefined;
  const base = `${dim.prefixUnit ?? dim.unit}/s`;
  const x = v.toNumber(base);
  if (!dim.prefixable || settings.notation !== 'auto' || x === 0) return { x: v.toNumber(`${dim.unit}/s`), unit: prettyUnitText(`${dim.unit}/s`), mathUnit: `${dim.unit}/s` };
  const wanted = Math.max(-15, Math.min(dim.maxPrefix ?? 12, Math.floor(exponentOf(Number(Math.abs(x).toPrecision(clampSig(settings.sigFigs)))) / 3) * 3));
  const unit = `${PREFIXES[wanted]}${dim.prefixUnit ?? dim.unit}/s`;
  return { x: x / 10 ** wanted, unit: prettyUnitText(unit), mathUnit: unit };
}

/**
 * A square or cube of a named quantity (S², V², A³, as a determinant gives):
 * written as such, not in SI base units (s⁶·A⁴/(kg²·m⁴)).
 */
function powerOfNamed(v: Unit, settings: FormatSettings): Choice | undefined {
  const dims = dimsOf(v);
  for (const p of [2, 3]) {
    const dim = findDimension(dims.map((x) => x / p));
    // Only for a unit with a plain name (S², V²): m⁴ stays m⁴, not (m²)².
    if (!dim || dims.every((x) => x === 0) || !/^[A-Za-zΩ]+$/.test(dim.unit)) continue;
    const base = dim.prefixUnit ?? dim.unit;
    const plain = `${dim.unit}^${p}`;
    if (!dim.prefixable || settings.notation !== 'auto') return { x: v.toNumber(plain), unit: prettyUnitText(plain), mathUnit: plain };
    const x = v.toNumber(`${base}^${p}`);
    if (x === 0) return { x: 0, unit: prettyUnitText(plain), mathUnit: plain };
    const root = Math.abs(x) ** (1 / p);
    const wanted = Math.max(-15, Math.min(dim.maxPrefix ?? 12, Math.floor(exponentOf(Number(root.toPrecision(clampSig(settings.sigFigs)))) / 3) * 3));
    const unit = `${PREFIXES[wanted]}${base}^${p}`;
    return { x: x / 10 ** (wanted * p), unit: prettyUnitText(unit), mathUnit: unit };
  }
  return undefined;
}

/** Longest vector shown in full; longer ones are shortened with "…". */
export const MAX_SHOWN = 12;

function shownItems<T>(items: T[]): (T | undefined)[] {
  if (items.length <= MAX_SHOWN) return items;
  return [...items.slice(0, MAX_SHOWN - 2), undefined, items[items.length - 1]];
}

/**
 * One unit to show every element of a vector in (math.js text), chosen from
 * its largest element: [0, 1, 2] ms rather than [0 s, 1 ms, 2 ms].
 */
export function commonUnit(items: Scalar[], settings: FormatSettings = DEFAULT_SETTINGS): string | undefined {
  if (!items.length || !items.every(isUnit) || items.some(isComplexScalar)) return undefined;
  const dims = dimsOf(items[0]);
  if (!items.every((s) => sameDims(dimsOf(s), dims))) return undefined;
  const largest = items.reduce((a, b) => (Math.abs((b as Unit).toSI().toNumber()) > Math.abs((a as Unit).toSI().toNumber()) ? b : a));
  return choose(largest, settings, {}).mathUnit;
}

export interface Column {
  /** Pretty unit shared by every cell, '' if none (plain numbers or mixed kinds). */
  unit: string;
  /** Numbers in that unit (only when there is a shared unit). */
  values: number[];
  /** Display text per cell: just the number if there is a shared unit. */
  cells: string[];
}

/** Format a list of values for a vector or table column, with one shared unit if possible. */
export function formatColumn(items: Scalar[], settings: FormatSettings = DEFAULT_SETTINGS, target?: string): Column {
  const unit = target ?? commonUnit(items, settings);
  if (!unit) return { unit: '', values: [], cells: items.map((s) => formatValue(s, settings)) };
  const values = items.map((s) => choose(s, settings, { target: unit }).x);
  return { unit: prettyUnitText(unit), values, cells: values.map((x) => formatNumber(x, settings)) };
}

// ---- complex values ----------------------------------------------------------

interface ComplexChoice {
  re: number;
  im: number;
  /** Pretty unit text, '' for a plain complex number. */
  unit: string;
}

/** The parts of a complex value in the unit to show it in, chosen from its magnitude. */
function chooseComplex(v: Scalar, settings: FormatSettings, opts: FormatOptions): ComplexChoice {
  if (!isUnit(v)) return { ...siParts(v), unit: '' };
  const inUnit = (unit: string) => {
    const z = v.to(unit).toNumeric() as unknown as Complex | number;
    return typeof z === 'number' ? { re: z, im: 0 } : { re: z.re, im: z.im };
  };
  if (opts.target) return { ...inUnit(opts.target), unit: prettyUnitText(opts.target) };
  const c = choose(math.abs(v as unknown as number) as unknown as Unit, settings, {});
  if (c.mathUnit) return { ...inUnit(c.mathUnit), unit: c.unit };
  return { ...siParts(v), unit: c.unit };
}

function complexForm(settings: FormatSettings, opts: FormatOptions): ComplexForm {
  return opts.form ?? settings.complex ?? 'rect';
}

/** Angles of phasors are shown in degrees, with no power of ten. */
function angleSettings(settings: FormatSettings): FormatSettings {
  return { ...settings, notation: 'auto' };
}

function polarParts(c: ComplexChoice): { mag: number; deg: number } {
  return { mag: Math.hypot(c.re, c.im), deg: (Math.atan2(c.im, c.re) * 180) / Math.PI };
}

function complexText(v: Scalar, settings: FormatSettings, opts: FormatOptions): string {
  const c = chooseComplex(v, settings, opts);
  if (complexForm(settings, opts) === 'polar') {
    const { mag, deg } = polarParts(c);
    return join(`${formatNumber(mag, settings)}∠${formatNumber(deg, angleSettings(settings))}°`, c.unit);
  }
  const im = `${formatNumber(Math.abs(c.im), settings)}j`;
  if (c.re === 0) return join(c.im < 0 ? `-${im}` : im, c.unit);
  const body = `${formatNumber(c.re, settings)} ${c.im < 0 ? '-' : '+'} ${im}`;
  return c.unit ? `(${body}) ${c.unit}` : body;
}

function complexTex(v: Scalar, settings: FormatSettings, opts: FormatOptions): string {
  const c = chooseComplex(v, settings, opts);
  const unit = c.unit ? (c.unit === '°' ? '^{\\circ}' : `\\,${unitTex(c.unit)}`) : '';
  if (complexForm(settings, opts) === 'polar') {
    const { mag, deg } = polarParts(c);
    // Braces keep a minus sign in "∠−45°" a sign, not a subtraction.
    return `${numberTex(mag, settings)}\\angle {${numberTex(deg, angleSettings(settings))}}^{\\circ}${unit}`;
  }
  const im = `${numberTex(Math.abs(c.im), settings)}\\mathrm{j}`;
  if (c.re === 0) return `${c.im < 0 ? '-' : ''}${im}${unit}`;
  const body = `${numberTex(c.re, settings)} ${c.im < 0 ? '-' : '+'} ${im}`;
  return c.unit ? `\\left(${body}\\right)${unit}` : body;
}

/** Largest matrix shown in full; bigger ones show their first rows and columns and "…". */
export const MAX_MATRIX = 8;

/** The cells of a matrix as text (or LaTeX), with one shared unit if every entry has the same kind. */
function matrixCells(m: Scalar[][], settings: FormatSettings, opts: FormatOptions, tex = false): { rows: string[][]; unit: string } {
  const all = m.flat();
  const unit = opts.target ?? commonUnit(all, settings);
  const cell = (s: Scalar) => {
    if (unit) {
      const x = choose(s, settings, { target: unit }).x;
      return tex ? numberTex(x, settings) : formatNumber(x, settings);
    }
    return tex ? valueTex(s, settings, opts) : formatValue(s, settings, opts);
  };
  const cut = <T,>(xs: T[]) => (xs.length > MAX_MATRIX ? [...xs.slice(0, MAX_MATRIX - 1), undefined] : xs);
  const dots = tex ? '\\ldots' : '…';
  const rows = cut(m).map((r) => (r === undefined ? cut(m[0]).map(() => (tex ? '\\vdots' : '⋮')) : cut(r).map((s) => (s === undefined ? dots : cell(s)))));
  return { rows, unit: unit ? prettyUnitText(unit) : '' };
}

/** Format any value (number, quantity or vector) as display text. */
export function formatValue(v: Value, settings: FormatSettings = DEFAULT_SETTINGS, opts: FormatOptions = {}): string {
  if (isMatrix(v)) {
    const m = matrixCells(v, settings, opts);
    return join(`[${m.rows.map((r) => r.join(', ')).join('; ')}]`, m.unit);
  }
  if (isVector(v) && v.some(isComplexScalar)) {
    return `[${shownItems(v).map((s) => (s === undefined ? '…' : formatValue(s, settings, opts))).join(', ')}]`;
  }
  if (!isVector(v) && isComplexScalar(v)) return complexText(v, settings, opts);
  if (isVector(v)) {
    const col = formatColumn(v, settings, opts.target);
    const items = shownItems(col.cells).map((c) => c ?? '…');
    return join(`[${items.join(', ')}]`, col.unit);
  }
  const c = choose(v, settings, opts);
  return join(formatNumber(c.x, settings), c.unit);
}

// ---- LaTeX ----------------------------------------------------------------

const SUPER_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** LaTeX for pretty unit text such as "kΩ", "m/s²", "kg·m²/(s³·A)", "°C". */
export function unitTex(unit: string): string {
  let out = '';
  let i = 0;
  while (i < unit.length) {
    const ch = unit[i];
    if (ch === '·') {
      out += '\\cdot ';
      i++;
    } else if (ch === '⁻' || SUPER_DIGITS.includes(ch)) {
      let sup = '';
      while (i < unit.length && (unit[i] === '⁻' || SUPER_DIGITS.includes(unit[i]))) {
        sup += unit[i] === '⁻' ? '-' : String(SUPER_DIGITS.indexOf(unit[i]));
        i++;
      }
      out += `^{${sup}}`;
    } else if (/[A-Za-zΩµ°]/.test(ch)) {
      let atom = '';
      while (i < unit.length && /[A-Za-zΩµ°]/.test(unit[i])) atom += unit[i++];
      const body = atom
        .replace(/°/g, '{}^{\\circ}')
        .replace(/Ω/g, '\\Omega ')
        .replace(/µ/g, '\\mu ');
      out += `\\mathrm{${body.trim()}}`;
    } else {
      out += ch === '/' ? '/' : ch;
      i++;
    }
  }
  return out;
}

/** LaTeX for a plain number, with the given settings. */
export function numberTex(x: number, settings: FormatSettings = DEFAULT_SETTINGS): string {
  const { mantissa, exponent } = numberParts(x, settings);
  return exponent === 0 ? mantissa : `${mantissa}\\times 10^{${exponent}}`;
}

/** LaTeX for any value. */
export function valueTex(v: Value, settings: FormatSettings = DEFAULT_SETTINGS, opts: FormatOptions = {}): string {
  if (isMatrix(v)) {
    const m = matrixCells(v, settings, opts, true);
    const body = m.rows.map((r) => r.join(' & ')).join(' \\\\ ');
    const unit = m.unit ? (m.unit === '°' ? '^{\\circ}' : `\\,${unitTex(m.unit)}`) : '';
    return `\\begin{bmatrix} ${body} \\end{bmatrix}${unit}`;
  }
  if (!isVector(v) && isComplexScalar(v)) return complexTex(v, settings, opts);
  if (isVector(v)) {
    const col = formatColumn(v, settings, opts.target);
    if (!col.unit) {
      const items = shownItems(v).map((s) => (s === undefined ? '\\ldots' : valueTex(s, settings, opts)));
      return `\\left[${items.join(',\\ ')}\\right]`;
    }
    const nums = shownItems(col.values).map((x) => (x === undefined ? '\\ldots' : numberTex(x, settings)));
    return `\\left[${nums.join(',\\ ')}\\right]${col.unit === '°' ? '^{\\circ}' : `\\,${unitTex(col.unit)}`}`;
  }
  const c = choose(v, settings, opts);
  const num = numberTex(c.x, settings);
  if (!c.unit) return num;
  if (c.unit === '°') return `${num}^{\\circ}`;
  return `${num}\\,${unitTex(c.unit)}`;
}

// ---- values with uncertainty ----------------------------------------------------

export interface MeasuredParts {
  /** Value and uncertainty as rounded text, e.g. "4.70" and "0.05". */
  value: string;
  u: string;
  /** Power of ten taken out of both (0 for none). */
  exponent: number;
  /** Pretty unit text, '' for a plain number. */
  unit: string;
}

/**
 * Round a value and its standard uncertainty the usual way: the uncertainty
 * to 2 significant figures when its first digit is 1 or 2, otherwise to 1,
 * and the value to the same decimal place. 4.7032 ± 0.0468 → 4.70 ± 0.05;
 * 30.64 ± 0.1525 → 30.64 ± 0.15.
 */
export function measuredParts(v: Scalar, u: Scalar, settings: FormatSettings = DEFAULT_SETTINGS, opts: FormatOptions = {}): MeasuredParts {
  const c = choose(v, settings, { target: opts.target });
  const x = c.x;
  const ux = isUnit(u) ? Math.abs(c.mathUnit ? u.toNumber(c.mathUnit) : u.toSI().toNumber()) : Math.abs(u as number);
  if (!(ux > 0) || !Number.isFinite(ux)) {
    const { mantissa, exponent } = numberParts(x, settings);
    return { value: mantissa, u: '0', exponent, unit: c.unit };
  }
  // First digit, without floating-point noise (0.03 / 0.01 is 2.9999999999999996, and a
  // propagated uncertainty carries about 10⁻¹¹ of relative noise).
  const firstDigit = (n: number, e: number) => Math.floor(Number((n / 10 ** e).toPrecision(9)));
  let lead = exponentOf(Number(ux.toPrecision(9)));
  let digits = firstDigit(ux, lead) <= 2 ? 2 : 1;
  let place = lead - digits + 1; // power of ten of the last digit kept
  // Rounding can carry into a new digit (0.096 → 0.10): recount from the rounded value.
  const rounded = Number((Math.round(ux / 10 ** place) * 10 ** place).toPrecision(9));
  if (exponentOf(rounded) !== lead) {
    lead = exponentOf(rounded);
    digits = firstDigit(rounded, lead) <= 2 ? 2 : 1;
    place = lead - digits + 1;
  }
  // A power of ten for very large or small numbers, or when the notation asks for one.
  const big = Math.max(Math.abs(x), ux);
  let exponent = 0;
  if (settings.notation === 'scientific') exponent = exponentOf(big);
  else if (settings.notation === 'engineering' || big >= 1e6 || big < 1e-3) exponent = Math.floor(exponentOf(big) / 3) * 3;
  const decimals = Math.max(0, exponent - place);
  const fix = (n: number) => (Math.round(n / 10 ** place) * 10 ** place / 10 ** exponent).toFixed(Math.min(20, decimals));
  return { value: fix(x), u: fix(ux), exponent, unit: c.unit };
}

/** "(4.70 ± 0.05) kΩ", "(1.23 ± 0.05)×10⁻⁹", "0.52 ± 0.03". */
export function formatMeasured(v: Scalar, u: Scalar, settings: FormatSettings = DEFAULT_SETTINGS, opts: FormatOptions = {}): string {
  const m = measuredParts(v, u, settings, opts);
  const core = `${m.value} ± ${m.u}`;
  const withExp = m.exponent ? `(${core})×10${superscript(m.exponent)}` : core;
  if (!m.unit) return withExp;
  return m.exponent ? `${withExp} ${m.unit}` : `(${core}) ${m.unit}`;
}

export function measuredTex(v: Scalar, u: Scalar, settings: FormatSettings = DEFAULT_SETTINGS, opts: FormatOptions = {}): string {
  const m = measuredParts(v, u, settings, opts);
  const core = `${m.value} \\pm ${m.u}`;
  const unit = m.unit ? (m.unit === '°' ? '^{\\circ}' : `\\,${unitTex(m.unit)}`) : '';
  const exp = m.exponent ? `\\times 10^{${m.exponent}}` : '';
  if (!m.unit && !m.exponent) return core;
  return `\\left(${core}\\right)${exp}${unit}`;
}
