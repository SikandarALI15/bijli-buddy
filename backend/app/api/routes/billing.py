from datetime import date

from fastapi import APIRouter, HTTPException, Response

from app.api.deps import CurrentUser, Db, State, owned
from app.models import MonthlyBill
from app.schemas import BillEstimateIn, BillIn, BillOut, TariffIn, TariffOut
from app.services.overview import HomeState, appliance_rows
from app.services.pricing import average_cost_per_unit
from app.services.tariff import slab_bill

router = APIRouter(prefix="/api", tags=["Bills and prices"])


@router.get("/bills", response_model=list[BillOut])
def list_bills(user: CurrentUser):
    return user.bills


@router.get("/bills/check")
def check_latest_bill(state: State):
    """Billed units against the user's own meter readings. check is null without enough readings."""
    return {"check": state.bill_check(), "guard": state.guard}


@router.post("/bills", response_model=BillOut, status_code=201)
def save_bill(data: BillIn, state: State, db: Db):
    """Save a monthly bill. Saving the same month again replaces it."""
    if data.month > state.as_of or data.month < date(2000, 1, 1):
        raise HTTPException(422, "Choose a month between January 2000 and this month.")
    bill = next((b for b in state.user.bills if b.month == data.month), None)
    if bill is None:
        bill = MonthlyBill(month=data.month)
        state.user.bills.append(bill)
    bill.units, bill.amount_pkr, bill.source = data.units, data.amount_pkr, "user"
    db.commit()
    return bill


@router.delete("/bills/{bill_id}", status_code=204)
def delete_bill(bill_id: int, user: CurrentUser, db: Db):
    user.bills.remove(owned(user.bills, bill_id, "Bill"))
    db.commit()
    return Response(status_code=204)


@router.get("/tariff")
def read_tariff(state: State):
    return TariffOut.model_validate(state.user.tariff).model_dump() | {"price": state.price_info()}


@router.put("/tariff")
def save_tariff(data: TariffIn, user: CurrentUser, db: Db):
    """Save the user's own prices. Confirming Time of Use also sets the billing type."""
    for name, value in data.model_dump().items():
        setattr(user.tariff, name, value)
    user.profile.billing_type = "tou" if data.tou_confirmed else "normal"
    db.commit()
    return read_tariff(HomeState(user))


@router.post("/bill/estimate")
def estimate_bill(data: BillEstimateIn, state: State):
    """Estimate a bill from typed values, filling any gap from saved data."""
    rate, rate_source = data.unit_price_pkr, "manual"
    if rate is None:
        rate, rate_source = average_cost_per_unit(data.previous_bill_pkr, data.previous_units), "entered_bill"
    if rate is None:
        rate, rate_source = state.rate, state.price_info()["source"]

    measured = daily = None
    if data.current_reading is not None and data.previous_reading is not None:
        measured = data.current_reading - data.previous_reading
    if measured is not None:
        days = data.days_between_readings or 30
        daily = measured / days
        units, basis = daily * 30, "readings"
    else:
        units, basis = state.estimate["kwh"], state.estimate["basis"]
        if units is None and data.previous_units:
            units, basis = data.previous_units, "last_bill"

    previous_units = data.previous_units or (state.previous_bill.units if state.previous_bill else None)
    previous_bill = data.previous_bill_pkr
    if previous_bill is None and data.previous_units is None and state.previous_bill:
        previous_bill = state.previous_bill.amount_pkr
    cost = units * rate if units is not None and rate is not None else None
    # Typed prices apply to every appliance; otherwise the saved prices (and Time of Use) are used.
    typed = rate_source in ("manual", "entered_bill") and rate is not None and (
        data.unit_price_pkr is not None or data.previous_bill_pkr is not None)
    return {
        "average_cost_per_unit": round(rate, 2) if rate is not None else None, "rate_source": rate_source,
        "units_between_readings": round(measured, 1) if measured is not None else None,
        "units_per_day": round(daily, 2) if daily is not None else None,
        "expected_units": round(units, 1) if units is not None else None, "units_basis": basis,
        "slab_bill": slab_bill(units, state.guard["protected"], state.guard["load_kw"]).as_dict()
        if units is not None and state.guard["applies"] else None,
        "estimated_bill": round(cost) if cost is not None else None,
        "previous_units": previous_units, "previous_bill": previous_bill,
        "units_change": round(units - previous_units, 1) if units is not None and previous_units else None,
        "cost_change": round(cost - previous_bill) if cost is not None and previous_bill is not None else None,
        "appliances": [
            {"name": row["appliance"].name, "monthly_kwh": row["monthly_kwh"],
             "monthly_cost": round(row["monthly_kwh"] * rate) if typed else row["monthly_cost"]}
            for row in appliance_rows(state)
        ],
    }
