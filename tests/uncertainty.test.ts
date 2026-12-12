// Values with uncertainty. Expected numbers are worked out by hand with the
// first-order law of propagation, u(f)² = Σ (∂f/∂xᵢ · u(xᵢ))², for
// independent inputs (GUM, JCGM 100:2008, eq. 10); the working is in each
// test's name or comment.
import { describe, it, expect } from 'vitest';
import { evaluateNotebook, DEFAULT_SETTINGS, math } from '../src/engine';
import { formatMeasured, measuredParts } from '../src/engine/format';
import { last, run, valueIn } from './helpers';

const u = (r: { uncertainty?: unknown }, unit?: string) => valueIn(r.uncertainty as never, unit);

describe('rounding a value with its uncertainty', () => {
  // Rule: the uncertainty to 1 significant figure, or 2 when its first digit
  // is 1 or 2; the value to the same decimal place.
  const parts = (x: number, ux: number) => {
    const m = measuredParts(x, ux);
    return `${m.value} ± ${m.u}`;
  };

  it('4.7032 ± 0.0468 → 4.70 ± 0.05 (first digit 4: one figure)', () => {
    expect(parts(4.7032, 0.0468)).toBe('4.70 ± 0.05');
  });

  it('30.64 ± 0.1525 → 30.64 ± 0.15 (first digit 1: two figures)', () => {
    expect(parts(30.6383, 0.1525)).toBe('30.64 ± 0.15');
  });

  it('0.0962 rounds up to 0.1, which starts with 1, so it keeps two figures: 9.96 ± 0.10', () => {
    expect(parts(9.9612, 0.0962)).toBe('9.96 ± 0.10');
  });

  it('large numbers keep their size: 123456 ± 230 → 123460 ± 230', () => {
    expect(parts(123456, 230)).toBe('123460 ± 230');
  });

  it('negative values and zero', () => {
    expect(parts(-2.3456, 0.0123)).toBe('-2.346 ± 0.012');
    expect(parts(0, 0.5)).toBe('0.0 ± 0.5');
  });

  it('noise from the calculation does not change the digit count (0.029999999999752 is 0.03)', () => {
    expect(parts(0.52, 0.029999999999752)).toBe('0.52 ± 0.03');
  });

  it('units get a prefix from the value: 1.234×10⁻⁹ F ± 2×10⁻¹¹ F = (1.234 ± 0.020) nF', () => {
    expect(formatMeasured(math.unit(1.234e-9, 'F'), math.unit(2e-11, 'F'))).toBe('(1.234 ± 0.020) nF');
  });

  it('very large or small plain numbers share a power of ten', () => {
    expect(formatMeasured(1.23456e-9, 1.2e-11)).toBe('(1.235 ± 0.012)×10⁻⁹');
  });
});

describe('typing values with uncertainty', () => {
  it('4.70 ± 0.05 kΩ: the unit belongs to both numbers', () => {
    const r = last(['R = 4.70 ± 0.05 kΩ']);
    expect(valueIn(r.value, 'kohm')).toBeCloseTo(4.7, 12);
    expect(u(r, 'ohm')).toBeCloseTo(50, 6);
    expect(r.display).toBe('(4.70 ± 0.05) kΩ');
    expect(r.tex).toBe('R = \\left(4.70 \\pm 0.05\\right)\\,\\mathrm{k\\Omega}');
  });

  it('(12.0 ± 0.1) V, 4.7 kΩ ± 50 Ω and the ASCII form 0.52 +/- 0.03', () => {
    const r = run(['V = (12.0 ± 0.1) V', 'R = 4.7 kΩ ± 50 Ω', 'x = 0.52 +/- 0.03']);
    expect(r[0].display).toBe('(12.00 ± 0.10) V');
    expect(r[1].display).toBe('(4.70 ± 0.05) kΩ');
    expect(r[2].display).toBe('0.52 ± 0.03');
  });

  it('a tolerance in percent: 4.7 kΩ ± 5 % has u = 235 Ω, shown as ± 0.24 kΩ', () => {
    const r = last(['R = 4.7 kΩ ± 5 %']);
    expect(u(r, 'ohm')).toBeCloseTo(235, 6);
    expect(r.display).toBe('(4.70 ± 0.24) kΩ');
    expect(r.tex).toBe('R = 4.7\\,\\mathrm{k\\Omega} \\pm 5\\,\\% = \\left(4.70 \\pm 0.24\\right)\\,\\mathrm{k\\Omega}');
  });

  it('a value typed with its uncertainty is shown as typed, not repeated with an extra digit', () => {
    const r = run(['V_in = 12.00 ± 0.02 V', 'I = (1.07 ± 0.01) mA']);
    expect(r[0].tex).toBe('V_{\\mathrm{in}} = \\left(12.00 \\pm 0.02\\right)\\,\\mathrm{V}');
    expect(r[1].tex).toBe('I = \\left(1.07 \\pm 0.01\\right)\\,\\mathrm{mA}');
    expect(r[0].display).toBe('(12.000 ± 0.020) V'); // the rounding rule still applies to the result
  });

  it('± after a variable: R_nom ± 1 %', () => {
    expect(last(['R_nom = 10 kΩ', 'R = R_nom ± 1 %']).display).toBe('(10.00 ± 0.10) kΩ');
  });

  it('mistakes get plain-language messages', () => {
    expect(last(['5 V ± 1 A']).error).toBe('The uncertainty must be the same kind of quantity as the value, but got 5 V ± 1 A.');
    expect(last(['1 ± 2 ± 3']).error).toMatch(/one ± at a time/);
    expect(last(['± 2']).error).toMatch(/both sides of ±/);
    expect(last(['[1, 2] ± 1']).error).toBe('± works on single values, not on vectors.');
  });

  it('the messages are in Romanian too', () => {
    const r = evaluateNotebook(['5 V ± 1 A', '± 2'], DEFAULT_SETTINGS, [], 'ro');
    expect(r[0].error).toMatch(/^Incertitudinea trebuie să fie de același fel/);
    expect(r[1].error).toMatch(/de ambele părți ale lui ±/);
  });
});

describe('first-order propagation', () => {
  const circuit = ['R = 4.70 ± 0.05 kΩ', 'V = (12.0 ± 0.1) V'];

  it("I = V/R = 12/4700 = 2.553 mA; u/I = √((0.1/12)² + (0.05/4.7)²) = 1.351 % → ± 0.035 mA → 2.55 ± 0.03 mA", () => {
    const r = last([...circuit, 'I = V / R']);
    expect(valueIn(r.value, 'mA')).toBeCloseTo(12 / 4.7, 10);
    const rel = Math.hypot(0.1 / 12, 0.05 / 4.7);
    expect(u(r, 'mA')).toBeCloseTo((12 / 4.7) * rel, 8);
    expect(r.display).toBe('(2.55 ± 0.03) mA');
  });

  it('P = V²/R = 30.64 mW; u/P = √((2·0.1/12)² + (0.05/4.7)²) = 1.977 % → ± 0.61 mW', () => {
    const r = last([...circuit, 'P = V^2 / R']);
    const rel = Math.hypot((2 * 0.1) / 12, 0.05 / 4.7);
    expect(u(r, 'mW')).toBeCloseTo((144 / 4.7) * rel, 6);
    expect(r.display).toBe('(30.6 ± 0.6) mW');
  });

  it('correlation is kept: P = I²·R with I = V/R gives the same u as V²/R (not √(2²·1.351² + 1.064²) %)', () => {
    const r = run([...circuit, 'I = V / R', 'P1 = I^2 * R', 'P2 = V^2 / R']);
    expect(u(r[3], 'W')).toBeCloseTo(u(r[4], 'W'), 12);
  });

  it('R − R is exactly 0 ± 0 and R/R is 1 ± 0', () => {
    const r = run(['R = 4.70 ± 0.05 kΩ', 'R - R', 'R / R']);
    expect(r[1].display).toBe('0 Ω');
    expect(r[1].uncertainty).toBeUndefined();
    expect(r[2].display).toBe('1');
  });

  it('independent factors: (2 ± 0.1)·(3 ± 0.2) = 6 ± √(0.3² + 0.4²) = 6 ± 0.5', () => {
    const r = last(['w = (2 ± 0.1) * (3 ± 0.2)']);
    expect(u(r)).toBeCloseTo(0.5, 10);
    expect(r.display).toBe('6.0 ± 0.5');
  });

  it('divider with 1 % resistors: 10 V·R2/(R1 + R2) = 5 V; each R moves it by 10·10k/(20k)²·100 Ω = 25 mV → u = 25√2 = 35.4 mV', () => {
    const r = last(['R1 = 10 kΩ ± 1 %', 'R2 = 10 kΩ ± 1 %', 'V_out = 10 V * R2 / (R1 + R2)']);
    expect(u(r, 'mV')).toBeCloseTo(25 * Math.SQRT2, 6);
    expect(r.display).toBe('(5.00 ± 0.04) V');
  });

  it('pendulum: g = 4π²L/T² with L = 1.000 ± 0.002 m, T = 2.006 ± 0.005 s → 9.8106 m/s², u/g = √(0.002² + (2·0.005/2.006)²) = 0.537 %', () => {
    const r = last(['L = 1.000 ± 0.002 m', 'T = 2.006 ± 0.005 s', 'g_m = 4 * pi^2 * L / T^2']);
    const g = (4 * Math.PI ** 2) / 2.006 ** 2;
    expect(valueIn(r.value, 'm/s^2')).toBeCloseTo(g, 10);
    expect(u(r, 'm/s^2')).toBeCloseTo(g * Math.hypot(0.002, (2 * 0.005) / 2.006), 8);
    expect(r.display).toBe('(9.81 ± 0.05) m/s²');
  });

  it('through a user function: V·e^(−t/RC) at t = 10 ms, RC = 47 ms → 9.700 V; u/V = √(0.00833² + (0.2128·0.01064)²) → ± 0.084 V', () => {
    const r = last([...circuit, 'f(t) = V * exp(-t / (R * 10 µF))', 'f(10 ms)']);
    const x = 0.01 / 0.047;
    expect(valueIn(r.value, 'V')).toBeCloseTo(12 * Math.exp(-x), 10);
    expect(u(r, 'V')).toBeCloseTo(12 * Math.exp(-x) * Math.hypot(0.1 / 12, x * (0.05 / 4.7)), 7);
    expect(r.display).toBe('(9.70 ± 0.08) V');
  });

  it('through the solver: V² / R = 30 mW gives V = √(0.03·4700) = 11.874 V, u/V = ½·u(R)/R = 0.532 %', () => {
    const r = last(['R = 4.70 ± 0.05 kΩ', 'solve V2^2 / R = 30 mW for V2']);
    expect(valueIn(r.value, 'V')).toBeCloseTo(Math.sqrt(141), 6);
    expect(u(r, 'V')).toBeCloseTo(Math.sqrt(141) * 0.5 * (0.05 / 4.7), 5);
    expect(r.display).toBe('(11.87 ± 0.06) V');
  });

  it('"to" shows value and uncertainty in the unit asked for', () => {
    expect(last([...circuit, 'I = V / R', 'I to µA']).display).toBe('(2550 ± 30) µA');
  });

  it('plots, tables and vectors use the best estimate', () => {
    const r = run(['R = 4.7 kΩ ± 1 %', 'plot 12 V / R * x for x = 0 to 1', 'R * [1, 2]']);
    expect(r[1].error).toBeUndefined();
    expect(r[2].display).toBe('[4.7, 9.4] kΩ');
    expect(r[2].tex).toContain('uncertainty not shown for vectors');
  });
});

describe('Monte Carlo', () => {
  it('agrees with first order for a nearly linear formula: P = V²/R ≈ (30.6 ± 0.6) mW', () => {
    const r = last(['R = 4.70 ± 0.05 kΩ', 'V = (12.0 ± 0.1) V', 'P = V^2 / R with monte carlo']);
    expect(r.display).toBe('(30.6 ± 0.6) mW');
    expect(r.tex).toMatch(/Monte Carlo, 4000 draws; 95 \\% between 29\.\d+ mW and 31\.\d+ mW/);
  });

  it('shows the bias first order misses: y = x² with x = 1 ± 0.5 has mean 1 + 0.5² = 1.25 and sd √(4·0.25 + 2·0.0625) = 1.061', () => {
    const r = run(['x = 1 ± 0.5', 'x^2', 'x^2 with monte carlo']);
    expect(r[1].display).toBe('1.0 ± 1.0'); // first order: 2·x·u = 1
    const mean = valueIn(r[2].value);
    const sd = u(r[2]);
    // With 4000 draws the mean is within about 3·1.06/√4000 = 0.05 of 1.25.
    expect(mean).toBeGreaterThan(1.2);
    expect(mean).toBeLessThan(1.3);
    expect(sd).toBeGreaterThan(1.0);
    expect(sd).toBeLessThan(1.12);
  });

  it('gives the same result every time (seeded draws)', () => {
    const lines = ['x = 1 ± 0.5', 'y = exp(x) with monte carlo'];
    expect(last(lines).display).toBe(last(lines).display);
  });

  it('refuses when some draws have no value, with a reason', () => {
    expect(last(['x = 0.5 ± 1', 'sqrt(x) with monte carlo']).error).toMatch(/Monte Carlo draws could not be calculated/);
  });

  it('notes are in Romanian too', () => {
    const r = evaluateNotebook(['x = 2 ± 0.1', 'x^2 with monte carlo'], DEFAULT_SETTINGS, [], 'ro');
    expect(r[1].tex).toMatch(/Monte Carlo, 4000 extrageri; 95 \\% între/);
  });
});
