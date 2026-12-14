export interface Pt {
  x: number;
  y: number;
}

export type MarkerShape = 'box' | 'cylinder' | 'pill' | 'cloud' | 'screen';

export interface SketchDrawing {
  strokes: Array<[string, string]>;
}

export function createRng(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFrom(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function dec(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? '0.0' : rounded.toFixed(1);
}

function shift(pt: Pt, rng: () => number, amount: number): Pt {
  return {
    x: pt.x + (rng() * 2 - 1) * amount,
    y: pt.y + (rng() * 2 - 1) * amount,
  };
}

function trace(points: readonly Pt[], closed: boolean): string {
  const head = points[0];
  if (!head) return '';
  let path = `M ${dec(head.x)} ${dec(head.y)}`;
  for (let index = 1; index < points.length; index += 1) {
    const pt = points[index]!;
    path += ` L ${dec(pt.x)} ${dec(pt.y)}`;
  }
  if (closed) path += ' Z';
  return path;
}

function pairOpen(points: readonly Pt[], seed: number, amount: number): [string, string] {
  const build = (salt: number) => {
    const rng = createRng(seed + salt);
    const moved = points.map((pt, index) =>
      index === 0 || index === points.length - 1 ? pt : shift(pt, rng, amount),
    );
    return trace(moved, false);
  };
  return [build(0x51), build(0x9d)];
}

function pairClosed(points: readonly Pt[], seed: number, amount: number): [string, string] {
  const build = (salt: number) => {
    const rng = createRng(seed + salt);
    return trace(points.map((pt) => shift(pt, rng, amount)), true);
  };
  return [build(0x51), build(0x9d)];
}

function ellipsePts(cx: number, cy: number, rx: number, ry: number, count: number): Pt[] {
  const points: Pt[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    points.push({ x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry });
  }
  return points;
}

function boxPts(x: number, y: number, w: number, h: number): Pt[] {
  return [
    { x: x + w * 0.08, y },
    { x: x + w * 0.48, y: y + 0.6 },
    { x: x + w * 0.9, y },
    { x: x + w, y: y + h * 0.16 },
    { x: x + w - 0.5, y: y + h * 0.52 },
    { x: x + w, y: y + h * 0.86 },
    { x: x + w * 0.58, y: y + h },
    { x: x + w * 0.22, y: y + h - 0.4 },
    { x, y: y + h * 0.88 },
    { x: x + 0.4, y: y + h * 0.46 },
    { x, y: y + h * 0.14 },
  ];
}

function pillPts(x: number, y: number, w: number, h: number): Pt[] {
  const radius = Math.max(4, Math.min(h / 2 - 1, w / 2 - 1));
  const cy = y + h / 2;
  const left = x + radius;
  const right = x + w - radius;
  const points: Pt[] = [];
  const steps = 5;
  for (let index = 0; index <= steps; index += 1) {
    const angle = -Math.PI / 2 + (Math.PI * index) / steps;
    points.push({ x: right + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  }
  for (let index = 0; index <= steps; index += 1) {
    const angle = Math.PI / 2 + (Math.PI * index) / steps;
    points.push({ x: left + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  }
  return points;
}

function cloudPts(x: number, y: number, w: number, h: number): Pt[] {
  const cx = x + w / 2;
  const cy = y + h * 0.56;
  const rx = w * 0.44;
  const ry = h * 0.32;
  const points: Pt[] = [];
  const count = 14;
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    const bump = 1 + 0.13 * Math.sin(angle * 6);
    points.push({
      x: cx + Math.cos(angle) * rx * bump,
      y: cy + Math.sin(angle) * ry * (0.92 + 0.08 * Math.cos(angle * 3)),
    });
  }
  return points;
}

export function sketchSegment(from: Pt, to: Pt, seed: number, amount = 1.4): [string, string] {
  const steps = 4;
  const points: Pt[] = [];
  for (let index = 0; index <= steps; index += 1) {
    const t = index / steps;
    points.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  }
  return pairOpen(points, seed, amount);
}

export function sketchEllipse(cx: number, cy: number, rx: number, ry: number, seed: number, amount = 1.1): [string, string] {
  return pairClosed(ellipsePts(cx, cy, rx, ry, 12), seed, amount);
}

function cubicAt(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: u ** 3 * p0.x + 3 * u ** 2 * t * p1.x + 3 * u * t ** 2 * p2.x + t ** 3 * p3.x,
    y: u ** 3 * p0.y + 3 * u ** 2 * t * p1.y + 3 * u * t ** 2 * p2.y + t ** 3 * p3.y,
  };
}

export function sketchCubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, seed: number, amount = 1.5): [string, string] {
  const points: Pt[] = [];
  const steps = 7;
  for (let index = 0; index <= steps; index += 1) points.push(cubicAt(p0, p1, p2, p3, index / steps));
  return pairOpen(points, seed, amount);
}

export function sketchArrowhead(tip: Pt, angle: number, seed: number, length = 10): [string, string] {
  const rng = createRng(seed);
  const wing = (spread: number) => {
    const aim = angle + Math.PI + spread;
    const end = shift({ x: tip.x + Math.cos(aim) * length, y: tip.y + Math.sin(aim) * length }, rng, 0.6);
    return trace([tip, end], false);
  };
  return [wing(-0.48), wing(0.42)];
}

export function sketchScribble(x: number, y: number, w: number, h: number, seed: number): Array<[string, string]> {
  return [
    pairOpen(
      [
        { x: x + 2, y: y + h * 0.2 },
        { x: x + w * 0.38, y: y + h * 0.5 },
        { x: x + w * 0.7, y: y + h * 0.28 },
        { x: x + w - 2, y: y + h * 0.8 },
      ],
      seed,
      1.15,
    ),
    pairOpen(
      [
        { x: x + 3, y: y + h * 0.76 },
        { x: x + w * 0.46, y: y + h * 0.42 },
        { x: x + w - 3, y: y + h * 0.18 },
      ],
      seed + 19,
      1.15,
    ),
  ];
}

export function sketchHatch(x: number, y: number, w: number, h: number, seed: number, gap = 7): [string, string] {
  const left: string[] = [];
  const right: string[] = [];
  let index = 0;
  for (let cursor = -h; cursor < w; cursor += gap) {
    const [first, second] = sketchSegment(
      { x: x + cursor, y: y + h },
      { x: x + cursor + h * 0.85, y },
      seed + index * 17,
      0.3,
    );
    left.push(first);
    right.push(second);
    index += 1;
  }
  return [left.join(' '), right.join(' ')];
}

export function sketchNode(
  shape: MarkerShape,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  amount = 1.25,
): SketchDrawing {
  if (shape === 'pill') return { strokes: [pairClosed(pillPts(x, y, w, h), seed, amount * 0.75)] };
  if (shape === 'cloud') return { strokes: [pairClosed(cloudPts(x, y, w, h), seed, amount)] };
  if (shape === 'screen') {
    const bodyH = h * 0.76;
    return {
      strokes: [
        pairClosed(boxPts(x, y, w, bodyH), seed, amount),
        pairOpen(
          [
            { x: x + w * 0.4, y: y + bodyH },
            { x: x + w * 0.36, y: y + h - 1 },
            { x: x + w * 0.64, y: y + h - 1 },
            { x: x + w * 0.6, y: y + bodyH },
          ],
          seed + 5,
          amount * 0.55,
        ),
      ],
    };
  }
  if (shape === 'cylinder') {
    const rx = Math.max(6, w / 2 - 8);
    const ry = Math.min(12, Math.max(5, h * 0.16));
    const cx = x + w / 2;
    const top = y + ry + 2;
    const bot = y + h - ry - 2;
    const arc: Pt[] = [];
    const steps = 6;
    for (let index = 0; index <= steps; index += 1) {
      const angle = (Math.PI * index) / steps;
      arc.push({ x: cx + Math.cos(angle) * rx, y: bot + Math.sin(angle) * ry });
    }
    return {
      strokes: [
        pairClosed(ellipsePts(cx, top, rx, ry, 10), seed, amount * 0.7),
        sketchSegment({ x: cx - rx, y: top }, { x: cx - rx, y: bot }, seed + 3, amount * 0.45),
        sketchSegment({ x: cx + rx, y: top }, { x: cx + rx, y: bot }, seed + 7, amount * 0.45),
        pairOpen(arc, seed + 11, amount * 0.55),
      ],
    };
  }
  return { strokes: [pairClosed(boxPts(x, y, w, h), seed, amount)] };
}
