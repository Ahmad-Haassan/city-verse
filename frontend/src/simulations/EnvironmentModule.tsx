import { useState } from 'react';
import { Leaf, Sliders, Sparkles, Wind } from 'lucide-react';
import { useCityStore } from '../store/useCityStore';
import { api } from '../services/api';
import { SliderControl, MetricTile } from '../components/SimControls';
import { MathProofList } from '../components/MathProofCard';
import {
  ChartShell,
  ShadedDistributionChart,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from '../charts/StatCharts';
import { formatNumber, formatPct } from '../utils/format';
import type { EnvironmentSimulationResult } from '../types/cityverse';

function aqiBadgeClass(category: string): string {
  const c = category.toLowerCase();
  if (c === 'good') return 'text-[#00E5A0] bg-[#00E5A0]/10 border-[#00E5A0]/35';
  if (c === 'moderate') return 'text-[#FFB547] bg-[#FFB547]/10 border-[#FFB547]/35';
  return 'text-[#FF4757] bg-[#FF4757]/10 border-[#FF4757]/35';
}

export function EnvironmentModule() {
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);
  const simLoading = useCityStore((s) => s.simLoading);
  const updateParameters = useCityStore((s) => s.updateParameters);

  const [canopyApplied, setCanopyApplied] = useState(false);
  const [baselineSnapshot, setBaselineSnapshot] = useState<{
    green_space_pct: number;
    vehicle_emissions_factor: number;
    industrial_emissions_factor: number;
    env: EnvironmentSimulationResult;
  } | null>(null);
  const [toggling, setToggling] = useState(false);

  const env = simulation?.environment;

  const handleToggleCanopy = async () => {
    if (!env) return;
    setToggling(true);
    try {
      if (!canopyApplied) {
        // Capture current live baseline via API before applying Green Urban Canopy
        const baseSim = await api.runSimulation(parameters);
        setBaselineSnapshot({
          green_space_pct: parameters.green_space_pct,
          vehicle_emissions_factor: parameters.vehicle_emissions_factor,
          industrial_emissions_factor: parameters.industrial_emissions_factor,
          env: baseSim.environment,
        });
        setCanopyApplied(true);
        updateParameters(
          {
            green_space_pct: Math.min(65, Number((parameters.green_space_pct + 10).toFixed(1))),
            vehicle_emissions_factor: Math.max(
              0.1,
              Number((parameters.vehicle_emissions_factor * 0.8).toFixed(2))
            ),
            industrial_emissions_factor: Math.max(
              0.1,
              Number((parameters.industrial_emissions_factor * 0.8).toFixed(2))
            ),
          },
          true
        );
      } else if (baselineSnapshot) {
        setCanopyApplied(false);
        updateParameters(
          {
            green_space_pct: baselineSnapshot.green_space_pct,
            vehicle_emissions_factor: baselineSnapshot.vehicle_emissions_factor,
            industrial_emissions_factor: baselineSnapshot.industrial_emissions_factor,
          },
          true
        );
      }
    } finally {
      setToggling(false);
    }
  };

  if (!env) {
    return (
      <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-6 text-sm text-slate-400">
        Loading environmental dispersion telemetry…
      </div>
    );
  }

  const aqiAccent = env.avg_aqi <= 50 ? 'success' : env.avg_aqi <= 100 ? 'warning' : 'danger';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Wind className="w-5 h-5 text-[#00E5A0]" />
            <h2 className="text-lg font-bold text-slate-100">Environment & Air Quality Dispersion</h2>
            <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${aqiBadgeClass(env.aqi_category)}`}>
              {env.aqi_category}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Gaussian ambient AQI distribution, exceedance probability P(AQI &gt; 100), vegetative attenuation, and Pearson district correlation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {simLoading && (
            <span className="text-[11px] font-mono text-[#EA580C] bg-[#EA580C]/10 border border-[#EA580C]/30 px-2.5 py-1 rounded-full">
              Simulating…
            </span>
          )}
          <button
            type="button"
            onClick={handleToggleCanopy}
            disabled={toggling}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
              canopyApplied
                ? 'bg-[#00E5A0]/20 border-[#00E5A0]/50 text-[#00E5A0]'
                : 'bg-[#EA580C]/15 hover:bg-[#EA580C]/25 border-[#EA580C]/40 text-[#EA580C]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {canopyApplied
              ? 'Revert Green Urban Canopy (Show Baseline)'
              : 'Apply Green Urban Canopy (+10% Green / -20% Emissions)'}
          </button>
        </div>
      </div>

      {/* Baseline vs Green Urban Canopy Comparison Strip */}
      {canopyApplied && baselineSnapshot && (
        <div className="rounded-xl bg-[#00E5A0]/10 border border-[#00E5A0]/30 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Pre-Intervention Baseline
            </div>
            <div className="mt-1 font-mono text-slate-200">
              AQI: {formatNumber(baselineSnapshot.env.avg_aqi, 1)} ({baselineSnapshot.env.aqi_category}) • P(&gt;100):{' '}
              {formatPct(baselineSnapshot.env.exceed_threshold_prob, true, 1)}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#00E5A0] font-semibold">
              Green Canopy Intervention
            </div>
            <div className="mt-1 font-mono text-slate-100">
              AQI: {formatNumber(env.avg_aqi, 1)} ({env.aqi_category}) • P(&gt;100):{' '}
              {formatPct(env.exceed_threshold_prob, true, 1)}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#EA580C] font-semibold">
              Net Air Quality Improvement
            </div>
            <div className="mt-1 font-mono text-[#00E5A0] font-semibold">
              {formatNumber(env.avg_aqi - baselineSnapshot.env.avg_aqi, 1)} AQI pts •{' '}
              {formatNumber((env.exceed_threshold_prob - baselineSnapshot.env.exceed_threshold_prob) * 100, 1)} pts exceedance
            </div>
          </div>
        </div>
      )}

      {/* Output Metric Tiles */}
      <div className="grid grid-cols-2 gap-3">
        <MetricTile
          label="Average Ambient AQI"
          value={formatNumber(env.avg_aqi, 1)}
          sub={`Category: ${env.aqi_category}`}
          accent={aqiAccent}
        />
        <MetricTile
          label="AQI Standard Deviation"
          value={`±${formatNumber(env.aqi_std, 2)}`}
          sub="Hourly ambient dispersion σ"
          accent="cyan"
        />
        <MetricTile
          label="P(AQI > 100) Exceedance"
          value={formatPct(env.exceed_threshold_prob, true, 1)}
          sub="EPA sensitive-group threshold"
          accent={env.exceed_threshold_prob >= 0.35 ? 'danger' : env.exceed_threshold_prob >= 0.15 ? 'warning' : 'success'}
        />
        <MetricTile
          label="Green Space AQI Reduction"
          value={`-${formatNumber(env.green_space_reduction_aqi, 1)} pts`}
          sub={`At ${parameters.green_space_pct}% urban canopy`}
          accent="success"
          icon={<Leaf className="w-3.5 h-3.5 text-[#00E5A0]" />}
        />
        <MetricTile
          label="Correlation r(Green, AQI)"
          value={formatNumber(env.correlation_green_aqi, 3)}
          sub="Pearson r across 6 city zones"
          accent="purple"
        />
        <MetricTile
          label="68% Normal Interval"
          value={`[${formatNumber(Math.max(0, env.avg_aqi - env.aqi_std), 1)}, ${formatNumber(env.avg_aqi + env.aqi_std, 1)}]`}
          sub="μ ± 1σ ambient AQI range"
          accent="cyan"
        />
      </div>

      {/* Controls + Charts */}
      <div className="space-y-4">
        <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100 uppercase tracking-wider">
            <Sliders className="w-4 h-4 text-[#00E5A0]" />
            <span>Emission & Dispersion Drivers</span>
          </div>
          <SliderControl
            label="Vehicle Emissions Factor"
            value={parameters.vehicle_emissions_factor}
            min={0.1}
            max={3.0}
            step={0.05}
            unit="×"
            onChange={(v) => updateParameters({ vehicle_emissions_factor: v })}
          />
          <SliderControl
            label="Industrial Emissions Factor"
            value={parameters.industrial_emissions_factor}
            min={0.1}
            max={3.0}
            step={0.05}
            unit="×"
            onChange={(v) => updateParameters({ industrial_emissions_factor: v })}
          />
          <SliderControl
            label="Urban Green Space"
            value={parameters.green_space_pct}
            min={1}
            max={65}
            step={0.5}
            unit="%"
            onChange={(v) => updateParameters({ green_space_pct: v })}
          />
          <SliderControl
            label="Wind Speed"
            value={parameters.wind_speed_kmh}
            min={1}
            max={80}
            step={0.5}
            unit="km/h"
            onChange={(v) => updateParameters({ wind_speed_kmh: v })}
          />
          <SliderControl
            label="Ambient Temperature"
            value={parameters.temperature_c}
            min={-15}
            max={55}
            step={0.5}
            unit="°C"
            onChange={(v) => updateParameters({ temperature_c: v })}
            hint="Temperatures above 24°C intensify thermal inversion trapping"
          />
        </div>

        <div className="space-y-4">
          <ShadedDistributionChart
            data={env.distribution_curve}
            title="Normal AQI PDF & Exceedance Region (> 100)"
            subtitle={`Shaded region P(AQI > 100) = ${formatPct(env.exceed_threshold_prob, true, 1)}`}
            xKey="x"
            yKey="pdf"
            shadeKey="threshold"
            shadeColor="#FF4757"
            exportName="environment-aqi-pdf"
          />

          <ChartShell
            title="District AQI Comparison vs Safe Limit (100)"
            subtitle={`Negative r = ${formatNumber(env.correlation_green_aqi, 3)} confirms cleaner air in green districts`}
            exportName="environment-district-aqi"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={env.district_aqi}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="district" tick={{ fill: '#94A3B8', fontSize: 10 }} />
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
                <ReferenceLine
                  y={100}
                  stroke="#FF4757"
                  strokeDasharray="4 3"
                  label={{ value: 'Safe Limit (100)', fill: '#FF4757', fontSize: 10, position: 'insideTopRight' }}
                />
                <Bar dataKey="aqi" name="District AQI" radius={[4, 4, 0, 0]}>
                  {env.district_aqi.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.aqi > 100 ? '#FF4757' : entry.aqi > 50 ? '#FFB547' : '#00E5A0'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartShell>
        </div>
      </div>

      {/* Mathematical Proofs */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Step-by-Step Mathematical Proofs
        </h3>
        <MathProofList proofs={env.proofs} />
      </div>
    </div>
  );
}
