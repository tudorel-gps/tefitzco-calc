import { describe, it, expect } from 'vitest';
import { last, run } from './helpers';

describe('vectors', () => {
  it('a unit after the brackets applies to every value', () => {
    const r = last(['[1, 2.2, 4.7] kΩ']);
    expect(Array.isArray(r.value)).toBe(true);
    expect(r.display).toBe('[1, 2.2, 4.7] kΩ');
  });

  it('values with their own units', () => {
    expect(last(['[1 kΩ, 2.2 kΩ, 470 Ω]']).display).toBe('[1, 2.2, 0.47] kΩ');
  });

  it('element-wise arithmetic with a scalar', () => {
    expect(last(['R = [1, 2, 4] kΩ', '12 V / R']).display).toBe('[12, 6, 3] mA');
  });

  it('element-wise arithmetic between vectors', () => {
    expect(last(['V = [1, 2, 3] V', 'I = [1, 1, 2] A', 'V * I']).display).toBe('[1, 2, 6] W');
  });

  it('vectors of different lengths', () => {
    expect(last(['[1, 2] + [1, 2, 3]']).error).toBe("Can't combine vectors of different lengths (2 and 3).");
  });

  it('dimension errors inside vectors', () => {
    expect(last(['[1, 2] V + 1 A']).error).toMatch(/Can't add a voltage/);
  });

  it('indexing starts at 1', () => {
    expect(last(['v = [10, 20, 30] m', 'v[2]']).display).toBe('20 m');
    expect(last(['v = [10, 20, 30] m', 'v[4]']).error).toBe('Index 4 is outside the vector (it has 3 values, numbered from 1).');
  });

  it('dot, cross and norm', () => {
    expect(last(['dot([1, 2, 3], [4, 5, 6])']).display).toBe('32');
    expect(last(['cross([1, 0, 0], [0, 1, 0])']).display).toBe('[0, 0, 1]');
    expect(last(['norm([3, 4] m)']).display).toBe('5 m');
    expect(last(['F = [3, 4, 0] N', 'd = [2, 0, 0] m', 'dot(F, d)']).display).toBe('6 J');
  });

  it('length', () => {
    expect(last(['length([5, 6, 7])']).display).toBe('3');
  });

  it('matrices are not supported yet', () => {
    expect(last(['[[1, 2], [3, 4]]']).error).toMatch(/matrices/);
  });
});

describe('ranges', () => {
  it('start:end with step 1', () => {
    expect(last(['1:5']).display).toBe('[1, 2, 3, 4, 5]');
  });

  it('start:step:end with units', () => {
    expect(last(['0 ms:250 ms:1 s']).display).toBe('[0, 0.25, 0.5, 0.75, 1] s');
  });

  it('a range of quantities without a step steps by one of its unit', () => {
    expect(last(['1 V:3 V']).display).toBe('[1, 2, 3] V');
  });

  it('range errors', () => {
    expect(last(['0:0:5']).error).toBe('The step of a range cannot be zero.');
    expect(last(['5:1']).error).toMatch(/empty/);
    expect(last(['0 s:1 m']).error).toMatch(/same kind/);
  });
});

describe('tables', () => {
  it('columns with a shared unit in the header', () => {
    const r = last(['t = 0 s:1 s:2 s', 'v = 3 m/s^2 * t', 'table(t, v)']);
    expect(r.kind).toBe('table');
    expect(r.table!.rows).toEqual([
      ['0', '0'],
      ['1', '3'],
      ['2', '6'],
    ]);
    expect(r.table!.headers[0]).toBe('t\\ \\left[\\mathrm{s}\\right]');
    expect(r.table!.headers[1]).toBe('v\\ \\left[\\mathrm{m}/\\mathrm{s}\\right]'); // 3 m/s² × t is a speed
  });

  it('expressions as columns, and a scalar repeated', () => {
    const r = last(['x = [1, 2, 3]', 'table(x, x^2, 10)']);
    expect(r.table!.rows).toEqual([
      ['1', '1', '10'],
      ['2', '4', '10'],
      ['3', '9', '10'],
    ]);
    expect(r.table!.headers[1]).toBe('x^{2}');
  });

  it('a function of a range', () => {
    const r = last(['f(x) = 2 * x + 1', 'x = 0:2', 'table(x, f(x))']);
    expect(r.table!.rows.map((row) => row[1])).toEqual(['1', '3', '5']);
  });

  it('columns of different lengths', () => {
    expect(last(['table([1, 2], [1, 2, 3])']).error).toMatch(/same number of values/);
  });

  it('table() inside an expression is refused', () => {
    expect(run(['2 * table(1)'])[0].error).toMatch(/whole line/);
  });
});
