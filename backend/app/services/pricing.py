"""Turns units into rupees using only prices the user supplied.

If the user has given neither a price nor a bill, costs are None. The app never guesses a price.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, time
from typing import Literal

from app.models import User
from app.services.energy import Usage, peak_hours, window_hours

PriceSource = Literal["manual", "bill", "profile", "none"]


def average_cost_per_unit(bill_pkr: float | None, units: float | None) -> float | None:
    """Average cost per unit = previous bill amount / previous units."""
    if bill_pkr is None or units is None or units <= 0 or bill_pkr <= 0:
        return None
    return bill_pkr / units


@dataclass(frozen=True)
class TimeOfUse:
    peak_rate: float
    offpeak_rate: float
    peak_start: time
    peak_end: time


@dataclass(frozen=True)
class Pricing:
    average_rate: float | None
    source: PriceSource
    bill_month: date | None = None
    tou: TimeOfUse | None = None

    @property
    def known(self) -> bool:
        return self.tou is not None or self.average_rate is not None

    def usage_cost(self, usage: Usage) -> float | None:
        """Monthly cost of one appliance."""
        if self.tou is not None:
            peak, _ = peak_hours(usage, self.tou.peak_start, self.tou.peak_end)
            share = peak / usage.hours_per_day if usage.hours_per_day else 0
            return usage.kwh * (share * self.tou.peak_rate + (1 - share) * self.tou.offpeak_rate)
        if self.average_rate is None:
            return None
        return usage.kwh * self.average_rate

    def saving(self, before: Usage, after: Usage) -> float | None:
        old, new = self.usage_cost(before), self.usage_cost(after)
        return None if old is None or new is None else old - new

    def effective_rate(self, usages: list[Usage]) -> float | None:
        """Price per unit for the whole home, weighted by when the listed appliances run."""
        if self.tou is None:
            return self.average_rate
        units = sum(usage.kwh for usage in usages)
        if units > 0:
            return sum(self.usage_cost(usage) or 0 for usage in usages) / units
        share = window_hours(self.tou.peak_start, self.tou.peak_end) / 24
        return share * self.tou.peak_rate + (1 - share) * self.tou.offpeak_rate


def pricing_for(user: User) -> Pricing:
    """Price order: the user's own figure, then their latest bill, then the bill from onboarding."""
    tariff, profile = user.tariff, user.profile
    rate, source, month = tariff.unit_price_pkr, "manual", None
    if rate is None:
        for bill in reversed(user.bills):
            rate = average_cost_per_unit(bill.amount_pkr, bill.units)
            if rate is not None:
                source, month = "bill", bill.month
                break
    if rate is None:
        rate, source = average_cost_per_unit(profile.previous_bill_pkr, profile.previous_units), "profile"
    if rate is None:
        source = "none"

    tou = None
    if tariff.tou_confirmed and profile.billing_type == "tou":
        tou = TimeOfUse(tariff.peak_rate_pkr, tariff.offpeak_rate_pkr, tariff.peak_start, tariff.peak_end)
    return Pricing(rate, source, month, tou)
