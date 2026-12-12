import { describe, it, expect } from 'vitest';
import { last, valueIn } from './helpers';

describe('constants', () => {
  const cases: [string, number, string][] = [
    ['g', 9.80665, 'm/s^2'],
    ['c', 299792458, 'm/s'],
    ['ε0', 8.8541878188e-12, 'F/m'],
    ['eps0', 8.8541878188e-12, 'F/m'],
    ['μ0', 1.25663706127e-6, 'H/m'],
    ['µ0', 1.25663706127e-6, 'H/m'], // micro sign U+00B5
    ['mu0', 1.25663706127e-6, 'H/m'],
    ['kB', 1.380649e-23, 'J/K'],
    ['q', 1.602176634e-19, 'C'],
  ];
  for (const [name, si, unit] of cases) {
    it(`${name} = ${si} ${unit}`, () => {
      expect(valueIn(last([name]).value, unit) / si).toBeCloseTo(1, 12);
    });
  }

  it('π and e are plain numbers', () => {
    expect(last(['π']).value).toBe(Math.PI);
    expect(last(['pi']).value).toBe(Math.PI);
    expect(last(['e']).value).toBe(Math.E);
  });

  it('display uses a power of ten beyond the prefix range', () => {
    expect(last(['q']).display).toBe('1.602×10⁻¹⁹ C');
    expect(last(['kB']).display).toBe('1.381×10⁻²³ J/K');
    expect(last(['ε0']).display).toBe('8.854×10⁻¹² F/m');
  });

  it('1 / sqrt(ε0 μ0) is the speed of light', () => {
    expect(valueIn(last(['1 / sqrt(ε0 * μ0)']).value, 'm/s')).toBeCloseTo(299792458, -1);
  });

  it('weight of a mass', () => {
    expect(last(['m = 10 kg', 'm * g']).display).toBe('98.07 N');
  });

  it('thermal energy kB T', () => {
    expect(valueIn(last(['kB * 300 K to eV']).value, 'eV')).toBeCloseTo(0.025852, 5);
  });

  it('a variable with the same name replaces the constant', () => {
    expect(last(['g = 9.81 m/s^2', 'g']).display).toBe('9.81 m/s²');
    expect(last(['c = 3', 'c * 2']).display).toBe('6');
  });
});
