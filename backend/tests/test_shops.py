import json

import httpx
import pytest

from app.api.routes import appliances as routes
from app.services.shops import KINDS, ShopSearch, ac_kind, named_kind, printed_watts


@pytest.mark.parametrize(("name", "details", "watts"), [
    # Wording copied from the shops' pages on 25 December 2026.
    ("Gree GS-12FITH2W 1.0 Ton Split Inverter AC", "<li>Power Input(W)-Cooling: 950</li><li>Power Input(W)-Heating: 850</li>", 950),
    ("Haier HSU-12HJUV 1.0 Ton UV Inverter AC", "<li>Power Input (KW): 0.4 ~ 1.36</li><div>Power Input Heating (KW): 0.41 ~ 1.35</div>", 1360),
    ("Haier HSU-12HFPCA", "<strong>Cooling Power Input:</strong> 450–1410 W<br><strong>Heating Power Input:</strong> 450–1450 W", 1410),
    ("Gree 18ZITH1W-Zeno T3", "<td>Power Input (W)</td><td>220 to 1500</td>", 1500),
    ("Xiaomi LED 32A", "<li>Rated Power: 50W</li>", 50),
    ("PEL Glass Door", "<td>Power Consumption</td>\n<td>130 Watt</td>", 130),
    ("EcoStar EW-T1002JB", "Washing Motor: 480W Spin Motor: 210W", 480),
    ("Fischer F-200 Electric Geyser, 1500w x 2 Elements", "", 3000),
    ("Khursheed Astro Inverter Fan 3W to 45W", "", 45),
    ("Hisense LED 32", "Audio Power Output: 12 Watts", None),
    ("Dawlance Powercon", "Cooling running current 5 A. Mindful of power consumption.", None),
    ("Haier AC", "Motor 10 years warranty", None),
])
def test_only_printed_watts_count(name, details, watts):
    assert printed_watts(name, details) == watts


def _woo(name, price, url, stock=True, details="", currency="PKR", unit=0):
    return {"name": name, "permalink": url, "is_in_stock": stock, "description": details, "short_description": "",
            "prices": {"price": str(price), "currency_code": currency, "currency_minor_unit": unit}}


MNS_FANS = [
    _woo("Royal Opal 30W Ceiling Fan &#8211; Prime", 11999, "https://mns.com.pk/product/royal/"),
    _woo("Royal Opal 30W Ceiling Fan &#8211; Prime (Sheesham)", 12500, "https://mns.com.pk/product/royal-2/"),
    _woo("Sold out 30W Ceiling Fan", 9000, "https://mns.com.pk/product/sold/", stock=False),
    _woo("Inverter Ceiling Fan", 8000, "https://mns.com.pk/product/no-watts/"),
    _woo("Pedestal Fan 30W", 7000, "https://mns.com.pk/product/pedestal/"),
    _woo("Ceiling Fan 30W", 6000, "https://elsewhere.example/fan/"),
    _woo("Dollar Ceiling Fan 30W", 50, "https://mns.com.pk/product/usd/", currency="USD"),
    _woo("Paisa Ceiling Fan 30W", 1300000, "https://mns.com.pk/product/paisa/", unit=2),
    _woo("Old Ceiling Fan 90W", 5000, "https://mns.com.pk/product/old/"),
]
INDUS_FANS = {"products": [{"title": "Antique 30 Watt Inverter Ceiling Fan", "handle": "antique", "body_html": "", "variants": [
    {"price": "13615.00", "available": False}, {"price": "13715.00", "available": True}]}]}


def _shops(calls=None):
    def reply(request: httpx.Request) -> httpx.Response:
        if calls is not None:
            calls.append(str(request.url))
        if request.url.host == "mns.com.pk":
            return httpx.Response(200, json=MNS_FANS)
        if request.url.host == "www.superindus.com":
            return httpx.Response(200, json=INDUS_FANS)
        return httpx.Response(403, text="<html>blocked</html>")
    return ShopSearch(httpx.MockTransport(reply))


def test_keeps_real_in_stock_products_best_value_first():
    found = _shops().find(KINDS["ceiling_fan"], 80)
    assert [(offer.name, offer.price_pkr) for offer in found.offers] == [
        ("Royal Opal 30W Ceiling Fan – Prime", 11999), ("Paisa Ceiling Fan 30W", 13000), ("Antique 30 Watt Inverter Ceiling Fan", 13715)]


def test_shops_are_asked_once_and_failures_are_remembered():
    calls = []
    shops = _shops(calls)
    shops.find(KINDS["ceiling_fan"], 80)
    first = len(calls)
    shops.find(KINDS["ceiling_fan"], 60)
    assert first == len(KINDS["ceiling_fan"].queries) == len(calls)


@pytest.mark.parametrize("reply", [
    httpx.Response(500), httpx.Response(200, text="not json"), httpx.Response(200, json={"code": "error"}), httpx.Response(200, json=[{"name": 1}]),
])
def test_a_broken_shop_never_raises(reply):
    assert ShopSearch(httpx.MockTransport(lambda _: reply)).find(ac_kind(1), 1500) is None


def test_ac_size_must_match():
    rows = [_woo(f"Brand {size} Split Inverter AC", 100000, f"https://mns.com.pk/product/{n}/", details="Power Input: 900 W")
            for n, size in enumerate(("1.0 Ton", "1-Ton", "1.5 Ton", "2 Ton"))]
    shops = ShopSearch(httpx.MockTransport(lambda _: httpx.Response(200, json=rows)))
    assert [o.name for o in shops.find(ac_kind(1), 1500).offers] == ["Brand 1.0 Ton Split Inverter AC", "Brand 1-Ton Split Inverter AC"]
    assert [o.name for o in shops.find(ac_kind(1.5), 1500).offers] == ["Brand 1.5 Ton Split Inverter AC"]


def test_named_search_needs_every_word():
    assert named_kind("!!") is None
    assert [query for _, query in named_kind("Air Cooler").queries] == ["air cooler", "air cooler"]


def _add(client, **fields):
    body = {"name": "X", "wattage": 80, "quantity": 2, "hours_per_day": 10, "days_per_month": 30} | fields
    return client.post("/api/appliances", json=body).json()["id"]


def test_live_endpoint_prices_the_saving(client, monkeypatch):
    monkeypatch.setattr(routes, "shop_search", _shops())
    client.put("/api/profile", json={"previous_units": 200, "previous_bill_pkr": 6000})
    row = client.get(f"/api/appliances/{_add(client, category='ceiling_fan')}/alternatives").json()
    assert row["live"] is True and row["products"][0]["name"].startswith("Royal Opal")
    assert (row["products"][0]["kwh_saved"], row["products"][0]["pkr_saved"], row["products"][0]["live"]) == (30, 900, True)
    assert len(row["products"]) <= 4 and row["checked_at"]


def test_live_endpoint_falls_back_to_the_saved_list(client, monkeypatch):
    monkeypatch.setattr(routes, "shop_search", ShopSearch(httpx.MockTransport(lambda _: httpx.Response(503))))
    row = client.get(f"/api/appliances/{_add(client, category='ceiling_fan')}/alternatives").json()
    assert row["live"] is False and [p["live"] for p in row["products"]] == [False, False]
    assert client.get("/api/appliances/999/alternatives").status_code == 404


@pytest.mark.parametrize(("category", "reason"), [("iron", "heating"), ("water_motor", "motor"), ("led_bulb", "led")])
def test_no_search_where_fewer_watts_do_not_help(client, monkeypatch, category, reason):
    calls = []
    monkeypatch.setattr(routes, "shop_search", _shops(calls))
    row = client.get(f"/api/appliances/{_add(client, category=category)}/alternatives").json()
    assert row["reason"] == reason and row["products"] == [] and calls == []


def test_heaters_and_pumps_are_not_searched_by_name(client, monkeypatch):
    calls = []
    monkeypatch.setattr(routes, "shop_search", _shops(calls))
    for name, reason in (("Electric Geyser", "heating"), ("Water pump", "motor")):
        row = client.get(f"/api/appliances/{_add(client, category='other', name=name, wattage=3000)}/alternatives").json()
        assert row["reason"] == reason and calls == []


def test_small_savings_are_left_out_and_best_value_leads():
    rows = [_woo(f"Brand {n} 1 Ton AC", price, f"https://mns.com.pk/product/{n}/", details=f"Power Input: {watts} W")
            for n, price, watts in ((1, 121000, 1410), (2, 128000, 1340), (3, 153900, 950))]
    shops = ShopSearch(httpx.MockTransport(lambda _: httpx.Response(200, json=rows)))
    assert [offer.watts for offer in shops.find(ac_kind(1), 1500).offers] == [950, 1340]


def test_other_appliances_are_searched_by_name(client, monkeypatch):
    rows = [_woo("Canon CA-5700 Room Air Cooler", 35999, "https://mns.com.pk/product/ca/", details="Motor: 220W")]
    monkeypatch.setattr(routes, "shop_search", ShopSearch(httpx.MockTransport(lambda _: httpx.Response(200, content=json.dumps(rows)))))
    row = client.get(f"/api/appliances/{_add(client, category='other', name='Air cooler', wattage=300)}/alternatives").json()
    assert [p["watts"] for p in row["products"]] == [220]
