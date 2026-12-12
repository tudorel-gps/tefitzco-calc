import { describe, expect, it } from 'vitest';
import { evaluateNotebook } from '../src/engine';
import { toMarkdown } from '../src/markdown';
import { plotSvg, LIGHT } from '../src/plotsvg';
import { exampleDoc } from '../src/examples';
import type { NotebookDoc } from '../src/doc';

const opts = {
  plotSvg: (p: Parameters<typeof plotSvg>[0]) => plotSvg(p, { width: 640, height: 360, theme: LIGHT, id: 'p' }),
  words: { error: 'Error', line: 'line', plotOf: 'Plot of' },
  formatDate: (iso: string) => `date ${iso}`,
};

function md(doc: NotebookDoc): string {
  return toMarkdown(doc, evaluateNotebook(doc.lines, doc.settings, doc.data), opts);
}

describe('Markdown export', () => {
  const doc: NotebookDoc = {
    title: 'Lab 1',
    author: 'Ana Pop',
    date: '2026-12-12',
    settings: { sigFigs: 4, notation: 'auto' },
    lines: ['# Ohm | law', 'V = 12 V', 'R = 4.7 kΩ', 'I = V / R', '', 't = [0, 1] s', 'table(t, 2 * t)', 'V + I'],
    steps: [false, false, false, true, false, false, false, false],
    data: Array(8).fill(null),
  };
  const text = md(doc);

  it('starts with the title and byline', () => {
    expect(text.startsWith('# Lab 1\n\n*Ana Pop · date 2026-12-12*\n')).toBe(true);
  });

  it('writes notes as text and calculations as display math', () => {
    expect(text).toContain('\nOhm | law\n');
    expect(text).toContain('$$\nV = 12\\,\\mathrm{V}\n$$');
  });

  it('uses the substitution step where Steps is on', () => {
    expect(text).toContain('$$\nI = \\frac{V}{R} = \\frac{12\\,\\mathrm{V}}{4.7\\,\\mathrm{k\\Omega}} = 2.553\\,\\mathrm{mA}\n$$');
  });

  it('writes tables as Markdown tables', () => {
    expect(text).toContain('| $t\\ \\left[\\mathrm{s}\\right]$ | $2\\,t\\ \\left[\\mathrm{s}\\right]$ |\n| ---: | ---: |\n| 0 | 0 |\n| 1 | 2 |');
  });

  it('shows errors with the line number', () => {
    expect(text).toMatch(/> \*\*Error \(line 8\):\*\* `V \+ I` — Can't add a voltage/);
  });

  it('embeds plots as SVG images', () => {
    const rc = md(exampleDoc('rc', 'en'));
    const m = /!\[Plot of V_C\(t\)\]\(data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)\)/.exec(rc);
    expect(m).not.toBeNull();
    const svg = new TextDecoder().decode(Uint8Array.from(atob(m![1]), (c) => c.charCodeAt(0)));
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('[V]');
  });

  it('leaves out the byline when there is none', () => {
    const t = md({ ...doc, title: '', author: '', date: '' });
    expect(t.startsWith('Ohm | law')).toBe(true);
  });
});
