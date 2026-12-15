import { contacts } from '../content/contacts';
import { chrome } from '../game/chrome';
import { finaleCopy } from '../game/copy';
import type { GameState } from '../game/engine';
import { scenario } from '../game/scenario';
import { button, el, focusHeading } from './dom';
import { mountFinaleDiagram } from './finale-diagram';
import { downloadGraphPng } from './png';
import { appendRichText } from './rich-text';

export function renderFinale(root: HTMLElement, state: GameState, onReplay: () => void): () => void {
  const copy = finaleCopy(state);
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'итог' }),
    el('h1', { text: copy.title }),
    el('p', { className: 'lead', text: copy.subtitle }),
  );

  const tz = el('section', { className: 'index-card tz-card' });
  tz.append(el('h2', { text: copy.tzTitle }));
  tz.append(section(copy.sectionTitles.goal ?? 'Цель', [copy.goal]));
  tz.append(section(copy.sectionTitles.scope ?? 'Что входит в проект', copy.scope));
  const arch = el('section', { className: 'index-part' });
  arch.append(el('h2', { text: copy.sectionTitles.arch ?? 'Архитектура' }));
  if (state.projectAlive) {
    const effect = scenario.boss.diagram_effect;
    const legend = el('div', { className: 'legend' });
    legend.append(
      el('p', { className: 'legend-keep', text: effect.text_keep }),
      el('p', { className: 'legend-replace', text: effect.text_replace }),
    );
    arch.append(legend);
  }
  const scroll = el('div', { className: 'graph-scroll finale-diagram' });
  arch.append(el('p', { className: 'diagram-hint', text: 'листайте схему вбок' }), scroll);
  const download = button(chrome.download, { className: 'btn', attrs: { 'aria-label': chrome.download } });
  download.addEventListener('click', () => {
    const svg = scroll.querySelector('svg');
    if (svg instanceof SVGSVGElement) downloadGraphPng(svg);
  });
  arch.append(download);
  tz.append(arch);
  tz.append(section(copy.sectionTitles.risks ?? 'Главные риски и как они закрыты', copy.risks));
  root.append(tz);

  const reasons = el('section', { className: 'reason-list', attrs: { 'aria-label': 'Причины работать со мной' } });
  reasons.append(el('h2', { text: 'Причины работать со мной' }));
  for (const reason of scenario.final.reasons) {
    const card = el('article', { className: 'card' });
    card.append(el('h3', { text: reason.title }));
    const body = el('p');
    appendRichText(body, reason.text);
    card.append(body);
    const evidence = el('ul', { className: 'evidence' });
    for (const item of reason.evidence) evidence.append(el('li', { text: item }));
    card.append(evidence);
    reasons.append(card);
  }
  root.append(reasons);

  const outro = el('section', { className: 'outro', attrs: { id: 'hire' } });
  outro.append(el('h2', { text: copy.outroHeadline }));
  const outroText = el('p');
  appendRichText(outroText, copy.outro);
  outro.append(outroText, el('p', { className: 'muted', text: copy.outroSecondary }));
  const hire = button(copy.hireLabel, {
    className: 'btn btn-go hire-link',
    attrs: { 'aria-label': copy.hireLabel },
  });
  hire.addEventListener('click', () => {
    document.getElementById('hire-links')?.scrollIntoView({ block: 'nearest' });
  });
  const row = el('div', { className: 'contact-row', attrs: { id: 'hire-links' } });
  for (const contact of contacts) {
    const attrs: Record<string, string> = { href: contact.href };
    if (contact.href.startsWith('https://')) {
      attrs.target = '_blank';
      attrs.rel = 'noopener noreferrer';
    }
    const link = el('a', { className: 'torn-card', attrs });
    link.append(el('span', { className: 'muted', text: contact.name }), el('strong', { text: contact.label }));
    row.append(link);
  }
  const again = button(chrome.replay, { className: 'btn', attrs: { 'aria-label': chrome.replay } });
  again.addEventListener('click', onReplay);
  const actions = el('div', { className: 'actions' });
  actions.append(hire, again);
  outro.append(actions, row);
  root.append(outro);
  focusHeading(root);
  return mountFinaleDiagram(scroll, state);
}

function section(title: string, lines: readonly string[]): HTMLElement {
  const block = el('section', { className: 'index-part' });
  block.append(el('h2', { text: title }));
  if (lines.length === 0) return block;
  const list = el('ul', { className: 'tz-list' });
  for (const line of lines) {
    const item = el('li');
    appendRichText(item, line);
    list.append(item);
  }
  block.append(list);
  return block;
}
