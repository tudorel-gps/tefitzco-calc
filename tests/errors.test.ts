// Dimension errors and other mistakes must give a clear message, never a number.
import { describe, it, expect } from 'vitest';
import { last, run } from './helpers';

function errorOf(lines: string[]): string {
  const r = last(lines);
  expect(r.value).toBeUndefined();
  expect(r.error).toBeTruthy();
  return r.error!;
}

describe('dimension errors', () => {
  it('volts plus amps', () => {
    expect(errorOf(['5 V + 2 A'])).toBe(
      "Can't add a voltage (5 V) and a current (2 A): they are different kinds of quantity.",
    );
  });

  it('volts plus amps through variables', () => {
    expect(errorOf(['V = 5 V', 'I = 2 A', 'V + I'])).toMatch(/Can't add a voltage .* and a current/);
  });

  it('subtracting a time from a length', () => {
    expect(errorOf(['5 m - 3 s'])).toBe(
      "Can't subtract a time (3 s) from a length (5 m): they are different kinds of quantity.",
    );
  });

  it('plain number plus a quantity suggests a missing unit', () => {
    expect(errorOf(['3 + 2 m'])).toMatch(/Did you forget a unit on 3\?/);
  });

  it('converting to an incompatible unit', () => {
    expect(errorOf(['5 V to A'])).toBe("Can't convert a voltage (5 V) to A, which is a current.");
    expect(errorOf(['1 N to kg'])).toMatch(/Can't convert a force \(1 N\) to kg, which is a mass/);
  });

  it('converting a plain number', () => {
    expect(errorOf(['5 to m'])).toMatch(/the number has no unit/);
  });

  it('unknown target unit', () => {
    expect(errorOf(['5 m to blarg'])).toBe('"blarg" is not a unit I know.');
  });

  it('trig of a length', () => {
    expect(errorOf(['sin(2 m)'])).toBe('sin() needs an angle (like 30°) or a plain number, but got a length (2 m).');
  });

  it('log of a voltage', () => {
    expect(errorOf(['ln(2 V)'])).toBe('ln() needs a plain number, but got a voltage (2 V).');
  });

  it('a quantity as an exponent', () => {
    expect(errorOf(['2 ^ (3 m)'])).toMatch(/power in x\^y must be a plain number/);
  });

  it('comparing different kinds in max()', () => {
    expect(errorOf(['max(1 V, 1 A)'])).toMatch(/same kind/);
  });
});

describe('other errors', () => {
  it('undefined variable', () => {
    expect(errorOf(['x * 2'])).toBe('x is not defined. Define it on a line above, like x = 10.');
  });

  it('a bare unit name is not silently a unit', () => {
    expect(errorOf(['V / 2'])).toMatch(/V is not defined\. To mean the unit V, put a number before it/);
  });

  it('variable defined further down', () => {
    const r = run(['R * 2', 'R = 1 kΩ']);
    expect(r[0].error).toBe('R is defined further down (line 2). Move that line above this one.');
  });

  it('error on one line explains the knock-on error below', () => {
    const r = run(['a = 5 V + 2 A', 'b = a * 2']);
    expect(r[0].error).toMatch(/Can't add/);
    expect(r[1].error).toBe('a has no value because line 1 has an error.');
  });

  it('division by zero', () => {
    expect(errorOf(['1 / 0'])).toBe('Division by zero.');
    expect(errorOf(['5 V / (0 Ω)'])).toBe('Division by zero.');
  });

  it('square root of a negative number', () => {
    expect(errorOf(['sqrt(-4)'])).toBe('sqrt(-4) has no real-number result.');
  });

  it('syntax errors', () => {
    expect(errorOf(['(2 + 3'])).toBe('A closing bracket ")" is missing.');
    expect(errorOf(['2 +'])).toMatch(/ends too early/);
  });

  it('unknown function', () => {
    expect(errorOf(['foo(3)'])).toBe('There is no function called foo().');
  });

  it('assigning to a built-in name', () => {
    expect(errorOf(['sqrt = 3'])).toMatch(/built-in name/);
  });

  it('empty right-hand side', () => {
    expect(errorOf(['R ='])).toMatch(/Nothing after "="/);
  });

  it('errors stay on their own line; other lines still work', () => {
    const r = run(['a = 2 m', 'a + 1 s', 'a * 3']);
    expect(r[1].error).toBeTruthy();
    expect(r[2].display).toBe('6 m');
  });
});
