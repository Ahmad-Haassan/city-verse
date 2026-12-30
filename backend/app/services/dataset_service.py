from __future__ import annotations

import io
import os
import re
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from app.database import db


def get_datasets_dir() -> Path:
    env_dir = os.getenv("CITYVERSE_DATASETS_DIR")
    if env_dir:
        path = Path(env_dir)
    elif os.getenv("VERCEL"):
        path = Path("/tmp/cityverse/datasets")
    else:
        path = Path(__file__).resolve().parents[3] / "datasets"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _compute_missing_and_stats(df: pd.DataFrame) -> tuple[Dict[str, int], Dict[str, Dict[str, float]]]:
    missing = {str(col): int(df[col].isna().sum()) for col in df.columns}
    summary_stats: Dict[str, Dict[str, float]] = {}
    for col in df.columns:
        if pd.api.types.is_numeric_dtype(df[col]):
            series = df[col].dropna()
            if len(series) > 0:
                summary_stats[str(col)] = {
                    "mean": round(float(series.mean()), 4),
                    "std": round(float(series.std(ddof=1)) if len(series) > 1 else 0.0, 4),
                    "min": round(float(series.min()), 4),
                    "max": round(float(series.max()), 4),
                    "median": round(float(series.median()), 4),
                }
    return missing, summary_stats


def _generate_synthetic_frames(seed: int = 42) -> List[Dict[str, Any]]:
    rng = np.random.default_rng(seed)

    # 1. Traffic telemetry (240 hourly corridor observations)
    hours = np.tile(np.arange(24), 10)
    diurnal = 0.45 + 0.55 * (
        np.exp(-((hours - 8.5) / 2.2) ** 2) + 1.05 * np.exp(-((hours - 18.0) / 2.5) ** 2)
    )
    veh_flow = np.round(np.clip(1400 * diurnal + rng.normal(0, 140, len(hours)), 300, 4200), 1)
    avg_speed = np.round(np.clip(62.0 - 0.011 * veh_flow + rng.normal(0, 3.2, len(hours)), 14.0, 75.0), 2)
    density = np.round(np.clip(veh_flow / (avg_speed * 42.0), 0.12, 1.35), 3)
    signal_sec = rng.choice([35, 45, 55, 65], size=len(hours), p=[0.2, 0.45, 0.25, 0.1])
    incidents = rng.binomial(1, np.clip(0.03 + 0.08 * density, 0.02, 0.35))
    df_traffic = pd.DataFrame(
        {
            "hour": hours,
            "vehicle_flow_vph": veh_flow,
            "avg_speed_kmh": avg_speed,
            "traffic_density": density,
            "signal_duration_sec": signal_sec,
            "incident_flag": incidents,
        }
    )

    # 2. Electricity grid (180 daily load records)
    temp_c = np.round(np.clip(24.0 + 7.5 * np.sin(np.linspace(0, 4 * np.pi, 180)) + rng.normal(0, 2.5, 180), 6.0, 44.0), 1)
    res_mw = np.round(240 + 4.8 * np.maximum(0, temp_c - 21.0) + rng.normal(0, 14.0, 180), 2)
    com_mw = np.round(145 + 2.9 * np.maximum(0, temp_c - 21.0) + rng.normal(0, 9.0, 180), 2)
    ind_mw = np.round(210 + rng.normal(0, 12.0, 180), 2)
    total_mw = np.round(res_mw + com_mw + ind_mw, 2)
    ren_mw = np.round(np.clip(235 + rng.normal(0, 28.0, 180), 120.0, 340.0), 2)
    df_energy = pd.DataFrame(
        {
            "day_index": np.arange(1, 181),
            "temperature_c": temp_c,
            "residential_mw": res_mw,
            "commercial_mw": com_mw,
            "industrial_mw": ind_mw,
            "total_demand_mw": total_mw,
            "renewable_gen_mw": ren_mw,
        }
    )

    # 3. Population census (120 district-year records across 6 districts x 20 years)
    districts = ["Downtown", "Residential", "Industrial", "Commercial", "Healthcare", "Green Zone"]
    shares = [0.16, 0.36, 0.09, 0.18, 0.11, 0.10]
    pop_rows = []
    for yr in range(2007, 2027):
        t = yr - 2007
        city_pop = 530000 * (1.0155 ** t) + rng.normal(0, 2200)
        for d_name, sh in zip(districts, shares):
            d_pop = int(round(city_pop * sh * (1.0 + rng.normal(0, 0.015))))
            pop_rows.append(
                {
                    "year": yr,
                    "district": d_name,
                    "population": d_pop,
                    "birth_rate_per_1000": round(float(14.8 + rng.normal(0, 0.6)), 2),
                    "death_rate_per_1000": round(float(7.3 + rng.normal(0, 0.4)), 2),
                    "migration_rate_per_1000": round(float(8.2 + rng.normal(0, 1.1)), 2),
                    "housing_units": int(round(d_pop / 2.78)),
                }
            )
    df_pop = pd.DataFrame(pop_rows)

    # 4. Air quality (200 monitoring station readings)
    green_pct = np.round(rng.uniform(8.0, 52.0, 200), 1)
    wind_kmh = np.round(np.clip(rng.normal(14.5, 4.2, 200), 2.5, 32.0), 1)
    veh_index = np.round(rng.uniform(0.55, 1.65, 200), 2)
    pm25 = np.round(np.clip(28.0 + 26.0 * veh_index - 0.55 * green_pct - 0.85 * wind_kmh + rng.normal(0, 5.2, 200), 6.0, 140.0), 2)
    aqi = np.round(np.clip(pm25 * 2.15 + rng.normal(0, 6.0, 200), 14.0, 260.0), 1)
    df_aqi = pd.DataFrame(
        {
            "sample_id": np.arange(1, 201),
            "green_space_pct": green_pct,
            "wind_speed_kmh": wind_kmh,
            "vehicle_emission_index": veh_index,
            "pm25_ug_m3": pm25,
            "aqi": aqi,
        }
    )

    # 5. Water consumption (180 daily municipal telemetry records)
    day_idx = np.arange(1, 181)
    seasonal = np.round(1.0 + 0.14 * np.sin(np.linspace(0, 2 * np.pi, 180)), 3)
    per_capita_l = np.round(np.clip(162.0 * seasonal + rng.normal(0, 7.5, 180), 120.0, 225.0), 1)
    leak_pct = np.round(np.clip(11.2 + rng.normal(0, 1.8, 180), 5.0, 22.0), 2)
    demand_ml = np.round((650000 * per_capita_l / 1_000_000.0) * (1.0 + leak_pct / 100.0) + 9.0, 2)
    supply_ml = np.round(np.clip(146.0 - 8.0 * np.sin(np.linspace(0, 2 * np.pi, 180)) + rng.normal(0, 4.5, 180), 105.0, 175.0), 2)
    reservoir_pct = np.round(np.clip(78.0 + np.cumsum(supply_ml - demand_ml) * 0.04, 22.0, 99.0), 1)
    df_water = pd.DataFrame(
        {
            "day": day_idx,
            "seasonal_factor": seasonal,
            "per_capita_liters": per_capita_l,
            "leakage_pct": leak_pct,
            "total_demand_ml": demand_ml,
            "effective_supply_ml": supply_ml,
            "reservoir_level_pct": reservoir_pct,
        }
    )

    # 6. Infrastructure capacity (60 district-quarter resilience audits)
    infra_rows = []
    for q in range(1, 11):
        for d_name in districts:
            util = round(float(np.clip(rng.normal(71.0, 11.5), 32.0, 98.0)), 1)
            resilience = round(float(np.clip(92.0 - 0.45 * util + rng.normal(0, 4.0), 35.0, 99.0)), 1)
            maint_cost = round(float(np.clip(4.2 + 0.09 * util + rng.normal(0, 0.8), 1.5, 18.0)), 2)
            infra_rows.append(
                {
                    "quarter": q,
                    "district": d_name,
                    "capacity_utilization_pct": util,
                    "resilience_index": resilience,
                    "maintenance_cost_m_usd": maint_cost,
                    "outage_hours": round(float(np.clip(rng.exponential(1.8), 0.1, 18.0)), 2),
                }
            )
    df_infra = pd.DataFrame(infra_rows)

    return [
        {
            "id": "traffic_telemetry_synthetic",
            "file_name": "traffic_telemetry_synthetic.csv",
            "name": "Traffic Telemetry (Synthetic)",
            "category": "traffic",
            "description": "240 synthetic hourly arterial corridor telemetry samples (flow, speed, density, signal cycle, incidents).",
            "df": df_traffic,
        },
        {
            "id": "electricity_grid_synthetic",
            "file_name": "electricity_grid_synthetic.csv",
            "name": "Electricity Grid Load (Synthetic)",
            "category": "energy",
            "description": "180 synthetic daily electricity demand & renewable generation profiles correlated with ambient temperature.",
            "df": df_energy,
        },
        {
            "id": "population_census_synthetic",
            "file_name": "population_census_synthetic.csv",
            "name": "Population & Housing Census (Synthetic)",
            "category": "population",
            "description": "20-year synthetic demographic and housing panel across all 6 urban districts.",
            "df": df_pop,
        },
        {
            "id": "air_quality_synthetic",
            "file_name": "air_quality_synthetic.csv",
            "name": "Air Quality & Canopy Dispersion (Synthetic)",
            "category": "environment",
            "description": "200 synthetic monitoring station observations linking green-space %, wind speed, PM2.5, and AQI.",
            "df": df_aqi,
        },
        {
            "id": "water_consumption_synthetic",
            "file_name": "water_consumption_synthetic.csv",
            "name": "Municipal Water & Reservoir (Synthetic)",
            "category": "water",
            "description": "180 synthetic daily municipal water demand, pipe leakage, supply, and reservoir storage percentages.",
            "df": df_water,
        },
        {
            "id": "infrastructure_capacity_synthetic",
            "file_name": "infrastructure_capacity_synthetic.csv",
            "name": "Infrastructure Resilience Audit (Synthetic)",
            "category": "infrastructure",
            "description": "60 quarterly synthetic district capacity utilization, resilience score, and outage duration records.",
            "df": df_infra,
        },
    ]


def seed_synthetic_datasets(seed: int = 42) -> List[Dict[str, Any]]:
    datasets_dir = get_datasets_dir()
    seeded: List[Dict[str, Any]] = []
    for spec in _generate_synthetic_frames(seed=seed):
        df: pd.DataFrame = spec["df"]
        file_path = datasets_dir / spec["file_name"]
        df.to_csv(file_path, index=False)
        missing, _ = _compute_missing_and_stats(df)
        meta = db.upsert_dataset(
            dataset_id=spec["id"],
            name=spec["name"],
            category=spec["category"],
            description=spec["description"],
            file_path=str(file_path),
            is_synthetic=True,
            seed=seed,
            row_count=len(df),
            columns=[str(c) for c in df.columns],
            missing_values=missing,
        )
        seeded.append(meta)
    return seeded


def upload_csv_dataset(
    name: str,
    category: str,
    description: str,
    filename: str,
    raw_bytes: bytes,
) -> Dict[str, Any]:
    if not raw_bytes:
        raise ValueError("Uploaded CSV file is empty.")
    try:
        df = pd.read_csv(io.BytesIO(raw_bytes))
    except Exception as exc:
        raise ValueError(f"Invalid CSV format: {exc}") from exc

    if df.empty or len(df) < 2 or len(df.columns) < 1:
        raise ValueError("CSV must contain at least 2 rows and 1 column.")

    numeric_cols = [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c])]
    if not numeric_cols:
        raise ValueError("CSV must include at least one numeric column for statistical analysis.")

    safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "_", Path(filename).stem).strip("_") or "uploaded"
    dataset_id = f"ds-{safe_stem[:24]}-{uuid.uuid4().hex[:6]}"
    target_path = get_datasets_dir() / f"{dataset_id}.csv"
    df.to_csv(target_path, index=False)

    missing, _ = _compute_missing_and_stats(df)
    return db.upsert_dataset(
        dataset_id=dataset_id,
        name=name.strip() or safe_stem,
        category=category.strip() or "custom",
        description=description.strip() or "User-uploaded CSV dataset.",
        file_path=str(target_path),
        is_synthetic=False,
        seed=None,
        row_count=len(df),
        columns=[str(c) for c in df.columns],
        missing_values=missing,
    )


def get_dataset_preview(dataset_id: str, limit: int = 50) -> Optional[Dict[str, Any]]:
    meta = db.get_dataset(dataset_id)
    if meta is None:
        return None
    file_path = Path(meta["file_path"])
    if not file_path.exists():
        return None

    df = pd.read_csv(file_path)
    missing, summary_stats = _compute_missing_and_stats(df)

    head_df = df.head(limit)
    rows: List[Dict[str, Any]] = []
    for _, row in head_df.iterrows():
        clean_row: Dict[str, Any] = {}
        for col in df.columns:
            val = row[col]
            if pd.isna(val):
                clean_row[str(col)] = None
            elif isinstance(val, (np.integer,)):
                clean_row[str(col)] = int(val)
            elif isinstance(val, (np.floating,)):
                clean_row[str(col)] = round(float(val), 4)
            elif isinstance(val, float):
                clean_row[str(col)] = round(val, 4)
            else:
                clean_row[str(col)] = str(val)
        rows.append(clean_row)

    return {
        "id": meta["id"],
        "name": meta["name"],
        "category": meta["category"],
        "description": meta["description"],
        "is_synthetic": meta["is_synthetic"],
        "seed": meta["seed"],
        "row_count": len(df),
        "columns": [str(c) for c in df.columns],
        "missing_values": missing,
        "created_at": meta["created_at"],
        "rows": rows,
        "summary_stats": summary_stats,
    }


def load_numeric_column(dataset_id: str, column: str) -> List[float]:
    meta = db.get_dataset(dataset_id)
    if meta is None:
        raise ValueError(f"Dataset '{dataset_id}' not found.")
    file_path = Path(meta["file_path"])
    if not file_path.exists():
        raise ValueError(f"Dataset file missing for '{dataset_id}'.")

    df = pd.read_csv(file_path)
    if column not in df.columns:
        raise ValueError(f"Column '{column}' not found in dataset '{meta['name']}'.")

    series = pd.to_numeric(df[column], errors="coerce").dropna()
    if len(series) < 2:
        raise ValueError(f"Column '{column}' does not contain enough numeric observations (need >= 2).")
    return [float(v) for v in series.tolist()]


def export_dataset_path(dataset_id: str) -> Optional[tuple[Path, str]]:
    meta = db.get_dataset(dataset_id)
    if meta is None:
        return None
    file_path = Path(meta["file_path"])
    if not file_path.exists():
        return None
    return file_path, file_path.name
