import { describe, expect, it } from 'vitest';
import { WORDS, fill, initialLang } from '../src/i18n';

const HTML_KEYS = 'author authorPlaceholder close date examples file footerLicense footerMadeBy footerPrivacy footerSource footerThirdParty help importCsv language markdown new notation notationAuto notationEng notationSci notebook open print reportMadeWith save settings share shareCopy shareText shareTitle shortcuts shortcutsMac sigFigs skip tagline theme themeAuto themeDark themeLight title titlePlaceholder'.split(' ');

function shape(v: unknown): unknown {
  if (typeof v === 'string') return (v.match(/\{\w+\}/g) ?? []).sort();
  if (Array.isArray(v)) return v.length && Array.isArray(v[0]) ? v.length : 'list';
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)]).sort());
  return typeof v;
}

describe('UI words', () => {
  it('Romanian has every English key, with the same placeholders', () => {
    expect(shape(WORDS.ro)).toEqual(shape(WORDS.en));
  });
  it('has every key index.html asks for, as text', () => {
    for (const k of HTML_KEYS) {
      expect(typeof (WORDS.en as Record<string, unknown>)[k], k).toBe('string');
      expect(typeof (WORDS.ro as Record<string, unknown>)[k], k).toBe('string');
    }
  });
  it('fills placeholders and leaves unknown ones alone', () => {
    expect(fill('Line {n} of {max}', { n: 3, max: 10 })).toBe('Line 3 of 10');
    expect(fill('{x} stays', {})).toBe('{x} stays');
  });
  it('picks the language: saved choice first, then the browser, else English', () => {
    expect(initialLang('ro', ['en-US'])).toBe('ro');
    expect(initialLang(null, ['ro-RO', 'en'])).toBe('ro');
    expect(initialLang(null, ['de-DE', 'ro'])).toBe('ro');
    expect(initialLang(null, ['fr-FR'])).toBe('en');
    expect(initialLang('xx', [])).toBe('en');
  });
});
