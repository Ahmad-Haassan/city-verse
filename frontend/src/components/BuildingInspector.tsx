import { Building2, Droplets, Gauge, MapPin, Users, X, Zap } from 'lucide-react';
import type { BuildingInfo } from '../types/cityverse';

interface BuildingInspectorProps {
  building: BuildingInfo | null;
  onClose: () => void;
}

export function BuildingInspector({ building, onClose }: BuildingInspectorProps) {
  if (!building) return null;

  const statusColor =
    building.status === 'Nominal'
      ? 'text-[#00E5A0] bg-[#00E5A0]/10 border-[#00E5A0]/30'
      : building.status === 'Elevated Load'
      ? 'text-[#FFB547] bg-[#FFB547]/10 border-[#FFB547]/30'
      : 'text-[#FF4757] bg-[#FF4757]/10 border-[#FF4757]/30';

  return (
    <div className="cv-glass rounded-2xl p-4 w-80 shadow-glow border border-[#EA580C]/25 text-xs space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[#EA580C] font-semibold text-sm">
            <Building2 className="w-4 h-4" />
            <span>{building.name}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-slate-400">
            <span>{building.type}</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {building.districtLabel}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close building inspector"
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-slate-400">Operational Status</span>
        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${statusColor}`}>
          {building.status}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-[#050B14]/70 border border-slate-800 p-2">
          <div className="flex items-center gap-1 text-slate-400 text-[10px]">
            <Users className="w-3 h-3 text-[#EA580C]" />
            <span>{building.capacityLabel}</span>
          </div>
          <div className="mt-0.5 font-mono font-semibold text-slate-100">{building.capacityValue}</div>
        </div>
        <div className="rounded-lg bg-[#050B14]/70 border border-slate-800 p-2">
          <div className="flex items-center gap-1 text-slate-400 text-[10px]">
            <Zap className="w-3 h-3 text-[#FFB547]" />
            <span>Power</span>
          </div>
          <div className="mt-0.5 font-mono font-semibold text-slate-100">{building.energyMw.toFixed(1)} MW</div>
        </div>
        <div className="rounded-lg bg-[#050B14]/70 border border-slate-800 p-2">
          <div className="flex items-center gap-1 text-slate-400 text-[10px]">
            <Droplets className="w-3 h-3 text-[#EA580C]" />
            <span>Water</span>
          </div>
          <div className="mt-0.5 font-mono font-semibold text-slate-100">{building.waterMl.toFixed(2)} ML</div>
        </div>
      </div>

      <div className="rounded-lg bg-[#0B1424]/90 border border-slate-800/80 p-2.5">
        <div className="flex items-center gap-1.5 text-slate-300 font-medium mb-1">
          <Gauge className="w-3.5 h-3.5 text-[#DC2626]" />
          <span>Statistical Telemetry</span>
        </div>
        <p className="text-slate-300 leading-relaxed">{building.statNote}</p>
      </div>
    </div>
  );
}
