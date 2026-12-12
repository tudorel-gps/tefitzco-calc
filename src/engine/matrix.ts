// Matrices with units: inverse, determinant and linear systems.
//
// The numbers are worked out in SI units, as complex numbers (so AC circuit
// analysis with impedances works the same way as DC), by Gaussian
// elimination with partial pivoting after scaling every row and column to a
// largest entry of 1 (equilibration), which keeps matrices that mix, say,
// kΩ and µS well conditioned.
//
// Units: a matrix can only be inverted or used in a system when its units
// fit together, i.e. the unit of entry (i, j) is (unit of row i) × (unit of
// column j). That is what a physically meaningful system matrix looks like
// (every equation is a sum of like terms). Then the inverse has, at (j, i),
// one over the unit of entry (i, j); the determinant has the product of the
// diagonal units; and the solution xⱼ of A·x = b has unit bᵢ / Aᵢⱼ.

import { M } from './messages';
import type { Unit } from 'mathjs';
import { math, type Scalar, type Matrix, type Dims, isUnit, dimsOf, sameDims, BASE_SYMBOLS } from './units';
import { siParts, tidyComplex } from './complex';
import { CalcError } from './evaluate';

interface C {
  re: number;
  im: number;
}

const mul = (a: C, b: C): C => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const sub = (a: C, b: C): C => ({ re: a.re - b.re, im: a.im - b.im });
const div = (a: C, b: C): C => {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};
const abs = (a: C): number => Math.hypot(a.re, a.im);
const scaleC = (a: C, k: number): C => ({ re: a.re * k, im: a.im * k });

/** A scalar with the given SI dimensions (the number itself when they are all zero). */
export function withDims(z: C, dims: Dims): Scalar {
  const value: number | math.Complex = z.im === 0 ? z.re : math.complex(z.re, z.im);
  if (dims.every((p) => Math.abs(p) < 1e-12)) return tidyComplex(value as Scalar);
  let u: Unit | undefined;
  dims.forEach((p, i) => {
    if (Math.abs(p) < 1e-12) return;
    const atom = math.pow(math.unit(1, BASE_SYMBOLS[i]), p) as Unit;
    u = u ? (math.multiply(u, atom) as Unit) : atom;
  });
  return tidyComplex(math.multiply(u!, value as number) as Scalar);
}

export function checkSquare(a: Matrix, fn: string): void {
  if (a.length !== a[0].length) throw new CalcError(M().matrixSquare(fn, a.length, a[0].length));
}

/** Row and column units of a matrix whose units fit together, or an error. */
function rowColDims(a: Matrix, fn: string): { row: Dims[]; col: Dims[] } {
  const d = a.map((r) => r.map((x) => dimsOf(x)));
  const row = d.map((r) => r[0]);
  const col = d[0].map((x) => x.map((p, k) => p - d[0][0][k]));
  for (let i = 0; i < d.length; i++) {
    for (let j = 0; j < d[i].length; j++) {
      const expected = row[i].map((p, k) => p + col[j][k]);
      if (!sameDims(d[i][j], expected)) throw new CalcError(M().matrixUnits(fn));
    }
  }
  return { row, col };
}

/** LU-style elimination on an equilibrated copy. Returns the solution of A·X = B (columns of B), and det(A). */
function eliminate(a: Matrix, rhs: C[][], fn: string): { x: C[][]; det: C } {
  const n = a.length;
  const A = a.map((r) => r.map((s) => siParts(s)));
  const B = rhs.map((r) => r.slice());
  // Scale rows, then columns, so that the largest entry of each is 1.
  const rs = A.map((r) => 1 / Math.max(...r.map(abs)));
  if (rs.some((s) => !Number.isFinite(s))) throw new CalcError(M().matrixSingular(fn));
  A.forEach((r, i) => r.forEach((x, j) => (r[j] = scaleC(x, rs[i]))));
  B.forEach((r, i) => r.forEach((x, j) => (r[j] = scaleC(x, rs[i]))));
  const cs = A[0].map((_, j) => 1 / Math.max(...A.map((r) => abs(r[j]))));
  if (cs.some((s) => !Number.isFinite(s))) throw new CalcError(M().matrixSingular(fn));
  A.forEach((r) => r.forEach((x, j) => (r[j] = scaleC(x, cs[j]))));
  let det: C = { re: 1, im: 0 };
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (abs(A[i][k]) > abs(A[p][k])) p = i;
    if (abs(A[p][k]) < 1e-12) throw new CalcError(M().matrixSingular(fn));
    if (p !== k) {
      [A[p], A[k]] = [A[k], A[p]];
      [B[p], B[k]] = [B[k], B[p]];
      det = scaleC(det, -1);
    }
    det = mul(det, A[k][k]);
    for (let i = k + 1; i < n; i++) {
      const f = div(A[i][k], A[k][k]);
      for (let j = k; j < n; j++) A[i][j] = sub(A[i][j], mul(f, A[k][j]));
      for (let j = 0; j < B[i].length; j++) B[i][j] = sub(B[i][j], mul(f, B[k][j]));
    }
  }
  const x: C[][] = Array.from({ length: n }, () => []);
  for (let col = 0; col < (B[0]?.length ?? 0); col++) {
    for (let i = n - 1; i >= 0; i--) {
      let s = B[i][col];
      for (let j = i + 1; j < n; j++) s = sub(s, mul(A[i][j], x[j][col]));
      x[i][col] = div(s, A[i][i]);
    }
  }
  // Undo the column scaling (x = C·y) and the scaling in the determinant.
  x.forEach((r, i) => r.forEach((v, j) => (r[j] = scaleC(v, cs[i]))));
  const scaleProduct = rs.reduce((p, s) => p * s, 1) * cs.reduce((p, s) => p * s, 1);
  return { x, det: scaleC(det, 1 / scaleProduct) };
}

export function determinant(a: Matrix): Scalar {
  checkSquare(a, 'det');
  const { row, col } = rowColDims(a, 'det');
  let det: C;
  try {
    det = eliminate(a, a.map(() => []), 'det').det;
  } catch (e) {
    if (!(e instanceof CalcError)) throw e;
    det = { re: 0, im: 0 }; // singular: the determinant is 0
  }
  // The unit: the product of the diagonal entries' own units (mS·mS, not s⁶·A⁴/(kg²·m⁴)).
  let unit: Unit | undefined;
  for (let i = 0; i < a.length; i++) {
    const x = a[i][i];
    if (!isUnit(x) || dimsOf(x).every((p) => p === 0)) continue;
    const one = math.unit(1, x.formatUnits());
    unit = unit ? (math.multiply(unit, one) as Unit) : one;
  }
  const dims = row.reduce((acc, r, i) => acc.map((p, k) => p + r[k] + col[i][k]), row[0].map(() => 0));
  if (!unit || !sameDims(dimsOf(unit), dims)) return withDims(det, dims);
  const si = unit.toSI().toNumber();
  const value: number | math.Complex = det.im === 0 ? det.re / si : math.complex(det.re / si, det.im / si);
  return tidyComplex(math.multiply(unit, value as number) as Scalar);
}

export function inverse(a: Matrix): Matrix {
  checkSquare(a, 'inv');
  const { row, col } = rowColDims(a, 'inv');
  const n = a.length;
  const identity = Array.from({ length: n }, (_r, i) => Array.from({ length: n }, (_c, j) => ({ re: i === j ? 1 : 0, im: 0 })));
  const { x } = eliminate(a, identity, 'inv');
  // Entry (j, i) of the inverse has one over the unit of entry (i, j) of A.
  return x.map((r, j) => r.map((v, i) => withDims(v, row[i].map((p, k) => -(p + col[j][k])))));
}

/** Solve A·x = b. */
export function linsolve(a: Matrix, b: Scalar[]): Scalar[] {
  checkSquare(a, 'linsolve');
  if (b.length !== a.length) throw new CalcError(M().linsolveLength(a.length, b.length));
  const { row, col } = rowColDims(a, 'linsolve');
  // bᵢ must have the unit of row i times one common unit: the unit of x is then bᵢ / Aᵢⱼ.
  const bd = b.map((s) => dimsOf(s));
  const extra = bd[0].map((p, k) => p - row[0][k]);
  bd.forEach((d, i) => {
    if (!sameDims(d, row[i].map((p, k) => p + extra[k]))) throw new CalcError(M().linsolveUnits);
  });
  const { x } = eliminate(a, b.map((s) => [siParts(s)]), 'linsolve');
  return x.map((r, j) => withDims(r[0], extra.map((p, k) => p - col[j][k])));
}

/** Solve a system given as numbers in SI: A (n×n) · x = b. Used by "solve ... for x, y". */
export function solveNumbers(a: C[][], b: C[]): C[] {
  const asMatrix: Matrix = a.map((r) => r.map((z) => (z.im === 0 ? z.re : (math.complex(z.re, z.im) as unknown as Scalar))));
  return eliminate(asMatrix, b.map((z) => [z]), 'solve').x.map((r) => r[0]);
}
