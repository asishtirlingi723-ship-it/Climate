"""
train_model.py
Historical Weather Data Cleaning, EDA, Time-Based Splitting, Model Training,
Evaluation (MAE, MSE, RMSE, R2), and Joblib Persistence.
"""

import json
from pathlib import Path
import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.tree import DecisionTreeRegressor

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET_PATH = BASE_DIR / "dataset" / "weather_data.csv"
SAVED_MODELS_DIR = Path(__file__).resolve().parent / "saved_models"
EDA_PLOTS_DIR = BASE_DIR / "weather_app" / "static" / "images"

CITIES = ["New York", "London", "Tokyo", "Mumbai", "Sydney", "San Francisco"]
TARGETS = ["Temperature", "Humidity", "Rainfall", "WindSpeed", "AtmosphericPressure"]


def load_and_clean_data(csv_path: Path):
    df = pd.read_csv(csv_path)
    raw_rows = len(df)

    # Remove duplicate (Date, Location) records
    df["Date"] = pd.to_datetime(df["Date"])
    df = df.sort_values(["Date", "Location"]).reset_index(drop=True)
    before_dedup = len(df)
    df = df.drop_duplicates(subset=["Date", "Location"], keep="first").reset_index(drop=True)
    duplicates_removed = before_dedup - len(df)

    # Count and impute missing numeric values chronologically per city
    numeric_cols = [
        "Temperature",
        "MinTemperature",
        "MaxTemperature",
        "Humidity",
        "Rainfall",
        "WindSpeed",
        "AtmosphericPressure",
    ]
    missing_before = int(df[numeric_cols].isna().sum().sum())

    for col in numeric_cols:
        df[col] = df.groupby("Location")[col].ffill()
        df[col] = df[col].fillna(df.groupby("Location")[col].transform("median"))

    df["Rainfall"] = df["Rainfall"].clip(lower=0.0)
    df["Humidity"] = df["Humidity"].clip(lower=10.0, upper=100.0)

    report = {
        "raw_rows": raw_rows,
        "duplicates_removed": int(duplicates_removed),
        "missing_values_imputed": missing_before,
        "cleaned_rows": len(df),
        "date_start": df["Date"].min().strftime("%Y-%m-%d"),
        "date_end": df["Date"].max().strftime("%Y-%m-%d"),
    }
    return df, report


def run_exploratory_analysis(df: pd.DataFrame, output_dir: Path):
    output_dir.mkdir(parents=True, exist_ok=True)
    sns.set_theme(style="whitegrid")

    # 1. Correlation Heatmap
    corr_cols = ["Temperature", "Humidity", "Rainfall", "WindSpeed", "AtmosphericPressure"]
    plt.figure(figsize=(8, 6))
    sns.heatmap(df[corr_cols].corr(), annot=True, fmt=".2f", cmap="Blues", square=True)
    plt.title("Weather Feature Pearson Correlation Matrix")
    plt.tight_layout()
    plt.savefig(output_dir / "eda_correlation_heatmap.png", dpi=150)
    plt.close()

    # 2. Monthly Temperature Profile by City
    df_plot = df.copy()
    df_plot["Month"] = df_plot["Date"].dt.month
    plt.figure(figsize=(10, 5))
    sns.lineplot(data=df_plot, x="Month", y="Temperature", hue="Location", estimator="mean")
    plt.title("Seasonal Mean Temperature Profile Across Stations")
    plt.xlabel("Month")
    plt.ylabel("Temperature (°C)")
    plt.tight_layout()
    plt.savefig(output_dir / "eda_monthly_temperature.png", dpi=150)
    plt.close()


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    feat_df = df.sort_values(["Location", "Date"]).copy()

    # Strictly causal lag-1 features per city (no future leakage)
    for col in ["Temperature", "Humidity", "Rainfall", "WindSpeed", "AtmosphericPressure"]:
        feat_df[f"prev_{col}"] = feat_df.groupby("Location")[col].shift(1)

    feat_df = feat_df.dropna().reset_index(drop=True)

    doy = feat_df["Date"].dt.dayofyear
    feat_df["sin_doy_1"] = np.sin(2 * np.pi * doy / 365.25)
    feat_df["cos_doy_1"] = np.cos(2 * np.pi * doy / 365.25)
    feat_df["sin_doy_2"] = np.sin(4 * np.pi * doy / 365.25)
    feat_df["cos_doy_2"] = np.cos(4 * np.pi * doy / 365.25)
    feat_df["year_trend"] = (feat_df["Date"].dt.year - 2023) + (doy / 365.25)
    feat_df["monsoon_flag"] = (
        (feat_df["Location"] == "Mumbai") & (feat_df["Date"].dt.month.between(6, 9))
    ).astype(int)

    for city in CITIES:
        feat_df[f"city_{city}"] = (feat_df["Location"] == city).astype(int)

    return feat_df


def train_and_evaluate():
    SAVED_MODELS_DIR.mkdir(parents=True, exist_ok=True)
    df, cleaning_report = load_and_clean_data(DATASET_PATH)
    run_exploratory_analysis(df, EDA_PLOTS_DIR)
    feat_df = engineer_features(df)

    feature_cols = [
        "sin_doy_1",
        "cos_doy_1",
        "sin_doy_2",
        "cos_doy_2",
        "year_trend",
        "monsoon_flag",
        "prev_Temperature",
        "prev_Humidity",
        "prev_Rainfall",
        "prev_WindSpeed",
        "prev_AtmosphericPressure",
    ] + [f"city_{c}" for c in CITIES]

    # Strict chronological 80/20 split (preventing future data leakage)
    unique_dates = np.sort(feat_df["Date"].unique())
    split_idx = int(len(unique_dates) * 0.8)
    split_date = pd.Timestamp(unique_dates[split_idx])

    train_df = feat_df[feat_df["Date"] < split_date].copy()
    test_df = feat_df[feat_df["Date"] >= split_date].copy()

    X_train = train_df[feature_cols].values
    X_test = test_df[feature_cols].values

    # Save training-period monthly climatology for future inference
    train_df["Month"] = train_df["Date"].dt.month
    climatology = (
        train_df.groupby(["Location", "Month"])[TARGETS]
        .mean()
        .round(2)
        .reset_index()
        .to_dict(orient="records")
    )

    evaluations = []
    best_models = {}

    for target in TARGETS:
        y_train = train_df[target].values
        y_test = test_df[target].values

        candidates = {
            "Linear Regression": LinearRegression(),
            "Decision Tree Regressor": DecisionTreeRegressor(max_depth=8, min_samples_leaf=12, random_state=42),
            "Random Forest Regressor": RandomForestRegressor(
                n_estimators=120, max_depth=10, min_samples_leaf=6, random_state=42, n_jobs=-1
            ),
        }

        best_name = None
        best_rmse = float("inf")
        best_estimator = None

        for algo_name, model in candidates.items():
            model.fit(X_train, y_train)
            preds = model.predict(X_test)
            if target == "Rainfall":
                preds = np.clip(preds, 0.0, None)

            mae = float(mean_absolute_error(y_test, preds))
            mse = float(mean_squared_error(y_test, preds))
            rmse = float(np.sqrt(mse))
            r2 = float(r2_score(y_test, preds))

            evaluations.append(
                {
                    "target_variable": target,
                    "algorithm": algo_name,
                    "mae": round(mae, 4),
                    "mse": round(mse, 4),
                    "rmse": round(rmse, 4),
                    "r2": round(r2, 4),
                    "is_best": False,
                }
            )

            if rmse < best_rmse:
                best_rmse = rmse
                best_name = algo_name
                best_estimator = model

        for row in evaluations:
            if row["target_variable"] == target and row["algorithm"] == best_name:
                row["is_best"] = True

        model_file = SAVED_MODELS_DIR / f"{target.lower()}_best_model.joblib"
        joblib.dump(best_estimator, model_file)
        best_models[target] = best_name

    metadata = {
        "cleaning_report": cleaning_report,
        "split_date": split_date.strftime("%Y-%m-%d"),
        "train_rows": len(train_df),
        "test_rows": len(test_df),
        "feature_cols": feature_cols,
        "cities": CITIES,
        "best_models": best_models,
        "evaluations": evaluations,
        "climatology": climatology,
    }

    with open(SAVED_MODELS_DIR / "model_metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print("Training complete. Split date:", metadata["split_date"])
    print("Best models:", best_models)


if __name__ == "__main__":
    train_and_evaluate()
