// Calculations with known results.
import { describe, it, expect } from 'vitest';
import { last, run, valueIn } from './helpers';

describe("Ohm's law", () => {
  it('I = V / R', () => {
    const r = last(['V = 12 V', 'R1 = 4.7 kΩ', 'I = V / R1']);
    expect(valueIn(r.value, 'A')).toBeCloseTo(12 / 4700, 12);
    expect(r.display).toBe('2.553 mA');
  });

  it('V = I R', () => {
    const r = last(['I = 20 mA', 'R = 220 Ω', 'I * R']);
    expect(valueIn(r.value, 'V')).toBeCloseTo(4.4, 12);
    expect(r.display).toBe('4.4 V');
  });

  it('power P = V I and P = I² R agree', () => {
    const r = run(['V = 5 V', 'R = 1 kΩ', 'I = V / R', 'P1 = V * I', 'P2 = I^2 * R']);
    expect(r[3].display).toBe('25 mW');
    expect(valueIn(r[4].value, 'W')).toBeCloseTo(valueIn(r[3].value, 'W'), 12);
  });

  it('series and parallel resistors', () => {
    const r = run(['R1 = 1 kΩ', 'R2 = 2.2 kΩ', 'R1 + R2', 'R1 * R2 / (R1 + R2)']);
    expect(r[2].display).toBe('3.2 kΩ');
    expect(r[3].display).toBe('687.5 Ω');
  });

  it('accepts ohm, Ω and the Ohm sign (U+2126)', () => {
    expect(last(['2 kohm']).display).toBe('2 kΩ');
    expect(last(['2 kΩ']).display).toBe('2 kΩ');
    expect(last(['2 kΩ']).display).toBe('2 kΩ');
  });
});

describe('RC time constant', () => {
  it('τ = R C', () => {
    const r = last(['R = 10 kΩ', 'C = 100 nF', 'τ = R * C']);
    expect(valueIn(r.value, 's')).toBeCloseTo(1e-3, 15);
    expect(r.display).toBe('1 ms');
  });

  it('1 kΩ × 1 µF is 1 ms (not shown in hours)', () => {
    expect(last(['1 kΩ * 1 µF']).display).toBe('1 ms');
  });

  it('accepts both micro signs µ (U+00B5) and μ (U+03BC), and u', () => {
    for (const mu of ['µ', 'μ', 'u']) expect(last([`47 ${mu}F`]).display).toBe('47 µF');
  });

  it('cutoff frequency f = 1 / (2π R C)', () => {
    const r = last(['R = 1.6 kΩ', 'C = 100 nF', 'f = 1 / (2 * pi * R * C)']);
    expect(valueIn(r.value, 'Hz')).toBeCloseTo(1 / (2 * Math.PI * 1600 * 100e-9), 6);
    expect(r.display).toBe('994.7 Hz');
  });

  it('capacitor voltage after one time constant', () => {
    const r = last(['V0 = 5 V', 'τ = 2 ms', 't = 2 ms', 'V0 * (1 - exp(-t / τ))']);
    expect(valueIn(r.value, 'V')).toBeCloseTo(5 * (1 - Math.exp(-1)), 12);
    expect(r.display).toBe('3.161 V');
  });
});

describe('mechanics', () => {
  it('kinetic energy E = ½ m v²', () => {
    const r = last(['m = 2 kg', 'v = 3 m/s', 'E = 0.5 * m * v^2']);
    expect(valueIn(r.value, 'J')).toBeCloseTo(9, 12);
    expect(r.display).toBe('9 J');
  });

  it('kinetic energy of a car at 100 km/h', () => {
    const r = last(['m = 1500 kg', 'v = 100 km/h', 'E = m * v^2 / 2']);
    expect(valueIn(r.value, 'J')).toBeCloseTo(1500 * (100 / 3.6) ** 2 / 2, 6);
    expect(r.display).toBe('578.7 kJ');
  });

  it('potential energy m g h, with variables named like units', () => {
    const r = last(['m = 10 kg', 'g = 9.81 m/s^2', 'h = 2 m', 'm * g * h']);
    expect(valueIn(r.value, 'J')).toBeCloseTo(196.2, 10);
    expect(r.display).toBe('196.2 J');
  });

  it('force F = m a in newtons', () => {
    expect(last(['m = 3 kg', 'a = 2 m/s^2', 'm * a']).display).toBe('6 N');
  });

  it('pressure F / A', () => {
    expect(last(['F = 500 N', 'A = 0.01 m^2', 'F / A']).display).toBe('50 kPa');
  });

  it('distance from speed and time keeps working across unit systems', () => {
    const r = last(['v = 60 km/h', 't = 30 min', 'v * t to km']);
    expect(r.display).toBe('30 km');
  });
});

describe('functions', () => {
  it('trig with degrees and radians', () => {
    expect(valueIn(last(['sin(30°)']).value)).toBeCloseTo(0.5, 12);
    expect(valueIn(last(['cos(60 deg)']).value)).toBeCloseTo(0.5, 12);
    expect(valueIn(last(['tan(pi / 4)']).value)).toBeCloseTo(1, 12);
  });

  it('inverse trig gives an angle that can be converted', () => {
    expect(last(['atan(1) to deg']).display).toBe('45°');
    expect(last(['asin(0.5) to deg']).display).toBe('30°');
  });

  it('sqrt of a quantity', () => {
    expect(last(['sqrt(16 m^2)']).display).toBe('4 m');
  });

  it('ln is natural log and log is base 10', () => {
    expect(valueIn(last(['ln(e)']).value)).toBeCloseTo(1, 12);
    expect(valueIn(last(['log(1000)']).value)).toBeCloseTo(3, 12);
  });

  it('units that cancel give a plain number', () => {
    const r = last(['5 V / 2 mV']);
    expect(r.value).toBe(2500);
    expect(r.display).toBe('2500');
  });
});
