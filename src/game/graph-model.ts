import type { ArchEdge, ArchNode } from './types';

export interface GraphModel {
  nodes: ArchNode[];
  edges: ArchEdge[];
  pending: ArchEdge[];
  /** Индекс записи журнала, на которой узел появился впервые. */
  addedAt: Record<string, number>;
  /** Индекс последней применённой записи. Узлы с тем же addedAt — «новые». */
  lastEntry: number;
}

export interface GraphPatch {
  graph: GraphModel;
  addedIds: string[];
}

function edgeKey(edge: ArchEdge): string {
  return `${edge.from}->${edge.to}`;
}

export function emptyGraph(): GraphModel {
  return { nodes: [], edges: [], pending: [], addedAt: {}, lastEntry: 0 };
}

export function applyGraph(
  graph: GraphModel,
  nodesAdd: readonly ArchNode[],
  edgesAdd: readonly ArchEdge[],
  entry?: number,
): GraphPatch {
  const at = entry ?? graph.lastEntry;
  const nodes = graph.nodes.map((node) => ({ ...node }));
  const ids = new Set(nodes.map((node) => node.id));
  const addedIds: string[] = [];
  const addedAt = { ...graph.addedAt };
  for (const node of nodesAdd) {
    if (ids.has(node.id)) continue;
    nodes.push({ ...node });
    ids.add(node.id);
    addedIds.push(node.id);
    addedAt[node.id] = at;
  }

  const edges = graph.edges.map((edge) => ({ ...edge }));
  const have = new Set(edges.map(edgeKey));
  const stillPending: ArchEdge[] = [];
  const seenPending = new Set<string>();
  for (const edge of [...graph.pending, ...edgesAdd]) {
    if (!edge.from || !edge.to || edge.from === edge.to) continue;
    const key = edgeKey(edge);
    if (ids.has(edge.from) && ids.has(edge.to)) {
      if (!have.has(key)) {
        edges.push({ from: edge.from, to: edge.to });
        have.add(key);
      }
      continue;
    }
    if (seenPending.has(key)) continue;
    seenPending.add(key);
    stillPending.push({ from: edge.from, to: edge.to });
  }

  return { graph: { nodes, edges, pending: stillPending, addedAt, lastEntry: at }, addedIds };
}

/** Узлы, которые впервые появились на последней применённой записи. */
export function nodesAddedOnLastEntry(graph: GraphModel): string[] {
  return graph.nodes.filter((node) => graph.addedAt[node.id] === graph.lastEntry).map((node) => node.id);
}
