import { describe, expect, it } from 'vitest';
import { WORDS, fill } from '../src/i18n';

const HTML_KEYS = 'author authorPlaceholder close date examples file footerLicense footerMadeBy footerPrivacy footerSource footerThirdParty help importCsv markdown new notation notationAuto notationEng notationSci notebook open print reportMadeWith save settings share shareCopy shareText shareTitle shortcuts shortcutsMac sigFigs skip tagline theme themeAuto themeDark themeLight title titlePlaceholder'.split(' ');

describe('UI words', () => {
  it('has every key index.html asks for, as text', () => {
    for (const k of HTML_KEYS) {
      expect(typeof (WORDS as Record<string, unknown>)[k], k).toBe('string');
    }
  });
  it('fills placeholders and leaves unknown ones alone', () => {
    expect(fill('Line {n} of {max}', { n: 3, max: 10 })).toBe('Line 3 of 10');
    expect(fill('{x} stays', {})).toBe('{x} stays');
  });
});
