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
    text: 'Cursor Agent. Эта сборка: grok-4.7-high. Раньше в репозитории также grok-4.7-medium и composer-2.5. Архитектуру и ревью вёл ассистент-архитектор, Михаил принимал результат.',
  },
];

export const stackHonesty =
  'Я не фронтендер: React/TypeScript не мой основной стек. Стек выбрал и спроектировал я, фронтенд-код писал AI-агент под моим ревью — ровно так, как я работаю на проектах.';
