from datetime import date
from typing import Annotated, Literal, Self

from pydantic import Field, model_validator

from app.schemas.base import Money, Rate, Schema

SystemSize = Annotated[float, Field(gt=0, le=1_000)]
MeterUnits = Annotated[float, Field(ge=0, le=1_000_000)]


class SolarSystemIn(Schema):
    agreement: Literal["none", "old", "new", "unknown"]
    size_kw: SystemSize | None = None
    approved_kw: SystemSize | None = None
    export_rate_pkr: Rate | None = None
    agreement_ends: Annotated[date, Field(ge=date(2015, 1, 1), le=date(2100, 1, 1))] | None = None
    last_cleaned: Annotated[date, Field(ge=date(2000, 1, 1))] | None = None
    cost_pkr: Annotated[float, Field(gt=0, le=1_000_000_000)] | None = None


class SolarMonthIn(Schema):
    month: date
    imported_kwh: MeterUnits
    exported_kwh: MeterUnits = 0
    generated_kwh: MeterUnits | None = None
    credit_pkr: Money | None = None

    @model_validator(mode="after")
    def consistent(self) -> Self:
        self.month = self.month.replace(day=1)
        if self.generated_kwh is not None and self.exported_kwh > self.generated_kwh:
            raise ValueError("Exported units cannot be more than the units your panels made.")
        return self
