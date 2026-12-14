import { describe, expect, it } from 'vitest';
import { scriptedScenario } from '../src/api/fallback';
import { applyChange, applyScenarioChange, estimateDelta } from '../src/game/diff';
import type { AfterChange, ArchEdge, ArchNode, Estimate } from '../src/game/types';

function estimate(agent: number, misha: number, waits: number, total: number): Estimate {
  return {
    agent: `${agent} ч`,
    misha: `${misha} ч`,
    waits: `${waits} ч`,
    real_date: `через ${total} ч`,
    agent_h: agent,
    misha_h: misha,
    waits_h: waits,
    total_h: total,
  };
}

describe('дифф схемы', () => {
  it('убирает узлы, добавляет новые и подчищает висящие рёбра', () => {
    const nodes: ArchNode[] = [
      { id: 'a', label: 'Вход', type: 'source' },
      { id: 'b', label: 'Старый канал', type: 'ui' },
      { id: 'c', label: 'Выход', type: 'target' },
    ];
    const edges: ArchEdge[] = [
      { from: 'a', to: 'b', label: 'туда' },
      { from: 'b', to: 'c', label: 'обратно' },
    ];
    const after: AfterChange = {
      add_nodes: [{ id: 'd', label: 'Новый канал', type: 'ui' }],
      remove_node_ids: ['b'],
      add_edges: [
        { from: 'a', to: 'd', label: 'туда' },
        { from: 'd', to: 'c', label: 'обратно' },
      ],
      remove_edges: [
        { from: 'a', to: 'b' },
        { from: 'b', to: 'c' },
      ],
      estimate: estimate(6, 1, 40, 47),
      client_reply: 'Честный ответ.',
    };
    const next = applyChange({ nodes, edges, after_change: after });
    expect(next.nodes.map((item) => item.id)).toEqual(['a', 'c', 'd']);
    expect(next.edges.map((item) => `${item.from}->${item.to}`)).toEqual(['a->d', 'd->c']);
    expect(next.estimate).toEqual(after.estimate);
  });

  it('применяет смену канала у сценария бота', () => {
    const scenario = scriptedScenario('Бот, но чтобы как у Сбера', 'sber-bot');
    const next = applyScenarioChange(scenario);
    const ids = next.nodes.map((item) => item.id);
    expect(ids).not.toContain('tg');
    for (const node of scenario.after_change.add_nodes) expect(ids).toContain(node.id);
    for (const id of scenario.after_change.remove_node_ids) expect(ids).not.toContain(id);
    for (const edge of scenario.after_change.add_edges) {
      expect(next.edges.some((item) => item.from === edge.from && item.to === edge.to)).toBe(true);
    }
    for (const edge of scenario.after_change.remove_edges) {
      expect(next.edges.some((item) => item.from === edge.from && item.to === edge.to)).toBe(false);
    }
    expect(next.estimate).toEqual(scenario.after_change.estimate);
  });

  it('показывает дельту срока словами клиента', () => {
    expect(estimateDelta(estimate(2, 1, 16, 19), estimate(6, 1, 40, 47))).toBe('+4 ч агент, +1 день ожидания');
    expect(estimateDelta(estimate(2, 1, 16, 19), estimate(6, 2, 40, 48))).toBe(
      '+4 ч агент, +1 ч ревью, +1 день ожидания',
    );
  });
});
