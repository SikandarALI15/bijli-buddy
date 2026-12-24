"""Core energy arithmetic. Pure functions, no database and no web framework."""

from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import time

MINUTES_PER_DAY = 24 * 60


@dataclass(frozen=True)
class Usage:
    """How one appliance is used."""

    wattage: float
    quantity: int
    hours_per_day: float
    days_per_month: int
    start_time: time | None = None
    peak_hours_per_day: float | None = None

    @classmethod
    def of(cls, appliance) -> Usage:
        return cls(
            wattage=appliance.wattage,
            quantity=appliance.quantity,
            hours_per_day=appliance.hours_per_day,
            days_per_month=appliance.days_per_month,
            start_time=appliance.start_time,
            peak_hours_per_day=appliance.peak_hours_per_day,
        )

    @property
    def kwh(self) -> float:
        return monthly_kwh(self.wattage, self.quantity, self.hours_per_day, self.days_per_month)

    def with_changes(self, **changes) -> Usage:
        """Change the usage. Peak hours typed in by the user shrink or grow in proportion."""
        updated = replace(self, **changes)
        if "peak_hours_per_day" not in changes and self.peak_hours_per_day is not None:
            ratio = updated.hours_per_day / self.hours_per_day if self.hours_per_day else 0
            updated = replace(updated, peak_hours_per_day=min(self.peak_hours_per_day * ratio, updated.hours_per_day))
        return updated


def monthly_kwh(wattage: float, quantity: int, hours_per_day: float, days_per_month: int) -> float:
    """Monthly kWh = watts x quantity x hours per day x days per month / 1000."""
    if min(wattage, quantity, hours_per_day, days_per_month) < 0:
        raise ValueError("Wattage, quantity, hours and days cannot be negative.")
    return wattage * quantity * hours_per_day * days_per_month / 1000


def _minutes(value: time) -> int:
    return value.hour * 60 + value.minute


def window_hours(start: time, end: time) -> float:
    """Length of a daily window. 22:00 to 02:00 is four hours."""
    return ((_minutes(end) - _minutes(start)) % MINUTES_PER_DAY) / 60


def overlap_hours(start: time, hours: float, window_start: time, window_end: time) -> float:
    """Hours of a run (start + duration) that fall inside a daily window, including past midnight."""
    run_start = _minutes(start)
    run_end = run_start + hours * 60
    win_start = _minutes(window_start)
    win_end = win_start + window_hours(window_start, window_end) * 60
    total = 0.0
    for shift in (-MINUTES_PER_DAY, 0, MINUTES_PER_DAY):
        total += max(0.0, min(run_end, win_end + shift) - max(run_start, win_start + shift))
    return min(total / 60, hours)


def peak_hours(usage: Usage, peak_start: time, peak_end: time) -> tuple[float, str]:
    """Peak hours per day and where the number came from: entered, schedule or assumed_even."""
    if usage.peak_hours_per_day is not None:
        return min(usage.peak_hours_per_day, usage.hours_per_day), "entered"
    if usage.start_time is not None:
        return overlap_hours(usage.start_time, usage.hours_per_day, peak_start, peak_end), "schedule"
    return usage.hours_per_day * window_hours(peak_start, peak_end) / 24, "assumed_even"
