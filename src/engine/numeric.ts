// Numerical methods on plain (SI) numbers. The notebook functions that use
// them (integral, derivative, maxof, ...) live in evaluate.ts and take care
// of units; here everything is a function of one real number.
//
// - integrate: adaptive Gauss–Kronrod (7-point Gauss inside a 15-point
//   Kronrod rule); an interval is split in two until the difference between
//   the two rules is small. The ends of the interval are never evaluated, so
//   1/sqrt(x) from 0 works.
// - differentiate: Ridders' method: central differences with a shrinking
//   step, extrapolated to step 0 (Richardson), keeping the estimate with the
//   smallest error.
// - extremum: a scan of 400 points, then golden-section search around the
//   best one.

/** A complex value as plain numbers. */
export interface C {
  re: number;
  im: number;
}

// Nodes and weights of the 15-point Kronrod rule on [−1, 1] (the 7-point Gauss
// rule uses every second node). Standard published values, rounded to double precision.
const XK = [
  0.9914553711208126, 0.9491079123427585, 0.8648644233597691,
  0.7415311855993945, 0.5860872354676911, 0.4058451513773972,
  0.20778495500789848, 0,
];
const WK = [
  0.022935322010529224, 0.06309209262997856, 0.10479001032225019,
  0.14065325971552592, 0.1690047266392679, 0.19035057806478542,
  0.20443294007529889, 0.20948214108472782,
];
const WG = [0.1294849661688697, 0.27970539148927664, 0.3818300505051189, 0.4179591836734694];

export class NumericError extends Error {
  constructor(public reason: 'noConverge' | 'notFinite') {
    super(reason);
  }
}

function kronrod(f: (x: number) => C, a: number, b: number): { k: C; err: number } {
  const c = (a + b) / 2;
  const h = (b - a) / 2;
  const fc = f(c);
  let k: C = { re: fc.re * WK[7], im: fc.im * WK[7] };
  let g: C = { re: fc.re * WG[3], im: fc.im * WG[3] };
  for (let i = 0; i < 7; i++) {
    const dx = h * XK[i];
    const f1 = f(c - dx);
    const f2 = f(c + dx);
    const s = { re: f1.re + f2.re, im: f1.im + f2.im };
    k = { re: k.re + WK[i] * s.re, im: k.im + WK[i] * s.im };
    if (i % 2 === 1) {
      const w = WG[(i - 1) / 2];
      g = { re: g.re + w * s.re, im: g.im + w * s.im };
    }
  }
  k = { re: k.re * h, im: k.im * h };
  g = { re: g.re * h, im: g.im * h };
  return { k, err: Math.hypot(k.re - g.re, k.im - g.im) };
}

/** ∫ f from a to b. Throws NumericError('noConverge') when the error stays large. */
export function integrate(f: (x: number) => C, a: number, b: number, relTol = 1e-10): C {
  if (a === b) return { re: 0, im: 0 };
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new NumericError('notFinite');
  const MAX_INTERVALS = 2000;
  let parts = [{ a, b, ...kronrod(f, a, b) }];
  for (let n = 0; n < MAX_INTERVALS; n++) {
    const total = parts.reduce((s, p) => ({ re: s.re + p.k.re, im: s.im + p.k.im }), { re: 0, im: 0 });
    const err = parts.reduce((s, p) => s + p.err, 0);
    if (!Number.isFinite(total.re) || !Number.isFinite(total.im)) throw new NumericError('notFinite');
    if (err <= Math.max(relTol * Math.hypot(total.re, total.im), 1e-300)) return total;
    // Split the interval with the largest error.
    let worst = 0;
    parts.forEach((p, i) => {
      if (p.err > parts[worst].err) worst = i;
    });
    const p = parts[worst];
    const m = (p.a + p.b) / 2;
    if (m === p.a || m === p.b) break; // cannot split any further
    parts = [...parts.slice(0, worst), { a: p.a, b: m, ...kronrod(f, p.a, m) }, { a: m, b: p.b, ...kronrod(f, m, p.b) }, ...parts.slice(worst + 1)];
  }
  const total = parts.reduce((s, p) => ({ re: s.re + p.k.re, im: s.im + p.k.im }), { re: 0, im: 0 });
  const err = parts.reduce((s, p) => s + p.err, 0);
  // Accept a slightly looser result; refuse one that is clearly not settled.
  if (err <= 1e-6 * Math.hypot(total.re, total.im)) return total;
  throw new NumericError('noConverge');
}

/** f′(x) by Ridders' method, with a first step h. */
export function differentiate(f: (x: number) => C, x: number, h: number): C {
  const CON = 1.4;
  const CON2 = CON * CON;
  const N = 12;
  const a: C[][] = Array.from({ length: N }, () => []);
  const diff = (step: number): C => {
    const p = f(x + step);
    const m = f(x - step);
    return { re: (p.re - m.re) / (2 * step), im: (p.im - m.im) / (2 * step) };
  };
  // First find a step at which the central difference has settled, then
  // refine from there: a step far larger than the scale on which f changes
  // (0.1 s for a 1 ms time constant) would mislead the extrapolation.
  let hh = h;
  for (let k = 0; k < 20; k++) {
    const d1 = diff(hh);
    const d2 = diff(hh / 10);
    if (Math.hypot(d1.re - d2.re, d1.im - d2.im) <= 1e-2 * Math.max(Math.hypot(d2.re, d2.im), 1e-300)) break;
    hh /= 10;
  }
  hh *= 2;
  a[0][0] = diff(hh);
  let best = a[0][0];
  let err = Infinity;
  for (let i = 1; i < N; i++) {
    hh /= CON;
    a[0][i] = diff(hh);
    let fac = CON2;
    for (let j = 1; j <= i; j++) {
      const prev = a[j - 1][i];
      const prev2 = a[j - 1][i - 1];
      a[j][i] = { re: (prev.re * fac - prev2.re) / (fac - 1), im: (prev.im * fac - prev2.im) / (fac - 1) };
      fac *= CON2;
      const e = Math.max(
        Math.hypot(a[j][i].re - prev.re, a[j][i].im - prev.im),
        Math.hypot(a[j][i].re - prev2.re, a[j][i].im - prev2.im),
      );
      if (e <= err) {
        err = e;
        best = a[j][i];
      }
    }
    // Stop when the higher orders get worse (rounding error takes over).
    const back = Math.hypot(a[i][i].re - a[i - 1][i - 1].re, a[i][i].im - a[i - 1][i - 1].im);
    if (back >= 2 * err) break;
  }
  if (!Number.isFinite(best.re) || !Number.isFinite(best.im)) throw new NumericError('notFinite');
  return best;
}

/** Where f is largest (sign 1) or smallest (sign −1) on [a, b]; f may be undefined at some points. */
export function extremum(f: (x: number) => number | undefined, a: number, b: number, sign: 1 | -1): { x: number; y: number } {
  const N = 400;
  const xs = Array.from({ length: N + 1 }, (_, i) => (i === N ? b : a + ((b - a) * i) / N));
  const ys = xs.map((x) => {
    const y = f(x);
    return y === undefined || !Number.isFinite(y) ? undefined : sign * y;
  });
  let best = -1;
  ys.forEach((y, i) => {
    if (y !== undefined && (best < 0 || y > ys[best]!)) best = i;
  });
  if (best < 0) throw new NumericError('notFinite');
  // Golden-section search between the neighbours of the best sample.
  let lo = xs[Math.max(0, best - 1)];
  let hi = xs[Math.min(N, best + 1)];
  const g = (x: number) => {
    const y = f(x);
    return y === undefined || !Number.isFinite(y) ? -Infinity : sign * y;
  };
  const R = (Math.sqrt(5) - 1) / 2;
  let x1 = hi - R * (hi - lo);
  let x2 = lo + R * (hi - lo);
  let g1 = g(x1);
  let g2 = g(x2);
  for (let i = 0; i < 200 && Math.abs(hi - lo) > 1e-13 * Math.max(Math.abs(lo), Math.abs(hi), 1e-300); i++) {
    if (g1 < g2) {
      lo = x1;
      x1 = x2;
      g1 = g2;
      x2 = lo + R * (hi - lo);
      g2 = g(x2);
    } else {
      hi = x2;
      x2 = x1;
      g2 = g1;
      x1 = hi - R * (hi - lo);
      g1 = g(x1);
    }
  }
  let x = (lo + hi) / 2;
  let y = g(x);
  // The sample itself (an end of the interval, say) may still be the best.
  if (ys[best]! >= y) {
    x = xs[best];
    y = ys[best]!;
  }
  return { x, y: sign * y };
}

/** Linear interpolation in a table of increasing xs. Returns undefined outside the table. */
export function interpolate(xs: number[], ys: C[], x: number): C | undefined {
  const n = xs.length;
  if (x < xs[0] || x > xs[n - 1]) return undefined;
  let i = 0;
  let j = n - 1;
  while (j - i > 1) {
    const m = (i + j) >> 1;
    if (xs[m] <= x) i = m;
    else j = m;
  }
  const t = xs[j] === xs[i] ? 0 : (x - xs[i]) / (xs[j] - xs[i]);
  return { re: ys[i].re + t * (ys[j].re - ys[i].re), im: ys[i].im + t * (ys[j].im - ys[i].im) };
}
