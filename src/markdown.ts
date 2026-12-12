// Export a notebook as Markdown: notes as text, headings as headings, each calculation as display
// math ($$ ... $$, which GitHub, GitLab, Obsidian, Typora, VS Code and pandoc
// render), tables as Markdown tables, plots as embedded SVG images.

import type { LineResult, PlotResult } from './engine';
import type { NotebookDoc } from './doc';

export interface MarkdownOptions {
  /** Turn a plot into an SVG document (light theme). */
  plotSvg: (plot: PlotResult) => string;
  /** Words in the chosen language. */
  words: { error: string; line: string; plotOf: string };
  /** Date as shown in the report ("12 December 2026"). */
  formatDate: (iso: string) => string;
}

function cell(text: string): string {
  return text.replace(/\|/g, '\\|');
}

function base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function toMarkdown(doc: NotebookDoc, results: LineResult[], o: MarkdownOptions): string {
  const out: string[] = [];
  if (doc.title) out.push(`# ${doc.title}`, '');
  const byline = [doc.author, doc.date ? o.formatDate(doc.date) : ''].filter(Boolean).join(' · ');
  if (byline) out.push(`*${byline}*`, '');

  results.forEach((r, i) => {
    const block: string[] = [];
    if (r.kind === 'empty') return;
    if (r.kind === 'note') {
      if (r.note) block.push(r.note);
    } else if (r.kind === 'heading') {
      block.push(`${'#'.repeat((r.level ?? 1) + 1)} ${r.note ?? ''}`);
    } else {
      const tex = (doc.steps[i] && r.texSteps) || r.tex;
      if (tex) block.push(`$$\n${tex}\n$$${r.comment ? `\n*${r.comment}*` : ''}`);
      if (r.table) {
        const t = r.table;
        block.push(
          [
            `| ${t.headers.map((h) => `$${cell(h)}$`).join(' | ')} |`,
            `| ${t.headers.map(() => '---:').join(' | ')} |`,
            ...t.rows.map((row) => `| ${row.map(cell).join(' | ')}${row.length < t.headers.length ? ' |'.repeat(t.headers.length - row.length) : ''} |`),
          ].join('\n'),
        );
      }
      if (r.plot) {
        const alt = `${o.words.plotOf} ${r.plot.series.map((s) => s.label).join(', ')}`;
        block.push(`![${alt.replace(/[[\]]/g, '')}](data:image/svg+xml;base64,${base64(o.plotSvg(r.plot))})`);
      }
      if (r.error) block.push(`> **${o.words.error} (${o.words.line} ${i + 1}):** \`${doc.lines[i].trim()}\` — ${r.error}`);
    }
    if (block.length) out.push(...block, '');
  });
  return `${out.join('\n').trim()}\n`;
}
