from datetime import date, timedelta
from types import SimpleNamespace

import pytest

from app.services.forecast import forecast
from app.services.usage_history import (
    average_daily_kwh, cycle_bounds, daily_series, find_anomalies, period_report, unit_watch,
)


def make_readings(units, start=date(2026, 6, 1), first=1000.0):
    rows, total = [SimpleNamespace(reading_date=start, reading_kwh=first)], first
    for offset, value in enumerate(units, 1):
        total += value
        rows.append(SimpleNamespace(reading_date=start + timedelta(days=offset), reading_kwh=total))
    return rows


def months(values, year=2025):
    return [(date(year + i // 12, i % 12 + 1, 1), float(v)) for i, v in enumerate(values)]


# --- Forecast ---

def test_three_months_uses_linear_regression():
    result = forecast(months([300, 320, 340]), date(2025, 3, 20))
    assert result["method"] == "linear_regression"
    assert result["month"] == date(2025, 4, 1)
    assert result["predicted_kwh"] == pytest.approx(360)
    assert result["trend_per_month"] == pytest.approx(20)
    assert result["reliability"] == "low"


def test_gap_between_bills_counts_as_time():
    history = [(date(2025, 1, 1), 300.0), (date(2025, 2, 1), 310.0), (date(2025, 5, 1), 340.0)]
    assert forecast(history, date(2025, 5, 10))["predicted_kwh"] == pytest.approx(350)


def test_twelve_months_learns_the_season():
    values = [220, 245, 335, 455, 600, 660, 648, 620, 570, 480, 325, 230] * 2
    result = forecast(months(values), date(2026, 12, 20))
    assert result["method"] == "seasonal_regression"
    assert result["predicted_kwh"] < 330  # January, not a continuation of the yearly average
    assert result["low_kwh"] <= result["predicted_kwh"] <= result["high_kwh"]


def test_steep_short_trend_is_capped():
    result = forecast(months([100, 300, 500]), date(2025, 12, 1))
    assert result["limited"] and result["predicted_kwh"] == 750


def test_old_bills_are_low_reliability():
    assert forecast(months([300] * 12), date(2026, 9, 1))["reliability"] == "low"


def test_fallbacks_when_history_is_short():
    bills = months([300, 400])
    assert forecast(bills, date(2025, 2, 1))["method"] == "moving_average"
    assert forecast(bills, date(2025, 2, 1))["predicted_kwh"] == 350
    assert forecast(bills, date(2025, 2, 1), daily_average=12)["predicted_kwh"] == 360
    assert forecast([], date(2025, 2, 1))["predicted_kwh"] is None


# --- Daily series and projection ---

def test_gaps_are_spread_and_marked():
    rows = [SimpleNamespace(reading_date=date(2026, 6, 1), reading_kwh=100),
            SimpleNamespace(reading_date=date(2026, 6, 4), reading_kwh=130)]
    daily = daily_series(rows)
    assert list(daily["kwh"]) == [10, 10, 10]
    assert not daily["measured"].any()


def test_projection_needs_a_week():
    assert average_daily_kwh(daily_series(make_readings([10] * 6)), date(2026, 6, 7)) is None
    assert average_daily_kwh(daily_series(make_readings([10] * 7)), date(2026, 6, 8)) == pytest.approx(10)
    assert average_daily_kwh(daily_series([]), date(2026, 6, 8)) is None


# --- Unit limit ---

def test_cycle_bounds_across_months_and_years():
    assert cycle_bounds(date(2026, 1, 5), 15) == (date(2025, 12, 15), date(2026, 1, 15))
    assert cycle_bounds(date(2026, 2, 28), 28) == (date(2026, 2, 28), date(2026, 3, 28))
    assert cycle_bounds(date(2026, 6, 1), 1) == (date(2026, 6, 1), date(2026, 7, 1))


def test_unit_watch_gives_safe_daily_units():
    # 15 days of 8 units from 1 June: 120 used, 80 left for 15 days.
    watch = unit_watch(daily_series(make_readings([8] * 15, start=date(2026, 5, 31))), date(2026, 6, 15), 200, 1)
    assert watch["used_kwh"] == 120
    assert watch["safe_per_day"] == pytest.approx(5.3)
    assert watch["projected_kwh"] == 240
    assert watch["status"] == "risk"


def test_unit_watch_statuses():
    def status(per_day, limit):
        daily = daily_series(make_readings([per_day] * 15, start=date(2026, 5, 31)))
        return unit_watch(daily, date(2026, 6, 15), limit, 1)["status"]

    assert status(5, 200) == "safe"
    assert status(20, 200) == "over"
    assert unit_watch(daily_series([]), date(2026, 6, 15), 200, 1) is None


# --- Anomalies ---

def test_spike_is_flagged_and_explained():
    readings = make_readings([10, 11, 10, 9, 10, 11, 10, 10, 20])
    result = find_anomalies(readings, readings[-1].reading_date)
    assert result["enough_data"]
    assert [item["kwh"] for item in result["items"]] == [20]
    assert result["items"][0]["percent_above"] == 98


def test_normal_variation_is_not_flagged():
    readings = make_readings([10, 11, 10, 9, 10, 11, 10, 10, 11.5])
    assert find_anomalies(readings, readings[-1].reading_date)["items"] == []


def test_no_warning_without_enough_history():
    readings = make_readings([10, 10, 10, 40])
    result = find_anomalies(readings, readings[-1].reading_date)
    assert not result["enough_data"] and result["items"] == []


# --- Reports ---

def test_weekly_report_compares_per_day():
    # Monday 1 June 2026 onwards: a full week at 10, then two days at 12.
    rows = period_report(make_readings([10] * 7 + [12] * 2, start=date(2026, 5, 31)), "week", 50, 8)
    assert [(r["kwh"], r["days_covered"]) for r in rows] == [(70, 7), (24, 2)]
    assert rows[1]["change_percent"] == 20
    assert rows[0]["estimated_cost"] == 3500


def test_monthly_report_splits_months():
    rows = period_report(make_readings([10] * 40, start=date(2026, 5, 31)), "month", None, 12)
    assert [(r["kwh"], r["days_covered"]) for r in rows] == [(300, 30), (100, 10)]
    assert rows[0]["estimated_cost"] is None
