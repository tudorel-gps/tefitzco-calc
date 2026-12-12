// Evaluating one expression.
//
// math.js parses the text into a tree; we walk that tree ourselves rather
// than calling math.js's evaluate(). That gives us:
//   - names resolve only to variables (never silently to a unit),
//   - a dimension check before every + and -, with a plain-language error,
//   - our own function list and argument checks.

import type { MathNode, Unit } from 'mathjs';
import { math, type Value, isUnit, isDimensionless, dimsOf, sameDims, describeKind, isUnitName, normalizeUnitText, prettyUnitText, findDimension } from './units';
import { rewriteLiterals, type Literal } from './literals';
import { formatValue } from './format';

/** An error meant to be shown to the person as-is. */
export class CalcError extends Error {}

export interface EvalContext {
  /** Variables defined on lines above. */
  scope: Map<string, Value>;
  /** Names that are assigned further down (for a helpful hint). */
  definedBelow?: Map<string, number>;
  /** Names whose own line failed, with that line number (1-based). */
  failed?: Map<string, number>;
}

const CONSTANTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E };

// ---- helpers ----------------------------------------------------------------

function show(v: Value): string {
  return formatValue(v);
}

function described(v: Value): string {
  return isUnit(v) && !isDimensionless(v) ? `${describeKind(v)} (${show(v)})` : `a plain number (${show(v)})`;
}

/** Units that cancel out become plain numbers (5 V / 2 mV = 2500). */
function normalize(v: Value): Value {
  if (isUnit(v) && isDimensionless(v)) return v.toSI().toNumber();
  return v;
}

function checkFinite(v: Value, what: string): Value {
  const n = isUnit(v) ? v.toSI().toNumber() : v;
  if (Number.isNaN(n)) throw new CalcError(`${what} has no real-number result.`);
  if (!Number.isFinite(n)) throw new CalcError(`${what} gives an infinite result.`);
  return v;
}

function plainNumber(v: Value, fn: string): number {
  if (!isUnit(v)) return v;
  if (isDimensionless(v)) return v.toSI().toNumber();
  throw new CalcError(`${fn}() needs a plain number, but got ${described(v)}.`);
}

function angleOrNumber(v: Value, fn: string): Value {
  if (!isUnit(v)) return v;
  if (isDimensionless(v)) return v.toSI().toNumber();
  if (findDimension(dimsOf(v))?.name === 'angle') return v;
  throw new CalcError(`${fn}() needs an angle (like 30°) or a plain number, but got ${described(v)}.`);
}

function sameKind(args: Value[], fn: string): void {
  for (const a of args.slice(1)) {
    if (!sameDims(dimsOf(args[0]), dimsOf(a))) {
      throw new CalcError(`${fn}() needs values of the same kind, but got ${described(args[0])} and ${described(a)}.`);
    }
  }
}

function toSINumber(v: Value): number {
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

// ---- functions --------------------------------------------------------------

type Fn = (args: Value[], name: string) => Value;

const one = (f: (x: Value, name: string) => Value): Fn => (args, name) => {
  arity(name, args, 1);
  return f(args[0], name);
};

const trig = (f: (x: number | Unit) => number): Fn => one((x, n) => f(angleOrNumber(x, n)));
const real = (f: (x: number) => number): Fn => one((x, n) => f(plainNumber(x, n)));

export const FUNCTIONS: Record<string, Fn> = {
  sqrt: one((x) => math.sqrt(x as number) as Value),
  abs: one((x) => math.abs(x as number) as Value),
  sin: trig((x) => math.sin(x as number) as number),
  cos: trig((x) => math.cos(x as number) as number),
  tan: trig((x) => math.tan(x as number) as number),
  asin: real((x) => Math.asin(x)) as Fn,
  acos: real((x) => Math.acos(x)) as Fn,
  atan: real((x) => Math.atan(x)) as Fn,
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
    sameKind(args, name);
    return rad(Math.atan2(toSINumber(args[0]), toSINumber(args[1])));
  },
  min: (args, name) => pick(args, name, (a, b) => a < b),
  max: (args, name) => pick(args, name, (a, b) => a > b),
};

// Inverse trig functions give an angle, so "atan(1) to deg" works.
for (const f of ['asin', 'acos', 'atan'] as const) {
  const inner = FUNCTIONS[f];
  FUNCTIONS[f] = (args, name) => rad(inner(args, name) as number);
}

function pick(args: Value[], name: string, better: (a: number, b: number) => boolean): Value {
  if (!args.length) throw new CalcError(`${name}() needs at least one value.`);
  sameKind(args, name);
  return args.reduce((best, v) => (better(toSINumber(v), toSINumber(best)) ? v : best));
}

// ---- the tree walk ----------------------------------------------------------

const OPERATOR_WORDS: Record<string, [string, string]> = {
  add: ['add', 'and'],
  subtract: ['subtract', 'from'],
};

function addOrSubtract(op: 'add' | 'subtract', a: Value, b: Value): Value {
  if (!sameDims(dimsOf(a), dimsOf(b))) {
    const [verb, joiner] = OPERATOR_WORDS[op];
    const [first, second] = op === 'subtract' ? [b, a] : [a, b];
    let msg = `Can't ${verb} ${described(first)} ${joiner} ${described(second)}: they are different kinds of quantity.`;
    const bare = !isUnit(a) ? a : !isUnit(b) ? b : undefined;
    if (bare !== undefined) msg += ` Did you forget a unit on ${show(bare)}?`;
    throw new CalcError(msg);
  }
  if (!isUnit(a) && !isUnit(b)) return op === 'add' ? a + b : a - b;
  return (op === 'add' ? math.add(a as Unit, b as Unit) : math.subtract(a as Unit, b as Unit)) as Value;
}

interface Walk {
  ctx: EvalContext;
  literals: Map<string, Literal>;
}

function symbol(name: string, w: Walk): Value {
  const lit = w.literals.get(name);
  if (lit) return lit.value;
  const v = w.ctx.scope.get(name);
  if (v !== undefined) return v;
  if (name in CONSTANTS) return CONSTANTS[name];

  const failedAt = w.ctx.failed?.get(name);
  if (failedAt !== undefined) throw new CalcError(`${name} has no value because line ${failedAt} has an error.`);
  const below = w.ctx.definedBelow?.get(name);
  if (below !== undefined) {
    throw new CalcError(`${name} is defined further down (line ${below}). Move that line above this one.`);
  }
  if (name in FUNCTIONS) throw new CalcError(`${name} is a function; use it like ${name}(x).`);
  if (isUnitName(normalizeUnitText(name))) {
    throw new CalcError(`${name} is not defined. To mean the unit ${prettyUnitText(name)}, put a number before it, like 1 ${prettyUnitText(name)}.`);
  }
  throw new CalcError(`${name} is not defined. Define it on a line above, like ${name} = 10.`);
}

function operate(fn: string, op: string, args: Value[]): Value {
  const [a, b] = args;
  let r: Value;
  switch (fn) {
    case 'add':
    case 'subtract':
      r = addOrSubtract(fn, a, b);
      break;
    case 'multiply':
      r = math.multiply(a as Unit, b as Unit) as Value;
      break;
    case 'divide':
      if (toSINumber(b) === 0) throw new CalcError('Division by zero.');
      r = math.divide(a as Unit, b as Unit) as Value;
      break;
    case 'pow': {
      if (isUnit(b) && !isDimensionless(b)) {
        throw new CalcError(`The power in x^y must be a plain number, but got ${described(b)}.`);
      }
      r = math.pow(a as Unit, toSINumber(b)) as Value;
      break;
    }
    case 'unaryMinus':
      r = math.unaryMinus(a as Unit) as Value;
      break;
    case 'unaryPlus':
      r = a;
      break;
    default:
      throw new CalcError(`The operator "${op}" isn't supported yet.`);
  }
  return r;
}

function walk(node: MathNode, w: Walk): Value {
  switch (node.type) {
    case 'ConstantNode': {
      const v = (node as unknown as { value: unknown }).value;
      if (typeof v !== 'number') throw new CalcError('Only numbers can be used here.');
      return v;
    }
    case 'SymbolNode':
      return symbol((node as unknown as { name: string }).name, w);
    case 'ParenthesisNode':
      return walk((node as unknown as { content: MathNode }).content, w);
    case 'OperatorNode': {
      const n = node as unknown as { fn: string; op: string; args: MathNode[] };
      const args = n.args.map((a) => walk(a, w));
      try {
        return checkFinite(normalize(operate(n.fn, n.op, args)), 'This calculation');
      } catch (e) {
        if (e instanceof CalcError) throw e;
        throw new CalcError(`Can't use "${n.op}" with ${args.map(described).join(' and ')}.`);
      }
    }
    case 'FunctionNode': {
      const n = node as unknown as { fn: { name?: string }; args: MathNode[] };
      const name = n.fn.name ?? '';
      const f = FUNCTIONS[name];
      if (!f) {
        if (w.ctx.scope.has(name)) throw new CalcError(`${name} is a variable, not a function. Use * to multiply: ${name} * (...)`);
        throw new CalcError(`There is no function called ${name}().`);
      }
      const args = n.args.map((a) => walk(a, w));
      let r: Value;
      try {
        r = f(args, name);
      } catch (e) {
        if (e instanceof CalcError) throw e;
        throw new CalcError(`${name}() can't use ${args.map(described).join(', ')}.`);
      }
      return checkFinite(normalize(r), `${name}(${args.map(show).join(', ')})`);
    }
    case 'AssignmentNode':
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
    const depth = (before.match(/\(/g)?.length ?? 0) - (before.match(/\)/g)?.length ?? 0);
    if (depth === 0) last = m;
  }
  if (!last) return { expr: text };
  return { expr: text.slice(0, last.index), target: text.slice(last.index + last[0].length).trim() };
}

export interface Evaluated {
  value: Value;
  /** Unit text the result should be shown in ("to ..."), normalized. */
  target?: string;
  /** The expression is a single literal, e.g. "4.7 kΩ": show it as typed. */
  isLiteral: boolean;
}

/** Evaluate one expression (no assignment), including an optional "to unit". */
export function evaluateExpression(text: string, ctx: EvalContext): Evaluated {
  const { expr, target } = splitTo(text);
  if (!expr.trim()) throw new CalcError('There is nothing to calculate before "to".');

  const { text: rewritten, literals } = rewriteLiterals(expr);
  let tree: MathNode;
  try {
    tree = math.parse(rewritten.replace(/[×·]/g, '*').replace(/−/g, '-'));
  } catch (e) {
    throw new CalcError(syntaxMessage(e));
  }
  let value = walk(tree, { ctx, literals });
  const isLiteral = tree.type === 'SymbolNode' && literals.has((tree as unknown as { name: string }).name);

  if (target === undefined) return { value, isLiteral };

  const unitText = normalizeUnitText(target).replace(/\s+/g, '');
  let targetUnit: Unit;
  try {
    targetUnit = math.unit(unitText);
  } catch {
    throw new CalcError(`"${target}" is not a unit I know.`);
  }
  if (!isUnit(value)) {
    throw new CalcError(`Can't convert ${described(value)} to ${prettyUnitText(unitText)}: the number has no unit.`);
  }
  if (!sameDims(dimsOf(value), dimsOf(targetUnit))) {
    throw new CalcError(
      `Can't convert ${described(value)} to ${prettyUnitText(unitText)}, which is ${describeKind(targetUnit).replace('a plain number', 'unitless')}.`,
    );
  }
  value = value.to(unitText);
  return { value, target: unitText, isLiteral: false };
}
