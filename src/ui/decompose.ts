import type { DecomposeCall } from '../api/types';
import { decomposeTask } from '../api/client';
import { el, focusHeading } from './dom';

let inflight: AbortController | null = null;

export function abortDecompose(): void {
  inflight?.abort();
  inflight = null;
}

const ESTIMATE_LABELS: { key: 'agent' | 'human' | 'waits' | 'total'; label: string }[] = [
  { key: 'agent', label: 'Время агента' },
  { key: 'human', label: 'Моё время' },
  { key: 'waits', label: 'Ожидание ответов клиента' },
  { key: 'total', label: 'Реальный срок' },
];

function cardOfList(title: string, items: string[]): HTMLElement {
  const card = el('section', { className: 'card' });
  card.append(el('h2', { text: title }));
  if (items.length === 0) {
    card.append(el('p', { className: 'muted', text: 'Список пуст.' }));
    return card;
  }
  const list = el('ul', { className: 'clean' });
  for (const item of items) list.append(el('li', { text: item }));
  card.append(list);
  return card;
}

function renderCall(container: HTMLElement, call: DecomposeCall): void {
  container.replaceChildren();
  if (!call.ok) {
    container.append(
      el('p', {
        className: 'error',
        text: call.message ?? 'Не удалось получить ответ сервера. Ждали не дольше 25 секунд.',
      }),
    );
  }
  if (call.data.source === 'fallback') {
    container.append(el('p', { className: 'badge', text: 'демо-режим: ответ по шаблону' }));
  }
  if (call.data.model) {
    container.append(el('p', { className: 'muted', text: `Модель: ${call.data.model}` }));
  }
  container.append(cardOfList('Вопросы', call.data.questions));
  container.append(cardOfList('Риски', call.data.risks));
  const architecture = el('section', { className: 'card' });
  architecture.append(el('h2', { text: 'Архитектура' }), el('p', { text: call.data.architecture }));
  container.append(architecture);
  const estimate = el('section', { className: 'card' });
  estimate.append(el('h2', { text: 'Оценка' }));
  const grid = el('dl', { className: 'estimate' });
  for (const item of ESTIMATE_LABELS) {
    const wrap = el('div');
    wrap.append(el('dt', { text: item.label }), el('dd', { text: call.data.estimate[item.key] }));
    grid.append(wrap);
  }
  estimate.append(grid);
  container.append(estimate);
}

export function renderDecompose(root: HTMLElement): void {
  root.replaceChildren();
  root.append(
    el('p', { className: 'kicker', text: 'До кода' }),
    el('h1', { text: 'Разложи задачу' }),
    el('p', {
      className: 'lead',
      text: 'Опишите запрос своими словами. Ответ приходит с /api/decompose. Если сервера нет, разложу задачу шаблоном по ключевым словам.',
    }),
  );

  const form = el('form', { className: 'form' });
  form.noValidate = true;
  const label = el('label', { text: 'Задача, до 1000 символов', attrs: { for: 'task' } });
  const area = el('textarea', {
    attrs: {
      id: 'task',
      name: 'task',
      maxlength: '1000',
      rows: '6',
      'aria-describedby': 'task-counter',
    },
  });
  const counter = el('p', {
    className: 'counter',
    text: '0 / 1000',
    attrs: { id: 'task-counter' },
  });
  const submit = el('button', { className: 'btn', text: 'Разложить задачу', attrs: { type: 'submit' } });
  const hint = el('p', { className: 'muted', text: 'Ctrl+Enter тоже отправит.' });
  form.append(label, area, counter, submit, hint);

  const results = el('div', {
    className: 'stack',
    attrs: { 'aria-live': 'polite', 'aria-busy': 'false' },
  });

  area.addEventListener('input', () => {
    counter.textContent = `${area.value.length} / 1000`;
  });
  area.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const task = area.value.trim();
    if (!task) {
      results.replaceChildren(el('p', { className: 'error', text: 'Сначала опишите задачу — хотя бы пару фраз.' }));
      return;
    }
    abortDecompose();
    const controller = new AbortController();
    inflight = controller;
    submit.disabled = true;
    area.disabled = true;
    submit.textContent = 'Разкладываю…';
    results.setAttribute('aria-busy', 'true');
    results.replaceChildren(el('p', { className: 'loading', text: 'Разкладываю задачу…' }));

    void decomposeTask(task, controller.signal).then((call) => {
      if (!root.isConnected || controller.signal.aborted) return;
      results.setAttribute('aria-busy', 'false');
      renderCall(results, call);
    }).finally(() => {
      if (inflight === controller) inflight = null;
      if (!root.isConnected || controller.signal.aborted) return;
      submit.disabled = false;
      area.disabled = false;
      submit.textContent = 'Разложить задачу';
    });
  });

  root.append(form, results);
  focusHeading(root);
}
