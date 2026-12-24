"""Rule-based saving suggestions.

Each rule proposes a concrete change to one of the user's appliances. The saving is always
(usage now - usage after the change), using the same formula as the rest of the app. Where a
saving cannot be worked out from the user's data, the suggestion says so instead of guessing.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, time

from app.core.i18n import Lang, num, pick
from app.models import Appliance, Recommendation, User
from app.services.energy import Usage, peak_hours
from app.services.pricing import Pricing, pricing_for
from app.services.reference import INVERTER_RATIO, UPGRADE_WATTS
from app.services.tariff import PROTECTED_LIMIT, slab_bill

SHIFTABLE = {"washing_machine", "iron", "water_motor"}
COOLING = {"ac", "inverter_ac"}
LIGHTS = {"led_bulb", "tube_light"}
PRIORITY_ORDER = {"high": 0, "medium": 1, "low": 2}


@dataclass
class Suggestion:
    code: str
    kind: str  # habit: free change, upgrade: needs a purchase, tip: no calculable saving
    appliance: Appliance
    change: dict = field(default_factory=dict)
    kwh: float | None = None
    pkr: float | None = None
    priority: str = "low"

    @property
    def key(self) -> str:
        return f"{self.code}:{self.appliance.id}"

    @property
    def before(self) -> Usage:
        return Usage.of(self.appliance)

    @property
    def after(self) -> Usage:
        return self.before.with_changes(**self.change)


def _half_hours(value: float) -> float:
    return round(value * 2) / 2


def _rules_for(item: Appliance, share: float, pricing: Pricing) -> list[tuple[str, str, dict]]:
    hours, category = item.hours_per_day, item.category
    found: list[tuple[str, str, dict]] = []

    if category in COOLING:
        if hours >= 4:
            found.append(("ac_hours", "habit", {"hours_per_day": hours - (2 if hours >= 7 else 1)}))
        if category == "ac":
            found.append(("ac_inverter", "upgrade", {"wattage": round(item.wattage * INVERTER_RATIO)}))
    elif category == "ceiling_fan":
        if hours >= 10:
            found.append(("fan_hours", "habit", {"hours_per_day": hours - 2}))
        if item.wattage >= 60:
            found.append(("fan_upgrade", "upgrade", {"wattage": UPGRADE_WATTS["ceiling_fan"]}))
    elif category in LIGHTS:
        if hours >= 5:
            found.append(("lights_off", "habit", {"hours_per_day": hours - 1}))
        if item.wattage > UPGRADE_WATTS[category] * 1.4:
            found.append(("led_upgrade", "upgrade", {"wattage": UPGRADE_WATTS[category]}))
    elif category == "water_motor":
        if hours >= 1:
            found.append(("motor_hours", "habit", {"hours_per_day": hours - (0.5 if hours > 1 else 0.25)}))
    elif category == "iron":
        if hours * item.days_per_month >= 8 and hours >= 0.4:
            found.append(("iron_batch", "habit", {"hours_per_day": round(hours * 0.75, 2)}))
    elif category in {"television", "computer"}:
        if hours >= 4:
            found.append(("screen_hours", "habit", {"hours_per_day": hours - 1}))
        found.append(("standby", "tip", {}))
    elif category == "refrigerator":
        if share >= 0.05:
            found.append(("fridge_care", "tip", {}))
    elif share >= 0.15 and hours >= 2:
        found.append(("review_high", "habit", {"hours_per_day": _half_hours(hours * 0.8)}))

    if pricing.tou is not None and category in SHIFTABLE:
        peak, basis = peak_hours(Usage.of(item), pricing.tou.peak_start, pricing.tou.peak_end)
        # Only when the user told us it runs at peak time, not when peak use is merely assumed.
        if peak > 0 and basis != "assumed_even":
            found.append(("shift_offpeak", "habit", {"peak_hours_per_day": 0.0, "start_time": None}))
    return found


def _priority(suggestion: Suggestion, total_kwh: float, total_cost: float | None) -> str:
    if suggestion.kind == "tip":
        return "low"
    share = (suggestion.kwh or 0) / total_kwh if total_kwh else 0
    if suggestion.pkr is not None and total_cost:
        share = max(share, suggestion.pkr / total_cost)
    return "high" if share >= 0.05 else "medium" if share >= 0.015 else "low"


def open_suggestions(user: User) -> list[Suggestion]:
    pricing = pricing_for(user)
    usages = {item.id: Usage.of(item) for item in user.appliances}
    total = sum(usage.kwh for usage in usages.values())
    costs = [pricing.usage_cost(usage) for usage in usages.values()]
    total_cost = sum(costs) if costs and all(cost is not None for cost in costs) else None
    dismissed = {row.key for row in user.recommendations if row.status == "dismissed"}

    result = []
    for item in user.appliances:
        usage = usages[item.id]
        if usage.kwh <= 0:
            continue
        for code, kind, change in _rules_for(item, usage.kwh / total, pricing):
            suggestion = Suggestion(code, kind, item, change)
            if suggestion.key in dismissed:
                continue
            if kind != "tip":
                suggestion.kwh = usage.kwh - suggestion.after.kwh
                suggestion.pkr = pricing.saving(usage, suggestion.after)
                if suggestion.kwh <= 0 and (suggestion.pkr or 0) <= 0:
                    continue
            suggestion.priority = _priority(suggestion, total, total_cost)
            result.append(suggestion)
    return sorted(result, key=lambda s: (PRIORITY_ORDER[s.priority], s.kind != "habit", -(s.pkr or s.kwh or 0)))


def guard_cuts(suggestions: list[Suggestion], guard: dict) -> dict:
    """What each change does to this cycle's whole slab bill when the home is near 200 units.

    Only the days left in the cycle count, so a change made late in the month saves less.
    """
    projected = guard["planned"] if guard.get("planned") is not None else guard.get("projected")
    if not guard["applies"] or projected is None or not 180 <= projected <= 300:
        return {"by_key": {}, "plan": None}
    remaining = guard["days_remaining"] if guard["days_remaining"] is not None else 30
    share = min(1.0, remaining / 30)

    def result(kwh: float) -> dict:
        after = max(guard["used"] or 0.0, projected - kwh * share)
        now, then = (slab_bill(units, guard["protected"], guard["load_kw"]).total for units in (projected, after))
        return {"units_after": round(after), "bill_now": round(now), "bill_after": round(then),
                "bill_saving": round(now) - round(then), "keeps_under": after <= PROTECTED_LIMIT}

    by_key = {item.key: result(item.kwh) for item in suggestions if item.kwh}
    plan = None
    if guard["needs_cut"]:
        # The smallest single change that is enough, otherwise the largest ones added together.
        habits = sorted((item for item in best_habits(suggestions) if item.kwh), key=lambda item: item.kwh)
        single = next((item for item in habits if by_key[item.key]["keeps_under"]), None)
        chosen = [single] if single else []
        for item in reversed(habits) if not single else ():
            chosen.append(item)
            if result(sum(row.kwh for row in chosen))["keeps_under"]:
                break
        if chosen:
            plan = {"items": chosen} | result(sum(item.kwh for item in chosen))
    return {"by_key": by_key, "plan": plan}


def rank_for_guard(suggestions: list[Suggestion], cuts: dict) -> list[Suggestion]:
    """Changes that keep the home at or under 200 come first, when it would otherwise cross."""
    if not cuts["plan"]:
        return suggestions
    planned = {item.key for item in cuts["plan"]["items"]}
    return sorted(suggestions, key=lambda item: (
        item.key not in planned, not cuts["by_key"].get(item.key, {}).get("keeps_under", False)))


def best_habits(suggestions: list[Suggestion]) -> list[Suggestion]:
    """The largest free change per appliance, so overlapping suggestions are never added twice."""
    best: dict[int, Suggestion] = {}
    for item in suggestions:
        if item.kind != "habit":
            continue
        current = best.get(item.appliance.id)
        if current is None or (item.pkr or 0, item.kwh or 0) > (current.pkr or 0, current.kwh or 0):
            best[item.appliance.id] = item
    return sorted(best.values(), key=lambda s: -(s.pkr or s.kwh or 0))


def expected_savings(suggestions: list[Suggestion]) -> dict:
    chosen = best_habits(suggestions)
    priced = [item.pkr for item in chosen if item.pkr is not None]
    return {
        "kwh": round(sum(item.kwh or 0 for item in chosen), 1),
        "pkr": round(sum(priced)) if chosen and len(priced) == len(chosen) else None,
        "count": len(chosen),
    }


TITLES = {
    "ac_hours": ("Run {name} fewer hours", "{name} kam ghante chalayein"),
    "ac_inverter": ("Consider an inverter AC when you replace {name}", "{name} badalte waqt inverter AC par ghaur karein"),
    "fan_hours": ("Switch off {name} in empty rooms", "Khali kamron mein {name} band karein"),
    "fan_upgrade": ("Consider energy-saving fans", "Kam bijli wale pankhay (BLDC) lagayein"),
    "lights_off": ("Turn off {name} when not needed", "Zaroorat na ho to {name} band karein"),
    "led_upgrade": ("Replace {name} with efficient LEDs", "{name} ki jagah achi LED lagayein"),
    "motor_hours": ("Cut the run time of {name}", "{name} kam waqt chalayein"),
    "iron_batch": ("Iron several clothes in one go", "Kapray ek hi dafa mein istri karein"),
    "screen_hours": ("Switch off {name} when nobody is using it", "Koi istemal na kare to {name} band karein"),
    "standby": ("Unplug {name} instead of leaving it on standby", "{name} ko standby par chhorne ke bajaye plug nikal dein"),
    "fridge_care": ("Help {name} work less", "{name} par bojh kam karein"),
    "review_high": ("Review how long {name} runs", "Dekhein ke {name} kitni der chalta hai"),
    "shift_offpeak": ("Run {name} outside peak hours", "{name} peak hours ke baad chalayein"),
}


def title_for(code: str, name: str, lang: Lang) -> str:
    return pick(lang, *TITLES[code]).format(name=name)


def _wording(s: Suggestion, share: float, lang: Lang) -> tuple[str, str, str, str | None]:
    """Problem, action, why it matters, and any assumption behind the figure."""
    name, now, new = s.appliance.name, s.before, s.after
    h_now, h_new = num(now.hours_per_day, 2), num(new.hours_per_day, 2)
    percent = num(share * 100, 1)
    uses = pick(lang, f"{name}: {h_now} hours a day, {percent}% of your listed units.",
                f"{name}: roz {h_now} ghante, aap ki list ke {percent}% units.")
    fewer = pick(lang, f"Bring it down from {h_now} to {h_new} hours a day.",
                 f"Isay {h_now} ki jagah {h_new} ghante roz chalayein.")

    match s.code:
        case "ac_hours":
            return uses, pick(lang, f"{fewer} A timer or a fan in the last hours makes this easier.",
                              f"{fewer} Timer lagayein, ya aakhri ghanton mein sirf pankha chalayein."), pick(
                lang, "Cooling draws far more power than fans or lights, so each hour counts.",
                "AC pankhay aur lights se kahin zyada bijli leta hai, is liye har ghanta farq dalta hai."), None
        case "ac_inverter":
            return uses, pick(lang, f"When it is time to replace it, compare inverter models near {num(new.wattage)} W.",
                              f"Jab badalna ho to {num(new.wattage)} W ke qareeb inverter model dekhein."), pick(
                lang, "An inverter AC slows down once the room is cool instead of running at full power.",
                "Kamra thanda hone par inverter AC apni raftaar kam kar deta hai."), pick(
                lang, f"Assumes {num(now.wattage)} W drops to {num(new.wattage)} W, the ratio between K-Electric's listed 1.5 ton models. Purchase cost is not included.",
                f"Maana gaya hai ke {num(now.wattage)} W se {num(new.wattage)} W ho jayega (K-Electric ki list ke 1.5 ton models ka farq). Khareedne ka kharcha shamil nahi.")
        case "fan_upgrade" | "led_upgrade":
            return pick(lang, f"Each one uses {num(now.wattage)} W for {h_now} hours a day.",
                        f"Har aik {num(now.wattage)} W leta hai aur roz {h_now} ghante chalta hai."), pick(
                lang, f"Replace old ones with {num(new.wattage)} W models, starting with the most used room.",
                f"Purane hata kar {num(new.wattage)} W wale lagayein. Pehle us kamre se shuru karein jo zyada istemal hota hai."), pick(
                lang, "You get the same use from fewer units, every day.",
                "Kaam wohi rehta hai, units roz kam lagte hain."), pick(
                lang, f"Assumes all {now.quantity} are replaced with {num(new.wattage)} W models. Purchase cost is not included.",
                f"Maana gaya hai ke sab ({now.quantity}) {num(new.wattage)} W wale lag jayein. Khareedne ka kharcha shamil nahi.")
        case "motor_hours":
            return uses, pick(lang, f"{fewer} Stop it as soon as the tank is full.",
                              f"{fewer} Tanki bharte hi band kar dein."), pick(
                lang, "An overflowing tank wastes both water and electricity.",
                "Tanki overflow ho to pani bhi zaya hota hai aur bijli bhi."), None
        case "iron_batch":
            return uses, pick(lang, f"{fewer} Iron a few days of clothes together.",
                              f"{fewer} Kai din ke kapray ek saath istri karein."), pick(
                lang, "The iron uses its full power each time it heats up again.",
                "Istri har dafa dobara garam hone mein poori bijli leti hai."), None
        case "standby":
            return pick(lang, f"{name} can keep drawing a little power while it looks off.",
                        f"{name} band lagta hai, phir bhi thori bijli le sakta hai."), pick(
                lang, "Switch it off at the wall at night.", "Raat ko switch board se band karein."), pick(
                lang, "It is a small, free habit that also protects against voltage spikes.",
                "Yeh muft ki aadat hai aur voltage ke jhatkon se bhi bachati hai."), pick(
                lang, "No saving is shown because standby power is not part of your data.",
                "Bachat nahi dikhayi gayi kyun ke standby bijli aap ke data mein nahi hai.")
        case "fridge_care":
            return pick(lang, f"{name}: {percent}% of your listed units, and it has to stay on.",
                        f"{name}: aap ki list ke {percent}% units, aur isay band nahi kar sakte."), pick(
                lang, "Check the door seal, leave space behind it, and do not put hot food inside.",
                "Darwaze ki rubber check karein, peechay jagah chhorein, aur garam khana andar na rakhein."), pick(
                lang, "The motor runs longer when warm air gets in.",
                "Garam hawa andar jaye to motor zyada der chalti hai."), pick(
                lang, "No saving is shown because it depends on the condition of your refrigerator.",
                "Bachat nahi dikhayi gayi kyun ke yeh aap ke fridge ki haalat par hai.")
        case "shift_offpeak":
            return pick(lang, f"{name} runs during peak hours, when each unit costs more.",
                        f"{name} peak hours mein chalta hai, jab unit mehnga hota hai."), pick(
                lang, "Run it before or after the peak window in your settings.",
                "Isay peak waqt se pehle ya baad mein chalayein."), pick(
                lang, "The units stay the same, but each one is billed at the lower rate.",
                "Units utne hi lagte hain, lekin sasta rate lagta hai."), None
        case "lights_off" | "fan_hours" | "screen_hours":
            return uses, fewer, pick(lang, "It costs nothing and does not change your comfort.",
                                     "Is mein koi kharcha nahi aur aaram bhi kam nahi hota."), None
        case _:
            return uses, fewer, pick(lang, "It is one of your largest users of electricity.",
                                     "Yeh sab se zyada bijli lene wali cheezon mein se hai."), None


def serialize(s: Suggestion, total_kwh: float, lang: Lang, cuts: dict | None = None) -> dict:
    problem, action, why, assumption = _wording(s, s.before.kwh / total_kwh if total_kwh else 0, lang)
    return {
        "key": s.key, "code": s.code, "kind": s.kind, "appliance_id": s.appliance.id,
        "appliance_name": s.appliance.name, "title": title_for(s.code, s.appliance.name, lang),
        "problem": problem, "action": action, "why": why, "assumption": assumption, "priority": s.priority,
        "kwh_saved": round(s.kwh, 1) if s.kwh is not None else None,
        "pkr_saved": round(s.pkr) if s.pkr is not None else None,
        "guard": cuts["by_key"].get(s.key) if cuts else None,
    }


def serialize_history(row: Recommendation, lang: Lang) -> dict:
    return {
        "id": row.id, "title": title_for(row.code, row.appliance_name, lang), "appliance_name": row.appliance_name,
        "status": row.status, "kwh_saved": row.kwh_saved, "pkr_saved": row.pkr_saved, "acted_on": row.acted_on,
    }


def _plain(value):
    return value.isoformat() if isinstance(value, time) else value


def record(user: User, suggestion: Suggestion, status: str, acted_on: date) -> Recommendation:
    """Store the decision. Adopting also updates the appliance, so every estimate follows."""
    row = Recommendation(
        appliance_id=suggestion.appliance.id, key=suggestion.key, code=suggestion.code,
        appliance_name=suggestion.appliance.name, status=status, priority=suggestion.priority,
        kwh_saved=round(suggestion.kwh, 1) if suggestion.kwh is not None else None,
        pkr_saved=round(suggestion.pkr) if suggestion.pkr is not None else None,
        change={}, previous={}, acted_on=acted_on,
    )
    if status == "adopted" and suggestion.change:
        after = suggestion.after
        names = set(suggestion.change) | {"peak_hours_per_day"}
        row.change = {name: _plain(getattr(after, name)) for name in names}
        row.previous = {name: _plain(getattr(suggestion.appliance, name)) for name in names}
        for name in names:
            setattr(suggestion.appliance, name, getattr(after, name))
    user.recommendations.append(row)
    return row


def undo(user: User, row: Recommendation) -> bool:
    """Forget the decision. Returns True if the appliance was put back to its earlier values.

    If the user has edited the appliance since, their newer values are kept.
    """
    item = next((a for a in user.appliances if a.id == row.appliance_id), None)
    restored = False
    if row.status == "adopted" and item is not None and row.previous:
        if all(_plain(getattr(item, name)) == value for name, value in row.change.items()):
            for name, value in row.previous.items():
                setattr(item, name, time.fromisoformat(value) if name == "start_time" and value else value)
            restored = True
    user.recommendations.remove(row)
    return restored
