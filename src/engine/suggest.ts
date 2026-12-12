// "Did you mean ...?" for a name that is not defined: the closest known name,
// if it is close enough to be a likely typo.

/** Edit distance with swaps of two neighbouring letters counted as one edit. */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Same name apart from capitals and underscores: Vin, vin, V_IN for V_in. */
const loose = (s: string) => s.replace(/_/g, '').toLowerCase();

/**
 * The known name most like `name`, or undefined. A difference only in
 * capitals or underscores always counts. Otherwise: no guess for names of
 * one or two characters (x is not a typo of c), one edit up to five
 * characters, two when both names have six or more.
 */
export function closestName(name: string, known: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestScore = Infinity;
  for (const k of known) {
    if (k === name || k.startsWith('__')) continue;
    let score: number;
    if (loose(k) === loose(name)) score = 0.5;
    else {
      const dist = editDistance(name.toLowerCase(), k.toLowerCase());
      const shortest = Math.min(name.length, k.length);
      const allowed = shortest <= 2 ? 0 : Math.max(name.length, k.length) <= 5 ? 1 : shortest >= 6 ? 2 : 1;
      if (dist > allowed) continue;
      score = dist;
    }
    if (score < bestScore || (score === bestScore && best !== undefined && k < best)) {
      best = k;
      bestScore = score;
    }
  }
  return best;
}
