import { evaluateNotebook, DEFAULT_SETTINGS, type FormatSettings, type LineResult, type Value } from '../src/engine';

/** Evaluate lines and return the results. */
export function run(lines: string[], settings: FormatSettings = DEFAULT_SETTINGS): LineResult[] {
  return evaluateNotebook(lines, settings);
}

/** Result of the last line. */
export function last(lines: string[], settings?: FormatSettings): LineResult {
  const r = run(lines, settings);
  return r[r.length - 1];
}

/** Numeric value of a result, in the given unit (or as a plain number). */
export function valueIn(v: Value | undefined, unit?: string): number {
  if (v === undefined) throw new Error('no value');
  if (typeof v === 'number') return v;
  if (Array.isArray(v)) throw new Error('vector, not a scalar');
  return unit ? v.toNumber(unit) : v.toSI().toNumber();
}
