import { describe, expect, it } from 'vitest';
import { scenarios } from '../src/scenario/data';
import { choose, createGame, getEnding, getReasons, isFinished } from '../src/scenario/engine';
import type { GameState, Meters } from '../src/scenario/types';

const GOOD = ['ask_tz', 'safe_risk', 'simple_arch', 'honest_estimate', 'reviewed'] as const;

const STAGE_TITLES = ['Вопросы по ТЗ', 'Риски', 'Архитектура', 'План и оценка', 'Код и ревью'];

function play(scenarioId: string, choices: readonly string[]): GameState {
  return choices.reduce<GameState>((state, choiceId) => choose(state, choiceId), createGame(scenarioId));
}

function atEnd(flags: string[], meters: Partial<Meters> = {}): GameState {
  const base = createGame('telegram-bot', 1);
  return {
    ...base,
    stageIndex: 5,
    flags: [...flags],
    history: [],
    lastReply: null,
    meters: {
      budget: meters.budget ?? 80,
      time: meters.time ?? 80,
      risk: meters.risk ?? 10,
      quality: meters.quality ?? 90,
    },
  };
}

describe('движок симулятора', () => {
  it('перемешивает порядок вариантов по seed и не всегда ставит «хороший» ход первым', () => {
    const seededA = createGame('telegram-bot', 42_424);
    const seededB = createGame('telegram-bot', 42_424);
    expect(seededA.choiceOrder).toEqual(seededB.choiceOrder);
    expect(seededA.seed).toBe(42_424);

    for (const scenario of scenarios) {
      const state = createGame(scenario.id, 7_777);
      scenario.stages.forEach((stage, stageIndex) => {
        const ids = stage.choices.map((choice) => choice.id);
        const order = state.choiceOrder[stageIndex];
        expect(order).toHaveLength(3);
        expect([...order!].sort()).toEqual([...ids].sort());
      });
    }

    let goodAlwaysFirst = true;
    for (let seed = 1; seed <= 50; seed++) {
      const state = createGame('telegram-bot', seed);
      for (let stageIndex = 0; stageIndex < GOOD.length; stageIndex++) {
        if (state.choiceOrder[stageIndex]![0] !== GOOD[stageIndex]) {
          goodAlwaysFirst = false;
        }
      }
    }
    expect(goodAlwaysFirst).toBe(false);

    const carried = choose(createGame('telegram-bot', 99), 'skip_tz');
    expect(carried.seed).toBe(99);
    expect(carried.choiceOrder).toEqual(createGame('telegram-bot', 99).choiceOrder);
  });

  it('держит три сценария по пять этапов и три хода', () => {
    expect(scenarios.map((scenario) => scenario.id)).toEqual(['telegram-bot', 'onec-crm', 'voice-agent']);
    const choiceIds = scenarios[0]?.stages.map((stage) => stage.choices.map((choice) => choice.id));
    for (const scenario of scenarios) {
      expect(scenario.stages).toHaveLength(5);
      expect(scenario.stages.map((stage) => stage.title)).toEqual(STAGE_TITLES);
      expect(scenario.stages.map((stage) => stage.choices.map((choice) => choice.id))).toEqual(choiceIds);
      for (const stage of scenario.stages) {
        expect(stage.choices).toHaveLength(3);
        expect(new Set(stage.choices.map((choice) => choice.id)).size).toBe(3);
      }
    }
  });

  it('зажимает показатели в диапазон 0..100', () => {
    const ruined = play('telegram-bot', [
      'skip_tz',
      'bad_risk',
      'overengineered',
      'week_estimate',
      'no_rollback',
    ]);
    expect(ruined.meters).toEqual({ budget: 0, time: 0, risk: 100, quality: 0 });

    for (const scenario of scenarios) {
      expect(play(scenario.id, GOOD).meters).toEqual({ budget: 56, time: 47, risk: 0, quality: 100 });
    }
  });

  it('не мутирует предыдущее состояние и данные сценария', () => {
    const original = createGame('telegram-bot');
    const snapshot = structuredClone(original);
    const qualityBefore = scenarios[0]?.stages[0]?.choices[0]?.effects.quality;
    const flagsBefore = scenarios[0]?.stages[0]?.choices[1]?.flags?.length;

    const next = choose(original, 'skip_tz');
    expect(original).toEqual(snapshot);
    expect(next).not.toBe(original);
    expect(next.meters).not.toBe(original.meters);
    expect(next.flags).not.toBe(original.flags);
    expect(next.history).not.toBe(original.history);
    expect(next.flags).toEqual(['no_tz']);
    expect(next.stageIndex).toBe(1);
    expect(next.history).toHaveLength(1);
    expect(next.lastReply).toBe(next.history[0]?.reply);

    next.meters.budget = 3;
    next.flags.push('mutated');
    next.history.push({ stageId: 'x', choiceId: 'y', reply: 'z' });
    expect(original).toEqual(snapshot);

    const other = createGame('onec-crm');
    other.meters.quality = 1;
    expect(createGame('telegram-bot').meters.quality).toBe(45);
    expect(scenarios[0]?.stages[0]?.choices[0]?.effects.quality).toBe(qualityBefore);
    expect(scenarios[0]?.stages[0]?.choices[1]?.flags?.length).toBe(flagsBefore);

    const asked = choose(createGame('telegram-bot'), 'ask_tz');
    const second = choose(asked, 'safe_risk');
    expect(asked.flags).toEqual(['asked_tz']);
    expect(second.flags).toEqual(['asked_tz', 'secrets_env']);
    expect(asked.stageIndex).toBe(1);
  });

  it('не принимает неизвестный сценарий и неизвестный ход', () => {
    expect(() => createGame('nope')).toThrow(/Unknown scenario/);
    expect(() => choose(createGame('telegram-bot'), 'nope')).toThrow(/Unknown choice/);
    const done = play('telegram-bot', GOOD);
    expect(choose(done, 'nope')).toBe(done);
  });

  it('собирает журнал и понимает, что прогон закончен', () => {
    const start = createGame('voice-agent');
    expect(isFinished(start)).toBe(false);
    expect(getEnding(start)).toBeNull();
    const done = play('voice-agent', GOOD);
    expect(isFinished(done)).toBe(true);
    expect(done.history.map((entry) => entry.stageId)).toEqual([
      'tz',
      'risks',
      'architecture',
      'estimate',
      'code',
    ]);
    expect(done.history.map((entry) => entry.choiceId)).toEqual([...GOOD]);
  });

  it('сопоставляет флаги с окончаниями и каждое окончание достижимо', () => {
    expect(getEnding(atEnd(['hardcoded_secret', 'pii_leak', 'no_rollback', 'no_review', 'no_tz', 'overengineered']))?.id).toBe(
      'security',
    );
    expect(getEnding(atEnd(['pii_leak', 'no_rollback', 'no_review', 'no_tz', 'overengineered']))?.id).toBe('compliance');
    expect(getEnding(atEnd(['no_rollback', 'no_review', 'no_tz', 'overengineered']))?.id).toBe('failed_release');
    expect(getEnding(atEnd(['no_review', 'no_tz', 'overengineered']))?.id).toBe('bugs');
    expect(getEnding(atEnd(['no_tz', 'overengineered']))?.id).toBe('scope_creep');
    expect(getEnding(atEnd(['overengineered']))?.id).toBe('overengineered');
    expect(getEnding(atEnd([]))?.id).toBe('on_time');
    expect(getEnding(atEnd([], { quality: 40 }))?.id).toBe('mixed');
    expect(getEnding(atEnd([], { time: 10, quality: 90 }))?.id).toBe('scope_creep');
    expect(getEnding(atEnd(['hardcoded_secret'], { budget: 0, time: 0, risk: 100, quality: 0 }))?.id).toBe('security');
    expect(getEnding(atEnd(['detour']))?.id).toBe('on_time');

    const paths: { scenario: string; choices: string[]; ending: string }[] = [
      { scenario: 'telegram-bot', choices: [...GOOD], ending: 'on_time' },
      { scenario: 'onec-crm', choices: [...GOOD], ending: 'on_time' },
      { scenario: 'voice-agent', choices: [...GOOD], ending: 'on_time' },
      {
        scenario: 'telegram-bot',
        choices: ['ask_tz', 'bad_risk', 'simple_arch', 'honest_estimate', 'reviewed'],
        ending: 'security',
      },
      {
        scenario: 'onec-crm',
        choices: ['ask_tz', 'bad_risk', 'simple_arch', 'honest_estimate', 'reviewed'],
        ending: 'security',
      },
      {
        scenario: 'voice-agent',
        choices: ['ask_tz', 'bad_risk', 'simple_arch', 'honest_estimate', 'reviewed'],
        ending: 'compliance',
      },
      {
        scenario: 'telegram-bot',
        choices: ['ask_tz', 'safe_risk', 'simple_arch', 'honest_estimate', 'no_rollback'],
        ending: 'failed_release',
      },
      {
        scenario: 'voice-agent',
        choices: ['ask_tz', 'safe_risk', 'simple_arch', 'honest_estimate', 'no_review'],
        ending: 'bugs',
      },
      {
        scenario: 'onec-crm',
        choices: ['skip_tz', 'safe_risk', 'simple_arch', 'honest_estimate', 'reviewed'],
        ending: 'scope_creep',
      },
      {
        scenario: 'telegram-bot',
        choices: ['ask_tz', 'safe_risk', 'overengineered', 'honest_estimate', 'reviewed'],
        ending: 'overengineered',
      },
      {
        scenario: 'voice-agent',
        choices: ['ask_tz', 'safe_risk', 'simple_arch', 'week_estimate', 'reviewed'],
        ending: 'mixed',
      },
      {
        scenario: 'onec-crm',
        choices: ['tz_absurd', 'risk_absurd', 'arch_absurd', 'week_estimate', 'reviewed'],
        ending: 'scope_creep',
      },
      {
        scenario: 'telegram-bot',
        choices: ['skip_tz', 'bad_risk', 'overengineered', 'honest_estimate', 'no_review'],
        ending: 'security',
      },
      {
        scenario: 'voice-agent',
        choices: ['skip_tz', 'bad_risk', 'simple_arch', 'honest_estimate', 'no_rollback'],
        ending: 'compliance',
      },
      {
        scenario: 'onec-crm',
        choices: ['skip_tz', 'safe_risk', 'overengineered', 'honest_estimate', 'no_rollback'],
        ending: 'failed_release',
      },
      {
        scenario: 'telegram-bot',
        choices: ['skip_tz', 'safe_risk', 'overengineered', 'honest_estimate', 'no_review'],
        ending: 'bugs',
      },
      {
        scenario: 'voice-agent',
        choices: ['skip_tz', 'safe_risk', 'overengineered', 'honest_estimate', 'reviewed'],
        ending: 'scope_creep',
      },
    ];

    const reached = new Set<string>();
    for (const path of paths) {
      const state = play(path.scenario, path.choices);
      expect(isFinished(state)).toBe(true);
      const ending = getEnding(state);
      expect(ending?.id).toBe(path.ending);
      expect(ending?.title.length).toBeGreaterThan(0);
      expect(ending?.text).toMatch(/Переиграть/);
      if (ending) reached.add(ending.id);
    }
    expect(reached).toEqual(
      new Set(['security', 'compliance', 'failed_release', 'bugs', 'scope_creep', 'overengineered', 'on_time', 'mixed']),
    );

    const week = play('voice-agent', ['ask_tz', 'safe_risk', 'simple_arch', 'week_estimate', 'reviewed']);
    expect(week.meters.time).toBeGreaterThan(15);
    expect(week.meters.quality).toBeLessThan(70);

    const rushed = play('onec-crm', ['tz_absurd', 'risk_absurd', 'arch_absurd', 'week_estimate', 'reviewed']);
    expect(rushed.meters.time).toBeLessThanOrEqual(15);
    expect(rushed.flags).not.toContain('no_tz');
  });

  it('всегда отдаёт минимум три причины с фразой про этот прогон', () => {
    const states = [
      createGame('telegram-bot'),
      choose(createGame('onec-crm'), 'ask_tz'),
      play('telegram-bot', GOOD),
      play('telegram-bot', ['ask_tz', 'bad_risk', 'simple_arch', 'honest_estimate', 'reviewed']),
      play('voice-agent', ['ask_tz', 'bad_risk', 'simple_arch', 'honest_estimate', 'reviewed']),
      play('telegram-bot', ['ask_tz', 'safe_risk', 'simple_arch', 'honest_estimate', 'no_rollback']),
      play('voice-agent', ['ask_tz', 'safe_risk', 'overengineered', 'week_estimate', 'no_review']),
      atEnd([]),
    ];
    for (const state of states) {
      const reasons = getReasons(state);
      expect(reasons.length).toBeGreaterThanOrEqual(3);
      expect(reasons).toHaveLength(4);
      for (const reason of reasons) {
        expect(reason.title.length).toBeGreaterThan(0);
        expect(reason.text.length).toBeGreaterThan(0);
        expect(reason.runLine.startsWith('В вашем прогоне:')).toBe(true);
      }
    }

    const secret = getReasons(
      play('telegram-bot', ['ask_tz', 'bad_risk', 'simple_arch', 'honest_estimate', 'reviewed']),
    ).find((reason) => reason.id === 'reliability');
    expect(secret?.runLine).toBe(
      'В вашем прогоне: вы захардкодили ключ — у Михаила ключи живут только в env на сервере.',
    );

    const leak = getReasons(
      play('voice-agent', ['ask_tz', 'bad_risk', 'simple_arch', 'honest_estimate', 'reviewed']),
    ).find((reason) => reason.id === 'reliability');
    expect(leak?.runLine).toMatch(/ПДн/);
    expect(leak?.runLine).toMatch(/контуре РФ/);

    const good = getReasons(play('onec-crm', GOOD));
    expect(good.every((reason) => !reason.runLine.includes('захардкодили'))).toBe(true);
    expect(good.find((reason) => reason.id === 'ai')?.runLine).toMatch(/ревью/);
    expect(good.find((reason) => reason.id === 'architecture')?.runLine).toMatch(/простую схему/);

    const fresh = getReasons(createGame('telegram-bot'));
    fresh.pop();
    expect(getReasons(createGame('telegram-bot'))).toHaveLength(4);
  });
});
