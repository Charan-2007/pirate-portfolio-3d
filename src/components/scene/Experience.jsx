import { Suspense, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { getTierConfig, useWorldStore } from '../../lib/worldStore';
import BoatRig from './BoatRig';
import CameraRig from './CameraRig';
import Clouds from './Clouds';
import Islands from './Islands';
import Lighting from './Lighting';
import { ModelCacheProvider } from './ModelCache';
import SkyDome from './SkyDome';
import WaterPlane from './WaterPlane';

export default function Experience() {
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const setWebglFallback = useWorldStore((s) => s.setWebglFallback);
  const [canvasEl, setCanvasEl] = useState(null);

  const tierCfg = getTierConfig(effectiveQuality);
  const isPortrait =
    typeof window !== 'undefined' && window.innerHeight > window.innerWidth;

  useEffect(() => {
    if (!canvasEl) return undefined;
    const handleLost = (e) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    canvasEl.addEventListener('webglcontextlost', handleLost, false);
    return () => {
      canvasEl.removeEventListener('webglcontextlost', handleLost, false);
    };
  }, [canvasEl, setWebglFallback]);

  return (
    <Canvas
      dpr={tierCfg.dpr}
      shadows={tierCfg.shadows}
      camera={{
        fov: isPortrait ? 55 : 45,
        near: 0.5,
        far: 900,
        position: [-30, 15, 22],
      }}
      gl={{
        antialias: tierCfg.antialias,
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        setCanvasEl(gl.domElement);
      }}
      className="h-full w-full"
    >
      <color attach="background" args={['#FFD9A8']} />
      <fog attach="fog" args={['#FFD9A8', 140, 620]} />
      <Lighting />
      <SkyDome />
      <WaterPlane />
      <Clouds />
      <Suspense fallback={null}>
        <ModelCacheProvider>
          <Islands />
          <BoatRig />
          <CameraRig />
        </ModelCacheProvider>
      </Suspense>
    </Canvas>
  );
}
