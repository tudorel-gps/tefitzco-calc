// Turning values into text: significant figures, notation, and picking a
// sensible unit to show a result in.

import type { Unit } from 'mathjs';
import {
  type Value,
  isUnit,
  isDimensionless,
  dimsOf,
  findDimension,
  siUnitText,
  prettyAtom,
  prettyUnitText,
  superscript,
} from './units';

export type Notation = 'auto' | 'engineering' | 'scientific';

export interface FormatSettings {
  /** Significant figures shown (1–15). */
  sigFigs: number;
  /**
   * auto: SI prefixes (4.7 kΩ, 1.064 mA), plain decimals for ordinary sizes.
   * engineering: unprefixed unit, exponent a multiple of 3 (1.064×10⁻³ A).
   * scientific: unprefixed unit, one digit before the point (1.064×10⁻³ A).
   */
  notation: Notation;
}

export const DEFAULT_SETTINGS: FormatSettings = { sigFigs: 4, notation: 'auto' };

const PREFIXES: Record<number, string> = {
  [-15]: 'f', [-12]: 'p', [-9]: 'n', [-6]: 'u', [-3]: 'm', 0: '', 3: 'k', 6: 'M', 9: 'G', 12: 'T',
};

// Units we re-express with our own choice of prefix. Anything else that a
// result already carries on its own (h, min, °C, psi, L, cm²...) is kept.
const SI_NAMES = new Set(['m', 'g', 's', 'A', 'K', 'cd', 'mol', 'Hz', 'N', 'Pa', 'J', 'W', 'C', 'V', 'ohm', 'S', 'F', 'H', 'Wb', 'T', 'rad']);

function clampSig(sig: number): number {
  return Math.min(15, Math.max(1, Math.round(sig)));
}

function exponentOf(x: number): number {
  return Math.floor(Math.log10(Math.abs(x)));
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

function mantissaText(x: number, sig: number, exp: number): string {
  const m = x / 10 ** exp;
  const digitsBeforePoint = exponentOf(m) + 1;
  const decimals = Math.max(0, sig - digitsBeforePoint);
  return trimZeros(m.toFixed(Math.min(20, decimals)));
}

function withExponent(mantissa: string, exp: number): string {
  return exp === 0 ? mantissa : `${mantissa}×10${superscript(exp)}`;
}

/** Format a plain number with the given significant figures and notation. */
export function formatNumber(x: number, settings: FormatSettings = DEFAULT_SETTINGS): string {
  if (!Number.isFinite(x)) return String(x);
  if (x === 0) return '0';
  const sig = clampSig(settings.sigFigs);
  const r = Number(x.toPrecision(sig));
  const e = exponentOf(r);
  switch (settings.notation) {
    case 'engineering': {
      const n = Math.floor(e / 3) * 3;
      return withExponent(mantissaText(r, sig, n), n);
    }
    case 'scientific':
      return withExponent(mantissaText(r, sig, e), e);
    default:
      if (e >= -3 && e < 6) return mantissaText(r, sig, 0);
      return withExponent(mantissaText(r, sig, e), e);
  }
}

export interface FormatOptions {
  /** Unit text the user asked for with "to". Shown exactly. */
  target?: string;
  /** Show the value in the units it was typed in (a plain literal like 4.7 kΩ). */
  asEntered?: boolean;
}

function join(num: string, unit: string): string {
  if (!unit) return num;
  return unit === '°' ? num + unit : `${num} ${unit}`;
}

function ownUnitText(u: Unit): string {
  const parts = u.units.map((a) => {
    const atom = prettyAtom((a.prefix as unknown as { name: string }).name, a.unit.name);
    return { atom, power: a.power };
  });
  const pos = parts.filter((p) => p.power > 0).map((p) => p.atom + (p.power === 1 ? '' : superscript(p.power)));
  const neg = parts.filter((p) => p.power < 0).map((p) => p.atom + (p.power === -1 ? '' : superscript(-p.power)));
  const top = pos.length ? pos.join('·') : '1';
  if (!neg.length) return top;
  return `${top}/${neg.length > 1 ? `(${neg.join('·')})` : neg[0]}`;
}

function siValue(u: Unit): number {
  return u.toSI().toNumber();
}

/** Format any value (number or quantity) as display text. */
export function formatValue(v: Value, settings: FormatSettings = DEFAULT_SETTINGS, opts: FormatOptions = {}): string {
  if (!isUnit(v)) return formatNumber(v, settings);

  if (opts.target) {
    return join(formatNumber(v.toNumber(opts.target), settings), prettyUnitText(opts.target));
  }
  if (isDimensionless(v)) return formatNumber(siValue(v), settings);

  if (opts.asEntered && settings.notation === 'auto') {
    // Keep "4.7 kΩ" as typed, unless it would need an exponent (1e-12 F -> 1 pF).
    const num = formatNumber(v.toNumber(), settings);
    if (!num.includes('×10')) return join(num, ownUnitText(v));
  }

  // A single unit the result already carries, which isn't one we re-prefix:
  // keep it (2 h + 30 min = 2.5 h, 20 °C + 5 °C = 25 °C, 5 cm² · 2 = 10 cm²).
  if (v.units.length === 1) {
    const a = v.units[0];
    if (!SI_NAMES.has(a.unit.name) || a.power !== 1) {
      return join(formatNumber(v.toNumber(), settings), ownUnitText(v));
    }
  }

  const dim = findDimension(dimsOf(v));
  if (!dim) return join(formatNumber(siValue(v), settings), siUnitText(dimsOf(v)));

  if (dim.prefixable && settings.notation === 'auto') {
    const base = dim.prefixUnit ?? dim.unit;
    const x = v.toNumber(base);
    if (x === 0) return join('0', prettyUnitText(dim.unit));
    const sig = clampSig(settings.sigFigs);
    const e = exponentOf(Number(x.toPrecision(sig)));
    const p = Math.min(dim.maxPrefix ?? 12, Math.max(-15, Math.floor(e / 3) * 3));
    const prefix = PREFIXES[p];
    return join(formatNumber(x / 10 ** p, settings), prettyUnitText(prefix + base));
  }

  return join(formatNumber(v.toNumber(dim.unit), settings), prettyUnitText(dim.unit));
}
