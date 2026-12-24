from datetime import time

import pytest

from app.services.energy import Usage, monthly_kwh, overlap_hours, peak_hours, window_hours
from app.services.pricing import Pricing, TimeOfUse, average_cost_per_unit

EVENING = (time(18, 30), time(22, 30))


@pytest.mark.parametrize("watts, quantity, hours, days, expected", [
    (1500, 1, 8, 30, 360), (80, 4, 12, 30, 115.2), (10, 8, 6, 30, 14.4), (1000, 1, 0, 30, 0),
])
def test_monthly_kwh_formula(watts, quantity, hours, days, expected):
    assert monthly_kwh(watts, quantity, hours, days) == pytest.approx(expected)


def test_negative_values_are_rejected():
    with pytest.raises(ValueError):
        monthly_kwh(-100, 1, 5, 30)


@pytest.mark.parametrize("start, hours, expected", [
    (time(18, 0), 2, 1.5),   # starts before the window
    (time(22, 0), 8, 0.5),   # runs past midnight
    (time(7, 0), 2, 0),      # outside
    (time(0, 0), 24, 4),     # all day
    (time(20, 0), 24, 4),    # all day, starting inside the window
])
def test_peak_overlap(start, hours, expected):
    assert overlap_hours(start, hours, *EVENING) == pytest.approx(expected)


def test_window_can_cross_midnight():
    assert window_hours(time(22, 0), time(2, 0)) == 4


def test_peak_hours_prefers_what_the_user_entered():
    assert peak_hours(Usage(100, 1, 6, 30, time(18, 30), 1), *EVENING) == (1, "entered")
    assert peak_hours(Usage(100, 1, 6, 30, time(18, 30)), *EVENING) == (4, "schedule")
    assert peak_hours(Usage(100, 1, 6, 30), *EVENING) == (1, "assumed_even")


def test_average_cost_per_unit():
    assert average_cost_per_unit(20_000, 400) == 50
    assert average_cost_per_unit(20_000, 0) is None
    assert average_cost_per_unit(None, 400) is None


def test_cost_uses_average_rate():
    assert Pricing(50, "manual").usage_cost(Usage(1500, 1, 8, 30)) == pytest.approx(18_000)


def test_cost_is_unknown_without_a_price():
    assert Pricing(None, "none").usage_cost(Usage(1500, 1, 8, 30)) is None


def test_time_of_use_splits_peak_and_offpeak():
    pricing = Pricing(None, "none", tou=TimeOfUse(50, 40, *EVENING))
    # 4 of 8 hours at peak: 30 kWh x 50 + 30 kWh x 40
    usage = Usage(250, 1, 8, 30, time(18, 30))
    assert pricing.usage_cost(usage) == pytest.approx(2700)
    assert pricing.effective_rate([usage]) == pytest.approx(45)


def test_entered_peak_hours_shrink_with_total_hours():
    assert Usage(1500, 1, 8, 30, None, 4).with_changes(hours_per_day=6).peak_hours_per_day == pytest.approx(3)
