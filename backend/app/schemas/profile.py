from datetime import date
from typing import Annotated, Literal

from pydantic import Field

from app.schemas.base import Money, OutSchema, Schema, Units

Provider = Literal["K-Electric", "LESCO", "IESCO", "Other"]
AccountType = Literal["household", "business"]
MeterType = Literal["single_phase", "three_phase"]
BillingType = Literal["normal", "tou"]


class ProfileIn(Schema):
    """Every field is optional: people should not be blocked by details they do not have."""

    name: Annotated[str, Field(max_length=80)] | None = None
    city: Annotated[str, Field(max_length=80)] | None = None
    provider: Provider | None = None
    account_type: AccountType = "household"
    people: Annotated[int, Field(ge=1, le=100)] | None = None
    meter_type: MeterType | None = None
    billing_type: BillingType = "normal"
    previous_units: Units | None = None
    previous_bill_pkr: Money | None = None
    sanctioned_load_kw: Annotated[float, Field(gt=0, le=500)] | None = None
    savings_goal_percent: Annotated[float, Field(ge=1, le=60)] = 10.0


class ProfileOut(OutSchema):
    name: str | None
    city: str | None
    provider: str | None
    account_type: str
    people: int | None
    meter_type: str | None
    billing_type: str
    previous_units: float | None
    previous_bill_pkr: float | None
    sanctioned_load_kw: float | None
    savings_goal_percent: float
    onboarded: bool
    is_demo: bool
    as_of: date
