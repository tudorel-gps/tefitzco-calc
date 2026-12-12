// Drawing a plot as SVG text. No DOM and no chart library: the same string is
// shown in the page and saved by "Export SVG" (and drawn onto a canvas for PNG).

import type { PlotResult, PlotAxis } from './engine';

export interface PlotTheme {
  surface: string;
  text: string;
  muted: string;
  grid: string;
  axis: string;
  /** Series colours, used in this fixed order. */
  series: string[];
}

// Categorical colours in a fixed order checked for colour-vision deficiency
// (adjacent pairs) on each surface; marker shapes are a second cue.
export const LIGHT: PlotTheme = {
  surface: '#ffffff',
  text: '#1d2329',
  muted: '#5f6873',
  grid: '#e8e9e6',
  axis: '#9aa1a9',
  series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
};

export const DARK: PlotTheme = {
  surface: '#1e2226',
  text: '#e6e8ea',
  muted: '#9aa3ad',
  grid: '#2f353b',
  axis: '#5d666f',
  series: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
};

const FONT = 13;
const SMALL = 12;
const FONT_FAMILY = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const LINE_H = 18;

export interface Layout {
  width: number;
  height: number;
  /** Plot area. */
  left: number;
  top: number;
  right: number;
  bottom: number;
  sx: (x: number) => number;
  sy: (y: number) => number;
  /** Pixel to x axis number. */
  ix: (px: number) => number;
  /** Rows of legend items, with their positions. */
  legend: { x: number; y: number; series: number; fit: boolean; label: string }[];
  /** Lines of fit text, with their y positions. */
  notes: { y: number; text: string }[];
}

// ---- labels -----------------------------------------------------------------

const GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', iota: 'ι',
  kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ',
  phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', eps0: 'ε0', mu0: 'μ0',
};

const UPRIGHT_WORDS = new Set([
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh', 'exp', 'ln', 'log', 'log10', 'log2',
  'sqrt', 'abs', 'min', 'max', 'sum', 'mean', 'round', 'floor', 'ceil', 'norm', 'slope', 'intercept',
]);

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

interface Run {
  text: string;
  italic?: boolean;
  sub?: boolean;
}

/** "V_C(t)" -> V (italic), C (subscript), "(t)"; Greek names become letters. */
export function labelRuns(text: string, plainWords = false): Run[] {
  const runs: Run[] = [];
  const re = /([A-Za-zµͰ-Ͽ][A-Za-z0-9_µͰ-Ͽ]*)|([^A-Za-zµͰ-Ͽ]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[2] !== undefined) {
      runs.push({ text: m[2].replace(/\*/g, '·').replace(/-/g, '−') });
      continue;
    }
    const name = m[1];
    if (plainWords || UPRIGHT_WORDS.has(name)) {
      runs.push({ text: name });
      continue;
    }
    let base = name;
    let sub = '';
    const u = name.indexOf('_');
    if (u > 0 && u < name.length - 1) {
      base = name.slice(0, u);
      sub = name.slice(u + 1).replace(/_/g, ',');
    } else {
      const d = /^(.*\D)(\d+)$/.exec(name);
      if (d) [base, sub] = [d[1], d[2]];
    }
    const shown = GREEK[base] ?? base;
    // Variables are italic, as in the typeset lines; capital Greek letters are upright.
    runs.push({ text: shown, italic: !/^[Α-Ω]$/.test(shown) });
    if (sub) runs.push({ text: GREEK[sub] ?? sub, sub: true });
  }
  return runs;
}

/** SVG tspans for a label; subscripts are shifted down by a fixed amount. */
function tspans(text: string, size: number, plainWords = false): string {
  const shift = Math.round(size * 0.3);
  return labelRuns(text, plainWords)
    .map((r) => {
      const t = esc(r.text);
      const style = r.italic ? ' font-style="italic"' : '';
      if (!r.sub) return `<tspan${style}>${t}</tspan>`;
      return `<tspan dy="${shift}" font-size="${Math.round(size * 0.75)}">${t}</tspan><tspan dy="${-shift}">​</tspan>`;
    })
    .join('');
}

/** Rough text width, for laying out the legend without measuring. */
function textWidth(s: string, size: number): number {
  return s.length * size * 0.56;
}

/** Is the label a kind of quantity ("voltage") rather than a formula? */
function isKindLabel(a: PlotAxis, plot: PlotResult): boolean {
  return a === plot.y && plot.series.length > 1 && !plot.series.some((s) => s.label === a.label);
}

// ---- layout -----------------------------------------------------------------

/** Break text at spaces (never inside "(4.7 ± 0.1) kΩ") so each line fits `max` pixels. */
function wrap(text: string, max: number): string[] {
  const words = text.split(/ (?![^(]*\))(?!± )(?<!±)/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textWidth(next, SMALL) > max) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

export function layout(plot: PlotResult, width: number, height: number): Layout {
  const legendItems: { label: string; series: number; fit: boolean }[] = [];
  const many = plot.series.length > 1;
  plot.series.forEach((s, i) => {
    if (many) legendItems.push({ label: s.label, series: i, fit: false });
    if (plot.fits.some((f) => f.series === i)) legendItems.push({ label: many ? `fit to ${s.label}` : 'least-squares fit', series: i, fit: true });
  });
  if (!many && legendItems.length) legendItems.unshift({ label: plot.series[0].label, series: 0, fit: false });

  const tickW = Math.max(...plot.y.tickLabels.map((t) => textWidth(t, SMALL)));
  const left = Math.round(Math.max(48, tickW + 34));
  const right = width - 16;
  const top = 12;

  // Legend rows under the x axis title.
  const legend: Layout['legend'] = [];
  let lx = left;
  let row = 0;
  for (const it of legendItems) {
    const w = 28 + textWidth(it.label, SMALL) + 18;
    if (lx + w > right && lx > left) {
      row++;
      lx = left;
    }
    legend.push({ ...it, x: lx, y: row });
    lx += w;
  }
  const legendRows = legendItems.length ? row + 1 : 0;
  const notesText = plot.fits.flatMap((f) => {
    const who = many ? `Fit to ${plot.series[f.series].label}: ` : 'Fit: ';
    return [
      ...wrap(`${who}slope ${f.slope}, intercept ${f.intercept}`, right - left),
      ...wrap(`R² = ${f.r2}, n = ${f.n} points (least squares, standard uncertainties)`, right - left),
    ];
  });
  const extra = legendRows * LINE_H + notesText.length * LINE_H + (legendRows || notesText.length ? 8 : 0);
  const totalH = height + extra;
  const bottom = height - 46;
  const below = height + 4;
  legend.forEach((l) => (l.y = below + l.y * LINE_H + LINE_H / 2));
  const notes = notesText.map((text, i) => ({ text, y: below + legendRows * LINE_H + i * LINE_H + LINE_H / 2 }));

  const { min: x0, max: x1 } = plot.x;
  const { min: y0, max: y1 } = plot.y;
  const sx = (x: number) => left + ((x - x0) / (x1 - x0)) * (right - left);
  const sy = (y: number) => bottom - ((y - y0) / (y1 - y0)) * (bottom - top);
  const ix = (px: number) => x0 + ((px - left) / (right - left)) * (x1 - x0);
  return { width, height: totalH, left, top, right, bottom, sx, sy, ix, legend, notes };
}

// ---- drawing ----------------------------------------------------------------

const f1 = (n: number) => (Math.round(n * 10) / 10).toString();

/** Marker shape for series i: circle, square, triangle, diamond. */
export function marker(i: number, x: number, y: number, fill: string, ring: string): string {
  const common = `fill="${fill}" stroke="${ring}" stroke-width="2"`;
  switch (i % 4) {
    case 0:
      return `<circle cx="${f1(x)}" cy="${f1(y)}" r="4.5" ${common}/>`;
    case 1:
      return `<rect x="${f1(x - 4)}" y="${f1(y - 4)}" width="8" height="8" rx="1" ${common}/>`;
    case 2:
      return `<path d="M${f1(x)} ${f1(y - 5.5)}L${f1(x + 5)} ${f1(y + 3.5)}L${f1(x - 5)} ${f1(y + 3.5)}Z" ${common}/>`;
    default:
      return `<path d="M${f1(x)} ${f1(y - 5.5)}L${f1(x + 5.5)} ${f1(y)}L${f1(x)} ${f1(y + 5.5)}L${f1(x - 5.5)} ${f1(y)}Z" ${common}/>`;
  }
}

/** A polyline path with a break wherever a value is missing. */
function linePath(xs: number[], ys: number[], L: Layout): string {
  let d = '';
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    if (!Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) {
      pen = false;
      continue;
    }
    // Keep far-off values (near a pole) inside a sane pixel range.
    const py = Math.max(L.top - 1e4, Math.min(L.bottom + 1e4, L.sy(ys[i])));
    d += `${pen ? 'L' : 'M'}${f1(L.sx(xs[i]))} ${f1(py)}`;
    pen = true;
  }
  return d;
}

export interface SvgOptions {
  width: number;
  height: number;
  theme: PlotTheme;
  /** Unique id prefix (for the clip path) when several plots share a page. */
  id: string;
  /** Description for screen readers. */
  title?: string;
}

/** The whole plot as an SVG document. */
export function plotSvg(plot: PlotResult, o: SvgOptions): string {
  const L = layout(plot, o.width, o.height);
  const t = o.theme;
  const out: string[] = [];
  const clip = `${o.id}-clip`;
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${L.width}" height="${L.height}" viewBox="0 0 ${L.width} ${L.height}" ` +
      `font-family="${esc(FONT_FAMILY)}" font-size="${FONT}" role="img">`,
  );
  out.push(`<title>${esc(o.title ?? `Plot of ${plot.series.map((s) => s.label).join(', ')} against ${plot.x.label}`)}</title>`);
  out.push(`<rect width="100%" height="100%" fill="${t.surface}"/>`);
  out.push(`<defs><clipPath id="${clip}"><rect x="${L.left}" y="${L.top}" width="${L.right - L.left}" height="${L.bottom - L.top}"/></clipPath></defs>`);

  // Grid and ticks.
  const grid: string[] = [];
  const labels: string[] = [];
  plot.x.ticks.forEach((v, i) => {
    const x = f1(L.sx(v));
    grid.push(`M${x} ${L.top}V${L.bottom}`);
    labels.push(`<text x="${x}" y="${L.bottom + 17}" text-anchor="middle" fill="${t.muted}" font-size="${SMALL}">${esc(plot.x.tickLabels[i])}</text>`);
  });
  plot.y.ticks.forEach((v, i) => {
    const y = f1(L.sy(v));
    grid.push(`M${L.left} ${y}H${L.right}`);
    labels.push(`<text x="${L.left - 6}" y="${y}" dy="0.32em" text-anchor="end" fill="${t.muted}" font-size="${SMALL}">${esc(plot.y.tickLabels[i])}</text>`);
  });
  out.push(`<path d="${grid.join('')}" stroke="${t.grid}" stroke-width="1" fill="none"/>`);
  // Zero lines, when zero is inside the range, slightly stronger than the grid.
  const zero: string[] = [];
  if (plot.y.min < 0 && plot.y.max > 0) zero.push(`M${L.left} ${f1(L.sy(0))}H${L.right}`);
  if (plot.x.min < 0 && plot.x.max > 0) zero.push(`M${f1(L.sx(0))} ${L.top}V${L.bottom}`);
  if (zero.length) out.push(`<path d="${zero.join('')}" stroke="${t.axis}" stroke-width="1" fill="none"/>`);
  out.push(`<path d="M${L.left} ${L.top}V${L.bottom}H${L.right}" stroke="${t.axis}" stroke-width="1" fill="none"/>`);
  out.push(...labels);

  // Axis titles.
  const xTitle = tspans(plot.x.label, FONT) + (plot.x.unitLabel ? `<tspan> ${esc(plot.x.unitLabel)}</tspan>` : '');
  out.push(`<text x="${f1((L.left + L.right) / 2)}" y="${L.bottom + 38}" text-anchor="middle" fill="${t.text}">${xTitle}</text>`);
  const yTitle = tspans(plot.y.label, FONT, isKindLabel(plot.y, plot)) + (plot.y.unitLabel ? `<tspan> ${esc(plot.y.unitLabel)}</tspan>` : '');
  const ym = f1((L.top + L.bottom) / 2);
  out.push(`<text transform="translate(14 ${ym}) rotate(-90)" text-anchor="middle" dy="0.32em" fill="${t.text}">${yTitle}</text>`);

  // Data: lines first, then fits, then points on top.
  const color = (i: number) => t.series[i % t.series.length];
  out.push(`<g clip-path="url(#${clip})" fill="none" stroke-linejoin="round" stroke-linecap="round">`);
  plot.series.forEach((s, i) => {
    if (s.style === 'line') out.push(`<path d="${linePath(s.x, s.y, L)}" stroke="${color(i)}" stroke-width="2"/>`);
  });
  for (const f of plot.fits) {
    out.push(`<path d="M${f1(L.sx(f.x[0]))} ${f1(L.sy(f.y[0]))}L${f1(L.sx(f.x[1]))} ${f1(L.sy(f.y[1]))}" stroke="${color(f.series)}" stroke-width="2" stroke-dasharray="6 4"/>`);
  }
  out.push('</g>');
  plot.series.forEach((s, i) => {
    if (s.style !== 'points') return;
    const pts = s.x.map((x, k) => (Number.isFinite(x) && Number.isFinite(s.y[k]) ? marker(i, L.sx(x), L.sy(s.y[k]), color(i), t.surface) : ''));
    out.push(`<g>${pts.join('')}</g>`);
  });

  // Legend and fit results under the plot.
  for (const l of L.legend) {
    const c = color(l.series);
    const s = plot.series[l.series];
    const mid = l.x + 11;
    let sw: string;
    if (l.fit) sw = `<path d="M${l.x} ${l.y}h22" stroke="${c}" stroke-width="2" stroke-dasharray="6 4"/>`;
    else if (s.style === 'points') sw = marker(l.series, mid, l.y, c, t.surface);
    else sw = `<path d="M${l.x} ${l.y}h22" stroke="${c}" stroke-width="2"/>`;
    const text = l.fit ? `<tspan>${esc(l.label.replace(s.label, ''))}</tspan>${l.label.endsWith(s.label) && l.label !== s.label ? tspans(s.label, SMALL) : ''}` : tspans(l.label, SMALL);
    out.push(`${sw}<text x="${l.x + 28}" y="${l.y}" dy="0.32em" font-size="${SMALL}" fill="${t.text}">${text}</text>`);
  }
  for (const n of L.notes) {
    out.push(`<text x="${L.left}" y="${n.y}" dy="0.32em" font-size="${SMALL}" fill="${t.text}">${esc(n.text)}</text>`);
  }
  out.push('</svg>');
  return out.join('\n');
}

