import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTierConfig, useWorldStore, worldMotion } from '../../lib/worldStore';

export default function Lighting() {
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const tierCfg = getTierConfig(effectiveQuality);
  const dirRef = useRef(null);
  const targetObj = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    targetObj.position.set(0, 0, -6);
    targetObj.updateMatrixWorld();
  }, [targetObj]);

  useFrame(() => {
    const dir = dirRef.current;
    if (!dir) return;

    const bx = worldMotion.boat.x;
    const bz = worldMotion.boat.z;
    const elevDeg = worldMotion.sunElev ?? 40;
    const elevRad = THREE.MathUtils.degToRad(elevDeg);
    const dist = 110;

    // Follow boat with a warm three-quarter front-right sun key so towers/cabins catch light
    dir.position.set(
      bx + Math.cos(elevRad) * 0.72 * dist,
      Math.max(30, Math.sin(elevRad) * dist),
      bz + Math.cos(elevRad) * 0.56 * dist
    );
    targetObj.position.set(bx, 0, bz - 10);
    targetObj.updateMatrixWorld();
    dir.target = targetObj;
  });

  return (
    <>
      <primitive object={targetObj} />
      <hemisphereLight args={['#E6F6FF', '#4AA0D6', 1.2]} />
      <directionalLight
        key={effectiveQuality}
        ref={dirRef}
        color="#FFFFFF"
        intensity={2.05}
        position={[55, 70, -65]}
        castShadow={tierCfg.shadows}
        shadow-mapSize={[tierCfg.shadowSize, tierCfg.shadowSize]}
        shadow-camera-near={10}
        shadow-camera-far={240}
        shadow-camera-left={-58}
        shadow-camera-right={58}
        shadow-camera-top={58}
        shadow-camera-bottom={-58}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
      />
    </>
  );
}
