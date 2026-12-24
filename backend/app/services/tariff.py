"""Official residential slab rates, and the 200-unit cliff.

This sits beside the last-bill average in pricing.py. That one says what a unit cost last month.
This one shows what happens to the whole bill when a normal household meter crosses 200 units.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date

EFFECTIVE = date(2026, 2, 11)
SOURCE_NAME = "NEPRA, uniform residential tariff, February 2026"
SOURCE_URL = ("https://www.nepra.org.pk/tariff/Tariff/Ex-WAPDA%20DISCOS/2026/"
              "TRF-100%20XWDISCOS%20AND%20KE%20RATIONALIZATION%20OF%20TARIFF%2011-02-2026%202935-57.pdf")

PROTECTED_LIMIT = 200
LOOKBACK_MONTHS = 6
MAX_PROTECTED_LOAD_KW = 5

# (last unit of the slab, Rs per unit, fixed Rs per kW of sanctioned load per month)
PROTECTED = [(100, 10.54, 200), (200, 13.01, 300)]
UNPROTECTED = [
    (100, 22.44, 275), (200, 28.91, 300), (300, 33.10, 350), (400, 36.46, 400), (500, 38.95, 500),
    (600, 40.22, 675), (700, 41.85, 675), (math.inf, 47.20, 675),
]


@dataclass(frozen=True)
class SlabBill:
    """Base bill. GST, duty, FCA, QTA and surcharges are not included."""

    units: int
    protected: bool
    slab: str
    rate: float
    energy: float
    fixed: float | None  # None when the sanctioned load is not known

    @property
    def total(self) -> float:
        return self.energy + (self.fixed or 0)

    def as_dict(self) -> dict:
        return {"units": self.units, "protected": self.protected, "slab": self.slab, "rate": self.rate,
                "energy": round(self.energy), "fixed": round(self.fixed) if self.fixed is not None else None,
                "total": round(self.total)}


def slab_bill(units: float, protected: bool, load_kw: float | None = None) -> SlabBill:
    """Protected homes pay each slab at its own rate. Above 200, or unprotected, one rate covers all units."""
    billed = max(0, math.ceil(round(units, 6)))
    protected = protected and billed <= PROTECTED_LIMIT
    table = PROTECTED if protected else UNPROTECTED
    index = next(i for i, row in enumerate(table) if billed <= row[0])
    last, rate, fixed_rate = table[index]
    first = 1 if index == 0 else int(table[index - 1][0]) + 1
    if protected:
        energy = min(billed, 100) * PROTECTED[0][1] + max(0, billed - 100) * PROTECTED[1][1]
    else:
        energy = billed * rate
    return SlabBill(billed, protected, f"{first}+" if last == math.inf else f"{first}-{last}", rate, energy,
                    load_kw * fixed_rate if load_kw is not None else None)


@dataclass(frozen=True)
class Status:
    protected: bool
    months_known: int
    crossed: tuple[date, ...]
    recovery_months: int  # months to finish at or under 200, counting this one
    high_load: bool

    @property
    def assumed(self) -> bool:
        """True while fewer than six bills are saved and nothing rules protection out."""
        return self.protected and self.months_known < LOOKBACK_MONTHS


def protected_status(bills: list[tuple[date, float]], current_month: date, load_kw: float | None = None) -> Status:
    """Protected when none of the six months before `current_month` was over 200 units."""
    def months_ago(month: date) -> int:
        return (current_month.year - month.year) * 12 + current_month.month - month.month

    recent = {months_ago(month): (month, units) for month, units in bills if 1 <= months_ago(month) <= LOOKBACK_MONTHS}
    crossed = sorted(age for age, (_, units) in recent.items() if units > PROTECTED_LIMIT)
    high_load = load_kw is not None and load_kw >= MAX_PROTECTED_LOAD_KW
    return Status(
        protected=not crossed and not high_load, months_known=len(recent),
        crossed=tuple(recent[age][0] for age in reversed(crossed)),
        recovery_months=LOOKBACK_MONTHS + 1 - crossed[0] if crossed else 0, high_load=high_load)


def applies_to(account_type: str, billing_type: str) -> bool:
    return account_type == "household" and billing_type == "normal"


def guard(
    *, account_type: str, billing_type: str, bills: list[tuple[date, float]], current_month: date,
    load_kw: float | None, projected: float | None, used: float | None = None, days_remaining: int | None = None,
    planned: float | None = None, solar_agreement: str | None = None,
) -> dict:
    """Everything the 200 Unit Guard shows. Business and Time of Use meters keep their own pricing.

    No published rule says how the 200 units are counted once a home may export, so those homes get no verdict.
    """
    if not applies_to(account_type, billing_type):
        return {"applies": False, "reason": "tou" if billing_type == "tou" else "business"}
    if solar_agreement not in (None, "none"):
        return {"applies": False, "reason": "solar"}
    status = protected_status(bills, current_month, load_kw)
    at_limit = slab_bill(PROTECTED_LIMIT, status.protected, load_kw)
    over = slab_bill(PROTECTED_LIMIT + 1, status.protected, load_kw)
    left = PROTECTED_LIMIT - used if used is not None else None
    return {
        "applies": True, "reason": None, "protected": status.protected, "assumed": status.assumed,
        "high_load": status.high_load, "months_known": status.months_known, "crossed_months": list(status.crossed),
        "recovery_months": status.recovery_months, "load_kw": load_kw,
        "used": used, "projected": projected, "units_left": round(max(0.0, left), 1) if left is not None else None,
        "safe_per_day": round(max(0.0, left) / days_remaining, 1) if left is not None and days_remaining else None,
        "days_remaining": days_remaining,
        "will_cross": projected is not None and projected > PROTECTED_LIMIT,
        "bill": slab_bill(projected, status.protected, load_kw).as_dict() if projected is not None else None,
        # Where the cycle ends if the changes the user accepted are followed. The measured pace stays in "projected".
        "planned": planned,
        "planned_bill": slab_bill(planned, status.protected, load_kw).as_dict() if planned is not None else None,
        "needs_cut": (planned if planned is not None else projected or 0) > PROTECTED_LIMIT,
        "at_200": at_limit.as_dict(), "at_201": over.as_dict(), "jump": round(over.total) - round(at_limit.total),
        "source": SOURCE_NAME, "source_url": SOURCE_URL, "effective": EFFECTIVE,
    }
