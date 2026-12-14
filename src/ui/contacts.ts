import { el, focusHeading } from './dom';

export function renderContacts(root: HTMLElement): void {
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'Написать' }),
    el('h1', { text: 'Контакты' }),
    el('p', {
      className: 'lead',
      text: 'Пишите в Telegram или на почту — отвечу.',
    }),
  );
  const list = el('ul', { className: 'contacts' });
  const items: ReadonlyArray<readonly [string, string, string]> = [
    ['Telegram', '@thetheserthuserwar', 'https://t.me/thetheserthuserwar'],
    ['Email', 'mishamal2013@gmail.com', 'mailto:mishamal2013@gmail.com'],
  ];
  for (const [name, value, href] of items) {
    const item = el('li');
    const attrs: Record<string, string> = { href };
    if (href.startsWith('https://')) {
      attrs.target = '_blank';
      attrs.rel = 'noopener noreferrer';
    }
    const link = el('a', { attrs });
    link.append(el('strong', { text: value }));
    item.append(el('span', { className: 'muted', text: name }), link);
    list.append(item);
  }
  root.append(list);
  focusHeading(root);
}
