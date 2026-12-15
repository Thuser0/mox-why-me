import json

import httpx
import pytest
import respx
from http.server import BaseHTTPRequestHandler

from api._lib.decompose_core import (
    DEFAULT_MODEL,
    EXTRA_MODELS,
    FALLBACK_MODEL,
    OPENROUTER_URL,
    PLAN_PHRASE,
    SYSTEM_PROMPT,
    cyrillic_share,
    fallback_decompose,
    normalize_result,
    parse_content,
    process,
    reset_rate_limit,
)
from api.decompose import handler

KETTLE = "Хочу, чтобы чайник на кухне кивал в такт музыке"


def _post(request: str, *, headers: dict | None = None, env: dict | None = None):
    return process(
        "POST",
        json.dumps({"request": request}, ensure_ascii=False).encode(),
        headers or {},
        env={} if env is None else env,
    )


def _chat(content: str, status: int = 200) -> httpx.Response:
    if status != 200:
        return httpx.Response(status, text=content)
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


def _valid(**overrides) -> dict:
    card = {
        "client_reaction": "Это вы сами придумали? Записываю.",
        "solution": "Разберу, какой блок схемы затронет требование, и не буду делать вид, что оно уже было.",
        "proof": {
            "type": "plan",
            "project": None,
            "text": "Не делал, но решение такое: этого кейса в списке проектов нет.",
        },
        "risks": "Главный риск — ответить уверенно без факта. Сначала уточняю требование.",
        "nodes_add": [{"id": "custom_block", "label": "Новый блок под требование", "group": "core"}],
        "edges_add": [{"from": "api", "to": "custom_block"}],
        "impossibility_delta": 8,
    }
    card.update(overrides)
    return card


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


def test_prompt_lists_projects_and_forbids_invention():
    assert "voice_agro" in SYSTEM_PROMPT
    assert "13 000" in SYSTEM_PROMPT
    assert PLAN_PHRASE in SYSTEM_PROMPT
    assert "клиент под NDA" in SYSTEM_PROMPT
    assert "Не давай оценку срока" in SYSTEM_PROMPT
    assert "OPENROUTER_API_KEY" not in SYSTEM_PROMPT


def test_fallback_is_three_part_without_estimate():
    card = fallback_decompose(KETTLE)
    assert card["source"] == "fallback"
    assert "estimate" not in card
    assert card["proof"]["type"] == "plan"
    assert PLAN_PHRASE in card["proof"]["text"]
    assert card["solution"]
    assert card["risks"]
    assert card["nodes_add"]


def test_keyword_match_uses_scenario_card():
    card = fallback_decompose("Бухгалтерия говорит не трогайте, в 1С нет API")
    assert card["matched_id"] == "esc_no_1c_api"
    assert card["source"] == "fallback"
    assert card["proof"]["type"] == "plan"
    assert "estimate" not in card


def test_small_edit_egg_and_not_reddit():
    card = fallback_decompose("это же просто маленькая правка")
    assert card["badge"] == "Мастер маленьких правок"
    assert any(node["id"] == "tiny_edit" for node in card["nodes_add"])
    assert "reddit" not in json.dumps(card, ensure_ascii=False).lower()


def test_normalize_accepts_real_project_and_coerces_unknown():
    parsed = normalize_result(_valid(), "test/model")
    assert parsed is not None
    assert parsed["source"] == "llm"
    assert parsed["proof"]["type"] == "plan"
    real = _valid(
        proof={
            "type": "real",
            "project": "voice_agro",
            "text": "Делал голосового агента для закупок агропродукции, клиент под NDA.",
        }
    )
    kept = normalize_result(real, "test/model")
    assert kept is not None
    assert kept["proof"]["project"] == "voice_agro"
    fake = _valid(
        proof={"type": "real", "project": "react_wizard", "text": "Якобы делал этот проект для выдуманного клиента."}
    )
    coerced = normalize_result(fake, "test/model")
    assert coerced is not None
    assert coerced["proof"]["type"] == "plan"
    assert coerced["proof"]["project"] is None
    assert PLAN_PHRASE in coerced["proof"]["text"]
    assert "estimate" not in coerced


def test_normalize_rejects_english_and_missing_parts():
    english = _valid(solution="Ship it today without a plan")
    assert normalize_result(english, "m") is None
    assert normalize_result({"solution": "Только одна часть ответа"}, "m") is None


def test_parse_fenced_json():
    raw = "```json\n" + json.dumps(_valid(), ensure_ascii=False) + "\n```"
    parsed = parse_content(raw)
    assert parsed is not None
    assert parsed["solution"]


def test_no_key_returns_fallback_without_network():
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(return_value=_chat("{}"))
        status, payload = _post(KETTLE, env={})
    assert status == 200
    assert payload["source"] == "fallback"
    assert route.called is False


def test_llm_json():
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(return_value=_chat(json.dumps(_valid(), ensure_ascii=False)))
        status, payload = _post(KETTLE, env={"OPENROUTER_API_KEY": "test-key"})
    assert status == 200
    assert payload["source"] == "llm"
    assert payload["model"] == DEFAULT_MODEL
    assert "estimate" not in payload
    body = json.loads(route.calls[0].request.content)
    assert body["model"] == DEFAULT_MODEL
    assert "test-key" not in json.dumps(body)


def test_keyword_skips_live_model():
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(return_value=_chat("{}"))
        status, payload = _post("В 1С нет API", env={"OPENROUTER_API_KEY": "test-key"})
    assert status == 200
    assert payload["matched_id"] == "esc_no_1c_api"
    assert payload["source"] == "fallback"
    assert route.called is False


def test_fenced_llm_and_fallback_model():
    fenced = "```json\n" + json.dumps(_valid(), ensure_ascii=False) + "\n```"
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(
            side_effect=[
                _chat("nope", status=500),
                _chat(fenced),
            ]
        )
        status, payload = _post(KETTLE, env={"OPENROUTER_API_KEY": "test-key"})
    assert status == 200
    assert payload["source"] == "llm"
    assert payload["model"] == FALLBACK_MODEL
    assert route.call_count == 2


def test_chain_skips_429_and_invalid_json():
    third = EXTRA_MODELS[0]
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(
            side_effect=[
                _chat("rate", status=429),
                _chat("not-json"),
                _chat(json.dumps(_valid(), ensure_ascii=False)),
            ]
        )
        status, payload = _post(KETTLE, env={"OPENROUTER_API_KEY": "test-key"})
    assert status == 200
    assert payload["source"] == "llm"
    assert payload["model"] == third
    assert route.call_count == 3
    models = [json.loads(call.request.content)["model"] for call in route.calls]
    assert models == [DEFAULT_MODEL, FALLBACK_MODEL, third]
    assert "openrouter/free" not in models
    assert all(b"test-key" not in call.request.content for call in route.calls)


def test_all_models_fail_to_fallback():
    with respx.mock:
        route = respx.post(OPENROUTER_URL).mock(return_value=_chat("down", status=429))
        status, payload = _post(KETTLE, env={"OPENROUTER_API_KEY": "test-key"})
    assert status == 200
    assert payload["source"] == "fallback"
    assert payload["model"] is None
    assert PLAN_PHRASE in payload["proof"]["text"]
    assert route.call_count == 2 + len(EXTRA_MODELS)
    models = [json.loads(call.request.content)["model"] for call in route.calls]
    assert models[0] == DEFAULT_MODEL
    assert models[1] == FALLBACK_MODEL
    assert "openrouter/free" not in models


def test_both_models_fail_to_script():
    with respx.mock:
        respx.post(OPENROUTER_URL).mock(return_value=_chat("down", status=500))
        status, payload = _post(KETTLE, env={"OPENROUTER_API_KEY": "test-key"})
    assert status == 200
    assert payload["source"] == "fallback"
    assert PLAN_PHRASE in payload["proof"]["text"]


def test_validation_400_and_rate_limit_429():
    status, payload = _post("   ")
    assert status == 400
    long_status, _ = _post("я" * 1001)
    assert long_status == 400
    method_status, _ = process("GET", b"", {}, env={})
    assert method_status == 405
    last = None
    for _ in range(5):
        last = _post(KETTLE, env={})
        assert last[0] == 200
    blocked, body = _post(KETTLE, env={})
    assert blocked == 429
    assert body["fallback"]["source"] == "fallback"
    assert "estimate" not in body["fallback"]
