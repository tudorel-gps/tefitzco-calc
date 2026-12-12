import { evaluateNotebook, DEFAULT_SETTINGS, type FormatSettings, type LineResult, type Value } from '../src/engine';
import type { Unit } from 'mathjs';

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
  const u = v as Unit;
  return unit ? u.toNumber(unit) : u.toSI().toNumber();
}

/** Real and imaginary parts of a complex (or real) result, in the given unit. */
export function partsIn(v: Value | undefined, unit?: string): { re: number; im: number } {
  if (v === undefined) throw new Error('no value');
  if (Array.isArray(v)) throw new Error('vector, not a scalar');
  if (typeof v === 'number') return { re: v, im: 0 };
  const isUnitValue = (v as { type?: string }).type === 'Unit';
  const z = (isUnitValue ? (unit ? (v as Unit).toNumeric(unit) : (v as Unit).toSI().toNumeric()) : v) as unknown as
    | number
    | { re: number; im: number };
  return typeof z === 'number' ? { re: z, im: 0 } : { re: z.re, im: z.im };
}
