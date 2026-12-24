from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, HTTPException, Response

from app.api.deps import CurrentUser, Db, Language, State, owned
from app.core.i18n import Lang, month_label, num, pick
from app.models import MeterReading
from app.schemas import ReadingIn, ReadingOut
from app.services.overview import anomaly_text, appliance_rows, build_dashboard, monthly_chart, savings_trend
from app.services.usage_history import period_report

router = APIRouter(prefix="/api", tags=["Usage and forecast"])
DEMO_DAYS_AHEAD = 7


@router.get("/dashboard")
def read_dashboard(state: State, lang: Language):
    return build_dashboard(state, lang)


@router.get("/readings", response_model=list[ReadingOut])
def list_readings(user: CurrentUser):
    """Newest first."""
    return user.readings[::-1]


@router.post("/readings", response_model=ReadingOut, status_code=201)
def add_reading(data: ReadingIn, state: State, db: Db):
    user = state.user
    latest_allowed = state.as_of + timedelta(days=DEMO_DAYS_AHEAD if user.is_demo else 0)
    if data.reading_date > latest_allowed or data.reading_date < date(2000, 1, 1):
        raise HTTPException(422, "The reading date cannot be in the future.")
    if any(r.reading_date == data.reading_date for r in user.readings):
        raise HTTPException(409, "There is already a reading for this date. Delete it first to change it.")
    before = [r for r in user.readings if r.reading_date < data.reading_date]
    after = [r for r in user.readings if r.reading_date > data.reading_date]
    if before and data.reading_kwh < before[-1].reading_kwh:
        raise HTTPException(422, f"The reading cannot be lower than {num(before[-1].reading_kwh, 1)}, "
                                 f"your reading on {before[-1].reading_date.isoformat()}.")
    if after and data.reading_kwh > after[0].reading_kwh:
        raise HTTPException(422, f"The reading cannot be higher than {num(after[0].reading_kwh, 1)}, "
                                 f"your reading on {after[0].reading_date.isoformat()}.")
    reading = MeterReading(**data.model_dump())
    user.readings.insert(len(before), reading)
    if user.is_demo and data.reading_date > state.as_of:
        user.demo_as_of = data.reading_date  # the demo's clock moves forward with new readings
    db.commit()
    return reading


@router.delete("/readings/{reading_id}", status_code=204)
def delete_reading(reading_id: int, user: CurrentUser, db: Db):
    user.readings.remove(owned(user.readings, reading_id, "Reading"))
    db.commit()
    return Response(status_code=204)


def _forecast_explanation(data: dict, lang: Lang) -> list[str]:
    n = data["months_used"]
    match data["method"]:
        case "seasonal_regression":
            lines = [pick(lang, f"Linear regression on your {n} monthly bills, with a yearly cycle for summer and winter.",
                          f"Aap ke {n} mahinon ke bills par linear regression, garmi aur sardi ke farq ke saath.")]
        case "linear_regression":
            lines = [pick(lang, f"Linear regression on your {n} monthly bills. It follows the trend but does not know the seasons until you have 12 months.",
                          f"Aap ke {n} mahinon ke bills par linear regression. 12 mahine poore hone tak yeh mausam ka farq nahi samajhta.")]
        case "daily_projection":
            lines = [pick(lang, "Your recent daily average from the meter, times 30 days. Add 3 monthly bills for a trend forecast.",
                          "Meter ke hisaab se aap ka roz ka average, 30 din se zarb. Trend ke liye 3 mahinon ke bills likhein.")]
        case "moving_average":
            lines = [pick(lang, f"Average of the {n} monthly bills you have entered. Add 3 or more for a trend forecast.",
                          f"Aap ke likhe hue {n} bills ka average. Trend ke liye 3 ya zyada bills likhein.")]
        case _:
            return [pick(lang, "Add a past bill or at least a week of meter readings to get a forecast.",
                         "Andaze ke liye purana bill ya kam az kam ek hafte ki meter readings likhein.")]
    if data["typical_error_kwh"] is not None:
        lines.append(pick(lang, f"When tested on months it had not seen, it was off by about {num(data['typical_error_kwh'])} units on average.",
                          f"Jin mahinon ko model ne nahi dekha tha, un par average farq taqreeban {num(data['typical_error_kwh'])} units tha."))
    if data["limited"]:
        lines.append(pick(lang, "The raw trend went far outside your past use, so the result was capped.",
                          "Seedha trend aap ke purane istemal se bohat door ja raha tha, is liye limit laga di gayi."))
    lines.append(pick(lang, "It uses only your data. Weather, guests or new appliances can change the result.",
                      "Yeh sirf aap ke data se bana hai. Mausam, mehman ya nayi appliance se farq aa sakta hai."))
    return lines


@router.get("/forecast")
def read_forecast(state: State, lang: Language):
    """Next-month forecast with its method, tested error and reliability."""
    current = next((row for row in monthly_chart(state) if row["estimated"]), None)
    return state.forecast | {
        "current": {"label": current["label"], "kwh": current["kwh"]} if current else None,
        "label": month_label(state.forecast["month"]), "explanation": _forecast_explanation(state.forecast, lang),
        "history": [{"month": b.month, "label": month_label(b.month), "kwh": round(b.units, 1)} for b in state.user.bills],
    }


@router.get("/anomalies")
def read_anomalies(state: State, lang: Language):
    result = state.anomalies
    return result | {"items": [item | {"text": anomaly_text(item, lang)} for item in result["items"]]}


@router.get("/reports/{period}")
def read_report(period: Literal["week", "month"], state: State):
    """Weekly or monthly totals from meter readings, with appliance and savings rankings."""
    return {
        "period": period,
        "rows": period_report(state.user.readings, period, state.rate, 8 if period == "week" else 12),
        "ranking": [{"name": row["appliance"].name, "monthly_kwh": row["monthly_kwh"],
                     "share_percent": row["share_percent"], "monthly_cost": row["monthly_cost"]}
                    for row in appliance_rows(state)],
        "savings_trend": savings_trend(state.user),
    }
