from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.database import db
from app.models.schemas import (
    CLO1Request,
    CLO2Request,
    CLO3Request,
    CLTRequest,
    CityParameters,
    PreferencesUpdate,
    ReportGenerateRequest,
    ScenarioCompareRequest,
    ScenarioCreateRequest,
    ScenarioRenameRequest,
    SignalCompareRequest,
)
from app.services import dataset_service, report_service
from app.simulations.engine import (
    compare_traffic_signal,
    run_full_simulation,
    summarize_simulation,
    to_py,
)
from app.statistics.clo1_descriptive import compute_clo1
from app.statistics.clo2_probability import compute_clo2
from app.statistics.clo3_inference import compute_clo3
from app.statistics.clt_simulator import run_clt_simulation

router = APIRouter()


@router.get("/health")
def health_check() -> Dict[str, Any]:
    db_ok = True
    datasets_count = 0
    try:
        datasets_count = len(db.list_datasets())
    except Exception:
        db_ok = False
    return {
        "status": "ok" if db_ok else "degraded",
        "version": "1.0.0",
        "db_ok": db_ok,
        "datasets_count": datasets_count,
    }


@router.post("/simulation/run")
def run_simulation(params: CityParameters) -> Dict[str, Any]:
    baseline_health = db.get_latest_baseline_health()
    result = run_full_simulation(params, baseline_health=baseline_health)
    db.save_simulation_run(
        run_id=result["run_id"],
        timestamp=result["timestamp"],
        parameters=result["parameters"],
        city_health_score=result["city_health"]["overall_score"],
        overall_risk_score=result["risk"]["overall_risk_score"],
        result=result,
    )
    return result


@router.post("/simulation/traffic/signal-compare")
def traffic_signal_compare(req: SignalCompareRequest) -> Dict[str, Any]:
    return compare_traffic_signal(req.parameters, req.alternative_signal_duration_sec)


@router.post("/lab/clo1")
def run_clo1_lab(req: CLO1Request) -> Dict[str, Any]:
    values = req.values
    if (values is None or len(values) == 0) and req.dataset_id and req.column:
        try:
            values = dataset_service.load_numeric_column(req.dataset_id, req.column)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not values:
        raise HTTPException(
            status_code=400,
            detail="Provide either a non-empty 'values' array or both 'dataset_id' and 'column'.",
        )
    try:
        result = to_py(
            compute_clo1(
                values=values,
                target_value=req.target_value,
                chebyshev_k=req.chebyshev_k,
            )
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    db.save_statistical_result("clo1", req.model_dump(), result)
    return result


@router.post("/lab/clo2")
def run_clo2_lab(req: CLO2Request) -> Dict[str, Any]:
    try:
        result = to_py(
            compute_clo2(
                mode=req.mode,
                params=req.params,
                monte_carlo_trials=req.monte_carlo_trials,
                seed=req.seed,
            )
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    db.save_statistical_result("clo2", req.model_dump(), result)
    return result


@router.post("/lab/clo3")
def run_clo3_lab(req: CLO3Request) -> Dict[str, Any]:
    values = req.values
    values2 = req.values2
    if (values is None or len(values) == 0) and req.dataset_id and req.column:
        try:
            values = dataset_service.load_numeric_column(req.dataset_id, req.column)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    if (values2 is None or len(values2) == 0) and req.dataset_id and req.column2:
        try:
            values2 = dataset_service.load_numeric_column(req.dataset_id, req.column2)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        result = to_py(
            compute_clo3(
                test_type=req.test_type,
                alpha=req.alpha,
                alternative=req.alternative,
                values=values,
                values2=values2,
                hypothesized_mean=req.hypothesized_mean,
                pop_std=req.pop_std,
                observed_counts=req.observed_counts,
                expected_counts=req.expected_counts,
            )
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    db.save_statistical_result("clo3", req.model_dump(), result)
    return result


@router.post("/lab/clt")
def run_clt_lab(req: CLTRequest) -> Dict[str, Any]:
    try:
        result = to_py(
            run_clt_simulation(
                distribution=req.distribution,
                param1=req.param1,
                param2=req.param2,
                sample_size=req.sample_size,
                num_samples=req.num_samples,
                seed=req.seed,
            )
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    db.save_statistical_result("clt", req.model_dump(), result)
    return result


@router.get("/scenarios")
def list_scenarios() -> List[Dict[str, Any]]:
    return db.list_scenarios()


@router.post("/scenarios")
def create_scenario(req: ScenarioCreateRequest) -> Dict[str, Any]:
    summary = summarize_simulation(req.parameters)
    return db.create_scenario(
        name=req.name,
        description=req.description,
        parameters=req.parameters.model_dump(),
        summary=summary,
    )


@router.put("/scenarios/{scenario_id}")
def rename_scenario(scenario_id: str, req: ScenarioRenameRequest) -> Dict[str, Any]:
    updated = db.update_scenario(scenario_id, name=req.name, description=req.description)
    if updated is None:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found.")
    return updated


@router.delete("/scenarios/{scenario_id}")
def delete_scenario(scenario_id: str) -> Dict[str, bool]:
    deleted = db.delete_scenario(scenario_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found.")
    return {"deleted": True}


@router.post("/scenarios/compare")
def compare_scenarios(req: ScenarioCompareRequest) -> Dict[str, Any]:
    scenarios: List[Dict[str, Any]] = []
    for sid in req.scenario_ids:
        sc = db.get_scenario(sid)
        if sc is None:
            raise HTTPException(status_code=404, detail=f"Scenario '{sid}' not found.")
        scenarios.append(sc)

    baseline_health = db.get_latest_baseline_health()
    metrics_comparison: List[Dict[str, Any]] = []
    for sc in scenarios:
        params = CityParameters(**sc["parameters"])
        sim = run_full_simulation(params, baseline_health=baseline_health)
        health = float(sim["city_health"]["overall_score"])
        risk_score = float(sim["risk"]["overall_risk_score"])
        base_ref = baseline_health if (baseline_health and baseline_health > 0) else health
        improvement_pct = ((health - base_ref) / max(1.0, base_ref)) * 100.0

        # Composite resource efficiency across renewable share, water margin, and pipe retention
        ren_eff = float(params.renewable_pct)
        water_margin = max(0.0, min(100.0, (sim["water"]["effective_supply_ml"] / max(1.0, sim["water"]["total_demand_ml"])) * 55.0))
        leak_eff = max(0.0, 100.0 - float(params.leakage_pct) * 2.0)
        resource_efficiency = round((0.35 * ren_eff + 0.40 * water_margin + 0.25 * leak_eff), 2)

        # Energy CI relative half-width as uncertainty margin %
        ci_half = (sim["energy"]["demand_ci_high"] - sim["energy"]["demand_ci_low"]) / 2.0
        uncertainty_margin_pct = round((ci_half / max(1.0, sim["energy"]["total_demand_mw"])) * 100.0, 2)

        metrics_comparison.append(
            {
                "id": sc["id"],
                "name": sc["name"],
                "city_health": round(health, 2),
                "risk_score": round(risk_score, 2),
                "congestion_prob": round(float(sim["traffic"]["congestion_probability"]) * 100.0, 2),
                "energy_shortage_prob": round(float(sim["energy"]["shortage_probability"]) * 100.0, 2),
                "water_shortage_prob": round(float(sim["water"]["shortage_probability"]) * 100.0, 2),
                "avg_aqi": round(float(sim["environment"]["avg_aqi"]), 2),
                "resource_efficiency": resource_efficiency,
                "improvement_vs_baseline_pct": round(improvement_pct, 2),
                "uncertainty_margin_pct": uncertainty_margin_pct,
            }
        )

    best_id = max(metrics_comparison, key=lambda m: m["city_health"])["id"]
    highest_risk_id = max(metrics_comparison, key=lambda m: m["risk_score"])["id"]

    return to_py(
        {
            "scenarios": scenarios,
            "best_performing_id": best_id,
            "highest_risk_id": highest_risk_id,
            "metrics_comparison": metrics_comparison,
        }
    )


@router.get("/datasets")
def list_datasets() -> List[Dict[str, Any]]:
    datasets = db.list_datasets()
    return [{k: v for k, v in ds.items() if k != "file_path"} for ds in datasets]


@router.post("/datasets/upload")
async def upload_dataset(
    name: str = Form(...),
    category: str = Form("custom"),
    description: str = Form(""),
    file: UploadFile = File(...),
) -> Dict[str, Any]:
    raw_bytes = await file.read()
    try:
        meta = dataset_service.upload_csv_dataset(
            name=name,
            category=category,
            description=description,
            filename=file.filename or "dataset.csv",
            raw_bytes=raw_bytes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {k: v for k, v in meta.items() if k != "file_path"}


@router.get("/datasets/{dataset_id}")
def get_dataset_preview(dataset_id: str) -> Dict[str, Any]:
    preview = dataset_service.get_dataset_preview(dataset_id)
    if preview is None:
        raise HTTPException(status_code=404, detail=f"Dataset '{dataset_id}' not found.")
    return preview


@router.delete("/datasets/{dataset_id}")
def delete_dataset(dataset_id: str) -> Dict[str, bool]:
    info = db.delete_dataset(dataset_id)
    if info is None:
        raise HTTPException(status_code=404, detail=f"Dataset '{dataset_id}' not found.")
    try:
        path = Path(info["file_path"])
        if path.exists():
            path.unlink()
    except OSError:
        pass
    return {"deleted": True}


@router.get("/datasets/{dataset_id}/export")
def export_dataset(dataset_id: str) -> FileResponse:
    resolved = dataset_service.export_dataset_path(dataset_id)
    if resolved is None:
        raise HTTPException(status_code=404, detail=f"Dataset '{dataset_id}' not found.")
    file_path, file_name = resolved
    return FileResponse(path=str(file_path), media_type="text/csv", filename=file_name)


@router.get("/reports")
def list_reports() -> List[Dict[str, Any]]:
    return db.list_reports()


@router.post("/reports/generate")
def generate_report(req: ReportGenerateRequest) -> Dict[str, Any]:
    dataset_meta = None
    if req.dataset_id:
        dataset_meta = db.get_dataset(req.dataset_id)
        if dataset_meta is None:
            raise HTTPException(status_code=404, detail=f"Dataset '{req.dataset_id}' not found.")

    baseline_health = db.get_latest_baseline_health()
    sim = run_full_simulation(req.parameters, baseline_health=baseline_health)
    return report_service.generate_pdf_report(req, sim, dataset_meta=dataset_meta)


@router.get("/reports/{report_id}/download")
def download_report(report_id: str) -> FileResponse:
    report = db.get_report(report_id)
    if report is None:
        raise HTTPException(status_code=404, detail=f"Report '{report_id}' not found.")
    file_path = Path(report["file_path"])
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Generated PDF file is missing on disk.")
    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        filename=report["file_name"],
    )


@router.get("/preferences")
def get_preferences() -> Dict[str, Any]:
    return db.get_preferences()


@router.put("/preferences")
def update_preferences(prefs: PreferencesUpdate) -> Dict[str, Any]:
    return db.update_preferences(prefs)
