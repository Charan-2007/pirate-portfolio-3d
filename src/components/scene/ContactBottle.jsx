import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import ASSETS from '../../data/assets.json';
import { MODEL_SPECS, getNormalizedScale } from '../../data/models';
import { getTune } from '../../data/tuneConfig';
import { createInkMaterial, getOutlineMaterial } from '../../lib/inkMaterial';
import { createPlaceholderEmblem } from '../../lib/placeholderEmblems';
import { useWorldStore, worldMotion } from '../../lib/worldStore';

const MATERIAL_COLORS = {
  glass: '#BFE8F5',
  cork: '#5C361C',
  rope: '#805C33',
  parchment: '#D9BC8F',
  band: '#AD3D33',
};

function LoadedBottle({ url, halftone, outlines }) {
  const gltf = useLoader(GLTFLoader, url);
  const spec = MODEL_SPECS['contact-bottle'];

  const built = useMemo(() => {
    const clone = gltf.scene.clone(true);
    const scale = spec ? getNormalizedScale(spec) : 3.9;
    clone.scale.setScalar(scale);
    clone.updateMatrixWorld(true);

    const outlineMat = outlines ? getOutlineMaterial(0.035) : null;
    const outlineTargets = [];
    let glassFound = null;

    clone.traverse((obj) => {
      if (!obj.isMesh) return;
      const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const mName = String(srcMat?.name || obj.name || '').toLowerCase();

      if (mName.includes('glass')) {
        const gMat = createInkMaterial({
          color: MATERIAL_COLORS.glass,
          halftone: false,
          transparent: true,
          opacity: outlines ? 0.35 : 0.45,
          side: THREE.DoubleSide,
        });
        gMat.depthWrite = false;
        obj.material = gMat;
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.renderOrder = 5;
        glassFound = obj;
      } else {
        let color = MATERIAL_COLORS.cork;
        if (mName.includes('rope')) color = MATERIAL_COLORS.rope;
        else if (mName.includes('parchment') || mName.includes('scroll')) color = MATERIAL_COLORS.parchment;
        else if (mName.includes('band')) color = MATERIAL_COLORS.band;

        obj.material = createInkMaterial({ color, halftone });
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.renderOrder = 2;
        if (outlineMat && obj.geometry) {
          outlineTargets.push(obj);
        }
      }
    });

    if (outlineMat) {
      for (const t of outlineTargets) {
        const o = new THREE.Mesh(t.geometry, outlineMat);
        o.renderOrder = 1;
        t.add(o);
      }
    }

    // Thin white cartoon highlight stripe on the front-left shoulder/body curve of the glass
    if (glassFound) {
      const stripeGeo = new THREE.PlaneGeometry(0.11, 1.05);
      const stripeMat = new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.position.set(-0.34, 0.85, 0.58);
      stripe.rotation.set(0, -0.45, 0.04);
      stripe.renderOrder = 6;
      clone.add(stripe);
    }

    return clone;
  }, [gltf, spec, halftone, outlines]);

  useEffect(() => () => {
    built.traverse((obj) => {
      if (obj.isMesh && obj.material && !Array.isArray(obj.material)) {
        if (obj.material.transparent) obj.material.dispose();
      }
    });
  }, [built]);

  return <primitive object={built} />;
}

export default function ContactBottle({ baseY = 3.2 }) {
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const isHighOrMed = effectiveQuality !== 'low';
  const groupRef = useRef(null);
  const glbUrl = ASSETS.emblems?.['contact-bottle'] || null;

  const fallbackObj = useMemo(
    () =>
      glbUrl
        ? null
        : createPlaceholderEmblem('contact-bottle', {
            halftone: isHighOrMed,
            outlines: isHighOrMed,
          }),
    [glbUrl, isHighOrMed]
  );

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;
    const embScale = getTune().emblem?.scale ?? 1.0;
    const bob = worldMotion.reducedMotion ? 0 : Math.sin(state.clock.getElapsedTime() * 1.6) * 0.05;
    // Partly sunk into the sand (-0.65), tilted ~8 deg, gentle 0.05u bob
    g.position.set(0, baseY - 0.65 + bob, -0.4);
    g.rotation.set(0.04, 0.25, THREE.MathUtils.degToRad(8));
    g.scale.setScalar(embScale);
  });

  return (
    <group ref={groupRef} name="contact-bottle-root">
      {glbUrl ? (
        <LoadedBottle url={glbUrl} halftone={isHighOrMed} outlines={isHighOrMed} />
      ) : (
        fallbackObj && <primitive object={fallbackObj} />
      )}
    </group>
  );
}
