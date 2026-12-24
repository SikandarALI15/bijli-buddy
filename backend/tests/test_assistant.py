import json

import httpx
import pytest

from app.core.config import Settings
from app.services.assistant import detect_intent, only_known_numbers, reword_with_gemini

SETTINGS = Settings(gemini_api_key="test-key", gemini_model="test-model")


@pytest.mark.parametrize("question, intent", [
    ("Why is my bill increasing?", "why"), ("Mera bill zyada kyun aa raha hai?", "why"),
    ("Which appliance consumes the most electricity?", "top"), ("Konsi cheez sab se zyada bijli leti hai?", "top"),
    ("How can I save 500 PKR?", "save"), ("Main 500 rupay kaise bachaun?", "save"),
    ("How can I reduce my AC consumption?", "ac"), ("How long will my battery last?", "battery"),
    ("Will I stay under 200 units?", "limit"), ("Agle mahine kitna bill aye ga?", "forecast"),
    ("Is my account safe?", "help"), ("Tell me a joke", "help"),
])
def test_intents_in_both_languages(question, intent):
    assert detect_intent(question) == intent


def ask(demo, question, lang="en"):
    response = demo.post(f"/api/assistant?lang={lang}", json={"question": question})
    assert response.status_code == 200
    return response.json()


def test_answers_come_from_the_users_data(demo):
    assert "Bedroom AC" in ask(demo, "Which appliance consumes the most electricity?")["answer"]
    assert "310 W" in ask(demo, "How long will my battery last?")["answer"]
    reply = ask(demo, "How can I save 500 PKR?")
    assert reply["engine"] == "rules" and "enough for your Rs 500 target" in reply["answer"]
    assert "rupay" in ask(demo, "Main 500 rupay kaise bachaun?", "ur")["answer"]


def test_unreachable_target_is_admitted(demo):
    assert "cannot reach" in ask(demo, "Save 90000 rupees")["answer"]


@pytest.mark.parametrize("question", [
    "Why is my bill increasing?", "Which appliance uses the most?", "Save 500", "Reduce AC", "Battery?",
    "Next bill?", "200 unit limit",
])
def test_empty_workspace_never_crashes(client, question):
    for lang in ("en", "ur"):
        assert ask(client, question, lang)["answer"]


def gemini(status=200, text=None):
    seen = {}

    def handler(request):
        seen["request"] = request
        return httpx.Response(status, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})

    return httpx.Client(transport=httpx.MockTransport(handler)), seen


def test_gemini_may_reword():
    client, seen = gemini(text="Your AC could save you PKR 4,066.")
    assert reword_with_gemini("AC?", "Saves PKR 4,066 a month.", "en", SETTINGS, client) == "Your AC could save you PKR 4,066."
    assert seen["request"].headers["x-goog-api-key"] == "test-key"
    assert "test-key" not in str(seen["request"].url) and "test-key" not in json.dumps(seen["request"].content.decode())


@pytest.mark.parametrize("status, text", [(200, "You will save PKR 9,999!"), (200, ""), (500, "x"), (429, "x")])
def test_gemini_reply_is_dropped_when_wrong_or_failing(status, text):
    client, _ = gemini(status, text)
    assert reword_with_gemini("AC?", "Saves PKR 4,066 a month.", "en", SETTINGS, client) is None


def test_number_guard():
    assert only_known_numbers("4066 rupees", "PKR 4,066")
    assert not only_known_numbers("4,067", "PKR 4,066")
