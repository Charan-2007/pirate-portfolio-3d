import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STOPS } from '../../data/world';
import { useWorldStore, worldMotion } from '../../lib/worldStore';

const GULL_COUNT = 6;
const DUMMY = new THREE.Object3D();

function buildGullGeometry() {
  const shape = new THREE.BufferGeometry();
  // Stylized crisp V-wing gull silhouette (2 triangles per wing)
  const verts = new Float32Array([
    0, 0, 0.28,
    -1.0, 0.22, -0.18,
    0, 0, -0.22,

    0, 0, 0.28,
    0, 0, -0.22,
    1.0, 0.22, -0.18,
  ]);
  shape.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  shape.computeVertexNormals();
  return shape;
}

export default function Gulls() {
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const ref = useRef(null);

  const geo = useMemo(() => buildGullGeometry(), []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        side: THREE.DoubleSide,
      }),
    []
  );

  const seeds = useMemo(
    () =>
      Array.from({ length: GULL_COUNT }, (_, i) => ({
        phase: (i / GULL_COUNT) * Math.PI * 2,
        radius: 18 + (i % 3) * 9,
        height: 15 + (i % 2) * 5,
        speed: 0.18 + (i % 3) * 0.04,
        flapSpeed: 3.2 + (i % 3) * 0.6,
        stopIdx: i % STOPS.length,
      })),
    []
  );

  useFrame((state) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = worldMotion.reducedMotion ? 0 : state.clock.getElapsedTime();
    const bx = worldMotion.boat.x;
    const bz = worldMotion.boat.z;

    for (let i = 0; i < GULL_COUNT; i += 1) {
      const s = seeds[i];
      const angle = s.phase + t * s.speed;
      const x = bx + Math.cos(angle) * s.radius;
      const z = bz - 18 + Math.sin(angle) * (s.radius * 0.72);
      const y = s.height + Math.sin(t * s.flapSpeed + s.phase) * 0.6;
      const yaw = -angle;
      const bank = Math.sin(t * s.flapSpeed + s.phase) * 0.14;
      DUMMY.position.set(x, y, z);
      DUMMY.rotation.set(0, yaw, bank);
      DUMMY.scale.setScalar(1.1);
      DUMMY.updateMatrix();
      mesh.setMatrixAt(i, DUMMY.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (effectiveQuality !== 'high') return null;

  return (
    <instancedMesh
      ref={ref}
      args={[geo, mat, GULL_COUNT]}
      frustumCulled={false}
      name="high-gulls"
    />
  );
}
