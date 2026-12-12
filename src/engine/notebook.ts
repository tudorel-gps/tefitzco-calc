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
import { type Value, isVector } from './units';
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
} from './evaluate';
import { isComplexScalar } from './complex';
import { DEFAULT_SETTINGS, formatColumn, formatValue, unitTex, valueTex, type FormatSettings } from './format';
import { exprTex, nameTex, nodeTex } from './tex';
import { solveEquation } from './solve';
import { parseCsv, CsvError, type DataTable } from './csv';
import { evaluatePlot, parsePlotSpec, type PlotResult } from './plot';

export type LineKind = 'empty' | 'note' | 'assignment' | 'expression' | 'function' | 'solve' | 'table' | 'data' | 'plot';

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
  /** Note text (without the leading #). */
  note?: string;
  /** Typeset line: name = formula = result. */
  tex?: string;
  /** Typeset line with the substitution step: name = formula = numbers = result. */
  texSteps?: string;
  /** For table and data lines. */
  table?: TableResult;
  /** For plot lines. */
  plot?: PlotResult;
}

const NAME = '[A-Za-z_\\u00B5\\u0370-\\u03FF][A-Za-z0-9_\\u00B5\\u0370-\\u03FF]*';
const ASSIGNMENT = new RegExp(`^(${NAME})\\s*=(?!=)(.*)$`);
const FUNCTION_DEF = new RegExp(`^(${NAME})\\s*\\(\\s*((?:${NAME})(?:\\s*,\\s*${NAME})*)?\\s*\\)\\s*=(?!=)(.*)$`);
const SOLVE = new RegExp(`^solve\\s+(.+?)\\s+for\\s+(${NAME})(?:\\s+near\\s+(.+))?$`);
const TABLE = /^table\s*\((.*)\)$/;
const DATA = new RegExp(`^(${NAME})\\s*=\\s*csv$`);
const PLOT = /^plot(?:\s+(.*))?$/;
const RESERVED = new Set([...Object.keys(FUNCTIONS), 'to', 'pi', 'π', 'table', 'solve', 'for', 'near', 'plot', 'vs', 'csv']);

/** Data tables longer than this show their first and last rows only. */
export const MAX_TABLE_ROWS = 12;

interface Classified {
  kind: LineKind;
  text: string;
  name?: string;
  params?: string[];
  guess?: string;
}

/** Remove a trailing "# comment" from a calculation line. */
function stripComment(line: string): string {
  const i = line.indexOf('#');
  return (i < 0 ? line : line.slice(0, i)).trim();
}

function classify(raw: string): Classified {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty', text: '' };
  if (trimmed.startsWith('#')) return { kind: 'note', text: trimmed.slice(1).trim() };
  const text = stripComment(trimmed);
  if (!text) return { kind: 'empty', text: '' };
  let m = SOLVE.exec(text);
  if (m) return { kind: 'solve', text: m[1], name: normalizeName(m[2]), guess: m[3] };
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

  return parsed.map((line, index) => {
    if (line.kind === 'empty') return { kind: 'empty' };
    if (line.kind === 'note') return { kind: 'note', note: line.text };

    const definedBelow = new Map<string, number>();
    parsed.forEach((p, j) => {
      if (j > index && p.name && !definedBelow.has(p.name)) definedBelow.set(p.name, j + 1);
    });
    const ctx: EvalContext = { scope, functions, definedBelow, failed, tables };
    const result: LineResult = { kind: line.kind, name: line.name };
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
          functions.set(name, { name, params, parsed: p, scope: new Map(scope), functions: new Map(functions), tables: new Map(tables) });
          failed.delete(name);
          break;
        }

        case 'solve': {
          const name = line.name!;
          checkName(name, 'variable');
          const sol = solveEquation(line.text, name, line.guess, ctx);
          result.value = sol.value;
          result.display = formatValue(sol.value, settings);
          result.tex =
            `${exprTex(sol.lhs, { settings })} = ${exprTex(sol.rhs, { settings })}` +
            `\\quad\\Rightarrow\\quad ${lhsTex} = ${valueTex(sol.value, settings)}\\quad\\text{(solved numerically)}`;
          scope.set(name, sol.value);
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
          const answer = valueTex(ev.value, settings, shown);
          if (!isSelfEvident(p, ev) && answer !== formula) result.tex = `${lead}${formula} = ${answer}`;
          // The worked step: the same formula with the values plugged in.
          const substituted = exprTex(p, {
            settings,
            substitute: (n) => scope.get(n) ?? (CONSTANTS[n]?.substitute ? CONSTANTS[n].value : undefined),
          });
          if (substituted !== formula && substituted !== answer) {
            result.texSteps = `${lead}${formula} = ${substituted} = ${answer}`;
          }
          if (line.name) {
            scope.set(line.name, ev.value);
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
      if (line.name) {
        scope.delete(line.name);
        functions.delete(line.name);
        tables.delete(line.name);
        failed.set(line.name, index + 1);
      }
      if (!result.tex && p) result.tex = `${lhsTex ? `${lhsTex} = ` : ''}${exprTex(p, { settings })}`;
    }
    return result;
  });
}
