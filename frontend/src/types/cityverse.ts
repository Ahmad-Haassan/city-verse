export type DistrictId =
  | 'downtown'
  | 'residential'
  | 'industrial'
  | 'commercial'
  | 'healthcare'
  | 'green_zone';

export type NavSection =
  | 'clo1_twin'
  | 'clo2_twin'
  | 'clo3_twin'
  | 'command_center'
  | 'traffic'
  | 'energy'
  | 'population'
  | 'environment'
  | 'water'
  | 'risk'
  | 'lab'
  | 'emergency'
  | 'datasets'
  | 'reports'
  | 'settings';

export interface MathProof {
  title: string;
  formula: string;
  inputs: Record<string, string | number>;
  substitution: string;
  result: string;
  interpretation: string;
}

export type EmergencyEventType =
  | 'none'
  | 'heavy_rainfall'
  | 'heatwave'
  | 'electricity_shortage'
  | 'water_shortage'
  | 'traffic_disruption'
  | 'population_influx'
  | 'high_pollution';

export interface HealthWeights {
  traffic: number;
  energy: number;
  water: number;
  environment: number;
  infrastructure: number;
}

export interface CityParameters {
  // Traffic
  vehicle_count: number;
  avg_vehicle_speed: number;
  road_capacity: number;
  traffic_density: number; // 0..1.5
  signal_duration_sec: number;
  time_of_day_hour: number; // 0..23
  incident_probability: number; // 0..1

  // Energy
  population: number;
  residential_buildings: number;
  commercial_buildings: number;
  industrial_demand_mw: number;
  temperature_c: number;
  renewable_pct: number; // 0..100
  power_capacity_mw: number;

  // Population
  birth_rate_per_1000: number;
  death_rate_per_1000: number;
  migration_rate_per_1000: number;
  forecast_years: number; // 1..20
  housing_capacity: number;

  // Environment
  vehicle_emissions_factor: number;
  industrial_emissions_factor: number;
  green_space_pct: number; // 0..60
  wind_speed_kmh: number;

  // Water
  daily_water_per_capita_l: number;
  reservoir_capacity_ml: number;
  water_supply_ml_day: number;
  leakage_pct: number; // 0..45
  seasonal_demand_factor: number; // 0.7..1.5

  // Emergency
  emergency_event: EmergencyEventType;
  emergency_severity: number; // 0..1
  emergency_duration_hours: number;

  // Health weights
  health_weights: HealthWeights;
}

export interface DistrictMetric {
  id: DistrictId;
  name: string;
  traffic_congestion: number;
  energy_demand_mw: number;
  aqi: number;
  water_demand_ml: number;
  population_share: number;
  risk_score: number;
  status: 'optimal' | 'elevated' | 'critical';
}

export interface TrafficSimulationResult {
  estimated_travel_time_min: number;
  congestion_probability: number;
  traffic_flow_rate_vph: number;
  road_utilization_pct: number;
  predicted_traffic_demand: number;
  delay_probability: number;
  speed_mean: number;
  speed_median: number;
  speed_mode: number;
  speed_variance: number;
  speed_std: number;
  regression_slope: number;
  regression_intercept: number;
  correlation_r: number;
  hourly_profile: { hour: string; flow: number; congestion: number; predicted: number }[];
  proofs: MathProof[];
}

export interface EnergySimulationResult {
  total_demand_mw: number;
  peak_demand_mw: number;
  avg_household_kwh_day: number;
  shortage_probability: number;
  predicted_shortage_mw: number;
  renewable_contribution_mw: number;
  demand_ci_low: number;
  demand_ci_high: number;
  demand_std_mw: number;
  hourly_curve: { hour: string; demand: number; capacity: number; renewable: number }[];
  proofs: MathProof[];
}

export interface PopulationSimulationResult {
  projected_population: number;
  growth_rate_pct: number;
  housing_demand_units: number;
  housing_deficit: number;
  population_density_per_km2: number;
  future_energy_mw: number;
  future_water_ml: number;
  timeline: { year: number; population: number; ci_low: number; ci_high: number; housing_need: number }[];
  assumptions: string[];
  proofs: MathProof[];
}

export interface EnvironmentSimulationResult {
  avg_aqi: number;
  aqi_std: number;
  exceed_threshold_prob: number;
  green_space_reduction_aqi: number;
  aqi_category: string;
  distribution_curve: { x: number; pdf: number; threshold: boolean }[];
  district_aqi: { district: string; aqi: number; safe_limit: number }[];
  correlation_green_aqi: number;
  proofs: MathProof[];
}

export interface WaterSimulationResult {
  total_demand_ml: number;
  effective_supply_ml: number;
  supply_demand_diff_ml: number;
  shortage_probability: number;
  avg_per_capita_l: number;
  reservoir_depletion_days: number;
  reservoir_level_pct: number;
  chebyshev_bound_pct: number;
  demand_std_ml: number;
  monthly_projection: { month: string; demand: number; supply: number; reservoir_pct: number }[];
  proofs: MathProof[];
}

export interface RiskFactor {
  name: string;
  probability: number;
  conditional_note: string;
  weight: number;
}

export interface RiskAnalysisResult {
  overall_risk_score: number; // 0..100
  risk_classification: 'Low' | 'Moderate' | 'High' | 'Critical';
  most_influential_factor: string;
  factors: RiskFactor[];
  probability_tree: {
    stage: string;
    label: string;
    probability: number;
    conditional_on?: string;
  }[];
  interventions: string[];
  methodology_note: string;
  proofs: MathProof[];
}

export interface CityHealthScore {
  overall_score: number;
  baseline_delta: number;
  components: {
    traffic: number;
    energy: number;
    water: number;
    environment: number;
    infrastructure: number;
  };
  weights: HealthWeights;
  top_drivers: string[];
  disclaimer: string;
}

export interface StatisticalInsight {
  id: string;
  title: string;
  severity: 'info' | 'warning' | 'critical' | 'positive';
  module: string;
  evidence: string;
  recommended_action: string;
  assumptions: string;
}

export interface FullSimulationResponse {
  run_id: string;
  timestamp: string;
  is_synthetic_disclaimer: string;
  parameters: CityParameters;
  traffic: TrafficSimulationResult;
  energy: EnergySimulationResult;
  population: PopulationSimulationResult;
  environment: EnvironmentSimulationResult;
  water: WaterSimulationResult;
  risk: RiskAnalysisResult;
  city_health: CityHealthScore;
  decisions: StatisticalInsight[];
  district_metrics: DistrictMetric[];
  emergency_impact_summary?: string | null;
}

export interface SavedScenario {
  id: string;
  name: string;
  description: string;
  created_at: string;
  parameters: CityParameters;
  summary?: {
    city_health_score: number;
    overall_risk_score: number;
    congestion_probability: number;
    energy_shortage_probability: number;
    water_shortage_probability: number;
    avg_aqi: number;
    total_demand_mw: number;
    total_water_ml: number;
  };
}

export interface DatasetInfo {
  id: string;
  name: string;
  category: string;
  description: string;
  is_synthetic: boolean;
  seed?: number | null;
  row_count: number;
  columns: string[];
  missing_values: Record<string, number>;
  created_at: string;
}

export interface DatasetPreview extends DatasetInfo {
  rows: Record<string, string | number | null>[];
  summary_stats: Record<string, { mean: number; std: number; min: number; max: number; median: number }>;
}

export interface ReportMetadata {
  id: string;
  title: string;
  created_at: string;
  dataset_name: string;
  city_health_score: number;
  overall_risk_score: number;
  file_name: string;
}

export interface BuildingInfo {
  id: string;
  name: string;
  type: 'Skyscraper' | 'Residential Tower' | 'Hospital' | 'Shopping Mall' | 'Factory' | 'Power Station' | 'Water Reservoir' | 'Park';
  district: DistrictId;
  districtLabel: string;
  capacityLabel: string;
  capacityValue: string;
  energyMw: number;
  waterMl: number;
  status: 'Nominal' | 'Elevated Load' | 'High Stress';
  statNote: string;
  position: [number, number, number];
}
