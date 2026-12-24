from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import inspect, text
from sqlalchemy.pool import StaticPool

from app.core.database import Base, add_missing_columns, build_engine

from app.services import usage_history

TODAY = datetime.now(ZoneInfo("Asia/Karachi")).date()


def add_bill(client, units=400, amount=20_000, month=None):
    month = month or (TODAY.replace(day=1) - timedelta(days=1)).replace(day=1)
    response = client.post("/api/bills", json={"month": str(month), "units": units, "amount_pkr": amount})
    assert response.status_code == 201
    return response.json()


def test_health(client):
    body = client.get("/health").json()
    assert body["status"] == "ok" and body["database"] in ("sqlite", "postgresql")


# --- Profile ---

def test_onboarding_with_everything_skipped(client):
    assert client.get("/api/profile").json()["onboarded"] is False
    assert client.put("/api/profile", json={}).json()["onboarded"] is True
    dashboard = client.get("/api/dashboard").json()
    assert dashboard["estimate"] == {"kwh": None, "basis": "none", "cost": None, "appliance_coverage_percent": None}
    assert dashboard["charts"] == {"daily": [], "monthly": [], "appliances": []}


def test_onboarding_bill_sets_price_and_history(client):
    client.put("/api/profile", json={"name": "Ali", "previous_units": 400, "previous_bill_pkr": 20_000})
    dashboard = client.get("/api/dashboard").json()
    assert dashboard["price"]["rate"] == 50 and dashboard["price"]["source"] == "bill"
    assert dashboard["previous"]["kwh"] == 400


@pytest.mark.parametrize("body", [{"people": 0}, {"previous_units": -5}, {"provider": "Nope"}, {"email": "a@b.c"}])
def test_bad_profile_is_rejected(client, body):
    assert client.put("/api/profile", json=body).status_code == 422


# --- Appliances ---

def test_appliance_crud(client, ac):
    add_bill(client)
    listed = client.get("/api/appliances").json()
    assert listed["total_kwh"] == 360 and listed["total_cost"] == 18_000
    assert listed["items"][0]["share_percent"] == 100
    body = {"name": "AC", "category": "ac", "wattage": 1000, "hours_per_day": 6}
    assert client.put(f"/api/appliances/{ac['id']}", json=body).json()["monthly_kwh"] == 180
    assert client.delete(f"/api/appliances/{ac['id']}").status_code == 204
    assert client.delete(f"/api/appliances/{ac['id']}").status_code == 404
    assert client.get("/api/appliances").json()["items"] == []


@pytest.mark.parametrize("change", [
    {"wattage": -5}, {"wattage": 0}, {"hours_per_day": 25}, {"hours_per_day": -1}, {"quantity": 0},
    {"days_per_month": 32}, {"name": "  "}, {"category": "rocket"}, {"peak_hours_per_day": 9}, {"wattage": "NaN"},
])
def test_invalid_appliances_are_rejected(client, change):
    body = {"name": "AC", "category": "ac", "wattage": 1500, "hours_per_day": 8} | change
    response = client.post("/api/appliances", json=body)
    assert response.status_code == 422 and response.json()["detail"]


def test_workspaces_are_separate(client, ac):
    other = {"X-Workspace-Id": "another-workspace-0002"}
    assert client.get("/api/appliances", headers=other).json()["items"] == []
    assert client.delete(f"/api/appliances/{ac['id']}", headers=other).status_code == 404
    assert client.get("/api/profile", headers={"X-Workspace-Id": "bad id!"}).status_code == 400


# --- Bills and prices ---

def test_costs_are_unknown_until_a_price_exists(client, ac):
    assert client.get("/api/appliances").json()["total_cost"] is None
    assert client.get("/api/recommendations").json()["expected_savings"]["pkr"] is None
    add_bill(client)
    assert client.get("/api/appliances").json()["total_cost"] == 18_000


def test_manual_price_wins_over_bill(client, ac):
    add_bill(client)
    client.put("/api/tariff", json={"unit_price_pkr": 60})
    assert client.get("/api/appliances").json()["total_cost"] == 21_600


def test_same_month_replaces_bill(client):
    add_bill(client, 400)
    add_bill(client, 500)
    assert [bill["units"] for bill in client.get("/api/bills").json()] == [500]


def test_bill_estimate_from_readings(client):
    result = client.post("/api/bill/estimate", json={
        "previous_bill_pkr": 20_000, "previous_units": 400, "previous_reading": 1000, "current_reading": 1150,
        "days_between_readings": 10}).json()
    assert result["average_cost_per_unit"] == 50
    assert result["expected_units"] == 450
    assert result["estimated_bill"] == 22_500
    assert result["cost_change"] == 2_500


def test_bill_estimate_rejects_reversed_readings(client):
    response = client.post("/api/bill/estimate", json={"previous_reading": 200, "current_reading": 100})
    assert response.status_code == 422 and "cannot be lower" in response.json()["detail"]


def test_time_of_use_applies_only_after_confirmation(client):
    client.post("/api/appliances", json={"name": "Iron", "category": "iron", "wattage": 1000, "hours_per_day": 2,
                                         "days_per_month": 30, "start_time": "19:00"})
    rates = {"unit_price_pkr": 40, "peak_rate_pkr": 50, "offpeak_rate_pkr": 35, "peak_start": "18:30", "peak_end": "22:30"}
    client.put("/api/tariff", json=rates)
    assert client.get("/api/appliances").json()["total_cost"] == 2400
    assert "shift_offpeak" not in [r["code"] for r in client.get("/api/recommendations").json()["items"]]
    client.put("/api/tariff", json=rates | {"tou_confirmed": True})
    assert client.get("/api/appliances").json()["total_cost"] == 3000
    shift = next(r for r in client.get("/api/recommendations").json()["items"] if r["code"] == "shift_offpeak")
    assert shift["kwh_saved"] == 0 and shift["pkr_saved"] == 900
    client.post(f"/api/recommendations/{shift['key']}/adopt")
    assert client.get("/api/appliances").json()["total_cost"] == 2100
    row = client.get("/api/recommendations").json()["history"][0]
    assert client.delete(f"/api/recommendations/history/{row['id']}").json() == {"appliance_restored": True}
    assert client.get("/api/appliances").json()["items"][0]["start_time"] == "19:00:00"


def test_time_of_use_needs_rates(client):
    assert client.put("/api/tariff", json={"tou_confirmed": True}).status_code == 422


# --- Readings ---

def test_reading_rules(client):
    def post(days_ago, value):
        return client.post("/api/readings", json={"reading_date": str(TODAY - timedelta(days=days_ago)), "reading_kwh": value})

    assert post(10, 1000).status_code == 201
    assert post(5, 1100).status_code == 201
    assert post(5, 1100).status_code == 409
    assert post(3, 1050).status_code == 422
    assert post(7, 1200).status_code == 422
    assert post(-1, 2000).status_code == 422
    assert post(7, 1050).status_code == 201
    rows = client.get("/api/readings").json()
    assert [row["reading_kwh"] for row in rows] == [1100, 1050, 1000]
    assert client.delete(f"/api/readings/{rows[0]['id']}").status_code == 204


# --- Savings ---

def test_simulation_example_from_the_brief(client, ac):
    add_bill(client)
    result = client.post("/api/savings/simulate", json={"appliance_id": ac["id"], "new_hours_per_day": 6, "save": True}).json()
    assert (result["current_kwh"], result["new_kwh"], result["kwh_saved"], result["pkr_saved"]) == (360, 270, 90, 4500)
    assert len(client.get("/api/savings/simulations").json()) == 1
    assert client.get("/api/appliances").json()["total_kwh"] == 360  # a simulation changes nothing


def test_simulation_needs_a_change_and_an_appliance(client, ac):
    assert client.post("/api/savings/simulate", json={"appliance_id": ac["id"]}).status_code == 422
    assert client.post("/api/savings/simulate", json={"appliance_id": 999, "new_hours_per_day": 1}).status_code == 404


def test_every_saving_matches_the_formula(demo):
    data = demo.get("/api/recommendations").json()
    kwh = {item["id"]: item["monthly_kwh"] for item in demo.get("/api/appliances").json()["items"]}
    assert len(data["items"]) >= 6
    for item in data["items"]:
        for field in ("title", "problem", "action", "why", "priority"):
            assert item[field]
        if item["kind"] == "tip":
            assert item["kwh_saved"] is None and item["assumption"]
        else:
            assert 0 < item["kwh_saved"] < kwh[item["appliance_id"]]
    ac_hours = next(item for item in data["items"] if item["code"] == "ac_hours")
    assert ac_hours["kwh_saved"] == 29.7  # 1100 W x 1 h x 27 days


def test_expected_savings_counts_each_appliance_once(demo):
    data = demo.get("/api/recommendations").json()
    best = {}
    for item in data["items"]:
        if item["kind"] == "habit":
            best[item["appliance_id"]] = max(best.get(item["appliance_id"], 0), item["kwh_saved"])
    assert data["expected_savings"]["kwh"] == pytest.approx(sum(best.values()), abs=0.3)


def test_adopt_updates_appliance_and_undo_restores_it(client, ac):
    add_bill(client)
    row = client.post(f"/api/recommendations/ac_hours:{ac['id']}/adopt").json()
    assert row["pkr_saved"] == 4500
    assert client.get("/api/appliances").json()["total_kwh"] == 270
    progress = client.get("/api/dashboard").json()["progress"]
    assert progress["adopted_kwh"] == 90 and progress["goal_kwh"] == 36 and progress["percent"] == 100
    assert client.delete(f"/api/recommendations/history/{row['id']}").json() == {"appliance_restored": True}
    assert client.get("/api/appliances").json()["total_kwh"] == 360


def test_undo_keeps_newer_edits(client, ac):
    row = client.post(f"/api/recommendations/ac_hours:{ac['id']}/adopt").json()
    client.put(f"/api/appliances/{ac['id']}", json={"name": "AC", "category": "ac", "wattage": 1500, "hours_per_day": 3})
    assert client.delete(f"/api/recommendations/history/{row['id']}").json() == {"appliance_restored": False}
    assert client.get("/api/appliances").json()["items"][0]["hours_per_day"] == 3


def test_dismiss_hides_until_undone(client, ac):
    key = f"ac_hours:{ac['id']}"
    row = client.post(f"/api/recommendations/{key}/dismiss").json()
    assert key not in [r["key"] for r in client.get("/api/recommendations").json()["items"]]
    client.delete(f"/api/recommendations/history/{row['id']}")
    assert key in [r["key"] for r in client.get("/api/recommendations").json()["items"]]


# --- Load-shedding ---

def test_backup_endpoint_and_saved_setup(client):
    battery = {"voltage": 12, "capacity_ah": 180, "usable_percent": 50, "efficiency_percent": 80}
    body = battery | {"loads": [{"name": "Fan", "wattage": 80, "quantity": 2}], "desired_hours": 5}
    plan = client.post("/api/backup/calculate", json=body).json()
    assert plan["backup_hours"] == 5.4 and plan["meets_target"] is True
    assert client.post("/api/backup/calculate", json=body | {"usable_percent": 120}).status_code == 422
    assert client.post("/api/backup/calculate", json=body | {"loads": []}).status_code == 422
    for _ in range(2):
        assert client.post("/api/backup/configs", json=body | {"name": "Home"}).status_code == 201
    saved = client.get("/api/backup/configs").json()
    assert len(saved) == 1 and saved[0]["loads"][0]["name"] == "Fan"


def test_outage_past_midnight(client):
    body = {"outage_date": str(TODAY - timedelta(days=1)), "area": "Korangi", "start_time": "23:30", "end_time": "01:00"}
    assert client.post("/api/outages", json=body).json()["duration_minutes"] == 90
    assert client.post("/api/outages", json=body | {"end_time": "23:30"}).status_code == 422
    assert client.post("/api/outages", json=body | {"outage_date": str(TODAY + timedelta(days=2))}).status_code == 422
    assert len(client.get("/api/outages").json()) == 1


# --- Demo ---

def test_demo_fills_every_screen(demo):
    dashboard = demo.get("/api/dashboard").json()
    assert dashboard["is_demo"] and dashboard["estimate"]["basis"] == "meter"
    assert all(dashboard["charts"].values())
    assert 80 <= dashboard["estimate"]["appliance_coverage_percent"] <= 120
    assert dashboard["progress"]["percent"] > 0
    assert demo.get("/api/forecast").json()["method"] == "seasonal_regression"
    assert len(demo.get("/api/anomalies").json()["items"]) == 1
    assert demo.get("/api/reports/week").json()["rows"] and demo.get("/api/reports/month").json()["rows"]
    assert demo.get("/api/backup/configs").json() and demo.get("/api/outages").json()
    sources = [row["source"] for url in ("/api/readings", "/api/bills", "/api/outages") for row in demo.get(url).json()]
    assert set(sources) == {"demo"}


def test_demo_tells_the_200_unit_story(demo):
    guard = demo.get("/api/dashboard").json()["guard"]
    assert guard["protected"] and guard["projected"] == 214 and guard["will_cross"]
    assert (guard["at_200"]["total"], guard["at_201"]["total"], guard["bill"]["total"]) == (2955, 7353, 7783)
    data = demo.get("/api/recommendations").json()
    first = data["items"][0]
    assert first["code"] == "ac_hours" and data["plan"]["titles"] == [first["title"]]
    assert first["guard"] == {"units_after": 194, "bill_now": 7783, "bill_after": 2890, "bill_saving": 4893, "keeps_under": True}
    answer = demo.post("/api/assistant", json={"question": "Will I cross 200 units?"}).json()["answer"]
    assert "214" in answer and "7,353" in answer and "2,955" in answer


def test_accepting_the_cut_shows_the_plan_beside_the_pace(demo):
    key = demo.get("/api/recommendations").json()["items"][0]["key"]
    row = demo.post(f"/api/recommendations/{key}/adopt").json()
    data = demo.get("/api/dashboard").json()
    guard = data["guard"]
    assert guard["projected"] == 214 and guard["will_cross"]  # measured pace is not rewritten
    assert round(guard["planned"]) == 194 and guard["planned_bill"]["total"] == 2890 and not guard["needs_cut"]
    assert data["messages"][0]["tone"] == "good" and "194" in data["messages"][0]["text"]
    assert demo.get("/api/recommendations").json()["plan"] is None
    # A day later the change is partly in the pace, so it is not counted twice.
    last = demo.get("/api/readings").json()[0]["reading_kwh"]
    demo.post("/api/readings", json={"reading_date": "2026-09-11", "reading_kwh": last + 6.1})
    assert demo.get("/api/dashboard").json()["guard"]["planned"] == pytest.approx(194, abs=1.5)
    demo.delete(f"/api/recommendations/history/{row['id']}")
    assert demo.get("/api/dashboard").json()["guard"]["planned"] is None


def test_guard_skips_time_of_use_and_business(client):
    for change, reason in (({"billing_type": "tou"}, "tou"), ({"account_type": "business"}, "business")):
        client.put("/api/profile", json={"previous_units": 190, "previous_bill_pkr": 3500} | change)
        data = client.get("/api/dashboard").json()
        assert data["guard"] == {"applies": False, "reason": reason} and data["price"]["rate"] is not None


def test_new_columns_are_added_to_an_old_database():
    engine = build_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE household_profiles DROP COLUMN sanctioned_load_kw"))
    add_missing_columns(engine)
    add_missing_columns(engine)  # safe to run on every start
    assert "sanctioned_load_kw" in {column["name"] for column in inspect(engine).get_columns("household_profiles")}


def test_bill_check_finds_a_gap(demo):
    ok = demo.get("/api/bills/check").json()["check"]
    assert ok["month"] == "2026-08-01" and not ok["higher"]
    demo.post("/api/bills", json={"month": "2026-08-01", "units": 215, "amount_pkr": 9000})
    data = demo.get("/api/bills/check").json()
    assert data["check"]["higher"] and data["check"]["unit_gap"] == pytest.approx(20, abs=1) and data["check"]["rupee_gap"] > 4000
    assert not data["guard"]["protected"] and data["guard"]["recovery_months"] == 6


def test_bill_check_needs_readings(client):
    client.post("/api/bills", json={"month": "2026-08-01", "units": 215})
    assert client.get("/api/bills/check").json()["check"] is None


def test_demo_reset_is_repeatable(demo):
    first = demo.get("/api/dashboard").json()
    demo.delete(f"/api/appliances/{demo.get('/api/appliances').json()['items'][0]['id']}")
    assert demo.post("/api/demo/reset").status_code == 200
    second = demo.get("/api/dashboard").json()
    assert first == second


def test_demo_does_not_overwrite_real_entries(client, ac):
    assert client.post("/api/demo/reset").status_code == 409
    assert client.get("/api/appliances").json()["total_kwh"] == 360
    assert client.post("/api/demo/reset?replace=true").status_code == 200


def test_demo_clock_moves_with_a_new_reading(demo):
    last = demo.get("/api/readings").json()[0]["reading_kwh"]
    assert demo.post("/api/readings", json={"reading_date": "2026-09-11", "reading_kwh": last + 7}).status_code == 201
    assert demo.get("/api/dashboard").json()["as_of"] == "2026-09-11"


def test_erase_everything(demo):
    assert demo.delete("/api/profile").status_code == 204
    assert demo.get("/api/profile").json()["onboarded"] is False
    assert demo.get("/api/readings").json() == []


def test_roman_urdu(demo):
    english, urdu = (demo.get(f"/api/recommendations?lang={lang}").json()["items"] for lang in ("en", "ur"))
    assert [i["pkr_saved"] for i in english] == [i["pkr_saved"] for i in urdu]
    assert all(e["action"] != u["action"] for e, u in zip(english, urdu))
    assert demo.get("/api/dashboard?lang=fr").status_code == 422


def test_internal_errors_are_hidden(demo, monkeypatch):
    def explode(*_):
        raise RuntimeError("secret detail")

    monkeypatch.setattr(usage_history, "daily_series", explode)
    response = demo.get("/api/dashboard", headers={"Origin": "http://localhost:5173"})
    assert response.status_code == 500 and "secret" not in response.text
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
