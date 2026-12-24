"""Lower-power products sold in Pakistan.

Every row was read from the shop's own page on CHECKED_ON. Prices and watts are copied, never estimated.
Categories without a verified product stay empty, and the app says so.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.core.i18n import Lang, pick
from app.services.overview import HomeState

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
HEATING = {"iron", "microwave"}


def _reason(category: str, wattage: float) -> str:
    """Why no product is shown."""
    if category in HEATING:
        return "heating"
    listed = [item for item in PRODUCTS if category in item.categories]
    if not listed:
        return "not_found"
    return "size" if wattage > MAX_WATTS_FOR_SIZE.get(category, float("inf")) else "already_low"


def alternatives(state: HomeState, lang: Lang) -> dict:
    """Products with fewer watts for each appliance, with savings from the user's own hours and price."""
    items = []
    for appliance, before in zip(state.user.appliances, state.usages):
        products = []
        for product in PRODUCTS:
            category = appliance.category
            if (category not in product.categories or product.watts >= appliance.wattage
                    or appliance.wattage > MAX_WATTS_FOR_SIZE.get(category, float("inf"))):
                continue
            after = before.with_changes(wattage=product.watts)
            saved = state.pricing.saving(before, after)
            total = product.price_pkr * appliance.quantity
            products.append({
                "name": product.name, "watts": product.watts, "price_pkr": product.price_pkr, "total_price": total,
                "shop": product.shop, "url": product.url, "in_stock": product.in_stock,
                "note": pick(lang, product.note_en, product.note_ur),
                "new_kwh": round(after.kwh, 1), "kwh_saved": round(before.kwh - after.kwh, 1),
                "pkr_saved": round(saved) if saved is not None else None,
                "payback_months": round(total / saved) if saved else None,
            })
        products.sort(key=lambda item: item["price_pkr"])
        items.append({"appliance_id": appliance.id, "products": products,
                      "reason": None if products else _reason(appliance.category, appliance.wattage)})
    return {"items": items, "checked_on": CHECKED_ON}
