from __future__ import annotations

from datetime import date, time

from sqlalchemy import JSON, CheckConstraint, Date, Float, ForeignKey, Integer, String, Time
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class OutageRecord(Base):
    __tablename__ = "outage_records"
    __table_args__ = (CheckConstraint("duration_minutes > 0", name="ck_outage_duration"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    outage_date: Mapped[date] = mapped_column(Date)
    area: Mapped[str] = mapped_column(String(100))
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)
    duration_minutes: Mapped[int] = mapped_column(Integer)
    source: Mapped[str] = mapped_column(String(10), default="user")

    user: Mapped["User"] = relationship(back_populates="outages")  # noqa: F821


class BatteryConfiguration(Base):
    __tablename__ = "battery_configurations"
    __table_args__ = (
        CheckConstraint("voltage > 0 AND capacity_ah > 0", name="ck_battery_positive"),
        CheckConstraint("usable_percent > 0 AND usable_percent <= 100", name="ck_battery_usable"),
        CheckConstraint("efficiency_percent > 0 AND efficiency_percent <= 100", name="ck_battery_efficiency"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    voltage: Mapped[float] = mapped_column(Float)
    capacity_ah: Mapped[float] = mapped_column(Float)
    usable_percent: Mapped[float] = mapped_column(Float)
    efficiency_percent: Mapped[float] = mapped_column(Float)
    desired_hours: Mapped[float | None] = mapped_column(Float)
    loads: Mapped[list] = mapped_column(JSON, default=list)
    source: Mapped[str] = mapped_column(String(10), default="user")

    user: Mapped["User"] = relationship(back_populates="battery_configs")  # noqa: F821
