from datetime import date

from fastapi import APIRouter, HTTPException, Response

from app.api.deps import CurrentUser, Db, State, owned
from app.models import BatteryConfiguration, OutageRecord
from app.schemas import BackupIn, BatteryConfigIn, BatteryConfigOut, OutageIn, OutageOut
from app.services.backup import plan_backup
from app.services.energy import window_hours

router = APIRouter(prefix="/api", tags=["Load-shedding"])


@router.post("/backup/calculate")
def calculate_backup(data: BackupIn):
    """Estimated backup time. An estimate only, not electrical or wiring advice."""
    battery = data.model_dump(include={"voltage", "capacity_ah", "usable_percent", "efficiency_percent"})
    return plan_backup(battery, [load.model_dump() for load in data.loads], data.desired_hours,
                       [item.model_dump() for item in data.comparisons])


@router.get("/backup/configs", response_model=list[BatteryConfigOut])
def list_configs(user: CurrentUser):
    return user.battery_configs


@router.post("/backup/configs", response_model=BatteryConfigOut, status_code=201)
def save_config(data: BatteryConfigIn, user: CurrentUser, db: Db):
    """Save a battery setup. Saving the same name again replaces it."""
    config = next((c for c in user.battery_configs if c.name.lower() == data.name.lower()), None)
    if config is None:
        if len(user.battery_configs) >= 20:
            raise HTTPException(409, "You can save up to 20 battery setups.")
        config = BatteryConfiguration()
        user.battery_configs.append(config)
    for name, value in data.model_dump().items():
        setattr(config, name, value)
    config.source = "user"
    db.commit()
    return config


@router.delete("/backup/configs/{config_id}", status_code=204)
def delete_config(config_id: int, user: CurrentUser, db: Db):
    user.battery_configs.remove(owned(user.battery_configs, config_id, "Battery setup"))
    db.commit()
    return Response(status_code=204)


@router.get("/outages", response_model=list[OutageOut])
def list_outages(user: CurrentUser):
    """Outages the user recorded, newest first. There is no official or live feed."""
    return sorted(user.outages, key=lambda row: (row.outage_date, row.start_time), reverse=True)


@router.post("/outages", response_model=OutageOut, status_code=201)
def add_outage(data: OutageIn, state: State, db: Db):
    if data.outage_date > state.as_of or data.outage_date < date(2000, 1, 1):
        raise HTTPException(422, "The outage date cannot be in the future.")
    # An end time earlier than the start means the outage ran past midnight.
    minutes = round(window_hours(data.start_time, data.end_time) * 60)
    if minutes < 1:
        raise HTTPException(422, "The outage must last at least one minute.")
    row = OutageRecord(**data.model_dump(), duration_minutes=minutes)
    state.user.outages.append(row)
    db.commit()
    return row


@router.delete("/outages/{outage_id}", status_code=204)
def delete_outage(outage_id: int, user: CurrentUser, db: Db):
    user.outages.remove(owned(user.outages, outage_id, "Outage"))
    db.commit()
    return Response(status_code=204)
