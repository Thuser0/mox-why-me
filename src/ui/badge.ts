import { REASONS } from '../game/reasons';
import { el } from './dom';

export function showBadge(index: number): () => void {
  const reason = REASONS[index];
  if (!reason) return () => undefined;
  const pop = el('div', { className: 'badge-pop', attrs: { role: 'status' } });
  pop.append(
    el('p', { className: 'kicker', text: reason.kicker }),
    el('p', { className: 'badge-title', text: reason.title }),
  );
  document.body.append(pop);
  return () => pop.remove();
}

export function showToast(text: string): () => void {
  const toast = el('div', { className: 'toast', text, attrs: { role: 'status' } });
  document.body.append(toast);
  const timer = window.setTimeout(() => toast.remove(), 4600);
  return () => {
    window.clearTimeout(timer);
    toast.remove();
  };
}
