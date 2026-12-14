import { el } from './dom';

export function renderMeter(host: HTMLElement, value: number, label: string): void {
  host.replaceChildren();
  const meter = el('div', {
    className: 'meter',
    attrs: {
      role: 'meter',
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-valuenow': String(Math.round(value)),
      'aria-label': `Метр невозможности: ${label}`,
    },
  });
  const track = el('div', { className: 'meter-track' });
  const fill = el('div', { className: 'meter-fill' });
  fill.style.width = `${Math.max(0, Math.min(100, value))}%`;
  track.append(fill);
  meter.append(el('span', { className: 'meter-label', text: label }), track);
  host.append(meter);
}
