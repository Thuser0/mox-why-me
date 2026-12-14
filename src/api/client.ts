import { fallbackDecompose } from './fallback';
import type { DecomposeCall, DecomposeResult } from './types';

const TIMEOUT_MS = 25_000;

function isEstimate(value: unknown): value is DecomposeResult['estimate'] {
  if (!value || typeof value !== 'object') return false;
  const estimate = value as Record<string, unknown>;
  return (
    typeof estimate.agent === 'string' &&
    typeof estimate.human === 'string' &&
    typeof estimate.waits === 'string' &&
    typeof estimate.total === 'string'
  );
}

function isDecomposeResult(value: unknown): value is DecomposeResult {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, unknown>;
  return (
    (data.source === 'llm' || data.source === 'fallback') &&
    Array.isArray(data.questions) &&
    data.questions.every((item) => typeof item === 'string') &&
    Array.isArray(data.risks) &&
    data.risks.every((item) => typeof item === 'string') &&
    typeof data.architecture === 'string' &&
    isEstimate(data.estimate) &&
    (data.model === undefined || typeof data.model === 'string')
  );
}

function linkAbort(external: AbortSignal | undefined, controller: AbortController): () => void {
  if (!external) return () => undefined;
  if (external.aborted) {
    controller.abort();
    return () => undefined;
  }
  const onAbort = () => controller.abort();
  external.addEventListener('abort', onAbort, { once: true });
  return () => external.removeEventListener('abort', onAbort);
}

export async function decomposeTask(task: string, external?: AbortSignal): Promise<DecomposeCall> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const unlink = linkAbort(external, controller);
  try {
    const response = await fetch('/api/decompose', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ task }),
      signal: controller.signal,
    });
    if (response.status === 429) {
      return {
        ok: false,
        message: 'Слишком много запросов, попробуйте через минуту',
        data: fallbackDecompose(task),
      };
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload: unknown = await response.json();
    if (!isDecomposeResult(payload)) throw new Error('Bad payload');
    return { ok: true, data: payload };
  } catch {
    return { ok: false, data: fallbackDecompose(task) };
  } finally {
    clearTimeout(timer);
    unlink();
  }
}
