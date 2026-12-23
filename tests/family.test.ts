// The Tefitzco family on the page: Calc's role, what it does not do, the
// chain of tools, and the short messages that send work to Lab or Plot.
import { describe, it, expect } from 'vitest';
import html from '../index.html?raw';
import readme from '../README.md?raw';
import { WORDS } from '../src/i18n';

describe('the Tefitzco family', () => {
  it('links the other tools of the chain and marks this one', () => {
    expect(/id="filters-link" href="([^"]+)"/.exec(html)?.[1]).toBe('https://filters.tefitzco.com');
    expect(/id="plot-link" href="([^"]+)"/.exec(html)?.[1]).toBe('https://plot.tefitzco.com');
    expect(/id="lab-link" href="([^"]+)"/.exec(html)?.[1]).toBe('https://lab.tefitzco.com');
    expect(html).toMatch(/<li aria-current="page"><strong data-i18n="chainCalc">/);
    expect(readme).toContain('## Role in the ecosystem');
  });

  it('says what Calc does not do, in both languages', () => {
    for (const lang of ['en', 'ro'] as const) {
      expect(WORDS[lang].notDo).toContain('Lab');
      expect(WORDS[lang].notDo).toContain('Plot');
      expect(WORDS[lang].rawToPlot).toContain('plot.tefitzco.com');
    }
  });
});
