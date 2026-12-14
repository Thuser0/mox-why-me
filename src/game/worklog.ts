import worklogRaw from '../../AI_WORKLOG.md?raw';
import { statFallbacks } from '../content/stats';

const MODEL_RE = /grok-4\.7-(?:high|medium|low|xhigh)|composer-2\.5/gi;

export interface ParsedWorklog {
  stages: number | null;
  minutes: number | null;
  tests: number | null;
  models: string[];
}

export interface WorklogStats {
  stages: number;
  minutes: number;
  tests: number;
  models: string[];
  origin: {
    stages: 'worklog' | 'fallback';
    minutes: 'worklog' | 'fallback';
    tests: 'worklog' | 'fallback';
    models: 'worklog' | 'fallback';
  };
}

function stageSection(markdown: string): string {
  const parts = markdown.split(/## Этапы и время/);
  if (parts.length < 2) return '';
  return parts[1]?.split(/\n## /)[0] ?? '';
}

function parseDuration(cell: string): number | null {
  const range = cell.match(/(\d+(?:[.,]\d+)?)\s*[–—-]\s*(\d+(?:[.,]\d+)?)/);
  if (range?.[1] && range[2]) {
    const left = Number(range[1].replace(',', '.'));
    const right = Number(range[2].replace(',', '.'));
    if (Number.isFinite(left) && Number.isFinite(right)) return (left + right) / 2;
  }
  const one = cell.match(/(\d+(?:[.,]\d+)?)/);
  if (!one?.[1]) return null;
  const value = Number(one[1].replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

export function parseWorklog(markdown: string): ParsedWorklog {
  const rows: string[][] = [];
  for (const line of stageSection(markdown).split('\n')) {
    if (!/^\|\s*\d+\s*\|/.test(line)) continue;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length >= 2) rows.push(cells);
  }
  let minutes: number | null = null;
  if (rows.length > 0) {
    let sum = 0;
    let found = false;
    for (const cells of rows) {
      const duration = parseDuration(cells[cells.length - 1] ?? '');
      if (duration === null) continue;
      sum += duration;
      found = true;
    }
    minutes = found ? Math.round(sum * 10) / 10 : null;
  }
  const models: string[] = [];
  const seen = new Set<string>();
  for (const match of markdown.matchAll(MODEL_RE)) {
    const name = match[0].toLowerCase();
    if (seen.has(name)) continue;
    seen.add(name);
    models.push(name);
  }
  const passed = markdown.match(/(\d+)\s+passed/i);
  const tests = passed?.[1] ? Number(passed[1]) : null;
  return {
    stages: rows.length > 0 ? rows.length : null,
    minutes,
    tests: tests !== null && Number.isFinite(tests) ? tests : null,
    models,
  };
}

export function resolveStats(
  parsed: ParsedWorklog,
  fallback: { stages: number; minutes: number; tests: number; models: readonly string[] } = statFallbacks,
): WorklogStats {
  return {
    stages: parsed.stages ?? fallback.stages,
    minutes: parsed.minutes ?? fallback.minutes,
    tests: parsed.tests ?? fallback.tests,
    models: parsed.models.length > 0 ? parsed.models : [...fallback.models],
    origin: {
      stages: parsed.stages === null ? 'fallback' : 'worklog',
      minutes: parsed.minutes === null ? 'fallback' : 'worklog',
      tests: parsed.tests === null ? 'fallback' : 'worklog',
      models: parsed.models.length === 0 ? 'fallback' : 'worklog',
    },
  };
}

export function loadWorklogStats(): WorklogStats {
  return resolveStats(parseWorklog(worklogRaw));
}
