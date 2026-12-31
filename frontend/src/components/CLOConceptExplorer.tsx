import { useState } from 'react';
import { Calculator, ChevronDown, ChevronUp, Info, Sliders } from 'lucide-react';
import { SliderControl } from './SimControls';

export interface CLOConceptSlider {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  hint?: string;
  onChange: (v: number) => void;
}

export interface CLOConceptItem {
  id: string;
  name: string;
  tag: string;
  whatItCalculates: string;
  formula: string;
  howItCalculates: string;
  result: string;
  sliders: CLOConceptSlider[];
}

interface CLOConceptExplorerProps {
  cloLabel: string;
  concepts: CLOConceptItem[];
}

export function CLOConceptExplorer({ cloLabel, concepts }: CLOConceptExplorerProps) {
  const [openId, setOpenId] = useState<string | null>(null);

  if (concepts.length === 0) return null;

  return (
    <div className="cv-glass rounded-xl bg-[#0B1424]/85 border border-slate-800/80 p-3.5 space-y-2.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[#EA580C]" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            {cloLabel}
          </h3>
        </div>
        <span className="text-[10px] font-mono text-slate-400">
          Click to expand ({concepts.length})
        </span>
      </div>

      {/* Dropdown / Accordion List */}
      <div className="space-y-2">
        {concepts.map((item) => {
          const isOpen = openId === item.id;
          return (
            <div
              key={item.id}
              className={`rounded-xl border transition-all overflow-hidden ${
                isOpen
                  ? 'bg-[#050B14]/90 border-[#EA580C]/55 shadow-[0_0_14px_rgba(234,88,12,0.14)]'
                  : 'bg-[#050B14]/65 border-slate-800 hover:border-slate-700'
              }`}
            >
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">
                    {item.name}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 truncate">
                    {item.tag}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-2 py-0.5 rounded-md bg-[#EA580C]/15 border border-[#EA580C]/35 font-mono text-[10px] font-bold text-[#EA580C]">
                    {item.result}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#EA580C]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="px-3.5 pb-3.5 pt-2.5 border-t border-slate-800/80 space-y-3">
                  {/* What it calculates */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                      <Info className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>What It Calculates</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {item.whatItCalculates}
                    </p>
                  </div>

                  {/* Formula & How it calculates */}
                  <div className="rounded-lg bg-[#0B1424]/90 border border-slate-800/90 p-2.5 space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                      Formula &amp; Live Calculation
                    </div>
                    <div className="font-mono text-[11px] text-slate-100 bg-[#050B14] border border-slate-800 rounded px-2.5 py-1.5 overflow-x-auto">
                      {item.formula}
                    </div>
                    <div className="text-[11px] font-mono text-slate-300 leading-relaxed">
                      <span className="text-slate-400">How: </span>
                      {item.howItCalculates}
                    </div>
                  </div>

                  {/* Adjust Bars */}
                  {item.sliders.length > 0 && (
                    <div className="space-y-2 pt-0.5">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                        <Sliders className="w-3.5 h-3.5 text-[#EA580C]" />
                        <span>Adjust Parameters (Live 3D &amp; Formula)</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {item.sliders.map((slider) => (
                          <SliderControl
                            key={slider.label}
                            label={slider.label}
                            value={slider.value}
                            min={slider.min}
                            max={slider.max}
                            step={slider.step}
                            unit={slider.unit}
                            hint={slider.hint}
                            onChange={slider.onChange}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
