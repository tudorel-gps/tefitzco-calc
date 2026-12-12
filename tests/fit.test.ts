import { describe, expect, it } from 'vitest';
import { fitLine, fitLineNumbers, formatUncertain } from '../src/engine/fit';
import { math, DEFAULT_SETTINGS } from '../src/engine';
import { last, valueIn } from './helpers';

describe('least-squares line', () => {
  it('finds an exact line, with zero uncertainty', () => {
    const f = fitLineNumbers([0, 1, 2, 3], [1, 3, 5, 7]);
    expect(f.slope).toBeCloseTo(2, 12);
    expect(f.intercept).toBeCloseTo(1, 12);
    expect(f.slopeU).toBeCloseTo(0, 12);
    expect(f.r2).toBeCloseTo(1, 12);
  });

  it('matches values worked out by hand', () => {
    // x = 1..5, y = 2.1, 3.9, 6.2, 7.8, 10.1
    // x̄ = 3, ȳ = 6.02, Sxx = 10, Sxy = 19.9 -> a = 1.99, b = 0.05
    // residuals 0.06, −0.13, 0.18, −0.21, 0.10 -> Σr² = 0.107, s² = 0.107/3
    // u(a) = sqrt(s²/10) = 0.059722, u(b) = sqrt(s²(1/5 + 9/10)) = 0.198074
    // Syy = 39.708
    const f = fitLineNumbers([1, 2, 3, 4, 5], [2.1, 3.9, 6.2, 7.8, 10.1]);
    expect(f.slope).toBeCloseTo(1.99, 10);
    expect(f.intercept).toBeCloseTo(0.05, 10);
    expect(f.slopeU).toBeCloseTo(0.059722, 5);
    expect(f.interceptU).toBeCloseTo(0.198074, 5);
    expect(f.r2).toBeCloseTo(1 - 0.107 / 39.708, 8);
  });

  it('gives no uncertainty for two points', () => {
    const f = fitLineNumbers([0, 1], [0, 2]);
    expect(f.slope).toBe(2);
    expect(Number.isNaN(f.slopeU)).toBe(true);
  });

  it('refuses impossible fits', () => {
    expect(() => fitLineNumbers([1], [1])).toThrow('at least 2 points');
    expect(() => fitLineNumbers([2, 2, 2], [1, 2, 3])).toThrow('at least two different x values');
  });
});

describe('fits with units', () => {
  const I = [0, 1, 2, 3, 4].map((x) => math.unit(x, 'mA'));
  const V = [0.02, 4.8, 9.3, 14.2, 18.7].map((x) => math.unit(x, 'V'));

  it('gives the slope of V against I as a resistance', () => {
    const f = fitLine(I, V);
    expect(valueIn(f.slope, 'ohm')).toBeCloseTo(4676, 6);
    expect(valueIn(f.intercept, 'V')).toBeCloseTo(0.052, 9);
    expect(f.n).toBe(5);
  });

  it('formats a value with its uncertainty in one unit', () => {
    const f = fitLine(I, V);
    expect(formatUncertain(f.slope, f.slopeU, DEFAULT_SETTINGS)).toBe('(4.68 ± 0.03) kΩ'); // u = 0.034: first digit 3, so 1 figure
    expect(formatUncertain(f.intercept, f.interceptU, DEFAULT_SETTINGS)).toBe('(50 ± 80) mV'); // u = 83 mV → 80 mV; value to the same place
  });

  it('formats plain numbers and very large values', () => {
    expect(formatUncertain(1.234567, 0.0123, DEFAULT_SETTINGS)).toBe('1.235 ± 0.012');
    expect(formatUncertain(-0.5, 0.25, DEFAULT_SETTINGS)).toBe('−0.50 ± 0.25');
    expect(formatUncertain(math.unit(2.998e8, 'm/s'), math.unit(1.2e6, 'm/s'), DEFAULT_SETTINGS)).toBe('(299.8 ± 1.2)×10⁶ m/s');
    expect(formatUncertain(3.5, undefined, DEFAULT_SETTINGS)).toBe('3.5');
  });

  it('is available in the notebook as slope() and intercept()', () => {
    const lines = ['I = [0, 1, 2, 3] mA', 'V = [0, 2, 4, 6] V'];
    expect(last([...lines, 'R = slope(I, V)']).display).toBe('2 kΩ');
    expect(last([...lines, 'intercept(I, V)']).display).toBe('0 V');
    expect(last([...lines, 'slope(I, 3)']).error).toMatch(/slope\(\) needs a vector/);
    expect(last([...lines, 'slope(I, [1, 2] V)']).error).toMatch(/same number of x and y values/);
  });
});
