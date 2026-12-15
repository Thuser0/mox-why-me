import {
  ARCH_TEXT_LINE,
  BADGE_H,
  BADGE_ROT,
  BADGE_W,
  GROUP_CAPTION,
  badgeCenter,
  layoutArchitecture,
  type ArchLayout,
  type ArchLayoutMode,
  type ArchPlacedNode,
  type ArchPoint,
  type ArchRoute,
} from '../game/arch-layout';
import { nodesAddedOnLastEntry } from '../game/graph-model';
import type { GameState } from '../game/engine';
import type { NodeGroup } from '../game/types';
import { svgEl } from './dom';

const INK = '#141414';
const PAPER = '#f2efe6';
const PIXEL = '"Pixelify Sans", sans-serif';
const SANS = '"IBM Plex Sans", "Segoe UI", sans-serif';

const FILL: Record<NodeGroup, string> = {
  core: PAPER,
  data: '#d9d9d6',
  ai: '#ffe14d',
  integration: '#2f5bea',
  ops: PAPER,
  channel: '#ffe14d',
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

function drawLabel(
  parent: SVGElement,
  x: number,
  y: number,
  lines: readonly string[],
  lineHeight: number,
  family: string,
  size: number,
  color: string,
  anchor: 'middle' | 'start' = 'middle',
  weight = '600',
): void {
  const text = svgEl('text', {
    x: String(x),
    y: String(y),
    'text-anchor': anchor,
    'font-family': family,
    'font-size': String(size),
    'font-weight': weight,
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

function arrowPath(tip: ArchPoint, from: ArchPoint): string {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const size = 11;
  const baseX = tip.x - ux * size;
  const baseY = tip.y - uy * size;
  return `M ${tip.x.toFixed(1)} ${tip.y.toFixed(1)} L ${(baseX + px * 6).toFixed(1)} ${(baseY + py * 6).toFixed(1)} L ${(baseX - px * 6).toFixed(1)} ${(baseY - py * 6).toFixed(1)} Z`;
}

function poly(points: readonly ArchPoint[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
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

function drawBadge(parent: SVGElement, node: ArchPlacedNode): void {
  const center = badgeCenter(node);
  if (!center) return;
  const group = svgEl('g', { transform: `translate(${center.x} ${center.y}) rotate(${BADGE_ROT})` });
  group.append(
    svgEl('rect', {
      x: String(-BADGE_W / 2 + 3),
      y: String(-BADGE_H / 2 + 3),
      width: String(BADGE_W),
      height: String(BADGE_H),
      fill: INK,
    }),
  );
  group.append(
    svgEl('rect', {
      x: String(-BADGE_W / 2),
      y: String(-BADGE_H / 2),
      width: String(BADGE_W),
      height: String(BADGE_H),
      fill: '#ffe14d',
      stroke: INK,
      'stroke-width': '2',
    }),
  );
  drawLabel(group, 0, 5, ['НОВОЕ'], 16, PIXEL, 14, '#e3342f');
  parent.append(group);
}

function drawLegend(root: SVGElement, layout: ArchLayout): void {
  const items = LEGEND.length + 1;
  const perRow = Math.ceil(items / Math.max(1, layout.legendRows));
  const left = 28;
  const rowWidth = Math.max(120, layout.width - left - 16);
  const slot = rowWidth / perRow;
  const font = Math.max(12, layout.labelFont - 2);
  LEGEND.forEach((item, index) => {
    const row = Math.floor(index / perRow);
    const col = index % perRow;
    const x = left + col * slot;
    const y = layout.legendY + row * 36 + 8;
    root.append(
      svgEl('rect', {
        x: String(x + 3),
        y: String(y + 3),
        width: '16',
        height: '12',
        fill: INK,
      }),
    );
    root.append(
      svgEl('rect', {
        x: String(x),
        y: String(y),
        width: '16',
        height: '12',
        fill: FILL[item.group],
        stroke: INK,
        'stroke-width': '2',
      }),
    );
    drawLabel(root, x + 22, y + 12, [item.label], 16, PIXEL, font, INK, 'start', '500');
  });
  const stampIndex = LEGEND.length;
  const row = Math.floor(stampIndex / perRow);
  const col = stampIndex % perRow;
  const badgeNode: ArchPlacedNode = {
    id: 'legend-new',
    label: '',
    group: 'core',
    x: left + col * slot + BADGE_W / 2 + 6,
    y: layout.legendY + row * 36 + 4,
    w: BADGE_W + 12,
    h: BADGE_H + 8,
    lines: [],
    caption: '',
    isNew: true,
    sector: 'hub',
    ring: 0,
  };
  drawBadge(root, badgeNode);
}

export function diagramPaths(layout: ArchLayout): ArchRoute[] {
  return layout.routes.filter((route) => route.points.length >= 2);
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
  root.setAttribute('shape-rendering', 'crispEdges');
  root.classList.add('arch-diagram');
  const title = svgEl('title');
  title.textContent = 'Схема проекта';
  const desc = svgEl('desc');
  desc.id = `${uid}-desc`;
  desc.textContent = describeLayout(layout);
  root.append(title, desc);
  root.append(
    svgEl('rect', {
      x: '0',
      y: '0',
      width: String(layout.width),
      height: String(layout.height),
      fill: PAPER,
    }),
  );

  const arrows: Array<{ tip: ArchPoint; prev: ArchPoint }> = [];
  for (const route of diagramPaths(layout)) {
    const attrs: Record<string, string> = {
      d: poly(route.points),
      fill: 'none',
      stroke: INK,
      'stroke-width': '2.5',
      'stroke-linecap': 'square',
      'stroke-linejoin': 'miter',
    };
    if (route.dashed) attrs['stroke-dasharray'] = '7 5';
    root.append(svgEl('path', attrs));
    if (route.arrow !== false) arrows.push({ tip: route.points[route.points.length - 1]!, prev: route.points[route.points.length - 2]! });
  }

  for (const node of layout.nodes) {
    const hub = node.id === layout.hubId;
    const fill = hub ? INK : FILL[node.group];
    const color = hub || node.group === 'integration' ? PAPER : INK;
    const group = svgEl('g');
    const tip = svgEl('title');
    tip.textContent = node.label;
    group.append(tip);
    group.append(
      svgEl('rect', {
        x: String(node.x + 4),
        y: String(node.y + 4),
        width: String(node.w),
        height: String(node.h),
        fill: INK,
      }),
    );
    group.append(
      svgEl('rect', {
        x: String(node.x),
        y: String(node.y),
        width: String(node.w),
        height: String(node.h),
        fill,
        stroke: INK,
        'stroke-width': '3',
      }),
    );
    const block = 16 + 8 + node.lines.length * layout.lineHeight;
    const top = node.y + Math.max(8, (node.h - block) / 2);
    drawLabel(group, node.x + node.w / 2, top + 14, [node.caption], 16, PIXEL, Math.max(12, layout.labelFont - 2), color);
    drawLabel(
      group,
      node.x + node.w / 2,
      top + 16 + 8 + layout.lineHeight * 0.8,
      node.lines,
      layout.lineHeight,
      SANS,
      layout.labelFont,
      color,
      'middle',
      '500',
    );
    root.append(group);
    if (node.isNew) drawBadge(root, node);
  }

  for (const arrow of arrows) {
    root.append(svgEl('path', { d: arrowPath(arrow.tip, arrow.prev), fill: INK, stroke: 'none' }));
  }

  root.append(
    svgEl('rect', {
      x: '0',
      y: String(layout.legendY - 6),
      width: String(layout.width),
      height: String(layout.height - layout.legendY + 6),
      fill: PAPER,
    }),
  );
  drawLegend(root, layout);
  root.append(
    svgEl('rect', {
      x: '0',
      y: '0',
      width: String(layout.width),
      height: '42',
      fill: PAPER,
    }),
  );
  drawLabel(root, layout.width / 2, 30, [layout.header], ARCH_TEXT_LINE, PIXEL, layout.mode === 'portrait' ? 18 : 22, INK, 'middle', '700');
  return root;
}

function renderState(state: GameState, mode: ArchLayoutMode): SVGSVGElement | null {
  const fresh = new Set(nodesAddedOnLastEntry(state.graph));
  const layout = layoutArchitecture(state.graph.nodes, state.graph.edges, fresh, mode);
  if (layout.nodes.length === 0 || layout.width <= 0 || layout.height <= 0) return null;
  return renderArchitecture(layout);
}

export function renderDesktopDiagram(state: GameState): SVGSVGElement | null {
  return renderState(state, 'desktop');
}

export function mountFinaleDiagram(host: HTMLElement, state: GameState): () => void {
  let mode: ArchLayoutMode | null = null;
  let timer = 0;
  const draw = (): void => {
    const width = host.clientWidth;
    const next: ArchLayoutMode = width > 0 && width < 640 ? 'portrait' : 'desktop';
    if (next === mode && host.querySelector('svg')) return;
    mode = next;
    host.replaceChildren();
    const svg = renderState(state, next);
    if (svg) host.append(svg);
  };
  draw();
  const frame = requestAnimationFrame(draw);
  const onResize = (): void => {
    window.clearTimeout(timer);
    timer = window.setTimeout(draw, 80);
  };
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onResize);
  observer?.observe(host);
  return () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    observer?.disconnect();
  };
}
