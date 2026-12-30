import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type {
  BuildingInfo,
  CityParameters,
  DistrictId,
  FullSimulationResponse,
} from '../types/cityverse';
import type { CameraPreset, CityOverlayMode } from '../store/useCityStore';
import { resolveBuildingWithSimulation } from './cityLayout';
import {
  AtmosphericHaze,
  CityLighting,
  ElevatedMonorail,
  GroundAndDistricts,
  InstancedFillerCity,
  InstancedStreetlights,
  InstancedTrees,
  LandmarkLayer,
  MovingVehicles,
  RoadNetwork,
  useCityWindowTexture,
  useResolvedLandmarks,
} from './CitySceneElements';
import { CityFallback2D } from './CityFallback2D';
import { WebGLErrorBoundary, isWebGLAvailable } from './webglSupport';

export interface CityCanvas3DProps {
  simulation: FullSimulationResponse | null;
  parameters: CityParameters;
  cityTime: 'night' | 'day';
  lowGraphics: boolean;
  reducedMotion: boolean;
  overlayMode: CityOverlayMode;
  cameraPreset: CameraPreset;
  cameraNonce: number;
  selectedDistrict: DistrictId | null;
  onSelectBuilding: (b: BuildingInfo) => void;
  onWebGLUnavailable?: () => void;
}

type OrbitControlsHandle = ComponentRef<typeof OrbitControls>;

const PRESET_VIEWS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  isometric: { pos: [54, 44, 56], target: [0, 0, 0] },
  top: { pos: [0, 96, 0.01], target: [0, 0, 0] },
  reset: { pos: [54, 44, 56], target: [0, 0, 0] },
};

function CameraRig({
  cameraPreset,
  cameraNonce,
  reducedMotion,
  controlsRef,
  isTransitioningRef,
}: {
  cameraPreset: CameraPreset;
  cameraNonce: number;
  reducedMotion: boolean;
  controlsRef: React.RefObject<OrbitControlsHandle | null>;
  isTransitioningRef: React.MutableRefObject<boolean>;
}) {
  const { camera } = useThree();
  const desiredPos = useMemo(() => new THREE.Vector3(54, 44, 56), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(0, 0, 0), []);
  const lastNonceRef = useRef<number>(-1);

  useEffect(() => {
    const view = PRESET_VIEWS[cameraPreset];
    desiredPos.set(view.pos[0], view.pos[1], view.pos[2]);
    desiredTarget.set(view.target[0], view.target[1], view.target[2]);

    if (lastNonceRef.current === -1) {
      camera.position.copy(desiredPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(desiredTarget);
        controlsRef.current.update();
      }
      lastNonceRef.current = cameraNonce;
      return;
    }

    if (lastNonceRef.current !== cameraNonce) {
      lastNonceRef.current = cameraNonce;
      if (reducedMotion) {
        camera.position.copy(desiredPos);
        if (controlsRef.current) {
          controlsRef.current.target.copy(desiredTarget);
          controlsRef.current.update();
        }
        isTransitioningRef.current = false;
      } else {
        isTransitioningRef.current = true;
      }
    }
  }, [
    cameraPreset,
    cameraNonce,
    reducedMotion,
    camera,
    controlsRef,
    desiredPos,
    desiredTarget,
    isTransitioningRef,
  ]);

  useFrame((_, delta) => {
    if (!isTransitioningRef.current) return;
    const alpha = Math.min(1, delta * 5.2);
    camera.position.lerp(desiredPos, alpha);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(desiredTarget, alpha);
      controlsRef.current.update();
    }
    if (
      camera.position.distanceTo(desiredPos) < 0.25 &&
      (!controlsRef.current ||
        controlsRef.current.target.distanceTo(desiredTarget) < 0.2)
    ) {
      camera.position.copy(desiredPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(desiredTarget);
        controlsRef.current.update();
      }
      isTransitioningRef.current = false;
    }
  });

  return null;
}

function CitySceneInner({
  simulation,
  parameters,
  cityTime,
  lowGraphics,
  reducedMotion,
  overlayMode,
  cameraPreset,
  cameraNonce,
  selectedDistrict,
  selectedBuildingId,
  onSelectBuilding,
}: Omit<CityCanvas3DProps, 'onWebGLUnavailable'> & {
  selectedBuildingId: string | null;
}) {
  const windowTexture = useCityWindowTexture(cityTime);
  const controlsRef = useRef<OrbitControlsHandle | null>(null);
  const isTransitioningRef = useRef<boolean>(false);

  const resolvedLandmarks = useResolvedLandmarks(
    simulation,
    parameters,
    resolveBuildingWithSimulation
  );

  const districtMetrics = simulation?.district_metrics ?? [];
  const globalCongestion =
    simulation?.traffic.congestion_probability ??
    Math.min(1, parameters.traffic_density * 0.72);
  const reservoirLevelPct = simulation?.water.reservoir_level_pct ?? 74;
  const avgAqi = simulation?.environment.avg_aqi ?? 58;

  return (
    <>
      <CityLighting cityTime={cityTime} lowGraphics={lowGraphics} />
      <AtmosphericHaze
        cityTime={cityTime}
        avgAqi={avgAqi}
        lowGraphics={lowGraphics}
        reducedMotion={reducedMotion}
      />

      <CameraRig
        cameraPreset={cameraPreset}
        cameraNonce={cameraNonce}
        reducedMotion={reducedMotion}
        controlsRef={controlsRef}
        isTransitioningRef={isTransitioningRef}
      />

      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.08}
        enablePan
        enableZoom
        enableRotate
        minDistance={22}
        maxDistance={128}
        maxPolarAngle={Math.PI / 2.12}
        onStart={() => {
          isTransitioningRef.current = false;
        }}
      />

      <GroundAndDistricts
        cityTime={cityTime}
        overlayMode={overlayMode}
        districtMetrics={districtMetrics}
        selectedDistrict={selectedDistrict}
        lowGraphics={lowGraphics}
        reducedMotion={reducedMotion}
        showBadges
      />

      <RoadNetwork
        cityTime={cityTime}
        districtMetrics={districtMetrics}
        globalCongestion={globalCongestion}
        lowGraphics={lowGraphics}
      />

      <InstancedFillerCity
        cityTime={cityTime}
        lowGraphics={lowGraphics}
        windowTexture={windowTexture}
      />

      <InstancedTrees cityTime={cityTime} lowGraphics={lowGraphics} />

      <InstancedStreetlights cityTime={cityTime} lowGraphics={lowGraphics} />

      <MovingVehicles
        parameters={parameters}
        congestion={globalCongestion}
        cityTime={cityTime}
        lowGraphics={lowGraphics}
        reducedMotion={reducedMotion}
      />

      <ElevatedMonorail
        cityTime={cityTime}
        lowGraphics={lowGraphics}
        reducedMotion={reducedMotion}
      />

      <LandmarkLayer
        landmarks={resolvedLandmarks}
        selectedBuildingId={selectedBuildingId}
        cityTime={cityTime}
        lowGraphics={lowGraphics}
        reducedMotion={reducedMotion}
        windowTexture={windowTexture}
        reservoirLevelPct={reservoirLevelPct}
        avgAqi={avgAqi}
        industrialEmissionsFactor={parameters.industrial_emissions_factor}
        onSelectBuilding={onSelectBuilding}
      />
    </>
  );
}

export function CityCanvas3D({
  simulation,
  parameters,
  cityTime,
  lowGraphics,
  reducedMotion,
  overlayMode,
  cameraPreset,
  cameraNonce,
  selectedDistrict,
  onSelectBuilding,
  onWebGLUnavailable,
}: CityCanvas3DProps) {
  const [webglSupported] = useState<boolean>(() => isWebGLAvailable());
  const [runtimeWebGLFailed, setRuntimeWebGLFailed] = useState<boolean>(false);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);

  useEffect(() => {
    if (!webglSupported || runtimeWebGLFailed) {
      onWebGLUnavailable?.();
    }
  }, [webglSupported, runtimeWebGLFailed, onWebGLUnavailable]);

  const handleSelectBuilding = (b: BuildingInfo) => {
    setSelectedBuildingId(b.id);
    onSelectBuilding(b);
  };

  if (!webglSupported || runtimeWebGLFailed) {
    return (
      <CityFallback2D
        simulation={simulation}
        parameters={parameters}
        cityTime={cityTime}
        reducedMotion={reducedMotion}
        overlayMode={overlayMode}
        selectedDistrict={selectedDistrict}
        selectedBuildingId={selectedBuildingId}
        onSelectBuilding={handleSelectBuilding}
      />
    );
  }

  const fallbackNode = (
    <CityFallback2D
      simulation={simulation}
      parameters={parameters}
      cityTime={cityTime}
      reducedMotion={reducedMotion}
      overlayMode={overlayMode}
      selectedDistrict={selectedDistrict}
      selectedBuildingId={selectedBuildingId}
      onSelectBuilding={handleSelectBuilding}
    />
  );

  return (
    <WebGLErrorBoundary
      fallback={fallbackNode}
      onError={() => {
        setRuntimeWebGLFailed(true);
        onWebGLUnavailable?.();
      }}
    >
      <div className="relative h-full w-full">
        <Canvas
          dpr={lowGraphics ? [1, 1] : [1, 1.75]}
          shadows={lowGraphics ? false : 'soft'}
          camera={{ position: [54, 44, 56], fov: 42, near: 0.5, far: 260 }}
          gl={{
            antialias: !lowGraphics,
            powerPreference: lowGraphics ? 'low-power' : 'high-performance',
          }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener(
              'webglcontextlost',
              (event) => {
                event.preventDefault();
                setRuntimeWebGLFailed(true);
                onWebGLUnavailable?.();
              },
              { once: true }
            );
          }}
          onPointerMissed={() => setSelectedBuildingId(null)}
        >
          <CitySceneInner
            simulation={simulation}
            parameters={parameters}
            cityTime={cityTime}
            lowGraphics={lowGraphics}
            reducedMotion={reducedMotion}
            overlayMode={overlayMode}
            cameraPreset={cameraPreset}
            cameraNonce={cameraNonce}
            selectedDistrict={selectedDistrict}
            selectedBuildingId={selectedBuildingId}
            onSelectBuilding={handleSelectBuilding}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
