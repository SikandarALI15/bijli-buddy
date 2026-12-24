from typing import Annotated, Self

from pydantic import Field, model_validator

from app.schemas.base import HoursPerDay, Schema, Watts


class SimulationIn(Schema):
    """Compare an appliance today with a changed version. Unset fields stay as they are."""

    appliance_id: int
    new_hours_per_day: HoursPerDay | None = None
    new_quantity: Annotated[int, Field(ge=0, le=500)] | None = None
    new_days_per_month: Annotated[int, Field(ge=0, le=31)] | None = None
    new_wattage: Watts | None = None
    save: bool = False

    @model_validator(mode="after")
    def something_changes(self) -> Self:
        changes = (self.new_hours_per_day, self.new_quantity, self.new_days_per_month, self.new_wattage)
        if all(value is None for value in changes):
            raise ValueError("Change at least one value to compare.")
        return self


class AssistantIn(Schema):
    question: Annotated[str, Field(min_length=2, max_length=500)]
