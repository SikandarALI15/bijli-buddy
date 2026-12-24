from fastapi import APIRouter, HTTPException, Response

from app.api.deps import CurrentUser, Db, Language, State, owned
from app.core.config import get_settings
from app.models import SavingsSimulation
from app.schemas import AssistantIn, SimulationIn
from app.services import recommendations as recs
from app.services.assistant import answer_question
from app.services.energy import Usage
from app.services.overview import HomeState, progress

router = APIRouter(prefix="/api", tags=["Savings and assistant"])


@router.get("/recommendations")
def list_recommendations(state: State, lang: Language):
    """Open suggestions computed from the current appliance list, plus past decisions."""
    plan = state.cuts["plan"]
    history = sorted(state.user.recommendations, key=lambda row: row.id, reverse=True)
    return {
        "items": [recs.serialize(item, state.appliance_kwh, lang, state.cuts)
                  for item in recs.rank_for_guard(state.suggestions, state.cuts)],
        "history": [recs.serialize_history(row, lang) for row in history],
        "guard": state.guard,
        "plan": {name: value for name, value in plan.items() if name != "items"}
        | {"titles": [recs.title_for(item.code, item.appliance.name, lang) for item in plan["items"]]} if plan else None,
        "expected_savings": recs.expected_savings(state.suggestions),
        "progress": progress(state),
        "has_appliances": bool(state.user.appliances),
    }


def _decide(key: str, status: str, state: HomeState, db, lang) -> dict:
    suggestion = next((item for item in state.suggestions if item.key == key), None)
    if suggestion is None:
        raise HTTPException(404, "This suggestion no longer applies. Refresh the list.")
    if status == "adopted" and suggestion.kind == "tip":
        raise HTTPException(409, "This tip has no measurable change to apply.")
    row = recs.record(state.user, suggestion, status, state.as_of)
    db.commit()
    return recs.serialize_history(row, lang)


@router.post("/recommendations/{key}/adopt", status_code=201)
def adopt(key: str, state: State, db: Db, lang: Language):
    """Apply the change to the appliance and count its saving towards the goal."""
    return _decide(key, "adopted", state, db, lang)


@router.post("/recommendations/{key}/dismiss", status_code=201)
def dismiss(key: str, state: State, db: Db, lang: Language):
    return _decide(key, "dismissed", state, db, lang)


@router.delete("/recommendations/history/{row_id}")
def undo_decision(row_id: int, user: CurrentUser, db: Db):
    restored = recs.undo(user, owned(user.recommendations, row_id, "Decision"))
    db.commit()
    return {"appliance_restored": restored}


@router.post("/savings/simulate")
def simulate(data: SimulationIn, state: State, db: Db):
    """What-if comparison for one appliance. Nothing is stored unless save is true."""
    appliance = owned(state.user.appliances, data.appliance_id, "Appliance")
    before = Usage.of(appliance)
    changes = {
        "hours_per_day": data.new_hours_per_day, "quantity": data.new_quantity,
        "days_per_month": data.new_days_per_month, "wattage": data.new_wattage,
    }
    after = before.with_changes(**{name: value for name, value in changes.items() if value is not None})
    old_cost, new_cost = state.pricing.usage_cost(before), state.pricing.usage_cost(after)
    saved = state.pricing.saving(before, after)
    result = {
        "appliance_id": appliance.id, "appliance_name": appliance.name,
        "current_hours": before.hours_per_day, "new_hours": after.hours_per_day,
        "current_kwh": round(before.kwh, 1), "new_kwh": round(after.kwh, 1),
        "kwh_saved": round(before.kwh - after.kwh, 1),
        "current_cost": round(old_cost) if old_cost is not None else None,
        "new_cost": round(new_cost) if new_cost is not None else None,
        "pkr_saved": round(saved) if saved is not None else None,
        "price": state.price_info(),
    }
    if data.save:
        stored = {name: result[name] for name in (
            "appliance_name", "current_hours", "new_hours", "current_kwh", "new_kwh", "kwh_saved", "pkr_saved")}
        state.user.simulations.append(SavingsSimulation(**stored))
        db.commit()
    return result


@router.get("/savings/simulations")
def list_simulations(user: CurrentUser):
    rows = sorted(user.simulations, key=lambda row: row.id, reverse=True)[:20]
    names = ("id", "appliance_name", "current_hours", "new_hours", "current_kwh", "new_kwh", "kwh_saved", "pkr_saved")
    return [{name: getattr(row, name) for name in names} for row in rows]


@router.delete("/savings/simulations/{simulation_id}", status_code=204)
def delete_simulation(simulation_id: int, user: CurrentUser, db: Db):
    user.simulations.remove(owned(user.simulations, simulation_id, "Simulation"))
    db.commit()
    return Response(status_code=204)


@router.get("/assistant")
def assistant_status():
    return {"gemini_configured": bool(get_settings().gemini_api_key)}


@router.post("/assistant")
def ask_assistant(data: AssistantIn, state: State, lang: Language):
    """Answer from the user's data. Gemini, when configured, only rewords the calculated answer."""
    return answer_question(state, data.question, lang, get_settings())
