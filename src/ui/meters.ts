import type { Meters } from '../scenario/types';
import { el } from './dom';

const LABELS: { key: keyof Meters; label: string }[] = [
  { key: 'budget', label: 'Бюджет' },
  { key: 'time', label: 'Срок' },
  { key: 'risk', label: 'Риск' },
  { key: 'quality', label: 'Качество' },
];

export function renderMeters(container: HTMLElement, meters: Meters): void {
  container.replaceChildren();
  const grid = el('div', {
    className: 'meters',
    attrs: { role: 'group', 'aria-label': 'Показатели проекта' },
  });
  for (const item of LABELS) {
    const value = meters[item.key];
    const meter = el('div', {
      className: 'meter',
      attrs: {
        role: 'meter',
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': String(value),
        'aria-label': item.label,
      },
    });
    const top = el('div', { className: 'meter-top' });
    top.append(el('span', { text: item.label }), el('span', { className: 'meter-value', text: String(value) }));
    const track = el('div', { className: 'meter-track' });
    const fill = el('span', { className: 'meter-fill' });
    fill.style.width = `${value}%`;
    track.append(fill);
    meter.append(top, track);
    grid.append(meter);
  }
  container.append(
    grid,
    el('p', {
      className: 'meter-hint',
      text: 'Риск лучше держать низким. Остальные шкалы — чем выше, тем спокойнее сдача.',
    }),
  );
}
