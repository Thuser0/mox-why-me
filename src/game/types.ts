export const NODE_TYPES = ['source', 'integration', 'queue', 'storage', 'llm', 'target', 'ui'] as const;

export type NodeType = (typeof NODE_TYPES)[number];

export interface ArchNode {
  id: string;
  label: string;
  type: NodeType;
}

export interface ArchEdge {
  from: string;
  to: string;
  label?: string;
}

export interface Risk {
  title: string;
  mitigation: string;
  node: string | null;
}

export interface Estimate {
  agent: string;
  misha: string;
  waits: string;
  real_date: string;
  agent_h: number;
  misha_h: number;
  waits_h: number;
  total_h: number;
}

export interface AfterChange {
  add_nodes: ArchNode[];
  remove_node_ids: string[];
  add_edges: ArchEdge[];
  remove_edges: Array<{ from: string; to: string }>;
  estimate: Estimate;
  client_reply: string;
}

export interface ScenarioBody {
  summary: string;
  nodes: ArchNode[];
  edges: ArchEdge[];
  risks: Risk[];
  questions: string[];
  estimate: Estimate;
  change_request: string;
  after_change: AfterChange;
}

export interface Scenario extends ScenarioBody {
  source: 'llm' | 'fallback';
  model: string | null;
}

export interface RawPreset extends ScenarioBody {
  id: string;
  client: string;
  emoji: string;
  urgency: string;
  request: string;
}

export interface RawFile {
  presets: RawPreset[];
  generic: ScenarioBody;
}

export interface Preset {
  id: string;
  client: string;
  emoji: string;
  urgency: string;
  request: string;
}

export type Phase = 'intro' | 'attack' | 'build' | 'boss' | 'finale';

export interface ClientCard {
  name: string;
  emoji: string;
  urgency: string;
}
