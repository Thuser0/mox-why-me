import { describe, expect, it } from 'vitest';
import { layoutGraph, type PlacedNode } from '../src/game/layout';
import type { ArchEdge, ArchNode, NodeGroup } from '../src/game/types';

function node(id: string, group: NodeGroup = 'integration'): ArchNode {
  return { id, label: `Узел ${id}`, group };
}

function overlaps(a: PlacedNode, b: PlacedNode): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function expectPacked(nodes: readonly ArchNode[], edges: readonly ArchEdge[]): void {
  for (const mode of ['desktop', 'mobile'] as const) {
    const layout = layoutGraph(nodes, edges, mode);
    expect(layout.nodes.map((item) => item.id).sort()).toEqual(nodes.map((item) => item.id).sort());
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(0);
    for (const item of layout.nodes) {
      expect(item.x).toBeGreaterThanOrEqual(0);
      expect(item.y).toBeGreaterThanOrEqual(0);
      expect(item.x + item.w).toBeLessThanOrEqual(layout.width + 0.01);
      expect(item.y + item.h).toBeLessThanOrEqual(layout.height + 0.01);
    }
    for (let i = 0; i < layout.nodes.length; i += 1) {
      for (let j = i + 1; j < layout.nodes.length; j += 1) {
        expect(overlaps(layout.nodes[i]!, layout.nodes[j]!)).toBe(false);
      }
    }
  }
}

describe('раскладка схемы', () => {
  it('кладёт цепочку слева направо на десктопе и сверху вниз на мобильном', () => {
    const nodes = Array.from({ length: 8 }, (_, index) => node(`n${index}`));
    const edges = nodes.slice(0, -1).map((item, index) => ({ from: item.id, to: `n${index + 1}` }));
    expectPacked(nodes, edges);
    const desktop = layoutGraph(nodes, edges, 'desktop');
    const mobile = layoutGraph(nodes, edges, 'mobile');
    for (let index = 1; index < nodes.length; index += 1) {
      const prevD = desktop.nodes.find((item) => item.id === `n${index - 1}`)!;
      const nextD = desktop.nodes.find((item) => item.id === `n${index}`)!;
      const prevM = mobile.nodes.find((item) => item.id === `n${index - 1}`)!;
      const nextM = mobile.nodes.find((item) => item.id === `n${index}`)!;
      expect(nextD.x).toBeGreaterThan(prevD.x);
      expect(nextM.y).toBeGreaterThan(prevM.y);
    }
  });

  it('держит узлы одного слоя в колонке на десктопе и ниже источника на мобильном', () => {
    const nodes = [node('s', 'core'), node('a', 'channel'), node('b', 'data')];
    const edges: ArchEdge[] = [
      { from: 's', to: 'a' },
      { from: 's', to: 'b' },
    ];
    expectPacked(nodes, edges);
    const desktop = layoutGraph(nodes, edges, 'desktop');
    const mobile = layoutGraph(nodes, edges, 'mobile');
    const source = desktop.nodes.find((item) => item.id === 's')!;
    const left = desktop.nodes.find((item) => item.id === 'a')!;
    const right = desktop.nodes.find((item) => item.id === 'b')!;
    expect(left.x).toBeGreaterThan(source.x);
    expect(left.x).toBe(right.x);
    expect(left.y).not.toBe(right.y);
    const mobileSource = mobile.nodes.find((item) => item.id === 's')!;
    const mobileA = mobile.nodes.find((item) => item.id === 'a')!;
    const mobileB = mobile.nodes.find((item) => item.id === 'b')!;
    expect(mobileA.y).toBeGreaterThan(mobileSource.y);
    expect(mobileB.y).toBeGreaterThanOrEqual(mobileA.y);
    if (mobileA.y === mobileB.y) expect(mobileA.x).not.toBe(mobileB.x);
  });
});
