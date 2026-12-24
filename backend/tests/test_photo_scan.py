import json

import httpx
import pytest

from app.api.routes import appliances
from app.core.config import Settings, get_settings
from app.services.photo_scan import ScanLimiter, ScanUnavailable, check_reading, read_document, scan_photo

SETTINGS = Settings(gemini_api_key="test-key", gemini_model="main", gemini_fallback_model="backup")
PHOTO = {"image_base64": "A" * 400, "mime_type": "image/jpeg"}


def gemini(*replies):
    """Each reply is (status, text). Requests are recorded in order."""
    seen, queue = [], list(replies)

    def handler(request):
        seen.append(request)
        status, text = queue.pop(0)
        return httpx.Response(status, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})

    return httpx.Client(transport=httpx.MockTransport(handler)), seen


def scan(*replies, lang="en"):
    client, seen = gemini(*replies)
    return scan_photo("QUJD", "image/jpeg", lang, SETTINGS, client), seen


def reply(*items):
    return json.dumps({"appliances": list(items)})


def test_label_wattage_is_used_and_missing_values_get_defaults():
    items, seen = scan((200, "```json\n" + reply(
        {"category": "ac", "name": "Haier AC", "quantity": 1, "label_watts": 1720},
        {"category": "ceiling_fan", "name": "", "quantity": 2, "label_watts": None}) + "\n```"))
    assert (items[0]["name"], items[0]["wattage"], items[0]["wattage_source"]) == ("Haier AC", 1720, "label")
    assert items[1] == {"category": "ceiling_fan", "name": "Ceiling fan", "wattage": 80, "wattage_source": "typical",
                        "quantity": 2, "hours_per_day": 12, "days_per_month": 30}
    part = json.loads(seen[0].content)["contents"][0]["parts"][0]
    assert part == {"inline_data": {"mime_type": "image/jpeg", "data": "QUJD"}}
    assert "test-key" not in str(seen[0].url)


def test_bad_entries_are_skipped_and_empty_photos_are_fine():
    items, _ = scan((200, reply({"category": "rocket"}, {"category": "iron", "label_watts": -5}, {"category": "television"})))
    assert [item["category"] for item in items] == ["television"]
    assert scan((200, reply()))[0] == []


@pytest.mark.parametrize("first", [(429, "x"), (503, "x"), (404, "x"), (200, "not json"), (200, "{}")])
def test_backup_model_is_tried(first):
    items, seen = scan(first, (200, reply({"category": "iron", "name": "istri"})), lang="ur")
    assert items[0]["name"] == "Istri" and "/backup:" in str(seen[1].url)


@pytest.mark.parametrize("replies", [[(400, "x")], [(429, "x"), (429, "x")]])
def test_failure_is_reported(replies):
    with pytest.raises(ScanUnavailable):
        scan(*replies)


def test_limiter():
    limiter = ScanLimiter(per_user=2, total=3, window_seconds=10)
    assert [limiter.allow(1, 0), limiter.allow(1, 1), limiter.allow(1, 2)] == [True, True, False]
    assert [limiter.allow(2, 3), limiter.allow(3, 4)] == [True, False]
    assert limiter.allow(1, 11.5)


def test_endpoint_without_a_key(client):
    response = client.post("/api/appliances/scan", json=PHOTO)
    assert response.status_code == 503 and "by hand" in response.json()["detail"]


def test_endpoint_saves_nothing(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "test-key")
    monkeypatch.setattr(appliances, "limiter", ScanLimiter(per_user=1))
    monkeypatch.setattr(appliances, "scan_photo", lambda *_: [{"name": "AC"}])
    assert client.post("/api/appliances/scan", json=PHOTO).json() == {"items": [{"name": "AC"}]}
    assert client.get("/api/appliances").json()["items"] == []
    assert client.post("/api/appliances/scan", json=PHOTO).status_code == 429


@pytest.mark.parametrize("change", [{"mime_type": "application/pdf"}, {"image_base64": "<script>" * 50}, {"image_base64": ""}])
def test_endpoint_rejects_other_files(client, change):
    assert client.post("/api/appliances/scan", json=PHOTO | change).status_code == 422


@pytest.mark.parametrize(("text", "expected"), [
    ('{"digits": "014521", "last_digit_differs": false}', 14521), ('{"digits": "0145213", "last_digit_differs": true}', 14521),
    ('{"digits": "14521.3", "last_digit_differs": true}', 14521), ('{"digits": null}', None), ('{"digits": "14S21"}', None),
])
def test_meter_photo(text, expected):
    client, _ = gemini((200, text))
    assert read_document("meter", "QUJD", "image/jpeg", SETTINGS, client) == {"reading_kwh": expected}


@pytest.mark.parametrize(("reading", "last", "expected"), [
    (14986, 14979, (14986, True)), (149863, 14979, (14986, True)), (149863, None, (149863, True)),
    (90000, 14979, (90000, False)), (14000, 14979, (14000, False)), (None, 14979, (None, True)),
])
def test_reading_is_checked_against_the_last_one(reading, last, expected):
    result = check_reading(reading, last, 1)
    assert (result["reading_kwh"], result["plausible"]) == expected


def test_bill_photo_keeps_only_known_and_valid_fields():
    client, _ = gemini((200, json.dumps({
        "month": "2026-08", "units": 214, "amount_pkr": "9,480", "previous_reading": 14200, "current_reading": "?",
        "status": "Un-Protected", "name": "Someone"})))
    assert read_document("bill", "QUJD", "image/jpeg", SETTINGS, client) == {
        "month": "2026-08", "units": 214, "amount_pkr": 9480, "previous_reading": 14200, "current_reading": None, "status": "unprotected"}


def test_photo_endpoints(client, monkeypatch):
    assert client.post("/api/photos/meter", json=PHOTO).status_code == 503
    assert client.post("/api/photos/passport", json=PHOTO).status_code == 422
    monkeypatch.setattr(get_settings(), "gemini_api_key", "test-key")
    monkeypatch.setattr(appliances, "limiter", ScanLimiter())
    monkeypatch.setattr(appliances, "read_document", lambda kind, *_: {"kind": kind})
    assert client.post("/api/photos/bill", json=PHOTO).json() == {"kind": "bill"}
    assert client.get("/api/bills").json() == [] and client.get("/api/readings").json() == []
