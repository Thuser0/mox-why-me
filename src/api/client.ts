import type { DecomposeCall } from './types';
import { scriptedScenario } from './fallback';
import { isScenario } from './validate';

const TIMEOUT_MS = 40_000;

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

export async function decomposeRequest(
  request: string,
  presetId?: string | null,
  external?: AbortSignal,
): Promise<DecomposeCall> {
  const local = () => scriptedScenario(request, presetId);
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
      body: JSON.stringify(presetId ? { request, preset_id: presetId } : { request }),
      signal: controller.signal,
    });
    if (response.status === 429) {
      let fallback: unknown = null;
      try {
        const payload: unknown = await response.json();
        if (payload && typeof payload === 'object' && 'fallback' in payload) {
          fallback = (payload as { fallback?: unknown }).fallback;
        }
      } catch {
        fallback = null;
      }
      return {
        data: isScenario(fallback) ? fallback : local(),
        offline: false,
        limited: true,
      };
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload: unknown = await response.json();
    if (!isScenario(payload)) return { data: local(), offline: false, limited: false };
    return { data: payload, offline: false, limited: false };
  } catch {
    return { data: local(), offline: true, limited: false };
  } finally {
    clearTimeout(timer);
    unlink();
  }
}

export function sourceChip(source: 'llm' | 'fallback', model: string | null, offline: boolean): string {
  if (offline) return 'оффлайн-сценарий';
  if (source === 'llm' && model) return model;
  return 'сценарий';
}
