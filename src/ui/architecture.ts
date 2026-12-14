import { decomposeRequest, sourceChip } from '../api/client';
import type { DecomposeCall } from '../api/types';
import { layoutGraph, layoutModeFor, type LayoutMode, type LayoutResult } from '../game/layout';
import type { Risk, Scenario } from '../game/types';
import { inkAvatar } from './avatar';
import { showBadge } from './badge';
import { renderBars } from './bars';
import { createConsole } from './console';
import { button, el, svgEl } from './dom';
import { drawGraph, type DrawEdge, type DrawNode } from './graph';
import { makeBag, prefersReducedMotion } from './motion';
import { seedFrom, sketchArrowhead, sketchSegment } from './sketch';

const LINES = [
  'запрос на столе',
  'разбираю, что реально просят',
  'где системы стыкуются',
  'лишнее в контур не рисую',
  'срок, который не стыдно назвать',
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

function bugMark(): SVGSVGElement {
  const root = svgEl('svg', { viewBox: '0 0 48 48', class: 'bug-drawing' });
  const pen = {
    fill: 'none',
    stroke: '#d6342c',
    'stroke-width': '1.7',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
  const add = (d: string) => root.append(svgEl('path', { d, ...pen }));
  root.append(svgEl('ellipse', { cx: '24', cy: '28', rx: '7.5', ry: '10', ...pen }));
  root.append(svgEl('circle', { cx: '24', cy: '15', r: '4.2', ...pen }));
  add('M21 12 L16 7');
  add('M27 12 L33 6');
  add('M16 24 L7 19');
  add('M16 28 L6 28');
  add('M16 33 L8 38');
  add('M32 24 L41 19');
  add('M32 28 L42 29');
  add('M32 33 L40 38');
  add('M24 20 L24 36');
  return root;
}

function bugCross(): SVGSVGElement {
  const root = svgEl('svg', { viewBox: '0 0 48 48', class: 'bug-scribble' });
  const pen = { fill: 'none', stroke: '#d6342c', 'stroke-width': '2.2', 'stroke-linecap': 'round' };
  root.append(svgEl('path', { d: 'M7 14 C16 22 22 10 42 36', ...pen }));
  root.append(svgEl('path', { d: 'M8 36 C18 24 28 40 41 12', ...pen }));
  return root;
}

function marginArrow(seed: number): SVGSVGElement {
  const root = svgEl('svg', { viewBox: '0 0 36 20', class: 'note-arrow', 'aria-hidden': 'true' });
  const [first, second] = sketchSegment({ x: 2, y: 11 }, { x: 26, y: 8 }, seed, 0.7);
  const wings = sketchArrowhead({ x: 27, y: 8 }, -0.12, seed + 3, 7);
  for (const d of [first, second, ...wings]) {
    root.append(
      svgEl('path', {
        d,
        fill: 'none',
        stroke: '#d6342c',
        'stroke-width': '1.6',
        'stroke-linecap': 'round',
      }),
    );
  }
  return root;
}

export function mountArchitecture(root: HTMLElement, snap: ArchSnapshot, handlers: ArchHandlers): () => void {
  const bag = makeBag();
  const reduced = prefersReducedMotion();
  let alive = true;
  bag.add(() => {
    alive = false;
  });
  root.replaceChildren();
  const { frame, body } = createConsole('лист · контур');
  const kicker = el('p', { className: 'kicker' });
  kicker.append(inkAvatar(snap.clientName, snap.emoji), el('span', { text: `${snap.clientName} · ${snap.urgency}` }));
  body.append(kicker, el('h1', { text: 'Контур' }), el('blockquote', { className: 'request-quote', text: snap.request }));
  const term = el('div', { className: 'term', attrs: { 'aria-live': 'polite' } });
  const chip = el('p', { className: 'chip' });
  chip.hidden = true;
  const summary = el('p', { className: 'summary-line' });
  summary.hidden = true;
  const graphWrap = el('div', { className: 'graph-wrap' });
  const bugLayer = el('div', { className: 'bug-layer' });
  graphWrap.append(bugLayer);
  const counter = el('p', { className: 'risk-count', text: 'Рисков закрыто 0/0' });
  const hint = el('p', { className: 'hint', text: 'Красная пометка — риск. Нажми, чтобы вычеркнуть.' });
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
    const item = el('li', { className: 'risk-note' });
    const copy = el('div');
    copy.append(el('strong', { text: risk.title }), el('p', { text: risk.mitigation }));
    item.append(marginArrow(seedFrom(risk.title)), copy);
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
      bug.append(bugMark(), bugCross());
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
      hint.textContent = 'Риски вычеркнуты. Можно листать дальше.';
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
    if (limited) pushLine('лимит запросов — беру заготовку');
    if (offline) pushLine('сети нет — работаю по заготовке');
    pushLine('схема на доске');
    summary.hidden = false;
    summary.textContent = data.summary;
    paintGraph();
    const questionsTitle = el('h2', { text: 'Что спросить у клиента' });
    const list = el('ul', { className: 'q-list' });
    for (const question of data.questions) list.append(el('li', { text: question }));
    questions.append(questionsTitle, list);
    for (const index of closed) {
      const risk = data.risks[index];
      if (risk) pushRisk(risk);
    }
    paintCount(data.risks.length);
    if (closed.size >= data.risks.length) hint.textContent = 'Риски вычеркнуты. Можно листать дальше.';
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
