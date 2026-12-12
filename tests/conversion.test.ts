import { describe, it, expect } from 'vitest';
import { last, valueIn } from './helpers';

describe('unit conversion with "to"', () => {
  const cases: [string, string][] = [
    ['5 km/h to m/s', '1.389 m/s'],
    ['36 km/h to m/s', '10 m/s'],
    ['1 mi to km', '1.609 km'],
    ['1 in to mm', '25.4 mm'],
    ['1 kWh to J', '3.6×10⁶ J'],
    ['1 kWh to MJ', '3.6 MJ'],
    ['1 bar to kPa', '100 kPa'],
    ['1 psi to kPa', '6.895 kPa'],
    ['1 hp to W', '745.7 W'],
    ['1 h to s', '3600 s'],
    ['90 min to h', '1.5 h'],
    ['2.5 mA to A', '0.0025 A'],
    ['4700 Ω to kΩ', '4.7 kΩ'],
    ['1 lbf to N', '4.448 N'],
  ];
  for (const [expr, expected] of cases) {
    it(expr, () => expect(last([expr]).display).toBe(expected));
  }

  it('converts a variable', () => {
    expect(last(['v = 30 m/s', 'v to km/h']).display).toBe('108 km/h');
  });

  it('converts the result of an expression', () => {
    expect(last(['(2 kΩ * 3 µF) to ms']).display).toBe('6 ms');
  });
});

describe('temperature', () => {
  it('°C to °F and K', () => {
    expect(last(['100 °C to °F']).display).toBe('212 °F');
    expect(last(['0 °C to K']).display).toBe('273.1 K');
    expect(valueIn(last(['20 degC to K']).value, 'K')).toBeCloseTo(293.15, 10);
    expect(valueIn(last(['32 degF to degC']).value, 'degC')).toBeCloseTo(0, 10);
  });

  it('keeps °C when a result is in °C', () => {
    expect(last(['T = 25 °C', 'T']).display).toBe('25 °C');
  });
});

describe('angles', () => {
  it('degrees to radians and back', () => {
    expect(valueIn(last(['90 deg to rad']).value, 'rad')).toBeCloseTo(Math.PI / 2, 12);
    expect(last(['pi * 1 rad to deg']).display).toBe('180°');
    expect(last(['30°']).display).toBe('30°');
  });
});

describe('SI prefixes', () => {
  const cases: [string, number, string][] = [
    ['1 mA', 1e-3, 'A'],
    ['1 µA', 1e-6, 'A'],
    ['1 nF', 1e-9, 'F'],
    ['1 pF', 1e-12, 'F'],
    ['1 kΩ', 1e3, 'ohm'],
    ['1 MΩ', 1e6, 'ohm'],
    ['1 GHz', 1e9, 'Hz'],
    ['1 mm', 1e-3, 'm'],
    ['1 km', 1e3, 'm'],
    ['1 MPa', 1e6, 'Pa'],
  ];
  for (const [expr, si, unit] of cases) {
    it(expr, () => expect(valueIn(last([expr]).value, unit)).toBeCloseTo(si, 18));
  }
});
