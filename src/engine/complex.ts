// Complex numbers and phasors.
//
// A complex value is either a math.js Complex (a plain complex number) or a
// math.js Unit whose value is a Complex (a complex quantity such as an
// impedance). The imaginary unit is written j, as in electrical engineering,
// so that i stays free for currents.

import type { Complex, Unit } from 'mathjs';
import { math, type Scalar, isUnit } from './units';

export function isComplexNumber(v: unknown): v is Complex {
  return math.isComplex(v);
}

/** A complex number, or a quantity whose value is complex. */
export function isComplexScalar(s: unknown): boolean {
  return isComplexNumber(s) || (isUnit(s) && isComplexNumber((s as Unit).value));
}

/** Parts smaller than this, relative to the magnitude, are rounding noise. */
const NOISE = 1e-12;

function cleanParts(re: number, im: number): [number, number] {
  const mag = Math.hypot(re, im);
  if (!Number.isFinite(mag) || mag === 0) return [re, im];
  return [Math.abs(re) <= NOISE * mag ? 0 : re, Math.abs(im) <= NOISE * mag ? 0 : im];
}

/**
 * Tidy a complex result: drop a part that is only rounding noise
 * (cos 90° is 6×10⁻¹⁷, not 0), and give back a real number or quantity when
 * nothing imaginary is left ((1 + 2j)·(1 − 2j) = 5).
 */
export function tidyComplex(s: Scalar): Scalar {
  if (isComplexNumber(s)) {
    const [re, im] = cleanParts(s.re, s.im);
    return im === 0 ? re : math.complex(re, im);
  }
  if (isUnit(s) && isComplexNumber(s.value)) {
    const z = s.value as unknown as Complex;
    const [re, im] = cleanParts(z.re, z.im);
    const u = s.clone();
    u.value = (im === 0 ? re : math.complex(re, im)) as unknown as number;
    return u;
  }
  return s;
}

/** Real and imaginary parts, in SI units. */
export function siParts(s: Scalar): { re: number; im: number } {
  const v = isUnit(s) ? (s.value as unknown as number | Complex) : s;
  return isComplexNumber(v) ? { re: v.re, im: v.im } : { re: v as number, im: 0 };
}

/** The same quantity with its SI value replaced. */
function withSIValue(s: Scalar, value: number | Complex): Scalar {
  if (!isUnit(s)) return value;
  const u = s.clone();
  u.value = value as unknown as number;
  return tidyComplex(u);
}

export function realPart(s: Scalar): Scalar {
  return withSIValue(s, siParts(s).re);
}

export function imagPart(s: Scalar): Scalar {
  return withSIValue(s, siParts(s).im);
}

export function conjugate(s: Scalar): Scalar {
  const { re, im } = siParts(s);
  return withSIValue(s, im === 0 ? re : math.complex(re, -im));
}

/** Phase angle in degrees, between −180° and 180°. */
export function phaseDegrees(s: Scalar): number {
  const { re, im } = siParts(s);
  return (Math.atan2(im, re) * 180) / Math.PI;
}

/** magnitude·(cos φ + j sin φ), with φ in radians. */
export function fromPolar(magnitude: Scalar, phiRad: number): Scalar {
  const c = Math.cos(phiRad);
  const s = Math.sin(phiRad);
  return tidyComplex(math.multiply(magnitude as Unit, math.complex(c, s)) as Scalar);
}

export function isZeroScalar(s: Scalar): boolean {
  const { re, im } = siParts(s);
  return re === 0 && im === 0;
}
