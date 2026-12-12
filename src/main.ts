import './style.css';
import { evaluateNotebook, DEFAULT_SETTINGS, type FormatSettings, type Notation, type LineResult } from './engine';

const STORAGE_KEY = 'tefitzco-calc:v1';

const EXAMPLE = [
  "# Ohm's law",
  'V = 12 V',
  'R1 = 4.7 kΩ',
  'I = V / R1',
  'P = V * I',
  '',
  '# RC time constant',
  'C1 = 100 µF',
  'τ = R1 * C1',
  'τ to ms',
  '',
  '# Kinetic energy',
  'm = 1500 kg',
  'v = 100 km/h',
  'E = 0.5 * m * v^2',
  'E to kWh',
  '',
  '# Mistakes show up on their line',
  'V + I',
];

interface Saved {
  lines: string[];
  settings: FormatSettings;
}

function load(): Saved {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Saved;
      if (Array.isArray(s.lines) && s.lines.every((l) => typeof l === 'string')) {
        return { lines: s.lines.length ? s.lines : [''], settings: { ...DEFAULT_SETTINGS, ...s.settings } };
      }
    }
  } catch {
    // ignore unreadable storage
  }
  return { lines: [...EXAMPLE], settings: { ...DEFAULT_SETTINGS } };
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
  result: HTMLElement;
  error: HTMLElement;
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
  const result = document.createElement('output');
  result.className = 'result';
  const error = document.createElement('div');
  error.className = 'error';
  error.setAttribute('role', 'alert');
  el.append(num, input, result, error);

  input.addEventListener('input', () => {
    state.lines[rows.indexOf(row)] = input.value;
    recalc();
  });
  input.addEventListener('keydown', (e) => onKey(e, row));
  const row: Row = { el, num, input, result, error };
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

function show(row: Row, res: LineResult): void {
  row.el.dataset.kind = res.kind;
  row.el.classList.toggle('has-error', !!res.error);
  row.result.textContent = res.display !== undefined ? `= ${res.display}` : '';
  row.error.textContent = res.error ?? '';
}

function recalc(): void {
  const results = evaluateNotebook(state.lines, state.settings);
  results.forEach((res, i) => show(rows[i], res));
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
    syncRows();
    recalc();
    focusRow(i + 1, 0);
  } else if (e.key === 'Backspace' && input.selectionStart === 0 && input.selectionEnd === 0 && i > 0) {
    e.preventDefault();
    const prevLen = state.lines[i - 1].length;
    state.lines.splice(i - 1, 2, state.lines[i - 1] + state.lines[i]);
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
  state.lines = [...EXAMPLE];
  syncRows();
  recalc();
});

syncRows();
recalc();
