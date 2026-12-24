from __future__ import annotations

from datetime import date

from sqlalchemy import CheckConstraint, Date, Float, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class SolarSystem(Base):
    """The panels on a home that also uses the grid. Homes without panels have no row."""

    __tablename__ = "solar_systems"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    agreement: Mapped[str] = mapped_column(String(10))  # none, old, new or unknown
    size_kw: Mapped[float | None] = mapped_column(Float)
    approved_kw: Mapped[float | None] = mapped_column(Float)
    export_rate_pkr: Mapped[float | None] = mapped_column(Float)  # overrides the published rate
    agreement_ends: Mapped[date | None] = mapped_column(Date)
    last_cleaned: Mapped[date | None] = mapped_column(Date)
    cost_pkr: Mapped[float | None] = mapped_column(Float)

    user: Mapped["User"] = relationship(back_populates="solar")  # noqa: F821


class SolarMonth(Base):
    __tablename__ = "solar_months"
    __table_args__ = (
        UniqueConstraint("user_id", "month", name="uq_solar_month"),
        CheckConstraint("imported_kwh >= 0 AND exported_kwh >= 0", name="ck_solar_units"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    month: Mapped[date] = mapped_column(Date)  # always the first day of the month
    imported_kwh: Mapped[float] = mapped_column(Float)
    exported_kwh: Mapped[float] = mapped_column(Float)
    generated_kwh: Mapped[float | None] = mapped_column(Float)
    credit_pkr: Mapped[float | None] = mapped_column(Float)  # export credit printed on the bill

    user: Mapped["User"] = relationship(back_populates="solar_months")  # noqa: F821
