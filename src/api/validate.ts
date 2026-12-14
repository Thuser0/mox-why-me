import { GROUPS, type ArchEdge, type ArchNode } from '../game/types';
import { PLAN_PHRASE } from '../game/scenario';
import type { DecomposeCard } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNode(value: unknown): value is ArchNode {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.label === 'string' &&
    value.label.length > 0 &&
    typeof value.group === 'string' &&
    (GROUPS as readonly string[]).includes(value.group)
  );
}

function isEdge(value: unknown): value is ArchEdge {
  if (!isRecord(value)) return false;
  return typeof value.from === 'string' && value.from.length > 0 && typeof value.to === 'string' && value.to.length > 0 && value.from !== value.to;
}

export function isCard(value: unknown): value is DecomposeCard {
  if (!isRecord(value)) return false;
  if (value.source !== 'llm' && value.source !== 'fallback') return false;
  if (value.model !== null && typeof value.model !== 'string') return false;
  if (typeof value.client_reaction !== 'string' || !value.client_reaction.trim()) return false;
  if (typeof value.solution !== 'string' || !value.solution.trim()) return false;
  if (typeof value.risks !== 'string' || !value.risks.trim()) return false;
  if (!isRecord(value.proof)) return false;
  if (value.proof.type !== 'real' && value.proof.type !== 'plan') return false;
  if (typeof value.proof.text !== 'string' || !value.proof.text.trim()) return false;
  if (value.proof.type === 'plan') {
    if (value.proof.project !== null) return false;
    if (!value.proof.text.includes(PLAN_PHRASE)) return false;
  } else if (typeof value.proof.project !== 'string' || !value.proof.project) {
    return false;
  }
  if (!Array.isArray(value.nodes_add) || !value.nodes_add.every((node) => isNode(node))) return false;
  if (!Array.isArray(value.edges_add) || !value.edges_add.every((edge) => isEdge(edge))) return false;
  if (typeof value.impossibility_delta !== 'number' || !Number.isFinite(value.impossibility_delta)) return false;
  if (value.impossibility_delta < 0 || value.impossibility_delta > 30) return false;
  if (value.matched_id !== null && typeof value.matched_id !== 'string') return false;
  if (value.badge !== null && typeof value.badge !== 'string') return false;
  if ('estimate' in value) return false;
  return true;
}
