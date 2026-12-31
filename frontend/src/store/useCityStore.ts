import { create } from 'zustand';
import type {
  BuildingInfo,
  CityParameters,
  DistrictId,
  FullSimulationResponse,
  NavSection,
} from '../types/cityverse';
import { api } from '../services/api';

export const DEFAULT_CITY_PARAMETERS: CityParameters = {
  vehicle_count: 42000,
  avg_vehicle_speed: 44,
  road_capacity: 55000,
  traffic_density: 0.68,
  signal_duration_sec: 45,
  time_of_day_hour: 18,
  incident_probability: 0.08,

  population: 650000,
  residential_buildings: 4200,
  commercial_buildings: 850,
  industrial_demand_mw: 210,
  temperature_c: 27,
  renewable_pct: 32,
  power_capacity_mw: 820,

  birth_rate_per_1000: 14.5,
  death_rate_per_1000: 7.2,
  migration_rate_per_1000: 8.5,
  forecast_years: 10,
  housing_capacity: 230000,

  vehicle_emissions_factor: 1.0,
  industrial_emissions_factor: 1.0,
  green_space_pct: 24,
  wind_speed_kmh: 14,

  daily_water_per_capita_l: 165,
  reservoir_capacity_ml: 4500,
  water_supply_ml_day: 145,
  leakage_pct: 11,
  seasonal_demand_factor: 1.08,

  emergency_event: 'none',
  emergency_severity: 0.5,
  emergency_duration_hours: 12,

  health_weights: {
    traffic: 0.22,
    energy: 0.22,
    water: 0.2,
    environment: 0.18,
    infrastructure: 0.18,
  },
};

export type CameraPreset = 'isometric' | 'top' | 'reset';
export type CityOverlayMode = 'none' | 'traffic' | 'energy' | 'pollution' | 'water' | 'population' | 'risk';

interface CityStore {
  view: 'landing' | 'app';
  activeSection: NavSection;
  sidebarCollapsed: boolean;
  drawerOpen: boolean;

  theme: 'dark' | 'light';
  cityTime: 'night' | 'day';
  lowGraphics: boolean;
  reducedMotion: boolean;

  cameraPreset: CameraPreset;
  cameraNonce: number;
  overlayMode: CityOverlayMode;
  selectedDistrict: DistrictId | null;
  selectedBuilding: BuildingInfo | null;

  parameters: CityParameters;
  simulation: FullSimulationResponse | null;
  simLoading: boolean;
  simError: string | null;

  demoActive: boolean;
  demoStep: number;

  setView: (view: 'landing' | 'app') => void;
  setActiveSection: (section: NavSection) => void;
  toggleSidebar: () => void;
  setDrawerOpen: (open: boolean) => void;
  setTheme: (theme: 'dark' | 'light') => void;
  setCityTime: (time: 'night' | 'day') => void;
  setLowGraphics: (low: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;

  triggerCameraPreset: (preset: CameraPreset) => void;
  setOverlayMode: (mode: CityOverlayMode) => void;
  setSelectedDistrict: (d: DistrictId | null) => void;
  setSelectedBuilding: (b: BuildingInfo | null) => void;

  updateParameters: (patch: Partial<CityParameters>, immediate?: boolean) => void;
  resetSimulation: () => void;
  runSimulationNow: (paramsOverride?: CityParameters) => Promise<void>;

  setDemoActive: (active: boolean) => void;
  setDemoStep: (step: number) => void;
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

export const useCityStore = create<CityStore>((set, get) => ({
  view: 'landing',
  activeSection: 'clo1_twin',
  sidebarCollapsed: false,
  drawerOpen: true,

  theme: 'light',
  cityTime: 'day',
  lowGraphics: false,
  reducedMotion: false,

  cameraPreset: 'isometric',
  cameraNonce: 0,
  overlayMode: 'none',
  selectedDistrict: null,
  selectedBuilding: null,

  parameters: DEFAULT_CITY_PARAMETERS,
  simulation: null,
  simLoading: false,
  simError: null,

  demoActive: false,
  demoStep: 0,

  setView: (view) => set({ view }),
  setActiveSection: (activeSection) => {
    const overlayBySection: Partial<Record<NavSection, CityOverlayMode>> = {
      clo1_twin: 'none',
      clo2_twin: 'risk',
      clo3_twin: 'energy',
      traffic: 'traffic',
      energy: 'energy',
      population: 'population',
      environment: 'pollution',
      water: 'water',
      risk: 'risk',
      command_center: 'none',
    };
    set({
      activeSection,
      overlayMode: overlayBySection[activeSection] ?? get().overlayMode,
    });
  },
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),

  setTheme: (theme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      document.documentElement.classList.toggle('light', theme === 'light');
    }
    set({ theme });
  },

  setCityTime: (cityTime) => set({ cityTime }),
  setLowGraphics: (lowGraphics) => set({ lowGraphics }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),

  triggerCameraPreset: (cameraPreset) =>
    set((s) => ({ cameraPreset, cameraNonce: s.cameraNonce + 1 })),
  setOverlayMode: (overlayMode) => set({ overlayMode }),
  setSelectedDistrict: (selectedDistrict) => set({ selectedDistrict }),
  setSelectedBuilding: (selectedBuilding) => set({ selectedBuilding }),

  updateParameters: (patch, immediate = false) => {
    const nextParams: CityParameters = {
      ...get().parameters,
      ...patch,
      health_weights: patch.health_weights
        ? { ...get().parameters.health_weights, ...patch.health_weights }
        : get().parameters.health_weights,
    };
    set({ parameters: nextParams });

    if (debounceTimer) clearTimeout(debounceTimer);
    if (immediate) {
      void get().runSimulationNow(nextParams);
    } else {
      debounceTimer = setTimeout(() => {
        void get().runSimulationNow(get().parameters);
      }, 180);
    }
  },

  resetSimulation: () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    const fresh = { ...DEFAULT_CITY_PARAMETERS };
    set({
      parameters: fresh,
      selectedBuilding: null,
      selectedDistrict: null,
      overlayMode: 'none',
    });
    void get().runSimulationNow(fresh);
  },

  runSimulationNow: async (paramsOverride) => {
    const params = paramsOverride ?? get().parameters;
    set({ simLoading: true, simError: null });
    try {
      const result = await api.runSimulation(params);
      set({ simulation: result, simLoading: false });
    } catch (err) {
      set({
        simLoading: false,
        simError: err instanceof Error ? err.message : 'Failed to run simulation',
      });
    }
  },

  setDemoActive: (demoActive) => set({ demoActive }),
  setDemoStep: (demoStep) => set({ demoStep }),
}));
