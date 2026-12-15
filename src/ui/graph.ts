import type { LayoutMode, PlacedNode } from '../game/layout';
import type { ArchEdge, NodeGroup } from '../game/types';

export type DrawStatus = 'same' | 'added' | 'keep' | 'replace';

export interface DrawNode extends PlacedNode {
  status: DrawStatus;
}

export interface DrawEdge extends ArchEdge {
  status: DrawStatus;
}

const INK = '#141414';
const PAPER = '#f2efe6';
const BLUE = '#2f5bea';
const GREEN = '#2fa84f';
const RED = '#e3342f';

const GROUP_LABEL: Record<NodeGroup, string> = {
  core: 'ядро',
  data: 'данные',
  channel: 'канал',
  integration: 'связка',
  ai: 'модель',
  ops: 'эксплуатация',
};

const FILL: Record<NodeGroup, string> = {
  core: PAPER,
  data: '#d9d9d6',
  ai: '#ffe14d',
  integration: BLUE,
  ops: PAPER,
  channel: '#ffe14d',
};

const SVG = 'http://www.w3.org/2000/svg';
const XLINK = 'http://www.w3.org/1999/xlink';

let seq = 0;

interface Pt {
  x: number;
  y: number;
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function nodeFill(node: DrawNode): string {
  if (node.group === 'integration') return BLUE;
  if (node.status === 'added') return '#ffe14d';
  return FILL[node.group];
}

function nodeInk(node: DrawNode): string {
  if (node.group === 'integration') return PAPER;
  if (node.status === 'keep') return GREEN;
  if (node.status === 'replace') return RED;
  return INK;
}

function edgeInk(status: DrawStatus): string {
  if (status === 'added') return BLUE;
  return INK;
}

function ortho(from: PlacedNode, to: PlacedNode, mode: LayoutMode): Pt[] {
  if (mode === 'mobile') {
    const start = { x: from.x + from.w / 2, y: from.y + from.h };
    const end = { x: to.x + to.w / 2, y: to.y };
    const mid = (start.y + end.y) / 2;
    return [start, { x: start.x, y: mid }, { x: end.x, y: mid }, end];
  }
  const start = { x: from.x + from.w, y: from.y + from.h / 2 };
  const end = { x: to.x, y: to.y + to.h / 2 };
  const mid = (start.x + end.x) / 2;
  return [start, { x: mid, y: start.y }, { x: mid, y: end.y }, end];
}

function poly(points: readonly Pt[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
}

function arrowPath(tip: Pt, from: Pt): string {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const size = 10;
  const baseX = tip.x - ux * size;
  const baseY = tip.y - uy * size;
  return `M ${tip.x.toFixed(1)} ${tip.y.toFixed(1)} L ${(baseX + px * 5).toFixed(1)} ${(baseY + py * 5).toFixed(1)} L ${(baseX - px * 5).toFixed(1)} ${(baseY - py * 5).toFixed(1)} Z`;
}

export function drawGraph(
  host: HTMLElement,
  placed: readonly DrawNode[],
  edges: readonly DrawEdge[],
  mode: LayoutMode,
  size: { width: number; height: number },
  reduced: boolean,
  label: string,
): () => void {
  host.replaceChildren();
  if (placed.length === 0 || size.width <= 0 || size.height <= 0) return () => undefined;
  const uid = `g${++seq}`;
  const root = svg('svg', {
    viewBox: `0 0 ${size.width} ${size.height}`,
    width: String(size.width),
    height: String(size.height),
    role: 'img',
    'aria-label': label,
  });
  root.setAttribute('shape-rendering', 'crispEdges');
  root.classList.add('graph');
  root.append(svg('rect', { x: '0', y: '0', width: String(size.width), height: String(size.height), fill: PAPER }));
  const byId = new Map(placed.map((node) => [node.id, node]));
  const animated: SVGPathElement[] = [];

  edges.forEach((edge, index) => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) return;
    const points = ortho(from, to, mode);
    const color = edgeInk(edge.status);
    const drawIn = !reduced && edge.status === 'added';
    const path = svg('path', {
      d: poly(points),
      fill: 'none',
      stroke: color,
      'stroke-width': '2.5',
      'stroke-linecap': 'square',
      'stroke-linejoin': 'miter',
    });
    path.classList.add('edge', `is-${edge.status}`);
    if (drawIn) {
      path.dataset.delay = String(index * 50);
      animated.push(path);
    }
    root.append(path);
    const head = svg('path', { d: arrowPath(points[points.length - 1]!, points[points.length - 2]!), fill: color, stroke: 'none' });
    if (drawIn) {
      head.dataset.delay = String(160 + index * 50);
      animated.push(head);
    }
    root.append(head);
    if (!reduced) {
      const id = `${uid}-e${index}`;
      const guide = svg('path', { id, d: poly(points), fill: 'none', stroke: 'none' });
      root.append(guide);
      const packet = svg('rect', { width: '6', height: '6', x: '-3', y: '-3', fill: color });
      const motion = document.createElementNS(SVG, 'animateMotion');
      motion.setAttribute('dur', '3.6s');
      motion.setAttribute('repeatCount', 'indefinite');
      motion.setAttribute('begin', `${0.45 + index * 0.22}s`);
      const mpath = document.createElementNS(SVG, 'mpath');
      mpath.setAttribute('href', `#${id}`);
      mpath.setAttributeNS(XLINK, 'href', `#${id}`);
      motion.append(mpath);
      packet.append(motion);
      root.append(packet);
    }
  });

  placed.forEach((node, index) => {
    const color = nodeInk(node);
    const fill = nodeFill(node);
    const group = svg('g', { class: `status-${node.status}` });
    const title = svg('title');
    title.textContent = `${node.label}, ${GROUP_LABEL[node.group]}`;
    group.append(title);
    group.append(svg('rect', { x: String(node.x + 4), y: String(node.y + 4), width: String(node.w), height: String(node.h), fill: INK }));
    const body = svg('rect', {
      x: String(node.x),
      y: String(node.y),
      width: String(node.w),
      height: String(node.h),
      fill,
      stroke: color,
      'stroke-width': '3',
    });
    group.append(body);
    const drawIn = !reduced && node.status === 'added';
    const foreign = svg('foreignObject', {
      x: String(node.x + 8),
      y: String(node.y + 8),
      width: String(Math.max(12, node.w - 16)),
      height: String(Math.max(12, node.h - 16)),
    });
    foreign.setAttribute('pointer-events', 'none');
    const copy = document.createElementNS('http://www.w3.org/1999/xhtml', 'div');
    copy.setAttribute('class', `node-copy ${drawIn ? 'is-writing' : 'is-inked'} status-${node.status}`);
    if (drawIn) copy.style.setProperty('--label-delay', `${0.2 + index * 0.05}s`);
    copy.style.color = color;
    const typeEl = document.createElement('span');
    typeEl.className = 'node-type';
    typeEl.textContent = GROUP_LABEL[node.group];
    const nameEl = document.createElement('span');
    nameEl.className = 'node-name';
    nameEl.textContent = node.label;
    copy.append(typeEl, nameEl);
    foreign.append(copy);
    group.append(foreign);
    root.append(group);
  });

  host.append(root);
  let dead = false;
  if (!reduced && animated.length > 0) {
    requestAnimationFrame(() => {
      if (dead) return;
      for (const path of animated) {
        if (path.tagName !== 'path') continue;
        const length = path.getTotalLength();
        if (!length) continue;
        path.style.strokeDasharray = `${length}`;
        path.style.strokeDashoffset = `${length}`;
      }
      requestAnimationFrame(() => {
        if (dead) return;
        for (const path of animated) {
          if (path.tagName !== 'path') continue;
          const delay = path.dataset.delay ?? '0';
          path.style.transition = `stroke-dashoffset 0.4s steps(6) ${delay}ms`;
          path.style.strokeDashoffset = '0';
        }
      });
    });
  }
  return () => {
    dead = true;
  };
}
