from __future__ import annotations

import json
import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, Iterator, List, Optional

from app.models.schemas import CityParameters, HealthWeights, PreferencesUpdate


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_db_path() -> Path:
    env_path = os.getenv("CITYVERSE_DB_PATH")
    if env_path:
        return Path(env_path)
    if os.getenv("VERCEL"):
        return Path("/tmp/cityverse/cityverse.db")
    return Path(__file__).resolve().parents[2] / "cityverse.db"


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_connection() as conn:
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS datasets (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                description TEXT NOT NULL,
                file_path TEXT NOT NULL,
                is_synthetic INTEGER NOT NULL DEFAULT 1,
                seed INTEGER,
                row_count INTEGER NOT NULL,
                columns_json TEXT NOT NULL,
                missing_values_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS simulation_runs (
                id TEXT PRIMARY KEY,
                timestamp TEXT NOT NULL,
                parameters_json TEXT NOT NULL,
                city_health_score REAL NOT NULL,
                overall_risk_score REAL NOT NULL,
                result_json TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS saved_scenarios (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL,
                created_at TEXT NOT NULL,
                parameters_json TEXT NOT NULL,
                summary_json TEXT
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS statistical_results (
                id TEXT PRIMARY KEY,
                lab_type TEXT NOT NULL,
                created_at TEXT NOT NULL,
                request_json TEXT NOT NULL,
                result_json TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS generated_reports (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                dataset_name TEXT NOT NULL,
                city_health_score REAL NOT NULL,
                overall_risk_score REAL NOT NULL,
                file_name TEXT NOT NULL,
                file_path TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS user_preferences (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                theme TEXT NOT NULL,
                city_time TEXT NOT NULL,
                low_graphics INTEGER NOT NULL,
                reduced_motion INTEGER NOT NULL,
                health_weights_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )

        # Ensure default preferences row exists
        row = cur.execute("SELECT id FROM user_preferences WHERE id = 1").fetchone()
        if row is None:
            default_weights = HealthWeights().model_dump()
            cur.execute(
                """
                INSERT INTO user_preferences (
                    id, theme, city_time, low_graphics, reduced_motion, health_weights_json, updated_at
                ) VALUES (1, ?, ?, ?, ?, ?, ?)
                """,
                ("light", "day", 0, 0, json.dumps(default_weights), _utc_now()),
            )


def seed_baseline_scenario(summary_fn: Callable[[CityParameters], Dict[str, Any]]) -> None:
    with get_connection() as conn:
        count = conn.execute("SELECT COUNT(*) FROM saved_scenarios").fetchone()[0]
        if count > 0:
            return
        baseline_params = CityParameters()
        summary = summary_fn(baseline_params)
        conn.execute(
            """
            INSERT INTO saved_scenarios (
                id, name, description, created_at, parameters_json, summary_json
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                "baseline-city",
                "Baseline City",
                "Default reference urban configuration with balanced traffic, grid capacity, water reserves, and environmental dispersion.",
                _utc_now(),
                json.dumps(baseline_params.model_dump()),
                json.dumps(summary),
            ),
        )


def _row_to_scenario(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"],
        "created_at": row["created_at"],
        "parameters": json.loads(row["parameters_json"]),
        "summary": json.loads(row["summary_json"]) if row["summary_json"] else None,
    }


def list_scenarios() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM saved_scenarios ORDER BY CASE WHEN id = 'baseline-city' THEN 0 ELSE 1 END, created_at DESC"
        ).fetchall()
        return [_row_to_scenario(r) for r in rows]


def get_scenario(scenario_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM saved_scenarios WHERE id = ?", (scenario_id,)).fetchone()
        return _row_to_scenario(row) if row else None


def create_scenario(
    name: str,
    description: str,
    parameters: Dict[str, Any],
    summary: Dict[str, Any],
) -> Dict[str, Any]:
    scenario_id = f"scn-{uuid.uuid4().hex[:10]}"
    created_at = _utc_now()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO saved_scenarios (id, name, description, created_at, parameters_json, summary_json)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                scenario_id,
                name.strip(),
                description.strip(),
                created_at,
                json.dumps(parameters),
                json.dumps(summary),
            ),
        )
    return {
        "id": scenario_id,
        "name": name.strip(),
        "description": description.strip(),
        "created_at": created_at,
        "parameters": parameters,
        "summary": summary,
    }


def update_scenario(
    scenario_id: str,
    name: str,
    description: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM saved_scenarios WHERE id = ?", (scenario_id,)).fetchone()
        if existing is None:
            return None
        new_desc = existing["description"] if description is None else description.strip()
        conn.execute(
            "UPDATE saved_scenarios SET name = ?, description = ? WHERE id = ?",
            (name.strip(), new_desc, scenario_id),
        )
        updated = conn.execute("SELECT * FROM saved_scenarios WHERE id = ?", (scenario_id,)).fetchone()
        return _row_to_scenario(updated) if updated else None


def delete_scenario(scenario_id: str) -> bool:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM saved_scenarios WHERE id = ?", (scenario_id,))
        return cur.rowcount > 0


def _row_to_dataset(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "category": row["category"],
        "description": row["description"],
        "file_path": row["file_path"],
        "is_synthetic": bool(row["is_synthetic"]),
        "seed": row["seed"],
        "row_count": int(row["row_count"]),
        "columns": json.loads(row["columns_json"]),
        "missing_values": json.loads(row["missing_values_json"]),
        "created_at": row["created_at"],
    }


def upsert_dataset(
    dataset_id: str,
    name: str,
    category: str,
    description: str,
    file_path: str,
    is_synthetic: bool,
    seed: Optional[int],
    row_count: int,
    columns: List[str],
    missing_values: Dict[str, int],
) -> Dict[str, Any]:
    created_at = _utc_now()
    with get_connection() as conn:
        existing = conn.execute("SELECT created_at FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
        if existing is not None:
            created_at = existing["created_at"]
        conn.execute(
            """
            INSERT INTO datasets (
                id, name, category, description, file_path, is_synthetic, seed,
                row_count, columns_json, missing_values_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                category = excluded.category,
                description = excluded.description,
                file_path = excluded.file_path,
                is_synthetic = excluded.is_synthetic,
                seed = excluded.seed,
                row_count = excluded.row_count,
                columns_json = excluded.columns_json,
                missing_values_json = excluded.missing_values_json
            """,
            (
                dataset_id,
                name,
                category,
                description,
                file_path,
                1 if is_synthetic else 0,
                seed,
                int(row_count),
                json.dumps(columns),
                json.dumps(missing_values),
                created_at,
            ),
        )
        row = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
        assert row is not None
        return _row_to_dataset(row)


def list_datasets() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM datasets ORDER BY is_synthetic DESC, created_at DESC"
        ).fetchall()
        return [_row_to_dataset(r) for r in rows]


def get_dataset(dataset_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
        return _row_to_dataset(row) if row else None


def delete_dataset(dataset_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM datasets WHERE id = ?", (dataset_id,)).fetchone()
        if row is None:
            return None
        info = _row_to_dataset(row)
        conn.execute("DELETE FROM datasets WHERE id = ?", (dataset_id,))
        return info


def save_simulation_run(
    run_id: str,
    timestamp: str,
    parameters: Dict[str, Any],
    city_health_score: float,
    overall_risk_score: float,
    result: Dict[str, Any],
) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO simulation_runs (
                id, timestamp, parameters_json, city_health_score, overall_risk_score, result_json
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                run_id,
                timestamp,
                json.dumps(parameters),
                float(city_health_score),
                float(overall_risk_score),
                json.dumps(result),
            ),
        )


def get_latest_baseline_health() -> Optional[float]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT summary_json FROM saved_scenarios WHERE id = 'baseline-city'"
        ).fetchone()
        if row and row["summary_json"]:
            summary = json.loads(row["summary_json"])
            if "city_health_score" in summary:
                return float(summary["city_health_score"])
        run_row = conn.execute(
            "SELECT city_health_score FROM simulation_runs ORDER BY timestamp ASC LIMIT 1"
        ).fetchone()
        if run_row:
            return float(run_row["city_health_score"])
        return None


def save_statistical_result(
    lab_type: str,
    request_payload: Dict[str, Any],
    result_payload: Dict[str, Any],
) -> str:
    res_id = f"stat-{uuid.uuid4().hex[:10]}"
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO statistical_results (id, lab_type, created_at, request_json, result_json)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                res_id,
                lab_type,
                _utc_now(),
                json.dumps(request_payload),
                json.dumps(result_payload),
            ),
        )
    return res_id


def save_report(
    report_id: str,
    title: str,
    created_at: str,
    dataset_name: str,
    city_health_score: float,
    overall_risk_score: float,
    file_name: str,
    file_path: str,
) -> Dict[str, Any]:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO generated_reports (
                id, title, created_at, dataset_name, city_health_score, overall_risk_score, file_name, file_path
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                report_id,
                title,
                created_at,
                dataset_name,
                float(city_health_score),
                float(overall_risk_score),
                file_name,
                file_path,
            ),
        )
    return {
        "id": report_id,
        "title": title,
        "created_at": created_at,
        "dataset_name": dataset_name,
        "city_health_score": float(city_health_score),
        "overall_risk_score": float(overall_risk_score),
        "file_name": file_name,
    }


def list_reports() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM generated_reports ORDER BY created_at DESC"
        ).fetchall()
        return [
            {
                "id": r["id"],
                "title": r["title"],
                "created_at": r["created_at"],
                "dataset_name": r["dataset_name"],
                "city_health_score": float(r["city_health_score"]),
                "overall_risk_score": float(r["overall_risk_score"]),
                "file_name": r["file_name"],
            }
            for r in rows
        ]


def get_report(report_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM generated_reports WHERE id = ?", (report_id,)
        ).fetchone()
        if row is None:
            return None
        return {
            "id": row["id"],
            "title": row["title"],
            "created_at": row["created_at"],
            "dataset_name": row["dataset_name"],
            "city_health_score": float(row["city_health_score"]),
            "overall_risk_score": float(row["overall_risk_score"]),
            "file_name": row["file_name"],
            "file_path": row["file_path"],
        }


def get_preferences() -> Dict[str, Any]:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM user_preferences WHERE id = 1").fetchone()
        if row is None:
            return PreferencesUpdate().model_dump()
        return {
            "theme": row["theme"],
            "city_time": row["city_time"],
            "low_graphics": bool(row["low_graphics"]),
            "reduced_motion": bool(row["reduced_motion"]),
            "health_weights": json.loads(row["health_weights_json"]),
        }


def update_preferences(prefs: PreferencesUpdate) -> Dict[str, Any]:
    weights_dict = prefs.health_weights.model_dump()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO user_preferences (
                id, theme, city_time, low_graphics, reduced_motion, health_weights_json, updated_at
            ) VALUES (1, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                theme = excluded.theme,
                city_time = excluded.city_time,
                low_graphics = excluded.low_graphics,
                reduced_motion = excluded.reduced_motion,
                health_weights_json = excluded.health_weights_json,
                updated_at = excluded.updated_at
            """,
            (
                prefs.theme,
                prefs.city_time,
                1 if prefs.low_graphics else 0,
                1 if prefs.reduced_motion else 0,
                json.dumps(weights_dict),
                _utc_now(),
            ),
        )
    return {
        "theme": prefs.theme,
        "city_time": prefs.city_time,
        "low_graphics": bool(prefs.low_graphics),
        "reduced_motion": bool(prefs.reduced_motion),
        "health_weights": weights_dict,
    }
