import { describe, expect, it } from 'vitest';
import { serialize, parse, fromJson, toHash, fromHash, hasNotebook, fileName, emptyDoc, DocError, type NotebookDoc } from '../src/doc';

const doc: NotebookDoc = {
  title: 'Divizor de tensiune — lab 2',
  author: 'Ana Pop',
  date: '2026-12-12',
  settings: { sigFigs: 5, notation: 'engineering', complex: 'polar' },
  lines: ['# Ohm', 'R = 4.7 kΩ', 'm = csv', 'plot m.V vs m.I'],
  steps: [false, true, false, false],
  data: [null, null, 'I [mA],V [V]\n0,0\n1,4.7', null],
};

function code(f: () => unknown): string {
  try {
    f();
  } catch (e) {
    if (e instanceof DocError) return e.code;
    throw e;
  }
  return 'no error';
}

async function codeAsync(f: () => Promise<unknown>): Promise<string> {
  try {
    await f();
  } catch (e) {
    if (e instanceof DocError) return e.code;
    throw e;
  }
  return 'no error';
}

describe('notebook files', () => {
  it('round-trips everything through JSON', () => {
    expect(parse(serialize(doc))).toEqual(doc);
  });

  it('writes a readable file with the format name and version', () => {
    const json = JSON.parse(serialize(doc));
    expect(json.format).toBe('tefitzco-calc');
    expect(json.version).toBe(1);
    expect(json.lines[1]).toEqual({ text: 'R = 4.7 kΩ', steps: true });
    expect(json.lines[2].csv).toContain('I [mA]');
    expect(json.lines[0]).toEqual({ text: '# Ohm' });
  });

  it('accepts hand-written files with plain string lines and missing fields', () => {
    const d = fromJson({ format: 'tefitzco-calc', version: 1, lines: ['a = 1', 'a * 2'] });
    expect(d.lines).toEqual(['a = 1', 'a * 2']);
    expect(d.steps).toEqual([false, false]);
    expect(d.settings).toEqual({ sigFigs: 4, notation: 'auto', complex: 'rect' });
    expect(d.title).toBe('');
  });

  it('repairs bad settings, dates and line breaks instead of failing', () => {
    const d = fromJson({ format: 'tefitzco-calc', version: 1, date: 'tomorrow', settings: { sigFigs: 99, notation: 'x', complex: 'cartesian' }, lines: [{ text: 'a\nb' }] });
    expect(d.settings).toEqual({ sigFigs: 4, notation: 'auto', complex: 'rect' });
    expect(d.date).toBe('');
    expect(d.lines).toEqual(['a b']);
  });

  it('gives an empty notebook one empty line', () => {
    expect(fromJson({ format: 'tefitzco-calc', version: 1, lines: [] }).lines).toEqual(['']);
    expect(emptyDoc().lines).toEqual(['']);
  });

  it('refuses files that are not notebooks, with a reason', () => {
    expect(code(() => parse('{oops'))).toBe('notJson');
    expect(code(() => parse('[1,2]'))).toBe('notNotebook');
    expect(code(() => parse('{"format":"other","version":1,"lines":[]}'))).toBe('notNotebook');
    expect(code(() => parse('{"format":"tefitzco-calc","version":2,"lines":[]}'))).toBe('newerVersion');
    expect(code(() => parse('{"format":"tefitzco-calc","version":1}'))).toBe('noLines');
    expect(code(() => parse('{"format":"tefitzco-calc","version":1,"lines":[{"x":1}]}'))).toBe('badLine');
    expect(code(() => fromJson({ format: 'tefitzco-calc', version: 1, lines: Array(5001).fill('') }))).toBe('tooManyLines');
  });

  it('makes a file name from the title', () => {
    expect(fileName(doc)).toBe('divizor-de-tensiune-lab-2.tcalc.json');
    expect(fileName({ ...doc, title: 'Încărcare RC ș ț' }, '.md')).toBe('incarcare-rc-s-t.md');
    expect(fileName({ ...doc, title: '' })).toBe('notebook.tcalc.json');
  });
});

describe('share links', () => {
  it('round-trips a notebook through the URL hash, compressed', async () => {
    const hash = await toHash(doc);
    expect(hash.startsWith('#nb=d.')).toBe(true);
    expect(hash).toMatch(/^#nb=d\.[A-Za-z0-9_-]+$/);
    expect(hasNotebook(hash)).toBe(true);
    expect(await fromHash(hash)).toEqual(doc);
  });

  it('compresses a long notebook well', async () => {
    const lines = Array.from({ length: 200 }, (_, i) => `R_${i} = ${i + 1} kΩ`);
    const big = { ...doc, lines, steps: lines.map(() => false), data: lines.map(() => null) };
    const hash = await toHash(big);
    expect(hash.length).toBeLessThan(JSON.stringify(big).length / 3);
  });

  it('reads uncompressed links too', async () => {
    const json = JSON.stringify({ format: 'tefitzco-calc', version: 1, lines: ['x = 2'] });
    const b64 = btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect((await fromHash(`#nb=j.${b64}`)).lines).toEqual(['x = 2']);
  });

  it('explains damaged links', async () => {
    expect(hasNotebook('#section-2')).toBe(false);
    expect(await codeAsync(() => fromHash('#other'))).toBe('noNotebookInLink');
    const hash = await toHash(doc);
    expect(await codeAsync(() => fromHash(hash.slice(0, hash.length - 20)))).toBe('damagedLink');
    expect(await codeAsync(() => fromHash('#nb=j.bm90IGpzb24'))).toBe('damagedLink');
  });
});
