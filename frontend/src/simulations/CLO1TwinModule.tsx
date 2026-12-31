import { useState } from 'react';
import { Activity, BarChart3, Gauge, ShieldCheck } from 'lucide-react';
import { useCityStore } from '../store/useCityStore';
import { MetricTile } from '../components/SimControls';
import { CLOConceptExplorer, type CLOConceptItem } from '../components/CLOConceptExplorer';
import { MathProofList } from '../components/MathProofCard';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ChartShell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from '../charts/StatCharts';
import { formatInt, formatNumber } from '../utils/format';

const tooltipStyle = {
  backgroundColor: '#050B14',
  border: '1px solid rgba(234,88,12,0.35)',
  borderRadius: '10px',
  fontSize: '11px',
  color: '#F1F5F9',
};

export function CLO1TwinModule() {
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);
  const simLoading = useCityStore((s) => s.simLoading);
  const updateParameters = useCityStore((s) => s.updateParameters);
  const [chebyshevK, setChebyshevK] = useState(2.0);

  if (!simulation) {
    return (
      <div className="cv-glass rounded-xl border border-slate-800/80 p-6 text-sm text-slate-400">
        Loading CLO-1 descriptive statistics telemetry…
      </div>
    );
  }

  const { traffic, water, city_health, district_metrics } = simulation;

  const speedMean = traffic.speed_mean;
  const speedMedian = traffic.speed_median;
  const speedMode = traffic.speed_mode;
  const speedVariance = traffic.speed_variance;
  const speedStd = traffic.speed_std;
  const cvPct = speedMean > 0 ? (speedStd / speedMean) * 100 : 0;
  const speedZScore = speedStd > 0 ? (parameters.avg_vehicle_speed - speedMean) / speedStd : 0;

  const districtData = district_metrics.map((d) => ({
    name: d.name,
    aqi: Number(d.aqi.toFixed(1)),
    congestionPct: Number((d.traffic_congestion * 100).toFixed(1)),
    status: d.status,
  }));

  const aqiValues = districtData.map((d) => d.aqi);
  const districtMeanAqi =
    aqiValues.length > 0 ? aqiValues.reduce((sum, v) => sum + v, 0) / aqiValues.length : 0;
  const districtRangeAqi =
    aqiValues.length > 0 ? Math.max(...aqiValues) - Math.min(...aqiValues) : 0;

  const sortedAqi = [...aqiValues].sort((a, b) => a - b);
  const q1Aqi = sortedAqi.length > 0 ? sortedAqi[Math.floor(sortedAqi.length * 0.25)] : 0;
  const q3Aqi = sortedAqi.length > 0 ? sortedAqi[Math.floor(sortedAqi.length * 0.75)] : 0;
  const iqrAqi = q3Aqi - q1Aqi;
  const chebBoundPct = (1 - 1 / (chebyshevK * chebyshevK)) * 100;
  const chebLow = Math.max(0, water.total_demand_ml - chebyshevK * water.demand_std_ml);
  const chebHigh = water.total_demand_ml + chebyshevK * water.demand_std_ml;

  const clo1Concepts: CLOConceptItem[] = [
    {
      id: 'central_tendency',
      name: 'Mean, Median & Mode',
      tag: 'Central Tendency · Traffic Speeds',
      whatItCalculates:
        'Measures the center of the 60-vehicle corridor speed sample (mean, sorted median, and 2 km/h binned modal speed) to summarize typical urban traffic flow.',
      formula: 'x̄ = (Σ xᵢ) / n  |  Median = middle(x_sorted)  |  Mode = argmax(bin_count)',
      howItCalculates: `n = 60 probe speeds around ${formatNumber(parameters.avg_vehicle_speed, 0)} km/h base -> Mean = ${formatNumber(speedMean, 2)} km/h, Median = ${formatNumber(speedMedian, 2)} km/h, Mode = ${formatNumber(speedMode, 1)} km/h`,
      result: `x̄ = ${formatNumber(speedMean, 1)} km/h`,
      sliders: [
        {
          label: 'Avg Vehicle Speed',
          value: parameters.avg_vehicle_speed,
          min: 10,
          max: 90,
          step: 1,
          unit: 'km/h',
          hint: 'Shifts corridor speed distribution center',
          onChange: (v) => updateParameters({ avg_vehicle_speed: v }),
        },
        {
          label: 'Vehicle Count',
          value: parameters.vehicle_count,
          min: 5000,
          max: 120000,
          step: 500,
          unit: 'veh',
          hint: `Current fleet load: ${formatInt(parameters.vehicle_count)} vehicles`,
          onChange: (v) => updateParameters({ vehicle_count: v }),
        },
      ],
    },
    {
      id: 'dispersion_cv',
      name: 'Variance, Std Dev & CV%',
      tag: 'Dispersion · Speed Volatility',
      whatItCalculates:
        'Quantifies stop-and-go corridor speed spread around the mean using sample variance (s²), standard deviation (s), and relative Coefficient of Variation (CV%).',
      formula: 's² = Σ(xᵢ - x̄)² / (n - 1),  s = √s²,  CV% = (s / |x̄|) × 100',
      howItCalculates: `s² = ${formatNumber(speedVariance, 2)} -> s = √${formatNumber(speedVariance, 2)} = ${formatNumber(speedStd, 2)} km/h; CV% = (${formatNumber(speedStd, 2)} / ${formatNumber(speedMean, 2)}) × 100 = ${formatNumber(cvPct, 1)}%`,
      result: `s = ${formatNumber(speedStd, 2)} · CV ${formatNumber(cvPct, 1)}%`,
      sliders: [
        {
          label: 'Traffic Density',
          value: parameters.traffic_density,
          min: 0.1,
          max: 1.5,
          step: 0.02,
          hint: 'Higher density increases speed volatility & CV%',
          onChange: (v) => updateParameters({ traffic_density: v }),
        },
        {
          label: 'Signal Duration',
          value: parameters.signal_duration_sec,
          min: 15,
          max: 120,
          step: 1,
          unit: 's',
          hint: 'Longer cycles increase stop-and-go queue variance',
          onChange: (v) => updateParameters({ signal_duration_sec: v }),
        },
      ],
    },
    {
      id: 'range_quartiles',
      name: 'Range, Quartiles & IQR',
      tag: 'Position & Spread · District AQI',
      whatItCalculates:
        'Computes the full spread (Range = Max - Min) and middle-50% spread (IQR = Q3 - Q1) of Air Quality Index across all 6 city districts.',
      formula: 'Range = max(x) - min(x)  |  IQR = Q3 - Q1  |  Fences = [Q1 - 1.5·IQR, Q3 + 1.5·IQR]',
      howItCalculates: `Across 6 districts: Min = ${formatNumber(Math.min(...aqiValues), 1)}, Max = ${formatNumber(Math.max(...aqiValues), 1)}, Q1 = ${formatNumber(q1Aqi, 1)}, Q3 = ${formatNumber(q3Aqi, 1)} -> Range = ${formatNumber(districtRangeAqi, 1)}, IQR = ${formatNumber(iqrAqi, 1)}`,
      result: `Range ${formatNumber(districtRangeAqi, 1)} · IQR ${formatNumber(iqrAqi, 1)}`,
      sliders: [
        {
          label: 'Green Space Coverage',
          value: parameters.green_space_pct,
          min: 0,
          max: 60,
          step: 1,
          unit: '%',
          hint: `District AQI mean μ = ${formatNumber(districtMeanAqi, 1)}`,
          onChange: (v) => updateParameters({ green_space_pct: v }),
        },
        {
          label: 'Industrial Demand',
          value: parameters.industrial_demand_mw,
          min: 50,
          max: 600,
          step: 5,
          unit: 'MW',
          hint: 'Widens industrial vs green-zone AQI range',
          onChange: (v) => updateParameters({ industrial_demand_mw: v }),
        },
      ],
    },
    {
      id: 'zscore_skew',
      name: 'Z-Score & Skewness',
      tag: 'Standardization · Target Speed',
      whatItCalculates:
        'Standardizes the configured base vehicle speed against the simulated corridor mean and SD (Z-score), showing how many standard deviations it lies from the mean.',
      formula: 'z = (x_target - x̄) / s  |  Skewness = (1/n) Σ((xᵢ - x̄)/σ)³',
      howItCalculates: `z = (${formatNumber(parameters.avg_vehicle_speed, 1)} - ${formatNumber(speedMean, 2)}) / ${formatNumber(speedStd, 2)} = ${formatNumber(speedZScore, 2)} SD`,
      result: `z = ${formatNumber(speedZScore, 2)}`,
      sliders: [
        {
          label: 'Avg Vehicle Speed',
          value: parameters.avg_vehicle_speed,
          min: 10,
          max: 90,
          step: 1,
          unit: 'km/h',
          hint: `Target speed x = ${formatNumber(parameters.avg_vehicle_speed, 0)} km/h`,
          onChange: (v) => updateParameters({ avg_vehicle_speed: v }),
        },
        {
          label: 'Road Capacity',
          value: parameters.road_capacity,
          min: 10000,
          max: 120000,
          step: 1000,
          unit: 'veh',
          hint: 'Higher road capacity shifts simulated μ closer to target speed',
          onChange: (v) => updateParameters({ road_capacity: v }),
        },
      ],
    },
    {
      id: 'chebyshev',
      name: "Chebyshev's Theorem",
      tag: 'Distribution-Free Bound · Water Demand',
      whatItCalculates:
        'Guarantees the minimum proportion of daily municipal water demand observations falling within ±k standard deviations of the mean, regardless of distribution shape.',
      formula: 'P(|X - μ| < k·σ) ≥ 1 - 1/k²   (for k > 1)',
      howItCalculates: `With k = ${formatNumber(chebyshevK, 1)}: 1 - 1/${formatNumber(chebyshevK, 1)}² = ${formatNumber(chebBoundPct, 1)}% within [${formatNumber(chebLow, 1)}, ${formatNumber(chebHigh, 1)}] ML/day (μ = ${formatNumber(water.total_demand_ml, 1)}, σ = ${formatNumber(water.demand_std_ml, 1)})`,
      result: `≥ ${formatNumber(chebBoundPct, 1)}%`,
      sliders: [
        {
          label: 'Chebyshev Multiplier (k)',
          value: chebyshevK,
          min: 1.5,
          max: 4.0,
          step: 0.1,
          unit: 'σ',
          hint: 'Adjusts k in 1 - 1/k² bound',
          onChange: (v) => setChebyshevK(v),
        },
        {
          label: 'Water Supply',
          value: parameters.water_supply_ml_day,
          min: 50,
          max: 400,
          step: 1,
          unit: 'ML/d',
          hint: `Demand μ = ${formatNumber(water.total_demand_ml, 1)} ML/d`,
          onChange: (v) => updateParameters({ water_supply_ml_day: v }),
        },
      ],
    },
  ];

  const descriptiveProofs = [
    ...traffic.proofs.slice(0, 2),
    ...water.proofs.slice(0, 2),
  ];

  const healthAccent =
    city_health.overall_score >= 75
      ? 'success'
      : city_health.overall_score >= 50
        ? 'warning'
        : 'danger';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-[#EA580C]/15 text-[#EA580C] border border-[#EA580C]/35">
              CLO-1 · Descriptive Statistics
            </span>
            {simLoading && (
              <span className="text-[11px] font-mono text-[#EA580C] bg-[#EA580C]/10 border border-[#EA580C]/30 px-2.5 py-0.5 rounded-full">
                Simulating…
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#EA580C]" />
            <h2 className="text-lg font-bold text-slate-100">
              Central Tendency, Dispersion &amp; Chebyshev Bounds
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Live 3D twin telemetry for Mean, Median, Mode, Variance (σ²), SD (σ), Range, Z-Score, CV%, and Chebyshev&apos;s Theorem (k = 2).
          </p>
        </div>
      </div>

      {/* Interactive CLO-1 Concept Explorer (List + Formula + Adjust Bars) */}
      <CLOConceptExplorer cloLabel="CLO-1 Concepts" concepts={clo1Concepts} />

      {/* Key Metric Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricTile
          label="Traffic Speed (Mean)"
          value={`${formatNumber(speedMean, 1)} km/h`}
          sub={`Median: ${formatNumber(speedMedian, 1)} · Mode: ${formatNumber(speedMode, 1)}`}
          accent="cyan"
          icon={<Gauge className="w-3.5 h-3.5 text-[#EA580C]" />}
        />
        <MetricTile
          label="Dispersion (SD & CV%)"
          value={`σ = ${formatNumber(speedStd, 2)}`}
          sub={`σ² = ${formatNumber(speedVariance, 1)} · CV = ${formatNumber(cvPct, 1)}%`}
          accent="purple"
          icon={<Activity className="w-3.5 h-3.5 text-[#EF4444]" />}
        />
        <MetricTile
          label="Water Chebyshev (k=2)"
          value={`≥ ${formatNumber(water.chebyshev_bound_pct, 0)}%`}
          sub={`Demand μ: ${formatNumber(water.total_demand_ml, 1)} ML/d`}
          accent="success"
          icon={<ShieldCheck className="w-3.5 h-3.5 text-[#00E5A0]" />}
        />
        <MetricTile
          label="City Health Score"
          value={`${formatNumber(city_health.overall_score, 1)} / 100`}
          sub={`AQI Range: ${formatNumber(districtRangeAqi, 1)} · z = ${formatNumber(speedZScore, 2)}`}
          accent={healthAccent}
        />
      </div>

      {/* District AQI BarChart with Mean Reference Line */}
      <ChartShell
        title="District Air Quality Index (AQI) Distribution"
        subtitle={`Cross-district comparison (6 zones) with sample mean μ = ${formatNumber(districtMeanAqi, 1)} and Range = ${formatNumber(districtRangeAqi, 1)}`}
        exportName="clo1-district-aqi"
        height={240}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={districtData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
            <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <ReferenceLine
              y={districtMeanAqi}
              stroke="#00E5A0"
              strokeDasharray="4 4"
              label={{
                value: `μ = ${formatNumber(districtMeanAqi, 1)}`,
                position: 'insideTopRight',
                fill: '#00E5A0',
                fontSize: 10,
              }}
            />
            <Bar dataKey="aqi" name="District AQI" radius={[5, 5, 0, 0]}>
              {districtData.map((entry) => {
                const fill =
                  entry.status === 'critical'
                    ? '#FF4757'
                    : entry.status === 'elevated'
                      ? '#FFB547'
                      : '#EA580C';
                return <Cell key={entry.name} fill={fill} />;
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartShell>

      {/* Descriptive Mathematical Proofs */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Step-by-Step Descriptive Proofs
        </h3>
        <MathProofList proofs={descriptiveProofs} defaultOpenIndex={0} />
      </div>
    </div>
  );
}
