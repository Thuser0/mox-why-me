import { profile } from '../content/profile';
import { getScenario } from '../scenario/data';
import { getEnding, getReasons } from '../scenario/engine';
import type { GameState, Reason } from '../scenario/types';
import { el, focusHeading } from './dom';

function renderReason(reason: Reason): HTMLElement {
  const card = el('article', { className: 'card reveal' });
  card.append(
    el('h2', { text: reason.title }),
    el('p', { text: reason.text }),
    el('p', { className: 'run', text: reason.runLine }),
  );
  return card;
}

export function renderEnding(
  root: HTMLElement,
  state: GameState,
  actions: { replay: () => void; pickAnother: () => void },
): void {
  root.replaceChildren();
  const scenario = getScenario(state.scenarioId);
  const ending = getEnding(state);
  root.append(el('p', { className: 'kicker', text: 'Сдача' }));
  root.append(el('h1', { text: ending?.title ?? 'Сдача' }));
  root.append(el('blockquote', { className: 'request', text: scenario.clientRequest }));
  if (state.lastReply) {
    const reply = el('p', { className: 'reply', text: state.lastReply });
    root.append(reply);
  }
  root.append(el('p', { text: ending?.text ?? 'Прогон закончился.' }));

  const actionsRow = el('div', { className: 'actions' });
  const replay = el('button', { className: 'btn', text: 'Переиграть', attrs: { type: 'button' } });
  replay.addEventListener('click', actions.replay);
  const another = el('button', {
    className: 'btn secondary',
    text: 'Другой запрос',
    attrs: { type: 'button' },
  });
  another.addEventListener('click', actions.pickAnother);
  actionsRow.append(replay, another);
  root.append(actionsRow);

  const reasons = getReasons(state);
  const host = el('div', { className: 'stack', attrs: { 'aria-live': 'polite' } });
  let shown = 0;
  const reveal = el('button', {
    className: 'btn wide',
    text: 'Показать, почему со мной стоит работать',
    attrs: { type: 'button' },
  });
  reveal.addEventListener('click', () => {
    const reason = reasons[shown];
    if (!reason) return;
    host.append(renderReason(reason));
    shown += 1;
    const left = reasons.length - shown;
    if (left <= 0) reveal.hidden = true;
    else reveal.textContent = `Следующая причина · ещё ${left}`;
  });

  const who = el('section', { className: 'card who' });
  who.append(el('h2', { text: profile.title }));
  for (const paragraph of profile.paragraphs) who.append(el('p', { text: paragraph }));

  root.append(reveal, host, who);
  focusHeading(root);
}
