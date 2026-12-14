import { el } from './dom';

export function createConsole(title: string): { frame: HTMLElement; body: HTMLElement } {
  const frame = el('section', { className: 'console' });
  const bar = el('div', { className: 'console-bar', attrs: { 'aria-hidden': 'true' } });
  bar.append(el('i'), el('i'), el('i'), el('span', { text: title }));
  const body = el('div', { className: 'console-body' });
  frame.append(bar, body);
  return { frame, body };
}
