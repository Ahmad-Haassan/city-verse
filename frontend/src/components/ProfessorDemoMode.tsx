import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Presentation,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { useCityStore, type CameraPreset } from '../store/useCityStore';
import type { CityParameters, NavSection } from '../types/cityverse';

interface DemoStepActions {
  setActiveSection: (s: NavSection) => void;
  triggerCameraPreset: (p: CameraPreset) => void;
  updateParameters: (patch: Partial<CityParameters>, immediate?: boolean) => void;
  setDrawerOpen: (open: boolean) => void;
}

interface DemoStepConfig {
  title: string;
  tag: string;
  notes: string;
  apply: (actions: DemoStepActions) => void;
}

const DEMO_STEPS: DemoStepConfig[] = [
  {
    title: 'Introduce CityVerse',
    tag: 'Step 1 • Overview',
    notes:
      'Welcome to CityVerse — a statistical urban digital twin linking real-time 3D city telemetry with SciPy/NumPy probability, inference, and decision models.',
    apply: ({ setActiveSection }) => {
      setActiveSection('command_center');
    },
  },
  {
    title: 'Display Interactive 3D City',
    tag: 'Step 2 • 6 Districts',
    notes:
      'Explore all 6 urban districts (Downtown, Residential, Industrial, Commercial, Healthcare, Green Zone). Click any 3D landmark building to inspect its live telemetry.',
    apply: ({ setActiveSection, triggerCameraPreset }) => {
      setActiveSection('command_center');
      triggerCameraPreset('isometric');
    },
  },
  {
    title: 'Increase Traffic Density',
    tag: 'Step 3 • Mobility Stress',
    notes:
      'Simulating peak-hour surge: traffic density rises to 1.05 and active vehicles jump to 64,000. Observe the 3D traffic overlay and road congestion shift.',
    apply: ({ updateParameters, setActiveSection }) => {
      updateParameters({ traffic_density: 1.05, vehicle_count: 64000 }, true);
      setActiveSection('traffic');
    },
  },
  {
    title: 'Demonstrate Congestion Probability',
    tag: 'Step 4 • Probability & Signals',
    notes:
      'Open the Statistical Analysis Drawer below to examine Binomial/Normal congestion probability, regression slope, and signal timing comparison curves.',
    apply: ({ setActiveSection, setDrawerOpen }) => {
      setActiveSection('traffic');
      setDrawerOpen(true);
    },
  },
  {
    title: 'Increase Electricity Demand',
    tag: 'Step 5 • Grid Load Spike',
    notes:
      'Industrial demand climbs to 380 MW under a 37°C heat load. Watch the Energy Grid module and 3D power overlay recalculate peak load stress.',
    apply: ({ updateParameters, setActiveSection }) => {
      updateParameters({ industrial_demand_mw: 380, temperature_c: 37 }, true);
      setActiveSection('energy');
    },
  },
  {
    title: 'Demonstrate Shortage Probability',
    tag: 'Step 6 • P(Demand > Capacity)',
    notes:
      'Inspect P(Demand > Capacity) alongside the 95% confidence interval (CI) and hourly demand-vs-capacity profile in the bottom statistical drawer.',
    apply: ({ setActiveSection, setDrawerOpen }) => {
      setActiveSection('energy');
      setDrawerOpen(true);
    },
  },
  {
    title: 'Run Population Forecast',
    tag: 'Step 7 • 20-Year Horizon',
    notes:
      'Extending the demographic horizon to 20 years to project compound urban growth, housing unit deficits, and long-term energy/water capacity needs.',
    apply: ({ updateParameters, setActiveSection }) => {
      updateParameters({ forecast_years: 20 }, true);
      setActiveSection('population');
    },
  },
  {
    title: 'Perform Statistical Hypothesis Test',
    tag: 'Step 8 • CLO-3 Inference',
    notes:
      'Inside the Statistical Laboratory, select the CLO-3 Hypothesis Testing tab to run one-sample or two-sample t/z tests and inspect p-values & test decisions.',
    apply: ({ setActiveSection }) => {
      setActiveSection('lab');
    },
  },
  {
    title: 'Compare Two City Scenarios',
    tag: 'Step 9 • What-If Analysis',
    notes:
      'Compare baseline vs. stressed or green-optimized urban policies side-by-side across City Health Score, AQI, congestion, and shortage probabilities.',
    apply: ({ setActiveSection }) => {
      setActiveSection('scenarios');
    },
  },
  {
    title: 'Generate Final Statistical Report',
    tag: 'Step 10 • Executive Export',
    notes:
      'Compile simulation findings, statistical proofs, and policy recommendations into a reproducible executive research report.',
    apply: ({ setActiveSection }) => {
      setActiveSection('reports');
    },
  },
];

export function ProfessorDemoMode() {
  const demoActive = useCityStore((s) => s.demoActive);
  const demoStep = useCityStore((s) => s.demoStep);
  const reducedMotion = useCityStore((s) => s.reducedMotion);

  const setDemoActive = useCityStore((s) => s.setDemoActive);
  const setDemoStep = useCityStore((s) => s.setDemoStep);
  const setActiveSection = useCityStore((s) => s.setActiveSection);
  const triggerCameraPreset = useCityStore((s) => s.triggerCameraPreset);
  const updateParameters = useCityStore((s) => s.updateParameters);
  const setDrawerOpen = useCityStore((s) => s.setDrawerOpen);
  const resetSimulation = useCityStore((s) => s.resetSimulation);

  const [minimized, setMinimized] = useState(false);
  const wasActiveRef = useRef(false);

  const safeStep = Math.max(0, Math.min(DEMO_STEPS.length - 1, demoStep));
  const current = DEMO_STEPS[safeStep];

  const applyStep = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(DEMO_STEPS.length - 1, index));
      setDemoStep(clamped);
      DEMO_STEPS[clamped].apply({
        setActiveSection,
        triggerCameraPreset,
        updateParameters,
        setDrawerOpen,
      });
    },
    [setActiveSection, setDemoStep, setDrawerOpen, triggerCameraPreset, updateParameters]
  );

  // Run initial step once when demo mode transitions from inactive -> active
  useEffect(() => {
    if (demoActive && !wasActiveRef.current) {
      wasActiveRef.current = true;
      setMinimized(false);
      applyStep(safeStep);
    } else if (!demoActive) {
      wasActiveRef.current = false;
    }
  }, [demoActive, safeStep, applyStep]);

  const handleResetDemo = () => {
    resetSimulation();
    setDemoStep(0);
    setDemoActive(false);
  };

  const handlePrevious = () => {
    if (safeStep > 0) {
      applyStep(safeStep - 1);
    }
  };

  const handleNext = () => {
    if (safeStep < DEMO_STEPS.length - 1) {
      applyStep(safeStep + 1);
    } else {
      setDemoStep(0);
      setDemoActive(false);
    }
  };

  if (!demoActive) return null;

  const progressPct = ((safeStep + 1) / DEMO_STEPS.length) * 100;

  return (
    <AnimatePresence>
      <motion.aside
        key="professor-demo-overlay"
        aria-label="Professor Demo Mode Guided Presentation"
        initial={reducedMotion ? false : { opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reducedMotion ? undefined : { opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.25 }}
        className="fixed bottom-4 right-4 z-50 w-[390px] max-w-[calc(100vw-2rem)] cv-glass rounded-2xl border border-[#EA580C]/35 shadow-glow overflow-hidden text-slate-100"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#050B14]/70 border-b border-slate-700/60">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#EA580C]/25 to-[#DC2626]/30 border border-[#EA580C]/40 flex items-center justify-center shrink-0">
              <Presentation className="w-3.5 h-3.5 text-[#EA580C]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                <span>Professor Demo Mode</span>
                <Sparkles className="w-3 h-3 text-[#FFB547] shrink-0" />
              </div>
              <div className="text-[11px] font-mono text-[#EA580C]">
                Step {safeStep + 1} of {DEMO_STEPS.length}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMinimized((m) => !m)}
              aria-label={minimized ? 'Expand demo card' : 'Minimize demo card'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              {minimized ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setDemoActive(false)}
              aria-label="Close demo mode"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full bg-slate-800/90">
          <div
            className="h-full bg-gradient-to-r from-[#EA580C] to-[#DC2626] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {!minimized && (
          <div className="p-4 space-y-3.5">
            <div>
              <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-[#DC2626]/20 text-[#C4B5FD] border border-[#DC2626]/35 mb-1.5">
                {current.tag}
              </span>
              <h3 className="font-display text-base font-bold text-white leading-snug">
                {current.title}
              </h3>
            </div>

            <div className="rounded-xl bg-[#050B14]/65 border border-slate-800 p-3 text-xs text-slate-300 leading-relaxed">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1">
                Presenter Notes
              </div>
              {current.notes}
            </div>

            {/* Step Dots */}
            <div className="flex items-center justify-between gap-1" role="tablist" aria-label="Demo steps">
              {DEMO_STEPS.map((step, idx) => {
                const isActive = idx === safeStep;
                const isDone = idx < safeStep;
                return (
                  <button
                    key={step.title}
                    type="button"
                    onClick={() => applyStep(idx)}
                    aria-label={`Jump to step ${idx + 1}: ${step.title}`}
                    title={`Step ${idx + 1}: ${step.title}`}
                    className={`h-1.5 flex-1 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                      isActive
                        ? 'bg-[#EA580C] shadow-[0_0_8px_rgba(234,88,12,0.65)]'
                        : isDone
                        ? 'bg-[#00E5A0]/70 hover:bg-[#00E5A0]'
                        : 'bg-slate-700 hover:bg-slate-600'
                    }`}
                  />
                );
              })}
            </div>

            {/* Navigation Controls */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800/70 hover:bg-slate-700/80 border border-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Demo</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevious}
                  disabled={safeStep === 0}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800/80 border border-slate-700 text-slate-200 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-[#EA580C] to-[#DC2626] text-[#050B14] hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span>{safeStep === DEMO_STEPS.length - 1 ? 'Finish' : 'Next Step'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </motion.aside>
    </AnimatePresence>
  );
}
