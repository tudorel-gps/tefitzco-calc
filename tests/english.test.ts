import { describe, expect, it } from 'vitest';
import page from '../index.html?raw';
import manifest from '../public/manifest.webmanifest?raw';

const sources = import.meta.glob<string>('../src/**/*.ts', { query: '?raw', import: 'default', eager: true });
const files: [string, string][] = [
  ['index.html', page],
  ['manifest.webmanifest', manifest],
  ...Object.entries(sources),
];

describe('the tool is in English only', () => {
  it.each(files)('%s has no Romanian text and no language choice', (_name, text) => {
    // Letters only Romanian needs, and a few common words written without them.
    expect(text).not.toMatch(/[ăîșțşţ]/i);
    expect(text).not.toMatch(/\b(pentru|curent|tensiune|filtru|grafice)\b/i);
    expect(text).not.toMatch(/romanian/i);
    expect(text).not.toMatch(/'ro'|"ro"|ro-RO|#ro\b|id="lang"|such as language/);
  });
});
