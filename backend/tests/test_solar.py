from datetime import date, timedelta
from types import SimpleNamespace

import pytest

from app.services.solar import bill_under, check_credit, cleaning

MONTH = {"month": "2026-08-01", "imported_kwh": 300, "exported_kwh": 400}


def setup(client, agreement="new", month=None, **extra):
    assert client.put("/api/solar", json={"agreement": agreement, **extra}).status_code == 200
    response = client.post("/api/solar/months", json=MONTH | (month or {}))
    assert response.status_code == 201, response.text
    return response.json()["months"][0]


def test_same_units_under_both_schemes():
    new = bill_under("new", 300, 400, 8.13, True, None)
    assert (new["energy"], new["credit"], new["net"]) == (9930, 3252, 6678)
    old = bill_under("old", 300, 400, 25.32, True, None)
    assert (old["billed_kwh"], old["credited_kwh"], old["net"]) == (0, 100, -2532)


def test_old_scheme_bills_only_the_difference():
    old = bill_under("old", 500, 200, 25.32, True, None)
    assert (old["billed_kwh"], old["credit"], old["net"]) == (300, 0, 9930)
    assert old["net_if_protected"] is None


def test_range_is_shown_when_protected_status_is_unclear():
    new = bill_under("new", 200, 0, 8.13, True, None)
    assert (new["net"], new["net_if_protected"]) == (5782, 2355)
    assert bill_under("none", 200, 0, 0, True, True)["net"] == 2355


@pytest.mark.parametrize("kind, printed, expected", [
    ("new", 3252, "match"), ("new", 0, "lower"), ("new", 9000, "higher"), ("old", 2532, "match"),
    ("old", 3252, "new_rate"), ("old", 0, "carried"), ("none", 0, None), ("unknown", 3252, None), ("new", None, None),
])
def test_credit_check(kind, printed, expected):
    due = {"new": 3252, "old": 2532}.get(kind, 0)
    assert check_credit(kind, 400, due, printed) == expected


def test_page_is_empty_without_panels(client):
    data = client.get("/api/solar").json()
    assert data["system"] is None and data["months"] == [] and data["published"]["new_rate"] == 8.13
    assert client.post("/api/solar/months", json=MONTH).status_code == 409


def test_unknown_agreement_shows_both(client):
    month = setup(client, "unknown")
    assert [r["kind"] for r in month["results"]] == ["old", "new"]
    assert month["credit_check"] is None


def test_no_agreement_earns_nothing(client):
    assert setup(client, "none")["results"][0]["credit"] == 0


def test_own_rate_wins(client):
    assert setup(client, "new", export_rate_pkr=10)["results"][0]["credit"] == 4000


def test_real_use_needs_a_generation_reading(client):
    assert setup(client)["used_kwh"] is None
    month = setup(client, month={"generated_kwh": 600})
    assert (month["used_kwh"], month["self_used_kwh"], month["self_used_percent"]) == (500, 200, 33)
    assert client.post("/api/solar/months", json=MONTH | {"generated_kwh": 399}).status_code == 422


@pytest.mark.parametrize("made, low", [(400, True), (510, False)])
def test_panel_check_uses_the_city(client, made, low):
    client.put("/api/profile", json={"city": "Karachi"})
    panels = setup(client, size_kw=5, month={"exported_kwh": 0, "generated_kwh": made})["panels"]
    assert panels == {"expected_low": 434, "expected_high": 586, "low": low}


def test_no_slab_price_for_time_of_use_or_high_load(client):
    client.put("/api/profile", json={"sanctioned_load_kw": 5})
    month = setup(client)
    assert month["results"][0]["net"] is None and month["results"][0]["credit"] == 3252


def test_saving_a_month_again_replaces_it(client):
    setup(client)
    setup(client, month={"imported_kwh": 100})
    months = client.get("/api/solar").json()["months"]
    assert [m["imported_kwh"] for m in months] == [100]
    assert client.delete(f"/api/solar/months/{months[0]['id']}").status_code == 204
    assert client.get("/api/solar").json()["months"] == []


def test_future_month_is_rejected(client):
    client.put("/api/solar", json={"agreement": "new"})
    assert client.post("/api/solar/months", json=MONTH | {"month": f"{date.today().year + 1}-01-01"}).status_code == 422


def test_daytime_saving_is_limited_by_exports(client):
    motor = {"name": "Motor", "category": "water_motor", "wattage": 1000, "quantity": 1, "hours_per_day": 2,
             "days_per_month": 30, "start_time": "20:00"}
    assert client.post("/api/appliances", json=motor).status_code == 201
    setup(client, month={"exported_kwh": 40})
    plan = client.get("/api/solar").json()["daytime"]
    assert (plan["kwh"], plan["gain_per_unit"], plan["saving"]) == (60, 24.97, 999)
    setup(client, "old")
    assert client.get("/api/solar").json()["daytime"]["saving"] is None


def test_guard_gives_no_verdict_with_an_agreement(demo):
    assert demo.get("/api/dashboard").json()["guard"]["applies"] is True
    demo.put("/api/solar", json={"agreement": "none"})
    assert demo.get("/api/dashboard").json()["guard"]["applies"] is True
    demo.put("/api/solar", json={"agreement": "new"})
    data = demo.get("/api/dashboard?lang=ur").json()
    assert data["guard"] == {"applies": False, "reason": "solar"}
    assert any(m["link"] == "solar" for m in data["messages"])
    for path in ("/api/recommendations", "/api/bills/check", "/api/reports/month"):
        assert demo.get(path).status_code == 200
    assert demo.post("/api/assistant", json={"question": "Will I cross 200 units?"}).status_code == 200


def test_appliance_list_is_not_treated_as_grid_use(client, ac):
    assert client.get("/api/dashboard").json()["guard"]["projected"] == 360
    client.put("/api/solar", json={"agreement": "none"})
    assert client.get("/api/dashboard").json()["guard"]["projected"] is None


def test_other_workspaces_cannot_delete_a_month(client):
    month = setup(client)
    other = {"X-Workspace-Id": "someone-else-00000001"}
    assert client.delete(f"/api/solar/months/{month['id']}", headers=other).status_code == 404


def test_solar_can_be_removed_and_is_erased_with_the_home(client):
    setup(client)
    assert client.delete("/api/solar").status_code == 204
    assert client.get("/api/solar").json()["system"] is None
    setup(client)
    assert client.delete("/api/profile").status_code == 204
    assert client.get("/api/solar").json()["system"] is None


FULL = {"imported_kwh": 215, "exported_kwh": 55, "generated_kwh": 160}


def test_saving_compares_the_same_use_without_panels(client):
    month = setup(client, month=FULL)
    # 320 units at Rs 36.46, against 215 bought at Rs 33.10 less 55 sold at Rs 8.13.
    assert (month["used_kwh"], month["without_solar"], month["results"][0]["net"]) == (320, 11667, 6669)
    assert month["saving"] == 11667 - 6669
    assert month["solar_share_percent"] == 33


def test_no_saving_is_claimed_without_enough_facts(client):
    assert setup(client)["saving"] is None
    assert setup(client, "unknown", month=FULL)["saving"] is None


def test_payback_uses_seen_savings(client):
    setup(client, month=FULL, cost_pkr=300_000)
    result = client.get("/api/solar").json()["payback"]
    assert (result["months"], result["monthly_saving"], result["years"]) == (1, 4998, 5.0)
    client.put("/api/solar", json={"agreement": "new"})
    assert client.get("/api/solar").json()["payback"]["years"] is None


def test_changes_since_the_month_before(client):
    setup(client, month=FULL)
    client.post("/api/solar/months", json=MONTH | FULL | {"month": "2026-07-01", "imported_kwh": 200, "generated_kwh": 196})
    latest, first = client.get("/api/solar").json()["months"]
    assert latest["changes"][0] == "You bought 15 more units from the grid than in Jul 2026."
    assert "Your panels made 36 fewer units." in latest["changes"] and first["changes"] == []
    assert "zyada" in client.get("/api/solar?lang=ur").json()["months"][0]["changes"][0]


def test_cleaning_and_agreement_reminders(demo):
    demo.put("/api/solar", json={"agreement": "old", "last_cleaned": "2026-08-27", "agreement_ends": "2026-12-01"})
    care = demo.get("/api/solar").json()["care"]
    assert care["cleaning"] == {"last_cleaned": "2026-08-27", "days": 14, "every_days": 14, "due": True, "loss_percent": None}
    assert care["agreement"] == {"ends": "2026-12-01", "days_left": 82, "soon": True}
    assert demo.post("/api/solar/cleaned").json()["care"]["cleaning"]["days"] == 0
    assert demo.put("/api/solar", json={"agreement": "old", "last_cleaned": "2026-09-11"}).status_code == 422


@pytest.mark.parametrize("city, today, every, loss", [
    ("Lahore", date(2026, 11, 11), 7, 8), ("Lahore", date(2026, 7, 11), 14, None), ("Karachi", date(2026, 11, 11), 14, None),
])
def test_dust_figure_is_only_for_lahore_in_the_dry_season(city, today, every, loss):
    user = SimpleNamespace(solar=SimpleNamespace(last_cleaned=today - timedelta(days=10)), profile=SimpleNamespace(city=city))
    result = cleaning(SimpleNamespace(user=user, as_of=today))
    assert (result["days"], result["every_days"], result["loss_percent"]) == (10, every, loss)


def test_sample_is_only_for_the_demo_home(client):
    assert client.post("/api/solar/sample").status_code == 409


def test_sample_solar_home(demo):
    data = demo.post("/api/solar/sample").json()
    assert demo.post("/api/solar/sample").status_code == 200
    latest = data["months"][0]
    assert len(data["months"]) == 6 and latest["credit_check"] == "lower" and latest["panels"]["low"] is True
    # 12 V x 180 Ah x 50% is 1.08 kWh, or 1.2 with charging losses. 55 units over 31 days is 1.8 a day.
    assert data["battery"] == {"name": "Home UPS", "needed_kwh": 1.2, "spare_per_day": 1.8, "fill_percent": 100}
    assert demo.get("/api/dashboard").json()["has_solar"] is True
    demo.post("/api/demo/reset")
    assert demo.get("/api/dashboard").json()["has_solar"] is False
