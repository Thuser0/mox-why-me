import type { ArchEdge, ArchNode } from './types';

export type LayoutMode = 'desktop' | 'mobile';

export interface PlacedNode extends ArchNode {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutResult {
  nodes: PlacedNode[];
  width: number;
  height: number;
}

const DESKTOP = { w: 200, h: 112, gapX: 36, gapY: 16, pad: 20 };
const MOBILE = { w: 300, h: 108, gapX: 12, gapY: 14, layerGap: 22, pad: 12, maxW: 336 };

export function layoutModeFor(width: number): LayoutMode {
  return width < 760 ? 'mobile' : 'desktop';
}

export function nodeDepths(nodes: readonly { id: string }[], edges: readonly ArchEdge[]): Map<string, number> {
  const ids = new Set(nodes.map((node) => node.id));
  const memo = new Map<string, number>();
  const visiting = new Set<string>();

  function depth(id: string): number {
    const cached = memo.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const preds = edges.filter((edge) => edge.to === id && ids.has(edge.from)).map((edge) => edge.from);
    const value = preds.length === 0 ? 0 : 1 + Math.max(...preds.map((pred) => depth(pred)));
    visiting.delete(id);
    memo.set(id, value);
    return value;
  }

  for (const node of nodes) depth(node.id);
  return memo;
}

export function layoutGraph(nodes: readonly ArchNode[], edges: readonly ArchEdge[], mode: LayoutMode): LayoutResult {
  if (nodes.length === 0) return { nodes: [], width: 0, height: 0 };
  const depth = nodeDepths(nodes, edges);
  const maxDepth = Math.max(...nodes.map((node) => depth.get(node.id) ?? 0));
  const layers: ArchNode[][] = Array.from({ length: maxDepth + 1 }, () => []);
  for (const node of nodes) layers[depth.get(node.id) ?? 0]?.push(node);

  if (mode === 'desktop') {
    const { w, h, gapX, gapY, pad } = DESKTOP;
    const tallest = Math.max(...layers.map((layer) => layer.length));
    const height = pad * 2 + tallest * h + Math.max(0, tallest - 1) * gapY;
    const width = pad * 2 + layers.length * w + Math.max(0, layers.length - 1) * gapX;
    const placed: PlacedNode[] = [];
    layers.forEach((layer, layerIndex) => {
      const layerHeight = layer.length * h + Math.max(0, layer.length - 1) * gapY;
      const y0 = (height - layerHeight) / 2;
      const x = pad + layerIndex * (w + gapX);
      layer.forEach((node, index) => {
        placed.push({ ...node, x, y: y0 + index * (h + gapY), w, h });
      });
    });
    return { nodes: placed, width, height };
  }

  const { w, h, gapX, gapY, layerGap, pad, maxW } = MOBILE;
  const inner = maxW - pad * 2;
  const placed: PlacedNode[] = [];
  let cursor = pad;
  for (const layer of layers) {
    const rows: ArchNode[][] = [];
    let row: ArchNode[] = [];
    let rowWidth = 0;
    for (const node of layer) {
      const next = row.length === 0 ? w : rowWidth + gapX + w;
      if (row.length > 0 && next > inner) {
        rows.push(row);
        row = [];
        rowWidth = 0;
      }
      row.push(node);
      rowWidth = row.length === 1 ? w : rowWidth + gapX + w;
    }
    if (row.length) rows.push(row);
    for (const line of rows) {
      const lineWidth = line.length * w + Math.max(0, line.length - 1) * gapX;
      let x = pad + Math.max(0, (inner - lineWidth) / 2);
      for (const node of line) {
        placed.push({ ...node, x, y: cursor, w, h });
        x += w + gapX;
      }
      cursor += h + gapY;
    }
    cursor += layerGap - gapY;
  }
  return { nodes: placed, width: maxW, height: Math.max(cursor + pad - (layerGap - gapY), pad * 2 + h) };
}
