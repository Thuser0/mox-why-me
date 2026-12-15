import './styles.css';
import { decomposeRequest } from './api/client';
import { chrome } from './game/chrome';
import {
  applyFree,
  chooseStart,
  continuePlay,
  createGame,
  openStarts,
  pickEscalation,
  replayGame,
  revealBoss,
  type GameState,
} from './game/engine';
import { visibleMeter } from './game/meter';
import { scenario } from './game/scenario';
import { renderFinale } from './ui/finale';
import { renderIntro, renderStarts } from './ui/intro';
import { renderMeter } from './ui/meter';
import { createNav } from './ui/nav';
import { renderPlay } from './ui/play';
import { renderContacts } from './ui/contacts';
import { renderStack } from './ui/stack';
import { renderWorkflow } from './ui/workflow';
import { brandMark } from './ui/decor';
import { el, focusHeading } from './ui/dom';

type Page = 'game' | 'workflow' | 'stack' | 'contacts';

const appNode = document.querySelector('#app');
if (!(appNode instanceof HTMLElement)) throw new Error('Missing #app');
const app = appNode;

let game: GameState = createGame(randomSeed());
let busy = false;
let draft = '';
let requestToken = 0;
let teardown: (() => void) | null = null;

function randomSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff) || 1;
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
  document.title =
    page === 'workflow'
      ? `${scenario.ai_workflow.tab_title} — Михаил Маляренко`
      : page === 'stack'
        ? 'Стек — Михаил Маляренко'
        : page === 'contacts'
          ? 'Контакты — Михаил Маляренко'
          : `${scenario.intro.title} — Михаил Маляренко`;

  app.replaceChildren();
  const shell = el('div', { className: page === 'game' ? 'shell shell-wide' : 'shell shell-text' });
  const header = el('header', { className: 'top' });
  const brand = el('p', { className: 'brand' });
  brand.append(
    brandMark(),
    el('a', { className: 'brand-mark', text: 'Маляренко', attrs: { href: '#/' } }),
    el('span', { className: 'brand-sub', text: 'невозможный заказчик' }),
  );
  const links = [
    { href: '#/', label: 'Игра', current: page === 'game' },
    { href: '#/workflow', label: scenario.ai_workflow.tab_title, current: page === 'workflow' },
    { href: '#/stack', label: 'Стек', current: page === 'stack' },
    { href: '#/contacts', label: 'Контакты', current: page === 'contacts' },
  ];
  header.append(brand, createNav(links));
  if (game.screen === 'play' || game.screen === 'final') {
    const meterHost = el('div', { className: 'hud' });
    const shown = visibleMeter(game.meter, game.projectAlive, scenario.meter_labels);
    renderMeter(meterHost, shown.value, shown.label);
    header.append(meterHost);
  }
  const main = el('main', { attrs: { id: 'main' } });
  shell.append(header, main);
  app.append(shell);

  if (page === 'workflow') renderWorkflow(main);
  else if (page === 'stack') renderStack(main);
  else if (page === 'contacts') renderContacts(main);
  else teardown = mountGame(main);

  focusHeading(main);
  window.scrollTo(0, 0);
}

function mountGame(main: HTMLElement): () => void {
  if (game.screen === 'intro') {
    renderIntro(main, () => {
      game = openStarts(game);
      render();
    });
    return () => undefined;
  }
  if (game.screen === 'starts') {
    renderStarts(main, (id) => {
      game = chooseStart(game, id);
      render();
    });
    return () => undefined;
  }
  if (game.screen === 'final') {
    return renderFinale(main, game, () => {
      requestToken += 1;
      busy = false;
      draft = '';
      game = replayGame(randomSeed());
      render();
    });
  }
  return renderPlay(main, {
    state: game,
    busy,
    draft,
    onPick: (id) => {
      game = pickEscalation(game, id);
      draft = '';
      render();
    },
    onDraft: (text) => {
      draft = text;
    },
    onFree: (text) => {
      void sendFree(text);
    },
    onContinue: () => {
      game = continuePlay(game);
      render();
    },
    onBoss: () => {
      game = revealBoss(game);
      render();
    },
  });
}

async function sendFree(text: string): Promise<void> {
  const token = ++requestToken;
  busy = true;
  draft = text;
  render();
  const call = await decomposeRequest(text);
  if (token !== requestToken) return;
  busy = false;
  draft = '';
  game = applyFree(game, call.data, text, call.offline, call.limited ? chrome.limited : null);
  render();
}

window.addEventListener('hashchange', () => render());
render();
