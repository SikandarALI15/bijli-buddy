from fastapi import APIRouter, HTTPException, Response

from app.api.deps import CurrentUser, Db, State, owned
from app.models import Appliance, User
from app.schemas import ApplianceIn, ApplianceOut
from app.services.overview import HomeState, appliance_rows
from app.services.reference import reference_data

router = APIRouter(prefix="/api", tags=["Appliances"])
MAX_APPLIANCES = 200


def _row(row: dict) -> dict:
    return ApplianceOut.model_validate(row["appliance"]).model_dump() | {k: v for k, v in row.items() if k != "appliance"}


def _one(user: User, appliance: Appliance) -> dict:
    return next(_row(row) for row in appliance_rows(HomeState(user)) if row["appliance"].id == appliance.id)


@router.get("/reference", tags=["Reference"])
def read_reference():
    """Editable default wattages and the reported peak-hour schedule, each with its source."""
    return reference_data()


@router.get("/appliances")
def list_appliances(state: State):
    costs = [state.pricing.usage_cost(usage) for usage in state.usages]
    return {
        "items": [_row(row) for row in appliance_rows(state)],
        "total_kwh": round(state.appliance_kwh, 1),
        "total_cost": round(sum(costs)) if costs and all(c is not None for c in costs) else None,
        "price": state.price_info(),
    }


@router.post("/appliances", status_code=201)
def add_appliance(data: ApplianceIn, user: CurrentUser, db: Db):
    if len(user.appliances) >= MAX_APPLIANCES:
        raise HTTPException(409, f"You can save up to {MAX_APPLIANCES} appliances.")
    appliance = Appliance(**data.model_dump())
    user.appliances.append(appliance)
    db.commit()
    return _one(user, appliance)


@router.put("/appliances/{appliance_id}")
def update_appliance(appliance_id: int, data: ApplianceIn, user: CurrentUser, db: Db):
    appliance = owned(user.appliances, appliance_id, "Appliance")
    for name, value in data.model_dump().items():
        setattr(appliance, name, value)
    appliance.source = "user"
    db.commit()
    return _one(user, appliance)


@router.delete("/appliances/{appliance_id}", status_code=204)
def delete_appliance(appliance_id: int, user: CurrentUser, db: Db):
    user.appliances.remove(owned(user.appliances, appliance_id, "Appliance"))
    db.commit()
    return Response(status_code=204)
