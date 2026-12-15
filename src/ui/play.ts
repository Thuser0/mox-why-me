import { chrome, sourceMarker } from '../game/chrome';
import type { GameState, LogEntry } from '../game/engine';
import { scenario, TURN_COUNT } from '../game/scenario';
import { button, el } from './dom';
import { renderAnswer } from './answer';
import { mountDiagram } from './diagram';
import { appendRichText } from './rich-text';

export interface PlayView {
  state: GameState;
  busy: boolean;
  draft: string;
  onPick: (id: string) => void;
  onFree: (text: string) => void;
  onDraft: (text: string) => void;
  onContinue: () => void;
  onBoss: () => void;
}

export function renderPlay(root: HTMLElement, view: PlayView): () => void {
  root.replaceChildren();
  const board = el('div', { className: 'board' });
  const side = el('section', { className: 'board-side', attrs: { 'aria-label': 'Ход заказчика' } });
  const panel = el('section', { className: 'graph-panel', attrs: { 'aria-label': 'Схема архитектуры' } });
  side.append(renderSide(view));
  panel.append(el('p', { className: 'kicker', text: 'схема' }));
  if (view.state.projectAlive) {
    const effect = scenario.boss.diagram_effect;
    const legend = el('div', { className: 'legend' });
    legend.append(
      el('p', { className: 'legend-keep', text: effect.text_keep }),
      el('p', { className: 'legend-replace', text: effect.text_replace }),
    );
    panel.append(legend);
  }
  const scroll = el('div', { className: 'graph-scroll' });
  panel.append(scroll);
  board.append(side, panel);
  const sheet = el('div', { className: 'band band-paper torn-top torn-bottom play-sheet' });
  sheet.append(board);
  root.append(sheet);
  return mountDiagram(scroll, view.state);
}

function renderSide(view: PlayView): HTMLElement {
  const wrap = el('div', { className: 'side-stack' });
  const { state } = view;
  if (state.mode === 'choose') wrap.append(renderChoose(view));
  else if (state.mode === 'boss') wrap.append(renderBossAsk(view));
  else wrap.append(renderReveal(view));
  return wrap;
}

function renderChoose(view: PlayView): HTMLElement {
  const block = el('div');
  const current = Math.min(TURN_COUNT, view.state.turn + 1);
  block.append(
    el('p', { className: 'kicker', text: 'усложнение' }),
    el('h1', { text: chrome.turn(current, TURN_COUNT) }),
  );
  const list = el('div', { className: 'choice-list' });
  for (const id of view.state.offerIds) {
    const card = scenario.escalations.find((item) => item.id === id);
    if (!card) continue;
    const choice = button('', {
      className: 'choice',
      attrs: { 'aria-label': `Усложнение: ${card.title}` },
    });
    choice.disabled = view.busy;
    const quote = el('span', { className: 'choice-quote' });
    appendRichText(quote, card.client_text);
    choice.append(el('strong', { text: card.title }), quote);
    choice.addEventListener('click', () => view.onPick(card.id));
    list.append(choice);
  }
  block.append(list);
  if (scenario.intro.turns.free_text) block.append(renderFree(view));
  return block;
}

function renderFree(view: PlayView): HTMLFormElement {
  const form = el('form', { className: 'free-form' });
  const label = el('label', { className: 'free-label', text: chrome.freeLabel, attrs: { for: 'free-text' } });
  const field = el('textarea', {
    attrs: {
      id: 'free-text',
      name: 'request',
      maxlength: '1000',
      rows: '3',
      'aria-label': chrome.freeLabel,
    },
  });
  field.value = view.draft;
  field.disabled = view.busy;
  field.addEventListener('input', () => view.onDraft(field.value));
  const counter = el('span', { className: 'counter', text: `${field.value.length}/1000` });
  field.addEventListener('input', () => {
    counter.textContent = `${field.value.length}/1000`;
  });
  const submit = button(view.busy ? chrome.thinking : chrome.freeSubmit, {
    className: 'btn btn-own',
    attrs: { 'aria-label': chrome.freeSubmit },
  });
  submit.type = 'submit';
  submit.disabled = view.busy || field.value.trim().length === 0;
  field.addEventListener('input', () => {
    submit.disabled = view.busy || field.value.trim().length === 0;
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = field.value.trim();
    if (!text || view.busy) return;
    view.onFree(text);
  });
  form.append(label, field, counter, submit);
  return form;
}

function renderReveal(view: PlayView): HTMLElement {
  const entry = view.state.log.at(-1);
  const block = el('div');
  if (!entry) return block;
  const label =
    view.state.mode === 'boss-reveal' ? chrome.toFinal : entry.kind === 'start' ? chrome.toComplications : chrome.nextTurn;
  const kicker =
    entry.kind === 'boss' ? 'финальный босс' : entry.kind === 'start' ? 'стартовый запрос' : 'ответ';
  block.append(el('p', { className: 'kicker', text: kicker }), el('h1', { text: entry.title }), sticky(entry.clientText));
  block.append(answerBlock(entry));
  if (view.state.note) block.append(el('p', { className: 'note-warn', text: view.state.note }));
  const next = button(label, { className: 'btn btn-next', attrs: { 'aria-label': label } });
  next.addEventListener('click', view.onContinue);
  block.append(next);
  return block;
}

function renderBossAsk(view: PlayView): HTMLElement {
  const boss = scenario.boss;
  const block = el('div');
  block.append(
    el('p', { className: 'kicker', text: 'финальный босс' }),
    el('h1', { text: boss.title }),
  );
  const note = el('blockquote', { className: 'sticky' });
  appendRichText(note, boss.client_text);
  const action = button(chrome.showBossAnswer, {
    className: 'btn btn-go',
    attrs: { 'aria-label': chrome.showBossAnswer },
  });
  action.addEventListener('click', view.onBoss);
  block.append(note, action);
  return block;
}

function sticky(text: string): HTMLElement {
  const note = el('blockquote', { className: 'sticky' });
  appendRichText(note, text);
  return note;
}

function answerBlock(entry: LogEntry): HTMLElement {
  const wrap = el('div');
  const card = el('article');
  const marker =
    entry.kind === 'free' ? sourceMarker(entry.source === 'llm' ? 'llm' : 'fallback', entry.model, entry.offline) : null;
  renderAnswer(card, entry.answer, marker, entry.badge);
  wrap.append(card);
  if (entry.reaction && entry.reaction !== entry.clientText && entry.reaction !== entry.title) {
    const line = el('p', { className: 'reaction' });
    appendRichText(line, entry.reaction);
    wrap.append(line);
  }
  if (entry.kind === 'boss' && entry.reaction) {
    wrap.append(el('p', { className: 'stamp stamp-alive', text: 'Проект жив' }));
  }
  return wrap;
}
