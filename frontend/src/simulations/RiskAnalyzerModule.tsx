import { AlertTriangle, GitBranch, Info, ShieldAlert, Sparkles } from 'lucide-react';
import { useCityStore } from '../store/useCityStore';
import { MetricTile } from '../components/SimControls';
import { MathProofList } from '../components/MathProofCard';
import {
  ChartShell,
  ProbabilityTreeDiagram,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from '../charts/StatCharts';
import { formatNumber, formatPct, riskBadgeColor } from '../utils/format';

export function RiskAnalyzerModule() {
  const simulation = useCityStore((s) => s.simulation);

  const risk = simulation?.risk;
  const districtMetrics = simulation?.district_metrics ?? [];

  if (!risk) {
    return (
      <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-6 text-sm text-slate-400">
        Loading probabilistic risk analyzer…
      </div>
    );
  }

  // Transform backend RiskAnalysisResult.probability_tree into 2-level ProbabilityTreeDiagram nodes
  const treeNodes: {
    id: string;
    label: string;
    parent?: string | null;
    prob: number;
    joint_prob?: number | null;
  }[] = [];

  const heatRoot = risk.probability_tree.find((t) => t.stage === 'Root Trigger');
  const cascade1 = risk.probability_tree.find((t) => t.stage === 'Cascade 1');
  const cascade2 = risk.probability_tree.find((t) => t.stage === 'Cascade 2');
  const mobilityRoot = risk.probability_tree.find((t) => t.stage === 'Mobility Root');
  const mobilityCascade = risk.probability_tree.find((t) => t.stage === 'Mobility Cascade');
  const bayesPosterior = risk.probability_tree.find((t) => t.stage === 'Bayes Posterior');

  if (heatRoot) {
    treeNodes.push({
      id: 'heat_root',
      label: heatRoot.label,
      parent: null,
      prob: heatRoot.probability,
    });
    if (cascade1) {
      treeNodes.push({
        id: 'cascade_1',
        label: cascade1.label,
        parent: 'heat_root',
        prob: cascade1.probability,
        joint_prob: heatRoot.probability * cascade1.probability,
      });
    }
    if (cascade2) {
      const joint2 = heatRoot.probability * (cascade1?.probability ?? 1) * cascade2.probability;
      treeNodes.push({
        id: 'cascade_2',
        label: `${cascade2.label} (2-hop)`,
        parent: 'heat_root',
        prob: cascade2.probability,
        joint_prob: joint2,
      });
    }
  }

  if (mobilityRoot) {
    treeNodes.push({
      id: 'mobility_root',
      label: mobilityRoot.label,
      parent: null,
      prob: mobilityRoot.probability,
    });
    if (mobilityCascade) {
      treeNodes.push({
        id: 'mobility_cascade',
        label: mobilityCascade.label,
        parent: 'mobility_root',
        prob: mobilityCascade.probability,
        joint_prob: mobilityRoot.probability * mobilityCascade.probability,
      });
    }
    if (bayesPosterior) {
      treeNodes.push({
        id: 'bayes_posterior',
        label: bayesPosterior.label,
        parent: 'mobility_root',
        prob: bayesPosterior.probability,
        joint_prob: null,
      });
    }
  }

  // Fallback in case custom stages are returned
  if (treeNodes.length === 0 && risk.probability_tree.length > 0) {
    risk.probability_tree.forEach((item, idx) => {
      treeNodes.push({
        id: `node_${idx}`,
        label: `${item.stage}: ${item.label}`,
        parent: idx === 0 ? null : 'node_0',
        prob: item.probability,
        joint_prob: idx === 0 ? null : risk.probability_tree[0].probability * item.probability,
      });
    });
  }

  const scoreAccent =
    risk.overall_risk_score >= 75
      ? 'danger'
      : risk.overall_risk_score >= 50
        ? 'warning'
        : risk.overall_risk_score >= 25
          ? 'cyan'
          : 'success';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#EF4444]" />
            <h2 className="text-lg font-bold text-slate-100">Urban Risk &amp; Cascading Failure Analyzer</h2>
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${riskBadgeColor(
                risk.risk_classification
              )}`}
            >
              {risk.risk_classification} Risk
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Dependent subsystem risk modeling via Law of Total Probability and Bayes&apos; Theorem posterior diagnostics.
          </p>
        </div>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <MetricTile
          label="Overall City Risk Score"
          value={`${formatNumber(risk.overall_risk_score, 1)} / 100`}
          sub={`Classification: ${risk.risk_classification}`}
          accent={scoreAccent}
          icon={<AlertTriangle className="w-3.5 h-3.5 text-[#FFB547]" />}
        />
        <MetricTile
          label="Most Influential Risk Driver"
          value={risk.most_influential_factor}
          sub="Highest weighted failure contribution"
          accent="purple"
          icon={<GitBranch className="w-3.5 h-3.5 text-[#EF4444]" />}
        />
        <MetricTile
          label="Coupled Risk Vectors"
          value={`${risk.factors.length} Subsystems`}
          sub="Weighted sum across coupled hazards"
          accent="cyan"
        />
      </div>

      {/* Non-independence Methodology Note */}
      <div className="rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/35 p-3.5 flex items-start gap-2.5 text-xs">
        <Info className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-semibold text-slate-100">
            Non-Independence Methodology (Total Probability &amp; Bayes&apos; Theorem)
          </div>
          <p className="text-slate-300 leading-relaxed">{risk.methodology_note}</p>
        </div>
      </div>

      {/* Dependent Risk Factors + Probability Tree */}
      <div className="space-y-4">
        <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Dependent &amp; Conditional Risk Breakdown
          </h3>
          <div className="space-y-2.5">
            {risk.factors.map((f) => {
              const pct = f.probability * 100;
              const barColor =
                pct >= 60 ? 'bg-[#FF4757]' : pct >= 35 ? 'bg-[#FFB547]' : 'bg-[#00E5A0]';
              return (
                <div
                  key={f.name}
                  className="rounded-lg bg-[#050B14]/75 border border-slate-800/80 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-100">{f.name}</span>
                    <span className="font-mono text-[#EA580C] shrink-0">
                      {formatPct(f.probability, true, 1)} · w={formatNumber(f.weight, 2)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-mono text-slate-400">{f.conditional_note}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <ProbabilityTreeDiagram nodes={treeNodes} />

          <ChartShell
            title="District Risk Score Comparison"
            subtitle="Composite spatial risk across all 6 CityVerse 3D urban zones"
            exportName="risk-district-comparison"
            height={230}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={districtMetrics}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#050B14',
                    border: '1px solid rgba(234,88,12,0.35)',
                    borderRadius: '10px',
                    fontSize: '11px',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="risk_score" name="Risk Score (0-100)" radius={[4, 4, 0, 0]}>
                  {districtMetrics.map((d) => (
                    <Cell
                      key={d.id}
                      fill={
                        d.status === 'critical'
                          ? '#FF4757'
                          : d.status === 'elevated'
                            ? '#FFB547'
                            : '#00E5A0'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartShell>
        </div>
      </div>

      {/* Recommended Interventions */}
      <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
          <Sparkles className="w-4 h-4 text-[#00E5A0]" />
          <span>Recommended Risk-Mitigation Interventions</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {risk.interventions.map((item, idx) => (
            <div
              key={idx}
              className="rounded-lg bg-[#050B14]/75 border border-[#00E5A0]/25 px-3 py-2.5 text-xs text-slate-200 leading-relaxed"
            >
              {item}
            </div>
          ))}
        </div>
      </div>

      {/* Mathematical Proofs */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Step-by-Step Mathematical Proofs
        </h3>
        <MathProofList proofs={risk.proofs} />
      </div>
    </div>
  );
}
