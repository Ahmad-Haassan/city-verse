from __future__ import annotations

from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import CityParameters


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("CITYVERSE_DB_PATH", str(tmp_path / "test_cityverse.db"))
    monkeypatch.setenv("CITYVERSE_DATASETS_DIR", str(tmp_path / "datasets"))
    monkeypatch.setenv("CITYVERSE_REPORTS_DIR", str(tmp_path / "reports"))
    with TestClient(app) as tc:
        yield tc


def test_health_endpoint(client: TestClient) -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["db_ok"] is True
    assert body["datasets_count"] == 6


def test_simulation_run_and_emergency_event(client: TestClient) -> None:
    params = CityParameters().model_dump()
    res = client.post("/api/simulation/run", json=params)
    assert res.status_code == 200
    data = res.json()

    for section in [
        "traffic",
        "energy",
        "population",
        "environment",
        "water",
        "risk",
        "city_health",
        "decisions",
        "district_metrics",
    ]:
        assert section in data

    assert len(data["district_metrics"]) == 6
    assert len(data["traffic"]["proofs"]) == 5
    assert len(data["energy"]["proofs"]) == 5
    assert len(data["population"]["proofs"]) == 5
    assert len(data["environment"]["proofs"]) == 5
    assert len(data["water"]["proofs"]) == 5
    assert len(data["risk"]["proofs"]) == 5
    assert data["emergency_impact_summary"] is None

    # Test active emergency propagation
    params["emergency_event"] = "heatwave"
    params["emergency_severity"] = 0.8
    params["emergency_duration_hours"] = 24
    res_em = client.post("/api/simulation/run", json=params)
    assert res_em.status_code == 200
    em_data = res_em.json()
    assert em_data["emergency_impact_summary"] is not None
    assert "Heatwave" in em_data["emergency_impact_summary"]
    assert em_data["energy"]["total_demand_mw"] > data["energy"]["total_demand_mw"]


def test_traffic_signal_compare(client: TestClient) -> None:
    params = CityParameters(signal_duration_sec=110.0).model_dump()
    res = client.post(
        "/api/simulation/traffic/signal-compare",
        json={"parameters": params, "alternative_signal_duration_sec": 45.0},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["current"]["signal_duration_sec"] == 110.0
    assert body["alternative"]["signal_duration_sec"] == 45.0
    assert "deltas" in body
    assert "reasoning" in body
    assert len(body["proofs"]) == 5


def test_scenarios_crud_and_compare(client: TestClient) -> None:
    list_res = client.get("/api/scenarios")
    assert list_res.status_code == 200
    scenarios = list_res.json()
    assert any(s["id"] == "baseline-city" for s in scenarios)

    green_params = CityParameters(
        renewable_pct=65.0,
        green_space_pct=40.0,
        leakage_pct=5.0,
        vehicle_emissions_factor=0.65,
    ).model_dump()
    create_res = client.post(
        "/api/scenarios",
        json={
            "name": "Eco Transition",
            "description": "High renewables and green canopy expansion",
            "parameters": green_params,
        },
    )
    assert create_res.status_code == 200
    created = create_res.json()
    sid = created["id"]
    assert created["name"] == "Eco Transition"
    assert created["summary"]["city_health_score"] > 0

    rename_res = client.put(
        f"/api/scenarios/{sid}",
        json={"name": "Eco Transition v2", "description": "Updated description"},
    )
    assert rename_res.status_code == 200
    assert rename_res.json()["name"] == "Eco Transition v2"

    compare_res = client.post(
        "/api/scenarios/compare",
        json={"scenario_ids": ["baseline-city", sid]},
    )
    assert compare_res.status_code == 200
    cmp_body = compare_res.json()
    assert len(cmp_body["metrics_comparison"]) == 2
    assert cmp_body["best_performing_id"] in {"baseline-city", sid}

    del_res = client.delete(f"/api/scenarios/{sid}")
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True


def test_datasets_lifecycle(client: TestClient) -> None:
    res = client.get("/api/datasets")
    assert res.status_code == 200
    ds_list = res.json()
    assert len(ds_list) == 6

    first_id = ds_list[0]["id"]
    prev_res = client.get(f"/api/datasets/{first_id}")
    assert prev_res.status_code == 200
    preview = prev_res.json()
    assert len(preview["rows"]) <= 50
    assert len(preview["summary_stats"]) >= 1

    exp_res = client.get(f"/api/datasets/{first_id}/export")
    assert exp_res.status_code == 200
    assert "text/csv" in exp_res.headers["content-type"]

    csv_bytes = b"metric_a,metric_b\n10,20\n15,25\n20,30\n"
    up_res = client.post(
        "/api/datasets/upload",
        data={
            "name": "Custom Test Telemetry",
            "category": "custom",
            "description": "Test CSV upload",
        },
        files={"file": ("custom.csv", csv_bytes, "text/csv")},
    )
    assert up_res.status_code == 200
    up_id = up_res.json()["id"]

    del_res = client.delete(f"/api/datasets/{up_id}")
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True


def test_reports_generate_and_download(client: TestClient) -> None:
    params = CityParameters().model_dump()
    gen_res = client.post(
        "/api/reports/generate",
        json={
            "title": "CityVerse Baseline Audit",
            "dataset_id": "traffic_telemetry_synthetic",
            "research_objective": "Verify PDF report pipeline",
            "problem_statement": "Evaluate corridor saturation and grid risk",
            "parameters": params,
        },
    )
    assert gen_res.status_code == 200
    report = gen_res.json()
    rid = report["id"]
    assert report["file_name"].endswith(".pdf")

    list_res = client.get("/api/reports")
    assert list_res.status_code == 200
    assert any(r["id"] == rid for r in list_res.json())

    dl_res = client.get(f"/api/reports/{rid}/download")
    assert dl_res.status_code == 200
    assert dl_res.headers["content-type"] == "application/pdf"
    assert dl_res.content[:4] == b"%PDF"


def test_preferences_get_and_update(client: TestClient) -> None:
    get_res = client.get("/api/preferences")
    assert get_res.status_code == 200
    assert get_res.json()["theme"] == "light"

    put_res = client.put(
        "/api/preferences",
        json={
            "theme": "dark",
            "city_time": "night",
            "low_graphics": True,
            "reduced_motion": False,
            "health_weights": {
                "traffic": 0.25,
                "energy": 0.25,
                "water": 0.20,
                "environment": 0.15,
                "infrastructure": 0.15,
            },
        },
    )
    assert put_res.status_code == 200
    assert put_res.json()["theme"] == "dark"
    assert put_res.json()["low_graphics"] is True
