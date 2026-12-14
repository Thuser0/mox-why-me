import type { EscalationCard, PhaseName } from './types';
import { shuffle } from './rng';

const PHASES: readonly PhaseName[] = ['early', 'mid', 'late'];

/** Ходы 1–2 тяготеют к early, 3–5 к mid, 6–7 к late. Индекс с нуля. */
export function phaseForTurn(turnIndex: number): PhaseName {
  if (turnIndex <= 1) return 'early';
  if (turnIndex <= 4) return 'mid';
  return 'late';
}

export function dealTurn(
  cards: readonly EscalationCard[],
  playedIds: ReadonlySet<string>,
  turnIndex: number,
  rngState: number,
  limit: number,
): { offer: EscalationCard[]; state: number } {
  const remaining = cards.filter((card) => !playedIds.has(card.id));
  const target = phaseForTurn(turnIndex);
  const start = PHASES.indexOf(target);
  const sequence = [...PHASES.slice(start), ...PHASES.slice(0, start).reverse()];
  const picked: EscalationCard[] = [];
  let state = rngState >>> 0;
  for (const phase of sequence) {
    if (picked.length >= limit) break;
    const bucket = remaining.filter((card) => card.phase === phase);
    const rolled = shuffle(bucket, state);
    state = rolled.state;
    for (const card of rolled.items) {
      if (picked.length >= limit) break;
      picked.push(card);
    }
  }
  const offer = [...picked].sort((left, right) => PHASES.indexOf(left.phase) - PHASES.indexOf(right.phase));
  return { offer, state };
}
