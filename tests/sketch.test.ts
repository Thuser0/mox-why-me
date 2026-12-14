import { describe, expect, it } from 'vitest';
import {
  createRng,
  seedFrom,
  sketchArrowhead,
  sketchCubic,
  sketchEllipse,
  sketchHatch,
  sketchNode,
  sketchScribble,
  sketchSegment,
} from '../src/ui/sketch';

describe('штрихи маркера', () => {
  it('один seed даёт тот же рисунок', () => {
    const first = sketchNode('cloud', 1, 2, 90, 40, 77);
    const second = sketchNode('cloud', 1, 2, 90, 40, 77);
    expect(second).toEqual(first);
    expect(sketchNode('box', 0, 0, 40, 20, 3)).not.toEqual(sketchNode('box', 0, 0, 40, 20, 4));
  });

  it('отрезок — два штриха с фиксированными концами', () => {
    const [first, second] = sketchSegment({ x: 10, y: 20 }, { x: 90, y: 40 }, 5);
    expect(first.startsWith('M 10.0 20.0')).toBe(true);
    expect(first.endsWith('90.0 40.0')).toBe(true);
    expect(second.startsWith('M 10.0 20.0')).toBe(true);
    expect(first).not.toBe(second);
    expect(sketchSegment({ x: 10, y: 20 }, { x: 90, y: 40 }, 5)).not.toEqual(
      sketchSegment({ x: 10, y: 20 }, { x: 90, y: 40 }, 6),
    );
  });

  it('фигуры узлов отличаются формой', () => {
    expect(sketchNode('box', 0, 0, 80, 50, 1).strokes).toHaveLength(1);
    expect(sketchNode('pill', 0, 0, 80, 50, 1).strokes).toHaveLength(1);
    expect(sketchNode('cloud', 0, 0, 80, 50, 1).strokes).toHaveLength(1);
    expect(sketchNode('screen', 0, 0, 80, 50, 1).strokes).toHaveLength(2);
    expect(sketchNode('cylinder', 0, 0, 80, 50, 1).strokes).toHaveLength(4);
    const [outline, ghost] = sketchNode('box', 0, 0, 100, 40, 8).strokes[0]!;
    expect(outline.endsWith(' Z')).toBe(true);
    expect(ghost.endsWith(' Z')).toBe(true);
    expect(outline).not.toBe(ghost);
    expect(sketchNode('screen', 0, 0, 80, 50, 1).strokes[1]![0]!.endsWith(' Z')).toBe(false);
  });

  it('стрелка — два коротких штриха из острия', () => {
    const wings = sketchArrowhead({ x: 10, y: 10 }, Math.PI / 2, 4, 8);
    expect(wings).toHaveLength(2);
    expect(wings[0]?.startsWith('M 10.0 10.0')).toBe(true);
    expect(wings[1]?.startsWith('M 10.0 10.0')).toBe(true);
    expect(wings[0]).not.toBe(wings[1]);
  });

  it('кривая держит концы, штриховка и зачёркивание стабильны', () => {
    const [curve] = sketchCubic({ x: 0, y: 0 }, { x: 20, y: 40 }, { x: 60, y: -10 }, { x: 80, y: 20 }, 6);
    expect(curve.startsWith('M 0.0 0.0')).toBe(true);
    expect(curve.endsWith('80.0 20.0')).toBe(true);
    const [hatch, other] = sketchHatch(0, 0, 80, 16, 3, 10);
    expect(hatch.split('M').length).toBeGreaterThan(3);
    expect(hatch).not.toBe(other);
    expect(sketchHatch(0, 0, 80, 16, 3, 10)).toEqual([hatch, other]);
    const scribble = sketchScribble(0, 0, 40, 20, 2);
    expect(scribble).toHaveLength(2);
    expect(scribble[0]?.[0]).not.toBe(scribble[0]?.[1]);
    expect(sketchEllipse(10, 10, 8, 5, 1)[0]?.endsWith(' Z')).toBe(true);
  });

  it('генератор и пути без NaN', () => {
    const left = createRng(9);
    const right = createRng(9);
    expect([left(), left(), left()]).toEqual([right(), right(), right()]);
    expect(seedFrom('контур')).toBe(seedFrom('контур'));
    expect(seedFrom('контур')).not.toBe(seedFrom('срок'));
    const blob = JSON.stringify([
      sketchNode('cylinder', 2, 3, 70, 48, 12),
      sketchHatch(0, 0, 40, 12, 2, 8),
      sketchScribble(0, 0, 30, 16, 1),
    ]);
    expect(blob).not.toContain('NaN');
  });
});
