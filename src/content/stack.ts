export interface StackItem {
  id: string;
  title: string;
  text: string;
}

export const stackItems: readonly StackItem[] = [
  {
    id: 'frontend',
    title: 'Frontend',
    text: 'Vite + TypeScript без фреймворка — сценарий маленький, фреймворк не нужен.',
  },
  {
    id: 'logic',
    title: 'Логика',
    text: 'Чистая state machine, отделена от рендера, покрыта тестами.',
  },
  {
    id: 'backend',
    title: 'Backend',
    text: 'Одна serverless-функция на Python на Vercel — ключ OpenRouter только в env сервера.',
  },
  {
    id: 'llm',
    title: 'LLM',
    text: 'OpenRouter, бесплатная модель из env.',
  },
  {
    id: 'tests',
    title: 'Тесты',
    text: 'Vitest, pytest.',
  },
  {
    id: 'hosting',
    title: 'Хостинг',
    text: 'Vercel.',
  },
  {
    id: 'ide',
    title: 'AI/IDE',
    text: 'Cursor Agent: модели Grok 4.7 / Composer 2.5; архитектура и ревью — AI-ассистент-архитектор под руководством Михаила.',
  },
];

export const stackHonesty =
  'Я не фронтендер: React/TypeScript не мой основной стек. Стек выбрал и спроектировал я, фронтенд-код писал AI-агент под моим ревью — ровно так, как я работаю на проектах.';
