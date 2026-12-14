export interface DecomposeEstimate {
  agent: string;
  human: string;
  waits: string;
  total: string;
}

export interface DecomposeResult {
  source: 'llm' | 'fallback';
  model?: string;
  questions: string[];
  risks: string[];
  architecture: string;
  estimate: DecomposeEstimate;
}

export interface DecomposeCall {
  ok: boolean;
  data: DecomposeResult;
  message?: string;
}
