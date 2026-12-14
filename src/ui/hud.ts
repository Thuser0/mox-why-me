import { REASONS } from '../game/reasons';
import { el } from './dom';

export function renderHud(host: HTMLElement, reasons: readonly boolean[]): void {
  const filled = reasons.filter(Boolean).length;
  host.replaceChildren();
  const list = el('ol', {
    className: 'hud-slots',
    attrs: { 'aria-label': `Причины работать вместе: ${filled} из 3` },
  });
  REASONS.forEach((reason, index) => {
    const on = reasons[index] === true;
    const item = el('li', { className: on ? 'is-on' : 'is-off' });
    item.title = reason.title;
    item.append(el('span', { className: 'hud-mark', text: on ? reason.short : String(index + 1).padStart(2, '0') }));
    list.append(item);
  });
  host.append(list);
}
