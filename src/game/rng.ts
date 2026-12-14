export function nextRng(state: number): { state: number; value: number } {
  let next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { state: next, value };
}

export function shuffle<T>(items: readonly T[], state: number): { items: T[]; state: number } {
  const copy = [...items];
  let current = state >>> 0;
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const roll = nextRng(current);
    current = roll.state;
    const swap = Math.floor(roll.value * (index + 1));
    const left = copy[index];
    const right = copy[swap];
    if (left === undefined || right === undefined) continue;
    copy[index] = right;
    copy[swap] = left;
  }
  return { items: copy, state: current };
}
