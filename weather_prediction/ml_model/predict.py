"""
predict.py
Loads saved Joblib weather prediction models and executes single-date inference.
"""

import json
import math
from datetime import datetime
from pathlib import Path
import joblib
import numpy as np

SAVED_MODELS_DIR = Path(__file__).resolve().parent / "saved_models"
TARGETS = ["Temperature", "Humidity", "Rainfall", "WindSpeed", "AtmosphericPressure"]


def classify_condition(temp: float, humidity: float, rainfall: float, wind: float, pressure: float) -> str:
    if rainfall >= 12.0:
        return "Heavy Rain"
    if rainfall >= 1.5:
        return "Rainy"
    if rainfall >= 0.3:
        return "Light Showers"
    if wind >= 26.0 and pressure < 1009.0:
        return "Windy & Overcast"
    if humidity >= 80.0 or pressure < 1008.0:
        return "Cloudy"
    if humidity >= 64.0:
        return "Partly Cloudy"
    if temp >= 28.0 and humidity < 60.0:
        return "Sunny & Warm"
    return "Sunny"


def load_metadata() -> dict:
    meta_path = SAVED_MODELS_DIR / "model_metadata.json"
    if not meta_path.exists():
        raise FileNotFoundError(
            "Saved models not found. Run `python ml_model/train_model.py` before predicting."
        )
    with open(meta_path, "r", encoding="utf-8") as f:
        return json.load(f)


def predict_weather(
    location: str,
    target_date: str,
    prev_temp: float | None = None,
    prev_humidity: float | None = None,
    prev_pressure: float | None = None,
    prev_wind: float | None = None,
) -> dict:
    meta = load_metadata()
    cities = meta["cities"]
    if location not in cities:
        raise ValueError(f"Unsupported city '{location}'. Choose from: {', '.join(cities)}")

    dt = datetime.strptime(target_date, "%Y-%m-%d")
    doy = dt.timetuple().tm_yday
    month = dt.month

    clim_row = next(
        (c for c in meta["climatology"] if c["Location"] == location and c["Month"] == month),
        {
            "Temperature": 18.0,
            "Humidity": 65.0,
            "Rainfall": 2.5,
            "WindSpeed": 14.0,
            "AtmosphericPressure": 1014.0,
        },
    )

    row_features = {
        "sin_doy_1": math.sin(2.0 * math.pi * doy / 365.25),
        "cos_doy_1": math.cos(2.0 * math.pi * doy / 365.25),
        "sin_doy_2": math.sin(4.0 * math.pi * doy / 365.25),
        "cos_doy_2": math.cos(4.0 * math.pi * doy / 365.25),
        "year_trend": (dt.year - 2023) + (doy / 365.25),
        "monsoon_flag": 1 if (location == "Mumbai" and 6 <= month <= 9) else 0,
        "prev_Temperature": prev_temp if prev_temp is not None else clim_row["Temperature"],
        "prev_Humidity": prev_humidity if prev_humidity is not None else clim_row["Humidity"],
        "prev_Rainfall": clim_row["Rainfall"],
        "prev_WindSpeed": prev_wind if prev_wind is not None else clim_row["WindSpeed"],
        "prev_AtmosphericPressure": prev_pressure if prev_pressure is not None else clim_row["AtmosphericPressure"],
    }
    for c in cities:
        row_features[f"city_{c}"] = 1 if c == location else 0

    X = np.array([[row_features[col] for col in meta["feature_cols"]]])

    preds = {}
    for target in TARGETS:
        model_path = SAVED_MODELS_DIR / f"{target.lower()}_best_model.joblib"
        model = joblib.load(model_path)
        val = float(model.predict(X)[0])
        if target == "Rainfall":
            val = max(0.0, val)
        elif target == "Humidity":
            val = min(99.0, max(15.0, val))
        elif target == "WindSpeed":
            val = max(1.5, val)
        preds[target] = round(val, 1)

    condition = classify_condition(
        preds["Temperature"],
        preds["Humidity"],
        preds["Rainfall"],
        preds["WindSpeed"],
        preds["AtmosphericPressure"],
    )

    return {
        "location": location,
        "target_date": target_date,
        "predicted_temperature": preds["Temperature"],
        "predicted_humidity": preds["Humidity"],
        "predicted_rainfall": preds["Rainfall"],
        "predicted_wind_speed": preds["WindSpeed"],
        "predicted_pressure": preds["AtmosphericPressure"],
        "weather_condition": condition,
        "best_models": meta["best_models"],
    }
