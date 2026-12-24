"""Builds the dashboard and the shared "state of the home" used by several endpoints."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from functools import cached_property
from zoneinfo import ZoneInfo

import pandas as pd

from app.core.config import get_settings
from app.core.i18n import Lang, day_label, month_label, num, pick
from app.models import MonthlyBill, User
from app.services import recommendations as recs
from app.services import tariff
from app.services import usage_history as history
from app.services.energy import Usage, peak_hours
from app.services.forecast import forecast
from app.services.pricing import Pricing, pricing_for


def today_for(user: User) -> date:
    """The demo has a fixed date. Everyone else gets today's date in Pakistan."""
    if user.is_demo and user.demo_as_of:
        return user.demo_as_of
    return datetime.now(ZoneInfo(get_settings().timezone)).date()


@dataclass
class HomeState:
    """Lazily computed facts about one user, so each number has a single source."""

    user: User
    as_of: date = field(init=False)

    def __post_init__(self):
        self.as_of = today_for(self.user)

    @cached_property
    def pricing(self) -> Pricing:
        return pricing_for(self.user)

    @cached_property
    def usages(self) -> list[Usage]:
        return [Usage.of(item) for item in self.user.appliances]

    @cached_property
    def appliance_kwh(self) -> float:
        return sum(usage.kwh for usage in self.usages)

    @cached_property
    def rate(self) -> float | None:
        return self.pricing.effective_rate(self.usages)

    @cached_property
    def daily(self) -> pd.DataFrame:
        return history.daily_series(self.user.readings)

    @cached_property
    def daily_average(self) -> float | None:
        return history.average_daily_kwh(self.daily, self.as_of)

    @cached_property
    def suggestions(self) -> list[recs.Suggestion]:
        return recs.open_suggestions(self.user)

    @cached_property
    def anomalies(self) -> dict:
        return history.find_anomalies(self.user.readings, self.as_of)

    @cached_property
    def unit_watch(self) -> dict | None:
        tariff = self.user.tariff
        return history.unit_watch(self.daily, self.as_of, tariff.unit_limit, tariff.cycle_start_day)

    @cached_property
    def guard(self) -> dict:
        """The 200-unit check, from this cycle's meter pace or else the appliance list."""
        profile, watch, solar = self.user.profile, self.unit_watch, self.user.solar
        # An appliance list says what a home uses, not what it buys from the grid once it has panels.
        listed = self.estimate["kwh"] if solar is None else None
        cycle = watch["cycle_start"].replace(day=1) if watch else self.as_of.replace(day=1)
        return tariff.guard(
            account_type=profile.account_type, billing_type=profile.billing_type,
            bills=[(bill.month, bill.units) for bill in self.user.bills], current_month=cycle,
            load_kw=profile.sanctioned_load_kw, projected=watch["projected_kwh"] if watch else listed,
            used=watch["used_kwh"] if watch else None, days_remaining=watch["days_remaining"] if watch else None,
            planned=self._planned_units(watch) if watch else None,
            solar_agreement=solar.agreement if solar else None)

    def _planned_units(self, watch: dict) -> float | None:
        """Meter projection minus what accepted changes save on the days left.

        Days already metered after a change are part of the pace, so that share is not subtracted again.
        """
        saved = 0.0
        for row in self.user.recommendations:
            if row.status == "adopted" and row.kwh_saved and row.acted_on >= watch["cycle_start"]:
                metered = max(0, (watch["last_reading_date"] - row.acted_on).days)
                saved += row.kwh_saved / 30 * watch["days_remaining"] * max(0.0, 1 - metered / watch["days_elapsed"])
        return round(max(watch["used_kwh"], watch["projected_kwh"] - saved), 1) if saved else None

    @cached_property
    def cuts(self) -> dict:
        """Each suggestion priced on the whole slab bill of this cycle. See recommendations.guard_cuts."""
        return recs.guard_cuts(self.suggestions, self.guard)

    @cached_property
    def forecast(self) -> dict:
        bills = [(bill.month, bill.units) for bill in self.user.bills]
        result = forecast(bills, self.as_of, self.daily_average)
        units = result["predicted_kwh"]
        result["estimated_cost"] = round(units * self.rate) if units is not None and self.rate is not None else None
        return result

    @cached_property
    def estimate(self) -> dict:
        """Monthly estimate. Meter readings win over the appliance list, then the last bill."""
        watch = self.unit_watch
        if watch and self.daily_average is not None and watch["days_elapsed"] >= history.MIN_DAYS_FOR_PROJECTION:
            units, basis = watch["projected_kwh"], "meter"
        elif self.daily_average is not None:
            units, basis = self.daily_average * 30, "meter"
        elif self.appliance_kwh > 0:
            units, basis = self.appliance_kwh, "appliances"
        elif self.user.bills:
            units, basis = self.user.bills[-1].units, "last_bill"
        elif self.user.profile.previous_units:
            units, basis = self.user.profile.previous_units, "last_bill"
        else:
            units, basis = None, "none"
        coverage = None
        if basis == "meter" and units and self.appliance_kwh:
            coverage = round(self.appliance_kwh / units * 100)
        return {
            "kwh": round(units, 1) if units is not None else None, "basis": basis,
            "cost": round(units * self.rate) if units is not None and self.rate is not None else None,
            "appliance_coverage_percent": coverage,
        }

    @cached_property
    def previous_bill(self) -> MonthlyBill | None:
        current = self.as_of.replace(day=1)
        return next((bill for bill in reversed(self.user.bills) if bill.month < current), None)

    def bill_check(self) -> dict | None:
        """Compare the latest bill with the meter readings of the same cycle, when they cover most of it."""
        bill = self.user.bills[-1] if self.user.bills else None
        if bill is None or self.daily.empty:
            return None
        start, following = history.cycle_bounds(
            bill.month.replace(day=self.user.tariff.cycle_start_day), self.user.tariff.cycle_start_day)
        days = (following - start).days
        cycle = self.daily[(self.daily["date"] >= start) & (self.daily["date"] < following)]
        if len(cycle) < 0.8 * days:
            return None
        metered = float(cycle["kwh"].mean()) * days
        gap = bill.units - metered
        higher = gap > max(5, 0.05 * metered)
        rupees = None
        if higher and self.guard["applies"]:
            profile = self.user.profile
            status = tariff.protected_status([(b.month, b.units) for b in self.user.bills], bill.month, profile.sanctioned_load_kw)
            rupees = round(tariff.slab_bill(bill.units, status.protected, profile.sanctioned_load_kw).total
                           - tariff.slab_bill(metered, status.protected, profile.sanctioned_load_kw).total)
        elif higher and self.rate is not None:
            rupees = round(gap * self.rate)
        return {"month": bill.month, "billed": round(bill.units, 1), "metered": round(metered, 1),
                "days_covered": len(cycle), "days_in_cycle": days, "higher": higher,
                "unit_gap": round(gap, 1), "rupee_gap": rupees}

    def price_info(self) -> dict:
        tou = self.pricing.tou
        return {
            "rate": round(self.rate, 2) if self.rate is not None else None,
            "source": "tou" if tou else self.pricing.source, "bill_month": self.pricing.bill_month,
            "peak_rate": tou.peak_rate if tou else None, "offpeak_rate": tou.offpeak_rate if tou else None,
        }


def appliance_rows(state: HomeState) -> list[dict]:
    rows = []
    for item, usage in zip(state.user.appliances, state.usages):
        cost = state.pricing.usage_cost(usage)
        peak = basis = None
        if state.pricing.tou:
            peak, basis = peak_hours(usage, state.pricing.tou.peak_start, state.pricing.tou.peak_end)
        rows.append({
            "appliance": item, "monthly_kwh": round(usage.kwh, 1),
            "share_percent": round(usage.kwh / state.appliance_kwh * 100, 1) if state.appliance_kwh else 0,
            "monthly_cost": round(cost) if cost is not None else None,
            "peak_hours_used": round(peak, 2) if peak is not None else None, "peak_basis": basis,
        })
    return sorted(rows, key=lambda row: row["monthly_kwh"], reverse=True)


def progress(state: HomeState) -> dict:
    adopted = [row for row in state.user.recommendations if row.status == "adopted"]
    goal_percent = state.user.profile.savings_goal_percent
    saved = sum(row.kwh_saved or 0 for row in adopted)
    rupees = sum(row.pkr_saved or 0 for row in adopted)
    # The goal is a share of what the listed appliances would use without the adopted changes.
    baseline = state.appliance_kwh + saved
    goal = baseline * goal_percent / 100
    return {
        "goal_percent": goal_percent, "goal_kwh": round(goal, 1), "adopted_kwh": round(saved, 1),
        "adopted_pkr": round(rupees), "adopted_count": len(adopted),
        "percent": round(min(100, saved / goal * 100)) if goal else 0,
    }


def savings_trend(user: User) -> list[dict]:
    points, kwh, pkr = [], 0.0, 0.0
    for row in sorted((r for r in user.recommendations if r.status == "adopted"), key=lambda r: (r.acted_on, r.id)):
        kwh += row.kwh_saved or 0
        pkr += row.pkr_saved or 0
        points.append({"date": row.acted_on, "kwh": round(kwh, 1), "pkr": round(pkr)})
    return points


def anomaly_text(item: dict, lang: Lang) -> str:
    first, last = day_label(item["start"] + timedelta(days=1)), day_label(item["date"])
    if first == last:
        en, ur = f"On {last} you used {num(item['kwh'], 1)} units.", f"{last} ko {num(item['kwh'], 1)} units lage."
    else:
        en = f"From {first} to {last} you used {num(item['kwh'], 1)} units a day."
        ur = f"{first} se {last} tak roz {num(item['kwh'], 1)} units lage."
    return pick(
        lang,
        f"{en} That is {item['percent_above']}% above your average of "
        f"{num(item['average_kwh'], 1)} over the {item['compared_with']} readings before it.",
        f"{ur} Us se pehle ki {item['compared_with']} readings ka average "
        f"{num(item['average_kwh'], 1)} tha, yani {item['percent_above']}% zyada.",
    )


def messages(state: HomeState, lang: Lang) -> list[dict]:
    found: list[dict] = []

    def add(tone: str, en: str, ur: str, link: str):
        found.append({"tone": tone, "text": pick(lang, en, ur), "link": link})

    watch, guard = state.unit_watch, state.guard
    if watch and guard["applies"] and guard["will_cross"] and not guard["needs_cut"]:
        plan_bill = guard["planned_bill"]
        add("good",
            f"With the change you accepted, this cycle should end near {num(guard['planned'])} units, a base bill of about Rs {num(plan_bill['total'])}. Your meter pace so far is {num(guard['projected'])}, so keep adding readings to see it drop.",
            f"Aap ne jo mashwara maana us se yeh cycle taqreeban {num(guard['planned'])} units par khatam hoga, yani base bill taqreeban {num(plan_bill['total'])} rupay. Meter ki ab tak ki raftaar {num(guard['projected'])} ki hai, is liye readings likhte rahein.",
            "usage")
    elif watch and guard["applies"] and guard["will_cross"] and watch["used_kwh"] <= tariff.PROTECTED_LIMIT:
        now, stay = guard["bill"], guard["at_200"]
        add("critical",
            f"You are heading for {num(now['units'])} units, a base bill of about Rs {num(now['total'])}. Stopping at 200 makes it about Rs {num(stay['total'])}.",
            f"Aap {num(now['units'])} units tak ja rahe hain, yani base bill taqreeban {num(now['total'])} rupay. 200 par ruk jayein to taqreeban {num(stay['total'])} rupay.",
            "usage")
        plan = state.cuts["plan"]
        if plan and plan["keeps_under"]:
            names = ", ".join(recs.title_for(item.code, item.appliance.name, lang) for item in plan["items"])
            add("good", f"{names}: this brings you to about {num(plan['units_after'])} units.",
                f"{names}: is se aap taqreeban {num(plan['units_after'])} units par aa jayenge.", "save")
    elif watch and watch["status"] == "over":
        add("critical", f"You have crossed your limit of {watch['limit']} units in this billing cycle.",
            f"Is billing cycle mein aap {watch['limit']} units ki limit paar kar chuke hain.", "usage")
    elif watch and watch["status"] == "risk" and watch["safe_per_day"] is not None:
        add("warning",
            f"At this pace you will reach {num(watch['projected_kwh'])} units. Stay under {num(watch['safe_per_day'], 1)} units a day to finish within {watch['limit']}.",
            f"Isi raftaar se {num(watch['projected_kwh'])} units ho jayenge. {watch['limit']} ke andar rehne ke liye roz {num(watch['safe_per_day'], 1)} units se kam chalayein.",
            "usage")

    if guard["reason"] == "solar":
        add("info",
            "Your home has a solar agreement. We found no published rule on how your 200 units are counted, so check the status on your bill.",
            "Aap ke ghar ka solar agreement hai. Aap ke 200 units kaise gine jate hain, is ka shaya shuda rule nahi mila, is liye bill par status dekhein.",
            "solar")

    for item in state.anomalies["items"][-1:]:
        found.append({"tone": "warning", "text": anomaly_text(item, lang), "link": "usage"})

    recent = state.user.bills[-3:]
    units = state.estimate["kwh"]
    if recent and units and state.estimate["basis"] in ("meter", "appliances"):
        average = sum(bill.units for bill in recent) / len(recent)
        change = (units / average - 1) * 100
        if change > 5:
            add("warning", f"Your electricity consumption is {num(change)}% higher than your previous average.",
                f"Aap ki bijli ka istemal pichlay average se {num(change)}% zyada hai.", "usage")
        elif change < -5:
            add("good", f"Your consumption is {num(-change)}% lower than your previous average.",
                f"Aap ka istemal pichlay average se {num(-change)}% kam hai.", "usage")

    top = next(iter(recs.best_habits(state.suggestions)), None)
    if top is not None and not state.cuts["plan"]:
        title = recs.title_for(top.code, top.appliance.name, lang)
        if top.pkr is not None:
            add("info", f"{title}: about Rs {num(top.pkr)} a month.",
                f"{title}: mahine ke taqreeban {num(top.pkr)} rupay bach sakte hain.", "save")
        else:
            add("info", f"{title}: about {num(top.kwh or 0, 1)} units a month.",
                f"{title}: mahine ke taqreeban {num(top.kwh or 0, 1)} units bach sakte hain.", "save")

    coverage = state.estimate["appliance_coverage_percent"]
    if coverage is not None and not 80 <= coverage <= 120:
        add("info", f"Your appliance list explains {coverage}% of your metered use. Check hours, or add what is missing.",
            f"Aap ki list metered istemal ka {coverage}% batati hai. Ghante check karein ya baqi cheezein shamil karein.",
            "appliances")
    if state.appliance_kwh > 0 and state.rate is None:
        add("info", "Add a past bill or a unit price to see costs in rupees.",
            "Rupay mein kharcha dekhne ke liye purana bill ya unit ka rate likhein.", "bill")
    return found


def monthly_chart(state: HomeState) -> list[dict]:
    """Bills plus this month's estimate. Estimated points are flagged for the chart."""
    rows = [{"month": bill.month, "label": month_label(bill.month), "kwh": round(bill.units, 1),
             "amount": round(bill.amount_pkr) if bill.amount_pkr is not None else None, "estimated": False}
            for bill in state.user.bills[-11:]]
    current = state.as_of.replace(day=1)
    if state.estimate["kwh"] is not None and state.estimate["basis"] in ("meter", "appliances"):
        if not any(row["month"] == current for row in rows):
            rows.append({"month": current, "label": month_label(current), "kwh": state.estimate["kwh"],
                         "amount": state.guard["bill"]["total"] if state.guard["applies"] and state.guard["will_cross"]
                         else state.estimate["cost"], "estimated": True})
    return rows


def daily_chart(state: HomeState, days: int = 30) -> list[dict]:
    daily = state.daily[state.daily["date"] > state.as_of - timedelta(days=days)]
    unusual = {item["date"] for item in state.anomalies["items"]}
    return [{"date": row.date, "label": day_label(row.date), "kwh": round(row.kwh, 1),
             "measured": bool(row.measured), "unusual": row.date in unusual} for row in daily.itertuples()]


def build_dashboard(state: HomeState, lang: Lang) -> dict:
    rows = appliance_rows(state)
    top = rows[0] if rows and rows[0]["monthly_kwh"] > 0 else None
    previous = state.previous_bill
    previous_units = previous.units if previous else state.user.profile.previous_units
    units = state.estimate["kwh"]
    return {
        "as_of": state.as_of, "is_demo": state.user.is_demo, "name": state.user.name,
        "estimate": state.estimate, "price": state.price_info(),
        "previous": {
            "month": previous.month if previous else None,
            "kwh": round(previous_units, 1) if previous_units else None,
            "amount": (previous.amount_pkr if previous else state.user.profile.previous_bill_pkr),
            "change_percent": round((units / previous_units - 1) * 100, 1)
            if units and previous_units and state.estimate["basis"] != "last_bill" else None,
        },
        "expected_savings": recs.expected_savings(state.suggestions),
        "top_appliance": {"name": top["appliance"].name, "category": top["appliance"].category,
                          "monthly_kwh": top["monthly_kwh"], "share_percent": top["share_percent"],
                          "monthly_cost": top["monthly_cost"]} if top else None,
        "progress": progress(state), "unit_watch": state.unit_watch, "guard": state.guard, "messages": messages(state, lang),
        "forecast": state.forecast, "has_solar": state.user.solar is not None,
        "charts": {
            "daily": daily_chart(state), "monthly": monthly_chart(state),
            "appliances": [{"name": row["appliance"].name, "category": row["appliance"].category,
                            "kwh": row["monthly_kwh"], "share_percent": row["share_percent"],
                            "cost": row["monthly_cost"]} for row in rows if row["monthly_kwh"] > 0],
        },
        "counts": {"appliances": len(rows), "readings": len(state.user.readings), "bills": len(state.user.bills)},
    }
