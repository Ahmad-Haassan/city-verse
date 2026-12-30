import { useRef } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { exportSvgChartAsPng } from '../utils/format';

interface ChartShellProps {
  title: string;
  subtitle?: string;
  exportName?: string;
  height?: number;
  children: React.ReactNode;
}

export function ChartShell({
  title,
  subtitle,
  exportName,
  height = 240,
  children,
}: ChartShellProps) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div ref={ref} className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3.5 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-100">{title}</h4>
          {subtitle && <p className="text-[11px] text-slate-400">{subtitle}</p>}
        </div>
        {exportName && (
          <button
            type="button"
            onClick={() => exportSvgChartAsPng(ref.current, `${exportName}.png`)}
            title="Export chart as PNG"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#EA580C] hover:bg-white/5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div style={{ width: '100%', height }}>{children}</div>
    </div>
  );
}

const tooltipStyle = {
  backgroundColor: '#050B14',
  border: '1px solid rgba(234,88,12,0.35)',
  borderRadius: '10px',
  fontSize: '11px',
  color: '#F1F5F9',
};

export function HistogramChart({
  data,
  xKey = 'bin',
  yKey = 'count',
  title = 'Distribution Histogram',
  subtitle,
  exportName,
}: {
  data: Record<string, any>[];
  xKey?: string;
  yKey?: string;
  title?: string;
  subtitle?: string;
  exportName?: string;
}) {
  return (
    <ChartShell title={title} subtitle={subtitle} exportName={exportName}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey={xKey} tick={{ fill: '#94A3B8', fontSize: 10 }} />
          <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar dataKey={yKey} fill="#EA580C" radius={[4, 4, 0, 0]} name="Frequency" />
        </BarChart>
      </ResponsiveContainer>
    </ChartShell>
  );
}

export function BoxPlotSvg({
  min,
  q1,
  median,
  q3,
  max,
  mean,
  outliers = [],
}: {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
  outliers?: number[];
}) {
  const allVals = [min, max, ...outliers];
  const lo = Math.min(...allVals);
  const hi = Math.max(...allVals);
  const span = hi - lo || 1;
  const xPos = (v: number) => 40 + ((v - lo) / span) * 420;

  return (
    <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3.5">
      <h4 className="text-xs font-semibold text-slate-100 mb-2">Box Plot & Five-Number Summary</h4>
      <svg viewBox="0 0 500 110" className="w-full h-28">
        <line x1={40} y1={85} x2={460} y2={85} stroke="#334155" strokeWidth={1} />
        {/* Whiskers */}
        <line x1={xPos(min)} y1={45} x2={xPos(q1)} y2={45} stroke="#94A3B8" strokeWidth={2} />
        <line x1={xPos(q3)} y1={45} x2={xPos(max)} y2={45} stroke="#94A3B8" strokeWidth={2} />
        <line x1={xPos(min)} y1={32} x2={xPos(min)} y2={58} stroke="#94A3B8" strokeWidth={2} />
        <line x1={xPos(max)} y1={32} x2={xPos(max)} y2={58} stroke="#94A3B8" strokeWidth={2} />
        {/* IQR Box */}
        <rect
          x={xPos(q1)}
          y={24}
          width={Math.max(4, xPos(q3) - xPos(q1))}
          height={42}
          rx={4}
          fill="rgba(234, 88, 12, 0.22)"
          stroke="#EA580C"
          strokeWidth={2}
        />
        {/* Median line */}
        <line x1={xPos(median)} y1={24} x2={xPos(median)} y2={66} stroke="#00E5A0" strokeWidth={2.5} />
        {/* Mean diamond */}
        <circle cx={xPos(mean)} cy={45} r={4} fill="#FFB547" />
        {/* Outliers */}
        {outliers.slice(0, 20).map((o, i) => (
          <circle key={i} cx={xPos(o)} cy={45} r={3} fill="#FF4757" />
        ))}
        {/* Labels */}
        <text x={xPos(min)} y={102} fill="#94A3B8" fontSize={10} textAnchor="middle">
          Min {min.toFixed(1)}
        </text>
        <text x={xPos(q1)} y={16} fill="#EA580C" fontSize={10} textAnchor="middle">
          Q1 {q1.toFixed(1)}
        </text>
        <text x={xPos(median)} y={102} fill="#00E5A0" fontSize={10} textAnchor="middle">
          Med {median.toFixed(1)}
        </text>
        <text x={xPos(q3)} y={16} fill="#EA580C" fontSize={10} textAnchor="middle">
          Q3 {q3.toFixed(1)}
        </text>
        <text x={xPos(max)} y={102} fill="#94A3B8" fontSize={10} textAnchor="middle">
          Max {max.toFixed(1)}
        </text>
      </svg>
    </div>
  );
}

export function ShadedDistributionChart({
  data,
  title,
  subtitle,
  xKey = 'x',
  yKey = 'pdf',
  shadeKey = 'shaded',
  shadeColor = '#DC2626',
  exportName,
}: {
  data: Record<string, any>[];
  title: string;
  subtitle?: string;
  xKey?: string;
  yKey?: string;
  shadeKey?: string;
  shadeColor?: string;
  exportName?: string;
}) {
  const mapped = data.map((d) => ({
    ...d,
    shadedArea: d[shadeKey] ? d[yKey] : 0,
  }));

  return (
    <ChartShell title={title} subtitle={subtitle} exportName={exportName}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={mapped}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey={xKey} tick={{ fill: '#94A3B8', fontSize: 10 }} />
          <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
          <Tooltip contentStyle={tooltipStyle} />
          <Area
            type="monotone"
            dataKey={yKey}
            stroke="#EA580C"
            fill="rgba(234, 88, 12, 0.12)"
            strokeWidth={2}
            name="Density"
          />
          <Area
            type="monotone"
            dataKey="shadedArea"
            stroke="none"
            fill={shadeColor}
            fillOpacity={0.55}
            name="Highlighted Region"
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartShell>
  );
}

export function RegressionScatterChart({
  points,
  title = 'Scatter Plot & Linear Regression Fit',
  xLabel = 'X',
  yLabel = 'Y',
  exportName,
}: {
  points: { x: number; y: number; fitted: number }[];
  title?: string;
  xLabel?: string;
  yLabel?: string;
  exportName?: string;
}) {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  return (
    <ChartShell title={title} subtitle={`${xLabel} vs ${yLabel}`} exportName={exportName}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={sorted}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="x" type="number" domain={['auto', 'auto']} tick={{ fill: '#94A3B8', fontSize: 10 }} />
          <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Scatter dataKey="y" fill="#EA580C" name="Observed" />
          <Line type="linear" dataKey="fitted" stroke="#FFB547" strokeWidth={2.5} dot={false} name="OLS Regression" />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartShell>
  );
}

export function ConfidenceIntervalBar({
  low,
  estimate,
  high,
  nullValue,
  level = 0.95,
}: {
  low: number;
  estimate: number;
  high: number;
  nullValue?: number;
  level?: number;
}) {
  const vals = [low, high, ...(nullValue !== undefined ? [nullValue] : [])];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const pad = (max - min) * 0.2 || 1;
  const x0 = min - pad;
  const x1 = max + pad;
  const pos = (v: number) => 40 + ((v - x0) / (x1 - x0)) * 420;

  return (
    <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3.5">
      <h4 className="text-xs font-semibold text-slate-100 mb-2">
        {(level * 100).toFixed(0)}% Confidence Interval Visualization
      </h4>
      <svg viewBox="0 0 500 84" className="w-full h-20">
        <line x1={40} y1={50} x2={460} y2={50} stroke="#334155" strokeWidth={1} />
        {nullValue !== undefined && (
          <>
            <line
              x1={pos(nullValue)}
              y1={14}
              x2={pos(nullValue)}
              y2={68}
              stroke="#FF4757"
              strokeDasharray="4 3"
              strokeWidth={1.5}
            />
            <text x={pos(nullValue)} y={12} fill="#FF4757" fontSize={10} textAnchor="middle">
              H₀={nullValue.toFixed(2)}
            </text>
          </>
        )}
        <line x1={pos(low)} y1={42} x2={pos(high)} y2={42} stroke="#EA580C" strokeWidth={4} strokeLinecap="round" />
        <line x1={pos(low)} y1={32} x2={pos(low)} y2={52} stroke="#EA580C" strokeWidth={2} />
        <line x1={pos(high)} y1={32} x2={pos(high)} y2={52} stroke="#EA580C" strokeWidth={2} />
        <circle cx={pos(estimate)} cy={42} r={5} fill="#00E5A0" />
        <text x={pos(low)} y={72} fill="#94A3B8" fontSize={10} textAnchor="middle">
          {low.toFixed(3)}
        </text>
        <text x={pos(estimate)} y={26} fill="#00E5A0" fontSize={10} textAnchor="middle">
          Est {estimate.toFixed(3)}
        </text>
        <text x={pos(high)} y={72} fill="#94A3B8" fontSize={10} textAnchor="middle">
          {high.toFixed(3)}
        </text>
      </svg>
    </div>
  );
}

export function ProbabilityTreeDiagram({
  nodes,
}: {
  nodes: { id: string; label: string; parent?: string | null; prob: number; joint_prob?: number | null }[];
}) {
  if (!nodes?.length) return null;
  const roots = nodes.filter((n) => !n.parent);
  const childrenOf = (id: string) => nodes.filter((n) => n.parent === id);

  return (
    <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3.5 space-y-2">
      <h4 className="text-xs font-semibold text-slate-100">Interactive Probability Tree</h4>
      <div className="space-y-3 overflow-x-auto">
        {roots.map((root) => {
          const kids = childrenOf(root.id);
          return (
            <div key={root.id} className="flex items-center gap-3 text-xs">
              <div className="px-3 py-2 rounded-lg bg-[#101D30] border border-[#EA580C]/40 min-w-[140px]">
                <div className="font-semibold text-slate-100">{root.label}</div>
                <div className="font-mono text-[#EA580C]">P = {root.prob.toFixed(4)}</div>
              </div>
              {kids.length > 0 && (
                <div className="space-y-2 border-l border-slate-700 pl-3">
                  {kids.map((kid) => (
                    <div key={kid.id} className="flex items-center gap-2">
                      <span className="text-slate-500">──▶</span>
                      <div className="px-3 py-1.5 rounded-lg bg-[#050B14]/80 border border-[#DC2626]/40 min-w-[190px]">
                        <div className="font-medium text-slate-200">{kid.label}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          Cond P = <span className="text-[#EF4444]">{kid.prob.toFixed(4)}</span>
                          {kid.joint_prob !== undefined && kid.joint_prob !== null && (
                            <>
                              {' • '}Joint ={' '}
                              <span className="text-[#00E5A0]">{kid.joint_prob.toFixed(4)}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  ComposedChart,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  Cell,
};
