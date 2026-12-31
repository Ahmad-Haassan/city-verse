import {
  Activity,
  BarChart3,
  CheckCircle2,
  FlaskConical,
  Scale,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { useCityStore } from '../store/useCityStore';
import { MetricTile } from '../components/SimControls';
import { CLOConceptExplorer, type CLOConceptItem } from '../components/CLOConceptExplorer';
import { MathProofList } from '../components/MathProofCard';
import {
  Bar,
  CartesianGrid,
  ChartShell,
  ComposedChart,
  ConfidenceIntervalBar,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from '../charts/StatCharts';
import { formatInt, formatNumber } from '../utils/format';

const AQI_SAFE_LIMIT = 100;
const Z_CRIT_TWO_TAILED = 1.96;

export function CLO3TwinModule() {
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);
  const simLoading = useCityStore((s) => s.simLoading);
  const updateParameters = useCityStore((s) => s.updateParameters);

  const energy = simulation?.energy;
  const traffic = simulation?.traffic;
  const environment = simulation?.environment;

  if (!simulation || !energy || !traffic || !environment) {
    return (
      <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-6 text-sm text-slate-400">
        Loading CLO-3 statistical inference &amp; regression telemetry…
      </div>
    );
  }

  const aqiMean = environment.avg_aqi;
  const aqiStd = Math.max(environment.aqi_std, 1e-6);
  const zStat = (aqiMean - AQI_SAFE_LIMIT) / aqiStd;
  const rejectH0 = Math.abs(zStat) > Z_CRIT_TWO_TAILED;
  const zDirection = zStat > 0 ? 'above' : zStat < 0 ? 'below' : 'at';

  const combinedProofs = [
    ...energy.proofs.slice(0, 2),
    ...traffic.proofs.slice(0, 2),
  ];

  const predictedAtHour =
    traffic.regression_slope * parameters.time_of_day_hour + traffic.regression_intercept;
  const districtAqis = simulation.district_metrics.map((d) => d.aqi);
  const expectedUniformAqi =
    districtAqis.length > 0
      ? districtAqis.reduce((acc, v) => acc + v, 0) / districtAqis.length
      : 1;
  const chiSquareStat = districtAqis.reduce(
    (acc, obs) => acc + Math.pow(obs - expectedUniformAqi, 2) / Math.max(1e-6, expectedUniformAqi),
    0
  );

  const clo3Concepts: CLOConceptItem[] = [
    {
      id: 'z_test',
      name: 'One-Sample Z-Test',
      tag: 'Hypothesis Testing · AQI vs μ₀ = 100',
      whatItCalculates:
        'Tests whether the city mean AQI differs significantly from the EPA safe threshold μ₀ = 100 at α = 0.05 (two-sided |z_crit| = 1.96).',
      formula: 'Z = (μ_AQI - μ₀) / σ_AQI   |   Reject H₀ if |Z| > 1.96',
      howItCalculates: `Z = (${formatNumber(aqiMean, 1)} - 100) / ${formatNumber(aqiStd, 1)} = ${formatNumber(zStat, 3)} -> ${rejectH0 ? '|Z| > 1.96 (Reject H₀)' : '|Z| ≤ 1.96 (Fail to Reject H₀)'}`,
      result: rejectH0 ? `Reject H₀ (z=${formatNumber(zStat, 2)})` : `Keep H₀ (z=${formatNumber(zStat, 2)})`,
      sliders: [
        {
          label: 'Green Space Coverage',
          value: parameters.green_space_pct,
          min: 0,
          max: 60,
          step: 1,
          unit: '%',
          hint: 'Lowers mean AQI toward/below μ₀ = 100',
          onChange: (v) => updateParameters({ green_space_pct: v }),
        },
        {
          label: 'Industrial Demand',
          value: parameters.industrial_demand_mw,
          min: 50,
          max: 600,
          step: 5,
          unit: 'MW',
          hint: 'Raises industrial emissions and Z-statistic',
          onChange: (v) => updateParameters({ industrial_demand_mw: v }),
        },
      ],
    },
    {
      id: 'confidence_interval',
      name: "95% Student's t Confidence Interval",
      tag: 'Interval Estimation · Grid Demand (df = 23)',
      whatItCalculates:
        'Constructs a 95% confidence interval for true mean hourly electricity demand across n = 24 hours when population variance is estimated from the sample.',
      formula: 'CI₉₅ = x̄ ± t_{0.025, df=23} × (s / √24),   t_{0.025,23} = 2.069',
      howItCalculates: `${formatNumber(energy.total_demand_mw, 1)} ± 2.069 × (${formatNumber(energy.demand_std_mw, 1)} / 4.899) = [${formatInt(energy.demand_ci_low)}, ${formatInt(energy.demand_ci_high)}] MW`,
      result: `[${formatInt(energy.demand_ci_low)}, ${formatInt(energy.demand_ci_high)}] MW`,
      sliders: [
        {
          label: 'Ambient Temperature',
          value: parameters.temperature_c,
          min: 5,
          max: 48,
          step: 0.5,
          unit: '°C',
          hint: 'Drives HVAC load variance and CI width',
          onChange: (v) => updateParameters({ temperature_c: v }),
        },
        {
          label: 'Renewable Energy Share',
          value: parameters.renewable_pct,
          min: 0,
          max: 100,
          step: 1,
          unit: '%',
          hint: 'Offsets fossil generation load',
          onChange: (v) => updateParameters({ renewable_pct: v }),
        },
      ],
    },
    {
      id: 'corr_regression',
      name: 'Pearson r & OLS Linear Regression',
      tag: 'Bivariate Modeling · 24h Traffic & Green AQI',
      whatItCalculates:
        'Fits an Ordinary Least Squares (OLS) regression line to 24-hour traffic flow and measures linear correlation r between hour/flow and between green-space % and district AQI.',
      formula: 'ŷ = β₁·hour + β₀  |  r = Cov(X, Y) / (s_X · s_Y)',
      howItCalculates: `ŷ(${parameters.time_of_day_hour}) = ${formatNumber(traffic.regression_slope, 2)}×${parameters.time_of_day_hour} + ${formatNumber(traffic.regression_intercept, 1)} = ${formatNumber(predictedAtHour, 0)} vph; Traffic r = ${formatNumber(traffic.correlation_r, 3)}, Green-AQI r = ${formatNumber(environment.correlation_green_aqi, 3)}`,
      result: `r = ${formatNumber(traffic.correlation_r, 3)} · β₁ = ${formatNumber(traffic.regression_slope, 1)}`,
      sliders: [
        {
          label: 'Traffic Density',
          value: parameters.traffic_density,
          min: 0.1,
          max: 1.5,
          step: 0.02,
          hint: 'Shifts observed vehicle flow along OLS regression slope',
          onChange: (v) => updateParameters({ traffic_density: v }),
        },
        {
          label: 'Time of Day',
          value: parameters.time_of_day_hour,
          min: 0,
          max: 23,
          step: 1,
          unit: 'hr',
          hint: 'Evaluates predicted flow ŷ(hour) on regression line',
          onChange: (v) => updateParameters({ time_of_day_hour: v }),
        },
      ],
    },
    {
      id: 't_f_test',
      name: 'Two-Sample T-Test & F-Test',
      tag: 'Group Comparison · Mean & Variance Ratio',
      whatItCalculates:
        'Compares two urban groups when σ is unknown: Two-Sample T-Test evaluates mean difference (μ₁ - μ₂) while F-Test evaluates variance ratio (s₁² / s₂²).',
      formula: 't = (x̄₁ - x̄₂) / √(s₁²/n₁ + s₂²/n₂)   |   F = s₁² / s₂²',
      howItCalculates: `Forecast horizon = ${parameters.forecast_years} yrs; Energy CI spread s = ${formatNumber(energy.demand_std_mw, 1)} MW vs Traffic speed s = ${formatNumber(traffic.speed_std, 2)} km/h (full interactive dataset tests in Statistical Lab)`,
      result: `Horizon ${parameters.forecast_years} yrs`,
      sliders: [
        {
          label: 'Forecast Horizon',
          value: parameters.forecast_years,
          min: 1,
          max: 20,
          step: 1,
          unit: 'yrs',
          hint: 'Controls long-run projection horizon & estimation spread',
          onChange: (v) => updateParameters({ forecast_years: v }),
        },
        {
          label: 'Population',
          value: parameters.population,
          min: 100000,
          max: 3000000,
          step: 10000,
          hint: 'Scales residential vs commercial load groups',
          onChange: (v) => updateParameters({ population: v }),
        },
      ],
    },
    {
      id: 'chi_square',
      name: 'Chi-Square Goodness-of-Fit',
      tag: 'Categorical Fit · 6 City Districts',
      whatItCalculates:
        'Tests whether observed district AQI levels across the 6 urban zones match a uniform city-wide baseline expectation (E = μ_district).',
      formula: 'χ² = Σ (Oᵢ - Eᵢ)² / Eᵢ   (df = k - 1 = 5)',
      howItCalculates: `6 districts with mean expected E = ${formatNumber(expectedUniformAqi, 1)} AQI -> χ² = ${formatNumber(chiSquareStat, 2)} (critical χ²_{0.05,5} = 11.07)`,
      result: `χ² = ${formatNumber(chiSquareStat, 2)}`,
      sliders: [
        {
          label: 'Vehicle Emissions Factor',
          value: parameters.vehicle_emissions_factor,
          min: 0.1,
          max: 3.0,
          step: 0.05,
          unit: '×',
          hint: 'Increases inter-district AQI disparity & χ² statistic',
          onChange: (v) => updateParameters({ vehicle_emissions_factor: v }),
        },
        {
          label: 'Green Space Coverage',
          value: parameters.green_space_pct,
          min: 0,
          max: 60,
          step: 1,
          unit: '%',
          hint: 'Amplifies Green Zone vs Industrial AQI contrast',
          onChange: (v) => updateParameters({ green_space_pct: v }),
        },
      ],
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <FlaskConical className="w-5 h-5 text-[#EA580C]" />
            <h2 className="text-lg font-bold text-slate-100">
              Statistical Inference &amp; Regression
            </h2>
            <span className="text-[11px] font-mono font-semibold text-[#EA580C] bg-[#EA580C]/10 border border-[#EA580C]/30 px-2.5 py-0.5 rounded-full">
              CLO-3 · Statistical Inference
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            95% Student&apos;s t confidence intervals, live Z-test hypothesis testing (α = 0.05), Pearson correlation, and OLS linear regression.
          </p>
        </div>

        {simLoading && (
          <span className="text-[11px] font-mono text-[#EA580C] bg-[#EA580C]/10 border border-[#EA580C]/30 px-2.5 py-1 rounded-full">
            Simulating…
          </span>
        )}
      </div>

      {/* Interactive CLO-3 Concept Explorer (List + Formula + Adjust Bars) */}
      <CLOConceptExplorer cloLabel="CLO-3 Concepts" concepts={clo3Concepts} />

      {/* Key Metric Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <MetricTile
          label="95% Student's t CI (Energy Demand)"
          value={`${formatInt(energy.demand_ci_low)} – ${formatInt(energy.demand_ci_high)} MW`}
          sub={`Point Est: ${formatNumber(energy.total_demand_mw, 1)} MW · σ = ${formatNumber(energy.demand_std_mw, 1)} MW`}
          accent="cyan"
          icon={<Activity className="w-4 h-4 text-[#EA580C]" />}
        />
        <MetricTile
          label="Pearson r & OLS Slope"
          value={`r = ${formatNumber(traffic.correlation_r, 3)}`}
          sub={`OLS Slope β₁ = ${formatNumber(traffic.regression_slope, 3)} · Intercept β₀ = ${formatNumber(traffic.regression_intercept, 1)}`}
          accent="purple"
          icon={<TrendingUp className="w-4 h-4 text-[#EF4444]" />}
        />
        <MetricTile
          label="Hypothesis Test (AQI vs μ₀ = 100)"
          value={rejectH0 ? 'Reject H₀' : 'Fail to Reject H₀'}
          sub={`z = ${formatNumber(zStat, 3)} (${zDirection} μ₀) · α = 0.05 (|z| > 1.96)`}
          accent={rejectH0 ? 'danger' : 'success'}
          icon={<Scale className="w-4 h-4 text-slate-400" />}
        />
      </div>

      {/* Live Hypothesis Test Summary Banner */}
      <div
        className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
          rejectH0
            ? 'bg-[#FF4757]/10 border-[#FF4757]/35'
            : 'bg-[#00E5A0]/10 border-[#00E5A0]/35'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {rejectH0 ? (
            <XCircle className="w-4 h-4 text-[#FF4757] shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#00E5A0] shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5 text-xs">
            <div className="font-semibold text-slate-100">
              Two-Tailed Z-Test: H₀: μ<sub>AQI</sub> = {AQI_SAFE_LIMIT} vs H₁: μ<sub>AQI</sub> ≠ {AQI_SAFE_LIMIT} (α = 0.05)
            </div>
            <p className="text-slate-300">
              z = ({formatNumber(aqiMean, 2)} − {AQI_SAFE_LIMIT}) / {formatNumber(aqiStd, 2)} ={' '}
              <span className="font-mono font-semibold text-slate-100">{formatNumber(zStat, 3)}</span>.{' '}
              {rejectH0
                ? `|z| > ${Z_CRIT_TWO_TAILED}: Statistically significant departure from safe AQI limit ${AQI_SAFE_LIMIT}.`
                : `|z| ≤ ${Z_CRIT_TWO_TAILED}: Insufficient evidence to reject H₀ at α = 0.05.`}
            </p>
          </div>
        </div>
        <span
          className={`text-xs font-mono font-bold px-2.5 py-1 rounded-lg border ${
            rejectH0
              ? 'text-[#FF4757] bg-[#FF4757]/15 border-[#FF4757]/40'
              : 'text-[#00E5A0] bg-[#00E5A0]/15 border-[#00E5A0]/40'
          }`}
        >
          {rejectH0 ? 'Reject H₀' : 'Fail to Reject H₀'}
        </span>
      </div>

      {/* 95% Student's t Confidence Interval Visualization */}
      <ChartShell
        title="Energy Demand 95% Student's t Confidence Interval"
        subtitle={`Interval [${formatNumber(energy.demand_ci_low, 1)}, ${formatNumber(energy.demand_ci_high, 1)}] MW vs Grid Capacity H₀ = ${formatInt(parameters.power_capacity_mw)} MW`}
        exportName="clo3-energy-ci"
        height={132}
      >
        <ConfidenceIntervalBar
          low={energy.demand_ci_low}
          estimate={energy.total_demand_mw}
          high={energy.demand_ci_high}
          nullValue={parameters.power_capacity_mw}
          level={0.95}
        />
      </ChartShell>

      {/* Traffic Hourly Flow vs OLS Predicted Chart */}
      <ChartShell
        title="Traffic Hourly Flow vs OLS Linear Regression Fit"
        subtitle={`Observed hourly vehicle flow vs OLS predicted curve (r = ${formatNumber(traffic.correlation_r, 3)}, slope = ${formatNumber(traffic.regression_slope, 3)})`}
        exportName="clo3-traffic-ols"
        height={250}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={traffic.hourly_profile}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
            <XAxis dataKey="hour" tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#050B14',
                border: '1px solid rgba(234,88,12,0.35)',
                borderRadius: '10px',
                fontSize: '11px',
                color: '#F1F5F9',
              }}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar
              dataKey="flow"
              fill="rgba(234, 88, 12, 0.55)"
              stroke="#EA580C"
              radius={[4, 4, 0, 0]}
              name="Observed Flow (vph)"
            />
            <Line
              type="monotone"
              dataKey="predicted"
              stroke="#00E5A0"
              strokeWidth={2.5}
              dot={{ r: 2.5, fill: '#00E5A0' }}
              name="OLS Predicted Flow (vph)"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </ChartShell>

      {/* Mathematical Proofs */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <BarChart3 className="w-4 h-4 text-[#EA580C]" />
          Confidence Interval &amp; OLS Regression Proofs
        </div>
        <MathProofList proofs={combinedProofs} defaultOpenIndex={0} />
      </div>
    </div>
  );
}
