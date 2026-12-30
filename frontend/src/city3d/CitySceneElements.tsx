import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type {
  BuildingInfo,
  CityParameters,
  DistrictId,
  DistrictMetric,
  FullSimulationResponse,
} from '../types/cityverse';
import type { CityOverlayMode } from '../store/useCityStore';
import {
  DISTRICT_ZONES,
  FILLER_BUILDINGS,
  LANDMARK_BUILDINGS,
  MONORAIL_POINTS,
  ROAD_INTERSECTIONS,
  ROAD_SEGMENTS,
  STREETLIGHT_INSTANCES,
  TREE_INSTANCES,
  VEHICLE_LOOPS,
  getCongestionColor,
  getDistrictOverlayColor,
  type DistrictZone,
  type VehicleLoop,
} from './cityLayout';

/**
 * Generates a repeatable procedural building facade window texture.
 */
function createWindowTexture(cityTime: 'night' | 'day'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = cityTime === 'night' ? '#0B172A' : '#64748B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cols = 8;
    const rows = 16;
    const cellW = canvas.width / cols;
    const cellH = canvas.height / rows;

    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const roll = rand();
        if (cityTime === 'night') {
          if (roll > 0.42) {
            ctx.fillStyle =
              roll > 0.82 ? '#FDE68A' : roll > 0.62 ? '#67E8F9' : '#FED7AA';
          } else {
            ctx.fillStyle = '#0F223D';
          }
        } else {
          ctx.fillStyle = roll > 0.5 ? '#FED7AA' : '#94A3B8';
        }
        ctx.fillRect(c * cellW + 3, r * cellH + 4, cellW - 6, cellH - 8);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function useCityWindowTexture(cityTime: 'night' | 'day'): THREE.CanvasTexture {
  const texture = useMemo(() => createWindowTexture(cityTime), [cityTime]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return texture;
}

interface DistrictGroundProps {
  cityTime: 'night' | 'day';
  overlayMode: CityOverlayMode;
  districtMetrics: DistrictMetric[];
  selectedDistrict: DistrictId | null;
  lowGraphics: boolean;
  reducedMotion: boolean;
  showBadges?: boolean;
}

function DistrictZonePad({
  zone,
  metric,
  cityTime,
  overlayMode,
  isSelected,
  lowGraphics,
  reducedMotion,
  showBadges,
}: {
  zone: DistrictZone;
  metric: DistrictMetric | undefined;
  cityTime: 'night' | 'day';
  overlayMode: CityOverlayMode;
  isSelected: boolean;
  lowGraphics: boolean;
  reducedMotion: boolean;
  showBadges: boolean;
}) {
  const beaconRef = useRef<THREE.Mesh>(null);
  const width = zone.bounds.maxX - zone.bounds.minX;
  const depth = zone.bounds.maxZ - zone.bounds.minZ;
  const fillColor = getDistrictOverlayColor(zone, metric, overlayMode, cityTime);
  const isCritical =
    metric !== undefined && (metric.status === 'critical' || metric.risk_score >= 70);

  useFrame(({ clock }) => {
    if (!beaconRef.current || !isCritical || reducedMotion) return;
    const t = clock.getElapsedTime();
    const s = 1 + Math.sin(t * 3.2) * 0.18;
    beaconRef.current.scale.set(s, 1, s);
  });

  const borderColor = isCritical
    ? '#EF4444'
    : isSelected
    ? '#EA580C'
    : zone.accentColor;

  return (
    <group position={[zone.center[0], 0, zone.center[1]]}>
      {/* District base pad */}
      <mesh position={[0, 0.04, 0]} receiveShadow={!lowGraphics}>
        <boxGeometry args={[width, 0.08, depth]} />
        <meshStandardMaterial
          color={fillColor}
          roughness={0.85}
          metalness={0.12}
          emissive={overlayMode !== 'none' ? fillColor : zone.accentColor}
          emissiveIntensity={
            overlayMode !== 'none'
              ? cityTime === 'night'
                ? 0.28
                : 0.16
              : cityTime === 'night'
              ? 0.05
              : 0.01
          }
        />
      </mesh>

      {/* Perimeter accent strips */}
      <mesh position={[0, 0.09, -depth / 2 + 0.12]}>
        <boxGeometry args={[width, 0.04, 0.22]} />
        <meshBasicMaterial color={borderColor} transparent opacity={isSelected ? 0.95 : 0.48} />
      </mesh>
      <mesh position={[0, 0.09, depth / 2 - 0.12]}>
        <boxGeometry args={[width, 0.04, 0.22]} />
        <meshBasicMaterial color={borderColor} transparent opacity={isSelected ? 0.95 : 0.48} />
      </mesh>
      <mesh position={[-width / 2 + 0.12, 0.09, 0]}>
        <boxGeometry args={[0.22, 0.04, depth]} />
        <meshBasicMaterial color={borderColor} transparent opacity={isSelected ? 0.95 : 0.48} />
      </mesh>
      <mesh position={[width / 2 - 0.12, 0.09, 0]}>
        <boxGeometry args={[0.22, 0.04, depth]} />
        <meshBasicMaterial color={borderColor} transparent opacity={isSelected ? 0.95 : 0.48} />
      </mesh>

      {/* Critical risk warning beacon */}
      {isCritical && (
        <group position={[0, 0.12, 0]}>
          <mesh ref={beaconRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[Math.min(width, depth) * 0.28, Math.min(width, depth) * 0.34, 32]} />
            <meshBasicMaterial color="#EF4444" transparent opacity={0.62} side={THREE.DoubleSide} />
          </mesh>
          {!lowGraphics && (
            <mesh position={[0, 5.5, 0]}>
              <cylinderGeometry args={[0.2, 0.9, 11, 12, 1, true]} />
              <meshBasicMaterial
                color="#EF4444"
                transparent
                opacity={0.14}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          )}
          {showBadges && (
            <Html position={[0, 12.5, 0]} center distanceFactor={55}>
              <div className="pointer-events-none rounded-full border border-rose-500/60 bg-rose-950/90 px-2.5 py-0.5 text-[10px] font-semibold text-rose-200 shadow-lg whitespace-nowrap">
                ⚠ {zone.label}: High Risk ({Math.round(metric.risk_score)})
              </div>
            </Html>
          )}
        </group>
      )}
    </group>
  );
}

export function GroundAndDistricts({
  cityTime,
  overlayMode,
  districtMetrics,
  selectedDistrict,
  lowGraphics,
  reducedMotion,
  showBadges = true,
}: DistrictGroundProps) {
  const metricById = useMemo(() => {
    const map = new Map<DistrictId, DistrictMetric>();
    for (const m of districtMetrics) map.set(m.id, m);
    return map;
  }, [districtMetrics]);

  return (
    <group>
      {/* Main base terrain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow={!lowGraphics}>
        <planeGeometry args={[170, 150]} />
        <meshStandardMaterial
          color={cityTime === 'night' ? '#040914' : '#F3EBDC'}
          roughness={0.95}
          metalness={0.05}
        />
      </mesh>

      {/* Subtle cyber grid */}
      <gridHelper
        args={[
          140,
          35,
          cityTime === 'night' ? '#0E294B' : '#C6B9A1',
          cityTime === 'night' ? '#08172E' : '#E3D9C6',
        ]}
        position={[0, 0.01, 0]}
      />

      {DISTRICT_ZONES.map((zone) => (
        <DistrictZonePad
          key={zone.id}
          zone={zone}
          metric={metricById.get(zone.id)}
          cityTime={cityTime}
          overlayMode={overlayMode}
          isSelected={selectedDistrict === zone.id}
          lowGraphics={lowGraphics}
          reducedMotion={reducedMotion}
          showBadges={showBadges}
        />
      ))}
    </group>
  );
}

export function RoadNetwork({
  cityTime,
  districtMetrics,
  globalCongestion,
  lowGraphics,
}: {
  cityTime: 'night' | 'day';
  districtMetrics: DistrictMetric[];
  globalCongestion: number;
  lowGraphics: boolean;
}) {
  const metricById = useMemo(() => {
    const map = new Map<DistrictId, DistrictMetric>();
    for (const m of districtMetrics) map.set(m.id, m);
    return map;
  }, [districtMetrics]);

  const asphaltColor = cityTime === 'night' ? '#0E1726' : '#334155';

  return (
    <group>
      {ROAD_SEGMENTS.map((seg) => {
        const dx = seg.x2 - seg.x1;
        const dz = seg.z2 - seg.z1;
        const length = Math.hypot(dx, dz);
        const cx = (seg.x1 + seg.x2) / 2;
        const cz = (seg.z1 + seg.z2) / 2;
        const angle = Math.atan2(dx, dz);
        const localMetric = metricById.get(seg.districtHint);
        const congestion = localMetric ? localMetric.traffic_congestion : globalCongestion;
        const laneColor = getCongestionColor(congestion);

        return (
          <group key={seg.id} position={[cx, 0, cz]} rotation={[0, angle, 0]}>
            <mesh position={[0, 0.06, 0]} receiveShadow={!lowGraphics}>
              <boxGeometry args={[seg.width, 0.04, length]} />
              <meshStandardMaterial color={asphaltColor} roughness={0.9} />
            </mesh>
            {/* Glowing telemetry lane strip */}
            <mesh position={[0, 0.085, 0]}>
              <boxGeometry args={[0.24, 0.015, length]} />
              <meshBasicMaterial
                color={laneColor}
                transparent
                opacity={cityTime === 'night' ? 0.85 : 0.72}
              />
            </mesh>
          </group>
        );
      })}

      {ROAD_INTERSECTIONS.map((node) => {
        const localMetric = metricById.get(node.districtHint);
        const congestion = localMetric ? localMetric.traffic_congestion : globalCongestion;
        const signalColor = getCongestionColor(congestion);
        return (
          <group key={node.id} position={[node.x, 0, node.z]}>
            <mesh position={[0, 0.068, 0]} receiveShadow={!lowGraphics}>
              <boxGeometry args={[node.size, 0.04, node.size]} />
              <meshStandardMaterial color={asphaltColor} roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.092, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.65, 1.05, 16]} />
              <meshBasicMaterial color={signalColor} transparent opacity={0.8} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function InstancedFillerCity({
  cityTime,
  lowGraphics,
  windowTexture,
}: {
  cityTime: 'night' | 'day';
  lowGraphics: boolean;
  windowTexture: THREE.CanvasTexture;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    FILLER_BUILDINGS.forEach((b, i) => {
      dummy.position.set(b.x, b.height / 2 + 0.08, b.z);
      dummy.scale.set(b.width, b.height, b.depth);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      color.set(cityTime === 'night' ? b.colorNight : b.colorDay);
      mesh.setColorAt(i, color);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [cityTime]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, FILLER_BUILDINGS.length]}
      castShadow={!lowGraphics}
      receiveShadow={!lowGraphics}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        color="#ffffff"
        map={windowTexture}
        emissive={cityTime === 'night' ? '#F97316' : '#000000'}
        emissiveMap={cityTime === 'night' ? windowTexture : null}
        emissiveIntensity={cityTime === 'night' ? (lowGraphics ? 0.35 : 0.62) : 0}
        roughness={0.45}
        metalness={0.35}
      />
    </instancedMesh>
  );
}

export function InstancedTrees({
  cityTime,
  lowGraphics,
}: {
  cityTime: 'night' | 'day';
  lowGraphics: boolean;
}) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);

  const visibleTrees = useMemo(
    () => (lowGraphics ? TREE_INSTANCES.filter((_, i) => i % 2 === 0) : TREE_INSTANCES),
    [lowGraphics]
  );

  useEffect(() => {
    const trunks = trunkRef.current;
    const crowns = crownRef.current;
    if (!trunks || !crowns) return;

    const dummy = new THREE.Object3D();
    const crownColor = new THREE.Color();

    visibleTrees.forEach((t, i) => {
      dummy.position.set(t.x, 0.45 * t.scale, t.z);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, 1.45 * t.scale, t.z);
      dummy.scale.set(
        t.scale * (t.variant === 'broad' ? 1.15 : 0.9),
        t.scale * (t.variant === 'pine' ? 1.45 : 1.05),
        t.scale * (t.variant === 'broad' ? 1.15 : 0.9)
      );
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);

      crownColor.set(
        t.variant === 'pine'
          ? cityTime === 'night'
            ? '#059669'
            : '#15803D'
          : cityTime === 'night'
          ? '#10B981'
          : '#22C55E'
      );
      crowns.setColorAt(i, crownColor);
    });

    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  }, [visibleTrees, cityTime]);

  return (
    <group>
      <instancedMesh
        ref={trunkRef}
        args={[undefined, undefined, visibleTrees.length]}
        castShadow={!lowGraphics}
      >
        <cylinderGeometry args={[0.12, 0.16, 0.9, 6]} />
        <meshStandardMaterial color="#5C4033" roughness={0.9} />
      </instancedMesh>
      <instancedMesh
        ref={crownRef}
        args={[undefined, undefined, visibleTrees.length]}
        castShadow={!lowGraphics}
      >
        <dodecahedronGeometry args={[0.85, 0]} />
        <meshStandardMaterial color="#ffffff" roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

export function InstancedStreetlights({
  cityTime,
  lowGraphics,
}: {
  cityTime: 'night' | 'day';
  lowGraphics: boolean;
}) {
  const poleRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);

  const visibleLights = useMemo(
    () => (lowGraphics ? STREETLIGHT_INSTANCES.filter((_, i) => i % 2 === 0) : STREETLIGHT_INSTANCES),
    [lowGraphics]
  );

  useEffect(() => {
    const poles = poleRef.current;
    const bulbs = bulbRef.current;
    if (!poles || !bulbs) return;
    const dummy = new THREE.Object3D();

    visibleLights.forEach((l, i) => {
      dummy.position.set(l.x, 1.3, l.z);
      dummy.rotation.set(0, l.rotationY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(l.x, 2.65, l.z);
      dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix);
    });

    poles.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
  }, [visibleLights]);

  return (
    <group>
      <instancedMesh ref={poleRef} args={[undefined, undefined, visibleLights.length]}>
        <cylinderGeometry args={[0.07, 0.09, 2.6, 6]} />
        <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={bulbRef} args={[undefined, undefined, visibleLights.length]}>
        <sphereGeometry args={[0.18, 8, 8]} />
        <meshBasicMaterial
          color={cityTime === 'night' ? '#FDE68A' : '#94A3B8'}
        />
      </instancedMesh>
    </group>
  );
}

interface LoopSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  len: number;
  cumStart: number;
}

interface PreparedLoop {
  segments: LoopSegment[];
  totalLen: number;
  laneOffset: number;
}

function prepareVehicleLoop(loop: VehicleLoop): PreparedLoop {
  const segments: LoopSegment[] = [];
  let totalLen = 0;
  const pts = loop.points;

  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    const len = Math.hypot(x2 - x1, z2 - z1);
    segments.push({ x1, z1, x2, z2, len, cumStart: totalLen });
    totalLen += len;
  }
  return { segments, totalLen, laneOffset: loop.laneOffset };
}

function sampleLoop(
  loop: PreparedLoop,
  dist: number,
  outPos: THREE.Vector3
): number {
  const wrapped = ((dist % loop.totalLen) + loop.totalLen) % loop.totalLen;
  for (const seg of loop.segments) {
    if (wrapped <= seg.cumStart + seg.len) {
      const localT = (wrapped - seg.cumStart) / seg.len;
      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const nx = -dz / seg.len;
      const nz = dx / seg.len;
      outPos.set(
        seg.x1 + dx * localT + nx * loop.laneOffset,
        0.32,
        seg.z1 + dz * localT + nz * loop.laneOffset
      );
      return Math.atan2(dx, dz);
    }
  }
  return 0;
}

export function MovingVehicles({
  parameters,
  congestion,
  cityTime,
  lowGraphics,
  reducedMotion,
}: {
  parameters: CityParameters;
  congestion: number;
  cityTime: 'night' | 'day';
  lowGraphics: boolean;
  reducedMotion: boolean;
}) {
  const maxCars = lowGraphics ? 48 : 150;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const preparedLoops = useMemo(() => VEHICLE_LOOPS.map(prepareVehicleLoop), []);

  const activeCount = useMemo(() => {
    const normalized = Math.min(1, Math.max(0.15, parameters.vehicle_count / 85000));
    return Math.max(12, Math.round(normalized * maxCars));
  }, [parameters.vehicle_count, maxCars]);

  const carMeta = useMemo(() => {
    const palette =
      cityTime === 'night'
        ? ['#F97316', '#FDE047', '#FB7185', '#E2E8F0', '#34D399']
        : ['#EA580C', '#E11D48', '#D97706', '#475569', '#059669'];
    return Array.from({ length: maxCars }, (_, i) => ({
      loopIdx: i % preparedLoops.length,
      phase: (i / maxCars) * 250,
      speedJitter: 0.85 + ((i * 37) % 10) * 0.03,
      color: palette[i % palette.length],
    }));
  }, [maxCars, preparedLoops.length, cityTime]);

  const progressRef = useRef<Float32Array>(new Float32Array(150));
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpPos = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const color = new THREE.Color();
    for (let i = 0; i < maxCars; i++) {
      color.set(carMeta[i].color);
      mesh.setColorAt(i, color);
      progressRef.current[i] = carMeta[i].phase;
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [maxCars, carMeta]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const speedFactor = Math.max(0.18, 1 - congestion * 0.72);
    const baseSpeed = Math.max(3, parameters.avg_vehicle_speed * 0.28) * speedFactor;

    for (let i = 0; i < maxCars; i++) {
      if (i >= activeCount) {
        dummy.position.set(0, -40, 0);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const meta = carMeta[i];
      if (!reducedMotion) {
        progressRef.current[i] += delta * baseSpeed * meta.speedJitter;
      }
      const rotY = sampleLoop(
        preparedLoops[meta.loopIdx],
        progressRef.current[i],
        tmpPos
      );
      dummy.position.copy(tmpPos);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, maxCars]}>
      <boxGeometry args={[0.82, 0.42, 1.65]} />
      <meshStandardMaterial
        color="#ffffff"
        emissive={cityTime === 'night' ? '#F97316' : '#000000'}
        emissiveIntensity={cityTime === 'night' ? 0.35 : 0}
        roughness={0.35}
        metalness={0.5}
      />
    </instancedMesh>
  );
}

export function ElevatedMonorail({
  cityTime,
  lowGraphics,
  reducedMotion,
}: {
  cityTime: 'night' | 'day';
  lowGraphics: boolean;
  reducedMotion: boolean;
}) {
  const carRefs = useRef<(THREE.Group | null)[]>([null, null, null]);
  const progressRef = useRef(0);

  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        MONORAIL_POINTS.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
        true,
        'catmullrom',
        0.5
      ),
    []
  );

  const railGeometry = useMemo(
    () => new THREE.TubeGeometry(curve, lowGraphics ? 64 : 112, 0.2, 8, true),
    [curve, lowGraphics]
  );

  useEffect(() => {
    return () => {
      railGeometry.dispose();
    };
  }, [railGeometry]);

  const tmpPoint = useMemo(() => new THREE.Vector3(), []);
  const tmpTangent = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    if (!reducedMotion) {
      progressRef.current = (progressRef.current + delta * 0.045) % 1;
    }
    const offsets = [0, -0.022, -0.044];
    for (let i = 0; i < 3; i++) {
      const grp = carRefs.current[i];
      if (!grp) continue;
      const t = (progressRef.current + offsets[i] + 1) % 1;
      curve.getPointAt(t, tmpPoint);
      curve.getTangentAt(t, tmpTangent);
      grp.position.set(tmpPoint.x, tmpPoint.y + 0.42, tmpPoint.z);
      grp.rotation.y = Math.atan2(tmpTangent.x, tmpTangent.z);
    }
  });

  return (
    <group>
      {/* Elevated track */}
      <mesh geometry={railGeometry}>
        <meshStandardMaterial
          color={cityTime === 'night' ? '#1E293B' : '#64748B'}
          emissive="#EA580C"
          emissiveIntensity={cityTime === 'night' ? 0.35 : 0.12}
          metalness={0.65}
          roughness={0.35}
        />
      </mesh>

      {/* Support pillars */}
      {MONORAIL_POINTS.map((p, idx) => (
        <mesh key={idx} position={[p[0], p[1] / 2, p[2]]}>
          <cylinderGeometry args={[0.24, 0.32, p[1], 8]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.5} />
        </mesh>
      ))}

      {/* 3-car monorail train */}
      {[0, 1, 2].map((carIdx) => (
        <group
          key={carIdx}
          ref={(el) => {
            carRefs.current[carIdx] = el;
          }}
        >
          <mesh>
            <boxGeometry args={[0.92, 0.72, 2.35]} />
            <meshStandardMaterial
              color="#E0F2FE"
              emissive="#EA580C"
              emissiveIntensity={cityTime === 'night' ? 0.65 : 0.2}
              metalness={0.4}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0.08, 0]}>
            <boxGeometry args={[0.96, 0.24, 1.9]} />
            <meshBasicMaterial color="#EA580C" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function LandmarkMesh({
  building,
  isSelected,
  isHovered,
  cityTime,
  lowGraphics,
  reducedMotion,
  windowTexture,
  reservoirLevelPct,
  avgAqi,
  industrialEmissionsFactor,
  onSelect,
  onHoverChange,
}: {
  building: BuildingInfo;
  isSelected: boolean;
  isHovered: boolean;
  cityTime: 'night' | 'day';
  lowGraphics: boolean;
  reducedMotion: boolean;
  windowTexture: THREE.CanvasTexture;
  reservoirLevelPct: number;
  avgAqi: number;
  industrialEmissionsFactor: number;
  onSelect: (b: BuildingInfo) => void;
  onHoverChange: (id: string | null) => void;
}) {
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const plume1Ref = useRef<THREE.Mesh>(null);
  const plume2Ref = useRef<THREE.Mesh>(null);
  const beaconRef = useRef<THREE.Mesh>(null);

  const highlightBoost = isSelected ? 0.45 : isHovered ? 0.25 : 0;

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.getElapsedTime();

    if (ring1Ref.current && ring2Ref.current) {
      const p1 = (t * 0.7) % 1;
      const p2 = (t * 0.7 + 0.5) % 1;
      ring1Ref.current.position.y = 1.5 + p1 * 5.2;
      ring1Ref.current.scale.setScalar(1 + p1 * 0.45);
      ring2Ref.current.position.y = 1.5 + p2 * 5.2;
      ring2Ref.current.scale.setScalar(1 + p2 * 0.45);
    }

    if (plume1Ref.current && plume2Ref.current) {
      const s1 = 0.8 + ((t * 0.4) % 1) * 0.9;
      const s2 = 0.8 + ((t * 0.4 + 0.5) % 1) * 0.9;
      plume1Ref.current.position.y = 6.2 + ((t * 1.4) % 3.4);
      plume1Ref.current.scale.setScalar(s1);
      plume2Ref.current.position.y = 6.2 + ((t * 1.4 + 1.7) % 3.4);
      plume2Ref.current.scale.setScalar(s2);
    }

    if (beaconRef.current) {
      const pulse = Math.sin(t * 4) > 0 ? 1 : 0.3;
      beaconRef.current.scale.setScalar(pulse);
    }
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(building);
  };

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHoverChange(building.id);
    if (typeof document !== 'undefined') {
      document.body.style.cursor = 'pointer';
    }
  };

  const handleOut = () => {
    onHoverChange(null);
    if (typeof document !== 'undefined') {
      document.body.style.cursor = 'auto';
    }
  };

  const renderArchitecture = () => {
    switch (building.type) {
      case 'Skyscraper': {
        const isApex = building.id === 'dt-apex-spire';
        const h = isApex ? 22 : 16.5;
        const w = isApex ? 4.4 : 3.8;
        return (
          <group>
            <mesh position={[0, 1.1, 0]} castShadow={!lowGraphics} receiveShadow={!lowGraphics}>
              <boxGeometry args={[w + 1.2, 2.2, w + 1.2]} />
              <meshStandardMaterial color={cityTime === 'night' ? '#0F223D' : '#475569'} roughness={0.4} metalness={0.5} />
            </mesh>
            <mesh position={[0, h / 2 + 1.8, 0]} castShadow={!lowGraphics}>
              <boxGeometry args={[w, h, w]} />
              <meshStandardMaterial
                color={cityTime === 'night' ? '#16355E' : '#64748B'}
                map={windowTexture}
                emissive={isSelected ? '#EA580C' : '#F97316'}
                emissiveMap={cityTime === 'night' ? windowTexture : null}
                emissiveIntensity={(cityTime === 'night' ? 0.72 : 0.1) + highlightBoost}
                metalness={0.55}
                roughness={0.25}
              />
            </mesh>
            <mesh position={[0, h + 2.6, 0]}>
              <boxGeometry args={[w * 0.65, 1.8, w * 0.65]} />
              <meshStandardMaterial color="#0EA5E9" emissive="#EA580C" emissiveIntensity={0.45 + highlightBoost} />
            </mesh>
            <mesh position={[0, h + 5.1, 0]}>
              <cylinderGeometry args={[0.08, 0.22, 3.6, 8]} />
              <meshStandardMaterial color="#E2E8F0" metalness={0.8} />
            </mesh>
            <mesh ref={beaconRef} position={[0, h + 7.0, 0]}>
              <sphereGeometry args={[0.26, 8, 8]} />
              <meshBasicMaterial color={isApex ? '#EA580C' : '#F43F5E'} />
            </mesh>
          </group>
        );
      }

      case 'Residential Tower': {
        return (
          <group>
            <mesh position={[-0.9, 5.2, 0]} castShadow={!lowGraphics} receiveShadow={!lowGraphics}>
              <boxGeometry args={[2.5, 10.4, 3.4]} />
              <meshStandardMaterial
                color={cityTime === 'night' ? '#252E54' : '#94A3B8'}
                map={windowTexture}
                emissive={isSelected ? '#EF4444' : '#FDE68A'}
                emissiveMap={cityTime === 'night' ? windowTexture : null}
                emissiveIntensity={(cityTime === 'night' ? 0.62 : 0.06) + highlightBoost}
                roughness={0.45}
              />
            </mesh>
            <mesh position={[1.1, 4.0, 0.3]} castShadow={!lowGraphics}>
              <boxGeometry args={[2.1, 8.0, 2.8]} />
              <meshStandardMaterial
                color={cityTime === 'night' ? '#1E2747' : '#CBD5E1'}
                map={windowTexture}
                emissive="#A5B4FC"
                emissiveMap={cityTime === 'night' ? windowTexture : null}
                emissiveIntensity={(cityTime === 'night' ? 0.45 : 0.04) + highlightBoost}
                roughness={0.5}
              />
            </mesh>
            <mesh position={[-0.9, 10.55, 0]}>
              <boxGeometry args={[2.2, 0.3, 3.1]} />
              <meshStandardMaterial color="#EF4444" emissive="#EF4444" emissiveIntensity={0.3 + highlightBoost} />
            </mesh>
          </group>
        );
      }

      case 'Hospital': {
        return (
          <group>
            {/* Main clinical wing */}
            <mesh position={[0, 2.6, 0]} castShadow={!lowGraphics} receiveShadow={!lowGraphics}>
              <boxGeometry args={[7.4, 5.2, 4.8]} />
              <meshStandardMaterial
                color={cityTime === 'night' ? '#CBD5E1' : '#F8FAFC'}
                emissive={isSelected ? '#F43F5E' : '#F97316'}
                emissiveIntensity={(cityTime === 'night' ? 0.16 : 0.03) + highlightBoost}
                roughness={0.35}
              />
            </mesh>
            {/* Upper surgical wing */}
            <mesh position={[-1.4, 6.2, 0]} castShadow={!lowGraphics}>
              <boxGeometry args={[3.8, 2.2, 3.8]} />
              <meshStandardMaterial color={cityTime === 'night' ? '#E2E8F0' : '#FFFFFF'} roughness={0.3} />
            </mesh>
            {/* Rooftop medical cross */}
            <mesh position={[-1.4, 7.38, 0]}>
              <boxGeometry args={[2.2, 0.16, 0.65]} />
              <meshBasicMaterial color="#F43F5E" />
            </mesh>
            <mesh position={[-1.4, 7.38, 0]}>
              <boxGeometry args={[0.65, 0.16, 2.2]} />
              <meshBasicMaterial color="#F43F5E" />
            </mesh>
            {/* Front facade cross */}
            <mesh position={[0, 3.2, 2.46]}>
              <boxGeometry args={[1.5, 0.42, 0.12]} />
              <meshBasicMaterial color="#F43F5E" />
            </mesh>
            <mesh position={[0, 3.2, 2.46]}>
              <boxGeometry args={[0.42, 1.5, 0.12]} />
              <meshBasicMaterial color="#F43F5E" />
            </mesh>
            {/* Rooftop helipad */}
            <mesh position={[2.0, 5.28, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.85, 1.2, 24]} />
              <meshBasicMaterial color="#F59E0B" />
            </mesh>
            <mesh position={[2.0, 5.26, 0]}>
              <cylinderGeometry args={[1.2, 1.2, 0.12, 24]} />
              <meshStandardMaterial color="#1E293B" />
            </mesh>
          </group>
        );
      }

      case 'Shopping Mall': {
        return (
          <group>
            <mesh position={[0, 2.0, 0]} castShadow={!lowGraphics} receiveShadow={!lowGraphics}>
              <boxGeometry args={[7.2, 4.0, 5.4]} />
              <meshStandardMaterial
                color={cityTime === 'night' ? '#24203B' : '#E2E8F0'}
                emissive={isSelected ? '#F59E0B' : '#F59E0B'}
                emissiveIntensity={(cityTime === 'night' ? 0.22 : 0.04) + highlightBoost}
                metalness={0.35}
                roughness={0.35}
              />
            </mesh>
            {/* Glass atrium skylight dome */}
            <mesh position={[0, 4.0, 0]}>
              <cylinderGeometry args={[1.8, 2.3, 1.2, 12]} />
              <meshStandardMaterial
                color="#F97316"
                emissive="#EA580C"
                emissiveIntensity={cityTime === 'night' ? 0.55 : 0.15}
                transparent
                opacity={0.78}
              />
            </mesh>
            {/* Neon retail fascia strip */}
            <mesh position={[0, 3.6, 2.75]}>
              <boxGeometry args={[6.4, 0.32, 0.12]} />
              <meshBasicMaterial color="#F59E0B" />
            </mesh>
          </group>
        );
      }

      case 'Power Station': {
        return (
          <group>
            <mesh position={[-1.0, 2.2, 0]} castShadow={!lowGraphics} receiveShadow={!lowGraphics}>
              <boxGeometry args={[5.4, 4.4, 4.6]} />
              <meshStandardMaterial
                color={cityTime === 'night' ? '#1E293B' : '#475569'}
                emissive="#F97316"
                emissiveIntensity={(cityTime === 'night' ? 0.18 : 0.03) + highlightBoost}
                roughness={0.5}
              />
            </mesh>
            {/* Reactor / generator core */}
            <mesh position={[2.6, 3.2, 0]} castShadow={!lowGraphics}>
              <cylinderGeometry args={[1.35, 1.6, 6.4, 16]} />
              <meshStandardMaterial
                color="#0EA5E9"
                emissive="#EA580C"
                emissiveIntensity={(cityTime === 'night' ? 0.65 : 0.25) + highlightBoost}
                metalness={0.6}
                roughness={0.25}
              />
            </mesh>
            {/* Pulsing energy rings */}
            {!lowGraphics && (
              <>
                <mesh ref={ring1Ref} position={[2.6, 2.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[1.85, 0.09, 8, 28]} />
                  <meshBasicMaterial color="#EA580C" transparent opacity={0.8} />
                </mesh>
                <mesh ref={ring2Ref} position={[2.6, 4.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[1.85, 0.09, 8, 28]} />
                  <meshBasicMaterial color="#F59E0B" transparent opacity={0.75} />
                </mesh>
              </>
            )}
          </group>
        );
      }

      case 'Water Reservoir': {
        const clampedPct = Math.max(8, Math.min(100, reservoirLevelPct));
        const tankH = 5.4;
        const waterH = (clampedPct / 100) * (tankH - 0.4);
        const waterColor = clampedPct < 35 ? '#F59E0B' : '#0EA5E9';

        return (
          <group>
            {/* Filtration pump house */}
            <mesh position={[-3.4, 1.4, 0]} castShadow={!lowGraphics}>
              <boxGeometry args={[2.6, 2.8, 3.6]} />
              <meshStandardMaterial color={cityTime === 'night' ? '#1E3A5F' : '#CBD5E1'} roughness={0.45} />
            </mesh>

            {/* Twin translucent water tanks with animated inner water levels */}
            {[-0.2, 3.6].map((offsetX, idx) => (
              <group key={idx} position={[offsetX, 0, 0]}>
                {/* Tank outer shell */}
                <mesh position={[0, tankH / 2 + 0.1, 0]}>
                  <cylinderGeometry args={[1.85, 1.85, tankH, 24]} />
                  <meshStandardMaterial
                    color="#E0F2FE"
                    transparent
                    opacity={0.32}
                    roughness={0.15}
                    metalness={0.2}
                    depthWrite={false}
                  />
                </mesh>
                {/* Inner water column */}
                <mesh position={[0, waterH / 2 + 0.2, 0]}>
                  <cylinderGeometry args={[1.65, 1.65, waterH, 20]} />
                  <meshStandardMaterial
                    color={waterColor}
                    emissive={waterColor}
                    emissiveIntensity={cityTime === 'night' ? 0.55 : 0.2}
                    roughness={0.2}
                  />
                </mesh>
                {/* Top & bottom rims */}
                <mesh position={[0, tankH + 0.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[1.85, 0.1, 8, 24]} />
                  <meshStandardMaterial color="#F97316" />
                </mesh>
              </group>
            ))}
          </group>
        );
      }

      case 'Factory': {
        const plumeOpacity = Math.min(
          0.65,
          Math.max(0.15, (avgAqi / 160) * 0.45 * industrialEmissionsFactor)
        );
        return (
          <group>
            <mesh position={[0, 1.9, 0]} castShadow={!lowGraphics} receiveShadow={!lowGraphics}>
              <boxGeometry args={[7.4, 3.8, 5.2]} />
              <meshStandardMaterial
                color={cityTime === 'night' ? '#26232F' : '#6B7280'}
                emissive={isSelected ? '#F97316' : '#F97316'}
                emissiveIntensity={(cityTime === 'night' ? 0.14 : 0.02) + highlightBoost}
                roughness={0.7}
              />
            </mesh>
            {/* Sawtooth roof ridges */}
            {[-2.0, 0, 2.0].map((rx, i) => (
              <mesh key={i} position={[rx, 4.2, 0]} rotation={[0, 0, Math.PI / 6]}>
                <boxGeometry args={[1.5, 1.0, 4.8]} />
                <meshStandardMaterial color="#374151" />
              </mesh>
            ))}
            {/* Smokestacks */}
            <mesh position={[-2.2, 3.4, -1.8]} castShadow={!lowGraphics}>
              <cylinderGeometry args={[0.42, 0.58, 6.8, 12]} />
              <meshStandardMaterial color="#4B5563" />
            </mesh>
            <mesh position={[2.2, 3.4, -1.8]} castShadow={!lowGraphics}>
              <cylinderGeometry args={[0.42, 0.58, 6.8, 12]} />
              <meshStandardMaterial color="#4B5563" />
            </mesh>
            {/* Emission plumes */}
            {!lowGraphics && (
              <>
                <mesh ref={plume1Ref} position={[-2.2, 7.2, -1.8]}>
                  <dodecahedronGeometry args={[0.75, 0]} />
                  <meshBasicMaterial color="#9CA3AF" transparent opacity={plumeOpacity} depthWrite={false} />
                </mesh>
                <mesh ref={plume2Ref} position={[2.2, 7.8, -1.8]}>
                  <dodecahedronGeometry args={[0.85, 0]} />
                  <meshBasicMaterial color="#9CA3AF" transparent opacity={plumeOpacity} depthWrite={false} />
                </mesh>
              </>
            )}
          </group>
        );
      }

      case 'Park': {
        return (
          <group>
            {/* Landscaped grass terrace */}
            <mesh position={[0, 0.16, 0]} receiveShadow={!lowGraphics}>
              <cylinderGeometry args={[4.4, 4.6, 0.24, 24]} />
              <meshStandardMaterial color={cityTime === 'night' ? '#065F46' : '#22C55E'} roughness={0.9} />
            </mesh>
            {/* Shimmering reflection pond */}
            <mesh position={[-1.4, 0.3, 0.6]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[1.5, 20]} />
              <meshStandardMaterial color="#0EA5E9" emissive="#EA580C" emissiveIntensity={cityTime === 'night' ? 0.45 : 0.1} roughness={0.15} />
            </mesh>
            {/* Geodesic botanical glass dome */}
            <mesh position={[1.5, 0.3, -0.4]}>
              <sphereGeometry args={[1.8, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial
                color="#6EE7B7"
                emissive="#10B981"
                emissiveIntensity={cityTime === 'night' ? 0.42 : 0.12}
                transparent
                opacity={0.62}
                wireframe={false}
              />
            </mesh>
          </group>
        );
      }
    }
  };

  return (
    <group
      position={building.position}
      onClick={handleClick}
      onPointerOver={handleOver}
      onPointerOut={handleOut}
    >
      {renderArchitecture()}

      {/* Selection / hover ground ring */}
      {(isSelected || isHovered) && (
        <mesh position={[0, 0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[4.0, 4.65, 32]} />
          <meshBasicMaterial
            color={isSelected ? '#EA580C' : '#F8FAFC'}
            transparent
            opacity={isSelected ? 0.92 : 0.55}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Floating inspector tag for selected landmark */}
      {isSelected && (
        <Html position={[0, building.type === 'Skyscraper' ? 24 : 11.5, 0]} center distanceFactor={45}>
          <div
            className={`pointer-events-none rounded-xl border px-3 py-1.5 text-center shadow-xl backdrop-blur-md whitespace-nowrap ${
              cityTime === 'day'
                ? 'border-[#C2410C]/50 bg-[#FFFDF8]/95 text-[#1C1917]'
                : 'border-[#EA580C]/50 bg-[#18181B]/95 text-slate-100'
            }`}
          >
            <div className={`text-[11px] font-semibold ${cityTime === 'day' ? 'text-[#C2410C]' : 'text-[#F97316]'}`}>
              {building.name}
            </div>
            <div className={`text-[10px] ${cityTime === 'day' ? 'text-[#57534E]' : 'text-slate-300'}`}>
              {building.type} • {building.status}
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

export function LandmarkLayer({
  landmarks,
  selectedBuildingId,
  cityTime,
  lowGraphics,
  reducedMotion,
  windowTexture,
  reservoirLevelPct,
  avgAqi,
  industrialEmissionsFactor,
  onSelectBuilding,
}: {
  landmarks: BuildingInfo[];
  selectedBuildingId: string | null;
  cityTime: 'night' | 'day';
  lowGraphics: boolean;
  reducedMotion: boolean;
  windowTexture: THREE.CanvasTexture;
  reservoirLevelPct: number;
  avgAqi: number;
  industrialEmissionsFactor: number;
  onSelectBuilding: (b: BuildingInfo) => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  return (
    <group>
      {landmarks.map((b) => (
        <LandmarkMesh
          key={b.id}
          building={b}
          isSelected={selectedBuildingId === b.id}
          isHovered={hoveredId === b.id}
          cityTime={cityTime}
          lowGraphics={lowGraphics}
          reducedMotion={reducedMotion}
          windowTexture={windowTexture}
          reservoirLevelPct={reservoirLevelPct}
          avgAqi={avgAqi}
          industrialEmissionsFactor={industrialEmissionsFactor}
          onSelect={onSelectBuilding}
          onHoverChange={setHoveredId}
        />
      ))}
    </group>
  );
}

export function AtmosphericHaze({
  cityTime,
  avgAqi,
  lowGraphics,
  reducedMotion,
}: {
  cityTime: 'night' | 'day';
  avgAqi: number;
  lowGraphics: boolean;
  reducedMotion: boolean;
}) {
  const smogRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!smogRef.current || reducedMotion || lowGraphics) return;
    const t = clock.getElapsedTime();
    smogRef.current.position.x = Math.sin(t * 0.18) * 4;
  });

  if (lowGraphics) {
    return null;
  }

  const normalizedAqi = Math.min(1, Math.max(0, (avgAqi - 25) / 180));
  const fogDensity = 0.0022 + normalizedAqi * 0.0068;
  const fogColor =
    avgAqi > 110
      ? cityTime === 'night'
        ? '#1F1829'
        : '#C4B5A0'
      : cityTime === 'night'
      ? '#050C1A'
      : '#F9F3E6';

  return (
    <>
      <fogExp2 attach="fog" args={[fogColor, fogDensity]} />
      {avgAqi > 85 && (
        <mesh ref={smogRef} position={[0, 7.5, 25]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[86, 26]} />
          <meshBasicMaterial
            color={avgAqi > 130 ? '#A855F7' : '#94A3B8'}
            transparent
            opacity={Math.min(0.28, normalizedAqi * 0.3)}
            depthWrite={false}
          />
        </mesh>
      )}
    </>
  );
}

export function CityLighting({
  cityTime,
  lowGraphics,
}: {
  cityTime: 'night' | 'day';
  lowGraphics: boolean;
}) {
  if (cityTime === 'day') {
    return (
      <>
        <color attach="background" args={['#F9F3E6']} />
        <hemisphereLight args={['#FFFDF8', '#D6CBB7', 1.0]} />
        <directionalLight
          position={[45, 72, 36]}
          intensity={1.75}
          color="#FFFBEB"
          castShadow={!lowGraphics}
          shadow-mapSize-width={lowGraphics ? 512 : 1024}
          shadow-mapSize-height={lowGraphics ? 512 : 1024}
          shadow-camera-near={10}
          shadow-camera-far={180}
          shadow-camera-left={-55}
          shadow-camera-right={55}
          shadow-camera-top={55}
          shadow-camera-bottom={-55}
        />
        <directionalLight position={[-35, 28, -40]} intensity={0.45} color="#FED7AA" />
      </>
    );
  }

  return (
    <>
      <color attach="background" args={['#040914']} />
      <hemisphereLight args={['#1E3A8A', '#020617', 0.72]} />
      <directionalLight
        position={[38, 64, 42]}
        intensity={0.95}
        color="#93C5FD"
        castShadow={!lowGraphics}
        shadow-mapSize-width={lowGraphics ? 512 : 1024}
        shadow-mapSize-height={lowGraphics ? 512 : 1024}
        shadow-camera-near={10}
        shadow-camera-far={180}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={55}
        shadow-camera-bottom={-55}
      />
      {!lowGraphics && (
        <>
          <pointLight position={[0, 18, 0]} intensity={1.1} distance={48} color="#EA580C" />
          <pointLight position={[-26, 12, 26]} intensity={0.8} distance={36} color="#F97316" />
        </>
      )}
    </>
  );
}

/**
 * Renders the real Burj Khalifa photographic cutout inside Downtown without modifying existing buildings.
 */
export function DowntownBurjKhalifaBillboard({
  cityTime,
  position = [6.8, 0, 6.2],
}: {
  cityTime: 'night' | 'day';
  position?: [number, number, number];
}) {
  const billboardRef = useRef<THREE.Mesh>(null);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();
    loader.load('/images/burj-khalifa.png', (loaded) => {
      if (!active) {
        loaded.dispose();
        return;
      }
      loaded.colorSpace = THREE.SRGBColorSpace;
      loaded.generateMipmaps = false;
      loaded.minFilter = THREE.LinearFilter;
      loaded.magFilter = THREE.LinearFilter;
      loaded.anisotropy = 16;
      loaded.needsUpdate = true;
      setTexture(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  useFrame(({ camera }) => {
    if (!billboardRef.current) return;
    const dx = camera.position.x - position[0];
    const dz = camera.position.z - position[2];
    billboardRef.current.rotation.y = Math.atan2(dx, dz);
  });

  if (!texture) return null;

  const towerHeight = 48;
  const aspect = 384 / 2476;
  const towerWidth = towerHeight * aspect;

  return (
    <group position={position}>
      {/* Architectural podium plinth */}
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[2.3, 2.7, 0.6, 32]} />
        <meshStandardMaterial
          color={cityTime === 'night' ? '#1E293B' : '#CBD5E1'}
          roughness={0.45}
          metalness={0.45}
        />
      </mesh>
      <mesh ref={billboardRef} position={[0, towerHeight / 2 + 0.45, 0]}>
        <planeGeometry args={[towerWidth, towerHeight]} />
        <meshBasicMaterial
          map={texture}
          transparent
          alphaTest={0.08}
          fog={false}
          toneMapped={false}
          color={cityTime === 'night' ? '#E2E8F0' : '#FFFFFF'}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/**
 * Helper to create resolved BuildingInfo[] synced with live simulation values.
 */
export function useResolvedLandmarks(
  simulation: FullSimulationResponse | null,
  parameters: CityParameters,
  resolver: (
    b: BuildingInfo,
    sim: FullSimulationResponse | null,
    params: CityParameters
  ) => BuildingInfo
): BuildingInfo[] {
  return useMemo(
    () => LANDMARK_BUILDINGS.map((b) => resolver(b, simulation, parameters)),
    [simulation, parameters, resolver]
  );
}
