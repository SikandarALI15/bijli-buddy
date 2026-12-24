from datetime import date

from fastapi import APIRouter, HTTPException, Response

from app.api.deps import CurrentUser, Db, Language, State, owned
from app.models import SolarMonth, SolarSystem
from app.schemas import SolarMonthIn, SolarSystemIn
from app.services.overview import HomeState
from app.services.solar import build_solar

router = APIRouter(prefix="/api/solar", tags=["Solar"])


@router.get("")
def read_solar(state: State, lang: Language):
    """Solar setup, monthly import and export with bill estimates, and daytime suggestions."""
    return build_solar(state, lang)


@router.put("")
def save_system(data: SolarSystemIn, user: CurrentUser, db: Db, lang: Language):
    if user.solar is None:
        user.solar = SolarSystem()
    for name, value in data.model_dump().items():
        setattr(user.solar, name, value)
    db.commit()
    return build_solar(HomeState(user), lang)


@router.delete("", status_code=204)
def remove_solar(user: CurrentUser, db: Db):
    """Forget the panels and every solar month."""
    user.solar = None
    user.solar_months.clear()
    db.commit()
    return Response(status_code=204)


@router.post("/months", status_code=201)
def save_month(data: SolarMonthIn, state: State, db: Db, lang: Language):
    """Save one billing month. Saving the same month again replaces it."""
    user = state.user
    if user.solar is None:
        raise HTTPException(409, "Save your solar setup first.")
    if data.month > state.as_of or data.month < date(2000, 1, 1):
        raise HTTPException(422, "Choose a month between January 2000 and this month.")
    row = next((item for item in user.solar_months if item.month == data.month), None)
    if row is None:
        row = SolarMonth()
        user.solar_months.append(row)
    for name, value in data.model_dump().items():
        setattr(row, name, value)
    db.commit()
    db.refresh(user, ["solar_months"])
    return build_solar(HomeState(user), lang)


@router.delete("/months/{month_id}", status_code=204)
def delete_month(month_id: int, user: CurrentUser, db: Db):
    user.solar_months.remove(owned(user.solar_months, month_id, "Solar month"))
    db.commit()
    return Response(status_code=204)
