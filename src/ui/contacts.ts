import { contacts } from '../content/contacts';
import { decorSlot } from './decor';
import { el, focusHeading } from './dom';

export function renderContacts(root: HTMLElement): void {
  root.replaceChildren();
  const hero = el('header', { className: 'band band-blue torn-bottom page-hero' });
  hero.append(decorSlot('robot', 'right'));
  const copy = el('div', { className: 'band-copy' });
  copy.append(
    el('p', { className: 'kicker', text: 'куда писать' }),
    el('h1', { text: 'Контакты' }),
    el('p', { className: 'lead', text: 'Telegram или почта. Отвечаю сам.' }),
  );
  hero.append(copy);
  root.append(hero);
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
  const sheet = el('div', { className: 'band band-paper torn-top page-body' });
  sheet.append(row, portfolioQr());
  root.append(sheet);
  focusHeading(root);
}

export function portfolioQr(): HTMLAnchorElement {
  const link = el('a', {
    className: 'portfolio-qr',
    attrs: { href: '/portfolio.pdf', target: '_blank', rel: 'noopener noreferrer' },
  });
  const img = el('img', {
    attrs: {
      src: '/portfolio-qr.png',
      alt: 'QR-код портфолио',
      width: '132',
      height: '132',
    },
  });
  link.append(img, el('span', { text: 'Портфолио, PDF' }));
  return link;
}
