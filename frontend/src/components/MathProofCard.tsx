import { useState } from 'react';
import { ChevronDown, ChevronRight, Sigma } from 'lucide-react';
import type { MathProof } from '../types/cityverse';

interface MathProofListProps {
  proofs: MathProof[];
  defaultOpenIndex?: number;
}

export function MathProofList({ proofs, defaultOpenIndex = 0 }: MathProofListProps) {
  const [openIdx, setOpenIdx] = useState<number | null>(defaultOpenIndex);

  if (!proofs?.length) return null;

  return (
    <div className="space-y-2.5">
      {proofs.map((proof, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div
            key={`${proof.title}-${idx}`}
            className="rounded-xl border border-slate-700/50 bg-[#0B1424]/75 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sigma className="w-4 h-4 text-[#EA580C] shrink-0" />
                <span className="text-sm font-medium text-slate-100 truncate">{proof.title}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono text-[#00E5A0] bg-[#00E5A0]/10 px-2 py-0.5 rounded">
                  {proof.result}
                </span>
                {isOpen ? (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </button>

            {isOpen && (
              <div className="px-3.5 pb-3.5 pt-1 border-t border-slate-800/80 space-y-2 text-xs">
                <div>
                  <span className="uppercase tracking-wider text-[10px] text-slate-400 font-semibold">
                    1. Formula
                  </span>
                  <div className="mt-0.5 font-mono text-[#EA580C] bg-[#050B14]/80 px-2.5 py-1.5 rounded border border-slate-800">
                    {proof.formula}
                  </div>
                </div>

                <div>
                  <span className="uppercase tracking-wider text-[10px] text-slate-400 font-semibold">
                    2. Input Values
                  </span>
                  <div className="mt-0.5 flex flex-wrap gap-1.5">
                    {Object.entries(proof.inputs).map(([k, v]) => (
                      <span
                        key={k}
                        className="font-mono text-[11px] bg-slate-800/70 text-slate-200 px-2 py-0.5 rounded"
                      >
                        {k} = {String(v)}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="uppercase tracking-wider text-[10px] text-slate-400 font-semibold">
                    3. Substitution
                  </span>
                  <div className="mt-0.5 font-mono text-slate-200 bg-[#050B14]/60 px-2.5 py-1.5 rounded">
                    {proof.substitution}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="uppercase tracking-wider text-[10px] text-slate-400 font-semibold">
                    4. Result:
                  </span>
                  <span className="font-mono font-semibold text-[#00E5A0]">{proof.result}</span>
                </div>

                <div>
                  <span className="uppercase tracking-wider text-[10px] text-slate-400 font-semibold">
                    5. Interpretation
                  </span>
                  <p className="mt-0.5 text-slate-300 leading-relaxed">{proof.interpretation}</p>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
