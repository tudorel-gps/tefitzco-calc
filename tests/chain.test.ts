import { describe, expect, it } from 'vitest';
import { evaluateNotebook } from '../src/engine/notebook';
import filters from './fixtures/filters-sk_butter.csv?raw';
import ac from './fixtures/plot-filters_sk_butter_ac.csv?raw';
import divider from './fixtures/plot-divider47_dc.csv?raw';

// End-to-end hand-off, December 2026. The fixtures are byte-for-byte copies
// of files written by the other tools, each pinned by a test there:
// plot-*.csv by tefitzco-plot (tests/chain.test.ts, from LTspice files in its
// samples/), filters-sk_butter.csv by tefitzco-filters (tests/chain.test.ts).
// The Lab data plotter reads the same files (src/lib/chain.test.ts).
const shown = (lines: string[], files: string[]): string[] =>
  evaluateNotebook(lines, undefined, files).map((x) => ('display' in x ? x.display : x.kind) ?? '');

describe('.raw → plot → CSV → calc', () => {
  it('divider: the columns are vectors in volts; the ratio is 2.2/6.9', () => {
    const r = shown(['d = csv', 'max(d.V_out) / max(d.V1)', 'max(d.V_out)'], [divider]);
    expect(r[0]).toBe('101 rows; columns d.V1, d.V_out');
    // divider47_dc.cir: 4.7 kΩ / 2.2 kΩ → 2.2/6.9 = 0.3188; 5 V · 0.3188 = 1.594 V.
    expect(r[1]).toBe('0.3188');
    expect(r[2]).toBe('1.594 V');
  });

  it('AC export: frequency in Hz, dB and phase as plain numbers', () => {
    const r = shown(['a = csv', 'max(a.frequency)', 'min(a.V_out_dB)'], [ac]);
    expect(r[0]).toBe('81 rows; columns a.frequency, a.V_out_dB, a.V_out_phase');
    expect(r[1]).toBe('100 kHz');
    // 2nd-order low-pass at 100 fc: about −80 dB.
    expect(Number(r[2])).toBeLessThan(-75);
  });
});

describe('filters → CSV → calc', () => {
  it('reads the Filter Studio export', () => {
    const r = shown(['h = csv', 'max(h.frequency)', 'min(h.phase)'], [filters]);
    expect(r[0]).toBe('300 rows; columns h.frequency, h.gain_dB, h.phase');
    expect(r[1]).toBe('100 kHz');
    // Unity-gain 2nd-order low-pass: the phase tends to −180° at 100·fc.
    expect(r[2]).toBe('-179.2°');
  });
});
