import 'katex/dist/katex.min.css';
import './style.css';
import katex from 'katex';
import {
  evaluateNotebook,
  axisValueText,
  DEFAULT_SETTINGS,
  type FormatSettings,
  type Notation,
  type LineResult,
  type PlotResult,
} from './engine';
import { plotSvg, layout, marker, LIGHT, DARK, type PlotTheme } from './plotsvg';

const STORAGE_KEY = 'tefitzco-calc:v1';

const EXAMPLE_MEASUREMENTS = [
  'I [mA],V [V]',
  '0,0.03',
  '0.5,2.31',
  '1.0,4.74',
  '1.5,7.02',
  '2.0,9.45',
  '2.5,11.71',
].join('\n');

const EXAMPLE: [string, string?][] = [
  ["# Ohm's law (press Steps to see the numbers plugged in)"],
  ['V_in = 12 V'],
  ['R_1 = 4.7 kΩ'],
  ['I = V_in / R_1'],
  ['P = V_in * I'],
  [''],
  ['# Resistance of a copper wire'],
  ['rho = 1.68e-8 Ω*m'],
  ['L = 10 m'],
  ['A = 1 mm^2'],
  ['R = rho * L / A'],
  [''],
  ['# RC charging: a function, a range and a table'],
  ['C_1 = 100 µF'],
  ['tau = R_1 * C_1'],
  ['V_C(t) = V_in * (1 - exp(-t / tau))'],
  ['t = 0 s:0.5 s:2.5 s'],
  ['table(t, V_C(t))'],
  [''],
  ['# Plot a formula over a range (point at it to read values)'],
  ['plot V_C(t), V_in for t = 0 to 2.5 s'],
  [''],
  ['# Measured data (CSV) with a straight-line fit'],
  ['meas = csv', EXAMPLE_MEASUREMENTS],
  ['plot meas.V vs meas.I with fit'],
  ['R_meas = slope(meas.I, meas.V)'],
  [''],
  ['# Constants have units'],
  ['m = 2 kg'],
  ['E = m * c^2'],
  [''],
  ['# Solve for an unknown (numerically)'],
  ['solve V_C(t_x) = 10 V for t_x'],
  [''],
  ['# Mistakes show up on their line'],
  ['V_in + I'],
];

interface Saved {
  lines: string[];
  /** Per line: show the substitution step. */
  steps: boolean[];
  /** Per line: CSV text of a "name = csv" line. */
  data: (string | null)[];
  settings: FormatSettings;
}

function load(): Saved {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<Saved>;
      if (Array.isArray(s.lines) && s.lines.every((l) => typeof l === 'string')) {
        const lines = s.lines.length ? s.lines : [''];
        const steps = lines.map((_, i) => !!s.steps?.[i]);
        const data = lines.map((_, i) => (typeof s.data?.[i] === 'string' ? (s.data[i] as string) : null));
        return { lines, steps, data, settings: { ...DEFAULT_SETTINGS, ...s.settings } };
      }
    }
  } catch {
    // ignore unreadable storage
  }
  return example(DEFAULT_SETTINGS);
}

function example(settings: FormatSettings): Saved {
  return {
    lines: EXAMPLE.map((e) => e[0]),
    // Show the worked steps on the Ohm's law lines to start with.
    steps: EXAMPLE.map((e) => e[0].startsWith('I =') || e[0].startsWith('R =')),
    data: EXAMPLE.map((e) => e[1] ?? null),
    settings: { ...settings },
  };
}

const state = load();

const notebookEl = document.getElementById('notebook')!;
const sigfigsEl = document.getElementById('sigfigs') as HTMLSelectElement;
const notationEl = document.getElementById('notation') as HTMLSelectElement;
const resetEl = document.getElementById('reset') as HTMLButtonElement;
const importEl = document.getElementById('import-csv') as HTMLButtonElement;
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

interface Row {
  el: HTMLElement;
  num: HTMLElement;
  input: HTMLInputElement;
  math: HTMLElement;
  table: HTMLElement;
  stepsBtn: HTMLButtonElement;
  error: HTMLElement;
  /** CSV editor, for "name = csv" lines. */
  dataBox: HTMLDetailsElement;
  dataSummary: HTMLElement;
  dataText: HTMLTextAreaElement;
  /** Plot area, for "plot ..." lines. */
  plotBox: HTMLElement;
  plotView: HTMLElement;
  readout: HTMLElement;
  plot?: PlotResult;
  /** Last rendered content, to skip re-rendering unchanged lines. */
  shownTex: string;
  shownTable: string;
  shownPlot: string;
}

let rows: Row[] = [];
let lastResults: LineResult[] = [];

function save(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked: keep working without saving
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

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
function pickTextFile(onText: (text: string, fileName: string) => void): void {
  const input = el('input');
  input.type = 'file';
  input.accept = '.csv,.tsv,.txt,text/csv,text/plain';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void file.text().then((t) => onText(t, file.name));
  });
  input.click();
}

function makeRow(): Row {
  const rowEl = el('div', 'line');
  const num = el('span', 'num');
  const input = el('input', 'src');
  input.type = 'text';
  input.spellcheck = false;
  input.autocomplete = 'off';
  const out = el('div', 'out');
  const math = el('div', 'math');
  const table = el('div', 'table-wrap');
  out.append(math, table);
  const stepsBtn = el('button', 'steps', 'Steps');
  stepsBtn.type = 'button';
  stepsBtn.title = 'Show the formula with the values substituted';
  const error = el('div', 'error');
  error.setAttribute('role', 'alert');

  // CSV editor
  const dataBox = el('details', 'data-box');
  const dataSummary = el('summary');
  const dataText = el('textarea', 'data-text');
  dataText.spellcheck = false;
  dataText.rows = 6;
  dataText.placeholder = 'Paste CSV here, for example:\nI [mA],V [V]\n0,0\n1,4.7';
  const openBtn = el('button', 'small-btn', 'Open CSV file…');
  openBtn.type = 'button';
  const dataHelp = el('span', 'data-help', 'First row: column names, with units in brackets, like I [mA]. Separators: comma, semicolon or tab.');
  const dataBar = el('div', 'data-bar');
  dataBar.append(openBtn, dataHelp);
  dataBox.append(dataSummary, dataText, dataBar);

  // Plot
  const plotBox = el('div', 'plot-box');
  const plotBar = el('div', 'plot-bar');
  const svgBtn = el('button', 'small-btn', 'Export SVG');
  const pngBtn = el('button', 'small-btn', 'Export PNG');
  svgBtn.type = pngBtn.type = 'button';
  plotBar.append(svgBtn, pngBtn);
  const plotView = el('div', 'plot-view');
  plotView.tabIndex = 0;
  const readout = el('div', 'readout');
  readout.setAttribute('aria-live', 'polite');
  plotBox.append(plotView, readout, plotBar);

  rowEl.append(num, input, out, stepsBtn, error, dataBox, plotBox);

  const row: Row = {
    el: rowEl, num, input, math, table, stepsBtn, error, dataBox, dataSummary, dataText, plotBox, plotView, readout,
    shownTex: '', shownTable: '', shownPlot: '',
  };
  input.addEventListener('input', () => {
    state.lines[rows.indexOf(row)] = input.value;
    recalc();
  });
  input.addEventListener('keydown', (e) => onKey(e, row));
  stepsBtn.addEventListener('click', () => {
    const i = rows.indexOf(row);
    state.steps[i] = !state.steps[i];
    recalc();
  });
  dataText.addEventListener('input', () => {
    state.data[rows.indexOf(row)] = dataText.value;
    recalc();
  });
  openBtn.addEventListener('click', () =>
    pickTextFile((text) => {
      state.data[rows.indexOf(row)] = text;
      dataText.value = text;
      recalc();
    }),
  );
  svgBtn.addEventListener('click', () => exportPlot(row, 'svg'));
  pngBtn.addEventListener('click', () => exportPlot(row, 'png'));
  setupCursor(row);
  return row;
}

/** Make the DOM rows match state.lines (inputs are reused to keep focus). */
function syncRows(): void {
  while (rows.length < state.lines.length) {
    const r = makeRow();
    rows.push(r);
    notebookEl.append(r.el);
  }
  while (rows.length > state.lines.length) rows.pop()!.el.remove();
  rows.forEach((r, i) => {
    if (r.input.value !== state.lines[i]) r.input.value = state.lines[i];
    const csv = state.data[i] ?? '';
    if (r.dataText.value !== csv) r.dataText.value = csv;
    r.num.textContent = String(i + 1);
    r.input.setAttribute('aria-label', `Line ${i + 1}`);
    r.dataText.setAttribute('aria-label', `CSV data for line ${i + 1}`);
  });
}

function renderTex(target: HTMLElement, tex: string): void {
  // \displaystyle: full-size fractions, as on paper.
  katex.render(`\\displaystyle ${tex}`, target, { throwOnError: false, output: 'htmlAndMathml' });
}

// ---- plots --------------------------------------------------------------------

function theme(): PlotTheme {
  return darkQuery.matches ? DARK : LIGHT;
}

function plotSize(row: Row): { width: number; height: number } {
  const width = Math.max(300, Math.min(880, Math.floor(row.plotBox.clientWidth || notebookEl.clientWidth - 80)));
  return { width, height: width < 520 ? 280 : 360 };
}

function drawPlot(row: Row, plot: PlotResult | undefined): void {
  row.plot = plot;
  if (!plot) {
    if (row.shownPlot) {
      row.plotView.replaceChildren();
      row.readout.textContent = '';
      row.shownPlot = '';
    }
    return;
  }
  const size = plotSize(row);
  const key = JSON.stringify([plot, size, darkQuery.matches]);
  if (key === row.shownPlot) return;
  const i = rows.indexOf(row);
  row.plotView.innerHTML = plotSvg(plot, { ...size, theme: theme(), id: `plot${i + 1}` });
  row.shownPlot = key;
  row.readout.textContent = 'Move the pointer over the plot (or focus it and use ← →) to read values.';
}

function fileBase(row: Row): string {
  return `tefitzco-plot-line-${rows.indexOf(row) + 1}`;
}

function exportPlot(row: Row, kind: 'svg' | 'png'): void {
  if (!row.plot) return;
  // Exports always use the light theme on white: they usually end up in a report.
  const width = 720;
  const height = 420;
  const svg = plotSvg(row.plot, { width, height, theme: LIGHT, id: 'plot' });
  if (kind === 'svg') {
    download(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${svg}`], { type: 'image/svg+xml' }), `${fileBase(row)}.svg`);
    return;
  }
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  img.onload = () => {
    const scale = 2; // sharp on high-density screens and in print
    const canvas = el('canvas');
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    canvas.toBlob((b) => b && download(b, `${fileBase(row)}.png`), 'image/png');
  };
  img.src = url;
}

/** Value of a line series at x, by straight-line interpolation (NaN in a gap). */
function interpolate(xs: number[], ys: number[], x: number): number {
  for (let k = 0; k < xs.length - 1; k++) {
    if (x >= xs[k] && x <= xs[k + 1]) {
      const span = xs[k + 1] - xs[k];
      return span === 0 ? ys[k] : ys[k] + ((ys[k + 1] - ys[k]) * (x - xs[k])) / span;
    }
  }
  return NaN;
}

function setupCursor(row: Row): void {
  const NS = 'http://www.w3.org/2000/svg';
  let cursorX: number | undefined;

  const clear = () => {
    row.plotView.querySelector('.cursor')?.remove();
  };

  const showAt = (x: number) => {
    const plot = row.plot;
    const svg = row.plotView.querySelector('svg');
    if (!plot || !svg) return;
    const size = plotSize(row);
    const L = layout(plot, size.width, size.height);
    x = Math.min(plot.x.max, Math.max(plot.x.min, x));
    cursorX = x;
    clear();
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'cursor');
    const t = theme();
    const px = L.sx(x);
    let html = `<path d="M${px} ${L.top}V${L.bottom}" stroke="${t.muted}" stroke-width="1" stroke-dasharray="3 3"/>`;
    const parts: string[] = [];
    const s = state.settings;
    plot.series.forEach((ser, i) => {
      const color = t.series[i % t.series.length];
      if (ser.style === 'line') {
        const y = interpolate(ser.x, ser.y, x);
        if (Number.isFinite(y) && y >= plot.y.min && y <= plot.y.max) {
          html += `<circle cx="${px}" cy="${L.sy(y)}" r="4" fill="${color}" stroke="${t.surface}" stroke-width="2"/>`;
        }
        parts.push(`${ser.label} = ${axisValueText(plot.y, y, s)}`);
      } else {
        // Data: the nearest point in x.
        let best = -1;
        ser.x.forEach((v, k) => {
          if (Number.isFinite(v) && Number.isFinite(ser.y[k]) && (best < 0 || Math.abs(v - x) < Math.abs(ser.x[best] - x))) best = k;
        });
        if (best < 0) return;
        const bx = L.sx(ser.x[best]);
        const by = L.sy(ser.y[best]);
        html += `<circle cx="${bx}" cy="${by}" r="8" fill="none" stroke="${color}" stroke-width="2"/>`;
        html += marker(i, bx, by, color, t.surface);
        parts.push(`${ser.label} = ${axisValueText(plot.y, ser.y[best], s)} at ${plot.x.label} = ${axisValueText(plot.x, ser.x[best], s)}`);
      }
    });
    g.innerHTML = html;
    svg.append(g);
    const allPoints = plot.series.every((p) => p.style === 'points');
    const lead = allPoints ? '' : `${plot.x.label} = ${axisValueText(plot.x, x, s)}  ·  `;
    row.readout.textContent = lead + parts.join('  ·  ');
  };

  row.plotView.addEventListener('pointermove', (e) => {
    const plot = row.plot;
    const svg = row.plotView.querySelector('svg');
    if (!plot || !svg) return;
    const rect = svg.getBoundingClientRect();
    const size = plotSize(row);
    const L = layout(plot, size.width, size.height);
    const px = ((e.clientX - rect.left) * size.width) / rect.width;
    const py = ((e.clientY - rect.top) * L.height) / rect.height;
    if (px < L.left || px > L.right || py < L.top || py > L.bottom) return;
    showAt(L.ix(px));
  });
  row.plotView.addEventListener('pointerleave', clear);
  row.plotView.addEventListener('blur', clear);
  row.plotView.addEventListener('keydown', (e) => {
    const plot = row.plot;
    if (!plot || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    const step = (plot.x.max - plot.x.min) / (e.shiftKey ? 10 : 100);
    const start = cursorX ?? (plot.x.min + plot.x.max) / 2;
    showAt(start + (e.key === 'ArrowRight' ? step : -step));
  });
}

// ---- showing results ------------------------------------------------------------

function show(row: Row, res: LineResult, steps: boolean, csv: string): void {
  row.el.dataset.kind = res.kind;
  row.el.classList.toggle('has-error', !!res.error);
  const tex = (steps && res.texSteps) || res.tex || '';
  if (tex !== row.shownTex) {
    if (tex) renderTex(row.math, tex);
    else row.math.textContent = '';
    row.shownTex = tex;
  }
  // Hovering shows the result as plain text (KaTeX's MathML covers screen readers).
  row.math.title = res.display ?? '';

  const tableKey = res.table ? JSON.stringify(res.table) : '';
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
          td.textContent = `⋮  ${res.table.hidden} more rows`;
          td.className = 'more';
        } else for (const c of r) tr.insertCell().textContent = c;
      }
      row.table.append(t);
    }
    row.shownTable = tableKey;
  }

  // CSV editor: open while there is no data yet.
  const isData = res.kind === 'data';
  row.dataBox.hidden = !isData;
  if (isData) {
    const rowsCount = res.display ? res.display.split(';')[0] : 'no data yet';
    row.dataSummary.textContent = `CSV data (${rowsCount})`;
    if (!csv.trim()) row.dataBox.open = true;
  }

  row.plotBox.hidden = !res.plot;
  drawPlot(row, res.plot);

  row.stepsBtn.hidden = !res.texSteps;
  row.stepsBtn.setAttribute('aria-pressed', String(steps && !!res.texSteps));
  row.error.textContent = res.error ?? '';
}

function recalc(): void {
  lastResults = evaluateNotebook(state.lines, state.settings, state.data);
  lastResults.forEach((res, i) => show(rows[i], res, state.steps[i], state.data[i] ?? ''));
  save();
}

/** Redraw plots at a new width or theme. */
function redrawPlots(): void {
  rows.forEach((r, i) => {
    if (lastResults[i]?.plot) drawPlot(r, lastResults[i].plot);
  });
}

// ---- editing ----------------------------------------------------------------------

function focusRow(i: number, caret?: number): void {
  const r = rows[Math.max(0, Math.min(rows.length - 1, i))];
  r.input.focus();
  const pos = caret ?? r.input.value.length;
  r.input.setSelectionRange(pos, pos);
}

/** Insert lines (with their data) before index `at`. */
function insertLines(at: number, lines: string[], data: (string | null)[] = []): void {
  state.lines.splice(at, 0, ...lines);
  state.steps.splice(at, 0, ...lines.map(() => false));
  state.data.splice(at, 0, ...lines.map((_, k) => data[k] ?? null));
}

function onKey(e: KeyboardEvent, row: Row): void {
  const i = rows.indexOf(row);
  const input = row.input;
  if (e.key === 'Enter') {
    e.preventDefault();
    const at = input.selectionStart ?? input.value.length;
    if (at === 0 && input.value) {
      // At the start of a line: open an empty line above, keep this one as it is.
      insertLines(i, ['']);
      syncRows();
      recalc();
      focusRow(i + 1, 0);
      return;
    }
    const before = input.value.slice(0, at);
    const after = input.value.slice(at);
    state.lines[i] = before;
    insertLines(i + 1, [after]);
    syncRows();
    recalc();
    focusRow(i + 1, 0);
  } else if (e.key === 'Backspace' && input.selectionStart === 0 && input.selectionEnd === 0 && i > 0) {
    e.preventDefault();
    const prevLen = state.lines[i - 1].length;
    state.lines.splice(i - 1, 2, state.lines[i - 1] + state.lines[i]);
    const data = state.data[i - 1] ?? state.data[i];
    state.steps.splice(i, 1);
    state.data.splice(i - 1, 2, data);
    syncRows();
    recalc();
    focusRow(i - 1, prevLen);
  } else if (e.key === 'ArrowUp' && i > 0) {
    e.preventDefault();
    focusRow(i - 1, Math.min(input.selectionStart ?? 0, state.lines[i - 1].length));
  } else if (e.key === 'ArrowDown' && i < rows.length - 1) {
    e.preventDefault();
    focusRow(i + 1, Math.min(input.selectionStart ?? 0, state.lines[i + 1].length));
  }
}

/** Import a CSV file as a new table, with a plot of its second column against its first. */
function importCsv(): void {
  pickTextFile((text, fileName) => {
    const taken = new Set(state.lines.map((l) => /^\s*([^\s=]+)\s*=/.exec(l)?.[1]));
    // "Cooling run 2.csv" -> coolingRun2 (an underscore would show as a subscript).
    const words = fileName.replace(/\.[^.]*$/, '').split(/[^A-Za-z0-9]+/).filter(Boolean);
    const camel = words.map((w, k) => (k ? w[0].toUpperCase() + w.slice(1) : w[0].toLowerCase() + w.slice(1))).join('');
    const stem = camel.replace(/^[^A-Za-z]+/, '') || 'data';
    let name = stem.slice(0, 20);
    for (let k = 2; taken.has(name); k++) name = `${stem.slice(0, 18)}${k}`;
    const focused = rows.findIndex((r) => r.el.contains(document.activeElement));
    const at = focused >= 0 ? focused + 1 : state.lines.length;
    const lines = [`${name} = csv`];
    const result = evaluateNotebook([lines[0]], state.settings, [text])[0];
    const cols = result.display?.match(/columns (.*)$/)?.[1].split(', ') ?? [];
    if (!result.error && cols.length >= 2) lines.push(`plot ${cols[1]} vs ${cols[0]}`);
    insertLines(at, lines, [text]);
    syncRows();
    recalc();
    focusRow(at);
  });
}

sigfigsEl.value = String(state.settings.sigFigs);
notationEl.value = state.settings.notation;
sigfigsEl.addEventListener('change', () => {
  state.settings.sigFigs = Number(sigfigsEl.value);
  recalc();
});
notationEl.addEventListener('change', () => {
  state.settings.notation = notationEl.value as Notation;
  recalc();
});
resetEl.addEventListener('click', () => {
  if (!confirm('Replace the current notebook with the example?')) return;
  Object.assign(state, example(state.settings));
  syncRows();
  recalc();
});
importEl.addEventListener('click', importCsv);
darkQuery.addEventListener('change', redrawPlots);
let resizeTimer = 0;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(redrawPlots, 100);
}).observe(notebookEl);

syncRows();
recalc();
