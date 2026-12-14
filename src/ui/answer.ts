import { scenario } from '../game/scenario';
import type { Answer } from '../game/types';
import { el } from './dom';
import { appendRichText } from './rich-text';

export function renderAnswer(host: HTMLElement, answer: Answer, marker: string | null, badge: string | null): void {
  const labels = scenario.intro.card_labels;
  const proofLabel = answer.proof.type === 'real' ? labels.proof_real : labels.proof_plan;
  host.replaceChildren();
  host.className = 'index-card';
  const stampRow = el('div', { className: 'stamp-row' });
  const stamp = el('p', {
    className: answer.proof.type === 'real' ? 'stamp' : 'stamp stamp-plan',
    text: answer.proof.type === 'real' ? 'ДЕЛАЛ' : 'НЕ ДЕЛАЛ',
  });
  stampRow.append(stamp);
  if (badge) stampRow.append(el('p', { className: 'stamp stamp-badge', text: badge }));
  host.append(stampRow);
  if (marker) {
    const chip = el('p', {
      className: marker.startsWith('Живая') ? 'source-mark is-llm' : 'source-mark is-fallback',
      text: marker,
    });
    chip.setAttribute('role', 'status');
    host.append(chip);
  }
  host.append(part(labels.solution, answer.solution), part(proofLabel, answer.proof.text), part(labels.risks, answer.risks));
}

function part(title: string, text: string): HTMLElement {
  const block = el('section', { className: 'index-part' });
  block.append(el('h2', { text: title }));
  const body = el('p');
  appendRichText(body, text);
  block.append(body);
  return block;
}
