import { useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { getTierConfig, useWorldStore } from '../../lib/worldStore';
import BoatRig from './BoatRig';
import CameraRig from './CameraRig';
import PlaceholderWorld from './PlaceholderWorld';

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
      <color attach="background" args={['#94B6DF']} />
      <fog attach="fog" args={['#94B6DF', 140, 620]} />
      <PlaceholderWorld />
      <BoatRig />
      <CameraRig />
    </Canvas>
  );
}
