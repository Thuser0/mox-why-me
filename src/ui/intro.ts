import { button, el, svgEl } from './dom';
import { createConsole } from './console';
import { seedFrom, sketchArrowhead, sketchCubic, sketchNode } from './sketch';

function marginSketch(): SVGSVGElement {
  const root = svgEl('svg', { viewBox: '0 0 168 96', class: 'hero-doodle', 'aria-hidden': 'true' });
  const add = (pair: readonly string[], color: string) => {
    for (const d of pair) {
      root.append(
        svgEl('path', {
          d,
          fill: 'none',
          stroke: color,
          'stroke-width': '1.7',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }),
      );
    }
  };
  for (const pair of sketchNode('box', 6, 22, 58, 40, seedFrom('intro-box'), 1.1).strokes) add(pair, '#1d1d1f');
  for (const pair of sketchNode('cloud', 100, 16, 60, 42, seedFrom('intro-cloud'), 1.05).strokes) add(pair, '#1f5fbf');
  add(sketchCubic({ x: 66, y: 42 }, { x: 78, y: 18 }, { x: 86, y: 58 }, { x: 98, y: 36 }, seedFrom('intro-link'), 1.2), '#1d1d1f');
  add(sketchArrowhead({ x: 98, y: 36 }, 0, seedFrom('intro-head'), 8), '#1d1d1f');
  return root;
}

export function mountIntro(root: HTMLElement, onStart: () => void): () => void {
  root.replaceChildren();
  const { frame, body } = createConsole('лист 01');
  const hero = el('div', { className: 'hero' });
  const copy = el('div', { className: 'hero-copy' });
  const start = button('Открыть входящие', {
    className: 'btn btn-go',
    attrs: { 'aria-label': 'Открыть входящие и начать смену' },
  });
  start.addEventListener('click', onStart);
  copy.append(
    el('p', { className: 'kicker', text: 'тетрадь смены' }),
    el('h1', { className: 'hero-title', text: 'Нужно было вчера' }),
    el('p', {
      className: 'hero-sub',
      text: 'Клиент уже написал. Дальше — набросать контур, закрыть риски и назвать срок, который не придётся забирать.',
    }),
    el('p', {
      className: 'hero-by',
      text: 'Михаил Маляренко держит архитектуру и разговор. Код пишет Cursor-агент. В прод — после ревью.',
    }),
    start,
  );
  hero.append(copy, marginSketch());
  body.append(hero);
  root.append(frame);
  return () => undefined;
}
