import { useState } from 'react';
import { AlertOctagon, CheckCircle2, Flame, Leaf, Sliders, Zap } from 'lucide-react';
import { useCityStore } from '../store/useCityStore';
import { SliderControl, MetricTile } from '../components/SimControls';
import { MathProofList } from '../components/MathProofCard';
import {
  ChartShell,
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from '../charts/StatCharts';
import { formatInt, formatNumber, formatPct } from '../utils/format';

export function EnergyModule() {
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);
  const simLoading = useCityStore((s) => s.simLoading);
  const updateParameters = useCityStore((s) => s.updateParameters);

  const [crisisActive, setCrisisActive] = useState(false);

  const energy = simulation?.energy;

  const triggerHeatwaveCrisis = () => {
    setCrisisActive(true);
    updateParameters(
      {
        temperature_c: 42,
        industrial_demand_mw: Math.max(parameters.industrial_demand_mw, 380),
        power_capacity_mw: 660,
        renewable_pct: 18,
      },
      true
    );
  };

  const resetGridDefaults = () => {
    setCrisisActive(false);
    updateParameters(
      {
        temperature_c: 27,
        industrial_demand_mw: 210,
        power_capacity_mw: 820,
        renewable_pct: 32,
      },
      true
    );
  };

  if (!energy) {
    return (
      <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-6 text-sm text-slate-400">
        Loading energy grid simulation telemetry…
      </div>
    );
  }

  const shortagePct = energy.shortage_probability * 100;
  const crisisResolved = crisisActive && shortagePct < 5.0;
  const shortageAccent =
    shortagePct >= 25 ? 'danger' : shortagePct >= 5 ? 'warning' : 'success';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-[#EA580C]" />
            <h2 className="text-lg font-bold text-slate-100">Energy & Grid Load Analytics</h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Temperature-adjusted HVAC demand decomposition, Normal-tail grid overload risk, and 95% Student&apos;s t load intervals.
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
            onClick={triggerHeatwaveCrisis}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF4757]/15 hover:bg-[#FF4757]/25 border border-[#FF4757]/40 text-xs font-semibold text-[#FF4757] transition-colors"
          >
            <Flame className="w-3.5 h-3.5" />
            Trigger Peak Heatwave Grid Crisis
          </button>
          {crisisActive && (
            <button
              type="button"
              onClick={resetGridDefaults}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-xs text-slate-300 border border-slate-700"
            >
              Restore Nominal Grid
            </button>
          )}
        </div>
      </div>

      {/* Crisis Guidance Banner */}
      {crisisActive && (
        <div
          className={`rounded-xl border p-3.5 text-xs flex flex-wrap items-center justify-between gap-3 ${
            crisisResolved
              ? 'bg-[#00E5A0]/10 border-[#00E5A0]/35 text-slate-100'
              : 'bg-[#FFB547]/10 border-[#FFB547]/35 text-slate-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {crisisResolved ? (
              <CheckCircle2 className="w-4 h-4 text-[#00E5A0] shrink-0 mt-0.5" />
            ) : (
              <AlertOctagon className="w-4 h-4 text-[#FFB547] shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <div className="font-semibold">
                {crisisResolved
                  ? 'Grid Stabilized! Shortage Probability Below 5% Target'
                  : 'Peak Heatwave Grid Crisis Active — Stabilization Drill'}
              </div>
              <p className="text-slate-300">
                {crisisResolved
                  ? `Excellent mitigation: shortage probability fell to ${shortagePct.toFixed(1)}% with ${formatInt(parameters.power_capacity_mw)} MW capacity and ${parameters.renewable_pct}% renewables.`
                  : `Current shortage probability is ${shortagePct.toFixed(1)}%. Raise Power Grid Capacity (power_capacity_mw) and Renewable Share (renewable_pct) using the sliders below until P(Shortage) drops below 5.0%.`}
              </p>
            </div>
          </div>
          <div className="font-mono text-xs px-2.5 py-1 rounded bg-[#050B14]/70 border border-slate-700">
            P(Shortage) ={' '}
            <span className={crisisResolved ? 'text-[#00E5A0]' : 'text-[#FF4757]'}>
              {shortagePct.toFixed(1)}%
            </span>{' '}
            / Target &lt; 5.0%
          </div>
        </div>
      )}

      {/* Output Metric Tiles */}
      <div className="grid grid-cols-2 gap-3">
        <MetricTile
          label="Total Mean Demand"
          value={`${formatNumber(energy.total_demand_mw, 1)} MW`}
          sub={`SD: ±${formatNumber(energy.demand_std_mw, 1)} MW`}
          accent="cyan"
        />
        <MetricTile
          label="Peak Hourly Demand"
          value={`${formatNumber(energy.peak_demand_mw, 1)} MW`}
          sub={`Capacity: ${formatInt(parameters.power_capacity_mw)} MW`}
          accent={energy.peak_demand_mw > parameters.power_capacity_mw ? 'danger' : 'purple'}
        />
        <MetricTile
          label="Avg Household Usage"
          value={`${formatNumber(energy.avg_household_kwh_day, 2)} kWh/d`}
          sub="2.8 residents / household"
          accent="cyan"
        />
        <MetricTile
          label="Shortage Probability"
          value={formatPct(energy.shortage_probability, true, 1)}
          sub="P(Demand > Capacity)"
          accent={shortageAccent}
        />
        <MetricTile
          label="Predicted Peak Shortage"
          value={`${formatNumber(energy.predicted_shortage_mw, 1)} MW`}
          sub={energy.predicted_shortage_mw > 0 ? 'Peaker reserve deficit' : 'Adequate peak margin'}
          accent={energy.predicted_shortage_mw > 0 ? 'danger' : 'success'}
        />
        <MetricTile
          label="Renewable Contribution"
          value={`${formatNumber(energy.renewable_contribution_mw, 1)} MW`}
          sub={`95% CI: [${formatNumber(energy.demand_ci_low, 0)}, ${formatNumber(energy.demand_ci_high, 0)}] MW`}
          accent="success"
          icon={<Leaf className="w-3.5 h-3.5 text-[#00E5A0]" />}
        />
      </div>

      {/* Controls + 24h Curve */}
      <div className="space-y-4">
        <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100 uppercase tracking-wider">
            <Sliders className="w-4 h-4 text-[#EA580C]" />
            <span>Grid & Load Drivers</span>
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
            label="Residential Buildings"
            value={parameters.residential_buildings}
            min={100}
            max={50000}
            step={50}
            onChange={(v) => updateParameters({ residential_buildings: v })}
          />
          <SliderControl
            label="Commercial Buildings"
            value={parameters.commercial_buildings}
            min={20}
            max={10000}
            step={10}
            onChange={(v) => updateParameters({ commercial_buildings: v })}
          />
          <SliderControl
            label="Industrial Baseload"
            value={parameters.industrial_demand_mw}
            min={10}
            max={2000}
            step={5}
            unit="MW"
            onChange={(v) => updateParameters({ industrial_demand_mw: v })}
          />
          <SliderControl
            label="Ambient Temperature"
            value={parameters.temperature_c}
            min={-15}
            max={55}
            step={0.5}
            unit="°C"
            onChange={(v) => updateParameters({ temperature_c: v })}
            hint="Cooling degree load rises above 22°C; heating below 14°C"
          />
          <SliderControl
            label="Renewable Share"
            value={parameters.renewable_pct}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updateParameters({ renewable_pct: v })}
          />
          <SliderControl
            label="Power Grid Capacity"
            value={parameters.power_capacity_mw}
            min={50}
            max={5000}
            step={10}
            unit="MW"
            onChange={(v) => updateParameters({ power_capacity_mw: v })}
          />
        </div>

        <div className="space-y-4">
          <ChartShell
            title="24-Hour Generation Capacity vs Total Demand & Renewable Curve"
            subtitle={`95% Student's t CI for Mean Hourly Demand: [${formatNumber(energy.demand_ci_low, 1)}, ${formatNumber(energy.demand_ci_high, 1)}] MW`}
            exportName="energy-24h-curve"
            height={260}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={energy.hourly_curve}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="hour" tick={{ fill: '#94A3B8', fontSize: 10 }} interval={3} minTickGap={16} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} unit=" MW" />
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
                <Area
                  type="monotone"
                  dataKey="demand"
                  name="Total Demand (MW)"
                  stroke="#EA580C"
                  fill="rgba(234, 88, 12, 0.16)"
                  strokeWidth={2.2}
                />
                <Area
                  type="monotone"
                  dataKey="renewable"
                  name="Renewable Generation (MW)"
                  stroke="#00E5A0"
                  fill="rgba(0, 229, 160, 0.18)"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="capacity"
                  name="Grid Capacity (MW)"
                  stroke="#FF4757"
                  strokeDasharray="6 4"
                  strokeWidth={2}
                  dot={false}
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
        <MathProofList proofs={energy.proofs} />
      </div>
    </div>
  );
}
