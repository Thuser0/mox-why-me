import { BUILD_ACTOR, BUILD_DURATION, BUILD_TESTS } from './buildlog';

export interface WorkflowSection {
  id: string;
  title: string;
  body: string;
}

export const workflowTitle = 'Как я это собрал';

// Факты только из AI_WORKLOG.md, блока ai_workflow и этой сборки. Токены — в buildlog.ts.
export const workflowSections: readonly WorkflowSection[] = [
  {
    id: 'idea',
    title: 'Идея и почему так',
    body: 'Задание открытое, поэтому я искал формат, где «зачем работать со мной» видно без текста о себе. Это игра, в которой вы заказчик, а я исполнитель. Каждый ответ показывает, как я думаю, где у меня реальный опыт, а где его нет.',
  },
  {
    id: 'roles',
    title: 'Кто что делал',
    body: `Архитектуру, список реальных проектов, правила честности и приёмку делал я. Код этой сборки пишет ${BUILD_ACTOR}. Так я работаю и в коммерческих проектах: проектирую, разбиваю на задачи, проверяю результат.`,
  },
  {
    id: 'scenario',
    title: 'Откуда тексты сценария',
    body: 'Черновик сценария составил AI-ассистент по списку моих реальных проектов и резюме. Дальше я вычёркивал всё, что не соответствует правде, и правил реплики под себя. Название клиентов нигде не появляется.',
  },
  {
    id: 'guardrails',
    title: 'Как бот не врёт за меня',
    body: 'Основной сценарий написан заранее, а LLM подключена только к свободному вводу. У неё жёсткий список проектов, из которого нельзя выходить, запрет на выдуманные цифры и опыт, и заготовленные ответы на случай, если модель недоступна. Ключи — только в переменных окружения на сервере, не в коде и не в браузере.',
  },
  {
    id: 'tools',
    title: 'Инструменты и модели',
    body: `Эта сборка: ${BUILD_ACTOR}. По AI_WORKLOG.md предыдущий код в этом репозитории тоже писал Cursor Agent: grok-4.7-high (каркас, движок, UI и редизайн «Нужно было вчера»), grok-4.7-medium (serverless-функция и тесты), composer-2.5 (правки после ревью). MCP и плагины у агента-кодера в тех проходах не использовались. Архитектуру и ревью вёл AI-ассистент-архитектор, я принимал результат.`,
  },
  {
    id: 'prompts',
    title: 'Ключевые промпты',
    body: 'Из AI_WORKLOG.md, сокращённо. 1) «Concept: Симулятор техлида. The visitor plays a CLIENT with a chaotic request and goes through Mikhail’s real delivery process.» 2) «add the serverless backend… key only in env, rate limit 5/60 s… never log the key or the user task». 3) Эта сборка: «embed the scenario Невозможный заказчик into this existing game. Do NOT create a second app.» Полные тексты прошлых этапов — в AI_WORKLOG.md.',
  },
  {
    id: 'checks',
    title: 'Как проверялось',
    body: `По AI_WORKLOG.md прошлая версия проверялась командами npm run build, Vitest и pytest, плюс прогон в Playwright на 1366px и 390px. Эта сборка проверена так: npm run build, npm test, python -m pytest, после деплоя — один запрос к /api/decompose и скриншоты в headless Chromium на 1366px и 390px. Локальный dev-сервер не запускался. Итог тестов этой сборки: ${BUILD_TESTS}.`,
  },
  {
    id: 'mistakes',
    title: 'Где AI ошибался',
    body: 'В прошлой сборке, по AI_WORKLOG.md: хороший вариант всегда стоял первым, и игра проходилась одной кнопкой; на 390px меню обрезало раздел; агент сам поднял локальный сервер, и Windows спросил разрешение. Для этой сборки отдельного списка новых ошибок в логе нет.',
  },
  {
    id: 'manual',
    title: 'Что переписано вручную',
    body: 'По AI_WORKLOG.md раздел и лог прошлой сборки написаны ассистентом-архитектором по реальным логам запусков, не агентом-кодером. Контакты я прислал сам: Telegram @thetheserthuserwar, почта mishamal2013@gmail.com, портфолио в PDF. Тексты карточек этой игры взяты из data/scenario.json.',
  },
  {
    id: 'time',
    title: 'Время',
    body: `По AI_WORKLOG.md: около 1 ч 15 мин до первого репозитория; редизайн «Нужно было вчера» — два прохода агента, около 39 мин и около 33 мин. Эта сборка: ${BUILD_DURATION}.`,
  },
  {
    id: 'tokens',
    title: 'Токены',
    body: 'Честной цифры нет: Cursor Agent в текстовом режиме не выводит расход токенов.',
  },
];

export const worklogLink = {
  href: '/AI_WORKLOG.md',
  label: 'Полный лог — AI_WORKLOG.md',
} as const;
