// A notebook is a list of lines, evaluated top to bottom. Each line sees the
// variables and functions defined on the lines above it.
//
// Kinds of line:
//   # text                      note
//   R1 = 4.7 kΩ                 assignment
//   V / R1                      expression (optionally "... to unit")
//   P(V, R) = V^2 / R           function definition
//   solve x^2 = 2 for x         numerical solve; defines x for the lines below
//   table(R, I, P)              table of vectors, one column each
//   meas = csv                  data table; the CSV text comes with the line
//   plot V_C(t) for t = 0 to 3 s   plot (see plot.ts)

import { M, setMessageLanguage, type MessageLang } from './messages';
import type { MathNode } from 'mathjs';
import { type Scalar, type Value, isVector } from './units';
import { CONSTANTS } from './constants';
import {
  CalcError,
  FUNCTIONS,
  type EvalContext,
  type Evaluated,
  type Parsed,
  type UserFunction,
  evaluateParsed,
  parseExpression,
  namesUsed,
  normalizeName,
  PM_PREFIX,
} from './evaluate';
import { isComplexScalar } from './complex';
import { UNIT_CALL_PREFIX } from './literals';
import { DEFAULT_SETTINGS, formatColumn, formatValue, formatMeasured, measuredTex, unitTex, valueTex, type FormatSettings, type FormatOptions } from './format';
import { propagate, MC_SAMPLES, type UncertainInfo, type Propagated } from './uncertain';
import { exprTex, nameTex, nodeTex } from './tex';
import { solveEquation } from './solve';
import { solveSystem } from './system';
import { parseCsv, CsvError, type DataTable } from './csv';
import { evaluatePlot, parsePlotSpec, type PlotResult } from './plot';

export type LineKind = 'empty' | 'note' | 'heading' | 'assignment' | 'expression' | 'function' | 'solve' | 'table' | 'data' | 'plot';

export interface TableResult {
  /** LaTeX for each column header (the expression that made the column). */
  headers: string[];
  /** Display text for each cell, row by row. */
  rows: string[][];
  /** Rows left out of `rows` (long data tables show the start and the end). */
  hidden?: number;
}

export interface LineResult {
  kind: LineKind;
  /** Variable or function name, for assignments, functions and solve lines. */
  name?: string;
  /** Computed value (absent on errors, notes and empty lines). */
  value?: Value;
  /** Result as display text, e.g. "2.553 mA". */
  display?: string;
  /** Plain-language error for this line. */
  error?: string;
  /** Note or heading text (without the leading #, ## or ###). */
  note?: string;
  /** For headings: 1 for "## Section", 2 for "### Subsection". */
  level?: number;
  /** The "# comment" after a calculation, if any. */
  comment?: string;
  /** Typeset line: name = formula = result. */
  tex?: string;
  /** Typeset line with the substitution step: name = formula = numbers = result. */
  texSteps?: string;
  /** For table and data lines. */
  table?: TableResult;
  /** For plot lines. */
  plot?: PlotResult;
  /** Standard uncertainty of `value`, when the line has one (same unit). */
  uncertainty?: Scalar;
}

/** "\\quad\\text{(...)}" after a typeset line. */
function texNote(text: string): string {
  return `\\quad\\text{(${text.replace(/[\\{}%#&_$^~]/g, (c) => (c === '%' ? '\\%' : ' '))})}`;
}

/**
 * Show a result with its uncertainty, if it has one. Returns the value to
 * store (the Monte Carlo mean, or the result itself) and a note, if any.
 */
function applyUncertainty(
  prop: Propagated,
  value: Value,
  result: LineResult,
  settings: FormatSettings,
  shown: FormatOptions,
): { value: Value; info?: UncertainInfo; note?: string } {
  switch (prop.kind) {
    case 'none':
      return { value };
    case 'skipped':
      return { value, note: prop.reason === 'vector' ? M().uncVector : M().uncComplex };
    case 'failed':
      throw new CalcError(prop.mcFailures ? M().mcFailed(prop.mcFailures, MC_SAMPLES) : M().uncFailed);
    case 'done': {
      const v = prop.info.value;
      result.value = v;
      result.uncertainty = prop.u;
      result.display = formatMeasured(v, prop.u, settings, shown);
      const note = prop.mc
        ? M().mcNote(prop.mc.samples, formatValue(prop.mc.low, settings, shown), formatValue(prop.mc.high, settings, shown))
        : undefined;
      return { value: v, info: prop.info, note };
    }
  }
}

const NAME = '[A-Za-z_\\u00B5\\u0370-\\u03FF][A-Za-z0-9_\\u00B5\\u0370-\\u03FF]*';
const ASSIGNMENT = new RegExp(`^(${NAME})\\s*=(?!=)(.*)$`);
const FUNCTION_DEF = new RegExp(`^(${NAME})\\s*\\(\\s*((?:${NAME})(?:\\s*,\\s*${NAME})*)?\\s*\\)\\s*=(?!=)(.*)$`);
const SOLVE = new RegExp(`^solve\\s+(.+?)\\s+for\\s+(${NAME}(?:\\s*,\\s*${NAME})*)(?:\\s+near\\s+(.+))?$`);
const TABLE = /^table\s*\((.*)\)$/;
const DATA = new RegExp(`^(${NAME})\\s*=\\s*csv$`);
const PLOT = /^plot(?:\s+(.*))?$/;
const RESERVED = new Set([...Object.keys(FUNCTIONS), 'to', 'pi', 'π', 'table', 'solve', 'for', 'near', 'plot', 'vs', 'csv']);

/** Data tables longer than this show their first and last rows only. */
export const MAX_TABLE_ROWS = 12;

interface Classified {
  kind: LineKind;
  text: string;
  level?: number;
  comment?: string;
  name?: string;
  params?: string[];
  guess?: string;
}

/** The names a line defines: one, or several for "solve ... for x, y". */
function namesDefined(line: Classified): string[] {
  if (line.kind === 'solve' && line.params) return line.params;
  return line.name ? [line.name] : [];
}

/** Remove a trailing "# comment" from a calculation line. */
function stripComment(line: string): string {
  const i = line.indexOf('#');
  return (i < 0 ? line : line.slice(0, i)).trim();
}

function classify(raw: string): Classified {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty', text: '' };
  // "## Section" and "### Subsection" are headings; "# text" is a note.
  const heading = /^(#{2,3})\s+(.*)$/.exec(trimmed);
  if (heading) return { kind: 'heading', text: heading[2].trim(), level: heading[1].length - 1 };
  if (trimmed.startsWith('#')) return { kind: 'note', text: trimmed.slice(1).trim() };
  const text = stripComment(trimmed);
  if (!text) return { kind: 'empty', text: '' };
  const hash = trimmed.indexOf('#');
  const comment = hash >= 0 ? trimmed.slice(hash + 1).trim() || undefined : undefined;
  const c = classifyCalc(text);
  return comment ? { ...c, comment } : c;
}

function classifyCalc(text: string): Classified {
  let m = SOLVE.exec(text);
  if (m) {
    const names = m[2].split(',').map((x) => normalizeName(x.trim()));
    if (names.length > 1) return { kind: 'solve', text: m[1], name: names.join(', '), params: names, guess: m[3] };
    return { kind: 'solve', text: m[1], name: names[0], guess: m[3] };
  }
  m = TABLE.exec(text);
  if (m) return { kind: 'table', text: m[1] };
  m = PLOT.exec(text);
  if (m) return { kind: 'plot', text: m[1] ?? '' };
  m = DATA.exec(text);
  if (m) return { kind: 'data', name: normalizeName(m[1]), text: '' };
  m = FUNCTION_DEF.exec(text);
  if (m) {
    const params = m[2] ? m[2].split(',').map((p) => normalizeName(p.trim())) : [];
    return { kind: 'function', name: normalizeName(m[1]), params, text: m[3].trim() };
  }
  m = ASSIGNMENT.exec(text);
  if (m) return { kind: 'assignment', name: normalizeName(m[1]), text: m[2].trim() };
  return { kind: 'expression', text };
}

function checkName(name: string, what: 'function' | 'parameter' | 'variable' | 'table'): void {
  if (RESERVED.has(name)) throw new CalcError(M().builtinName(name, what));
  if (name.startsWith('__')) throw new CalcError(M().noDoubleUnderscore);
}

/** Split "a, b, f(c, d)" at top-level commas. */
function splitArgs(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of text) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/**
 * "12.00 ± 0.02 V" or "4.7 kΩ ± 50 Ω" typed as is: the reader already sees the
 * value and its uncertainty (a ± in percent is still worked out).
 */
function isTypedUncertainty(p: Parsed): boolean {
  let t: MathNode = p.tree;
  if (t.type === 'FunctionNode' && (t as unknown as { fn: { name: string } }).fn.name.startsWith(UNIT_CALL_PREFIX)) {
    t = (t as unknown as { args: MathNode[] }).args[0];
  }
  while (t.type === 'ParenthesisNode') t = (t as unknown as { content: MathNode }).content;
  if (t.type !== 'FunctionNode') return false;
  const name = (t as unknown as { fn: { name: string } }).fn.name;
  if (!name.startsWith(PM_PREFIX) || name[PM_PREFIX.length] === 'r') return false;
  let plain = true;
  for (const a of (t as unknown as { args: MathNode[] }).args) {
    a.traverse((n) => {
      if (n.type === 'SymbolNode' && !p.literals.has((n as unknown as { name: string }).name)) plain = false;
      if (n.type === 'OperatorNode' || n.type === 'FunctionNode') plain = false;
    });
  }
  return plain;
}

/** A plain number or a typed literal: showing "= result" after it would only repeat it. */
function isSelfEvident(p: Parsed, ev: Evaluated): boolean {
  if (ev.target) return false;
  if (ev.isLiteral) return !isComplexScalar(ev.value); // 5∠30° V = (4.33 + 2.5j) V is worth showing
  let t: MathNode = p.tree;
  if (t.type === 'OperatorNode' && (t as unknown as { fn: string }).fn === 'unaryMinus') t = (t as unknown as { args: MathNode[] }).args[0];
  return t.type === 'ConstantNode';
}

/** A data table as a TableResult, with each column in its header unit if it has one. */
function dataTableResult(t: DataTable, settings: FormatSettings): TableResult {
  const formatted = t.columns.map((c) => formatColumn(c.values, settings, c.unit || undefined));
  const all = Array.from({ length: t.rows }, (_, i) => formatted.map((f) => f.cells[i]));
  const long = t.rows > MAX_TABLE_ROWS;
  return {
    headers: t.columns.map((c, k) => {
      const u = formatted[k].unit;
      const head = nameTex(c.name);
      return u ? `${head}\\ \\left[${u === '°' ? '{}^{\\circ}' : unitTex(u)}\\right]` : head;
    }),
    rows: long ? [...all.slice(0, MAX_TABLE_ROWS - 2), t.columns.map(() => '⋮'), all[t.rows - 1]] : all,
    hidden: long ? t.rows - (MAX_TABLE_ROWS - 1) : undefined,
  };
}

/**
 * Evaluate every line. Pure: same input always gives the same results.
 * `data[i]` is the CSV text that belongs to line i, for "name = csv" lines.
 */
export function evaluateNotebook(
  lines: string[],
  settings: FormatSettings = DEFAULT_SETTINGS,
  data: readonly (string | undefined | null)[] = [],
  lang: MessageLang = 'en',
): LineResult[] {
  // Messages come out in `lang`; anything evaluated afterwards is English again.
  setMessageLanguage(lang);
  try {
    return evaluateLines(lines, settings, data);
  } finally {
    setMessageLanguage('en');
  }
}

function evaluateLines(
  lines: string[],
  settings: FormatSettings,
  data: readonly (string | undefined | null)[],
): LineResult[] {
  const parsed = lines.map(classify);
  const scope = new Map<string, Value>();
  const functions = new Map<string, UserFunction>();
  const failed = new Map<string, number>();
  const tables = new Map<string, DataTable>();
  const uncertain = new Map<string, UncertainInfo>();

  return parsed.map((line, index) => {
    if (line.kind === 'empty') return { kind: 'empty' };
    if (line.kind === 'note') return { kind: 'note', note: line.text };
    if (line.kind === 'heading') return { kind: 'heading', note: line.text, level: line.level };

    const definedBelow = new Map<string, number>();
    parsed.forEach((p, j) => {
      for (const name of namesDefined(p)) if (j > index && !definedBelow.has(name)) definedBelow.set(name, j + 1);
    });
    const ctx: EvalContext = { scope, functions, definedBelow, failed, tables, uncertain, lineId: `L${index + 1}` };
    const result: LineResult = { kind: line.kind, name: line.name, ...(line.comment ? { comment: line.comment } : {}) };
    const lhsTex = line.name ? nameTex(line.name) : '';
    let p: Parsed | undefined;

    try {
      switch (line.kind) {
        case 'function': {
          const name = line.name!;
          checkName(name, 'function');
          if (!line.text) throw new CalcError(M().nothingAfterFunction(name));
          const params = line.params!;
          if (new Set(params).size !== params.length) throw new CalcError(M().duplicateParameter);
          params.forEach((q) => checkName(q, 'parameter'));
          p = parseExpression(line.text, false);
          const head = `${nameTex(name)}\\left(${params.map(nameTex).join(',\\ ')}\\right)`;
          result.tex = `${head} = ${exprTex(p, { settings })}`;
          // Every name in the formula must be a parameter or known above.
          const used = namesUsed(p.tree);
          for (const s of used.symbols) {
            if (params.includes(s) || scope.has(s) || tables.has(s) || p.literals.has(s) || s in CONSTANTS) continue;
            if (failed.has(s)) throw new CalcError(M().failedAbove(s, failed.get(s)!));
            throw new CalcError(M().notParameter(s, `${name}(${[...params, s].join(', ')})`));
          }
          for (const f of used.calls) {
            if (f in FUNCTIONS || functions.has(f) || p.literals.has(f)) continue;
            throw new CalcError(f === name ? M().callsItself(name) : M().noFunction(f));
          }
          functions.set(name, {
            name,
            params,
            parsed: p,
            scope: new Map(scope),
            functions: new Map(functions),
            tables: new Map(tables),
            uncertain: new Map(uncertain),
          });
          failed.delete(name);
          break;
        }

        case 'solve': {
          if (line.params) {
            // A system: solve a = b, c = d for x, y
            const names = line.params;
            if (new Set(names).size !== names.length) throw new CalcError(M().duplicateParameter);
            names.forEach((q) => checkName(q, 'variable'));
            const sys = solveSystem(line.text, names, line.guess, ctx);
            const shown: string[] = [];
            const texParts: string[] = [];
            const notes = new Set<string>();
            // Uncertain inputs: every unknown is propagated before any of them is stored.
            const props = sys.values.map((v, j) => propagate(() => solveSystem(line.text, names, line.guess, ctx).values[j], v, false));
            sys.values.forEach((v, j) => {
              const prop = props[j];
              const part: LineResult = { kind: 'solve' };
              const u = applyUncertainty(prop, v, part, settings, {});
              if (u.note) notes.add(u.note);
              shown.push(`${names[j]} = ${part.display ?? formatValue(v, settings)}`);
              texParts.push(`${nameTex(names[j])} = ${u.info ? measuredTex(u.value as Scalar, part.uncertainty!, settings) : valueTex(v, settings)}`);
              scope.set(names[j], v);
              if (u.info) uncertain.set(names[j], u.info);
              else uncertain.delete(names[j]);
              tables.delete(names[j]);
              failed.delete(names[j]);
            });
            result.value = sys.values;
            result.display = shown.join(', ');
            const eqs = sys.equations.map((e) => `${exprTex(e.lhs, { settings })} &= ${exprTex(e.rhs, { settings })}`);
            result.tex =
              `\\left\\{\\begin{aligned} ${eqs.join(' \\\\ ')} \\end{aligned}\\right.` +
              `\\quad\\Rightarrow\\quad ${texParts.join(',\\quad ')}${[...notes].map(texNote).join('')}`;
            break;
          }
          const name = line.name!;
          checkName(name, 'variable');
          const sol = solveEquation(line.text, name, line.guess, ctx);
          result.value = sol.value;
          result.display = formatValue(sol.value, settings);
          // Uncertain inputs: solve again with each one nudged a little.
          const prop = propagate(() => solveEquation(line.text, name, line.guess, ctx).value, sol.value, false);
          const u = applyUncertainty(prop, sol.value, result, settings, {});
          const answer = u.info ? measuredTex(u.value as Scalar, result.uncertainty!, settings) : valueTex(sol.value, settings);
          result.tex =
            `${exprTex(sol.lhs, { settings })} = ${exprTex(sol.rhs, { settings })}` +
            `\\quad\\Rightarrow\\quad ${lhsTex} = ${answer}${texNote(M().solvedNumerically)}${u.note ? texNote(u.note) : ''}`;
          scope.set(name, sol.value);
          if (u.info) uncertain.set(name, u.info);
          else uncertain.delete(name);
          tables.delete(name);
          failed.delete(name);
          break;
        }

        case 'data': {
          const name = line.name!;
          checkName(name, 'table');
          result.tex = `${lhsTex} = \\text{data table}`;
          let t: DataTable;
          try {
            t = parseCsv(data[index] ?? '');
          } catch (e) {
            if (e instanceof CsvError) throw new CalcError(e.message);
            throw e;
          }
          const rowsText = `${t.rows} row${t.rows === 1 ? '' : 's'}`;
          result.tex = `${lhsTex} = \\text{data table, ${rowsText}: } ${t.columns.map((c) => `${lhsTex}.${nameTex(c.name)}`).join(',\\ ')}`;
          result.display = `${rowsText}; columns ${t.columns.map((c) => `${name}.${c.name}`).join(', ')}`;
          result.table = dataTableResult(t, settings);
          tables.set(name, t);
          uncertain.delete(name);
          scope.delete(name);
          failed.delete(name);
          break;
        }

        case 'plot': {
          result.plot = evaluatePlot(parsePlotSpec(line.text), ctx, settings);
          break;
        }

        case 'table': {
          const args = splitArgs(line.text);
          if (!args.length) throw new CalcError(M().listColumns);
          const cols = args.map((a) => {
            const cp = parseExpression(a);
            return { p: cp, ev: evaluateParsed(cp, ctx) };
          });
          const lengths = cols.map((c) => (isVector(c.ev.value) ? c.ev.value.length : 1));
          const rows = Math.max(...lengths);
          const bad = lengths.find((n) => n !== 1 && n !== rows);
          if (bad !== undefined) throw new CalcError(M().columnLengths(rows, bad));
          const formatted = cols.map((c) => {
            const v = c.ev.value;
            return formatColumn(isVector(v) ? v : Array(rows).fill(v), settings, c.ev.target);
          });
          result.table = {
            headers: cols.map((c, k) => {
              const head = nodeTex(c.p.tree, c.p.literals, { settings });
              const u = formatted[k].unit;
              return u ? `${head}\\ \\left[${u === '°' ? '{}^{\\circ}' : unitTex(u)}\\right]` : head;
            }),
            rows: Array.from({ length: rows }, (_, i) => formatted.map((f) => f.cells[i])),
          };
          break;
        }

        case 'assignment':
        case 'expression': {
          if (line.name) {
            checkName(line.name, 'variable');
            if (!line.text) throw new CalcError(M().nothingAfterVariable(line.name));
          }
          p = parseExpression(line.text);
          const formula = exprTex(p, { settings });
          const lead = lhsTex ? `${lhsTex} = ` : '';
          result.tex = `${lead}${formula}`;
          const ev = evaluateParsed(p, ctx);
          result.value = ev.value;
          const shown = { target: ev.target, asEntered: ev.isLiteral, form: ev.form };
          result.display = formatValue(ev.value, settings, shown);
          const parsedLine = p;
          const u = applyUncertainty(
            propagate(() => evaluateParsed(parsedLine, ctx).value, ev.value, !!p.monteCarlo),
            ev.value,
            result,
            settings,
            shown,
          );
          const answer = u.info ? measuredTex(u.value as Scalar, result.uncertainty!, settings, shown) : valueTex(ev.value, settings, shown);
          const evident = u.info ? isTypedUncertainty(p) : isSelfEvident(p, ev);
          if (!evident && answer !== formula) result.tex = `${lead}${formula} = ${answer}`;
          const note = u.note ? texNote(u.note) : '';
          result.tex += note;
          // The worked step: the same formula with the values plugged in.
          const substituted = exprTex(p, {
            settings,
            substitute: (n) => scope.get(n) ?? (CONSTANTS[n]?.substitute ? CONSTANTS[n].value : undefined),
          });
          if (substituted !== formula && substituted !== answer) {
            result.texSteps = `${lead}${formula} = ${substituted} = ${answer}${note}`;
          }
          if (line.name) {
            scope.set(line.name, u.value);
            if (u.info) uncertain.set(line.name, u.info);
            else uncertain.delete(line.name);
            tables.delete(line.name);
            failed.delete(line.name);
          }
          break;
        }
      }
    } catch (e) {
      result.error = e instanceof CalcError ? e.message : M().internal;
      result.value = undefined;
      result.display = undefined;
      result.texSteps = undefined;
      for (const name of namesDefined(line)) {
        scope.delete(name);
        uncertain.delete(name);
        functions.delete(name);
        tables.delete(name);
        failed.set(name, index + 1);
      }
      if (!result.tex && p) result.tex = `${lhsTex ? `${lhsTex} = ` : ''}${exprTex(p, { settings })}`;
    }
    return result;
  });
}
