import React from 'react';

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
  hint?: string;
}

export function SliderControl({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  hint,
}: SliderControlProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300 font-medium">{label}</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={value}
            min={min}
            max={max}
            step={step}
            aria-label={label}
            onChange={(e) => {
              const num = Number(e.target.value);
              if (Number.isFinite(num)) onChange(Math.min(max, Math.max(min, num)));
            }}
            className="w-20 text-right font-mono text-xs bg-[#050B14]/80 border border-slate-700/70 rounded px-1.5 py-0.5 text-[#EA580C] focus:outline-none focus:border-[#EA580C]"
          />
          {unit && <span className="text-[11px] text-slate-400 font-mono">{unit}</span>}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={`${label} slider`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-[#EA580C]"
      />
      {hint && <p className="text-[10px] text-slate-400">{hint}</p>}
    </div>
  );
}

interface MetricTileProps {
  label: string;
  value: string | number;
  sub?: string;
  accent?: 'cyan' | 'purple' | 'success' | 'warning' | 'danger';
  icon?: React.ReactNode;
}

export function MetricTile({ label, value, sub, accent = 'cyan', icon }: MetricTileProps) {
  const colorMap = {
    cyan: 'text-[#EA580C]',
    purple: 'text-[#EF4444]',
    success: 'text-[#00E5A0]',
    warning: 'text-[#FFB547]',
    danger: 'text-[#FF4757]',
  };
  return (
    <div className="rounded-xl bg-[#0B1424]/80 border border-slate-800/80 p-3 space-y-1">
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>{label}</span>
        {icon}
      </div>
      <div className={`text-lg font-bold font-mono tabular-nums ${colorMap[accent]}`}>{value}</div>
      {sub && <div className="text-[11px] text-slate-400">{sub}</div>}
    </div>
  );
}
