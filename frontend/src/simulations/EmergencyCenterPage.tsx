import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  CloudRain,
  Droplets,
  Flame,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  TrafficCone,
  Users,
  Wind,
  Zap,
} from 'lucide-react';
import { useCityStore } from '../store/useCityStore';
import { SliderControl, MetricTile } from '../components/SimControls';
import { formatInt, formatNumber, formatPct, riskBadgeColor } from '../utils/format';
import type { EmergencyEventType } from '../types/cityverse';

interface EventCardDef {
  type: EmergencyEventType;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const EMERGENCY_EVENTS: EventCardDef[] = [
  {
    type: 'none',
    label: 'Nominal (Clear)',
    subtitle: 'No synthetic emergency active',
    icon: ShieldCheck,
  },
  {
    type: 'heavy_rainfall',
    label: 'Heavy Rainfall',
    subtitle: 'Slows traffic, raises incidents, boosts inflow',
    icon: CloudRain,
  },
  {
    type: 'heatwave',
    label: 'Heatwave',
    subtitle: 'Thermal grid derating & HVAC/water surge',
    icon: Flame,
  },
  {
    type: 'electricity_shortage',
    label: 'Electricity Shortage',
    subtitle: 'Drops capacity & triggers signal fallback',
    icon: Zap,
  },
  {
    type: 'water_shortage',
    label: 'Water Shortage',
    subtitle: 'Cuts daily supply & reservoir reserves',
    icon: Droplets,
  },
  {
    type: 'traffic_disruption',
    label: 'Traffic Disruption',
    subtitle: 'Arterial lane closures & queue cascade',
    icon: TrafficCone,
  },
  {
    type: 'population_influx',
    label: 'Population Influx',
    subtitle: 'Sudden urban surge across utilities & roads',
    icon: Users,
  },
  {
    type: 'high_pollution',
    label: 'High Pollution',
    subtitle: 'Stagnant wind & elevated particulate load',
    icon: Wind,
  },
];

export function EmergencyCenterPage() {
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);
  const updateParameters = useCityStore((s) => s.updateParameters);

  const [playing, setPlaying] = useState(false);
  const [elapsedHours, setElapsedHours] = useState<number>(parameters.emergency_duration_hours);

  useEffect(() => {
    setElapsedHours(parameters.emergency_duration_hours);
  }, [parameters.emergency_duration_hours]);

  useEffect(() => {
    if (!playing) return;
    if (parameters.emergency_event === 'none') {
      setPlaying(false);
      return;
    }

    const timer = setInterval(() => {
      setElapsedHours((prev) => {
        const next = prev + 4 > 168 ? 4 : prev + 4;
        updateParameters({ emergency_duration_hours: next }, true);
        return next;
      });
    }, 1100);

    return () => clearInterval(timer);
  }, [playing, parameters.emergency_event, updateParameters]);

  const handleSelectEvent = (eventType: EmergencyEventType) => {
    if (eventType === 'none') {
      setPlaying(false);
    }
    updateParameters({ emergency_event: eventType }, true);
  };

  const handleResetTimeline = () => {
    setPlaying(false);
    setElapsedHours(1);
    updateParameters(
      {
        emergency_event: 'none',
        emergency_severity: 0.5,
        emergency_duration_hours: 12,
      },
      true
    );
  };

  const districtMetrics = simulation?.district_metrics ?? [];
  const risk = simulation?.risk;
  const energy = simulation?.energy;
  const water = simulation?.water;
  const traffic = simulation?.traffic;

  const affectedDistricts = districtMetrics.filter((d) => d.status !== 'optimal');

  return (
    <div className="space-y-5">
      {/* Educational Disclaimer Banner */}
      <div className="rounded-xl bg-[#FFB547]/10 border border-[#FFB547]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <AlertOctagon className="w-5 h-5 text-[#FFB547] shrink-0" />
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#FFB547]">
              Educational Urban Planning Simulation — Synthetic Emergency Stress Testing
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">
              All hazard curves, district impacts, and cascading probabilities are synthetic mathematical models for urban resilience planning.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#050B14]/80 border border-slate-700 text-slate-200">
          Active Event: {parameters.emergency_event.replace('_', ' ')}
        </span>
      </div>

      {/* Event Selector Grid */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Select Synthetic Emergency Event
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {EMERGENCY_EVENTS.map((ev) => {
            const Icon = ev.icon;
            const active = parameters.emergency_event === ev.type;
            return (
              <button
                key={ev.type}
                type="button"
                onClick={() => handleSelectEvent(ev.type)}
                className={`rounded-xl border p-3 text-left transition-all space-y-1.5 ${
                  active
                    ? ev.type === 'none'
                      ? 'bg-[#00E5A0]/15 border-[#00E5A0]/50'
                      : 'bg-[#FF4757]/15 border-[#FF4757]/55'
                    : 'bg-[#0B1424]/75 border-slate-800/80 hover:border-[#EA580C]/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Icon
                    className={`w-4 h-4 ${
                      active
                        ? ev.type === 'none'
                          ? 'text-[#00E5A0]'
                          : 'text-[#FF4757]'
                        : 'text-[#EA580C]'
                    }`}
                  />
                  {active && (
                    <span className="text-[10px] font-mono uppercase text-slate-100">Active</span>
                  )}
                </div>
                <div className="text-xs font-semibold text-slate-100">{ev.label}</div>
                <div className="text-[11px] text-slate-400 leading-snug">{ev.subtitle}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Severity, Duration & Timeline Playback Controls */}
      <div className="rounded-xl bg-[#0B1424]/80 border border-slate-800/80 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Stress Intensity &amp; Simulation Timeline
            </h3>
            <p className="text-[11px] text-slate-400">
              Animate elapsed duration (1–168h) to observe compounding grid, water, and corridor load pressure.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={parameters.emergency_event === 'none'}
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EA580C]/15 hover:bg-[#EA580C]/25 border border-[#EA580C]/40 text-xs font-semibold text-[#EA580C] disabled:opacity-40"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={handleResetTimeline}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <SliderControl
            label="Emergency Severity"
            value={Math.round(parameters.emergency_severity * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            onChange={(v) => updateParameters({ emergency_severity: Number((v / 100).toFixed(2)) })}
          />
          <SliderControl
            label="Elapsed / Event Duration"
            value={elapsedHours}
            min={1}
            max={168}
            step={1}
            unit="hrs"
            onChange={(v) => {
              setElapsedHours(v);
              updateParameters({ emergency_duration_hours: v });
            }}
          />
        </div>

        {/* Live Timeline Progress Bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-mono text-slate-400">
            <span>T + 1h</span>
            <span className="text-[#EA580C]">Elapsed: {elapsedHours}h / 168h</span>
            <span>7 Days (168h)</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#EA580C] via-[#DC2626] to-[#FF4757] transition-all duration-300"
              style={{ width: `${Math.min(100, (elapsedHours / 168) * 100)}%` }}
            />
          </div>
        </div>

        {simulation?.emergency_impact_summary && (
          <div className="rounded-lg bg-[#FF4757]/10 border border-[#FF4757]/30 px-3 py-2 text-xs text-slate-100 leading-relaxed">
            <span className="font-semibold text-[#FF4757]">Applied Stress Modifier: </span>
            {simulation.emergency_impact_summary}
          </div>
        )}
      </div>

      {/* Resource Demand Surge & Calculated Risk Probabilities */}
      {simulation && risk && energy && water && traffic && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricTile
            label="Composite City Risk"
            value={`${formatNumber(risk.overall_risk_score, 1)} / 100`}
            sub={risk.risk_classification}
            accent={risk.overall_risk_score >= 50 ? 'danger' : 'warning'}
          />
          <MetricTile
            label="Energy Demand / Shortage"
            value={`${formatInt(energy.total_demand_mw)} MW`}
            sub={`P(Shortage): ${formatPct(energy.shortage_probability, true, 1)}`}
            accent={energy.shortage_probability >= 0.25 ? 'danger' : 'cyan'}
          />
          <MetricTile
            label="Water Demand / Shortage"
            value={`${formatNumber(water.total_demand_ml, 1)} ML/d`}
            sub={`P(Shortage): ${formatPct(water.shortage_probability, true, 1)}`}
            accent={water.shortage_probability >= 0.25 ? 'danger' : 'cyan'}
          />
          <MetricTile
            label="Corridor Congestion"
            value={formatPct(traffic.congestion_probability, true, 1)}
            sub={`Travel: ${formatNumber(traffic.estimated_travel_time_min, 1)} min`}
            accent={traffic.congestion_probability >= 0.5 ? 'danger' : 'warning'}
          />
        </div>
      )}

      {/* Affected Districts & Planning Interventions */}
      <div className="space-y-4">
        <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
              <MapPin className="w-4 h-4 text-[#EA580C]" />
              <span>Affected Districts ({affectedDistricts.length} Elevated/Critical)</span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {districtMetrics.map((d) => (
              <div
                key={d.id}
                className="rounded-lg bg-[#050B14]/75 border border-slate-800 p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">{d.name}</span>
                  <span className={`text-[10px] uppercase px-2 py-0.5 rounded-full border ${riskBadgeColor(d.status)}`}>
                    {d.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1 font-mono text-[11px] text-slate-400">
                  <span>Risk: {formatNumber(d.risk_score, 1)}</span>
                  <span>Cong: {formatPct(d.traffic_congestion, true, 0)}</span>
                  <span>Grid: {formatNumber(d.energy_demand_mw, 0)} MW</span>
                  <span>AQI: {formatNumber(d.aqi, 0)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Recommended Planning Interventions
          </h3>
          <div className="space-y-2">
            {(risk?.interventions ?? []).map((item, idx) => (
              <div
                key={idx}
                className="rounded-lg bg-[#050B14]/75 border border-[#EA580C]/25 px-3 py-2.5 text-xs text-slate-200 leading-relaxed"
              >
                {item}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
