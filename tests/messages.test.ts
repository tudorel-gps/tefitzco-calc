import { describe, expect, it } from 'vitest';
import { evaluateNotebook, evaluateExpression, CalcError } from '../src/engine';
import { MESSAGES, roCount } from '../src/engine/messages';

/** The first error in a small notebook, in one language. */
function err(lines: string[], lang: 'en' | 'ro', data: (string | null)[] = []): string {
  const r = evaluateNotebook(lines, undefined, data, lang);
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

describe('calculation errors in Romanian', () => {
  for (const c of CASES) {
    it(c.name, () => {
      const en = err(c.lines, 'en', c.data);
      const ro = err(c.lines, 'ro', c.data);
      expect(en, 'the English notebook should have an error').not.toBe('');
      expect(ro).not.toBe('');
      expect(ro).not.toBe(en);
      // No English sentence left in the Romanian message.
      expect(ro).not.toMatch(/\b(Can't|cannot|is not|needs|has no|the|and|but|got|like)\b/);
    });
  }

  it('reads naturally for the most common mistakes', () => {
    expect(err(['V = 5 V', 'I = 2 A', 'V + I'], 'ro')).toBe(
      'Nu pot aduna o tensiune (5 V) cu un curent (2 A): sunt mărimi de feluri diferite.',
    );
    expect(err(['5 V + 2'], 'ro')).toBe(
      'Nu pot aduna o tensiune (5 V) cu un număr fără unitate (2): sunt mărimi de feluri diferite. Ați uitat unitatea de măsură la 2?',
    );
    expect(err(['x + 1'], 'ro')).toBe('x nu este definit. Definiți-l pe o linie de mai sus, de exemplu x = 10.');
    expect(err(['1 / 0'], 'ro')).toBe('Împărțire la zero.');
    expect(err(['f(x) = x + 1 V', 'f(2 A)'], 'ro')).toBe(
      'În f(x): Nu pot aduna un curent (2 A) cu o tensiune (1 V): sunt mărimi de feluri diferite.',
    );
    expect(err(['meas = csv'], 'ro', ['I [mA],V [V]\n1,abc'])).toBe('„abc” din rândul 2, coloana V nu este un număr.');
  });

  it('keeps English messages for the English interface', () => {
    expect(err(['V = 5 V', 'I = 2 A', 'V + I'], 'en')).toBe(
      "Can't add a voltage (5 V) and a current (2 A): they are different kinds of quantity.",
    );
    expect(err(['1 / 0'], 'en')).toBe('Division by zero.');
  });

  it('switches back to English after a Romanian notebook', () => {
    evaluateNotebook(['1 / 0'], undefined, [], 'ro');
    expect(() => evaluateExpression('1 / 0', { scope: new Map() })).toThrow(new CalcError('Division by zero.'));
  });

  it('has a Romanian message for every English one', () => {
    const en = MESSAGES.en as Record<string, unknown>;
    const ro = MESSAGES.ro as Record<string, unknown>;
    expect(Object.keys(ro).sort()).toEqual(Object.keys(en).sort());
    for (const k of Object.keys(en)) expect(typeof ro[k], k).toBe(typeof en[k]);
  });

  it('counts in Romanian', () => {
    expect(roCount(1, 'o valoare', 'valori')).toBe('o valoare');
    expect(roCount(3, 'o valoare', 'valori')).toBe('3 valori');
    expect(roCount(19, 'o valoare', 'valori')).toBe('19 valori');
    expect(roCount(20, 'o valoare', 'valori')).toBe('20 de valori');
    expect(roCount(101, 'o valoare', 'valori')).toBe('101 valori');
    expect(roCount(1000, 'o valoare', 'valori')).toBe('1000 de valori');
    expect(MESSAGES.ro.vectorOf(2)).toBe('un vector cu 2 valori');
  });

  it('names every kind of quantity in Romanian', () => {
    const kinds = ['voltage', 'current', 'resistance', 'capacitance', 'length', 'time', 'energy', 'power', 'pressure', 'force'];
    for (const k of kinds) expect(MESSAGES.ro.kind(k)).toMatch(/^(un|o) \p{L}/u);
  });
});
