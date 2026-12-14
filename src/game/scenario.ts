import raw from '../../data/scenario.json';
import type { ScenarioFile } from './types';

export const scenario = raw as unknown as ScenarioFile;

export const PLAN_PHRASE = 'Не делал, но решение такое';

export const TURN_COUNT = scenario.intro.turns.count;

export const CHOICES_PER_TURN = scenario.intro.turns.choices_per_turn;
