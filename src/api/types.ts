import type { ArchEdge, ArchNode, Proof } from '../game/types';

export interface DecomposeCard {
  source: 'llm' | 'fallback';
  model: string | null;
  client_reaction: string;
  solution: string;
  proof: Proof;
  risks: string;
  nodes_add: ArchNode[];
  edges_add: ArchEdge[];
  impossibility_delta: number;
  matched_id: string | null;
  badge: string | null;
}

export interface DecomposeCall {
  data: DecomposeCard;
  offline: boolean;
  limited: boolean;
}
