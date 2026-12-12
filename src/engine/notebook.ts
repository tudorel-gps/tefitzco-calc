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
import { DEFAULT_SETTINGS, formatColumn, formatValue, unitTex, valueTex, type FormatSettings } from './format';
import { exprTex, nameTex, nodeTex } from './tex';
import { solveEquation } from './solve';

export type LineKind = 'empty' | 'note' | 'assignment' | 'expression' | 'function' | 'solve' | 'table';

export interface TableResult {
  /** LaTeX for each column header (the expression that made the column). */
  headers: string[];
  /** Display text for each cell, row by row. */
  rows: string[][];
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
  /** For table lines. */
  table?: TableResult;
}

const NAME = '[A-Za-z_\\u00B5\\u0370-\\u03FF][A-Za-z0-9_\\u00B5\\u0370-\\u03FF]*';
const ASSIGNMENT = new RegExp(`^(${NAME})\\s*=(?!=)(.*)$`);
const FUNCTION_DEF = new RegExp(`^(${NAME})\\s*\\(\\s*((?:${NAME})(?:\\s*,\\s*${NAME})*)?\\s*\\)\\s*=(?!=)(.*)$`);
const SOLVE = new RegExp(`^solve\\s+(.+?)\\s+for\\s+(${NAME})(?:\\s+near\\s+(.+))?$`);
const TABLE = /^table\s*\((.*)\)$/;
const RESERVED = new Set([...Object.keys(FUNCTIONS), 'to', 'pi', 'π', 'table', 'solve', 'for', 'near']);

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
  m = FUNCTION_DEF.exec(text);
  if (m) {
    const params = m[2] ? m[2].split(',').map((p) => normalizeName(p.trim())) : [];
    return { kind: 'function', name: normalizeName(m[1]), params, text: m[3].trim() };
  }
  m = ASSIGNMENT.exec(text);
  if (m) return { kind: 'assignment', name: normalizeName(m[1]), text: m[2].trim() };
  return { kind: 'expression', text };
}

function checkName(name: string, what: string): void {
  if (RESERVED.has(name)) throw new CalcError(`"${name}" is a built-in name. Pick another ${what} name.`);
  if (name.startsWith('__')) throw new CalcError(`Names cannot start with "__".`);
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
  if (ev.isLiteral) return true;
  let t: MathNode = p.tree;
  if (t.type === 'OperatorNode' && (t as unknown as { fn: string }).fn === 'unaryMinus') t = (t as unknown as { args: MathNode[] }).args[0];
  return t.type === 'ConstantNode';
}

/** Evaluate every line. Pure: same lines and settings always give the same results. */
export function evaluateNotebook(lines: string[], settings: FormatSettings = DEFAULT_SETTINGS): LineResult[] {
  const parsed = lines.map(classify);
  const scope = new Map<string, Value>();
  const functions = new Map<string, UserFunction>();
  const failed = new Map<string, number>();

  return parsed.map((line, index) => {
    if (line.kind === 'empty') return { kind: 'empty' };
    if (line.kind === 'note') return { kind: 'note', note: line.text };

    const definedBelow = new Map<string, number>();
    parsed.forEach((p, j) => {
      if (j > index && p.name && !definedBelow.has(p.name)) definedBelow.set(p.name, j + 1);
    });
    const ctx: EvalContext = { scope, functions, definedBelow, failed };
    const result: LineResult = { kind: line.kind, name: line.name };
    const lhsTex = line.name ? nameTex(line.name) : '';
    let p: Parsed | undefined;

    try {
      switch (line.kind) {
        case 'function': {
          const name = line.name!;
          checkName(name, 'function');
          if (!line.text) throw new CalcError(`Nothing after "=". Write a formula, like ${name}(x) = x^2.`);
          const params = line.params!;
          if (new Set(params).size !== params.length) throw new CalcError('Each parameter name may appear only once.');
          params.forEach((q) => checkName(q, 'parameter'));
          p = parseExpression(line.text, false);
          const head = `${nameTex(name)}\\left(${params.map(nameTex).join(',\\ ')}\\right)`;
          result.tex = `${head} = ${exprTex(p, { settings })}`;
          // Every name in the formula must be a parameter or known above.
          const used = namesUsed(p.tree);
          for (const s of used.symbols) {
            if (params.includes(s) || scope.has(s) || p.literals.has(s) || s in CONSTANTS) continue;
            if (failed.has(s)) throw new CalcError(`${s} has no value because line ${failed.get(s)} has an error.`);
            throw new CalcError(`${s} is not defined. Add it as a parameter, ${name}(${[...params, s].join(', ')}), or define it above.`);
          }
          for (const f of used.calls) {
            if (f in FUNCTIONS || functions.has(f) || p.literals.has(f)) continue;
            throw new CalcError(f === name ? `${name} cannot call itself.` : `There is no function called ${f}().`);
          }
          functions.set(name, { name, params, parsed: p, scope: new Map(scope), functions: new Map(functions) });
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
          failed.delete(name);
          break;
        }

        case 'table': {
          const args = splitArgs(line.text);
          if (!args.length) throw new CalcError('List the columns, like table(R, I, P).');
          const cols = args.map((a) => {
            const cp = parseExpression(a);
            return { p: cp, ev: evaluateParsed(cp, ctx) };
          });
          const lengths = cols.map((c) => (isVector(c.ev.value) ? c.ev.value.length : 1));
          const rows = Math.max(...lengths);
          const bad = lengths.find((n) => n !== 1 && n !== rows);
          if (bad !== undefined) throw new CalcError(`All columns need the same number of values (found ${rows} and ${bad}).`);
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
            if (!line.text) throw new CalcError(`Nothing after "=". Write a value, like ${line.name} = 4.7 kΩ.`);
          }
          p = parseExpression(line.text);
          const formula = exprTex(p, { settings });
          const lead = lhsTex ? `${lhsTex} = ` : '';
          result.tex = `${lead}${formula}`;
          const ev = evaluateParsed(p, ctx);
          result.value = ev.value;
          result.display = formatValue(ev.value, settings, { target: ev.target, asEntered: ev.isLiteral });
          const answer = valueTex(ev.value, settings, { target: ev.target, asEntered: ev.isLiteral });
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
            failed.delete(line.name);
          }
          break;
        }
      }
    } catch (e) {
      result.error = e instanceof CalcError ? e.message : 'Something went wrong while calculating this line.';
      result.value = undefined;
      result.display = undefined;
      result.texSteps = undefined;
      if (line.name) {
        scope.delete(line.name);
        functions.delete(line.name);
        failed.set(line.name, index + 1);
      }
      if (!result.tex && p) result.tex = `${lhsTex ? `${lhsTex} = ` : ''}${exprTex(p, { settings })}`;
    }
    return result;
  });
}
