import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { StatisticalInsight } from '../types/cityverse';

interface DecisionEnginePanelProps {
  insights: StatisticalInsight[];
}

export function DecisionEnginePanel({ insights }: DecisionEnginePanelProps) {
  if (!insights?.length) return null;

  const styleBySeverity = {
    positive: {
      icon: CheckCircle2,
      border: 'border-[#00E5A0]/30',
      badge: 'text-[#00E5A0] bg-[#00E5A0]/10',
    },
    info: {
      icon: Info,
      border: 'border-[#EA580C]/30',
      badge: 'text-[#EA580C] bg-[#EA580C]/10',
    },
    warning: {
      icon: AlertTriangle,
      border: 'border-[#FFB547]/30',
      badge: 'text-[#FFB547] bg-[#FFB547]/10',
    },
    critical: {
      icon: ShieldAlert,
      border: 'border-[#FF4757]/35',
      badge: 'text-[#FF4757] bg-[#FF4757]/10',
    },
  };

  return (
    <div className="space-y-2.5">
      {insights.map((ins) => {
        const cfg = styleBySeverity[ins.severity] ?? styleBySeverity.info;
        const Icon = cfg.icon;
        return (
          <div
            key={ins.id}
            className={`rounded-xl border ${cfg.border} bg-[#0B1424]/80 p-3 text-xs space-y-1.5`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-slate-100">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{ins.title}</span>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium uppercase ${cfg.badge}`}>
                {ins.module}
              </span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              <span className="text-slate-400 font-medium">Evidence: </span>
              {ins.evidence}
            </p>
            <p className="text-[#EA580C] leading-relaxed">
              <span className="text-slate-400 font-medium">Recommended Action: </span>
              {ins.recommended_action}
            </p>
            <p className="text-[11px] text-slate-400">
              <span className="font-medium">Model Assumptions: </span>
              {ins.assumptions}
            </p>
          </div>
        );
      })}
    </div>
  );
}
