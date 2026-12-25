from typing import Literal

from fastapi import APIRouter, HTTPException, Response

from app.api.deps import CurrentUser, Db, Language, State, owned
from app.core.config import get_settings
from app.core.i18n import Lang, pick
from app.models import Appliance, User
from app.schemas import ApplianceIn, ApplianceOut, PhotoIn
from app.services.overview import HomeState, appliance_rows
from app.services.photo_scan import ScanLimiter, ScanUnavailable, check_reading, limiter, read_document, scan_photo
from app.services.products import alternatives, live_alternatives
from app.services.reference import reference_data
from app.services.shops import search as shop_search

router = APIRouter(prefix="/api", tags=["Appliances"])
MAX_APPLIANCES = 200
shop_limiter = ScanLimiter(per_user=60, total=600)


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


@router.get("/appliances/alternatives")
def list_alternatives(state: State, lang: Language):
    """Lower-power products sold in Pakistan for each saved appliance, with shop, price and the date checked."""
    return alternatives(state, lang)


@router.get("/appliances/{appliance_id}/alternatives")
def search_alternatives(appliance_id: int, state: State, lang: Language):
    """Look for lower-power products in Pakistani shops now. Replies are reused for 30 minutes."""
    appliance = owned(state.user.appliances, appliance_id, "Appliance")
    # Over the limit, the saved list is shown without asking the shops.
    return live_alternatives(state, appliance, lang, shop_search if shop_limiter.allow(state.user.id) else None)


@router.post("/appliances", status_code=201)
def add_appliance(data: ApplianceIn, user: CurrentUser, db: Db):
    if len(user.appliances) >= MAX_APPLIANCES:
        raise HTTPException(409, f"You can save up to {MAX_APPLIANCES} appliances.")
    appliance = Appliance(**data.model_dump())
    user.appliances.append(appliance)
    db.commit()
    return _one(user, appliance)


def _with_gemini(user_id: int, lang: Lang, read):
    """Run one photo request with the shared checks and messages. Nothing is saved, and the photo is not stored."""
    settings = get_settings()
    if not settings.gemini_api_key:
        raise HTTPException(503, pick(lang, "Photo reading is not switched on. Please type the details by hand.",
                                      "Photo parhna abhi on nahi hai. Khud likh dein."))
    if not limiter.allow(user_id):
        raise HTTPException(429, pick(lang, "Too many photos for now. Try again later, or type it by hand.",
                                      "Abhi bohat si photos ho gayi hain. Baad mein koshish karein, ya khud likh dein."))
    try:
        return read(settings)
    except ScanUnavailable:
        raise HTTPException(502, pick(lang, "We could not read this photo right now. Try again, or type it by hand.",
                                      "Yeh photo abhi parhi nahi ja saki. Dobara koshish karein, ya khud likh dein.")) from None


@router.post("/appliances/scan")
def scan_appliances(data: PhotoIn, user: CurrentUser, lang: Language):
    """Recognise appliances in a photo. The user checks the rows before saving."""
    return {"items": _with_gemini(user.id, lang, lambda settings: scan_photo(data.image_base64, data.mime_type, lang, settings))}


@router.post("/photos/{kind}")
def read_photo(kind: Literal["meter", "bill"], data: PhotoIn, state: State, lang: Language):
    """Read a meter or a bill photo. Unreadable values are null, and the user confirms the rest before saving."""
    result = _with_gemini(state.user.id, lang, lambda settings: read_document(kind, data.image_base64, data.mime_type, settings))
    if kind == "bill":
        return result
    last = state.user.readings[-1] if state.user.readings else None
    return check_reading(result["reading_kwh"], last.reading_kwh if last else None,
                         (state.as_of - last.reading_date).days if last else 0)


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
