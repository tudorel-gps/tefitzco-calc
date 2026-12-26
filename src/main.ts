import 'katex/dist/katex.min.css';
import './style.css';
import katex from 'katex';
import { evaluateNotebook, DEFAULT_SETTINGS, type Notation, type LineResult } from './engine';
import { LIGHT, DARK, plotSvg, type PlotTheme } from './plotsvg';
import { createPlotView, type PlotView } from './plotview';
import { EXAMPLES, exampleDoc, exampleTitle, type Lang } from './examples';
import { WORDS, fill, initialLang, type Words } from './i18n';
import { DocError, emptyDoc, fileName, fromHash, fromJson, hasNotebook, parse, serialize, toHash, toJson, type NotebookDoc } from './doc';
import { toMarkdown } from './markdown';
import { REPO_URL } from './site';
import { initFeedback } from './feedback';
import { searchLibrary, entryLines, entryText, LIBRARY, type LibraryEntry } from './library';
import { complete, applyCompletion, completionKeyAction, type CompletionResult } from './complete';
import { History, type Snapshot } from './history';

// ---- preferences and the saved notebook -------------------------------------------

const DOC_KEY = 'tefitzco-calc:v1';
const PREFS_KEY = 'tefitzco-calc:prefs';

type ThemePref = 'auto' | 'light' | 'dark';
interface Prefs {
  lang: Lang;
  theme: ThemePref;
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked (private mode, settings): work without it
  }
}

let saveWarned = false;
function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    if (!saveWarned) {
      saveWarned = true;
      toast(words().saveFailed);
    }
  }
}

function loadPrefs(): Prefs {
  let saved: Partial<Prefs> = {};
  try {
    saved = JSON.parse(readStorage(PREFS_KEY) ?? '{}') as Partial<Prefs>;
  } catch {
    // ignore
  }
  const theme: ThemePref = saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : 'auto';
  return { lang: initialLang(saved.lang ?? null, navigator.languages ?? [navigator.language]), theme };
}

/** The notebook kept in this browser, in the file format (or the older Stage 1–3 shape). */
function loadDoc(lang: Lang): NotebookDoc {
  const raw = readStorage(DOC_KEY);
  if (raw) {
    try {
      const v = JSON.parse(raw) as Record<string, unknown>;
      if (v.format) return fromJson(v);
      if (Array.isArray(v.lines)) {
        // Saved before notebooks had a file format.
        const lines = (v.lines as unknown[]).map(String);
        const d = fromJson({ format: 'tefitzco-calc', version: 1, settings: v.settings, lines });
        d.steps = d.lines.map((_, i) => !!(v.steps as unknown[] | undefined)?.[i]);
        d.data = d.lines.map((_, i) => {
          const c = (v.data as unknown[] | undefined)?.[i];
          return typeof c === 'string' ? c : null;
        });
        return d;
      }
    } catch {
      // unreadable: start with the example
    }
  }
  return exampleDoc('tour', lang);
}

const prefs = loadPrefs();
let doc: NotebookDoc = loadDoc(prefs.lang);

function words(): Words {
  return WORDS[prefs.lang];
}

function save(): void {
  writeStorage(DOC_KEY, JSON.stringify(toJson(doc)));
}

function savePrefs(): void {
  writeStorage(PREFS_KEY, JSON.stringify(prefs));
}

// ---- elements -----------------------------------------------------------------------

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const notebookEl = $('notebook');
const sigfigsEl = $<HTMLSelectElement>('sigfigs');
const notationEl = $<HTMLSelectElement>('notation');
const complexEl = $<HTMLSelectElement>('complex-form');
const themeEl = $<HTMLSelectElement>('theme');
const langEl = $<HTMLSelectElement>('lang');
const examplesEl = $<HTMLSelectElement>('examples');
const titleEl = $<HTMLInputElement>('doc-title');
const authorEl = $<HTMLInputElement>('doc-author');
const dateEl = $<HTMLInputElement>('doc-date');
const toastEl = $('toast');
const announceEl = $('announce');
const shareDialog = $<HTMLDialogElement>('share-dialog');
const shortcutsDialog = $<HTMLDialogElement>('shortcuts-dialog');
const libraryDialog = $<HTMLDialogElement>('library-dialog');
const librarySearch = $<HTMLInputElement>('library-search');
const libraryList = $('library-list');
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

// ---- small helpers ------------------------------------------------------------------

/** Let the person save a file made in the page (nothing is uploaded anywhere). */
function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = el('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Read a text file the person picked. */
function pickTextFile(accept: string, onText: (text: string, fileName: string) => void): void {
  const input = el('input');
  input.type = 'file';
  input.accept = accept;
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void file.text().then((t) => onText(t, file.name));
  });
  input.click();
}

let toastTimer = 0;
/** A short message at the bottom of the screen, optionally with one action button. */
function toast(message: string, action?: { label: string; run: () => void }): void {
  toastEl.replaceChildren(el('span', '', message));
  if (action) {
    const b = el('button', 'small-btn', action.label);
    b.type = 'button';
    b.addEventListener('click', () => {
      toastEl.hidden = true;
      action.run();
    });
    toastEl.append(b);
  }
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), action ? 10000 : 4000);
}

function docErrorText(e: unknown): string {
  if (e instanceof DocError) return fill(words().doc[e.code], e.params);
  return words().doc.notNotebook;
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(prefs.lang === 'ro' ? 'ro-RO' : 'en-GB', { dateStyle: 'long' }).format(d);
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

// ---- theme ---------------------------------------------------------------------------

let printing = false;

function isDark(): boolean {
  return prefs.theme === 'dark' || (prefs.theme === 'auto' && darkQuery.matches);
}

function plotTheme(): PlotTheme {
  return printing || !isDark() ? LIGHT : DARK;
}

function applyTheme(): void {
  const root = document.documentElement;
  if (prefs.theme === 'auto') delete root.dataset.theme;
  else root.dataset.theme = prefs.theme;
  themeEl.value = prefs.theme;
  redrawPlots();
}

// ---- rows ----------------------------------------------------------------------------

interface Row {
  el: HTMLElement;
  num: HTMLElement;
  input: HTMLInputElement;
  math: HTMLElement;
  comment: HTMLElement;
  table: HTMLElement;
  stepsBtn: HTMLButtonElement;
  error: HTMLElement;
  dataBox: HTMLDetailsElement;
  dataSummary: HTMLElement;
  dataText: HTMLTextAreaElement;
  dataOpen: HTMLButtonElement;
  dataHelp: HTMLElement;
  plot: PlotView;
  shownTex: string;
  shownTable: string;
}

const rows: Row[] = [];
let lastResults: LineResult[] = [];
let rowIds = 0;

function makeRow(): Row {
  const id = ++rowIds;
  const rowEl = el('div', 'line');
  const num = el('span', 'num');
  num.setAttribute('aria-hidden', 'true');
  const input = el('input', 'src');
  input.type = 'text';
  input.spellcheck = false;
  input.autocomplete = 'off';
  const out = el('div', 'out');
  const math = el('div', 'math');
  const comment = el('div', 'comment');
  const table = el('div', 'table-wrap');
  out.append(math, comment, table);
  const stepsBtn = el('button', 'steps');
  stepsBtn.type = 'button';
  const error = el('div', 'error');
  error.id = `err-${id}`;
  input.setAttribute('aria-describedby', error.id);

  const dataBox = el('details', 'data-box');
  const dataSummary = el('summary');
  const dataText = el('textarea', 'data-text');
  dataText.spellcheck = false;
  dataText.rows = 6;
  const dataOpen = el('button', 'small-btn');
  dataOpen.type = 'button';
  const dataHelp = el('span', 'data-help');
  const dataBar = el('div', 'data-bar');
  dataBar.append(dataOpen, dataHelp);
  dataBox.append(dataSummary, dataText, dataBar);

  const row = { el: rowEl, num, input, math, comment, table, stepsBtn, error, dataBox, dataSummary, dataText, dataOpen, dataHelp, shownTex: '', shownTable: '' } as Omit<Row, 'plot'> as Row;
  row.plot = createPlotView({
    settings: () => doc.settings,
    theme: plotTheme,
    words,
    lineNumber: () => rows.indexOf(row) + 1,
    printSize: () => (printing ? { width: 680, height: 330 } : undefined),
    download,
  });
  rowEl.append(num, input, out, stepsBtn, error, dataBox, row.plot.box);

  input.setAttribute('aria-autocomplete', 'list');
  input.addEventListener('input', () => {
    const i = rows.indexOf(row);
    remember(`line:${i}`);
    doc.lines[i] = input.value;
    recalc();
    updateCompletion(row);
  });
  input.addEventListener('keydown', (e) => {
    if (!completionKey(e, row)) onKey(e, row);
  });
  input.addEventListener('blur', () => hideCompletion());
  stepsBtn.addEventListener('click', () => toggleSteps(rows.indexOf(row)));
  dataText.addEventListener('input', () => {
    remember(`data:${rows.indexOf(row)}`);
    doc.data[rows.indexOf(row)] = dataText.value;
    recalc();
  });
  dataOpen.addEventListener('click', () =>
    pickTextFile('.csv,.tsv,.txt,text/csv,text/plain', (text, name) => {
      if (/\.raw$/i.test(name)) {
        toast(words().rawToPlot);
        return;
      }
      remember();
      doc.data[rows.indexOf(row)] = text;
      dataText.value = text;
      recalc();
    }),
  );
  labelRow(row);
  return row;
}

/** Texts and labels of a row that depend on the language or the line number. */
function labelRow(row: Row): void {
  const w = words();
  const n = rows.indexOf(row) + 1;
  row.input.setAttribute('aria-label', fill(w.lineLabel, { n }));
  row.stepsBtn.textContent = w.steps;
  row.stepsBtn.title = w.stepsTitle;
  row.dataText.placeholder = w.csvPlaceholder;
  row.dataText.setAttribute('aria-label', fill(w.csvFor, { n }));
  row.dataOpen.textContent = w.csvOpen;
  row.dataHelp.textContent = w.csvHelp;
  row.plot.relabel();
}

/** Make the DOM rows match the notebook lines (inputs are reused to keep focus). */
function syncRows(): void {
  while (rows.length < doc.lines.length) {
    const r = makeRow();
    rows.push(r);
    notebookEl.append(r.el);
  }
  while (rows.length > doc.lines.length) rows.pop()!.el.remove();
  rows.forEach((r, i) => {
    if (r.input.value !== doc.lines[i]) r.input.value = doc.lines[i];
    const csv = doc.data[i] ?? '';
    if (r.dataText.value !== csv) r.dataText.value = csv;
    r.num.textContent = String(i + 1);
    labelRow(r);
  });
}

function renderTex(target: HTMLElement, tex: string): void {
  // \displaystyle: full-size fractions, as on paper.
  katex.render(`\\displaystyle ${tex}`, target, { throwOnError: false, output: 'htmlAndMathml' });
}

function show(row: Row, res: LineResult, steps: boolean, csv: string): void {
  const w = words();
  row.el.dataset.kind = res.kind;
  row.el.classList.toggle('has-error', !!res.error);
  row.input.setAttribute('aria-invalid', String(!!res.error));
  const tex = (steps && res.texSteps) || res.tex || '';
  // A note's text also goes in the output cell: hidden on screen, it is what a printout shows.
  const textOnly = res.kind === 'note' || res.kind === 'heading';
  const key = textOnly ? `${res.kind}:${res.level ?? ''}:${res.note ?? ''}` : tex;
  if (key !== row.shownTex) {
    if (textOnly) row.math.textContent = res.note ?? '';
    else if (tex) renderTex(row.math, tex);
    else row.math.textContent = '';
    row.shownTex = key;
  }
  // Hovering shows the result as plain text (KaTeX's MathML covers screen readers).
  row.math.title = res.display ?? '';
  row.el.dataset.level = res.level ? String(res.level) : '';
  row.comment.textContent = res.comment ?? '';
  row.comment.hidden = !res.comment;

  const tableKey = res.table ? JSON.stringify([res.table, prefs.lang]) : '';
  if (tableKey !== row.shownTable) {
    row.table.replaceChildren();
    if (res.table) {
      const t = el('table');
      const head = t.createTHead().insertRow();
      for (const h of res.table.headers) {
        const th = el('th');
        th.scope = 'col';
        renderTex(th, h);
        head.append(th);
      }
      const body = t.createTBody();
      for (const r of res.table.rows) {
        const tr = body.insertRow();
        if (r.length === 1 && r[0] === '⋮' && res.table.headers.length > 1) {
          const td = tr.insertCell();
          td.colSpan = res.table.headers.length;
          td.textContent = `⋮  ${fill(w.moreRows, { n: res.table.hidden ?? 0 })}`;
          td.className = 'more';
        } else for (const c of r) tr.insertCell().textContent = c;
      }
      row.table.append(t);
    }
    row.shownTable = tableKey;
  }

  const isData = res.kind === 'data';
  row.dataBox.hidden = !isData;
  if (isData) {
    const n = /^(\d+) row/.exec(res.display ?? '')?.[1];
    row.dataSummary.textContent = fill(w.csvSummary, { rows: n ? fill(w.csvRows, { n }) : w.csvNoData });
    if (!csv.trim()) row.dataBox.open = true;
  }

  row.plot.show(res.plot);

  row.stepsBtn.hidden = !res.texSteps;
  row.stepsBtn.setAttribute('aria-pressed', String(steps && !!res.texSteps));
  row.error.textContent = res.error ?? '';
}

let lastAnnounced = '';
function recalc(): void {
  lastResults = evaluateNotebook(doc.lines, doc.settings, doc.data, prefs.lang);
  lastResults.forEach((res, i) => show(rows[i], res, doc.steps[i], doc.data[i] ?? ''));
  renderContents();
  // Tell screen readers about an error on the line being edited, once.
  const focused = rows.findIndex((r) => r.input === document.activeElement);
  const msg = focused >= 0 ? (lastResults[focused].error ?? '') : '';
  if (msg !== lastAnnounced) {
    announceEl.textContent = msg;
    lastAnnounced = msg;
  }
  save();
}

function redrawPlots(): void {
  rows.forEach((r) => r.plot.redraw());
}

// ---- the notebook as a whole -------------------------------------------------------------

function renderDocHead(): void {
  titleEl.value = doc.title;
  authorEl.value = doc.author;
  dateEl.value = doc.date;
  sigfigsEl.value = String(doc.settings.sigFigs);
  if (!sigfigsEl.value) {
    sigfigsEl.append(new Option(String(doc.settings.sigFigs)));
    sigfigsEl.value = String(doc.settings.sigFigs);
  }
  notationEl.value = doc.settings.notation;
  complexEl.value = doc.settings.complex ?? 'rect';
  document.title = doc.title ? `${doc.title} · Tefitzco Calc` : 'Tefitzco Calc';
}

function cloneDoc(d: NotebookDoc): NotebookDoc {
  return fromJson(JSON.parse(JSON.stringify(toJson(d))));
}

/** Replace the whole notebook, with a way back. */
function replaceDoc(next: NotebookDoc, message: string): void {
  remember();
  const previous = cloneDoc(doc);
  doc = next;
  renderDocHead();
  syncRows();
  recalc();
  toast(message, {
    label: words().undo,
    run: () => {
      doc = previous;
      renderDocHead();
      syncRows();
      recalc();
    },
  });
}

function saveFile(): void {
  download(new Blob([serialize(doc)], { type: 'application/json' }), fileName(doc));
}

function openFile(): void {
  pickTextFile('.json,application/json', (text, name) => {
    if (/\.raw$/i.test(name)) {
      toast(words().rawToPlot);
      return;
    }
    try {
      replaceDoc(parse(text), fill(words().openedFile, { name }));
    } catch (e) {
      toast(docErrorText(e));
    }
  });
}

async function share(): Promise<void> {
  const w = words();
  try {
    const url = `${location.origin}${location.pathname}${await toHash(doc)}`;
    const urlEl = $<HTMLTextAreaElement>('share-url');
    urlEl.value = url;
    const long = $('share-long');
    long.hidden = url.length <= 2000;
    long.textContent = fill(w.shareLong, { n: url.length });
    shareDialog.showModal();
    urlEl.select();
  } catch {
    toast(w.shareFailed);
  }
}

async function copyShareLink(): Promise<void> {
  const urlEl = $<HTMLTextAreaElement>('share-url');
  try {
    await navigator.clipboard.writeText(urlEl.value);
  } catch {
    urlEl.select();
    document.execCommand('copy');
  }
  toast(words().shareCopied);
}

async function openFromHash(): Promise<void> {
  if (!hasNotebook(location.hash)) return;
  try {
    const shared = await fromHash(location.hash);
    replaceDoc(shared, words().openedLink);
  } catch (e) {
    toast(docErrorText(e));
  }
  // The notebook now lives in this browser; a reload should not open the link again.
  history.replaceState(null, '', location.pathname + location.search);
}

function exportMarkdown(): void {
  const w = words();
  const text = toMarkdown(doc, lastResults, {
    plotSvg: (p) => plotSvg(p, { width: 720, height: 420, theme: LIGHT, id: 'plot' }),
    words: { error: w.error, line: w.line, plotOf: w.plotOf },
    formatDate,
  });
  download(new Blob([text], { type: 'text/markdown' }), fileName(doc, '.md'));
}

/** Running page headers and page numbers (browsers that support @page margin boxes). */
function pageHeaderCss(): string {
  const q = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`;
  const w = words();
  const right = [doc.author, doc.date ? formatDate(doc.date) : ''].filter(Boolean).join(' · ');
  return `@page { margin: 18mm 16mm 16mm;
    @top-left { content: ${q(doc.title || 'Tefitzco Calc')}; font: 9pt sans-serif; color: #555; }
    @top-right { content: ${q(right)}; font: 9pt sans-serif; color: #555; }
    @bottom-right { content: ${q(w.page)} " " counter(page) " / " counter(pages); font: 9pt sans-serif; color: #555; } }`;
}

function preparePrint(): void {
  printing = true;
  $('page-style').textContent = pageHeaderCss();
  $('print-title').textContent = doc.title;
  $('print-byline').textContent = [doc.author, doc.date ? formatDate(doc.date) : ''].filter(Boolean).join(' · ');
  document.body.classList.toggle('print-untitled', !doc.title);
  redrawPlots();
}

function importCsv(): void {
  pickTextFile('.csv,.tsv,.txt,text/csv,text/plain', (text, file) => {
    if (/\.raw$/i.test(file)) {
      toast(words().rawToPlot);
      return;
    }
    const taken = new Set(doc.lines.map((l) => /^\s*([^\s=]+)\s*=/.exec(l)?.[1]));
    // "Cooling run 2.csv" -> coolingRun2 (an underscore would show as a subscript).
    const parts = file.replace(/\.[^.]*$/, '').split(/[^A-Za-z0-9]+/).filter(Boolean);
    const camel = parts.map((p, k) => (k ? p[0].toUpperCase() + p.slice(1) : p[0].toLowerCase() + p.slice(1))).join('');
    const stem = camel.replace(/^[^A-Za-z]+/, '') || 'data';
    let name = stem.slice(0, 20);
    for (let k = 2; taken.has(name); k++) name = `${stem.slice(0, 18)}${k}`;
    const focused = rows.findIndex((r) => r.el.contains(document.activeElement));
    const at = focused >= 0 ? focused + 1 : doc.lines.length;
    const lines = [`${name} = csv`];
    const result = evaluateNotebook([lines[0]], doc.settings, [text], prefs.lang)[0];
    const cols = result.display?.match(/columns (.*)$/)?.[1].split(', ') ?? [];
    if (!result.error && cols.length >= 2) lines.push(`plot ${cols[1]} vs ${cols[0]}`);
    remember();
    insertLines(at, lines, [text]);
    syncRows();
    recalc();
    focusRow(at);
    toast(fill(words().csvImported, { name }));
  });
}

// ---- editing -------------------------------------------------------------------------------

function focusRow(i: number, caret?: number): void {
  const r = rows[Math.max(0, Math.min(rows.length - 1, i))];
  r.input.focus();
  const pos = caret ?? r.input.value.length;
  r.input.setSelectionRange(pos, pos);
}

/** Insert lines (with their data) before index `at`. */
function insertLines(at: number, lines: string[], data: (string | null)[] = [], steps: boolean[] = []): void {
  doc.lines.splice(at, 0, ...lines);
  doc.steps.splice(at, 0, ...lines.map((_, k) => steps[k] ?? false));
  doc.data.splice(at, 0, ...lines.map((_, k) => data[k] ?? null));
}

function removeLine(i: number): void {
  doc.lines.splice(i, 1);
  doc.steps.splice(i, 1);
  doc.data.splice(i, 1);
  if (!doc.lines.length) insertLines(0, ['']);
}

function moveLine(i: number, to: number): void {
  for (const arr of [doc.lines, doc.steps, doc.data] as unknown[][]) {
    const [item] = arr.splice(i, 1);
    arr.splice(to, 0, item);
  }
}

function toggleSteps(i: number): void {
  remember();
  doc.steps[i] = !doc.steps[i];
  recalc();
}

function onKey(e: KeyboardEvent, row: Row): void {
  const i = rows.indexOf(row);
  const input = row.input;
  const mod = isMac ? e.metaKey : e.ctrlKey;
  const caret = input.selectionStart ?? 0;
  if (mod && !e.altKey && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) {
    // The notebook's own undo: it also covers new, deleted and moved lines.
    e.preventDefault();
    if (e.key.toLowerCase() === 'y' || e.shiftKey) redo();
    else undo();
    return;
  }
  if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    const to = e.key === 'ArrowUp' ? i - 1 : i + 1;
    if (to < 0 || to >= doc.lines.length) return;
    remember();
    moveLine(i, to);
    syncRows();
    recalc();
    focusRow(to, caret);
  } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    remember();
    insertLines(i + 1, [doc.lines[i]], [doc.data[i]], [doc.steps[i]]);
    syncRows();
    recalc();
    focusRow(i + 1, caret);
  } else if (mod && e.shiftKey && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    remember();
    removeLine(i);
    syncRows();
    recalc();
    focusRow(Math.min(i, doc.lines.length - 1), 0);
  } else if (mod && e.key === '.') {
    e.preventDefault();
    toggleSteps(i);
  } else if (e.key === 'Enter' && !mod && !e.altKey) {
    e.preventDefault();
    const at = input.selectionStart ?? input.value.length;
    remember();
    if (at === 0 && input.value) {
      // At the start of a line: open an empty line above, keep this one as it is.
      insertLines(i, ['']);
      syncRows();
      recalc();
      focusRow(i + 1, 0);
      return;
    }
    doc.lines[i] = input.value.slice(0, at);
    insertLines(i + 1, [input.value.slice(at)]);
    syncRows();
    recalc();
    focusRow(i + 1, 0);
  } else if (e.key === 'Backspace' && input.selectionStart === 0 && input.selectionEnd === 0 && i > 0) {
    e.preventDefault();
    remember();
    const prevLen = doc.lines[i - 1].length;
    doc.lines.splice(i - 1, 2, doc.lines[i - 1] + doc.lines[i]);
    const data = doc.data[i - 1] ?? doc.data[i];
    doc.steps.splice(i, 1);
    doc.data.splice(i - 1, 2, data);
    syncRows();
    recalc();
    focusRow(i - 1, prevLen);
  } else if (e.key === 'ArrowUp' && !e.altKey && i > 0) {
    e.preventDefault();
    focusRow(i - 1, Math.min(caret, doc.lines[i - 1].length));
  } else if (e.key === 'ArrowDown' && !e.altKey && i < rows.length - 1) {
    e.preventDefault();
    focusRow(i + 1, Math.min(caret, doc.lines[i + 1].length));
  }
}

// ---- undo and redo ---------------------------------------------------------------------------

const undoHistory = new History();

function snapshot(): Snapshot {
  return { lines: [...doc.lines], steps: [...doc.steps], data: [...doc.data] };
}

/** Call before changing the notebook's lines; `key` groups typing on one line. */
function remember(key?: string): void {
  undoHistory.record(snapshot(), key);
}

function restore(s: Snapshot): void {
  const focused = rows.findIndex((r) => r.el.contains(document.activeElement));
  doc.lines = s.lines;
  doc.steps = s.steps;
  doc.data = s.data;
  syncRows();
  recalc();
  if (focused >= 0) focusRow(Math.min(focused, doc.lines.length - 1));
}

function undo(): void {
  const s = undoHistory.undo(snapshot());
  if (s) restore(s);
  else toast(words().nothingToUndo);
}

function redo(): void {
  const s = undoHistory.redo(snapshot());
  if (s) restore(s);
  else toast(words().nothingToRedo);
}

// ---- autocomplete ------------------------------------------------------------------------------

const acEl = el('ul', 'autocomplete');
acEl.id = 'autocomplete';
acEl.setAttribute('role', 'listbox');
acEl.hidden = true;
document.body.append(acEl);
let ac: { row: Row; result: CompletionResult; active: number } | undefined;

/** Names defined on the lines above line i (variables, and functions separately). */
function namesAbove(i: number): { variables: string[]; functions: string[] } {
  const variables: string[] = [];
  const functions: string[] = [];
  lastResults.slice(0, i).forEach((r) => {
    if (!r.name || r.error) return;
    if (r.kind === 'function') functions.push(r.name);
    else variables.push(...r.name.split(', '));
  });
  return { variables: [...new Set(variables)], functions: [...new Set(functions)] };
}

function hideCompletion(): void {
  ac = undefined;
  acEl.hidden = true;
  rows.forEach((r) => {
    r.input.removeAttribute('aria-activedescendant');
    r.input.removeAttribute('aria-controls');
    r.input.setAttribute('aria-expanded', 'false');
  });
}

function updateCompletion(row: Row): void {
  const i = rows.indexOf(row);
  const caret = row.input.selectionStart ?? row.input.value.length;
  if (row.input.selectionEnd !== caret) return hideCompletion();
  const result = complete(row.input.value, caret, namesAbove(i));
  if (!result) return hideCompletion();
  ac = { row, result, active: -1 }; // nothing chosen until the arrow keys move into the list
  renderCompletion();
}

function renderCompletion(): void {
  if (!ac) return;
  const w = words();
  const { row, result, active } = ac;
  acEl.replaceChildren();
  result.items.forEach((item, k) => {
    const li = el('li');
    li.id = `ac-${k}`;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(k === active));
    li.append(el('span', 'ac-label', item.label));
    if (item.detail && item.kind === 'function') li.append(el('span', 'ac-detail', item.detail));
    li.append(el('span', 'ac-kind', w.kinds[item.kind]));
    // mousedown, not click: the line keeps the focus.
    li.addEventListener('mousedown', (e) => {
      e.preventDefault();
      acceptCompletion(k);
    });
    acEl.append(li);
  });
  const box = row.input.getBoundingClientRect();
  acEl.style.left = `${Math.round(box.left + window.scrollX)}px`;
  acEl.style.top = `${Math.round(box.bottom + window.scrollY + 2)}px`;
  acEl.hidden = false;
  row.input.setAttribute('aria-controls', acEl.id);
  row.input.setAttribute('aria-expanded', 'true');
  if (active >= 0) row.input.setAttribute('aria-activedescendant', `ac-${active}`);
  else row.input.removeAttribute('aria-activedescendant');
}

function acceptCompletion(k: number): void {
  if (!ac) return;
  const { row, result } = ac;
  const i = rows.indexOf(row);
  const next = applyCompletion(row.input.value, result, result.items[k]);
  remember();
  doc.lines[i] = next.text;
  row.input.value = next.text;
  row.input.setSelectionRange(next.caret, next.caret);
  hideCompletion();
  recalc();
}

/** Keys while the list is open. Returns true when the key was used. */
function completionKey(e: KeyboardEvent, row: Row): boolean {
  if (!ac || ac.row !== row) return false;
  const action = completionKeyAction(e.key, ac.active, ac.result.items.length, e.altKey || e.ctrlKey || e.metaKey || e.shiftKey);
  switch (action.kind) {
    case 'move':
      e.preventDefault();
      ac.active = action.active;
      renderCompletion();
      return true;
    case 'accept':
      e.preventDefault();
      acceptCompletion(action.index);
      return true;
    case 'close':
      hideCompletion();
      // Esc only closes the list; Enter then makes the new line as usual.
      if (e.key === 'Escape') {
        e.preventDefault();
        return true;
      }
      return false;
    default:
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') hideCompletion();
      return false;
  }
}

window.addEventListener('resize', hideCompletion);
document.addEventListener('scroll', () => ac && renderCompletion(), { passive: true });

// ---- headings and the table of contents ------------------------------------------------------

const contentsEl = $('contents');
const contentsList = $('contents-list');
let contentsKey = '';

function renderContents(): void {
  const items = lastResults.map((r, i) => ({ r, i })).filter(({ r }) => r.kind === 'heading' && r.note);
  const key = JSON.stringify([items.map(({ r, i }) => [i, r.level, r.note]), prefs.lang]);
  if (key === contentsKey) return;
  contentsKey = key;
  contentsEl.hidden = !items.length;
  contentsList.replaceChildren();
  for (const { r, i } of items) {
    const li = el('li');
    li.className = `toc-${r.level ?? 1}`;
    const b = el('button', 'toc-link', r.note);
    b.type = 'button';
    b.addEventListener('click', () => {
      rows[i].el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      focusRow(i);
    });
    li.append(b);
    contentsList.append(li);
  }
}

// ---- formula library -----------------------------------------------------------------------

/** The line last edited: library entries go in after it. */
let lastFocusedRow = -1;

function renderLibrary(): void {
  const w = words();
  const found = searchLibrary(librarySearch.value, prefs.lang);
  libraryList.replaceChildren();
  for (const e of found) {
    const t = entryText(e, prefs.lang);
    const li = el('li');
    const h = el('h3', '', t.title);
    h.append(el('span', 'cat', t.category));
    const formulas = entryLines(e, prefs.lang).lines.filter((l) => l && !l.startsWith('#') && !l.startsWith('plot'));
    const insert = el('button', '', w.libraryInsert);
    insert.type = 'button';
    insert.setAttribute('aria-label', `${w.libraryInsert}: ${t.title}`);
    insert.addEventListener('click', () => insertEntry(e));
    li.append(h, el('p', '', t.summary), el('code', '', formulas.slice(-3).join('\n')), insert);
    libraryList.append(li);
  }
  if (!found.length) libraryList.append(el('li', 'muted', w.libraryNone));
  $('library-count').textContent = fill(w.libraryCount, { n: found.length, total: LIBRARY.length });
}

function openLibrary(): void {
  librarySearch.value = '';
  renderLibrary();
  libraryDialog.showModal();
  librarySearch.focus();
}

function insertEntry(e: LibraryEntry): void {
  remember();
  const previous = cloneDoc(doc);
  const { lines, steps } = entryLines(e, prefs.lang);
  let first: number;
  if (doc.lines.every((l) => !l.trim())) {
    // An empty notebook: the entry becomes the notebook.
    doc.lines = [...lines];
    doc.steps = [...steps];
    doc.data = lines.map(() => null);
    first = 0;
  } else {
    // After the line last edited, or at the end, with an empty line before it.
    const at = lastFocusedRow >= 0 && lastFocusedRow < doc.lines.length ? lastFocusedRow + 1 : doc.lines.length;
    insertLines(at, ['', ...lines], [], [false, ...steps]);
    first = at + 1;
  }
  libraryDialog.close();
  syncRows();
  recalc();
  focusRow(first);
  lastFocusedRow = first + lines.length - 1;
  toast(fill(words().libraryInserted, { title: entryText(e, prefs.lang).title, n: first + 1 }), {
    label: words().undo,
    run: () => {
      doc = previous;
      renderDocHead();
      syncRows();
      recalc();
    },
  });
}

librarySearch.addEventListener('input', renderLibrary);
librarySearch.addEventListener('keydown', (e) => {
  // Enter inserts the first match.
  if (e.key === 'Enter') {
    e.preventDefault();
    const first = searchLibrary(librarySearch.value, prefs.lang)[0];
    if (first) insertEntry(first);
  }
});
notebookEl.addEventListener('focusin', (e) => {
  const i = rows.findIndex((r) => r.el.contains(e.target as Node));
  if (i >= 0) lastFocusedRow = i;
});

// ---- language ------------------------------------------------------------------------------

function applyLanguage(): void {
  const w = words() as unknown as Record<string, unknown>;
  document.documentElement.lang = prefs.lang;
  langEl.value = prefs.lang;
  const text = (key: string | undefined) => (key && typeof w[key] === 'string' ? (w[key] as string) : undefined);
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((e) => {
    const t = text(e.dataset.i18n);
    if (t !== undefined) e.textContent = t;
  });
  document.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]').forEach((e) => {
    const t = text(e.dataset.i18nPlaceholder);
    if (t !== undefined) e.placeholder = t;
  });
  document.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((e) => {
    const t = text(e.dataset.i18nTitle);
    if (t !== undefined) e.title = t;
  });
  document.querySelectorAll<HTMLElement>('[data-i18n-label]').forEach((e) => {
    const t = text(e.dataset.i18nLabel);
    if (t !== undefined) e.setAttribute('aria-label', t);
  });
  const ws = words();
  $('help-items').innerHTML = ws.helpItems.map((h) => `<li>${h}</li>`).join('');
  const table = $('shortcuts-table');
  table.replaceChildren();
  for (const [keys, what] of ws.shortcutKeys) {
    const tr = (table as HTMLTableElement).insertRow();
    const k = tr.insertCell();
    k.append(el('kbd', '', isMac ? keys.replace(/Ctrl/g, '⌘') : keys));
    tr.insertCell().textContent = what;
  }
  examplesEl.replaceChildren(new Option(ws.examplesPick, ''), ...EXAMPLES.map((ex) => new Option(exampleTitle(ex, prefs.lang), ex.id)));
  rows.forEach(labelRow);
  if (libraryDialog.open) renderLibrary();
  renderContents();
  if (lastResults.length) recalc();
}

// ---- wiring --------------------------------------------------------------------------------

function closeMenus(): void {
  document.querySelectorAll<HTMLDetailsElement>('details.menu[open]').forEach((d) => (d.open = false));
}

const commands: Record<string, () => void> = {
  'cmd-new': () => replaceDoc({ ...emptyDoc(), date: today(), settings: { ...DEFAULT_SETTINGS } }, words().replaced),
  'cmd-open': openFile,
  'cmd-save': saveFile,
  'cmd-share': () => void share(),
  'cmd-print': () => window.print(),
  'cmd-markdown': exportMarkdown,
  'cmd-import': importCsv,
  'cmd-shortcuts': () => shortcutsDialog.showModal(),
  'cmd-library': openLibrary,
};
for (const [id, run] of Object.entries(commands)) {
  $(id).addEventListener('click', () => {
    closeMenus();
    run();
  });
}

// Menus close when you click elsewhere or press Escape.
document.addEventListener('click', (e) => {
  document.querySelectorAll<HTMLDetailsElement>('details.menu[open]').forEach((d) => {
    if (!d.contains(e.target as Node)) d.open = false;
  });
});
document.addEventListener('keydown', (e) => {
  const open = document.querySelector<HTMLDetailsElement>('details.menu[open]');
  if (e.key === 'Escape' && open) {
    open.open = false;
    open.querySelector('summary')?.focus();
  }
});

$('share-copy').addEventListener('click', () => void copyShareLink());
document.querySelectorAll<HTMLButtonElement>('dialog [data-close]').forEach((b) =>
  b.addEventListener('click', () => b.closest('dialog')?.close()),
);

examplesEl.addEventListener('change', () => {
  const id = examplesEl.value;
  examplesEl.value = '';
  if (!id) return;
  const ex = exampleDoc(id, prefs.lang);
  replaceDoc(ex, words().replaced);
});

titleEl.addEventListener('input', () => {
  doc.title = titleEl.value;
  document.title = doc.title ? `${doc.title} · Tefitzco Calc` : 'Tefitzco Calc';
  save();
});
authorEl.addEventListener('input', () => {
  doc.author = authorEl.value;
  save();
});
dateEl.addEventListener('change', () => {
  doc.date = /^\d{4}-\d{2}-\d{2}$/.test(dateEl.value) ? dateEl.value : '';
  save();
});
sigfigsEl.addEventListener('change', () => {
  doc.settings.sigFigs = Number(sigfigsEl.value);
  recalc();
});
notationEl.addEventListener('change', () => {
  doc.settings.notation = notationEl.value as Notation;
  recalc();
});
complexEl.addEventListener('change', () => {
  doc.settings.complex = complexEl.value === 'polar' ? 'polar' : 'rect';
  recalc();
});
themeEl.addEventListener('change', () => {
  prefs.theme = themeEl.value as ThemePref;
  savePrefs();
  applyTheme();
});
langEl.addEventListener('change', () => {
  prefs.lang = langEl.value as Lang;
  savePrefs();
  applyLanguage();
});

// Shortcuts that work anywhere on the page.
document.addEventListener('keydown', (e) => {
  const mod = isMac ? e.metaKey : e.ctrlKey;
  if (!mod || e.altKey) return;
  const k = e.key.toLowerCase();
  const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  if ((k === 'z' || k === 'y') && !inField) {
    e.preventDefault();
    if (k === 'y' || e.shiftKey) redo();
    else undo();
  } else if (k === 's' && !e.shiftKey) {
    e.preventDefault();
    saveFile();
  } else if (k === 'o' && !e.shiftKey) {
    e.preventDefault();
    openFile();
  } else if (k === '/' || e.code === 'Slash') {
    e.preventDefault();
    shortcutsDialog.showModal();
  }
});

darkQuery.addEventListener('change', applyTheme);
window.addEventListener('beforeprint', preparePrint);
window.addEventListener('afterprint', () => {
  printing = false;
  redrawPlots();
});
window.addEventListener('hashchange', () => void openFromHash());
let resizeTimer = 0;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(redrawPlots, 100);
}).observe(notebookEl);

$<HTMLAnchorElement>('github-link').href = REPO_URL;
applyLanguage();
applyTheme();
renderDocHead();
syncRows();
recalc();
void openFromHash();
initFeedback('Tefitzco Calc');

// ---- offline (PWA) ---------------------------------------------------------------------------
// The service worker (written by the build, see src/pwa.ts) keeps every file
// of the app, so it opens and calculates without a connection. Only in the
// built site: in development the files change all the time.
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const firstInstall = !navigator.serviceWorker.controller;
  navigator.serviceWorker
    .register('./sw.js')
    .then((reg) => {
      const worker = reg.installing;
      if (!firstInstall || !worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') toast(words().offlineReady);
      });
    })
    .catch(() => {
      // No offline copy (private window, blocked storage): the page still works online.
    });
}
