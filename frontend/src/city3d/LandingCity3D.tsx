import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { DEFAULT_CITY_PARAMETERS } from '../store/useCityStore';
import { LANDMARK_BUILDINGS } from './cityLayout';
import {
  AtmosphericHaze,
  CityLighting,
  DowntownBurjKhalifaBillboard,
  ElevatedMonorail,
  GroundAndDistricts,
  InstancedFillerCity,
  InstancedStreetlights,
  InstancedTrees,
  LandmarkLayer,
  MovingVehicles,
  RoadNetwork,
  useCityWindowTexture,
} from './CitySceneElements';
import { CityFallback2D } from './CityFallback2D';
import { WebGLErrorBoundary, isWebGLAvailable } from './webglSupport';

export interface LandingCity3DProps {
  cityTime?: 'night' | 'day';
  reducedMotion?: boolean;
  lowGraphics?: boolean;
  className?: string;
}

const noop = () => undefined;

const LANDING_LANDMARKS = LANDMARK_BUILDINGS.filter((b) => b.id !== 'dt-metro-exchange');

function LandingCityScene({
  cityTime,
  reducedMotion,
  lowGraphics,
}: {
  cityTime: 'night' | 'day';
  reducedMotion: boolean;
  lowGraphics: boolean;
}) {
  const windowTexture = useCityWindowTexture(cityTime);

  return (
    <>
      <CityLighting cityTime={cityTime} lowGraphics={lowGraphics} />
      <AtmosphericHaze
        cityTime={cityTime}
        avgAqi={48}
        lowGraphics={lowGraphics}
        reducedMotion={reducedMotion}
      />

      <OrbitControls
        target={[-2, 12, 2]}
        enableDamping
        dampingFactor={0.05}
        autoRotate={!reducedMotion}
        autoRotateSpeed={0.45}
        enableZoom={false}
        enablePan={false}
        minPolarAngle={Math.PI / 4}
        maxPolarAngle={Math.PI / 2.4}
      />

      <GroundAndDistricts
        cityTime={cityTime}
        overlayMode="none"
        districtMetrics={[]}
        selectedDistrict={null}
        lowGraphics={lowGraphics}
        reducedMotion={reducedMotion}
        showBadges={false}
      />

      <RoadNetwork
        cityTime={cityTime}
        districtMetrics={[]}
        globalCongestion={0.36}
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
        parameters={DEFAULT_CITY_PARAMETERS}
        congestion={0.36}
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
        landmarks={LANDING_LANDMARKS}
        selectedBuildingId={null}
        cityTime={cityTime}
        lowGraphics={lowGraphics}
        reducedMotion={reducedMotion}
        windowTexture={windowTexture}
        reservoirLevelPct={78}
        avgAqi={48}
        industrialEmissionsFactor={1}
        onSelectBuilding={noop}
      />

      <DowntownBurjKhalifaBillboard cityTime={cityTime} />
    </>
  );
}

export function LandingCity3D({
  cityTime = 'day',
  reducedMotion = false,
  lowGraphics = false,
  className = '',
}: LandingCity3DProps) {
  const [webglSupported] = useState<boolean>(() => isWebGLAvailable());
  const [runtimeWebGLFailed, setRuntimeWebGLFailed] = useState<boolean>(false);

  const fallbackNode = (
    <CityFallback2D
      cityTime={cityTime}
      reducedMotion={reducedMotion}
      overlayMode="none"
      interactive={false}
      showBurjKhalifa
      className={className}
    />
  );

  if (!webglSupported || runtimeWebGLFailed) {
    return fallbackNode;
  }

  return (
    <WebGLErrorBoundary
      fallback={fallbackNode}
      onError={() => setRuntimeWebGLFailed(true)}
    >
      <div className={`relative h-full w-full ${className}`}>
        <Canvas
          dpr={lowGraphics ? [1, 1] : [1, 2]}
          shadows={false}
          camera={{ position: [74, 48, 74], fov: 42, near: 0.5, far: 300 }}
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
              },
              { once: true }
            );
          }}
        >
          <LandingCityScene
            cityTime={cityTime}
            reducedMotion={reducedMotion}
            lowGraphics={lowGraphics}
          />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
