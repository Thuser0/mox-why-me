import type { ArchEdge, ArchNode, NodeGroup } from './types';

export const ARCH_TEXT_LINE = 18;

export const GROUP_CAPTION: Record<NodeGroup, string> = {
  core: 'ядро',
  data: 'данные',
  ai: 'AI',
  integration: 'интеграция',
  ops: 'ops',
  channel: 'канал',
};

const SPOKE_W = 136;
const HUB_W = 232;
const GAP = 14;
const CHAR_W = 8.1;
const HUB_CHAR_W = 8.6;
const PAD_X = 8;
const MIN_SPOKE_H = 74;
const MIN_HUB_H = 108;
const MARGIN = 26;
const HEADER_BAND = 42;
const MIN_WIDTH = 760;
const LEGEND_ROW = 40;
const STAMP_OVERHANG = 18;
const SEPARATE_GAP = 10;
const ANGLE_GAP = 8;

const SPOKES = ['data', 'ops', 'integration', 'channel', 'ai'] as const;
type Spoke = (typeof SPOKES)[number];

/** Жёсткие пределы сектора: внутри них группа остаётся в своей стороне компаса. */
const HARD: Record<Spoke, { lo: number; hi: number }> = {
  data: { lo: -36, hi: 24 },
  ops: { lo: 34, hi: 76 },
  integration: { lo: 88, hi: 158 },
  channel: { lo: 170, hi: 206 },
  ai: { lo: 220, hi: 308 },
};

/** Узкое ядро сектора, от которого он растёт, если узлов много. */
const CORE: Record<Spoke, { lo: number; hi: number }> = {
  data: { lo: -14, hi: 10 },
  ops: { lo: 44, hi: 64 },
  integration: { lo: 108, hi: 138 },
  channel: { lo: 174, hi: 196 },
  ai: { lo: 252, hi: 288 },
};

const NONE: ReadonlySet<string> = new Set();

export interface ArchPlacedNode extends ArchNode {
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  caption: string;
  isNew: boolean;
  /** 'hub' — центральное ядро, иначе сектор, в котором лежит узел. */
  sector: NodeGroup | 'hub';
  ring: number;
}

export interface ArchLayout {
  nodes: ArchPlacedNode[];
  edges: ArchEdge[];
  width: number;
  height: number;
  hubId: string | null;
  header: string;
  legendY: number;
  legendRows: number;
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
}

interface Win {
  lo: number;
  hi: number;
}

const EMPTY: ArchLayout = {
  nodes: [],
  edges: [],
  width: 0,
  height: 0,
  hubId: null,
  header: 'Схема проекта · 0 блоков',
  legendY: 0,
  legendRows: 0,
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

function measure(label: string, width: number, charW: number, minH: number): { lines: string[]; h: number } {
  const chars = Math.max(4, Math.floor((width - PAD_X * 2) / charW));
  const lines = wrapArchText(label, chars);
  const block = 16 + 8 + lines.length * ARCH_TEXT_LINE;
  return { lines, h: Math.max(minH, block + 16) };
}

function keptEdges(nodes: readonly { id: string }[], edges: readonly ArchEdge[]): ArchEdge[] {
  const ids = new Set(nodes.map((node) => node.id));
  const seen = new Set<string>();
  const kept: ArchEdge[] = [];
  for (const edge of edges) {
    if (!ids.has(edge.from) || !ids.has(edge.to)) continue;
    const key = `${edge.from}->${edge.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push({ from: edge.from, to: edge.to });
  }
  return kept;
}

function legendRowCount(width: number): number {
  const need = 6 * 128 + 86;
  if (width >= need) return 1;
  if (width >= need / 2) return 2;
  return 3;
}

export function boxEdgePoint(
  node: { x: number; y: number; w: number; h: number },
  towardX: number,
  towardY: number,
): { x: number; y: number } {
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

function radialExtent(w: number, h: number, deg: number): number {
  const rad = (deg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const tx = Math.abs(dx) > 1e-6 ? w / 2 / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const ty = Math.abs(dy) > 1e-6 ? h / 2 / Math.abs(dy) : Number.POSITIVE_INFINITY;
  return Math.min(tx, ty);
}

function separationNeed(anchorDeg: number, w: number, h: number, gap: number): number {
  const tangent = ((anchorDeg + 90) * Math.PI) / 180;
  const ax = Math.abs(Math.cos(tangent));
  const ay = Math.abs(Math.sin(tangent));
  const needX = ax > 0.05 ? (w + gap) / ax : Number.POSITIVE_INFINITY;
  const needY = ay > 0.05 ? (h + gap) / ay : Number.POSITIVE_INFINITY;
  return Math.min(needX, needY);
}

function spread(lo: number, hi: number, count: number): number[] {
  if (count <= 0) return [];
  if (count === 1 || hi - lo < 0.5) return [(lo + hi) / 2];
  const inset = Math.min(3, (hi - lo) * 0.05);
  const a = lo + inset;
  const b = hi - inset;
  return Array.from({ length: count }, (_, index) => a + ((b - a) * index) / (count - 1));
}

function splitRings<T>(items: readonly T[]): [T[], T[]] {
  if (items.length <= 3) return [items.slice(), []];
  const inner = Math.ceil(items.length / 2);
  return [items.slice(0, inner), items.slice(inner)];
}

function desiredSpan(count: number): number {
  if (count <= 1) return 0;
  const perRing = count > 3 ? Math.ceil(count / 2) : count;
  return 14 + 22 * (perRing - 1);
}

function forwardGap(from: Win, to: Win, fromGroup: Spoke, toGroup: Spoke): number {
  let toLo = to.lo;
  if (SPOKES.indexOf(toGroup) <= SPOKES.indexOf(fromGroup)) toLo += 360;
  return toLo - from.hi;
}

function allocateSectors(counts: ReadonlyMap<Spoke, number>): Map<Spoke, Win> {
  const present = SPOKES.filter((group) => (counts.get(group) ?? 0) > 0);
  const win = new Map<Spoke, Win>();
  for (const group of present) {
    const core = CORE[group];
    if ((counts.get(group) ?? 0) <= 1) {
      const mid = (core.lo + core.hi) / 2;
      win.set(group, { lo: mid, hi: mid });
    } else {
      win.set(group, { lo: core.lo, hi: core.hi });
    }
  }

  const neighbor = (group: Spoke, step: number): Spoke | null => {
    const index = SPOKES.indexOf(group);
    for (let hop = 1; hop < SPOKES.length; hop += 1) {
      const candidate = SPOKES[(index + step * hop + SPOKES.length) % SPOKES.length]!;
      if (present.includes(candidate)) return candidate;
    }
    return null;
  };

  for (let iter = 0; iter < 16; iter += 1) {
    const needy = present
      .map((group) => {
        const box = win.get(group)!;
        return { group, deficit: desiredSpan(counts.get(group) ?? 0) - (box.hi - box.lo) };
      })
      .filter((item) => item.deficit > 0.4)
      .sort((a, b) => b.deficit - a.deficit);
    if (needy.length === 0) break;
    let grew = false;
    for (const { group, deficit } of needy) {
      const box = win.get(group)!;
      const prev = neighbor(group, -1);
      const next = neighbor(group, 1);
      const rawLeft = prev ? forwardGap(win.get(prev)!, box, prev, group) - ANGLE_GAP : 80;
      const rawRight = next ? forwardGap(box, win.get(next)!, group, next) - ANGLE_GAP : 80;
      const roomLeft = Math.max(0, Math.min(rawLeft, box.lo - HARD[group].lo));
      const roomRight = Math.max(0, Math.min(rawRight, HARD[group].hi - box.hi));
      const room = roomLeft + roomRight;
      if (room <= 0.4) continue;
      const take = Math.min(deficit, room);
      const left = room === 0 ? 0 : (take * roomLeft) / room;
      const right = take - left;
      box.lo -= left;
      box.hi += right;
      grew = true;
    }
    if (!grew) break;
  }
  return win;
}

function radiusOf(node: Draft): number {
  return Math.hypot(node.x + node.w / 2, node.y + node.h / 2);
}

function setRadius(node: Draft, radius: number): void {
  const rad = (node.angle * Math.PI) / 180;
  const cx = Math.cos(rad) * radius;
  const cy = Math.sin(rad) * radius;
  node.x = cx - node.w / 2;
  node.y = cy - node.h / 2;
}

function placeAt(node: Draft, angle: number, radius: number): void {
  node.angle = angle;
  setRadius(node, radius);
}

function ringRadius(nodes: readonly Draft[], angles: readonly number[], anchor: number, minR: number, hub: Draft): number {
  let radius = minR;
  for (let index = 0; index < nodes.length; index += 1) {
    const angle = angles[index] ?? anchor;
    const spoke = nodes[index]!;
    radius = Math.max(radius, radialExtent(hub.w, hub.h, angle) + radialExtent(spoke.w, spoke.h, angle) + GAP);
  }
  if (nodes.length >= 2) {
    const span = Math.abs((angles[angles.length - 1] ?? 0) - (angles[0] ?? 0));
    if (span > 0.5) {
      const step = ((span * Math.PI) / 180) / (nodes.length - 1);
      const maxW = Math.max(...nodes.map((node) => node.w));
      const maxH = Math.max(...nodes.map((node) => node.h));
      const need = separationNeed(anchor, maxW, maxH, GAP);
      const chord = (need / 2) / Math.sin(step / 2);
      if (Number.isFinite(chord)) radius = Math.max(radius, chord);
    }
  }
  return radius;
}

function maxExtent(nodes: readonly Draft[], angles: readonly number[]): number {
  let extent = 0;
  for (let index = 0; index < nodes.length; index += 1) {
    extent = Math.max(extent, radialExtent(nodes[index]!.w, nodes[index]!.h, angles[index] ?? 0));
  }
  return extent;
}

function meanAngle(degrees: readonly number[]): number {
  let x = 0;
  let y = 0;
  for (const deg of degrees) {
    const rad = (deg * Math.PI) / 180;
    x += Math.cos(rad);
    y += Math.sin(rad);
  }
  if (x === 0 && y === 0) return 0;
  return (Math.atan2(y, x) * 180) / Math.PI;
}

function normDeg(deg: number): number {
  const value = deg % 360;
  return value < 0 ? value + 360 : value;
}

function angGap(a: number, b: number): number {
  const delta = Math.abs(normDeg(a) - normDeg(b));
  return Math.min(delta, 360 - delta);
}

function penetration(a: Draft, b: Draft, gap: number): number {
  const dx = Math.abs(a.x + a.w / 2 - (b.x + b.w / 2));
  const dy = Math.abs(a.y + a.h / 2 - (b.y + b.h / 2));
  const overlapX = (a.w + b.w) / 2 + gap - dx;
  const overlapY = (a.h + b.h) / 2 + gap - dy;
  if (overlapX <= 0 || overlapY <= 0) return 0;
  return Math.min(overlapX, overlapY);
}

function pushFamily(node: Draft, amount: number, all: readonly Draft[]): void {
  const radiusBump = Math.max(4, amount);
  for (const other of all) {
    if (other.sector === 'hub') continue;
    const sameFan = other.sector === node.sector && node.sector !== 'core' && other.ring >= node.ring;
    if (other !== node && !sameFan) continue;
    setRadius(other, Math.min(980, radiusOf(other) + radiusBump));
  }
}

function separate(all: Draft[], hub: Draft | null): void {
  const spokes = all.filter((node) => node.sector !== 'hub');
  for (let pass = 0; pass < 48; pass += 1) {
    let moved = false;
    if (hub) {
      for (const node of spokes) {
        const pen = penetration(node, hub, SEPARATE_GAP);
        if (pen <= 0.5) continue;
        pushFamily(node, pen + 2, spokes);
        moved = true;
      }
    }
    const ordered = spokes.slice().sort((a, b) => (a.node.id < b.node.id ? -1 : 1));
    for (let i = 0; i < ordered.length; i += 1) {
      for (let j = i + 1; j < ordered.length; j += 1) {
        const left = ordered[i]!;
        const right = ordered[j]!;
        const pen = penetration(left, right, SEPARATE_GAP);
        if (pen <= 0.5) continue;
        const further = radiusOf(left) > radiusOf(right) ? left : right;
        const sin = Math.sin((angGap(left.angle, right.angle) * Math.PI) / 180);
        const amount = sin < 0.08 ? pen + 2 : Math.min(90, (pen + 2) / Math.max(0.2, sin));
        pushFamily(further, amount, spokes);
        moved = true;
      }
    }
    if (!moved) break;
  }
}

function pickHub(nodes: readonly ArchNode[]): ArchNode | null {
  return nodes.find((node) => node.id === 'api') ?? nodes.find((node) => node.group === 'core') ?? null;
}

function makeDraft(node: ArchNode, width: number, charW: number, minH: number, fresh: ReadonlySet<string>, sector: NodeGroup | 'hub', ring: number): Draft {
  const sized = measure(node.label, width, charW, minH);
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
  };
}

function publish(drafts: readonly Draft[], edges: readonly ArchEdge[]): ArchLayout {
  if (drafts.length === 0) return EMPTY;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of drafts) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y - (node.isNew ? STAMP_OVERHANG : 0));
    maxX = Math.max(maxX, node.x + node.w + (node.isNew ? STAMP_OVERHANG : 0));
    maxY = Math.max(maxY, node.y + node.h);
  }
  const shiftX = MARGIN - minX;
  const shiftY = MARGIN + HEADER_BAND - minY;
  for (const node of drafts) {
    node.x += shiftX;
    node.y += shiftY;
  }
  let width = maxX - minX + MARGIN * 2;
  const extra = Math.max(0, MIN_WIDTH - width);
  if (extra > 0) {
    for (const node of drafts) node.x += extra / 2;
    width = MIN_WIDTH;
  }
  const rows = legendRowCount(width);
  const legendY = maxY - minY + MARGIN + HEADER_BAND + 28;
  const height = legendY + rows * LEGEND_ROW + 12;
  const hub = drafts.find((node) => node.sector === 'hub');
  return {
    nodes: drafts.map((draft) => ({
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
    })),
    edges: keptEdges(drafts.map((draft) => draft.node), edges),
    width,
    height,
    hubId: hub?.node.id ?? null,
    header: `Схема проекта · ${drafts.length} блоков`,
    legendY,
    legendRows: rows,
  };
}

export function layoutArchitecture(
  nodes: readonly ArchNode[],
  edges: readonly ArchEdge[],
  freshIds: ReadonlySet<string> = NONE,
): ArchLayout {
  if (nodes.length === 0) return EMPTY;
  const hubNode = pickHub(nodes);
  const drafts: Draft[] = [];
  let hub: Draft | null = null;
  if (hubNode) {
    hub = makeDraft(hubNode, HUB_W, HUB_CHAR_W, MIN_HUB_H, freshIds, 'hub', 0);
    const spokeArea = nodes
      .filter((node) => node.id !== hubNode.id)
      .reduce((max, node) => Math.max(max, SPOKE_W * measure(node.label, SPOKE_W, CHAR_W, MIN_SPOKE_H).h), 0);
    if (hub.w * hub.h <= spokeArea) hub.h = Math.ceil(spokeArea / hub.w) + 12;
    hub.x = -hub.w / 2;
    hub.y = -hub.h / 2;
    drafts.push(hub);
  }

  const spokes = new Map<Spoke, ArchNode[]>();
  for (const group of SPOKES) spokes.set(group, []);
  const satellites: ArchNode[] = [];
  for (const node of nodes) {
    if (hubNode && node.id === hubNode.id) continue;
    if (node.group === 'core') {
      satellites.push(node);
      continue;
    }
    spokes.get(node.group)?.push(node);
  }

  const counts = new Map<Spoke, number>();
  for (const group of SPOKES) counts.set(group, spokes.get(group)?.length ?? 0);
  const sectors = allocateSectors(counts);
  const spokeDrafts: Draft[] = [];

  for (const group of SPOKES) {
    const members = spokes.get(group) ?? [];
    if (members.length === 0) continue;
    const sector = sectors.get(group) ?? { lo: 0, hi: 0 };
    const [innerNodes, outerNodes] = splitRings(members);
    const innerAngles = spread(sector.lo, sector.hi, innerNodes.length);
    const outerAngles = spread(sector.lo, sector.hi, outerNodes.length);
    const anchor = (sector.lo + sector.hi) / 2;
    const inner = innerNodes.map((node, index) => {
      const draft = makeDraft(node, SPOKE_W, CHAR_W, MIN_SPOKE_H, freshIds, group, 0);
      draft.angle = innerAngles[index] ?? anchor;
      return draft;
    });
    const outer = outerNodes.map((node, index) => {
      const draft = makeDraft(node, SPOKE_W, CHAR_W, MIN_SPOKE_H, freshIds, group, 1);
      draft.angle = outerAngles[index] ?? anchor;
      return draft;
    });
    const hubBox = hub ?? makeDraft({ id: '_', label: '', group: 'core' }, HUB_W, HUB_CHAR_W, MIN_HUB_H, NONE, 'hub', 0);
    const innerR = ringRadius(inner, innerAngles, anchor, 0, hubBox);
    for (let index = 0; index < inner.length; index += 1) placeAt(inner[index]!, innerAngles[index] ?? anchor, innerR);
    if (outer.length > 0) {
      const outerMin = innerR + maxExtent(inner, innerAngles) + maxExtent(outer, outerAngles) + GAP;
      const outerR = ringRadius(outer, outerAngles, anchor, outerMin, hubBox);
      for (let index = 0; index < outer.length; index += 1) placeAt(outer[index]!, outerAngles[index] ?? anchor, outerR);
    }
    spokeDrafts.push(...inner, ...outer);
  }

  const placedAngles = spokeDrafts.map((node) => node.angle);
  const usedAngles: number[] = [];
  for (const node of satellites) {
    const draft = makeDraft(node, SPOKE_W, CHAR_W, MIN_SPOKE_H, freshIds, 'core', 2);
    const neighborIds = new Set<string>();
    for (const edge of edges) {
      if (edge.from === node.id) neighborIds.add(edge.to);
      if (edge.to === node.id) neighborIds.add(edge.from);
    }
    const neighbors = spokeDrafts.filter((item) => neighborIds.has(item.node.id));
    let angle: number;
    let radius: number;
    if (neighbors.length > 0) {
      angle = meanAngle(neighbors.map((item) => item.angle));
      let guard = 0;
      while (usedAngles.some((used) => angGap(used, angle) < 11) && guard < 6) {
        angle += guard % 2 === 0 ? 12 : -12;
        guard += 1;
      }
      const outer = neighbors.reduce((best, item) => (radiusOf(item) > radiusOf(best) ? item : best));
      radius =
        radiusOf(outer) +
        radialExtent(outer.w, outer.h, outer.angle) +
        radialExtent(draft.w, draft.h, angle) +
        GAP;
    } else if (placedAngles.length > 0) {
      const sorted = placedAngles.map(normDeg).sort((a, b) => a - b);
      let bestGap = -1;
      angle = 0;
      for (let index = 0; index < sorted.length; index += 1) {
        const start = sorted[index]!;
        const end = index === sorted.length - 1 ? sorted[0]! + 360 : sorted[index + 1]!;
        const gap = end - start;
        if (gap > bestGap) {
          bestGap = gap;
          angle = normDeg(start + gap / 2);
        }
      }
      const outerR = spokeDrafts.reduce((max, item) => Math.max(max, radiusOf(item)), 180);
      radius = outerR + radialExtent(draft.w, draft.h, angle) + GAP + 28;
    } else {
      angle = 36;
      radius = radialExtent(hub?.w ?? HUB_W, hub?.h ?? MIN_HUB_H, angle) + radialExtent(draft.w, draft.h, angle) + GAP + 36;
    }
    usedAngles.push(angle);
    placeAt(draft, angle, radius);
    spokeDrafts.push(draft);
    placedAngles.push(angle);
  }

  drafts.push(...spokeDrafts);
  separate(drafts, hub);
  return publish(drafts, edges);
}
