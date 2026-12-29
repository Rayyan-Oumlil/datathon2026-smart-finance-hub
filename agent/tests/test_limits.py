"""The daily cap, the AI plan's own limit, and the daily signals collector."""
import httpx
import pytest
from claude_agent_sdk import ResultMessage

from app import checks, claude_llm, collect_signals, daily_limit, main, orchestrator, trace
from tests.test_request import GOOD, PAYLOAD, conflict_then_propose, scripted

FRENCH = {**PAYLOAD, "context": {**PAYLOAD["context"], "locale": "fr"}}


class Refused(Exception):
    response = {"Error": {"Code": "ConditionalCheckFailedException"}}


class Usage:
    """The one update the counter makes, with DynamoDB's condition."""

    def __init__(self):
        self.used = {}

    def update_item(self, Key, UpdateExpression, ConditionExpression, ExpressionAttributeValues):
        used = self.used.get(Key["userId"], 0)
        if used >= ExpressionAttributeValues[":limit"]:
            raise Refused
        self.used[Key["userId"]] = used + 1


def test_the_daily_cap_is_kept_in_the_table_and_said_in_the_users_language(monkeypatch, table, stub):
    usage = Usage()
    monkeypatch.setattr(daily_limit, "table", lambda: usage)
    monkeypatch.setenv("CHAT_DAILY_LIMIT", "1")
    asked = scripted(monkeypatch, table, [GOOD, "never used"], conflict_then_propose)
    assert main.invoke(PAYLOAD)["text"] == GOOD
    reply = main.invoke(FRENCH)
    assert reply["refused"] is True and reply["text"] == checks.NOTICES["daily_limit"]["fr"] and len(asked) == 1
    assert list(usage.used.values()) == [1]


def test_a_count_that_cannot_be_kept_stops_the_request(monkeypatch, table):
    class Down:
        def update_item(self, **_):
            raise ConnectionError("table unreachable")

    monkeypatch.setattr(daily_limit, "table", Down)
    monkeypatch.setenv("CHAT_DAILY_LIMIT", "1")
    asked = scripted(monkeypatch, table, ["never used"])
    reply = main.invoke(PAYLOAD)
    assert reply["text"] == checks.NOTICES["unavailable"]["en"] and "table unreachable" in reply["trace"]["error"]
    assert asked == []


def result(**fields):
    return ResultMessage(**{"subtype": "success", "duration_ms": 1, "duration_api_ms": 1, "is_error": True,
                            "num_turns": 1, "session_id": "s", **fields})


def test_a_used_up_plan_is_told_apart_from_a_failure(monkeypatch, table):
    with pytest.raises(claude_llm.AiLimitReached):
        claude_llm.checked(result(api_error_status=429, result="limit"))
    with pytest.raises(RuntimeError, match="no answer"):
        claude_llm.checked(result(api_error_status=500))

    def limited(agent, text):
        raise claude_llm.AiLimitReached("limit")

    monkeypatch.setattr(orchestrator, "build", lambda current: None)
    monkeypatch.setattr(orchestrator, "ask", limited)
    monkeypatch.setattr(trace.RequestTrace, "log_table", table)
    assert main.invoke(FRENCH)["text"] == checks.NOTICES["ai_limit"]["fr"]


@pytest.mark.parametrize("answer, wait", [
    (httpx.Response(200, json={"date": "2026-12-29", "done": 40, "total": 216, "complete": False}), 0),
    (httpx.Response(200, json={"date": "2026-12-29", "done": 216, "total": 216, "complete": True}), collect_signals.IDLE_SECONDS),
    (httpx.Response(502, json={"error": "providers down"}), collect_signals.RETRY_SECONDS),
])
def test_the_collector_goes_on_until_the_day_is_complete(answer, wait):
    with httpx.Client(transport=httpx.MockTransport(lambda request: answer)) as client:
        assert collect_signals.next_wait(client) == wait
