import './styles.css';
import { createGame, isFinished, choose, type GameState } from './scenario/engine';
import { abortDecompose, renderDecompose } from './ui/decompose';
import { el } from './ui/dom';
import { renderEnding } from './ui/ending';
import { renderGame } from './ui/game';
import { renderIntro } from './ui/intro';
import { renderMeters } from './ui/meters';
import { createNav } from './ui/nav';
import { renderScenarios } from './ui/scenarios';
import { renderStack } from './ui/stack';
import { renderContacts } from './ui/contacts';
import { renderWorkflow } from './ui/workflow';

type Route = 'intro' | 'scenarios' | 'game' | 'ending' | 'decompose' | 'workflow' | 'stack' | 'contacts';

const TITLES: Record<Route, string> = {
  intro: 'Почему со мной стоит работать — Михаил Маляренко',
  scenarios: 'Выбор запроса — Почему со мной стоит работать',
  game: 'Симулятор — Почему со мной стоит работать',
  ending: 'Сдача — Почему со мной стоит работать',
  decompose: 'Разложи задачу — Почему со мной стоит работать',
  workflow: 'AI Workflow — Почему со мной стоит работать',
  stack: 'Стек — Почему со мной стоит работать',
  contacts: 'Контакты — Почему со мной стоит работать',
};

const appNode = document.querySelector('#app');
if (!(appNode instanceof HTMLElement)) throw new Error('Missing #app');
const app = appNode;

let game: GameState | null = null;

function parseRoute(): Route {
  const raw = location.hash.replace(/^#/, '').replace(/^\//, '').split('/')[0] ?? '';
  switch (raw) {
    case '':
    case 'intro':
      return 'intro';
    case 'scenarios':
      return 'scenarios';
    case 'game':
      return 'game';
    case 'ending':
      return 'ending';
    case 'decompose':
      return 'decompose';
    case 'workflow':
      return 'workflow';
    case 'stack':
      return 'stack';
    case 'contacts':
      return 'contacts';
    default:
      return 'intro';
  }
}

function navigate(path: string): void {
  const hash = path.startsWith('#') ? path : `#${path}`;
  if (location.hash === hash) render();
  else location.hash = hash;
}

function redirect(route: Route): boolean {
  if ((route === 'game' || route === 'ending') && !game) {
    location.hash = '#/scenarios';
    return true;
  }
  if (route === 'game' && game && isFinished(game)) {
    location.hash = '#/ending';
    return true;
  }
  if (route === 'ending' && game && !isFinished(game)) {
    location.hash = '#/game';
    return true;
  }
  return false;
}

function render(): void {
  const route = parseRoute();
  if (redirect(route)) return;
  abortDecompose();
  document.title = TITLES[route];
  app.replaceChildren();

  const shell = el('div', { className: 'shell' });
  const header = el('header', { className: 'top' });
  if ((route === 'game' || route === 'ending') && game) {
    const meters = el('div', { className: 'meters-wrap' });
    renderMeters(meters, game.meters);
    header.append(meters);
  }
  const brand = el('p', { className: 'brand' });
  const home = el('a', { className: 'brand-mark', text: 'Маляренко', attrs: { href: '#/' } });
  brand.append(home, el('span', { className: 'brand-sub', text: 'симулятор техлида' }));
  header.append(brand);

  const links = [
    { href: '#/', label: 'Симулятор', routes: ['intro', 'scenarios', 'game', 'ending'] as Route[] },
    { href: '#/decompose', label: 'Разложи задачу', routes: ['decompose'] as Route[] },
    { href: '#/workflow', label: 'AI Workflow', routes: ['workflow'] as Route[] },
    { href: '#/stack', label: 'Стек', routes: ['stack'] as Route[] },
    { href: '#/contacts', label: 'Контакты', routes: ['contacts'] as Route[] },
  ];
  header.append(
    createNav(
      links.map((item) => ({
        href: item.href,
        label: item.label,
        current: item.routes.includes(route),
      })),
    ),
  );

  const main = el('main', { attrs: { id: 'main' } });
  shell.append(header, main);
  app.append(shell);

  if (route === 'intro') {
    renderIntro(main, {
      start: () => navigate('/scenarios'),
      decompose: () => navigate('/decompose'),
      ...(game && !isFinished(game) ? { continueGame: () => navigate('/game') } : {}),
      ...(game && isFinished(game) ? { seeEnding: () => navigate('/ending') } : {}),
    });
  } else if (route === 'scenarios') {
    renderScenarios(main, (scenarioId) => {
      game = createGame(scenarioId);
      navigate('/game');
    });
  } else if (route === 'game' && game) {
    renderGame(main, game, (choiceId) => {
      if (!game) return;
      game = choose(game, choiceId);
      if (isFinished(game)) navigate('/ending');
      else render();
    });
  } else if (route === 'ending' && game) {
    renderEnding(main, game, {
      replay: () => {
        if (!game) return;
        game = createGame(game.scenarioId);
        navigate('/game');
      },
      pickAnother: () => {
        game = null;
        navigate('/scenarios');
      },
    });
  } else if (route === 'decompose') {
    renderDecompose(main);
  } else if (route === 'workflow') {
    renderWorkflow(main);
  } else if (route === 'stack') {
    renderStack(main);
  } else if (route === 'contacts') {
    renderContacts(main);
  }

  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', () => render());
render();
