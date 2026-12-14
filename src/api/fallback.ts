import { scriptedCard } from '../game/match';
import type { DecomposeCard } from './types';

export function scriptedScenario(request: string): DecomposeCard {
  return scriptedCard(request);
}
