import { describe, expect, it } from 'vitest';
import { niceStep, niceTicks, tickLabels, axisUnit, unitLabel } from '../src/engine/axis';
import { math } from '../src/engine';

const u = (x: number, unit: string) => math.unit(x, unit);

describe('nice steps', () => {
  it('rounds up to 1, 2 or 5 times a power of ten', () => {
    expect(niceStep(0.7)).toBe(1);
    expect(niceStep(1)).toBe(1);
    expect(niceStep(1.3)).toBe(2);
    expect(niceStep(3)).toBe(5);
    expect(niceStep(7)).toBe(10);
    expect(niceStep(0.0042)).toBeCloseTo(0.005, 12);
    expect(niceStep(2400)).toBe(5000);
  });
});

describe('tick generation', () => {
  it('covers 0 to 2.5 with steps of 0.5', () => {
    const t = niceTicks(0, 2.5);
    expect(t.ticks).toEqual([0, 0.5, 1, 1.5, 2, 2.5]);
    expect(t.min).toBe(0);
    expect(t.max).toBe(2.5);
  });

  it('extends the ends out to a tick', () => {
    const t = niceTicks(0.13, 9.7);
    expect(t.ticks).toEqual([0, 2, 4, 6, 8, 10]);
    expect([t.min, t.max]).toEqual([0, 10]);
  });

  it('keeps the ends exact when asked, returning only ticks inside', () => {
    const t = niceTicks(0.13, 9.7, 6, true);
    expect(t.ticks).toEqual([2, 4, 6, 8]);
    expect([t.min, t.max]).toEqual([0.13, 9.7]);
  });

  it('handles negative ranges and ranges across zero', () => {
    expect(niceTicks(-12, -3).ticks).toEqual([-12, -10, -8, -6, -4, -2]);
    const t = niceTicks(-1, 1);
    expect(t.ticks).toContain(0);
    expect(t.ticks[0]).toBe(-1);
    expect(t.ticks[t.ticks.length - 1]).toBe(1);
  });

  it('has no floating-point noise in the ticks', () => {
    expect(niceTicks(0, 0.6).ticks).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]);
    expect(niceTicks(0, 0.7).ticks).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
  });

  it('works for very small and very large ranges', () => {
    expect(niceTicks(0, 3e-9).ticks).toEqual([0, 5e-10, 1e-9, 1.5e-9, 2e-9, 2.5e-9, 3e-9]);
    expect(niceTicks(1e6, 5e6).ticks).toEqual([1e6, 2e6, 3e6, 4e6, 5e6]);
  });

  it('never gives more than a handful of ticks', () => {
    for (const [a, b] of [[0, 1], [0, 7.3], [-3.3, 101], [0.001, 0.0019], [17, 18], [0, 999]]) {
      const n = niceTicks(a, b).ticks.length;
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(10);
    }
  });

  it('gives a flat line some room', () => {
    const t = niceTicks(5, 5);
    expect(t.min).toBeLessThan(5);
    expect(t.max).toBeGreaterThan(5);
    const z = niceTicks(0, 0);
    expect(z.min).toBeLessThan(0);
    expect(z.max).toBeGreaterThan(0);
  });

  it('labels ticks with just enough decimals and a real minus sign', () => {
    expect(tickLabels([0, 0.5, 1, 1.5], 0.5)).toEqual(['0.0', '0.5', '1.0', '1.5']);
    expect(tickLabels([0, 2, 4], 2)).toEqual(['0', '2', '4']);
    expect(tickLabels([-0.02, 0, 0.02], 0.02)).toEqual(['−0.02', '0.00', '0.02']);
    expect(tickLabels([1000, 2000], 1000)).toEqual(['1000', '2000']);
  });
});

describe('axis units', () => {
  it('picks an SI prefix from the largest value', () => {
    const a = axisUnit([u(0, 'ms'), u(1.2, 'ms'), u(2.5, 'ms')], 'x axis');
    expect(a.pretty).toBe('ms');
    expect(a.exponent).toBe(0);
    expect(a.toAxis(u(0.5, 'ms'))).toBeCloseTo(0.5, 12);
    expect(unitLabel(a)).toBe('[ms]');
  });

  it('shows whole seconds once the values pass 1000 ms', () => {
    const a = axisUnit([u(0, 's'), u(2.5, 's')], 'x axis');
    expect(a.pretty).toBe('s');
    expect(a.toAxis(u(500, 'ms'))).toBeCloseTo(0.5, 12);
  });

  it('converts mixed prefixes to one unit', () => {
    const a = axisUnit([u(470, 'ohm'), u(1, 'kohm'), u(4.7, 'kohm')], 'y axis');
    expect(a.pretty).toBe('kΩ');
    expect(a.toAxis(u(470, 'ohm'))).toBeCloseTo(0.47, 12);
  });

  it('uses the named unit for derived quantities', () => {
    const a = axisUnit([math.multiply(u(12, 'V'), u(2, 'mA')) as never], 'y axis');
    expect(a.pretty).toBe('mW');
  });

  it('keeps units that take no prefix and factors out a power of ten instead', () => {
    const a = axisUnit([u(0, 'm/s'), u(3e8, 'm/s')], 'y axis');
    expect(a.pretty).toBe('m/s');
    expect(a.exponent).toBe(6);
    expect(a.toAxis(u(3e8, 'm/s'))).toBeCloseTo(300, 9);
    expect(unitLabel(a)).toBe('[10⁶ m/s]');
  });

  it('caps prefixes the way results are shown (no ks)', () => {
    expect(axisUnit([u(0, 's'), u(7200, 's')], 'x axis').exponent).toBe(0);
    const a = axisUnit([u(0, 's'), u(20000, 's')], 'x axis');
    expect(a.pretty).toBe('s');
    expect(a.exponent).toBe(3);
    expect(unitLabel(a)).toBe('[10³ s]');
  });

  it('handles plain numbers, large and small', () => {
    expect(unitLabel(axisUnit([0, 5], 'x axis'))).toBe('');
    const big = axisUnit([0, 25000], 'y axis');
    expect(big.exponent).toBe(3);
    expect(big.toAxis(25000)).toBe(25);
    const small = axisUnit([0, 0.004], 'y axis');
    expect(small.exponent).toBe(-3);
    expect(small.toAxis(0.004)).toBeCloseTo(4, 12);
    expect(unitLabel(small)).toBe('[10⁻³]');
  });

  it('keeps temperatures in the unit they were given', () => {
    const a = axisUnit([u(20, 'degC'), u(80, 'degC')], 'y axis');
    expect(a.pretty).toBe('°C');
    expect(a.toAxis(u(50, 'degC'))).toBeCloseTo(50, 9);
  });

  it('refuses to put different kinds of quantity on one axis', () => {
    expect(() => axisUnit([u(1, 'V'), u(2, 'A')], 'y axis')).toThrow(
      "Can't put a voltage and a current on the same y axis: they are different kinds of quantity.",
    );
    expect(() => axisUnit([u(1, 'V'), 3], 'y axis')).toThrow(/a voltage and a plain number/);
  });

  it('ignores values that could not be calculated', () => {
    const a = axisUnit([NaN, 1, 2], 'y axis');
    expect(a.toAxis(2)).toBe(2);
  });
});
