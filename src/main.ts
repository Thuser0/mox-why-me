import './styles.css';
import { listPresets } from './api/fallback';
import type { DecomposeCall } from './api/types';
import type { ClientCard, Phase, Scenario } from './game/types';
import { mountArchitecture } from './ui/architecture';
import { mountAttack } from './ui/attack';
import { mountBoss } from './ui/boss';
import { renderContacts } from './ui/contacts';
import { el, focusHeading } from './ui/dom';
import { mountFinale } from './ui/finale';
import { renderHud } from './ui/hud';
import { mountIntro } from './ui/intro';
import { createNav } from './ui/nav';
import { renderStack } from './ui/stack';
import { renderWorkflow } from './ui/workflow';

type Page = 'game' | 'workflow' | 'stack' | 'contacts';

interface Session {
  phase: Phase;
  request: string;
  presetId: string | null;
  clientName: string;
  emoji: string;
  urgency: string;
  scenario: Scenario | null;
  offline: boolean;
  limited: boolean;
  squashed: number[];
  reasons: [boolean, boolean, boolean];
  featuredId: string | null;
}

const TITLES: Record<Phase | Exclude<Page, 'game'>, string> = {
  intro: 'Нужно было вчера — Михаил Маляренко',
  attack: 'Клиенты атакуют — Нужно было вчера',
  build: 'Контур — Нужно было вчера',
  boss: 'Смена требования — Нужно было вчера',
  finale: 'Как это собрано — Нужно было вчера',
  workflow: 'AI Workflow — Нужно было вчера',
  stack: 'Стек — Нужно было вчера',
  contacts: 'Контакты — Нужно было вчера',
};

const appNode = document.querySelector('#app');
if (!(appNode instanceof HTMLElement)) throw new Error('Missing #app');
const app = appNode;

const session: Session = {
  phase: 'intro',
  request: '',
  presetId: null,
  clientName: '',
  emoji: '',
  urgency: '',
  scenario: null,
  offline: false,
  limited: false,
  squashed: [],
  reasons: [false, false, false],
  featuredId: null,
};

let teardown: (() => void) | null = null;
let hudHost: HTMLElement | null = null;

function paintHud(): void {
  if (hudHost) renderHud(hudHost, session.reasons);
}

function parsePage(): Page {
  const raw = location.hash.replace(/^#/, '').replace(/^\//, '').split('/')[0] ?? '';
  if (raw === 'workflow') return 'workflow';
  if (raw === 'stack') return 'stack';
  if (raw === 'contacts') return 'contacts';
  return 'game';
}

function render(): void {
  teardown?.();
  teardown = null;
  const page = parsePage();
  document.title = page === 'game' ? TITLES[session.phase] : TITLES[page];
  app.replaceChildren();

  const shell = el('div', { className: page === 'game' ? 'shell' : 'shell shell-text' });
  const header = el('header', { className: 'top' });
  const brand = el('p', { className: 'brand' });
  brand.append(
    el('a', { className: 'brand-mark', text: 'Маляренко', attrs: { href: '#/' } }),
    el('span', { className: 'brand-sub', text: 'нужно было вчера' }),
  );
  const links = [
    { href: '#/', label: 'Игра', current: page === 'game' },
    { href: '#/workflow', label: 'AI Workflow', current: page === 'workflow' },
    { href: '#/stack', label: 'Стек', current: page === 'stack' },
    { href: '#/contacts', label: 'Контакты', current: page === 'contacts' },
  ];
  hudHost = el('div', { className: 'hud' });
  renderHud(hudHost, session.reasons);
  header.append(brand, createNav(links), hudHost);

  const main = el('main', { attrs: { id: 'main' } });
  shell.append(header, main);
  app.append(shell);

  if (page === 'workflow') renderWorkflow(main);
  else if (page === 'stack') renderStack(main);
  else if (page === 'contacts') renderContacts(main);
  else teardown = mountPhase(main);

  focusHeading(main);
  window.scrollTo(0, 0);
}

function mountPhase(main: HTMLElement): () => void {
  if (session.phase === 'intro') return mountIntro(main, () => setPhase('attack'));
  if (session.phase === 'attack') {
    return mountAttack(main, session.featuredId, (request, presetId, client) => begin(request, presetId, client));
  }
  if (session.phase === 'build') {
    return mountArchitecture(
      main,
      {
        request: session.request,
        presetId: session.presetId,
        clientName: session.clientName,
        emoji: session.emoji,
        urgency: session.urgency,
        scenario: session.scenario,
        offline: session.offline,
        limited: session.limited,
        squashed: session.squashed,
        reasonOpen: session.reasons[0],
      },
      {
        onLoaded: (call: DecomposeCall) => {
          session.scenario = call.data;
          session.offline = call.offline;
          session.limited = call.limited;
        },
        onSquash: (index) => {
          if (!session.squashed.includes(index)) session.squashed.push(index);
        },
        onReason: () => {
          session.reasons[0] = true;
          paintHud();
        },
        onNext: () => setPhase('boss'),
      },
    );
  }
  if (session.phase === 'boss' && session.scenario) {
    return mountBoss(
      main,
      session.scenario,
      session.clientName,
      session.emoji,
      session.reasons[1],
      () => {
        session.reasons[1] = true;
        paintHud();
      },
      () => setPhase('finale'),
    );
  }
  if (session.phase === 'finale') {
    return mountFinale(
      main,
      session.reasons[2],
      () => {
        session.reasons[2] = true;
        paintHud();
      },
      replay,
    );
  }
  session.phase = 'intro';
  return mountIntro(main, () => setPhase('attack'));
}

function setPhase(phase: Phase): void {
  session.phase = phase;
  if (parsePage() !== 'game') location.hash = '#/';
  else render();
}

function begin(request: string, presetId: string | null, client: ClientCard): void {
  session.phase = 'build';
  session.request = request;
  session.presetId = presetId;
  session.clientName = client.name;
  session.emoji = client.emoji;
  session.urgency = client.urgency;
  session.scenario = null;
  session.offline = false;
  session.limited = false;
  session.squashed = [];
  session.reasons = [false, false, false];
  session.featuredId = null;
  render();
}

function replay(): void {
  const presets = listPresets();
  const index = presets.findIndex((preset) => preset.id === session.presetId);
  const next = presets[(index + 1 + presets.length) % presets.length];
  session.phase = 'attack';
  session.scenario = null;
  session.squashed = [];
  session.reasons = [false, false, false];
  session.offline = false;
  session.limited = false;
  session.request = '';
  session.presetId = null;
  session.featuredId = next?.id ?? null;
  session.clientName = '';
  session.emoji = '';
  session.urgency = '';
  render();
}

window.addEventListener('hashchange', () => render());
render();
