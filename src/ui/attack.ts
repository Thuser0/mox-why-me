import { listPresets } from '../api/fallback';
import type { ClientCard } from '../game/types';
import { inkAvatar } from './avatar';
import { button, el } from './dom';
import { createConsole } from './console';
import { makeBag, prefersReducedMotion } from './motion';

const SPOTS = [
  { side: 'left', top: '2%', rot: '-7deg', delay: '0.05s' },
  { side: 'right', top: '0%', rot: '6deg', delay: '0.16s' },
  { side: 'left', top: '34%', rot: '4deg', delay: '0.3s' },
  { side: 'right', top: '32%', rot: '-5deg', delay: '0.44s' },
  { side: 'left', top: '64%', rot: '2deg', delay: '0.58s' },
];

const PAPERS = ['#ffe873', '#ffe873', '#ffd6e0', '#d7e6ff', '#fff3b0'];

function heat(urgency: string): string {
  return urgency === 'вчера' || urgency === 'вся база' ? 'is-hot' : 'is-warm';
}

export function mountAttack(
  root: HTMLElement,
  featuredId: string | null,
  onAccept: (request: string, presetId: string | null, client: ClientCard) => void,
): () => void {
  const bag = makeBag();
  const reduced = prefersReducedMotion();
  root.replaceChildren();
  const { frame, body } = createConsole('лист · входящие');
  body.append(
    el('p', { className: 'kicker', text: 'пока молчишь' }),
    el('h1', { text: 'Входящие' }),
    el('p', {
      className: 'lead',
      text: 'Пять записок на доске. Возьми одну или напиши свою. Пока выбираешь, клиент дописывает.',
    }),
  );
  if (featuredId) {
    body.append(el('p', { className: 'featured-note', text: 'Эту уже приклеили сверху. Можно взять её.' }));
  }

  const meter = el('div', {
    className: 'pressure',
    attrs: { role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '12', 'aria-label': 'Давление в чате' },
  });
  const label = el('div', { className: 'pressure-label' });
  label.append(el('span', { text: 'Давление в чате' }), el('strong', { className: 'pressure-value', text: '12' }));
  const track = el('div', { className: 'pressure-track' });
  const fill = el('div', { className: 'pressure-fill' });
  fill.style.width = '12%';
  track.append(fill);
  meter.append(label, track);
  body.append(meter);

  let pressure = 12;
  const paintPressure = (value: number) => {
    pressure = Math.max(0, Math.min(100, value));
    const shown = Math.round(pressure);
    fill.style.width = `${shown}%`;
    meter.setAttribute('aria-valuenow', String(shown));
    const strong = label.querySelector('strong');
    if (strong) strong.textContent = String(shown);
    fill.classList.toggle('is-hot', shown >= 70);
    fill.classList.toggle('is-warm', shown >= 40 && shown < 70);
  };

  const arena = el('div', { className: 'arena' });
  let locked = false;
  const presets = listPresets();
  const bubbles: HTMLButtonElement[] = [];

  const accept = (request: string, presetId: string | null, client: ClientCard, picked?: HTMLButtonElement) => {
    if (locked) return;
    const text = request.trim();
    if (!text) return;
    locked = true;
    paintPressure(100);
    for (const bubble of bubbles) {
      bubble.disabled = true;
      if (bubble === picked) bubble.classList.add('is-picked');
      else bubble.classList.add('is-dim');
    }
    const wait = reduced ? 0 : 520;
    const timer = window.setTimeout(() => onAccept(text.slice(0, 1000), presetId, client), wait);
    bag.add(() => window.clearTimeout(timer));
  };

  presets.forEach((preset, index) => {
    const spot = SPOTS[index % SPOTS.length] ?? SPOTS[0]!;
    const bubble = button('', {
      className: `bubble from-${spot.side}${preset.id === featuredId ? ' is-featured' : ''}`,
      attrs: { 'aria-label': `Принять запрос от ${preset.client}: ${preset.request}` },
    });
    bubble.style.top = spot.top;
    bubble.style.setProperty('--rot', spot.rot);
    bubble.style.setProperty('--note', preset.id === featuredId ? '#d7e6ff' : (PAPERS[index] ?? '#ffe873'));
    bubble.style.animationDelay = reduced ? '0s' : spot.delay;
    const card = el('span', { className: 'bubble-card' });
    const top = el('span', { className: 'bubble-top' });
    top.append(
      inkAvatar(preset.client, preset.emoji),
      el('span', { className: 'who', text: preset.client }),
      el('span', { className: `urgency ${heat(preset.urgency)}`, text: preset.urgency }),
    );
    card.append(top, el('span', { className: 'bubble-text', text: preset.request }));
    if (preset.id === featuredId) card.append(el('span', { className: 'next-tag', text: 'сверху' }));
    bubble.append(card);
    bubble.addEventListener('click', () => {
      accept(preset.request, preset.id, { name: preset.client, emoji: preset.emoji, urgency: preset.urgency }, bubble);
    });
    bubbles.push(bubble);
    arena.append(bubble);
    const arrive = window.setTimeout(() => paintPressure(pressure + 13), reduced ? 0 : 180 + index * 160);
    bag.add(() => window.clearTimeout(arrive));
  });
  body.append(arena);

  const form = el('form', { className: 'composer' });
  const fieldId = 'own-request';
  const fieldLabel = el('label', { text: 'Или свой запрос', attrs: { for: fieldId } });
  const row = el('div', { className: 'composer-row' });
  const input = el('input', {
    attrs: {
      id: fieldId,
      name: 'request',
      type: 'text',
      maxlength: '1000',
      placeholder: 'Что написал клиент?',
      autocomplete: 'off',
      enterkeyhint: 'send',
      'aria-describedby': 'own-count',
    },
  });
  const submit = el('button', {
    className: 'btn btn-own',
    text: 'Принять',
    attrs: { type: 'submit', 'aria-label': 'Принять свой запрос' },
  });
  row.append(input, submit);
  const counter = el('p', { className: 'counter', text: '0/1000', attrs: { id: 'own-count' } });
  const error = el('p', { className: 'form-error', attrs: { role: 'alert' } });
  error.hidden = true;
  input.addEventListener('input', () => {
    counter.textContent = `${input.value.length}/1000`;
    error.hidden = true;
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) {
      error.hidden = false;
      error.textContent = 'Пусто. Нужна хотя бы одна фраза.';
      input.focus();
      return;
    }
    accept(text, null, { name: 'Свой запрос', emoji: '', urgency: 'вручную' });
  });
  form.append(fieldLabel, row, counter, error);
  body.append(form);
  root.append(frame);

  const tick = window.setInterval(() => {
    if (!locked && pressure < 94) paintPressure(pressure + 1.4);
  }, reduced ? 700 : 280);
  bag.add(() => window.clearInterval(tick));
  return () => bag.flush();
}
