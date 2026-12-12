// Solving one equation for one unknown, numerically.
//
//   solve V^2 / R = 2 W for V
//   solve x^2 = 2 for x near -1
//
// This is a numerical solver, not algebra: it finds one root of
// left − right = 0. With a starting guess ("near ..."), it uses the secant
// method from there and returns the root closest to the guess. Without one,
// it scans a wide range of values (10⁻¹⁵ to 10¹⁵, both signs) for a sign
// change, refines it by bisection, and prefers a positive root, since most
// engineering quantities are positive.
//
// The unknown's unit comes from the guess. With no guess we try a plain
// number and then each named quantity (length, voltage, ...) and keep the
// first one that makes both sides the same kind of quantity.

import type { Unit } from 'mathjs';
import { math, type Scalar, type Value, isUnit, isVector, isDimensionless, dimsOf, sameDims, findDimension, DIMENSIONS } from './units';
import { CalcError, type EvalContext, type Parsed, evaluateParsed, evaluateExpression, parseExpression, toSINumber, namesUsed, described } from './evaluate';

export interface Solution {
  value: Scalar;
  lhs: Parsed;
  rhs: Parsed;
}

/** Split "a = b" at its one top-level "=" (not part of ==, <=, >=, !=). */
export function splitEquation(text: string): [string, string] {
  const positions: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '=') continue;
    const prev = text[i - 1];
    const next = text[i + 1];
    if (next === '=' || prev === '=' || prev === '<' || prev === '>' || prev === '!') continue;
    positions.push(i);
  }
  if (positions.length !== 1) throw new CalcError('Write one equation with a single "=", like: solve x^2 = 2 for x');
  const [i] = positions;
  return [text.slice(0, i).trim(), text.slice(i + 1).trim()];
}

interface Residual {
  r: number;
  scale: number;
}

const TOL = 1e-9;

function asScalar(v: Value): Scalar {
  if (isVector(v)) throw new CalcError('solve works with single values, not vectors.');
  return v;
}

function findRoot(g: (s: number) => Residual | null, s0: number, hasGuess: boolean): number | undefined {
  // A root: the residual is tiny compared with the size of the two sides, or
  // (for "... = 0", where both sides shrink) with the residual where the
  // search started. Near a pole the residual grows instead, so it fails.
  const isRoot = (s: number, ref: number) => {
    const v = g(s);
    return !!v && (v.r === 0 || Math.abs(v.r) <= TOL * Math.max(v.scale, ref));
  };

  const secant = (start: number): number | undefined => {
    let a = start;
    let b = start === 0 ? 1e-6 : start * (1 + 1e-4);
    let ga = g(a);
    let gb = g(b);
    const ref = Math.abs(ga?.r ?? 0);
    for (let k = 0; k < 200 && ga && gb; k++) {
      if (gb.r === 0) break;
      const denom = gb.r - ga.r;
      if (denom === 0) break;
      const c = b - (gb.r * (b - a)) / denom;
      if (!Number.isFinite(c)) break;
      a = b;
      ga = gb;
      b = c;
      gb = g(b);
      if (Math.abs(b - a) <= 1e-15 * Math.max(Math.abs(b), 1e-300)) break;
    }
    // Running off towards infinity (1/x = 0) is not a root.
    const tooFar = Math.abs(b) > 1e16 * Math.max(1, Math.abs(start));
    return gb && !tooFar && isRoot(b, ref) ? b : undefined;
  };

  const scan = (): number | undefined => {
    const pts = new Set<number>([0, s0]);
    for (let k = -15; k <= 15; k += 0.125) {
      pts.add(10 ** k);
      pts.add(-(10 ** k));
    }
    const xs = [...pts].sort((x, y) => x - y);
    const ys = xs.map((x) => g(x));
    const roots: number[] = [];
    for (let i = 0; i < xs.length; i++) {
      const yi = ys[i];
      if (yi && yi.r === 0) roots.push(xs[i]);
      const yj = ys[i + 1];
      if (!yi || !yj || Math.sign(yi.r) * Math.sign(yj.r) >= 0) continue;
      let lo = xs[i];
      let hi = xs[i + 1];
      let glo = yi.r;
      for (let k = 0; k < 200; k++) {
        const mid = (lo + hi) / 2;
        const gm = g(mid);
        if (!gm) break;
        if (gm.r === 0 || mid === lo || mid === hi) {
          lo = hi = mid;
          break;
        }
        if (Math.sign(gm.r) === Math.sign(glo)) {
          lo = mid;
          glo = gm.r;
        } else hi = mid;
      }
      const root = (lo + hi) / 2;
      if (isRoot(root, Math.min(Math.abs(yi.r), Math.abs(yj.r)))) roots.push(root); // a sign change at a pole is not a root
    }
    if (!roots.length) return undefined;
    if (hasGuess) return roots.reduce((best, r) => (Math.abs(r - s0) < Math.abs(best - s0) ? r : best));
    const closenessToOne = (r: number) => (r === 0 ? 1e9 : Math.abs(Math.log10(Math.abs(r))));
    const positives = roots.filter((r) => r > 0);
    const pool = positives.length ? positives : roots;
    return pool.reduce((best, r) => (closenessToOne(r) < closenessToOne(best) ? r : best));
  };

  if (hasGuess) return secant(s0) ?? scan();
  return scan() ?? secant(1);
}

/** Solve `equation` for `unknown`. */
export function solveEquation(equation: string, unknown: string, guessText: string | undefined, ctx: EvalContext): Solution {
  const [lt, rt] = splitEquation(equation);
  if (!lt || !rt) throw new CalcError('Both sides of the equation need something, like: solve x^2 = 2 for x');
  const lhs = parseExpression(lt, false);
  const rhs = parseExpression(rt, false);
  const used = new Set([...namesUsed(lhs.tree).symbols, ...namesUsed(rhs.tree).symbols]);
  if (!used.has(unknown)) throw new CalcError(`${unknown} does not appear in the equation.`);

  const residual = (x: Scalar): Residual | null => {
    const scope = new Map(ctx.scope);
    scope.set(unknown, x);
    const c: EvalContext = { ...ctx, scope };
    let a: Scalar;
    let b: Scalar;
    try {
      a = asScalar(evaluateParsed(lhs, c).value);
      b = asScalar(evaluateParsed(rhs, c).value);
    } catch {
      return null;
    }
    if (!sameDims(dimsOf(a), dimsOf(b))) return null;
    const na = toSINumber(a);
    const nb = toSINumber(b);
    if (!Number.isFinite(na) || !Number.isFinite(nb)) return null;
    return { r: na - nb, scale: Math.max(Math.abs(na), Math.abs(nb), 1e-300) };
  };

  // The unit of the unknown: x = s × base, where s is a plain number.
  let base: Scalar;
  let s0 = 1;
  const hasGuess = guessText !== undefined && guessText.trim() !== '';
  if (hasGuess) {
    const guess = asScalar(evaluateExpression(guessText!, ctx).value);
    const g = toSINumber(guess);
    if (!isUnit(guess) || isDimensionless(guess)) base = 1;
    else if (g !== 0) base = math.divide(guess.toSI(), g) as Unit;
    else {
      const dim = findDimension(dimsOf(guess));
      if (!dim) throw new CalcError('Use a starting guess that is not zero.');
      base = math.unit(1, dim.unit);
    }
    s0 = g;
  } else {
    const candidates: Scalar[] = [1, ...DIMENSIONS.map((d) => math.unit(1, d.unit))];
    const fits = (b: Scalar) => [1.37, 0.73, 2.9, 1e-3, 1e3].some((s) => residual(scale(b, s)) !== null);
    const found = candidates.find(fits);
    if (found === undefined) {
      throw new CalcError(
        `I couldn't work out the unit of ${unknown}. Add a starting guess with a unit, like: solve ${equation} for ${unknown} near 1 V`,
      );
    }
    base = found;
  }

  const g = (s: number) => residual(scale(base, s));
  if (hasGuess && g(s0) === null && g(s0 * 1.001 || 1e-6) === null) {
    // The guess itself doesn't fit the equation: most likely the wrong unit.
    try {
      const scope = new Map(ctx.scope);
      scope.set(unknown, scale(base, s0 || 1));
      const a = evaluateParsed(lhs, { ...ctx, scope }).value;
      const b = evaluateParsed(rhs, { ...ctx, scope }).value;
      throw new CalcError(`With ${unknown} like the guess, the two sides are ${described(a)} and ${described(b)}. Check the unit of the guess.`);
    } catch (e) {
      if (e instanceof CalcError) throw e;
    }
  }
  const root = findRoot(g, s0, hasGuess);
  if (root === undefined) {
    throw new CalcError(
      hasGuess
        ? `No solution found for ${unknown} near that guess. Try a different starting guess.`
        : `No solution found for ${unknown}. Try giving a starting guess: solve ${equation} for ${unknown} near ...`,
    );
  }
  const value = scale(base, root);
  return { value: isUnit(value) && isDimensionless(value) ? value.toSI().toNumber() : value, lhs, rhs };
}

function scale(base: Scalar, s: number): Scalar {
  return isUnit(base) ? (math.multiply(base, s) as Unit) : s;
}
