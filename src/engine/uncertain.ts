// Quantities with uncertainty, such as 4.70 ± 0.05 kΩ, and how the
// uncertainty carries through a calculation.
//
// Every "±" is an independent source of uncertainty (a standard
// uncertainty, coverage factor k = 1). A value remembers, for each source,
// how much that source moves it: its *part*, ∂f/∂xₖ · u(xₖ), in the value's
// own unit. The combined standard uncertainty is the root sum of squares of
// the parts (the first-order "law of propagation of uncertainty" for
// uncorrelated inputs). Keeping the parts per source, rather than only the
// total, keeps correlations right: R − R is exactly 0 ± 0, and P = I²·R with
// I = V/R uses the uncertainty of R once, not twice.
//
// The parts are found without symbolic derivatives: the line is evaluated
// again with one source nudged up and down by a small fraction H of its
// uncertainty (a central difference), so every function, unit and user
// function works the same way.
//
// Monte Carlo ("... with monte carlo") evaluates the line again for each of
// MC_SAMPLES random draws: every source gets a standard normal number per
// draw, from a generator seeded by the source's id, so the same notebook
// gives the same result every time.

import type { Unit } from 'mathjs';
import { math, type Scalar, type Value, isUnit, isVector, dimsOf, sameDims } from './units';
import { isComplexScalar } from './complex';

export interface UncertainInfo {
  /** Best estimate (the value with every source at its centre). */
  value: Scalar;
  /** For each source id: how much that source moves the value (same unit). */
  parts: Map<string, Scalar>;
  /** Monte Carlo draws of this value, when its line used Monte Carlo. */
  samples?: Scalar[];
}

type Perturbation =
  | { kind: 'discover'; found: Set<string> }
  | { kind: 'linear'; source: string; t: number }
  | { kind: 'sample'; i: number };

/** The perturbation in force while a line is re-evaluated (none normally). */
let active: Perturbation | undefined;

/** Relative step for the central differences. */
const H = 1e-4;
/** Monte Carlo draws per line. */
export const MC_SAMPLES = 4000;

function add(a: Scalar, b: Scalar): Scalar {
  return typeof a === 'number' && typeof b === 'number' ? a + b : (math.add(a as Unit, b as Unit) as Scalar);
}

function scale(a: Scalar, k: number): Scalar {
  return typeof a === 'number' ? a * k : (math.multiply(a as Unit, k) as Scalar);
}

/** The value of an uncertain quantity under the perturbation in force. */
export function perturbed(info: UncertainInfo): Scalar {
  const p = active;
  if (!p) return info.value;
  switch (p.kind) {
    case 'discover':
      for (const k of info.parts.keys()) p.found.add(k);
      return info.value;
    case 'linear': {
      const part = info.parts.get(p.source);
      return part === undefined ? info.value : add(info.value, scale(part, p.t));
    }
    case 'sample': {
      if (info.samples) return info.samples[p.i];
      let v = info.value;
      for (const [k, part] of info.parts) v = add(v, scale(part, normals(k)[p.i]));
      return v;
    }
  }
}

// ---- seeded standard normal numbers, one sequence per source --------------------

const normalCache = new Map<string, Float64Array>();

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function normals(source: string): Float64Array {
  let z = normalCache.get(source);
  if (z) return z;
  // mulberry32: small, fast, good enough for simulation; Box–Muller for normals.
  let a = hash(source);
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  z = new Float64Array(MC_SAMPLES);
  for (let i = 0; i < MC_SAMPLES; i += 2) {
    const u1 = 1 - rand(); // in (0, 1]
    const u2 = rand();
    const r = Math.sqrt(-2 * Math.log(u1));
    z[i] = r * Math.cos(2 * Math.PI * u2);
    if (i + 1 < MC_SAMPLES) z[i + 1] = r * Math.sin(2 * Math.PI * u2);
  }
  if (normalCache.size > 500) normalCache.clear();
  normalCache.set(source, z);
  return z;
}

// ---- propagation --------------------------------------------------------------------

export interface MonteCarlo {
  samples: number;
  /** 2.5 % and 97.5 % points of the draws: 95 % of results lie between them. */
  low: Scalar;
  high: Scalar;
}

export type Propagated =
  | { kind: 'none' }
  | { kind: 'skipped'; reason: 'vector' | 'complex' }
  | { kind: 'failed'; mcFailures?: number }
  | { kind: 'done'; info: UncertainInfo; u: Scalar; mc?: MonteCarlo };

function withPerturbation<T>(p: Perturbation, f: () => T): T {
  const before = active;
  active = p;
  try {
    return f();
  } finally {
    active = before;
  }
}

function siNumber(s: Scalar): number {
  return isUnit(s) ? s.toSI().toNumber() : (s as number);
}

/**
 * Work out the uncertainty of a line. `run` evaluates the line (it is called
 * again under each perturbation); `nominal` is its normal result.
 */
export function propagate(run: () => Value, nominal: Value, monteCarlo: boolean): Propagated {
  const found = new Set<string>();
  withPerturbation({ kind: 'discover', found }, run);
  if (!found.size) return { kind: 'none' };
  if (isVector(nominal)) return { kind: 'skipped', reason: 'vector' };
  if (isComplexScalar(nominal)) return { kind: 'skipped', reason: 'complex' };

  const parts = new Map<string, Scalar>();
  try {
    for (const source of found) {
      const up = withPerturbation({ kind: 'linear', source, t: H }, run);
      const down = withPerturbation({ kind: 'linear', source, t: -H }, run);
      if (isVector(up) || isVector(down) || isComplexScalar(up) || isComplexScalar(down)) return { kind: 'failed' };
      const part = scale(math.subtract(up as Unit, down as Unit) as Scalar, 1 / (2 * H));
      if (siNumber(part) !== 0) parts.set(source, part);
    }
  } catch {
    return { kind: 'failed' };
  }
  // Every source cancelled out (R − R, R/R): the result is exact.
  if (!parts.size) return { kind: 'none' };
  let sumSq = 0;
  for (const part of parts.values()) sumSq += siNumber(part) ** 2;
  const u = scale(oneOf(nominal), Math.sqrt(sumSq));
  const info: UncertainInfo = { value: nominal, parts };
  if (!monteCarlo) return { kind: 'done', info, u };

  // Monte Carlo: the mean and standard deviation of the draws.
  const draws: number[] = [];
  const samples: Scalar[] = [];
  let failures = 0;
  for (let i = 0; i < MC_SAMPLES; i++) {
    try {
      const v = withPerturbation({ kind: 'sample', i }, run);
      if (isVector(v) || isComplexScalar(v) || !sameDims(dimsOf(v), dimsOf(nominal))) throw new Error('shape');
      const x = siNumber(v);
      if (!Number.isFinite(x)) throw new Error('not finite');
      draws.push(x);
      samples.push(v);
    } catch {
      failures++;
    }
  }
  if (failures) return { kind: 'failed', mcFailures: failures };
  const n = draws.length;
  const mean = draws.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(draws.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1));
  const sorted = [...draws].sort((a, b) => a - b);
  const one = oneOf(nominal);
  const mc: MonteCarlo = {
    samples: n,
    low: scale(one, sorted[Math.floor(0.025 * (n - 1))]),
    high: scale(one, sorted[Math.ceil(0.975 * (n - 1))]),
  };
  const value = scale(one, mean);
  return { kind: 'done', info: { value, parts, samples }, u: scale(one, sd), mc };
}

/** 1 in the SI unit of a value (1 Ω, 1 A...), or the number 1. */
export function oneOf(v: Scalar): Scalar {
  if (!isUnit(v)) return 1;
  const one = v.toSI().clone();
  one.value = 1; // math.js keeps the value in SI internally
  return one;
}

/** The combined standard uncertainty of a stored value. */
export function combinedU(info: UncertainInfo): Scalar {
  let sumSq = 0;
  for (const part of info.parts.values()) sumSq += siNumber(part) ** 2;
  return scale(oneOf(info.value), Math.sqrt(sumSq));
}
