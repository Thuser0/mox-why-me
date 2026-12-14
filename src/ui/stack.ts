import { stackHonesty, stackItems } from '../content/stack';
import { el, focusHeading } from './dom';

export function renderStack(root: HTMLElement): void {
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'Из чего собрано' }),
    el('h1', { text: 'Стек' }),
  );
  const stack = el('div', { className: 'stack' });
  for (const item of stackItems) {
    const card = el('section', { className: 'card' });
    card.append(el('h2', { text: item.title }), el('p', { text: item.text }));
    stack.append(card);
  }
  const note = el('section', { className: 'card note' });
  note.append(el('h2', { text: 'Честно' }), el('p', { text: stackHonesty }));
  root.append(stack, note);
  focusHeading(root);
}
