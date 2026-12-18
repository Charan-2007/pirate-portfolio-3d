import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ISLAND_DEFS, SCENIC_DEFS } from '../../data/world';
import { worldMotion } from '../../lib/worldStore';

const TMP = new THREE.Vector3();

export default function PlaceholderWorld() {
  const { camera, size } = useThree();

  useFrame(() => {
    worldMotion.islands = ISLAND_DEFS.map((isl) => {
      TMP.set(isl.center[0], 1, isl.center[2]).project(camera);
      return {
        id: isl.id,
        screen: {
          x: ((TMP.x + 1) * 0.5) * size.width,
          y: ((-TMP.y + 1) * 0.5) * size.height,
        },
      };
    });
  });

  return (
    <group name="placeholder-world">
      <hemisphereLight args={['#BFD9FF', '#2B6CB0', 0.9]} />
      <directionalLight
        position={[40, 60, 40]}
        intensity={1.8}
        color="#FFE2B0"
        castShadow
      />

      {/* Flat sea + grid reference */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[275, -0.05, 0]}
        receiveShadow
      >
        <planeGeometry args={[1600, 1600]} />
        <meshStandardMaterial color="#0E4C7A" roughness={0.85} />
      </mesh>
      <gridHelper args={[1600, 160, '#3FC7C0', '#1B4965']} position={[275, 0, 0]} />

      {/* Placeholder Box Islands */}
      {ISLAND_DEFS.map((isl) => {
        const dx = isl.dockStop[0] - isl.center[0];
        const dz = isl.dockStop[2] - isl.center[2];
        const len = Math.hypot(dx, dz) || 1;
        const pierDist = isl.radius + 4;
        const pierX = isl.center[0] + (dx / len) * pierDist;
        const pierZ = isl.center[2] + (dz / len) * pierDist;

        return (
          <group key={isl.id}>
            <mesh
              position={[isl.center[0], 0.9, isl.center[2]]}
              receiveShadow
              castShadow
            >
              <cylinderGeometry args={[isl.radius, isl.radius * 1.06, 1.8, 12]} />
              <meshStandardMaterial color="#E9D9A6" roughness={0.95} />
            </mesh>
            <mesh
              position={[isl.center[0], 2.2, isl.center[2]]}
              receiveShadow
              castShadow
            >
              <cylinderGeometry args={[isl.radius * 0.72, isl.radius * 0.8, 1.4, 10]} />
              <meshStandardMaterial color="#6DBB6A" roughness={0.9} />
            </mesh>
            <mesh
              position={[isl.center[0], 4.4, isl.center[2]]}
              castShadow
            >
              <boxGeometry args={[4, 3.2, 4]} />
              <meshStandardMaterial color="#C86D44" roughness={0.85} />
            </mesh>
            <mesh position={[pierX, 0.45, pierZ]} castShadow>
              <boxGeometry args={[2.2, 0.4, 6]} />
              <meshStandardMaterial color="#8B5A2B" roughness={0.9} />
            </mesh>
          </group>
        );
      })}

      {/* Scenic distant placeholders */}
      {SCENIC_DEFS.map((sc) => (
        <mesh
          key={sc.id}
          position={[
            sc.center[0],
            sc.kind === 'lighthouse-island' ? 3 : 1.1,
            sc.center[2],
          ]}
          castShadow
        >
          <boxGeometry
            args={
              sc.kind === 'rock'
                ? [3.5, 2.2, 3.5]
                : sc.kind === 'lighthouse-island'
                  ? [sc.radius * 1.6, 6, sc.radius * 1.6]
                  : [sc.radius * 1.6, 2.2, sc.radius * 1.6]
            }
          />
          <meshStandardMaterial
            color={sc.kind === 'rock' ? '#8A93A0' : '#74C46B'}
            roughness={0.9}
          />
        </mesh>
      ))}
    </group>
  );
}
