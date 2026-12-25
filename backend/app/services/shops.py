"""Looks up lower-power products in Pakistani shops at the moment the user asks.

Prices, stock and links come from each shop's own public product feed. A wattage counts only when the shop
prints it, in the product name or beside a power label. Nothing is estimated, and no AI picks or fills in a value.
"""

from __future__ import annotations

import html
import logging
import re
import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, datetime
from urllib.parse import quote, urlsplit

import httpx

logger = logging.getLogger(__name__)

FRESH_SECONDS = 30 * 60
RETRY_SECONDS = 5 * 60
MAX_CACHED = 200
LEAST_SAVING = 0.10
MAX_BYTES = 6_000_000
TIMEOUT = httpx.Timeout(9.0, connect=5.0)


@dataclass(frozen=True)
class Offer:
    name: str
    watts: float
    price_pkr: int
    shop: str
    url: str


@dataclass(frozen=True)
class Found:
    offers: tuple[Offer, ...]
    checked_at: datetime


@dataclass(frozen=True)
class Shop:
    name: str
    host: str
    kind: str  # "woo" has a search feed, "shopify" a feed for each collection


MNS = Shop("MNS", "mns.com.pk", "woo")
AL_MUMTAZ = Shop("Al Mumtaz", "www.almumtaz.com.pk", "woo")
AL_RIAZ = Shop("Al Riaz Fans", "alriazfans.com", "woo")
SUPER_INDUS = Shop("Super Indus", "www.superindus.com", "shopify")
JAPAN = Shop("Japan Electronics", "japanelectronics.com.pk", "shopify")


@dataclass(frozen=True)
class Kind:
    """Where to look for one kind of appliance, and which product names really are that appliance."""
    queries: tuple[tuple[Shop, str], ...]
    must: str
    never: str = r"(?!)"
    least_watts: float = 5


KINDS = {
    "ceiling_fan": Kind(((MNS, "30w"), (MNS, "inverter fan"), (AL_RIAZ, "inverter"), (SUPER_INDUS, "30-watts-inverter-fans")),
                        r"\bfan\b|musa|lahore model|inverter 30w",
                        r"pedestal|bracket|wall|exhaust|table|stand|louver|false ceiling|\btcp\b|cooler|remote only|heater|bulb|light\b(?! wood)", 15),
    "refrigerator": Kind(((MNS, "refrigerator"), (AL_MUMTAZ, "refrigerator")), r"refrigerator|fridge", r"dispenser|deep freezer|stabili[sz]er", 40),
    "television": Kind(((JAPAN, "32-inch-led-price-in-pakistan"), (AL_MUMTAZ, "led tv"), (MNS, "led tv")), r"\bled\b|\btv\b", r"bracket|mount|remote|bulb|trolley", 15),
    "washing_machine": Kind(((MNS, "washing machine"), (AL_MUMTAZ, "washing machine")), r"washing machine|washer", r"cover|stand|pipe", 100),
    "tube_light": Kind(((MNS, "tube light"), (AL_MUMTAZ, "tube light")), r"\btube\b", r"holder|patti only"),
}
AC_NEVER = r"portable|floor|cassette|cooler|stabili[sz]er|bracket|remote|\bkit\b"


def ac_kind(ton: float) -> Kind:
    size = f"{ton:.1f}"
    either = rf"(?<![\d.]){size[:-2]}(?:\.0)?" if size.endswith(".0") else rf"(?<![\d.]){re.escape(size)}"
    return Kind(((AL_MUMTAZ, f"{size} ton"), (MNS, "inverter ac")), rf"{either}\s*-?\s*ton\b", AC_NEVER, 300)


def named_kind(name: str) -> Kind | None:
    """For an appliance outside the usual list, search by the name the user gave. Every word must be in the product name."""
    words = [word for word in re.findall(r"[a-z]{3,}", name.lower()) if word not in {"the", "and", "old", "new", "wala", "wali", "ka", "ki"}][:4]
    if not words:
        return None
    query = " ".join(words)
    return Kind(((MNS, query), (AL_MUMTAZ, query)), "".join(rf"(?=.*\b{re.escape(word)})" for word in words), r"cover|stand|spare|part\b|stabili[sz]er")


# "30W", "30 Watts", "30-Watt". A digit glued to letters, as in the model number GS-12FITH2W, is not a wattage.
_WATTS = re.compile(r"(?<![\w.\-])(\d{1,4}(?:\.\d+)?)\s*-?\s*w(?:att)?s?\b(?:\s*x\s*([1-9])\b)?", re.IGNORECASE)
_LABELLED = re.compile(
    r"(?P<before>.{0,14})\b(?P<label>input power|power input|rated power(?: input)?|power consumption|(?:washing |wash )?motor)"
    r"\s*(?P<unit>\(\s*k?w(?:atts?)?\s*\))?\s*(?:-?\s*(?P<mode>cooling|heating))?\s*(?P<unit2>\(\s*k?w(?:atts?)?\s*\))?\s*[:\-–]?\s*"
    r"(?P<low>\d{1,4}(?:\.\d+)?)\s*(?P<after>k?w(?:att)?s?\b)?\s*(?:(?:to|[-–~])\s*(?P<high>\d{1,4}(?:\.\d+)?)\s*(?P<after2>k?w(?:att)?s?\b)?)?",
    re.IGNORECASE)


def plain(text: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", " ", text or ""))).strip()


def printed_watts(name: str, details: str) -> float | None:
    """The highest wattage the shop prints for the product, so a saving is never overstated."""
    in_name = [float(value) * int(times or 1) for value, times in _WATTS.findall(name)]
    if in_name:
        return max(in_name)
    found = []
    for match in _LABELLED.finditer(plain(details)):
        around = f"{match['before']} {match['mode'] or ''}".lower()
        unit = (match["unit"] or match["unit2"] or match["after"] or match["after2"] or "").lower()
        if not unit or "heating" in around or re.search(r"audio|sound|speaker|spin|dry", around):
            continue
        value = max(float(number) for number in (match["low"], match["high"]) if number)
        found.append(value * 1000 if "k" in unit else value)
    return max(found) if found else None


def _woo(shop: Shop, query: str, http: httpx.Client) -> list[tuple[str, str, float, str]]:
    rows = _get(http, f"https://{shop.host}/wp-json/wc/store/v1/products?search={quote(query)}&per_page=40")
    products = []
    for row in rows:
        prices = row["prices"]
        if row.get("is_in_stock") is not True or prices.get("currency_code") != "PKR":
            continue
        price = int(prices["price"]) / 10 ** int(prices.get("currency_minor_unit") or 0)
        products.append((plain(row["name"]), f"{row.get('short_description') or ''} {row.get('description') or ''}", price, row["permalink"]))
    return products


def _shopify(shop: Shop, collection: str, http: httpx.Client) -> list[tuple[str, str, float, str]]:
    rows = _get(http, f"https://{shop.host}/collections/{quote(collection)}/products.json")["products"]
    products = []
    for row in rows:
        prices = [float(variant["price"]) for variant in row["variants"] if variant.get("available") is True]
        if prices:
            products.append((plain(row["title"]), row.get("body_html") or "", min(prices), f"https://{shop.host}/products/{quote(row['handle'])}"))
    return products


def _get(http: httpx.Client, url: str):
    with http.stream("GET", url) as response:
        response.raise_for_status()
        body = bytearray()
        for chunk in response.iter_bytes():
            body += chunk
            if len(body) > MAX_BYTES:
                raise ValueError("reply too large")
    return httpx.Response(200, content=bytes(body)).json()


READERS: dict[str, Callable] = {"woo": _woo, "shopify": _shopify}


class ShopSearch:
    """Asks the shops and remembers each reply for half an hour, so that they are not asked again for every visitor."""

    def __init__(self, transport: httpx.BaseTransport | None = None):
        self._transport = transport
        self._cache: dict[tuple[str, str], tuple[float, datetime, list | None]] = {}
        self._lock = threading.Lock()

    def _products(self, shop: Shop, query: str) -> tuple[datetime, list | None]:
        key, now = (shop.host, query), time.monotonic()
        with self._lock:
            hit = self._cache.get(key)
        if hit and now - hit[0] < (RETRY_SECONDS if hit[2] is None else FRESH_SECONDS):
            return hit[1], hit[2]
        try:
            with httpx.Client(timeout=TIMEOUT, transport=self._transport, headers={"User-Agent": "Mozilla/5.0 (compatible; price-check)"}) as http:
                products = READERS[shop.kind](shop, query, http)
        except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError) as error:
            status = error.response.status_code if isinstance(error, httpx.HTTPStatusError) else type(error).__name__
            logger.warning("Shop %s did not answer: %s", shop.host, status)
            products = None
        checked = datetime.now(UTC)
        with self._lock:
            if len(self._cache) >= MAX_CACHED:
                self._cache.pop(next(iter(self._cache)))
            self._cache[key] = (now, checked, products)
        return checked, products

    def find(self, kind: Kind, current_watts: float) -> Found | None:
        """In-stock products that use at least 10% fewer watts, best value first. None when no shop answered."""
        with ThreadPoolExecutor(max_workers=len(kind.queries)) as pool:
            replies = list(pool.map(lambda pair: (pair[0], *self._products(*pair)), kind.queries))
        answered = [reply for reply in replies if reply[2] is not None]
        if not answered:
            return None
        offers: dict[str, Offer] = {}
        for shop, _, products in answered:
            for name, details, price, url in products:
                if not re.search(kind.must, name, re.IGNORECASE) or re.search(kind.never, name, re.IGNORECASE):
                    continue
                parts = urlsplit(url)
                watts = printed_watts(name, details)
                if watts is None or not kind.least_watts <= watts <= current_watts * (1 - LEAST_SAVING) or price <= 0 or (parts.scheme, parts.hostname) != ("https", shop.host):
                    continue
                offers.setdefault(url, Offer(name[:120], watts, round(price), shop.name, url))
        # The same model in another colour is one choice, not two.
        models: dict[tuple[str, str], Offer] = {}
        # Rupees paid for each watt saved, which is also the order in which they pay for themselves.
        for offer in sorted(offers.values(), key=lambda offer: (offer.price_pkr / (current_watts - offer.watts), offer.price_pkr)):
            models.setdefault((offer.shop, re.split(r"[(,]", offer.name)[0].strip().lower()), offer)
        return Found(tuple(models.values()), min(checked for _, checked, _ in answered))


search = ShopSearch()
