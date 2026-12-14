import { afterEach, describe, expect, it, vi } from 'vitest';
import { decomposeTask } from '../src/api/client';
import { fallbackDecompose } from '../src/api/fallback';

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

describe('клиент decompose', () => {
  it('на 429 показывает лимит и локальный шаблон', async () => {
    const task = 'нужен телеграм-бот';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(429, { error: 'limit', fallback: { source: 'fallback' } })),
    );
    const call = await decomposeTask(task);
    expect(call.ok).toBe(false);
    expect(call.message).toBe('Слишком много запросов, попробуйте через минуту');
    expect(call.data).toEqual(fallbackDecompose(task));
  });

  it('принимает ответ llm', async () => {
    const data = { ...fallbackDecompose('бот для оплаты'), source: 'llm' as const, model: 'openrouter/free' };
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, data)));
    const call = await decomposeTask('бот для оплаты');
    expect(call).toEqual({ ok: true, data });
  });
});
