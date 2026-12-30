import { Building2, Calendar, Droplets, Info, Sliders, Users, Zap } from 'lucide-react';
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
import { formatInt, formatNumber } from '../utils/format';

const HORIZON_PRESETS = [1, 5, 10, 20] as const;

export function PopulationModule() {
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);
  const simLoading = useCityStore((s) => s.simLoading);
  const updateParameters = useCityStore((s) => s.updateParameters);

  const pop = simulation?.population;

  if (!pop) {
    return (
      <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-6 text-sm text-slate-400">
        Loading demographic projection telemetry…
      </div>
    );
  }

  const chartData = pop.timeline.map((pt) => ({
    ...pt,
    yearLabel: `Yr ${pt.year}`,
    ci_range: [pt.ci_low, pt.ci_high] as [number, number],
  }));

  const latestPoint = pop.timeline[pop.timeline.length - 1];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#EA580C]" />
            <h2 className="text-lg font-bold text-slate-100">Population & Urban Growth Forecast</h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Compound demographic trajectory, 95% propagated horizon confidence bands, housing deficit, and future utility scaling.
          </p>
        </div>
        {simLoading && (
          <span className="text-[11px] font-mono text-[#EA580C] bg-[#EA580C]/10 border border-[#EA580C]/30 px-2.5 py-1 rounded-full">
            Projecting…
          </span>
        )}
      </div>

      {/* Interactive Horizon Timeline Selector */}
      <div className="rounded-xl bg-[#0B1424]/80 border border-[#DC2626]/30 p-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#EF4444]" />
          <div>
            <div className="text-xs font-semibold text-slate-100">
              Forecast Horizon Timeline ({parameters.forecast_years}-Year Projection)
            </div>
            <div className="text-[11px] text-slate-400">
              Select a milestone horizon or scrub any year between 1 and 20
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {HORIZON_PRESETS.map((yr) => {
            const active = parameters.forecast_years === yr;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => updateParameters({ forecast_years: yr }, true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors border ${
                  active
                    ? 'bg-[#DC2626]/25 text-[#EF4444] border-[#DC2626]/60'
                    : 'bg-[#050B14]/70 text-slate-300 border-slate-700/80 hover:border-[#EA580C]/40'
                }`}
              >
                {yr} {yr === 1 ? 'Year' : 'Years'}
              </button>
            );
          })}
        </div>
      </div>

      {/* Output Metric Tiles */}
      <div className="grid grid-cols-2 gap-3">
        <MetricTile
          label={`Projected Population (+${parameters.forecast_years}y)`}
          value={formatInt(pop.projected_population)}
          sub={`Net growth: ${pop.growth_rate_pct >= 0 ? '+' : ''}${formatNumber(pop.growth_rate_pct, 2)}% / yr`}
          accent="cyan"
          icon={<Users className="w-3.5 h-3.5 text-[#EA580C]" />}
        />
        <MetricTile
          label="Housing Demand vs Deficit"
          value={`${formatInt(pop.housing_demand_units)} units`}
          sub={
            pop.housing_deficit > 0
              ? `Deficit: ${formatInt(pop.housing_deficit)} units`
              : 'Surplus housing stock'
          }
          accent={pop.housing_deficit > 0 ? 'danger' : 'success'}
          icon={<Building2 className="w-3.5 h-3.5 text-[#FFB547]" />}
        />
        <MetricTile
          label="Urban Density"
          value={`${formatInt(pop.population_density_per_km2)} / km²`}
          sub="250 km² metro footprint"
          accent="purple"
        />
        <MetricTile
          label="Future Energy Need"
          value={`${formatNumber(pop.future_energy_mw, 0)} MW`}
          sub="Scaled by demographic trajectory"
          accent="warning"
          icon={<Zap className="w-3.5 h-3.5 text-[#FFB547]" />}
        />
        <MetricTile
          label="Future Water Need"
          value={`${formatNumber(pop.future_water_ml, 1)} ML/d`}
          sub="Proportional municipal scaling"
          accent="cyan"
          icon={<Droplets className="w-3.5 h-3.5 text-[#EA580C]" />}
        />
        <MetricTile
          label="Horizon 95% CI Band"
          value={
            latestPoint
              ? `${formatInt(latestPoint.ci_low)} – ${formatInt(latestPoint.ci_high)}`
              : '—'
          }
          sub="±1.96·σ_r·√t uncertainty envelope"
          accent="success"
        />
      </div>

      {/* Controls + Chart */}
      <div className="space-y-4">
        <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100 uppercase tracking-wider">
            <Sliders className="w-4 h-4 text-[#EA580C]" />
            <span>Demographic & Housing Inputs</span>
          </div>
          <SliderControl
            label="Base Population"
            value={parameters.population}
            min={10000}
            max={5000000}
            step={5000}
            onChange={(v) => updateParameters({ population: v })}
          />
          <SliderControl
            label="Birth Rate (per 1,000)"
            value={parameters.birth_rate_per_1000}
            min={1}
            max={50}
            step={0.1}
            unit="‰"
            onChange={(v) => updateParameters({ birth_rate_per_1000: v })}
          />
          <SliderControl
            label="Death Rate (per 1,000)"
            value={parameters.death_rate_per_1000}
            min={1}
            max={40}
            step={0.1}
            unit="‰"
            onChange={(v) => updateParameters({ death_rate_per_1000: v })}
          />
          <SliderControl
            label="Net Migration (per 1,000)"
            value={parameters.migration_rate_per_1000}
            min={-30}
            max={60}
            step={0.1}
            unit="‰"
            onChange={(v) => updateParameters({ migration_rate_per_1000: v })}
          />
          <SliderControl
            label="Housing Stock Capacity"
            value={parameters.housing_capacity}
            min={5000}
            max={2000000}
            step={1000}
            unit="units"
            onChange={(v) => updateParameters({ housing_capacity: v })}
          />
          <SliderControl
            label="Forecast Horizon"
            value={parameters.forecast_years}
            min={1}
            max={20}
            step={1}
            unit="yrs"
            onChange={(v) => updateParameters({ forecast_years: v })}
          />
        </div>

        <div className="space-y-4">
          <ChartShell
            title={`Population Forecast Trajectory with 95% Confidence Band (${parameters.forecast_years} Years)`}
            subtitle="Shaded purple band shows ±1.96·σ_r·√t demographic uncertainty envelope"
            exportName="population-forecast-ci"
            height={285}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="yearLabel" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                <YAxis
                  tick={{ fill: '#94A3B8', fontSize: 10 }}
                  tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
                  domain={['auto', 'auto']}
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
                <Area
                  type="monotone"
                  dataKey="ci_range"
                  name="95% Confidence Interval"
                  stroke="rgba(167, 139, 250, 0.45)"
                  fill="rgba(220, 38, 38, 0.24)"
                />
                <Line
                  type="monotone"
                  dataKey="population"
                  name="Projected Population"
                  stroke="#EA580C"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#EA580C' }}
                />
                <Line
                  type="monotone"
                  dataKey="ci_high"
                  name="Upper 95% CI"
                  stroke="#EF4444"
                  strokeDasharray="4 3"
                  strokeWidth={1.2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="ci_low"
                  name="Lower 95% CI"
                  stroke="#EF4444"
                  strokeDasharray="4 3"
                  strokeWidth={1.2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartShell>

          {/* Transparent Model Assumptions */}
          <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <Info className="w-4 h-4 text-[#EA580C]" />
              <span>Explicit Model Assumptions</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
              {pop.assumptions.map((assumption, idx) => (
                <li key={idx} className="leading-relaxed">
                  {assumption}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Mathematical Proofs */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Step-by-Step Mathematical Proofs
        </h3>
        <MathProofList proofs={pop.proofs} />
      </div>
    </div>
  );
}
