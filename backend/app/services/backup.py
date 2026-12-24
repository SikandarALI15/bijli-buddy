"""Battery backup arithmetic for load-shedding."""

from __future__ import annotations


def available_energy_wh(voltage: float, capacity_ah: float, usable_percent: float, efficiency_percent: float) -> float:
    """Available Wh = volts x Ah x usable share x inverter efficiency."""
    return voltage * capacity_ah * usable_percent / 100 * efficiency_percent / 100


def backup_hours(energy_wh: float, load_w: float) -> float | None:
    """Backup time = available energy / load. None when nothing is connected."""
    return energy_wh / load_w if load_w > 0 else None


def _rounded(value: float | None) -> float | None:
    return None if value is None else round(value, 2)


def plan_backup(battery: dict, loads: list[dict], desired_hours: float | None, comparisons: list[dict]) -> dict:
    keys = ("voltage", "capacity_ah", "usable_percent", "efficiency_percent")
    energy = available_energy_wh(*(battery[k] for k in keys))
    watts = [load["wattage"] * load["quantity"] for load in loads]
    total = sum(watts)
    hours = backup_hours(energy, total)

    breakdown = []
    for load, load_w in zip(loads, watts):
        without = backup_hours(energy, total - load_w)
        breakdown.append({
            "name": load["name"], "essential": load["essential"], "total_w": round(load_w, 1),
            "share_percent": round(load_w / total * 100, 1),
            "hours_without": _rounded(without),
            "extra_hours": _rounded(without - hours) if without is not None else None,
        })
    breakdown.sort(key=lambda row: row["total_w"], reverse=True)

    essential_w = sum(w for load, w in zip(loads, watts) if load["essential"])
    configs = []
    for config in comparisons:
        config_energy = available_energy_wh(*(config[k] for k in keys))
        configs.append({
            "name": config["name"], "available_wh": round(config_energy, 1),
            "hours": _rounded(backup_hours(config_energy, total)),
            "hours_essential_only": _rounded(backup_hours(config_energy, essential_w)),
        })

    usable_wh_per_ah = energy / battery["capacity_ah"]
    return {
        "available_wh": round(energy, 1),
        "total_load_w": round(total, 1),
        "essential_load_w": round(essential_w, 1),
        "backup_hours": _rounded(hours),
        "backup_hours_essential_only": _rounded(backup_hours(energy, essential_w)),
        "desired_hours": desired_hours,
        "meets_target": None if desired_hours is None else hours >= desired_hours,
        "max_load_for_target_w": round(energy / desired_hours, 1) if desired_hours else None,
        "capacity_needed_ah": round(desired_hours * total / usable_wh_per_ah, 1) if desired_hours else None,
        "loads": breakdown,
        "comparisons": configs,
    }
