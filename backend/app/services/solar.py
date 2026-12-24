"""Bills and checks for homes that use both grid electricity and solar panels.

Two export schemes run side by side in Pakistan. Agreements applied for before 9 February 2026 net units against
units. Later ones pay the full tariff on every imported unit and earn a much lower rate on every exported unit.
"""

from __future__ import annotations

from calendar import monthrange
from datetime import date

from app.core.i18n import Lang, month_label, num, pick
from app.models import SolarMonth
from app.services import tariff
from app.services.energy import Usage
from app.services.overview import HomeState

OLD_RATE = 25.32
NEW_RATE = 8.13
RATE_SOURCE = "NEPRA quarterly decision, 5 December 2026"
RATE_SOURCE_URL = ("https://nepra.org.pk/tariff/Tariff/Ex-WAPDA%20DISCOS/2026/TRF-100%20XWDISCOS%20PERIODIC%20"
                   "ADJUSTMENT%203rd%20QUARTER%20OF%20CY%202026%2005-12-2026%2022908-25.pdf")
NEW_SCHEME_STARTS = date(2026, 2, 9)

# Expected kWh per installed kW, January to December. Calculated from published irradiation at a 0.77
# performance ratio (STET 2024, doi 10.2516/stet/20230230), not measured on rooftops, hence the wide margin.
CITY_YIELD = {
    "karachi": (127, 124, 150, 144, 141, 123, 102, 102, 127, 138, 130, 122),
    "lahore": (91, 100, 123, 124, 130, 122, 113, 116, 123, 122, 108, 95),
    "islamabad": (94, 81, 123, 128, 145, 134, 128, 126, 138, 138, 126, 93),
    "peshawar": (96, 82, 115, 129, 140, 135, 135, 127, 137, 137, 121, 106),
    "quetta": (122, 120, 137, 142, 153, 153, 148, 149, 162, 159, 141, 129),
}
YIELD_MARGIN = 0.15

# Work that can wait for the sun, and the hours when panels usually make a surplus.
MOVABLE = {"washing_machine", "water_motor", "iron"}
SUN_START, SUN_END = 10, 15

# Measured in Lahore from October to January (Renewable Energy 150, 2020), where weekly cleaning worked out best.
# Other places and seasons get a two-week reminder without a loss figure.
LAHORE_DUST_PER_DAY = 0.008
DUSTY_MONTHS = {10, 11, 12, 1}
MAX_DUST_LOSS = 0.30
CHARGE_EFFICIENCY = 0.90
RENEWAL_NOTICE_DAYS = 180


def export_rate(kind: str, agreement: str, own_rate: float | None) -> float:
    if kind == "none":
        return 0.0
    if own_rate is not None and kind == agreement:
        return own_rate
    return OLD_RATE if kind == "old" else NEW_RATE


def bill_under(kind: str, imported: float, exported: float, rate: float, slabs: bool, protected: bool | None) -> dict:
    """Energy part of the bill. protected=None means nobody has published how the 200 units are counted."""
    billed, paid_for = (max(0.0, imported - exported), max(0.0, exported - imported)) if kind == "old" \
        else (imported, exported)
    credit = paid_for * rate
    energy = tariff.slab_bill(billed, bool(protected)).energy if slabs else None
    unsure = slabs and protected is None and 0 < billed <= tariff.PROTECTED_LIMIT
    low = tariff.slab_bill(billed, True).energy if unsure else None
    return {
        "kind": kind, "billed_kwh": round(billed, 1), "credited_kwh": round(paid_for, 1), "rate": rate,
        "credit": round(credit), "energy": round(energy) if energy is not None else None,
        "net": round(energy - credit) if energy is not None else None,
        "net_if_protected": round(low - credit) if low is not None else None,
    }


def _close(value: float, target: float) -> bool:
    return abs(value - target) <= max(50, 0.05 * target)


def check_credit(kind: str, exported: float, expected: float, printed: float | None) -> str | None:
    """Compare the credit printed on the bill with the expected one."""
    if printed is None or kind not in ("old", "new"):
        return None
    if _close(printed, expected):
        return "match"
    if kind == "old":
        if exported and _close(printed, exported * NEW_RATE):
            return "new_rate"
        # Old agreements may carry spare units to the next bill instead of paying for them now.
        return "carried" if printed < expected else "higher"
    return "lower" if printed < expected else "higher"


def panel_check(row: SolarMonth, size_kw: float | None, city: str | None, as_of: date) -> dict | None:
    """Actual against usual output, for finished months in cities with a published figure."""
    table = CITY_YIELD.get((city or "").strip().lower())
    if row.generated_kwh is None or size_kw is None or table is None or row.month >= as_of.replace(day=1):
        return None
    usual = size_kw * table[row.month.month - 1]
    low, high = usual * (1 - YIELD_MARGIN), usual * (1 + YIELD_MARGIN)
    return {"expected_low": round(low), "expected_high": round(high), "low": row.generated_kwh < low}


def month_view(row: SolarMonth, state: HomeState) -> dict:
    system, profile = state.user.solar, state.user.profile
    high_load = profile.sanctioned_load_kw is not None and profile.sanctioned_load_kw >= tariff.MAX_PROTECTED_LOAD_KW
    slabs = tariff.applies_to(profile.account_type, profile.billing_type) and not high_load
    protected = None
    if system.agreement == "none":
        bills = [(bill.month, bill.units) for bill in state.user.bills]
        protected = tariff.protected_status(bills, row.month, profile.sanctioned_load_kw).protected
    kinds = ("old", "new") if system.agreement == "unknown" else (system.agreement,)
    results = [
        bill_under(kind, row.imported_kwh, row.exported_kwh,
                   export_rate(kind, system.agreement, system.export_rate_pkr), slabs, protected)
        for kind in kinds
    ]
    generated = row.generated_kwh
    without = saving = None
    if generated is not None and slabs and len(results) == 1:
        used = generated - row.exported_kwh + row.imported_kwh
        without = round(tariff.slab_bill(used, bool(protected)).energy)
        saving = without - results[0]["net"]
    self_used = generated - row.exported_kwh if generated is not None else None
    return {
        "id": row.id, "month": row.month, "imported_kwh": row.imported_kwh, "exported_kwh": row.exported_kwh,
        "generated_kwh": generated, "credit_pkr": row.credit_pkr, "priced": slabs, "results": results,
        "credit_check": check_credit(system.agreement, row.exported_kwh,
                                     results[0]["credited_kwh"] * results[0]["rate"], row.credit_pkr),
        "used_kwh": round(self_used + row.imported_kwh, 1) if self_used is not None else None,
        "self_used_kwh": round(self_used, 1) if self_used is not None else None,
        "self_used_percent": round(self_used / generated * 100) if generated else None,
        "without_solar": without, "saving": saving,
        "solar_share_percent": round(self_used / (self_used + row.imported_kwh) * 100)
        if self_used is not None and self_used + row.imported_kwh else None,
        "panels": panel_check(row, system.size_kw, profile.city, state.as_of),
    }


def compare_months(now: dict, before: dict, lang: Lang) -> list[str]:
    """Why this bill moved, in units, against the month saved before it."""
    label, lines = month_label(before["month"]), []

    def change(key: str, en: tuple[str, str], ur: tuple[str, str]) -> None:
        if now[key] is None or before[key] is None or abs(now[key] - before[key]) < 1:
            return
        gap = now[key] - before[key]
        lines.append(pick(lang, en[gap < 0], ur[gap < 0]).format(units=num(abs(gap)), month=label))

    change("imported_kwh",
           ("You bought {units} more units from the grid than in {month}.", "You bought {units} fewer units from the grid than in {month}."),
           ("Aap ne grid se {month} ke muqable mein {units} units zyada li.", "Aap ne grid se {month} ke muqable mein {units} units kam li."))
    change("used_kwh",
           ("Your home used {units} more units.", "Your home used {units} fewer units."),
           ("Ghar mein {units} units zyada chalin.", "Ghar mein {units} units kam chalin."))
    change("generated_kwh",
           ("Your panels made {units} more units.", "Your panels made {units} fewer units."),
           ("Panels ne {units} units zyada banayin.", "Panels ne {units} units kam banayin."))
    change("exported_kwh",
           ("You sent {units} more units to the grid.", "You sent {units} fewer units to the grid."),
           ("Aap ne grid ko {units} units zyada di.", "Aap ne grid ko {units} units kam di."))
    return lines


def cleaning(state: HomeState) -> dict:
    system, city = state.user.solar, (state.user.profile.city or "").strip().lower()
    dusty = city == "lahore" and state.as_of.month in DUSTY_MONTHS
    every = 7 if dusty else 14
    days = (state.as_of - system.last_cleaned).days if system.last_cleaned else None
    loss = round(min(MAX_DUST_LOSS, LAHORE_DUST_PER_DAY * days) * 100) if dusty and days is not None else None
    return {"last_cleaned": system.last_cleaned, "days": days, "every_days": every,
            "due": days is not None and days >= every, "loss_percent": loss}


def agreement_term(state: HomeState) -> dict | None:
    ends = state.user.solar.agreement_ends
    if ends is None or state.user.solar.agreement not in ("old", "new"):
        return None
    left = (ends - state.as_of).days
    return {"ends": ends, "days_left": left, "soon": left <= RENEWAL_NOTICE_DAYS}


def battery_from_solar(state: HomeState, latest: dict | None) -> dict | None:
    """Can the units now sent to the grid fill the saved battery? A daily average, so cloudy days fall short."""
    if latest is None or not state.user.battery_configs or not latest["exported_kwh"]:
        return None
    battery = state.user.battery_configs[-1]
    needed = battery.voltage * battery.capacity_ah * battery.usable_percent / 100 / 1000 / CHARGE_EFFICIENCY
    spare = latest["exported_kwh"] / monthrange(latest["month"].year, latest["month"].month)[1]
    return {"name": battery.name, "needed_kwh": round(needed, 1), "spare_per_day": round(spare, 1),
            "fill_percent": min(100, round(spare / needed * 100))}


def payback(state: HomeState, months: list[dict]) -> dict | None:
    """Cost divided by the savings seen so far. Seasons change output, so few months give a rough answer."""
    savings = [month["saving"] for month in months[:12] if month["saving"] is not None]
    if not savings:
        return None
    average, cost = sum(savings) / len(savings), state.user.solar.cost_pkr
    return {"months": len(savings), "total_saved": sum(savings), "monthly_saving": round(average), "cost": cost,
            "years": round(cost / (average * 12), 1) if cost and average > 0 else None}


def daytime_plan(state: HomeState, latest: dict | None) -> dict:
    """Appliances that could run on sunshine, and what that is worth under this agreement."""
    system = state.user.solar
    items, needs_time = [], 0
    for item in state.user.appliances:
        if item.category not in MOVABLE:
            continue
        if item.start_time is None:
            needs_time += 1
        elif not SUN_START <= item.start_time.hour < SUN_END:
            items.append({"name": item.name, "kwh": round(Usage.of(item).kwh, 1)})
    items.sort(key=lambda entry: entry["kwh"], reverse=True)

    total = sum(entry["kwh"] for entry in items)
    gain = saving = None
    if latest and latest["priced"] and system.agreement in ("new", "none"):
        result = latest["results"][0]
        gain = result["energy"] / result["billed_kwh"] - result["rate"] if result["billed_kwh"] else 0
        # Units can only move if they were bought from the grid, and spare solar was there to replace them.
        movable = min(total, latest["imported_kwh"])
        if system.agreement == "new":
            movable = min(movable, latest["exported_kwh"])
        saving = round(movable * gain)
    return {"items": items, "kwh": round(total, 1), "needs_time": needs_time, "saving": saving,
            "gain_per_unit": round(gain, 2) if gain is not None else None}


def warnings(state: HomeState, lang: Lang) -> list[dict]:
    system, found = state.user.solar, []

    def add(tone: str, en: str, ur: str):
        found.append({"tone": tone, "text": pick(lang, en, ur)})

    if system.agreement == "none":
        add("warning",
            "Without an agreement, units you send to the grid earn nothing. Some digital meters may even count them as usage. "
            "We found this only in an industry blog, so ask your electricity company. Zero-export mode on the inverter avoids it.",
            "Agreement ke baghair grid ko di hui units ka kuch nahi milta. Kuch digital meter unhein istemal bhi gin sakte hain. "
            "Yeh baat humein sirf ek industry blog mein mili, is liye apni bijli company se poochein. Inverter ka zero-export mode is se bachata hai.")
        add("info",
            "Your meter counts the units you buy from the grid, so the 200 Unit Guard on the dashboard works for you.",
            "Aap ka meter grid se li hui units ginta hai, is liye dashboard ka 200 Unit Guard aap ke liye kaam karta hai.")
    else:
        add("info",
            "We found no published rule on how the 200 units and protected status are counted for homes with a solar agreement. "
            "The 200 Unit Guard is off for you. Check the status printed on your bill, or ask your electricity company.",
            "Solar agreement wale gharon ke 200 units aur protected status kaise gine jate hain, is ka koi shaya shuda rule humein nahi mila. "
            "Is liye aap ka 200 Unit Guard band hai. Bill par likha status dekhein, ya apni bijli company se poochein.")
    if system.agreement in ("old", "unknown"):
        add("warning",
            "Ask before you add panels. Raising the approved capacity can end an old agreement and move you to the lower export rate.",
            "Panels barhane se pehle poochein. Approved capacity barhane se purana agreement khatam ho sakta hai aur export ka kam rate lag sakta hai.")
    if system.agreement != "none" and system.size_kw and system.approved_kw and system.size_kw > system.approved_kw:
        add("warning",
            f"Your panels are {num(system.size_kw, 1)} kW but {num(system.approved_kw, 1)} kW is approved. Exports above the approved size earn no credit.",
            f"Aap ke panels {num(system.size_kw, 1)} kW ke hain, magar approved {num(system.approved_kw, 1)} kW hai. Approved se upar ki export ka credit nahi milta.")
    return found


def build_solar(state: HomeState, lang: Lang) -> dict:
    system = state.user.solar
    published = {
        "old_rate": OLD_RATE, "new_rate": NEW_RATE, "source": RATE_SOURCE, "source_url": RATE_SOURCE_URL,
        "new_scheme_starts": NEW_SCHEME_STARTS, "tariff_source": tariff.SOURCE_NAME, "tariff_url": tariff.SOURCE_URL,
    }
    if system is None:
        return {"system": None, "published": published, "months": [], "daytime": None, "warnings": [],
                "care": None, "battery": None, "payback": None}
    months = [month_view(row, state) for row in reversed(state.user.solar_months)]
    for index, item in enumerate(months):
        item["changes"] = compare_months(item, months[index + 1], lang) if index + 1 < len(months) else []
    return {
        "system": {"agreement": system.agreement, "size_kw": system.size_kw, "approved_kw": system.approved_kw,
                   "export_rate_pkr": system.export_rate_pkr, "agreement_ends": system.agreement_ends,
                   "last_cleaned": system.last_cleaned, "cost_pkr": system.cost_pkr},
        "published": published, "months": months, "daytime": daytime_plan(state, months[0] if months else None),
        "warnings": warnings(state, lang),
        "care": {"cleaning": cleaning(state), "agreement": agreement_term(state)},
        "battery": battery_from_solar(state, months[0] if months else None), "payback": payback(state, months),
    }
