// A notebook as a document: what is saved to a file, to localStorage and into
// a share link. No DOM code, so it is unit-tested.
//
// File format (JSON):
//   {
//     "format": "tefitzco-calc", "version": 1,
//     "title": "...", "author": "...", "date": "2026-12-12",
//     "settings": { "sigFigs": 4, "notation": "auto", "complex": "rect" },
//     "lines": [ { "text": "R = 4.7 kΩ", "steps": true }, { "text": "m = csv", "csv": "..." } ]
//   }

import { DEFAULT_SETTINGS, type FormatSettings, type Notation, type ComplexForm } from './engine';

export const FORMAT = 'tefitzco-calc';
export const VERSION = 1;

export interface NotebookDoc {
  title: string;
  author: string;
  /** ISO date (yyyy-mm-dd), or '' for none. */
  date: string;
  settings: FormatSettings;
  lines: string[];
  /** Per line: show the substitution step. */
  steps: boolean[];
  /** Per line: CSV text of a "name = csv" line. */
  data: (string | null)[];
}

export type DocErrorCode =
  | 'notNotebook'
  | 'newerVersion'
  | 'noLines'
  | 'tooManyLines'
  | 'badLine'
  | 'notJson'
  | 'noNotebookInLink'
  | 'noDecompression'
  | 'damagedLink';

/** Something wrong with a file or link. The UI turns the code into a sentence in the chosen language. */
export class DocError extends Error {
  constructor(
    public code: DocErrorCode,
    public params: Record<string, number> = {},
  ) {
    super(code);
  }
}

export const MAX_LINES = 5000;

export function emptyDoc(): NotebookDoc {
  return { title: '', author: '', date: '', settings: { ...DEFAULT_SETTINGS }, lines: [''], steps: [false], data: [null] };
}

/** The document as a JSON-ready object (lines with their steps and CSV). */
export function toJson(doc: NotebookDoc): object {
  return {
    format: FORMAT,
    version: VERSION,
    title: doc.title,
    author: doc.author,
    date: doc.date,
    settings: doc.settings,
    lines: doc.lines.map((text, i) => ({
      text,
      ...(doc.steps[i] ? { steps: true } : {}),
      ...(typeof doc.data[i] === 'string' ? { csv: doc.data[i] } : {}),
    })),
  };
}

export function serialize(doc: NotebookDoc): string {
  return JSON.stringify(toJson(doc), null, 2);
}

const NOTATIONS: Notation[] = ['auto', 'engineering', 'scientific'];

function str(v: unknown, max = 500): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

/** Check and read a parsed JSON value. Unknown fields are ignored. */
export function fromJson(value: unknown): NotebookDoc {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new DocError('notNotebook');
  }
  const o = value as Record<string, unknown>;
  if (o.format !== FORMAT) throw new DocError('notNotebook');
  if (typeof o.version !== 'number' || o.version > VERSION) {
    throw new DocError('newerVersion');
  }
  if (!Array.isArray(o.lines)) throw new DocError('noLines');
  if (o.lines.length > MAX_LINES) throw new DocError('tooManyLines', { n: o.lines.length, max: MAX_LINES });
  const lines: string[] = [];
  const steps: boolean[] = [];
  const data: (string | null)[] = [];
  o.lines.forEach((l, i) => {
    // Accept plain strings too (hand-written files).
    const line = typeof l === 'string' ? { text: l } : (l as Record<string, unknown>);
    if (typeof line !== 'object' || line === null || typeof line.text !== 'string') {
      throw new DocError('badLine', { n: i + 1 });
    }
    lines.push(line.text.replace(/[\r\n]+/g, ' '));
    steps.push(line.steps === true);
    data.push(typeof line.csv === 'string' ? line.csv : null);
  });
  if (!lines.length) {
    lines.push('');
    steps.push(false);
    data.push(null);
  }
  const s = (typeof o.settings === 'object' && o.settings !== null ? o.settings : {}) as Record<string, unknown>;
  const sig = typeof s.sigFigs === 'number' && s.sigFigs >= 1 && s.sigFigs <= 15 ? Math.round(s.sigFigs) : DEFAULT_SETTINGS.sigFigs;
  const notation = NOTATIONS.includes(s.notation as Notation) ? (s.notation as Notation) : DEFAULT_SETTINGS.notation;
  const complex: ComplexForm = s.complex === 'polar' ? 'polar' : 'rect';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(str(o.date)) ? str(o.date) : '';
  return { title: str(o.title), author: str(o.author), date, settings: { sigFigs: sig, notation, complex }, lines, steps, data };
}

/** Read the text of a notebook file. */
export function parse(text: string): NotebookDoc {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new DocError('notJson');
  }
  return fromJson(value);
}

/** A file name from the title: "RC circuit lab 2" -> "rc-circuit-lab-2.tcalc.json". */
export function fileName(doc: NotebookDoc, ext = '.tcalc.json'): string {
  const base = doc.title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'notebook'}${ext}`;
}

// ---- share links --------------------------------------------------------------
//
// The notebook goes in the part of the URL after "#", which browsers never
// send to the server. It is JSON, compressed with the browser's built-in
// deflate (CompressionStream) and written in URL-safe base64:
//   #nb=d.<base64url>   deflate-raw compressed
//   #nb=j.<base64url>   not compressed (if the browser lacks CompressionStream)

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** The "#nb=..." part of a share link for this notebook. */
export async function toHash(doc: NotebookDoc): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(toJson(doc)));
  if (typeof CompressionStream === 'undefined') return `#nb=j.${toBase64Url(json)}`;
  return `#nb=d.${toBase64Url(await pipe(json, new CompressionStream('deflate-raw')))}`;
}

/** Is there a notebook in this hash? */
export function hasNotebook(hash: string): boolean {
  return /^#nb=[dj]\./.test(hash);
}

/** Read a notebook from a share link's hash. */
export async function fromHash(hash: string): Promise<NotebookDoc> {
  const m = /^#nb=([dj])\.([A-Za-z0-9_-]+)$/.exec(hash.trim());
  if (!m) throw new DocError('noNotebookInLink');
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(m[2]);
    if (m[1] === 'd') {
      if (typeof DecompressionStream === 'undefined') throw new DocError('noDecompression');
      bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    }
  } catch (e) {
    if (e instanceof DocError) throw e;
    throw new DocError('damagedLink');
  }
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new DocError('damagedLink');
  }
  return fromJson(value);
}
