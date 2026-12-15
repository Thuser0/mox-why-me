"""Свободное усложнение: карточка из трёх частей, живая модель или заготовка."""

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
EXTRA_MODELS = [
    "z-ai/glm-5.3:free",
    "google/gemma-4-31b-it:free",
    "google/gemma-4-26b-a4b-it:free",
]
CALL_TIMEOUT = 20.0
TOTAL_BUDGET = 54.0
_BLOCKED_MODEL = "openrouter/free"
BODY_LIMIT = 16_384
TASK_LIMIT = 1000
WINDOW_SECONDS = 60.0
MAX_REQUESTS = 5
CYRILLIC_MIN = 0.5
PLAN_PHRASE = "Не делал, но решение такое"

GROUPS = {"core", "data", "channel", "integration", "ai", "ops"}
_SLUG_RE = re.compile(r"[a-z][a-z0-9_]{0,40}")
_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_PHONE_RE = re.compile(r"\+?\d(?:[\s\-()]?\d){9,}")

_SCENARIO_PATH = Path(__file__).resolve().parents[2] / "data" / "scenario.json"
_SCENARIO = json.loads(_SCENARIO_PATH.read_text(encoding="utf-8"))
_PROJECT_IDS = {item["id"] for item in _SCENARIO["projects"] if isinstance(item, dict) and isinstance(item.get("id"), str)}

# Счётчики живут в памяти процесса: у каждого инстанса свои.
_hits: dict[str, list[float]] = {}
_logger = logging.getLogger("decompose")


class UpstreamError(Exception):
    """OpenRouter ответил не-2xx. В сообщение ничего не кладём."""


def build_system_prompt(scenario: Mapping[str, Any] | None = None) -> str:
    data = scenario if scenario is not None else _SCENARIO
    lines = []
    for item in data.get("projects", []):
        if not isinstance(item, dict):
            continue
        lines.append(f"- {item.get('id')}: {item.get('title')}. {item.get('facts')}")
    projects = "\n".join(lines)
    guard = data["free_text"]["llm_guardrails"]
    must = "\n".join(f"- {line}" for line in guard["must"])
    must_not = "\n".join(f"- {line}" for line in guard["must_not"])
    return f"""Ты Михаил, разработчик автоматизации. Заказчик в игре прислал усложнение. Ответь от первого лица карточкой из трёх частей.

Ответь ТОЛЬКО на русском и ТОЛЬКО одним JSON-объектом. Без markdown и без текста вокруг JSON.
Персональные данные (телефоны, почта, ФИО, номера документов) маскируй и не повторяй.
Не давай оценку срока в днях или часах. Не обещай «сделаем за N дней».

Проекты, на которые можно сослаться в proof. Иных проектов, клиентов и цифр нет:
{projects}

Нужно:
{must}

Нельзя:
{must_not}

proof.type = "real" только вместе с project = id из списка выше. Иначе type = "plan", project = null, а text начинается с «{PLAN_PHRASE}».
Клиентов называй только «клиент под NDA».
nodes_add: от 0 до 6 объектов {{"id":"латиница_и_подчёркивания","label":"коротко по-русски","group":"core|data|channel|integration|ai|ops"}}.
edges_add: {{"from":"id","to":"id"}}. Узел api — ядро, db — PostgreSQL; их можно использовать, даже если не добавляешь заново.
impossibility_delta: целое от 0 до 16.
Не выдумывай технологии, которых нет в списке проектов.

Схема:
{{"client_reaction":"короткая реплика заказчика","solution":"как решу","proof":{{"type":"plan","project":null,"text":"{PLAN_PHRASE}: этого кейса в списке нет."}},"risks":"риск и как закрою","nodes_add":[{{"id":"custom_block","label":"Новый блок под требование","group":"core"}}],"edges_add":[{{"from":"api","to":"custom_block"}}],"impossibility_delta":8}}
"""


SYSTEM_PROMPT = build_system_prompt()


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
    del preset_id
    egg = _match_egg(request)
    if egg is not None:
        return _from_egg(egg)
    card = _match_escalation(request)
    if card is not None:
        return _from_escalation(card)
    return _static_card()


def safe_fallback(request: str, preset_id: str | None = None) -> dict[str, Any]:
    try:
        return fallback_decompose(request, preset_id)
    except Exception as exc:
        log_failure(exc)
        return _static_card()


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
        return 200, safe_fallback("")


def run_decompose(request: str, env: Mapping[str, str], preset_id: str | None = None) -> dict[str, Any]:
    del preset_id
    egg = _match_egg(request)
    if egg is not None:
        return _from_egg(egg)
    card = _match_escalation(request)
    if card is not None:
        return _from_escalation(card)
    api_key = (env.get("OPENROUTER_API_KEY") or "").strip()
    if not api_key:
        return safe_fallback(request)
    models = _models(env)
    app_url = (env.get("APP_URL") or "").strip() or None
    started = time.monotonic()
    for model in models:
        left = TOTAL_BUDGET - (time.monotonic() - started)
        if left < 2.0:
            break
        try:
            raw = request_completion(api_key, model, request, app_url, min(CALL_TIMEOUT, left))
            parsed = normalize_result(raw, model)
            if parsed is None:
                raise ValueError("shape")
            return parsed
        except Exception as exc:
            log_failure(exc)
    return safe_fallback(request)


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
        "X-Title": "Nevozmozhny zakazchik",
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
            "max_tokens": 2500,
            "temperature": 0.4,
            "reasoning": {"effort": "low", "exclude": True},
            "response_format": {"type": "json_object"},
        },
        timeout=httpx.Timeout(connect=5.0, read=timeout, write=5.0, pool=5.0),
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
    solution = _text(raw.get("solution"), 900)
    risks = _text(raw.get("risks"), 700)
    reaction = _text(raw.get("client_reaction"), 400)
    proof_raw = raw.get("proof")
    if not solution or not risks or not reaction or not isinstance(proof_raw, dict):
        return None
    proof_text = _text(proof_raw.get("text"), 900)
    if not proof_text:
        return None
    fields = (solution, proof_text, risks, reaction)
    if any(cyrillic_share(field) < CYRILLIC_MIN for field in fields):
        return None
    blob = " ".join((*fields, _label_blob(raw.get("nodes_add"))))
    if cyrillic_share(blob) < CYRILLIC_MIN:
        return None
    proof = _proof(proof_raw.get("type"), proof_raw.get("project"), proof_text)
    if proof is None:
        return None
    delta = _delta(raw.get("impossibility_delta"))
    if delta is None:
        return None
    return {
        "source": "llm",
        "model": model,
        "client_reaction": reaction,
        "solution": solution,
        "proof": proof,
        "risks": risks,
        "nodes_add": _nodes(raw.get("nodes_add")),
        "edges_add": _edges(raw.get("edges_add")),
        "impossibility_delta": delta,
        "matched_id": None,
        "badge": None,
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
    request, error = _parse_body(body)
    if error or request is None:
        return 400, {"error": error or "Нужен JSON с текстовым полем request"}
    if not _allow(client_ip(headers or {}, remote_ip)):
        return 429, {
            "error": "Слишком много запросов, попробуйте через минуту",
            "fallback": safe_fallback(request),
        }
    settings = env if env is not None else os.environ
    return 200, run_decompose(request, settings)


def _models(env: Mapping[str, str]) -> list[str]:
    primary = (env.get("OPENROUTER_MODEL") or "").strip() or DEFAULT_MODEL
    secondary = (env.get("OPENROUTER_FALLBACK_MODEL") or "").strip() or FALLBACK_MODEL
    raw_extra = env.get("OPENROUTER_MODELS")
    if raw_extra is None or not raw_extra.strip():
        extras = list(EXTRA_MODELS)
    else:
        extras = [part.strip() for part in raw_extra.split(",") if part.strip()]
    seen: set[str] = set()
    ordered: list[str] = []
    for model in (primary, secondary, *extras):
        if not model or model == _BLOCKED_MODEL or model in seen:
            continue
        seen.add(model)
        ordered.append(model)
    return ordered


def _user_message(request: str) -> str:
    masked = mask_personal(request)
    return (
        "Усложнение от заказчика:\n"
        f"{masked}\n\n"
        "Верни один JSON карточки. Клиентов называй только «клиент под NDA». "
        "Не выдумывай проекты и не ставь оценку в днях."
    )


def _fold(text: str) -> str:
    return text.casefold().replace("ё", "е")


def _mentions_reddit(egg: Mapping[str, Any]) -> bool:
    blob = json.dumps(egg, ensure_ascii=False).casefold()
    return "reddit" in blob or "реддит" in blob


def _match_egg(text: str) -> dict[str, Any] | None:
    hay = _fold(text or "")
    for egg in _SCENARIO.get("easter_eggs", []):
        if not isinstance(egg, dict) or _mentions_reddit(egg):
            continue
        trigger = egg.get("trigger")
        if not isinstance(trigger, dict) or trigger.get("type") != "text_contains":
            continue
        values = trigger.get("values")
        if not isinstance(values, list):
            continue
        for value in values:
            if isinstance(value, str) and _fold(value) and _fold(value) in hay:
                return egg
    return None


def _match_escalation(text: str) -> dict[str, Any] | None:
    hay = _fold(text or "")
    best: dict[str, Any] | None = None
    best_score = 0
    for card in _SCENARIO.get("escalations", []):
        if not isinstance(card, dict):
            continue
        score = 0
        keywords = card.get("keywords")
        if not isinstance(keywords, list):
            continue
        for keyword in keywords:
            if not isinstance(keyword, str):
                continue
            needle = _fold(keyword)
            if needle and needle in hay:
                score += len(needle)
        if score > best_score:
            best = card
            best_score = score
    return best


def _static_card() -> dict[str, Any]:
    fallback = _SCENARIO["free_text"]["fallback"]
    answer = fallback["answer"]
    proof = dict(answer["proof"])
    text = proof.get("text") or ""
    if PLAN_PHRASE not in text:
        text = f"{PLAN_PHRASE}. {text}".strip()
    return {
        "source": "fallback",
        "model": None,
        "client_reaction": fallback["client_reaction"],
        "solution": answer["solution"],
        "proof": {"type": "plan", "project": None, "text": text},
        "risks": answer["risks"],
        "nodes_add": json.loads(json.dumps(fallback["nodes_add"])),
        "edges_add": json.loads(json.dumps(fallback["edges_add"])),
        "impossibility_delta": fallback["impossibility_delta"],
        "matched_id": None,
        "badge": None,
    }


def _from_escalation(card: Mapping[str, Any]) -> dict[str, Any]:
    answer = card["answer"]
    proof = dict(answer["proof"])
    if proof.get("type") != "real":
        text = proof.get("text") or ""
        if PLAN_PHRASE not in text:
            text = f"{PLAN_PHRASE}. {text}".strip()
        proof = {"type": "plan", "project": None, "text": text}
    return {
        "source": "fallback",
        "model": None,
        "client_reaction": card["client_reaction"],
        "solution": answer["solution"],
        "proof": proof,
        "risks": answer["risks"],
        "nodes_add": json.loads(json.dumps(card["nodes_add"])),
        "edges_add": json.loads(json.dumps(card["edges_add"])),
        "impossibility_delta": card["impossibility_delta"],
        "matched_id": card["id"],
        "badge": None,
    }


def _from_egg(egg: Mapping[str, Any]) -> dict[str, Any]:
    base = _static_card()
    effect = egg.get("effect") if isinstance(egg.get("effect"), dict) else {}
    delta = effect.get("impossibility_delta", 0)
    return {
        **base,
        "client_reaction": egg.get("title") or base["client_reaction"],
        "solution": egg.get("response") or base["solution"],
        "nodes_add": json.loads(json.dumps(effect.get("nodes_add") or [])),
        "edges_add": json.loads(json.dumps(effect.get("edges_add") or [])),
        "impossibility_delta": delta if isinstance(delta, int) and not isinstance(delta, bool) else 0,
        "matched_id": None,
        "badge": effect.get("badge") if isinstance(effect.get("badge"), str) else None,
    }


def _proof(kind: object, project: object, text: str) -> dict[str, Any] | None:
    if kind == "real" and isinstance(project, str) and project in _PROJECT_IDS:
        return {"type": "real", "project": project, "text": text}
    if PLAN_PHRASE not in text:
        text = _clip(f"{PLAN_PHRASE}. {text}", 900)
    return {"type": "plan", "project": None, "text": text}


def _delta(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    if isinstance(value, float) and not value.is_integer():
        return None
    number = int(value)
    if number < 0 or number > 30:
        return None
    return number


def _nodes(value: object) -> list[dict[str, str]]:
    if not isinstance(value, list):
        return []
    found: list[dict[str, str]] = []
    seen: set[str] = set()
    for item in value:
        if not isinstance(item, dict):
            continue
        node_id = item.get("id")
        label = _text(item.get("label"), 120)
        group = item.get("group")
        if not isinstance(node_id, str) or _SLUG_RE.fullmatch(node_id) is None:
            continue
        if node_id in seen or not label or group not in GROUPS:
            continue
        seen.add(node_id)
        found.append({"id": node_id, "label": label, "group": group})
        if len(found) == 6:
            break
    return found


def _edges(value: object) -> list[dict[str, str]]:
    if not isinstance(value, list):
        return []
    found: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for item in value:
        if not isinstance(item, dict):
            continue
        src = item.get("from")
        dst = item.get("to")
        if not isinstance(src, str) or not isinstance(dst, str):
            continue
        if _SLUG_RE.fullmatch(src) is None or _SLUG_RE.fullmatch(dst) is None or src == dst:
            continue
        key = (src, dst)
        if key in seen:
            continue
        seen.add(key)
        found.append({"from": src, "to": dst})
        if len(found) == 8:
            break
    return found


def _label_blob(value: object) -> str:
    if not isinstance(value, list):
        return ""
    parts: list[str] = []
    for item in value:
        if isinstance(item, dict) and isinstance(item.get("label"), str):
            parts.append(item["label"])
    return " ".join(parts)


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


def _parse_body(body: bytes) -> tuple[str | None, str | None]:
    if len(body) > BODY_LIMIT:
        return None, "Слишком большое тело запроса"
    try:
        payload = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None, "Нужен JSON с текстовым полем request"
    if not isinstance(payload, dict):
        return None, "Нужен JSON с текстовым полем request"
    request = payload.get("request")
    if not isinstance(request, str):
        return None, "Нужен JSON с текстовым полем request"
    request = request.strip()
    if not request:
        return None, "Запрос не должен быть пустым"
    if len(request) > TASK_LIMIT:
        return None, "Запрос длиннее 1000 символов"
    return request, None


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
