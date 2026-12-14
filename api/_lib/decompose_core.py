"""Разложение задачи: проверка ввода, лимит, OpenRouter и шаблон без ключа."""

from __future__ import annotations

import json
import logging
import os
import re
import time
from collections.abc import Mapping
from typing import Any

import httpx

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
DEFAULT_MODEL = "z-ai/glm-5.3:free"
FALLBACK_MODEL = "openrouter/free"
TIMEOUT_SECONDS = 20.0
BODY_LIMIT = 16_384
TASK_LIMIT = 1000
WINDOW_SECONDS = 60.0
MAX_REQUESTS = 5

SYSTEM_PROMPT = (
    "Ты техлид команды автоматизации бизнес-процессов. Разложи задачу клиента. "
    "Ответь ТОЛЬКО JSON, без пояснений и без markdown. "
    "Схема: "
    '{"questions": ["от 3 до 5 коротких вопросов"], '
    '"risks": ["от 3 до 5 коротких рисков"], '
    '"architecture": "самое простое рабочее решение, не длиннее 400 символов", '
    '"estimate": {"agent": "время AI-агента", "human": "время человека (техлида)", '
    '"waits": "ожидание клиента", "total": "реальный срок сдачи"}}. '
    "questions и risks — массивы строк длиной от 3 до 5. "
    "architecture — одна строка не длиннее 400 символов: минимальный контур, который закрывает задачу. "
    "estimate делится на время AI-агента, время техлида, ожидание ответов клиента и реальный срок сдачи."
)

# Счётчики живут в памяти процесса и у каждого инстанса свои.
# На этом масштабе отдельное хранилище не нужно.
_hits: dict[str, list[float]] = {}
_logger = logging.getLogger("decompose")


class UpstreamError(Exception):
    """OpenRouter ответил не-2xx. В сообщение ничего не кладём."""


def log_failure(exc: BaseException) -> None:
    _logger.warning("%s", type(exc).__name__)


def reset_rate_limit() -> None:
    _hits.clear()


def fallback_decompose(task: str) -> dict[str, Any]:
    kind = _detect(task)
    template = _TEMPLATES[kind]
    return {
        "source": "fallback",
        "questions": list(template["questions"]),
        "risks": list(template["risks"]),
        "architecture": template["architecture"],
        "estimate": dict(template["estimate"]),
    }


def process(
    method: str,
    body: bytes,
    headers: Mapping[str, str] | None = None,
    *,
    env: Mapping[str, str] | None = None,
    remote_ip: str | None = None,
) -> tuple[int, dict[str, Any]]:
    method_name = (method or "").upper()
    if method_name == "OPTIONS":
        return 204, {}
    if method_name != "POST":
        return 405, {"error": "Метод не поддерживается"}

    task, error = _parse_task(body)
    if error or task is None:
        return 400, {"error": error or "Нужен JSON с текстовым полем task"}

    if not _allow(client_ip(headers or {}, remote_ip)):
        return 429, {
            "error": "Слишком много запросов, попробуйте через минуту",
            "fallback": fallback_decompose(task),
        }

    settings = env if env is not None else os.environ
    try:
        return 200, run_decompose(task, settings)
    except Exception as exc:
        log_failure(exc)
        return 200, fallback_decompose(task)


def run_decompose(task: str, env: Mapping[str, str]) -> dict[str, Any]:
    api_key = (env.get("OPENROUTER_API_KEY") or "").strip()
    if not api_key:
        return fallback_decompose(task)

    primary = (env.get("OPENROUTER_MODEL") or "").strip() or DEFAULT_MODEL
    app_url = (env.get("APP_URL") or "").strip() or None
    models = [primary] if primary == FALLBACK_MODEL else [primary, FALLBACK_MODEL]
    for model in models:
        try:
            raw = request_completion(api_key, model, task, app_url)
            parsed = normalize_result(raw, model)
            if parsed is None:
                raise ValueError("shape")
            return parsed
        except Exception as exc:
            log_failure(exc)
    return fallback_decompose(task)


def request_completion(api_key: str, model: str, task: str, app_url: str | None) -> dict[str, Any]:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "X-Title": "Why work with Mikhail",
    }
    if app_url:
        headers["HTTP-Referer"] = app_url
    response = httpx.post(
        OPENROUTER_URL,
        headers=headers,
        json={
            "model": model,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": task},
            ],
            "response_format": {"type": "json_object"},
        },
        timeout=TIMEOUT_SECONDS,
    )
    if response.status_code < 200 or response.status_code >= 300:
        raise UpstreamError()
    try:
        payload = response.json()
    except json.JSONDecodeError as exc:
        raise ValueError("invalid json") from exc
    content = _message_content(payload)
    parsed = parse_content(content)
    if parsed is None:
        raise ValueError("invalid json")
    return parsed


def parse_content(content: str) -> dict[str, Any] | None:
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", content, re.IGNORECASE)
    blob = fenced.group(1) if fenced else content
    parsed = _first_object(blob)
    if parsed is None and blob is not content:
        parsed = _first_object(content)
    return parsed


def normalize_result(raw: dict[str, Any], model: str) -> dict[str, Any] | None:
    questions = _take_strings(raw.get("questions"), 3, 5, 300)
    risks = _take_strings(raw.get("risks"), 3, 5, 300)
    if questions is None or risks is None:
        return None
    architecture = raw.get("architecture")
    if not isinstance(architecture, str):
        return None
    architecture = _clip(architecture, 400)
    if not architecture:
        return None
    estimate = raw.get("estimate")
    if not isinstance(estimate, dict):
        return None
    normalized: dict[str, str] = {}
    for key in ("agent", "human", "waits", "total"):
        value = estimate.get(key)
        if not isinstance(value, str):
            return None
        clipped = _clip(value, 200)
        if not clipped:
            return None
        normalized[key] = clipped
    return {
        "source": "llm",
        "model": model,
        "questions": questions,
        "risks": risks,
        "architecture": architecture,
        "estimate": normalized,
    }


def client_ip(headers: Mapping[str, str], remote_ip: str | None) -> str:
    forwarded = _header(headers, "x-forwarded-for")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    if remote_ip and remote_ip.strip():
        return remote_ip.strip()
    return "unknown"


def _allow(ip: str) -> bool:
    now = time.monotonic()
    cutoff = now - WINDOW_SECONDS
    recent = [stamp for stamp in _hits.get(ip, ()) if stamp > cutoff]
    if len(recent) >= MAX_REQUESTS:
        _hits[ip] = recent
        return False
    recent.append(now)
    _hits[ip] = recent
    return True


def _parse_task(body: bytes) -> tuple[str | None, str | None]:
    if len(body) > BODY_LIMIT:
        return None, "Слишком большое тело запроса"
    try:
        payload = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None, "Нужен JSON с текстовым полем task"
    if not isinstance(payload, dict):
        return None, "Нужен JSON с текстовым полем task"
    task = payload.get("task")
    if not isinstance(task, str):
        return None, "Нужен JSON с текстовым полем task"
    task = task.strip()
    if not task:
        return None, "Задача не должна быть пустой"
    if len(task) > TASK_LIMIT:
        return None, "Задача длиннее 1000 символов"
    return task, None


def _header(headers: Mapping[str, str], name: str) -> str:
    target = name.lower()
    for key, value in headers.items():
        if str(key).lower() == target and isinstance(value, str) and value.strip():
            return value
    return ""


def _message_content(payload: object) -> str:
    if not isinstance(payload, dict):
        raise ValueError("invalid json")
    choices = payload.get("choices")
    if not isinstance(choices, list) or not choices or not isinstance(choices[0], dict):
        raise ValueError("invalid json")
    message = choices[0].get("message")
    if not isinstance(message, dict):
        raise ValueError("invalid json")
    content = message.get("content")
    if isinstance(content, str) and content.strip():
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for part in content:
            if isinstance(part, str):
                parts.append(part)
            elif isinstance(part, dict) and isinstance(part.get("text"), str):
                parts.append(part["text"])
        joined = "".join(parts).strip()
        if joined:
            return joined
    raise ValueError("invalid json")


def _first_object(text: str) -> dict[str, Any] | None:
    start = text.find("{")
    if start < 0:
        return None
    depth = 0
    in_string = False
    escaped = False
    for index in range(start, len(text)):
        char = text[index]
        if in_string:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
            continue
        if char == '"':
            in_string = True
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                try:
                    value = json.loads(text[start : index + 1])
                except json.JSONDecodeError:
                    return None
                return value if isinstance(value, dict) else None
    return None


def _clip(text: str, limit: int) -> str:
    cleaned = text.strip()
    if len(cleaned) <= limit:
        return cleaned
    if limit < 1:
        return ""
    trimmed = cleaned[: limit - 1].rstrip()
    return f"{trimmed}…"


def _take_strings(value: object, minimum: int, maximum: int, item_limit: int) -> list[str] | None:
    if not isinstance(value, list):
        return None
    items: list[str] = []
    for entry in value:
        if len(items) == maximum:
            break
        if not isinstance(entry, str):
            continue
        clipped = _clip(entry, item_limit)
        if clipped:
            items.append(clipped)
    if len(items) < minimum:
        return None
    return items


def _detect(task: str) -> str:
    text = task.lower()
    if re.search(r"звон|голос|обзвон|робот", text):
        return "call"
    if re.search(r"бот|telegram|телеграм", text):
        return "bot"
    if re.search(r"1с|1c", text):
        return "onec"
    if re.search(r"crm|амо|amo|битрикс", text):
        return "crm"
    if re.search(r"парсер|парс", text):
        return "parser"
    if re.search(r"сайт|лендинг", text):
        return "site"
    return "generic"


_TEMPLATES: dict[str, dict[str, Any]] = {
    "bot": {
        "questions": [
            "Какие сценарии бот закрывает сам, а где обязан позвать человека?",
            "Какая оплата и что делать, если платёж завис или его вернули?",
            "В какую CRM падает диалог и какие поля обязательны?",
            "Кто выдаёт токен бота и ключ платёжки, и где они будут жить?",
        ],
        "risks": [
            "Секрет в коде или в чате — это доступ к боту и к деньгам.",
            "«Всё само» без границ расползается в возвраты, промокоды и исключения.",
            "Вебхук оплаты без идемпотентности списывает дважды.",
        ],
        "architecture": (
            "Один сервис на aiogram 3: диалог, вебхук оплаты и запись в CRM. "
            "Отдельный кластер здесь не нужен. Секреты — только в env на сервере."
        ),
        "estimate": {
            "agent": "6–10 часов на хендлеры и каркас",
            "human": "1 день на оплату, CRM и ревью",
            "waits": "2–4 дня, если доступы и правила оплаты придут не сразу",
            "total": "1–2 недели",
        },
    },
    "onec": {
        "questions": [
            "Какие документы едут из 1С в CRM, а какие статусы — обратно?",
            "Что считается источником правды, если записи разошлись?",
            "Кто подтвердит сопоставление справочников?",
            "Как повторяем обмен, если 1С или CRM не ответили?",
        ],
        "risks": [
            "Пароль 1С в скрипте утекает вместе с репозиторием.",
            "Выгрузка «всего» тащит черновики и тестовых контрагентов.",
            "Без идемпотентности один заказ создаётся в CRM несколько раз.",
        ],
        "architecture": (
            "Один скрипт или сценарий n8n: выгрузка из 1С, вебхук в CRM, повтор при ошибке. "
            "Шина и Kubernetes для двух систем — лишние."
        ),
        "estimate": {
            "agent": "1 день на преобразование",
            "human": "2 дня на сопоставление справочников и ошибки",
            "waits": "несколько дней, пока заказчик пришлёт справочники и примеры",
            "total": "около 2 недель, не «вчера»",
        },
    },
    "crm": {
        "questions": [
            "Какая CRM и какие сущности трогаем: сделки, контакты, задачи?",
            "Откуда приходят данные и кто имеет право их менять?",
            "Что делаем с дублями и неполными карточками?",
            "Какие поля нельзя затирать при повторной записи?",
        ],
        "risks": [
            "Прямая запись без проверки затирает ручные правки менеджера.",
            "Ключ API в коде становится ключом от всех сделок.",
            "Без журнала ошибок сбой обмена замечают по жалобе, не по логу.",
        ],
        "architecture": (
            "Один сервис или сценарий n8n с вебхуком и повторной отправкой. "
            "Отдельный микросервис на каждое поле CRM не нужен."
        ),
        "estimate": {
            "agent": "полдня–день на черновик интеграции",
            "human": "день на поля, дубли и ревью",
            "waits": "доступы и примеры живых сделок",
            "total": "около 1 недели",
        },
    },
    "call": {
        "questions": [
            "Кого можно звонить, а кто в базе случайно?",
            "Какой скрипт и что робот не имеет права обещать?",
            "Где хранится запись и что из неё уходит во внешнюю модель?",
            "Как человек перехватывает трубку и как робот останавливается?",
        ],
        "risks": [
            "Сырой разговор во внешней LLM — это утечка персональных данных.",
            "Обзвон «всей базы» задевает сотрудников, отказников и сам номер заказчика.",
            "Нет стоп-фразы — робот продолжает говорить, когда его просят остановиться.",
        ],
        "architecture": (
            "Один контур: телефония (Asterisk), распознавание и синтез (SpeechKit), "
            "LLM только после маскирования ПДн. Записи остаются в контуре РФ."
        ),
        "estimate": {
            "agent": "1 день на сценарий диалога",
            "human": "2–3 дня на телефонию, речь, маскирование и прослушку краёв",
            "waits": "скрипт, стоп-фразы и чистая база — как пришлют",
            "total": "около 2 недель",
        },
    },
    "parser": {
        "questions": [
            "Какие поля нужны на выходе и куда они ложатся?",
            "Источник стабильный или вёрстка и доступ меняются?",
            "Как часто запускаем и что делать, если страница не открылась?",
            "Есть ли персональные данные, которые нельзя тащить наружу?",
        ],
        "risks": [
            "Хрупкий селектор ломается от чужой правки вёрстки.",
            "Парсер без лимита забирает лишнее, включая персональные данные.",
            "Нет повторной попытки — один таймаут оставляет дыру в данных.",
        ],
        "architecture": (
            "Один скрипт с явными полями, повтором и журналом ошибок. "
            "Отдельная платформа сбора под один источник — лишняя."
        ),
        "estimate": {
            "agent": "полдня на первый проход",
            "human": "день на краевые страницы и устойчивость",
            "waits": "если доступ закрыт или вёрстка неизвестна — дольше кода",
            "total": "3–7 дней",
        },
    },
    "site": {
        "questions": [
            "Что человек должен сделать на сайте: оставить заявку, оплатить, прочитать?",
            "Откуда тексты и кто их утверждает?",
            "Куда падает заявка и кто её видит?",
            "Что считаем готовым: страница, форма, аналитика?",
        ],
        "risks": [
            "Тексты «потом» держат запуск дольше вёрстки.",
            "Форма без проверки и без адресата собирает заявки в пустоту.",
            "Лишняя админка под одну страницу растягивает срок.",
        ],
        "architecture": (
            "Одна статическая страница или короткий сервис: форма и отправка туда, где заявку уже ждут. "
            "Конструктор платформы под лендинг не нужен."
        ),
        "estimate": {
            "agent": "полдня на каркас",
            "human": "день на форму, правки и проверку",
            "waits": "тексты и замечания заказчика",
            "total": "около недели",
        },
    },
    "generic": {
        "questions": [
            "Что именно должно измениться в работе людей после запуска?",
            "Какие системы уже есть и кто хозяин данных?",
            "Где проходит граница: что делает программа, а что остаётся человеку?",
            "Какой срок честный, если заложить ваши ответы, а не только написание кода?",
        ],
        "risks": [
            "Задача без границ расползается после первого показа.",
            "Секреты и персональные данные легко уезжают в код или во внешнюю модель.",
            "Релиз без бэкапа и без ревью превращает черновик в прод.",
        ],
        "architecture": (
            "Сначала вопросы и самый маленький контур, который закрывает задачу: один сервис, скрипт или n8n. "
            "Микросервисы на Kubernetes — только если без них правда нельзя."
        ),
        "estimate": {
            "agent": "несколько часов на черновик",
            "human": "день на ревью и края",
            "waits": "ваши ответы обычно длиннее кода",
            "total": "ориентир 1–2 недели, точный срок — после вопросов",
        },
    },
}
