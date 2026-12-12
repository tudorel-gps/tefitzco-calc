import { describe, it, expect } from 'vitest';
import { last, run, valueIn } from './helpers';

describe('numerical solve', () => {
  it('plain numbers', () => {
    const r = last(['solve x^2 = 2 for x']);
    expect(r.kind).toBe('solve');
    expect(valueIn(r.value)).toBeCloseTo(Math.SQRT2, 9);
  });

  it('picks the root near the guess', () => {
    expect(valueIn(last(['solve x^2 = 2 for x near -1']).value)).toBeCloseTo(-Math.SQRT2, 9);
  });

  it('defines the unknown for the lines below', () => {
    const r = run(['solve 2 * y + 1 = 7 for y', 'y * 10']);
    expect(r[1].display).toBe('30');
  });

  it('infers the unit of the unknown from the equation', () => {
    const r = last(['R = 1 kΩ', 'solve V^2 / R = 2 W for V']);
    expect(valueIn(r.value, 'V')).toBeCloseTo(Math.sqrt(2000), 6);
    expect(r.display).toBe('44.72 V');
  });

  it('uses the unit of the guess', () => {
    const r = last(['solve 0.5 * 2 kg * v^2 = 100 J for v near 1 m/s']);
    expect(valueIn(r.value, 'm/s')).toBeCloseTo(10, 6);
  });

  it('RC charging: time to reach a voltage', () => {
    const r = last(['tau = 1 ms', 'solve 5 V * (1 - exp(-t / tau)) = 4 V for t']);
    expect(valueIn(r.value, 's')).toBeCloseTo(-1e-3 * Math.log(0.2), 9);
  });

  it('transcendental equation', () => {
    expect(valueIn(last(['solve cos(x) = x for x']).value)).toBeCloseTo(0.7390851332, 8);
  });

  it('with a user function', () => {
    expect(valueIn(last(['f(x) = x^3 - 2 * x - 5', 'solve f(x) = 0 for x']).value)).toBeCloseTo(2.0945514815, 8);
  });

  it('no real solution', () => {
    expect(last(['solve x^2 = -1 for x']).error).toMatch(/No solution found for x/);
  });

  it('a pole is not a solution', () => {
    expect(last(['solve 1 / x = 0 for x']).error).toMatch(/No solution found/);
  });

  it('the unknown must appear in the equation', () => {
    expect(last(['solve 2 = 2 for x']).error).toBe('x does not appear in the equation.');
  });

  it('needs exactly one "="', () => {
    expect(last(['solve x + 1 for x']).error).toMatch(/single "="/);
  });

  it('the typeset line says it was solved numerically', () => {
    expect(last(['solve x^2 = 4 for x']).tex).toMatch(/\\text\{\(solved numerically\)\}/);
  });
});
