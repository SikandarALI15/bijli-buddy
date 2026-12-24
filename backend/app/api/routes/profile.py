from datetime import timedelta

from fastapi import APIRouter, HTTPException, Query, Response

from app.api.deps import CurrentUser, Db, create_user
from app.models import MonthlyBill, User
from app.schemas import ProfileIn, ProfileOut
from app.services.demo import load_demo
from app.services.overview import today_for

router = APIRouter(prefix="/api", tags=["Profile and demo"])


def _out(user: User) -> ProfileOut:
    fields = {name: getattr(user.profile, name) for name in ProfileOut.model_fields
              if name not in {"name", "is_demo", "as_of"}}
    return ProfileOut(name=user.name, is_demo=user.is_demo, as_of=today_for(user), **fields)


@router.get("/profile", response_model=ProfileOut)
def read_profile(user: CurrentUser):
    return _out(user)


@router.put("/profile", response_model=ProfileOut)
def save_profile(data: ProfileIn, user: CurrentUser, db: Db):
    user.name = data.name or None
    for name, value in data.model_dump(exclude={"name"}).items():
        setattr(user.profile, name, value)
    user.profile.onboarded = True
    if data.billing_type != "tou":
        user.tariff.tou_confirmed = False
    # The bill given at sign-up becomes last month's record, so charts and forecasts can use it.
    if data.previous_units and not user.bills:
        last_month = (today_for(user).replace(day=1) - timedelta(days=1)).replace(day=1)
        user.bills.append(MonthlyBill(month=last_month, units=data.previous_units, amount_pkr=data.previous_bill_pkr))
    db.commit()
    return _out(user)


@router.delete("/profile", status_code=204)
def erase_everything(user: CurrentUser, db: Db):
    """Delete the workspace and every record in it."""
    db.delete(user)
    db.commit()
    return Response(status_code=204)


@router.post("/demo/reset", response_model=ProfileOut)
def reset_demo(
    user: CurrentUser, db: Db,
    replace: bool = Query(False, description="Must be true to overwrite a workspace that holds real entries."),
):
    """Load a fresh copy of the synthetic Karachi household."""
    has_real_data = not user.is_demo and (user.profile.onboarded or user.appliances or user.readings or user.bills)
    if has_real_data and not replace:
        raise HTTPException(409, "This workspace holds your own entries. Send replace=true to overwrite them.")
    workspace_hash = user.workspace_hash
    db.delete(user)
    db.commit()
    fresh = create_user(db, workspace_hash)
    load_demo(db, fresh)
    db.commit()
    return _out(fresh)
