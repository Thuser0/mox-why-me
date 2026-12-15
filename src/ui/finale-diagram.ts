import {
  ARCH_TEXT_LINE,
  GROUP_CAPTION,
  boxEdgePoint,
  layoutArchitecture,
  type ArchLayout,
  type ArchPlacedNode,
} from '../game/arch-layout';
import { nodesAddedOnLastEntry } from '../game/graph-model';
import type { GameState } from '../game/engine';
import type { NodeGroup } from '../game/types';
import { svgEl } from './dom';
import { seedFrom, sketchArrowhead, sketchCubic, sketchNode, type Pt } from './sketch';

const INK = '#1d1d1f';
const PAPER = '#f6f3ec';
const GRID = '#a8b8c6';
const MARGIN = '#d6342c';
const HUB_FILL = '#1d1d1f';
const HUB_TEXT = '#f6f3ec';
const STAMP = '#d6342c';
const STAMP_FILL = '#fff4f2';
const HAND = 'Caveat, "Segoe Print", "Comic Sans MS", cursive';
const SANS = 'IBM Plex Sans, "Segoe UI", sans-serif';

const FILL: Record<NodeGroup, string> = {
  core: '#e6e2d8',
  data: '#d7e6ff',
  ai: '#d7efd4',
  integration: '#ffe873',
  ops: '#ffd6e0',
  channel: '#fff3c4',
};

const LEGEND: ReadonlyArray<{ group: NodeGroup; label: string }> = [
  { group: 'core', label: 'ядро' },
  { group: 'data', label: 'данные' },
  { group: 'ai', label: 'AI' },
  { group: 'integration', label: 'интеграции' },
  { group: 'ops', label: 'ops' },
  { group: 'channel', label: 'каналы' },
];

let seq = 0;

function pen(d: string, color: string, width: string): SVGPathElement {
  return svgEl('path', {
    d,
    fill: 'none',
    stroke: color,
    'stroke-width': width,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
}

function drawSketch(parent: SVGElement, box: { x: number; y: number; w: number; h: number }, seed: string, color: string): void {
  const drawing = sketchNode('box', box.x, box.y, box.w, box.h, seedFrom(seed), 1.15);
  for (const [first, second] of drawing.strokes) {
    parent.append(pen(first, color, '1.9'));
    const ghost = pen(second, color, '1.15');
    ghost.setAttribute('stroke-opacity', '0.72');
    parent.append(ghost);
  }
}

function drawGrid(parent: SVGElement, width: number, height: number): void {
  const grid = svgEl('g', { 'aria-hidden': 'true' });
  const step = 24;
  for (let x = 0; x <= width; x += step) {
    grid.append(
      svgEl('line', {
        x1: String(x),
        y1: '0',
        x2: String(x),
        y2: String(height),
        stroke: GRID,
        'stroke-opacity': '0.55',
        'stroke-width': '1',
      }),
    );
  }
  for (let y = 0; y <= height; y += step) {
    grid.append(
      svgEl('line', {
        x1: '0',
        y1: String(y),
        x2: String(width),
        y2: String(y),
        stroke: GRID,
        'stroke-opacity': '0.55',
        'stroke-width': '1',
      }),
    );
  }
  grid.append(
    svgEl('line', {
      x1: '10',
      y1: '0',
      x2: '10',
      y2: String(height),
      stroke: MARGIN,
      'stroke-opacity': '0.35',
      'stroke-width': '1',
    }),
  );
  parent.append(grid);
}

function drawLabel(
  parent: SVGElement,
  x: number,
  y: number,
  lines: readonly string[],
  lineHeight: number,
  family: string,
  size: string,
  color: string,
  anchor: 'middle' | 'start' = 'middle',
): void {
  const text = svgEl('text', {
    x: String(x),
    y: String(y),
    'text-anchor': anchor,
    'font-family': family,
    'font-size': size,
    fill: color,
  });
  lines.forEach((line, index) => {
    const span = svgEl('tspan', {
      x: String(x),
      dy: index === 0 ? '0' : String(lineHeight),
    });
    span.textContent = line;
    text.append(span);
  });
  parent.append(text);
}

function drawCurve(root: SVGElement, from: ArchPlacedNode, to: ArchPlacedNode, seedText: string): void {
  const seed = seedFrom(seedText);
  const a = boxEdgePoint(from, to.x + to.w / 2, to.y + to.h / 2);
  const b = boxEdgePoint(to, from.x + from.w / 2, from.y + from.h / 2);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1 || from.id === to.id) return;
  const bend = Math.min(14, len * 0.12) * (seed % 2 === 0 ? 1 : -1);
  const ox = (-dy / len) * bend;
  const oy = (dx / len) * bend;
  const c1: Pt = { x: a.x + dx * 0.33 + ox, y: a.y + dy * 0.33 + oy };
  const c2: Pt = { x: a.x + dx * 0.66 + ox, y: a.y + dy * 0.66 + oy };
  const [first, second] = sketchCubic(a, c1, c2, b, seed, 1.05);
  root.append(pen(first, INK, '2.1'));
  const ghost = pen(second, INK, '1.15');
  ghost.setAttribute('stroke-opacity', '0.7');
  root.append(ghost);
  const angle = Math.atan2(b.y - c2.y, b.x - c2.x);
  for (const d of sketchArrowhead(b, angle, seed + 91, 9)) root.append(pen(d, INK, '1.7'));
}

function drawStamp(parent: SVGElement, cx: number, cy: number, seed: string): void {
  const w = 72;
  const h = 26;
  const group = svgEl('g', { transform: `translate(${cx} ${cy}) rotate(-12)` });
  group.append(
    svgEl('rect', {
      x: String(-w / 2),
      y: String(-h / 2),
      width: String(w),
      height: String(h),
      fill: STAMP_FILL,
      stroke: 'none',
    }),
  );
  drawSketch(group, { x: -w / 2, y: -h / 2, w, h }, seed, STAMP);
  drawLabel(group, 0, 5, ['НОВОЕ'], 16, HAND, '18', STAMP);
  parent.append(group);
}

function describeLayout(layout: ArchLayout): string {
  const parts: string[] = [];
  const hub = layout.nodes.find((node) => node.id === layout.hubId);
  if (hub) parts.push(`Центр: ${hub.label}`);
  for (const group of ['channel', 'ai', 'integration', 'data', 'ops', 'core'] as const) {
    const names = layout.nodes.filter((node) => node.group === group && node.id !== layout.hubId).map((node) => node.label);
    if (names.length > 0) parts.push(`${GROUP_CAPTION[group]}: ${names.join(', ')}`);
  }
  const fresh = layout.nodes.filter((node) => node.isNew).map((node) => node.label);
  if (fresh.length > 0) parts.push(`Новые: ${fresh.join(', ')}`);
  return parts.join('. ');
}

function drawLegend(root: SVGElement, layout: ArchLayout): void {
  const items = LEGEND.length + 1;
  const perRow = Math.ceil(items / Math.max(1, layout.legendRows));
  const left = 28;
  const rowWidth = Math.max(120, layout.width - left - 16);
  const slot = rowWidth / perRow;
  LEGEND.forEach((item, index) => {
    const row = Math.floor(index / perRow);
    const col = index % perRow;
    const x = left + col * slot;
    const y = layout.legendY + row * 40 + 8;
    root.append(
      svgEl('rect', {
        x: String(x),
        y: String(y),
        width: '16',
        height: '12',
        fill: FILL[item.group],
        stroke: 'none',
      }),
    );
    drawSketch(root, { x, y, w: 16, h: 12 }, `legend:${item.group}`, INK);
    drawLabel(root, x + 22, y + 12, [item.label], 16, HAND, '18', INK, 'start');
  });
  const stampIndex = LEGEND.length;
  const row = Math.floor(stampIndex / perRow);
  const col = stampIndex % perRow;
  drawStamp(root, left + col * slot + 36, layout.legendY + row * 40 + 16, 'legend:new');
}

function renderArchitecture(layout: ArchLayout): SVGSVGElement {
  const uid = `arch${++seq}`;
  const names = layout.nodes.map((node) => node.label).join('. ');
  const label = `Схема проекта, блоков: ${layout.nodes.length}. ${names}`;
  const root = svgEl('svg', {
    viewBox: `0 0 ${layout.width} ${layout.height}`,
    width: String(layout.width),
    height: String(layout.height),
    role: 'img',
    'aria-label': label,
    'aria-describedby': `${uid}-desc`,
  });
  root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  root.classList.add('arch-diagram');
  const title = svgEl('title');
  title.textContent = 'Схема проекта';
  const desc = svgEl('desc');
  desc.id = `${uid}-desc`;
  desc.textContent = describeLayout(layout);
  root.append(title, desc);
  root.append(svgEl('rect', { x: '0', y: '0', width: String(layout.width), height: String(layout.height), fill: PAPER }));
  drawGrid(root, layout.width, layout.height);
  drawLabel(root, layout.width / 2, 30, [layout.header], 28, HAND, '28', INK);

  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  for (const edge of layout.edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) continue;
    drawCurve(root, from, to, `${edge.from}>${edge.to}`);
  }

  for (const node of layout.nodes) {
    const hub = node.id === layout.hubId;
    const fill = hub ? HUB_FILL : FILL[node.group];
    const color = hub ? HUB_TEXT : INK;
    const group = svgEl('g');
    const tip = svgEl('title');
    tip.textContent = node.label;
    group.append(tip);
    group.append(
      svgEl('rect', {
        x: String(node.x + 2),
        y: String(node.y + 2),
        width: String(Math.max(1, node.w - 4)),
        height: String(Math.max(1, node.h - 4)),
        fill,
        stroke: 'none',
      }),
    );
    drawSketch(group, node, node.id, hub ? HUB_TEXT : INK);
    const block = 16 + 8 + node.lines.length * ARCH_TEXT_LINE;
    const top = node.y + Math.max(8, (node.h - block) / 2);
    drawLabel(group, node.x + node.w / 2, top + 14, [node.caption], 16, HAND, '16', color);
    drawLabel(group, node.x + node.w / 2, top + 16 + 8 + 14, node.lines, ARCH_TEXT_LINE, SANS, hub ? '16' : '15', color);
    root.append(group);
    if (node.isNew) drawStamp(root, node.x + node.w - 30, node.y + 8, `new:${node.id}`);
  }

  drawLegend(root, layout);
  return root;
}

export function mountFinaleDiagram(host: HTMLElement, state: GameState): () => void {
  host.replaceChildren();
  const fresh = new Set(nodesAddedOnLastEntry(state.graph));
  const layout = layoutArchitecture(state.graph.nodes, state.graph.edges, fresh);
  if (layout.nodes.length === 0 || layout.width <= 0 || layout.height <= 0) return () => undefined;
  host.append(renderArchitecture(layout));
  return () => undefined;
}
