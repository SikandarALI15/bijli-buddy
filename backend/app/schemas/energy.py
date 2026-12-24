from datetime import date, time
from typing import Annotated, Literal, Self

from pydantic import Field, model_validator

from app.schemas.base import HoursPerDay, Money, OutSchema, Rate, Schema, Units, Watts

Category = Literal[
    "ac", "inverter_ac", "refrigerator", "ceiling_fan", "led_bulb", "tube_light", "washing_machine",
    "water_motor", "iron", "microwave", "television", "computer", "other",
]


class ApplianceIn(Schema):
    name: Annotated[str, Field(min_length=1, max_length=80)]
    category: Category = "other"
    wattage: Watts
    quantity: Annotated[int, Field(ge=1, le=500)] = 1
    hours_per_day: HoursPerDay
    days_per_month: Annotated[int, Field(ge=0, le=31)] = 30
    start_time: time | None = None
    peak_hours_per_day: HoursPerDay | None = None

    @model_validator(mode="after")
    def peak_fits_in_day(self) -> Self:
        if self.peak_hours_per_day is not None and self.peak_hours_per_day > self.hours_per_day:
            raise ValueError("Peak hours cannot be more than the total hours per day.")
        return self


class PhotoIn(Schema):
    """A photo as base64. The limit is about 6 MB before encoding."""

    image_base64: Annotated[str, Field(min_length=100, max_length=8_400_000, pattern=r"^[A-Za-z0-9+/]+={0,2}$")]
    mime_type: Literal["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]


class ApplianceOut(OutSchema):
    id: int
    name: str
    category: str
    wattage: float
    quantity: int
    hours_per_day: float
    days_per_month: int
    start_time: time | None
    peak_hours_per_day: float | None
    source: str


class ReadingIn(Schema):
    reading_date: date
    reading_kwh: Annotated[float, Field(ge=0, le=99_999_999)]


class ReadingOut(OutSchema):
    id: int
    reading_date: date
    reading_kwh: float
    source: str


class BillIn(Schema):
    month: date
    units: Units
    amount_pkr: Money | None = None

    @model_validator(mode="after")
    def first_of_month(self) -> Self:
        self.month = self.month.replace(day=1)
        return self


class BillOut(OutSchema):
    id: int
    month: date
    units: float
    amount_pkr: float | None
    source: str


class TariffIn(Schema):
    unit_price_pkr: Rate | None = None
    tou_confirmed: bool = False
    peak_rate_pkr: Rate | None = None
    offpeak_rate_pkr: Rate | None = None
    peak_start: time | None = None
    peak_end: time | None = None
    source_note: Annotated[str, Field(max_length=300)] | None = None
    effective_date: date | None = None
    unit_limit: Annotated[int, Field(ge=1, le=100_000)] = 200
    cycle_start_day: Annotated[int, Field(ge=1, le=28)] = 1

    @model_validator(mode="after")
    def complete_time_of_use(self) -> Self:
        if self.tou_confirmed:
            needed = (self.peak_rate_pkr, self.offpeak_rate_pkr, self.peak_start, self.peak_end)
            if any(value is None for value in needed):
                raise ValueError("Time of Use needs both rates and the peak start and end time.")
            if self.peak_start == self.peak_end:
                raise ValueError("Peak start and end time cannot be the same.")
        return self


class TariffOut(OutSchema):
    unit_price_pkr: float | None
    tou_confirmed: bool
    peak_rate_pkr: float | None
    offpeak_rate_pkr: float | None
    peak_start: time | None
    peak_end: time | None
    source_note: str | None
    effective_date: date | None
    unit_limit: int
    cycle_start_day: int


class BillEstimateIn(Schema):
    previous_bill_pkr: Money | None = None
    previous_units: Units | None = None
    current_reading: Annotated[float, Field(ge=0, le=99_999_999)] | None = None
    previous_reading: Annotated[float, Field(ge=0, le=99_999_999)] | None = None
    days_between_readings: Annotated[int, Field(ge=1, le=366)] | None = None
    unit_price_pkr: Rate | None = None

    @model_validator(mode="after")
    def readings_in_order(self) -> Self:
        if (self.current_reading is None) != (self.previous_reading is None):
            raise ValueError("Enter both meter readings, or leave both empty.")
        if self.current_reading is not None and self.current_reading < self.previous_reading:
            raise ValueError("The current reading cannot be lower than the previous reading.")
        return self
