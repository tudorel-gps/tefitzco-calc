import { describe, expect, it } from 'vitest';
import { evaluateNotebook, DEFAULT_SETTINGS, type PlotResult } from '../src/engine';
import { plotSvg, layout, labelRuns, LIGHT } from '../src/plotsvg';

function plot(lines: string[], csv?: string): PlotResult {
  const data = lines.map((l) => (/=\s*csv$/.test(l) ? csv : undefined));
  const r = evaluateNotebook(lines, DEFAULT_SETTINGS, data);
  const p = r[r.length - 1].plot;
  if (!p) throw new Error(r[r.length - 1].error ?? 'no plot');
  return p;
}

const opts = { width: 640, height: 360, theme: LIGHT, id: 't' };
const RC = ['tau = 1 ms', 'V_C(t) = 5 V * (1 - exp(-t / tau))'];

describe('plot labels', () => {
  it('writes subscripts and Greek letters', () => {
    expect(labelRuns('V_C(t)')).toEqual([{ text: 'V', italic: true }, { text: 'C', sub: true }, { text: '(' }, { text: 't', italic: true }, { text: ')' }]);
    expect(labelRuns('tau')).toEqual([{ text: 'τ', italic: true }]);
    expect(labelRuns('R1')).toEqual([{ text: 'R', italic: true }, { text: '1', sub: true }]);
    expect(labelRuns('sin(omega*t)').map((r) => r.text).join('')).toBe('sin(ω·t)');
    expect(labelRuns('Delta')).toEqual([{ text: 'Δ', italic: false }]);
  });
});

describe('plot SVG', () => {
  it('is a complete SVG document with ticks, axis titles and units', () => {
    const svg = plotSvg(plot([...RC, 'plot V_C(t) for t = 0 to 5 ms']), opts);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg.trim().endsWith('</svg>')).toBe(true);
    expect(svg).toContain('<title>Plot of V_C(t) against t</title>');
    for (const tick of ['>0<', '>1<', '>2<', '>3<', '>4<', '>5<']) expect(svg).toContain(tick);
    expect(svg).toContain('[ms]');
    expect(svg).toContain('[V]');
    expect(svg).toContain('font-size="10">C</tspan>'); // subscript C in V_C
    expect(svg).not.toContain('NaN');
  });

  it('draws one path per line series and a marker per data point', () => {
    const csv = 'I [mA],V [V]\n0,0\n1,4.6\n2,9.5\n3,14';
    const svg = plotSvg(plot(['m = csv', 'plot m.V vs m.I with fit'], csv), opts);
    expect(svg.match(/<circle /g)).toHaveLength(4 + 1); // 4 points + 1 in the legend
    expect(svg).toContain('stroke-dasharray="6 4"'); // the fit line
    // By hand: a = 23.45/5 = 4.69 kΩ, b = −0.01 V, Σr² = 0.027,
    // u(a) = sqrt(0.0135/5) = 0.052 kΩ, u(b) = sqrt(0.0135 · 0.7) = 0.097 V
    expect(svg).toContain('Fit: slope (4.690 ± 0.052) kΩ, intercept (−10 ± 97) mV');
    expect(svg).toContain('R² = 0.99975, n = 4 points');
  });

  it('breaks lines at gaps rather than joining across them', () => {
    const svg = plotSvg(plot(['plot 1/x for x = -1 to 1']), opts);
    const d = /<path d="(M[^"]*)" stroke="#257de0"/.exec(svg)![1];
    expect(d.match(/M/g)).toHaveLength(2);
  });

  it('adds a legend only for several series', () => {
    const one = plot([...RC, 'plot V_C(t) for t = 0 to 5 ms']);
    expect(layout(one, 640, 360).legend).toHaveLength(0);
    const two = plot([...RC, 'plot V_C(t), 5 V for t = 0 to 5 ms']);
    const L = layout(two, 640, 360);
    expect(L.legend.map((l) => l.label)).toEqual(['V_C(t)', '5 V']);
    expect(L.height).toBeGreaterThan(360);
  });

  it('maps axis numbers to pixels and back', () => {
    const p = plot([...RC, 'plot V_C(t) for t = 0 to 5 ms']);
    const L = layout(p, 640, 360);
    expect(L.sx(0)).toBe(L.left);
    expect(L.sx(5)).toBeCloseTo(L.right, 9);
    expect(L.sy(0)).toBe(L.bottom);
    expect(L.ix(L.sx(2.5))).toBeCloseTo(2.5, 9);
  });

  it('escapes text', () => {
    const svg = plotSvg(plot(['a = 2', 'plot a * x for x = 0 to 1']), {
      ...opts,
      title: 'R & D <test>',
    });
    expect(svg).toContain('<title>R &amp; D &lt;test&gt;</title>');
  });
});
