// Turning a parsed expression into LaTeX (rendered with KaTeX in the UI).
//
// The person types plain ASCII ("R_1 * C / (2*pi)") and sees proper notation:
// fractions, exponents, Greek letters, subscripts, units in upright type.
// With `substitute`, variables are replaced by their values, which gives the
// "numbers plugged in" step of a worked solution.

import type { MathNode } from 'mathjs';
import type { Literal } from './literals';
import { UNIT_CALL_PREFIX, typedNumberTex, unitTexOf } from './literals';
import { type Value, isUnit, isVector, prettyUnitText } from './units';
import { type FormatSettings, DEFAULT_SETTINGS, unitTex, valueTex, numberParts } from './format';
import { CONSTANTS } from './constants';
import { isComplexScalar } from './complex';
import { type Parsed, PM_PREFIX } from './evaluate';

export interface TexOptions {
  settings?: FormatSettings;
  /** Replace a variable by its value (return undefined to keep the name). */
  substitute?: (name: string) => Value | undefined;
}

// ---- names ----------------------------------------------------------------

const GREEK_NAMES = [
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta', 'iota', 'kappa', 'lambda', 'mu',
  'nu', 'xi', 'pi', 'rho', 'sigma', 'tau', 'upsilon', 'phi', 'chi', 'psi', 'omega',
  'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega',
];
const GREEK_WORD: Record<string, string> = Object.fromEntries(GREEK_NAMES.map((g) => [g, `\\${g}`]));
GREEK_WORD.epsilon = '\\varepsilon';
GREEK_WORD.phi = '\\varphi';

const GREEK_CHAR: Record<string, string> = {
  α: '\\alpha', β: '\\beta', γ: '\\gamma', δ: '\\delta', ε: '\\varepsilon', ϵ: '\\epsilon', ζ: '\\zeta', η: '\\eta',
  θ: '\\theta', ι: '\\iota', κ: '\\kappa', λ: '\\lambda', μ: '\\mu', ν: '\\nu', ξ: '\\xi', π: '\\pi', ρ: '\\rho',
  σ: '\\sigma', ς: '\\varsigma', τ: '\\tau', υ: '\\upsilon', φ: '\\varphi', ϕ: '\\phi', χ: '\\chi', ψ: '\\psi', ω: '\\omega',
  Γ: '\\Gamma', Δ: '\\Delta', Θ: '\\Theta', Λ: '\\Lambda', Ξ: '\\Xi', Π: '\\Pi', Σ: '\\Sigma', Υ: '\\Upsilon',
  Φ: '\\Phi', Ψ: '\\Psi', Ω: '\\Omega',
};

function wordTex(word: string, upright: boolean): string {
  if (GREEK_WORD[word]) return GREEK_WORD[word];
  const chars = [...word];
  if (chars.length === 1) return GREEK_CHAR[word] ?? word;
  const hasGreek = chars.some((c) => GREEK_CHAR[c]);
  if (hasGreek) return chars.map((c) => (GREEK_CHAR[c] ? `${GREEK_CHAR[c]} ` : c)).join('').trim();
  return upright ? `\\mathrm{${word}}` : `\\mathit{${word}}`;
}

const SPECIAL_NAMES: Record<string, string> = {
  kB: 'k_{\\mathrm{B}}',
  eps0: '\\varepsilon_{0}',
  epsilon0: '\\varepsilon_{0}',
  mu0: '\\mu_{0}',
};

/**
 * LaTeX for a variable or function name.
 * R_1 -> R_{1}, R1 -> R_{1}, V_in -> V_{\mathrm{in}}, tau -> \tau, ε0 -> \varepsilon_{0}.
 */
export function nameTex(name: string): string {
  if (SPECIAL_NAMES[name]) return SPECIAL_NAMES[name];
  let base = name;
  let sub = '';
  const u = name.indexOf('_');
  if (u > 0 && u < name.length - 1) {
    base = name.slice(0, u);
    sub = name.slice(u + 1);
  } else {
    const m = /^(.*\D)(\d+)$/.exec(name);
    if (m) {
      base = m[1];
      sub = m[2];
    }
  }
  const baseTex = wordTex(base, false);
  if (!sub) return baseTex;
  const subTex = /^\d+$/.test(sub) ? sub : sub.split('_').map((p) => wordTex(p, true)).join(',');
  return `${baseTex}_{${subTex}}`;
}

// ---- numbers and literals ------------------------------------------------------

export { typedNumberTex };

function literalTex(lit: Literal): string {
  if (lit.tex) return lit.tex;
  const unit = prettyUnitText(lit.unitText);
  const u = unit === '°' ? '^{\\circ}' : `\\,${unitTex(unit)}`;
  return `${typedNumberTex(lit.numberText)}${u}`;
}

// ---- the tree ---------------------------------------------------------------

// Precedence of what a piece of LaTeX looks like, to decide on brackets.
const ADD = 1;
const MUL = 2;
const NEG = 3;
const POW = 4;
const ATOM = 5;

interface T {
  tex: string;
  prec: number;
  /** A substituted value (number with unit). */
  sub?: boolean;
}

const FUNCTION_TEX: Record<string, string> = {
  sin: '\\sin', cos: '\\cos', tan: '\\tan', asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan',
  sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', ln: '\\ln', log: '\\log_{10}', log10: '\\log_{10}',
  log2: '\\log_{2}', min: '\\min', max: '\\max',
  arg: '\\arg', phase: '\\arg', re: '\\operatorname{Re}', im: '\\operatorname{Im}', ZL: '\\operatorname{ZL}', ZC: '\\operatorname{ZC}',
};

const OPERATOR_NAMES = new Set(['sum', 'mean', 'length', 'dot', 'cross', 'round', 'atan2', 'slope', 'intercept', 'polar', 'series', 'trace', 'identity', 'linsolve', 'prod', 'median', 'std', 'rsquared', 'interp', 'trapz']);

function paren(t: T): string {
  return `\\left(${t.tex}\\right)`;
}

function wrapIf(t: T, cond: boolean): string {
  return cond ? paren(t) : t.tex;
}

/** Strip one pair of brackets the person typed (they are implied by \frac or ^{ }). */
function unwrap(node: MathNode): MathNode {
  return node.type === 'ParenthesisNode' ? (node as unknown as { content: MathNode }).content : node;
}

function valuePrec(v: Value, tex: string): number {
  if (isVector(v)) return ATOM;
  // "3 + 4j" needs brackets inside a product; "(3 + 4j) Ω", "5∠30°" and "4j" don't.
  if (isComplexScalar(v)) {
    if (tex.startsWith('-')) return ADD;
    if (tex.includes('\\angle')) return MUL;
    return tex.startsWith('\\left(') || !/.[+-]/.test(tex) ? MUL : ADD;
  }
  const n = isUnit(v) ? v.toNumber() : (v as number);
  if (n < 0 || tex.startsWith('-')) return ADD;
  if (isUnit(v) || tex.includes('\\times')) return MUL;
  return ATOM;
}

class TexWriter {
  /** Inside an exponent: write a/b instead of a tiny \frac. */
  private inExponent = 0;
  /** Variables of integral(f, x, ...) and the like: never replaced by a value. */
  private bound = new Set<string>();

  constructor(
    private literals: Map<string, Literal>,
    private settings: FormatSettings,
    private substitute?: (name: string) => Value | undefined,
  ) {}

  node(node: MathNode): T {
    const n = node as unknown as Record<string, unknown>;
    switch (node.type) {
      case 'ConstantNode': {
        const v = n.value as number;
        const s = String(v);
        const tex = /e/.test(s) ? (() => {
          const { mantissa, exponent } = numberParts(v, { sigFigs: 15, notation: 'scientific' });
          return `${mantissa}\\times 10^{${exponent}}`;
        })() : s;
        return { tex, prec: tex.includes('\\times') ? MUL : ATOM };
      }
      case 'SymbolNode':
        return this.symbol(n.name as string);
      case 'ParenthesisNode':
        return { tex: paren(this.node(n.content as MathNode)), prec: ATOM };
      case 'OperatorNode':
        return this.operator(n.fn as string, n.op as string, n.args as MathNode[], !!n.implicit);
      case 'FunctionNode':
        return this.call((n.fn as { name?: string }).name ?? '', n.args as MathNode[]);
      case 'ArrayNode': {
        const items = n.items as MathNode[];
        if (items.length && items.every((i) => i.type === 'ArrayNode')) {
          // [1, 2; 3, 4]: a matrix.
          const rows = items.map((r) => ((r as unknown as { items: MathNode[] }).items).map((i) => this.node(i).tex).join(' & '));
          return { tex: `\\begin{bmatrix} ${rows.join(' \\\\ ')} \\end{bmatrix}`, prec: ATOM };
        }
        return { tex: `\\left[${items.map((i) => this.node(i).tex).join(',\\ ')}\\right]`, prec: ATOM };
      }
      case 'RangeNode': {
        const a = this.node(n.start as MathNode).tex;
        const b = this.node(n.end as MathNode).tex;
        const step = n.step ? `\\ \\text{step}\\ ${this.node(n.step as MathNode).tex}` : '';
        return { tex: `\\left(${a}\\ \\text{to}\\ ${b}${step}\\right)`, prec: ATOM };
      }
      case 'AccessorNode': {
        const index = n.index as { dimensions: MathNode[]; dotNotation?: boolean };
        if (index.dotNotation) {
          // A column of a data table: meas.V_out
          const col = String((index.dimensions[0] as unknown as { value: unknown }).value);
          const obj = (n.object as unknown as { name?: string }).name;
          return { tex: `${obj ? nameTex(obj) : this.node(n.object as MathNode).tex}.${nameTex(col)}`, prec: ATOM };
        }
        const obj = this.node(n.object as MathNode);
        const idx = (n.index as { dimensions: MathNode[] }).dimensions.map((d) => this.node(d).tex).join(',');
        return { tex: `${wrapIf(obj, obj.prec < ATOM)}\\left[${idx}\\right]`, prec: ATOM };
      }
      default:
        return { tex: '\\text{?}', prec: ATOM };
    }
  }

  private symbol(name: string): T {
    const lit = this.literals.get(name);
    if (lit) return { tex: literalTex(lit), prec: MUL, sub: true };
    const v = this.bound.has(name) ? undefined : this.substitute?.(name);
    if (v !== undefined) {
      const tex = valueTex(v, this.settings);
      return { tex, prec: valuePrec(v, tex), sub: true };
    }
    const c = CONSTANTS[name];
    if (name === 'j' && c) return { tex: c.tex, prec: ATOM }; // the imaginary unit, upright
    return { tex: c && !/^[A-Za-z]$/.test(name) ? c.tex : nameTex(name), prec: ATOM };
  }

  private operator(fn: string, op: string, args: MathNode[], implicit: boolean): T {
    const [a, b] = args;
    switch (fn) {
      case 'add':
      case 'subtract': {
        const l = this.node(a);
        const r = this.node(b);
        return { tex: `${l.tex} ${fn === 'add' ? '+' : '-'} ${wrapIf(r, r.prec <= ADD)}`, prec: ADD };
      }
      case 'unaryMinus': {
        const x = this.node(a);
        return { tex: `-${wrapIf(x, x.prec <= ADD || (x.prec === MUL && !x.sub))}`, prec: NEG };
      }
      case 'unaryPlus':
        return this.node(a);
      case 'multiply': {
        const l = this.node(a);
        const r = this.node(b);
        const lt = wrapIf(l, l.prec < MUL);
        const rt = wrapIf(r, r.prec < MUL);
        const dot = !implicit && (l.sub || r.sub || /^[\d-]/.test(rt) || /\\times|\\,\\mathrm/.test(lt));
        return { tex: `${lt}${dot ? ' \\cdot ' : '\\,'}${rt}`, prec: MUL };
      }
      case 'divide': {
        if (this.inExponent) {
          const l = this.node(a);
          const r = this.node(b);
          return { tex: `${wrapIf(l, l.prec < MUL)}/${wrapIf(r, r.prec < POW)}`, prec: MUL };
        }
        const top = this.node(unwrap(a));
        const bottom = this.node(unwrap(b));
        return { tex: `\\frac{${top.tex}}{${bottom.tex}}`, prec: POW };
      }
      case 'pow': {
        const base = this.node(a);
        const exp = this.exponent(unwrap(b));
        return { tex: `${wrapIf(base, base.prec < ATOM)}^{${exp.tex}}`, prec: POW, sub: base.sub };
      }
      default: {
        const l = this.node(a);
        const r = b ? this.node(b) : undefined;
        return { tex: r ? `${l.tex}\\ \\mathrm{${op}}\\ ${r.tex}` : `${op}${l.tex}`, prec: ADD };
      }
    }
  }

  private exponent(node: MathNode): T {
    this.inExponent++;
    try {
      return this.node(node);
    } finally {
      this.inExponent--;
    }
  }

  /** a ± b, a ± 5 %, (4.70 ± 0.05) kΩ. */
  private plusMinus(name: string, args: MathNode[]): T {
    const kind = name[PM_PREFIX.length];
    const typed = this.literals.get(name)?.numberText;
    const l = typed ? { tex: typedNumberTex(typed), prec: ATOM } : this.node(unwrap(args[0]));
    const right = unwrap(args[1]);
    if (kind === 'r') return { tex: `${wrapIf(l, l.prec < ADD)} \\pm ${this.node(right).tex}\\,\\%`, prec: ADD };
    const lit = right.type === 'SymbolNode' ? this.literals.get((right as unknown as { name: string }).name) : undefined;
    if (kind === 'n' && lit?.numberText && lit.unitText) {
      return { tex: `\\left(${l.tex} \\pm ${typedNumberTex(lit.numberText)}\\right)${unitTexOf(lit.unitText)}`, prec: MUL };
    }
    const r = this.node(right);
    return { tex: `${wrapIf(l, l.prec < ADD)} \\pm ${wrapIf(r, r.prec <= ADD)}`, prec: ADD };
  }

  /** integral, derivative, sumof, prodof, maxof, minof, argmax, argmin, in the usual notation. */
  private formula(name: string, args: MathNode[]): T | undefined {
    const shape: Record<string, number> = { integral: 4, derivative: 3, sumof: 4, prodof: 4, maxof: 4, minof: 4, argmax: 4, argmin: 4 };
    if (shape[name] !== args.length || args[1].type !== 'SymbolNode') return undefined;
    const x = (args[1] as unknown as { name: string }).name;
    const xt = nameTex(x);
    const limits = args.slice(2).map((a) => this.node(a).tex);
    const had = this.bound.has(x);
    this.bound.add(x);
    const body = this.node(args[0]);
    if (!had) this.bound.delete(x);
    const wrapped = body.prec <= ADD ? paren(body) : body.tex;
    switch (name) {
      case 'integral':
        return { tex: `\\int_{${limits[0]}}^{${limits[1]}} ${wrapped}\\,\\mathrm{d}${xt}`, prec: ADD };
      case 'derivative':
        return { tex: `\\left.\\frac{\\mathrm{d}}{\\mathrm{d}${xt}}${paren(body)}\\right|_{${xt} = ${limits[0]}}`, prec: ATOM };
      case 'sumof':
        return { tex: `\\sum_{${xt} = ${limits[0]}}^{${limits[1]}} ${wrapped}`, prec: ADD };
      case 'prodof':
        return { tex: `\\prod_{${xt} = ${limits[0]}}^{${limits[1]}} ${wrapped}`, prec: ADD };
      default: {
        const op = { maxof: '\\max', minof: '\\min', argmax: '\\operatorname{arg\\,max}', argmin: '\\operatorname{arg\\,min}' }[name]!;
        return { tex: `\\underset{${limits[0]} \\le ${xt} \\le ${limits[1]}}{${op}} ${wrapped}`, prec: ADD };
      }
    }
  }

  private call(name: string, args: MathNode[]): T {
    const lit = name.startsWith(UNIT_CALL_PREFIX) ? this.literals.get(name) : undefined;
    if (lit) {
      const inner = this.node(args[0]);
      return { tex: `${inner.tex}\\,${unitTex(prettyUnitText(lit.unitText))}`, prec: MUL };
    }
    if (name.startsWith(PM_PREFIX)) return this.plusMinus(name, args);
    const form = this.formula(name, args);
    if (form) return form;
    const parts = args.map((x) => this.node(x).tex);
    const list = parts.join(',\\ ');
    switch (name) {
      case 'sqrt':
        return { tex: `\\sqrt{${list}}`, prec: ATOM };
      case 'abs':
        return { tex: `\\left|${list}\\right|`, prec: ATOM };
      case 'norm':
        return { tex: `\\left\\lVert ${list}\\right\\rVert`, prec: ATOM };
      case 'floor':
        return { tex: `\\left\\lfloor ${list}\\right\\rfloor`, prec: ATOM };
      case 'ceil':
        return { tex: `\\left\\lceil ${list}\\right\\rceil`, prec: ATOM };
      case 'exp':
        return { tex: `e^{${this.exponent(args[0]).tex}}`, prec: POW };
      case 'conj':
        return { tex: `\\overline{${list}}`, prec: ATOM };
      case 'transpose':
        return { tex: `${wrapIf(this.node(args[0]), this.node(args[0]).prec < ATOM)}^{\\mathsf{T}}`, prec: POW };
      case 'inv':
        return { tex: `${wrapIf(this.node(args[0]), this.node(args[0]).prec < ATOM)}^{-1}`, prec: POW };
      case 'det':
        return { tex: `\\det ${wrapIf(this.node(args[0]), this.node(args[0]).prec < ATOM)}`, prec: MUL };
      case 'parallel':
        // Z₁ ∥ Z₂: the usual way to write impedances in parallel.
        if (args.length > 1) return { tex: args.map((x) => wrapIf(this.node(x), this.node(x).prec <= ADD)).join(' \\parallel '), prec: ADD };
        break;
    }
    const head = FUNCTION_TEX[name] ?? (OPERATOR_NAMES.has(name) ? `\\operatorname{${name}}` : nameTex(name));
    return { tex: `${head}\\left(${list}\\right)`, prec: ATOM };
  }
}

/** LaTeX for a parsed expression. */
export function exprTex(p: Parsed, opts: TexOptions = {}): string {
  return new TexWriter(p.literals, opts.settings ?? DEFAULT_SETTINGS, opts.substitute).node(p.tree).tex;
}

/** LaTeX for one node of a parsed expression (used for table headers). */
export function nodeTex(node: MathNode, literals: Map<string, Literal>, opts: TexOptions = {}): string {
  return new TexWriter(literals, opts.settings ?? DEFAULT_SETTINGS, opts.substitute).node(node).tex;
}
