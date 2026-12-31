import type { CityParameters, FullSimulationResponse } from '../../types/cityverse';

export type TwinSeriesId =
  | 'district_aqi'
  | 'traffic_hourly_flow'
  | 'traffic_hourly_predicted'
  | 'traffic_hour'
  | 'energy_hourly_demand'
  | 'energy_hourly_capacity'
  | 'water_monthly_demand'
  | 'district_congestion'
  | 'district_energy'
  | 'district_water'
  | 'district_risk';

export interface TwinSeriesOption {
  id: TwinSeriesId;
  label: string;
  cloHint: string;
}

export const TWIN_SERIES_OPTIONS: TwinSeriesOption[] = [
  { id: 'district_aqi', label: 'District AQI (6 Zones)', cloHint: 'CLO-1 / CLO-3 χ² & Z-Test' },
  { id: 'traffic_hourly_flow', label: 'Traffic 24h Hourly Flow (vph)', cloHint: 'CLO-1 / CLO-3 OLS Y' },
  { id: 'traffic_hour', label: 'Traffic 24h Hour Index (0–23)', cloHint: 'CLO-3 OLS X' },
  { id: 'traffic_hourly_predicted', label: 'Traffic 24h OLS Predicted (vph)', cloHint: 'CLO-3 F-Test / Compare' },
  { id: 'energy_hourly_demand', label: 'Energy 24h Hourly Demand (MW)', cloHint: 'CLO-3 95% t-CI (df=23)' },
  { id: 'energy_hourly_capacity', label: 'Energy 24h Grid Capacity (MW)', cloHint: 'CLO-3 Compare' },
  { id: 'water_monthly_demand', label: 'Water 12-Month Demand (ML/d)', cloHint: 'CLO-1 Chebyshev (k=2)' },
  { id: 'district_congestion', label: 'District Congestion (%)', cloHint: 'CLO-1 / CLO-3' },
  { id: 'district_energy', label: 'District Energy Demand (MW)', cloHint: 'CLO-1 / CLO-3' },
  { id: 'district_water', label: 'District Water Demand (ML/d)', cloHint: 'CLO-1 / CLO-3' },
  { id: 'district_risk', label: 'District Risk Score (0–100)', cloHint: 'CLO-1 / CLO-3' },
];

export function extractTwinSeries(
  simulation: FullSimulationResponse | null,
  seriesId: TwinSeriesId
): number[] {
  if (!simulation) return [];
  switch (seriesId) {
    case 'district_aqi':
      return simulation.district_metrics.map((d) => Number(d.aqi.toFixed(2)));
    case 'traffic_hourly_flow':
      return simulation.traffic.hourly_profile.map((h) => Number(h.flow.toFixed(2)));
    case 'traffic_hourly_predicted':
      return simulation.traffic.hourly_profile.map((h) => Number(h.predicted.toFixed(2)));
    case 'traffic_hour':
      return simulation.traffic.hourly_profile.map((_, idx) => idx);
    case 'energy_hourly_demand':
      return simulation.energy.hourly_curve.map((h) => Number(h.demand.toFixed(2)));
    case 'energy_hourly_capacity':
      return simulation.energy.hourly_curve.map((h) => Number(h.capacity.toFixed(2)));
    case 'water_monthly_demand':
      return simulation.water.monthly_projection.map((m) => Number(m.demand.toFixed(2)));
    case 'district_congestion':
      return simulation.district_metrics.map((d) => Number((d.traffic_congestion * 100).toFixed(2)));
    case 'district_energy':
      return simulation.district_metrics.map((d) => Number(d.energy_demand_mw.toFixed(2)));
    case 'district_water':
      return simulation.district_metrics.map((d) => Number(d.water_demand_ml.toFixed(2)));
    case 'district_risk':
      return simulation.district_metrics.map((d) => Number(d.risk_score.toFixed(2)));
    default:
      return [];
  }
}

export function deriveClo2ParamsFromTwin(
  mode: string,
  simulation: FullSimulationResponse,
  parameters: CityParameters
): Record<string, number> {
  const pCong = clampProb(simulation.traffic.congestion_probability);
  const pInc = clampProb(parameters.incident_probability);
  const pExceed = clampProb(simulation.environment.exceed_threshold_prob);
  const aqiMean = Number(simulation.environment.avg_aqi.toFixed(2));
  const aqiStd = Math.max(0.5, Number(simulation.environment.aqi_std.toFixed(2)));

  switch (mode) {
    case 'basic': {
      const pAnd = Number((pCong * pInc).toFixed(4));
      return {
        p_a: Number(pCong.toFixed(4)),
        p_b: Number(pInc.toFixed(4)),
        p_a_and_b: pAnd,
      };
    }
    case 'conditional': {
      const pAnd = Number((pCong * pExceed).toFixed(4));
      return {
        p_a: Number(pCong.toFixed(4)),
        p_b: Number(pExceed.toFixed(4)),
        p_a_and_b: pAnd,
      };
    }
    case 'bayes': {
      const pBGivenA = clampProb(Math.max(0.05, pExceed * 1.35 + 0.05));
      const pBGivenNotA = clampProb(Math.max(0.01, pExceed * 0.65));
      return {
        p_a: Number(pCong.toFixed(4)),
        p_b_given_a: Number(pBGivenA.toFixed(4)),
        p_b_given_not_a: Number(pBGivenNotA.toFixed(4)),
      };
    }
    case 'total_prob': {
      const heatRoot = simulation.risk.probability_tree.find((t) => t.stage === 'Root Trigger');
      const cascade1 = simulation.risk.probability_tree.find((t) => t.stage === 'Cascade 1');
      const cascade2 = simulation.risk.probability_tree.find((t) => t.stage === 'Cascade 2');
      const w1 = Math.max(0.1, heatRoot?.probability ?? 0.35);
      const w2 = Math.max(0.1, pCong);
      const w3 = Math.max(0.1, 1 - Math.min(0.8, (w1 + w2) / 2));
      const sum = w1 + w2 + w3;
      const p1 = Number((w1 / sum).toFixed(3));
      const p2 = Number((w2 / sum).toFixed(3));
      const p3 = Number(Math.max(0.01, 1 - p1 - p2).toFixed(3));
      return {
        p_a1: p1,
        p_a2: p2,
        p_a3: p3,
        p_b_given_a1: Number(clampProb(cascade1?.probability ?? 0.25).toFixed(4)),
        p_b_given_a2: Number(clampProb(cascade2?.probability ?? 0.35).toFixed(4)),
        p_b_given_a3: Number(clampProb(pInc).toFixed(4)),
      };
    }
    case 'perm_comb':
      return { n: 6, r: 3 };
    case 'binomial': {
      const pSeg = clampProb(pInc * 0.45);
      return { n: 3, p: Number(pSeg.toFixed(4)), k: 1 };
    }
    case 'uniform': {
      const capK = Math.max(10, Number((parameters.road_capacity / 1000).toFixed(1)));
      const flowK = Math.min(capK - 1, Number((simulation.traffic.traffic_flow_rate_vph / 1000).toFixed(1)));
      return { a: 0, b: capK, x1: Math.max(0, flowK), x2: capK };
    }
    case 'normal':
      return {
        mu: aqiMean,
        sigma: aqiStd,
        lower: 100,
        upper: Number((aqiMean + 4 * aqiStd).toFixed(1)),
      };
    case 'normal_approx_binomial': {
      const n = 40;
      const mean = Math.round(n * pCong);
      return {
        n,
        p: Number(pCong.toFixed(3)),
        k_low: Math.max(0, mean - 3),
        k_high: Math.min(n, mean + 3),
      };
    }
    default:
      return {};
  }
}

export interface Clo3TwinPreset {
  series1: TwinSeriesId;
  series2: TwinSeriesId;
  hypothesizedMean: number;
  popStd: string;
  observedText: string;
  expectedText: string;
  description: string;
}

export function getClo3TwinPreset(
  testType: string,
  simulation: FullSimulationResponse,
  parameters: CityParameters
): Clo3TwinPreset {
  const aqis = simulation.district_metrics.map((d) => d.aqi.toFixed(1));
  const avgAqi =
    simulation.district_metrics.length > 0
      ? simulation.district_metrics.reduce((s, d) => s + d.aqi, 0) / simulation.district_metrics.length
      : 50;
  const expectedUniform = simulation.district_metrics.map(() => avgAqi.toFixed(1));

  switch (testType) {
    case 'z_test':
      return {
        series1: 'district_aqi',
        series2: 'district_congestion',
        hypothesizedMean: 100,
        popStd: Number(Math.max(1, simulation.environment.aqi_std).toFixed(2)).toString(),
        observedText: aqis.join(', '),
        expectedText: expectedUniform.join(', '),
        description: '3D Twin Preset: District AQI vs EPA Safe Limit μ₀ = 100',
      };
    case 'confidence_interval':
      return {
        series1: 'energy_hourly_demand',
        series2: 'energy_hourly_capacity',
        hypothesizedMean: parameters.power_capacity_mw,
        popStd: '',
        observedText: aqis.join(', '),
        expectedText: expectedUniform.join(', '),
        description: `3D Twin Preset: 24h Energy Demand 95% t-CI (df=23) vs Capacity ${parameters.power_capacity_mw} MW`,
      };
    case 'correlation_regression':
      return {
        series1: 'traffic_hour',
        series2: 'traffic_hourly_flow',
        hypothesizedMean: 0,
        popStd: '',
        observedText: aqis.join(', '),
        expectedText: expectedUniform.join(', '),
        description: '3D Twin Preset: 24h Traffic Hour (X) → Vehicle Flow (Y) OLS Regression',
      };
    case 'f_test':
      return {
        series1: 'traffic_hourly_flow',
        series2: 'traffic_hourly_predicted',
        hypothesizedMean: 0,
        popStd: '',
        observedText: aqis.join(', '),
        expectedText: expectedUniform.join(', '),
        description: '3D Twin Preset: Observed Traffic Flow vs OLS Predicted Variance',
      };
    case 'chi_square':
      return {
        series1: 'district_aqi',
        series2: 'district_congestion',
        hypothesizedMean: 100,
        popStd: '',
        observedText: aqis.join(', '),
        expectedText: expectedUniform.join(', '),
        description: '3D Twin Preset: 6-District AQI Goodness-of-Fit vs Uniform Mean',
      };
    case 't_test':
    default:
      return {
        series1: 'energy_hourly_demand',
        series2: 'energy_hourly_capacity',
        hypothesizedMean: parameters.power_capacity_mw,
        popStd: '',
        observedText: aqis.join(', '),
        expectedText: expectedUniform.join(', '),
        description: `3D Twin Preset: 24h Energy Demand vs Grid Capacity (${parameters.power_capacity_mw} MW)`,
      };
  }
}

function clampProb(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.min(0.99, Math.max(0.01, v));
}
