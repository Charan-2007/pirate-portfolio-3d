import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { worldMotion } from '../../lib/worldStore';

const TEMP_VEC = new THREE.Vector3();

export default function BoatRig() {
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const { camera, size } = useThree();

  useFrame((state) => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer) return;

    outer.position.set(
      worldMotion.boat.x,
      worldMotion.boat.y,
      worldMotion.boat.z
    );
    outer.rotation.set(0, worldMotion.boat.yaw, 0);

    if (inner) {
      if (worldMotion.reducedMotion || worldMotion.transitioning) {
        inner.position.y = 0;
        inner.rotation.z = 0;
      } else {
        const t = state.clock.getElapsedTime();
        inner.position.y = Math.sin(t * ((Math.PI * 2) / 3)) * 0.12;
        inner.rotation.z =
          Math.cos(t * ((Math.PI * 2) / 3.4)) * THREE.MathUtils.degToRad(2);
      }
    }

    TEMP_VEC.set(worldMotion.boat.x, worldMotion.boat.y, worldMotion.boat.z);
    TEMP_VEC.project(camera);
    worldMotion.boat.screen.x = ((TEMP_VEC.x + 1) * 0.5) * size.width;
    worldMotion.boat.screen.y = ((-TEMP_VEC.y + 1) * 0.5) * size.height;
  });

  return (
    <group ref={outerRef} name="boat-root">
      <group ref={innerRef} name="boat-bob">
        {/* Hull */}
        <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.4, 0.7, 2.8]} />
          <meshStandardMaterial color="#C86D44" roughness={0.85} />
        </mesh>
        {/* Bow pointed +Z so heading orientation is unambiguous */}
        <mesh
          position={[0, 0.38, 1.7]}
          rotation={[Math.PI * 0.5, 0, 0]}
          castShadow
        >
          <coneGeometry args={[0.7, 0.9, 4]} />
          <meshStandardMaterial color="#E8D9B0" roughness={0.85} />
        </mesh>
        {/* Cabin */}
        <mesh position={[0, 0.92, -0.3]} castShadow receiveShadow>
          <boxGeometry args={[0.92, 0.55, 1.05]} />
          <meshStandardMaterial color="#EDEDED" roughness={0.8} />
        </mesh>
        {/* Mast & Accent Flag */}
        <mesh position={[0, 1.75, 0.25]} castShadow>
          <cylinderGeometry args={[0.06, 0.08, 2.1, 8]} />
          <meshStandardMaterial color="#6D4C3D" roughness={0.9} />
        </mesh>
        <mesh position={[0, 2.45, -0.15]}>
          <boxGeometry args={[0.08, 0.45, 0.75]} />
          <meshStandardMaterial color="#7C5CFF" roughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}
