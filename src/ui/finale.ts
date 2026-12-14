import { contacts } from '../content/contacts';
import { profile } from '../content/profile';
import { statFallbacks } from '../content/stats';
import { worklogLink } from '../content/workflow';
import { loadWorklogStats } from '../game/worklog';
import { showBadge } from './badge';
import { createConsole } from './console';
import { button, el } from './dom';
import { makeBag, prefersReducedMotion } from './motion';

const PIPELINE = [
  ['Миша', 'ТЗ, архитектура'],
  ['Cursor Agent', 'код'],
  ['Миша', 'ревью'],
  ['Тесты', 'vitest + pytest'],
  ['Деплой', 'Vercel'],
] as const;

export function mountFinale(root: HTMLElement, reasonOpen: boolean, onReason: () => void, onReplay: () => void): () => void {
  const bag = makeBag();
  const reduced = prefersReducedMotion();
  root.replaceChildren();
  const { frame, body } = createConsole('ops://сдача');
  body.append(
    el('p', { className: 'kicker', text: 'смена закрыта' }),
    el('h1', { text: 'Как это собрано' }),
    el('p', {
      className: 'lead',
      text: 'Миша держит архитектуру и разговор с клиентом. Код пишет агент. В прод уходит только после ревью.',
    }),
  );

  const pipe = el('ol', { className: 'pipeline' });
  PIPELINE.forEach(([who, what], index) => {
    const item = el('li', { className: 'step' });
    item.style.animationDelay = reduced ? '0s' : `${index * 0.12}s`;
    item.append(el('span', { className: 'step-who', text: who }), el('span', { className: 'step-what', text: what }));
    pipe.append(item);
  });
  body.append(pipe);

  const stats = loadWorklogStats();
  const grid = el('div', { className: 'counters' });
  const cards: Array<{ node: HTMLElement; value: number }> = [];
  const addCounter = (label: string, value: number) => {
    const card = el('article', { className: 'counter-card' });
    const num = el('p', { className: 'counter-num', text: reduced ? String(value) : '0' });
    card.append(num, el('p', { className: 'counter-label', text: label }));
    grid.append(card);
    cards.push({ node: num, value });
  };
  addCounter('этапов в логе', stats.stages);
  addCounter('минут по этапам', Math.round(stats.minutes));
  addCounter('тестов в репозитории', stats.tests);
  addCounter('моделей', stats.models.length);
  body.append(grid);
  const models = el('div', { className: 'model-row' });
  for (const model of stats.models) models.append(el('span', { className: 'model-chip', text: model }));
  body.append(models);
  const fromLog = stats.origin.stages === 'worklog';
  body.append(
    el('p', {
      className: 'stat-note',
      text: fromLog
        ? `Этапы, модели и минуты — из AI_WORKLOG.md.${stats.origin.tests === 'fallback' ? ` Тестов в логе нет, стоит число этой версии: ${statFallbacks.tests}.` : ''}`
        : 'Лог не разобрался, на экране запасные числа.',
    }),
  );

  const links = el('div', { className: 'finale-links' });
  links.append(
    el('a', { className: 'text-link', text: 'AI Workflow', attrs: { href: '#/workflow' } }),
    el('a', { className: 'text-link', text: 'Стек', attrs: { href: '#/stack' } }),
    el('a', { className: 'text-link', text: worklogLink.label, attrs: { href: worklogLink.href } }),
  );
  body.append(
    el('p', {
      className: 'lead',
      text: 'Промпт на этап, ревью диффа, тесты. Где агент ошибся — поправлено следующим промптом, не ночной правкой вслепую.',
    }),
    links,
  );

  const contactRow = el('div', { className: 'contact-row' });
  for (const contact of contacts) {
    const attrs: Record<string, string> = { href: contact.href };
    if (contact.href.startsWith('https://')) {
      attrs.target = '_blank';
      attrs.rel = 'noopener noreferrer';
    }
    const link = el('a', { className: 'btn btn-contact', attrs });
    link.append(el('span', { className: 'muted', text: contact.name }), el('strong', { text: contact.label }));
    contactRow.append(link);
  }
  body.append(contactRow);

  const about = el('details', { className: 'about' });
  about.append(el('summary', { text: profile.title }));
  for (const paragraph of profile.paragraphs) about.append(el('p', { text: paragraph }));
  body.append(about);

  const replay = button('Сыграть ещё', {
    className: 'btn btn-go',
    attrs: { 'aria-label': 'Сыграть ещё, взять следующий запрос' },
  });
  replay.addEventListener('click', onReplay);
  body.append(replay);
  root.append(frame);

  if (!reduced) {
    const start = performance.now();
    let frameId = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      const eased = 1 - (1 - t) ** 3;
      for (const card of cards) card.node.textContent = String(Math.round(card.value * eased));
      if (t < 1) frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    bag.add(() => cancelAnimationFrame(frameId));
  }

  if (!reasonOpen) {
    onReason();
    const remove = showBadge(2);
    bag.add(remove);
  }
  return () => bag.flush();
}
