import type { Estimate } from '../game/types';
import { el } from './dom';
import { prefersReducedMotion } from './motion';

const ROWS: Array<{ key: 'agent_h' | 'misha_h' | 'waits_h' | 'total_h'; name: string; text: keyof Estimate; tone: string }> = [
  { key: 'agent_h', name: 'Агент', text: 'agent', tone: 'tone-agent' },
  { key: 'misha_h', name: 'Миша', text: 'misha', tone: 'tone-misha' },
  { key: 'waits_h', name: 'Ожидания', text: 'waits', tone: 'tone-waits' },
  { key: 'total_h', name: 'Реальный срок', text: 'real_date', tone: 'tone-real' },
];

function widthFor(value: number, max: number): string {
  if (value <= 0 || max <= 0) return '0%';
  return `${Math.max(8, Math.min(100, (value / max) * 100))}%`;
}

export function renderBars(host: HTMLElement, estimate: Estimate, previous?: Estimate, delta?: string): () => void {
  host.replaceChildren();
  const reduced = prefersReducedMotion();
  const max = Math.max(estimate.agent_h, estimate.misha_h, estimate.waits_h, estimate.total_h, previous?.total_h ?? 0, 1);
  const box = el('div', { className: 'bars' });
  const fills: Array<{ fill: HTMLElement; next: string }> = [];
  for (const row of ROWS) {
    const line = el('div', { className: 'bar' });
    const label = el('div', { className: 'bar-label' });
    label.append(el('span', { text: row.name }), el('strong', { text: String(estimate[row.text]) }));
    const track = el('div', { className: 'bar-track', attrs: { 'aria-hidden': 'true' } });
    const fill = el('div', { className: `bar-fill ${row.tone}` });
    const from = previous ? widthFor(previous[row.key], max) : '0%';
    const to = widthFor(estimate[row.key], max);
    fill.style.width = reduced ? to : from;
    track.append(fill);
    line.append(label, track);
    line.setAttribute('aria-label', `${row.name}: ${String(estimate[row.text])}`);
    box.append(line);
    fills.push({ fill, next: to });
  }
  host.append(box);
  if (delta) host.append(el('p', { className: 'delta', text: delta }));
  host.append(el('p', { className: 'bar-note', text: 'Код — часы. Срок — доступы.' }));
  if (reduced || !previous) {
    if (!reduced && !previous) {
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          for (const item of fills) item.fill.style.width = item.next;
        });
      });
      return () => cancelAnimationFrame(frame);
    }
    return () => undefined;
  }
  const frame = requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      for (const item of fills) item.fill.style.width = item.next;
    });
  });
  return () => cancelAnimationFrame(frame);
}
