import { contacts } from '../content/contacts';
import { profile } from '../content/profile';
import { statFallbacks } from '../content/stats';
import { worklogLink } from '../content/workflow';
import { loadWorklogStats } from '../game/worklog';
import { showBadge } from './badge';
import { createConsole } from './console';
import { button, el, svgEl } from './dom';
import { makeBag, prefersReducedMotion } from './motion';
import { seedFrom, sketchArrowhead, sketchEllipse, sketchNode, sketchSegment } from './sketch';

const PIPELINE = [
  ['Миша', 'ТЗ и архитектура'],
  ['Cursor Agent', 'код'],
  ['Миша', 'ревью'],
  ['Тесты', 'vitest + pytest'],
  ['Деплой', 'Vercel'],
] as const;

function inkPaths(root: SVGElement, pair: readonly string[], color: string): void {
  pair.forEach((d, pass) => {
    root.append(
      svgEl('path', {
        d,
        fill: 'none',
        stroke: color,
        'stroke-width': pass === 0 ? '1.7' : '1.1',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
  });
}

function stepFrame(who: string, what: string): SVGSVGElement {
  const root = svgEl('svg', {
    viewBox: '0 0 160 72',
    class: 'step-frame',
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });
  const color = who === 'Cursor Agent' ? '#1f5fbf' : '#1d1d1f';
  for (const pair of sketchNode('box', 2, 2, 156, 68, seedFrom(`${who}:${what}`), 1.05).strokes) inkPaths(root, pair, color);
  return root;
}

function arrowStep(): HTMLLIElement {
  const item = el('li', { className: 'step-arrow', attrs: { 'aria-hidden': 'true' } });
  const root = svgEl('svg', { viewBox: '0 0 36 18', class: 'step-arrow-svg', 'aria-hidden': 'true' });
  inkPaths(root, sketchSegment({ x: 2, y: 9 }, { x: 24, y: 9 }, seedFrom('pipe'), 0.6), '#1d1d1f');
  inkPaths(root, sketchArrowhead({ x: 28, y: 9 }, 0, seedFrom('pipe-head'), 7), '#1d1d1f');
  item.append(root);
  return item;
}

function ring(seed: number): SVGSVGElement {
  const root = svgEl('svg', { viewBox: '0 0 120 78', class: 'counter-ring', 'aria-hidden': 'true' });
  inkPaths(root, sketchEllipse(60, 34, 44, 26, seed, 1.25), '#1d1d1f');
  return root;
}

function armDraw(nodes: SVGSVGElement[], reduced: boolean, isDead: () => boolean): void {
  if (reduced) return;
  requestAnimationFrame(() => {
    if (isDead()) return;
    const paths: SVGPathElement[] = [];
    for (const node of nodes) {
      for (const path of node.querySelectorAll('path')) {
        if (!(path instanceof SVGPathElement)) continue;
        const length = path.getTotalLength();
        if (!length) continue;
        path.style.strokeDasharray = `${length}`;
        path.style.strokeDashoffset = `${length}`;
        paths.push(path);
      }
    }
    requestAnimationFrame(() => {
      if (isDead()) return;
      paths.forEach((path, index) => {
        path.style.transition = `stroke-dashoffset 0.55s ease ${index * 40}ms`;
        path.style.strokeDashoffset = '0';
      });
    });
  });
}

export function mountFinale(root: HTMLElement, reasonOpen: boolean, onReason: () => void, onReplay: () => void): () => void {
  const bag = makeBag();
  const reduced = prefersReducedMotion();
  let alive = true;
  bag.add(() => {
    alive = false;
  });
  root.replaceChildren();
  const { frame, body } = createConsole('последняя страница');
  body.append(
    el('p', { className: 'kicker', text: 'после сдачи' }),
    el('h1', { text: 'Как это собрано' }),
    el('p', {
      className: 'lead',
      text: 'Миша держит архитектуру и разговор с клиентом. Код пишет агент. В прод — только после ревью.',
    }),
  );

  const pipe = el('ol', { className: 'pipeline' });
  const frames: SVGSVGElement[] = [];
  PIPELINE.forEach(([who, what], index) => {
    if (index > 0) {
      const arrow = arrowStep();
      const arrowSvg = arrow.querySelector('svg');
      if (arrowSvg) frames.push(arrowSvg);
      pipe.append(arrow);
    }
    const item = el('li', { className: 'step' });
    const frameSvg = stepFrame(who, what);
    frames.push(frameSvg);
    item.append(frameSvg, el('span', { className: 'step-who', text: who }), el('span', { className: 'step-what', text: what }));
    pipe.append(item);
  });
  body.append(pipe);

  const stats = loadWorklogStats();
  const grid = el('div', { className: 'counters' });
  const cards: Array<{ node: HTMLElement; value: number }> = [];
  const seeds = [3, 11, 19, 27];
  const addCounter = (label: string, value: number, seed: number) => {
    const card = el('article', { className: 'counter-card' });
    const num = el('p', { className: 'counter-num', text: reduced ? String(value) : '0' });
    card.append(ring(seed), num, el('p', { className: 'counter-label', text: label }));
    grid.append(card);
    cards.push({ node: num, value });
  };
  addCounter('этапов в логе', stats.stages, seeds[0] ?? 3);
  addCounter('минут по этапам', Math.round(stats.minutes), seeds[1] ?? 11);
  addCounter('тестов в репозитории', stats.tests, seeds[2] ?? 19);
  addCounter('моделей', stats.models.length, seeds[3] ?? 27);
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
    const link = el('a', { className: 'torn-card', attrs });
    link.append(el('span', { className: 'muted', text: contact.name }), el('strong', { text: contact.label }));
    contactRow.append(link);
  }
  body.append(contactRow);

  const about = el('details', { className: 'about' });
  about.append(el('summary', { text: profile.title }));
  for (const paragraph of profile.paragraphs) about.append(el('p', { text: paragraph }));
  body.append(about);

  const replay = button('Следующий запрос', {
    className: 'btn btn-go',
    attrs: { 'aria-label': 'Сыграть ещё, взять следующий запрос' },
  });
  replay.addEventListener('click', onReplay);
  body.append(replay);
  root.append(frame);
  armDraw(frames, reduced, () => !alive);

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
