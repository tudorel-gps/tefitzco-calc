// Reading CSV text (pasted or from a file) into a table of columns.
//
// The first row is a header if any of its cells is not a number. A header
// may carry the column's unit: "I [mA]", "I (mA)" or "I / mA". A cell may
// also carry its own unit ("4.7 kΩ"). Columns become vectors that a line
// can use as `name.column`, e.g. `meas.I`.
//
// Separators: comma, semicolon or tab, whichever the first line uses most.
// With semicolons or tabs, a decimal comma is accepted ("1,5" = 1.5).

import { math, type Scalar, normalizeUnitText, dimsOf, sameDims, describeKind } from './units';

export interface DataColumn {
  /** Name used in formulas: meas.V_out */
  name: string;
  /** Header as written in the file. */
  header: string;
  /** math.js unit text from the header, '' if none. */
  unit: string;
  values: Scalar[];
}

export interface DataTable {
  columns: DataColumn[];
  rows: number;
}

/** An error in the CSV text, meant to be shown as-is. */
export class CsvError extends Error {}

export const MAX_ROWS = 1000;
export const MAX_COLUMNS = 50;

function splitRow(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"' && !cur.trim()) {
      quoted = true;
      cur = '';
    } else if (ch === sep) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function detectSeparator(firstLine: string): string {
  const counts = [',', ';', '\t'].map((s) => ({ s, n: splitRow(firstLine, s).length - 1 }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].s : ',';
}

const NUMBER = /^[+\-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;

function parseUnit(text: string): string | undefined {
  const unitText = normalizeUnitText(text.trim()).replace(/\s+/g, '');
  if (!unitText) return '';
  try {
    math.unit(unitText);
    return unitText;
  } catch {
    return undefined;
  }
}

/** A cell as a number or quantity; undefined if it isn't one. */
function parseCell(raw: string, decimalComma: boolean): Scalar | undefined {
  let text = raw.trim().replace(/−/g, '-');
  if (decimalComma) text = text.replace(/^([+-]?\d+),(\d+)/, '$1.$2');
  const m = NUMBER.exec(text);
  if (!m) return undefined;
  const n = Number(m[0]);
  if (!Number.isFinite(n)) return undefined;
  const rest = text.slice(m[0].length).trim();
  if (!rest) return n;
  const unit = parseUnit(rest);
  if (!unit) return undefined;
  return math.unit(n, unit);
}

/** "I [mA]" -> { label: "I", unit: "mA" }. */
function splitHeader(header: string): { label: string; unitText?: string } {
  const m = /^(.*?)\s*(?:\[([^\]]*)\]|\(([^)]*)\))\s*$/.exec(header) ?? /^(.*?)\s+\/\s*(\S.*)$/.exec(header);
  if (!m) return { label: header };
  return { label: m[1], unitText: m[2] ?? m[3] };
}

/** Turn a header label into a name usable after the dot: "Voltage out" -> Voltage_out. */
function columnName(label: string, index: number): string {
  let name = label
    .trim()
    .replace(/µ/g, 'μ')
    .replace(/[^A-Za-z0-9_Ͱ-Ͽ]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!name) name = `col${index + 1}`;
  if (/^[0-9]/.test(name)) name = `c${name}`;
  return name;
}

/** Parse CSV text into columns. Throws CsvError with a plain-language message. */
export function parseCsv(text: string): DataTable {
  const lines = text.replace(/^﻿/, '').split(/\r\n|\n|\r/).filter((l) => l.trim() !== '');
  if (!lines.length) throw new CsvError('There is no data yet. Paste CSV text or open a .csv file.');
  const sep = detectSeparator(lines[0]);
  const decimalComma = sep !== ',';
  const table = lines.map((l) => splitRow(l, sep));
  const width = table[0].length;
  if (width > MAX_COLUMNS) throw new CsvError(`The data has ${width} columns; the limit is ${MAX_COLUMNS}.`);

  const hasHeader = table[0].some((c) => c !== '' && parseCell(c, decimalComma) === undefined);
  const headers = hasHeader ? table[0] : table[0].map((_, i) => `col${i + 1}`);
  const body = hasHeader ? table.slice(1) : table;
  if (!body.length) throw new CsvError('There is a header row but no data rows under it.');
  if (body.length > MAX_ROWS) throw new CsvError(`The data has ${body.length} rows; the limit is ${MAX_ROWS}.`);
  const firstRow = hasHeader ? 2 : 1;

  const used = new Set<string>();
  const columns: DataColumn[] = headers.map((header, k) => {
    const { label, unitText } = splitHeader(header);
    let unit = '';
    if (unitText !== undefined) {
      const parsed = parseUnit(unitText);
      if (parsed === undefined) throw new CsvError(`The unit "${unitText}" in the header of column ${k + 1} is not a unit I know.`);
      unit = parsed;
    }
    let name = columnName(label, k);
    while (used.has(name)) name += '_';
    used.add(name);
    return { name, header, unit, values: [] };
  });

  body.forEach((row, r) => {
    if (row.length !== width) {
      throw new CsvError(`Row ${r + firstRow} has ${row.length} values but the first row has ${width}.`);
    }
    row.forEach((cell, k) => {
      const col = columns[k];
      const where = `row ${r + firstRow}, column ${col.name}`;
      if (cell === '') throw new CsvError(`The cell in ${where} is empty.`);
      const v = parseCell(cell, decimalComma);
      if (v === undefined) throw new CsvError(`"${cell}" in ${where} is not a number.`);
      if (typeof v === 'number') col.values.push(col.unit ? math.unit(v, col.unit) : v);
      else if (col.unit) throw new CsvError(`The cell in ${where} has its own unit, but the header already gives one.`);
      else col.values.push(v);
    });
  });
  for (const col of columns) {
    const odd = col.values.find((v) => !sameDims(dimsOf(v), dimsOf(col.values[0])));
    if (odd !== undefined) {
      throw new CsvError(`Column ${col.name} mixes ${describeKind(col.values[0])} and ${describeKind(odd)}.`);
    }
  }
  return { columns, rows: body.length };
}
