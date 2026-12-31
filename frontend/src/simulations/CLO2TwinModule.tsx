import { AlertTriangle, GitBranch, ShieldAlert, Wind } from 'lucide-react';
import { useCityStore } from '../store/useCityStore';
import { MetricTile } from '../components/SimControls';
import { CLOConceptExplorer, type CLOConceptItem } from '../components/CLOConceptExplorer';
import { MathProofList } from '../components/MathProofCard';
import { ProbabilityTreeDiagram, ShadedDistributionChart } from '../charts/StatCharts';
import { formatNumber, formatPct, riskBadgeColor } from '../utils/format';

export function CLO2TwinModule() {
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);
  const simLoading = useCityStore((s) => s.simLoading);
  const updateParameters = useCityStore((s) => s.updateParameters);

  const risk = simulation?.risk;
  const env = simulation?.environment;
  const traffic = simulation?.traffic;

  if (!risk || !env || !traffic) {
    return (
      <div className="cv-glass rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-6 text-sm text-slate-400">
        Loading CLO-2 probability &amp; distribution telemetry…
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

  const riskAccent =
    risk.overall_risk_score >= 75
      ? 'danger'
      : risk.overall_risk_score >= 50
        ? 'warning'
        : risk.overall_risk_score >= 25
          ? 'cyan'
          : 'success';

  const aqiExceedAccent =
    env.exceed_threshold_prob >= 0.35
      ? 'danger'
      : env.exceed_threshold_prob >= 0.15
        ? 'warning'
        : 'success';

  const trafficAccent =
    traffic.congestion_probability >= 0.65
      ? 'danger'
      : traffic.congestion_probability >= 0.35
        ? 'warning'
        : 'success';

  const combinedProofs = [...risk.proofs.slice(0, 2), ...env.proofs.slice(0, 2)];

  const pCong = traffic.congestion_probability;
  const pInc = parameters.incident_probability;
  const pDelay = traffic.delay_probability;
  const pSeg = Math.min(0.95, pInc * 0.45);
  const pAtLeastOneSeg = 1 - Math.pow(1 - pSeg, 3);
  const zAqi = (100 - env.avg_aqi) / Math.max(1e-6, env.aqi_std);

  const clo2Concepts: CLOConceptItem[] = [
    {
      id: 'basic_compound',
      name: 'Basic & Compound Probability',
      tag: 'Union of Events · Trip Delay',
      whatItCalculates:
        'Calculates the overall probability of a commuter trip delay by combining structural congestion probability with random roadway incident probability.',
      formula: 'P(Delay) = 1 - (1 - P(Congestion)) × (1 - P(Incident))',
      howItCalculates: `1 - (1 - ${formatNumber(pCong, 3)}) × (1 - ${formatNumber(pInc, 3)}) = ${formatPct(pDelay, true, 1)}`,
      result: `P(Delay) = ${formatPct(pDelay, true, 1)}`,
      sliders: [
        {
          label: 'Incident Probability',
          value: parameters.incident_probability,
          min: 0.01,
          max: 0.5,
          step: 0.01,
          hint: 'Prior roadway incident likelihood',
          onChange: (v) => updateParameters({ incident_probability: v }),
        },
        {
          label: 'Vehicle Count',
          value: parameters.vehicle_count,
          min: 5000,
          max: 120000,
          step: 500,
          unit: 'veh',
          hint: 'Increases structural congestion P(Congestion)',
          onChange: (v) => updateParameters({ vehicle_count: v }),
        },
      ],
    },
    {
      id: 'bayes_total',
      name: "Total Probability & Bayes' Theorem",
      tag: 'Dependent Risk · Cascade & Posterior',
      whatItCalculates:
        'Models coupled urban risks without naive independence: Total Probability propagates heat stress into energy/water shortages, and Bayes updates P(Congestion | High AQI).',
      formula: 'P(A) = Σ P(A|Bᵢ)P(Bᵢ)  |  P(Cong|High AQI) = P(High AQI|Cong)P(Cong) / P(High AQI)',
      howItCalculates: `P(Heat) = ${formatPct(heatRoot?.probability ?? 0, true, 1)} -> Energy Cascade ${formatPct(cascade1?.probability ?? 0, true, 1)}; Bayes Posterior P(Cong|AQI>100) = ${formatPct(bayesPosterior?.probability ?? 0, true, 1)}`,
      result: `Posterior ${formatPct(bayesPosterior?.probability ?? 0, true, 1)}`,
      sliders: [
        {
          label: 'Ambient Temperature',
          value: parameters.temperature_c,
          min: 5,
          max: 48,
          step: 0.5,
          unit: '°C',
          hint: 'Raises P(Heat) root trigger in Total Probability tree',
          onChange: (v) => updateParameters({ temperature_c: v }),
        },
        {
          label: 'Incident Probability',
          value: parameters.incident_probability,
          min: 0.01,
          max: 0.5,
          step: 0.01,
          hint: 'Shifts congestion prior in Bayes posterior',
          onChange: (v) => updateParameters({ incident_probability: v }),
        },
      ],
    },
    {
      id: 'binomial',
      name: 'Binomial Incident Model',
      tag: 'Discrete Distribution · 3 Corridor Segments',
      whatItCalculates:
        'Models the probability of at least one major incident occurring across n = 3 independent arterial road segments given per-segment incident rate p_seg.',
      formula: 'P(X ≥ 1) = 1 - P(X = 0) = 1 - C(3,0)·p_seg⁰·(1 - p_seg)³',
      howItCalculates: `p_seg = min(0.95, 0.45 × ${formatNumber(pInc, 2)}) = ${formatNumber(pSeg, 3)} -> 1 - (1 - ${formatNumber(pSeg, 3)})³ = ${formatPct(pAtLeastOneSeg, true, 1)}`,
      result: `P(X ≥ 1) = ${formatPct(pAtLeastOneSeg, true, 1)}`,
      sliders: [
        {
          label: 'Incident Probability',
          value: parameters.incident_probability,
          min: 0.01,
          max: 0.5,
          step: 0.01,
          hint: 'Controls Binomial success parameter p_seg',
          onChange: (v) => updateParameters({ incident_probability: v }),
        },
        {
          label: 'Traffic Density',
          value: parameters.traffic_density,
          min: 0.1,
          max: 1.5,
          step: 0.02,
          hint: 'Compounds segment congestion impact',
          onChange: (v) => updateParameters({ traffic_density: v }),
        },
      ],
    },
    {
      id: 'normal_exceedance',
      name: 'Normal Distribution & Exceedance',
      tag: 'Continuous Tail · AQI > 100 Risk',
      whatItCalculates:
        'Models ambient city AQI as a Normal(μ, σ²) random variable and computes the upper-tail probability of breaching the EPA 100-AQI unhealthy threshold.',
      formula: 'P(AQI > 100) = 1 - Φ((100 - μ_AQI) / σ_AQI)',
      howItCalculates: `μ = ${formatNumber(env.avg_aqi, 1)}, σ = ${formatNumber(env.aqi_std, 1)} -> z = (100 - ${formatNumber(env.avg_aqi, 1)}) / ${formatNumber(env.aqi_std, 1)} = ${formatNumber(zAqi, 2)} -> P = ${formatPct(env.exceed_threshold_prob, true, 1)}`,
      result: `P(AQI>100) = ${formatPct(env.exceed_threshold_prob, true, 1)}`,
      sliders: [
        {
          label: 'Vehicle Emissions Factor',
          value: parameters.vehicle_emissions_factor,
          min: 0.1,
          max: 3.0,
          step: 0.05,
          unit: '×',
          hint: 'Shifts mean ambient AQI μ and right-tail exceedance',
          onChange: (v) => updateParameters({ vehicle_emissions_factor: v }),
        },
        {
          label: 'Wind Speed',
          value: parameters.wind_speed_kmh,
          min: 1,
          max: 80,
          step: 0.5,
          unit: 'km/h',
          hint: 'Atmospheric dispersion lowering AQI μ and σ',
          onChange: (v) => updateParameters({ wind_speed_kmh: v }),
        },
      ],
    },
    {
      id: 'uniform_comb',
      name: 'Uniform & Combinatorics (nCr)',
      tag: 'Counting & Interval · District Pairs',
      whatItCalculates:
        'Counts unordered pairs of the 6 city districts for joint mitigation (nCr) and models continuous Uniform dispersion across the green-space attenuation band.',
      formula: 'C(n, r) = n! / (r!(n - r)!)  |  Uniform(a, b): μ = (a + b)/2, σ² = (b - a)²/12',
      howItCalculates: `C(6, 2) = 6! / (2!·4!) = 15 district pairs; Green attenuation = 0.85 × ${formatNumber(parameters.green_space_pct, 1)}% = -${formatNumber(env.green_space_reduction_aqi, 1)} AQI pts`,
      result: `15 pairs · -${formatNumber(env.green_space_reduction_aqi, 1)} AQI`,
      sliders: [
        {
          label: 'Urban Green Space',
          value: parameters.green_space_pct,
          min: 1,
          max: 65,
          step: 0.5,
          unit: '%',
          hint: 'Vegetative attenuation reducing particulate density',
          onChange: (v) => updateParameters({ green_space_pct: v }),
        },
        {
          label: 'Wind Speed',
          value: parameters.wind_speed_kmh,
          min: 1,
          max: 80,
          step: 0.5,
          unit: 'km/h',
          hint: 'Controls dispersion window width',
          onChange: (v) => updateParameters({ wind_speed_kmh: v }),
        },
      ],
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#EA580C]" />
            <h2 className="text-lg font-bold text-slate-100">Probability &amp; Distributions Twin</h2>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-[#EA580C]/40 bg-[#EA580C]/15 text-[#EA580C]">
              CLO-2 · Probability &amp; Distributions
            </span>
            <span
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${riskBadgeColor(
                risk.risk_classification
              )}`}
            >
              {risk.risk_classification} Risk
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Conditional probability, Bayes&apos; Theorem, Law of Total Probability, and continuous Normal AQI exceedance modeling.
          </p>
        </div>

        {simLoading && (
          <span className="text-[11px] font-mono text-[#EA580C] bg-[#EA580C]/10 border border-[#EA580C]/30 px-2.5 py-1 rounded-full">
            Simulating…
          </span>
        )}
      </div>

      {/* Interactive CLO-2 Concept Explorer (List + Formula + Adjust Bars) */}
      <CLOConceptExplorer cloLabel="CLO-2 Concepts" concepts={clo2Concepts} />

      {/* Key Metric Tiles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <MetricTile
          label="Composite City Risk Score"
          value={`${formatNumber(risk.overall_risk_score, 1)} / 100`}
          sub={`Classification: ${risk.risk_classification} · Driver: ${risk.most_influential_factor}`}
          accent={riskAccent}
          icon={<AlertTriangle className="w-3.5 h-3.5 text-[#FFB547]" />}
        />
        <MetricTile
          label="Normal AQI Mean & Exceedance"
          value={`${formatNumber(env.avg_aqi, 1)} AQI`}
          sub={`P(AQI > 100) = ${formatPct(env.exceed_threshold_prob, true, 1)} · σ = ±${formatNumber(env.aqi_std, 1)}`}
          accent={aqiExceedAccent}
          icon={<Wind className="w-3.5 h-3.5 text-[#00E5A0]" />}
        />
        <MetricTile
          label="Traffic Congestion & Delay Prob"
          value={formatPct(traffic.congestion_probability, true, 1)}
          sub={`P(Delay) = ${formatPct(traffic.delay_probability, true, 1)}`}
          accent={trafficAccent}
          icon={<GitBranch className="w-3.5 h-3.5 text-[#EA580C]" />}
        />
      </div>

      {/* Probability Tree & Normal Distribution Exceedance Chart */}
      <div className="space-y-4">
        <ProbabilityTreeDiagram nodes={treeNodes} />

        <ShadedDistributionChart
          data={env.distribution_curve}
          title="Normal AQI PDF & Exceedance Region (> 100)"
          subtitle={`N(μ=${formatNumber(env.avg_aqi, 1)}, σ=${formatNumber(env.aqi_std, 1)}) · Shaded P(AQI > 100) = ${formatPct(env.exceed_threshold_prob, true, 1)}`}
          xKey="x"
          yKey="pdf"
          shadeKey="threshold"
          shadeColor="#FF4757"
          exportName="clo2-aqi-normal-pdf"
        />
      </div>

      {/* Mathematical Proofs */}
      <div className="space-y-2.5">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          CLO-2 Probability &amp; Distribution Proofs
        </div>
        <MathProofList proofs={combinedProofs} defaultOpenIndex={0} />
      </div>
    </div>
  );
}
