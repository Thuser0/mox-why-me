export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function makeBag(): { add: (fn: () => void) => void; flush: () => void } {
  const items: Array<() => void> = [];
  return {
    add(fn) {
      items.push(fn);
    },
    flush() {
      for (const fn of items.splice(0)) fn();
    },
  };
}
