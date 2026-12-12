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

import type { Unit } from 'mathjs';
import { math, normalizeUnitText, isUnitName } from './units';

export interface Literal {
  source: string; // as typed, e.g. "4.7 kΩ"
  value: Unit;
  /** The number as typed ("4.7"), or '' for a unit after a vector: "[1, 2] kΩ". */
  numberText: string;
  /** The unit, normalized to math.js names ("kohm"). */
  unitText: string;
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

function makeUnit(n: number, unitText: string): Unit | undefined {
  try {
    return math.unit(n, unitText);
  } catch {
    return undefined; // not a unit after all: leave the text for the parser
  }
}

/** Replace every "number unit" literal with a placeholder symbol. */
export function rewriteLiterals(expr: string): Rewritten {
  const literals = new Map<string, Literal>();
  let out = '';
  let i = 0;
  const brackets: number[] = []; // positions in `out` of open "["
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
      const j = skipSpaces(numEnd);
      const unitEnd = readUnit(expr, j);
      const unitText = unitEnd > 0 ? normalizeUnitText(expr.slice(j, unitEnd)) : '';
      const value = unitEnd > 0 ? makeUnit(Number(num[0]), unitText) : undefined;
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
