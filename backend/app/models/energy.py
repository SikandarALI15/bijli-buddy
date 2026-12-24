from __future__ import annotations

from datetime import date, datetime, time

from sqlalchemy import (
    Boolean, CheckConstraint, Date, DateTime, Float, ForeignKey, Integer, String, Time, UniqueConstraint, func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Appliance(Base):
    __tablename__ = "appliances"
    __table_args__ = (
        CheckConstraint("wattage > 0", name="ck_appliance_wattage"),
        CheckConstraint("quantity > 0", name="ck_appliance_quantity"),
        CheckConstraint("hours_per_day >= 0 AND hours_per_day <= 24", name="ck_appliance_hours"),
        CheckConstraint("days_per_month >= 0 AND days_per_month <= 31", name="ck_appliance_days"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    category: Mapped[str] = mapped_column(String(30))
    wattage: Mapped[float] = mapped_column(Float)
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    hours_per_day: Mapped[float] = mapped_column(Float)
    days_per_month: Mapped[int] = mapped_column(Integer, default=30)
    # Optional usage schedule. The end time follows from start + hours.
    start_time: Mapped[time | None] = mapped_column(Time)
    # Optional. Overrides what the schedule implies.
    peak_hours_per_day: Mapped[float | None] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(10), default="user")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped["User"] = relationship(back_populates="appliances")  # noqa: F821


class MeterReading(Base):
    __tablename__ = "meter_readings"
    __table_args__ = (
        UniqueConstraint("user_id", "reading_date", name="uq_reading_day"),
        CheckConstraint("reading_kwh >= 0", name="ck_reading_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    reading_date: Mapped[date] = mapped_column(Date)
    reading_kwh: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(10), default="user")

    user: Mapped["User"] = relationship(back_populates="readings")  # noqa: F821


class MonthlyBill(Base):
    __tablename__ = "monthly_bills"
    __table_args__ = (
        UniqueConstraint("user_id", "month", name="uq_bill_month"),
        CheckConstraint("units > 0", name="ck_bill_units"),
        CheckConstraint("amount_pkr IS NULL OR amount_pkr >= 0", name="ck_bill_amount"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    month: Mapped[date] = mapped_column(Date)  # always the first day of the month
    units: Mapped[float] = mapped_column(Float)
    amount_pkr: Mapped[float | None] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(10), default="user")

    user: Mapped["User"] = relationship(back_populates="bills")  # noqa: F821


class TariffSettings(Base):
    """The user's own price settings. Nothing here is presented as an official tariff."""

    __tablename__ = "tariff_settings"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    unit_price_pkr: Mapped[float | None] = mapped_column(Float)
    tou_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    peak_rate_pkr: Mapped[float | None] = mapped_column(Float)
    offpeak_rate_pkr: Mapped[float | None] = mapped_column(Float)
    peak_start: Mapped[time | None] = mapped_column(Time)
    peak_end: Mapped[time | None] = mapped_column(Time)
    source_note: Mapped[str | None] = mapped_column(String(300))
    effective_date: Mapped[date | None] = mapped_column(Date)
    unit_limit: Mapped[int] = mapped_column(Integer, default=200)
    cycle_start_day: Mapped[int] = mapped_column(Integer, default=1)

    user: Mapped["User"] = relationship(back_populates="tariff")  # noqa: F821
