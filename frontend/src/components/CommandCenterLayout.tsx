import { Suspense, lazy, useEffect, useMemo, useState, type ComponentType } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Camera,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Cpu,
  Database,
  Droplets,
  FileBarChart2,
  FileText,
  FlaskConical,
  GitCompare,
  Home,
  Layers,
  LayoutDashboard,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  Palette,
  Presentation,
  RotateCcw,
  Settings,
  ShieldAlert,
  Siren,
  Sparkles,
  Sun,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CityCanvas3D } from '../city3d/CityCanvas3D';
import { BuildingInspector } from './BuildingInspector';
import { CityHealthGauge } from './CityHealthGauge';
import { DecisionEnginePanel } from './DecisionEnginePanel';
import { MathProofList } from './MathProofCard';
import { ProfessorDemoMode } from './ProfessorDemoMode';
import { SliderControl } from './SimControls';
import {
  useCityStore,
  type CityOverlayMode,
} from '../store/useCityStore';
import type {
  DistrictId,
  FullSimulationResponse,
  MathProof,
  NavSection,
  StatisticalInsight,
} from '../types/cityverse';

// Lazy-loaded simulation modules & analytical pages
const CLO1TwinModule = lazy(() =>
  import('../simulations').then((m) => ({ default: m.CLO1TwinModule }))
);
const CLO2TwinModule = lazy(() =>
  import('../simulations').then((m) => ({ default: m.CLO2TwinModule }))
);
const CLO3TwinModule = lazy(() =>
  import('../simulations').then((m) => ({ default: m.CLO3TwinModule }))
);
const TrafficModule = lazy(() =>
  import('../simulations').then((m) => ({ default: m.TrafficModule }))
);
const EnergyModule = lazy(() =>
  import('../simulations').then((m) => ({ default: m.EnergyModule }))
);
const PopulationModule = lazy(() =>
  import('../simulations').then((m) => ({ default: m.PopulationModule }))
);
const EnvironmentModule = lazy(() =>
  import('../simulations').then((m) => ({ default: m.EnvironmentModule }))
);
const WaterModule = lazy(() =>
  import('../simulations').then((m) => ({ default: m.WaterModule }))
);
const RiskAnalyzerModule = lazy(() =>
  import('../simulations').then((m) => ({ default: m.RiskAnalyzerModule }))
);
const EmergencyCenterPage = lazy(() =>
  import('../simulations').then((m) => ({ default: m.EmergencyCenterPage }))
);

const StatisticalLabPage = lazy(() =>
  import('../pages/lab').then((m) => ({ default: m.StatisticalLabPage }))
);
const DatasetManagerPage = lazy(() =>
  import('../pages/lab').then((m) => ({ default: m.DatasetManagerPage }))
);
const ReportsPage = lazy(() =>
  import('../pages/lab').then((m) => ({ default: m.ReportsPage }))
);
const SettingsPage = lazy(() =>
  import('../pages/lab').then((m) => ({ default: m.SettingsPage }))
);

interface NavItemConfig {
  id: NavSection;
  label: string;
  subtitle: string;
  group: 'twin' | 'workspace';
  is3DView: boolean;
  icon: ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'clo1_twin',
    label: 'CLO-1 · Descriptive',
    subtitle: 'Central Tendency, Dispersion & Chebyshev',
    group: 'twin',
    is3DView: true,
    icon: BarChart3,
  },
  {
    id: 'clo2_twin',
    label: 'CLO-2 · Probability',
    subtitle: 'Bayes, Total Prob & Normal/Binomial',
    group: 'twin',
    is3DView: true,
    icon: ShieldAlert,
  },
  {
    id: 'clo3_twin',
    label: 'CLO-3 · Inference',
    subtitle: 'Confidence Intervals, Tests & Regression',
    group: 'twin',
    is3DView: true,
    icon: Activity,
  },
  {
    id: 'lab',
    label: 'Statistical Laboratory',
    subtitle: 'CLO-1 to CLO-4 Interactive Inference Lab',
    group: 'workspace',
    is3DView: false,
    icon: FlaskConical,
  },
  {
    id: 'datasets',
    label: 'Dataset Manager',
    subtitle: 'Synthetic & Custom CSV Urban Datasets',
    group: 'workspace',
    is3DView: false,
    icon: Database,
  },
  {
    id: 'reports',
    label: 'Research Reports',
    subtitle: 'Reproducible Statistical Executive Reports',
    group: 'workspace',
    is3DView: false,
    icon: FileText,
  },
  {
    id: 'settings',
    label: 'Settings',
    subtitle: 'Graphics, Accessibility & Health Weights',
    group: 'workspace',
    is3DView: false,
    icon: Settings,
  },
];

const OVERLAY_OPTIONS: { id: CityOverlayMode; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'traffic', label: 'Traffic' },
  { id: 'energy', label: 'Energy' },
  { id: 'pollution', label: 'Pollution' },
  { id: 'water', label: 'Water' },
  { id: 'population', label: 'Population' },
  { id: 'risk', label: 'Risk' },
];

const DISTRICT_CHIPS: { id: DistrictId; label: string }[] = [
  { id: 'downtown', label: 'Downtown' },
  { id: 'residential', label: 'Residential' },
  { id: 'industrial', label: 'Industrial' },
  { id: 'commercial', label: 'Commercial' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'green_zone', label: 'Green Zone' },
];

function ModuleSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`animate-pulse space-y-4 ${
        compact ? 'p-4' : 'p-6 max-w-6xl mx-auto w-full'
      }`}
      aria-busy="true"
      aria-label="Loading module"
    >
      <div className="h-6 w-44 rounded-lg bg-slate-700/50" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-20 rounded-xl bg-slate-800/70 border border-slate-700/50" />
        <div className="h-20 rounded-xl bg-slate-800/70 border border-slate-700/50" />
      </div>
      <div className="h-32 rounded-xl bg-slate-800/60 border border-slate-700/50" />
      <div className="h-24 rounded-xl bg-slate-800/50 border border-slate-700/50" />
    </div>
  );
}

function SimulationClock({ baseHour }: { baseHour: number }) {
  const [secondsOffset, setSecondsOffset] = useState(0);

  useEffect(() => {
    setSecondsOffset(0);
  }, [baseHour]);

  useEffect(() => {
    const id = setInterval(() => {
      setSecondsOffset((prev) => (prev + 1) % 3600);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const totalSeconds = Math.floor(baseHour) * 3600 + secondsOffset;
  const hh = String(Math.floor(totalSeconds / 3600) % 24).padStart(2, '0');
  const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');

  return (
    <div
      className="hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#050B14]/60 border border-slate-700/70 text-xs font-mono text-slate-200"
      title="Simulated Urban Clock (synced with Time-of-Day parameter)"
    >
      <Clock className="w-3.5 h-3.5 text-[#EA580C]" />
      <span className="tabular-nums">
        {hh}:{mm}:{ss}
      </span>
    </div>
  );
}

function DrawerSummaryChart({
  section,
  simulation,
}: {
  section: NavSection;
  simulation: FullSimulationResponse | null;
}) {
  if (!simulation) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400">
        Waiting for simulation telemetry…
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

  if (section === 'traffic') {
    return (
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={simulation.traffic.hourly_profile}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
            <XAxis dataKey="hour" tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Area
              type="monotone"
              dataKey="flow"
              name="Flow (vph)"
              stroke="#EA580C"
              fill="#EA580C"
              fillOpacity={0.2}
            />
            <Area
              type="monotone"
              dataKey="predicted"
              name="Predicted"
              stroke="#EF4444"
              fill="#DC2626"
              fillOpacity={0.14}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (section === 'energy') {
    return (
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={simulation.energy.hourly_curve}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
            <XAxis dataKey="hour" tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Area
              type="monotone"
              dataKey="demand"
              name="Demand (MW)"
              stroke="#FFB547"
              fill="#FFB547"
              fillOpacity={0.22}
            />
            <Area
              type="monotone"
              dataKey="capacity"
              name="Capacity (MW)"
              stroke="#00E5A0"
              fill="#00E5A0"
              fillOpacity={0.08}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (section === 'population') {
    return (
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={simulation.population.timeline}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
            <XAxis dataKey="year" tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Area
              type="monotone"
              dataKey="population"
              name="Projected Pop."
              stroke="#EA580C"
              fill="#EA580C"
              fillOpacity={0.2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (section === 'environment') {
    return (
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={simulation.environment.district_aqi}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
            <XAxis dataKey="district" tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="aqi" name="District AQI" fill="#00E5A0" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (section === 'water') {
    return (
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={simulation.water.monthly_projection}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
            <XAxis dataKey="month" tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Area
              type="monotone"
              dataKey="demand"
              name="Demand (ML)"
              stroke="#EA580C"
              fill="#EA580C"
              fillOpacity={0.2}
            />
            <Area
              type="monotone"
              dataKey="supply"
              name="Supply (ML)"
              stroke="#00E5A0"
              fill="#00E5A0"
              fillOpacity={0.14}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (section === 'risk') {
    return (
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={simulation.risk.factors}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
            <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar dataKey="probability" name="Probability" fill="#FF4757" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  // Command center & emergency default: district metrics overview
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={simulation.district_metrics}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 10 }} />
          <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar dataKey="risk_score" name="Risk Score" fill="#DC2626" radius={[4, 4, 0, 0]} />
          <Bar dataKey="aqi" name="AQI" fill="#EA580C" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function CommandCenterRightPanel() {
  const simulation = useCityStore((s) => s.simulation);
  const parameters = useCityStore((s) => s.parameters);
  const selectedDistrict = useCityStore((s) => s.selectedDistrict);
  const setSelectedDistrict = useCityStore((s) => s.setSelectedDistrict);
  const updateParameters = useCityStore((s) => s.updateParameters);
  const setActiveSection = useCityStore((s) => s.setActiveSection);

  const quickSliders = [
    {
      label: 'Traffic Density',
      value: parameters.traffic_density,
      min: 0.15,
      max: 1.45,
      step: 0.05,
      unit: '×',
      onChange: (v: number) => updateParameters({ traffic_density: v }),
    },
    {
      label: 'Industrial Load',
      value: parameters.industrial_demand_mw,
      min: 60,
      max: 450,
      step: 10,
      unit: 'MW',
      onChange: (v: number) => updateParameters({ industrial_demand_mw: v }),
    },
    {
      label: 'Renewable Mix',
      value: parameters.renewable_pct,
      min: 0,
      max: 100,
      step: 2,
      unit: '%',
      onChange: (v: number) => updateParameters({ renewable_pct: v }),
    },
    {
      label: 'Green Space',
      value: parameters.green_space_pct,
      min: 5,
      max: 60,
      step: 1,
      unit: '%',
      onChange: (v: number) => updateParameters({ green_space_pct: v }),
    },
    {
      label: 'Time of Day',
      value: parameters.time_of_day_hour,
      min: 0,
      max: 23,
      step: 1,
      unit: 'h',
      onChange: (v: number) => updateParameters({ time_of_day_hour: v }),
    },
  ];

  return (
    <div className="p-4 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-sm font-bold text-white">City Health Overview</h2>
          <p className="text-[11px] text-slate-400">Weighted urban statistical index</p>
        </div>
        <button
          type="button"
          onClick={() => setActiveSection('settings')}
          className="text-[11px] text-[#EA580C] hover:underline"
        >
          Tune Weights
        </button>
      </div>

      {simulation ? (
        <div className="rounded-2xl bg-[#050B14]/65 border border-slate-800/90 p-4">
          <CityHealthGauge health={simulation.city_health} />
        </div>
      ) : (
        <ModuleSkeleton compact />
      )}

      {/* Live Quick Simulation Controls */}
      <div className="rounded-2xl bg-[#050B14]/65 border border-slate-800/90 p-4 space-y-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#EA580C]" />
            Live Twin Parameters
          </span>
          <span className="text-[10px] font-mono text-slate-400">Real-Time SciPy</span>
        </div>

        <div className="space-y-3">
          {quickSliders.map((slider) => (
            <SliderControl
              key={slider.label}
              label={slider.label}
              value={slider.value}
              min={slider.min}
              max={slider.max}
              step={slider.step}
              unit={slider.unit}
              onChange={slider.onChange}
            />
          ))}
        </div>
      </div>

      {/* District Status Snapshot */}
      {simulation?.district_metrics && (
        <div className="rounded-2xl bg-[#050B14]/65 border border-slate-800/90 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">District Telemetry</span>
            {selectedDistrict && (
              <button
                type="button"
                onClick={() => setSelectedDistrict(null)}
                className="text-[11px] text-[#EA580C] hover:underline"
              >
                Clear Focus
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {simulation.district_metrics.map((d) => {
              const isSelected = selectedDistrict === d.id;
              const statusStyle =
                d.status === 'optimal'
                  ? 'text-[#00E5A0] bg-[#00E5A0]/10 border-[#00E5A0]/25'
                  : d.status === 'elevated'
                  ? 'text-[#FFB547] bg-[#FFB547]/10 border-[#FFB547]/25'
                  : 'text-[#FF4757] bg-[#FF4757]/10 border-[#FF4757]/25';
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDistrict(isSelected ? null : d.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                    isSelected
                      ? 'bg-[#EA580C]/15 border-[#EA580C]/50'
                      : 'bg-[#0B1424]/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="font-medium text-slate-100">{d.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      AQI {d.aqi.toFixed(0)} • {d.energy_demand_mw.toFixed(0)} MW
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-medium capitalize ${statusStyle}`}
                  >
                    {d.status}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function renderActiveRightModule(section: NavSection) {
  switch (section) {
    case 'clo1_twin':
      return <CLO1TwinModule />;
    case 'clo2_twin':
      return <CLO2TwinModule />;
    case 'clo3_twin':
      return <CLO3TwinModule />;
    case 'command_center':
      return <CommandCenterRightPanel />;
    case 'traffic':
      return <TrafficModule />;
    case 'energy':
      return <EnergyModule />;
    case 'population':
      return <PopulationModule />;
    case 'environment':
      return <EnvironmentModule />;
    case 'water':
      return <WaterModule />;
    case 'risk':
      return <RiskAnalyzerModule />;
    case 'emergency':
      return <EmergencyCenterPage />;
    default:
      return <CommandCenterRightPanel />;
  }
}

function renderWorkspacePage(section: NavSection) {
  switch (section) {
    case 'lab':
      return <StatisticalLabPage />;
    case 'datasets':
      return <DatasetManagerPage />;
    case 'reports':
      return <ReportsPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return null;
  }
}

export function CommandCenterLayout() {
  const activeSection = useCityStore((s) => s.activeSection);
  const sidebarCollapsed = useCityStore((s) => s.sidebarCollapsed);
  const drawerOpen = useCityStore((s) => s.drawerOpen);
  const theme = useCityStore((s) => s.theme);
  const cityTime = useCityStore((s) => s.cityTime);
  const lowGraphics = useCityStore((s) => s.lowGraphics);
  const reducedMotion = useCityStore((s) => s.reducedMotion);
  const cameraPreset = useCityStore((s) => s.cameraPreset);
  const cameraNonce = useCityStore((s) => s.cameraNonce);
  const overlayMode = useCityStore((s) => s.overlayMode);
  const selectedDistrict = useCityStore((s) => s.selectedDistrict);
  const selectedBuilding = useCityStore((s) => s.selectedBuilding);
  const parameters = useCityStore((s) => s.parameters);
  const simulation = useCityStore((s) => s.simulation);
  const simLoading = useCityStore((s) => s.simLoading);
  const simError = useCityStore((s) => s.simError);
  const demoActive = useCityStore((s) => s.demoActive);

  const setView = useCityStore((s) => s.setView);
  const setActiveSection = useCityStore((s) => s.setActiveSection);
  const toggleSidebar = useCityStore((s) => s.toggleSidebar);
  const setDrawerOpen = useCityStore((s) => s.setDrawerOpen);
  const setTheme = useCityStore((s) => s.setTheme);
  const setCityTime = useCityStore((s) => s.setCityTime);
  const setLowGraphics = useCityStore((s) => s.setLowGraphics);
  const triggerCameraPreset = useCityStore((s) => s.triggerCameraPreset);
  const setOverlayMode = useCityStore((s) => s.setOverlayMode);
  const setSelectedDistrict = useCityStore((s) => s.setSelectedDistrict);
  const setSelectedBuilding = useCityStore((s) => s.setSelectedBuilding);
  const resetSimulation = useCityStore((s) => s.resetSimulation);
  const runSimulationNow = useCityStore((s) => s.runSimulationNow);
  const setDemoActive = useCityStore((s) => s.setDemoActive);
  const setDemoStep = useCityStore((s) => s.setDemoStep);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [activeDrawerTab, setActiveDrawerTab] = useState<'telemetry' | 'proofs' | 'decisions' | null>(null);
  const [rightPanelMaximized, setRightPanelMaximized] = useState(false);
  const [drawerMaximized, setDrawerMaximized] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (mobileMenuOpen) {
        setMobileMenuOpen(false);
      } else if (selectedBuilding) {
        setSelectedBuilding(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen, selectedBuilding, setSelectedBuilding]);

  const activeItem = useMemo(
    () => NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0],
    [activeSection]
  );

  // Proofs and insights tailored to current 3D module
  const { activeProofs, filteredInsights } = useMemo(() => {
    if (!simulation) {
      return { activeProofs: [] as MathProof[], filteredInsights: [] as StatisticalInsight[] };
    }
    const proofsBySection: Partial<Record<NavSection, MathProof[]>> = {
      clo1_twin: [
        ...simulation.traffic.proofs.slice(0, 2),
        ...simulation.water.proofs.slice(0, 2),
      ],
      clo2_twin: [
        ...simulation.risk.proofs.slice(0, 2),
        ...simulation.environment.proofs.slice(0, 2),
      ],
      clo3_twin: [
        ...simulation.energy.proofs.slice(0, 2),
        ...simulation.traffic.proofs.slice(2, 4),
      ],
      traffic: simulation.traffic.proofs,
      energy: simulation.energy.proofs,
      population: simulation.population.proofs,
      environment: simulation.environment.proofs,
      water: simulation.water.proofs,
      risk: simulation.risk.proofs,
      command_center: [
        ...simulation.traffic.proofs.slice(0, 1),
        ...simulation.energy.proofs.slice(0, 1),
        ...simulation.environment.proofs.slice(0, 1),
        ...simulation.water.proofs.slice(0, 1),
        ...simulation.risk.proofs.slice(0, 1),
      ],
      emergency: [
        ...simulation.risk.proofs.slice(0, 2),
        ...simulation.energy.proofs.slice(0, 1),
        ...simulation.water.proofs.slice(0, 1),
      ],
    };

    const proofs = proofsBySection[activeSection] ?? [];
    const insights =
      activeSection === 'clo1_twin' ||
      activeSection === 'clo2_twin' ||
      activeSection === 'clo3_twin' ||
      activeSection === 'command_center' ||
      activeSection === 'emergency'
        ? simulation.decisions
        : simulation.decisions.filter(
            (d) => d.module.toLowerCase().includes(activeSection) || activeSection === 'risk'
          );

    return {
      activeProofs: proofs,
      filteredInsights: insights.length > 0 ? insights : simulation.decisions,
    };
  }, [simulation, activeSection]);

  const handleToggleDemo = () => {
    if (demoActive) {
      setDemoActive(false);
    } else {
      setDemoStep(0);
      setDemoActive(true);
    }
  };

  const handleSelectNav = (id: NavSection) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  const twinItems = NAV_ITEMS.filter((n) => n.group === 'twin');
  const workspaceItems = NAV_ITEMS.filter((n) => n.group === 'workspace');

  return (
    <div className="h-screen w-full overflow-hidden flex flex-col bg-[var(--cv-bg)] text-[var(--cv-text)]">
      {/* Top Navigation Bar */}
      <header className="h-14 shrink-0 cv-glass border-b border-slate-700/60 px-3 sm:px-4 flex items-center justify-between gap-2 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setView('landing')}
            title="Return to Landing Hero"
            className="p-1.5 rounded-lg text-slate-400 hover:text-[#EA580C] hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            aria-label="Return to Landing Page"
          >
            <Home className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('clo1_twin')}
            className="flex items-center gap-2 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] rounded-lg px-1"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#EA580C]/25 to-[#DC2626]/30 border border-[#EA580C]/40 flex items-center justify-center shrink-0">
              <Cpu className="w-4 h-4 text-[#EA580C]" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-bold leading-none text-white truncate">
                City<span className="text-[#EA580C]">Verse</span>
              </div>
              <div className="hidden sm:block text-[10px] text-slate-400 truncate mt-0.5">
                Urban Statistical Command Center
              </div>
            </div>
          </button>

          {/* Active Simulation Status Pill */}
          <div className="hidden xl:flex items-center gap-2 ml-3 px-2.5 py-1 rounded-full bg-[#050B14]/70 border border-slate-700/70 text-[11px]">
            {simError ? (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-[#FF4757]" />
                <span className="text-[#FF4757] font-medium truncate max-w-[160px]" title={simError}>
                  Sim Error
                </span>
                <button
                  type="button"
                  onClick={() => void runSimulationNow()}
                  className="text-[#EA580C] hover:underline ml-1"
                >
                  Retry
                </button>
              </>
            ) : simLoading ? (
              <>
                <span className="relative flex h-2 w-2">
                  {!reducedMotion && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#EA580C] opacity-75" />
                  )}
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#EA580C]" />
                </span>
                <span className="text-[#EA580C] font-mono">Computing Twin…</span>
              </>
            ) : (
              <>
                <span className="relative flex h-2 w-2">
                  {!reducedMotion && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00E5A0] opacity-75" />
                  )}
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00E5A0]" />
                </span>
                <span className="text-slate-300 font-mono">Live Simulation</span>
              </>
            )}
          </div>
        </div>

        {/* Right Toolbar Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <SimulationClock baseHour={parameters.time_of_day_hour} />

          {/* 3D Day/Night Toggle */}
          <button
            type="button"
            onClick={() => setCityTime(cityTime === 'night' ? 'day' : 'night')}
            title={`Switch 3D City to ${cityTime === 'night' ? 'Daylight' : 'Night'} mode`}
            aria-label={`3D City lighting: ${cityTime}. Click to toggle.`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#050B14]/65 border border-slate-700/70 text-xs text-slate-200 hover:border-[#EA580C]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          >
            {cityTime === 'night' ? (
              <Moon className="w-3.5 h-3.5 text-[#EA580C]" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-[#FFB547]" />
            )}
            <span className="hidden sm:inline capitalize">{cityTime}</span>
          </button>

          {/* UI Light/Dark Theme Toggle */}
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={`Switch UI theme to ${theme === 'dark' ? 'Light' : 'Dark'}`}
            aria-label={`UI theme: ${theme}. Click to toggle.`}
            className="p-2 rounded-lg bg-[#050B14]/65 border border-slate-700/70 text-slate-200 hover:border-[#EA580C]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          >
            <Palette className="w-3.5 h-3.5 text-[#EF4444]" />
          </button>

          {/* Professor Demo Mode */}
          <button
            type="button"
            onClick={handleToggleDemo}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
              demoActive
                ? 'bg-[#DC2626]/30 border-[#EA580C] text-white shadow-glow-purple'
                : 'bg-[#050B14]/65 border-slate-700/70 text-slate-200 hover:border-[#DC2626]/60'
            }`}
          >
            <Presentation className="w-3.5 h-3.5 text-[#EA580C]" />
            <span className="hidden md:inline">Demo Mode</span>
          </button>

          {/* Reset Simulation */}
          <button
            type="button"
            onClick={resetSimulation}
            title="Reset all simulation parameters to baseline"
            aria-label="Reset simulation"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#050B14]/65 border border-slate-700/70 text-xs text-slate-200 hover:border-[#FFB547]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#FFB547]" />
            <span className="hidden xl:inline">Reset</span>
          </button>

          {/* Quick Export Report */}
          <button
            type="button"
            onClick={() => setActiveSection('reports')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r text-xs font-semibold hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] ${
              theme === 'light'
                ? 'from-[#18181B] via-[#C2410C] to-[#DC2626] text-white cv-keep-white'
                : 'from-[#EA580C] to-[#DC2626] text-white cv-keep-white'
            }`}
          >
            <FileBarChart2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export Report</span>
          </button>
        </div>
      </header>

      {/* Main Body */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Mobile Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 bg-black/60 z-30 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        )}

        {/* Left Collapsible Sidebar */}
        <aside
          aria-label="Primary Navigation"
          className={`${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          } fixed lg:static inset-y-0 left-0 z-40 lg:z-20 flex flex-col cv-glass border-r border-slate-700/60 transition-all duration-200 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-64'
          }`}
        >
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-slate-800/80">
            {!sidebarCollapsed && (
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                Modules & Labs
              </span>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 ml-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
            {/* Group 1: 3D Digital Twin Modules */}
            <div className="space-y-1">
              {!sidebarCollapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  3D Twin Modules
                </div>
              )}
              {twinItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`relative w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                      isActive
                        ? 'bg-[#EA580C]/15 text-white border border-[#EA580C]/40 shadow-[0_0_16px_rgba(234,88,12,0.16)]'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#EA580C]" />
                    )}
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#EA580C]' : 'text-slate-400'
                      }`}
                    />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>

            {/* Group 2: Statistical Workspaces */}
            <div className="space-y-1 pt-2 border-t border-slate-800/80">
              {!sidebarCollapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Statistical Labs & Ops
                </div>
              )}
              {workspaceItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`relative w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
                      isActive
                        ? 'bg-[#DC2626]/20 text-white border border-[#DC2626]/50 shadow-[0_0_16px_rgba(124,58,237,0.2)]'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#EF4444]" />
                    )}
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#EF4444]' : 'text-slate-400'
                      }`}
                    />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          </nav>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
          {activeItem.is3DView ? (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* 3D City Centerpiece + Bottom Drawer */}
              <div
                className={
                  rightPanelMaximized
                    ? 'hidden'
                    : 'flex-1 min-w-0 min-h-0 flex flex-col relative'
                }
              >
                {/* 3D Canvas Area */}
                <div
                  className={
                    drawerMaximized
                      ? 'hidden'
                      : 'relative flex-1 min-h-[260px] bg-[#050B14] overflow-hidden'
                  }
                >
                  <CityCanvas3D
                    simulation={simulation}
                    parameters={parameters}
                    cityTime={cityTime}
                    lowGraphics={lowGraphics}
                    reducedMotion={reducedMotion}
                    overlayMode={overlayMode}
                    cameraPreset={cameraPreset}
                    cameraNonce={cameraNonce}
                    selectedDistrict={selectedDistrict}
                    onSelectBuilding={(b) => setSelectedBuilding(b)}
                    onWebGLUnavailable={() => setWebglUnavailable(true)}
                  />

                  {/* Floating Camera & Overlay Toolbar */}
                  <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none z-10">
                    <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 cv-glass rounded-xl p-1.5 border border-slate-700/70">
                      <span className="hidden sm:inline-flex items-center gap-1 px-2 text-[11px] text-slate-400">
                        <Camera className="w-3.5 h-3.5 text-[#EA580C]" />
                      </span>
                      <button
                        type="button"
                        onClick={() => triggerCameraPreset('isometric')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                          cameraPreset === 'isometric'
                            ? 'bg-[#EA580C]/20 text-[#EA580C] border border-[#EA580C]/40'
                            : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        Isometric
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerCameraPreset('top')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                          cameraPreset === 'top'
                            ? 'bg-[#EA580C]/20 text-[#EA580C] border border-[#EA580C]/40'
                            : 'text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        Top-Down
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerCameraPreset('reset')}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-300 hover:bg-white/10 transition-colors"
                      >
                        Reset View
                      </button>
                    </div>

                    {/* Overlay Selector & Low-Graphics Badge */}
                    <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                      <div className="cv-glass rounded-xl px-2.5 py-1.5 border border-slate-700/70 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#EF4444]" />
                        <label htmlFor="overlay-select" className="sr-only">
                          3D City Overlay Mode
                        </label>
                        <select
                          id="overlay-select"
                          value={overlayMode}
                          onChange={(e) => setOverlayMode(e.target.value as CityOverlayMode)}
                          className="bg-transparent text-xs text-slate-100 focus:outline-none cursor-pointer"
                        >
                          {OVERLAY_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id} className="bg-[#0B1424] text-slate-100">
                              Overlay: {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => setLowGraphics(!lowGraphics)}
                        title="Toggle Low-Graphics performance mode"
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-mono border transition-colors ${
                          lowGraphics
                            ? 'bg-[#FFB547]/15 border-[#FFB547]/45 text-[#FFB547]'
                            : 'cv-glass border-slate-700/70 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {lowGraphics ? 'Low-GFX ON' : 'HD 3D'}
                      </button>

                      {webglUnavailable && (
                        <span className="px-2.5 py-1.5 rounded-xl text-[11px] font-mono bg-[#FFB547]/15 border border-[#FFB547]/45 text-[#FFB547]">
                          2D Twin Fallback
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quick District Filter Chips */}
                  <div className="absolute bottom-3 left-3 hidden sm:flex flex-wrap items-center gap-1.5 z-10 pointer-events-auto">
                    {DISTRICT_CHIPS.map((d) => {
                      const active = selectedDistrict === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setSelectedDistrict(active ? null : d.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium backdrop-blur-md border transition-all ${
                            active
                              ? 'bg-[#EA580C]/25 border-[#EA580C] text-white'
                              : 'bg-[#050B14]/70 border-slate-700/70 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Floating Clickable Building Inspector */}
                  {selectedBuilding && (
                    <div className="absolute bottom-3 right-3 z-20 max-w-[calc(100%-1.5rem)]">
                      <BuildingInspector
                        building={selectedBuilding}
                        onClose={() => setSelectedBuilding(null)}
                      />
                    </div>
                  )}
                </div>

                {/* Expandable Bottom Statistical Analysis Drawer */}
                <section
                  aria-label="Statistical Analysis Drawer"
                  className={`cv-glass border-t border-slate-700/70 z-10 ${
                    drawerMaximized ? 'flex-1 min-h-0 flex flex-col' : 'shrink-0'
                  }`}
                >
                  <div className="w-full px-4 py-2 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        if (drawerOpen && drawerMaximized) setDrawerMaximized(false);
                        setDrawerOpen(!drawerOpen);
                      }}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 py-0.5 text-left hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] rounded"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <BarChart3 className="w-4 h-4 text-[#EA580C] shrink-0" />
                        <span className="font-semibold text-white truncate">
                          Statistical Analysis Drawer — {activeItem.label}
                        </span>
                        <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#EA580C]/10 text-[#EA580C] border border-[#EA580C]/25">
                          {activeProofs.length} Proofs • {filteredInsights.length} Decisions
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-slate-400 shrink-0">
                        <span>{drawerOpen ? 'Collapse' : 'Expand'}</span>
                        {drawerOpen ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronUp className="w-4 h-4" />
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!drawerMaximized) {
                          setDrawerOpen(true);
                          setDrawerMaximized(true);
                        } else {
                          setDrawerMaximized(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EA580C]/15 border border-[#EA580C]/35 text-[11px] font-semibold text-[#EA580C] hover:bg-[#EA580C]/25 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                      title={drawerMaximized ? 'Restore Drawer' : 'Maximize Drawer'}
                    >
                      {drawerMaximized ? (
                        <>
                          <Minimize2 className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Maximize</span>
                        </>
                      )}
                    </button>
                  </div>

                  {drawerOpen && (
                    <div
                      className={`border-t border-slate-800/90 p-3 overflow-y-auto space-y-2 ${
                        drawerMaximized ? 'flex-1 min-h-0' : 'max-h-[38vh]'
                      }`}
                    >
                      {/* 1. Module Telemetry Profile */}
                      <div className="rounded-xl bg-[#050B14]/65 border border-slate-800 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveDrawerTab(activeDrawerTab === 'telemetry' ? null : 'telemetry')
                          }
                          className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-200 hover:bg-white/[0.03] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                        >
                          <span>Module Telemetry Profile</span>
                          {activeDrawerTab === 'telemetry' ? (
                            <ChevronUp className="w-4 h-4 text-[#EA580C]" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                        {activeDrawerTab === 'telemetry' && (
                          <div className="px-3.5 pb-3 pt-1 border-t border-slate-800/80">
                            <DrawerSummaryChart section={activeSection} simulation={simulation} />
                          </div>
                        )}
                      </div>

                      {/* 2. Step-by-Step Mathematical Proofs */}
                      <div className="rounded-xl bg-[#050B14]/65 border border-slate-800 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveDrawerTab(activeDrawerTab === 'proofs' ? null : 'proofs')
                          }
                          className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-200 hover:bg-white/[0.03] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                        >
                          <div className="flex items-center gap-2">
                            <span>Step-by-Step Mathematical Proofs</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#EA580C]/10 text-[#EA580C] border border-[#EA580C]/25">
                              {activeProofs.length}
                            </span>
                          </div>
                          {activeDrawerTab === 'proofs' ? (
                            <ChevronUp className="w-4 h-4 text-[#EA580C]" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                        {activeDrawerTab === 'proofs' && (
                          <div className="px-3.5 pb-3 pt-2 border-t border-slate-800/80">
                            {activeProofs.length > 0 ? (
                              <MathProofList proofs={activeProofs} defaultOpenIndex={0} />
                            ) : (
                              <div className="text-xs text-slate-400 py-2">
                                Run simulation to compute statistical proofs.
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 3. Urban Decision Engine */}
                      <div className="rounded-xl bg-[#050B14]/65 border border-slate-800 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveDrawerTab(activeDrawerTab === 'decisions' ? null : 'decisions')
                          }
                          className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-200 hover:bg-white/[0.03] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                        >
                          <div className="flex items-center gap-2">
                            <span>Urban Decision Engine</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#EA580C]/10 text-[#EA580C] border border-[#EA580C]/25">
                              {filteredInsights.length}
                            </span>
                          </div>
                          {activeDrawerTab === 'decisions' ? (
                            <ChevronUp className="w-4 h-4 text-[#EA580C]" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400" />
                          )}
                        </button>
                        {activeDrawerTab === 'decisions' && (
                          <div className="px-3.5 pb-3 pt-2 border-t border-slate-800/80">
                            {filteredInsights.length > 0 ? (
                              <DecisionEnginePanel insights={filteredInsights} />
                            ) : (
                              <div className="text-xs text-slate-400 py-2">
                                No active statistical alerts.
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* Right Module Control Panel */}
              <aside
                aria-label={`${activeItem.label} Controls`}
                className={
                  rightPanelMaximized
                    ? 'w-full flex-1 min-h-0 cv-glass overflow-y-auto'
                    : 'w-full lg:w-[390px] xl:w-[420px] shrink-0 cv-glass border-t lg:border-t-0 lg:border-l border-slate-700/60 overflow-y-auto max-h-[44vh] lg:max-h-none'
                }
              >
                <div className="sticky top-0 z-20 flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-800/80 cv-glass">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 truncate">
                    {activeItem.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRightPanelMaximized((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EA580C]/15 border border-[#EA580C]/35 text-[11px] font-semibold text-[#EA580C] hover:bg-[#EA580C]/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                    title={rightPanelMaximized ? 'Restore Split View' : 'Maximize Panel'}
                  >
                    {rightPanelMaximized ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Maximize</span>
                      </>
                    )}
                  </button>
                </div>
                <div className={rightPanelMaximized ? 'p-4 sm:p-6 max-w-6xl mx-auto' : 'p-4'}>
                  <Suspense fallback={<ModuleSkeleton compact />}>
                    {renderActiveRightModule(activeSection)}
                  </Suspense>
                </div>
              </aside>
            </div>
          ) : (
            /* Full-Workspace Analytical Views */
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-slate-700/60 cv-glass flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-base sm:text-lg font-bold text-white">
                    {activeItem.label}
                  </h1>
                  <p className="text-xs text-slate-400">{activeItem.subtitle}</p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveSection('clo1_twin')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#EA580C]/15 border border-[#EA580C]/40 text-xs font-semibold text-[#EA580C] hover:bg-[#EA580C]/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Return to 3D Twin</span>
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeSection}
                    initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="h-full"
                  >
                    <Suspense fallback={<WorkspaceSkeleton />}>
                      {renderWorkspacePage(activeSection)}
                    </Suspense>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Floating Professor Demo Mode Card */}
      <ProfessorDemoMode />
    </div>
  );
}

function WorkspaceSkeleton() {
  return <ModuleSkeleton />;
}
