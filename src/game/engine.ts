import { applyGraph, emptyGraph, type GraphModel } from './graph-model';
import { dealTurn } from './deal';
import { bumpMeter } from './meter';
import { CHOICES_PER_TURN, scenario, TURN_COUNT } from './scenario';
import type { Answer, ArchNode } from './types';
import type { DecomposeCard } from '../api/types';

export type LogKind = 'start' | 'escalation' | 'free' | 'boss';
export type AnswerSource = 'script' | 'llm' | 'fallback';
export type PlayMode = 'choose' | 'reveal' | 'boss' | 'boss-reveal';
export type Screen = 'intro' | 'starts' | 'play' | 'final';

export interface LogEntry {
  kind: LogKind;
  id: string;
  title: string;
  clientText: string;
  reaction: string | null;
  answer: Answer;
  source: AnswerSource;
  model: string | null;
  offline: boolean;
  badge: string | null;
  tzItem: string | null;
}

export interface GameState {
  screen: Screen;
  rngState: number;
  startId: string | null;
  turn: number;
  mode: PlayMode;
  offerIds: string[];
  playedIds: string[];
  log: LogEntry[];
  graph: GraphModel;
  meter: number;
  projectAlive: boolean;
  freshIds: string[];
  note: string | null;
}

function baseState(seed: number): GameState {
  return {
    screen: 'intro',
    rngState: seed >>> 0,
    startId: null,
    turn: 0,
    mode: 'choose',
    offerIds: [],
    playedIds: [],
    log: [],
    graph: emptyGraph(),
    meter: 0,
    projectAlive: false,
    freshIds: [],
    note: null,
  };
}

export function createGame(seed = 1): GameState {
  return baseState(seed);
}

export function openStarts(state: GameState): GameState {
  if (state.screen !== 'intro') return state;
  return { ...state, screen: 'starts' };
}

function withPatch(state: GameState, nodes: readonly ArchNode[], edges: GameState['graph']['edges']): Pick<GameState, 'graph' | 'freshIds'> {
  const patch = applyGraph(state.graph, nodes, edges, state.log.length);
  return { graph: patch.graph, freshIds: patch.addedIds };
}

export function complicationCount(state: GameState): number {
  return state.log.filter((entry) => entry.kind === 'escalation' || entry.kind === 'free').length;
}

function dealInto(state: GameState): GameState {
  const dealt = dealTurn(scenario.escalations, new Set(state.playedIds), state.turn, state.rngState, CHOICES_PER_TURN);
  return {
    ...state,
    screen: 'play',
    mode: 'choose',
    rngState: dealt.state,
    offerIds: dealt.offer.map((card) => card.id),
    note: null,
  };
}

export function chooseStart(state: GameState, startId: string): GameState {
  if (state.screen !== 'starts') return state;
  const start = scenario.starts.find((item) => item.id === startId);
  if (!start) return state;
  const opened = applyGraph(emptyGraph(), scenario.base_graph.nodes, scenario.base_graph.edges, 0);
  const patched = applyGraph(opened.graph, start.nodes_add, start.edges_add, 0);
  return {
    ...state,
    screen: 'play',
    mode: 'reveal',
    startId: start.id,
    turn: 0,
    offerIds: [],
    playedIds: [],
    meter: 0,
    projectAlive: false,
    note: null,
    graph: patched.graph,
    freshIds: patched.graph.nodes.map((node) => node.id),
    log: [
      {
        kind: 'start',
        id: start.id,
        title: start.title,
        clientText: start.client_text,
        reaction: null,
        answer: start.answer,
        source: 'script',
        model: null,
        offline: false,
        badge: null,
        tzItem: null,
      },
    ],
  };
}

export function continuePlay(state: GameState): GameState {
  if (state.screen !== 'play') return state;
  if (state.mode === 'reveal') {
    if (complicationCount(state) >= TURN_COUNT) {
      return {
        ...state,
        mode: 'boss',
        offerIds: [],
        note: null,
        meter: scenario.boss.impossibility_set,
      };
    }
    return dealInto(state);
  }
  if (state.mode === 'boss-reveal') return { ...state, screen: 'final' };
  return state;
}

export function pickEscalation(state: GameState, id: string): GameState {
  if (state.screen !== 'play' || state.mode !== 'choose') return state;
  if (!state.offerIds.includes(id) || state.playedIds.includes(id)) return state;
  const card = scenario.escalations.find((item) => item.id === id);
  if (!card) return state;
  const patch = withPatch(state, card.nodes_add, card.edges_add);
  return {
    ...state,
    ...patch,
    mode: 'reveal',
    turn: state.turn + 1,
    playedIds: [...state.playedIds, card.id],
    meter: bumpMeter(state.meter, card.impossibility_delta),
    note: null,
    log: [
      ...state.log,
      {
        kind: 'escalation',
        id: card.id,
        title: card.title,
        clientText: card.client_text,
        reaction: card.client_reaction,
        answer: card.answer,
        source: 'script',
        model: null,
        offline: false,
        badge: null,
        tzItem: card.tz_item,
      },
    ],
  };
}

export function applyFree(
  state: GameState,
  card: DecomposeCard,
  clientText: string,
  offline: boolean,
  note: string | null,
): GameState {
  if (state.screen !== 'play' || state.mode !== 'choose') return state;
  const patch = withPatch(state, card.nodes_add, card.edges_add);
  const played = new Set(state.playedIds);
  if (card.matched_id) played.add(card.matched_id);
  return {
    ...state,
    ...patch,
    mode: 'reveal',
    turn: state.turn + 1,
    playedIds: [...played],
    meter: bumpMeter(state.meter, card.impossibility_delta),
    note,
    log: [
      ...state.log,
      {
        kind: 'free',
        id: card.matched_id ?? `free-${state.turn}`,
        title: scenario.escalations.find((item) => item.id === card.matched_id)?.title ?? card.client_reaction,
        clientText,
        reaction: card.client_reaction,
        answer: { solution: card.solution, proof: card.proof, risks: card.risks },
        source: card.source === 'llm' ? 'llm' : 'fallback',
        model: card.model,
        offline,
        badge: card.badge,
        tzItem: null,
      },
    ],
  };
}

export function revealBoss(state: GameState): GameState {
  if (state.screen !== 'play' || state.mode !== 'boss') return state;
  const boss = scenario.boss;
  return {
    ...state,
    mode: 'boss-reveal',
    meter: boss.impossibility_set,
    projectAlive: true,
    freshIds: [],
    note: null,
    log: [
      ...state.log,
      {
        kind: 'boss',
        id: boss.id,
        title: boss.title,
        clientText: boss.client_text,
        reaction: boss.client_reaction,
        answer: boss.answer,
        source: 'script',
        model: null,
        offline: false,
        badge: null,
        tzItem: boss.tz_item,
      },
    ],
  };
}

export function replayGame(seed: number): GameState {
  return createGame(seed);
}
