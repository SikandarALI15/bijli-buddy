"""Tiny two-language helper. "ur" is Roman Urdu, written for everyday readers."""

from typing import Literal

Lang = Literal["en", "ur"]

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def pick(lang: Lang, en: str, ur: str) -> str:
    return ur if lang == "ur" else en


def num(value: float, digits: int = 0) -> str:
    """1234.5 -> '1,234' and 2.0 -> '2', so sentences never show trailing zeros."""
    text = f"{value:,.{digits}f}"
    return text.rstrip("0").rstrip(".") if "." in text else text


def month_label(value) -> str:
    return f"{MONTHS[value.month - 1]} {value.year}"


def day_label(value) -> str:
    return f"{value.day} {MONTHS[value.month - 1]}"
