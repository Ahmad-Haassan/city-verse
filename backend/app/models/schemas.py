from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


DistrictId = Literal[
    "downtown",
    "residential",
    "industrial",
    "commercial",
    "healthcare",
    "green_zone",
]

EmergencyEventType = Literal[
    "none",
    "heavy_rainfall",
    "heatwave",
    "electricity_shortage",
    "water_shortage",
    "traffic_disruption",
    "population_influx",
    "high_pollution",
]


class HealthWeights(BaseModel):
    traffic: float = Field(0.22, ge=0.0, le=1.0)
    energy: float = Field(0.22, ge=0.0, le=1.0)
    water: float = Field(0.20, ge=0.0, le=1.0)
    environment: float = Field(0.18, ge=0.0, le=1.0)
    infrastructure: float = Field(0.18, ge=0.0, le=1.0)


class CityParameters(BaseModel):
    # Traffic
    vehicle_count: int = Field(42000, ge=1000, le=200000)
    avg_vehicle_speed: float = Field(44.0, ge=5.0, le=120.0)
    road_capacity: int = Field(55000, ge=5000, le=250000)
    traffic_density: float = Field(0.68, ge=0.05, le=1.5)
    signal_duration_sec: float = Field(45.0, ge=10.0, le=150.0)
    time_of_day_hour: int = Field(18, ge=0, le=23)
    incident_probability: float = Field(0.08, ge=0.0, le=1.0)

    # Energy
    population: int = Field(650000, ge=10000, le=5000000)
    residential_buildings: int = Field(4200, ge=100, le=50000)
    commercial_buildings: int = Field(850, ge=20, le=10000)
    industrial_demand_mw: float = Field(210.0, ge=10.0, le=2000.0)
    temperature_c: float = Field(27.0, ge=-15.0, le=55.0)
    renewable_pct: float = Field(32.0, ge=0.0, le=100.0)
    power_capacity_mw: float = Field(820.0, ge=50.0, le=5000.0)

    # Population
    birth_rate_per_1000: float = Field(14.5, ge=1.0, le=50.0)
    death_rate_per_1000: float = Field(7.2, ge=1.0, le=40.0)
    migration_rate_per_1000: float = Field(8.5, ge=-30.0, le=60.0)
    forecast_years: int = Field(10, ge=1, le=30)
    housing_capacity: int = Field(230000, ge=5000, le=2000000)

    # Environment
    vehicle_emissions_factor: float = Field(1.0, ge=0.1, le=3.0)
    industrial_emissions_factor: float = Field(1.0, ge=0.1, le=3.0)
    green_space_pct: float = Field(24.0, ge=1.0, le=65.0)
    wind_speed_kmh: float = Field(14.0, ge=1.0, le=80.0)

    # Water
    daily_water_per_capita_l: float = Field(165.0, ge=40.0, le=500.0)
    reservoir_capacity_ml: float = Field(4500.0, ge=200.0, le=50000.0)
    water_supply_ml_day: float = Field(145.0, ge=10.0, le=1000.0)
    leakage_pct: float = Field(11.0, ge=0.0, le=50.0)
    seasonal_demand_factor: float = Field(1.08, ge=0.6, le=1.8)

    # Emergency
    emergency_event: EmergencyEventType = "none"
    emergency_severity: float = Field(0.5, ge=0.0, le=1.0)
    emergency_duration_hours: int = Field(12, ge=1, le=168)

    # Health weights
    health_weights: HealthWeights = Field(default_factory=HealthWeights)


class MathProof(BaseModel):
    title: str
    formula: str
    inputs: Dict[str, Any]
    substitution: str
    result: str
    interpretation: str


class SignalCompareRequest(BaseModel):
    parameters: CityParameters
    alternative_signal_duration_sec: float = Field(..., ge=10.0, le=150.0)


class CLO1Request(BaseModel):
    values: Optional[List[float]] = None
    dataset_id: Optional[str] = None
    column: Optional[str] = None
    target_value: Optional[float] = None
    chebyshev_k: float = Field(2.0, gt=1.0, le=10.0)


class CLO2Request(BaseModel):
    mode: Literal[
        "basic",
        "conditional",
        "bayes",
        "total_prob",
        "perm_comb",
        "binomial",
        "uniform",
        "normal",
        "normal_approx_binomial",
    ]
    params: Dict[str, float] = Field(default_factory=dict)
    monte_carlo_trials: int = Field(5000, ge=100, le=50000)
    seed: int = 42


class CLO3Request(BaseModel):
    test_type: Literal[
        "z_test",
        "t_test",
        "chi_square",
        "f_test",
        "correlation_regression",
        "confidence_interval",
    ]
    alpha: float = Field(0.05, gt=0.0001, lt=0.5)
    alternative: Literal["two-sided", "less", "greater"] = "two-sided"
    values: Optional[List[float]] = None
    values2: Optional[List[float]] = None
    dataset_id: Optional[str] = None
    column: Optional[str] = None
    column2: Optional[str] = None
    hypothesized_mean: float = 0.0
    pop_std: Optional[float] = Field(None, gt=0.0)
    observed_counts: Optional[List[float]] = None
    expected_counts: Optional[List[float]] = None


class CLTRequest(BaseModel):
    distribution: Literal["uniform", "exponential", "bimodal", "skewed_right", "normal"] = "exponential"
    param1: float = 1.0
    param2: float = 10.0
    sample_size: int = Field(30, ge=2, le=500)
    num_samples: int = Field(400, ge=10, le=5000)
    seed: int = 42


class ScenarioCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = ""
    parameters: CityParameters


class ScenarioRenameRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: Optional[str] = None


class ScenarioCompareRequest(BaseModel):
    scenario_ids: List[str] = Field(..., min_length=1, max_length=6)


class ReportGenerateRequest(BaseModel):
    title: str = "CityVerse Statistical Urban Analysis Report"
    dataset_id: Optional[str] = None
    research_objective: str = "Evaluate urban system performance, probabilistic risk, and planning interventions."
    problem_statement: str = "Rapid urban growth increases simultaneous demand across mobility, grid capacity, water supply, and air quality."
    parameters: CityParameters
    selected_clo_summary: Optional[Dict[str, Any]] = None


class PreferencesUpdate(BaseModel):
    theme: Literal["dark", "light"] = "light"
    city_time: Literal["night", "day"] = "day"
    low_graphics: bool = False
    reduced_motion: bool = False
    health_weights: HealthWeights = Field(default_factory=HealthWeights)
