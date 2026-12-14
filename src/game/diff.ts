import type { AfterChange, ArchEdge, ArchNode, Estimate, ScenarioBody } from './types';

export interface AppliedChange {
  nodes: ArchNode[];
  edges: ArchEdge[];
  estimate: Estimate;
}

export type DiffStatus = 'same' | 'added' | 'removed';

export interface Marked<T> {
  item: T;
  status: DiffStatus;
}

function edgeKey(edge: { from: string; to: string }): string {
  return `${edge.from}->${edge.to}`;
}

export function applyChange(input: {
  nodes: readonly ArchNode[];
  edges: readonly ArchEdge[];
  after_change: AfterChange;
}): AppliedChange {
  const removed = new Set(input.after_change.remove_node_ids);
  const nodes: ArchNode[] = input.nodes.filter((node) => !removed.has(node.id));
  const ids = new Set(nodes.map((node) => node.id));
  for (const node of input.after_change.add_nodes) {
    if (ids.has(node.id)) continue;
    ids.add(node.id);
    nodes.push(node);
  }
  const drop = new Set(input.after_change.remove_edges.map((edge) => edgeKey(edge)));
  const edges: ArchEdge[] = [];
  const seen = new Set<string>();
  for (const edge of input.edges) {
    const key = edgeKey(edge);
    if (drop.has(key) || !ids.has(edge.from) || !ids.has(edge.to) || seen.has(key)) continue;
    seen.add(key);
    edges.push(edge);
  }
  for (const edge of input.after_change.add_edges) {
    const key = edgeKey(edge);
    if (!ids.has(edge.from) || !ids.has(edge.to) || seen.has(key)) continue;
    seen.add(key);
    edges.push(edge);
  }
  return { nodes, edges, estimate: input.after_change.estimate };
}

export function applyScenarioChange(scenario: ScenarioBody): AppliedChange {
  return applyChange(scenario);
}

export function markDiff(
  beforeNodes: readonly ArchNode[],
  afterNodes: readonly ArchNode[],
  beforeEdges: readonly ArchEdge[],
  afterEdges: readonly ArchEdge[],
): { nodes: Marked<ArchNode>[]; edges: Marked<ArchEdge>[] } {
  const afterIds = new Set(afterNodes.map((node) => node.id));
  const beforeIds = new Set(beforeNodes.map((node) => node.id));
  const nodes: Marked<ArchNode>[] = [];
  for (const node of beforeNodes) {
    nodes.push({ item: node, status: afterIds.has(node.id) ? 'same' : 'removed' });
  }
  for (const node of afterNodes) {
    if (!beforeIds.has(node.id)) nodes.push({ item: node, status: 'added' });
  }
  const afterEdgeKeys = new Set(afterEdges.map((edge) => edgeKey(edge)));
  const beforeEdgeKeys = new Set(beforeEdges.map((edge) => edgeKey(edge)));
  const edges: Marked<ArchEdge>[] = [];
  for (const edge of beforeEdges) {
    edges.push({ item: edge, status: afterEdgeKeys.has(edgeKey(edge)) ? 'same' : 'removed' });
  }
  for (const edge of afterEdges) {
    if (!beforeEdgeKeys.has(edgeKey(edge))) edges.push({ item: edge, status: 'added' });
  }
  return { nodes, edges };
}

function dayWord(count: number): string {
  const abs = Math.abs(count);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня';
  return 'дней';
}

function signed(value: number): string {
  const abs = Math.abs(value);
  const text = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  return value > 0 ? `+${text}` : `-${text}`;
}

function delta(before: number, after: number): number {
  const diff = Math.round((after - before) * 10) / 10;
  return Math.abs(diff) < 0.05 ? 0 : diff;
}

export function estimateDelta(before: Estimate, after: Estimate): string {
  const parts: string[] = [];
  const agent = delta(before.agent_h, after.agent_h);
  const misha = delta(before.misha_h, after.misha_h);
  const waits = delta(before.waits_h, after.waits_h);
  if (agent) parts.push(`${signed(agent)} ч агент`);
  if (misha) parts.push(`${signed(misha)} ч ревью`);
  if (waits) {
    if (Math.abs(waits) >= 24) {
      const days = Math.round(waits / 24);
      if (days !== 0) parts.push(`${signed(days)} ${dayWord(days)} ожидания`);
      else parts.push(`${signed(waits)} ч ожидания`);
    } else {
      parts.push(`${signed(waits)} ч ожидания`);
    }
  }
  return parts.length ? parts.join(', ') : 'срок без изменений';
}
