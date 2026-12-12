import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import readme from '../README.md?raw';
import { REPO_URL } from '../src/site';

describe('repository link', () => {
  it('index.html fallback link and README match REPO_URL', () => {
    expect(/id="github-link" href="([^"]+)"/.exec(html)?.[1]).toBe(REPO_URL);
    expect(readme).toContain(REPO_URL);
  });
});
