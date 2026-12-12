import { describe, it, expect } from 'vitest';
import { last, run, valueIn } from './helpers';

describe('built-in functions', () => {
  it('sin, cos with angles and plain numbers', () => {
    expect(valueIn(last(['sin(90°)']).value)).toBeCloseTo(1, 12);
    expect(valueIn(last(['cos(pi)']).value)).toBeCloseTo(-1, 12);
  });

  it('exp and ln are inverses', () => {
    expect(valueIn(last(['ln(exp(2.5))']).value)).toBeCloseTo(2.5, 12);
  });

  it('sqrt and abs keep units', () => {
    expect(last(['sqrt(9 m^2)']).display).toBe('3 m');
    expect(last(['abs(-3 V)']).display).toBe('3 V');
  });

  it('min and max of quantities, in any units', () => {
    expect(last(['min(1 km, 200 m, 3000 mm)']).display).toBe('3 m');
    expect(last(['max(1 km, 200 m)']).display).toBe('1 km');
  });

  it('sum of values or of a vector', () => {
    expect(last(['sum(1 kΩ, 2.2 kΩ, 470 Ω)']).display).toBe('3.67 kΩ');
    expect(last(['sum([1, 2, 3] V)']).display).toBe('6 V');
  });

  it('sum refuses mixed kinds', () => {
    expect(last(['sum(1 V, 1 A)']).error).toMatch(/same kind/);
  });

  it('mean', () => {
    expect(last(['mean([2, 4, 9] s)']).display).toBe('5 s');
  });

  it('functions work element by element on vectors', () => {
    expect(last(['sqrt([4, 9, 16])']).display).toBe('[2, 3, 4]');
  });

  it('wrong number of arguments', () => {
    expect(last(['sin(1, 2)']).error).toBe('sin() takes 1 value, but got 2.');
  });
});

describe('user functions', () => {
  it('one parameter', () => {
    const r = run(['f(x) = x^2 + 1', 'f(3)']);
    expect(r[0].kind).toBe('function');
    expect(r[0].error).toBeUndefined();
    expect(r[1].display).toBe('10');
  });

  it('several parameters with units', () => {
    expect(last(['P(V, R) = V^2 / R', 'P(12 V, 1 kΩ)']).display).toBe('144 mW');
  });

  it('uses variables defined above it', () => {
    expect(last(['R = 1 kΩ', 'I(V) = V / R', 'I(5 V)']).display).toBe('5 mA');
  });

  it('keeps the values from where it was defined', () => {
    // Redefining R later does not change what I(V) uses.
    const r = run(['R = 1 kΩ', 'I(V) = V / R', 'R = 2 kΩ', 'I(5 V)']);
    expect(r[3].display).toBe('5 mA');
  });

  it('parameters hide variables with the same name', () => {
    expect(last(['x = 100', 'f(x) = 2 * x', 'f(3)']).display).toBe('6');
  });

  it('calls other user functions and constants', () => {
    expect(last(['sq(x) = x^2', 'E(m) = m * sq(c)', 'E(1 g) to J']).display).toBe('8.988×10¹³ J');
  });

  it('works on vectors', () => {
    expect(last(['f(x) = 2 * x', 'f([1, 2, 3] m)']).display).toBe('[2, 4, 6] m');
  });

  it('a name in the formula that is not defined is an error on the definition', () => {
    expect(last(['f(x) = x * k']).error).toBe('k is not defined. Add it as a parameter, f(x, k), or define it above.');
  });

  it('cannot call itself', () => {
    expect(last(['f(x) = f(x - 1)']).error).toBe('f cannot call itself.');
  });

  it('cannot reuse a built-in name', () => {
    expect(last(['sin(x) = x']).error).toMatch(/built-in name/);
  });

  it('errors inside a call name the function', () => {
    expect(last(['f(x) = x + 1 m', 'f(2 s)']).error).toMatch(/^In f\(x\): Can't add a time \(2 s\) and a length \(1 m\)/);
  });

  it('wrong number of arguments', () => {
    expect(last(['f(x, y) = x + y', 'f(1)']).error).toBe('f() takes 2 values, but got 1.');
  });

  it('a function defined below is reported', () => {
    expect(run(['g(2)', 'g(x) = x'])[0].error).toBe('g() is defined further down (line 2). Move that line above this one.');
  });

  it('using a function without brackets', () => {
    expect(last(['f(x) = x', 'f * 2']).error).toBe('f is a function; use it like f(x).');
  });
});
