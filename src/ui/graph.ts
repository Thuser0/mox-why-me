import type { LayoutMode, PlacedNode } from '../game/layout';
import type { ArchEdge, NodeType } from '../game/types';
import {
  seedFrom,
  sketchArrowhead,
  sketchCubic,
  sketchNode,
  sketchScribble,
  type MarkerShape,
  type Pt,
} from './sketch';

export type DrawStatus = 'enter' | 'same' | 'added' | 'removed';

export interface DrawNode extends PlacedNode {
  status: DrawStatus;
}

export interface DrawEdge extends ArchEdge {
  status: DrawStatus;
}

const INK = '#1d1d1f';
const BLUE = '#1f5fbf';
const RED = '#d6342c';
const GREEN = '#217a45';

const TYPE_LABEL: Record<NodeType, string> = {
  source: 'источник',
  integration: 'связка',
  queue: 'очередь',
  storage: 'хранилище',
  llm: 'модель',
  target: 'приёмник',
  ui: 'интерфейс',
};

const SVG = 'http://www.w3.org/2000/svg';
const XLINK = 'http://www.w3.org/1999/xlink';

let seq = 0;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function markerShape(type: NodeType): MarkerShape {
  if (type === 'storage') return 'cylinder';
  if (type === 'queue') return 'pill';
  if (type === 'llm') return 'cloud';
  if (type === 'ui') return 'screen';
  return 'box';
}

function nodeInk(node: DrawNode): string {
  if (node.status === 'removed') return RED;
  if (node.status === 'added') return node.type === 'llm' || node.type === 'integration' ? BLUE : GREEN;
  if (node.type === 'llm' || node.type === 'integration') return BLUE;
  return INK;
}

function edgeInk(status: DrawStatus): string {
  if (status === 'removed') return RED;
  if (status === 'added') return BLUE;
  return INK;
}

function curvePoints(from: PlacedNode, to: PlacedNode, mode: LayoutMode): [Pt, Pt, Pt, Pt] {
  if (mode === 'mobile') {
    const x1 = from.x + from.w / 2;
    const y1 = from.y + from.h;
    const x2 = to.x + to.w / 2;
    const y2 = to.y;
    const bend = Math.max(18, Math.abs(y2 - y1) / 2);
    return [
      { x: x1, y: y1 },
      { x: x1, y: y1 + bend },
      { x: x2, y: y2 - bend },
      { x: x2, y: y2 },
    ];
  }
  const x1 = from.x + from.w;
  const y1 = from.y + from.h / 2;
  const x2 = to.x;
  const y2 = to.y + to.h / 2;
  const bend = Math.max(24, Math.abs(x2 - x1) / 2);
  const dir = x2 >= x1 ? 1 : -1;
  return [
    { x: x1, y: y1 },
    { x: x1 + bend * dir, y: y1 },
    { x: x2 - bend * dir, y: y2 },
    { x: x2, y: y2 },
  ];
}

function smoothCubic(points: [Pt, Pt, Pt, Pt]): string {
  const [p0, p1, p2, p3] = points;
  return `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`;
}

function pen(d: string, color: string, width: string, fill: string): SVGPathElement {
  return svg('path', {
    d,
    fill,
    stroke: color,
    'stroke-width': width,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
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
    role: 'img',
    'aria-label': label,
  });
  root.classList.add('graph');
  const byId = new Map(placed.map((node) => [node.id, node]));
  const animated: SVGPathElement[] = [];

  edges.forEach((edge, index) => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) return;
    const points = curvePoints(from, to, mode);
    const color = edgeInk(edge.status);
    const drawIn = !reduced && (edge.status === 'enter' || edge.status === 'added');
    const [first, second] = sketchCubic(points[0], points[1], points[2], points[3], seedFrom(`${edge.from}>${edge.to}`), 1.5);
    [first, second].forEach((d, pass) => {
      const path = pen(d, color, pass === 0 ? '2.1' : '1.25', 'none');
      path.classList.add('edge', `is-${edge.status}`);
      if (pass === 0 && edge.label) {
        const title = svg('title');
        title.textContent = edge.label;
        path.append(title);
      }
      if (drawIn) {
        path.dataset.delay = String(index * 50);
        animated.push(path);
      }
      root.append(path);
    });
    const angle = Math.atan2(points[3].y - points[2].y, points[3].x - points[2].x);
    for (const d of sketchArrowhead(points[3], angle, seedFrom(`a-${edge.from}-${edge.to}`), 9)) {
      const path = pen(d, color, '1.7', 'none');
      if (drawIn) {
        path.dataset.delay = String(160 + index * 50);
        animated.push(path);
      }
      root.append(path);
    }
    if (!reduced && edge.status !== 'removed') {
      const id = `${uid}-e${index}`;
      const guide = svg('path', { id, d: smoothCubic(points), fill: 'none', stroke: 'none' });
      root.append(guide);
      const packet = svg('circle', { r: '2.1', fill: color, opacity: '0.62' });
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
    const group = svg('g', { transform: `translate(${node.x} ${node.y})`, class: `status-${node.status}` });
    const title = svg('title');
    title.textContent = `${node.label}, ${TYPE_LABEL[node.type]}`;
    group.append(title);
    const drawIn = !reduced && (node.status === 'enter' || node.status === 'added');
    const drawing = sketchNode(
      markerShape(node.type),
      3,
      3,
      node.w - 6,
      node.h - 6,
      seedFrom(`${node.id}:${node.status}`),
      1.15,
    );
    drawing.strokes.forEach((pair) => {
      pair.forEach((d, pass) => {
        const path = pen(d, color, pass === 0 ? '1.9' : '1.15', 'none');
        if (pass === 1) path.setAttribute('stroke-opacity', '0.72');
        if (drawIn) {
          path.dataset.delay = String(index * 70);
          animated.push(path);
        }
        group.append(path);
      });
    });

    const foreign = svg('foreignObject', {
      x: '8',
      y: '8',
      width: String(Math.max(12, node.w - 16)),
      height: String(Math.max(12, node.h - 16)),
    });
    foreign.setAttribute('pointer-events', 'none');
    const copy = document.createElementNS('http://www.w3.org/1999/xhtml', 'div');
    copy.setAttribute('class', `node-copy ${drawIn ? 'is-writing' : 'is-inked'}`);
    if (drawIn) copy.style.setProperty('--label-delay', `${0.58 + index * 0.07}s`);
    copy.style.color = color;
    const typeEl = document.createElement('span');
    typeEl.className = 'node-type';
    typeEl.textContent = TYPE_LABEL[node.type];
    const nameEl = document.createElement('span');
    nameEl.className = 'node-name';
    nameEl.textContent = node.label;
    copy.append(typeEl, nameEl);
    foreign.append(copy);
    group.append(foreign);

    if (node.status === 'removed') {
      for (const pair of sketchScribble(6, 8, node.w - 12, node.h - 16, seedFrom(`x-${node.id}`))) {
        for (const d of pair) {
          const path = pen(d, RED, '1.8', 'none');
          if (!reduced) {
            path.dataset.delay = String(200 + index * 40);
            animated.push(path);
          }
          group.append(path);
        }
      }
    }
    root.append(group);
  });

  host.append(root);
  let dead = false;
  if (!reduced && animated.length > 0) {
    requestAnimationFrame(() => {
      if (dead) return;
      for (const path of animated) {
        const length = path.getTotalLength();
        if (!length) continue;
        path.style.strokeDasharray = `${length}`;
        path.style.strokeDashoffset = `${length}`;
      }
      requestAnimationFrame(() => {
        if (dead) return;
        for (const path of animated) {
          const delay = path.dataset.delay ?? '0';
          path.style.transition = `stroke-dashoffset 0.72s ease ${delay}ms`;
          path.style.strokeDashoffset = '0';
        }
      });
    });
  }
  return () => {
    dead = true;
  };
}
