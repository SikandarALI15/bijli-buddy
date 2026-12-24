"""Synthetic Karachi household. Invented for demonstration, not measured from a real home."""

from __future__ import annotations

from datetime import date, time, timedelta

import numpy as np
from sqlalchemy.orm import Session

from app.models import (
    Appliance, BatteryConfiguration, MeterReading, MonthlyBill, OutageRecord, SavingsSimulation, SolarMonth, SolarSystem,
    User,
)
from app.services import recommendations as recs
from app.services.solar import NEW_RATE
from app.services.tariff import slab_bill

AS_OF = date(2026, 9, 10)
FIRST_READING = date(2026, 6, 30)
SOURCE = "demo"

# Invented units. No month is over 200, so the home is protected when September starts.
_BILLS = [
    (date(2025, 3, 1), 142), (date(2025, 4, 1), 168), (date(2025, 5, 1), 188), (date(2025, 6, 1), 196),
    (date(2025, 7, 1), 194), (date(2025, 8, 1), 191), (date(2025, 9, 1), 186), (date(2025, 10, 1), 171),
    (date(2025, 11, 1), 138), (date(2025, 12, 1), 121), (date(2026, 1, 1), 118), (date(2026, 2, 1), 124),
    (date(2026, 3, 1), 145), (date(2026, 4, 1), 172), (date(2026, 5, 1), 191), (date(2026, 6, 1), 198),
]
SANCTIONED_LOAD_KW = 2.0
# Invented share for taxes and adjustments, so a bill is a little above its base amount.
_TAX_FACTOR = 1.22
# 1 to 10 September: 71.3 units, a pace of 214 for the month. The 8th is unusually high.
_SEPTEMBER = [6.6, 6.8, 6.5, 6.9, 6.7, 7.2, 6.6, 10.9, 6.6, 6.5]


def _daily_use() -> list[tuple[date, float]]:
    """Daily units from 1 July to the snapshot date. Seeded, so every run is identical."""
    rng = np.random.default_rng(2026)
    summer = [FIRST_READING + timedelta(days=offset) for offset in range(1, 63)]
    rows = [(day, round(6.2 + float(rng.normal(0, 0.25)), 1)) for day in summer]
    return rows + [(date(2026, 9, index), units) for index, units in enumerate(_SEPTEMBER, start=1)]


def load_demo(db: Session, user: User) -> None:
    """Fill an empty workspace with the demo household."""
    user.name, user.is_demo, user.demo_as_of = "Demo Family", True, AS_OF
    profile, tariff = user.profile, user.tariff
    profile.city, profile.provider, profile.account_type = "Karachi", "K-Electric", "household"
    profile.people, profile.meter_type, profile.billing_type = 6, "single_phase", "normal"
    profile.savings_goal_percent, profile.onboarded = 10.0, True
    profile.sanctioned_load_kw = SANCTIONED_LOAD_KW
    tariff.unit_limit, tariff.cycle_start_day = 200, 1

    # Two changes below are adopted through the real engine, so they start at their "before" values.
    user.appliances.extend(
        Appliance(name=name, category=category, wattage=watts, quantity=quantity, hours_per_day=hours,
                  days_per_month=days, start_time=start, source=SOURCE)
        for name, category, watts, quantity, hours, days, start in [
            ("Bedroom AC", "ac", 1100, 1, 4, 27, time(22, 0)),
            ("Ceiling fans", "ceiling_fan", 80, 2, 10, 30, None),
            ("Refrigerator", "refrigerator", 150, 1, 7, 30, None),
            ("LED lights", "led_bulb", 15, 4, 5, 30, time(18, 30)),
            ("Water motor", "water_motor", 500, 1, 1, 30, time(7, 0)),
            ("Electric iron", "iron", 1000, 1, 0.2, 15, time(19, 0)),
            ("Television", "television", 60, 1, 4, 30, time(19, 0)),
        ]
    )

    reading, total_by_month = 14_520.0, {}
    user.readings.append(MeterReading(reading_date=FIRST_READING, reading_kwh=reading, source=SOURCE))
    for day, units in _daily_use():
        reading = round(reading + units, 1)
        total_by_month[day.replace(day=1)] = total_by_month.get(day.replace(day=1), 0) + units
        user.readings.append(MeterReading(reading_date=day, reading_kwh=reading, source=SOURCE))

    bills = _BILLS + [(month, round(total_by_month[month])) for month in (date(2026, 7, 1), date(2026, 8, 1))]
    user.bills.extend(
        MonthlyBill(month=month, units=float(units), source=SOURCE,
                    amount_pkr=round(slab_bill(units, True, SANCTIONED_LOAD_KW).total * _TAX_FACTOR))
        for month, units in bills)
    db.flush()

    for code, acted_on in (("led_upgrade", date(2026, 8, 20)), ("motor_hours", date(2026, 8, 27))):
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
            (date(2026, 9, 6), time(14, 0), time(16, 0), 120), (date(2026, 9, 7), time(20, 30), time(22, 0), 90),
            (date(2026, 9, 9), time(14, 0), time(16, 30), 150),
        ]
    )
    user.simulations.append(SavingsSimulation(
        appliance_name="Bedroom AC", current_hours=4, new_hours=3, current_kwh=118.8, new_kwh=89.1, kwh_saved=29.7,
        pkr_saved=round(29.7 * user.bills[-1].amount_pkr / user.bills[-1].units)))


# Invented 2 kW rooftop: (month, imported, exported, generated). August output and credit are low on purpose,
# so the demo shows both checks.
_SOLAR_MONTHS = [
    (date(2026, 3, 1), 120, 150, 286), (date(2026, 4, 1), 135, 135, 275), (date(2026, 5, 1), 160, 120, 268),
    (date(2026, 6, 1), 185, 95, 236), (date(2026, 7, 1), 200, 70, 196), (date(2026, 8, 1), 215, 55, 160),
]
_AUGUST_CREDIT = 210


def add_sample_solar(user: User) -> None:
    """The demo home with panels. Kept out of load_demo, whose story is a home without them."""
    user.solar = SolarSystem(
        agreement="new", size_kw=2, approved_kw=2, agreement_ends=date(2031, 2, 28), last_cleaned=date(2026, 8, 12),
        cost_pkr=320_000)
    user.solar_months.extend(
        SolarMonth(month=month, imported_kwh=bought, exported_kwh=sold, generated_kwh=made,
                   credit_pkr=_AUGUST_CREDIT if month.month == 8 else round(sold * NEW_RATE))
        for month, bought, sold, made in _SOLAR_MONTHS)
