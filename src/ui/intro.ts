import { button, el } from './dom';
import { createConsole } from './console';

export function mountIntro(root: HTMLElement, onStart: () => void): () => void {
  root.replaceChildren();
  const { frame, body } = createConsole('ops://misha');
  const hero = el('div', { className: 'hero' });
  const radar = el('div', { className: 'radar', attrs: { 'aria-hidden': 'true' } });
  radar.append(el('span'), el('span'));
  hero.append(
    radar,
    el('p', { className: 'kicker', text: 'симулятор техлида' }),
    el('h1', { className: 'hero-title', text: 'Нужно было вчера' }),
    el('p', {
      className: 'hero-sub',
      text: 'Симулятор техлида. Клиенты атакуют — твоя задача не паниковать, а спроектировать.',
    }),
    el('p', {
      className: 'hero-by',
      text: 'Михаил Маляренко · проектирует контур, Cursor-агент пишет код, он ревьюит.',
    }),
    button('Принять огонь', { className: 'btn btn-go', attrs: { 'aria-label': 'Принять огонь и начать смену' } }),
  );
  const start = hero.querySelector('button');
  start?.addEventListener('click', onStart);
  body.append(hero);
  root.append(frame);
  return () => undefined;
}
