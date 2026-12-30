import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BuildingInfo,
  CityParameters,
  DistrictId,
  DistrictMetric,
  FullSimulationResponse,
} from '../types/cityverse';
import {
  DEFAULT_CITY_PARAMETERS,
  type CityOverlayMode,
} from '../store/useCityStore';
import {
  DISTRICT_ZONES,
  FILLER_BUILDINGS,
  LANDMARK_BUILDINGS,
  MONORAIL_POINTS,
  ROAD_SEGMENTS,
  TREE_INSTANCES,
  VEHICLE_LOOPS,
  getCongestionColor,
  getDistrictOverlayColor,
  resolveBuildingWithSimulation,
} from './cityLayout';

export interface CityFallback2DProps {
  simulation?: FullSimulationResponse | null;
  parameters?: CityParameters;
  cityTime?: 'night' | 'day';
  reducedMotion?: boolean;
  overlayMode?: CityOverlayMode;
  selectedDistrict?: DistrictId | null;
  selectedBuildingId?: string | null;
  onSelectBuilding?: (b: BuildingInfo) => void;
  interactive?: boolean;
  showBurjKhalifa?: boolean;
  className?: string;
}

interface ProjectedLandmarkHit {
  building: BuildingInfo;
  sx: number;
  sy: number;
  radius: number;
}

const COS30 = Math.cos(Math.PI / 6);
const SIN30 = Math.sin(Math.PI / 6);

function projectIso(
  x: number,
  y: number,
  z: number,
  cx: number,
  cy: number,
  scale: number
): [number, number] {
  const sx = cx + (x - z) * COS30 * scale;
  const sy = cy + ((x + z) * SIN30 - y * 1.15) * scale;
  return [sx, sy];
}

function getLandmarkDimensions(b: BuildingInfo): { w: number; d: number; h: number } {
  switch (b.type) {
    case 'Skyscraper':
      return b.id === 'dt-apex-spire'
        ? { w: 4.4, d: 4.4, h: 20 }
        : { w: 3.8, d: 3.8, h: 15 };
    case 'Residential Tower':
      return { w: 3.8, d: 3.4, h: 9.5 };
    case 'Hospital':
      return { w: 7.0, d: 4.6, h: 5.4 };
    case 'Shopping Mall':
      return { w: 6.8, d: 5.0, h: 4.2 };
    case 'Power Station':
      return { w: 6.4, d: 4.6, h: 5.2 };
    case 'Water Reservoir':
      return { w: 6.6, d: 4.2, h: 5.0 };
    case 'Factory':
      return { w: 7.0, d: 5.0, h: 4.6 };
    case 'Park':
      return { w: 6.6, d: 6.6, h: 1.4 };
  }
}

export function CityFallback2D({
  simulation = null,
  parameters = DEFAULT_CITY_PARAMETERS,
  cityTime = 'night',
  reducedMotion = false,
  overlayMode = 'none',
  selectedDistrict = null,
  selectedBuildingId: controlledSelectedId = null,
  onSelectBuilding,
  interactive = true,
  showBurjKhalifa = false,
  className = '',
}: CityFallback2DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitsRef = useRef<ProjectedLandmarkHit[]>([]);
  const burjImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!showBurjKhalifa) return;
    const img = new Image();
    img.src = '/images/burj-khalifa.png';
    img.onload = () => {
      burjImgRef.current = img;
    };
  }, [showBurjKhalifa]);

  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [hoveredBuilding, setHoveredBuilding] = useState<BuildingInfo | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const activeSelectedId = controlledSelectedId ?? internalSelectedId;

  const resolvedLandmarks = useMemo(
    () =>
      LANDMARK_BUILDINGS.map((b) =>
        resolveBuildingWithSimulation(b, simulation, parameters)
      ),
    [simulation, parameters]
  );

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = container.clientWidth || 800;
    let height = container.clientHeight || 500;

    const resize = () => {
      width = container.clientWidth || 800;
      height = container.clientHeight || 500;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const metricMap = new Map<DistrictId, DistrictMetric>();
    if (simulation) {
      for (const m of simulation.district_metrics) {
        metricMap.set(m.id, m);
      }
    }

    const globalCongestion =
      simulation?.traffic.congestion_probability ??
      Math.min(1, parameters.traffic_density * 0.72);
    const reservoirPct = simulation?.water.reservoir_level_pct ?? 74;

    const drawIsoPrism = (
      x: number,
      z: number,
      w: number,
      d: number,
      h: number,
      topColor: string,
      leftColor: string,
      rightColor: string,
      cx: number,
      cy: number,
      scale: number,
      strokeColor?: string
    ) => {
      const hw = w / 2;
      const hd = d / 2;

      const b0 = projectIso(x - hw, 0, z + hd, cx, cy, scale);
      const b1 = projectIso(x + hw, 0, z + hd, cx, cy, scale);
      const b2 = projectIso(x + hw, 0, z - hd, cx, cy, scale);

      const t0 = projectIso(x - hw, h, z + hd, cx, cy, scale);
      const t1 = projectIso(x + hw, h, z + hd, cx, cy, scale);
      const t2 = projectIso(x + hw, h, z - hd, cx, cy, scale);
      const t3 = projectIso(x - hw, h, z - hd, cx, cy, scale);

      // Left face (front-west)
      ctx.beginPath();
      ctx.moveTo(b0[0], b0[1]);
      ctx.lineTo(b1[0], b1[1]);
      ctx.lineTo(t1[0], t1[1]);
      ctx.lineTo(t0[0], t0[1]);
      ctx.closePath();
      ctx.fillStyle = leftColor;
      ctx.fill();

      // Right face (front-east)
      ctx.beginPath();
      ctx.moveTo(b1[0], b1[1]);
      ctx.lineTo(b2[0], b2[1]);
      ctx.lineTo(t2[0], t2[1]);
      ctx.lineTo(t1[0], t1[1]);
      ctx.closePath();
      ctx.fillStyle = rightColor;
      ctx.fill();

      // Top face
      ctx.beginPath();
      ctx.moveTo(t0[0], t0[1]);
      ctx.lineTo(t1[0], t1[1]);
      ctx.lineTo(t2[0], t2[1]);
      ctx.lineTo(t3[0], t3[1]);
      ctx.closePath();
      ctx.fillStyle = topColor;
      ctx.fill();

      if (strokeColor) {
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    };

    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const elapsed = reducedMotion ? 0 : (now - startTime) / 1000;
      const scale = Math.min(width / 165, height / 108);
      const cx = width / 2;
      const cy = height / 2 + 12;

      // Background
      ctx.fillStyle = cityTime === 'night' ? '#040A16' : '#F9F3E6';
      ctx.fillRect(0, 0, width, height);

      // Subtle radial glow
      const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(width, height) * 0.6);
      grad.addColorStop(0, cityTime === 'night' ? 'rgba(234, 88, 12, 0.08)' : 'rgba(255, 253, 248, 0.65)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // District pads
      for (const zone of DISTRICT_ZONES) {
        const metric = metricMap.get(zone.id);
        const padColor = getDistrictOverlayColor(zone, metric, overlayMode, cityTime);
        const isCritical =
          metric !== undefined && (metric.status === 'critical' || metric.risk_score >= 70);
        const isSel = selectedDistrict === zone.id;

        const p0 = projectIso(zone.bounds.minX, 0, zone.bounds.minZ, cx, cy, scale);
        const p1 = projectIso(zone.bounds.maxX, 0, zone.bounds.minZ, cx, cy, scale);
        const p2 = projectIso(zone.bounds.maxX, 0, zone.bounds.maxZ, cx, cy, scale);
        const p3 = projectIso(zone.bounds.minX, 0, zone.bounds.maxZ, cx, cy, scale);

        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.lineTo(p3[0], p3[1]);
        ctx.closePath();
        ctx.fillStyle = padColor;
        ctx.globalAlpha = overlayMode === 'none' ? 0.88 : 0.42;
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.strokeStyle = isCritical
          ? '#EF4444'
          : isSel
          ? '#EA580C'
          : zone.accentColor;
        ctx.lineWidth = isSel || isCritical ? 2.2 : 1.1;
        ctx.stroke();

        // District label
        const labelPt = projectIso(zone.center[0], 0, zone.bounds.maxZ - 1.2, cx, cy, scale);
        ctx.font = '600 10px Inter, system-ui, sans-serif';
        ctx.fillStyle = cityTime === 'night' ? '#CBD5E1' : '#0F172A';
        ctx.textAlign = 'center';
        ctx.fillText(
          isCritical ? `⚠ ${zone.label}` : zone.label,
          labelPt[0],
          labelPt[1]
        );
      }

      // Roads
      for (const seg of ROAD_SEGMENTS) {
        const a = projectIso(seg.x1, 0, seg.z1, cx, cy, scale);
        const b = projectIso(seg.x2, 0, seg.z2, cx, cy, scale);
        const localMetric = metricMap.get(seg.districtHint);
        const cong = localMetric ? localMetric.traffic_congestion : globalCongestion;

        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.strokeStyle = cityTime === 'night' ? '#0F172A' : '#475569';
        ctx.lineWidth = Math.max(4, seg.width * scale * 0.85);
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.strokeStyle = getCongestionColor(cong);
        ctx.lineWidth = Math.max(1.5, scale * 0.25);
        ctx.stroke();
      }

      // Animated vehicles along loops
      const vehicleCount = Math.min(
        48,
        Math.max(10, Math.round((parameters.vehicle_count / 85000) * 40))
      );
      const speedFactor = Math.max(0.2, 1 - globalCongestion * 0.7);
      const speed = Math.max(4, parameters.avg_vehicle_speed * 0.28) * speedFactor;

      for (let i = 0; i < vehicleCount; i++) {
        const loop = VEHICLE_LOOPS[i % VEHICLE_LOOPS.length];
        const pts = loop.points;
        const segIdx = Math.floor((elapsed * speed * 0.08 + i * 0.37) % pts.length);
        const t = ((elapsed * speed * 0.08 + i * 0.37) % pts.length) - segIdx;
        const pA = pts[segIdx];
        const pB = pts[(segIdx + 1) % pts.length];
        const wx = pA[0] + (pB[0] - pA[0]) * t;
        const wz = pA[1] + (pB[1] - pA[1]) * t;
        const [vx, vy] = projectIso(wx, 0.4, wz, cx, cy, scale);

        ctx.fillStyle = cityTime === 'night' ? '#F97316' : '#EA580C';
        ctx.beginPath();
        ctx.arc(vx, vy, Math.max(2, scale * 0.42), 0, Math.PI * 2);
        ctx.fill();
      }

      // Painter-sorted buildings + trees
      type RenderItem =
        | { kind: 'tree'; depth: number; x: number; z: number; s: number }
        | { kind: 'filler'; depth: number; f: (typeof FILLER_BUILDINGS)[number] }
        | { kind: 'landmark'; depth: number; b: BuildingInfo }
        | { kind: 'burj'; depth: number; x: number; z: number };

      const items: RenderItem[] = [];
      for (let i = 0; i < TREE_INSTANCES.length; i += 2) {
        const t = TREE_INSTANCES[i];
        items.push({ kind: 'tree', depth: t.x + t.z, x: t.x, z: t.z, s: t.scale });
      }
      for (const f of FILLER_BUILDINGS) {
        items.push({ kind: 'filler', depth: f.x + f.z, f });
      }
      for (const b of resolvedLandmarks) {
        if (showBurjKhalifa && b.id === 'dt-metro-exchange') continue;
        items.push({
          kind: 'landmark',
          depth: b.position[0] + b.position[2],
          b,
        });
      }
      if (showBurjKhalifa) {
        items.push({ kind: 'burj', depth: 6.8 + 6.2, x: 6.8, z: 6.2 });
      }
      items.sort((a, b) => a.depth - b.depth);

      const newHits: ProjectedLandmarkHit[] = [];

      for (const item of items) {
        if (item.kind === 'burj') {
          const burjImg = burjImgRef.current;
          if (burjImg && burjImg.complete && burjImg.naturalHeight > 0) {
            const [bx, by] = projectIso(item.x, 0, item.z, cx, cy, scale);
            const [, ty] = projectIso(item.x, 48, item.z, cx, cy, scale);
            const drawH = Math.max(70, by - ty);
            const drawW = drawH * (burjImg.naturalWidth / burjImg.naturalHeight);
            ctx.save();
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(burjImg, bx - drawW / 2, ty, drawW, drawH);
            ctx.restore();
          }
        } else if (item.kind === 'tree') {
          const [tx, ty] = projectIso(item.x, 1.1 * item.s, item.z, cx, cy, scale);
          ctx.fillStyle = cityTime === 'night' ? '#10B981' : '#16A34A';
          ctx.beginPath();
          ctx.arc(tx, ty, Math.max(2.2, item.s * scale * 0.85), 0, Math.PI * 2);
          ctx.fill();
        } else if (item.kind === 'filler') {
          const f = item.f;
          drawIsoPrism(
            f.x,
            f.z,
            f.width,
            f.depth,
            f.height,
            cityTime === 'night' ? '#1E3A5F' : '#CBD5E1',
            cityTime === 'night' ? '#0F223D' : '#94A3B8',
            cityTime === 'night' ? '#132B4C' : '#64748B',
            cx,
            cy,
            scale
          );
        } else {
          const b = item.b;
          const dims = getLandmarkDimensions(b);
          const isSel = activeSelectedId === b.id;
          const isHov = hoveredBuilding?.id === b.id;

          let top = '#F97316';
          let left = '#EA580C';
          let right = '#18181B';

          if (b.type === 'Hospital') {
            top = '#F8FAFC';
            left = '#E2E8F0';
            right = '#CBD5E1';
          } else if (b.type === 'Residential Tower') {
            top = '#A5B4FC';
            left = '#6366F1';
            right = '#4F46E5';
          } else if (b.type === 'Shopping Mall') {
            top = '#FCD34D';
            left = '#D97706';
            right = '#B45309';
          } else if (b.type === 'Power Station') {
            top = '#FB923C';
            left = '#EA580C';
            right = '#C2410C';
          } else if (b.type === 'Water Reservoir') {
            top = '#F97316';
            left = '#0EA5E9';
            right = '#18181B';
          } else if (b.type === 'Factory') {
            top = '#9CA3AF';
            left = '#4B5563';
            right = '#374151';
          } else if (b.type === 'Park') {
            top = '#34D399';
            left = '#10B981';
            right = '#059669';
          }

          drawIsoPrism(
            b.position[0],
            b.position[2],
            dims.w,
            dims.d,
            b.type === 'Water Reservoir' ? (dims.h * Math.max(20, reservoirPct)) / 100 : dims.h,
            top,
            left,
            right,
            cx,
            cy,
            scale,
            isSel ? '#EA580C' : isHov ? '#FFFFFF' : undefined
          );

          const [hx, hy] = projectIso(
            b.position[0],
            dims.h * 0.65,
            b.position[2],
            cx,
            cy,
            scale
          );

          if (b.type === 'Hospital') {
            ctx.fillStyle = '#F43F5E';
            ctx.fillRect(hx - 4, hy - 1.5, 8, 3);
            ctx.fillRect(hx - 1.5, hy - 4, 3, 8);
          }

          newHits.push({
            building: b,
            sx: hx,
            sy: hy,
            radius: Math.max(14, dims.w * scale * 0.85),
          });
        }
      }

      hitsRef.current = newHits;

      // Elevated Monorail Loop + train
      ctx.beginPath();
      MONORAIL_POINTS.forEach((pt, idx) => {
        const [mx, my] = projectIso(pt[0], pt[1], pt[2], cx, cy, scale);
        if (idx === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.45)';
      ctx.lineWidth = Math.max(1.8, scale * 0.35);
      ctx.stroke();

      const monoIdxF = (elapsed * 0.55) % MONORAIL_POINTS.length;
      const m0 = Math.floor(monoIdxF);
      const mt = monoIdxF - m0;
      const pStart = MONORAIL_POINTS[m0];
      const pEnd = MONORAIL_POINTS[(m0 + 1) % MONORAIL_POINTS.length];
      const [trainX, trainY] = projectIso(
        pStart[0] + (pEnd[0] - pStart[0]) * mt,
        pStart[1],
        pStart[2] + (pEnd[2] - pStart[2]) * mt,
        cx,
        cy,
        scale
      );
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.arc(trainX, trainY, Math.max(3.5, scale * 0.7), 0, Math.PI * 2);
      ctx.fill();

      if (!reducedMotion) {
        animId = requestAnimationFrame(renderFrame);
      }
    };

    animId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, [
    simulation,
    parameters,
    cityTime,
    reducedMotion,
    overlayMode,
    selectedDistrict,
    activeSelectedId,
    hoveredBuilding,
    resolvedLandmarks,
    showBurjKhalifa,
  ]);

  const findHitAt = (clientX: number, clientY: number): BuildingInfo | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;

    // Search front-to-back (reverse painter order)
    const hits = hitsRef.current;
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      const dx = px - h.sx;
      const dy = py - h.sy;
      if (dx * dx + dy * dy <= h.radius * h.radius) {
        return h.building;
      }
    }
    return null;
  };

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        className={`h-full w-full block ${interactive ? 'cursor-pointer' : ''}`}
        onMouseMove={(e) => {
          if (!interactive) return;
          const hit = findHitAt(e.clientX, e.clientY);
          setHoveredBuilding(hit);
          if (hit && containerRef.current) {
            const rect = containerRef.current.getBoundingClientRect();
            setHoverPos({
              x: e.clientX - rect.left,
              y: e.clientY - rect.top,
            });
          }
        }}
        onMouseLeave={() => setHoveredBuilding(null)}
        onClick={(e) => {
          if (!interactive) return;
          const hit = findHitAt(e.clientX, e.clientY);
          if (hit) {
            setInternalSelectedId(hit.id);
            onSelectBuilding?.(hit);
          }
        }}
      />

      {interactive && (
        <div
          className={`pointer-events-none absolute left-3 bottom-3 rounded-lg border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md ${
            cityTime === 'day'
              ? 'border-[#C2410C]/35 bg-[#FFFDF8]/90 text-[#C2410C]'
              : 'border-[#EA580C]/35 bg-[#18181B]/85 text-[#F97316]'
          }`}
        >
          2D Isometric City View (WebGL Fallback) • Click any landmark
        </div>
      )}

      {interactive && hoveredBuilding && (
        <div
          className={`pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg border px-2.5 py-1.5 text-xs shadow-lg backdrop-blur-md ${
            cityTime === 'day'
              ? 'border-[#C2410C]/45 bg-[#FFFDF8]/95 text-[#1C1917]'
              : 'border-[#EA580C]/45 bg-[#18181B]/95 text-slate-100'
          }`}
          style={{ left: hoverPos.x, top: Math.max(44, hoverPos.y - 12) }}
        >
          <div className={`font-semibold ${cityTime === 'day' ? 'text-[#C2410C]' : 'text-[#F97316]'}`}>
            {hoveredBuilding.name}
          </div>
          <div className={`text-[10px] ${cityTime === 'day' ? 'text-[#57534E]' : 'text-slate-300'}`}>
            {hoveredBuilding.districtLabel} • {hoveredBuilding.status}
          </div>
        </div>
      )}
    </div>
  );
}
