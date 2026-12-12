import { describe, it, expect } from 'vitest';
import { run, last } from './helpers';
import { formatNumber } from '../src/engine';

describe('notebook lines', () => {
  it('classifies empty, note, assignment and expression lines', () => {
    const r = run(['', '# Voltage divider', 'Vin = 10 V', 'Vin / 2']);
    expect(r.map((x) => x.kind)).toEqual(['empty', 'note', 'assignment', 'expression']);
    expect(r[1].note).toBe('Voltage divider');
    expect(r[2].name).toBe('Vin');
  });

  it('ignores a trailing # comment on a calculation line', () => {
    expect(last(['R = 4.7 kΩ  # load resistor']).display).toBe('4.7 kΩ');
  });

  it('changing a value above changes everything below', () => {
    const lines = ['R = 1 kΩ', 'C = 1 µF', 'τ = R * C', 'τ * 5'];
    expect(run(lines)[3].display).toBe('5 ms');
    lines[0] = 'R = 2 kΩ';
    const r = run(lines);
    expect(r[2].display).toBe('2 ms');
    expect(r[3].display).toBe('10 ms');
  });

  it('a variable can be redefined; lines below see the new value', () => {
    const r = run(['x = 2 m', 'x * 2', 'x = 3 m', 'x * 2']);
    expect(r[1].display).toBe('4 m');
    expect(r[3].display).toBe('6 m');
  });

  it('a unit after a number is a unit even if a variable has that name', () => {
    const r = run(['m = 5 kg', '2 m', 'm * 2']);
    expect(r[1].display).toBe('2 m');
    expect(r[2].display).toBe('10 kg');
  });

  it('implicit multiplication of a number and a variable', () => {
    expect(last(['x = 4', '3 x']).display).toBe('12');
  });

  it('Greek variable names', () => {
    expect(last(['ω = 2 * pi * 50 Hz', 'ω']).display).toBe('314.2 Hz');
  });

  it('unicode operators × · and −', () => {
    expect(last(['3 × 4 − 2']).display).toBe('10');
    expect(last(['2 · 3']).display).toBe('6');
  });
});

describe('display', () => {
  it('literals are shown as typed', () => {
    expect(last(['5 km/h']).display).toBe('5 km/h');
    expect(last(['4700 Ω']).display).toBe('4700 Ω');
  });

  it('literals that need an exponent get a prefix instead', () => {
    expect(last(['1e-12 F']).display).toBe('1 pF');
  });

  it('non-SI units a result already carries are kept', () => {
    expect(last(['2 h + 30 min']).display).toBe('2.5 h');
    expect(last(['5 cm^2 * 2']).display).toBe('10 cm²');
  });

  it('mixed SI results are given a sensible unit and prefix', () => {
    expect(last(['12 V / 4.7 kΩ']).display).toBe('2.553 mA');
    expect(last(['2 V * 3 A']).display).toBe('6 W');
    expect(last(['3 m * 4 m']).display).toBe('12 m²');
    expect(last(['10 m / 2 s']).display).toBe('5 m/s');
  });

  it('time is not shown in ks and mass not in Mg', () => {
    expect(last(['3600 s * 2']).display).toBe('7200 s');
    expect(last(['1500 kg * 2']).display).toBe('3000 kg');
  });

  it('units with no common name fall back to SI base units', () => {
    expect(last(['2 kg * 3 m']).display).toBe('6 kg·m');
  });
});

describe('significant figures and notation', () => {
  it('default is 4 significant figures, trailing zeros trimmed', () => {
    expect(formatNumber(Math.PI)).toBe('3.142');
    expect(formatNumber(2.5)).toBe('2.5');
    expect(formatNumber(1234567)).toBe('1.235×10⁶');
    expect(formatNumber(0.00012345)).toBe('1.234×10⁻⁴');
    expect(formatNumber(0.001234)).toBe('0.001234');
  });

  it('respects the sig-fig setting', () => {
    expect(formatNumber(Math.PI, { sigFigs: 2, notation: 'auto' })).toBe('3.1');
    expect(formatNumber(Math.PI, { sigFigs: 8, notation: 'auto' })).toBe('3.1415927');
  });

  it('engineering notation uses exponents that are multiples of 3', () => {
    const eng = { sigFigs: 4, notation: 'engineering' as const };
    expect(formatNumber(12345, eng)).toBe('12.35×10³');
    expect(formatNumber(0.00047, eng)).toBe('470×10⁻⁶');
    expect(formatNumber(5, eng)).toBe('5');
    expect(last(['12 V / 4.7 kΩ'], eng).display).toBe('2.553×10⁻³ A');
  });

  it('scientific notation', () => {
    const sci = { sigFigs: 3, notation: 'scientific' as const };
    expect(formatNumber(12345, sci)).toBe('1.23×10⁴');
    expect(last(['4.7 kΩ'], sci).display).toBe('4.7×10³ Ω');
  });

  it('negative values', () => {
    expect(last(['-5 mA']).display).toBe('-5 mA');
  });
});
