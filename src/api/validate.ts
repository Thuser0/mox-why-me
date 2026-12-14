import { NODE_TYPES, type ArchEdge, type ArchNode, type Estimate, type Scenario } from '../game/types';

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
    typeof value.type === 'string' &&
    (NODE_TYPES as readonly string[]).includes(value.type)
  );
}

function isEdge(value: unknown, ids: ReadonlySet<string>): value is ArchEdge {
  if (!isRecord(value)) return false;
  if (typeof value.from !== 'string' || typeof value.to !== 'string') return false;
  if (!ids.has(value.from) || !ids.has(value.to) || value.from === value.to) return false;
  return value.label === undefined || typeof value.label === 'string';
}

function isEstimate(value: unknown): value is Estimate {
  if (!isRecord(value)) return false;
  const strings = ['agent', 'misha', 'waits', 'real_date'] as const;
  const numbers = ['agent_h', 'misha_h', 'waits_h', 'total_h'] as const;
  return (
    strings.every((key) => typeof value[key] === 'string' && value[key].length > 0) &&
    numbers.every((key) => typeof value[key] === 'number' && Number.isFinite(value[key]))
  );
}

export function isScenario(value: unknown): value is Scenario {
  if (!isRecord(value)) return false;
  if (value.source !== 'llm' && value.source !== 'fallback') return false;
  if (value.model !== null && typeof value.model !== 'string') return false;
  if (typeof value.summary !== 'string' || !value.summary.trim()) return false;
  if (typeof value.change_request !== 'string' || !value.change_request.trim()) return false;
  if (!Array.isArray(value.nodes) || value.nodes.length < 3 || value.nodes.length > 8) return false;
  if (!value.nodes.every((node) => isNode(node))) return false;
  const ids = new Set(value.nodes.map((node) => (node as ArchNode).id));
  if (ids.size !== value.nodes.length) return false;
  if (!Array.isArray(value.edges) || value.edges.length < 2) return false;
  if (!value.edges.every((edge) => isEdge(edge, ids))) return false;
  if (!Array.isArray(value.risks) || value.risks.length < 2 || value.risks.length > 4) return false;
  for (const risk of value.risks) {
    if (!isRecord(risk)) return false;
    if (typeof risk.title !== 'string' || typeof risk.mitigation !== 'string') return false;
    if (!risk.title.trim() || !risk.mitigation.trim()) return false;
    if (risk.node !== null && (typeof risk.node !== 'string' || !ids.has(risk.node))) return false;
  }
  if (!Array.isArray(value.questions) || value.questions.length < 2 || value.questions.length > 3) return false;
  if (!value.questions.every((item) => typeof item === 'string' && item.trim())) return false;
  if (!isEstimate(value.estimate)) return false;
  if (!isRecord(value.after_change)) return false;
  const change = value.after_change;
  if (!Array.isArray(change.add_nodes) || !change.add_nodes.every((node) => isNode(node))) return false;
  if (!Array.isArray(change.remove_node_ids) || !change.remove_node_ids.every((id) => typeof id === 'string')) {
    return false;
  }
  const future = new Set(ids);
  for (const id of change.remove_node_ids) {
    if (typeof id === 'string') future.delete(id);
  }
  for (const node of change.add_nodes) future.add((node as ArchNode).id);
  if (!Array.isArray(change.add_edges) || !change.add_edges.every((edge) => isEdge(edge, future))) return false;
  if (!Array.isArray(change.remove_edges)) return false;
  for (const edge of change.remove_edges) {
    if (!isRecord(edge) || typeof edge.from !== 'string' || typeof edge.to !== 'string') return false;
  }
  if (typeof change.client_reply !== 'string' || !change.client_reply.trim()) return false;
  return isEstimate(change.estimate);
}
