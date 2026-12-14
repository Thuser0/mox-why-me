import type { LayoutMode, PlacedNode } from '../game/layout';
import type { ArchEdge, NodeType } from '../game/types';

export type DrawStatus = 'enter' | 'same' | 'added' | 'removed';

export interface DrawNode extends PlacedNode {
  status: DrawStatus;
}

export interface DrawEdge extends ArchEdge {
  status: DrawStatus;
}

const PALETTE: Record<NodeType, string> = {
  source: '#7ee7ff',
  integration: '#ffc14a',
  queue: '#d2a6ff',
  storage: '#8eb6ff',
  llm: '#3dff9a',
  target: '#ff8bd2',
  ui: '#ffb086',
};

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

function svgRaw(tag: string, attrs: Record<string, string> = {}): SVGElement {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function icon(type: NodeType, color: string): SVGElement {
  const g = svg('g', {
    fill: 'none',
    stroke: color,
    'stroke-width': '1.6',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  const add = (tag: keyof SVGElementTagNameMap, attrs: Record<string, string>) => g.append(svg(tag, attrs));
  if (type === 'source') {
    add('circle', { cx: '8', cy: '8', r: '5' });
    add('circle', { cx: '8', cy: '8', r: '1.4', fill: color, stroke: 'none' });
  } else if (type === 'integration') {
    add('path', { d: 'M8 2 L14 8 L8 14 L2 8 Z' });
  } else if (type === 'queue') {
    add('path', { d: 'M2 4 H14 M2 8 H14 M2 12 H10' });
  } else if (type === 'storage') {
    add('ellipse', { cx: '8', cy: '4', rx: '6', ry: '2.2' });
    add('path', { d: 'M2 4 V12 C2 13.2 4.7 14.2 8 14.2 C11.3 14.2 14 13.2 14 12 V4' });
  } else if (type === 'llm') {
    add('circle', { cx: '8', cy: '8', r: '2.2', fill: color, stroke: 'none' });
    add('path', { d: 'M8 1.5 V4 M8 12 V14.5 M1.5 8 H4 M12 8 H14.5 M3.2 3.2 L4.8 4.8 M11.2 11.2 L12.8 12.8 M12.8 3.2 L11.2 4.8 M4.8 11.2 L3.2 12.8' });
  } else if (type === 'target') {
    add('circle', { cx: '8', cy: '8', r: '5.5' });
    add('circle', { cx: '8', cy: '8', r: '2' });
  } else {
    add('rect', { x: '2', y: '3', width: '12', height: '8', rx: '2' });
    add('path', { d: 'M5 11 L4 14 L8 11' });
  }
  return g;
}

function curve(from: PlacedNode, to: PlacedNode, mode: LayoutMode): string {
  if (mode === 'mobile') {
    const x1 = from.x + from.w / 2;
    const y1 = from.y + from.h;
    const x2 = to.x + to.w / 2;
    const y2 = to.y;
    const bend = Math.max(18, Math.abs(y2 - y1) / 2);
    return `M ${x1} ${y1} C ${x1} ${y1 + bend}, ${x2} ${y2 - bend}, ${x2} ${y2}`;
  }
  const x1 = from.x + from.w;
  const y1 = from.y + from.h / 2;
  const x2 = to.x;
  const y2 = to.y + to.h / 2;
  const bend = Math.max(24, Math.abs(x2 - x1) / 2);
  const dir = x2 >= x1 ? 1 : -1;
  return `M ${x1} ${y1} C ${x1 + bend * dir} ${y1}, ${x2 - bend * dir} ${y2}, ${x2} ${y2}`;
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
  const defs = svg('defs');
  const marker = svg('marker', {
    id: `${uid}-arrow`,
    viewBox: '0 0 8 8',
    refX: '7',
    refY: '4',
    markerWidth: '7',
    markerHeight: '7',
    orient: 'auto-start-reverse',
  });
  marker.append(svg('path', { d: 'M0 0 L8 4 L0 8 Z', fill: '#3dff9a' }));
  defs.append(marker);
  root.append(defs);

  const byId = new Map(placed.map((node) => [node.id, node]));
  const animated: SVGPathElement[] = [];
  edges.forEach((edge, index) => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) return;
    const id = `${uid}-e${index}`;
    const path = svg('path', {
      id,
      d: curve(from, to, mode),
      fill: 'none',
      stroke: edge.status === 'removed' ? '#ff4d4d' : '#3dff9a',
      'stroke-width': '2',
      'marker-end': `url(#${uid}-arrow)`,
    });
    path.classList.add('edge', `is-${edge.status}`);
    if (edge.label) {
      const title = svg('title');
      title.textContent = edge.label;
      path.append(title);
    }
    root.append(path);
    if (!reduced && (edge.status === 'enter' || edge.status === 'added')) animated.push(path);
    if (!reduced && edge.status !== 'removed') {
      const packet = svg('circle', { r: '3.2', fill: '#b8ffd8' });
      const motion = svgRaw('animateMotion', { dur: '2.8s', repeatCount: 'indefinite' });
      motion.setAttribute('begin', `${0.7 + index * 0.18}s`);
      const mpath = svgRaw('mpath');
      mpath.setAttribute('href', `#${id}`);
      mpath.setAttributeNS(XLINK, 'href', `#${id}`);
      motion.append(mpath);
      packet.append(motion);
      root.append(packet);
    }
  });

  placed.forEach((node, index) => {
    const color = PALETTE[node.type];
    const outer = svg('g', { transform: `translate(${node.x} ${node.y})`, class: `status-${node.status}` });
    const inner = svg('g', { class: 'node-pop' });
    inner.style.animationDelay = `${index * 0.08}s`;
    const title = svg('title');
    title.textContent = `${node.label}, ${TYPE_LABEL[node.type]}`;
    const rect = svg('rect', {
      width: String(node.w),
      height: String(node.h),
      rx: '14',
      fill: '#0c1210',
      stroke: color,
      'stroke-width': '1.6',
    });
    rect.style.filter = `drop-shadow(0 0 6px ${color})`;
    const glyph = icon(node.type, color);
    glyph.setAttribute('transform', 'translate(12 12)');
    const caption = svg('text', {
      x: String(node.w - 12),
      y: '24',
      'text-anchor': 'end',
      fill: color,
    });
    caption.classList.add('node-type');
    caption.textContent = TYPE_LABEL[node.type];
    const foreign = svg('foreignObject', {
      x: '10',
      y: '34',
      width: String(node.w - 20),
      height: String(node.h - 42),
    });
    const labelNode = document.createElementNS('http://www.w3.org/1999/xhtml', 'div');
    labelNode.setAttribute('class', 'node-label');
    labelNode.textContent = node.label;
    foreign.append(labelNode);
    inner.append(title, rect, glyph, caption, foreign);
    outer.append(inner);
    root.append(outer);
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
          path.style.transition = 'stroke-dashoffset 0.85s ease';
          path.style.strokeDashoffset = '0';
        }
      });
    });
  }
  return () => {
    dead = true;
  };
}
