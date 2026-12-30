import { useState } from 'react';
import { CloudRainWind, Droplets, Gauge, RefreshCw, ShieldCheck, Sliders, Wrench } from 'lucide-react';
import { useCityStore } from '../store/useCityStore';
import { SliderControl, MetricTile } from '../components/SimControls';
import { MathProofList } from '../components/MathProofCard';
import {
  ChartShell,
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from '../charts/StatCharts';
import { formatNumber, formatPct } from '../utils/format';

export function WaterModule() {
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);
  const simLoading = useCityStore((s) => s.simLoading);
  const updateParameters = useCityStore((s) => s.updateParameters);

  const [droughtMode, setDroughtMode] = useState(false);
  const [appliedStrategies, setAppliedStrategies] = useState<string[]>([]);

  const water = simulation?.water;

  const triggerDroughtScenario = () => {
    setDroughtMode(true);
    setAppliedStrategies([]);
    updateParameters(
      {
        water_supply_ml_day: 96,
        seasonal_demand_factor: 1.38,
        leakage_pct: 18,
        reservoir_capacity_ml: 3200,
      },
      true
    );
  };

  const resetWaterScenario = () => {
    setDroughtMode(false);
    setAppliedStrategies([]);
    updateParameters(
      {
        daily_water_per_capita_l: 165,
        reservoir_capacity_ml: 4500,
        water_supply_ml_day: 145,
        leakage_pct: 11,
        seasonal_demand_factor: 1.08,
      },
      true
    );
  };

  const applyFixPipeLeakage = () => {
    updateParameters(
      {
        leakage_pct: Math.max(0, Number((parameters.leakage_pct - 6).toFixed(1))),
      },
      true
    );
    setAppliedStrategies((prev) => (prev.includes('leak') ? prev : [...prev, 'leak']));
  };

  const applySmartMetering = () => {
    updateParameters(
      {
        daily_water_per_capita_l: Math.max(40, Math.round(parameters.daily_water_per_capita_l * 0.85)),
      },
      true
    );
    setAppliedStrategies((prev) => (prev.includes('meter') ? prev : [...prev, 'meter']));
  };

  const applyGreywaterRecycling = () => {
    updateParameters(
      {
        water_supply_ml_day: Math.min(1000, Number((parameters.water_supply_ml_day + 15).toFixed(1))),
      },
      true
    );
    setAppliedStrategies((prev) => (prev.includes('greywater') ? prev : [...prev, 'greywater']));
  };

  if (!water) {
    return (
      <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-6 text-sm text-slate-400">
        Loading water distribution telemetry…
      </div>
    );
  }

  const shortageAccent =
    water.shortage_probability >= 0.4
      ? 'danger'
      : water.shortage_probability >= 0.15
        ? 'warning'
        : 'success';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Droplets className="w-5 h-5 text-[#EA580C]" />
            <h2 className="text-lg font-bold text-slate-100">Water Supply & Reservoir Sustainability</h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Leakage-adjusted demand, Normal shortage risk, reservoir depletion horizon, and distribution-free Chebyshev bounds.
          </p>
        </div>
        {simLoading && (
          <span className="text-[11px] font-mono text-[#EA580C] bg-[#EA580C]/10 border border-[#EA580C]/30 px-2.5 py-1 rounded-full">
            Simulating…
          </span>
        )}
      </div>

      {/* Output Metric Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricTile
          label="Total Demand"
          value={`${formatNumber(water.total_demand_ml, 1)} ML/d`}
          sub={`SD: ±${formatNumber(water.demand_std_ml, 1)} ML/d`}
          accent="cyan"
        />
        <MetricTile
          label="Effective Supply"
          value={`${formatNumber(water.effective_supply_ml, 1)} ML/d`}
          sub={`Leakage: ${parameters.leakage_pct}%`}
          accent="purple"
        />
        <MetricTile
          label="Daily Water Balance"
          value={`${water.supply_demand_diff_ml >= 0 ? '+' : ''}${formatNumber(water.supply_demand_diff_ml, 1)} ML/d`}
          sub={water.supply_demand_diff_ml >= 0 ? 'Net reservoir recharge' : 'Net reserve drawdown'}
          accent={water.supply_demand_diff_ml >= 0 ? 'success' : 'danger'}
        />
        <MetricTile
          label="Shortage Probability"
          value={formatPct(water.shortage_probability, true, 1)}
          sub="P(Demand > Effective Supply)"
          accent={shortageAccent}
        />
        <MetricTile
          label="Reservoir Level"
          value={formatPct(water.reservoir_level_pct, false, 1)}
          sub={`Cap: ${formatNumber(parameters.reservoir_capacity_ml, 0)} ML`}
          accent={water.reservoir_level_pct < 35 ? 'danger' : water.reservoir_level_pct < 60 ? 'warning' : 'success'}
          icon={<Gauge className="w-3.5 h-3.5 text-[#EA580C]" />}
        />
        <MetricTile
          label="Depletion Horizon"
          value={water.reservoir_depletion_days >= 999 ? '999+ days' : `${formatNumber(water.reservoir_depletion_days, 0)} days`}
          sub="At current net drawdown"
          accent={water.reservoir_depletion_days < 60 ? 'danger' : 'cyan'}
        />
        <MetricTile
          label="Chebyshev Bound (k=2)"
          value={`≥ ${formatNumber(water.chebyshev_bound_pct, 0)}%`}
          sub="Distribution-free inside μ ± 2σ"
          accent="success"
        />
        <MetricTile
          label="Per-Capita Consumption"
          value={`${formatNumber(water.avg_per_capita_l, 0)} L/d`}
          sub={`Seasonal ×${formatNumber(parameters.seasonal_demand_factor, 2)}`}
          accent="purple"
        />
      </div>

      {/* Unique Feature: Water Shortage & Conservation Strategy Tester */}
      <div className="rounded-xl bg-[#0B1424]/80 border border-[#EA580C]/25 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#00E5A0]" />
            <h3 className="text-sm font-semibold text-slate-100">
              Water Shortage &amp; Conservation Strategy Tester
            </h3>
            {droughtMode && (
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-[#FF4757]/15 text-[#FF4757] border border-[#FF4757]/35">
                Drought Stress Active
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={triggerDroughtScenario}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF4757]/15 hover:bg-[#FF4757]/25 border border-[#FF4757]/40 text-xs font-semibold text-[#FF4757] transition-colors"
            >
              <CloudRainWind className="w-3.5 h-3.5" />
              Trigger Drought Scenario
            </button>
            <button
              type="button"
              onClick={resetWaterScenario}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-xs text-slate-300 border border-slate-700"
            >
              <RefreshCw className="w-3 h-3" />
              Reset Water Defaults
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={applyFixPipeLeakage}
            className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#050B14]/75 hover:bg-[#EA580C]/10 border border-slate-700/80 hover:border-[#EA580C]/40 text-left transition-colors"
          >
            <div>
              <div className="text-xs font-semibold text-slate-100">Fix Pipe Leakage (-6%)</div>
              <div className="text-[11px] text-slate-400">Reduces distribution system loss</div>
            </div>
            <Wrench className={`w-4 h-4 ${appliedStrategies.includes('leak') ? 'text-[#00E5A0]' : 'text-[#EA580C]'}`} />
          </button>

          <button
            type="button"
            onClick={applySmartMetering}
            className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#050B14]/75 hover:bg-[#EA580C]/10 border border-slate-700/80 hover:border-[#EA580C]/40 text-left transition-colors"
          >
            <div>
              <div className="text-xs font-semibold text-slate-100">Smart Metering (-15% Per-Capita)</div>
              <div className="text-[11px] text-slate-400">Lowers residential &amp; commercial draw</div>
            </div>
            <Gauge className={`w-4 h-4 ${appliedStrategies.includes('meter') ? 'text-[#00E5A0]' : 'text-[#EF4444]'}`} />
          </button>

          <button
            type="button"
            onClick={applyGreywaterRecycling}
            className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#050B14]/75 hover:bg-[#EA580C]/10 border border-slate-700/80 hover:border-[#EA580C]/40 text-left transition-colors"
          >
            <div>
              <div className="text-xs font-semibold text-slate-100">Greywater Recycling (+15 ML/d)</div>
              <div className="text-[11px] text-slate-400">Augments treated municipal supply</div>
            </div>
            <Droplets className={`w-4 h-4 ${appliedStrategies.includes('greywater') ? 'text-[#00E5A0]' : 'text-[#00E5A0]'}`} />
          </button>
        </div>
      </div>

      {/* Controls + 12-Month Projection Chart */}
      <div className="space-y-4">
        <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100 uppercase tracking-wider">
            <Sliders className="w-4 h-4 text-[#EA580C]" />
            <span>Hydrology & Demand Parameters</span>
          </div>
          <SliderControl
            label="Population"
            value={parameters.population}
            min={10000}
            max={5000000}
            step={5000}
            onChange={(v) => updateParameters({ population: v })}
          />
          <SliderControl
            label="Per-Capita Usage"
            value={parameters.daily_water_per_capita_l}
            min={40}
            max={500}
            step={1}
            unit="L/d"
            onChange={(v) => updateParameters({ daily_water_per_capita_l: v })}
          />
          <SliderControl
            label="Reservoir Capacity"
            value={parameters.reservoir_capacity_ml}
            min={200}
            max={50000}
            step={50}
            unit="ML"
            onChange={(v) => updateParameters({ reservoir_capacity_ml: v })}
          />
          <SliderControl
            label="Treated Water Supply"
            value={parameters.water_supply_ml_day}
            min={10}
            max={1000}
            step={1}
            unit="ML/d"
            onChange={(v) => updateParameters({ water_supply_ml_day: v })}
          />
          <SliderControl
            label="Pipe Leakage Rate"
            value={parameters.leakage_pct}
            min={0}
            max={50}
            step={0.5}
            unit="%"
            onChange={(v) => updateParameters({ leakage_pct: v })}
          />
          <SliderControl
            label="Seasonal Demand Factor"
            value={parameters.seasonal_demand_factor}
            min={0.6}
            max={1.8}
            step={0.02}
            unit="×"
            onChange={(v) => updateParameters({ seasonal_demand_factor: v })}
          />
        </div>

        <div>
          <ChartShell
            title="12-Month Supply vs Demand & Reservoir Storage (%)"
            subtitle="Seasonal sinusoidal demand wave coupled with monthly reservoir mass-balance"
            exportName="water-12month-projection"
            height={330}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={water.monthly_projection}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="month" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                <YAxis yAxisId="left" tick={{ fill: '#94A3B8', fontSize: 10 }} unit=" ML" />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fill: '#00E5A0', fontSize: 10 }}
                  unit="%"
                />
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
                  yAxisId="left"
                  dataKey="demand"
                  name="Monthly Demand (ML/d)"
                  fill="#FFB547"
                  fillOpacity={0.8}
                  radius={[3, 3, 0, 0]}
                />
                <Bar
                  yAxisId="left"
                  dataKey="supply"
                  name="Effective Supply (ML/d)"
                  fill="#EA580C"
                  fillOpacity={0.78}
                  radius={[3, 3, 0, 0]}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="reservoir_pct"
                  name="Reservoir Storage (%)"
                  stroke="#00E5A0"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#00E5A0' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartShell>
        </div>
      </div>

      {/* Mathematical Proofs */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Step-by-Step Mathematical Proofs
        </h3>
        <MathProofList proofs={water.proofs} />
      </div>
    </div>
  );
}
