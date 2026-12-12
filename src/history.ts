// Undo and redo for the whole notebook: lines, which lines show their steps,
// and the data under data lines. Typing on one line is grouped into one step
// while it continues (pauses shorter than `mergeMs`); every other change
// (new line, deleted line, moved line, inserted formulas) is its own step.

export interface Snapshot {
  lines: string[];
  steps: boolean[];
  data: (string | null)[];
}

interface Entry {
  snap: Snapshot;
  key?: string;
  time: number;
}

const copy = (s: Snapshot): Snapshot => ({ lines: [...s.lines], steps: [...s.steps], data: [...s.data] });
const same = (a: Snapshot, b: Snapshot) =>
  a.lines.length === b.lines.length &&
  a.lines.every((l, i) => l === b.lines[i] && a.steps[i] === b.steps[i] && a.data[i] === b.data[i]);

export class History {
  private past: Entry[] = [];
  private future: Snapshot[] = [];

  constructor(
    private readonly limit = 300,
    private readonly mergeMs = 1500,
  ) {}

  /**
   * Call before a change, with the state as it is before it. Changes with
   * the same `key` (typing on one line) close together in time are merged.
   */
  record(before: Snapshot, key?: string, now = Date.now()): void {
    const last = this.past[this.past.length - 1];
    this.future = [];
    if (key !== undefined && last && last.key === key && now - last.time < this.mergeMs) {
      last.time = now;
      return;
    }
    if (last && key === undefined && same(last.snap, before)) return; // nothing changed since
    this.past.push({ snap: copy(before), key, time: now });
    if (this.past.length > this.limit) this.past.shift();
  }

  /** The state to go back to, given the current one; undefined when there is none. */
  undo(current: Snapshot): Snapshot | undefined {
    const e = this.past.pop();
    if (!e) return undefined;
    this.future.push(copy(current));
    return copy(e.snap);
  }

  redo(current: Snapshot): Snapshot | undefined {
    const s = this.future.pop();
    if (!s) return undefined;
    this.past.push({ snap: copy(current), time: 0 });
    return copy(s);
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }
}
