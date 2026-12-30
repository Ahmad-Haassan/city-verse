import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Check,
  Edit3,
  GitCompare,
  Layers,
  Play,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { DEFAULT_CITY_PARAMETERS, useCityStore } from '../store/useCityStore';
import { api } from '../services/api';
import { SliderControl } from '../components/SimControls';
import {
  ChartShell,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from '../charts/StatCharts';
import { formatNumber } from '../utils/format';
import type { CityParameters, SavedScenario } from '../types/cityverse';

interface ComparisonResponse {
  scenarios: SavedScenario[];
  best_performing_id: string;
  highest_risk_id: string;
  metrics_comparison: {
    name: string;
    id: string;
    city_health: number;
    risk_score: number;
    congestion_prob: number;
    energy_shortage_prob: number;
    water_shortage_prob: number;
    avg_aqi: number;
    resource_efficiency: number;
    improvement_vs_baseline_pct: number;
    uncertainty_margin_pct: number;
  }[];
}

export function ScenariosPage() {
  const liveParams = useCityStore((s) => s.parameters);
  const updateParameters = useCityStore((s) => s.updateParameters);

  const [draftParams, setDraftParams] = useState<CityParameters>(() => ({ ...liveParams }));
  const [scenarioName, setScenarioName] = useState('');
  const [scenarioDesc, setScenarioDesc] = useState('');
  const [saving, setSaving] = useState(false);

  const [scenarios, setScenarios] = useState<SavedScenario[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const [comparison, setComparison] = useState<ComparisonResponse | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const refreshScenarios = useCallback(async () => {
    setLoadingList(true);
    setError(null);
    try {
      const list = await api.listScenarios();
      setScenarios(list);
      setSelectedIds((prev) => {
        if (prev.length > 0) return prev.filter((id) => list.some((s) => s.id === id));
        return list.slice(0, 3).map((s) => s.id);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load scenarios');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void refreshScenarios();
  }, [refreshScenarios]);

  const patchDraft = (patch: Partial<CityParameters>) => {
    setDraftParams((prev) => ({ ...prev, ...patch }));
  };

  const applyPreset = (label: string, patchFn: (p: CityParameters) => Partial<CityParameters>) => {
    setDraftParams((prev) => ({ ...prev, ...patchFn(prev) }));
    if (!scenarioName.trim()) {
      setScenarioName(label);
    }
  };

  const handleCreateScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = scenarioName.trim();
    if (!trimmed) {
      setError('Please enter a scenario name before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await api.createScenario(trimmed, scenarioDesc.trim(), draftParams);
      setScenarioName('');
      setScenarioDesc('');
      await refreshScenarios();
      setSelectedIds((prev) => (prev.includes(created.id) ? prev : [...prev.slice(-4), created.id]));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save scenario');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadIntoTwin = (sc: SavedScenario) => {
    setDraftParams({ ...sc.parameters });
    updateParameters(sc.parameters, true);
  };

  const handleStartRename = (sc: SavedScenario) => {
    setEditingId(sc.id);
    setEditName(sc.name);
  };

  const handleConfirmRename = async (id: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    setError(null);
    try {
      await api.renameScenario(id, trimmed);
      setEditingId(null);
      await refreshScenarios();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename scenario');
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await api.deleteScenario(id);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      await refreshScenarios();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete scenario');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 6) return prev;
      return [...prev, id];
    });
  };

  const handleCompare = async () => {
    if (selectedIds.length === 0) {
      setError('Select at least one saved scenario to compare.');
      return;
    }
    setComparing(true);
    setError(null);
    try {
      const res = await api.compareScenarios(selectedIds);
      setComparison(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compare scenarios');
    } finally {
      setComparing(false);
    }
  };

  const bestRow = comparison?.metrics_comparison.find((m) => m.id === comparison.best_performing_id);
  const highestRiskRow = comparison?.metrics_comparison.find((m) => m.id === comparison.highest_risk_id);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#EA580C]" />
            <h2 className="text-lg font-bold text-slate-100">What-If Scenario Simulator &amp; Comparator</h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Build multi-parameter urban policy packages, save snapshots to SQLite, and benchmark side-by-side performance &amp; uncertainty.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDraftParams({ ...DEFAULT_CITY_PARAMETERS })}
          className="px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs text-slate-300"
        >
          Reset Draft to Baseline
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-[#FF4757]/10 border border-[#FF4757]/35 px-3.5 py-2.5 text-xs text-[#FF4757]">
          {error}
        </div>
      )}

      {/* Builder + Save Form */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Quick Policy &amp; Stress Modifiers
            </h3>
            <button
              type="button"
              onClick={() => updateParameters(draftParams, true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EA580C]/15 hover:bg-[#EA580C]/25 border border-[#EA580C]/40 text-[11px] font-semibold text-[#EA580C]"
            >
              <Play className="w-3 h-3" />
              Preview Draft in Live 3D Twin
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                applyPreset('+20% Population Growth', (p) => ({
                  population: Math.min(5000000, Math.round(p.population * 1.2)),
                }))
              }
              className="px-2.5 py-1.5 rounded-lg bg-[#050B14]/80 hover:bg-[#EA580C]/15 border border-slate-700 hover:border-[#EA580C]/40 text-xs text-slate-200"
            >
              +20% Population
            </button>
            <button
              type="button"
              onClick={() =>
                applyPreset('+35% Traffic Surge', (p) => ({
                  vehicle_count: Math.min(200000, Math.round(p.vehicle_count * 1.35)),
                }))
              }
              className="px-2.5 py-1.5 rounded-lg bg-[#050B14]/80 hover:bg-[#FFB547]/15 border border-slate-700 hover:border-[#FFB547]/40 text-xs text-slate-200"
            >
              +35% Traffic
            </button>
            <button
              type="button"
              onClick={() =>
                applyPreset('+5°C Extreme Warming', (p) => ({
                  temperature_c: Math.min(55, Number((p.temperature_c + 5).toFixed(1))),
                }))
              }
              className="px-2.5 py-1.5 rounded-lg bg-[#050B14]/80 hover:bg-[#FF4757]/15 border border-slate-700 hover:border-[#FF4757]/40 text-xs text-slate-200"
            >
              +5°C Temp
            </button>
            <button
              type="button"
              onClick={() =>
                applyPreset('60% Clean Renewables', () => ({
                  renewable_pct: 60,
                }))
              }
              className="px-2.5 py-1.5 rounded-lg bg-[#050B14]/80 hover:bg-[#00E5A0]/15 border border-slate-700 hover:border-[#00E5A0]/40 text-xs text-slate-200"
            >
              60% Renewables
            </button>
            <button
              type="button"
              onClick={() =>
                applyPreset('-25% Industrial Emissions', (p) => ({
                  industrial_emissions_factor: Math.max(
                    0.1,
                    Number((p.industrial_emissions_factor * 0.75).toFixed(2))
                  ),
                }))
              }
              className="px-2.5 py-1.5 rounded-lg bg-[#050B14]/80 hover:bg-[#00E5A0]/15 border border-slate-700 hover:border-[#00E5A0]/40 text-xs text-slate-200"
            >
              -25% Industrial Emissions
            </button>
            <button
              type="button"
              onClick={() =>
                applyPreset('+15% Green Canopy', (p) => ({
                  green_space_pct: Math.min(65, Number((p.green_space_pct + 15).toFixed(1))),
                }))
              }
              className="px-2.5 py-1.5 rounded-lg bg-[#050B14]/80 hover:bg-[#00E5A0]/15 border border-slate-700 hover:border-[#00E5A0]/40 text-xs text-slate-200"
            >
              +15% Green Space
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-3 pt-1">
            <SliderControl
              label="Population"
              value={draftParams.population}
              min={10000}
              max={5000000}
              step={5000}
              onChange={(v) => patchDraft({ population: v })}
            />
            <SliderControl
              label="Active Vehicles"
              value={draftParams.vehicle_count}
              min={1000}
              max={200000}
              step={500}
              unit="veh"
              onChange={(v) => patchDraft({ vehicle_count: v })}
            />
            <SliderControl
              label="Temperature"
              value={draftParams.temperature_c}
              min={-15}
              max={55}
              step={0.5}
              unit="°C"
              onChange={(v) => patchDraft({ temperature_c: v })}
            />
            <SliderControl
              label="Renewable Share"
              value={draftParams.renewable_pct}
              min={0}
              max={100}
              step={1}
              unit="%"
              onChange={(v) => patchDraft({ renewable_pct: v })}
            />
            <SliderControl
              label="Power Capacity"
              value={draftParams.power_capacity_mw}
              min={50}
              max={5000}
              step={10}
              unit="MW"
              onChange={(v) => patchDraft({ power_capacity_mw: v })}
            />
            <SliderControl
              label="Industrial Emissions"
              value={draftParams.industrial_emissions_factor}
              min={0.1}
              max={3.0}
              step={0.05}
              unit="×"
              onChange={(v) => patchDraft({ industrial_emissions_factor: v })}
            />
            <SliderControl
              label="Green Space"
              value={draftParams.green_space_pct}
              min={1}
              max={65}
              step={0.5}
              unit="%"
              onChange={(v) => patchDraft({ green_space_pct: v })}
            />
            <SliderControl
              label="Water Supply"
              value={draftParams.water_supply_ml_day}
              min={10}
              max={1000}
              step={1}
              unit="ML/d"
              onChange={(v) => patchDraft({ water_supply_ml_day: v })}
            />
          </div>
        </div>

        {/* Save Scenario Form + Saved List */}
        <div className="xl:col-span-5 space-y-4">
          <form
            onSubmit={handleCreateScenario}
            className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
              <Plus className="w-4 h-4 text-[#00E5A0]" />
              <span>Save Draft as Scenario</span>
            </div>
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario name (e.g. Green Transit 2035)"
              maxLength={80}
              className="w-full rounded-lg bg-[#050B14]/80 border border-slate-700/80 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#EA580C]"
            />
            <textarea
              value={scenarioDesc}
              onChange={(e) => setScenarioDesc(e.target.value)}
              placeholder="Policy assumptions or stress parameters…"
              rows={2}
              className="w-full rounded-lg bg-[#050B14]/80 border border-slate-700/80 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#EA580C]"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#00E5A0]/15 hover:bg-[#00E5A0]/25 border border-[#00E5A0]/40 text-xs font-semibold text-[#00E5A0] transition-colors disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving Scenario…' : 'Save Scenario Snapshot'}
            </button>
          </form>

          {/* Saved Scenarios List */}
          <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Saved Scenarios ({scenarios.length})
              </span>
              <button
                type="button"
                onClick={handleCompare}
                disabled={comparing || selectedIds.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DC2626]/20 hover:bg-[#DC2626]/30 border border-[#DC2626]/50 text-xs font-semibold text-[#EF4444] disabled:opacity-50"
              >
                <GitCompare className="w-3.5 h-3.5" />
                {comparing ? 'Comparing…' : `Compare (${selectedIds.length})`}
              </button>
            </div>

            {loadingList ? (
              <div className="text-xs text-slate-400 py-4 text-center">Loading saved scenarios…</div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {scenarios.map((sc) => {
                  const checked = selectedIds.includes(sc.id);
                  const isEditing = editingId === sc.id;
                  return (
                    <div
                      key={sc.id}
                      className={`rounded-lg border p-2.5 text-xs space-y-1.5 transition-colors ${
                        checked
                          ? 'bg-[#EA580C]/5 border-[#EA580C]/40'
                          : 'bg-[#050B14]/70 border-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelect(sc.id)}
                            className="rounded border-slate-600 bg-slate-900 text-[#EA580C]"
                          />
                          {isEditing ? (
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="flex-1 bg-[#0B1424] border border-[#EA580C]/50 rounded px-2 py-0.5 text-xs text-slate-100"
                            />
                          ) : (
                            <span className="font-semibold text-slate-100 truncate">{sc.name}</span>
                          )}
                        </label>

                        <div className="flex items-center gap-1 shrink-0">
                          {isEditing ? (
                            <button
                              type="button"
                              onClick={() => void handleConfirmRename(sc.id)}
                              title="Save rename"
                              className="p-1 rounded text-[#00E5A0] hover:bg-white/5"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStartRename(sc)}
                              title="Rename scenario"
                              className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-white/5"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleLoadIntoTwin(sc)}
                            title="Load into Live Twin"
                            className="px-2 py-0.5 rounded bg-[#EA580C]/15 text-[#EA580C] hover:bg-[#EA580C]/25 text-[10px] font-semibold"
                          >
                            Load
                          </button>
                          {sc.id !== 'baseline-city' && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(sc.id)}
                              title="Delete scenario"
                              className="p-1 rounded text-slate-400 hover:text-[#FF4757] hover:bg-white/5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {sc.description && (
                        <p className="text-[11px] text-slate-400 line-clamp-2 pl-6">{sc.description}</p>
                      )}
                      {sc.summary && (
                        <div className="flex flex-wrap gap-2 pl-6 text-[10px] font-mono text-slate-400">
                          <span>Health: {formatNumber(sc.summary.city_health_score, 1)}</span>
                          <span>• Risk: {formatNumber(sc.summary.overall_risk_score, 1)}</span>
                          <span>• AQI: {formatNumber(sc.summary.avg_aqi, 1)}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Scenario Comparison Section */}
      {comparison && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bestRow && (
              <div className="rounded-xl bg-[#00E5A0]/10 border border-[#00E5A0]/35 p-3.5 flex items-start gap-2.5 text-xs">
                <Award className="w-4 h-4 text-[#00E5A0] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[#00E5A0]">
                    Best-Performing Scenario: {bestRow.name}
                  </div>
                  <div className="text-slate-300 mt-0.5 font-mono">
                    Health {formatNumber(bestRow.city_health, 1)} • Improvement{' '}
                    {bestRow.improvement_vs_baseline_pct >= 0 ? '+' : ''}
                    {formatNumber(bestRow.improvement_vs_baseline_pct, 2)}% • Resource Eff{' '}
                    {formatNumber(bestRow.resource_efficiency, 1)}%
                  </div>
                </div>
              </div>
            )}
            {highestRiskRow && (
              <div className="rounded-xl bg-[#FF4757]/10 border border-[#FF4757]/35 p-3.5 flex items-start gap-2.5 text-xs">
                <ShieldAlert className="w-4 h-4 text-[#FF4757] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[#FF4757]">
                    Highest-Risk Scenario: {highestRiskRow.name}
                  </div>
                  <div className="text-slate-300 mt-0.5 font-mono">
                    Risk Score {formatNumber(highestRiskRow.risk_score, 1)} • Congestion{' '}
                    {formatNumber(highestRiskRow.congestion_prob, 1)}% • AQI{' '}
                    {formatNumber(highestRiskRow.avg_aqi, 1)}
                  </div>
                </div>
              </div>
            )}
          </div>

          <ChartShell
            title="Side-by-Side Scenario Comparison (Health, Risk, Resource Efficiency & AQI)"
            subtitle="Computed live via backend NumPy/SciPy simulation engine"
            exportName="scenarios-comparison"
            height={280}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparison.metrics_comparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 10 }} />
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
                <Bar dataKey="city_health" name="City Health" fill="#00E5A0" radius={[3, 3, 0, 0]} />
                <Bar dataKey="risk_score" name="Risk Score" fill="#FF4757" radius={[3, 3, 0, 0]} />
                <Bar
                  dataKey="resource_efficiency"
                  name="Resource Efficiency (%)"
                  fill="#EA580C"
                  radius={[3, 3, 0, 0]}
                />
                <Bar dataKey="avg_aqi" name="Average AQI" fill="#FFB547" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartShell>

          {/* Detailed Comparison Table */}
          <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5">Scenario</th>
                  <th className="px-3 py-2.5">Health</th>
                  <th className="px-3 py-2.5">Risk</th>
                  <th className="px-3 py-2.5">Resource Eff.</th>
                  <th className="px-3 py-2.5">vs Baseline</th>
                  <th className="px-3 py-2.5">Uncertainty (±%)</th>
                  <th className="px-3 py-2.5">Congestion</th>
                  <th className="px-3 py-2.5">Energy Short.</th>
                  <th className="px-3 py-2.5">Water Short.</th>
                  <th className="px-3 py-2.5">Avg AQI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {comparison.metrics_comparison.map((row) => {
                  const isBest = row.id === comparison.best_performing_id;
                  const isHighRisk = row.id === comparison.highest_risk_id;
                  return (
                    <tr key={row.id} className="hover:bg-white/[0.02]">
                      <td className="px-3.5 py-2.5 font-sans font-semibold text-slate-100">
                        <span>{row.name}</span>
                        {isBest && (
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[#00E5A0]/15 text-[#00E5A0]">
                            Best
                          </span>
                        )}
                        {isHighRisk && (
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[#FF4757]/15 text-[#FF4757]">
                            Highest Risk
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[#00E5A0]">{formatNumber(row.city_health, 1)}</td>
                      <td className="px-3 py-2.5 text-[#FF4757]">{formatNumber(row.risk_score, 1)}</td>
                      <td className="px-3 py-2.5 text-[#EA580C]">{formatNumber(row.resource_efficiency, 1)}%</td>
                      <td
                        className={`px-3 py-2.5 ${
                          row.improvement_vs_baseline_pct >= 0 ? 'text-[#00E5A0]' : 'text-[#FF4757]'
                        }`}
                      >
                        {row.improvement_vs_baseline_pct >= 0 ? '+' : ''}
                        {formatNumber(row.improvement_vs_baseline_pct, 2)}%
                      </td>
                      <td className="px-3 py-2.5 text-[#EF4444]">±{formatNumber(row.uncertainty_margin_pct, 2)}%</td>
                      <td className="px-3 py-2.5 text-slate-200">{formatNumber(row.congestion_prob, 1)}%</td>
                      <td className="px-3 py-2.5 text-slate-200">{formatNumber(row.energy_shortage_prob, 1)}%</td>
                      <td className="px-3 py-2.5 text-slate-200">{formatNumber(row.water_shortage_prob, 1)}%</td>
                      <td className="px-3 py-2.5 text-slate-200">{formatNumber(row.avg_aqi, 1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
