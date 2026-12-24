"""Editable starting values shown in forms, each with its source. Never applied silently."""

from __future__ import annotations

KE_LIST = "https://ke.com.pk/?p=2195"

# (category, English, Roman Urdu, watts, hours/day, days/month, from K-Electric's appliance list?)
_APPLIANCES = [
    ("ac", "AC (1 ton)", "AC (1 ton)", 1500, 8, 30, True),
    ("inverter_ac", "Inverter AC (1 ton)", "Inverter AC (1 ton)", 900, 8, 30, True),
    ("refrigerator", "Refrigerator", "Fridge", 150, 10, 30, True),
    ("ceiling_fan", "Ceiling fan", "Chhat ka pankha", 80, 12, 30, True),
    ("led_bulb", "LED bulb", "LED bulb", 10, 6, 30, True),
    ("tube_light", "Tube light", "Tube light", 40, 6, 30, False),
    ("washing_machine", "Washing machine", "Washing machine", 900, 1, 12, True),
    ("water_motor", "Water motor (1 HP)", "Pani ki motor (1 HP)", 750, 1, 30, True),
    ("iron", "Electric iron", "Istri", 1000, 0.5, 20, False),
    ("microwave", "Microwave", "Microwave", 1500, 0.3, 30, True),
    ("television", "Television (LED)", "TV (LED)", 60, 5, 30, True),
    ("computer", "Desktop computer", "Computer", 250, 4, 26, True),
    ("other", "Other appliance", "Koi aur cheez", 100, 1, 30, False),
]

# Replacement wattage used by upgrade suggestions, from the same K-Electric list.
UPGRADE_WATTS = {"led_bulb": 10, "tube_light": 18, "ceiling_fan": 30}
INVERTER_RATIO = 1200 / 2000  # 1.5 ton inverter AC against 1.5 ton standard AC


def reference_data() -> dict:
    return {
        "appliances": [
            {"category": c, "name_en": en, "name_ur": ur, "wattage": w, "hours_per_day": h, "days_per_month": d,
             "source": "K-Electric appliance list" if listed else "Typical value"}
            for c, en, ur, w, h, d, listed in _APPLIANCES
        ],
        "appliance_source_url": KE_LIST,
        "time_of_use": {
            "provider": "K-Electric",
            "seasons": [
                {"months": [4, 5, 6, 7, 8, 9, 10], "label_en": "April to October", "label_ur": "April se October",
                 "peak_start": "18:30", "peak_end": "22:30"},
                {"months": [11, 12, 1, 2, 3], "label_en": "November to March", "label_ur": "November se March",
                 "peak_start": "18:00", "peak_end": "22:00"},
            ],
            "source": "K-Electric statement reported by Hamariweb, July 2025",
            "source_url": "https://enews.hamariweb.com/pakistan/did-k-electric-change-peak-hours-official-statement-issued/",
            "checked_on": "2026-12-24",
        },
    }
