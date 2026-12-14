/** Запас, если в AI_WORKLOG.md нет машинно-читаемой цифры. tests — vitest + pytest этой версии. */
export const statFallbacks = {
  stages: 8,
  minutes: 75,
  tests: 33,
  models: ['grok-4.7-high', 'grok-4.7-medium', 'composer-2.5'],
} as const;
