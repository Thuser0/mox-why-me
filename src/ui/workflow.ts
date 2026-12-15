import { workflowSections, workflowTitle, worklogLink } from '../content/workflow';
import { decorSlot } from './decor';
import { el, focusHeading } from './dom';

export function renderWorkflow(root: HTMLElement): void {
  root.replaceChildren();
  const hero = el('header', { className: 'band band-blue torn-bottom page-hero' });
  hero.append(decorSlot('crt', 'right'));
  const copy = el('div', { className: 'band-copy' });
  copy.append(
    el('p', { className: 'kicker', text: 'Как делался этот проект' }),
    el('h1', { text: workflowTitle }),
    el('p', {
      className: 'lead',
      text: 'Как делалась эта игра: что писал AI, а что делал я.',
    }),
  );
  hero.append(copy);
  root.append(hero);
  const stack = el('div', { className: 'stack' });
  for (const section of workflowSections) {
    const card = el('section', { className: 'card' });
    card.append(el('h2', { text: section.title }), el('p', { text: section.body }));
    stack.append(card);
  }
  const link = el('a', { text: worklogLink.label, attrs: { href: worklogLink.href } });
  const log = el('p', { className: 'log-link' });
  log.append(link);
  const sheet = el('div', { className: 'band band-paper torn-top page-body' });
  sheet.append(stack, log);
  root.append(sheet);
  focusHeading(root);
}
