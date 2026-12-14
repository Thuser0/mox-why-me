import { el } from './dom';

export function createConsole(title: string): { frame: HTMLElement; body: HTMLElement } {
  const frame = el('section', { className: 'sheet' });
  const bar = el('div', { className: 'sheet-head' });
  bar.append(el('span', { className: 'sheet-title', text: title }));
  const body = el('div', { className: 'sheet-body' });
  frame.append(bar, body);
  return { frame, body };
}
