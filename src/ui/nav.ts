import { el } from './dom';

export interface NavLink {
  href: string;
  label: string;
  current: boolean;
}

export function createNav(items: NavLink[]): HTMLElement {
  const nav = el('nav', { className: 'nav', attrs: { 'aria-label': 'Разделы' } });
  for (const item of items) {
    const link = el('a', { text: item.label, attrs: { href: item.href } });
    if (item.current) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
  return nav;
}
