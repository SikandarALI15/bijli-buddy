import pytest

from app.services.backup import available_energy_wh, backup_hours, plan_backup

BATTERY = {"voltage": 12, "capacity_ah": 180, "usable_percent": 50, "efficiency_percent": 80}
LOADS = [
    {"name": "Fans", "wattage": 80, "quantity": 2, "essential": True},
    {"name": "Lights", "wattage": 10, "quantity": 5, "essential": True},
    {"name": "TV", "wattage": 100, "quantity": 1, "essential": False},
]


def test_energy_and_time_formulas():
    assert available_energy_wh(12, 180, 50, 80) == pytest.approx(864)
    assert backup_hours(864, 216) == pytest.approx(4)
    assert backup_hours(864, 0) is None


def test_plan_ranks_loads_and_shows_effect_of_removal():
    plan = plan_backup(BATTERY, LOADS, 4, [BATTERY | {"name": "Two batteries", "capacity_ah": 360}])
    assert plan["total_load_w"] == 310
    assert plan["backup_hours"] == pytest.approx(2.79)
    assert [row["name"] for row in plan["loads"]] == ["Fans", "TV", "Lights"]
    tv = plan["loads"][1]
    assert tv["hours_without"] == pytest.approx(864 / 210, abs=0.01)
    assert plan["backup_hours_essential_only"] == tv["hours_without"]
    assert plan["meets_target"] is False
    assert plan["max_load_for_target_w"] == 216
    assert plan["comparisons"][0]["hours"] == pytest.approx(5.57)


def test_capacity_needed_reaches_the_target():
    plan = plan_backup(BATTERY, LOADS, 4, [])
    bigger = plan_backup(BATTERY | {"capacity_ah": plan["capacity_needed_ah"]}, LOADS, 4, [])
    assert bigger["backup_hours"] == pytest.approx(4, abs=0.01)


def test_only_load_removed_gives_no_time():
    assert plan_backup(BATTERY, LOADS[:1], None, [])["loads"][0]["hours_without"] is None
