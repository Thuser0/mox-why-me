import { contacts } from '../content/contacts';
import { el, focusHeading } from './dom';

export function renderContacts(root: HTMLElement): void {
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'Написать' }),
    el('h1', { text: 'Контакты' }),
    el('p', { className: 'lead', text: 'Пишите в Telegram или на почту — отвечу.' }),
  );
  const row = el('div', { className: 'contact-row' });
  for (const contact of contacts) {
    const attrs: Record<string, string> = { href: contact.href };
    if (contact.href.startsWith('https://')) {
      attrs.target = '_blank';
      attrs.rel = 'noopener noreferrer';
    }
    const link = el('a', { className: 'btn btn-contact', attrs });
    link.append(el('span', { className: 'muted', text: contact.name }), el('strong', { text: contact.label }));
    row.append(link);
  }
  root.append(row);
  focusHeading(root);
}
