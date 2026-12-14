import { getScenario } from '../scenario/data';
import type { GameState } from '../scenario/types';
import { el } from './dom';

export function renderGame(root: HTMLElement, state: GameState, onChoose: (choiceId: string) => void): void {
  root.replaceChildren();
  const scenario = getScenario(state.scenarioId);
  const stage = scenario.stages[state.stageIndex];
  if (!stage) return;

  document.title = `${stage.title} — Симулятор техлида`;

  const request = el('blockquote', { className: 'request', text: scenario.clientRequest });
  const progress = el('p', {
    className: 'kicker',
    text: `Этап ${state.stageIndex + 1} из ${scenario.stages.length}`,
  });
  const title = el('h1', { text: stage.title });
  const who = el('p', { className: 'kicker quiet', text: 'Техлид' });
  const line = el('p', { className: 'lead', text: stage.techleadLine });
  const reply = el('p', {
    className: 'reply',
    attrs: { 'aria-live': 'polite', 'aria-atomic': 'true' },
  });
  if (state.lastReply) reply.textContent = state.lastReply;

  const group = el('div', { className: 'stack', attrs: { role: 'group', 'aria-label': 'Варианты хода' } });
  const choicesById = new Map(stage.choices.map((choice) => [choice.id, choice]));
  const displayOrder =
    state.choiceOrder[state.stageIndex] ?? stage.choices.map((choice) => choice.id);
  displayOrder.forEach((choiceId, index) => {
    const choice = choicesById.get(choiceId);
    if (!choice) return;
    const button = el('button', { className: 'choice', attrs: { type: 'button' } });
    const mark = el('span', {
      className: 'choice-index',
      text: String(index + 1).padStart(2, '0'),
      attrs: { 'aria-hidden': 'true' },
    });
    button.append(mark, el('span', { text: choice.label }));
    button.addEventListener('click', () => onChoose(choice.id));
    group.append(button);
  });

  root.append(request, progress, title, who, line, reply, group);

  if (state.lastReply) {
    reply.tabIndex = -1;
    reply.focus();
  } else {
    title.tabIndex = -1;
    title.focus();
  }
}
