// A notebook is a list of lines, evaluated top to bottom. Each line sees the
// variables defined on the lines above it.

import { type Value } from './units';
import { CalcError, FUNCTIONS, evaluateExpression } from './evaluate';
import { DEFAULT_SETTINGS, formatValue, type FormatSettings } from './format';

export type LineKind = 'empty' | 'note' | 'assignment' | 'expression';

export interface LineResult {
  kind: LineKind;
  /** Variable name, for assignments. */
  name?: string;
  /** Computed value (absent on errors, notes and empty lines). */
  value?: Value;
  /** Result as display text, e.g. "2.553 mA". */
  display?: string;
  /** Plain-language error for this line. */
  error?: string;
  /** Note text (without the leading #). */
  note?: string;
}

const NAME = '[A-Za-z_\\u0370-\\u03FF][A-Za-z0-9_\\u0370-\\u03FF]*';
const ASSIGNMENT = new RegExp(`^(${NAME})\\s*=(?!=)(.*)$`);
const RESERVED = new Set([...Object.keys(FUNCTIONS), 'to', 'pi', 'π']);

/** Remove a trailing "# comment" from a calculation line. */
function stripComment(line: string): string {
  const i = line.indexOf('#');
  return (i < 0 ? line : line.slice(0, i)).trim();
}

function classify(raw: string): { kind: LineKind; text: string; name?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'empty', text: '' };
  if (trimmed.startsWith('#')) return { kind: 'note', text: trimmed.slice(1).trim() };
  const text = stripComment(trimmed);
  if (!text) return { kind: 'empty', text: '' };
  const m = ASSIGNMENT.exec(text);
  if (m) return { kind: 'assignment', name: m[1], text: m[2].trim() };
  return { kind: 'expression', text };
}

/** Evaluate every line. Pure: same lines and settings always give the same results. */
export function evaluateNotebook(lines: string[], settings: FormatSettings = DEFAULT_SETTINGS): LineResult[] {
  const parsed = lines.map(classify);
  const scope = new Map<string, Value>();
  const failed = new Map<string, number>();

  return parsed.map((line, index) => {
    if (line.kind === 'empty') return { kind: 'empty' };
    if (line.kind === 'note') return { kind: 'note', note: line.text };

    const definedBelow = new Map<string, number>();
    parsed.forEach((p, j) => {
      if (j > index && p.kind === 'assignment' && p.name && !definedBelow.has(p.name)) definedBelow.set(p.name, j + 1);
    });

    const result: LineResult = { kind: line.kind, name: line.name };
    try {
      if (line.kind === 'assignment') {
        const name = line.name!;
        if (RESERVED.has(name)) throw new CalcError(`"${name}" is a built-in name. Pick another variable name.`);
        if (name.startsWith('__')) throw new CalcError('Variable names cannot start with "__".');
        if (!line.text) throw new CalcError(`Nothing after "=". Write a value, like ${name} = 4.7 kΩ.`);
      }
      const ev = evaluateExpression(line.text, { scope, definedBelow, failed });
      result.value = ev.value;
      result.display = formatValue(ev.value, settings, { target: ev.target, asEntered: ev.isLiteral });
      if (line.name) {
        scope.set(line.name, ev.value);
        failed.delete(line.name);
      }
    } catch (e) {
      result.error = e instanceof CalcError ? e.message : 'Something went wrong while calculating this line.';
      if (line.name) {
        scope.delete(line.name);
        failed.set(line.name, index + 1);
      }
    }
    return result;
  });
}
