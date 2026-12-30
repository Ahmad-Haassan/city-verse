import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Sigma, SkipForward, Sparkles } from 'lucide-react';
import { api } from '../../services/api';
import { useCityStore } from '../../store/useCityStore';
import type { MathProof } from '../../types/cityverse';
import { MathProofList } from '../../components/MathProofCard';
import { MetricTile, SliderControl } from '../../components/SimControls';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ChartShell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from '../../charts/StatCharts';
import { formatInt, formatNumber } from '../../utils/format';

type CLTDistribution = 'uniform' | 'exponential' | 'bimodal' | 'skewed_right' | 'normal';

interface DistConfig {
  id: CLTDistribution;
  label: string;
  p1Label: string;
  p1Min: number;
  p1Max: number;
  p1Step: number;
  p1Default: number;
  p2Label: string | null;
  p2Min: number;
  p2Max: number;
  p2Step: number;
  p2Default: number;
}

const DIST_CONFIGS: DistConfig[] = [
  {
    id: 'exponential',
    label: 'Exponential (Right-Skewed)',
    p1Label: 'Scale (β = 1/λ)',
    p1Min: 0.2,
    p1Max: 10,
    p1Step: 0.2,
    p1Default: 2.0,
    p2Label: null,
    p2Min: 1,
    p2Max: 10,
    p2Step: 1,
    p2Default: 1,
  },
  {
    id: 'uniform',
    label: 'Continuous Uniform',
    p1Label: 'Lower Bound (a)',
    p1Min: -10,
    p1Max: 10,
    p1Step: 0.5,
    p1Default: 0,
    p2Label: 'Upper Bound (b)',
    p2Min: -5,
    p2Max: 25,
    p2Step: 0.5,
    p2Default: 10,
  },
  {
    id: 'bimodal',
    label: 'Bimodal Mixture',
    p1Label: 'Mode 1 Mean (μ₁)',
    p1Min: -10,
    p1Max: 0,
    p1Step: 0.5,
    p1Default: -3,
    p2Label: 'Mode 2 Mean (μ₂)',
    p2Min: 0,
    p2Max: 10,
    p2Step: 0.5,
    p2Default: 3,
  },
  {
    id: 'skewed_right',
    label: 'Gamma (Skewed Right)',
    p1Label: 'Shape (k)',
    p1Min: 0.5,
    p1Max: 10,
    p1Step: 0.5,
    p1Default: 2.0,
    p2Label: 'Scale (θ)',
    p2Min: 0.5,
    p2Max: 10,
    p2Step: 0.5,
    p2Default: 2.0,
  },
  {
    id: 'normal',
    label: 'Normal (Gaussian)',
    p1Label: 'Mean (μ)',
    p1Min: -10,
    p1Max: 20,
    p1Step: 0.5,
    p1Default: 0,
    p2Label: 'Std Dev (σ)',
    p2Min: 0.2,
    p2Max: 10,
    p2Step: 0.2,
    p2Default: 2.0,
  },
];

const tooltipStyle = {
  backgroundColor: '#050B14',
  border: '1px solid rgba(234,88,12,0.35)',
  borderRadius: '10px',
  fontSize: '11px',
  color: '#F1F5F9',
};

export function CLTSimulatorPage() {
  const reducedMotion = useCityStore((s) => s.reducedMotion);

  const [distribution, setDistribution] = useState<CLTDistribution>('exponential');
  const [param1, setParam1] = useState<number>(2.0);
  const [param2, setParam2] = useState<number>(1.0);
  const [sampleSize, setSampleSize] = useState<number>(30);
  const [targetSamples, setTargetSamples] = useState<number>(500);
  const [activeSamples, setActiveSamples] = useState<number>(50);
  const [seed, setSeed] = useState<number>(42);

  const [running, setRunning] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Record<string, any> | null>(null);

  const inFlightRef = useRef<boolean>(false);

  const activeConfig = DIST_CONFIGS.find((d) => d.id === distribution) ?? DIST_CONFIGS[0];

  const executeCLT = useCallback(
    async (numSamplesToRun: number) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setLoading(true);
      setError(null);
      try {
        const effectiveP2 =
          distribution === 'uniform' && param2 <= param1 ? param1 + 1 : param2;
        const res = await api.runCLT({
          distribution,
          param1,
          param2: effectiveP2,
          sample_size: sampleSize,
          num_samples: numSamplesToRun,
          seed,
        });
        setResult(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'CLT simulation failed.');
        setRunning(false);
      } finally {
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [distribution, param1, param2, sampleSize, seed]
  );

  // Initial load
  useEffect(() => {
    void executeCLT(activeSamples);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live animation loop when running === true
  useEffect(() => {
    if (!running) return;
    if (activeSamples >= targetSamples) {
      setRunning(false);
      return;
    }

    const delayMs = reducedMotion ? 450 : 280;
    const timer = setTimeout(() => {
      if (inFlightRef.current) return;
      const nextCount = Math.min(targetSamples, activeSamples + 50);
      setActiveSamples(nextCount);
      void executeCLT(nextCount);
    }, delayMs);

    return () => clearTimeout(timer);
  }, [running, activeSamples, targetSamples, reducedMotion, executeCLT]);

  const handleDistributionSelect = (nextDist: CLTDistribution) => {
    setRunning(false);
    const cfg = DIST_CONFIGS.find((c) => c.id === nextDist) ?? DIST_CONFIGS[0];
    setDistribution(nextDist);
    setParam1(cfg.p1Default);
    setParam2(cfg.p2Default);
    setActiveSamples(50);
  };

  const handleStart = () => {
    if (activeSamples >= targetSamples) {
      const startFrom = 20;
      setActiveSamples(startFrom);
      void executeCLT(startFrom);
    }
    setRunning(true);
  };

  const handlePause = () => {
    setRunning(false);
  };

  const handleStep50 = () => {
    setRunning(false);
    const next = Math.min(2000, activeSamples + 50);
    if (next > targetSamples) {
      setTargetSamples(next);
    }
    setActiveSamples(next);
    void executeCLT(next);
  };

  const handleReset = () => {
    setRunning(false);
    setActiveSamples(20);
    void executeCLT(20);
  };

  const progressPct = Math.min(100, Math.round((activeSamples / Math.max(20, targetSamples)) * 100));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="cv-glass rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#EA580C]">
            <Sparkles className="w-4 h-4" />
            Central Limit Theorem Laboratory
          </div>
          <h2 className="text-xl font-bold text-slate-100 mt-1">
            Interactive Sampling Distribution Convergence Simulator
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Watch non-normal parent populations converge toward{' '}
            <span className="font-mono text-[#EA580C]">N(μ, σ²/n)</span> via live NumPy/SciPy Monte Carlo draws.
          </p>
        </div>

        {/* Simulation Playback Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {!running ? (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#00E5A0] text-slate-950 font-semibold text-xs hover:opacity-95"
            >
              <Play className="w-3.5 h-3.5" />
              Start Simulation
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePause}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFB547] text-slate-950 font-semibold text-xs hover:opacity-95"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause
            </button>
          )}

          <button
            type="button"
            onClick={handleStep50}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1424] border border-slate-700 text-slate-100 text-xs font-medium hover:border-[#EA580C]/60 disabled:opacity-50"
          >
            <SkipForward className="w-3.5 h-3.5 text-[#EA580C]" />
            Step (+50 samples)
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1424] border border-slate-700 text-slate-300 text-xs font-medium hover:text-white"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Controls Panel */}
      <div className="cv-glass rounded-2xl p-4 space-y-4">
        <div>
          <label className="block text-[11px] text-slate-400 mb-1.5">Parent Population Distribution</label>
          <div className="flex flex-wrap gap-2">
            {DIST_CONFIGS.map((cfg) => (
              <button
                key={cfg.id}
                type="button"
                onClick={() => handleDistributionSelect(cfg.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  distribution === cfg.id
                    ? 'bg-[#EA580C]/15 text-[#EA580C] border-[#EA580C]/50'
                    : 'bg-[#0B1424]/70 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                {cfg.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <SliderControl
            label={activeConfig.p1Label}
            value={param1}
            min={activeConfig.p1Min}
            max={activeConfig.p1Max}
            step={activeConfig.p1Step}
            onChange={(v) => {
              setParam1(v);
              if (distribution === 'uniform' && param2 <= v) {
                setParam2(v + 1);
              }
            }}
          />

          {activeConfig.p2Label ? (
            <SliderControl
              label={activeConfig.p2Label}
              value={param2}
              min={distribution === 'uniform' ? param1 + 0.5 : activeConfig.p2Min}
              max={activeConfig.p2Max}
              step={activeConfig.p2Step}
              onChange={setParam2}
            />
          ) : (
            <div className="rounded-xl bg-[#050B14]/60 border border-slate-800/70 px-3 py-2.5 text-[11px] text-slate-400">
              Single-parameter distribution (β scale only).
            </div>
          )}

          <SliderControl
            label="Sample Size (n)"
            value={sampleSize}
            min={2}
            max={200}
            step={1}
            onChange={setSampleSize}
            hint="Observations per sample"
          />

          <SliderControl
            label="Target Samples (m)"
            value={targetSamples}
            min={20}
            max={2000}
            step={20}
            onChange={(v) => {
              setTargetSamples(v);
              if (activeSamples > v) setActiveSamples(v);
            }}
            hint={`Active: ${activeSamples} / ${targetSamples}`}
          />

          <div className="space-y-1.5">
            <label className="block text-[11px] text-slate-400">Seed &amp; Re-run</label>
            <div className="flex gap-2">
              <input
                type="number"
                value={seed}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n)) setSeed(Math.round(n));
                }}
                className="w-24 font-mono text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-2.5 py-2 text-slate-100"
              />
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  void executeCLT(activeSamples);
                }}
                disabled={loading}
                className="flex-1 px-3 py-2 rounded-xl bg-[#DC2626]/20 border border-[#DC2626]/50 text-[#EF4444] text-xs font-semibold hover:bg-[#DC2626]/30"
              >
                Apply
              </button>
            </div>
          </div>
        </div>

        {/* Live Convergence Progress */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>
              Sampling Progress: <span className="text-[#EA580C]">{activeSamples}</span> / {targetSamples} sample means
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#EA580C] to-[#00E5A0] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FF4757]/40 bg-[#FF4757]/10 px-4 py-3 text-xs text-[#FF4757]">
          {error}
        </div>
      )}

      {result && (
        <>
          {/* Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <MetricTile label="Pop. Mean (μ)" value={formatNumber(result.population_mean, 4)} accent="cyan" />
            <MetricTile label="Pop. SD (σ)" value={formatNumber(result.population_std, 4)} accent="cyan" />
            <MetricTile
              label="Empirical Mean(X̄)"
              value={formatNumber(result.empirical_mean_of_means, 4)}
              accent="success"
            />
            <MetricTile
              label="Theoretical SE (σ/√n)"
              value={formatNumber(result.theoretical_se, 4)}
              accent="purple"
            />
            <MetricTile
              label="Empirical SE"
              value={formatNumber(result.empirical_se, 4)}
              accent="purple"
            />
            <MetricTile
              label="Number of Samples"
              value={formatInt(result.num_samples)}
              sub={`n = ${result.sample_size} each`}
              accent="warning"
            />
            <MetricTile
              label="Normality Skewness"
              value={formatNumber(result.normality_skewness, 4)}
              sub={Math.abs(result.normality_skewness) < 0.35 ? 'Near Normal' : 'Converging'}
              accent={Math.abs(result.normality_skewness) < 0.35 ? 'success' : 'warning'}
            />
          </div>

          {/* Side-by-side Population vs Sampling Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ChartShell
              title="1. Original Population Distribution (Density)"
              subtitle={`Parent: ${distribution} • μ = ${formatNumber(result.population_mean, 3)}, σ = ${formatNumber(result.population_std, 3)}`}
              exportName="clt-population-distribution"
              height={280}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={result.population_histogram ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="bin" tick={{ fill: '#94A3B8', fontSize: 9 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="density" name="Population Density" fill="#DC2626" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartShell>

            <ChartShell
              title="2. Sampling Distribution of X̄ vs Theoretical Normal Curve"
              subtitle={`m = ${result.num_samples} sample means (n = ${result.sample_size}) • SE = ${formatNumber(result.theoretical_se, 4)}`}
              exportName="clt-sampling-distribution"
              height={280}
            >
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={result.sampling_histogram ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="bin" tick={{ fill: '#94A3B8', fontSize: 9 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey="empirical_density"
                    name="Empirical Sample Means"
                    fill="#EA580C"
                    fillOpacity={0.75}
                    radius={[3, 3, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="normal_approx_density"
                    name="Theoretical N(μ, σ²/n)"
                    stroke="#00E5A0"
                    strokeWidth={2.5}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </ChartShell>
          </div>

          {/* Proofs */}
          <div className="cv-glass rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Sigma className="w-4 h-4 text-[#EA580C]" />
              5-Part Mathematical Derivations (Central Limit Theorem)
            </h3>
            <MathProofList proofs={(result.proofs ?? []) as MathProof[]} />
          </div>
        </>
      )}
    </div>
  );
}
