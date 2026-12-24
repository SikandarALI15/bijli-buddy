"""Next-month forecast from the user's own monthly history. No external training data is used."""

from __future__ import annotations

from datetime import date

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import LeaveOneOut, cross_val_predict

MIN_FOR_REGRESSION = 3
MIN_FOR_SEASON = 12


def month_index(value: date) -> int:
    return value.year * 12 + value.month - 1


def month_from_index(index: int) -> date:
    return date(index // 12, index % 12 + 1, 1)


def _features(indexes: np.ndarray, origin: int, seasonal: bool) -> pd.DataFrame:
    frame = pd.DataFrame({"trend": indexes - origin})
    if seasonal:
        angle = 2 * np.pi * (indexes % 12) / 12
        frame["season_sin"], frame["season_cos"] = np.sin(angle), np.cos(angle)
    return frame


def forecast(history: list[tuple[date, float]], as_of: date, daily_average: float | None = None) -> dict:
    """Forecast the calendar month after `as_of`.

    3+ months: linear regression on time. 12+ months: the same model with a yearly cycle added.
    Fewer: average of what exists, or a projection from daily meter use.
    """
    ordered = sorted(history)
    indexes = np.array([month_index(month) for month, _ in ordered], dtype=int)
    units = np.array([value for _, value in ordered], dtype=float)
    n = len(ordered)
    target = month_index(as_of) + 1
    result = {"month": month_from_index(target), "months_used": n, "low_kwh": None, "high_kwh": None,
              "typical_error_kwh": None, "r_squared": None, "trend_per_month": None, "limited": False}

    if n < MIN_FOR_REGRESSION:
        if daily_average is not None:
            return result | {"method": "daily_projection", "predicted_kwh": round(daily_average * 30, 1), "reliability": "low"}
        if n:
            return result | {"method": "moving_average", "predicted_kwh": round(float(units.mean()), 1), "reliability": "low"}
        return result | {"method": "none", "predicted_kwh": None, "reliability": "none"}

    seasonal = n >= MIN_FOR_SEASON
    features = _features(indexes, int(indexes[0]), seasonal)
    model = LinearRegression().fit(features, units)
    raw = float(model.predict(_features(np.array([target]), int(indexes[0]), seasonal))[0])
    # A straight line can run away on short histories, so keep it near what was really observed.
    predicted = float(np.clip(raw, 0.5 * units.min(), 1.5 * units.max()))

    # Each month is predicted by a model that has not seen it; the average miss is the typical error.
    held_out = cross_val_predict(LinearRegression(), features, units, cv=LeaveOneOut())
    error = float(np.abs(held_out - units).mean())
    error_share = error / float(units.mean())
    months_ahead = target - int(indexes[-1])
    if months_ahead > 3:  # old bills say little about next month
        reliability = "low"
    elif seasonal and error_share <= 0.15:
        reliability = "high"
    elif n >= 6 and error_share <= 0.25:
        reliability = "medium"
    else:
        reliability = "low"

    return result | {
        "method": "seasonal_regression" if seasonal else "linear_regression",
        "predicted_kwh": round(predicted, 1),
        "low_kwh": round(max(0.0, predicted - error), 1),
        "high_kwh": round(predicted + error, 1),
        "typical_error_kwh": round(error, 1),
        "r_squared": round(float(model.score(features, units)), 2),
        "trend_per_month": round(float(model.coef_[0]), 1),
        "limited": abs(raw - predicted) > 0.05,
        "reliability": reliability,
    }
