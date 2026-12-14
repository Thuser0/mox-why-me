import { contacts } from '../content/contacts';
import { el, focusHeading } from './dom';

export function renderContacts(root: HTMLElement): void {
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'куда писать' }),
    el('h1', { text: 'Контакты' }),
    el('p', { className: 'lead', text: 'Telegram или почта. Отвечаю сам.' }),
  );
  const row = el('div', { className: 'contact-row' });
  for (const contact of contacts) {
    const attrs: Record<string, string> = { href: contact.href };
    if (contact.href.startsWith('https://')) {
      attrs.target = '_blank';
      attrs.rel = 'noopener noreferrer';
    }
    const link = el('a', { className: 'torn-card', attrs });
    link.append(el('span', { className: 'muted', text: contact.name }), el('strong', { text: contact.label }));
    row.append(link);
  }
  root.append(row);
  focusHeading(root);
}
