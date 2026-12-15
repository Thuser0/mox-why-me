import { button, el, focusHeading } from './dom';
import { scenario } from '../game/scenario';
import { decorSlot, handAccent } from './decor';
import { appendRichText } from './rich-text';

export function renderIntro(root: HTMLElement, onStart: () => void): void {
  const intro = scenario.intro;
  root.replaceChildren();
  const hero = el('section', { className: 'band band-blue torn-bottom' });
  const handheld = decorSlot('handheld', 'right');
  handheld.classList.add('decor-beside');
  hero.append(handheld, decorSlot('robot', 'right'));
  const copy = el('div', { className: 'band-copy' });
  copy.append(
    el('p', { className: 'kicker', text: 'игровой стенд' }),
    el('h1', { text: intro.title }),
    el('p', { className: 'lead', text: intro.tagline }),
  );
  hero.append(copy);
  const body = el('section', { className: 'band band-paper torn-top' });
  const list = el('ol', { className: 'how' });
  for (const step of intro.how_to) list.append(el('li', { text: step }));
  const note = el('p', { className: 'nda-note' });
  appendRichText(note, intro.nda_note);
  const go = button(intro.start_button, {
    className: 'btn btn-go',
    attrs: { 'aria-label': intro.start_button },
  });
  go.addEventListener('click', onStart);
  const cta = el('div', { className: 'cta-row' });
  cta.append(go, handAccent());
  body.append(list, note, cta);
  root.append(hero, body);
  focusHeading(root);
}

export function renderStarts(root: HTMLElement, onPick: (id: string) => void): void {
  root.replaceChildren();
  const hero = el('section', { className: 'band band-gray torn-bottom' });
  hero.append(decorSlot('handheld', 'right'));
  const copy = el('div', { className: 'band-copy' });
  copy.append(
    el('p', { className: 'kicker', text: 'вы заказчик' }),
    el('h1', { text: scenario.intro.how_to[0] ?? 'Выберите стартовый запрос' }),
  );
  hero.append(copy);
  root.append(hero);
  const list = el('div', { className: 'choice-list' });
  for (const start of scenario.starts) {
    const card = button('', {
      className: 'choice',
      attrs: { 'aria-label': `Стартовый запрос: ${start.title}` },
    });
    const quote = el('span', { className: 'choice-quote' });
    appendRichText(quote, start.client_text);
    card.append(el('strong', { text: start.title }), quote);
    card.addEventListener('click', () => onPick(start.id));
    list.append(card);
  }
  const sheet = el('div', { className: 'band band-paper torn-top' });
  sheet.append(list);
  root.append(sheet);
  focusHeading(root);
}
