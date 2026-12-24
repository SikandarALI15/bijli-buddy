from datetime import date

import pytest

from app.services.tariff import guard, protected_status, slab_bill

NOW = date(2026, 9, 1)
CLEAN = [(date(2026, month, 1), 190) for month in range(3, 9)]


def make(**change):
    return guard(**{"account_type": "household", "billing_type": "normal", "bills": CLEAN, "current_month": NOW,
                    "load_kw": 2, "projected": 214, "used": 71, "days_remaining": 20} | change)


@pytest.mark.parametrize(("units", "protected", "total"), [
    (192, True, 2851), (200, True, 2955), (201, True, 7353), (205, True, 7486), (220, True, 7982),
    (200, False, 6382), (201, False, 7353), (180, True, 2695), (180, False, 5804),
])
def test_published_rates_for_a_2_kw_home(units, protected, total):
    assert round(slab_bill(units, protected, 2).total) == total


def test_slab_edges_and_part_units():
    assert slab_bill(200, True).slab == "101-200" and slab_bill(200.2, True).units == 201
    assert slab_bill(300, False).rate == 33.10 and slab_bill(301, False).rate == 36.46
    assert slab_bill(900, False).slab == "701+" and slab_bill(0, True).total == 0


def test_missing_load_leaves_out_fixed_charges():
    bill = slab_bill(200, True)
    assert bill.fixed is None and round(bill.total) == 2355
    assert make(load_kw=None)["at_200"]["fixed"] is None


def test_protected_lookback():
    status = protected_status(CLEAN, NOW)
    assert status.protected and not status.assumed and status.recovery_months == 0
    assert protected_status(CLEAN[-2:], NOW).assumed
    assert protected_status([*CLEAN, (date(2026, 2, 1), 400)], NOW).protected  # seven months ago no longer counts


@pytest.mark.parametrize(("month", "left"), [(8, 6), (5, 3), (3, 1)])
def test_unprotected_lookback_and_recovery(month, left):
    status = protected_status([*CLEAN[:month - 3], (date(2026, month, 1), 201), *CLEAN[month - 2:]], NOW)
    assert not status.protected and status.recovery_months == left and status.crossed == (date(2026, month, 1),)


def test_five_kw_is_never_protected():
    assert not protected_status(CLEAN, NOW, 5).protected


def test_guard_numbers():
    data = make()
    assert data["protected"] and data["will_cross"] and data["units_left"] == 129 and data["safe_per_day"] == 6.5
    assert (data["at_200"]["total"], data["at_201"]["total"], data["jump"]) == (2955, 7353, 4398)
    assert data["bill"]["total"] == 7783


@pytest.mark.parametrize(("change", "reason"), [({"billing_type": "tou"}, "tou"), ({"account_type": "business"}, "business")])
def test_other_meters_are_skipped(change, reason):
    assert make(**change) == {"applies": False, "reason": reason}
