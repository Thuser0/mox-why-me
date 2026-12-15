import { stackHonesty, stackItems } from '../content/stack';
import { decorSlot } from './decor';
import { el, focusHeading } from './dom';

export function renderStack(root: HTMLElement): void {
  root.replaceChildren();
  const hero = el('header', { className: 'band band-blue torn-bottom page-hero' });
  hero.append(decorSlot('handheld', 'right'));
  const copy = el('div', { className: 'band-copy' });
  copy.append(el('p', { className: 'kicker', text: 'Из чего собрано' }), el('h1', { text: 'Стек' }));
  hero.append(copy);
  root.append(hero);
  const stack = el('div', { className: 'stack' });
  for (const item of stackItems) {
    const card = el('section', { className: 'card' });
    card.append(el('h2', { text: item.title }), el('p', { text: item.text }));
    stack.append(card);
  }
  const note = el('section', { className: 'card note' });
  note.append(el('h2', { text: 'Честно' }), el('p', { text: stackHonesty }));
  const sheet = el('div', { className: 'band band-paper torn-top page-body' });
  sheet.append(stack, note);
  root.append(sheet);
  focusHeading(root);
}
