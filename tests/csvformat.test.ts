import { describe, expect, it } from 'vitest';
import { evaluateNotebook } from '../src/engine/notebook';
import divider from './fixtures/plot-divider_dc.csv?raw';
import step from './fixtures/plot-rc_step.csv?raw';

// The fixtures are real files written by Tefitzco Plot ("CSV of the data in
// view") in the shared Tefitzco CSV format (docs/CSV-FORMAT.md).
describe('files from Tefitzco Plot', () => {
  it('reads an X-Y export and calculates with its columns', () => {
    const r = evaluateNotebook(['d = csv', 'max(d.V_out)', 'g = 20·log10(max(d.V_out) / max(d.V_in))'], undefined, [divider]);
    const shown = r.map((x) => ('display' in x ? x.display : x.kind));
    // Comment lines skipped; `V(out) [V]` becomes the vector d.V_out in volts.
    expect(shown[0]).toBe('51 rows; columns d.V1, d.V_in, d.V_out');
    // divider_dc.cir: 1 kΩ / 2 kΩ divider swept to 0.5 V, so max V(out) = 0.5 V · 2/3 = 333.3 mV
    // and the gain is 20·log10(2/3) = −3.5218 dB (the diode on the output draws ~1e-5 of R2's current).
    expect(shown[1]).toBe('333.3 mV');
    expect(shown[2]).toBe('-3.522');
  });
  it('reads a .step export: the parameter column comes first', () => {
    const r = evaluateNotebook(['s = csv', 'max(s.r)'], undefined, [step]);
    const shown = r.map((x) => ('display' in x ? x.display : x.kind));
    expect(shown[0]).toBe('255 rows; columns s.r, s.time, s.V_out');
    expect(shown[1]).toBe('5000'); // rc_step.cir: .step param R list 1k 2k 5k
  });
});
