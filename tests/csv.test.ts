import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/engine/csv';
import { valueIn } from './helpers';

const col = (csv: string, name: string) => {
  const t = parseCsv(csv);
  const c = t.columns.find((k) => k.name === name);
  if (!c) throw new Error(`no column ${name}`);
  return c;
};

describe('CSV import', () => {
  it('reads a header with units in brackets or parentheses', () => {
    const t = parseCsv('t [s],I (mA),V\n0,0,0.1\n1,2.5,4.9\n');
    expect(t.rows).toBe(2);
    expect(t.columns.map((c) => c.name)).toEqual(['t', 'I', 'V']);
    expect(t.columns.map((c) => c.unit)).toEqual(['s', 'mA', '']);
    expect(valueIn(t.columns[1].values[1] as never, 'A')).toBeCloseTo(0.0025, 12);
    expect(t.columns[2].values[1]).toBe(4.9);
  });

  it('reads "quantity / unit" headers and Ω, µ, °C', () => {
    expect(col('R / kΩ,C / µF\n4.7,10', 'R').unit).toBe('kohm');
    expect(col('R / kΩ,C / µF\n4.7,10', 'C').unit).toBe('uF');
    expect(col('T [°C]\n20\n25', 'T').unit).toBe('degC');
  });

  it('accepts units in the cells instead of the header', () => {
    const c = col('R\n4.7 kΩ\n470 Ω', 'R');
    expect(valueIn(c.values[0] as never, 'ohm')).toBeCloseTo(4700, 9);
    expect(valueIn(c.values[1] as never, 'ohm')).toBeCloseTo(470, 9);
  });

  it('makes usable names from any header text', () => {
    const t = parseCsv('Voltage out (V),2nd,,x,x\n1,2,3,4,5');
    expect(t.columns.map((c) => c.name)).toEqual(['Voltage_out', 'c2nd', 'col3', 'x', 'x_']);
  });

  it('treats a first row of numbers as data, naming the columns col1, col2...', () => {
    const t = parseCsv('1,2\n3,4');
    expect(t.rows).toBe(2);
    expect(t.columns.map((c) => c.name)).toEqual(['col1', 'col2']);
  });

  it('detects semicolons and tabs, with decimal commas', () => {
    expect(col('x;y\n1,5;2,25\n3;4', 'y').values).toEqual([2.25, 4]);
    expect(col('x\ty\n1.5\t-2\n3\t4', 'y').values).toEqual([-2, 4]);
  });

  it('handles quotes, blank lines, a byte-order mark and Windows line ends', () => {
    const t = parseCsv('﻿"name, with comma",y\r\n\r\n1,2\r\n3,4\r\n');
    expect(t.columns[0].name).toBe('name_with_comma');
    expect(t.rows).toBe(2);
  });

  it('skips # comment lines and counts rows as file lines (Tefitzco CSV format)', () => {
    const t = parseCsv('# Tefitzco Plot export\n# source: x.raw\ntime [s],V(out) [V]\n0,0\n# a note\n0.001,3.16\n');
    expect(t.rows).toBe(2);
    expect(t.columns.map((c) => c.name)).toEqual(['time', 'V_out']);
    expect(() => parseCsv('# c\n# c\nx,y\n1,2\n3')).toThrow('Row 5 has 1 values but the first row has 2.');
  });

  it('accepts exponents and a leading sign', () => {
    expect(col('x\n1e-3\n-2.5E2\n+.5', 'x').values).toEqual([0.001, -250, 0.5]);
  });

  it('explains problems in plain language, with the row and column', () => {
    expect(() => parseCsv('')).toThrow('There is no data yet. Paste CSV text or open a .csv file.');
    expect(() => parseCsv('x,y')).toThrow('There is a header row but no data rows under it.');
    expect(() => parseCsv('x,y\n1,2\n3')).toThrow('Row 3 has 1 values but the first row has 2.');
    expect(() => parseCsv('x,y\n1,abc')).toThrow('"abc" in row 2, column y is not a number.');
    expect(() => parseCsv('x,y\n1,')).toThrow('The cell in row 2, column y is empty.');
    expect(() => parseCsv('x [furlongs]\n1')).toThrow('The unit "furlongs" in the header of column 1 is not a unit I know.');
    expect(() => parseCsv('x [V]\n1 A')).toThrow('has its own unit, but the header already gives one');
    expect(() => parseCsv('x\n1 V\n2 A')).toThrow('Column x mixes a voltage and a current.');
  });
});
