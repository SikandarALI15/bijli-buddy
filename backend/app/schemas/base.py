from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field


class Schema(BaseModel):
    """Trims text, rejects NaN and infinity, and rejects fields the API does not know."""

    model_config = ConfigDict(str_strip_whitespace=True, allow_inf_nan=False, extra="forbid")


class OutSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


Units = Annotated[float, Field(gt=0, le=1_000_000)]
Money = Annotated[float, Field(ge=0, le=100_000_000)]
Rate = Annotated[float, Field(gt=0, le=1_000)]
Watts = Annotated[float, Field(gt=0, le=50_000)]
HoursPerDay = Annotated[float, Field(ge=0, le=24)]
