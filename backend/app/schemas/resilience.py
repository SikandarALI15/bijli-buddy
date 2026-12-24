from datetime import date, time
from typing import Annotated, Self

from pydantic import Field, model_validator

from app.schemas.base import OutSchema, Schema, Watts

Percent = Annotated[float, Field(gt=0, le=100)]
Hours = Annotated[float, Field(gt=0, le=240)]


class LoadIn(Schema):
    name: Annotated[str, Field(min_length=1, max_length=80)]
    wattage: Watts
    quantity: Annotated[int, Field(ge=1, le=500)] = 1
    essential: bool = True


class BatteryIn(Schema):
    voltage: Annotated[float, Field(gt=0, le=1000)]
    capacity_ah: Annotated[float, Field(gt=0, le=10_000)]
    usable_percent: Percent
    efficiency_percent: Percent


class ComparisonIn(BatteryIn):
    name: Annotated[str, Field(min_length=1, max_length=80)]


class BackupIn(BatteryIn):
    loads: Annotated[list[LoadIn], Field(min_length=1, max_length=50)]
    desired_hours: Hours | None = None
    comparisons: Annotated[list[ComparisonIn], Field(max_length=6)] = []


class BatteryConfigIn(BatteryIn):
    name: Annotated[str, Field(min_length=1, max_length=80)]
    desired_hours: Hours | None = None
    loads: Annotated[list[LoadIn], Field(max_length=50)] = []


class BatteryConfigOut(OutSchema):
    id: int
    name: str
    voltage: float
    capacity_ah: float
    usable_percent: float
    efficiency_percent: float
    desired_hours: float | None
    loads: list
    source: str


class OutageIn(Schema):
    outage_date: date
    area: Annotated[str, Field(min_length=1, max_length=100)]
    start_time: time
    end_time: time

    @model_validator(mode="after")
    def not_empty(self) -> Self:
        if self.start_time == self.end_time:
            raise ValueError("Start and end time cannot be the same.")
        return self


class OutageOut(OutSchema):
    id: int
    outage_date: date
    area: str
    start_time: time
    end_time: time
    duration_minutes: int
    source: str
