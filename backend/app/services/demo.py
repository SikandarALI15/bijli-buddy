"""Synthetic Karachi household. Invented for demonstration, not measured from a real home."""

from __future__ import annotations

from datetime import date, time, timedelta

import numpy as np
from sqlalchemy.orm import Session

from app.models import (
    Appliance, BatteryConfiguration, MeterReading, MonthlyBill, OutageRecord, SavingsSimulation, User,
)
from app.services import recommendations as recs

AS_OF = date(2026, 9, 20)
FIRST_READING = date(2026, 6, 30)
UNUSUAL_DAY = date(2026, 9, 18)
SOURCE = "demo"

# (first day of month, units, invented average price per unit)
_BILLS = [
    (date(2025, 3, 1), 318, 44.6), (date(2025, 4, 1), 442, 45.1), (date(2025, 5, 1), 588, 46.8),
    (date(2025, 6, 1), 652, 47.5), (date(2025, 7, 1), 640, 47.4), (date(2025, 8, 1), 604, 47.0),
    (date(2025, 9, 1), 572, 46.7), (date(2025, 10, 1), 486, 45.9), (date(2025, 11, 1), 324, 44.2),
    (date(2025, 12, 1), 232, 42.9), (date(2026, 1, 1), 221, 42.8), (date(2026, 2, 1), 246, 43.5),
    (date(2026, 3, 1), 336, 45.0), (date(2026, 4, 1), 458, 46.2), (date(2026, 5, 1), 606, 48.1),
    (date(2026, 6, 1), 668, 48.9),
]
_READING_BILL_RATES = {date(2026, 7, 1): 48.7, date(2026, 8, 1): 48.4}


def _daily_use() -> list[tuple[date, float]]:
    """Daily units from 1 July to the snapshot date. Seeded, so every run is identical."""
    rng = np.random.default_rng(2026)
    base = {7: 21.0, 8: 20.0, 9: 19.2}
    rows, day = [], FIRST_READING + timedelta(days=1)
    while day <= AS_OF:
        weekend = 1.6 if day.weekday() == 6 else 0.0
        value = base[day.month] + weekend + float(rng.normal(0, 1.0))
        rows.append((day, 31.4 if day == UNUSUAL_DAY else round(value, 1)))
        day += timedelta(days=1)
    return rows


def load_demo(db: Session, user: User) -> None:
    """Fill an empty workspace with the demo household."""
    user.name, user.is_demo, user.demo_as_of = "Demo Family", True, AS_OF
    profile, tariff = user.profile, user.tariff
    profile.city, profile.provider, profile.account_type = "Karachi", "K-Electric", "household"
    profile.people, profile.meter_type, profile.billing_type = 6, "single_phase", "normal"
    profile.savings_goal_percent, profile.onboarded = 10.0, True
    tariff.unit_limit, tariff.cycle_start_day = 550, 1

    # Two changes below are adopted through the real engine, so they start at their "before" values.
    user.appliances.extend(
        Appliance(name=name, category=category, wattage=watts, quantity=quantity, hours_per_day=hours,
                  days_per_month=days, start_time=start, source=SOURCE)
        for name, category, watts, quantity, hours, days, start in [
            ("Bedroom AC", "ac", 1500, 1, 8, 28, time(22, 0)),
            ("Ceiling fans", "ceiling_fan", 80, 4, 12, 30, None),
            ("Refrigerator", "refrigerator", 150, 1, 10, 30, None),
            ("LED lights", "led_bulb", 15, 8, 6, 30, time(18, 30)),
            ("Water motor", "water_motor", 750, 1, 2, 30, time(7, 0)),
            ("Electric iron", "iron", 1000, 1, 0.5, 20, time(19, 0)),
            ("Television", "television", 100, 1, 5, 30, time(19, 0)),
        ]
    )

    reading, total_by_month = 14_520.0, {}
    user.readings.append(MeterReading(reading_date=FIRST_READING, reading_kwh=reading, source=SOURCE))
    for day, units in _daily_use():
        reading = round(reading + units, 1)
        total_by_month[day.replace(day=1)] = total_by_month.get(day.replace(day=1), 0) + units
        user.readings.append(MeterReading(reading_date=day, reading_kwh=reading, source=SOURCE))

    bills = [(month, float(units), rate) for month, units, rate in _BILLS]
    bills += [(month, round(total_by_month[month]), rate) for month, rate in _READING_BILL_RATES.items()]
    user.bills.extend(MonthlyBill(month=m, units=u, amount_pkr=round(u * r), source=SOURCE) for m, u, r in bills)
    db.flush()

    for code, acted_on in (("led_upgrade", date(2026, 9, 5)), ("motor_hours", date(2026, 9, 12))):
        suggestion = next(s for s in recs.open_suggestions(user) if s.code == code)
        recs.record(user, suggestion, "adopted", acted_on)
        db.flush()

    loads = [
        {"name": "Ceiling fans", "wattage": 80, "quantity": 2, "essential": True},
        {"name": "LED lights", "wattage": 10, "quantity": 4, "essential": True},
        {"name": "Wi-Fi router", "wattage": 10, "quantity": 1, "essential": True},
        {"name": "Television", "wattage": 100, "quantity": 1, "essential": False},
    ]
    user.battery_configs.append(BatteryConfiguration(
        name="Home UPS", voltage=12, capacity_ah=180, usable_percent=50, efficiency_percent=80,
        desired_hours=4, loads=loads, source=SOURCE))
    user.outages.extend(
        OutageRecord(outage_date=day, area="Gulshan-e-Iqbal", start_time=start, end_time=end,
                     duration_minutes=minutes, source=SOURCE)
        for day, start, end, minutes in [
            (date(2026, 9, 16), time(14, 0), time(16, 0), 120), (date(2026, 9, 17), time(20, 30), time(22, 0), 90),
            (date(2026, 9, 19), time(14, 0), time(16, 30), 150),
        ]
    )
    user.simulations.append(SavingsSimulation(
        appliance_name="Bedroom AC", current_hours=8, new_hours=6, current_kwh=336, new_kwh=252, kwh_saved=84,
        pkr_saved=round(84 * _READING_BILL_RATES[date(2026, 8, 1)])))
