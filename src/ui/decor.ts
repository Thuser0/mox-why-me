import { el, svgEl } from './dom';

const INK = '#141414';
const PAPER = '#f2efe6';
const BLUE = '#2f5bea';
const GRAY = '#d9d9d6';
const YELLOW = '#ffe14d';
const RED = '#e3342f';
const GREEN = '#2fa84f';

function sprite(width: number, height: number): SVGSVGElement {
  const root = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    width: String(width * 4),
    height: String(height * 4),
  });
  root.setAttribute('shape-rendering', 'crispEdges');
  root.setAttribute('aria-hidden', 'true');
  return root;
}

function block(root: SVGElement, x: number, y: number, w: number, h: number, fill: string): void {
  root.append(svgEl('rect', { x: String(x), y: String(y), width: String(w), height: String(h), fill }));
}

export function pixelHandheld(): SVGSVGElement {
  const root = sprite(18, 28);
  block(root, 2, 1, 14, 22, INK);
  block(root, 3, 2, 12, 20, GRAY);
  block(root, 5, 4, 8, 7, INK);
  block(root, 6, 5, 6, 5, GREEN);
  block(root, 7, 6, 2, 2, PAPER);
  block(root, 4, 14, 3, 3, INK);
  block(root, 5, 13, 1, 5, INK);
  block(root, 3, 15, 5, 1, INK);
  block(root, 12, 14, 2, 2, RED);
  block(root, 12, 17, 2, 2, BLUE);
  block(root, 7, 20, 4, 1, INK);
  return root;
}

export function pixelCrt(): SVGSVGElement {
  const root = sprite(22, 20);
  block(root, 1, 1, 16, 13, INK);
  block(root, 2, 2, 14, 11, GRAY);
  block(root, 3, 3, 10, 8, INK);
  block(root, 4, 4, 8, 6, BLUE);
  block(root, 6, 6, 2, 3, PAPER);
  block(root, 9, 7, 2, 2, YELLOW);
  block(root, 14, 5, 1, 1, RED);
  block(root, 6, 14, 6, 2, INK);
  block(root, 4, 16, 10, 2, INK);
  return root;
}

export function pixelRobot(): SVGSVGElement {
  const root = sprite(20, 22);
  block(root, 9, 0, 2, 2, INK);
  block(root, 8, 2, 4, 2, RED);
  block(root, 2, 4, 16, 12, INK);
  block(root, 3, 5, 14, 10, RED);
  block(root, 5, 7, 10, 6, INK);
  block(root, 6, 8, 3, 4, PAPER);
  block(root, 11, 9, 2, 2, PAPER);
  block(root, 7, 16, 6, 2, INK);
  block(root, 4, 18, 3, 3, GRAY);
  block(root, 13, 18, 3, 3, GRAY);
  block(root, 16, 8, 3, 3, GRAY);
  block(root, 17, 9, 1, 1, RED);
  return root;
}

export function pixelCursor(): SVGSVGElement {
  const root = sprite(12, 16);
  block(root, 3, 1, 2, 6, INK);
  block(root, 5, 3, 2, 5, INK);
  block(root, 7, 4, 2, 4, INK);
  block(root, 2, 6, 8, 5, INK);
  block(root, 3, 7, 6, 3, PAPER);
  block(root, 4, 11, 4, 2, INK);
  block(root, 5, 13, 2, 1, INK);
  return root;
}

export function brandMark(): HTMLElement {
  const slot = el('span', { className: 'brand-pixel', attrs: { 'aria-hidden': 'true' } });
  const art = pixelRobot();
  art.setAttribute('width', '36');
  art.setAttribute('height', '40');
  slot.append(art);
  return slot;
}

export function decorSlot(kind: 'handheld' | 'crt' | 'robot', place: 'left' | 'right'): HTMLElement {
  const slot = el('div', { className: `pixel-decor decor-${place}`, attrs: { 'aria-hidden': 'true' } });
  const art = kind === 'handheld' ? pixelHandheld() : kind === 'crt' ? pixelCrt() : pixelRobot();
  slot.append(art);
  return slot;
}

export function handAccent(): HTMLElement {
  const slot = el('span', { className: 'pixel-hand', attrs: { 'aria-hidden': 'true' } });
  slot.append(pixelCursor());
  return slot;
}
