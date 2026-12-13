import { describe, expect, it } from 'vitest';
import { evaluateNotebook, axisValueText, DEFAULT_SETTINGS, type LineResult } from '../src/engine';
import { parsePlotSpec, SAMPLES } from '../src/engine/plot';

const RC = ['V_in = 12 V', 'tau = 470 ms', 'V_C(t) = V_in * (1 - exp(-t / tau))'];
const MEAS = 't [s],I [mA],V (V)\n0,0,0.02\n0.5,1,4.8\n1,2,9.3\n1.5,3,14.2\n2,4,18.7';

/** Evaluate lines; `csv` is attached to the first "= csv" line. */
function lastOf(lines: string[], csv = MEAS): LineResult {
  const data = lines.map((l) => (/=\s*csv$/.test(l) ? csv : undefined));
  const r = evaluateNotebook(lines, DEFAULT_SETTINGS, data);
  return r[r.length - 1];
}

function plotOf(lines: string[], csv?: string) {
  const r = lastOf(lines, csv);
  if (r.error) throw new Error(r.error);
  if (!r.plot) throw new Error('no plot');
  return r.plot;
}

describe('reading a plot line', () => {
  it('reads curves, a "for" range and "with fit"', () => {
    expect(parsePlotSpec('V_C(t), V_in for t = 0 s to 2.5 s')).toEqual({
      series: [{ y: 'V_C(t)' }, { y: 'V_in' }],
      forVar: { name: 't', from: '0 s', to: '2.5 s' },
      fit: false,
    });
    expect(parsePlotSpec('f(x) for x from -1 to 1').forVar).toEqual({ name: 'x', from: '-1', to: '1' });
    expect(parsePlotSpec('meas.V vs meas.I with fit')).toEqual({ series: [{ y: 'meas.V', x: 'meas.I' }], forVar: undefined, fit: true });
    // Fits with error bars or weights are Lab's job: a short message points there.
    for (const t of ['meas.V vs meas.I with weighted fit', 'meas.V vs meas.I with error bars', 'meas.V vs meas.I with errorbars', 'meas.V vs meas.I with uncertainties', 'meas.V vs meas.I with weights']) {
      expect(() => parsePlotSpec(t)).toThrow('use Lab (lab.tefitzco.com)');
    }
  });

  it('shares the last "vs" with the curves before it', () => {
    expect(parsePlotSpec('a, b vs x').series).toEqual([{ y: 'a', x: 'x' }, { y: 'b', x: 'x' }]);
    expect(parsePlotSpec('a vs x1, b vs x2').series).toEqual([{ y: 'a', x: 'x1' }, { y: 'b', x: 'x2' }]);
  });

  it('does not split inside brackets', () => {
    expect(parsePlotSpec('max(a, b), atan2(y, x) for x = 0 to 1').series).toEqual([{ y: 'max(a, b)' }, { y: 'atan2(y, x)' }]);
  });

  it('says what is missing', () => {
    expect(() => parsePlotSpec('')).toThrow('Say what to plot');
    expect(() => parsePlotSpec('sin(x)')).toThrow('Say what to plot against');
    expect(() => parsePlotSpec('sin(x) for x in 0..1')).toThrow('Write the range as "for x = start to end"');
    expect(() => parsePlotSpec('a,, b vs x')).toThrow('A curve is missing between two commas.');
  });
});

describe('plotting formulas over a range', () => {
  it('samples the formula and labels the axes with units', () => {
    const p = plotOf([...RC, 'plot V_C(t) for t = 0 s to 2.5 s']);
    expect(p.series).toHaveLength(1);
    const s = p.series[0];
    expect(s.style).toBe('line');
    expect(s.x).toHaveLength(SAMPLES);
    expect(s.x[0]).toBe(0);
    expect(s.x[SAMPLES - 1]).toBeCloseTo(2.5, 12);
    // V_C(0.47 s) = 12 V · (1 − 1/e)
    const i = s.x.findIndex((x) => Math.abs(x - 0.475) < 1e-9);
    expect(s.y[i]).toBeCloseTo(12 * (1 - Math.exp(-0.475 / 0.47)), 9);
    expect(p.x).toMatchObject({ label: 't', unitLabel: '[s]', min: 0, max: 2.5, ticks: [0, 0.5, 1, 1.5, 2, 2.5] });
    expect(p.y).toMatchObject({ label: 'V_C(t)', unitLabel: '[V]', min: 0, max: 12 });
  });

  it('uses SI prefixes on the axes', () => {
    const p = plotOf(['tau = 1 ms', 'f(t) = 5 mA * exp(-t / tau)', 'plot f(t) for t = 0 to 3 ms']);
    expect(p.x.unitLabel).toBe('[ms]');
    expect(p.x.max).toBeCloseTo(3, 12);
    expect(p.y.unitLabel).toBe('[mA]');
    expect(p.y.max).toBe(5);
    expect(p.series[0].y[0]).toBeCloseTo(5, 12);
  });

  it('lets a bare 0 start take the unit of the end', () => {
    const p = plotOf([...RC, 'plot V_C(t) for t = 0 to 2.5 s']);
    expect(p.x.unitLabel).toBe('[s]');
  });

  it('draws a constant as a flat line and names the shared quantity', () => {
    const p = plotOf([...RC, 'plot V_C(t), V_in for t = 0 s to 2.5 s']);
    expect(p.series[1].y.every((y) => y === 12)).toBe(true);
    expect(p.y.label).toBe('voltage');
  });

  it('leaves gaps where the formula has no value', () => {
    const p = plotOf(['plot 1/x, sqrt(x) for x = -1 to 1']);
    const [inv, root] = p.series;
    expect(inv.y.filter(Number.isNaN)).toHaveLength(1); // x = 0
    expect(root.y.filter(Number.isNaN)).toHaveLength(100); // x < 0
    expect(inv.y[0]).toBeCloseTo(-1, 12);
  });

  it('plots plain numbers with a power of ten when they are large', () => {
    const p = plotOf(['plot 1000 * x^2 for x = 0 to 10']);
    expect(p.y.unitLabel).toBe('[10³]');
    expect(p.y.max).toBe(100);
  });

  it('keeps temperatures in °C', () => {
    const p = plotOf(['T(t) = 20 °C + 0.5 K/s * t', 'plot T(t) for t = 0 s to 100 s']);
    expect(p.y.unitLabel).toBe('[°C]');
    expect(p.series[0].y[0]).toBeCloseTo(20, 9);
  });

  it('explains mistakes in plain language', () => {
    expect(lastOf([...RC, 'plot V_C(t), V_in / 1 kΩ for t = 0 s to 2.5 s']).error).toBe(
      "Can't put a voltage and a current on the same y axis: they are different kinds of quantity.",
    );
    expect(lastOf(['plot x for x = 0 s to 5 V']).error).toMatch(/starts with a time .* but ends with a voltage/);
    expect(lastOf(['plot x for x = 1 to 1']).error).toBe('The range for x starts and ends at the same value.');
    expect(lastOf(['plot y for x = 0 to 1']).error).toBe('y is not defined. Define it on a line above, like y = 10.');
    expect(lastOf(['plot sqrt(-1 - x^2) for x = 0 to 1']).error).toMatch(/no real-number result/);
  });
});

describe('plotting data', () => {
  const lines = ['meas = csv'];

  it('shows the imported table and defines its columns', () => {
    const r = lastOf(lines);
    expect(r.error).toBeUndefined();
    expect(r.display).toBe('5 rows; columns meas.t, meas.I, meas.V');
    expect(r.table?.headers[1]).toBe('I\\ \\left[\\mathrm{mA}\\right]');
    expect(r.table?.rows[2]).toEqual(['1', '2', '9.3']);
    expect(lastOf([...lines, 'mean(meas.I)']).display).toBe('2 mA');
    expect(lastOf([...lines, 'meas.V[2]']).display).toBe('4.8 V');
  });

  it('shortens long tables to the first and last rows', () => {
    const csv = 'n\n' + Array.from({ length: 40 }, (_, i) => i + 1).join('\n');
    const r = lastOf(['d = csv'], csv);
    expect(r.table?.rows).toHaveLength(12);
    expect(r.table?.rows[10]).toEqual(['⋮']);
    expect(r.table?.rows[11]).toEqual(['40']);
    expect(r.table?.hidden).toBe(29);
    expect(lastOf(['d = csv', 'length(d.n)'], csv).display).toBe('40');
  });

  it('explains table mistakes', () => {
    expect(lastOf([...lines, 'meas * 2']).error).toBe('meas is a table of data. Use one column, like meas.t (columns: t, I, V).');
    expect(lastOf([...lines, 'meas.X']).error).toBe('meas has no column X. Its columns are: t, I, V.');
    expect(lastOf(['x = 2', 'x.V']).error).toBe('Only a data table has columns (name.column), and x is not one.');
    expect(lastOf(['d = csv'], 'a,b\n1').error).toBe('Row 2 has 1 values but the first row has 2.');
    expect(lastOf(['d = csv'], '').error).toBe('There is no data yet. Paste CSV text or open a .csv file.');
  });

  it('draws named data as points with units from the headers', () => {
    const p = plotOf([...lines, 'plot meas.V vs meas.I']);
    expect(p.series[0].style).toBe('points');
    expect(p.series[0].x).toEqual([0, 1, 2, 3, 4]);
    expect(p.x).toMatchObject({ label: 'meas.I', unitLabel: '[mA]' });
    expect(p.y).toMatchObject({ label: 'meas.V', unitLabel: '[V]', min: 0, max: 20 });
  });

  it('fits a line with uncertainties', () => {
    const p = plotOf([...lines, 'plot meas.V vs meas.I with fit']);
    expect(p.fits).toHaveLength(1);
    const f = p.fits[0];
    expect(f).toMatchObject({ series: 0, slope: '(4.68 ± 0.03) kΩ', intercept: '(50 ± 80) mV', r2: '0.99984', n: 5 });
    expect(f.x).toEqual([0, 4]);
    expect(f.y[0]).toBeCloseTo(0.052, 9);
    expect(f.y[1]).toBeCloseTo(18.756, 9);
  });

  it('plots a formula of a column as a line, and mixes data with a curve', () => {
    const p = plotOf([...lines, ...RC, 'plot V_C(t), meas.V vs meas.t for t = 0 s to 2.5 s']);
    expect(p.series.map((s) => s.style)).toEqual(['line', 'points']);
    expect(p.series[1].x).toEqual([0, 0.5, 1, 1.5, 2]);
    expect(p.x.max).toBe(2.5);
    const q = plotOf([...lines, 'plot 2 * meas.V vs meas.I']);
    expect(q.series[0].style).toBe('line');
  });

  it('needs x to be a list of values', () => {
    expect(lastOf([...lines, 'plot meas.V vs 3']).error).toMatch(/must be a list of values/);
    expect(lastOf([...lines, 'x = [1, 2] mA', 'plot meas.V vs x']).error).toBe('meas.V has 5 values but its x has 2.');
  });
});

describe('cursor readout text', () => {
  it('turns axis numbers back into values with units', () => {
    expect(axisValueText({ unit: 'ms', exponent: 0 }, 1.25, DEFAULT_SETTINGS)).toBe('1.25 ms');
    expect(axisValueText({ unit: 'mA', exponent: 0 }, 0.5, DEFAULT_SETTINGS)).toBe('0.5 mA');
    expect(axisValueText({ unit: 'm/s', exponent: 6 }, 299.8, DEFAULT_SETTINGS)).toBe('2.998×10⁸ m/s');
    expect(axisValueText({ unit: '', exponent: 3 }, 2.5, DEFAULT_SETTINGS)).toBe('2500');
    expect(axisValueText({ unit: 'V', exponent: 0 }, NaN, DEFAULT_SETTINGS)).toBe('—');
  });
});
