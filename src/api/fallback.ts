import raw from '../../api/_lib/scenarios.json';
import { clipText, maskPersonal } from '../game/mask';
import type { Preset, RawFile, RawPreset, Scenario, ScenarioBody } from '../game/types';

const data = raw as RawFile;
const PLACEHOLDER = /(\{\{request_short\}\})/g;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function subst(text: string, short: string): string {
  return text
    .split(PLACEHOLDER)
    .map((part) => (part === '{{request_short}}' ? short : part))
    .join('');
}

function fill(value: unknown, short: string): unknown {
  if (typeof value === 'string') return subst(value, short);
  if (Array.isArray(value)) return value.map((item) => fill(item, short));
  if (value && typeof value === 'object') {
    const next: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) next[key] = fill(item, short);
    return next;
  }
  return value;
}

function bodyOf(preset: RawPreset): ScenarioBody {
  return {
    summary: preset.summary,
    nodes: preset.nodes,
    edges: preset.edges,
    risks: preset.risks,
    questions: preset.questions,
    estimate: preset.estimate,
    change_request: preset.change_request,
    after_change: preset.after_change,
  };
}

function withSource(body: ScenarioBody): Scenario {
  return { source: 'fallback', model: null, ...clone(body) };
}

export function listPresets(): Preset[] {
  return data.presets.map((preset) => ({
    id: preset.id,
    client: preset.client,
    emoji: preset.emoji,
    urgency: preset.urgency,
    request: preset.request,
  }));
}

export function presetById(id: string | null | undefined): RawPreset | null {
  if (!id) return null;
  return data.presets.find((preset) => preset.id === id) ?? null;
}

export function scriptedScenario(request: string, presetId?: string | null): Scenario {
  const preset = presetById(presetId);
  if (preset) return withSource(bodyOf(preset));
  const text = request.replace(/\s+/g, ' ').trim() || 'задача клиента';
  const short = clipText(maskPersonal(text), 80);
  return withSource(fill(clone(data.generic), short) as ScenarioBody);
}
