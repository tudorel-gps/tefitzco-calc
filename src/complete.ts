// Autocomplete for a notebook line: names defined above, functions,
// constants, units after a number, and symbols that are hard to type
// (\angle → ∠, \pm → ±, \ohm → Ω, \mu → µ, Greek letters). Pure: the page
// (main.ts) shows the list and inserts the choice.

import { FUNCTIONS, CONSTANTS } from './engine';

export type CompletionKind = 'variable' | 'function' | 'constant' | 'unit' | 'symbol';

export interface Completion {
  /** What the list shows. */
  label: string;
  /** What replaces the typed word. */
  insert: string;
  kind: CompletionKind;
  /** Short extra text: the arguments of a function, the symbol's name. */
  detail?: string;
}

export interface CompletionResult {
  /** The typed text from..to (caret) is replaced by the chosen item's insert. */
  from: number;
  to: number;
  items: Completion[];
}

export interface CompletionContext {
  /** Variables defined on the lines above. */
  variables: string[];
  /** Functions defined on the lines above. */
  functions: string[];
}

const MAX_ITEMS = 8;

/** Symbols typed as \name. */
export const SYMBOLS: [string, string][] = [
  ['angle', '∠'],
  ['pm', '±'],
  ['deg', '°'],
  ['ohm', 'Ω'],
  ['micro', 'µ'],
  ['mu', 'µ'],
  ['pi', 'π'],
  ['tau', 'τ'],
  ['omega', 'ω'],
  ['Omega', 'Ω'],
  ['alpha', 'α'],
  ['beta', 'β'],
  ['gamma', 'γ'],
  ['delta', 'δ'],
  ['Delta', 'Δ'],
  ['epsilon', 'ε'],
  ['eta', 'η'],
  ['theta', 'θ'],
  ['lambda', 'λ'],
  ['rho', 'ρ'],
  ['sigma', 'σ'],
  ['phi', 'φ'],
];

/** Common units, in the order they are offered. */
export const UNITS = [
  'V', 'mV', 'kV', 'µV', 'A', 'mA', 'µA', 'nA', 'Ω', 'kΩ', 'MΩ', 'mΩ', 'W', 'mW', 'kW', 'µW',
  'F', 'µF', 'nF', 'pF', 'mF', 'H', 'mH', 'µH', 'nH', 'Hz', 'kHz', 'MHz', 'GHz',
  's', 'ms', 'µs', 'ns', 'ps', 'min', 'h', 'S', 'mS', 'µS', 'C', 'mC', 'µC', 'nC',
  'J', 'kJ', 'mJ', 'Wh', 'kWh', 'm', 'mm', 'cm', 'km', 'µm', 'nm', 'g', 'kg', 'mg',
  'N', 'kN', 'Pa', 'kPa', 'MPa', 'bar', 'K', '°C', '°F', '°', 'rad', 'L', 'mL', 'T', 'mT', 'Wb', '%',
];

/** Arguments shown next to a function in the list. */
const SIGNATURES: Record<string, string> = {
  integral: '(f, x, a, b)',
  derivative: '(f, x, x0)',
  maxof: '(f, x, a, b)',
  minof: '(f, x, a, b)',
  argmax: '(f, x, a, b)',
  argmin: '(f, x, a, b)',
  sumof: '(f, k, first, last)',
  prodof: '(f, k, first, last)',
  linsolve: '(A, b)',
  interp: '(xs, ys, x)',
  trapz: '(x, y)',
  slope: '(x, y)',
  intercept: '(x, y)',
  rsquared: '(x, y)',
  ZL: '(L, f)',
  ZC: '(C, f)',
  polar: '(magnitude, angle)',
  atan2: '(y, x)',
  parallel: '(Z1, Z2, ...)',
  series: '(Z1, Z2, ...)',
  round: '(x, digits)',
};

const WORD = /[A-Za-z_µͰ-Ͽ][A-Za-z0-9_µͰ-Ͽ]*$/;
const WORD_CHAR = /[A-Za-z0-9_µͰ-Ͽ]/;

/** Starts-with matches first (exact case before any case), then the rest in their own order. */
function rank<T extends { label: string }>(items: T[], typed: string): T[] {
  const lower = typed.toLowerCase();
  const exact = items.filter((i) => i.label.startsWith(typed));
  const loose = items.filter((i) => !i.label.startsWith(typed) && i.label.toLowerCase().startsWith(lower));
  return [...exact, ...loose];
}

/**
 * Never offer to rewrite what is already typed in full: the typed name itself
 * is not offered, and when it is a complete known name (ms, sin, V_in), only
 * longer names that start with it exactly are offered (ms → no mS, sin → sinh).
 */
function keepTyped(items: Completion[], typed: string): Completion[] {
  const typedInFull = items.some((i) => i.label === typed);
  return items.filter((i) => i.label !== typed && (!typedInFull || i.label.startsWith(typed)));
}

export function complete(text: string, caret: number, ctx: CompletionContext): CompletionResult | undefined {
  const before = text.slice(0, caret);
  if (/^\s*#/.test(before) || before.includes('#')) return undefined; // a note or a comment
  if (caret < text.length && WORD_CHAR.test(text[caret])) return undefined; // in the middle of a word

  // \name → a symbol.
  const sym = /\\([A-Za-z]*)$/.exec(before);
  if (sym) {
    const typed = sym[1];
    const items = SYMBOLS.filter(([name]) => name.startsWith(typed) || name.toLowerCase().startsWith(typed.toLowerCase())).map(
      ([name, s]): Completion => ({ label: `${s}  \\${name}`, insert: s, kind: 'symbol', detail: name }),
    );
    const seen = new Set<string>();
    const unique = items.filter((i) => (seen.has(i.label) ? false : seen.add(i.label)));
    return unique.length ? { from: caret - typed.length - 1, to: caret, items: unique.slice(0, MAX_ITEMS) } : undefined;
  }

  const m = WORD.exec(before);
  // A unit is expected right after a number or a bracket ("10 m|"), or after "to".
  const head = m ? before.slice(0, before.length - m[0].length) : before;
  const unitPlace = /(\d|\d\.|[)\]])\s+$/.test(head) || /(^|\s)to\s+$/.test(head);
  if (unitPlace && !m && /\s$/.test(before)) return undefined; // nothing typed yet
  if (!m) return undefined;
  const typed = m[0];
  const from = caret - typed.length;

  if (unitPlace) {
    const units = keepTyped(rank(UNITS.map((u): Completion => ({ label: u, insert: u, kind: 'unit' })), typed), typed);
    const items = units.slice(0, MAX_ITEMS);
    return items.length ? { from, to: caret, items } : undefined;
  }

  if (typed.length < 2) return undefined;
  const names: Completion[] = [
    ...ctx.variables.map((v): Completion => ({ label: v, insert: v, kind: 'variable' })),
    ...ctx.functions.map((f): Completion => ({ label: f, insert: `${f}(`, kind: 'function' })),
    ...Object.keys(FUNCTIONS).map((f): Completion => ({ label: f, insert: `${f}(`, kind: 'function', detail: SIGNATURES[f] })),
    ...Object.keys(CONSTANTS).map((c): Completion => ({ label: c, insert: c, kind: 'constant' })),
  ];
  const seen = new Set<string>();
  const items = keepTyped(rank(names, typed), typed).filter((i) => (seen.has(i.label) ? false : seen.add(i.label)));
  return items.length ? { from, to: caret, items: items.slice(0, MAX_ITEMS) } : undefined;
}

/** Apply a choice: the new line text and where the caret goes. */
export function applyCompletion(text: string, r: CompletionResult, item: Completion): { text: string; caret: number } {
  // sq|(x) + sqrt( → sqrt(x), not sqrt((x).
  const insert = item.insert.endsWith('(') && text[r.to] === '(' ? item.insert.slice(0, -1) : item.insert;
  const next = text.slice(0, r.from) + insert + text.slice(r.to);
  return { text: next, caret: r.from + insert.length };
}

export type CompletionKeyAction = { kind: 'move'; active: number } | { kind: 'accept'; index: number } | { kind: 'close' } | { kind: 'pass' };

/**
 * What a key does while the list is open. `active` is -1 until the user moves
 * into the list with the arrow keys. Enter accepts only a suggestion chosen
 * that way; otherwise it closes the list and does its normal job (new line).
 * Tab accepts the chosen suggestion, or the first one.
 */
export function completionKeyAction(key: string, active: number, count: number, modifiers = false): CompletionKeyAction {
  if (modifiers) return { kind: 'pass' };
  if (key === 'ArrowDown') return { kind: 'move', active: (active + 1) % count };
  if (key === 'ArrowUp') return { kind: 'move', active: active <= 0 ? count - 1 : active - 1 };
  if (key === 'Tab') return { kind: 'accept', index: Math.max(active, 0) };
  if (key === 'Enter') return active >= 0 ? { kind: 'accept', index: active } : { kind: 'close' };
  if (key === 'Escape') return { kind: 'close' };
  return { kind: 'pass' };
}
