// Numerical tools: integral, derivative, extremes, sums and products,
// interpolation, statistics. Expected values are worked out by hand from the
// closed forms written in each test's name.
import { describe, it, expect } from 'vitest';
import { evaluateNotebook } from '../src/engine';
import { last, run, valueIn } from './helpers';

describe('integral(f, x, a, b)', () => {
  it('∫₀³ x² dx = 3³/3 = 9', () => {
    const r = last(['integral(x^2, x, 0, 3)']);
    expect(valueIn(r.value)).toBeCloseTo(9, 12);
    expect(r.tex).toBe('\\int_{0}^{3} x^{2}\\,\\mathrm{d}x = 9');
  });

  it('charge from a decaying current: ∫₀^5ms 2 mA·e^(−t/1 ms) dt = 2 mA·1 ms·(1 − e⁻⁵) = 1.98652 µC', () => {
    const r = run(['tau = 1 ms', 'I(t) = 2 mA * exp(-t / tau)', 'Q = integral(I(t), t, 0 s, 5 ms)']);
    expect(r[2].display).toBe('1.987 µC');
    expect(valueIn(r[2].value, 'uC')).toBeCloseTo(2 * (1 - Math.exp(-5)), 9);
  });

  it('RMS of a 10 V sine over one period = 10/√2 = 7.0711 V', () => {
    const r = last(['T = 20 ms', 'V_rms = sqrt(integral((10 V * sin(2*pi*t/T))^2, t, 0 s, T) / T)']);
    expect(valueIn(r.value, 'V')).toBeCloseTo(10 / Math.SQRT2, 9);
  });

  it('an end point where f is infinite but the area is finite: ∫₀¹ 1/√x dx = 2', () => {
    expect(valueIn(last(['integral(1/sqrt(x), x, 0, 1)']).value)).toBeCloseTo(2, 8);
  });

  it('∫₀^π sin(x) dx = 2, and a reversed interval changes the sign', () => {
    expect(valueIn(last(['integral(sin(x), x, 0, pi)']).value)).toBeCloseTo(2, 12);
    expect(valueIn(last(['integral(sin(x), x, pi, 0)']).value)).toBeCloseTo(-2, 12);
  });

  it('the variable does not clash with a variable of the same name in the notebook', () => {
    const r = run(['x = 100', 'integral(x, x, 0, 2)', 'x']);
    expect(valueIn(r[1].value)).toBeCloseTo(2, 12); // ∫₀² x dx = 2
    expect(r[2].display).toBe('100');
  });

  it('the steps do not put a value in place of the variable', () => {
    const r = last(['x = 100', 'a = 3', 'integral(x^2, x, 0, a)']);
    expect(r.texSteps).toBe('\\int_{0}^{a} x^{2}\\,\\mathrm{d}x = \\int_{0}^{3} x^{2}\\,\\mathrm{d}x = 9');
  });

  it('works inside a function: f(a) = ∫₀^a x² dx, f(3) = 9', () => {
    expect(valueIn(last(['f(a) = integral(x^2, x, 0, a)', 'f(3)']).value)).toBeCloseTo(9, 12);
  });

  it('carries uncertainty: a = 3 ± 0.1 gives ∫₀^a x² dx = 9 ± a²·0.1 = 9.0 ± 0.9', () => {
    expect(last(['a = 3 ± 0.1', 'integral(x^2, x, 0, a)']).display).toBe('9.0 ± 0.9');
  });

  it('a non-integrable singularity is reported', () => {
    expect(last(['integral(1/x, x, 0, 1)']).error).toMatch(/^integral\(\): at x = /);
  });

  it('the second argument must be a name, and the limits one kind', () => {
    expect(last(['integral(x, 2, 0, 1)']).error).toMatch(/name of its variable/);
    expect(last(['integral(x, x, 0 s, 1 V)']).error).toMatch(/same kind/);
    expect(last(['integral(x, x, 0)']).error).toBe('Write integral(f, x, a, b).');
  });
});

describe('derivative(f, x, x0)', () => {
  it('d/dx x³ at 2 = 3·2² = 12', () => {
    const r = last(['derivative(x^3, x, 2)']);
    expect(valueIn(r.value)).toBeCloseTo(12, 9);
    expect(r.tex).toBe('\\left.\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(x^{3}\\right)\\right|_{x = 2} = 12');
  });

  it('d/dx eˣ at 1 = e = 2.718281828', () => {
    expect(valueIn(last(['derivative(exp(x), x, 1)']).value)).toBeCloseTo(Math.E, 9);
  });

  it('slope of an RC charging curve at t = 0: 10 V/τ = 10 V/1 ms = 10 kV/s', () => {
    const r = last(['tau = 1 ms', 'V_C(t) = 10 V * (1 - exp(-t / tau))', 'derivative(V_C(t), t, 0 s)']);
    expect(r.display).toBe('10 kV/s');
    expect(valueIn(r.value)).toBeCloseTo(1e4, 3);
  });

  it('second derivative by nesting: d²/dy² y³ at 2 = 6·2 = 12', () => {
    expect(valueIn(last(['derivative(derivative(x^3, x, y), y, 2)']).value)).toBeCloseTo(12, 5);
  });

  it('a constant has derivative 0', () => {
    expect(valueIn(last(['derivative(5, x, 1)']).value)).toBe(0);
  });
});

describe('maxof, minof, argmax, argmin', () => {
  it('x·(4 − x) on [0, 4]: largest value 4 at x = 2', () => {
    expect(valueIn(last(['maxof(x*(4-x), x, 0, 4)']).value)).toBeCloseTo(4, 12);
    expect(valueIn(last(['argmax(x*(4-x), x, 0, 4)']).value)).toBeCloseTo(2, 6);
  });

  it('maximum power transfer: P = V²·R/(R_s + R)² peaks at R = R_s = 50 Ω with V²/(4·R_s) = 0.5 W', () => {
    const lines = ['V = 10 V', 'R_s = 50 Ω', 'P(R) = V^2 * R / (R_s + R)^2'];
    expect(last([...lines, 'maxof(P(R), R, 1 Ω, 200 Ω)']).display).toBe('500 mW');
    const r = last([...lines, 'argmax(P(R), R, 1 Ω, 200 Ω)']);
    expect(r.display).toBe('50 Ω');
    expect(valueIn(r.value, 'ohm')).toBeCloseTo(50, 4);
  });

  it('cos on [0, 2π]: smallest value −1 at π', () => {
    expect(valueIn(last(['minof(cos(x), x, 0, 2*pi)']).value)).toBeCloseTo(-1, 12);
    expect(valueIn(last(['argmin(cos(x), x, 0, 2*pi)']).value)).toBeCloseTo(Math.PI, 6);
  });

  it('an extreme at an end of the interval: x² on [1, 3] is largest at 3 (9) and smallest at 1', () => {
    expect(valueIn(last(['maxof(x^2, x, 1, 3)']).value)).toBe(9);
    expect(valueIn(last(['argmin(x^2, x, 1, 3)']).value)).toBe(1);
  });

  it('typesets as max over the interval', () => {
    expect(last(['maxof(x*(4-x), x, 0, 4)']).tex).toBe('\\underset{0 \\le x \\le 4}{\\max} x\\,\\left(4 - x\\right) = 4');
  });
});

describe('sumof and prodof', () => {
  it('Σ k for k = 1 … 100 = 100·101/2 = 5050', () => {
    expect(last(['sumof(k, k, 1, 100)']).display).toBe('5050');
  });

  it('Σ 1/k² for k = 1 … 1000 = 1.6439345666815598 (π²/6 minus about 1/1000)', () => {
    expect(valueIn(last(['sumof(1/k^2, k, 1, 1000)']).value)).toBeCloseTo(1.64393456668156, 12);
  });

  it('Π k for k = 1 … 5 = 5! = 120', () => {
    expect(last(['prodof(k, k, 1, 5)']).display).toBe('120');
  });

  it('with units: Σ k·1 V for k = 1 … 4 = 10 V', () => {
    expect(last(['sumof(k * 1 V, k, 1, 4)']).display).toBe('10 V');
  });

  it('an empty sum is 0; bounds must be whole numbers', () => {
    expect(last(['sumof(k, k, 1, 0)']).display).toBe('0');
    expect(last(['sumof(k, k, 1.5, 3)']).error).toMatch(/whole numbers/);
  });

  it('typesets with Σ and Π', () => {
    expect(last(['sumof(k, k, 1, 100)']).tex).toBe('\\sum_{k = 1}^{100} k = 5050');
    expect(last(['prodof(k, k, 1, 5)']).tex).toBe('\\prod_{k = 1}^{5} k = 120');
  });
});

describe('interp and trapz on tables of values', () => {
  it('interp([1, 2, 4] V, [10, 20, 40] mA, 3 V) = 20 + (3 − 2)/(4 − 2)·20 = 30 mA', () => {
    expect(last(['interp([1, 2, 4] V, [10, 20, 40] mA, 3 V)']).display).toBe('30 mA');
  });

  it('several points at once: [1.5, 3] V → [15, 30] mA', () => {
    expect(last(['interp([1, 2, 4] V, [10, 20, 40] mA, [1.5, 3] V)']).display).toBe('[15, 30] mA');
  });

  it('a decreasing table works too', () => {
    expect(last(['interp([4, 2, 1], [40, 20, 10], 3)']).display).toBe('30');
  });

  it('outside the table is an error, not a guess', () => {
    expect(last(['interp([1, 2, 4] V, [10, 20, 40] mA, 5 V)']).error).toBe(
      'interp(): 5 V is outside the table (1 V to 4 V); values outside it are not guessed.',
    );
  });

  it('works on data-table columns', () => {
    const r = evaluateNotebook(['m = csv', 'interp(m.V, m.I, 1.5 V)'], undefined, ['V (V), I (mA)\n1, 2\n2, 4\n3, 6']);
    expect(r[1].display).toBe('3 mA');
  });

  it('trapz([0, 1, 2] s, [0, 2, 2] A) = 1·(0 + 2)/2 + 1·(2 + 2)/2 = 3 C', () => {
    expect(last(['trapz([0, 1, 2] s, [0, 2, 2] A)']).display).toBe('3 C');
  });
});

describe('statistics', () => {
  it('sample standard deviation of [2, 4, 4, 4, 5, 5, 7, 9]: mean 5, Σ(x − 5)² = 32, s = √(32/7) = 2.138', () => {
    expect(valueIn(last(['std([2, 4, 4, 4, 5, 5, 7, 9])']).value)).toBeCloseTo(Math.sqrt(32 / 7), 12);
  });

  it('std keeps the unit: std([1, 2, 3] V) = √((1 + 0 + 1)/2) = 1 V', () => {
    expect(last(['std([1, 2, 3] V)']).display).toBe('1 V');
  });

  it('median of an odd and an even count: [3, 1, 2] → 2, [4, 1, 3, 2] → 2.5', () => {
    expect(last(['median([3, 1, 2])']).display).toBe('2');
    expect(last(['median([4, 1, 3, 2])']).display).toBe('2.5');
  });

  it('prod(2, 3, 4) = 24', () => {
    expect(last(['prod(2, 3, 4)']).display).toBe('24');
  });

  it('R² of a line through (1, 2), (2, 4), (3, 7): 1 − (1/6)/(114/9) = 1 − 1/76 = 0.98684', () => {
    expect(valueIn(last(['rsquared([1, 2, 3], [2, 4, 7])']).value)).toBeCloseTo(1 - 1 / 76, 12);
  });

  it('std needs two values', () => {
    expect(last(['std(5)']).error).toBe('std() needs at least two values.');
  });
});

describe('slew rates and other "per second" quantities', () => {
  it('10 V / 1 ms = 10 kV/s, 1 V / 1 µs = 1 MV/s, 2 A / 1 ms = 2 kA/s', () => {
    expect(last(['10 V / 1 ms']).display).toBe('10 kV/s');
    expect(last(['1 V / 1 µs']).display).toBe('1 MV/s');
    expect(last(['2 A / 1 ms']).display).toBe('2 kA/s');
  });
});

describe('Romanian messages for the numerical tools', () => {
  const ro = (lines: string[]) => evaluateNotebook(lines, undefined, [], 'ro').at(-1)!;

  it('outside an interpolation table', () => {
    expect(ro(['interp([1, 2] V, [1, 2] mA, 3 V)']).error).toBe(
      'interp(): 3 V este în afara tabelului (de la 1 V la 2 V); valorile din afara lui nu sunt ghicite.',
    );
  });

  it('a missing variable name', () => {
    expect(ro(['integral(x, 2, 0, 1)']).error).toMatch(/are nevoie de numele variabilei/);
  });
});
