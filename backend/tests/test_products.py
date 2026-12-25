import pytest

from app.services.products import PRODUCTS


def _by_name(client):
    names = {item["id"]: item["name"] for item in client.get("/api/appliances").json()["items"]}
    return {names[row["appliance_id"]]: row for row in client.get("/api/appliances/alternatives").json()["items"]}


def _add(client, **fields):
    body = {"name": "X", "wattage": 80, "quantity": 1, "hours_per_day": 10, "days_per_month": 30} | fields
    assert client.post("/api/appliances", json=body).status_code == 201
    return client.get("/api/appliances/alternatives").json()["items"][0]


def test_every_product_has_a_shop_link_price_and_watts():
    assert all(p.url.startswith("https://") and p.shop and p.price_pkr > 0 and p.watts > 0 for p in PRODUCTS)


def test_saving_comes_from_the_users_own_hours_and_price(client):
    client.put("/api/profile", json={"previous_units": 200, "previous_bill_pkr": 6000})
    fan = _add(client, category="ceiling_fan", quantity=2)["products"][0]
    # 50 W less x 2 fans x 10 h x 30 days = 30 units at Rs 30.
    assert (fan["watts"], fan["kwh_saved"], fan["pkr_saved"]) == (30, 30, 900)
    assert fan["total_price"] == 2 * fan["price_pkr"]
    assert fan["payback_months"] == round(fan["total_price"] / 900)


def test_no_rupees_without_a_price(client):
    fan = _add(client, category="ceiling_fan")["products"][0]
    assert fan["pkr_saved"] is None and fan["payback_months"] is None


@pytest.mark.parametrize(("category", "wattage", "reason"), [
    ("iron", 1000, "heating"), ("television", 60, "not_found"), ("water_motor", 750, "motor"), ("led_bulb", 12, "led"), ("ac", 1900, "size"),
    ("ceiling_fan", 30, "already_low"), ("inverter_ac", 900, "already_low"),
])
def test_says_why_nothing_is_offered(client, category, wattage, reason):
    row = _add(client, category=category, wattage=wattage)
    assert row["products"] == [] and row["reason"] == reason


def test_demo_home(demo):
    rows = _by_name(demo)
    assert len(rows) == 7
    assert [p["watts"] for p in rows["Bedroom AC"]["products"]] == [950]
    assert len(rows["Ceiling fans"]["products"]) == 2
