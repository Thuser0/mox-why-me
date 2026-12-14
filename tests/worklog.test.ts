import { describe, expect, it } from 'vitest';
import worklogRaw from '../AI_WORKLOG.md?raw';
import { statFallbacks } from '../src/content/stats';
import { loadWorklogStats, parseWorklog, resolveStats } from '../src/game/worklog';

const FIXTURE = `# Журнал

## Этапы и время

| # | Время | Этап | Кто | Длительность |
|---|---|---|---|---|
| 0 | 10:00 | Каркас | агент, grok-4.7-high | ~15–20 мин |
| 1 | 10:20 | Функция | агент, grok-4.7-medium | 13.4 мин |
| 2 | 10:40 | Правки | composer-2.5 | 0.8 мин |

## Дальше

Итого 12 passed в прогоне.
`;

describe('разбор AI_WORKLOG', () => {
  it('считает этапы, минуты, модели и passed', () => {
    const parsed = parseWorklog(FIXTURE);
    expect(parsed.stages).toBe(3);
    expect(parsed.minutes).toBeCloseTo(17.5 + 13.4 + 0.8, 5);
    expect(parsed.models).toEqual(['grok-4.7-high', 'grok-4.7-medium', 'composer-2.5']);
    expect(parsed.tests).toBe(12);
  });

  it('берёт запас, если в тексте нет цифры', () => {
    const stats = resolveStats(parseWorklog('пустой журнал'), {
      stages: 4,
      minutes: 10,
      tests: 7,
      models: ['composer-2.5'],
    });
    expect(stats.stages).toBe(4);
    expect(stats.minutes).toBe(10);
    expect(stats.tests).toBe(7);
    expect(stats.models).toEqual(['composer-2.5']);
    expect(stats.origin.tests).toBe('fallback');
  });

  it('читает живой лог: этапы и модели есть, число тестов — запас', () => {
    const parsed = parseWorklog(worklogRaw);
    expect(parsed.stages).toBe(8);
    expect(parsed.models).toEqual(['grok-4.7-high', 'grok-4.7-medium', 'composer-2.5']);
    expect(parsed.minutes).toBeCloseTo(73.8, 1);
    expect(parsed.tests).toBeNull();
    const stats = loadWorklogStats();
    expect(stats.tests).toBe(statFallbacks.tests);
    expect(stats.origin.stages).toBe('worklog');
    expect(stats.origin.tests).toBe('fallback');
  });
});
