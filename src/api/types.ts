import type { Scenario } from '../game/types';

export type {
  AfterChange,
  ArchEdge,
  ArchNode,
  Estimate,
  Risk,
  Scenario,
  ScenarioBody,
} from '../game/types';

export interface DecomposeCall {
  data: Scenario;
  offline: boolean;
  limited: boolean;
}
