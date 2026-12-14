"""Разложение задачи: проверка ввода, лимит, OpenRouter и запасной сценарий."""

from __future__ import annotations

import json
import logging
import os
import re
import time
from collections.abc import Mapping
from pathlib import Path
from typing import Any

import httpx

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
DEFAULT_MODEL = "meta/muse-ember-1.1:free"
FALLBACK_MODEL = "nvidia/nemotron-3.5-super-vl:free"
CALL_TIMEOUT = 25.0
TOTAL_BUDGET = 52.0
BODY_LIMIT = 16_384
TASK_LIMIT = 1000
WINDOW_SECONDS = 60.0
MAX_REQUESTS = 5
CYRILLIC_MIN = 0.5

LABEL_LIMIT = 40
SUMMARY_LIMIT = 360
EDGE_LABEL_LIMIT = 24
RISK_TITLE_LIMIT = 80
RISK_BODY_LIMIT = 220
QUESTION_LIMIT = 220
ESTIMATE_LIMIT = 80
CHANGE_LIMIT = 200
REPLY_LIMIT = 600

NODE_TYPES = {"source", "integration", "queue", "storage", "llm", "target", "ui"}
META_KEYS = {"id", "client", "emoji", "urgency", "request"}
_SLUG_RE = re.compile(r"[a-z][a-z0-9-]{0,31}")
_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_PHONE_RE = re.compile(r"\+?\d(?:[\s\-()]?\d){9,}")

SYSTEM_PROMPT = """Ты старший техлид агентства автоматизации бизнес-процессов (CRM, ERP, 1С, Bitrix24, amoCRM, боты, LLM-агенты).
Клиент прислал сырой запрос. Спроектируй самый простой рабочий контур: скрипт, один сервис или n8n. Не предлагай микросервисы и Kubernetes, если без них можно обойтись.

Ответь ТОЛЬКО на русском языке и ТОЛЬКО одним JSON-объектом. Без markdown, без пояснений до или после JSON.
Персональные данные (телефоны, почта, ФИО, номера документов) маскируй и никогда не повторяй.

Схема:
{"summary":"одно предложение","nodes":[{"id":"slug","label":"до 40 символов","type":"source|integration|queue|storage|llm|target|ui"}],"edges":[{"from":"id","to":"id","label":"коротко"}],"risks":[{"title":"риск","mitigation":"что делаем","node":"id или null"}],"questions":["вопрос","ещё вопрос"],"estimate":{"agent":"~2 ч","misha":"1 ч","waits":"1–2 дня (доступы)","real_date":"через 3 дня","agent_h":2,"misha_h":1,"waits_h":16,"total_h":19},"change_request":"фраза клиента в середине проекта","after_change":{"add_nodes":[{"id":"xlsx","label":"Утренний Excel","type":"storage"}],"remove_node_ids":[],"add_edges":[{"from":"crm","to":"xlsx","label":"утро"}],"remove_edges":[],"estimate":{"agent":"~6 ч","misha":"1 ч","waits":"2–3 дня (доступы)","real_date":"через 4 дня","agent_h":6,"misha_h":1,"waits_h":40,"total_h":47},"client_reply":"вежливый честный ответ: что изменилось, новый срок и один уточняющий вопрос"}}

Ограничения:
- nodes от 3 до 8. id — латиница, цифры и дефис. type только из списка.
- edges минимум 2, from и to существуют.
- risks от 2 до 4, questions от 2 до 3.
- Оценка реалистична для скорости AI-агента: на типичную задачу агент тратит от 10 минут до 3 часов. waits — ожидание доступов и согласований клиента, не часы кодинга.
- change_request — правдоподобная смена требования словами клиента.
- client_reply — честный вежливый ответ по-русски с вопросом и новым сроком. Не обещай «сделаем за вечер», если ждут доступы.

Пример:
{"summary":"Заказы из 1С падают в CRM одним сценарием с очередью.","nodes":[{"id":"onec","label":"1С: заказы","type":"source"},{"id":"flow","label":"Сценарий обмена","type":"integration"},{"id":"crm","label":"Сделки CRM","type":"target"}],"edges":[{"from":"onec","to":"flow","label":"выгрузка"},{"from":"flow","to":"crm","label":"сделка"}],"risks":[{"title":"Дубль заказа","mitigation":"Идемпотентный ключ номера 1С","node":"flow"},{"title":"Пароль в коде","mitigation":"Секрет только в env сервера","node":"onec"}],"questions":["Какие документы едут в CRM?","Что делать, если записи разошлись?"],"estimate":{"agent":"~2 ч","misha":"1 ч","waits":"1–2 дня (доступы)","real_date":"через 3 дня","agent_h":2,"misha_h":1,"waits_h":16,"total_h":19},"change_request":"А ещё нужна выгрузка в Excel каждое утро","after_change":{"add_nodes":[{"id":"xlsx","label":"Утренний Excel","type":"storage"}],"remove_node_ids":[],"add_edges":[{"from":"crm","to":"xlsx","label":"утро"}],"remove_edges":[],"estimate":{"agent":"~6 ч","misha":"1 ч","waits":"2–3 дня (доступы)","real_date":"через 4 дня","agent_h":6,"misha_h":1,"waits_h":40,"total_h":47},"client_reply":"Утренний Excel добавлю в тот же контур: это ещё около 4 часов агента и день на ваш шаблон колонок. Какие колонки и кому отправлять файл? Честный срок — через 4 дня, не завтра."}}
"""

# Счётчики живут в памяти процесса: у каждого инстанса свои. На этом масштабе хранилище не нужно.
_hits: dict[str, list[float]] = {}
_logger = logging.getLogger("decompose")
_DATA = json.loads(Path(__file__).resolve().with_name("scenarios.json").read_text(encoding="utf-8"))


class UpstreamError(Exception):
    """OpenRouter ответил не-2xx. В сообщение ничего не кладём."""


def log_failure(exc: BaseException) -> None:
    _logger.warning("%s", type(exc).__name__)


def reset_rate_limit() -> None:
    _hits.clear()


def cyrillic_share(text: str) -> float:
    letters = [char for char in text if char.isalpha()]
    if not letters:
        return 0.0
    cyrillic = sum(1 for char in letters if 0x0400 <= ord(char) <= 0x04FF)
    return cyrillic / len(letters)


def mask_personal(text: str) -> str:
    masked = _EMAIL_RE.sub("[скрыто]", text)
    return _PHONE_RE.sub("[скрыто]", masked)


def fallback_decompose(request: str, preset_id: str | None = None) -> dict[str, Any]:
    preset = _preset_by_id(preset_id)
    if preset is not None:
        return _with_source(_body(preset))
    text = " ".join((request or "").split()).strip() or "задача клиента"
    short = _clip(mask_personal(text), 80)
    return _with_source(_fill(_clone(_DATA["generic"]), short))


def safe_fallback(request: str, preset_id: str | None = None) -> dict[str, Any]:
    try:
        return fallback_decompose(request, preset_id)
    except Exception as exc:
        log_failure(exc)
        return json.loads(json.dumps(_EMERGENCY))


def process(
    method: str,
    body: bytes,
    headers: Mapping[str, str] | None = None,
    *,
    env: Mapping[str, str] | None = None,
    remote_ip: str | None = None,
) -> tuple[int, dict[str, Any]]:
    try:
        return _process(method, body, headers, env=env, remote_ip=remote_ip)
    except Exception as exc:
        log_failure(exc)
        return 200, safe_fallback("", None)


def run_decompose(request: str, env: Mapping[str, str], preset_id: str | None = None) -> dict[str, Any]:
    api_key = (env.get("OPENROUTER_API_KEY") or "").strip()
    if not api_key:
        return safe_fallback(request, preset_id)
    models = _models(env)
    app_url = (env.get("APP_URL") or "").strip() or None
    started = time.monotonic()
    for model in models:
        left = TOTAL_BUDGET - (time.monotonic() - started)
        if left < 2:
            break
        try:
            raw = request_completion(api_key, model, request, app_url, min(CALL_TIMEOUT, left))
            parsed = normalize_result(raw, model)
            if parsed is None:
                raise ValueError("shape")
            return parsed
        except Exception as exc:
            log_failure(exc)
    return safe_fallback(request, preset_id)


def request_completion(
    api_key: str,
    model: str,
    request: str,
    app_url: str | None,
    timeout: float,
) -> dict[str, Any]:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "X-Title": "Nuzhno bylo vchera",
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
                {"role": "user", "content": _user_message(request)},
            ],
            "max_tokens": 5000,
            "temperature": 0.4,
            "reasoning": {"effort": "low", "exclude": True},
            "response_format": {"type": "json_object"},
        },
        timeout=httpx.Timeout(timeout),
    )
    if response.status_code < 200 or response.status_code >= 300:
        raise UpstreamError()
    try:
        payload = response.json()
    except json.JSONDecodeError as exc:
        raise ValueError("invalid json") from exc
    return _require_object(parse_content(_message_content(payload)))


def parse_content(content: str) -> dict[str, Any] | None:
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", content, re.IGNORECASE)
    blob = fenced.group(1) if fenced else content
    parsed = _first_object(blob)
    if parsed is None and blob is not content:
        parsed = _first_object(content)
    return parsed


def normalize_result(raw: dict[str, Any], model: str) -> dict[str, Any] | None:
    summary = _text(raw.get("summary"), SUMMARY_LIMIT)
    change_request = _text(raw.get("change_request"), CHANGE_LIMIT)
    if not summary or not change_request:
        return None
    nodes, id_map = _nodes(raw.get("nodes"), 8)
    if len(nodes) < 3:
        return None
    edges = _edges(raw.get("edges"), id_map, {node["id"] for node in nodes})
    if len(edges) < 2:
        return None
    known = {node["id"] for node in nodes}
    risks = _risks(raw.get("risks"), id_map, known)
    questions = _questions(raw.get("questions"))
    estimate = _estimate(raw.get("estimate"))
    if risks is None or questions is None or estimate is None:
        return None
    after = _after_change(raw.get("after_change"), id_map, known)
    if after is None:
        return None
    result = {
        "summary": summary,
        "nodes": nodes,
        "edges": edges,
        "risks": risks,
        "questions": questions,
        "estimate": estimate,
        "change_request": change_request,
        "after_change": after,
    }
    if cyrillic_share(_human_blob(result)) < CYRILLIC_MIN:
        return None
    return {"source": "llm", "model": model, **result}


def client_ip(headers: Mapping[str, str], remote_ip: str | None) -> str:
    forwarded = _header(headers, "x-forwarded-for")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    if remote_ip and remote_ip.strip():
        return remote_ip.strip()
    return "unknown"


def _process(
    method: str,
    body: bytes,
    headers: Mapping[str, str] | None,
    *,
    env: Mapping[str, str] | None,
    remote_ip: str | None,
) -> tuple[int, dict[str, Any]]:
    method_name = (method or "").upper()
    if method_name == "OPTIONS":
        return 204, {}
    if method_name != "POST":
        return 405, {"error": "Метод не поддерживается"}
    request, preset_id, error = _parse_body(body)
    if error or request is None:
        return 400, {"error": error or "Нужен JSON с текстовым полем request"}
    if not _allow(client_ip(headers or {}, remote_ip)):
        return 429, {
            "error": "Слишком много запросов, попробуйте через минуту",
            "fallback": safe_fallback(request, preset_id),
        }
    settings = env if env is not None else os.environ
    return 200, run_decompose(request, settings, preset_id)


def _models(env: Mapping[str, str]) -> list[str]:
    primary = (env.get("OPENROUTER_MODEL") or "").strip() or DEFAULT_MODEL
    secondary = (env.get("OPENROUTER_FALLBACK_MODEL") or "").strip() or FALLBACK_MODEL
    if primary == secondary:
        return [primary]
    return [primary, secondary]


def _user_message(request: str) -> str:
    masked = mask_personal(request)
    return f"Запрос клиента:\n{masked}\n\nВерни один JSON по схеме. Не повторяй персональные данные."


def _preset_by_id(preset_id: str | None) -> dict[str, Any] | None:
    if not preset_id:
        return None
    for preset in _DATA.get("presets", []):
        if isinstance(preset, dict) and preset.get("id") == preset_id:
            return preset
    return None


def _body(preset: Mapping[str, Any]) -> dict[str, Any]:
    return {key: _clone(value) for key, value in preset.items() if key not in META_KEYS}


def _with_source(body: dict[str, Any]) -> dict[str, Any]:
    return {"source": "fallback", "model": None, **body}


def _fill(value: Any, short: str) -> Any:
    if isinstance(value, str):
        parts = re.split(r"(\{\{request_short\}\})", value)
        return "".join(short if part == "{{request_short}}" else part for part in parts)
    if isinstance(value, list):
        return [_fill(item, short) for item in value]
    if isinstance(value, dict):
        return {key: _fill(item, short) for key, item in value.items()}
    return value


def _clone(value: Any) -> Any:
    return json.loads(json.dumps(value, ensure_ascii=False))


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


def _parse_body(body: bytes) -> tuple[str | None, str | None, str | None]:
    if len(body) > BODY_LIMIT:
        return None, None, "Слишком большое тело запроса"
    try:
        payload = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None, None, "Нужен JSON с текстовым полем request"
    if not isinstance(payload, dict):
        return None, None, "Нужен JSON с текстовым полем request"
    request = payload.get("request")
    if not isinstance(request, str):
        return None, None, "Нужен JSON с текстовым полем request"
    request = request.strip()
    if not request:
        return None, None, "Запрос не должен быть пустым"
    if len(request) > TASK_LIMIT:
        return None, None, "Запрос длиннее 1000 символов"
    preset_raw = payload.get("preset_id")
    preset_id = None
    if isinstance(preset_raw, str):
        cleaned = preset_raw.strip().lower()
        if cleaned and re.fullmatch(r"[a-z0-9-]{1,64}", cleaned):
            preset_id = cleaned
    elif preset_raw is not None:
        return None, None, "preset_id должен быть строкой"
    return request, preset_id, None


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


def _require_object(value: dict[str, Any] | None) -> dict[str, Any]:
    if value is None:
        raise ValueError("invalid json")
    return value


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
    cleaned = " ".join(text.split())
    if len(cleaned) <= limit:
        return cleaned
    if limit < 1:
        return ""
    trimmed = cleaned[: limit - 1].rstrip()
    return f"{trimmed}…"


def _text(value: object, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    return _clip(value, limit)


def _slug(value: str) -> str | None:
    text = value.strip().lower().replace("_", "-")
    text = re.sub(r"[^a-z0-9-]+", "-", text)
    text = re.sub(r"-{2,}", "-", text).strip("-")
    if not text:
        return None
    if not text[0].isalpha():
        text = f"n-{text}"
    text = text[:32].strip("-")
    if not text or not _SLUG_RE.fullmatch(text):
        return None
    return text


def _hours(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = float(value)
    if number != number or number in (float("inf"), float("-inf")):
        return None
    return round(max(0.0, min(400.0, number)), 2)


def _nodes(value: object, limit: int) -> tuple[list[dict[str, Any]], dict[str, str]]:
    nodes: list[dict[str, Any]] = []
    id_map: dict[str, str] = {}
    used: set[str] = set()
    if not isinstance(value, list):
        return nodes, id_map
    for item in value:
        if len(nodes) >= limit or not isinstance(item, dict):
            continue
        original = item.get("id")
        if not isinstance(original, str):
            continue
        slug = _slug(original)
        label = _text(item.get("label"), LABEL_LIMIT)
        kind = item.get("type")
        if slug is None or slug in used or not label or kind not in NODE_TYPES:
            continue
        used.add(slug)
        id_map[original] = slug
        id_map.setdefault(slug, slug)
        nodes.append({"id": slug, "label": label, "type": kind})
    return nodes, id_map


def _resolve(ref: object, id_map: Mapping[str, str], known: set[str]) -> str | None:
    if not isinstance(ref, str):
        return None
    if ref in id_map and id_map[ref] in known:
        return id_map[ref]
    slug = _slug(ref)
    if slug is not None and slug in known:
        return slug
    return None


def _edges(value: object, id_map: Mapping[str, str], known: set[str]) -> list[dict[str, Any]]:
    edges: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    if not isinstance(value, list):
        return edges
    for item in value:
        if not isinstance(item, dict):
            continue
        source = _resolve(item.get("from"), id_map, known)
        target = _resolve(item.get("to"), id_map, known)
        if source is None or target is None or source == target:
            continue
        pair = (source, target)
        if pair in seen:
            continue
        seen.add(pair)
        edge: dict[str, Any] = {"from": source, "to": target}
        label = _text(item.get("label"), EDGE_LABEL_LIMIT) if isinstance(item.get("label"), str) else ""
        if label:
            edge["label"] = label
        edges.append(edge)
    return edges


def _risks(value: object, id_map: Mapping[str, str], known: set[str]) -> list[dict[str, Any]] | None:
    if not isinstance(value, list):
        return None
    risks: list[dict[str, Any]] = []
    for item in value:
        if len(risks) == 4 or not isinstance(item, dict):
            continue
        title = _text(item.get("title"), RISK_TITLE_LIMIT)
        mitigation = _text(item.get("mitigation"), RISK_BODY_LIMIT)
        if not title or not mitigation:
            continue
        node = item.get("node")
        resolved = None if node is None else _resolve(node, id_map, known)
        risks.append({"title": title, "mitigation": mitigation, "node": resolved})
    if len(risks) < 2:
        return None
    return risks


def _questions(value: object) -> list[str] | None:
    if not isinstance(value, list):
        return None
    questions: list[str] = []
    for item in value:
        if len(questions) == 3:
            break
        text = _text(item, QUESTION_LIMIT)
        if text:
            questions.append(text)
    if len(questions) < 2:
        return None
    return questions


def _estimate(value: object) -> dict[str, Any] | None:
    if not isinstance(value, dict):
        return None
    result: dict[str, Any] = {}
    for key in ("agent", "misha", "waits", "real_date"):
        text = _text(value.get(key), ESTIMATE_LIMIT)
        if not text:
            return None
        result[key] = text
    for key in ("agent_h", "misha_h", "waits_h", "total_h"):
        number = _hours(value.get(key))
        if number is None:
            return None
        result[key] = number
    return result


def _after_change(value: object, id_map: Mapping[str, str], known: set[str]) -> dict[str, Any] | None:
    if not isinstance(value, dict):
        return None
    remove_ids: list[str] = []
    raw_remove = value.get("remove_node_ids")
    if not isinstance(raw_remove, list):
        return None
    for item in raw_remove:
        resolved = _resolve(item, id_map, known)
        if resolved and resolved not in remove_ids:
            remove_ids.append(resolved)
    remaining = set(known)
    for node_id in remove_ids:
        remaining.discard(node_id)
    add_nodes, add_map = _nodes(value.get("add_nodes"), 4)
    kept: list[dict[str, Any]] = []
    for node in add_nodes:
        if node["id"] in remaining:
            continue
        remaining.add(node["id"])
        kept.append(node)
    for original, slug in add_map.items():
        if slug in remaining:
            id_map_extra = dict(id_map)
            id_map_extra[original] = slug
            id_map = id_map_extra
    add_edges = _edges(value.get("add_edges"), id_map, remaining)
    raw_drop = value.get("remove_edges")
    if not isinstance(raw_drop, list):
        return None
    remove_edges: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for item in raw_drop:
        if not isinstance(item, dict):
            continue
        source = _resolve(item.get("from"), id_map, known)
        target = _resolve(item.get("to"), id_map, known)
        if source is None or target is None:
            continue
        pair = (source, target)
        if pair in seen:
            continue
        seen.add(pair)
        remove_edges.append({"from": source, "to": target})
    reply = _text(value.get("client_reply"), REPLY_LIMIT)
    estimate = _estimate(value.get("estimate"))
    if not reply or estimate is None or not remaining:
        return None
    return {
        "add_nodes": kept,
        "remove_node_ids": remove_ids,
        "add_edges": add_edges,
        "remove_edges": remove_edges,
        "estimate": estimate,
        "client_reply": reply,
    }


def _human_blob(data: Mapping[str, Any]) -> str:
    parts: list[str] = [data["summary"], data["change_request"], data["after_change"]["client_reply"]]
    parts.extend(data["questions"])
    for node in list(data["nodes"]) + list(data["after_change"]["add_nodes"]):
        parts.append(node["label"])
    for edge in list(data["edges"]) + list(data["after_change"]["add_edges"]):
        label = edge.get("label")
        if isinstance(label, str) and label:
            parts.append(label)
    for risk in data["risks"]:
        parts.append(risk["title"])
        parts.append(risk["mitigation"])
    for estimate in (data["estimate"], data["after_change"]["estimate"]):
        parts.extend([estimate["agent"], estimate["misha"], estimate["waits"], estimate["real_date"]])
    return "\n".join(parts)


try:
    _EMERGENCY = fallback_decompose("задача клиента", None)
except Exception:
    _EMERGENCY = {
        "source": "fallback",
        "model": None,
        "summary": "Минимальный контур: один скрипт, журнал и повтор.",
        "nodes": [
            {"id": "inbox", "label": "Входящий запрос", "type": "source"},
            {"id": "flow", "label": "Скрипт или n8n", "type": "integration"},
            {"id": "out", "label": "Результат клиенту", "type": "target"},
        ],
        "edges": [
            {"from": "inbox", "to": "flow", "label": "вход"},
            {"from": "flow", "to": "out", "label": "отдача"},
        ],
        "risks": [
            {"title": "Задача без границ", "mitigation": "Фиксируем один контур.", "node": "flow"},
            {"title": "Секрет в коде", "mitigation": "Ключи только в env сервера.", "node": "flow"},
        ],
        "questions": [
            "Что должно измениться после запуска?",
            "Какие системы уже есть?",
        ],
        "estimate": {
            "agent": "~2 ч",
            "misha": "1 ч",
            "waits": "1–2 дня (ответы)",
            "real_date": "через 3 дня",
            "agent_h": 2,
            "misha_h": 1,
            "waits_h": 16,
            "total_h": 19,
        },
        "change_request": "А ещё нужна выгрузка в Excel каждое утро",
        "after_change": {
            "add_nodes": [{"id": "xlsx", "label": "Утренний Excel", "type": "storage"}],
            "remove_node_ids": [],
            "add_edges": [{"from": "flow", "to": "xlsx", "label": "утро"}],
            "remove_edges": [],
            "estimate": {
                "agent": "~6 ч",
                "misha": "1 ч",
                "waits": "2–3 дня (шаблон)",
                "real_date": "через 4 дня",
                "agent_h": 6,
                "misha_h": 1,
                "waits_h": 40,
                "total_h": 47,
            },
            "client_reply": "Утренний Excel добавлю в тот же контур. Какие колонки нужны? Честный срок — через 4 дня.",
        },
    }
