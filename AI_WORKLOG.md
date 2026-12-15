# AI_WORKLOG — «Почему со мной стоит работать» (Симулятор техлида)

Честный лог того, как собран проект. Время — московское (UTC+3), дата — 14.12.2026.

## Кто что делал

| Участник | Роль |
|---|---|
| Михаил (я) | Выбрал задание, одобрил концепцию и план («да делай всё»), проверяю результат, публикую. |
| AI-ассистент-архитектор (Grok Bot) | Работает как мой техлид-ассистент: разбор задания, концепция, архитектура, декомпозиция на этапы, промпты для агента, ревью диффов, прогоны тестов и браузера, этот лог. |
| Cursor Agent (CLI, локально на моём ПК) | Весь код: TypeScript, CSS, Python-функция, тесты, тексты реплик, README. |

Так же я работаю на коммерческих проектах: проектирую и ревьюю, код пишет AI-агент. React/TypeScript — не мой основной стек (я бэкендер на Python), поэтому фронтенд здесь целиком написан агентом под ревью.

## Инструменты и модели

- Cursor Agent CLI: `cursor-agent -p --force --trust --model <model> --output-format text`, запуск в папке репозитория.
- Модели по сложности этапа: **grok-4.7-high** (каркас, движок, UI), **grok-4.7-medium** (backend + тесты), **composer-2.5** (мелкие правки после ревью).
- MCP / плагины у агента-кодера: не использовались.
- Проверка: npm run build, Vitest, pytest + respx, Playwright + Chrome (десктоп 1366px и мобильный 390px).
- Токены: Cursor Agent в текстовом режиме не выводит расход — данных нет.

## Этапы и время

| # | Время (МСК) | Этап | Кто | Длительность |
|---|---|---|---|---|
| 0 | ~14:15–14:34 | Чтение задания, концепция «Симулятор техлида», план, одобрение Михаила | ассистент + Михаил | ~15–20 мин |
| 1 | 14:35–14:58 | Каркас Vite+TS, движок сценария (state machine), данные 3 сценариев, UI всех экранов, тесты движка | Cursor Agent, grok-4.7-high | 23.1 мин |
| 2 | 14:58–14:59 | Ревью: build, тесты (7), чтение engine.ts и data.ts, коммит | ассистент | ~2 мин |
| 3 | 14:59 | Запуск этапа 4 упал: PowerShell 5 порезал промпт по двойным кавычкам → `unknown option '-m'`. Кавычки в промпте заменены на одинарные | ассистент | 1 мин |
| 4 | 15:00–15:13 | Serverless-функция `/api/decompose` (Python), pytest, README, .env.example | Cursor Agent, grok-4.7-medium | 13.4 мин |
| 5 | 15:13–15:16 | Ревью backend (логирование, ключ, лимиты), сборка на отдельной машине, прогон игры в Playwright на десктопе и мобильном, скриншоты | ассистент | ~3 мин |
| 6 | 15:16–15:17 | Правки по ревью: перемешивание вариантов, меню на мобильном, дубль заголовка | Cursor Agent, composer-2.5 | 0.8 мин |
| 7 | 15:17–15:30 | Раздел AI Workflow и этот лог по реальным логам запусков, финальная проверка | ассистент | ~13 мин |

**Итого:** около 1 ч 15 мин до репозитория, готового к деплою. Из них работа агента-кодера — ~37 мин, ревью и проверки — ~10 мин, концепция и документация — ~30 мин. Время Михаила — одобрение концепции и финальная проверка.

## Ошибки AI и как исправлены

1. **Хороший вариант всегда был первым.** Агент в данных ставил «правильный» ход под номером 01 во всех 15 этапах — игра проходилась вслепую. Найдено при прогоне в Playwright. Исправлено: перемешивание порядка вариантов сидируемым PRNG (mulberry32), порядок хранится в состоянии игры, движок остаётся чистым; добавлены тесты.
2. **Меню на мобильном.** На 390px навигация уезжала вбок и обрезала «AI Workflow». Исправлено переносом в две строки.
3. **Дубль заголовка этапа** (в подзаголовке и в h1). Убран.
4. **Самопроверка через локальный сервер.** На этапе 1 агент сам поднял локальный сервер для проверки страницы, и Windows показал запрос разрешения, который был отклонён. Дальше в каждом промпте явный запрет: никаких dev/preview-серверов и установок с правами администратора, Python-зависимости только в локальном .venv. Проверка в браузере вынесена на отдельную машину.
5. **Промах инструмента, не модели:** двойные кавычки в промпте ломали передачу аргумента в PowerShell 5. Теперь промпты передаются из файла без двойных кавычек.
6. Раздел AI Workflow агент оставил с заглушками — так и задумано: факты о процессе пишутся по реальным логам, а не генерируются.

## Как проверялось

- Код: чтение диффов ключевых файлов (движок, функция API), поиск по логированию — в логи пишется только тип ошибки, ни ключа, ни текста задачи.
- Тесты: Vitest — движок (ограничение шкал 0..100, неизменяемость состояния, достижимость каждого финала, ≥3 причины, детерминированное перемешивание), клиент API; pytest + respx — без ключа → шаблон, валидный JSON → llm, JSON в ```-ограждении, падение основной модели → запасная, падение обеих → шаблон, 400 на пустой и >1000 символов, 429 на 6-й запрос.
- UI: Playwright + Chrome, полный прогон сценария до финала и раскрытия причин на 1366×850 и 390×844 (mobile, touch), проверка горизонтального скролла и ошибок консоли.
- Секреты: ключ OpenRouter только в env сервера, `.env` в .gitignore, в репозитории только `.env.example` без значений.

## Архитектура (кратко)

- `src/scenario/` — данные и чистая state machine (без DOM), покрыта тестами.
- `src/ui/` — только рендер экранов; `src/main.ts` связывает.
- `src/api/` — клиент `/api/decompose` с таймаутом 25 с и локальным шаблонным ответом, если сервер недоступен.
- `api/decompose.py` + `api/_lib/decompose_core.py` — одна serverless-функция Vercel: валидация (≤1000 символов), лимит 5 запросов/60 с на IP, OpenRouter (`OPENROUTER_MODEL`, по умолчанию `z-ai/glm-5.3:free`, запасная `openrouter/free`), таймаут 20 с, шаблонный ответ без ключа или при ошибке.
- Без фреймворка: сценарий маленький, React здесь был бы лишним весом.

## Что улучшить дальше

- Лимит запросов хранится в памяти инстанса — для большого трафика вынести в Redis/Upstash.
- Добавить e2e-тест Playwright в репозиторий и CI (GitHub Actions: build + Vitest + pytest).
- Больше сценариев и ветвление по уже сделанным выборам, а не только по шкалам.
- Озвучка реплик техлида и поделиться результатом прогона ссылкой.

## Ключевые промпты (дословно)

<details><summary>Этап 1 — каркас, движок, UI (grok-4.7-high)</summary>

```text
You are implementing a small project in this empty repo. I am the architect; follow this spec precisely. All user-facing text in Russian. Do not ask questions, just implement, then run "npm run build" and "npm test" and fix until both pass.

PROJECT: interactive web app "Почему со мной стоит работать" for Михаил Маляренко (job test for an AI-first developer role). Concept: «Симулятор техлида». The visitor plays a CLIENT with a chaotic request and goes through Mikhail's real delivery process. Choices change meters and the ending. The final screen reveals reasons to work with Mikhail, each tied to what happened in the run.

STACK: Vite + TypeScript, vanilla (no React/Vue), no UI kit, no external fonts/CDNs/trackers. Vitest for unit tests. Mobile-first CSS (works from 360px wide to desktop). Structure:
- src/scenario/types.ts — types: Meters {budget, time, risk, quality} (0..100), Choice {id, label, reply (humorous client/techlead reaction), effects: Partial<Meters>, flags?: string[]}, Stage {id, title, techleadLine, choices}, Scenario {id, clientRequest, emoji, stages}, Ending {id, title, text, condition}.
- src/scenario/data.ts — static scenario data (typed).
- src/scenario/engine.ts — PURE state machine, no DOM: createGame(scenarioId), choose(state, choiceId) -> new state (immutable), meters clamped 0..100, collects flags and a history log, isFinished, getEnding(state), getReasons(state) -> reasons with personalized "в этом прогоне:" line depending on flags.
- src/ui/*.ts — rendering only (render functions per screen), reading state from engine; src/main.ts wires them. Simple hash or in-memory routing between screens: intro -> pick scenario -> stages -> ending/reasons; plus top nav to sections "Разложи задачу", "AI Workflow", "Стек", "Контакты".
- src/styles.css — design: dark "IDE / terminal" look with one accent colour, meters as animated bars at the top during the game, choice cards as big tappable buttons (min 48px height), subtle transitions, prefers-reduced-motion respected. Accessible: buttons are <button>, focus outlines visible, aria-live for the reply text.
- tests/engine.test.ts — tests: clamping, immutability, flags -> endings mapping (each ending reachable), reasons always >= 3.

SCENARIOS (3, each 5 stages: "Вопросы по ТЗ", "Риски", "Архитектура", "План и оценка", "Код и ревью", then "Сдача" = ending):
1) "Хочу бота, чтобы всё само" (Telegram-бот с оплатой и CRM)
2) "Свяжите 1С с CRM. Вчера." (интеграция 1С и CRM через API/вебхуки)
3) "Голосовой робот обзвонит всю базу" (голосовой AI-агент: телефония, распознавание речи, синтез, LLM)
Each stage: 3 choices — one "Mikhail's way" (good), one tempting shortcut, one funny absurd option. Write witty, concrete dialogue in Russian, grounded in real engineering. Example shortcut effects and flags:
- skip TZ questions ("Да чего там спрашивать, делаем!") -> flag no_tz -> scope creep
- "Просто захардкодим ключ в код" -> flag hardcoded_secret -> security incident
- "Деплоим в пятницу вечером без бэкапа" -> flag no_rollback -> failed release
- "Пусть AI напишет, ревью не нужно" -> flag no_review -> bugs in prod
- sending raw customer personal data to a foreign LLM -> flag pii_leak -> compliance incident (good option: маскирование ПДн перед отправкой в LLM, данные в контуре РФ)
- "Оценка? Ну, недельку" vs good: honest estimate split into "время агента / моё время / ожидание ответов клиента / реальный срок"
- architecture: good = simplest solution that fits (one service / script / n8n) instead of "микросервисы на Kubernetes" (overengineering flag overengineered)
Good-path details to use (real facts about Mikhail, keep anonymous, never name clients or companies): decomposes before coding; prefers the simplest solution; leads projects end-to-end and talks to clients directly; honest estimates split as above; AI agents write the code, he designs and reviews; tests (in one project 1800+ tests: pytest, hypothesis); secrets only in server env, never in code; backup before every release and rollback by switching a symlink to the previous release folder; PII masking before sending text to foreign LLMs, data kept in the RF contour; systemd/Docker deploys.

ENDINGS (by flags/meters, priority order): security incident (hardcoded_secret), compliance incident (pii_leak), failed release (no_rollback), bugs in prod (no_review), scope creep / deadline blown (no_tz), overengineered (budget burned), "Сдано вовремя" (good path), and a mixed "Сдали, но с приключениями". Endings are humorous but short, and always suggest "Переиграть" and show what choice would have prevented the problem.

REASONS screen (always shown after ending, at least 4 cards, reveal with click/animation one by one):
1. Архитектурное мышление — раскладывает задачу до кода, выбирает самое простое работающее решение.
2. Ведёт проект от клиента до сдачи — сам общается с заказчиком, честные оценки (время агента / своё время / ожидания / реальный срок).
3. Надёжность в проде — тесты (1800+ в одном проекте), секреты только в окружении сервера, бэкап перед каждым релизом и откат переключением симлинка, маскирование ПДн перед внешними LLM.
4. AI-first — проектирует и ревьюит, код пишут AI-агенты, поэтому быстро; и он понимает, где AI ошибается.
Each card has a line "В вашем прогоне: ..." built from the run's flags (e.g. if the player hardcoded a key — "вы захардкодили ключ — у Михаила ключи живут только в env на сервере").
Plus a short block "Кто я": программист в агентстве автоматизации бизнес-процессов, ведёт проекты целиком, ревьюит архитектуру команды, рассматривается на роль техдиректора; бакалавр «Математика и компьютерные науки» (2026); опыт: голосовые AI-агенты (Asterisk, Yandex SpeechKit, клонирование голоса, LLM), умные ассистенты в 1С и Битрикс24, интеграции amoCRM, Telegram-боты на aiogram 3 с оплатой, парсеры, n8n/Make, аналитическая система для дистрибьютора с маскированием ПДн; раньше обучал всех новых сотрудников и руководил командой из 5 человек.

SECTIONS (separate screens reachable from nav):
- "Разложи задачу": a textarea (max 1000 chars, counter) + button. It POSTs {task} to /api/decompose and renders the JSON response {source: "llm"|"fallback", model?, questions: string[], risks: string[], architecture: string, estimate: {agent: string, human: string, waits: string, total: string}} as cards. Loading state, error state, 25s client timeout via AbortController. If the request fails or returns source "fallback", show a badge "демо-режим: ответ по шаблону" — and when fetch fails entirely, build a local fallback in src/api/fallback.ts (keyword-based template: detects words like бот/1С/CRM/звонок/парсер/сайт and returns generic but sensible questions/risks/architecture/estimate). The backend itself will be added in a later task — just put the client in src/api/client.ts.
- "AI Workflow": content comes from src/content/workflow.ts (typed). For now put placeholder structure with these headings, I will fill real data later: Инструменты и модели; Плагины / MCP / скиллы; Что делегировано AI; Как ставились задачи и контекст; Ключевые промпты; Как проверялось; Где AI ошибался; Что переписано вручную; Время по этапам; Токены. Include a link "Полный лог — AI_WORKLOG.md в репозитории".
- "Стек": content from src/content/stack.ts: Frontend (Vite + TypeScript без фреймворка — сценарий маленький, фреймворк не нужен), Логика (чистая state machine, отделена от рендера, покрыта тестами), Backend (одна serverless-функция на Python на Vercel — ключ OpenRouter только в env сервера), LLM (OpenRouter, бесплатная модель из env), Тесты (Vitest, pytest), Хостинг (Vercel), AI/IDE (Cursor Agent: модели Grok 4.7 / Composer 2.5; архитектура и ревью — AI-ассистент-архитектор под руководством Михаила). Honest note: «Я не фронтендер: React/TypeScript не мой основной стек. Стек выбрал и спроектировал я, фронтенд-код писал AI-агент под моим ревью — ровно так, как я работаю на проектах».
- "Контакты": placeholders "Telegram: @TODO", "Email: TODO" (do not invent real contacts).

Also: index.html with proper meta viewport, title, description, favicon as inline SVG emoji. package.json scripts: dev, build (tsc --noEmit && vite build), preview, test (vitest run). .gitignore (node_modules, dist, .env, .env.*, !.env.example, .vercel, __pycache__). Keep code clean and small; no dead code. Don't create README or AI_WORKLOG yet. Do not commit.
```
</details>

<details><summary>Этап 2 — backend, тесты, README (grok-4.7-medium)</summary>

```text
Continue the project in this repo (read the existing src/ first, only the files you need). Task: add the serverless backend and docs. Do not ask questions. At the end run 'npm run build', 'npm test' and 'python -m pytest -q' and fix until all pass. Do not commit.

1) api/decompose.py — Vercel Python serverless function (class handler(BaseHTTPRequestHandler) as Vercel expects). Keep logic in a separate importable module api/_lib/decompose_core.py (pure functions + one async/sync httpx call) so it is testable; decompose.py only does HTTP parsing/response.
- POST JSON {task: string}. Validate: non-empty, max 1000 chars after strip -> 400 with {error}. Only POST (and OPTIONS) allowed, else 405.
- Basic rate limit: in-memory per-IP (X-Forwarded-For first IP) sliding window, 5 requests / 60 s -> 429 {error, fallback}. Note in a comment that in-memory limits are per-instance (fine for this scale).
- If env OPENROUTER_API_KEY is absent -> return 200 with a scripted fallback (same keyword-based logic as src/api/fallback.ts, port it to Python) with source 'fallback'.
- Else call https://openrouter.ai/api/v1/chat/completions with httpx, timeout 20 s, headers Authorization Bearer, HTTP-Referer from env APP_URL (optional), X-Title 'Why work with Mikhail'. Model = env OPENROUTER_MODEL or 'z-ai/glm-5.3:free'; if that call fails (non-2xx or timeout or invalid JSON), retry once with 'openrouter/free'. System prompt (Russian): you are a tech lead of a business-process automation team; decompose the client's task; reply ONLY with JSON of schema {questions: string[3-5], risks: string[3-5], architecture: string (<= 400 chars, simplest working solution), estimate: {agent, human, waits, total}} where estimate is split into AI agent time, human (tech lead) time, waits for client, real delivery date. Use response_format {'type':'json_object'}. Parse the content robustly (strip markdown code fences, find first {...}), validate shape, truncate long strings/lists. If everything fails -> fallback with source 'fallback' (never 500 with a stack trace; log the error type only, never log the key or the user task).
- Response: {source: 'llm', model, questions, risks, architecture, estimate} or fallback shape. Content-Type application/json; charset utf-8. No CORS needed (same origin).
- requirements.txt at repo root: httpx (pinned minor version). Vercel config vercel.json only if needed (framework vite, output dist; api/*.py picked up automatically) — keep minimal.
- Make sure the frontend client (src/api/client.ts) matches this contract including 429 handling (show 'Слишком много запросов, попробуйте через минуту' and the local fallback).

2) tests/test_decompose.py — pytest with respx mocking httpx: no key -> fallback; valid LLM JSON -> llm source; fenced JSON parsed; primary model 500 -> fallback model used; both fail -> fallback; validation 400 for empty and >1000 chars; rate limit 429 on 6th request. requirements-dev.txt: pytest, respx. Add pytest config (pyproject.toml [tool.pytest.ini_options] or pytest.ini) so imports from api/_lib work.

3) .env.example with OPENROUTER_API_KEY=, OPENROUTER_MODEL=z-ai/glm-5.3:free, APP_URL= (no real values).

4) README.md (Russian, short): что это, концепция, структура проекта, локальный запуск (npm i, npm run dev; for the API: 'vercel dev' or the frontend works in demo fallback mode without backend), тесты, деплой на Vercel (import repo, set env OPENROUTER_API_KEY / OPENROUTER_MODEL in Vercel settings), безопасность (ключ только в env сервера, .env в .gitignore, лимиты ввода и запросов). Mention AI_WORKLOG.md (it will be added separately; do not create it).

5) For local preview without Vercel, add a tiny Vite dev middleware ONLY if simple; otherwise skip — the client fallback covers it.


IMPORTANT: do NOT start any dev/preview/http servers and do not install anything globally or with admin rights (no winget/msi/choco, no global npm -g). Only run build/test commands. pip install only into a local venv: python -m venv .venv; .venv\Scripts\pip install -r requirements-dev.txt -r requirements.txt (and add .venv to .gitignore).
```
</details>

<details><summary>Этап 3 — правки по ревью (composer-2.5)</summary>

```text
Small review fixes in this repo (read only the files you need: src/scenario/engine.ts, src/scenario/types.ts, src/ui/game.ts, src/main.ts, src/styles.css, tests/engine.test.ts). Do NOT start any dev/preview/http servers, do not install anything. At the end run npm run build and npm test and fix until both pass. Do not commit.

1) Review finding: the good option is ALWAYS choice 01, so the game is trivially predictable. Shuffle the display order of choices per game: createGame(scenarioId, seed?) stores a choiceOrder (per stage: array of choice ids) in GameState, generated with a tiny seeded PRNG (mulberry32) from the seed; seed defaults to a random number. Engine stays pure given the seed. UI renders choices in state order; numbering 01/02/03 follows display order. Add tests: same seed -> same order; order is a permutation of the stage choices; across seeds 1..50 the good option is not always first.
2) Mobile (<= 480px): the top nav currently scrolls horizontally and cuts off 'AI Workflow'. Make nav items wrap to two rows (flex-wrap, smaller padding) so all 5 are visible without horizontal scroll at 360px width.
3) On the game screen the stage title is shown twice (kicker 'Этап N из 5 · Title' and the h1 'Title'). Keep kicker as 'Этап N из 5' only.
```
</details>

## 15:59–16:05 — Контакты и публикация

Михаил прислал реальные контакты и одобрил публичный репозиторий. Заглушки `@TODO` / `TODO` на экране «Контакты» заменены на кликабельные ссылки Telegram (https://t.me/thetheserthuserwar) и email (mailto). Правка сделана без Cursor Agent: короткий точечный edit ассистентом-архитектором, затем `npm run build`, Vitest и pytest. Публикация: создать `Thuser0/mox-why-me` через уже авторизованный `gh` на ПК Михаила и запушить ветку main/master.

## 16:05–16:10 — деплой на Vercel (CLI), фикс зависимостей httpx в pyproject.toml

Сделано ассистентом-архитектором (Grok Bot), не Cursor Agent. Приложение задеплоено на Vercel из отдельной копии через CLI, без интеграции с GitHub: https://mox-why-me.vercel.app. На первом деплое `/api/decompose` отвечал 500: Vercel ставит Python-зависимости из `pyproject.toml`, а `httpx` был указан только в `requirements.txt`. Исправлено добавлением блока `[project]` с `dependencies = ["httpx==0.28.1"]` в `pyproject.toml`; та же правка перенесена в этот репозиторий. В README добавлена ссылка на живую версию.


## 17:12–18:30 — Редизайн в игру «Нужно было вчера»

Михаил: текущая версия читается как «просто ИИ-сайт», а MOX просит игру/симулятор, где причины видны через механику. План одобрен в 17:12.

**Ассистент-архитектор (Grok Bot):**
- Выбор бесплатной модели: по одному запросу к 7 текущим `:free` моделям OpenRouter (русский + валидный JSON). `z-ai/glm-5.3:free`, `gemma-4-*` и `glm-latest` вернули 429; `nemotron-3.5-*` и `muse-ember` без `reasoning.effort=low` вернули пустой ответ (весь лимит ушёл на рассуждения). Итог: основная `meta/muse-ember-1.1:free` (~7 с, JSON ок, русский), запасная `nvidia/nemotron-3.5-super-vl:free` (~13 с), дальше скриптовые сценарии.
- Спецификация игры и контракт API (структурированный JSON: узлы, связи, риски, вопросы, оценка, смена требования и дифф), промпты для агента, ревью, коммиты, деплой.
- 17:38 Михаил попросил уйти от «ИИ-шного» вида (тёмный неон, градиенты, эмодзи) — второй проход переводит визуал в тетрадь/доску техлида.

**Cursor Agent:**
- 17:16–17:55, `grok-4.7-high` (~39 мин): механика игры (атака клиентов, живая схема, жуки-риски, оценка полосами, босс-файт с диффом, финал со статистикой из этого файла, HUD трёх причин), новый `/api/decompose` с валидацией схемы, проверкой доли кириллицы ≥ 0.5, цепочкой «основная модель → запасная → скриптовый сценарий», общий `api/_lib/scenarios.json` для сервера и оффлайн-режима браузера. Тесты: Vitest 14, pytest 19.
- 17:55–18:28, `grok-4.7-high` (~33 мин): визуальный язык «инженерная тетрадь» — бумага с сеткой, маркерные штрихи (`src/ui/sketch.ts`, свой seeded-jitter без зависимостей), стикеры запросов и рисков, зачёркивание, штамп «ОЦЕНЕНО», рукописные пометки, без эмодзи и свечения. Тесты: Vitest 20, pytest 19, `npm run build` ок.

## Сборка «Невозможный заказчик»

- Кто: Cursor agent, модель grok-4.7-high.
- Длительность: ~24 мин (00:25–00:50 МСК, 15.12.2026).
- Тесты: Vitest 18, pytest 15, npm run build ок.
- Что сделано: сценарий `data/scenario.json` встроен в эту игру (три старта, семь ходов, босс, ТЗ, четыре причины). Свободный текст по-прежнему идёт в `/api/decompose`: ключевые слова, живая модель, затем заготовка. Dev-сервер не запускался.

## Сборка: цепочка моделей, схема на финале, тег NDA

- Кто: Cursor agent, модель grok-4.7-high.
- Длительность: ~52 мин двумя проходами (11:45–12:08 и 12:09–12:38 МСК, 15.12.2026).
- Тесты: Vitest 22, pytest 17, npm run build ок.
- Что сделано: цепочка OpenRouter расширена переменной `OPENROUTER_MODELS` (после основной и запасной модели). На финале схема — ступица вокруг ядра: блоки по секторам, штамп «НОВОЕ» на узлах последнего хода и легенда типов, как решил владелец. В «Где уже делал» тег пишется как «(клиент под NDA)», без лишних пробелов внутри скобок.

## Сборка: ретро пиксельный постер и схема финала

- Кто: Cursor agent.
- Длительность: __BUILD_DURATION__
- Тесты: __BUILD_TESTS__
- Что сделано: весь интерфейс «Невозможный заказчик» переведён с тетради на ретро пиксельный постер по референсам владельца (рваные цветные полосы, Pixelify Sans, стикеры с булавкой, чёрная кнопка, пиксельный декор). Схема финала: узлы не наезжают друг на друга, viewBox включает обводку и штамп «НОВОЕ», рёбра обходят чужие блоки, на узком экране отдельная портретная раскладка без горизонтальной прокрутки.
