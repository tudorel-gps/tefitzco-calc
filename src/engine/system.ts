// Solving a system of linear equations by name:
//
//   solve I_1*R_1 + (I_1 - I_2)*R_3 = V_1, (I_2 - I_1)*R_3 + I_2*R_2 = 0 for I_1, I_2
//
// 1. The unit of each unknown is worked out from the equations themselves
//    (or taken from the starting values after "near"). Every equation is
//    walked as a tree, keeping the unit of each part as "known unit ×
//    unit(x₁)^a₁ × unit(x₂)^a₂ ...". Adding two parts says their units are
//    equal, and these conditions are linear in the unknown exponents, so a
//    small linear solve gives each unknown's unit. This is done per SI base
//    unit (kg, m, s, A, ...).
// 2. With xⱼ = sⱼ × (unit of xⱼ), each equation's left − right side, in SI,
//    is a function of the plain numbers sⱼ. For a linear system it is
//    A·s − b: evaluating it at s = 0 and at each unit vector gives A and b.
//    One more evaluation at another point checks that the equations really
//    are linear; if not, they are refused (solve one at a time instead).
// 3. A·s = b is solved by Gaussian elimination in complex numbers, so mesh
//    and node equations with impedances work too.

import { M } from './messages';
import type { MathNode } from 'mathjs';
import { type Scalar, type Dims, dimsOf, sameDims } from './units';
import { CalcError, type EvalContext, type Parsed, evaluateParsed, parseExpression, namesUsed, described } from './evaluate';
import { siParts } from './complex';
import { solveNumbers, withDims } from './matrix';
import { splitEquation, withoutNames } from './solve';

const BASE = 9;

/** Split text at commas that are not inside brackets. */
export function splitTopLevel(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    else if (ch === ',' && depth === 0) {
      out.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(text.slice(start).trim());
  return out;
}

export interface SystemSolution {
  values: Scalar[];
  equations: { lhs: Parsed; rhs: Parsed }[];
}

/** The unit of a part of an equation: c (known, per base unit) + Σ k[j] × unit(xⱼ). */
interface SymDims {
  c: number[];
  k: number[];
  /** A plain 0: it fits any unit (as in "... = 0"). */
  any?: boolean;
}

class Unresolved extends Error {}

function inferDims(eqs: { lhs: Parsed; rhs: Parsed }[], unknowns: string[], ctx: EvalContext): Dims[] | undefined {
  const n = unknowns.length;
  const index = new Map(unknowns.map((u, i) => [u, i]));
  const rows: SymDims[] = []; // each says: c + Σ k·D = 0
  const zero = (): SymDims => ({ c: Array(BASE).fill(0), k: Array(n).fill(0) });
  const combine = (a: SymDims, b: SymDims, f: number): SymDims => ({ c: a.c.map((x, i) => x + f * b.c[i]), k: a.k.map((x, i) => x + f * b.k[i]) });
  const lin = (a: SymDims, b: SymDims, f: number): SymDims => {
    if (a.any) return a; // 0·x and 0/x are 0, of any unit
    if (b.any) return f > 0 ? b : a;
    return combine(a, b, f);
  };
  const scaled = (a: SymDims, f: number): SymDims => (a.any ? a : { c: a.c.map((x) => x * f), k: a.k.map((x) => x * f) });
  const same = (a: SymDims, b: SymDims) => {
    if (!a.any && !b.any) rows.push(combine(a, b, -1));
  };

  const walk = (node: MathNode, literals: Parsed['literals']): SymDims => {
    const uses = namesUsed(node).symbols;
    if (![...uses].some((s) => index.has(s))) {
      const v = evaluateParsed({ tree: node, literals }, ctx).value;
      if (Array.isArray(v)) throw new Unresolved();
      return { c: [...dimsOf(v)], k: Array(n).fill(0), any: v === 0 };
    }
    const nd = node as unknown as { type: string; name?: string; op?: string; fn?: { name: string }; args?: MathNode[]; content?: MathNode };
    switch (nd.type) {
      case 'SymbolNode': {
        const s = zero();
        s.k[index.get(nd.name!)!] = 1;
        return s;
      }
      case 'ParenthesisNode':
        return walk(nd.content!, literals);
      case 'OperatorNode': {
        const [a, b] = nd.args!;
        switch (nd.op) {
          case '-':
          case '+': {
            if (!b) return walk(a, literals);
            const x = walk(a, literals);
            const y = walk(b, literals);
            same(x, y);
            return x.any ? y : x;
          }
          case '*':
            return lin(walk(a, literals), walk(b, literals), 1);
          case '/':
            return lin(walk(a, literals), walk(b, literals), -1);
          case '^': {
            const p = evaluateParsed({ tree: b, literals }, ctx).value;
            if (typeof p !== 'number') throw new Unresolved();
            return scaled(walk(a, literals), p);
          }
        }
        throw new Unresolved();
      }
      case 'FunctionNode': {
        const name = nd.fn!.name;
        const args = nd.args!;
        if (name === 'sqrt') return scaled(walk(args[0], literals), 0.5);
        if (['abs', 're', 'im', 'conj'].includes(name)) return walk(args[0], literals);
        if (['parallel', 'series'].includes(name)) {
          const parts = args.map((x) => walk(x, literals));
          parts.slice(1).forEach((p) => same(parts[0], p));
          return parts[0];
        }
        if (['sin', 'cos', 'tan', 'exp', 'ln', 'log', 'log10'].includes(name)) {
          same(walk(args[0], literals), zero());
          return zero();
        }
        throw new Unresolved();
      }
    }
    throw new Unresolved();
  };

  try {
    for (const e of eqs) same(walk(e.lhs.tree, e.lhs.literals), walk(e.rhs.tree, e.rhs.literals));
  } catch (e) {
    if (e instanceof Unresolved || e instanceof CalcError) return undefined;
    throw e;
  }

  // For each base unit separately: K·d = −c, by elimination. A free unknown gets 0 (a plain number).
  const K = rows.map((r) => r.k);
  const dims: Dims[] = unknowns.map(() => Array(BASE).fill(0));
  for (let b = 0; b < BASE; b++) {
    const A = K.map((r, i) => [...r, -rows[i].c[b]]);
    const pivots: number[] = [];
    let r = 0;
    for (let col = 0; col < n && r < A.length; col++) {
      let p = r;
      for (let i = r + 1; i < A.length; i++) if (Math.abs(A[i][col]) > Math.abs(A[p][col])) p = i;
      if (Math.abs(A[p][col]) < 1e-9) continue;
      [A[p], A[r]] = [A[r], A[p]];
      const f = A[r][col];
      A[r] = A[r].map((x) => x / f);
      for (let i = 0; i < A.length; i++) {
        if (i === r) continue;
        const g = A[i][col];
        if (g !== 0) A[i] = A[i].map((x, j) => x - g * A[r][j]);
      }
      pivots[r] = col;
      r++;
    }
    for (let i = r; i < A.length; i++) if (Math.abs(A[i][n]) > 1e-9) return undefined; // units contradict
    for (let i = 0; i < r; i++) dims[pivots[i]][b] = Math.round(A[i][n] * 1e6) / 1e6;
  }
  return dims;
}

export function solveSystem(text: string, unknownsList: string[], guessText: string | undefined, ctx: EvalContext): SystemSolution {
  const unknowns = unknownsList;
  const parts = splitTopLevel(text);
  if (parts.length !== unknowns.length) throw new CalcError(M().sysCount(parts.length, unknowns.length));
  const equations = parts.map((t) => {
    const [lt, rt] = splitEquation(t);
    if (!lt || !rt) throw new CalcError(M().bothSides);
    return { lhs: parseExpression(lt, false), rhs: parseExpression(rt, false) };
  });
  const used = new Set(equations.flatMap((e) => [...namesUsed(e.lhs.tree).symbols, ...namesUsed(e.rhs.tree).symbols]));
  const missing = unknowns.find((u) => !used.has(u));
  if (missing) throw new CalcError(M().notInEquation(missing));

  // Units of the unknowns: from the starting values, or worked out from the equations.
  let dims: Dims[] | undefined;
  let start: number[] = unknowns.map(() => 0);
  if (guessText !== undefined && guessText.trim() !== '') {
    const guesses = splitTopLevel(guessText);
    if (guesses.length !== unknowns.length) throw new CalcError(M().sysGuesses(unknowns.length));
    const values = guesses.map((g) => evaluateParsed(parseExpression(g, false), ctx).value);
    if (values.some(Array.isArray)) throw new CalcError(M().sysGuesses(unknowns.length));
    dims = values.map((v) => [...dimsOf(v as Scalar)]);
    start = values.map((v) => siParts(v as Scalar).re);
  } else {
    dims = inferDims(equations, unknowns, ctx);
    if (!dims) throw new CalcError(M().sysUnits(unknowns.join(', ')));
  }
  const bases = dims;

  // left − right of every equation, in SI, for xⱼ = sⱼ × unit(xⱼ).
  const residual = (s: number[]) => {
    const scope = new Map(ctx.scope);
    unknowns.forEach((u, j) => scope.set(u, withDims({ re: s[j], im: 0 }, bases[j])));
    const c: EvalContext = { ...ctx, scope, uncertain: withoutNames(ctx.uncertain, unknowns) };
    return equations.map((e, i) => {
      const a = evaluateParsed(e.lhs, c).value;
      const b = evaluateParsed(e.rhs, c).value;
      if (Array.isArray(a) || Array.isArray(b)) throw new CalcError(M().solveVector);
      if (a !== 0 && b !== 0 && !sameDims(dimsOf(a), dimsOf(b))) throw new CalcError(M().sysSides(i + 1, described(a), described(b)));
      const pa = siParts(a);
      const pb = siParts(b);
      return { re: pa.re - pb.re, im: pa.im - pb.im, scale: Math.max(Math.hypot(pa.re, pa.im), Math.hypot(pb.re, pb.im)) };
    });
  };

  const names = unknowns.join(', ');
  const at = residual;
  let base = start;
  let r0: ReturnType<typeof residual>;
  try {
    r0 = at(base);
  } catch (e) {
    // e.g. 1/x at x = 0: try another point (such equations are not linear anyway).
    base = start.map((x) => x + 1);
    try {
      r0 = at(base);
    } catch {
      throw e;
    }
  }
  const step = base.map((x) => (x === 0 ? 1 : Math.abs(x)));
  const columns = unknowns.map((_u, j) => {
    const s = base.slice();
    s[j] += step[j];
    return at(s).map((r, i) => ({ re: (r.re - r0[i].re) / step[j], im: (r.im - r0[i].im) / step[j] }));
  });
  // Linear? Check the model at another point.
  const probe = base.map((x, j) => x + step[j] * (0.37 + 0.11 * j));
  const rp = at(probe);
  const predicted = r0.map((r, i) => {
    let re = r.re;
    let im = r.im;
    columns.forEach((col, j) => {
      re += col[i].re * (probe[j] - base[j]);
      im += col[i].im * (probe[j] - base[j]);
    });
    return { re, im };
  });
  const off = (got: { re: number; im: number }, want: { re: number; im: number }, scale: number) =>
    Math.hypot(got.re - want.re, got.im - want.im) > 1e-7 * Math.max(scale, 1e-300);
  if (rp.some((r, i) => off(r, predicted[i], Math.max(r.scale, r0[i].scale)))) throw new CalcError(M().sysNonlinear(names));

  const A = equations.map((_e, i) => columns.map((col) => col[i]));
  // A·(s − base) = −r(base)
  let ds: { re: number; im: number }[];
  try {
    ds = solveNumbers(A, r0.map((r) => ({ re: -r.re, im: -r.im })));
  } catch (e) {
    if (e instanceof CalcError) throw new CalcError(M().sysSingular);
    throw e;
  }
  const values = unknowns.map((_u, j) => {
    const z = { re: base[j] + ds[j].re, im: ds[j].im };
    const clean = (x: number) => (Math.abs(x) < 1e-12 * Math.hypot(z.re, z.im) ? 0 : x);
    return withDims({ re: clean(z.re), im: clean(z.im) }, bases[j]);
  });
  return { values, equations };
}
