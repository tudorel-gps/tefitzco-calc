import 'katex/dist/katex.min.css';
import './style.css';
import katex from 'katex';
import { evaluateNotebook, DEFAULT_SETTINGS, type FormatSettings, type Notation, type LineResult } from './engine';

const STORAGE_KEY = 'tefitzco-calc:v1';

const EXAMPLE = [
  "# Ohm's law (press Steps to see the numbers plugged in)",
  'V_in = 12 V',
  'R_1 = 4.7 kΩ',
  'I = V_in / R_1',
  'P = V_in * I',
  '',
  '# Resistance of a copper wire',
  'rho = 1.68e-8 Ω*m',
  'L = 10 m',
  'A = 1 mm^2',
  'R = rho * L / A',
  '',
  '# RC charging: a function, a range and a table',
  'C_1 = 100 µF',
  'tau = R_1 * C_1',
  'V_C(t) = V_in * (1 - exp(-t / tau))',
  't = 0 s:0.5 s:2.5 s',
  'table(t, V_C(t))',
  '',
  '# Constants have units',
  'm = 2 kg',
  'E = m * c^2',
  '',
  '# Solve for an unknown (numerically)',
  'solve V_C(t_x) = 10 V for t_x',
  '',
  '# Mistakes show up on their line',
  'V_in + I',
];

interface Saved {
  lines: string[];
  /** Per line: show the substitution step. */
  steps: boolean[];
  settings: FormatSettings;
}

function load(): Saved {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Saved;
      if (Array.isArray(s.lines) && s.lines.every((l) => typeof l === 'string')) {
        const lines = s.lines.length ? s.lines : [''];
        const steps = lines.map((_, i) => !!s.steps?.[i]);
        return { lines, steps, settings: { ...DEFAULT_SETTINGS, ...s.settings } };
      }
    }
  } catch {
    // ignore unreadable storage
  }
  return example(DEFAULT_SETTINGS);
}

function example(settings: FormatSettings): Saved {
  // Show the worked steps on the Ohm's law lines to start with.
  return { lines: [...EXAMPLE], steps: EXAMPLE.map((l) => l.startsWith('I =') || l.startsWith('R =')), settings: { ...settings } };
}

const state = load();

const notebookEl = document.getElementById('notebook')!;
const sigfigsEl = document.getElementById('sigfigs') as HTMLSelectElement;
const notationEl = document.getElementById('notation') as HTMLSelectElement;
const resetEl = document.getElementById('reset') as HTMLButtonElement;

interface Row {
  el: HTMLElement;
  num: HTMLElement;
  input: HTMLInputElement;
  math: HTMLElement;
  table: HTMLElement;
  stepsBtn: HTMLButtonElement;
  error: HTMLElement;
  /** Last LaTeX rendered into `math`, to skip re-rendering unchanged lines. */
  shownTex: string;
  shownTable: string;
}

let rows: Row[] = [];

function save(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked: keep working without saving
  }
}

function makeRow(): Row {
  const el = document.createElement('div');
  el.className = 'line';
  const num = document.createElement('span');
  num.className = 'num';
  const input = document.createElement('input');
  input.type = 'text';
  input.spellcheck = false;
  input.autocomplete = 'off';
  input.className = 'src';
  const out = document.createElement('div');
  out.className = 'out';
  const math = document.createElement('div');
  math.className = 'math';
  const table = document.createElement('div');
  table.className = 'table-wrap';
  out.append(math, table);
  const stepsBtn = document.createElement('button');
  stepsBtn.type = 'button';
  stepsBtn.className = 'steps';
  stepsBtn.textContent = 'Steps';
  stepsBtn.title = 'Show the formula with the values substituted';
  const error = document.createElement('div');
  error.className = 'error';
  error.setAttribute('role', 'alert');
  el.append(num, input, out, stepsBtn, error);

  const row: Row = { el, num, input, math, table, stepsBtn, error, shownTex: '', shownTable: '' };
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
    r.num.textContent = String(i + 1);
    r.input.setAttribute('aria-label', `Line ${i + 1}`);
  });
}

function renderTex(el: HTMLElement, tex: string): void {
  // \displaystyle: full-size fractions, as on paper.
  katex.render(`\\displaystyle ${tex}`, el, { throwOnError: false, output: 'htmlAndMathml' });
}

function show(row: Row, res: LineResult, steps: boolean): void {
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
      const t = document.createElement('table');
      const head = t.createTHead().insertRow();
      for (const h of res.table.headers) {
        const th = document.createElement('th');
        th.scope = 'col';
        renderTex(th, h);
        head.append(th);
      }
      const body = t.createTBody();
      for (const r of res.table.rows) {
        const tr = body.insertRow();
        for (const c of r) tr.insertCell().textContent = c;
      }
      row.table.append(t);
    }
    row.shownTable = tableKey;
  }

  row.stepsBtn.hidden = !res.texSteps;
  row.stepsBtn.setAttribute('aria-pressed', String(steps && !!res.texSteps));
  row.error.textContent = res.error ?? '';
}

function recalc(): void {
  const results = evaluateNotebook(state.lines, state.settings);
  results.forEach((res, i) => show(rows[i], res, state.steps[i]));
  save();
}

function focusRow(i: number, caret?: number): void {
  const r = rows[Math.max(0, Math.min(rows.length - 1, i))];
  r.input.focus();
  const pos = caret ?? r.input.value.length;
  r.input.setSelectionRange(pos, pos);
}

function onKey(e: KeyboardEvent, row: Row): void {
  const i = rows.indexOf(row);
  const input = row.input;
  if (e.key === 'Enter') {
    e.preventDefault();
    const at = input.selectionStart ?? input.value.length;
    const before = input.value.slice(0, at);
    const after = input.value.slice(at);
    state.lines.splice(i, 1, before, after);
    state.steps.splice(i + 1, 0, false);
    syncRows();
    recalc();
    focusRow(i + 1, 0);
  } else if (e.key === 'Backspace' && input.selectionStart === 0 && input.selectionEnd === 0 && i > 0) {
    e.preventDefault();
    const prevLen = state.lines[i - 1].length;
    state.lines.splice(i - 1, 2, state.lines[i - 1] + state.lines[i]);
    state.steps.splice(i, 1);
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

syncRows();
recalc();
