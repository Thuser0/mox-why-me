import { afterEach, describe, expect, it, vi } from 'vitest';
import { decomposeRequest } from '../src/api/client';
import { scriptedScenario } from '../src/api/fallback';
import { isScenario } from '../src/api/validate';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

describe('клиент decompose', () => {
  it('при обрыве сети берёт оффлайн-сценарий', async () => {
    const request = 'Собрать акты сверки для склада';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network');
      }),
    );
    const call = await decomposeRequest(request, 'parser');
    expect(call.offline).toBe(true);
    expect(call.limited).toBe(false);
    expect(call.data).toEqual(scriptedScenario(request, 'parser'));
    expect(isScenario(call.data)).toBe(true);
  });

  it('на 429 показывает лимит и сценарий', async () => {
    const request = 'Свяжите 1С с CRM. Нужно было вчера.';
    const server = scriptedScenario(request, 'onec-crm');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(429, { error: 'limit', fallback: server })),
    );
    const call = await decomposeRequest(request, 'onec-crm');
    expect(call.offline).toBe(false);
    expect(call.limited).toBe(true);
    expect(call.data).toEqual(server);
  });

  it('принимает ответ модели и шлёт request с preset_id', async () => {
    const data = { ...scriptedScenario('бот', 'sber-bot'), source: 'llm' as const, model: 'meta/muse-ember-1.1:free' };
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      void init;
      return jsonResponse(200, data);
    });
    vi.stubGlobal('fetch', fetchMock);
    const call = await decomposeRequest('Бот, но чтобы как у Сбера', 'sber-bot');
    expect(call).toEqual({ data, offline: false, limited: false });
    const sent = fetchMock.mock.calls[0]?.[1];
    const body = JSON.parse(String(sent?.body));
    expect(body).toEqual({ request: 'Бот, но чтобы как у Сбера', preset_id: 'sber-bot' });
  });

  it('по таймауту 40 секунд переходит на оффлайн-сценарий', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    );
    const pending = decomposeRequest('Собрать акты сверки');
    await vi.advanceTimersByTimeAsync(40_000);
    const call = await pending;
    expect(call.offline).toBe(true);
    expect(call.data.summary).toContain('акты сверки');
    expect(call.data.summary).toContain('Минимальный контур');
  });
});
