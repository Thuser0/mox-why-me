import { describe, expect, it, vi, afterEach } from 'vitest';
import { decomposeRequest } from '../src/api/client';
import { scriptedScenario } from '../src/api/fallback';
import { isCard } from '../src/api/validate';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('клиент /api/decompose', () => {
  it('принимает карточку живой модели', async () => {
    const sample = scriptedScenario('Хочу, чтобы чайник на кухне кивал в такт музыке');
    const live = { ...sample, source: 'llm', model: 'meta/muse-ember-1.1:free', matched_id: null, badge: null };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(live), { status: 200, headers: { 'Content-Type': 'application/json' } })),
    );
    const call = await decomposeRequest('Хочу, чтобы чайник на кухне кивал в такт музыке');
    expect(call.offline).toBe(false);
    expect(call.data.source).toBe('llm');
    expect(call.data.model).toBe('meta/muse-ember-1.1:free');
    expect(isCard(call.data)).toBe(true);
  });

  it('подменяет битый ответ заготовкой', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"source":"llm","estimate":{"days":2}}', { status: 200 })));
    const call = await decomposeRequest('Хочу, чтобы чайник на кухне кивал в такт музыке');
    expect(call.offline).toBe(false);
    expect(call.data.source).toBe('fallback');
    expect(isCard(call.data)).toBe(true);
    expect(call.data).not.toHaveProperty('estimate');
  });

  it('при обрыве сети остаётся на заготовке', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    const call = await decomposeRequest('Хочу, чтобы чайник на кухне кивал в такт музыке');
    expect(call.offline).toBe(true);
    expect(call.data.source).toBe('fallback');
    expect(isCard(call.data)).toBe(true);
  });
});
