import json
import logging
from pathlib import Path

import httpx
import pytest
import respx

from api._lib.decompose_core import (
    DEFAULT_MODEL,
    FALLBACK_MODEL,
    OPENROUTER_URL,
    cyrillic_share,
    fallback_decompose,
    normalize_result,
    parse_content,
    process,
    reset_rate_limit,
)
from api.decompose import handler
from http.server import BaseHTTPRequestHandler

META = {"id", "client", "emoji", "urgency", "request"}
_FILE = json.loads(Path("api/_lib/scenarios.json").read_text(encoding="utf-8"))


def _raw(preset_id: str = "onec-crm") -> dict:
    preset = next(item for item in _FILE["presets"] if item["id"] == preset_id)
    return {key: value for key, value in preset.items() if key not in META}


def _post(request: str, *, preset_id: str | None = None, headers: dict | None = None, env: dict | None = None):
    payload: dict = {"request": request}
    if preset_id is not None:
        payload["preset_id"] = preset_id
    return process(
        "POST",
        json.dumps(payload, ensure_ascii=False).encode(),
        headers or {},
        env={} if env is None else env,
    )


def _chat(content: str, status: int = 200) -> httpx.Response:
    if status != 200:
        return httpx.Response(status, text=content)
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


def _english(value, key=None):
    if isinstance(value, str):
        if key in {"id", "type", "from", "to", "node"}:
            return value
        return "Ship the integration today please"
    if isinstance(value, list):
        return [_english(item) for item in value]
    if isinstance(value, dict):
        return {item_key: _english(item, item_key) for item_key, item in value.items()}
    return value


@pytest.fixture(autouse=True)
def _clear_rate_limit():
    reset_rate_limit()
    yield
    reset_rate_limit()


def test_handler_is_vercel_entrypoint():
    assert issubclass(handler, BaseHTTPRequestHandler)


def test_cyrillic_threshold():
    assert cyrillic_share("А" * 50 + "A" * 50) >= 0.5
    assert cyrillic_share("А" * 49 + "A" * 51) < 0.5
    assert cyrillic_share("Hello team") == 0


@pytest.mark.parametrize("preset_id", ["onec-crm", "sber-bot", "parser", "voice", "excel-1c"])
def test_validation_accepts_preset(preset_id):
    raw = _raw(preset_id)
    parsed = normalize_result(raw, "test/model")
    assert parsed is not None
    assert parsed["source"] == "llm"
    assert parsed["summary"] == raw["summary"]
    assert parsed["nodes"] == raw["nodes"]
    assert parsed["edges"] == raw["edges"]
    assert parsed["questions"] == raw["questions"]
    assert cyrillic_share(parsed["summary"]) >= 0.5


def test_validation_rejects_missing_fields():
    assert normalize_result({"summary": "Только итог"}, "m") is None
    broken = _raw()
    del broken["risks"]
    assert normalize_result(broken, "m") is None


def test_validation_rejects_bad_refs_and_drops_one_bad_edge():
    broken = _raw()
    broken["edges"] = [
        {"from": "nope", "to": "missing"},
        {"from": "ghost", "to": "void"},
    ]
    assert normalize_result(broken, "m") is None
    kept = _raw()
    kept["edges"] = list(kept["edges"]) + [{"from": "nope", "to": "missing"}]
    parsed = normalize_result(kept, "m")
    assert parsed is not None
    assert all(edge["from"] != "nope" for edge in parsed["edges"])
    assert len(parsed["edges"]) == len(_raw()["edges"])


def test_validation_rejects_english_only():
    assert normalize_result(_english(_raw()), "m") is None


def test_fence_stripping_and_truncation():
    payload = _raw()
    payload["summary"] = "Я" * 500
    payload["questions"] = list(payload["questions"]) + [
        "Ещё один вопрос клиенту про доступы?",
        "И кто подтвердит справочники?",
    ]
    payload["nodes"] = [dict(payload["nodes"][0], label="А" * 80), *payload["nodes"][1:]]
    content = "Вот схема:\n```json\n" + json.dumps(payload, ensure_ascii=False) + "\n```\nконец"
    parsed_blob = parse_content(content)
    assert parsed_blob is not None
    result = normalize_result(parsed_blob, "m")
    assert result is not None
    assert result["source"] == "llm"
    assert len(result["summary"]) == 360
    assert result["summary"].startswith("Я")
    assert result["summary"].endswith("…")
    assert "```" not in result["summary"]
    assert result["questions"] == _raw()["questions"]
    assert len(result["nodes"][0]["label"]) == 40


def test_no_key_preset_returns_scripted():
    with respx.mock:
        route = respx.post(OPENROUTER_URL)
        status, body = _post("что угодно", preset_id="sber-bot")
    assert status == 200
    assert route.called is False
    assert body == fallback_decompose("что угодно", "sber-bot")
    assert body["source"] == "fallback"
    assert body["model"] is None
    assert body["change_request"] == "А давайте в MAX вместо Telegram"


def test_custom_request_is_masked_and_quoted():
    body = fallback_decompose("Напиши ivan@example.com про акты сверки", None)
    blob = json.dumps(body, ensure_ascii=False)
    assert "ivan@example.com" not in blob
    assert "[скрыто]" in blob
    assert "акты сверки" in blob


def test_valid_llm_json():
    request = "Свяжите 1С с CRM. Нужно было вчера."
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(return_value=_chat(json.dumps(_raw(), ensure_ascii=False)))
        status, body = _post(request, env={"OPENROUTER_API_KEY": "sk-test"})
    assert status == 200
    assert body["source"] == "llm"
    assert body["model"] == DEFAULT_MODEL
    assert body["summary"] == _raw()["summary"]
    sent = json.loads(route.calls[0].request.content.decode())
    assert sent["model"] == DEFAULT_MODEL
    assert sent["max_tokens"] == 5000
    assert sent["temperature"] == 0.4
    assert sent["reasoning"] == {"effort": "low", "exclude": True}
    assert "техлид" in sent["messages"][0]["content"]
    assert request in sent["messages"][1]["content"]
    assert route.calls[0].request.headers["Authorization"] == "Bearer sk-test"
    assert b"sk-test" not in route.calls[0].request.content


def test_primary_429_then_fallback_model_then_script(caplog):
    caplog.set_level(logging.WARNING, logger="decompose")
    request = "уникальный складской запрос"
    env = {
        "OPENROUTER_API_KEY": "sk-test-secret",
        "OPENROUTER_MODEL": "custom/model:free",
        "OPENROUTER_FALLBACK_MODEL": FALLBACK_MODEL,
        "APP_URL": "https://mox.example",
    }
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(
            side_effect=[
                _chat("no", status=429),
                _chat("no", status=500),
            ],
        )
        status, body = _post(request, preset_id="onec-crm", env=env)
    assert status == 200
    assert body == fallback_decompose(request, "onec-crm")
    assert body["source"] == "fallback"
    assert route.call_count == 2
    models = [json.loads(call.request.content.decode())["model"] for call in route.calls]
    assert models == ["custom/model:free", FALLBACK_MODEL]
    assert route.calls[0].request.headers["HTTP-Referer"] == "https://mox.example"
    assert "sk-test-secret" not in caplog.text
    assert request not in caplog.text
    assert "UpstreamError" in caplog.text


def test_fallback_model_can_succeed():
    env = {"OPENROUTER_API_KEY": "sk-test", "OPENROUTER_MODEL": "custom/model:free"}
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(
            side_effect=[
                httpx.ReadTimeout("slow"),
                _chat(json.dumps(_raw("parser"), ensure_ascii=False)),
            ],
        )
        status, body = _post("Парсер цен", env=env)
    assert status == 200
    assert body["source"] == "llm"
    assert body["model"] == FALLBACK_MODEL
    assert route.call_count == 2


def test_length_limit():
    status, body = _post("я" * 1001)
    assert status == 400
    assert "error" in body
    status, body = _post("  " + ("я" * 1001) + "  ")
    assert status == 400
    status, body = _post("я" * 1000)
    assert status == 200
    status, body = process("POST", json.dumps({"request": "   "}).encode(), {}, env={})
    assert status == 400
    status, body = process("POST", json.dumps({"request": ""}).encode(), {}, env={})
    assert status == 400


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


def test_methods_and_never_raises(monkeypatch, caplog):
    caplog.set_level(logging.WARNING, logger="decompose")
    status, body = process("GET", b"", {}, env={})
    assert status == 405
    status, body = process("OPTIONS", b"", {}, env={})
    assert status == 204
    assert body == {}
    for sample in (b"", b"{", b"\xff", b"null", b"[]", b"x" * 20000):
        status, payload = process("POST", sample, {}, env={})
        assert status in (200, 400)
        assert isinstance(payload, dict)
    monkeypatch.setattr(
        "api._lib.decompose_core.fallback_decompose",
        lambda *_args, **_kwargs: (_ for _ in ()).throw(RuntimeError("sk-super-secret")),
    )
    status, body = process(
        "POST",
        json.dumps({"request": "Собрать обмен со складом"}, ensure_ascii=False).encode(),
        {},
        env={},
    )
    assert status == 200
    assert body["source"] == "fallback"
    assert "sk-super-secret" not in caplog.text
    assert "sk-super-secret" not in json.dumps(body)
