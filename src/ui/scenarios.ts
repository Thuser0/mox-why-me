import { scenarios } from '../scenario/data';
import { el, focusHeading } from './dom';

export function renderScenarios(root: HTMLElement, onPick: (scenarioId: string) => void): void {
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'Три запроса' }),
    el('h1', { text: 'Какой запрос разбираем?' }),
    el('p', { className: 'lead', text: 'Все срочные. Выберите, с какого начнётся прогон.' }),
  );
  const list = el('div', { className: 'stack' });
  for (const scenario of scenarios) {
    const button = el('button', { className: 'scenario', attrs: { type: 'button' } });
    const emoji = el('span', { className: 'emoji', text: scenario.emoji, attrs: { 'aria-hidden': 'true' } });
    const text = el('span', { className: 'scenario-text', text: scenario.clientRequest });
    button.append(emoji, text);
    button.addEventListener('click', () => onPick(scenario.id));
    list.append(button);
  }
  root.append(list);
  focusHeading(root);
}
