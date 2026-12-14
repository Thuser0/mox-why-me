export const GROUPS = ['core', 'data', 'channel', 'integration', 'ai', 'ops'] as const;

export type NodeGroup = (typeof GROUPS)[number];

export interface ArchNode {
  id: string;
  label: string;
  group: NodeGroup;
}

export interface ArchEdge {
  from: string;
  to: string;
}

export interface Proof {
  type: 'real' | 'plan';
  project: string | null;
  text: string;
}

export interface Answer {
  solution: string;
  proof: Proof;
  risks: string;
}

export type PhaseName = 'early' | 'mid' | 'late';

export interface MeterBand {
  from: number;
  to: number;
  label: string;
}

export interface ProjectFact {
  id: string;
  title: string;
  nda: boolean;
  facts: string;
}

export interface StartCard {
  id: string;
  title: string;
  client_text: string;
  answer: Answer;
  nodes_add: ArchNode[];
  edges_add: ArchEdge[];
  tz_goal: string;
}

export interface EscalationCard {
  id: string;
  phase: PhaseName;
  title: string;
  client_text: string;
  client_reaction: string;
  keywords: string[];
  answer: Answer;
  nodes_add: ArchNode[];
  edges_add: ArchEdge[];
  impossibility_delta: number;
  tz_item: string;
}

export interface BossCard {
  id: string;
  title: string;
  client_text: string;
  impossibility_set: number;
  answer: Answer;
  diagram_effect: {
    keep_groups: NodeGroup[];
    replace_groups: NodeGroup[];
    text_keep: string;
    text_replace: string;
  };
  client_reaction: string;
  tz_item: string;
}

export interface ReasonCard {
  id: string;
  title: string;
  text: string;
  evidence: string[];
}

export interface EggEffect {
  nodes_add?: ArchNode[];
  edges_add?: ArchEdge[];
  impossibility_delta?: number;
  badge?: string;
}

export interface EasterEgg {
  id: string;
  trigger: { type: string; values?: string[]; target?: string };
  title: string;
  response: string;
  effect?: EggEffect;
}

export interface ScenarioFile {
  intro: {
    title: string;
    tagline: string;
    how_to: string[];
    card_labels: {
      solution: string;
      proof_real: string;
      proof_plan: string;
      risks: string;
    };
    nda_note: string;
    start_button: string;
    turns: { count: number; choices_per_turn: number; free_text: boolean };
  };
  base_graph: { nodes: ArchNode[]; edges: ArchEdge[] };
  meter_labels: MeterBand[];
  projects: ProjectFact[];
  starts: StartCard[];
  escalations: EscalationCard[];
  boss: BossCard;
  final: {
    title_template: string;
    subtitle_template: string;
    reasons: ReasonCard[];
    tz: {
      title_template: string;
      sections: Array<{ id: string; title: string; source: string }>;
    };
    cta: { label: string; contacts: string; note: string };
  };
  outro: { headline: string; text: string; secondary: string };
  free_text: {
    fallback: {
      client_reaction: string;
      answer: Answer;
      impossibility_delta: number;
      nodes_add: ArchNode[];
      edges_add: ArchEdge[];
    };
    llm_guardrails: {
      allowed_projects: string[];
      must: string[];
      must_not: string[];
    };
  };
  easter_eggs: EasterEgg[];
  ai_workflow: {
    tab_title: string;
    sections: Array<{ id: string; title: string; body: string }>;
  };
}
