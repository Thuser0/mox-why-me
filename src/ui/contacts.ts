import { el, focusHeading } from './dom';

export function renderContacts(root: HTMLElement): void {
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'Написать' }),
    el('h1', { text: 'Контакты' }),
    el('p', {
      className: 'lead',
      text: 'Боевые контакты стоят заглушкой и будут заменены перед публикацией.',
    }),
  );
  const list = el('ul', { className: 'contacts' });
  for (const [name, value] of [
    ['Telegram', '@TODO'],
    ['Email', 'TODO'],
  ] as const) {
    const item = el('li');
    item.append(el('span', { className: 'muted', text: name }), el('strong', { text: value }));
    list.append(item);
  }
  root.append(list);
  focusHeading(root);
}
