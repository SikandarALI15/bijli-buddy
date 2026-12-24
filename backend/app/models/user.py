from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Boolean, CheckConstraint, Date, DateTime, Float, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class User(Base):
    """An anonymous workspace. There is no email, phone number or password to leak."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    # SHA-256 of the random id kept in the visitor's browser.
    workspace_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    name: Mapped[str | None] = mapped_column(String(80))
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    # The demo is a dated snapshot, so its charts look the same on every run.
    demo_as_of: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    profile: Mapped[HouseholdProfile] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan", passive_deletes=True
    )
    tariff: Mapped["TariffSettings"] = relationship(  # noqa: F821
        back_populates="user", uselist=False, cascade="all, delete-orphan", passive_deletes=True
    )
    appliances: Mapped[list["Appliance"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True, order_by="Appliance.id"
    )
    readings: Mapped[list["MeterReading"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True, order_by="MeterReading.reading_date"
    )
    bills: Mapped[list["MonthlyBill"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True, order_by="MonthlyBill.month"
    )
    recommendations: Mapped[list["Recommendation"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    simulations: Mapped[list["SavingsSimulation"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True, order_by="SavingsSimulation.id.desc()"
    )
    outages: Mapped[list["OutageRecord"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    battery_configs: Mapped[list["BatteryConfiguration"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True, order_by="BatteryConfiguration.id"
    )
    solar: Mapped["SolarSystem | None"] = relationship(  # noqa: F821
        back_populates="user", uselist=False, cascade="all, delete-orphan", passive_deletes=True
    )
    solar_months: Mapped[list["SolarMonth"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True, order_by="SolarMonth.month"
    )


class HouseholdProfile(Base):
    __tablename__ = "household_profiles"
    __table_args__ = (
        CheckConstraint("previous_units IS NULL OR previous_units >= 0", name="ck_profile_units"),
        CheckConstraint("previous_bill_pkr IS NULL OR previous_bill_pkr >= 0", name="ck_profile_bill"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    city: Mapped[str | None] = mapped_column(String(80))
    provider: Mapped[str | None] = mapped_column(String(40))
    account_type: Mapped[str] = mapped_column(String(20), default="household")
    people: Mapped[int | None] = mapped_column(Integer)
    meter_type: Mapped[str | None] = mapped_column(String(20))
    billing_type: Mapped[str] = mapped_column(String(20), default="normal")
    previous_units: Mapped[float | None] = mapped_column(Float)
    previous_bill_pkr: Mapped[float | None] = mapped_column(Float)
    sanctioned_load_kw: Mapped[float | None] = mapped_column(Float)
    savings_goal_percent: Mapped[float] = mapped_column(Float, default=10.0)
    onboarded: Mapped[bool] = mapped_column(Boolean, default=False)

    user: Mapped[User] = relationship(back_populates="profile")
