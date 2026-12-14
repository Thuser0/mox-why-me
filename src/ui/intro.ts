import { button, el, focusHeading } from './dom';
import { scenario } from '../game/scenario';
import { appendRichText } from './rich-text';

export function renderIntro(root: HTMLElement, onStart: () => void): void {
  const intro = scenario.intro;
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'тетрадь техлида' }),
    el('h1', { text: intro.title }),
    el('p', { className: 'lead hand-lead', text: intro.tagline }),
  );
  const list = el('ol', { className: 'how' });
  for (const step of intro.how_to) list.append(el('li', { text: step }));
  const note = el('p', { className: 'nda-note' });
  appendRichText(note, intro.nda_note);
  const go = button(intro.start_button, {
    className: 'btn btn-go',
    attrs: { 'aria-label': intro.start_button },
  });
  go.addEventListener('click', onStart);
  root.append(list, note, go);
  focusHeading(root);
}

export function renderStarts(root: HTMLElement, onPick: (id: string) => void): void {
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'вы заказчик' }),
    el('h1', { text: scenario.intro.how_to[0] ?? 'Выберите стартовый запрос' }),
  );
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
  root.append(list);
  focusHeading(root);
}
