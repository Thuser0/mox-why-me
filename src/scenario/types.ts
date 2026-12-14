export interface Meters {
  budget: number;
  time: number;
  risk: number;
  quality: number;
}

export interface Choice {
  id: string;
  label: string;
  reply: string;
  effects: Partial<Meters>;
  flags?: string[];
}

export interface Stage {
  id: string;
  title: string;
  techleadLine: string;
  choices: Choice[];
}

export interface Scenario {
  id: string;
  clientRequest: string;
  emoji: string;
  stages: Stage[];
}

export type EndingCondition =
  | { kind: 'flag'; flag: string }
  | { kind: 'meterAtMost'; meter: keyof Meters; value: number }
  | { kind: 'any'; checks: EndingCondition[] }
  | { kind: 'good' }
  | { kind: 'mixed' };

export interface Ending {
  id: string;
  title: string;
  text: string;
  condition: EndingCondition;
}

export interface HistoryEntry {
  stageId: string;
  choiceId: string;
  reply: string;
}

export interface GameState {
  scenarioId: string;
  stageIndex: number;
  meters: Meters;
  flags: string[];
  history: HistoryEntry[];
  lastReply: string | null;
  seed: number;
  /** Per stage: choice ids in display order for this playthrough. */
  choiceOrder: string[][];
}

export interface Reason {
  id: string;
  title: string;
  text: string;
  runLine: string;
}
