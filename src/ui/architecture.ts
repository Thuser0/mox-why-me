import { decomposeRequest, sourceChip } from '../api/client';
import type { DecomposeCall } from '../api/types';
import { layoutGraph, layoutModeFor, type LayoutMode, type LayoutResult } from '../game/layout';
import type { Risk, Scenario } from '../game/types';
import { showBadge } from './badge';
import { renderBars } from './bars';
import { createConsole } from './console';
import { button, el } from './dom';
import { drawGraph, type DrawEdge, type DrawNode } from './graph';
import { makeBag, prefersReducedMotion } from './motion';

const LINES = [
  '> принимаю запрос…',
  '> разбираю требования…',
  '> ищу интеграционные точки…',
  '> отбрасываю лишнюю инфраструктуру…',
  '> считаю срок честно…',
];

export interface ArchSnapshot {
  request: string;
  presetId: string | null;
  clientName: string;
  emoji: string;
  urgency: string;
  scenario: Scenario | null;
  offline: boolean;
  limited: boolean;
  squashed: readonly number[];
  reasonOpen: boolean;
}

export interface ArchHandlers {
  onLoaded: (call: DecomposeCall) => void;
  onSquash: (index: number) => void;
  onReason: () => void;
  onNext: () => void;
}

export function mountArchitecture(root: HTMLElement, snap: ArchSnapshot, handlers: ArchHandlers): () => void {
  const bag = makeBag();
  const reduced = prefersReducedMotion();
  let alive = true;
  bag.add(() => {
    alive = false;
  });
  root.replaceChildren();
  const { frame, body } = createConsole('ops://контур');
  body.append(
    el('p', { className: 'kicker', text: `${snap.emoji} ${snap.clientName} · ${snap.urgency}` }),
    el('h1', { text: 'Собираю контур' }),
    el('blockquote', { className: 'request-quote', text: snap.request }),
  );
  const term = el('div', { className: 'term', attrs: { 'aria-live': 'polite' } });
  const chip = el('p', { className: 'chip' });
  chip.hidden = true;
  const summary = el('p', { className: 'summary-line' });
  summary.hidden = true;
  const graphWrap = el('div', { className: 'graph-wrap' });
  const bugLayer = el('div', { className: 'bug-layer' });
  graphWrap.append(bugLayer);
  const counter = el('p', { className: 'risk-count', text: 'Рисков закрыто 0/0' });
  const hint = el('p', { className: 'hint', text: 'Жуки на схеме — риски. Тапни, чтобы закрыть.' });
  const log = el('ul', { className: 'risk-log' });
  const questions = el('section', { className: 'questions' });
  const barsHost = el('div', { className: 'bars-host' });
  const next = button('Дальше', {
    className: 'btn btn-next',
    attrs: { 'aria-label': 'Дальше, к смене требования' },
  });
  next.hidden = true;
  body.append(term, chip, summary, graphWrap, counter, hint, log, questions, barsHost, next);
  root.append(frame);

  const closed = new Set(snap.squashed);
  let revealed = false;
  let scenario: Scenario | null = snap.scenario;
  let offline = snap.offline;
  let celebrated = snap.reasonOpen;
  let dropGraph: () => void = () => undefined;
  let mode: LayoutMode = 'desktop';
  let layout: LayoutResult | null = null;
  let hopping = false;

  const pushLine = (line: string) => {
    term.append(el('p', { text: line }));
  };

  const paintCount = (total: number) => {
    counter.textContent = `Рисков закрыто ${closed.size}/${total}`;
  };

  const pushRisk = (risk: Risk) => {
    const item = el('li', { className: 'risk-item' });
    item.append(el('strong', { text: risk.title }), el('p', { text: risk.mitigation }));
    log.append(item);
  };

  const celebrate = () => {
    if (celebrated) return;
    celebrated = true;
    handlers.onReason();
    const remove = showBadge(0);
    bag.add(remove);
  };

  const paintGraph = () => {
    if (!scenario) return;
    dropGraph();
    mode = layoutModeFor(body.clientWidth || window.innerWidth);
    layout = layoutGraph(scenario.nodes, scenario.edges, mode);
    const nodes: DrawNode[] = layout.nodes.map((node) => ({ ...node, status: 'enter' }));
    const edges: DrawEdge[] = scenario.edges.map((edge) => ({ ...edge, status: 'enter' }));
    bugLayer.remove();
    dropGraph = drawGraph(graphWrap, nodes, edges, mode, layout, reduced, scenario.summary);
    graphWrap.append(bugLayer);
    placeBugs();
  };

  const placeBugs = () => {
    bugLayer.replaceChildren();
    if (!scenario || !layout) return;
    scenario.risks.forEach((risk, index) => {
      if (closed.has(index)) return;
      const node = layout?.nodes.find((item) => item.id === risk.node) ?? layout?.nodes[index % layout.nodes.length];
      const bug = button('', {
        className: 'bug',
        attrs: { 'aria-label': `Закрыть риск: ${risk.title}`, 'data-index': String(index) },
      });
      bug.append(el('span', { className: 'bug-body', text: '🐞', attrs: { 'aria-hidden': 'true' } }));
      if (node && layout) {
        const left = ((node.x + node.w - 6) / layout.width) * 100;
        const top = ((node.y + 10 + (index % 2) * 12) / layout.height) * 100;
        bug.style.left = `${Math.min(94, Math.max(6, left))}%`;
        bug.style.top = `${Math.min(88, Math.max(8, top))}%`;
      }
      bug.addEventListener('click', () => closeRisk(index));
      bugLayer.append(bug);
    });
  };

  const closeRisk = (index: number) => {
    if (!scenario || closed.has(index)) return;
    const risk = scenario.risks[index];
    if (!risk) return;
    closed.add(index);
    handlers.onSquash(index);
    const live = bugLayer.querySelector<HTMLButtonElement>(`[data-index="${index}"]`);
    if (live) {
      live.disabled = true;
      live.classList.add('is-splat');
    }
    pushRisk(risk);
    paintCount(scenario.risks.length);
    if (closed.size >= scenario.risks.length) {
      hint.textContent = 'Контур собран. Риски закрыты до кода.';
      celebrate();
    }
  };

  const goNext = () => {
    if (!scenario || hopping) return;
    const pending = scenario.risks.map((_, index) => index).filter((index) => !closed.has(index));
    if (pending.length === 0) {
      handlers.onNext();
      return;
    }
    hopping = true;
    next.disabled = true;
    pending.forEach((index, step) => {
      const timer = window.setTimeout(() => closeRisk(index), reduced ? 0 : step * 150);
      bag.add(() => window.clearTimeout(timer));
    });
    const hop = window.setTimeout(
      () => {
        if (alive) handlers.onNext();
      },
      reduced ? 650 : pending.length * 150 + 1100,
    );
    bag.add(() => window.clearTimeout(hop));
  };
  next.addEventListener('click', goNext);

  const reveal = (data: Scenario, isOffline: boolean, limited: boolean) => {
    if (revealed) return;
    revealed = true;
    scenario = data;
    offline = isOffline;
    chip.hidden = false;
    chip.textContent = sourceChip(data.source, data.model, offline);
    chip.title = chip.textContent;
    if (limited) pushLine('> лимит запросов, беру сценарий');
    if (offline) pushLine('> сеть недоступна, оффлайн-сценарий');
    pushLine('> схема готова');
    summary.hidden = false;
    summary.textContent = data.summary;
    paintGraph();
    const questionsTitle = el('h2', { text: 'Вопросы клиенту' });
    const list = el('ol', { className: 'q-list' });
    for (const question of data.questions) list.append(el('li', { text: question }));
    questions.append(questionsTitle, list);
    for (const index of closed) {
      const risk = data.risks[index];
      if (risk) pushRisk(risk);
    }
    paintCount(data.risks.length);
    if (closed.size >= data.risks.length) hint.textContent = 'Контур собран. Риски закрыты до кода.';
    const stopBars = renderBars(barsHost, data.estimate);
    bag.add(stopBars);
    next.hidden = false;
    if (closed.size >= data.risks.length && !snap.reasonOpen) celebrate();
  };

  const onResize = () => {
    if (!scenario) return;
    const nextMode = layoutModeFor(body.clientWidth || window.innerWidth);
    if (nextMode !== mode) paintGraph();
  };
  window.addEventListener('resize', onResize);
  bag.add(() => window.removeEventListener('resize', onResize));

  if (scenario) {
    for (const line of LINES) pushLine(line);
    reveal(scenario, offline, snap.limited);
  } else {
    const controller = new AbortController();
    bag.add(() => controller.abort());
    let shown = 0;
    let pending: DecomposeCall | null = null;
    const finish = (call: DecomposeCall) => {
      if (!alive) return;
      handlers.onLoaded(call);
      reveal(call.data, call.offline, call.limited);
    };
    const pump = () => {
      if (!alive) return;
      if (shown < LINES.length) {
        const line = LINES[shown];
        if (line) pushLine(line);
        shown += 1;
        if (!reduced) {
          const timer = window.setTimeout(pump, 240);
          bag.add(() => window.clearTimeout(timer));
          return;
        }
      }
      if (shown < LINES.length) return;
      if (pending) finish(pending);
    };
    if (reduced) {
      for (const line of LINES) pushLine(line);
      shown = LINES.length;
    } else {
      pump();
    }
    void decomposeRequest(snap.request, snap.presetId, controller.signal).then((call) => {
      if (!alive) return;
      pending = call;
      if (shown >= LINES.length) finish(call);
    });
  }

  return () => {
    dropGraph();
    bag.flush();
  };
}
