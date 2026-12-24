"""Everything derived from meter readings: daily use, projections, the unit limit and reports."""

from __future__ import annotations

from calendar import monthrange
from dataclasses import dataclass
from datetime import date, timedelta

import numpy as np
import pandas as pd

MIN_DAYS_FOR_PROJECTION = 7
PROJECTION_WINDOW_DAYS = 30


@dataclass(frozen=True)
class Interval:
    """Consumption between two consecutive readings."""

    start: date
    end: date
    kwh: float

    @property
    def days(self) -> int:
        return (self.end - self.start).days

    @property
    def kwh_per_day(self) -> float:
        return self.kwh / self.days


def intervals(readings) -> list[Interval]:
    ordered = sorted(readings, key=lambda r: r.reading_date)
    return [
        Interval(a.reading_date, b.reading_date, b.reading_kwh - a.reading_kwh)
        for a, b in zip(ordered, ordered[1:])
        if b.reading_kwh >= a.reading_kwh and b.reading_date > a.reading_date
    ]


def daily_series(readings) -> pd.DataFrame:
    """One row per day. Gaps between readings are spread evenly and marked measured=False."""
    rows = [
        {"date": step.start + timedelta(days=offset), "kwh": step.kwh_per_day, "measured": step.days == 1}
        for step in intervals(readings)
        for offset in range(1, step.days + 1)
    ]
    return pd.DataFrame(rows, columns=["date", "kwh", "measured"])


def average_daily_kwh(daily: pd.DataFrame, as_of: date, days: int = PROJECTION_WINDOW_DAYS) -> float | None:
    recent = daily[daily["date"] > as_of - timedelta(days=days)]
    if len(recent) < MIN_DAYS_FOR_PROJECTION:
        return None
    return float(recent["kwh"].mean())


def cycle_bounds(day: date, start_day: int) -> tuple[date, date]:
    """First day of the billing cycle holding `day`, and first day of the next one."""
    start = day.replace(day=start_day)
    if day.day < start_day:
        start = (day.replace(day=1) - timedelta(days=1)).replace(day=start_day)
    following = start.replace(day=1) + timedelta(days=monthrange(start.year, start.month)[1])
    return start, following.replace(day=start_day)


def unit_watch(daily: pd.DataFrame, as_of: date, limit: int, start_day: int) -> dict | None:
    """Where this billing cycle is heading compared with the user's own unit limit."""
    start, following = cycle_bounds(as_of, start_day)
    cycle = daily[(daily["date"] >= start) & (daily["date"] <= as_of)]
    if cycle.empty:
        return None
    last_day = cycle["date"].max()
    length = (following - start).days
    elapsed = (last_day - start).days + 1
    # Readings that begin mid-cycle are scaled up to the elapsed days, and flagged.
    partial = len(cycle) < elapsed
    per_day = float(cycle["kwh"].sum()) / len(cycle)
    used = per_day * elapsed
    remaining_days = length - elapsed
    left = max(0.0, limit - used)
    projected = per_day * length
    return {
        "limit": limit,
        "cycle_start": start,
        "cycle_end": following - timedelta(days=1),
        "last_reading_date": last_day,
        "used_kwh": round(used, 1),
        "is_partial": partial,
        "days_elapsed": elapsed,
        "days_remaining": remaining_days,
        "current_per_day": round(per_day, 1),
        "safe_per_day": round(left / remaining_days, 1) if remaining_days else None,
        "projected_kwh": round(projected, 0),
        "status": "over" if used > limit else "risk" if projected > limit else "safe",
    }


def find_anomalies(readings, as_of: date, look_back_days: int = 7) -> dict:
    """Flag recent days far above the user's own normal.

    Each interval is compared with up to 14 earlier intervals. A flag needs both:
    at least 25% above their average, and above median + 3 robust standard deviations (MAD).
    """
    min_history, window = 7, 14
    steps = intervals(readings)
    result = {"enough_data": len(steps) > min_history, "intervals_available": len(steps),
              "intervals_needed": min_history + 1, "items": []}
    for index, step in enumerate(steps):
        if index < min_history or step.end <= as_of - timedelta(days=look_back_days):
            continue
        base = np.array([s.kwh_per_day for s in steps[max(0, index - window):index]])
        average, median = float(base.mean()), float(np.median(base))
        spread = max(1.4826 * float(np.median(np.abs(base - median))), 0.05 * median)
        threshold = max(average * 1.25, median + 3 * spread)
        if average > 0 and step.kwh_per_day > threshold:
            result["items"].append({
                "start": step.start, "date": step.end, "kwh": round(step.kwh_per_day, 1),
                "average_kwh": round(average, 1), "threshold_kwh": round(threshold, 1),
                "percent_above": round((step.kwh_per_day / average - 1) * 100),
                "compared_with": len(base),
            })
    return result


def period_report(readings, period: str, rate: float | None, count: int) -> list[dict]:
    """Weekly (Monday start) or monthly totals. Incomplete periods say how many days they cover."""
    daily = daily_series(readings)
    if daily.empty:
        return []
    frame = daily.assign(period=pd.PeriodIndex(pd.to_datetime(daily["date"]), freq="W-SUN" if period == "week" else "M"))
    rows = []
    for key, group in frame.groupby("period"):
        start, end = key.start_time.date(), key.end_time.date()
        total = float(group["kwh"].sum())
        rows.append({
            "start": start, "end": end, "kwh": round(total, 1), "days_covered": len(group),
            "days_in_period": (end - start).days + 1,
            "average_per_day": round(total / len(group), 1),
            "highest_day": group.loc[group["kwh"].idxmax(), "date"], "highest_kwh": round(float(group["kwh"].max()), 1),
            "estimated_cost": round(total * rate) if rate is not None else None,
        })
    # Compared per day, so a half-finished week is not reported as a drop.
    for previous, current in zip(rows, rows[1:]):
        base = previous["average_per_day"]
        current["change_percent"] = round((current["average_per_day"] / base - 1) * 100) if base else None
    rows[0]["change_percent"] = None
    return rows[-count:]
