import { describe, expect, it } from 'vitest';
import { boxEdgePoint, layoutArchitecture, type ArchPlacedNode } from '../src/game/arch-layout';
import { applyGraph, emptyGraph, nodesAddedOnLastEntry } from '../src/game/graph-model';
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

function centerOf(node: { x: number; y: number; w: number; h: number }): { x: number; y: number } {
  return { x: node.x + node.w / 2, y: node.y + node.h / 2 };
}

function clockOf(node: { x: number; y: number; w: number; h: number }, hub: { x: number; y: number }): number {
  const point = centerOf(node);
  const deg = (Math.atan2(point.y - hub.y, point.x - hub.x) * 180) / Math.PI;
  return deg < 0 ? deg + 360 : deg;
}

function angGap(a: number, b: number): number {
  const delta = Math.abs(a - b);
  return Math.min(delta, 360 - delta);
}

function expectInside(layout: { nodes: readonly ArchPlacedNode[]; width: number; height: number; legendY: number }): void {
  for (const item of layout.nodes) {
    expect(item.x).toBeGreaterThanOrEqual(8);
    expect(item.y).toBeGreaterThanOrEqual(28);
    expect(item.x + item.w).toBeLessThanOrEqual(layout.width - 8);
    expect(item.y + item.h).toBeLessThanOrEqual(layout.legendY);
  }
  for (let left = 0; left < layout.nodes.length; left += 1) {
    for (let right = left + 1; right < layout.nodes.length; right += 1) {
      expect(overlaps(layout.nodes[left]!, layout.nodes[right]!)).toBe(false);
    }
  }
}

function inSector(deg: number, lo: number, hi: number): boolean {
  if (lo < 0) return deg >= 360 + lo - 4 || deg <= hi + 4;
  return deg >= lo - 4 && deg <= hi + 4;
}

describe('ступица схемы финала', () => {
  const nodes: ArchNode[] = [
    { id: 'api', label: 'Ядро · FastAPI', group: 'core' },
    { id: 'workers', label: 'Воркеры очереди', group: 'core' },
    { id: 'chat', label: 'Чат Bitrix24', group: 'channel' },
    { id: 'phone', label: 'Телефонная линия Asterisk с длинным названием блока', group: 'channel' },
    { id: 'llm', label: 'LLM API', group: 'ai' },
    { id: 'stt', label: 'Распознавание речи', group: 'ai' },
    { id: 'crm', label: 'CRM', group: 'integration' },
    { id: 'onec', label: 'Обмен с 1С', group: 'integration' },
    { id: 'db', label: 'PostgreSQL', group: 'data' },
    { id: 'redis', label: 'Redis', group: 'data' },
    { id: 'logs', label: 'Логи и деплой', group: 'ops' },
    { id: 'metrics', label: 'Метрики', group: 'ops' },
  ];
  const edges: ArchEdge[] = [
    { from: 'chat', to: 'api' },
    { from: 'api', to: 'db' },
    { from: 'api', to: 'missing' },
    { from: 'ghost', to: 'llm' },
    { from: 'workers', to: 'redis' },
    { from: 'llm', to: 'logs' },
  ];

  it('ставит ядро в центр, группы по секторам и не пересекает блоки', () => {
    const layout = layoutArchitecture(nodes, edges, new Set(['metrics']));
    const hub = layout.nodes.find((item) => item.id === 'api');
    expect(hub).toBeDefined();
    expect(layout.hubId).toBe('api');
    expect(layout.header).toBe(`Схема проекта · ${nodes.length} блоков`);
    expect(hub!.sector).toBe('hub');
    expect(hub!.caption).toBe('ядро');
    const hubCenter = centerOf(hub!);
    for (const item of layout.nodes) {
      if (item.id === 'api') continue;
      expect(item.w * item.h).toBeLessThan(hub!.w * hub!.h);
    }
    const others = layout.nodes.filter((item) => item.id !== 'api');
    const xs = others.map((item) => centerOf(item).x);
    const ys = others.map((item) => centerOf(item).y);
    expect(hubCenter.x).toBeGreaterThan(Math.min(...xs));
    expect(hubCenter.x).toBeLessThan(Math.max(...xs));
    expect(hubCenter.y).toBeGreaterThan(Math.min(...ys));
    expect(hubCenter.y).toBeLessThan(Math.max(...ys));

    const sectorOf = (group: NodeGroup, lo: number, hi: number): void => {
      const members = layout.nodes.filter((item) => item.group === group);
      expect(members.length).toBeGreaterThan(0);
      for (const item of members) expect(inSector(clockOf(item, hubCenter), lo, hi)).toBe(true);
    };
    sectorOf('channel', 165, 215);
    sectorOf('ai', 215, 320);
    sectorOf('integration', 84, 165);
    sectorOf('data', -42, 30);
    sectorOf('ops', 28, 84);

    const workers = layout.nodes.find((item) => item.id === 'workers')!;
    const redis = layout.nodes.find((item) => item.id === 'redis')!;
    const workerCenter = centerOf(workers);
    const redisCenter = centerOf(redis);
    expect(Math.hypot(workerCenter.x - hubCenter.x, workerCenter.y - hubCenter.y)).toBeGreaterThan(
      Math.hypot(redisCenter.x - hubCenter.x, redisCenter.y - hubCenter.y),
    );
    expect(angGap(clockOf(workers, hubCenter), clockOf(redis, hubCenter))).toBeLessThan(40);
    expect(workers.caption).toBe('ядро');
    expect(layout.nodes.find((item) => item.id === 'db')?.caption).toBe('данные');
    expect(layout.nodes.find((item) => item.id === 'phone')!.lines.length).toBeGreaterThan(1);
    expect(layout.nodes.find((item) => item.id === 'metrics')?.isNew).toBe(true);
    expect(layout.nodes.find((item) => item.id === 'logs')?.isNew).toBe(false);

    expect(layout.edges).toEqual([
      { from: 'chat', to: 'api' },
      { from: 'api', to: 'db' },
      { from: 'workers', to: 'redis' },
      { from: 'llm', to: 'logs' },
    ]);
    const from = layout.nodes.find((item) => item.id === 'chat')!;
    const edgePoint = boxEdgePoint(from, hubCenter.x, hubCenter.y);
    const onVertical = Math.abs(edgePoint.x - from.x) < 0.6 || Math.abs(edgePoint.x - (from.x + from.w)) < 0.6;
    const onHorizontal = Math.abs(edgePoint.y - from.y) < 0.6 || Math.abs(edgePoint.y - (from.y + from.h)) < 0.6;
    expect(onVertical || onHorizontal).toBe(true);
    expect(edgePoint.x).toBeGreaterThanOrEqual(from.x - 0.6);
    expect(edgePoint.x).toBeLessThanOrEqual(from.x + from.w + 0.6);
    expect(edgePoint.y).toBeGreaterThanOrEqual(from.y - 0.6);
    expect(edgePoint.y).toBeLessThanOrEqual(from.y + from.h + 0.6);
    expectInside(layout);
    expect(layout.width).toBeGreaterThanOrEqual(760);
    expect(layout.width).toBeLessThan(1300);
  });

  it('кладёт сектор на два кольца, если узлов больше трёх', () => {
    const crowd: ArchNode[] = [
      { id: 'api', label: 'Ядро', group: 'core' },
      ...Array.from({ length: 5 }, (_, index) => ({
        id: `ai${index}`,
        label: `Модель ${index} с подписью`,
        group: 'ai' as const,
      })),
    ];
    const layout = layoutArchitecture(crowd, []);
    const ai = layout.nodes.filter((item) => item.group === 'ai');
    expect(new Set(ai.map((item) => item.ring))).toEqual(new Set([0, 1]));
    const hub = layout.nodes.find((item) => item.id === 'api')!;
    const hubCenter = centerOf(hub);
    const distance = (item: ArchPlacedNode) => Math.hypot(centerOf(item).x - hubCenter.x, centerOf(item).y - hubCenter.y);
    const avg = (ring: number) => ai.filter((item) => item.ring === ring).reduce((sum, item) => sum + distance(item), 0) / ai.filter((item) => item.ring === ring).length;
    expect(avg(1)).toBeGreaterThan(avg(0) + 24);
    expectInside(layout);
  });

  it('держит узлы внутри листа и без наложений на плотном графе', () => {
    const packed: ArchNode[] = [{ id: 'api', label: 'Ядро · FastAPI длинная подпись', group: 'core' }];
    const groups: NodeGroup[] = ['channel', 'ai', 'integration', 'data', 'ops'];
    for (const group of groups) {
      for (let index = 0; index < 4; index += 1) {
        packed.push({ id: `${group}${index}`, label: `Блок ${group} ${index} с именем`, group });
      }
    }
    packed.push({ id: 'queue', label: 'Очередь', group: 'core' }, { id: 'sync', label: 'Синхронизация', group: 'core' });
    const packedEdges: ArchEdge[] = [
      { from: 'queue', to: 'data0' },
      { from: 'sync', to: 'integration0' },
      { from: 'channel0', to: 'gone' },
    ];
    const layout = layoutArchitecture(packed, packedEdges);
    expect(layout.edges).toEqual([
      { from: 'queue', to: 'data0' },
      { from: 'sync', to: 'integration0' },
    ]);
    expect(layout.hubId).toBe('api');
    expectInside(layout);
    const queue = layout.nodes.find((item) => item.id === 'queue')!;
    const data = layout.nodes.find((item) => item.id === 'data0')!;
    const hub = layout.nodes.find((item) => item.id === 'api')!;
    const hubCenter = centerOf(hub);
    expect(angGap(clockOf(queue, hubCenter), clockOf(data, hubCenter))).toBeLessThan(46);
  });

  it('считает штамп «новое» по индексу последнего хода и отбрасывает рёбра без конца', () => {
    const first = applyGraph(
      emptyGraph(),
      [
        { id: 'api', label: 'Ядро', group: 'core' },
        { id: 'db', label: 'База', group: 'data' },
      ],
      [{ from: 'api', to: 'db' }],
      0,
    );
    const second = applyGraph(first.graph, [{ id: 'logs', label: 'Логи', group: 'ops' }], [{ from: 'api', to: 'logs' }], 3);
    const third = applyGraph(
      second.graph,
      [
        { id: 'db', label: 'База', group: 'data' },
        { id: 'cache', label: 'Кэш', group: 'data' },
      ],
      [{ from: 'api', to: 'missing' }],
      4,
    );
    expect(third.graph.addedAt.api).toBe(0);
    expect(third.graph.addedAt.db).toBe(0);
    expect(third.graph.addedAt.logs).toBe(3);
    expect(third.graph.addedAt.cache).toBe(4);
    expect(third.graph.lastEntry).toBe(4);
    expect(nodesAddedOnLastEntry(third.graph)).toEqual(['cache']);
    const quiet = applyGraph(third.graph, [], [], 5);
    expect(quiet.graph.addedAt.cache).toBe(4);
    expect(nodesAddedOnLastEntry(quiet.graph)).toEqual([]);

    const layout = layoutArchitecture(third.graph.nodes, third.graph.edges, new Set(nodesAddedOnLastEntry(third.graph)));
    expect(layout.nodes.filter((item) => item.isNew).map((item) => item.id)).toEqual(['cache']);
    expect(layout.edges).toEqual([
      { from: 'api', to: 'db' },
      { from: 'api', to: 'logs' },
    ]);

    const bare = layoutArchitecture([{ id: 'core', label: 'Ядро', group: 'core' }], [{ from: 'core', to: 'nope' }]);
    expect(bare.hubId).toBe('core');
    expect(bare.nodes).toHaveLength(1);
    expect(bare.edges).toEqual([]);
    expect(bare.header).toBe('Схема проекта · 1 блоков');
  });
});
