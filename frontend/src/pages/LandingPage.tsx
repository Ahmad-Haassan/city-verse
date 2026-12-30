import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Compass,
  Cpu,
  Database,
  Play,
  Sparkles,
  Users,
  Wind,
  Zap,
  Car,
} from 'lucide-react';
import { LandingCity3D } from '../city3d/LandingCity3D';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { useCityStore } from '../store/useCityStore';

export function LandingPage() {
  const simulation = useCityStore((s) => s.simulation);
  const parameters = useCityStore((s) => s.parameters);
  const theme = useCityStore((s) => s.theme);
  const setTheme = useCityStore((s) => s.setTheme);
  const setCityTime = useCityStore((s) => s.setCityTime);
  const reducedMotion = useCityStore((s) => s.reducedMotion);
  const lowGraphics = useCityStore((s) => s.lowGraphics);
  const isLight = theme === 'light';

  const setView = useCityStore((s) => s.setView);
  const setActiveSection = useCityStore((s) => s.setActiveSection);
  const triggerCameraPreset = useCityStore((s) => s.triggerCameraPreset);
  const setDemoActive = useCityStore((s) => s.setDemoActive);
  const setDemoStep = useCityStore((s) => s.setDemoStep);

  const population = simulation?.parameters.population ?? parameters.population;
  const activeVehicles = simulation?.parameters.vehicle_count ?? parameters.vehicle_count;
  const energyDemandMw = simulation?.energy.total_demand_mw ?? 542.8;
  const avgAqi = simulation?.environment.avg_aqi ?? 48.2;
  const healthScore = simulation?.city_health.overall_score ?? 81.5;

  const handleEnterCommandCenter = () => {
    setActiveSection('command_center');
    setView('app');
  };

  const handleExploreCityModel = () => {
    setActiveSection('command_center');
    triggerCameraPreset('isometric');
    setView('app');
  };

  const handleLaunchDemoMode = () => {
    setDemoStep(0);
    setDemoActive(true);
    setActiveSection('command_center');
    setView('app');
  };

  const fadeUp = (delay: number) =>
    reducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  const metrics = [
    {
      label: 'City Population',
      value: population,
      decimals: 0,
      suffix: '',
      icon: Users,
      accent: 'text-[#EA580C]',
    },
    {
      label: 'Active Vehicles',
      value: activeVehicles,
      decimals: 0,
      suffix: '',
      icon: Car,
      accent: 'text-[#EF4444]',
    },
    {
      label: 'Energy Demand',
      value: energyDemandMw,
      decimals: 1,
      suffix: ' MW',
      icon: Zap,
      accent: 'text-[#FFB547]',
    },
    {
      label: 'Air Quality Index',
      value: avgAqi,
      decimals: 1,
      suffix: ' AQI',
      icon: Wind,
      accent: 'text-[#00E5A0]',
    },
    {
      label: 'City Health Score',
      value: healthScore,
      decimals: 1,
      suffix: '/100',
      icon: Activity,
      accent: 'text-[#EA580C]',
    },
  ];

  return (
    <div
      className={`relative min-h-screen w-full overflow-hidden flex flex-col justify-between ${
        isLight ? 'bg-[#F9F3E6] text-[#1C1917]' : 'bg-[#050B14] text-slate-100'
      }`}
    >
      {/* 3D Interactive Background */}
      <div className="absolute inset-0 z-0">
        <LandingCity3D
          cityTime={isLight ? 'day' : 'night'}
          reducedMotion={reducedMotion}
          lowGraphics={lowGraphics}
          className="h-full w-full"
        />
      </div>

      {/* Atmospheric Readability Vignettes */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-10 ${
          isLight
            ? 'bg-gradient-to-r from-[#F9F3E6]/92 via-[#F9F3E6]/58 to-[#F9F3E6]/25'
            : 'bg-gradient-to-r from-[#050B14]/90 via-[#050B14]/55 to-[#050B14]/35'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-10 ${
          isLight
            ? 'bg-gradient-to-t from-[#F9F3E6] via-transparent to-[#F9F3E6]/75'
            : 'bg-gradient-to-t from-[#050B14] via-transparent to-[#050B14]/75'
        }`}
      />

      {/* Top Bar */}
      <header className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-8 pt-5 pb-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#EA580C]/25 to-[#DC2626]/30 border border-[#EA580C]/40 flex items-center justify-center shadow-glow">
            <Cpu className="w-5 h-5 text-[#EA580C]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-xl font-bold tracking-tight text-white">
                City<span className="text-[#EA580C]">Verse</span>
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-[#EA580C]/10 text-[#EA580C] border border-[#EA580C]/25">
                v2.5 Twin
              </span>
            </div>
            <p className="text-xs text-slate-300 tracking-wide">
              Simulate. Analyze. Predict. Optimize.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const next = isLight ? 'dark' : 'light';
              setTheme(next);
              setCityTime(next === 'light' ? 'day' : 'night');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl cv-glass text-xs font-medium text-slate-200 hover:border-[#EA580C]/60 transition-all"
          >
            <span>{isLight ? 'Midnight Mode' : 'Warm Ivory Mode'}</span>
          </button>
          <button
            type="button"
            onClick={handleLaunchDemoMode}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl cv-glass border border-[#DC2626]/45 text-sm font-medium text-slate-100 hover:border-[#EA580C]/60 hover:bg-[#101D30]/90 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] shadow-glow-purple"
          >
            <Play className="w-4 h-4 text-[#EA580C]" />
            <span>Launch Demo Mode</span>
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-8 my-auto py-10 sm:py-14">
        <div className="max-w-2xl space-y-6">
          <motion.div
            {...fadeUp(0.05)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full cv-glass border border-[#EA580C]/30 text-xs font-medium text-[#EA580C]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>3D Statistical Urban Intelligence Platform</span>
          </motion.div>

          <motion.h1
            {...fadeUp(0.12)}
            className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08] text-white"
          >
            A Smarter City Starts With{' '}
            <span
              className={`bg-gradient-to-r ${
                isLight
                  ? 'from-[#18181B] via-[#EA580C] to-[#DC2626]'
                  : 'from-[#EA580C] via-[#F97316] to-[#EF4444]'
              } bg-clip-text text-transparent`}
            >
              Statistics.
            </span>
          </motion.h1>

          <motion.p
            {...fadeUp(0.2)}
            className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl"
          >
            An interactive digital twin that transforms statistical data into intelligent urban
            decisions.
          </motion.p>

          <motion.div {...fadeUp(0.28)} className="flex flex-wrap items-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={handleEnterCommandCenter}
              className={`group inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl font-semibold text-sm sm:text-base shadow-glow hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 ${
                isLight
                  ? 'bg-gradient-to-r from-[#18181B] via-[#C2410C] to-[#DC2626] text-white cv-keep-white focus-visible:ring-[#18181B]'
                  : 'bg-gradient-to-r from-[#EA580C] to-[#DC2626] text-white cv-keep-white focus-visible:ring-white'
              }`}
            >
              <span>Enter Command Center</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={handleExploreCityModel}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl cv-glass border border-slate-600/60 text-slate-100 font-medium text-sm sm:text-base hover:border-[#EA580C]/60 hover:bg-[#101D30]/90 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              <Compass className="w-4 h-4 text-[#EA580C]" />
              <span>Explore City Model</span>
            </button>
          </motion.div>
        </div>
      </main>

      {/* Bottom Live Metrics Strip */}
      <footer className="relative z-20 w-full max-w-7xl mx-auto px-4 sm:px-8 pb-6">
        <motion.div
          {...fadeUp(0.35)}
          className="cv-glass rounded-2xl border border-[#EA580C]/20 p-4 sm:p-5 shadow-glow"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-700/50">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span className="relative flex h-2 w-2">
                {!reducedMotion && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00E5A0] opacity-75" />
                )}
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00E5A0]" />
              </span>
              <span className="font-medium text-slate-200">Live Digital Twin Telemetry</span>
            </div>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-slate-800/80 text-slate-300 border border-slate-700/80">
              <Database className="w-3 h-3 text-[#EA580C]" />
              Simulated City Data (Synthetic Baseline)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {metrics.map((metric) => {
              const Icon = metric.icon;
              return (
                <div
                  key={metric.label}
                  className="rounded-xl bg-[#050B14]/65 border border-slate-800/90 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Icon className={`w-3.5 h-3.5 ${metric.accent}`} />
                    <span className="truncate">{metric.label}</span>
                  </div>
                  <div className="mt-1 text-lg sm:text-xl font-bold text-slate-100">
                    <AnimatedCounter
                      value={metric.value}
                      decimals={metric.decimals}
                      suffix={metric.suffix}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      </footer>
    </div>
  );
}
