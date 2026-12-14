import { layoutGraph, layoutModeFor } from '../game/layout';
import { scenario } from '../game/scenario';
import type { GameState } from '../game/engine';
import { prefersReducedMotion } from './motion';
import { drawGraph, type DrawEdge, type DrawNode, type DrawStatus } from './graph';

function statusFor(group: DrawNode['group'], fresh: boolean, boss: boolean): DrawStatus {
  if (!boss) return fresh ? 'added' : 'same';
  if (scenario.boss.diagram_effect.keep_groups.includes(group)) return 'keep';
  if (scenario.boss.diagram_effect.replace_groups.includes(group)) return 'replace';
  return 'same';
}

export function mountDiagram(host: HTMLElement, state: GameState): () => void {
  let stop: () => void = () => undefined;
  const draw = () => {
    stop();
    const width = host.clientWidth || 320;
    const mode = layoutModeFor(width);
    const layout = layoutGraph(state.graph.nodes, state.graph.edges, mode);
    const fresh = new Set(state.freshIds);
    const placed: DrawNode[] = layout.nodes.map((node) => ({
      ...node,
      status: statusFor(node.group, fresh.has(node.id), state.projectAlive),
    }));
    const edges: DrawEdge[] = state.graph.edges.map((edge) => ({
      ...edge,
      status: !state.projectAlive && (fresh.has(edge.from) || fresh.has(edge.to)) ? 'added' : 'same',
    }));
    const names = state.graph.nodes.map((node) => node.label).join('. ');
    const label = `Схема архитектуры, блоков: ${state.graph.nodes.length}. ${names}`;
    stop = drawGraph(
      host,
      placed,
      edges,
      mode,
      { width: layout.width, height: layout.height },
      prefersReducedMotion(),
      label,
    );
  };
  draw();
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => draw());
  observer?.observe(host);
  return () => {
    observer?.disconnect();
    stop();
  };
}
