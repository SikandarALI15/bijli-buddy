from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Recommendation(Base):
    """A suggestion the user acted on. Open suggestions are always computed fresh."""

    __tablename__ = "recommendations"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    appliance_id: Mapped[int | None] = mapped_column(ForeignKey("appliances.id", ondelete="SET NULL"))
    key: Mapped[str] = mapped_column(String(80))
    code: Mapped[str] = mapped_column(String(40))
    appliance_name: Mapped[str] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(String(12))  # adopted | dismissed
    priority: Mapped[str] = mapped_column(String(10))
    kwh_saved: Mapped[float | None] = mapped_column(Float)
    pkr_saved: Mapped[float | None] = mapped_column(Float)
    change: Mapped[dict] = mapped_column(JSON, default=dict)
    previous: Mapped[dict] = mapped_column(JSON, default=dict)
    acted_on: Mapped[date] = mapped_column(Date)

    user: Mapped["User"] = relationship(back_populates="recommendations")  # noqa: F821


class SavingsSimulation(Base):
    __tablename__ = "savings_simulations"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    appliance_name: Mapped[str] = mapped_column(String(80))
    current_hours: Mapped[float] = mapped_column(Float)
    new_hours: Mapped[float] = mapped_column(Float)
    current_kwh: Mapped[float] = mapped_column(Float)
    new_kwh: Mapped[float] = mapped_column(Float)
    kwh_saved: Mapped[float] = mapped_column(Float)
    pkr_saved: Mapped[float | None] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped["User"] = relationship(back_populates="simulations")  # noqa: F821
