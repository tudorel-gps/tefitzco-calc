// Straight-line fit y = a·x + b by ordinary least squares, with the standard
// uncertainties of a and b, and values that carry units.
//
// With n points, residuals r_i = y_i − (a·x_i + b):
//   s² = Σ r_i² / (n − 2)              (scatter of the points about the line)
//   u(a) = sqrt(s² / Sxx)              Sxx = Σ (x_i − x̄)²
//   u(b) = sqrt(s² · (1/n + x̄² / Sxx))
//   R² = 1 − Σ r_i² / Σ (y_i − ȳ)²
// These are the usual textbook formulas for equally weighted points with no
// uncertainty in x. With exactly 2 points the line is exact and the
// uncertainties cannot be estimated (they are reported as missing).

import { M } from './messages';
import type { Unit } from 'mathjs';
import { math, type Scalar, isUnit, dimsOf, sameDims, describeKind } from './units';
import { CalcError, toSINumber } from './evaluate';
import { commonUnit, numberParts, type FormatSettings } from './format';
import { prettyUnitText, superscript } from './units';

export interface LineFitNumbers {
  slope: number;
  intercept: number;
  /** Standard uncertainties; NaN with only 2 points. */
  slopeU: number;
  interceptU: number;
  r2: number;
  n: number;
}

/** Least-squares line through plain numbers. */
export function fitLineNumbers(x: number[], y: number[]): LineFitNumbers {
  const n = x.length;
  if (n !== y.length) throw new CalcError(M().fitCount(x.length, y.length));
  if (n < 2) throw new CalcError(M().fitTwoPoints);
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - mx) ** 2;
    sxy += (x[i] - mx) * (y[i] - my);
    syy += (y[i] - my) ** 2;
  }
  if (sxx === 0) throw new CalcError(M().fitDistinctX);
  // Rounding noise far below the size of the data is shown as 0, not 4×10⁻¹⁶.
  const yScale = Math.max(...y.map(Math.abs));
  const xScale = Math.max(...x.map(Math.abs));
  const snap = (v: number, scale: number) => (Math.abs(v) < 1e-12 * scale ? 0 : v);
  const slope = snap(sxy / sxx, yScale / xScale);
  const intercept = snap(my - slope * mx, yScale);
  let ssr = 0;
  for (let i = 0; i < n; i++) ssr += (y[i] - (slope * x[i] + intercept)) ** 2;
  const s2 = n > 2 ? ssr / (n - 2) : NaN;
  return {
    slope,
    intercept,
    slopeU: Math.sqrt(s2 / sxx),
    interceptU: Math.sqrt(s2 * (1 / n + (mx * mx) / sxx)),
    r2: syy === 0 ? 1 : 1 - ssr / syy,
    n,
  };
}

export interface LineFit {
  slope: Scalar;
  intercept: Scalar;
  slopeU?: Scalar;
  interceptU?: Scalar;
  r2: number;
  n: number;
}

/** The SI unit of a kind of quantity, as a value of 1 (1 A, 1 V...), or 1 for plain numbers. */
function siOne(v: Scalar): Scalar {
  if (!isUnit(v)) return 1;
  const si = v.toSI();
  return math.divide(si, si.toNumber()) as Unit;
}

function times(k: number, one: Scalar): Scalar {
  return isUnit(one) ? (math.multiply(one, k) as Unit) : k * (one as number);
}

/** Plain numbers when the units cancel (V/V). */
function tidy(v: Scalar): Scalar {
  return isUnit(v) && dimsOf(v).every((d) => Math.abs(d) < 1e-12) ? v.toSI().toNumber() : v;
}

/** Least-squares line through points with units: y = slope·x + intercept. */
export function fitLine(xs: Scalar[], ys: Scalar[]): LineFit {
  const kind = (vals: Scalar[], axis: 'x' | 'y') => {
    const odd = vals.find((v) => !sameDims(dimsOf(v), dimsOf(vals[0])));
    if (odd !== undefined) throw new CalcError(M().fitMix(axis, describeKind(vals[0]), describeKind(odd)));
  };
  kind(xs, 'x');
  kind(ys, 'y');
  const nums = fitLineNumbers(xs.map(toSINumber), ys.map(toSINumber));
  const xOne = siOne(xs.find((v) => toSINumber(v) !== 0) ?? xs[0]);
  const yOne = siOne(ys.find((v) => toSINumber(v) !== 0) ?? ys[0]);
  const perX = tidy(math.divide(yOne as Unit, xOne as Unit) as Scalar);
  const ok = Number.isFinite(nums.slopeU);
  return {
    slope: tidy(times(nums.slope, perX)),
    intercept: tidy(times(nums.intercept, yOne)),
    slopeU: ok ? tidy(times(nums.slopeU, perX)) : undefined,
    interceptU: ok ? tidy(times(nums.interceptU, yOne)) : undefined,
    r2: nums.r2,
    n: nums.n,
  };
}

/**
 * "(4.703 ± 0.052) kΩ": the uncertainty to 2 significant figures and the
 * value to the same decimal place, both in one unit chosen for the value.
 */
export function formatUncertain(v: Scalar, u: Scalar | undefined, settings: FormatSettings): string {
  const unit = isUnit(v) ? commonUnit([v], { ...settings, notation: 'auto' }) ?? '' : '';
  const num = (s: Scalar): number => (isUnit(s) ? (unit ? s.toNumber(unit) : s.toSI().toNumber()) : (s as number));
  const x = num(v);
  const pretty = unit ? prettyUnitText(unit) : '';
  const withUnit = (body: string, grouped: boolean) =>
    pretty ? (grouped ? `(${body}) ${pretty}` : `${body} ${pretty}`) : body;
  if (u === undefined || !Number.isFinite(num(u)) || num(u) === 0) {
    const { mantissa, exponent } = numberParts(x, settings);
    return withUnit(exponent ? `${mantissa}×10${superscript(exponent)}` : mantissa, false);
  }
  const ux = Math.abs(num(u));
  // A common power of ten when the numbers are very large or small.
  const big = Math.max(Math.abs(x), ux);
  const exp = big >= 1e5 || big < 1e-3 ? Math.floor(Math.log10(big) / 3) * 3 : 0;
  const xs = x / 10 ** exp;
  const us = ux / 10 ** exp;
  const decimals = Math.max(0, Math.min(15, 1 - Math.floor(Math.log10(us))));
  const body = `${xs.toFixed(decimals)} ± ${us.toFixed(decimals)}`.replace(/-/g, '−');
  if (exp) return `(${body})×10${superscript(exp)}${pretty ? ` ${pretty}` : ''}`;
  return withUnit(body, true);
}
