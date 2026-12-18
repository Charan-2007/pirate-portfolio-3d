import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../lib/seeded';
import { getTierConfig, useWorldStore, worldMotion } from '../../lib/worldStore';

const DUMMY = new THREE.Object3D();

function buildCloudGeometry() {
  const puffs = [
    { pos: [0, 0.4, 0], scale: [3.2, 2.0, 2.4] },
    { pos: [-2.6, -0.2, 0.3], scale: [2.2, 1.5, 1.9] },
    { pos: [2.7, -0.1, -0.2], scale: [2.4, 1.6, 2.0] },
    { pos: [0.8, 1.0, 0.4], scale: [2.0, 1.4, 1.7] },
  ];

  const geos = puffs.map((p) => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    nonIdx.scale(p.scale[0], p.scale[1], p.scale[2]);
    nonIdx.translate(p.pos[0], p.pos[1], p.pos[2]);
    nonIdx.computeVertexNormals();
    if (nonIdx.getAttribute('uv')) nonIdx.deleteAttribute('uv');
    return nonIdx;
  });

  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

export default function Clouds() {
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const count = getTierConfig(effectiveQuality).clouds;
  const meshRef = useRef(null);

  const { geometry, material, cloudData } = useMemo(() => {
    const geo = buildCloudGeometry();
    const mat = new THREE.MeshStandardMaterial({
      color: '#FFF6EC',
      roughness: 0.95,
      metalness: 0.0,
      flatShading: true,
      fog: true,
    });
    const rand = mulberry32(707);
    const items = Array.from({ length: 12 }, (_, i) => ({
      x: -40 + i * 56 + (rand() - 0.5) * 28,
      y: 44 + rand() * 20,
      z: -195 + rand() * 115,
      sx: 1.5 + rand() * 1.4,
      sy: 0.85 + rand() * 0.45,
      sz: 1.2 + rand() * 0.9,
      rotY: (rand() - 0.5) * 0.5,
      speed: 0.55 + rand() * 0.65,
    }));
    return { geometry: geo, material: mat, cloudData: items };
  }, []);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh || count === 0) return;

    const dt = worldMotion.reducedMotion ? 0 : Math.min(delta, 0.05);
    for (let i = 0; i < count; i += 1) {
      const c = cloudData[i];
      if (dt > 0) {
        c.x += c.speed * dt;
        if (c.x > 670) c.x = -90;
      }
      DUMMY.position.set(c.x, c.y, c.z);
      DUMMY.rotation.set(0, c.rotY, 0);
      DUMMY.scale.set(c.sx, c.sy, c.sz);
      DUMMY.updateMatrix();
      mesh.setMatrixAt(i, DUMMY.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (count <= 0) return null;

  return (
    <instancedMesh
      key={`clouds-${count}`}
      ref={meshRef}
      args={[geometry, material, count]}
      frustumCulled={false}
      name="world-clouds"
    />
  );
}
