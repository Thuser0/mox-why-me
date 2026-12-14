import { describe, expect, it } from 'vitest';
import { listPresets, scriptedScenario } from '../src/api/fallback';
import { isScenario } from '../src/api/validate';

describe('проверка сценария', () => {
  it('принимает заготовки и свой запрос', () => {
    expect(listPresets()).toHaveLength(5);
    for (const preset of listPresets()) {
      const scenario = scriptedScenario(preset.request, preset.id);
      expect(isScenario(scenario)).toBe(true);
      expect(scenario.summary.length).toBeGreaterThan(10);
    }
    const custom = scriptedScenario('Собрать акты сверки для склада');
    expect(isScenario(custom)).toBe(true);
    expect(custom.summary).toContain('акты сверки');
    const masked = scriptedScenario('Напиши ivan@example.com про акты сверки');
    const blob = JSON.stringify(masked);
    expect(blob).not.toContain('ivan@example.com');
    expect(blob).toContain('[скрыто]');
    expect(masked.summary).toContain('акты сверки');
  });

  it('отклоняет дырявый ответ и битые ссылки', () => {
    expect(isScenario({ source: 'llm', summary: 'Мало полей' })).toBe(false);
    const good = scriptedScenario('бот', 'sber-bot');
    expect(isScenario({ ...good, nodes: good.nodes.slice(0, 2) })).toBe(false);
    expect(
      isScenario({
        ...good,
        edges: [
          { from: 'missing', to: 'nowhere' },
          { from: 'ghost', to: 'void' },
        ],
      }),
    ).toBe(false);
  });
});
