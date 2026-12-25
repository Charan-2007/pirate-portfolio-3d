import { Suspense, useEffect, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { getTierConfig, useWorldStore, worldMotion } from '../../lib/worldStore';
import BoatRig from './BoatRig';
import CameraRig from './CameraRig';
import ChapterLetters from './ChapterLetters';
import FloatPhysics from './FloatPhysics';
import Gulls from './Gulls';
import Islands from './Islands';
import Lighting from './Lighting';
import { ModelCacheProvider } from './ModelCache';
import ProjectsCarousel from './ProjectsCarousel';
import PhysicsErrorBoundary from './PhysicsErrorBoundary';
import SkyDome from './SkyDome';
import WaterPlane from './WaterPlane';

function MainWorldRenderer() {
  const { gl, scene, camera } = useThree();

  useFrame(() => {
    gl.info.autoReset = false;
    gl.info.reset();
    gl.autoClear = true;
    gl.render(scene, camera);
  }, 1);

  useFrame(() => {
    worldMotion.drawCalls = gl.info.render.calls;
    worldMotion.triangles = gl.info.render.triangles;
    gl.info.autoReset = true;
  }, 4);

  return null;
}

export default function Experience() {
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const setWebglFallback = useWorldStore((s) => s.setWebglFallback);
  const physicsRetryKey = useWorldStore((s) => s.physicsRetryKey);
  const [canvasEl, setCanvasEl] = useState(null);

  const tierCfg = getTierConfig(effectiveQuality);
  const isPortrait =
    typeof window !== 'undefined' && window.innerHeight > window.innerWidth;

  useEffect(() => {
    if (!canvasEl) return undefined;
    let restoreTimer = null;

    const clearTimer = () => {
      if (restoreTimer !== null) {
        clearTimeout(restoreTimer);
        restoreTimer = null;
      }
    };

    const handleLost = (e) => {
      e.preventDefault();
      clearTimer();
      restoreTimer = setTimeout(() => {
        restoreTimer = null;
        setWebglFallback(true);
      }, 3000);
    };

    const handleRestored = () => {
      clearTimer();
      setWebglFallback(false);
    };

    canvasEl.addEventListener('webglcontextlost', handleLost, false);
    canvasEl.addEventListener('webglcontextrestored', handleRestored, false);
    return () => {
      clearTimer();
      canvasEl.removeEventListener('webglcontextlost', handleLost, false);
      canvasEl.removeEventListener('webglcontextrestored', handleRestored, false);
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
      <color attach="background" args={['#CDEBFA']} />
      <fog attach="fog" args={['#CDEBFA', 180, 680]} />
      <Lighting />
      <SkyDome />
      <WaterPlane />
      <Gulls />
      <Suspense fallback={null}>
        <ModelCacheProvider>
          <Islands />
          <ProjectsCarousel />
          <CameraRig />
          <BoatRig />
          <MainWorldRenderer />
          <ChapterLetters />
          <PhysicsErrorBoundary key={physicsRetryKey}>
            <FloatPhysics />
          </PhysicsErrorBoundary>
        </ModelCacheProvider>
      </Suspense>
    </Canvas>
  );
}
