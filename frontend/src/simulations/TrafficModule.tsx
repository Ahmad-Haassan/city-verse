import { useState } from 'react';
import { Activity, AlertTriangle, Car, Clock, Gauge, GitCompare, Sliders } from 'lucide-react';
import { useCityStore } from '../store/useCityStore';
import { api } from '../services/api';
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
import { formatInt, formatNumber, formatPct } from '../utils/format';
import type { MathProof } from '../types/cityverse';

interface SignalComparisonResult {
  current: {
    signal_duration_sec: number;
    congestion_probability: number;
    estimated_travel_time_min: number;
    traffic_flow_rate_vph: number;
    delay_probability: number;
  };
  alternative: {
    signal_duration_sec: number;
    congestion_probability: number;
    estimated_travel_time_min: number;
    traffic_flow_rate_vph: number;
    delay_probability: number;
  };
  deltas: {
    congestion_change_pct_pts: number;
    travel_time_change_min: number;
    flow_change_vph: number;
  };
  reasoning: string;
  proofs: MathProof[];
}

export function TrafficModule() {
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);
  const simLoading = useCityStore((s) => s.simLoading);
  const updateParameters = useCityStore((s) => s.updateParameters);

  const [altSignal, setAltSignal] = useState<number>(60);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<SignalComparisonResult | null>(null);

  const traffic = simulation?.traffic;

  const handleCompareSignal = async () => {
    setComparing(true);
    setCompareError(null);
    try {
      const res = await api.compareTrafficSignal(parameters, altSignal);
      setComparison(res);
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : 'Failed to compare signal timing');
    } finally {
      setComparing(false);
    }
  };

  if (!traffic) {
    return (
      <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-6 text-sm text-slate-400">
        Loading traffic simulation telemetry…
      </div>
    );
  }

  const congAccent =
    traffic.congestion_probability >= 0.65
      ? 'danger'
      : traffic.congestion_probability >= 0.38
        ? 'warning'
        : 'success';

  const utilAccent =
    traffic.road_utilization_pct >= 90
      ? 'danger'
      : traffic.road_utilization_pct >= 72
        ? 'warning'
        : 'cyan';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Car className="w-5 h-5 text-[#EA580C]" />
            <h2 className="text-lg font-bold text-slate-100">Traffic & Mobility Flow Intelligence</h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Corridor saturation z-scores, binomial incident compounding, descriptive speed statistics, and OLS diurnal regression.
          </p>
        </div>
        {simLoading && (
          <span className="text-[11px] font-mono text-[#EA580C] bg-[#EA580C]/10 border border-[#EA580C]/30 px-2.5 py-1 rounded-full">
            Recalculating…
          </span>
        )}
      </div>

      {/* Output Metric Tiles */}
      <div className="grid grid-cols-2 gap-3">
        <MetricTile
          label="Estimated Travel Time"
          value={`${formatNumber(traffic.estimated_travel_time_min, 1)} min`}
          sub="15 km arterial + signal dwell"
          accent="cyan"
          icon={<Clock className="w-3.5 h-3.5 text-[#EA580C]" />}
        />
        <MetricTile
          label="Congestion Probability"
          value={formatPct(traffic.congestion_probability, true, 1)}
          sub="Normal tail + 3-segment incident"
          accent={congAccent}
          icon={<AlertTriangle className="w-3.5 h-3.5 text-[#FFB547]" />}
        />
        <MetricTile
          label="Traffic Flow Rate"
          value={`${formatInt(traffic.traffic_flow_rate_vph)} veh/h`}
          sub={`OLS pred: ${formatInt(traffic.predicted_traffic_demand)} veh/h`}
          accent="success"
          icon={<Activity className="w-3.5 h-3.5 text-[#00E5A0]" />}
        />
        <MetricTile
          label="Road Utilization"
          value={formatPct(traffic.road_utilization_pct, false, 1)}
          sub="Threshold saturation: 78%"
          accent={utilAccent}
          icon={<Gauge className="w-3.5 h-3.5 text-[#EF4444]" />}
        />
        <MetricTile
          label="Compound Delay Prob"
          value={formatPct(traffic.delay_probability, true, 1)}
          sub="P(Congestion ∪ Incident)"
          accent={traffic.delay_probability >= 0.6 ? 'danger' : 'warning'}
        />
        <MetricTile
          label="Speed Mean / Med / Mode"
          value={`${formatNumber(traffic.speed_mean, 1)} / ${formatNumber(traffic.speed_median, 1)} / ${formatNumber(traffic.speed_mode, 0)}`}
          sub={`SD: ${formatNumber(traffic.speed_std, 2)} km/h (Var ${formatNumber(traffic.speed_variance, 1)})`}
          accent="purple"
        />
      </div>

      {/* Interactive Controls + Signal Before/After Comparison */}
      <div className="space-y-4">
        <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100 uppercase tracking-wider">
            <Sliders className="w-4 h-4 text-[#EA580C]" />
            <span>Corridor Parameters</span>
          </div>
          <SliderControl
            label="Active Vehicles"
            value={parameters.vehicle_count}
            min={1000}
            max={200000}
            step={500}
            unit="veh"
            onChange={(v) => updateParameters({ vehicle_count: v })}
          />
          <SliderControl
            label="Base Vehicle Speed"
            value={parameters.avg_vehicle_speed}
            min={5}
            max={120}
            step={1}
            unit="km/h"
            onChange={(v) => updateParameters({ avg_vehicle_speed: v })}
          />
          <SliderControl
            label="Road Capacity"
            value={parameters.road_capacity}
            min={5000}
            max={250000}
            step={1000}
            unit="veh"
            onChange={(v) => updateParameters({ road_capacity: v })}
          />
          <SliderControl
            label="Traffic Density Index"
            value={parameters.traffic_density}
            min={0.05}
            max={1.5}
            step={0.01}
            onChange={(v) => updateParameters({ traffic_density: v })}
            hint="1.0 = nominal lane saturation, >1.0 = congested platoon"
          />
          <SliderControl
            label="Signal Cycle Duration"
            value={parameters.signal_duration_sec}
            min={10}
            max={150}
            step={1}
            unit="sec"
            onChange={(v) => updateParameters({ signal_duration_sec: v })}
            hint="Equilibrium cycle near 45s minimizes queue penalty"
          />
          <SliderControl
            label="Time of Day (Hour)"
            value={parameters.time_of_day_hour}
            min={0}
            max={23}
            step={1}
            unit=":00"
            onChange={(v) => updateParameters({ time_of_day_hour: v })}
          />
          <SliderControl
            label="Incident Probability"
            value={parameters.incident_probability}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => updateParameters({ incident_probability: v })}
            hint="Probability of a disruption across arterial corridors"
          />
        </div>

        {/* Chart + Signal Comparison */}
        <div className="space-y-4">
          <ChartShell
            title="24-Hour Traffic Flow vs OLS Predicted Demand & Congestion"
            subtitle={`Linear regression: y = ${formatNumber(traffic.regression_slope, 2)}·hour + ${formatNumber(traffic.regression_intercept, 1)} (Pearson r = ${formatNumber(traffic.correlation_r, 3)})`}
            exportName="traffic-hourly-profile"
            height={250}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={traffic.hourly_profile}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="hour" tick={{ fill: '#94A3B8', fontSize: 10 }} interval={3} minTickGap={16} />
                <YAxis yAxisId="left" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fill: '#FFB547', fontSize: 10 }}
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
                  dataKey="flow"
                  name="Flow Rate (veh/h)"
                  fill="#EA580C"
                  fillOpacity={0.78}
                  radius={[3, 3, 0, 0]}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="predicted"
                  name="OLS Predicted Trend (veh/h)"
                  stroke="#EF4444"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="congestion"
                  name="Congestion (%)"
                  stroke="#FFB547"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartShell>

          {/* Unique Feature: Traffic Signal Duration Before/After Comparison */}
          <div className="rounded-xl bg-[#0B1424]/80 border border-[#EA580C]/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-[#EA580C]" />
                <h3 className="text-sm font-semibold text-slate-100">
                  Traffic Signal Duration Before / After Comparison
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Current: {parameters.signal_duration_sec}s
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="sm:col-span-2">
                <SliderControl
                  label="Alternative Signal Duration"
                  value={altSignal}
                  min={10}
                  max={150}
                  step={1}
                  unit="sec"
                  onChange={setAltSignal}
                  hint="Test an alternative cycle timing against the live signal duration via backend API"
                />
              </div>
              <button
                type="button"
                onClick={handleCompareSignal}
                disabled={comparing}
                className="w-full py-2 px-3 rounded-lg bg-[#EA580C]/15 hover:bg-[#EA580C]/25 border border-[#EA580C]/40 text-xs font-semibold text-[#EA580C] transition-colors disabled:opacity-50"
              >
                {comparing ? 'Comparing…' : 'Compare Signal Timing'}
              </button>
            </div>

            {compareError && (
              <div className="text-xs text-[#FF4757] bg-[#FF4757]/10 border border-[#FF4757]/30 rounded-lg px-3 py-2">
                {compareError}
              </div>
            )}

            {comparison && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-[#050B14]/75 border border-slate-800 p-3 space-y-1.5">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                      Before (Current: {comparison.current.signal_duration_sec}s)
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Congestion Prob:</span>
                      <span className="font-mono text-slate-100">
                        {formatPct(comparison.current.congestion_probability, true, 1)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Travel Time:</span>
                      <span className="font-mono text-slate-100">
                        {formatNumber(comparison.current.estimated_travel_time_min, 2)} min
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Flow Rate:</span>
                      <span className="font-mono text-slate-100">
                        {formatInt(comparison.current.traffic_flow_rate_vph)} veh/h
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#050B14]/75 border border-[#DC2626]/40 p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] uppercase tracking-wider text-[#EF4444] font-semibold">
                        After (Test: {comparison.alternative.signal_duration_sec}s)
                      </span>
                      <button
                        type="button"
                        onClick={() => updateParameters({ signal_duration_sec: comparison.alternative.signal_duration_sec }, true)}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#00E5A0]/15 text-[#00E5A0] border border-[#00E5A0]/30 hover:bg-[#00E5A0]/25"
                      >
                        Apply {comparison.alternative.signal_duration_sec}s
                      </button>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Congestion Prob:</span>
                      <span className="font-mono text-slate-100">
                        {formatPct(comparison.alternative.congestion_probability, true, 1)}{' '}
                        <span
                          className={
                            comparison.deltas.congestion_change_pct_pts <= 0
                              ? 'text-[#00E5A0]'
                              : 'text-[#FF4757]'
                          }
                        >
                          ({comparison.deltas.congestion_change_pct_pts >= 0 ? '+' : ''}
                          {formatNumber(comparison.deltas.congestion_change_pct_pts, 2)} pts)
                        </span>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Travel Time:</span>
                      <span className="font-mono text-slate-100">
                        {formatNumber(comparison.alternative.estimated_travel_time_min, 2)} min{' '}
                        <span
                          className={
                            comparison.deltas.travel_time_change_min <= 0
                              ? 'text-[#00E5A0]'
                              : 'text-[#FF4757]'
                          }
                        >
                          ({comparison.deltas.travel_time_change_min >= 0 ? '+' : ''}
                          {formatNumber(comparison.deltas.travel_time_change_min, 2)}m)
                        </span>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Flow Rate:</span>
                      <span className="font-mono text-slate-100">
                        {formatInt(comparison.alternative.traffic_flow_rate_vph)} veh/h{' '}
                        <span
                          className={
                            comparison.deltas.flow_change_vph >= 0
                              ? 'text-[#00E5A0]'
                              : 'text-[#FF4757]'
                          }
                        >
                          ({comparison.deltas.flow_change_vph >= 0 ? '+' : ''}
                          {formatNumber(comparison.deltas.flow_change_vph, 1)})
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-[#EA580C]/5 border border-[#EA580C]/20 px-3 py-2 text-xs text-slate-200 leading-relaxed">
                  <span className="font-semibold text-[#EA580C]">Mathematical Reasoning: </span>
                  {comparison.reasoning}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mathematical Proofs */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Step-by-Step Mathematical Proofs
        </h3>
        <MathProofList proofs={traffic.proofs} />
      </div>
    </div>
  );
}
