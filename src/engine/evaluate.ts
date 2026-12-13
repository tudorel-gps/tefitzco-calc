// Evaluating one expression.
//
// math.js parses the text into a tree; we walk that tree ourselves rather
// than calling math.js's evaluate(). That gives us:
//   - names resolve only to variables and constants (never silently to a unit),
//   - a dimension check before every + and -, with a plain-language error,
//   - our own function list and argument checks,
//   - element-wise vectors, and user-defined functions.

import { M } from './messages';
import type { MathNode, Unit } from 'mathjs';
import {
  math,
  type Scalar,
  type Value,
  type Matrix,
  isUnit,
  isVector,
  isMatrix,
  isDimensionless,
  dimsOf,
  sameDims,
  describeKind,
  isUnitName,
  normalizeUnitText,
  prettyUnitText,
  findDimension,
} from './units';
import { rewriteLiterals, UNIT_CALL_PREFIX, type Literal } from './literals';
import { formatValue, type ComplexForm } from './format';
import { CONSTANTS } from './constants';
import type { DataTable } from './csv';
import { fitLine } from './fit';
import {
  isComplexScalar,
  tidyComplex,
  siParts,
  realPart,
  imagPart,
  conjugate,
  phaseDegrees,
  fromPolar,
  isZeroScalar,
} from './complex';
import { perturbed, type UncertainInfo } from './uncertain';
import { determinant, inverse, linsolve, checkSquare, withDims } from './matrix';
import { integrate, differentiate, extremum, interpolate, NumericError, type C } from './numeric';
import { fitLineNumbers } from './fit';
import { closestName } from './suggest';

/** An error meant to be shown to the person as-is. */
export class CalcError extends Error {}

/** A function defined in the notebook: f(x) = x^2 + 1. */
export interface UserFunction {
  name: string;
  params: string[];
  parsed: Parsed;
  /** Variables and functions visible where it was defined (lines above). */
  scope: Map<string, Value>;
  functions: Map<string, UserFunction>;
  tables?: Map<string, DataTable>;
  /** Uncertainties of the variables it sees. */
  uncertain?: Map<string, UncertainInfo>;
}

export interface EvalContext {
  /** Variables defined on lines above. */
  scope: Map<string, Value>;
  /** User functions defined on lines above. */
  functions?: Map<string, UserFunction>;
  /** Names that are assigned further down (for a helpful hint). */
  definedBelow?: Map<string, number>;
  /** Names whose own line failed, with that line number (1-based). */
  failed?: Map<string, number>;
  /** Data tables (imported CSV), used as name.column. */
  tables?: Map<string, DataTable>;
  /** Variables that carry an uncertainty (their value in `scope` is the best estimate). */
  uncertain?: Map<string, UncertainInfo>;
  /** Names the uncertainty sources ("±") of the line being evaluated. */
  lineId?: string;
}

/** An expression after parsing: the tree plus the quantity literals it uses. */
export interface Parsed {
  tree: MathNode;
  literals: Map<string, Literal>;
  /** Unit text after "to", normalized ("m/s"), if any. */
  target?: string;
  /** "to polar" or "to rect": how to write a complex result. */
  form?: ComplexForm;
  /** "... with monte carlo": propagate uncertainty by simulation. */
  monteCarlo?: boolean;
}

const MAX_VECTOR = 1000;

// ---- helpers ----------------------------------------------------------------

function show(v: Value): string {
  return formatValue(v);
}

export function described(v: Value): string {
  if (Array.isArray(v)) return describeKind(v);
  const kind = isUnit(v) && !isDimensionless(v) ? describeKind(v) : isComplexScalar(v) ? M().complexNumber : M().plainNumber;
  return `${kind} (${show(v)})`;
}

function mapValue(v: Value, f: (s: Scalar) => Scalar): Value {
  if (isMatrix(v)) return v.map((r) => r.map(f));
  return isVector(v) ? v.map(f) : f(v);
}

/** Every scalar in a value, in reading order. */
function scalarsOf(v: Value): Scalar[] {
  if (isMatrix(v)) return v.flat();
  return isVector(v) ? v : [v];
}

/**
 * Units that cancel out become plain numbers (5 V / 2 mV = 2500), and a
 * complex result with nothing imaginary left becomes real.
 */
function normalize(v: Value): Value {
  return mapValue(v, (s) => {
    const t = tidyComplex(s);
    if (!isUnit(t) || !isDimensionless(t)) return t;
    return tidyComplex(t.toSI().toNumeric() as unknown as Scalar);
  });
}

function checkFinite(v: Value, what: string): Value {
  for (const s of scalarsOf(v)) {
    const { re, im } = siParts(s);
    if (Number.isNaN(re) || Number.isNaN(im)) throw new CalcError(M().noRealResult(what));
    if (!Number.isFinite(re) || !Number.isFinite(im)) throw new CalcError(M().infinite(what));
  }
  return v;
}

/** Stop a complex value where only real numbers make sense (ordering, plotting, fitting). */
export function realOnly(s: Scalar): void {
  if (isComplexScalar(s)) throw new CalcError(M().needsReal(show(s)));
}

function scalarOnly(v: Value, fn: string): Scalar {
  if (Array.isArray(v)) throw new CalcError(M().needsSingle(fn, describeKind(v)));
  return v;
}

function plainNumber(v: Scalar, fn: string): number {
  realOnly(v);
  if (!isUnit(v)) return v as number;
  if (isDimensionless(v)) return v.toSI().toNumber();
  throw new CalcError(M().needsPlain(fn, described(v)));
}

function angleOrNumber(v: Scalar, fn: string): Scalar {
  realOnly(v);
  if (!isUnit(v)) return v;
  if (isDimensionless(v)) return v.toSI().toNumber();
  if (findDimension(dimsOf(v))?.name === 'angle') return v;
  throw new CalcError(M().needsAngle(fn, described(v)));
}

function sameKind(args: Scalar[], fn: string): void {
  for (const a of args.slice(1)) {
    if (!sameDims(dimsOf(args[0]), dimsOf(a))) {
      throw new CalcError(M().needsSameKind(fn, described(args[0]), described(a)));
    }
  }
}

export function toSINumber(v: Scalar): number {
  realOnly(v);
  return isUnit(v) ? v.toSI().toNumber() : (v as number);
}

function rad(x: number): Unit {
  return math.unit(x, 'rad');
}

function arity(fn: string, args: Value[], n: number): void {
  if (args.length !== n) {
    throw new CalcError(M().arity(fn, n, args.length));
  }
}

/** All arguments as one flat list: sum(1, 2, 3) and sum([1, 2, 3]) are the same. */
function flatten(args: Value[], fn: string): Scalar[] {
  const out = args.flatMap(scalarsOf);
  if (!out.length) throw new CalcError(M().atLeastOne(fn));
  return out;
}

// ---- arithmetic on scalars and vectors ---------------------------------------

function addOrSubtract(op: 'add' | 'subtract', a: Scalar, b: Scalar): Scalar {
  if (!sameDims(dimsOf(a), dimsOf(b))) {
    let msg = op === 'subtract' ? M().cantSubtract(described(b), described(a)) : M().cantAdd(described(a), described(b));
    const bare = !isUnit(a) ? a : !isUnit(b) ? b : undefined;
    if (bare !== undefined) msg += M().forgotUnit(show(bare));
    throw new CalcError(msg);
  }
  if (typeof a === 'number' && typeof b === 'number') return op === 'add' ? a + b : a - b;
  return (op === 'add' ? math.add(a as Unit, b as Unit) : math.subtract(a as Unit, b as Unit)) as Scalar;
}

function scalarOp(fn: string, op: string, a: Scalar, b: Scalar): Scalar {
  switch (fn) {
    case 'add':
    case 'subtract':
      return addOrSubtract(fn, a, b);
    case 'multiply':
      return math.multiply(a as Unit, b as Unit) as Scalar;
    case 'divide':
      if (isZeroScalar(b)) throw new CalcError(M().divisionByZero);
      return math.divide(a as Unit, b as Unit) as Scalar;
    case 'pow': {
      if (isUnit(b) && !isDimensionless(b)) {
        throw new CalcError(M().powerPlain(described(b)));
      }
      if (isComplexScalar(b)) {
        // e^(jθ) and the like: a complex power of a plain number.
        if (isUnit(a) && !isDimensionless(a)) throw new CalcError(M().complexPowerUnit(described(a)));
        const z = siParts(b);
        return math.pow(siParts(a).im === 0 ? siParts(a).re : (a as number), math.complex(z.re, z.im)) as Scalar;
      }
      return math.pow(a as Unit, toSINumber(b)) as Scalar;
    }
    default:
      throw new CalcError(M().operatorUnsupported(op));
  }
}

/** Apply a two-value operation element by element (a scalar is used with every element). */
function broadcast(a: Value, b: Value, f: (x: Scalar, y: Scalar) => Scalar): Value {
  if (isVector(a) && isVector(b)) {
    if (a.length !== b.length) {
      throw new CalcError(M().vectorLengths(a.length, b.length));
    }
    return a.map((x, i) => f(x, b[i]));
  }
  if (isVector(a)) return a.map((x) => f(x, b as Scalar));
  if (isVector(b)) return b.map((y) => f(a as Scalar, y));
  return f(a as Scalar, b as Scalar);
}

function operate(fn: string, op: string, args: Value[]): Value {
  const [a, b] = args;
  switch (fn) {
    case 'unaryMinus':
      return mapValue(a, (s) => math.unaryMinus(s as Unit) as Scalar);
    case 'unaryPlus':
      return a;
    default:
      if (isMatrix(a) || isMatrix(b)) return matrixOperate(fn, op, a, b);
      return broadcast(a, b, (x, y) => scalarOp(fn, op, x as Scalar, y as Scalar));
  }
}

// ---- matrices -------------------------------------------------------------------

function dot(row: Scalar[], col: Scalar[]): Scalar {
  return row.map((x, k) => scalarOp('multiply', '*', x, col[k])).reduce((s, t) => addOrSubtract('add', s, t));
}

function matmul(a: Matrix, b: Matrix): Matrix {
  if (a[0].length !== b.length) throw new CalcError(M().matrixShapes('multiply', describeKind(a), describeKind(b)));
  return a.map((row) => b[0].map((_, j) => dot(row, b.map((r) => r[j]))));
}

export function identityMatrix(n: number): Matrix {
  return Array.from({ length: n }, (_r, i) => Array.from({ length: n }, (_c, j) => (i === j ? 1 : 0)));
}

/**
 * + − between matrices of one size (or with a single value); * is the
 * matrix product (a vector counts as a column on the right, a row on the
 * left); / by a single value; ^ by a whole number for a square matrix.
 */
function matrixOperate(fn: string, op: string, a: Value, b: Value): Value {
  const elementwise = (f: (x: Scalar, y: Scalar) => Scalar): Value => {
    if (isMatrix(a) && isMatrix(b)) {
      if (a.length !== b.length || a[0].length !== b[0].length) {
        throw new CalcError(M().matrixShapes(fn === 'subtract' ? 'subtract' : 'add', describeKind(a), describeKind(b)));
      }
      return a.map((r, i) => r.map((x, j) => f(x, b[i][j])));
    }
    if (isVector(a) || isVector(b)) throw new CalcError(M().matrixShapes(fn === 'subtract' ? 'subtract' : 'add', describeKind(a), describeKind(b)));
    return isMatrix(a) ? a.map((r) => r.map((x) => f(x, b as Scalar))) : (b as Matrix).map((r) => r.map((y) => f(a as Scalar, y)));
  };
  switch (fn) {
    case 'add':
    case 'subtract':
      return elementwise((x, y) => addOrSubtract(fn, x, y));
    case 'multiply': {
      if (isMatrix(a) && isMatrix(b)) return matmul(a, b);
      if (isMatrix(a) && isVector(b)) {
        if (a[0].length !== b.length) throw new CalcError(M().matrixShapes('multiply', describeKind(a), describeKind(b)));
        return a.map((row) => dot(row, b));
      }
      if (isVector(a) && isMatrix(b)) {
        if (a.length !== b.length) throw new CalcError(M().matrixShapes('multiply', describeKind(a), describeKind(b)));
        return b[0].map((_, j) => dot(a, b.map((r) => r[j])));
      }
      return elementwise((x, y) => scalarOp('multiply', '*', x, y));
    }
    case 'divide':
      if (isMatrix(b)) throw new CalcError(M().matrixDivide);
      return elementwise((x, y) => scalarOp('divide', '/', x, y));
    case 'pow': {
      const m = a as Matrix;
      if (!isMatrix(a) || Array.isArray(b) || typeof b !== 'number' || !Number.isInteger(b)) throw new CalcError(M().matrixPower);
      checkSquare(m, '^');
      const base = b < 0 ? inverse(m) : m;
      let out: Matrix = identityMatrix(m.length);
      for (let k = 0; k < Math.abs(b); k++) out = matmul(out, base);
      return out;
    }
    default:
      throw new CalcError(M().operatorUnsupported(op));
  }
}

function matrixArg(v: Value, fn: string): Matrix {
  if (!isMatrix(v)) throw new CalcError(M().needsMatrix(fn, described(v)));
  return v;
}

// ---- functions --------------------------------------------------------------

type Fn = (args: Value[], name: string) => Value;

/** A one-value function that works on each element of a vector. */
const each = (f: (x: Scalar, name: string) => Scalar): Fn => (args, name) => {
  arity(name, args, 1);
  return mapValue(args[0], (s) => f(s, name));
};

const trig = (f: (x: Scalar) => number): Fn => each((x, n) => f(angleOrNumber(x, n)));
const real = (f: (x: number) => number): Fn => each((x, n) => f(plainNumber(x, n)));

function pick(args: Value[], name: string, better: (a: number, b: number) => boolean): Value {
  const all = flatten(args, name);
  sameKind(all, name);
  return all.reduce((best, v) => (better(toSINumber(v), toSINumber(best)) ? v : best));
}

function sum(args: Value[], name: string): Scalar {
  const all = flatten(args, name);
  sameKind(all, name);
  return all.reduce((acc, v) => addOrSubtract('add', acc, v));
}

/** Never called: these names are handled before their arguments are worked out. */
function formOnly(_args: Value[], name: string): Value {
  throw new CalcError(M().formVariable(name));
}

function vectorArg(v: Value, fn: string): Scalar[] {
  if (!isVector(v)) throw new CalcError(M().needsVector(fn, described(v)));
  return v;
}

/** Turn a list of rows (vectors) into a matrix, checking they have one length. */
function toMatrix(rows: Value[]): Matrix {
  if (!rows.every(isVector)) throw new CalcError(M().nestedVectors);
  const n = (rows[0] as Scalar[]).length;
  if (!rows.every((r) => (r as Scalar[]).length === n)) throw new CalcError(M().matrixRows);
  return rows as Matrix;
}

export const FUNCTIONS: Record<string, Fn> = {
  sqrt: each((x) => {
    // A negative number has no real root; say how to ask for the imaginary one.
    if (typeof x === 'number' && x < 0) throw new CalcError(`${M().noRealResult(`sqrt(${show(x)})`)}${M().sqrtNegative(show(-x))}`);
    return math.sqrt(x as number) as Scalar;
  }),
  abs: each((x) => math.abs(x as number) as Scalar),
  sin: trig((x) => math.sin(x as number) as number),
  cos: trig((x) => math.cos(x as number) as number),
  tan: trig((x) => math.tan(x as number) as number),
  asin: each((x, n) => rad(Math.asin(plainNumber(x, n)))),
  acos: each((x, n) => rad(Math.acos(plainNumber(x, n)))),
  atan: each((x, n) => rad(Math.atan(plainNumber(x, n)))),
  sinh: real(Math.sinh),
  cosh: real(Math.cosh),
  tanh: real(Math.tanh),
  exp: each((x, n) => (isComplexScalar(x) && !isUnit(x) ? (math.exp(x as number) as Scalar) : Math.exp(plainNumber(x, n)))),
  ln: real(Math.log),
  log: real(Math.log10),
  log10: real(Math.log10),
  log2: real(Math.log2),
  round: real(Math.round),
  floor: real(Math.floor),
  ceil: real(Math.ceil),
  atan2: (args, name) => {
    arity(name, args, 2);
    const [y, x] = args.map((a) => scalarOnly(a, name));
    sameKind([y, x], name);
    return rad(Math.atan2(toSINumber(y), toSINumber(x)));
  },
  min: (args, name) => pick(args, name, (a, b) => a < b),
  max: (args, name) => pick(args, name, (a, b) => a > b),
  sum: (args, name) => sum(args, name),
  mean: (args, name) => scalarOp('divide', '/', sum(args, name), flatten(args, name).length),
  length: (args, name) => {
    arity(name, args, 1);
    return Array.isArray(args[0]) ? args[0].length : 1;
  },

  // statistics and tables of numbers
  prod: (args, name) => flatten(args, name).reduce((acc, v) => scalarOp('multiply', '*', acc, v)),
  median: (args, name) => {
    const all = flatten(args, name);
    sameKind(all, name);
    all.forEach(realOnly);
    const sorted = [...all].sort((p, q) => toSINumber(p) - toSINumber(q));
    const m = sorted.length >> 1;
    return sorted.length % 2 ? sorted[m] : scalarOp('divide', '/', addOrSubtract('add', sorted[m - 1], sorted[m]), 2);
  },
  std: (args, name) => {
    // Sample standard deviation: s² = Σ (xᵢ − x̄)² / (n − 1).
    const all = flatten(args, name);
    sameKind(all, name);
    all.forEach(realOnly);
    if (all.length < 2) throw new CalcError(M().stdTwo);
    const xs = all.map(toSINumber);
    const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
    const s = Math.sqrt(xs.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (xs.length - 1));
    return withDims({ re: s, im: 0 }, [...dimsOf(all[0])]);
  },
  rsquared: (args, name) => {
    arity(name, args, 2);
    const x = vectorArg(args[0], name);
    const y = vectorArg(args[1], name);
    x.forEach(realOnly);
    y.forEach(realOnly);
    return fitLineNumbers(x.map(toSINumber), y.map(toSINumber)).r2;
  },
  interp: (args, name) => {
    // interp(xs, ys, x): straight lines between the points of a table.
    arity(name, args, 3);
    const xs = vectorArg(args[0], name);
    const ys = vectorArg(args[1], name);
    if (xs.length !== ys.length) throw new CalcError(M().fitCount(xs.length, ys.length));
    if (xs.length < 2) throw new CalcError(M().interpTwo);
    sameKind(xs, name);
    sameKind(ys, name);
    xs.forEach(realOnly);
    let xn = xs.map(toSINumber);
    let yz = ys.map((v) => siParts(v));
    if (xn[0] > xn[xn.length - 1]) {
      xn = [...xn].reverse();
      yz = [...yz].reverse();
    }
    if (xn.some((v, i) => i > 0 && v <= xn[i - 1])) throw new CalcError(M().interpOrder);
    const yDims = [...dimsOf(ys[0])];
    return mapValue(args[2], (x) => {
      if (!sameDims(dimsOf(x), dimsOf(xs[0]))) throw new CalcError(M().needsSameKind(name, described(xs[0]), described(x)));
      const z = interpolate(xn, yz, toSINumber(x));
      if (!z) throw new CalcError(M().interpOutside(show(x), show(xs[0]), show(xs[xs.length - 1])));
      return withDims(z, yDims);
    });
  },
  trapz: (args, name) => {
    // trapz(x, y): area under measured points, (x₂ − x₁)·(y₁ + y₂)/2 summed.
    arity(name, args, 2);
    const x = vectorArg(args[0], name);
    const y = vectorArg(args[1], name);
    if (x.length !== y.length) throw new CalcError(M().fitCount(x.length, y.length));
    if (x.length < 2) throw new CalcError(M().interpTwo);
    sameKind(x, name);
    sameKind(y, name);
    x.forEach(realOnly);
    const xn = x.map(toSINumber);
    const yz = y.map((v) => siParts(v));
    let re = 0;
    let im = 0;
    for (let i = 1; i < x.length; i++) {
      re += ((xn[i] - xn[i - 1]) * (yz[i].re + yz[i - 1].re)) / 2;
      im += ((xn[i] - xn[i - 1]) * (yz[i].im + yz[i - 1].im)) / 2;
    }
    return withDims({ re, im }, [...dimsOf(y[0])].map((p, i) => p + dimsOf(x[0])[i]));
  },

  // functions of a formula (worked out in SPECIAL_FORMS; listed here so the names are known)
  integral: formOnly,
  derivative: formOnly,
  maxof: formOnly,
  minof: formOnly,
  argmax: formOnly,
  argmin: formOnly,
  sumof: formOnly,
  prodof: formOnly,

  // matrices
  transpose: (args, name) => {
    arity(name, args, 1);
    const a = args[0];
    if (isVector(a)) return a.map((x) => [x]); // a row becomes a column
    const m = matrixArg(a, name);
    const t = m[0].map((_, j) => m.map((r) => r[j]));
    return t[0].length === 1 ? t.map((r) => r[0]) : t;
  },
  inv: (args, name) => {
    arity(name, args, 1);
    return inverse(matrixArg(args[0], name));
  },
  det: (args, name) => {
    arity(name, args, 1);
    return determinant(matrixArg(args[0], name));
  },
  trace: (args, name) => {
    arity(name, args, 1);
    const m = matrixArg(args[0], name);
    checkSquare(m, name);
    return m.map((r, i) => r[i]).reduce((s, x) => addOrSubtract('add', s, x));
  },
  identity: (args, name) => {
    arity(name, args, 1);
    const n = args[0];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 50) throw new CalcError(M().identitySize);
    return identityMatrix(n);
  },
  linsolve: (args, name) => {
    arity(name, args, 2);
    return linsolve(matrixArg(args[0], name), vectorArg(args[1], name));
  },
  dot: (args, name) => {
    arity(name, args, 2);
    const [a, b] = args.map((v) => vectorArg(v, name));
    if (a.length !== b.length) throw new CalcError(M().dotLengths(a.length, b.length));
    return sum(a.map((x, i) => scalarOp('multiply', '*', x, b[i])), name);
  },
  cross: (args, name) => {
    arity(name, args, 2);
    const [a, b] = args.map((v) => vectorArg(v, name));
    if (a.length !== 3 || b.length !== 3) throw new CalcError(M().cross3);
    const m = (x: Scalar, y: Scalar) => scalarOp('multiply', '*', x, y);
    const s = (x: Scalar, y: Scalar) => addOrSubtract('subtract', x, y);
    return [s(m(a[1], b[2]), m(a[2], b[1])), s(m(a[2], b[0]), m(a[0], b[2])), s(m(a[0], b[1]), m(a[1], b[0]))];
  },
  slope: (args, name) => {
    arity(name, args, 2);
    return fitLine(vectorArg(args[0], name), vectorArg(args[1], name)).slope;
  },
  intercept: (args, name) => {
    arity(name, args, 2);
    return fitLine(vectorArg(args[0], name), vectorArg(args[1], name)).intercept;
  },
  norm: (args, name) => {
    arity(name, args, 1);
    const v = vectorArg(args[0], name).map((x) => math.abs(x as number) as Scalar);
    return math.sqrt(sum(v.map((x) => scalarOp('multiply', '*', x, x)), name) as number) as Scalar;
  },

  // complex numbers and phasors
  re: each((x) => realPart(x)),
  im: each((x) => imagPart(x)),
  conj: each((x) => conjugate(x)),
  arg: each((x) => math.unit(phaseDegrees(x), 'deg')),
  phase: each((x) => math.unit(phaseDegrees(x), 'deg')),
  polar: (args, name) => {
    arity(name, args, 2);
    return broadcast(args[0], args[1], (mag, angle) => {
      realOnly(mag);
      const a = angleOrNumber(angle, name);
      return fromPolar(mag, isUnit(a) ? a.toNumber('rad') : (a as number));
    });
  },
  ZL: (args, name) => {
    arity(name, args, 2);
    return broadcast(args[0], args[1], (l, f) => reactance(l, f, 'inductance'));
  },
  ZC: (args, name) => {
    arity(name, args, 2);
    return broadcast(args[0], args[1], (c, f) => reactance(c, f, 'capacitance'));
  },
  series: (args, name) => sum(args, name),
  parallel: (args, name) => {
    const all = flatten(args, name);
    sameKind(all, name);
    // A short (0 Ω) in parallel with anything is a short.
    const zero = all.find(isZeroScalar);
    if (zero !== undefined) return zero;
    const reciprocal = sum(all.map((z) => scalarOp('divide', '/', 1, z)), name);
    if (isZeroScalar(reciprocal)) throw new CalcError(M().parallelInfinite);
    return scalarOp('divide', '/', 1, reciprocal);
  },
};

/**
 * ZL(L, f) = jωL and ZC(C, f) = 1/(jωC), with ω = 2πf. The second argument
 * may be a frequency (Hz) or an angular frequency (rad/s): math.js keeps the
 * angle in the units, so the two can be told apart.
 */
function reactance(part: Scalar, freq: Scalar, kind: 'inductance' | 'capacitance'): Scalar {
  realOnly(part);
  realOnly(freq);
  const partKind = isUnit(part) ? findDimension(dimsOf(part))?.name : 'plain';
  const freqKind = isUnit(freq) ? findDimension(dimsOf(freq))?.name : 'plain';
  const plain = partKind === 'plain' && freqKind === 'plain';
  const okPart = partKind === kind;
  const okFreq = freqKind === 'frequency' || freqKind === 'angular speed';
  if (!plain && !(okPart && okFreq)) throw new CalcError(kind === 'inductance' ? M().zlArgs : M().zcArgs);
  // ω in rad/s; an angle carried in the unit is dropped (Ω, not Ω·rad).
  const omega = freqKind === 'angular speed' ? (freq as Unit).toNumber('rad/s') : 2 * Math.PI * toSINumber(freq);
  const p = plain ? (part as number) : toSINumber(part);
  if (omega === 0 && kind === 'capacitance') throw new CalcError(M().divisionByZero);
  const x = kind === 'inductance' ? omega * p : -1 / (omega * p);
  if (!Number.isFinite(x)) throw new CalcError(M().divisionByZero);
  const z = math.complex(0, x);
  return plain ? z : (math.unit(z as unknown as number, 'ohm') as Scalar);
}

// ---- the tree walk ----------------------------------------------------------

interface Walk {
  ctx: EvalContext;
  literals: Map<string, Literal>;
}

function symbol(name: string, w: Walk): Value {
  const lit = w.literals.get(name);
  if (lit) return lit.value;
  const v = w.ctx.scope.get(name);
  if (v !== undefined) {
    const info = w.ctx.uncertain?.get(name);
    return info ? perturbed(info) : v;
  }
  const table = w.ctx.tables?.get(name);
  if (table) {
    throw new CalcError(M().isTable(name, table.columns[0].name, table.columns.map((c) => c.name).join(', ')));
  }
  if (name in CONSTANTS) return CONSTANTS[name].value;

  const failedAt = w.ctx.failed?.get(name);
  if (failedAt !== undefined) throw new CalcError(M().failedAbove(name, failedAt));
  const below = w.ctx.definedBelow?.get(name);
  if (below !== undefined) {
    throw new CalcError(M().definedBelow(name, below));
  }
  if (name in FUNCTIONS || w.ctx.functions?.has(name)) throw new CalcError(M().isFunction(name));
  if (isUnitName(normalizeUnitText(name))) {
    throw new CalcError(M().undefinedUnit(name, prettyUnitText(name)));
  }
  // 3 + 4i: the imaginary unit is j here (i is usually a current), so say so instead of "define i = 10".
  if (name === 'i') throw new CalcError(M().imaginaryI());
  const near = closestName(name, [...w.ctx.scope.keys(), ...Object.keys(CONSTANTS), ...(w.ctx.tables?.keys() ?? [])]);
  throw new CalcError(M().undefinedName(name) + (near ? M().didYouMean(near) : ''));
}

function callUser(f: UserFunction, args: Value[]): Value {
  arity(f.name, args, f.params.length);
  const scope = new Map(f.scope);
  f.params.forEach((p, i) => scope.set(p, args[i]));
  try {
    const uncertain = new Map(f.uncertain);
    f.params.forEach((p) => uncertain.delete(p));
    const ctx: EvalContext = { scope, functions: f.functions, tables: f.tables, uncertain, lineId: `${f.name}()` };
    return walk(f.parsed.tree, { ctx, literals: f.parsed.literals });
  } catch (e) {
    if (e instanceof CalcError) throw new CalcError(M().inFunction(`${f.name}(${f.params.join(', ')})`, e.message));
    throw e;
  }
}

function range(start: Value, end: Value, step: Value | undefined): Value {
  const [a, b] = [scalarOnly(start, 'range'), scalarOnly(end, 'range')];
  let s: Scalar;
  if (step !== undefined) s = scalarOnly(step, 'range');
  else if (isUnit(a)) s = math.unit(1, a.formatUnits());
  else s = 1;
  sameKind([a, b, s], 'A range start:step:end');
  const [na, nb, ns] = [a, b, s].map(toSINumber);
  if (ns === 0) throw new CalcError(M().rangeStepZero);
  const count = Math.floor((nb - na) / ns + 1e-9) + 1;
  if (count < 1) throw new CalcError(M().rangeEmpty);
  if (count > MAX_VECTOR) throw new CalcError(M().rangeTooBig(count, MAX_VECTOR));
  return Array.from({ length: count }, (_, i) => normalize(scalarOp('add', '+', a, scalarOp('multiply', '*', s, i))) as Scalar);
}

/** meas.V: one column of a data table, as a vector. */
function column(objNode: MathNode, col: string, w: Walk): Value {
  const name = objNode.type === 'SymbolNode' ? (objNode as unknown as { name: string }).name : '';
  const table = name && !w.ctx.scope.has(name) ? w.ctx.tables?.get(name) : undefined;
  if (!table) {
    if (name && !w.ctx.scope.has(name) && !(name in CONSTANTS)) symbol(name, w); // throws the usual "not defined" help
    throw new CalcError(M().notATable(name));
  }
  const c = table.columns.find((k) => k.name === col);
  if (!c) throw new CalcError(M().noColumn(name, col, table.columns.map((k) => k.name).join(', ')));
  return c.values;
}

function walk(node: MathNode, w: Walk): Value {
  const n = node as unknown as Record<string, unknown>;
  switch (node.type) {
    case 'ConstantNode': {
      if (typeof n.value !== 'number') throw new CalcError(M().onlyNumbers);
      return n.value;
    }
    case 'SymbolNode':
      return symbol(n.name as string, w);
    case 'ParenthesisNode':
      return walk(n.content as MathNode, w);
    case 'OperatorNode': {
      const args = (n.args as MathNode[]).map((a) => walk(a, w));
      try {
        return checkFinite(normalize(operate(n.fn as string, n.op as string, args)), M().thisCalculation);
      } catch (e) {
        if (e instanceof CalcError) throw e;
        throw new CalcError(M().cantUseOperator(String(n.op), args.map(described)));
      }
    }
    case 'FunctionNode': {
      const name = (n.fn as { name?: string }).name ?? '';
      const form = SPECIAL_FORMS[name];
      if (form && !w.ctx.functions?.has(name)) {
        const r = form(n.args as MathNode[], w, name);
        return checkFinite(normalize(r), name);
      }
      const args = (n.args as MathNode[]).map((a) => walk(a, w));
      if (name.startsWith(UNIT_CALL_PREFIX) && w.literals.has(name)) {
        // "[1, 2] kΩ": give every element the unit.
        const unit = w.literals.get(name)!.value;
        return normalize(mapValue(args[0], (s) => scalarOp('multiply', '*', s, unit)));
      }
      if (name.startsWith(PM_PREFIX)) return plusMinus(name, args, w);
      if (name === 'table') throw new CalcError(M().tableWholeLine);
      const builtin = FUNCTIONS[name];
      const user = w.ctx.functions?.get(name);
      if (!builtin && !user) {
        if (w.ctx.scope.has(name)) throw new CalcError(M().varNotFunction(name));
        const failedAt = w.ctx.failed?.get(name);
        if (failedAt !== undefined) throw new CalcError(M().fnFailedAbove(name, failedAt));
        const below = w.ctx.definedBelow?.get(name);
        if (below !== undefined) throw new CalcError(M().fnDefinedBelow(name, below));
        const near = closestName(name, [...Object.keys(FUNCTIONS), ...(w.ctx.functions?.keys() ?? [])]);
        throw new CalcError(M().noFunction(name) + (near ? M().didYouMean(`${near}()`) : ''));
      }
      if (user) return checkFinite(normalize(callUser(user, args)), `${name}(${args.map(show).join(', ')})`);
      let r: Value;
      try {
        r = builtin(args, name);
      } catch (e) {
        if (e instanceof CalcError) throw e;
        throw new CalcError(M().fnCantUse(name, args.map(described)));
      }
      return checkFinite(normalize(r), `${name}(${args.map(show).join(', ')})`);
    }
    case 'ArrayNode': {
      const items = (n.items as MathNode[]).map((a) => walk(a, w));
      if (!items.length) throw new CalcError(M().emptyVector);
      if (items.some(isMatrix)) throw new CalcError(M().nestedVectors);
      // [1, 2; 3, 4] or [[1, 2], [3, 4]]: rows of a matrix.
      if (items.some(isVector)) return toMatrix(items);
      return items as Scalar[];
    }
    case 'RangeNode':
      return range(walk(n.start as MathNode, w), walk(n.end as MathNode, w), n.step ? walk(n.step as MathNode, w) : undefined);
    case 'AccessorNode': {
      const index = n.index as { dimensions: MathNode[]; dotNotation?: boolean };
      if (index.dotNotation) return column(n.object as MathNode, String((index.dimensions[0] as unknown as { value: unknown }).value), w);
      const obj = walk(n.object as MathNode, w);
      const dims = index.dimensions;
      if (isMatrix(obj)) {
        // A[i] is row i; A[i, j] is one entry.
        const at = dims.map((d) => walk(d, w));
        const [r, c] = [obj.length, obj[0].length];
        const ok = (x: Value, max: number) => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= max;
        if (dims.length === 1 && ok(at[0], r)) return obj[(at[0] as number) - 1];
        if (dims.length === 2 && ok(at[0], r) && ok(at[1], c)) return obj[(at[0] as number) - 1][(at[1] as number) - 1];
        throw new CalcError(M().matrixIndex(r, c));
      }
      if (!isVector(obj)) throw new CalcError(M().indexNotVector(described(obj)));
      if (dims.length !== 1) throw new CalcError(M().oneIndex);
      const i = walk(dims[0], w);
      if (typeof i !== 'number' || !Number.isInteger(i)) throw new CalcError(M().wholeIndex);
      if (i < 1 || i > obj.length) throw new CalcError(M().indexOutside(i, obj.length));
      return obj[i - 1];
    }
    case 'AssignmentNode':
    case 'FunctionAssignmentNode':
      throw new CalcError(M().oneEquals);
    case 'RelationalNode':
    case 'ConditionalNode':
      throw new CalcError(M().noComparisons);
    default:
      throw new CalcError(M().expressionUnsupported);
  }
}

// ---- functions of a formula: integral, derivative, maxof, sumof, ... -------------

type SpecialForm = (args: MathNode[], w: Walk, name: string) => Value;

/** integral(f, x, a, b): the name x must be a plain name, not a number or a unit. */
function variableArg(node: MathNode | undefined, w: Walk, fn: string): string {
  if (!node || node.type !== 'SymbolNode' || w.literals.has((node as unknown as { name: string }).name)) {
    throw new CalcError(M().formVariable(fn));
  }
  const name = (node as unknown as { name: string }).name;
  if (name in CONSTANTS && name !== 'e') throw new CalcError(M().formVariable(fn));
  return name;
}

function realScalarArg(node: MathNode, w: Walk, fn: string): Scalar {
  const v = walk(node, w);
  if (Array.isArray(v)) throw new CalcError(M().needsSingle(fn, describeKind(v)));
  realOnly(v);
  return v;
}

/**
 * The formula as a function of the plain SI number of its variable. Every
 * value it gives must be one kind of quantity (fixed by the first one).
 */
function formulaOf(body: MathNode, variable: string, dims: number[], w: Walk, fn: string) {
  let outDims: number[] | undefined;
  const scalarAt = (x: number): Scalar => {
    const scope = new Map(w.ctx.scope);
    const xv = withDims({ re: x, im: 0 }, dims);
    scope.set(variable, xv);
    let uncertain = w.ctx.uncertain;
    if (uncertain?.has(variable)) {
      uncertain = new Map(uncertain);
      uncertain.delete(variable);
    }
    let v: Value;
    try {
      v = walk(body, { ctx: { ...w.ctx, scope, uncertain }, literals: w.literals });
    } catch (e) {
      if (e instanceof CalcError) throw new CalcError(M().formAt(fn, variable, show(xv), e.message));
      throw e;
    }
    if (Array.isArray(v)) throw new CalcError(M().formSingle(fn));
    const d = [...dimsOf(v)];
    if (!outDims) outDims = d;
    else if (!sameDims(d, outDims)) throw new CalcError(M().formKinds(fn));
    return v;
  };
  return {
    scalarAt,
    at: (x: number): C => siParts(scalarAt(x)),
    real: (x: number): number => {
      const v = scalarAt(x);
      realOnly(v);
      return toSINumber(v);
    },
    dims: () => outDims ?? dims.map(() => 0),
  };
}

function numericFailed(e: unknown, fn: string): never {
  if (e instanceof NumericError) throw new CalcError(e.reason === 'noConverge' ? M().integralNoConverge(fn) : M().formNotFinite(fn));
  throw e;
}

function intervalArgs(args: MathNode[], w: Walk, fn: string): { variable: string; a: Scalar; b: Scalar; dims: number[] } {
  if (args.length !== 4) throw new CalcError(M().formArity(`${fn}(f, x, a, b)`));
  const variable = variableArg(args[1], w, fn);
  const a = realScalarArg(args[2], w, fn);
  const b = realScalarArg(args[3], w, fn);
  if (!sameDims(dimsOf(a), dimsOf(b))) throw new CalcError(M().needsSameKind(fn, described(a), described(b)));
  return { variable, a, b, dims: [...dimsOf(a)] };
}

const SPECIAL_FORMS: Record<string, SpecialForm> = {
  integral: (args, w, fn) => {
    const { variable, a, b, dims } = intervalArgs(args, w, fn);
    const f = formulaOf(args[0], variable, dims, w, fn);
    let z: C;
    try {
      z = integrate(f.at, toSINumber(a), toSINumber(b));
    } catch (e) {
      numericFailed(e, fn);
    }
    return withDims(z, f.dims().map((p, i) => p + dims[i]));
  },
  derivative: (args, w, fn) => {
    if (args.length !== 3) throw new CalcError(M().formArity(`${fn}(f, x, x0)`));
    const variable = variableArg(args[1], w, fn);
    const x0 = realScalarArg(args[2], w, fn);
    const dims = [...dimsOf(x0)];
    const f = formulaOf(args[0], variable, dims, w, fn);
    const x = toSINumber(x0);
    // First step: a tenth of x, or of one of the unit it was typed in when x is 0.
    const typedOne = isUnit(x0) ? math.unit(1, x0.formatUnits()).toSI().toNumber() : 1;
    const h = 0.1 * (x !== 0 ? Math.abs(x) : typedOne);
    let z: C;
    try {
      f.at(x);
      z = differentiate(f.at, x, h);
    } catch (e) {
      numericFailed(e, fn);
    }
    const clean = (v: number) => (Math.abs(v) < 1e-12 * Math.hypot(z.re, z.im) ? 0 : v);
    return withDims({ re: clean(z.re), im: clean(z.im) }, f.dims().map((p, i) => p - dims[i]));
  },
  maxof: (args, w, fn) => extremeValue(args, w, fn, 1, false),
  minof: (args, w, fn) => extremeValue(args, w, fn, -1, false),
  argmax: (args, w, fn) => extremeValue(args, w, fn, 1, true),
  argmin: (args, w, fn) => extremeValue(args, w, fn, -1, true),
  sumof: (args, w, fn) => series(args, w, fn, 'sum'),
  prodof: (args, w, fn) => series(args, w, fn, 'product'),
};

function extremeValue(args: MathNode[], w: Walk, fn: string, sign: 1 | -1, where: boolean): Scalar {
  const { variable, a, b, dims } = intervalArgs(args, w, fn);
  const f = formulaOf(args[0], variable, dims, w, fn);
  let lo = toSINumber(a);
  let hi = toSINumber(b);
  if (lo > hi) [lo, hi] = [hi, lo];
  let firstError: unknown;
  const safe = (x: number) => {
    try {
      return f.real(x);
    } catch (e) {
      firstError ??= e;
      return undefined;
    }
  };
  let best: { x: number; y: number };
  try {
    best = extremum(safe, lo, hi, sign);
  } catch (e) {
    if (firstError) throw firstError;
    numericFailed(e, fn);
  }
  if (where) {
    // The place of the extreme, in the unit the interval was given in.
    const x = withDims({ re: best.x, im: 0 }, dims);
    return isUnit(a) && isUnit(x) ? (math.unit(x.toNumber(a.formatUnits()), a.formatUnits()) as Scalar) : x;
  }
  return f.scalarAt(best.x);
}

function series(args: MathNode[], w: Walk, fn: string, kind: 'sum' | 'product'): Scalar {
  if (args.length !== 4) throw new CalcError(M().formArity(`${fn}(f, k, first, last)`));
  const variable = variableArg(args[1], w, fn);
  const first = realScalarArg(args[2], w, fn);
  const lastValue = realScalarArg(args[3], w, fn);
  if (typeof first !== 'number' || typeof lastValue !== 'number' || !Number.isInteger(first) || !Number.isInteger(lastValue)) {
    throw new CalcError(M().seriesBounds(fn));
  }
  if (lastValue < first) return kind === 'sum' ? 0 : 1; // an empty sum is 0, an empty product 1
  if (lastValue - first > 1e6) throw new CalcError(M().seriesTooLong(fn));
  const f = formulaOf(args[0], variable, [0, 0, 0, 0, 0, 0, 0, 0, 0], w, fn);
  let acc: Scalar | undefined;
  for (let k = first; k <= lastValue; k++) {
    const term = f.scalarAt(k);
    acc = acc === undefined ? term : kind === 'sum' ? addOrSubtract('add', acc, term) : scalarOp('multiply', '*', acc, term);
  }
  return acc!;
}

// ---- "±": values with uncertainty ------------------------------------------------

/** "a ± b" is rewritten as a call __pmK(a, b): K is a (absolute), r (b in %), or n (a bare number). */
export const PM_PREFIX = '__pm';

function plusMinus(name: string, args: Value[], w: Walk): Value {
  const [l, r] = args;
  if (Array.isArray(l) || Array.isArray(r)) throw new CalcError(M().pmVector);
  realOnly(l);
  realOnly(r);
  const kind = name[PM_PREFIX.length];
  let value: Scalar = l;
  let u: Scalar = r;
  if (kind === 'r') {
    u = scalarOp('multiply', '*', math.abs(l as number) as Scalar, toSINumber(r) / 100);
  } else if (kind === 'n' && typeof l === 'number' && isUnit(r)) {
    // "4.70 ± 0.05 kΩ": the unit belongs to both numbers.
    value = math.unit(l, r.formatUnits()) as Scalar;
  }
  if (!sameDims(dimsOf(value), dimsOf(u))) throw new CalcError(M().pmKinds(show(value), show(u)));
  u = math.abs(u as number) as Scalar;
  const source = `${w.ctx.lineId ?? 'expr'}:${name}`;
  const zero = scalarOp('multiply', '*', u, 0);
  return addOrSubtract('add', value, perturbed({ value: zero, parts: new Map([[source, u]]) }));
}

/** Split at commas that are not inside brackets. */
function topLevelCommas(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    if ('(['.includes(s[i])) depth++;
    else if (')]'.includes(s[i])) depth--;
    else if (s[i] === ',' && depth === 0) {
      out.push(s.slice(start, i));
      start = i + 1;
    }
  }
  out.push(s.slice(start));
  return out;
}

function closingBracket(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if ('(['.includes(s[i])) depth++;
    else if (')]'.includes(s[i]) && --depth === 0) return i;
  }
  return s.length;
}

const BARE_NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const PERCENT = /^((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*%$/;

/**
 * Rewrite "a ± b" as __pmK(a, b). "±" binds loosest: it takes everything to
 * its left and right inside the same brackets (or between commas).
 */
export function rewritePlusMinus(text: string, literals: Map<string, Literal>, counter = { n: 0 }): string {
  if (!text.includes('±')) return text;
  return topLevelCommas(text)
    .map((piece) => {
      let out = '';
      const at: number[] = [];
      let i = 0;
      while (i < piece.length) {
        const c = piece[i];
        if (c === '(' || c === '[') {
          const j = closingBracket(piece, i);
          out += c + rewritePlusMinus(piece.slice(i + 1, j), literals, counter) + (piece[j] ?? '');
          i = j + 1;
          continue;
        }
        if (c === '±') at.push(out.length);
        out += c;
        i++;
      }
      if (!at.length) return out;
      if (at.length > 1) throw new CalcError(M().pmOne);
      const left = out.slice(0, at[0]).trim();
      const right = out.slice(at[0] + 1).trim();
      if (!left || !right) throw new CalcError(M().pmMissing);
      const k = counter.n++;
      const pct = PERCENT.exec(right);
      if (pct) return ` ${PM_PREFIX}r${k}((${left}), ${pct[1]}) `;
      if (!BARE_NUMBER.test(left)) return ` ${PM_PREFIX}a${k}((${left}), (${right})) `;
      // Keep the number as typed ("4.70", not 4.7) for the typeset formula.
      const name = `${PM_PREFIX}n${k}`;
      literals.set(name, { source: left, value: Number(left), numberText: left, unitText: '' });
      return ` ${name}((${left}), (${right})) `;
    })
    .join(',');
}

function syntaxMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/Unexpected end of expression/.test(msg)) return M().endsEarly;
  if (/Parenthesis \) expected/.test(msg)) return M().missingClose;
  if (/Unexpected operator \)|Unexpected "\)"/.test(msg) || /Parenthesis \( expected/.test(msg)) return M().extraClose;
  if (/Bracket \] expected|Unexpected operator ]|Unexpected "]"/.test(msg)) return M().squareMismatch;
  if (/Value expected/.test(msg)) return M().valueMissing;
  return M().unreadable;
}

/** Split "expr to unit" at the last top-level " to ". */
export function splitTo(text: string): { expr: string; target?: string } {
  const re = /\s+to\s+/g;
  let m: RegExpExecArray | null;
  let last: RegExpExecArray | null = null;
  while ((m = re.exec(text))) {
    const before = text.slice(0, m.index);
    const depth = (before.match(/[([]/g)?.length ?? 0) - (before.match(/[)\]]/g)?.length ?? 0);
    if (depth === 0) last = m;
  }
  if (!last) return { expr: text };
  return { expr: text.slice(0, last.index), target: text.slice(last.index + last[0].length).trim() };
}

/** Variable names may be typed with either micro sign or either epsilon. */
export function normalizeName(name: string): string {
  return name.replace(/µ/g, 'μ').replace(/ϵ/g, 'ε');
}

const MONTE_CARLO = /\s+with\s+monte\s*carlo\s*$/i;

const FORMS: Record<string, ComplexForm> = { polar: 'polar', rect: 'rect', rectangular: 'rect' };

/** Parse an expression (with an optional "to unit"). Throws CalcError on bad syntax. */
export function parseExpression(text: string, allowTo = true): Parsed {
  const mc = MONTE_CARLO.exec(text);
  if (mc) text = text.slice(0, mc.index);
  const monteCarlo = mc ? true : undefined;
  const { expr, target } = allowTo ? splitTo(text) : { expr: text, target: undefined };
  if (!expr.trim()) throw new CalcError(target !== undefined ? M().nothingBeforeTo : M().nothingToCalculate);
  const { text: withLiterals, literals } = rewriteLiterals(expr.replace(/\+\/-/g, '±'));
  const rewritten = rewritePlusMinus(withLiterals, literals);
  let tree: MathNode;
  try {
    tree = math.parse(normalizeName(rewritten).replace(/[×·]/g, '*').replace(/−/g, '-'));
  } catch (e) {
    throw new CalcError(rewritten.includes('∠') ? M().phasorSyntax : syntaxMessage(e));
  }
  const form = target === undefined ? undefined : FORMS[target.trim().toLowerCase()];
  if (form) return { tree, literals, form, monteCarlo };
  let unitText: string | undefined;
  if (target !== undefined) {
    unitText = normalizeUnitText(target).replace(/\s+/g, '');
    try {
      math.unit(unitText);
    } catch {
      throw new CalcError(M().unknownUnit(target));
    }
  }
  return { tree, literals, target: unitText, monteCarlo };
}

export interface Evaluated {
  value: Value;
  /** Unit text the result should be shown in ("to ..."), normalized. */
  target?: string;
  /** The expression is a single literal, e.g. "4.7 kΩ": show it as typed. */
  isLiteral: boolean;
  /** "to polar" / "to rect". */
  form?: ComplexForm;
}

function convert(v: Scalar, unitText: string): Scalar {
  const targetUnit = math.unit(unitText);
  if (!isUnit(v)) {
    throw new CalcError(M().convertNoUnit(described(v), prettyUnitText(unitText)));
  }
  if (!sameDims(dimsOf(v), dimsOf(targetUnit))) {
    const kind = isDimensionless(targetUnit) ? M().unitless : describeKind(targetUnit);
    throw new CalcError(M().convertKind(described(v), prettyUnitText(unitText), kind));
  }
  return v.to(unitText);
}

/** Evaluate a parsed expression. */
export function evaluateParsed(p: Parsed, ctx: EvalContext): Evaluated {
  let value = walk(p.tree, { ctx, literals: p.literals });
  const isLiteral = p.tree.type === 'SymbolNode' && p.literals.has((p.tree as unknown as { name: string }).name);
  if (p.form) return { value, isLiteral: false, form: p.form };
  if (p.target === undefined) {
    // "[10, 20] km/h" is shown in the unit it was typed in.
    const fnName = p.tree.type === 'FunctionNode' ? (p.tree as unknown as { fn: { name?: string } }).fn.name : undefined;
    const lit = fnName?.startsWith(UNIT_CALL_PREFIX) ? p.literals.get(fnName) : undefined;
    if (lit && isVector(value)) return { value, target: lit.unitText, isLiteral: false };
    return { value, isLiteral };
  }
  value = mapValue(value, (s) => convert(s, p.target!));
  return { value, target: p.target, isLiteral: false };
}

/** Evaluate one expression (no assignment), including an optional "to unit". */
export function evaluateExpression(text: string, ctx: EvalContext): Evaluated {
  return evaluateParsed(parseExpression(text), ctx);
}

/** All names an expression refers to (variables and called functions). */
export function namesUsed(tree: MathNode): { symbols: Set<string>; calls: Set<string> } {
  const symbols = new Set<string>();
  const calls = new Set<string>();
  // The variable of integral(f, x, a, b) and the like is not a name from the notebook inside f.
  const visit = (node: MathNode, bound: ReadonlySet<string>, parent?: MathNode) => {
    if (node.type === 'SymbolNode') {
      const name = (node as unknown as { name: string }).name;
      const isCallee = parent?.type === 'FunctionNode' && (parent as unknown as { fn: MathNode }).fn === node;
      if (isCallee) calls.add(name);
      else if (!bound.has(name)) symbols.add(name);
      return;
    }
    const variable = boundVariable(node);
    if (variable !== undefined) {
      const args = (node as unknown as { args: MathNode[] }).args;
      calls.add((node as unknown as { fn: { name: string } }).fn.name);
      visit(args[0], new Set([...bound, variable]), node);
      args.slice(2).forEach((a) => visit(a, bound, node));
      return;
    }
    node.forEach((child) => visit(child, bound, node));
  };
  visit(tree, new Set());
  return { symbols, calls };
}

/** For integral(f, x, ...) and the other functions of a formula: the name of x. */
export function boundVariable(node: MathNode): string | undefined {
  if (node.type !== 'FunctionNode') return undefined;
  const fnName = (node as unknown as { fn: { name?: string } }).fn.name ?? '';
  const args = (node as unknown as { args: MathNode[] }).args;
  if (!(fnName in SPECIAL_FORMS) || args.length < 2 || args[1].type !== 'SymbolNode') return undefined;
  return (args[1] as unknown as { name: string }).name;
}
