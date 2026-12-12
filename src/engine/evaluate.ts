// Evaluating one expression.
//
// math.js parses the text into a tree; we walk that tree ourselves rather
// than calling math.js's evaluate(). That gives us:
//   - names resolve only to variables and constants (never silently to a unit),
//   - a dimension check before every + and -, with a plain-language error,
//   - our own function list and argument checks,
//   - element-wise vectors, and user-defined functions.

import type { MathNode, Unit } from 'mathjs';
import {
  math,
  type Scalar,
  type Value,
  isUnit,
  isVector,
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
import { formatValue } from './format';
import { CONSTANTS } from './constants';
import type { DataTable } from './csv';
import { fitLine } from './fit';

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
}

/** An expression after parsing: the tree plus the quantity literals it uses. */
export interface Parsed {
  tree: MathNode;
  literals: Map<string, Literal>;
  /** Unit text after "to", normalized ("m/s"), if any. */
  target?: string;
}

const MAX_VECTOR = 1000;

// ---- helpers ----------------------------------------------------------------

function show(v: Value): string {
  return formatValue(v);
}

export function described(v: Value): string {
  if (isVector(v)) return describeKind(v);
  return isUnit(v) && !isDimensionless(v) ? `${describeKind(v)} (${show(v)})` : `a plain number (${show(v)})`;
}

function mapValue(v: Value, f: (s: Scalar) => Scalar): Value {
  return isVector(v) ? v.map(f) : f(v);
}

/** Units that cancel out become plain numbers (5 V / 2 mV = 2500). */
function normalize(v: Value): Value {
  return mapValue(v, (s) => (isUnit(s) && isDimensionless(s) ? s.toSI().toNumber() : s));
}

function checkFinite(v: Value, what: string): Value {
  for (const s of isVector(v) ? v : [v]) {
    const n = isUnit(s) ? s.toSI().toNumber() : s;
    if (Number.isNaN(n)) throw new CalcError(`${what} has no real-number result.`);
    if (!Number.isFinite(n)) throw new CalcError(`${what} gives an infinite result.`);
  }
  return v;
}

function scalarOnly(v: Value, fn: string): Scalar {
  if (isVector(v)) throw new CalcError(`${fn}() needs a single value here, not ${describeKind(v)}.`);
  return v;
}

function plainNumber(v: Scalar, fn: string): number {
  if (!isUnit(v)) return v;
  if (isDimensionless(v)) return v.toSI().toNumber();
  throw new CalcError(`${fn}() needs a plain number, but got ${described(v)}.`);
}

function angleOrNumber(v: Scalar, fn: string): Scalar {
  if (!isUnit(v)) return v;
  if (isDimensionless(v)) return v.toSI().toNumber();
  if (findDimension(dimsOf(v))?.name === 'angle') return v;
  throw new CalcError(`${fn}() needs an angle (like 30°) or a plain number, but got ${described(v)}.`);
}

function sameKind(args: Scalar[], fn: string): void {
  for (const a of args.slice(1)) {
    if (!sameDims(dimsOf(args[0]), dimsOf(a))) {
      throw new CalcError(`${fn}() needs values of the same kind, but got ${described(args[0])} and ${described(a)}.`);
    }
  }
}

export function toSINumber(v: Scalar): number {
  return isUnit(v) ? v.toSI().toNumber() : v;
}

function rad(x: number): Unit {
  return math.unit(x, 'rad');
}

function arity(fn: string, args: Value[], n: number): void {
  if (args.length !== n) {
    throw new CalcError(`${fn}() takes ${n} value${n === 1 ? '' : 's'}, but got ${args.length}.`);
  }
}

/** All arguments as one flat list: sum(1, 2, 3) and sum([1, 2, 3]) are the same. */
function flatten(args: Value[], fn: string): Scalar[] {
  const out = args.flatMap((a) => (isVector(a) ? a : [a]));
  if (!out.length) throw new CalcError(`${fn}() needs at least one value.`);
  return out;
}

// ---- arithmetic on scalars and vectors ---------------------------------------

const OPERATOR_WORDS: Record<string, [string, string]> = {
  add: ['add', 'and'],
  subtract: ['subtract', 'from'],
};

function addOrSubtract(op: 'add' | 'subtract', a: Scalar, b: Scalar): Scalar {
  if (!sameDims(dimsOf(a), dimsOf(b))) {
    const [verb, joiner] = OPERATOR_WORDS[op];
    const [first, second] = op === 'subtract' ? [b, a] : [a, b];
    let msg = `Can't ${verb} ${described(first)} ${joiner} ${described(second)}: they are different kinds of quantity.`;
    const bare = !isUnit(a) ? a : !isUnit(b) ? b : undefined;
    if (bare !== undefined) msg += ` Did you forget a unit on ${show(bare)}?`;
    throw new CalcError(msg);
  }
  if (!isUnit(a) && !isUnit(b)) return op === 'add' ? a + b : a - b;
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
      if (toSINumber(b) === 0) throw new CalcError('Division by zero.');
      return math.divide(a as Unit, b as Unit) as Scalar;
    case 'pow':
      if (isUnit(b) && !isDimensionless(b)) {
        throw new CalcError(`The power in x^y must be a plain number, but got ${described(b)}.`);
      }
      return math.pow(a as Unit, toSINumber(b)) as Scalar;
    default:
      throw new CalcError(`The operator "${op}" isn't supported yet.`);
  }
}

/** Apply a two-value operation element by element (a scalar is used with every element). */
function broadcast(a: Value, b: Value, f: (x: Scalar, y: Scalar) => Scalar): Value {
  if (isVector(a) && isVector(b)) {
    if (a.length !== b.length) {
      throw new CalcError(`Can't combine vectors of different lengths (${a.length} and ${b.length}).`);
    }
    return a.map((x, i) => f(x, b[i]));
  }
  if (isVector(a)) return a.map((x) => f(x, b as Scalar));
  if (isVector(b)) return b.map((y) => f(a as Scalar, y));
  return f(a, b);
}

function operate(fn: string, op: string, args: Value[]): Value {
  const [a, b] = args;
  switch (fn) {
    case 'unaryMinus':
      return mapValue(a, (s) => math.unaryMinus(s as Unit) as Scalar);
    case 'unaryPlus':
      return a;
    default:
      return broadcast(a, b, (x, y) => scalarOp(fn, op, x, y));
  }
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

function vectorArg(v: Value, fn: string): Scalar[] {
  if (!isVector(v)) throw new CalcError(`${fn}() needs a vector, like [1, 2, 3], but got ${described(v)}.`);
  return v;
}

export const FUNCTIONS: Record<string, Fn> = {
  sqrt: each((x) => math.sqrt(x as number) as Scalar),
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
  exp: real(Math.exp),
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
    return isVector(args[0]) ? args[0].length : 1;
  },
  dot: (args, name) => {
    arity(name, args, 2);
    const [a, b] = args.map((v) => vectorArg(v, name));
    if (a.length !== b.length) throw new CalcError(`dot() needs two vectors of the same length (got ${a.length} and ${b.length}).`);
    return sum(a.map((x, i) => scalarOp('multiply', '*', x, b[i])), name);
  },
  cross: (args, name) => {
    arity(name, args, 2);
    const [a, b] = args.map((v) => vectorArg(v, name));
    if (a.length !== 3 || b.length !== 3) throw new CalcError('cross() needs two vectors with 3 values each.');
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
    const v = vectorArg(args[0], name);
    return math.sqrt(sum(v.map((x) => scalarOp('multiply', '*', x, x)), name) as number) as Scalar;
  },
};

// ---- the tree walk ----------------------------------------------------------

interface Walk {
  ctx: EvalContext;
  literals: Map<string, Literal>;
}

function symbol(name: string, w: Walk): Value {
  const lit = w.literals.get(name);
  if (lit) return lit.value;
  const v = w.ctx.scope.get(name);
  if (v !== undefined) return v;
  const table = w.ctx.tables?.get(name);
  if (table) {
    throw new CalcError(`${name} is a table of data. Use one column, like ${name}.${table.columns[0].name} (columns: ${table.columns.map((c) => c.name).join(', ')}).`);
  }
  if (name in CONSTANTS) return CONSTANTS[name].value;

  const failedAt = w.ctx.failed?.get(name);
  if (failedAt !== undefined) throw new CalcError(`${name} has no value because line ${failedAt} has an error.`);
  const below = w.ctx.definedBelow?.get(name);
  if (below !== undefined) {
    throw new CalcError(`${name} is defined further down (line ${below}). Move that line above this one.`);
  }
  if (name in FUNCTIONS || w.ctx.functions?.has(name)) throw new CalcError(`${name} is a function; use it like ${name}(x).`);
  if (isUnitName(normalizeUnitText(name))) {
    throw new CalcError(`${name} is not defined. To mean the unit ${prettyUnitText(name)}, put a number before it, like 1 ${prettyUnitText(name)}.`);
  }
  throw new CalcError(`${name} is not defined. Define it on a line above, like ${name} = 10.`);
}

function callUser(f: UserFunction, args: Value[]): Value {
  arity(f.name, args, f.params.length);
  const scope = new Map(f.scope);
  f.params.forEach((p, i) => scope.set(p, args[i]));
  try {
    return walk(f.parsed.tree, { ctx: { scope, functions: f.functions, tables: f.tables }, literals: f.parsed.literals });
  } catch (e) {
    if (e instanceof CalcError) throw new CalcError(`In ${f.name}(${f.params.join(', ')}): ${e.message}`);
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
  if (ns === 0) throw new CalcError('The step of a range cannot be zero.');
  const count = Math.floor((nb - na) / ns + 1e-9) + 1;
  if (count < 1) throw new CalcError('This range is empty: check the start, step and end.');
  if (count > MAX_VECTOR) throw new CalcError(`This range has ${count} values; the limit is ${MAX_VECTOR}.`);
  return Array.from({ length: count }, (_, i) => normalize(scalarOp('add', '+', a, scalarOp('multiply', '*', s, i))) as Scalar);
}

/** meas.V: one column of a data table, as a vector. */
function column(objNode: MathNode, col: string, w: Walk): Value {
  const name = objNode.type === 'SymbolNode' ? (objNode as unknown as { name: string }).name : '';
  const table = name && !w.ctx.scope.has(name) ? w.ctx.tables?.get(name) : undefined;
  if (!table) {
    if (name && !w.ctx.scope.has(name) && !(name in CONSTANTS)) symbol(name, w); // throws the usual "not defined" help
    throw new CalcError(`Only a data table has columns (name.column), and ${name || 'this'} is not one.`);
  }
  const c = table.columns.find((k) => k.name === col);
  if (!c) throw new CalcError(`${name} has no column ${col}. Its columns are: ${table.columns.map((k) => k.name).join(', ')}.`);
  return c.values;
}

function walk(node: MathNode, w: Walk): Value {
  const n = node as unknown as Record<string, unknown>;
  switch (node.type) {
    case 'ConstantNode': {
      if (typeof n.value !== 'number') throw new CalcError('Only numbers can be used here.');
      return n.value;
    }
    case 'SymbolNode':
      return symbol(n.name as string, w);
    case 'ParenthesisNode':
      return walk(n.content as MathNode, w);
    case 'OperatorNode': {
      const args = (n.args as MathNode[]).map((a) => walk(a, w));
      try {
        return checkFinite(normalize(operate(n.fn as string, n.op as string, args)), 'This calculation');
      } catch (e) {
        if (e instanceof CalcError) throw e;
        throw new CalcError(`Can't use "${n.op}" with ${args.map(described).join(' and ')}.`);
      }
    }
    case 'FunctionNode': {
      const name = (n.fn as { name?: string }).name ?? '';
      const args = (n.args as MathNode[]).map((a) => walk(a, w));
      if (name.startsWith(UNIT_CALL_PREFIX) && w.literals.has(name)) {
        // "[1, 2] kΩ": give every element the unit.
        const unit = w.literals.get(name)!.value;
        return normalize(mapValue(args[0], (s) => scalarOp('multiply', '*', s, unit)));
      }
      if (name === 'table') throw new CalcError('table() must be the whole line, like table(R, I).');
      const builtin = FUNCTIONS[name];
      const user = w.ctx.functions?.get(name);
      if (!builtin && !user) {
        if (w.ctx.scope.has(name)) throw new CalcError(`${name} is a variable, not a function. Use * to multiply: ${name} * (...)`);
        const failedAt = w.ctx.failed?.get(name);
        if (failedAt !== undefined) throw new CalcError(`${name}() can't be used because line ${failedAt} has an error.`);
        const below = w.ctx.definedBelow?.get(name);
        if (below !== undefined) throw new CalcError(`${name}() is defined further down (line ${below}). Move that line above this one.`);
        throw new CalcError(`There is no function called ${name}().`);
      }
      if (user) return checkFinite(normalize(callUser(user, args)), `${name}(${args.map(show).join(', ')})`);
      let r: Value;
      try {
        r = builtin(args, name);
      } catch (e) {
        if (e instanceof CalcError) throw e;
        throw new CalcError(`${name}() can't use ${args.map(described).join(', ')}.`);
      }
      return checkFinite(normalize(r), `${name}(${args.map(show).join(', ')})`);
    }
    case 'ArrayNode': {
      const items = (n.items as MathNode[]).map((a) => walk(a, w));
      if (items.some(isVector)) throw new CalcError("Vectors inside vectors (matrices) aren't supported yet.");
      if (!items.length) throw new CalcError('A vector needs at least one value.');
      return items as Scalar[];
    }
    case 'RangeNode':
      return range(walk(n.start as MathNode, w), walk(n.end as MathNode, w), n.step ? walk(n.step as MathNode, w) : undefined);
    case 'AccessorNode': {
      const index = n.index as { dimensions: MathNode[]; dotNotation?: boolean };
      if (index.dotNotation) return column(n.object as MathNode, String((index.dimensions[0] as unknown as { value: unknown }).value), w);
      const obj = walk(n.object as MathNode, w);
      const dims = index.dimensions;
      if (!isVector(obj)) throw new CalcError(`Only vectors can be indexed with [ ], but this is ${described(obj)}.`);
      if (dims.length !== 1) throw new CalcError('Use one index, like v[2].');
      const i = walk(dims[0], w);
      if (typeof i !== 'number' || !Number.isInteger(i)) throw new CalcError('An index must be a whole number, like v[2].');
      if (i < 1 || i > obj.length) throw new CalcError(`Index ${i} is outside the vector (it has ${obj.length} values, numbered from 1).`);
      return obj[i - 1];
    }
    case 'AssignmentNode':
    case 'FunctionAssignmentNode':
      throw new CalcError('Only one "=" is allowed per line, with a name on its left (like R1 = 4.7 kΩ).');
    case 'RelationalNode':
    case 'ConditionalNode':
      throw new CalcError('Comparisons and conditions are not supported yet.');
    default:
      throw new CalcError("This kind of expression isn't supported yet.");
  }
}

function syntaxMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/Unexpected end of expression/.test(msg)) return 'The line ends too early. Is something missing after an operator?';
  if (/Parenthesis \) expected/.test(msg)) return 'A closing bracket ")" is missing.';
  if (/Unexpected operator \)|Unexpected "\)"/.test(msg) || /Parenthesis \( expected/.test(msg)) return 'There is a ")" without a matching "(".';
  if (/Bracket \] expected|Unexpected operator ]|Unexpected "]"/.test(msg)) return 'Square brackets [ ] do not match.';
  if (/Value expected/.test(msg)) return 'A value is missing, for example two operators in a row.';
  return "I couldn't read this line. Check for typos or missing operators.";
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

/** Parse an expression (with an optional "to unit"). Throws CalcError on bad syntax. */
export function parseExpression(text: string, allowTo = true): Parsed {
  const { expr, target } = allowTo ? splitTo(text) : { expr: text, target: undefined };
  if (!expr.trim()) throw new CalcError(target !== undefined ? 'There is nothing to calculate before "to".' : 'Nothing to calculate.');
  const { text: rewritten, literals } = rewriteLiterals(expr);
  let tree: MathNode;
  try {
    tree = math.parse(normalizeName(rewritten).replace(/[×·]/g, '*').replace(/−/g, '-'));
  } catch (e) {
    throw new CalcError(syntaxMessage(e));
  }
  let unitText: string | undefined;
  if (target !== undefined) {
    unitText = normalizeUnitText(target).replace(/\s+/g, '');
    try {
      math.unit(unitText);
    } catch {
      throw new CalcError(`"${target}" is not a unit I know.`);
    }
  }
  return { tree, literals, target: unitText };
}

export interface Evaluated {
  value: Value;
  /** Unit text the result should be shown in ("to ..."), normalized. */
  target?: string;
  /** The expression is a single literal, e.g. "4.7 kΩ": show it as typed. */
  isLiteral: boolean;
}

function convert(v: Scalar, unitText: string): Scalar {
  const targetUnit = math.unit(unitText);
  if (!isUnit(v)) {
    throw new CalcError(`Can't convert ${described(v)} to ${prettyUnitText(unitText)}: the number has no unit.`);
  }
  if (!sameDims(dimsOf(v), dimsOf(targetUnit))) {
    throw new CalcError(
      `Can't convert ${described(v)} to ${prettyUnitText(unitText)}, which is ${describeKind(targetUnit).replace('a plain number', 'unitless')}.`,
    );
  }
  return v.to(unitText);
}

/** Evaluate a parsed expression. */
export function evaluateParsed(p: Parsed, ctx: EvalContext): Evaluated {
  let value = walk(p.tree, { ctx, literals: p.literals });
  const isLiteral = p.tree.type === 'SymbolNode' && p.literals.has((p.tree as unknown as { name: string }).name);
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
  tree.traverse((node, _path, parent) => {
    if (node.type === 'SymbolNode') {
      const name = (node as unknown as { name: string }).name;
      const isCallee = parent?.type === 'FunctionNode' && (parent as unknown as { fn: MathNode }).fn === node;
      (isCallee ? calls : symbols).add(name);
    }
  });
  return { symbols, calls };
}
