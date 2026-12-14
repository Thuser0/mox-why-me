import json
import logging

import httpx
import pytest
import respx

from api._lib.decompose_core import (
    DEFAULT_MODEL,
    FALLBACK_MODEL,
    OPENROUTER_URL,
    fallback_decompose,
    process,
    reset_rate_limit,
)
from api.decompose import handler
from http.server import BaseHTTPRequestHandler

GOOD = {
    "questions": [
        "Кто хозяин данных?",
        "Где граница автоматизации?",
        "Какой срок честный?",
    ],
    "risks": [
        "Секреты в коде",
        "Нет границ задачи",
        "Нет бэкапа",
    ],
    "architecture": "Один сервис и n8n.",
    "estimate": {
        "agent": "4 часа",
        "human": "1 день",
        "waits": "2 дня",
        "total": "1 неделя",
    },
}


@pytest.fixture(autouse=True)
def _clear_rate_limit():
    reset_rate_limit()
    yield
    reset_rate_limit()


def _post(task: str, *, headers: dict[str, str] | None = None, env: dict[str, str] | None = None):
    return process(
        "POST",
        json.dumps({"task": task}, ensure_ascii=False).encode(),
        headers or {},
        env={} if env is None else env,
    )


def _chat(content: str, status: int = 200) -> httpx.Response:
    if status != 200:
        return httpx.Response(status, text=content)
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


def test_handler_is_vercel_entrypoint():
    assert issubclass(handler, BaseHTTPRequestHandler)


def test_no_key_returns_fallback():
    with respx.mock:
        route = respx.post(OPENROUTER_URL)
        status, body = _post("Нужен телеграм-бот для оплаты", env={"OPENROUTER_API_KEY": "  "})
    assert status == 200
    assert body == fallback_decompose("Нужен телеграм-бот для оплаты")
    assert body["source"] == "fallback"
    assert route.called is False


@pytest.mark.parametrize(
    ("task", "start"),
    [
        ("телеграм бот для оплаты", "Какие сценарии"),
        ("выгрузка из 1С в CRM", "Какие документы"),
        ("интеграция amoCRM", "Какая CRM"),
        ("обзвон клиентов голосом", "Кого можно звонить"),
        ("парсер цен", "Какие поля"),
        ("лендинг для заявки", "Что человек должен сделать"),
        ("свести отчёты филиалов", "Что именно должно измениться"),
    ],
)
def test_fallback_follows_keywords(task: str, start: str):
    status, body = _post(task)
    assert status == 200
    assert body["source"] == "fallback"
    assert body["questions"][0].startswith(start)


def test_valid_llm_json():
    task = "Свести отчёты филиалов"
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(
            return_value=_chat(json.dumps(GOOD, ensure_ascii=False)),
        )
        status, body = _post(task, env={"OPENROUTER_API_KEY": "sk-test"})
    assert status == 200
    assert body["source"] == "llm"
    assert body["model"] == DEFAULT_MODEL
    assert body["questions"] == GOOD["questions"]
    assert body["architecture"] == GOOD["architecture"]
    assert route.call_count == 1
    sent = json.loads(route.calls[0].request.content.decode())
    assert sent["model"] == DEFAULT_MODEL
    assert sent["response_format"] == {"type": "json_object"}
    assert "техлид" in sent["messages"][0]["content"]
    assert sent["messages"][1]["content"] == task
    assert route.calls[0].request.headers["Authorization"] == "Bearer sk-test"
    assert route.calls[0].request.headers["X-Title"] == "Why work with Mikhail"
    assert route.calls[0].request.headers.get("HTTP-Referer") is None
    assert b"sk-test" not in route.calls[0].request.content


def test_fenced_json_is_parsed_and_truncated():
    payload = {
        **GOOD,
        "questions": [f"Вопрос {index}" for index in range(1, 7)],
        "architecture": "А" * 450,
    }
    content = "Вот разбор:\n```json\n" + json.dumps(payload, ensure_ascii=False) + "\n```\nконец"
    with respx.mock:
        respx.post(OPENROUTER_URL).mock(return_value=_chat(content))
        status, body = _post("Свести отчёты филиалов", env={"OPENROUTER_API_KEY": "sk-test"})
    assert status == 200
    assert body["source"] == "llm"
    assert body["questions"] == ["Вопрос 1", "Вопрос 2", "Вопрос 3", "Вопрос 4", "Вопрос 5"]
    assert len(body["architecture"]) <= 400
    assert body["architecture"].startswith("А")
    assert "```" not in body["architecture"]


def test_primary_500_retries_fallback_model():
    env = {
        "OPENROUTER_API_KEY": "sk-test",
        "OPENROUTER_MODEL": "custom/model:free",
        "APP_URL": "https://mox.example",
    }
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(
            side_effect=[
                _chat("bad", status=500),
                _chat(json.dumps(GOOD, ensure_ascii=False)),
            ],
        )
        status, body = _post("Свести отчёты филиалов", env=env)
    assert status == 200
    assert body["source"] == "llm"
    assert body["model"] == FALLBACK_MODEL
    assert route.call_count == 2
    models = [json.loads(call.request.content.decode())["model"] for call in route.calls]
    assert models == ["custom/model:free", FALLBACK_MODEL]
    for call in route.calls:
        assert call.request.headers["HTTP-Referer"] == "https://mox.example"
        assert call.request.headers["X-Title"] == "Why work with Mikhail"


def test_both_models_fail_uses_fallback(caplog):
    caplog.set_level(logging.WARNING, logger="decompose")
    task = "секретная задача про склад"
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(
            side_effect=[
                _chat("bad", status=500),
                httpx.Response(200, text="not-json"),
            ],
        )
        status, body = _post(task, env={"OPENROUTER_API_KEY": "sk-test"})
    assert status == 200
    assert body == fallback_decompose(task)
    assert body["source"] == "fallback"
    assert route.call_count == 2
    assert "UpstreamError" in caplog.text
    assert "ValueError" in caplog.text
    assert "sk-test" not in caplog.text
    assert task not in caplog.text


def test_empty_task_is_400():
    status, body = process("POST", json.dumps({"task": "   "}).encode(), {}, env={})
    assert status == 400
    assert "error" in body
    status, body = process("POST", json.dumps({"task": ""}).encode(), {}, env={})
    assert status == 400


def test_task_over_1000_chars_is_400():
    status, body = _post("я" * 1001)
    assert status == 400
    assert "error" in body
    status, body = _post("  " + ("я" * 1001) + "  ")
    assert status == 400
    status, body = _post("я" * 1000, headers={"X-Forwarded-For": "203.0.113.20"})
    assert status == 200


def test_rate_limit_on_sixth_request():
    headers = {"X-Forwarded-For": "203.0.113.9, 10.0.0.8"}
    for _ in range(5):
        status, body = _post("нужен бот", headers=headers)
        assert status == 200
        assert body["source"] == "fallback"
    status, body = _post("нужен бот", headers=headers)
    assert status == 429
    assert body["error"] == "Слишком много запросов, попробуйте через минуту"
    assert body["fallback"] == fallback_decompose("нужен бот")
    other, other_body = _post("нужен бот", headers={"X-Forwarded-For": "203.0.113.10"})
    assert other == 200
    assert other_body["source"] == "fallback"


def test_methods():
    status, body = process("GET", b"", {}, env={})
    assert status == 405
    assert "error" in body
    status, body = process("OPTIONS", b"", {}, env={})
    assert status == 204
    assert body == {}
