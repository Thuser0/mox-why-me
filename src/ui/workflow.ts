import { workflowSections, worklogLink } from '../content/workflow';
import { el, focusHeading } from './dom';

export function renderWorkflow(root: HTMLElement): void {
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'Как делался этот проект' }),
    el('h1', { text: 'AI Workflow' }),
    el('p', {
      className: 'lead',
      text: 'Реальный процесс сборки этого сайта: кто что делал, какие модели, где AI ошибался и сколько ушло времени.',
    }),
  );
  const stack = el('div', { className: 'stack' });
  for (const section of workflowSections) {
    const card = el('section', { className: 'card' });
    card.append(el('h2', { text: section.title }), el('p', { text: section.body }));
    stack.append(card);
  }
  const link = el('a', { text: worklogLink.label, attrs: { href: worklogLink.href } });
  const log = el('p', { className: 'log-link' });
  log.append(link);
  root.append(stack, log);
  focusHeading(root);
}
