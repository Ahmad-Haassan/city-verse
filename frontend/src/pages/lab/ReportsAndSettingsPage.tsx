import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Info,
  Moon,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import { api } from '../../services/api';
import { DEFAULT_CITY_PARAMETERS, useCityStore } from '../../store/useCityStore';
import type { DatasetInfo, HealthWeights, ReportMetadata } from '../../types/cityverse';
import { downloadCsvFromObjects, formatNumber } from '../../utils/format';

const WEIGHT_LABELS: { key: keyof HealthWeights; label: string; color: string }[] = [
  { key: 'traffic', label: 'Traffic Mobility Weight', color: '#EA580C' },
  { key: 'energy', label: 'Energy Grid Weight', color: '#FFB547' },
  { key: 'water', label: 'Water Security Weight', color: '#F97316' },
  { key: 'environment', label: 'Air & Environment Weight', color: '#00E5A0' },
  { key: 'infrastructure', label: 'Infrastructure Resilience Weight', color: '#EF4444' },
];

export function ReportsPage() {
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);

  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [reports, setReports] = useState<ReportMetadata[]>([]);
  const [loadingReports, setLoadingReports] = useState<boolean>(false);

  const [title, setTitle] = useState<string>('CityVerse Statistical Urban Analysis Report');
  const [datasetId, setDatasetId] = useState<string>('');
  const [researchObjective, setResearchObjective] = useState<string>(
    'Evaluate urban system performance, probabilistic risk, and planning interventions across CityVerse districts.'
  );
  const [problemStatement, setProblemStatement] = useState<string>(
    'Rapid urban growth increases simultaneous demand across mobility, power grid capacity, water supply, and air quality.'
  );

  const [generating, setGenerating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoadingReports(true);
    try {
      const [dsList, repList] = await Promise.all([api.listDatasets(), api.listReports()]);
      setDatasets(dsList);
      setReports(repList);
      setDatasetId((prev) => (prev || (dsList[0]?.id ?? '')));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch reports or datasets.');
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleGeneratePdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const created = await api.generateReport({
        title: title.trim() || 'CityVerse Statistical Urban Analysis Report',
        dataset_id: datasetId || undefined,
        research_objective: researchObjective.trim(),
        problem_statement: problemStatement.trim(),
        parameters,
      });
      setReports((prev) => [created, ...prev]);
      setSuccessMsg(`Generated PDF report "${created.file_name}" from live simulation state.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate PDF report.');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportSimulationCsv = () => {
    if (!simulation) return;
    const rows: Record<string, unknown>[] = simulation.district_metrics.map((d) => ({
      run_id: simulation.run_id,
      timestamp: simulation.timestamp,
      city_health_score: simulation.city_health.overall_score,
      overall_risk_score: simulation.risk.overall_risk_score,
      district_id: d.id,
      district_name: d.name,
      district_status: d.status,
      traffic_congestion_prob: d.traffic_congestion,
      energy_demand_mw: d.energy_demand_mw,
      aqi: d.aqi,
      water_demand_ml: d.water_demand_ml,
      population_share: d.population_share,
      district_risk_score: d.risk_score,
      city_travel_time_min: simulation.traffic.estimated_travel_time_min,
      city_total_energy_mw: simulation.energy.total_demand_mw,
      city_avg_aqi: simulation.environment.avg_aqi,
      city_water_demand_ml: simulation.water.total_demand_ml,
      projected_population: simulation.population.projected_population,
    }));
    downloadCsvFromObjects(`cityverse-simulation-${simulation.run_id}.csv`, rows);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="cv-glass rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#EA580C]">
            <FileText className="w-4 h-4" />
            Research Report Studio
          </div>
          <h2 className="text-xl font-bold text-slate-100 mt-1">
            Live Statistical PDF Report Generator &amp; CSV Export
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Compile executive urban analytics, district metrics, and 5-part statistical derivations into downloadable PDF reports.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportSimulationCsv}
          disabled={!simulation}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1424] border border-[#EA580C]/40 text-[#EA580C] text-xs font-semibold hover:bg-[#EA580C]/10 disabled:opacity-40 self-start"
        >
          <Download className="w-4 h-4" />
          Export Current Simulation CSV
        </button>
      </div>

      {/* Live Source Transparency Notice */}
      <div className="rounded-xl border border-[#EA580C]/30 bg-[#EA580C]/10 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-200">
        <Info className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-[#EA580C]">Live Simulation Grounding:</span> All formulas,
          calculations, KPIs, and charts embedded in generated PDF reports come directly from the current live
          CityVerse simulation state
          {simulation ? ` (Run ID: ${simulation.run_id}, City Health: ${formatNumber(simulation.city_health.overall_score, 1)})` : ''}.
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FF4757]/40 bg-[#FF4757]/10 px-4 py-3 text-xs text-[#FF4757]">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-[#00E5A0]/40 bg-[#00E5A0]/10 px-4 py-3 text-xs text-[#00E5A0]">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Form */}
        <form onSubmit={(e) => void handleGeneratePdf(e)} className="lg:col-span-5 cv-glass rounded-2xl p-4 space-y-3.5">
          <h3 className="text-sm font-semibold text-slate-100">Research Report Configuration</h3>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Report Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Reference Dataset</label>
            <select
              value={datasetId}
              onChange={(e) => setDatasetId(e.target.value)}
              className="w-full text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
            >
              <option value="">Live Simulation Only (No Dataset Attached)</option>
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name} ({ds.row_count} rows)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Research Objective</label>
            <textarea
              rows={3}
              required
              value={researchObjective}
              onChange={(e) => setResearchObjective(e.target.value)}
              className="w-full text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Problem Statement</label>
            <textarea
              rows={3}
              required
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              className="w-full text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <button
            type="submit"
            disabled={generating}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#DC2626] text-slate-950 font-semibold text-xs hover:opacity-95 disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? 'Compiling PDF Report…' : 'Generate PDF Report'}
          </button>
        </form>

        {/* Generated Reports List */}
        <div className="lg:col-span-7 cv-glass rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Generated PDF Reports</h3>
            {loadingReports && <span className="text-[11px] text-slate-400 font-mono">Loading…</span>}
          </div>

          {reports.length === 0 ? (
            <div className="rounded-xl border border-slate-800/80 bg-[#050B14]/60 p-8 text-center text-xs text-slate-400">
              No PDF reports generated yet. Configure your objective on the left and click &ldquo;Generate PDF Report&rdquo;.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-xl bg-[#0B1424]/80 border border-slate-800/80 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-semibold text-slate-100 truncate">{rep.title}</div>
                    <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-400">
                      <span>Dataset: {rep.dataset_name || 'Live Simulation'}</span>
                      <span>•</span>
                      <span className="text-[#00E5A0]">
                        Health: {formatNumber(rep.city_health_score, 1)}
                      </span>
                      <span>•</span>
                      <span className="text-[#FFB547]">
                        Risk: {formatNumber(rep.overall_risk_score, 1)}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {rep.file_name} • {new Date(rep.created_at).toLocaleString()}
                    </div>
                  </div>

                  <a
                    href={api.reportDownloadUrl(rep.id)}
                    download
                    className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EA580C]/15 border border-[#EA580C]/40 text-[#EA580C] text-xs font-semibold hover:bg-[#EA580C]/25 self-start sm:self-center"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PDF
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function normalizeWeights(weights: HealthWeights, changedKey: keyof HealthWeights, rawVal: number): HealthWeights {
  const clamped = Math.min(1, Math.max(0, rawVal));
  const otherKeys = (Object.keys(weights) as (keyof HealthWeights)[]).filter((k) => k !== changedKey);
  const remaining = Math.max(0, 1 - clamped);
  const otherSum = otherKeys.reduce((acc, k) => acc + weights[k], 0);

  const next: HealthWeights = { ...weights, [changedKey]: Number(clamped.toFixed(4)) };
  if (otherSum <= 1e-6) {
    const equalShare = remaining / otherKeys.length;
    otherKeys.forEach((k) => {
      next[k] = Number(equalShare.toFixed(4));
    });
  } else {
    otherKeys.forEach((k) => {
      next[k] = Number(((weights[k] / otherSum) * remaining).toFixed(4));
    });
  }

  // Exact sum correction on last other key
  const sumSoFar = (Object.keys(next) as (keyof HealthWeights)[]).reduce((acc, k) => acc + next[k], 0);
  const drift = 1 - sumSoFar;
  const adjustKey = otherKeys[otherKeys.length - 1];
  next[adjustKey] = Number(Math.max(0, next[adjustKey] + drift).toFixed(4));
  return next;
}

export function SettingsPage() {
  const theme = useCityStore((s) => s.theme);
  const cityTime = useCityStore((s) => s.cityTime);
  const lowGraphics = useCityStore((s) => s.lowGraphics);
  const reducedMotion = useCityStore((s) => s.reducedMotion);
  const storeWeights = useCityStore((s) => s.parameters.health_weights);

  const setTheme = useCityStore((s) => s.setTheme);
  const setCityTime = useCityStore((s) => s.setCityTime);
  const setLowGraphics = useCityStore((s) => s.setLowGraphics);
  const setReducedMotion = useCityStore((s) => s.setReducedMotion);
  const updateParameters = useCityStore((s) => s.updateParameters);

  const [weights, setWeights] = useState<HealthWeights>(storeWeights);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setWeights(storeWeights);
  }, [storeWeights]);

  const handleWeightChange = (key: keyof HealthWeights, valuePct: number) => {
    const normalized = normalizeWeights(weights, key, valuePct / 100);
    setWeights(normalized);
    updateParameters({ health_weights: normalized });
  };

  const handleResetWeights = () => {
    const defaults = { ...DEFAULT_CITY_PARAMETERS.health_weights };
    setWeights(defaults);
    updateParameters({ health_weights: defaults }, true);
  };

  const handleSavePreferences = async () => {
    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);
    try {
      await api.updatePreferences({
        theme,
        city_time: cityTime,
        low_graphics: lowGraphics,
        reduced_motion: reducedMotion,
        health_weights: weights,
      });
      updateParameters({ health_weights: weights }, true);
      setSaveMessage('Preferences saved and synchronized with the CityVerse backend.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const totalPct = (Object.values(weights).reduce((a, b) => a + b, 0) * 100).toFixed(1);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="cv-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#EA580C]">
            <Sliders className="w-4 h-4" />
            System Preferences &amp; Scoring Weights
          </div>
          <h2 className="text-xl font-bold text-slate-100 mt-1">
            CityVerse Interface, 3D Graphics &amp; Health Index Configuration
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Customize theme appearance, 3D rendering quality, accessibility motion, and composite City Health Score weights.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSavePreferences()}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#00E5A0] text-slate-950 font-semibold text-xs hover:opacity-95 disabled:opacity-50 self-start"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving…' : 'Save Preferences'}
        </button>
      </div>

      {saveMessage && (
        <div className="rounded-xl border border-[#00E5A0]/40 bg-[#00E5A0]/10 px-4 py-3 flex items-center gap-2 text-xs text-[#00E5A0]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {saveMessage}
        </div>
      )}
      {saveError && (
        <div className="rounded-xl border border-[#FF4757]/40 bg-[#FF4757]/10 px-4 py-3 text-xs text-[#FF4757]">
          {saveError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Visual & Performance Preferences */}
        <div className="cv-glass rounded-2xl p-4 sm:p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-100">UI &amp; 3D Environment Defaults</h3>

          {/* Dark / Light Theme */}
          <div className="flex items-center justify-between gap-4 rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3.5">
            <div>
              <div className="text-xs font-semibold text-slate-100">UI Color Theme</div>
              <div className="text-[11px] text-slate-400">Toggle between Dark Command Center and Light Analytical mode.</div>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  theme === 'dark'
                    ? 'bg-[#EA580C]/15 text-[#EA580C] border-[#EA580C]/50'
                    : 'bg-[#050B14] text-slate-400 border-slate-800'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Dark
              </button>
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  theme === 'light'
                    ? 'bg-[#EA580C]/15 text-[#EA580C] border-[#EA580C]/50'
                    : 'bg-[#050B14] text-slate-400 border-slate-800'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Light
              </button>
            </div>
          </div>

          {/* 3D City Day/Night */}
          <div className="flex items-center justify-between gap-4 rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3.5">
            <div>
              <div className="text-xs font-semibold text-slate-100">3D City Lighting Default</div>
              <div className="text-[11px] text-slate-400">Choose default sky illumination for the 3D urban digital twin.</div>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setCityTime('night')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  cityTime === 'night'
                    ? 'bg-[#DC2626]/20 text-[#EF4444] border-[#DC2626]/50'
                    : 'bg-[#050B14] text-slate-400 border-slate-800'
                }`}
              >
                Night
              </button>
              <button
                type="button"
                onClick={() => setCityTime('day')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                  cityTime === 'day'
                    ? 'bg-[#FFB547]/20 text-[#FFB547] border-[#FFB547]/50'
                    : 'bg-[#050B14] text-slate-400 border-slate-800'
                }`}
              >
                Day
              </button>
            </div>
          </div>

          {/* Low-Graphics Mode */}
          <label className="flex items-center justify-between gap-4 rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-slate-100">Low-Graphics Mode</div>
              <div className="text-[11px] text-slate-400">
                Reduces WebGL shadow resolution and post-processing for low-power GPUs.
              </div>
            </div>
            <input
              type="checkbox"
              checked={lowGraphics}
              onChange={(e) => setLowGraphics(e.target.checked)}
              className="w-4 h-4 accent-[#EA580C]"
            />
          </label>

          {/* Reduced Motion */}
          <label className="flex items-center justify-between gap-4 rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-slate-100">Reduced Motion</div>
              <div className="text-[11px] text-slate-400">
                Minimizes UI transitions and slows animated simulation playback steps.
              </div>
            </div>
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) => setReducedMotion(e.target.checked)}
              className="w-4 h-4 accent-[#EA580C]"
            />
          </label>
        </div>

        {/* City Health Score Weights */}
        <div className="cv-glass rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">City Health Score Weights</h3>
              <p className="text-[11px] text-slate-400">
                Auto-normalized across all 5 subsystems (Sum = <span className="font-mono text-[#00E5A0]">{totalPct}%</span>)
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetWeights}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B1424] border border-slate-800 text-[11px] text-slate-300 hover:text-white"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Default
            </button>
          </div>

          {/* Live Weight Distribution Bar */}
          <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-900 border border-slate-800">
            {WEIGHT_LABELS.map((item) => (
              <div
                key={item.key}
                title={`${item.label}: ${(weights[item.key] * 100).toFixed(1)}%`}
                style={{
                  width: `${weights[item.key] * 100}%`,
                  backgroundColor: item.color,
                }}
                className="h-full transition-all duration-150"
              />
            ))}
          </div>

          <div className="space-y-3">
            {WEIGHT_LABELS.map((item) => {
              const pct = Number((weights[item.key] * 100).toFixed(1));
              return (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-slate-200">
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.label}
                    </span>
                    <span className="font-mono text-[#EA580C]">{pct.toFixed(1)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={0.5}
                    value={pct}
                    aria-label={item.label}
                    onChange={(e) => handleWeightChange(item.key, Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-[#EA580C]"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
