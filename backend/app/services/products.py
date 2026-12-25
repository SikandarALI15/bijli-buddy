"""Lower-power products sold in Pakistan: a live search of shops, and a short saved list for when they do not answer.

Every row of the saved list was read from the shop's own page on CHECKED_ON. Prices and watts are copied, never estimated.
Where nothing is found, the app says so.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.core.i18n import Lang, pick
from app.models import Appliance
from app.services.energy import Usage
from app.services.overview import HomeState
from app.services.shops import KINDS, Kind, ShopSearch, ac_kind, named_kind

CHECKED_ON = "2026-12-25"


@dataclass(frozen=True)
class Product:
    categories: tuple[str, ...]
    name: str
    watts: float
    price_pkr: int
    shop: str
    url: str
    in_stock: bool | None  # None when the shop page does not say
    note_en: str
    note_ur: str


PRODUCTS = [
    Product(("ceiling_fan",), "Al Riaz Musa Inverter Fan", 30, 11_995, "Al Riaz Fans",
            "https://alriazfans.com/product/ceiling-fans/musa-inverter-30-watts/", True,
            "30 W in eco mode, 42 W in turbo.", "Eco mode mein 30 W, turbo mein 42 W."),
    Product(("ceiling_fan",), "GFC Brave Inverter Fan 56 inch", 30, 16_899, "MNS",
            "https://mns.com.pk/product/gfc-brave-inverter-fan-30w-56inch/", True,
            "30 W normally, 45 W in turbo.", "Aam tor par 30 W, turbo mein 45 W."),
    Product(("ac", "inverter_ac"), "Gree GS-12FITH2W 1 ton inverter AC", 950, 153_900, "Al Mumtaz",
            "https://www.almumtaz.com.pk/product/gree-gs-12fith2w-1-0-ton-split-inverter-ac/", True,
            "950 W is the rated cooling input. For a 1 ton room only.", "950 W cooling ki rated power hai. Sirf 1 ton wale kamre ke liye."),
    Product(("refrigerator",), "PEL InverterOn Glass Door 2350 (240 litre)", 130, 89_900, "PEL eShop",
            "https://eshop.pel.com.pk/products/pel-inverteron-flat-glass-door-refrigerator", None,
            "Check that 240 litres is enough for your home.", "Dekh lein ke 240 litre aap ke ghar ke liye kaafi hai."),
]

# The listed AC is 1 ton. Above these watts the user's AC is probably larger, so it would not do the same job.
MAX_WATTS_FOR_SIZE = {"ac": 1600, "inverter_ac": 1100}
# For these, fewer watts means more time or less light, so a replacement does not do the same job for less.
NO_SEARCH = {"iron": "heating", "microwave": "heating", "water_motor": "motor", "led_bulb": "led"}
NO_SEARCH_NAMES = ((r"geyser|gizer|heater|kettle|toaster|oven|fryer|stove|chul[h]?a|istri|\biron|hot ?plate|rod\b", "heating"), (r"pump|motor", "motor"))


MAX_SHOWN = 4


def _reason(category: str, wattage: float) -> str:
    """Why no product is shown."""
    if category in NO_SEARCH:
        return NO_SEARCH[category]
    listed = [item for item in PRODUCTS if category in item.categories]
    if not listed:
        return "not_found"
    return "size" if wattage > MAX_WATTS_FOR_SIZE.get(category, float("inf")) else "already_low"


def _priced(state: HomeState, appliance: Appliance, watts: float, price_pkr: int) -> dict:
    """What the product would save in this home, from the user's own hours and price."""
    before = Usage.of(appliance)
    after = before.with_changes(wattage=watts)
    saved = state.pricing.saving(before, after)
    total = price_pkr * appliance.quantity
    return {
        "watts": watts, "price_pkr": price_pkr, "total_price": total,
        "new_kwh": round(after.kwh, 1), "kwh_saved": round(before.kwh - after.kwh, 1),
        "pkr_saved": round(saved) if saved is not None else None,
        "payback_months": round(total / saved) if saved else None,
    }


def _saved_list(state: HomeState, appliance: Appliance, lang: Lang) -> list[dict]:
    category = appliance.category
    if appliance.wattage > MAX_WATTS_FOR_SIZE.get(category, float("inf")):
        return []
    products = [
        {"name": item.name, "shop": item.shop, "url": item.url, "in_stock": item.in_stock, "live": False,
         "note": pick(lang, item.note_en, item.note_ur)} | _priced(state, appliance, item.watts, item.price_pkr)
        for item in PRODUCTS if category in item.categories and item.watts < appliance.wattage
    ]
    return sorted(products, key=lambda item: item["price_pkr"])


def alternatives(state: HomeState, lang: Lang) -> dict:
    """The saved list for every appliance, ready at once and without asking any shop."""
    items = []
    for appliance in state.user.appliances:
        products = _saved_list(state, appliance, lang)
        items.append({"appliance_id": appliance.id, "products": products,
                      "reason": None if products else _reason(appliance.category, appliance.wattage)})
    return {"items": items, "checked_on": CHECKED_ON}


def _ac_ton(appliance: Appliance) -> float:
    """The size in the name if the user wrote it, else judged from the watts."""
    if match := re.search(r"(\d(?:\.\d)?)\s*-?\s*ton", appliance.name, re.IGNORECASE):
        return float(match[1])
    one, one_and_half = (1100, 1700) if appliance.category == "inverter_ac" else (1600, 2300)
    return 1 if appliance.wattage <= one else 1.5 if appliance.wattage <= one_and_half else 2


def _no_search(appliance: Appliance) -> str | None:
    if appliance.category == "other":
        return next((reason for words, reason in NO_SEARCH_NAMES if re.search(words, appliance.name, re.IGNORECASE)), None)
    return NO_SEARCH.get(appliance.category)


def _kind(appliance: Appliance) -> Kind | None:
    if appliance.category in MAX_WATTS_FOR_SIZE:
        return ac_kind(_ac_ton(appliance))
    if appliance.category in ("other", "computer"):
        return named_kind(appliance.name)
    return KINDS.get(appliance.category)


def live_alternatives(state: HomeState, appliance: Appliance, lang: Lang, shops: ShopSearch | None) -> dict:
    """Ask the shops now. Products from the saved list fill the gaps, and stand alone when no shop answers."""
    blocked = _no_search(appliance)
    kind = None if blocked else _kind(appliance)
    found = shops.find(kind, appliance.wattage) if kind and shops else None
    products = [
        {"name": offer.name, "shop": offer.shop, "url": offer.url, "in_stock": True, "live": True, "note": ""}
        | _priced(state, appliance, offer.watts, offer.price_pkr)
        for offer in (found.offers[:MAX_SHOWN] if found else ())
    ]
    live_urls = {offer.url for offer in found.offers} if found else set()
    if appliance.category not in MAX_WATTS_FOR_SIZE or _ac_ton(appliance) == 1:
        products += [item for item in _saved_list(state, appliance, lang) if item["url"] not in live_urls][:MAX_SHOWN - len(products)]
    reason = None
    if not products:
        reason = blocked or ("none_now" if found else _reason(appliance.category, appliance.wattage))
    return {"appliance_id": appliance.id, "products": products, "reason": reason, "live": found is not None,
            "checked_at": found.checked_at if found else None, "checked_on": CHECKED_ON}
