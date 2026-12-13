// Notebook comfort: autocomplete, undo history, "did you mean", headings and
// comments.
import { describe, it, expect } from 'vitest';
import { complete, applyCompletion, completionKeyAction, type CompletionContext } from '../src/complete';
import { History, type Snapshot } from '../src/history';
import { closestName, editDistance } from '../src/engine/suggest';
import { evaluateNotebook } from '../src/engine';
import { toMarkdown } from '../src/markdown';
import { last, run } from './helpers';

const ctx: CompletionContext = { variables: ['V_in', 'R_1', 'R_2', 'tau'], functions: ['V_C'] };
const labels = (text: string, caret = text.length, c = ctx) => complete(text, caret, c)?.items.map((i) => i.label) ?? [];

describe('autocomplete', () => {
  it('offers names defined above, then functions, by prefix', () => {
    expect(labels('I = V_')).toEqual(['V_in', 'V_C']);
    expect(labels('x = R_')).toEqual(['R_1', 'R_2']);
  });

  it('offers built-in functions with their arguments, and inserts the opening bracket', () => {
    const r = complete('Q = integ', 9, ctx)!;
    expect(r.items[0]).toMatchObject({ label: 'integral', insert: 'integral(', kind: 'function', detail: '(f, x, a, b)' });
    expect(applyCompletion('Q = integ', r, r.items[0])).toEqual({ text: 'Q = integral(', caret: 13 });
  });

  it('waits for two letters before offering names', () => {
    expect(labels('x = t')).toEqual([]);
    expect(labels('x = ta')).toContain('tau');
  });

  it('offers units after a number, from one letter: 10 m → mV, mA, mΩ ...', () => {
    const units = labels('R = 10 m');
    expect(units.slice(0, 3)).toEqual(['mV', 'mA', 'mΩ']);
    expect(units).not.toContain('m'); // what is typed already is not offered again
  });

  it('offers units after "to": tau to m → ms', () => {
    expect(labels('tau to m')).toContain('ms');
  });

  it('kΩ after "4.7 k"', () => {
    expect(labels('R = 4.7 k')).toContain('kΩ');
  });

  it('\\angle gives ∠ and \\pm gives ±; \\ alone lists symbols', () => {
    const r = complete('V = 5\\ang', 9, ctx)!;
    expect(r.items[0]).toMatchObject({ insert: '∠', kind: 'symbol' });
    expect(applyCompletion('V = 5\\ang', r, r.items[0]).text).toBe('V = 5∠');
    expect(complete('R = 4.7 \\pm', 11, ctx)!.items[0].insert).toBe('±');
    expect(labels('x = \\').length).toBeGreaterThan(3);
  });

  it('nothing inside a note or a comment, or in the middle of a word', () => {
    expect(labels('# V_')).toEqual([]);
    expect(labels('x = 2  # V_')).toEqual([]);
    expect(labels('x = V_in', 6)).toEqual([]);
  });

  it('a name typed in full is not offered again', () => {
    expect(labels('x = tau')).toEqual([]);
  });
});

describe('undo history', () => {
  const snap = (...lines: string[]): Snapshot => ({ lines, steps: lines.map(() => false), data: lines.map(() => null) });

  it('undoes and redoes structural changes one at a time', () => {
    const h = new History();
    h.record(snap('a'));
    h.record(snap('a', 'b'));
    expect(h.undo(snap('a', 'b', 'c'))?.lines).toEqual(['a', 'b']);
    expect(h.undo(snap('a', 'b'))?.lines).toEqual(['a']);
    expect(h.undo(snap('a'))).toBeUndefined();
    expect(h.redo(snap('a'))?.lines).toEqual(['a', 'b']);
    expect(h.redo(snap('a', 'b'))?.lines).toEqual(['a', 'b', 'c']);
    expect(h.canRedo).toBe(false);
  });

  it('groups typing on one line while it goes on, and splits it after a pause', () => {
    const h = new History(300, 1500);
    h.record(snap(''), 'line:0', 0);
    h.record(snap('1'), 'line:0', 500);
    h.record(snap('12'), 'line:0', 900);
    h.record(snap('12 V'), 'line:0', 5000); // after a pause: a new step
    expect(h.undo(snap('12 V!'))?.lines).toEqual(['12 V']);
    expect(h.undo(snap('12 V'))?.lines).toEqual(['']);
  });

  it('a new change after undo drops the redo steps', () => {
    const h = new History();
    h.record(snap('a'));
    h.undo(snap('a', 'b'));
    h.record(snap('a'));
    expect(h.canRedo).toBe(false);
  });

  it('keeps at most `limit` steps', () => {
    const h = new History(3);
    for (let i = 0; i < 10; i++) h.record(snap(String(i)));
    let n = 0;
    while (h.undo(snap('x'))) n++;
    expect(n).toBe(3);
  });
});

describe('"did you mean" hints', () => {
  it('edit distance counts a swap of neighbours as one', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('tua', 'tau')).toBe(1);
  });

  it('a capital or underscore difference always counts: Vin → V_in, r_1 → R_1', () => {
    expect(closestName('Vin', ['V_in', 'V_out'])).toBe('V_in');
    expect(closestName('r_1', ['R_1', 'R_2'])).toBe('R_1');
  });

  it('a typo in a longer name: tua → tau, capacitence → capacitance', () => {
    expect(closestName('tua', ['tau', 'V'])).toBe('tau');
    expect(closestName('capacitence', ['capacitance', 'C'])).toBe('capacitance');
  });

  it('no guess for one- or two-letter names, nor for names far apart', () => {
    expect(closestName('x', ['c', 'e'])).toBeUndefined();
    expect(closestName('foo', ['floor'])).toBeUndefined();
  });

  it('appears in the error message, in English and Romanian', () => {
    expect(last(['V_in = 12 V', 'Vin * 2']).error).toBe('Vin is not defined. Define it on a line above, like Vin = 10. Did you mean V_in?');
    expect(last(['sqr(4)']).error).toBe('There is no function called sqr(). Did you mean sqrt()?');
    expect(evaluateNotebook(['tau = 1 ms', 'tua'], undefined, [], 'ro')[1].error).toMatch(/Ați vrut să scrieți tau\?$/);
  });
});

describe('headings and comments', () => {
  it('## and ### are headings of two levels; # stays a note', () => {
    const r = run(['## Power supply', '### Ripple', '# just a note', '#no space is a note too']);
    expect(r[0]).toEqual({ kind: 'heading', note: 'Power supply', level: 1 });
    expect(r[1]).toEqual({ kind: 'heading', note: 'Ripple', level: 2 });
    expect(r[2]).toEqual({ kind: 'note', note: 'just a note' });
    expect(r[3].kind).toBe('note');
  });

  it('a comment after a calculation is kept with the result', () => {
    const r = last(['R = 4.7 kΩ  # from the parts bin']);
    expect(r.comment).toBe('from the parts bin');
    expect(r.display).toBe('4.7 kΩ');
  });

  it('Markdown export writes headings as Markdown headings and keeps comments', () => {
    const lines = ['## Supply', 'V = 5 V  # USB'];
    const doc = { title: '', author: '', date: '', settings: { sigFigs: 4, notation: 'auto' as const }, lines, steps: [false, false], data: [null, null] };
    const md = toMarkdown(doc, run(lines), { plotSvg: () => '', words: { error: 'Error', line: 'line', plotOf: 'Plot of' }, formatDate: (d) => d });
    expect(md).toBe('## Supply\n\n$$\nV = 5\\,\\mathrm{V}\n$$\n*USB*\n');
  });
});

describe('autocomplete keys: Enter is a new line unless a suggestion was chosen', () => {
  it('Enter with nothing chosen closes the list and is passed on (new line)', () => {
    expect(completionKeyAction('Enter', -1, 3)).toEqual({ kind: 'close' });
  });

  it('↓ chooses the first, then Enter accepts it; ↑ from nothing goes to the last', () => {
    expect(completionKeyAction('ArrowDown', -1, 3)).toEqual({ kind: 'move', active: 0 });
    expect(completionKeyAction('Enter', 0, 3)).toEqual({ kind: 'accept', index: 0 });
    expect(completionKeyAction('ArrowUp', -1, 3)).toEqual({ kind: 'move', active: 2 });
    expect(completionKeyAction('ArrowDown', 2, 3)).toEqual({ kind: 'move', active: 0 });
  });

  it('Tab accepts the chosen suggestion, or the first one', () => {
    expect(completionKeyAction('Tab', -1, 3)).toEqual({ kind: 'accept', index: 0 });
    expect(completionKeyAction('Tab', 2, 3)).toEqual({ kind: 'accept', index: 2 });
  });

  it('Esc closes; other keys and keys with Ctrl/Shift/Alt pass through', () => {
    expect(completionKeyAction('Escape', 1, 3)).toEqual({ kind: 'close' });
    expect(completionKeyAction('a', 1, 3)).toEqual({ kind: 'pass' });
    expect(completionKeyAction('Enter', 1, 3, true)).toEqual({ kind: 'pass' });
    expect(completionKeyAction('Tab', -1, 3, true)).toEqual({ kind: 'pass' }); // Shift+Tab moves focus as usual
  });
});

describe('autocomplete never rewrites what is typed in full', () => {
  it('a complete unit is not changed to another case: 1 ms offers no mS, 2 mA offers nothing', () => {
    expect(labels('t = 1 ms')).toEqual([]);
    expect(labels('I = 2 mA')).toEqual([]);
    expect(labels('C = 1 F')).not.toContain('f');
  });

  it('a complete unit offers only longer units that start with it exactly: 10 m → mV, mA, ...', () => {
    const units = labels('x = 10 m');
    expect(units.length).toBeGreaterThan(0);
    for (const u of units) expect(u.startsWith('m')).toBe(true);
  });

  it('a complete function name offers only longer names: sin → sinh, never sin again', () => {
    const fns = labels('y = sin');
    expect(fns).not.toContain('sin');
    for (const f of fns) expect(f.startsWith('sin')).toBe(true);
  });

  it('a complete variable is not changed to a look-alike: R_1 typed, r_1 is not offered', () => {
    const c: CompletionContext = { variables: ['R_1', 'r_1x'], functions: [] };
    expect(labels('x = R_1', undefined, c)).toEqual([]);
  });

  it('accepting a function before an existing bracket adds no second bracket: sq|(x) → sqrt(x)', () => {
    const r = complete('y = sq(x)', 6, ctx)!;
    const sqrt = r.items.find((i) => i.label === 'sqrt')!;
    expect(applyCompletion('y = sq(x)', r, sqrt)).toEqual({ text: 'y = sqrt(x)', caret: 8 });
  });
});

describe('i for the imaginary unit', () => {
  const hint = 'Use j for the imaginary unit (electronics convention), as in 3 + 4j. i is left free for currents: to use it as a variable, define it on a line above, like i = 2 mA.';

  it('3 + 4i, 4i, (3 + 4i) Ω and a bare i point to j instead of suggesting i = 10', () => {
    for (const line of ['3 + 4i', '4i', '(3 + 4i) Ω', 'Z = 2 + 5i', 'i']) {
      const r = last([line]);
      expect(r.error).toBe(hint);
      expect(r.error).not.toMatch(/i = 10/);
    }
  });

  it('the same hint in Romanian', () => {
    expect(evaluateNotebook(['3 + 4i'], undefined, [], 'ro')[0].error).toBe(
      'Folosiți j pentru unitatea imaginară (convenția din electronică), ca în 3 + 4j. i rămâne liber pentru curenți: ca să-l folosiți ca variabilă, definiți-l pe o linie de mai sus, de exemplu i = 2 mA.',
    );
  });

  it('with j it works: 3 + 4j has |z| = 5 (3-4-5 triangle)', () => {
    expect(last(['abs(3 + 4j)']).display).toBe('5');
  });

  it('an i the user defined is still a variable: i = 2 mA, i * 3 = 6 mA', () => {
    expect(last(['i = 2 mA', 'i * 3']).display).toBe('6 mA');
  });

  it('an i defined further down still gets the "defined below" message', () => {
    expect(run(['i * 3', 'i = 2 mA'])[0].error).toMatch(/further down/);
  });
});
