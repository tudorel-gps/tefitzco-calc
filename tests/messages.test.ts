import { describe, expect, it } from 'vitest';
import { evaluateNotebook } from '../src/engine';

/** The first error in a small notebook. */
function err(lines: string[], data: (string | null)[] = []): string {
  const r = evaluateNotebook(lines, undefined, data);
  return r.find((x) => x.error)?.error ?? '';
}

// One small notebook per kind of mistake.
const CASES: { name: string; lines: string[]; data?: (string | null)[] }[] = [
  { name: 'adding different kinds', lines: ['V = 5 V', 'I = 2 A', 'V + I'] },
  { name: 'subtracting different kinds', lines: ['5 V - 2 A'] },
  { name: 'forgotten unit', lines: ['5 V + 2'] },
  { name: 'undefined name', lines: ['x + 1'] },
  { name: 'bare unit', lines: ['V / 2'] },
  { name: 'defined below', lines: ['y = x * 2', 'x = 3'], },
  { name: 'failed above', lines: ['a = 1 V + 1 A', 'b = a + 1'] },
  { name: 'division by zero', lines: ['1 / 0'] },
  { name: 'plain number needed', lines: ['exp(2 V)'] },
  { name: 'angle needed', lines: ['sin(2 m)'] },
  { name: 'wrong number of values', lines: ['sqrt(1, 2)'] },
  { name: 'unknown function', lines: ['foo(2)'] },
  { name: 'variable used as function', lines: ['R = 2', 'R(3)'] },
  { name: 'error inside a function', lines: ['f(x) = x + 1 V', 'f(2 A)'] },
  { name: 'function calls itself', lines: ['f(x) = f(x)'] },
  { name: 'missing parameter', lines: ['f(x) = x + y'] },
  { name: 'built-in name', lines: ['sin = 3'] },
  { name: 'vector lengths', lines: ['[1, 2] + [1, 2, 3]'] },
  { name: 'index outside', lines: ['v = [1, 2]', 'v[5]'] },
  { name: 'empty range', lines: ['1:-1:5'] },
  { name: 'syntax: ends early', lines: ['2 +'] },
  { name: 'syntax: missing bracket', lines: ['(2 + 3'] },
  { name: 'unknown unit', lines: ['5 m to blorp'] },
  { name: 'conversion of a plain number', lines: ['5 to m'] },
  { name: 'conversion to another kind', lines: ['5 V to m'] },
  { name: 'nothing after =', lines: ['x ='] },
  { name: 'table columns', lines: ['table([1, 2], [1, 2, 3])'] },
  { name: 'solve: not in equation', lines: ['solve 2 = 3 for x'] },
  { name: 'solve: no solution', lines: ['solve x^2 = -1 for x'] },
  { name: 'plot: nothing to plot', lines: ['plot'] },
  { name: 'plot: no x', lines: ['plot sin(x)'] },
  { name: 'plot: mixed axis', lines: ['plot 1 V, 1 A for t = 0 to 1 s'] },
  { name: 'csv: no data', lines: ['meas = csv'], data: [''] },
  { name: 'csv: not a number', lines: ['meas = csv'], data: ['I [mA],V [V]\n1,abc'] },
  { name: 'csv: column missing', lines: ['meas = csv', 'meas.Q'], data: ['I [mA],V [V]\n1,2\n2,4'] },
  { name: 'fit: too few points', lines: ['slope([1], [2])'] },
];

describe('calculation errors', () => {
  for (const c of CASES) {
    it(`${c.name}: a full sentence with every value filled in`, () => {
      const message = err(c.lines, c.data);
      expect(message).toMatch(/^\S.*[.?)]$/s);
      expect(message).not.toMatch(/undefined|NaN|\[object/);
    });
  }

  it('reads naturally for the most common mistakes', () => {
    expect(err(['V = 5 V', 'I = 2 A', 'V + I'])).toBe(
      "Can't add a voltage (5 V) and a current (2 A): they are different kinds of quantity.",
    );
    expect(err(['1 / 0'])).toBe('Division by zero.');
  });
});
