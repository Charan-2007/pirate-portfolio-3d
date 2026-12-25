import { useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import ASSETS from '../../data/assets.json';
import { getTune } from '../../data/tuneConfig';
import { createInkMaterial, getOutlineMaterial } from '../../lib/inkMaterial';
import { useWorldStore } from '../../lib/worldStore';

// Fixed, static sculptural 3D extruded curved word grounded directly on the island's front rim
// (modeled in Blender after the 12 DIGITAL / FREELANCE reference pedestals).
export default function IslandWord({
  word,
  radius = 20,
  baseY = 1.6,
  facingYaw = 0,
  scaleMult = 1,
}) {
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const isHighOrMed = effectiveQuality !== 'low';
  const key = `letters-${String(word || '').toLowerCase()}`;
  const url = ASSETS.emblems?.[key] || null;
  if (!url) return null;

  return (
    <LoadedIslandWord
      url={url}
      word={word}
      radius={radius}
      baseY={baseY}
      facingYaw={facingYaw}
      scaleMult={scaleMult}
      halftone={isHighOrMed}
      outlines={isHighOrMed}
    />
  );
}

function LoadedIslandWord({ url, word, radius, baseY, facingYaw, scaleMult, halftone, outlines }) {
  const gltf = useLoader(GLTFLoader, url);

  const built = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const faceMat = createInkMaterial({ color: '#FFFFFF', halftone: false });
    const sideMat = createInkMaterial({ color: '#1B242E', halftone });
    const outlineMat = outlines ? getOutlineMaterial(0.025) : null;
    const outlineTargets = [];

    clone.traverse((obj) => {
      if (!obj.isMesh) return;
      const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const mName = String(srcMat?.name || '').toLowerCase();
      const isFace = mName.includes('face');
      obj.material = isFace ? faceMat : sideMat;
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (outlineMat && obj.geometry && !isFace) {
        outlineTargets.push(obj);
      }
    });

    if (outlineMat) {
      for (const t of outlineTargets) {
        t.add(new THREE.Mesh(t.geometry, outlineMat));
      }
    }

    return clone;
  }, [gltf, halftone, outlines]);

  const lScale = (getTune().letters?.scale ?? 1.0) * scaleMult;
  // Sit on the front arc facing the stop's settled camera azimuth (static, never moves!)
  const dist = radius * 0.64;
  const px = Math.sin(facingYaw) * dist;
  const pz = Math.cos(facingYaw) * dist;

  return (
    <group
      name={`island-word-${String(word || '').toLowerCase()}`}
      position={[px, baseY, pz]}
      rotation={[0, facingYaw, 0]}
      scale={[lScale, lScale, lScale]}
    >
      <primitive object={built} />
    </group>
  );
}
