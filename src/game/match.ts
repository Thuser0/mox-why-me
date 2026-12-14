import type { DecomposeCard } from '../api/types';
import { scenario, PLAN_PHRASE } from './scenario';
import type { EasterEgg, EscalationCard } from './types';

function fold(text: string): string {
  return text.toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

function mentionsReddit(egg: EasterEgg): boolean {
  const blob = JSON.stringify(egg).toLocaleLowerCase('ru');
  return blob.includes('reddit') || blob.includes('реддит');
}

export function matchEgg(text: string): EasterEgg | null {
  const hay = fold(text);
  for (const egg of scenario.easter_eggs) {
    if (mentionsReddit(egg)) continue;
    if (egg.trigger.type !== 'text_contains' || !egg.trigger.values) continue;
    for (const value of egg.trigger.values) {
      if (fold(value) && hay.includes(fold(value))) return egg;
    }
  }
  return null;
}

export function matchEscalation(text: string): EscalationCard | null {
  const hay = fold(text);
  let best: EscalationCard | null = null;
  let bestScore = 0;
  for (const card of scenario.escalations) {
    let score = 0;
    for (const keyword of card.keywords) {
      const needle = fold(keyword);
      if (needle && hay.includes(needle)) score += needle.length;
    }
    if (score > bestScore) {
      best = card;
      bestScore = score;
    }
  }
  return best;
}

function staticCard(): DecomposeCard {
  const fallback = scenario.free_text.fallback;
  const text = fallback.answer.proof.text.includes(PLAN_PHRASE)
    ? fallback.answer.proof.text
    : `${PLAN_PHRASE}. ${fallback.answer.proof.text}`;
  return {
    source: 'fallback',
    model: null,
    client_reaction: fallback.client_reaction,
    solution: fallback.answer.solution,
    proof: { type: 'plan', project: null, text },
    risks: fallback.answer.risks,
    nodes_add: fallback.nodes_add.map((node) => ({ ...node })),
    edges_add: fallback.edges_add.map((edge) => ({ ...edge })),
    impossibility_delta: fallback.impossibility_delta,
    matched_id: null,
    badge: null,
  };
}

export function cardFromEscalation(card: EscalationCard): DecomposeCard {
  return {
    source: 'fallback',
    model: null,
    client_reaction: card.client_reaction,
    solution: card.answer.solution,
    proof: {
      type: card.answer.proof.type,
      project: card.answer.proof.project,
      text: card.answer.proof.text,
    },
    risks: card.answer.risks,
    nodes_add: card.nodes_add.map((node) => ({ ...node })),
    edges_add: card.edges_add.map((edge) => ({ ...edge })),
    impossibility_delta: card.impossibility_delta,
    matched_id: card.id,
    badge: null,
  };
}

function cardFromEgg(egg: EasterEgg): DecomposeCard {
  const base = staticCard();
  const effect = egg.effect;
  return {
    ...base,
    client_reaction: egg.title || base.client_reaction,
    solution: egg.response || base.solution,
    nodes_add: (effect?.nodes_add ?? []).map((node) => ({ ...node })),
    edges_add: (effect?.edges_add ?? []).map((edge) => ({ ...edge })),
    impossibility_delta: effect?.impossibility_delta ?? 0,
    matched_id: null,
    badge: effect?.badge ?? null,
  };
}

export function scriptedCard(text: string): DecomposeCard {
  const egg = matchEgg(text);
  if (egg) return cardFromEgg(egg);
  const card = matchEscalation(text);
  if (card) return cardFromEscalation(card);
  return staticCard();
}
