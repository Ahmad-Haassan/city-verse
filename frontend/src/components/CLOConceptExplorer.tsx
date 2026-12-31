import { useState } from 'react';
import { Calculator, ChevronRight, Info, Sliders } from 'lucide-react';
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
  const [selectedId, setSelectedId] = useState<string>(concepts[0]?.id ?? '');

  const active = concepts.find((c) => c.id === selectedId) ?? concepts[0];
  if (!active) return null;

  return (
    <div className="cv-glass rounded-xl bg-[#0B1424]/85 border border-slate-800/80 p-4 space-y-4">
      {/* Section Title */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[#EA580C]" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            {cloLabel} · Click a Concept to Inspect &amp; Adjust
          </h3>
        </div>
        <span className="text-[10px] font-mono text-slate-400">
          {concepts.length} Concepts
        </span>
      </div>

      {/* Clickable List of Concepts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {concepts.map((item) => {
          const isSelected = item.id === active.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                isSelected
                  ? 'bg-[#EA580C]/15 border-[#EA580C]/60 text-white shadow-[0_0_12px_rgba(234,88,12,0.18)]'
                  : 'bg-[#050B14]/70 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{item.name}</div>
                <div className="text-[10px] font-mono text-slate-400 truncate">
                  {item.tag}
                </div>
              </div>
              <ChevronRight
                className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                  isSelected ? 'text-[#EA580C] translate-x-0.5' : 'text-slate-500'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Selected Concept Details: What It Calculates + Formula + Adjust Bars */}
      <div className="rounded-xl bg-[#050B14]/85 border border-[#EA580C]/35 p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
          <div>
            <div className="text-sm font-bold text-slate-100">{active.name}</div>
            <div className="text-[10px] font-mono text-[#EA580C]">{active.tag}</div>
          </div>
          <div className="px-2.5 py-1 rounded-lg bg-[#EA580C]/15 border border-[#EA580C]/40 font-mono text-xs font-bold text-[#EA580C]">
            {active.result}
          </div>
        </div>

        {/* What it calculates */}
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
            <Info className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>What It Calculates</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            {active.whatItCalculates}
          </p>
        </div>

        {/* Formula & How it calculates */}
        <div className="rounded-lg bg-[#0B1424]/90 border border-slate-800/90 p-3 space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Formula &amp; Live Calculation
          </div>
          <div className="font-mono text-xs text-slate-100 bg-[#050B14] border border-slate-800 rounded px-2.5 py-1.5 overflow-x-auto">
            {active.formula}
          </div>
          <div className="text-[11px] font-mono text-slate-300 leading-relaxed">
            <span className="text-slate-400">How: </span>
            {active.howItCalculates}
          </div>
        </div>

        {/* Adjust Bars */}
        {active.sliders.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              <Sliders className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Adjust Parameters (Updates 3D Twin &amp; Formula Live)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {active.sliders.map((slider) => (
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
    </div>
  );
}
