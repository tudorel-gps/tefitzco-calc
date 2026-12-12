// Finding quantity literals such as "4.7 kΩ", "9.81 m/s^2" or "30°".
//
// The rule: a unit is a unit only when it comes straight after a number.
// Everywhere else a name is a variable. That lets people call a variable
// V, m, h or t (very common in engineering) without it clashing with the
// units volt, metre, hour or tonne.
//
// A unit may also follow a vector in brackets: "[1, 2.2, 4.7] kΩ".
//
// Inside a unit, * / · join parts only with no spaces around them:
//   "5 km/h"   -> one quantity, 5 km per hour
//   "12 V / t" -> 12 volts divided by the variable t
//
// Complex numbers (j is the imaginary unit):
//   "4j", "4j Ω"        -> imaginary literals (j straight after the number)
//   "(3 + 4j) Ω"        -> a unit after brackets that hold only numbers and j
//   "5∠30° V", "5 V∠30°" -> a phasor: magnitude∠angle, the angle with its unit

import type { Unit } from 'mathjs';
import { math, normalizeUnitText, isUnitName, prettyUnitText, findDimension, dimsOf } from './units';
import { fromPolar } from './complex';
import { unitTex } from './format';
import type { Scalar } from './units';

export interface Literal {
  source: string; // as typed, e.g. "4.7 kΩ"
  /** A quantity; a plain or complex number for "4j" and "5∠30°". */
  value: Scalar;
  /** The number as typed ("4.7"), or '' for a unit after a vector: "[1, 2] kΩ". */
  numberText: string;
  /** The unit, normalized to math.js names ("kohm"). */
  unitText: string;
  /** LaTeX for the literal as typed, when it isn't just number + unit (complex forms). */
  tex?: string;
}

export interface Rewritten {
  text: string; // expression with literals replaced by placeholder names
  literals: Map<string, Literal>;
}

export const PLACEHOLDER_PREFIX = '__q';
/** "[...] unit" becomes a call __uN([...]) so it binds as one value. */
export const UNIT_CALL_PREFIX = '__u';

const IDENT_CHAR = /[A-Za-z0-9_Ͱ-ϿµΩ°]/;
const NUMBER = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;
const ATOM = /^(?:[A-Za-zµμΩΩ°][A-Za-zΩΩ]*)(?:\^(?:-?\d+(?:\.\d+)?|\(-?\d+(?:\.\d+)?\)))?/;

/** Try to read one unit atom (with optional power) at `s[i]`. Returns its end, or -1. */
function readAtom(s: string, i: number): number {
  const m = ATOM.exec(s.slice(i));
  if (!m) return -1;
  const end = i + m[0].length;
  // "m2" is a name, not metres followed by 2; "min(" is a function call.
  if (end < s.length && (IDENT_CHAR.test(s[end]) || s[end] === '(')) return -1;
  const name = normalizeUnitText(m[0].replace(/\^.*$/, ''));
  return isUnitName(name) ? end : -1;
}

/** Read a unit expression like "kg*m^2/s^2" starting at `i`. Returns its end, or -1. */
export function readUnit(s: string, i: number): number {
  let end = readAtom(s, i);
  if (end < 0) return -1;
  while (end < s.length - 1 && '*/·'.includes(s[end])) {
    const next = readAtom(s, end + 1);
    if (next < 0) break;
    end = next;
  }
  return end;
}

function makeUnit(n: number | math.Complex, unitText: string): Unit | undefined {
  try {
    return math.unit(n as number, unitText);
  } catch {
    return undefined; // not a unit after all: leave the text for the parser
  }
}

/** LaTeX for a number as typed: "4.7" stays, "1e-12" becomes 1\times 10^{-12}. */
export function typedNumberTex(text: string): string {
  const m = /^([^eE]*)[eE]([+-]?\d+)$/.exec(text);
  if (!m) return text;
  return `${m[1]}\\times 10^{${Number(m[2])}}`;
}

/** LaTeX for a unit as typed ("kohm" -> \mathrm{k\Omega}), with its leading space. */
export function unitTexOf(unitText: string): string {
  if (!unitText) return '';
  const pretty = prettyUnitText(unitText);
  return pretty === '°' ? '^{\\circ}' : `\\,${unitTex(pretty)}`;
}

function isAngleUnit(unitText: string): boolean {
  try {
    return findDimension(dimsOf(math.unit(unitText)))?.name === 'angle';
  } catch {
    return false;
  }
}

const SIGNED_NUMBER = /^[+\-−]?\s*(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;

/**
 * A phasor after its magnitude: "∠30°", "∠ -0.5 rad", optionally followed by
 * a unit when the magnitude had none ("5∠30° V").
 */
function readPhasor(
  expr: string,
  at: number,
  magnitude: number,
  magText: string,
  magUnit: string,
  skipSpaces: (j: number) => number,
): { end: number; value: Unit | math.Complex | number; unitText: string; tex: string } | undefined {
  let i = skipSpaces(at);
  if (expr[i] !== '∠') return undefined;
  i = skipSpaces(i + 1);
  const m = SIGNED_NUMBER.exec(expr.slice(i));
  if (!m) return undefined;
  const angleText = m[0].replace(/\s+/g, '').replace('−', '-');
  i += m[0].length;
  const unitStart = skipSpaces(i);
  const angleUnitEnd = readUnit(expr, unitStart);
  if (angleUnitEnd < 0) return undefined;
  const angleUnit = normalizeUnitText(expr.slice(unitStart, angleUnitEnd));
  if (!isAngleUnit(angleUnit)) return undefined;
  i = angleUnitEnd;
  let unitText = magUnit;
  if (!unitText) {
    const j = skipSpaces(i);
    const end = readUnit(expr, j);
    if (end > 0) {
      unitText = normalizeUnitText(expr.slice(j, end));
      i = end;
    }
  }
  const phi = math.unit(Number(angleText), angleUnit).toNumber('rad');
  const mag = unitText ? makeUnit(magnitude, unitText) : magnitude;
  if (mag === undefined) return undefined;
  const value = fromPolar(mag, phi) as Unit | math.Complex | number;
  const angleTex = `{${typedNumberTex(angleText)}}${unitTexOf(angleUnit)}`;
  return { end: i, value, unitText, tex: `${typedNumberTex(magText)}\\angle ${angleTex}${unitTexOf(unitText)}` };
}

/** Replace every "number unit" literal with a placeholder symbol. */
export function rewriteLiterals(expr: string): Rewritten {
  const literals = new Map<string, Literal>();
  let out = '';
  let i = 0;
  const brackets: number[] = []; // positions in `out` of open "["
  const parens: { out: number; expr: number }[] = []; // open "(" in `out` and in `expr`
  const skipSpaces = (j: number) => {
    while (j < expr.length && (expr[j] === ' ' || expr[j] === '\t')) j++;
    return j;
  };
  while (i < expr.length) {
    const c = expr[i];
    // Copy whole names (R1, x2, sin) so digits inside them aren't read as numbers.
    if (IDENT_CHAR.test(c) && !/[0-9]/.test(c)) {
      let j = i + 1;
      while (j < expr.length && IDENT_CHAR.test(expr[j])) j++;
      out += expr.slice(i, j);
      i = j;
      continue;
    }
    if (c === '(') {
      parens.push({ out: out.length, expr: i });
      out += c;
      i++;
      continue;
    }
    if (c === ')') {
      const open = parens.pop();
      const inside = open ? expr.slice(open.expr + 1, i) : '';
      const before = open && open.expr > 0 ? expr[open.expr - 1] : '';
      // "(3 + 4j) Ω", "(4.70 ± 0.05) kΩ": numbers, j and ± only, not a function call like f(2j).
      const numeric = open !== undefined && /[j±]|\+\/-/.test(inside) && /^[\d.eEj+\-−\s±/]+$/.test(inside) && !(before && IDENT_CHAR.test(before));
      const j = skipSpaces(i + 1);
      const unitEnd = numeric ? readUnit(expr, j) : -1;
      const unitText = unitEnd > 0 ? normalizeUnitText(expr.slice(j, unitEnd)) : '';
      const value = unitEnd > 0 ? makeUnit(1, unitText) : undefined;
      if (value && open) {
        const name = `${UNIT_CALL_PREFIX}${literals.size}`;
        literals.set(name, { source: expr.slice(j, unitEnd), value, numberText: '', unitText });
        out = `${out.slice(0, open.out)}${name}(${out.slice(open.out)}))`;
        i = unitEnd;
      } else {
        out += c;
        i++;
      }
      continue;
    }
    if (c === '[') {
      brackets.push(out.length);
      out += c;
      i++;
      continue;
    }
    if (c === ']') {
      const open = brackets.pop();
      const j = skipSpaces(i + 1);
      const unitEnd = open !== undefined ? readUnit(expr, j) : -1;
      const unitText = unitEnd > 0 ? normalizeUnitText(expr.slice(j, unitEnd)) : '';
      const value = unitEnd > 0 ? makeUnit(1, unitText) : undefined;
      if (value && open !== undefined) {
        const name = `${UNIT_CALL_PREFIX}${literals.size}`;
        literals.set(name, { source: expr.slice(j, unitEnd), value, numberText: '', unitText });
        out = `${out.slice(0, open)}${name}(${out.slice(open)}])`;
        i = unitEnd;
      } else {
        out += c;
        i++;
      }
      continue;
    }
    const num = /[0-9.]/.test(c) ? NUMBER.exec(expr.slice(i)) : null;
    if (num) {
      const numEnd = i + num[0].length;
      const add = (source: string, value: Literal['value'], numberText: string, unitText: string, tex?: string) => {
        const name = `${PLACEHOLDER_PREFIX}${literals.size}`;
        literals.set(name, { source, value, numberText, unitText, tex });
        out += ` ${name} `;
      };
      // "4j", "4j Ω": an imaginary number, optionally with a unit.
      if (expr[numEnd] === 'j' && !(numEnd + 1 < expr.length && (IDENT_CHAR.test(expr[numEnd + 1]) || expr[numEnd + 1] === '('))) {
        const z = math.complex(0, Number(num[0]));
        const j = skipSpaces(numEnd + 1);
        const unitEnd = readUnit(expr, j);
        const unitText = unitEnd > 0 ? normalizeUnitText(expr.slice(j, unitEnd)) : '';
        const withUnit = unitText ? makeUnit(z, unitText) : undefined;
        const end = withUnit ? unitEnd : numEnd + 1;
        const tex = `${typedNumberTex(num[0])}\\mathrm{j}${withUnit ? unitTexOf(unitText) : ''}`;
        add(expr.slice(i, end), (withUnit ?? z) as Literal['value'], num[0], withUnit ? unitText : '', tex);
        i = end;
        continue;
      }
      // "5∠30°", "5∠30° V": a phasor with no unit on the magnitude.
      const phasor = readPhasor(expr, numEnd, Number(num[0]), num[0], '', skipSpaces);
      if (phasor) {
        add(expr.slice(i, phasor.end), phasor.value as Literal['value'], num[0], phasor.unitText, phasor.tex);
        i = phasor.end;
        continue;
      }
      const j = skipSpaces(numEnd);
      const unitEnd = readUnit(expr, j);
      const unitText = unitEnd > 0 ? normalizeUnitText(expr.slice(j, unitEnd)) : '';
      const value = unitEnd > 0 ? makeUnit(Number(num[0]), unitText) : undefined;
      // "5 V∠30°": a phasor whose magnitude has the unit.
      const unitPhasor = value && !isAngleUnit(unitText) ? readPhasor(expr, unitEnd, Number(num[0]), num[0], unitText, skipSpaces) : undefined;
      if (unitPhasor) {
        add(expr.slice(i, unitPhasor.end), unitPhasor.value as Literal['value'], num[0], unitText, unitPhasor.tex);
        i = unitPhasor.end;
        continue;
      }
      if (value) {
        const name = `${PLACEHOLDER_PREFIX}${literals.size}`;
        literals.set(name, { source: expr.slice(i, unitEnd), value, numberText: num[0], unitText });
        out += ` ${name} `;
        i = unitEnd;
      } else {
        out += num[0];
        i = numEnd;
      }
      continue;
    }
    out += c;
    i++;
  }
  return { text: out, literals };
}
