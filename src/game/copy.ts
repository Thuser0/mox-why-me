import { contactLine, fillContacts } from '../content/contacts';
import { complicationCount, type GameState, type LogEntry } from './engine';
import { scenario } from './scenario';

export function firstSentence(text: string): string {
  const match = text.match(/^[\s\S]*?[.!?…](?=\s|$)/);
  return (match?.[0] ?? text).trim();
}

function fillTemplate(template: string, vars: Record<string, number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}

export interface FinaleCopy {
  title: string;
  subtitle: string;
  goal: string;
  startTitle: string;
  scope: string[];
  risks: string[];
  nodeCount: number;
  outroHeadline: string;
  outro: string;
  outroSecondary: string;
  hireLabel: string;
  contactLine: string;
  tzTitle: string;
  sectionTitles: Record<string, string>;
}

export function finaleCopy(state: GameState): FinaleCopy {
  const start = scenario.starts.find((item) => item.id === state.startId) ?? scenario.starts[0];
  const turns = state.log.filter((entry) => entry.kind === 'escalation' || entry.kind === 'free');
  const n = complicationCount(state);
  const real = turns.filter((entry) => entry.answer.proof.type === 'real').length;
  const plan = turns.filter((entry) => entry.answer.proof.type === 'plan').length;
  const nodes = state.graph.nodes.length;
  const vars = { n, nodes, real, plan };
  const scope = scopeLines(state.log);
  const risks = state.log
    .filter((entry) => entry.kind !== 'start')
    .map((entry) => firstSentence(entry.answer.risks))
    .filter((line) => line.length > 0);
  return {
    title: fillTemplate(scenario.final.title_template, vars),
    subtitle: fillTemplate(scenario.final.subtitle_template, vars),
    goal: start?.tz_goal ?? '',
    startTitle: start?.title ?? '',
    scope,
    risks,
    nodeCount: nodes,
    outroHeadline: scenario.outro.headline,
    outro: fillContacts(scenario.outro.text),
    outroSecondary: scenario.outro.secondary,
    hireLabel: scenario.final.cta.label,
    contactLine: contactLine(),
    tzTitle: scenario.final.tz.title_template.replaceAll('{start_title}', start?.title ?? ''),
    sectionTitles: Object.fromEntries(scenario.final.tz.sections.map((section) => [section.id, section.title])),
  };
}

function scopeLines(log: readonly LogEntry[]): string[] {
  const lines: string[] = [];
  for (const entry of log) {
    if (entry.kind === 'escalation' || entry.kind === 'boss') {
      if (entry.tzItem) lines.push(entry.tzItem);
      continue;
    }
    if (entry.kind === 'free') lines.push(firstSentence(entry.answer.solution));
  }
  return lines;
}

const ESTIMATE_MARK = /реальный срок|часов агента|agent_h|misha_h|waits_h|total_h|real_date|оценк[аеи] в днях/i;

export function hasDeliveryEstimate(text: string): boolean {
  return ESTIMATE_MARK.test(text);
}

export function hasContactPlaceholder(text: string): boolean {
  return text.includes('{{CONTACTS}}');
}
