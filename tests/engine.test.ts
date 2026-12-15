import { describe, expect, it } from 'vitest';
import worklogRaw from '../AI_WORKLOG.md?raw';
import { BUILD_ACTOR, BUILD_DURATION, BUILD_TESTS } from '../src/content/buildlog';
import { workflowSections } from '../src/content/workflow';
import { fillContacts } from '../src/content/contacts';
import { isCard } from '../src/api/validate';
import { scriptedCard } from '../src/game/match';
import { sourceMarker } from '../src/game/chrome';
import { finaleCopy, hasContactPlaceholder, hasDeliveryEstimate } from '../src/game/copy';
import { dealTurn } from '../src/game/deal';
import {
  chooseStart,
  complicationCount,
  continuePlay,
  createGame,
  openStarts,
  pickEscalation,
  revealBoss,
} from '../src/game/engine';
import { applyGraph, emptyGraph } from '../src/game/graph-model';
import { scenario } from '../src/game/scenario';

describe('сценарий', () => {
  it('загружает три старта, десять усложнений и четыре причины', () => {
    expect(scenario.starts).toHaveLength(3);
    expect(scenario.escalations).toHaveLength(10);
    expect(scenario.escalations.filter((card) => card.phase === 'early')).toHaveLength(1);
    expect(scenario.escalations.filter((card) => card.phase === 'mid')).toHaveLength(4);
    expect(scenario.escalations.filter((card) => card.phase === 'late')).toHaveLength(5);
    expect(scenario.base_graph.nodes.map((node) => node.id)).toEqual(['api', 'db']);
    expect(scenario.final.reasons).toHaveLength(4);
    expect(scenario.intro.start_button).toBe('Начать попытку');
  });

  it('кладёт текст старта в ответ без пересказа', () => {
    const voice = scenario.starts.find((item) => item.id === 'start_voice');
    const state = chooseStart(openStarts(createGame(1)), 'start_voice');
    expect(state.log[0]?.clientText).toBe(voice?.client_text);
    expect(state.log[0]?.answer.solution).toBe(voice?.answer.solution);
    expect(state.graph.nodes.some((node) => node.id === 'api')).toBe(true);
    expect(state.graph.nodes.some((node) => node.id === 'asterisk')).toBe(true);
    expect(state.graph.edges).toContainEqual({ from: 'asterisk', to: 'api' });
  });
});

describe('схема', () => {
  it('рисует ребро только когда оба узла уже есть', () => {
    const first = applyGraph(emptyGraph(), [{ id: 'a', label: 'Ядро', group: 'core' }], [{ from: 'a', to: 'b' }]);
    expect(first.graph.edges).toEqual([]);
    expect(first.graph.pending).toEqual([{ from: 'a', to: 'b' }]);
    const second = applyGraph(first.graph, [{ id: 'b', label: 'База', group: 'data' }], []);
    expect(second.graph.edges).toEqual([{ from: 'a', to: 'b' }]);
    expect(second.graph.pending).toEqual([]);
    const again = applyGraph(second.graph, [], [{ from: 'a', to: 'b' }]);
    expect(again.graph.edges).toHaveLength(1);
  });
});

describe('раздача и метр', () => {
  it('на раннем ходу показывает early и не перескакивает в late', () => {
    const first = dealTurn(scenario.escalations, new Set(), 0, 7, 3);
    const second = dealTurn(scenario.escalations, new Set(), 0, 7, 3);
    expect(first.offer).toHaveLength(3);
    expect(first.offer.some((card) => card.phase === 'early')).toBe(true);
    expect(first.offer.some((card) => card.phase === 'late')).toBe(false);
    expect(first.offer.map((card) => card.phase)).toEqual(['early', 'mid', 'mid']);
    expect(second.offer.map((card) => card.id)).toEqual(first.offer.map((card) => card.id));
    const late = dealTurn(scenario.escalations, new Set(), 6, 7, 3);
    expect(late.offer.every((card) => card.phase === 'late')).toBe(true);
  });

  it('доводит метр до 100 на боссе и не раньше', () => {
    let state = continuePlay(chooseStart(openStarts(createGame(4)), 'start_crm1c'));
    while (complicationCount(state) < 7 && state.mode === 'choose') {
      const id = state.offerIds[0];
      expect(id).toBeTruthy();
      state = pickEscalation(state, id ?? '');
      expect(state.meter).toBeLessThan(100);
      state = continuePlay(state);
    }
    expect(state.mode).toBe('boss');
    expect(state.meter).toBe(100);
    state = revealBoss(state);
    expect(state.projectAlive).toBe(true);
    expect(state.meter).toBe(100);
    state = continuePlay(state);
    const copy = finaleCopy(state);
    expect(copy.title).toContain('7');
    expect(copy.subtitle).toContain('100');
    expect(copy.scope.length).toBeGreaterThan(0);
    expect(hasContactPlaceholder(copy.outro)).toBe(false);
    expect(copy.outro).toContain('@thetheserthuserwar');
    expect(copy.outro).toContain('mishamal2013@gmail.com');
    expect(copy.outro).toContain('/portfolio.pdf');
    expect(copy.outro).not.toContain('GitHub');
    expect(hasDeliveryEstimate(`${copy.title}\n${copy.subtitle}\n${copy.outro}\n${copy.hireLabel}`)).toBe(false);
  });
});

describe('свободный ввод и сборка', () => {
  it('проверяет карточку из трёх частей и не принимает оценку', () => {
    const card = scriptedCard('Хочу, чтобы чайник на кухне кивал в такт музыке');
    expect(isCard(card)).toBe(true);
    expect(card.proof.type).toBe('plan');
    expect(card.proof.text).toContain('Не делал, но решение такое');
    expect(card).not.toHaveProperty('estimate');
    const matched = scriptedCard('Бухгалтерия говорит не трогайте, в 1С нет API');
    expect(matched.matched_id).toBe('esc_no_1c_api');
    expect(isCard(matched)).toBe(true);
    expect(sourceMarker('llm', 'meta/muse-ember-1.1:free', false)).toContain('Живая модель');
    expect(sourceMarker('fallback', null, false)).toContain('Заготовка сценария');
    expect(sourceMarker('fallback', null, true)).not.toBe(sourceMarker('llm', 'meta/muse-ember-1.1:free', false));
    const broken = { ...card, estimate: { days: 3 } };
    expect(isCard(broken)).toBe(false);
    const plan = { ...card, proof: { type: 'plan', project: null, text: 'Просто план без честной пометки' } };
    expect(isCard(plan)).toBe(false);
  });

  it('подставляет живые контакты и токены сборки', () => {
    expect(fillContacts('пишите: {{CONTACTS}}')).not.toContain('{{CONTACTS}}');
    expect(BUILD_ACTOR).toBe('Cursor agent, grok-4.7-high');
    expect(BUILD_DURATION).not.toContain('__BUILD');
    expect(BUILD_TESTS).not.toContain('__BUILD');
    const body = workflowSections.map((section) => `${section.title}\n${section.body}`).join('\n');
    expect(body).toContain(BUILD_DURATION);
    expect(body).toContain(BUILD_TESTS);
    expect(body).toContain('grok-4.7-high');
    expect(body).not.toContain('{{CONTACTS}}');
    expect(body).not.toMatch(/\[[^\]\n]{6,}\]/);
    expect(hasDeliveryEstimate(body)).toBe(false);
    const log = worklogRaw.replaceAll('__BUILD_DURATION__', '').replaceAll('__BUILD_TESTS__', '');
    expect(log).not.toContain('__BUILD');
    expect(log).toContain('Невозможный заказчик');
  });
});
