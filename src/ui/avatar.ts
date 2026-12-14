import { svgEl } from './dom';
import { seedFrom, sketchEllipse } from './sketch';

export function inkAvatar(name: string, salt = ''): SVGSVGElement {
  const root = svgEl('svg', { viewBox: '0 0 36 36', class: 'ink-avatar', 'aria-hidden': 'true' });
  const seed = seedFrom(`${name}:${salt.length}:${salt.codePointAt(0) ?? 0}`);
  const [first, second] = sketchEllipse(18, 18, 13.5, 12.5, seed, 0.85);
  for (const d of [first, second]) {
    root.append(
      svgEl('path', {
        d,
        fill: 'none',
        stroke: '#1d1d1f',
        'stroke-width': '1.4',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
  }
  const letter = svgEl('text', { x: '18', y: '23', 'text-anchor': 'middle', 'font-size': '18', class: 'ink-avatar-letter' });
  const trimmed = name.trim();
  const point = trimmed ? trimmed.codePointAt(0) : undefined;
  letter.textContent = point ? String.fromCodePoint(point).toUpperCase() : '?';
  root.append(letter);
  return root;
}
