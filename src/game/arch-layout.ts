import type { ArchEdge, ArchNode, NodeGroup } from './types';

export const ARCH_TEXT_LINE = 20;
export const ARCH_PAD = 24;
export const ARCH_STROKE = 3;
export const ARCH_SHADOW = 4;
export const BADGE_W = 78;
export const BADGE_H = 22;
export const BADGE_ROT = -12;
export const BADGE_LIFT = 20;
export const ARCH_FONT_DESKTOP = 18;
export const ARCH_FONT_PORTRAIT = 16;

export const GROUP_CAPTION: Record<NodeGroup, string> = {
  core: 'ядро',
  data: 'данные',
  ai: 'AI',
  integration: 'интеграция',
  ops: 'ops',
  channel: 'канал',
};

const NODE_GAP = 46;
const ROW_GAP = 46;
const PORTRAIT_CHAR_W = 8.1;
const PAD_X = 10;
const HEADER_BAND = 46;
const LEGEND_ROW = 36;
const PORTRAIT_W = 348;

const SPOKES = ['data', 'ops', 'integration', 'channel', 'ai'] as const;
type Spoke = (typeof SPOKES)[number];



const NONE: ReadonlySet<string> = new Set();

export type ArchLayoutMode = 'desktop' | 'portrait';

export interface ArchPoint {
  x: number;
  y: number;
}

export const ROUTE_CLEARANCE = 10;

export interface ArchRoute {
  from: string;
  to: string;
  points: ArchPoint[];
  dashed?: boolean;
  arrow?: boolean;
}

export interface ArchPlacedNode extends ArchNode {
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  caption: string;
  isNew: boolean;
  sector: NodeGroup | 'hub';
  ring: number;
}

export interface ArchLayout {
  nodes: ArchPlacedNode[];
  edges: ArchEdge[];
  routes: ArchRoute[];
  width: number;
  height: number;
  hubId: string | null;
  header: string;
  legendY: number;
  legendRows: number;
  mode: ArchLayoutMode;
  labelFont: number;
  lineHeight: number;
}

interface Draft {
  node: ArchNode;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  caption: string;
  isNew: boolean;
  sector: NodeGroup | 'hub';
  ring: number;
  angle: number;
  radius: number;
  xScale: number;
}


const EMPTY: ArchLayout = {
  nodes: [],
  edges: [],
  routes: [],
  width: 0,
  height: 0,
  hubId: null,
  header: 'Схема проекта · 0 блоков',
  legendY: 0,
  legendRows: 0,
  mode: 'desktop',
  labelFont: ARCH_FONT_DESKTOP,
  lineHeight: ARCH_TEXT_LINE,
};

function wrapArchText(text: string, maxChars: number): string[] {
  const limit = Math.max(4, maxChars);
  const words = text.trim().split(/\s+/).filter((word) => word.length > 0);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  const flush = (): void => {
    if (!current) return;
    lines.push(current);
    current = '';
  };
  for (const word of words) {
    if (word.length > limit && word.includes('-') && word.indexOf('-') < limit) {
      const cutAt = word.indexOf('-') + 1;
      flush();
      lines.push(word.slice(0, cutAt));
      current = word.slice(cutAt);
      continue;
    }
    if (word.length > limit) {
      flush();
      let rest = word;
      while (rest.length > limit) {
        lines.push(rest.slice(0, limit));
        rest = rest.slice(limit);
      }
      current = rest;
      continue;
    }
    if (!current) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length <= limit) {
      current = `${current} ${word}`;
      continue;
    }
    flush();
    current = word;
  }
  flush();
  return lines;
}

function measure(label: string, width: number, charW: number, minH: number, line: number): { lines: string[]; h: number } {
  const chars = Math.max(4, Math.floor((width - PAD_X * 2) / charW));
  const lines = wrapArchText(label, chars);
  const block = 16 + 8 + lines.length * line;
  return { lines, h: Math.max(minH, block + 18) };
}

function keptEdges(nodes: readonly { id: string }[], edges: readonly ArchEdge[]): ArchEdge[] {
  const ids = new Set(nodes.map((node) => node.id));
  const seen = new Set<string>();
  const kept: ArchEdge[] = [];
  for (const edge of edges) {
    if (!ids.has(edge.from) || !ids.has(edge.to) || edge.from === edge.to) continue;
    const key = `${edge.from}->${edge.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push({ from: edge.from, to: edge.to });
  }
  return kept;
}

function legendRowCount(width: number): number {
  const need = 6 * 132 + 40;
  if (width >= need) return 1;
  if (width >= need / 2) return 2;
  return 3;
}

export function boxEdgePoint(
  node: { x: number; y: number; w: number; h: number },
  towardX: number,
  towardY: number,
): ArchPoint {
  const cx = node.x + node.w / 2;
  const cy = node.y + node.h / 2;
  const dx = towardX - cx;
  const dy = towardY - cy;
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return { x: cx, y: cy };
  const sx = Math.abs(dx) < 1e-6 ? Number.POSITIVE_INFINITY : node.w / 2 / Math.abs(dx);
  const sy = Math.abs(dy) < 1e-6 ? Number.POSITIVE_INFINITY : node.h / 2 / Math.abs(dy);
  const scale = Math.min(sx, sy);
  return { x: cx + dx * scale, y: cy + dy * scale };
}

function rotatedAabb(cx: number, cy: number, w: number, h: number, deg: number): { minX: number; minY: number; maxX: number; maxY: number } {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: Array<[number, number]> = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ];
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const [x, y] of corners) {
    const rx = cx + x * cos - y * sin;
    const ry = cy + x * sin + y * cos;
    minX = Math.min(minX, rx);
    minY = Math.min(minY, ry);
    maxX = Math.max(maxX, rx);
    maxY = Math.max(maxY, ry);
  }
  return { minX, minY, maxX, maxY };
}

export function badgeCenter(node: { x: number; y: number; w: number; h: number; isNew: boolean }): ArchPoint | null {
  if (!node.isNew) return null;
  return {
    x: node.x + node.w - BADGE_W / 2 + 4,
    // Штамп целиком над верхней гранью блока, чтобы не закрывать подпись категории.
    y: node.y - BADGE_LIFT,
  };
}

export function decoratedBounds(node: {
  x: number;
  y: number;
  w: number;
  h: number;
  isNew: boolean;
}): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = node.x - ARCH_STROKE;
  let minY = node.y - ARCH_STROKE;
  let maxX = node.x + node.w + ARCH_STROKE + ARCH_SHADOW;
  let maxY = node.y + node.h + ARCH_STROKE + ARCH_SHADOW;
  const center = badgeCenter(node);
  if (center) {
    const badge = rotatedAabb(center.x, center.y, BADGE_W + 4, BADGE_H + 4, BADGE_ROT);
    minX = Math.min(minX, badge.minX);
    minY = Math.min(minY, badge.minY);
    maxX = Math.max(maxX, badge.maxX);
    maxY = Math.max(maxY, badge.maxY);
  }
  return { minX, minY, maxX, maxY };
}

function pickHub(nodes: readonly ArchNode[]): ArchNode | null {
  return nodes.find((node) => node.id === 'api') ?? nodes.find((node) => node.group === 'core') ?? null;
}

function makeDraft(
  node: ArchNode,
  width: number,
  charW: number,
  minH: number,
  line: number,
  fresh: ReadonlySet<string>,
  sector: NodeGroup | 'hub',
  ring: number,
  xScale: number,
): Draft {
  const sized = measure(node.label, width, charW, minH, line);
  return {
    node,
    x: 0,
    y: 0,
    w: width,
    h: sized.h,
    lines: sized.lines,
    caption: GROUP_CAPTION[node.group],
    isNew: fresh.has(node.id),
    sector,
    ring,
    angle: 0,
    radius: 0,
    xScale,
  };
}

function growHub(hub: Draft, spokes: readonly Draft[]): void {
  let maxArea = 0;
  for (const spoke of spokes) maxArea = Math.max(maxArea, spoke.w * spoke.h);
  if (hub.w * hub.h <= maxArea) hub.h = Math.ceil(maxArea / hub.w) + 10;
}

type Box = { id: string; x: number; y: number; w: number; h: number };



const GRID_COL_W = 200;
const GRID_TRUNK_GAP = 44;
const GRID_MID_GAP = 104;
const GRID_HUB_W = 360;
const GRID_CORE_GAP = 46;
const GRID_CHAR_W = 8.6;
export const ARCH_FONT_GRID = 16;

function hubLink(hubId: string, nodeId: string, edges: readonly ArchEdge[]): 'out' | 'in' | null {
  if (edges.some((edge) => edge.from === hubId && edge.to === nodeId)) return 'out';
  if (edges.some((edge) => edge.from === nodeId && edge.to === hubId)) return 'in';
  return null;
}

function linkRoute(hubId: string, nodeId: string, edges: readonly ArchEdge[], points: ArchPoint[]): ArchRoute {
  const dir = hubLink(hubId, nodeId, edges);
  if (dir === 'out') return { from: hubId, to: nodeId, points };
  if (dir === 'in') return { from: nodeId, to: hubId, points: [...points].reverse() };
  return { from: hubId, to: nodeId, points, dashed: true, arrow: false };
}

function sideTrunk(side: readonly Box[], hub: Box, left: boolean): number {
  const xs = [...new Set(side.map((node) => node.x))].sort((a, b) => a - b);
  if (xs.length >= 2) {
    const inner = left ? xs[xs.length - 1]! : xs[1]!;
    const outer = left ? xs[xs.length - 2]! : xs[0]!;
    const outerBox = side.find((node) => node.x === outer)!;
    return left ? (outerBox.x + outerBox.w + inner) / 2 : (outerBox.x + outerBox.w + inner) / 2;
  }
  if (xs.length === 1) {
    const box = side[0]!;
    return left ? Math.min(box.x + box.w + 22, hub.x - 12) : Math.max(box.x - 22, hub.x + hub.w + 12);
  }
  return left ? hub.x - 22 : hub.x + hub.w + 22;
}

function routePortrait(nodes: readonly Box[], edges: readonly ArchEdge[], hubId: string | null): ArchRoute[] {
  if (!hubId) return [];
  const hub = nodes.find((node) => node.id === hubId);
  if (!hub) return [];
  const trunkX = hub.x + hub.w / 2;
  const routes: ArchRoute[] = [];
  for (const other of nodes) {
    if (other.id === hubId) continue;
    const y = other.y + other.h / 2;
    const above = y <= hub.y + hub.h / 2;
    const hubPoint = { x: trunkX, y: above ? hub.y : hub.y + hub.h };
    const nodeX = other.x + other.w / 2 <= trunkX ? other.x + other.w : other.x;
    routes.push(linkRoute(hubId, other.id, edges, [hubPoint, { x: trunkX, y }, { x: nodeX, y }]));
  }
  return routes;
}

function routeDesktop(nodes: readonly Box[], edges: readonly ArchEdge[], hubId: string | null): ArchRoute[] {
  if (!hubId) return [];
  const hub = nodes.find((node) => node.id === hubId);
  if (!hub) return [];
  const hubCx = hub.x + hub.w / 2;
  const hubCy = hub.y + hub.h / 2;
  const others = nodes.filter((node) => node.id !== hubId);
  const leftSide = others.filter((node) => node.x + node.w / 2 < hubCx);
  const rightSide = others.filter((node) => node.x + node.w / 2 >= hubCx);
  const trunkL = sideTrunk(leftSide, hub, true);
  const trunkR = sideTrunk(rightSide, hub, false);
  const routes: ArchRoute[] = [];
  for (const other of others) {
    const left = other.x + other.w / 2 < hubCx;
    const trunkX = left ? trunkL : trunkR;
    const y = other.y + other.h / 2;
    const hubPoint = { x: left ? hub.x : hub.x + hub.w, y: hubCy };
    const nodeX = other.x + other.w / 2 < trunkX ? other.x + other.w : other.x;
    routes.push(linkRoute(hubId, other.id, edges, [hubPoint, { x: trunkX, y: hubCy }, { x: trunkX, y }, { x: nodeX, y }]));
  }
  return routes;
}

function flowSide(items: readonly Draft[], y: number, x0: number, x1: number): number {
  let cursor = y;
  for (let index = 0; index < items.length; index += 2) {
    const a = items[index]!;
    const b = items[index + 1];
    const rowH = Math.max(a.h, b?.h ?? a.h);
    a.x = x0;
    a.y = cursor + (rowH - a.h) / 2;
    if (b) {
      b.x = x1;
      b.y = cursor + (rowH - b.h) / 2;
    }
    cursor += rowH + ROW_GAP;
  }
  return cursor - (items.length > 0 ? ROW_GAP : 0);
}

function sideHeight(items: readonly Draft[]): number {
  return flowSide(items, 0, 0, 0);
}

function layoutGrid(nodes: readonly ArchNode[], edges: readonly ArchEdge[], freshIds: ReadonlySet<string>): ArchLayout {
  const hubNode = pickHub(nodes);
  const line = ARCH_TEXT_LINE;
  const make = (node: ArchNode, sector: NodeGroup | 'hub'): Draft =>
    makeDraft(node, GRID_COL_W, GRID_CHAR_W, 76, line, freshIds, sector, 0, 1);
  const byGroup = (groups: readonly NodeGroup[]): Draft[] => {
    const out: Draft[] = [];
    for (const group of groups) {
      for (const node of nodes) {
        if (hubNode && node.id === hubNode.id) continue;
        if (node.group === group) out.push(make(node, group));
      }
    }
    return out;
  };
  const left = byGroup(['ai', 'channel', 'integration']);
  const right = byGroup(['data', 'ops']);
  const known = new Set<string>(['ai', 'channel', 'integration', 'data', 'ops']);
  for (const node of nodes) {
    if (hubNode && node.id === hubNode.id) continue;
    if (known.has(node.group)) continue;
    (left.length <= right.length ? left : right).push(make(node, 'core'));
  }
  while (left.length - right.length > 3) right.push(left.pop()!);
  while (right.length - left.length > 3) left.push(right.pop()!);
  const xs = [ARCH_PAD];
  xs.push(xs[0]! + GRID_COL_W + GRID_TRUNK_GAP);
  xs.push(xs[1]! + GRID_COL_W + GRID_MID_GAP);
  xs.push(xs[2]! + GRID_COL_W + GRID_TRUNK_GAP);
  const fullW = xs[3]! + GRID_COL_W + ARCH_PAD;
  const split = (items: Draft[]): [Draft[], Draft[]] => {
    const half = Math.ceil(items.length / 2 / 2) * 2;
    return [items.slice(0, half), items.slice(half)];
  };
  const [leftUp, leftDown] = split(left);
  const [rightUp, rightDown] = split(right);
  const top = ARCH_PAD + HEADER_BAND;
  const upH = Math.max(sideHeight(leftUp), sideHeight(rightUp));
  flowSide(leftUp, top + upH - sideHeight(leftUp), xs[0]!, xs[1]!);
  flowSide(rightUp, top + upH - sideHeight(rightUp), xs[3]!, xs[2]!);
  const hasUp = leftUp.length + rightUp.length > 0;
  let y = top + (hasUp ? upH + GRID_CORE_GAP : 0);
  const drafts: Draft[] = [...leftUp, ...rightUp];
  if (hubNode) {
    const hub = makeDraft(hubNode, GRID_HUB_W, GRID_CHAR_W, 96, line, freshIds, 'hub', 0, 1);
    hub.x = (fullW - hub.w) / 2;
    hub.y = y;
    y += hub.h + GRID_CORE_GAP;
    drafts.push(hub);
  }
  flowSide(leftDown, y, xs[0]!, xs[1]!);
  flowSide(rightDown, y, xs[3]!, xs[2]!);
  drafts.push(...leftDown, ...rightDown);
  return finalize(drafts, edges, 'desktop', fullW, ARCH_FONT_GRID, line);
}

export function routeDiagram(
  nodes: readonly Box[],
  edges: readonly ArchEdge[],
  mode: ArchLayoutMode,
  hubId: string | null,
): ArchRoute[] {
  if (mode === 'portrait') return routePortrait(nodes, edges, hubId);
  return routeDesktop(nodes, edges, hubId);
}

function toPlaced(draft: Draft): ArchPlacedNode {
  return {
    ...draft.node,
    x: draft.x,
    y: draft.y,
    w: draft.w,
    h: draft.h,
    lines: draft.lines,
    caption: draft.caption,
    isNew: draft.isNew,
    sector: draft.sector,
    ring: draft.ring,
  };
}

function finalize(
  drafts: Draft[],
  edges: readonly ArchEdge[],
  mode: ArchLayoutMode,
  minWidth: number,
  labelFont: number,
  lineHeight: number,
): ArchLayout {
  if (drafts.length === 0) return { ...EMPTY, mode, labelFont, lineHeight };
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const node of drafts) {
    const bounds = decoratedBounds(node);
    minX = Math.min(minX, bounds.minX);
    minY = Math.min(minY, bounds.minY);
    maxX = Math.max(maxX, bounds.maxX);
    maxY = Math.max(maxY, bounds.maxY);
  }
  const shiftX = ARCH_PAD - minX;
  const shiftY = ARCH_PAD + HEADER_BAND - minY;
  for (const node of drafts) {
    node.x += shiftX;
    node.y += shiftY;
  }
  maxX += shiftX;
  maxY += shiftY;
  let width = maxX + ARCH_PAD;
  const extra = Math.max(0, minWidth - width);
  if (extra > 0) {
    for (const node of drafts) node.x += extra / 2;
    width = minWidth;
    maxX += extra / 2;
  }
  const rows = legendRowCount(width);
  let legendY = maxY + 20;
  let height = legendY + rows * LEGEND_ROW + ARCH_PAD;
  const kept = keptEdges(
    drafts.map((draft) => draft.node),
    edges,
  );
  const placed = drafts.map(toPlaced);
  const hubId = drafts.find((node) => node.sector === 'hub')?.node.id ?? null;
  let routes = routeDiagram(placed, kept, mode, hubId);
  let routeMinX = 0;
  let routeMinY = 0;
  let routeMaxX = width;
  let routeMaxY = height;
  for (const route of routes) {
    for (const point of route.points) {
      routeMinX = Math.min(routeMinX, point.x);
      routeMinY = Math.min(routeMinY, point.y);
      routeMaxX = Math.max(routeMaxX, point.x);
      routeMaxY = Math.max(routeMaxY, point.y);
    }
  }
  const padX = routeMinX < ARCH_PAD ? ARCH_PAD - routeMinX : 0;
  const padY = routeMinY < ARCH_PAD ? ARCH_PAD - routeMinY : 0;
  if (padX !== 0 || padY !== 0) {
    for (const node of placed) {
      node.x += padX;
      node.y += padY;
    }
    for (const route of routes) {
      for (const point of route.points) {
        point.x += padX;
        point.y += padY;
      }
    }
    legendY += padY;
    routeMaxX += padX;
    routeMaxY += padY;
  }
  width = Math.max(width + padX, routeMaxX + ARCH_PAD);
  height = Math.max(height + padY, routeMaxY + ARCH_PAD, legendY + rows * LEGEND_ROW + ARCH_PAD);
  const hub = drafts.find((node) => node.sector === 'hub');
  return {
    nodes: placed,
    edges: kept,
    routes,
    width,
    height,
    hubId: hub?.node.id ?? null,
    header: `Схема проекта · ${drafts.length} блоков`,
    legendY,
    legendRows: rows,
    mode,
    labelFont,
    lineHeight,
  };
}

function flowColumns(items: readonly Draft[], y: number, colW: number, gutter: number): number {
  let cursor = y;
  for (let index = 0; index < items.length; index += 2) {
    const left = items[index]!;
    const right = items[index + 1];
    const rowH = Math.max(left.h, right?.h ?? left.h);
    left.x = ARCH_PAD;
    left.y = cursor;
    if (right) {
      right.x = ARCH_PAD + colW + gutter;
      right.y = cursor;
    }
    cursor += rowH + ROW_GAP;
  }
  return cursor;
}

function layoutPortrait(nodes: readonly ArchNode[], edges: readonly ArchEdge[], freshIds: ReadonlySet<string>): ArchLayout {
  const hubNode = pickHub(nodes);
  const line = 20;
  const gutter = 40;
  const colW = Math.floor((PORTRAIT_W - ARCH_PAD * 2 - gutter) / 2);
  const spokes = new Map<Spoke, ArchNode[]>();
  for (const group of SPOKES) spokes.set(group, []);
  const satellites: ArchNode[] = [];
  for (const node of nodes) {
    if (hubNode && node.id === hubNode.id) continue;
    if ((SPOKES as readonly string[]).includes(node.group)) spokes.get(node.group as Spoke)?.push(node);
    else satellites.push(node);
  }
  const aboveOrder: Spoke[] = ['ai', 'channel'];
  const belowOrder: Spoke[] = ['data', 'ops', 'integration'];
  const make = (node: ArchNode, sector: NodeGroup | 'hub', ring: number): Draft =>
    makeDraft(node, colW, PORTRAIT_CHAR_W, 68, line, freshIds, sector, ring, 1);
  const above: Draft[] = [];
  for (const group of aboveOrder) {
    for (const node of spokes.get(group) ?? []) above.push(make(node, group, 0));
  }
  const below: Draft[] = [];
  for (const group of belowOrder) {
    for (const node of spokes.get(group) ?? []) below.push(make(node, group, 0));
  }
  const extra = satellites.map((node) => make(node, 'core', 2));
  if (above.length === 0 && below.length + extra.length > 1) {
    const pool = [...below, ...extra];
    const half = Math.ceil(pool.length / 2);
    above.push(...pool.slice(0, half));
    below.length = 0;
    extra.length = 0;
    below.push(...pool.slice(half));
  } else {
    above.push(...extra);
  }
  const hub = hubNode
    ? makeDraft(hubNode, Math.min(230, PORTRAIT_W - ARCH_PAD * 2), PORTRAIT_CHAR_W, 96, line, freshIds, 'hub', 0, 1)
    : null;
  if (hub) growHub(hub, [...above, ...below]);
  let y = ARCH_PAD + HEADER_BAND;
  y = flowColumns(above, y, colW, gutter);
  const drafts: Draft[] = [...above];
  if (hub) {
    hub.x = (PORTRAIT_W - hub.w) / 2;
    hub.y = y;
    y += hub.h + NODE_GAP;
    drafts.push(hub);
  }
  flowColumns(below, y, colW, gutter);
  drafts.push(...below);
  return finalize(drafts, edges, 'portrait', PORTRAIT_W, ARCH_FONT_PORTRAIT, line);
}

export function layoutArchitecture(
  nodes: readonly ArchNode[],
  edges: readonly ArchEdge[],
  freshIds: ReadonlySet<string> = NONE,
  mode: ArchLayoutMode = 'desktop',
): ArchLayout {
  if (nodes.length === 0) return EMPTY;
  if (mode === 'portrait') return layoutPortrait(nodes, edges, freshIds);
  return layoutGrid(nodes, edges, freshIds);
}
