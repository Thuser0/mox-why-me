import { applyScenarioChange, estimateDelta, markDiff } from '../game/diff';
import { layoutGraph, layoutModeFor } from '../game/layout';
import type { Scenario } from '../game/types';
import { inkAvatar } from './avatar';
import { showBadge, showToast } from './badge';
import { renderBars } from './bars';
import { createConsole } from './console';
import { button, el } from './dom';
import { drawGraph, type DrawEdge, type DrawNode } from './graph';
import { makeBag, prefersReducedMotion } from './motion';

export function mountBoss(
  root: HTMLElement,
  scenario: Scenario,
  clientName: string,
  emoji: string,
  reasonOpen: boolean,
  onReason: () => void,
  onDone: () => void,
): () => void {
  const bag = makeBag();
  const reduced = prefersReducedMotion();
  root.replaceChildren();
  const { frame, body } = createConsole('лист · правка');
  frame.classList.add('is-revision');
  const banner = el('p', { className: 'alert-banner', text: 'новая записка' });
  const kicker = el('p', { className: 'kicker' });
  kicker.append(inkAvatar(clientName, emoji), el('span', { text: clientName }));
  body.append(banner, kicker, el('h1', { text: 'Смена требования' }), el('blockquote', { className: 'client-yell', text: scenario.change_request }));

  const applied = applyScenarioChange(scenario);
  const marked = markDiff(scenario.nodes, applied.nodes, scenario.edges, applied.edges);
  const gone = marked.nodes.filter((node) => node.status === 'removed').map((node) => node.item.label);
  const added = marked.nodes.filter((node) => node.status === 'added').map((node) => node.item.label);
  const note = el('p', { className: 'diff-note' });
  const chunks: string[] = [];
  if (gone.length) chunks.push(`Ушло: ${gone.join(', ')}.`);
  if (added.length) chunks.push(`Добавилось: ${added.join(', ')}.`);
  note.textContent = chunks.join(' ') || 'Контур тот же, срок — нет.';
  body.append(note);

  const graphWrap = el('div', { className: 'graph-wrap' });
  body.append(graphWrap);
  root.append(frame);
  const mode = layoutModeFor(body.clientWidth || window.innerWidth);
  const unionNodes = marked.nodes.map((node) => node.item);
  const unionEdges = marked.edges.map((edge) => edge.item);
  const layout = layoutGraph(unionNodes, unionEdges, mode);
  const statusOf = new Map(marked.nodes.map((node) => [node.item.id, node.status]));
  const edgeStatus = new Map(marked.edges.map((edge) => [`${edge.item.from}->${edge.item.to}`, edge.status]));
  const nodes: DrawNode[] = layout.nodes.map((node) => ({
    ...node,
    status: statusOf.get(node.id) ?? 'same',
  }));
  const edges: DrawEdge[] = [];
  for (const edge of marked.edges) {
    const placedFrom = nodes.some((node) => node.id === edge.item.from);
    const placedTo = nodes.some((node) => node.id === edge.item.to);
    if (!placedFrom || !placedTo) continue;
    edges.push({ ...edge.item, status: edgeStatus.get(`${edge.item.from}->${edge.item.to}`) ?? edge.status });
  }
  const dropGraph = drawGraph(graphWrap, nodes, edges, mode, layout, reduced, 'Схема после изменения требования');
  bag.add(dropGraph);

  const barsHost = el('div', { className: 'bars-host' });
  body.append(barsHost);
  const delta = estimateDelta(scenario.estimate, applied.estimate);
  const stopBars = renderBars(barsHost, applied.estimate, scenario.estimate, delta);
  bag.add(stopBars);

  const card = el('section', { className: 'reply-card' });
  card.append(el('h2', { text: 'Черновик ответа' }));
  const typed = el('p', { className: 'typed' });
  card.append(typed);
  const actions = el('div', { className: 'actions' });
  const honest = button('Отправить честно', {
    className: 'btn btn-honest',
    attrs: { 'aria-label': 'Отправить честный ответ клиенту' },
  });
  const fakeSlot = el('div', { className: 'fake-slot' });
  const fake = button('Сделаем за вечер', {
    className: 'btn btn-fake',
    attrs: { 'aria-label': 'Пошутить и пообещать сделать за вечер' },
  });
  const aside = el('p', { className: 'margin-note', text: 'Вечер кончится раньше, чем доступы.' });
  fakeSlot.append(fake, aside);
  honest.hidden = true;
  fake.hidden = true;
  actions.append(honest, fakeSlot);
  card.append(actions);
  body.append(card);

  let finished = false;
  const showActions = () => {
    honest.hidden = false;
    fake.hidden = false;
  };
  const typeTimer = typewrite(typed, scenario.after_change.client_reply, reduced, showActions);
  bag.add(typeTimer);

  honest.addEventListener('click', () => {
    if (finished) return;
    finished = true;
    honest.disabled = true;
    fake.disabled = true;
    if (!reasonOpen) {
      onReason();
      const remove = showBadge(1);
      bag.add(remove);
    }
    const hop = window.setTimeout(onDone, reasonOpen || reduced ? 350 : 1000);
    bag.add(() => window.clearTimeout(hop));
  });
  fake.addEventListener('click', () => {
    fake.classList.add('is-crossed');
    fakeSlot.classList.add('is-crossed');
    fake.disabled = true;
    const remove = showToast('Так он не пишет. Потом это обычно всплывает в логах.');
    bag.add(remove);
  });

  return () => bag.flush();
}

function typewrite(node: HTMLElement, text: string, reduced: boolean, onDone: () => void): () => void {
  if (reduced) {
    node.textContent = text;
    node.classList.add('is-done');
    onDone();
    return () => undefined;
  }
  let index = 0;
  let timer = 0;
  const step = () => {
    index = Math.min(text.length, index + 2);
    node.textContent = text.slice(0, index);
    if (index < text.length) timer = window.setTimeout(step, 14);
    else {
      node.classList.add('is-done');
      onDone();
    }
  };
  step();
  return () => window.clearTimeout(timer);
}
