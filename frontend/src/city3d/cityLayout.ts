import type {
  BuildingInfo,
  CityParameters,
  DistrictId,
  DistrictMetric,
  FullSimulationResponse,
} from '../types/cityverse';
import type { CityOverlayMode } from '../store/useCityStore';

export interface DistrictZone {
  id: DistrictId;
  label: string;
  subtitle: string;
  center: [number, number];
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  accentColor: string;
  padTintNight: string;
  padTintDay: string;
}

export interface RoadSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  districtHint: DistrictId;
  isArterial: boolean;
}

export interface RoadIntersection {
  id: string;
  x: number;
  z: number;
  size: number;
  districtHint: DistrictId;
}

export interface FillerBuilding {
  id: string;
  district: DistrictId;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  colorNight: string;
  colorDay: string;
  isLit: boolean;
}

export interface TreeInstance {
  id: string;
  x: number;
  z: number;
  scale: number;
  variant: 'pine' | 'broad';
}

export interface StreetlightInstance {
  id: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface VehicleLoop {
  id: string;
  points: [number, number][];
  laneOffset: number;
}

export const DISTRICT_ZONES: DistrictZone[] = [
  {
    id: 'downtown',
    label: 'Downtown Core',
    subtitle: 'Financial & Command Spires',
    center: [0, 0],
    bounds: { minX: -13.2, maxX: 13.2, minZ: -12.2, maxZ: 12.2 },
    accentColor: '#EA580C',
    padTintNight: '#0B1E36',
    padTintDay: '#CBD5E1',
  },
  {
    id: 'residential',
    label: 'West Residential',
    subtitle: 'High-Density Housing Towers',
    center: [-29.8, 0],
    bounds: { minX: -41.8, maxX: -17.8, minZ: -12.2, maxZ: 12.2 },
    accentColor: '#EF4444',
    padTintNight: '#121836',
    padTintDay: '#D4D8E8',
  },
  {
    id: 'commercial',
    label: 'East Commercial',
    subtitle: 'Retail Plazas & Transit Hub',
    center: [29.8, 0],
    bounds: { minX: 17.8, maxX: 41.8, minZ: -12.2, maxZ: 12.2 },
    accentColor: '#F59E0B',
    padTintNight: '#1E1A2E',
    padTintDay: '#DFDBD2',
  },
  {
    id: 'healthcare',
    label: 'Healthcare District',
    subtitle: 'Medical Center & Clinics',
    center: [-22, -26.3],
    bounds: { minX: -41.8, maxX: -2.2, minZ: -35.8, maxZ: -16.8 },
    accentColor: '#F43F5E',
    padTintNight: '#1D1426',
    padTintDay: '#E2D7DC',
  },
  {
    id: 'green_zone',
    label: 'Eco & Water Zone',
    subtitle: 'Parks, Canopy & Reservoir',
    center: [22, -26.3],
    bounds: { minX: 2.2, maxX: 41.8, minZ: -35.8, maxZ: -16.8 },
    accentColor: '#10B981',
    padTintNight: '#092420',
    padTintDay: '#C8E6D5',
  },
  {
    id: 'industrial',
    label: 'South Industrial',
    subtitle: 'Power Grid & Manufacturing',
    center: [0, 26.3],
    bounds: { minX: -41.8, maxX: 41.8, minZ: 16.8, maxZ: 35.8 },
    accentColor: '#F97316',
    padTintNight: '#1D161C',
    padTintDay: '#D6D0C8',
  },
];

export const DISTRICT_BY_ID: Record<DistrictId, DistrictZone> = DISTRICT_ZONES.reduce(
  (acc, zone) => {
    acc[zone.id] = zone;
    return acc;
  },
  {} as Record<DistrictId, DistrictZone>
);

export const LANDMARK_BUILDINGS: BuildingInfo[] = [
  // Downtown (4)
  {
    id: 'dt-apex-spire',
    name: 'Apex Command Spire',
    type: 'Skyscraper',
    district: 'downtown',
    districtLabel: 'Downtown Core',
    capacityLabel: 'Workforce Capacity',
    capacityValue: '14,500',
    energyMw: 42.5,
    waterMl: 1.8,
    status: 'Nominal',
    statNote: 'Primary smart-grid telemetry & municipal AI operations center.',
    position: [0, 0, 0],
  },
  {
    id: 'dt-nexus-finance',
    name: 'Nexus Financial Tower',
    type: 'Skyscraper',
    district: 'downtown',
    districtLabel: 'Downtown Core',
    capacityLabel: 'Workforce Capacity',
    capacityValue: '11,200',
    energyMw: 34.0,
    waterMl: 1.4,
    status: 'Nominal',
    statNote: 'High-efficiency glass facade with automated HVAC demand balancing.',
    position: [-7.4, 0, -5.6],
  },
  {
    id: 'dt-civic-analytics',
    name: 'Civic Analytics Hub',
    type: 'Skyscraper',
    district: 'downtown',
    districtLabel: 'Downtown Core',
    capacityLabel: 'Compute Rack Load',
    capacityValue: '9,400',
    energyMw: 38.2,
    waterMl: 2.1,
    status: 'Nominal',
    statNote: 'Houses real-time traffic signal optimization & statistical forecasting nodes.',
    position: [7.6, 0, -5.2],
  },
  {
    id: 'dt-metro-exchange',
    name: 'Metro Exchange Center',
    type: 'Skyscraper',
    district: 'downtown',
    districtLabel: 'Downtown Core',
    capacityLabel: 'Occupancy',
    capacityValue: '8,800',
    energyMw: 29.4,
    waterMl: 1.2,
    status: 'Nominal',
    statNote: 'Connected directly to downtown pedestrian skyways and transit spine.',
    position: [6.8, 0, 6.2],
  },

  // Residential (4)
  {
    id: 'res-horizon-north',
    name: 'Horizon Heights North',
    type: 'Residential Tower',
    district: 'residential',
    districtLabel: 'West Residential',
    capacityLabel: 'Housing Units',
    capacityValue: '2,400 units',
    energyMw: 18.6,
    waterMl: 3.4,
    status: 'Nominal',
    statNote: 'High-density smart residential block with rooftop solar microgrid.',
    position: [-34.5, 0, -5.8],
  },
  {
    id: 'res-solstice-towers',
    name: 'Solstice Residences',
    type: 'Residential Tower',
    district: 'residential',
    districtLabel: 'West Residential',
    capacityLabel: 'Housing Units',
    capacityValue: '3,100 units',
    energyMw: 21.4,
    waterMl: 4.1,
    status: 'Nominal',
    statNote: 'Peak domestic water & evening energy draw scales with population growth.',
    position: [-23.8, 0, -4.5],
  },
  {
    id: 'res-aurora-terrace',
    name: 'Aurora Terrace Towers',
    type: 'Residential Tower',
    district: 'residential',
    districtLabel: 'West Residential',
    capacityLabel: 'Housing Units',
    capacityValue: '2,750 units',
    energyMw: 19.2,
    waterMl: 3.8,
    status: 'Nominal',
    statNote: 'Equipped with greywater recycling and thermal insulation.',
    position: [-34.2, 0, 5.4],
  },
  {
    id: 'res-meridian-complex',
    name: 'Meridian Housing Complex',
    type: 'Residential Tower',
    district: 'residential',
    districtLabel: 'West Residential',
    capacityLabel: 'Housing Units',
    capacityValue: '2,200 units',
    energyMw: 16.5,
    waterMl: 3.1,
    status: 'Nominal',
    statNote: 'Adjacent to elevated monorail West Station for commuter relief.',
    position: [-23.4, 0, 5.8],
  },

  // Commercial (4)
  {
    id: 'com-grand-mall',
    name: 'Metro Grand Mall',
    type: 'Shopping Mall',
    district: 'commercial',
    districtLabel: 'East Commercial',
    capacityLabel: 'Daily Footfall',
    capacityValue: '48,000 / day',
    energyMw: 36.8,
    waterMl: 2.9,
    status: 'Nominal',
    statNote: 'Atrium climate control drives midday commercial electricity peaks.',
    position: [29.6, 0, -4.6],
  },
  {
    id: 'com-transit-hub',
    name: 'Central Transit & Retail Hub',
    type: 'Shopping Mall',
    district: 'commercial',
    districtLabel: 'East Commercial',
    capacityLabel: 'Passenger Throughput',
    capacityValue: '72,000 / day',
    energyMw: 27.5,
    waterMl: 1.9,
    status: 'Nominal',
    statNote: 'Interchange linking elevated monorail loop with eastbound arterial lanes.',
    position: [22.8, 0, 5.4],
  },
  {
    id: 'com-skyline-galleria',
    name: 'Skyline Galleria',
    type: 'Shopping Mall',
    district: 'commercial',
    districtLabel: 'East Commercial',
    capacityLabel: 'Retail Suites',
    capacityValue: '320 suites',
    energyMw: 24.2,
    waterMl: 2.0,
    status: 'Nominal',
    statNote: 'Mixed-use commercial plaza with EV fast-charging underground decks.',
    position: [35.4, 0, 5.6],
  },
  {
    id: 'com-trade-plaza',
    name: 'Trade & Commerce Plaza',
    type: 'Skyscraper',
    district: 'commercial',
    districtLabel: 'East Commercial',
    capacityLabel: 'Workforce Capacity',
    capacityValue: '7,600',
    energyMw: 26.1,
    waterMl: 1.5,
    status: 'Nominal',
    statNote: 'Regional logistics headquarters and commercial brokerage offices.',
    position: [36.2, 0, -6.2],
  },

  // Healthcare (3)
  {
    id: 'hc-city-general',
    name: 'City General Hospital',
    type: 'Hospital',
    district: 'healthcare',
    districtLabel: 'Healthcare District',
    capacityLabel: 'Bed Capacity',
    capacityValue: '1,250 beds',
    energyMw: 31.0,
    waterMl: 4.6,
    status: 'Nominal',
    statNote: 'Tier-1 emergency hospital with rooftop helipad & redundant backup microgrid.',
    position: [-23.5, 0, -25.8],
  },
  {
    id: 'hc-trauma-center',
    name: 'Metropolitan Trauma Center',
    type: 'Hospital',
    district: 'healthcare',
    districtLabel: 'Healthcare District',
    capacityLabel: 'ICU & ER Bays',
    capacityValue: '420 bays',
    energyMw: 22.4,
    waterMl: 2.8,
    status: 'Nominal',
    statNote: 'Requires uninterrupted power & low-congestion ambulance corridors.',
    position: [-34.8, 0, -26.2],
  },
  {
    id: 'hc-biomed-clinic',
    name: 'BioMed Diagnostic Clinic',
    type: 'Hospital',
    district: 'healthcare',
    districtLabel: 'Healthcare District',
    capacityLabel: 'Daily Patients',
    capacityValue: '3,400 / day',
    energyMw: 14.8,
    waterMl: 1.9,
    status: 'Nominal',
    statNote: 'Air-quality sensitive respiratory & preventative care wing.',
    position: [-11.2, 0, -26.0],
  },

  // Green Zone (3)
  {
    id: 'gz-north-reservoir',
    name: 'North Water Reservoir',
    type: 'Water Reservoir',
    district: 'green_zone',
    districtLabel: 'Eco & Water Zone',
    capacityLabel: 'Storage Capacity',
    capacityValue: '4,500 ML',
    energyMw: 11.5,
    waterMl: 65.0,
    status: 'Nominal',
    statNote: 'Primary potable storage & filtration headworks supplying city mains.',
    position: [31.5, 0, -26.0],
  },
  {
    id: 'gz-ecopark',
    name: 'Central EcoPark Sanctuary',
    type: 'Park',
    district: 'green_zone',
    districtLabel: 'Eco & Water Zone',
    capacityLabel: 'Canopy Coverage',
    capacityValue: '185 hectares',
    energyMw: 1.8,
    waterMl: 3.2,
    status: 'Nominal',
    statNote: 'Urban carbon sink directly lowering district AQI and heat-island effect.',
    position: [12.5, 0, -26.2],
  },
  {
    id: 'gz-botanical',
    name: 'Civic Botanical Gardens',
    type: 'Park',
    district: 'green_zone',
    districtLabel: 'Eco & Water Zone',
    capacityLabel: 'Bio-Dome Area',
    capacityValue: '42,000 m²',
    energyMw: 4.2,
    waterMl: 2.6,
    status: 'Nominal',
    statNote: 'Geodesic conservatory & stormwater bio-retention basin.',
    position: [21.8, 0, -21.8],
  },

  // Industrial (4)
  {
    id: 'ind-power-alpha',
    name: 'Power Station Alpha',
    type: 'Power Station',
    district: 'industrial',
    districtLabel: 'South Industrial',
    capacityLabel: 'Generation Output',
    capacityValue: '820 MW',
    energyMw: 82.0,
    waterMl: 9.5,
    status: 'Nominal',
    statNote: 'Combined-cycle & renewable grid stabilizer feeding all six districts.',
    position: [-26.5, 0, 26.2],
  },
  {
    id: 'ind-grid-substation',
    name: 'Grid Substation & Battery Bank',
    type: 'Power Station',
    district: 'industrial',
    districtLabel: 'South Industrial',
    capacityLabel: 'Storage Buffer',
    capacityValue: '240 MWh',
    energyMw: 45.0,
    waterMl: 1.4,
    status: 'Nominal',
    statNote: 'Smooths peak evening load spikes and integrates solar/wind capacity.',
    position: [-10.5, 0, 26.2],
  },
  {
    id: 'ind-robotics-plant',
    name: 'Precision Robotics Plant',
    type: 'Factory',
    district: 'industrial',
    districtLabel: 'South Industrial',
    capacityLabel: 'Industrial Load',
    capacityValue: '95 MW',
    energyMw: 64.0,
    waterMl: 5.8,
    status: 'Nominal',
    statNote: 'Automated fabrication facility; emissions scale with industrial factor.',
    position: [12.5, 0, 26.0],
  },
  {
    id: 'ind-heavy-works',
    name: 'Heavy Manufacturing Works',
    type: 'Factory',
    district: 'industrial',
    districtLabel: 'South Industrial',
    capacityLabel: 'Industrial Load',
    capacityValue: '115 MW',
    energyMw: 78.5,
    waterMl: 7.4,
    status: 'Nominal',
    statNote: 'High thermal & freight throughput; major driver of south corridor AQI.',
    position: [29.8, 0, 26.2],
  },
];

export const ROAD_SEGMENTS: RoadSegment[] = [
  // Horizontal avenues
  { id: 'h-north-outer', x1: -44, z1: -38, x2: 44, z2: -38, width: 3.4, districtHint: 'healthcare', isArterial: true },
  { id: 'h-mid-north-w', x1: -44, z1: -14.5, x2: -15.5, z2: -14.5, width: 3.8, districtHint: 'residential', isArterial: true },
  { id: 'h-mid-north-c', x1: -15.5, z1: -14.5, x2: 15.5, z2: -14.5, width: 3.8, districtHint: 'downtown', isArterial: true },
  { id: 'h-mid-north-e', x1: 15.5, z1: -14.5, x2: 44, z2: -14.5, width: 3.8, districtHint: 'commercial', isArterial: true },

  { id: 'h-mid-south-w', x1: -44, z1: 14.5, x2: -15.5, z2: 14.5, width: 3.8, districtHint: 'residential', isArterial: true },
  { id: 'h-mid-south-c', x1: -15.5, z1: 14.5, x2: 15.5, z2: 14.5, width: 3.8, districtHint: 'downtown', isArterial: true },
  { id: 'h-mid-south-e', x1: 15.5, z1: 14.5, x2: 44, z2: 14.5, width: 3.8, districtHint: 'commercial', isArterial: true },
  { id: 'h-south-outer', x1: -44, z1: 38, x2: 44, z2: 38, width: 3.4, districtHint: 'industrial', isArterial: true },

  // Vertical avenues
  { id: 'v-west-outer', x1: -44, z1: -38, x2: -44, z2: 38, width: 3.4, districtHint: 'residential', isArterial: true },
  { id: 'v-east-outer', x1: 44, z1: -38, x2: 44, z2: 38, width: 3.4, districtHint: 'commercial', isArterial: true },
  { id: 'v-north-divider', x1: 0, z1: -38, x2: 0, z2: -14.5, width: 3.4, districtHint: 'green_zone', isArterial: false },
  { id: 'v-center-west', x1: -15.5, z1: -14.5, x2: -15.5, z2: 14.5, width: 3.8, districtHint: 'downtown', isArterial: true },
  { id: 'v-center-east', x1: 15.5, z1: -14.5, x2: 15.5, z2: 14.5, width: 3.8, districtHint: 'downtown', isArterial: true },
  { id: 'v-south-divider', x1: 0, z1: 14.5, x2: 0, z2: 38, width: 3.4, districtHint: 'industrial', isArterial: false },
];

export const ROAD_INTERSECTIONS: RoadIntersection[] = [
  { id: 'int-nw', x: -44, z: -38, size: 4.2, districtHint: 'healthcare' },
  { id: 'int-nc', x: 0, z: -38, size: 4.2, districtHint: 'green_zone' },
  { id: 'int-ne', x: 44, z: -38, size: 4.2, districtHint: 'green_zone' },

  { id: 'int-mnw', x: -44, z: -14.5, size: 4.4, districtHint: 'residential' },
  { id: 'int-mn1', x: -15.5, z: -14.5, size: 4.6, districtHint: 'downtown' },
  { id: 'int-mnc', x: 0, z: -14.5, size: 4.4, districtHint: 'downtown' },
  { id: 'int-mn2', x: 15.5, z: -14.5, size: 4.6, districtHint: 'downtown' },
  { id: 'int-mne', x: 44, z: -14.5, size: 4.4, districtHint: 'commercial' },

  { id: 'int-msw', x: -44, z: 14.5, size: 4.4, districtHint: 'residential' },
  { id: 'int-ms1', x: -15.5, z: 14.5, size: 4.6, districtHint: 'downtown' },
  { id: 'int-msc', x: 0, z: 14.5, size: 4.4, districtHint: 'industrial' },
  { id: 'int-ms2', x: 15.5, z: 14.5, size: 4.6, districtHint: 'downtown' },
  { id: 'int-mse', x: 44, z: 14.5, size: 4.4, districtHint: 'commercial' },

  { id: 'int-sw', x: -44, z: 38, size: 4.2, districtHint: 'industrial' },
  { id: 'int-sc', x: 0, z: 38, size: 4.2, districtHint: 'industrial' },
  { id: 'int-se', x: 44, z: 38, size: 4.2, districtHint: 'industrial' },
];

export const VEHICLE_LOOPS: VehicleLoop[] = [
  // Inner Downtown Ring
  {
    id: 'loop-downtown',
    points: [
      [-15.5, -14.5],
      [15.5, -14.5],
      [15.5, 14.5],
      [-15.5, 14.5],
    ],
    laneOffset: 0.75,
  },
  // Outer City Perimeter
  {
    id: 'loop-perimeter',
    points: [
      [-44, -38],
      [44, -38],
      [44, 38],
      [-44, 38],
    ],
    laneOffset: 0.75,
  },
  // Midtown Crosstown Loop
  {
    id: 'loop-crosstown',
    points: [
      [-44, -14.5],
      [44, -14.5],
      [44, 14.5],
      [-44, 14.5],
    ],
    laneOffset: -0.75,
  },
  // North Healthcare-Green Loop
  {
    id: 'loop-north',
    points: [
      [-44, -38],
      [0, -38],
      [0, -14.5],
      [-44, -14.5],
    ],
    laneOffset: 0.7,
  },
  // South Industrial-Commercial Loop
  {
    id: 'loop-south',
    points: [
      [0, 14.5],
      [44, 14.5],
      [44, 38],
      [0, 38],
    ],
    laneOffset: -0.7,
  },
];

// Elevated Monorail closed spline control points (x, y, z)
export const MONORAIL_POINTS: [number, number, number][] = [
  [-20, 6.2, -14.5],
  [0, 6.2, -17.5],
  [21, 6.2, -14.5],
  [24.5, 6.2, 0],
  [21, 6.2, 14.5],
  [0, 6.2, 17.5],
  [-20, 6.2, 14.5],
  [-24.5, 6.2, 0],
];

// Deterministic PRNG for procedural city layout consistency
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function isNearLandmark(x: number, z: number, minDistance: number): boolean {
  for (const landmark of LANDMARK_BUILDINGS) {
    const dx = landmark.position[0] - x;
    const dz = landmark.position[2] - z;
    if (dx * dx + dz * dz < minDistance * minDistance) {
      return true;
    }
  }
  return false;
}

function buildFillerBuildings(): FillerBuilding[] {
  const rng = createRng(42071);
  const result: FillerBuilding[] = [];

  const configs: {
    district: DistrictId;
    count: number;
    minH: number;
    maxH: number;
    minW: number;
    maxW: number;
    colorsNight: string[];
    colorsDay: string[];
    clearance: number;
  }[] = [
    {
      district: 'downtown',
      count: 16,
      minH: 7.5,
      maxH: 15.5,
      minW: 2.4,
      maxW: 3.8,
      colorsNight: ['#0F223D', '#132B4C', '#17345A'],
      colorsDay: ['#64748B', '#475569', '#94A3B8'],
      clearance: 4.5,
    },
    {
      district: 'residential',
      count: 24,
      minH: 3.8,
      maxH: 8.6,
      minW: 2.2,
      maxW: 3.4,
      colorsNight: ['#192140', '#1E284D', '#232F5C'],
      colorsDay: ['#94A3B8', '#CBD5E1', '#A5B4FC'],
      clearance: 4.1,
    },
    {
      district: 'commercial',
      count: 16,
      minH: 3.2,
      maxH: 7.2,
      minW: 2.6,
      maxW: 4.1,
      colorsNight: ['#221D35', '#2A2442', '#1C263F'],
      colorsDay: ['#CBD5E1', '#B8C4D4', '#D6CEBF'],
      clearance: 4.8,
    },
    {
      district: 'healthcare',
      count: 10,
      minH: 3.0,
      maxH: 5.8,
      minW: 2.5,
      maxW: 3.8,
      colorsNight: ['#1F263B', '#282B42', '#1A2D3D'],
      colorsDay: ['#E2E8F0', '#CBD5E1', '#F1F5F9'],
      clearance: 5.2,
    },
    {
      district: 'industrial',
      count: 18,
      minH: 2.4,
      maxH: 4.8,
      minW: 3.2,
      maxW: 5.2,
      colorsNight: ['#1F1E29', '#27232E', '#1B222C'],
      colorsDay: ['#6B7280', '#78716C', '#9CA3AF'],
      clearance: 5.6,
    },
  ];

  for (const cfg of configs) {
    const zone = DISTRICT_BY_ID[cfg.district];
    const margin = 2.6;
    let placed = 0;
    let attempts = 0;

    while (placed < cfg.count && attempts < cfg.count * 12) {
      attempts++;
      const x =
        zone.bounds.minX +
        margin +
        rng() * (zone.bounds.maxX - zone.bounds.minX - margin * 2);
      const z =
        zone.bounds.minZ +
        margin +
        rng() * (zone.bounds.maxZ - zone.bounds.minZ - margin * 2);

      if (isNearLandmark(x, z, cfg.clearance)) continue;

      let overlaps = false;
      for (const existing of result) {
        if (existing.district !== cfg.district) continue;
        const dx = existing.x - x;
        const dz = existing.z - z;
        if (dx * dx + dz * dz < 14.5) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const width = cfg.minW + rng() * (cfg.maxW - cfg.minW);
      const depth = cfg.minW + rng() * (cfg.maxW - cfg.minW);
      const height = cfg.minH + rng() * (cfg.maxH - cfg.minH);
      const nightIdx = Math.floor(rng() * cfg.colorsNight.length);
      const dayIdx = Math.floor(rng() * cfg.colorsDay.length);

      result.push({
        id: `filler-${cfg.district}-${placed}`,
        district: cfg.district,
        x,
        z,
        width,
        depth,
        height,
        colorNight: cfg.colorsNight[nightIdx],
        colorDay: cfg.colorsDay[dayIdx],
        isLit: rng() > 0.16,
      });
      placed++;
    }
  }

  return result;
}

function buildTreeInstances(): TreeInstance[] {
  const rng = createRng(91823);
  const trees: TreeInstance[] = [];
  const greenZone = DISTRICT_BY_ID.green_zone;

  // Dense canopy inside Green Zone
  let attempts = 0;
  let count = 0;
  while (count < 85 && attempts < 600) {
    attempts++;
    const x =
      greenZone.bounds.minX +
      1.6 +
      rng() * (greenZone.bounds.maxX - greenZone.bounds.minX - 3.2);
    const z =
      greenZone.bounds.minZ +
      1.6 +
      rng() * (greenZone.bounds.maxZ - greenZone.bounds.minZ - 3.2);
    if (isNearLandmark(x, z, 4.4)) continue;
    trees.push({
      id: `tree-gz-${count}`,
      x,
      z,
      scale: 0.75 + rng() * 0.65,
      variant: rng() > 0.45 ? 'broad' : 'pine',
    });
    count++;
  }

  // Boulevard & healthcare/residential pocket trees
  const pocketCoords: [number, number][] = [
    [-13.5, -16.5],
    [-8.5, -16.5],
    [-3.5, -16.5],
    [-39.5, -19.5],
    [-39.5, -33.0],
    [-18.5, -19.5],
    [-18.5, -33.0],
    [-40.0, -10.5],
    [-40.0, 0.0],
    [-40.0, 10.5],
    [18.5, -10.5],
    [18.5, 10.5],
    [-12.0, 10.5],
    [12.0, -10.5],
    [0, -11.5],
    [0, 11.5],
  ];
  pocketCoords.forEach(([x, z], idx) => {
    trees.push({
      id: `tree-pocket-${idx}`,
      x,
      z,
      scale: 0.8 + (idx % 3) * 0.16,
      variant: idx % 2 === 0 ? 'broad' : 'pine',
    });
  });

  // Avenue trees along outer perimeter
  for (let x = -38; x <= 38; x += 9.5) {
    if (Math.abs(x) < 2) continue;
    trees.push({
      id: `tree-ave-n-${x}`,
      x,
      z: -40.8,
      scale: 0.88,
      variant: 'broad',
    });
  }

  return trees;
}

function buildStreetlights(): StreetlightInstance[] {
  const lights: StreetlightInstance[] = [];
  let idx = 0;

  // Along z = -14.5 and z = 14.5
  for (let x = -38; x <= 38; x += 12) {
    if (Math.abs(x + 15.5) < 3 || Math.abs(x - 15.5) < 3 || Math.abs(x) < 2.5) {
      continue;
    }
    lights.push({ id: `sl-${idx++}`, x, z: -12.3, rotationY: Math.PI });
    lights.push({ id: `sl-${idx++}`, x, z: 12.3, rotationY: 0 });
  }

  // Along z = -38 and z = 38
  for (let x = -36; x <= 36; x += 14) {
    if (Math.abs(x) < 3) continue;
    lights.push({ id: `sl-${idx++}`, x, z: -35.8, rotationY: Math.PI });
    lights.push({ id: `sl-${idx++}`, x, z: 35.8, rotationY: 0 });
  }

  // Along x = -44 and x = 44
  for (let z = -30; z <= 30; z += 15) {
    if (Math.abs(z + 14.5) < 3 || Math.abs(z - 14.5) < 3) continue;
    lights.push({ id: `sl-${idx++}`, x: -41.8, z, rotationY: -Math.PI / 2 });
    lights.push({ id: `sl-${idx++}`, x: 41.8, z, rotationY: Math.PI / 2 });
  }

  // Along x = -15.5 and x = 15.5
  for (let z = -8; z <= 8; z += 8) {
    lights.push({ id: `sl-${idx++}`, x: -13.3, z, rotationY: -Math.PI / 2 });
    lights.push({ id: `sl-${idx++}`, x: 13.3, z, rotationY: Math.PI / 2 });
  }

  return lights;
}

export const FILLER_BUILDINGS: FillerBuilding[] = buildFillerBuildings();
export const TREE_INSTANCES: TreeInstance[] = buildTreeInstances();
export const STREETLIGHT_INSTANCES: StreetlightInstance[] = buildStreetlights();

/**
 * Computes congestion color from 0..1 congestion score.
 * Green < 0.45, Amber 0.45-0.72, Red > 0.72.
 */
export function getCongestionColor(congestion: number): string {
  if (congestion < 0.45) return '#10B981';
  if (congestion <= 0.72) return '#F59E0B';
  return '#EF4444';
}

/**
 * Resolves a district pad overlay color based on the active overlayMode and simulation metrics.
 */
export function getDistrictOverlayColor(
  zone: DistrictZone,
  metric: DistrictMetric | undefined,
  overlayMode: CityOverlayMode,
  cityTime: 'night' | 'day'
): string {
  if (overlayMode === 'none' || !metric) {
    return cityTime === 'night' ? zone.padTintNight : zone.padTintDay;
  }

  switch (overlayMode) {
    case 'traffic': {
      if (metric.traffic_congestion < 0.45) return '#059669';
      if (metric.traffic_congestion <= 0.72) return '#D97706';
      return '#DC2626';
    }
    case 'energy': {
      if (metric.energy_demand_mw < 110) return '#0891B2';
      if (metric.energy_demand_mw < 170) return '#D97706';
      return '#EA580C';
    }
    case 'pollution': {
      if (metric.aqi <= 55) return '#10B981';
      if (metric.aqi <= 105) return '#EAB308';
      return '#A855F7';
    }
    case 'water': {
      if (metric.water_demand_ml < 22) return '#EA580C';
      if (metric.water_demand_ml < 34) return '#D97706';
      return '#E11D48';
    }
    case 'population': {
      if (metric.population_share < 0.14) return '#F97316';
      if (metric.population_share < 0.24) return '#6366F1';
      return '#EC4899';
    }
    case 'risk': {
      if (metric.risk_score < 42) return '#10B981';
      if (metric.risk_score < 70) return '#F59E0B';
      return '#EF4444';
    }
    default:
      return cityTime === 'night' ? zone.padTintNight : zone.padTintDay;
  }
}

/**
 * Computes live building load, status, and contextual stat note from simulation results.
 */
export function resolveBuildingWithSimulation(
  building: BuildingInfo,
  simulation: FullSimulationResponse | null,
  parameters: CityParameters
): BuildingInfo {
  if (!simulation) {
    return building;
  }

  const metric = simulation.district_metrics.find((d) => d.id === building.district);
  if (!metric) {
    return building;
  }

  const popFactor = Math.max(0.5, parameters.population / 650000);
  const energyScale = Math.max(0.6, simulation.energy.total_demand_mw / 600);
  const waterScale = Math.max(0.6, simulation.water.total_demand_ml / 120);

  let status: BuildingInfo['status'] = 'Nominal';
  if (metric.status === 'critical' || metric.risk_score >= 70) {
    status = 'High Stress';
  } else if (metric.status === 'elevated' || metric.risk_score >= 45) {
    status = 'Elevated Load';
  }

  const energyMw = Number((building.energyMw * energyScale).toFixed(1));
  const waterMl = Number((building.waterMl * waterScale).toFixed(2));

  let statNote = building.statNote;
  if (building.type === 'Water Reservoir') {
    const level = Math.round(simulation.water.reservoir_level_pct);
    statNote = `Reservoir level at ${level}% (${simulation.water.reservoir_depletion_days.toFixed(
      0
    )} days buffer). Effective supply: ${simulation.water.effective_supply_ml.toFixed(1)} ML/day.`;
  } else if (building.type === 'Power Station') {
    statNote = `Grid demand ${simulation.energy.total_demand_mw.toFixed(
      0
    )} MW vs ${parameters.power_capacity_mw} MW capacity (${parameters.renewable_pct}% renewables).`;
  } else if (building.type === 'Hospital') {
    statNote = `District AQI ${metric.aqi.toFixed(0)} | Traffic congestion ${(
      metric.traffic_congestion * 100
    ).toFixed(0)}% on ambulance routes.`;
  } else if (building.type === 'Residential Tower') {
    const estPop = Math.round(parameters.population * metric.population_share);
    statNote = `District population ~${estPop.toLocaleString()} (${Math.round(
      popFactor * 100
    )}% of baseline). Water demand ${metric.water_demand_ml.toFixed(1)} ML/day.`;
  } else if (building.type === 'Factory') {
    statNote = `Industrial emissions factor ${parameters.industrial_emissions_factor.toFixed(
      2
    )}x | District AQI ${metric.aqi.toFixed(0)}.`;
  }

  return {
    ...building,
    energyMw,
    waterMl,
    status,
    statNote,
  };
}
