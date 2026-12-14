import type { Estimate } from '../game/types';
import { el, svgEl } from './dom';
import { prefersReducedMotion } from './motion';
import { sketchHatch, sketchNode } from './sketch';

const ROWS: Array<{ key: 'agent_h' | 'misha_h' | 'waits_h' | 'total_h'; name: string; text: keyof Estimate; tone: string }> = [
  { key: 'agent_h', name: 'Агент', text: 'agent', tone: 'tone-agent' },
  { key: 'misha_h', name: 'Миша', text: 'misha', tone: 'tone-misha' },
  { key: 'waits_h', name: 'Ожидания', text: 'waits', tone: 'tone-waits' },
  { key: 'total_h', name: 'Реальный срок', text: 'real_date', tone: 'tone-real' },
];

const HATCH: Record<string, string> = {
  'tone-agent': '#1d1d1f',
  'tone-misha': '#1f5fbf',
  'tone-waits': '#d6342c',
  'tone-real': '#1d1d1f',
};

const BAR_W = 280;

let hatchSeq = 0;

function widthFor(value: number, max: number): string {
  if (value <= 0 || max <= 0) return '0%';
  return `${Math.max(8, Math.min(100, (value / max) * 100))}%`;
}

function units(widthPct: string): string {
  const parsed = Number.parseFloat(widthPct);
  if (!Number.isFinite(parsed)) return '0';
  return String(Math.max(0, Math.min(BAR_W, (parsed / 100) * BAR_W)));
}

export function renderBars(host: HTMLElement, estimate: Estimate, previous?: Estimate, delta?: string): () => void {
  host.replaceChildren();
  const reduced = prefersReducedMotion();
  const max = Math.max(estimate.agent_h, estimate.misha_h, estimate.waits_h, estimate.total_h, previous?.total_h ?? 0, 1);
  const box = el('div', { className: 'bars' });
  const jobs: Animation[] = [];

  for (const row of ROWS) {
    const line = el('div', { className: `bar ${row.tone}` });
    const label = el('div', { className: 'bar-label' });
    const values = el('span', { className: 'bar-values' });
    const nextText = String(estimate[row.text]);
    const prevText = previous ? String(previous[row.text]) : '';
    if (previous && prevText !== nextText) {
      values.append(el('s', { className: 'bar-old', text: prevText }), el('strong', { text: nextText }));
    } else {
      values.append(el('strong', { text: nextText }));
    }
    label.append(el('span', { text: row.name }), values);
    const from = previous ? widthFor(previous[row.key], max) : '0%';
    const to = widthFor(estimate[row.key], max);
    const svg = svgEl('svg', {
      class: 'bar-svg',
      viewBox: `0 0 ${BAR_W} 22`,
      preserveAspectRatio: 'none',
      'aria-hidden': 'true',
    });
    const outline = sketchNode('box', 1.5, 1.5, BAR_W - 3, 19, 40 + hatchSeq, 0.45);
    for (const pair of outline.strokes) {
      pair.forEach((d, pass) => {
        svg.append(
          svgEl('path', {
            d,
            fill: 'none',
            stroke: '#1d1d1f',
            'stroke-width': pass === 0 ? '1.5' : '1',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
          }),
        );
      });
    }
    const clipId = `hatch-${++hatchSeq}`;
    const defs = svgEl('defs');
    const clip = svgEl('clipPath', { id: clipId });
    const rect = svgEl('rect', { x: '2', y: '3', height: '16' });
    rect.setAttribute('width', units(reduced ? to : from));
    clip.append(rect);
    defs.append(clip);
    const [hatchA, hatchB] = sketchHatch(0, 1, BAR_W, 20, hatchSeq * 13, 8);
    const group = svgEl('g', { 'clip-path': `url(#${clipId})` });
    const hatchColor = HATCH[row.tone] ?? '#1d1d1f';
    for (const d of [hatchA, hatchB]) {
      group.append(
        svgEl('path', {
          d,
          fill: 'none',
          stroke: hatchColor,
          'stroke-width': '1.25',
          'stroke-linecap': 'round',
        }),
      );
    }
    svg.append(defs, group);
    line.append(label, svg);
    line.setAttribute('aria-label', `${row.name}: ${nextText}`);
    box.append(line);
    if (!reduced) {
      const job = rect.animate([{ width: units(from) }, { width: units(to) }], {
        duration: 560,
        easing: 'ease',
        fill: 'forwards',
      });
      jobs.push(job);
    }
  }

  host.append(box);
  if (!previous) {
    const row = el('div', { className: 'stamp-row' });
    row.append(el('p', { className: 'stamp', text: 'ОЦЕНЕНО' }));
    host.append(row);
  }
  if (delta) host.append(el('p', { className: 'delta', text: delta }));
  host.append(el('p', { className: 'bar-note', text: 'Код — часы. Срок — доступы.' }));
  return () => {
    for (const job of jobs) job.cancel();
  };
}
