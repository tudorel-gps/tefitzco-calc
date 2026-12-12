// A plot under a "plot ..." line: the SVG, the cursor readout and the export
// buttons.

import { axisValueText, type FormatSettings, type PlotResult } from './engine';
import { plotSvg, layout, marker, LIGHT, type PlotTheme } from './plotsvg';
import { fill, type Words } from './i18n';

export interface PlotEnv {
  settings: () => FormatSettings;
  theme: () => PlotTheme;
  words: () => Words;
  /** Line number (1-based), for file names and labels. */
  lineNumber: () => number;
  /** Fixed size for printing, or undefined for the screen. */
  printSize: () => { width: number; height: number } | undefined;
  download: (blob: Blob, name: string) => void;
}

export interface PlotView {
  box: HTMLElement;
  show(plot: PlotResult | undefined): void;
  /** Redraw after a change of size, theme or language. */
  redraw(): void;
  relabel(): void;
}

const NS = 'http://www.w3.org/2000/svg';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  return e;
}

/** Value of a line series at x, by straight-line interpolation (NaN in a gap). */
export function interpolate(xs: number[], ys: number[], x: number): number {
  for (let k = 0; k < xs.length - 1; k++) {
    if (x >= xs[k] && x <= xs[k + 1]) {
      const span = xs[k + 1] - xs[k];
      return span === 0 ? ys[k] : ys[k] + ((ys[k + 1] - ys[k]) * (x - xs[k])) / span;
    }
  }
  return NaN;
}

export function createPlotView(env: PlotEnv): PlotView {
  const box = el('div', 'plot-box');
  const view = el('div', 'plot-view');
  view.tabIndex = 0;
  view.setAttribute('role', 'group');
  const readout = el('div', 'readout');
  readout.setAttribute('aria-live', 'polite');
  const bar = el('div', 'plot-bar');
  const svgBtn = el('button', 'small-btn');
  const pngBtn = el('button', 'small-btn');
  svgBtn.type = pngBtn.type = 'button';
  bar.append(svgBtn, pngBtn);
  box.append(view, readout, bar);

  let plot: PlotResult | undefined;
  let shown = '';
  let cursorX: number | undefined;

  const size = () => env.printSize() ?? (() => {
    const width = Math.max(300, Math.min(880, Math.floor(box.clientWidth || 640)));
    return { width, height: width < 520 ? 280 : 360 };
  })();

  function relabel() {
    const w = env.words();
    svgBtn.textContent = w.exportSvg;
    pngBtn.textContent = w.exportPng;
    view.setAttribute('aria-label', fill(w.plotLabel, { n: env.lineNumber() }));
    if (cursorX === undefined) readout.textContent = plot ? w.plotHint : "";
  }

  function draw(force = false) {
    if (!plot) {
      if (shown) {
        view.replaceChildren();
        readout.textContent = '';
        shown = '';
      }
      return;
    }
    const s = size();
    const theme = env.theme();
    const key = JSON.stringify([plot, s, theme.surface]);
    if (key === shown && !force) return;
    view.innerHTML = plotSvg(plot, { ...s, theme, id: `plot${env.lineNumber()}` });
    shown = key;
    cursorX = undefined;
    readout.textContent = env.words().plotHint;
  }

  function clearCursor() {
    view.querySelector('.cursor')?.remove();
  }

  function showAt(x: number) {
    const svg = view.querySelector('svg');
    if (!plot || !svg) return;
    const s = size();
    const L = layout(plot, s.width, s.height);
    x = Math.min(plot.x.max, Math.max(plot.x.min, x));
    cursorX = x;
    clearCursor();
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'cursor');
    const t = env.theme();
    const px = L.sx(x);
    let html = `<path d="M${px} ${L.top}V${L.bottom}" stroke="${t.muted}" stroke-width="1" stroke-dasharray="3 3"/>`;
    const parts: string[] = [];
    const settings = env.settings();
    plot.series.forEach((ser, i) => {
      const color = t.series[i % t.series.length];
      if (ser.style === 'line') {
        const y = interpolate(ser.x, ser.y, x);
        if (Number.isFinite(y) && y >= plot!.y.min && y <= plot!.y.max) {
          html += `<circle cx="${px}" cy="${L.sy(y)}" r="4" fill="${color}" stroke="${t.surface}" stroke-width="2"/>`;
        }
        parts.push(`${ser.label} = ${axisValueText(plot!.y, y, settings)}`);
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
        parts.push(`${ser.label} = ${axisValueText(plot!.y, ser.y[best], settings)} @ ${plot!.x.label} = ${axisValueText(plot!.x, ser.x[best], settings)}`);
      }
    });
    g.innerHTML = html;
    svg.append(g);
    const allPoints = plot.series.every((p) => p.style === 'points');
    const lead = allPoints ? '' : `${plot.x.label} = ${axisValueText(plot.x, x, settings)}  ·  `;
    readout.textContent = lead + parts.join('  ·  ');
  }

  view.addEventListener('pointermove', (e) => {
    const svg = view.querySelector('svg');
    if (!plot || !svg) return;
    const rect = svg.getBoundingClientRect();
    const s = size();
    const L = layout(plot, s.width, s.height);
    const px = ((e.clientX - rect.left) * s.width) / rect.width;
    const py = ((e.clientY - rect.top) * L.height) / rect.height;
    if (px < L.left || px > L.right || py < L.top || py > L.bottom) return;
    showAt(L.ix(px));
  });
  view.addEventListener('pointerleave', clearCursor);
  view.addEventListener('blur', clearCursor);
  view.addEventListener('keydown', (e) => {
    if (!plot || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End')) return;
    e.preventDefault();
    if (e.key === 'Home') return showAt(plot.x.min);
    if (e.key === 'End') return showAt(plot.x.max);
    const step = (plot.x.max - plot.x.min) / (e.shiftKey ? 10 : 100);
    const start = cursorX ?? (plot.x.min + plot.x.max) / 2;
    showAt(start + (e.key === 'ArrowRight' ? step : -step));
  });

  function exportPlot(kind: 'svg' | 'png') {
    if (!plot) return;
    // Exports always use the light theme on white: they usually end up in a report.
    const svg = plotSvg(plot, { width: 720, height: 420, theme: LIGHT, id: 'plot' });
    const name = `tefitzco-plot-line-${env.lineNumber()}`;
    if (kind === 'svg') {
      env.download(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${svg}`], { type: 'image/svg+xml' }), `${name}.svg`);
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.addEventListener('load', () => {
      const scale = 2; // sharp on high-density screens and in print
      const canvas = el('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d')!;
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => b && env.download(b, `${name}.png`), 'image/png');
    });
    img.src = url;
  }
  svgBtn.addEventListener('click', () => exportPlot('svg'));
  pngBtn.addEventListener('click', () => exportPlot('png'));

  return {
    box,
    show(p) {
      plot = p;
      box.hidden = !p;
      draw();
      relabel();
    },
    redraw() {
      draw(true);
    },
    relabel,
  };
}
