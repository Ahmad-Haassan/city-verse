import { useState } from 'react';
import { Info } from 'lucide-react';
import type { CityHealthScore } from '../types/cityverse';
import { AnimatedCounter } from './AnimatedCounter';

interface CityHealthGaugeProps {
  health: CityHealthScore;
  size?: number;
}

export function CityHealthGauge({ health, size = 164 }: CityHealthGaugeProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const score = Math.max(0, Math.min(100, health.overall_score));
  const strokeWidth = 11;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (score / 100) * circumference;

  const ringColor =
    score >= 75 ? '#00E5A0' : score >= 50 ? '#EA580C' : score >= 35 ? '#FFB547' : '#FF4757';

  const delta = health.baseline_delta;
  const deltaText = `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} vs baseline`;

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.16)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              transition: 'stroke-dashoffset 0.6s cubic-bezier(0.22, 1, 0.36, 1), stroke 0.4s ease',
              filter: `drop-shadow(0 0 8px ${ringColor}66)`,
            }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">
            City Health
          </span>
          <div className="text-3xl font-bold text-slate-100 leading-tight">
            <AnimatedCounter value={score} decimals={1} />
          </div>
          <span
            className={`text-[11px] font-mono ${
              delta >= 0 ? 'text-[#00E5A0]' : 'text-[#FF4757]'
            }`}
          >
            {deltaText}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowBreakdown((v) => !v)}
        className="mt-2 inline-flex items-center gap-1 text-xs text-[#EA580C] hover:underline"
      >
        <Info className="w-3.5 h-3.5" />
        {showBreakdown ? 'Hide Score Formula' : 'View Weighted Breakdown'}
      </button>

      {showBreakdown && (
        <div className="mt-3 w-full space-y-2 text-xs bg-[#050B14]/70 border border-slate-800 rounded-xl p-3">
          {(
            [
              ['Traffic Efficiency', health.components.traffic, health.weights.traffic],
              ['Energy Reliability', health.components.energy, health.weights.energy],
              ['Water Availability', health.components.water, health.weights.water],
              ['Environmental Quality', health.components.environment, health.weights.environment],
              ['Infrastructure Cap.', health.components.infrastructure, health.weights.infrastructure],
            ] as const
          ).map(([label, val, wt]) => (
            <div key={label} className="space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>
                  {label} <span className="text-slate-500">({Math.round(wt * 100)}%)</span>
                </span>
                <span className="font-mono">{val.toFixed(1)}</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#DC2626] to-[#EA580C]"
                  style={{ width: `${Math.max(2, Math.min(100, val))}%` }}
                />
              </div>
            </div>
          ))}
          <p className="pt-1 text-[10px] text-slate-400 leading-snug">{health.disclaimer}</p>
        </div>
      )}
    </div>
  );
}
