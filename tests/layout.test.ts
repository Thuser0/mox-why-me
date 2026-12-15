import { describe, expect, it } from 'vitest';
import {
  ARCH_FONT_PORTRAIT,
  ARCH_PAD,
  ROUTE_CLEARANCE,
  boxEdgePoint,
  decoratedBounds,
  layoutArchitecture,
  routeDiagram,
  type ArchPlacedNode,
  type ArchPoint,
} from '../src/game/arch-layout';
import { diagramPaths } from '../src/ui/finale-diagram';
import { chooseStart, continuePlay, createGame, openStarts, pickEscalation, revealBoss } from '../src/game/engine';
import { applyGraph, emptyGraph, nodesAddedOnLastEntry } from '../src/game/graph-model';
import { layoutGraph, type PlacedNode } from '../src/game/layout';
import { scenario } from '../src/game/scenario';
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

    const hubX = hubCenter.x;
    for (const item of layout.nodes) {
      if (item.id === 'api') continue;
      const cx = centerOf(item).x;
      if (['channel', 'ai', 'integration'].includes(item.group)) expect(cx).toBeLessThan(hubX);
      if (['data', 'ops'].includes(item.group)) expect(cx).toBeGreaterThan(hubX);
    }
    expect(layout.nodes.find((item) => item.id === 'workers')!.caption).toBe('ядро');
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

  it('раскладывает плотный сектор в две колонки сверху и снизу от ядра без наложений', () => {
    const crowd: ArchNode[] = [
      { id: 'api', label: 'Ядро', group: 'core' },
      ...Array.from({ length: 5 }, (_, index) => ({
        id: 'ai' + index,
        label: 'Модель ' + index + ' с подписью',
        group: 'ai' as const,
      })),
    ];
    const layout = layoutArchitecture(crowd, []);
    const ai = layout.nodes.filter((item) => item.group === 'ai');
    const hub = layout.nodes.find((item) => item.id === 'api')!;
    const leftAi = ai.filter((item) => centerOf(item).x < centerOf(hub).x);
    expect(new Set(leftAi.map((item) => item.x)).size).toBe(2);
    expect(ai.some((item) => item.y + item.h <= hub.y)).toBe(true);
    expect(ai.some((item) => item.y >= hub.y + hub.h)).toBe(true);
    expectGap(layout.nodes);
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
    expectGap(layout.nodes);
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

function axisGap(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): number {
  const dx = Math.abs(a.x + a.w / 2 - (b.x + b.w / 2));
  const dy = Math.abs(a.y + a.h / 2 - (b.y + b.h / 2));
  return Math.max(dx - (a.w + b.w) / 2, dy - (a.h + b.h) / 2);
}

function expectGap(nodes: readonly { x: number; y: number; w: number; h: number }[], gap = 16): void {
  for (let left = 0; left < nodes.length; left += 1) {
    for (let right = left + 1; right < nodes.length; right += 1) {
      expect(axisGap(nodes[left]!, nodes[right]!)).toBeGreaterThanOrEqual(gap - 0.2);
    }
  }
}

function orient(a: ArchPoint, b: ArchPoint, c: ArchPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsCross(a: ArchPoint, b: ArchPoint, c: ArchPoint, d: ArchPoint): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

function segmentHitsBox(
  a: ArchPoint,
  b: ArchPoint,
  box: { x: number; y: number; w: number; h: number },
  pad = 0,
): boolean {
  const left = box.x - pad;
  const top = box.y - pad;
  const right = box.x + box.w + pad;
  const bottom = box.y + box.h + pad;
  const inside = (point: ArchPoint): boolean => point.x > left && point.x < right && point.y > top && point.y < bottom;
  if (inside(a) || inside(b)) return true;
  const c1 = { x: left, y: top };
  const c2 = { x: right, y: top };
  const c3 = { x: right, y: bottom };
  const c4 = { x: left, y: bottom };
  return (
    segmentsCross(a, b, c1, c2) ||
    segmentsCross(a, b, c2, c3) ||
    segmentsCross(a, b, c3, c4) ||
    segmentsCross(a, b, c4, c1)
  );
}

function onBorder(node: { x: number; y: number; w: number; h: number }, point: ArchPoint): boolean {
  const tol = 1.4;
  const onX = Math.abs(point.x - node.x) <= tol || Math.abs(point.x - (node.x + node.w)) <= tol;
  const onY = Math.abs(point.y - node.y) <= tol || Math.abs(point.y - (node.y + node.h)) <= tol;
  const inX = point.x >= node.x - tol && point.x <= node.x + node.w + tol;
  const inY = point.y >= node.y - tol && point.y <= node.y + node.h + tol;
  return (onX && inY) || (onY && inX);
}

function expectRoutes(layout: ReturnType<typeof layoutArchitecture>): void {
  const drawn = diagramPaths(layout);
  const again = routeDiagram(layout.nodes, layout.edges, layout.mode, layout.hubId);
  expect(again.map((route) => `${route.from}->${route.to}:${route.dashed ? 1 : 0}`).sort()).toEqual(
    drawn.map((route) => `${route.from}->${route.to}:${route.dashed ? 1 : 0}`).sort(),
  );
  for (const route of drawn) {
    const match = again.find((item) => item.from === route.from && item.to === route.to);
    expect(match).toBeDefined();
    expect(match!.points).toHaveLength(route.points.length);
    for (let index = 0; index < route.points.length; index += 1) {
      expect(match!.points[index]!.x).toBeCloseTo(route.points[index]!.x, 1);
      expect(match!.points[index]!.y).toBeCloseTo(route.points[index]!.y, 1);
    }
  }
  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  const hubId = layout.hubId;
  const hub = hubId ? byId.get(hubId) : undefined;
  const edgeKeys = new Set(layout.edges.map((edge) => edge.from + '->' + edge.to));
  if (!hubId || !hub) {
    expect(drawn).toHaveLength(0);
    return;
  }
  const others = layout.nodes.filter((node) => node.id !== hubId);
  expect(drawn).toHaveLength(others.length);
  for (const node of others) {
    expect(drawn.filter((route) => route.from === node.id || route.to === node.id)).toHaveLength(1);
  }
  for (const route of drawn) {
    expect(route.from === hubId || route.to === hubId).toBe(true);
    const otherId = route.from === hubId ? route.to : route.from;
    const other = byId.get(otherId)!;
    const real = edgeKeys.has(route.from + '->' + route.to);
    if (real) {
      expect(route.dashed).toBeFalsy();
      expect(route.arrow).not.toBe(false);
    } else {
      expect(route.dashed).toBe(true);
      expect(route.arrow).toBe(false);
      expect(edgeKeys.has(hubId + '->' + otherId) || edgeKeys.has(otherId + '->' + hubId)).toBe(false);
    }
    expect(route.points).toHaveLength(layout.mode === 'portrait' ? 3 : 4);
    const first = route.points[0]!;
    const last = route.points[route.points.length - 1]!;
    const fromBox = byId.get(route.from)!;
    const toBox = byId.get(route.to)!;
    expect(onBorder(fromBox, first)).toBe(true);
    expect(onBorder(toBox, last)).toBe(true);
    for (let index = 1; index < route.points.length; index += 1) {
      const start = route.points[index - 1]!;
      const end = route.points[index]!;
      expect(Math.abs(start.x - end.x) < 0.01 || Math.abs(start.y - end.y) < 0.01).toBe(true);
      for (const node of layout.nodes) {
        if (node.id === hubId || node.id === other.id) continue;
        expect(segmentHitsBox(start, end, node, ROUTE_CLEARANCE)).toBe(false);
      }
    }
  }
  for (const edge of layout.edges) {
    if (edge.from !== hubId && edge.to !== hubId) continue;
    expect(drawn.some((route) => route.from === edge.from && route.to === edge.to)).toBe(true);
  }
}

function expectPadded(layout: ReturnType<typeof layoutArchitecture>): void {
  for (const node of layout.nodes) {
    const bounds = decoratedBounds(node);
    expect(bounds.minX).toBeGreaterThanOrEqual(ARCH_PAD - 0.2);
    expect(bounds.minY).toBeGreaterThanOrEqual(ARCH_PAD - 0.2);
    expect(bounds.maxX).toBeLessThanOrEqual(layout.width - ARCH_PAD + 0.2);
    expect(bounds.maxY).toBeLessThanOrEqual(layout.height - ARCH_PAD + 0.2);
  }
}

function playToFinal(seed: number, startId: string) {
  let state = chooseStart(openStarts(createGame(seed)), startId);
  let guard = 0;
  while (state.screen !== 'final' && guard < 40) {
    guard += 1;
    if (state.mode === 'choose') {
      const id = state.offerIds[0];
      if (!id) break;
      state = pickEscalation(state, id);
    } else if (state.mode === 'boss') state = revealBoss(state);
    else state = continuePlay(state);
  }
  return state;
}

describe('схема финала: зазоры, маршруты, портрет', () => {
  it('держит зазор, viewBox и чистые рёбра на реальном финале и на плотном графе', () => {
    for (const start of scenario.starts) {
      const state = playToFinal(1, start.id);
      expect(state.screen).toBe('final');
      const fresh = new Set(nodesAddedOnLastEntry(state.graph));
      for (const mode of ['desktop', 'portrait'] as const) {
        const layout = layoutArchitecture(state.graph.nodes, state.graph.edges, fresh, mode);
        expect(layout.hubId).toBeTruthy();
        const hub = layout.nodes.find((node) => node.id === layout.hubId)!;
        expect(hub.sector).toBe('hub');
        expectGap(layout.nodes);
        expectPadded(layout);
        expectRoutes(layout);
        if (mode === 'desktop') {
          expect(layout.width).toBeLessThanOrEqual(1100);
          expect(layout.labelFont * (1050 / layout.width)).toBeGreaterThanOrEqual(14);
          expect(Math.abs(hub.x + hub.w / 2 - layout.width / 2)).toBeLessThan(12);
        } else {
          expect(layout.width).toBeLessThanOrEqual(420);
          expect(ARCH_FONT_PORTRAIT * (320 / layout.width)).toBeGreaterThanOrEqual(12);
          const above = layout.nodes.filter((node) => node.id !== hub.id && node.y + node.h <= hub.y + 0.5);
          const below = layout.nodes.filter((node) => node.id !== hub.id && node.y >= hub.y + hub.h - 0.5);
          expect(above.length).toBeGreaterThan(0);
          expect(below.length).toBeGreaterThan(0);
          expect(Math.abs(hub.x + hub.w / 2 - layout.width / 2)).toBeLessThan(12);
        }
      }
    }

    const packed: ArchNode[] = [{ id: 'api', label: 'Ядро длинное название сервиса', group: 'core' }];
    const groups: NodeGroup[] = ['channel', 'ai', 'integration', 'data', 'ops'];
    for (const group of groups) {
      for (let index = 0; index < 6; index += 1) {
        packed.push({
          id: `${group}-${index}`,
          label: `Блок ${group} номер ${index} с длинной подписью узла`,
          group,
        });
      }
    }
    const packedEdges: ArchEdge[] = packed.slice(1).map((node) => ({ from: 'api', to: node.id }));
    packedEdges.push({ from: 'data-0', to: 'missing' });
    const synthetic = layoutArchitecture(packed, packedEdges, new Set(['data-5', 'ai-2']));
    expect(synthetic.edges.some((edge) => edge.to === 'missing')).toBe(false);
    expect(synthetic.nodes.find((node) => node.id === 'data-5')?.isNew).toBe(true);
    expect(synthetic.nodes.find((node) => node.id === 'data-0')?.isNew).toBe(false);
    expectGap(synthetic.nodes);
    expectPadded(synthetic);
    expectRoutes(synthetic);
    const portrait = layoutArchitecture(packed, packedEdges, new Set(['data-5']), 'portrait');
    expectGap(portrait.nodes);
    expectPadded(portrait);
    expectRoutes(portrait);
    expect(portrait.nodes.find((node) => node.id === 'data-5')?.isNew).toBe(true);
    expect(portrait.edges.some((edge) => edge.to === 'missing')).toBe(false);
  });

  it('не обрезает узел «Сценарий и правила» и штамп «НОВОЕ»', () => {
    const state = playToFinal(1, scenario.starts[0]!.id);
    const card = scenario.escalations.find((item) => item.id === 'esc_change_mind');
    expect(card).toBeDefined();
    const patched = applyGraph(state.graph, card!.nodes_add, card!.edges_add, 99);
    const layout = layoutArchitecture(patched.graph.nodes, patched.graph.edges, new Set(['scenario_cfg']));
    const target = layout.nodes.find((node) => node.label.includes('Сценарий и правила'));
    expect(target).toBeDefined();
    expect(target!.isNew).toBe(true);
    const bounds = decoratedBounds(target!);
    expect(bounds.minX).toBeGreaterThanOrEqual(ARCH_PAD - 0.2);
    expect(bounds.minY).toBeGreaterThanOrEqual(ARCH_PAD - 0.2);
    expect(bounds.maxX).toBeLessThanOrEqual(layout.width - ARCH_PAD + 0.2);
    expect(bounds.maxY).toBeLessThanOrEqual(layout.height - ARCH_PAD + 0.2);
    expectGap(layout.nodes);
    expectRoutes(layout);
  });
});
