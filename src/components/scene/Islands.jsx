import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ISLAND_DEFS, SCENIC_DEFS } from '../../data/world';
import { getTune, subscribeTune } from '../../data/tuneConfig';
import {
  createFoamCollarGeometry,
  createIslandAsset,
  createRockGeometry,
} from '../../lib/makeIsland';
import { mulberry32 } from '../../lib/seeded';
import { createInkMaterial, getOutlineMaterial } from '../../lib/inkMaterial';
import { createBlockWord, createPlaceholderEmblem } from '../../lib/placeholderEmblems';
import { getTierConfig, useWorldStore, worldMotion } from '../../lib/worldStore';
import { getOrFallbackParts, useModelCache } from './ModelCache';

const TMP_PROJ = new THREE.Vector3();
const TMP_BOX = new THREE.Box3();
const TMP_CORNER = new THREE.Vector3();
const DUMMY = new THREE.Object3D();

const TIER_RANK = { low: 0, medium: 1, high: 2 };
const OUTLINED_PROPS = new Set(['structure-roof', 'structure', 'tower-complete-large']);

function InstancedPropGroup({ parts, items, castShadow = true, receiveShadow = true, outlineMat = null }) {
  const refs = useRef([]);
  const outRefs = useRef([]);

  useLayoutEffect(() => {
    const applyMatrices = (mesh) => {
      if (!mesh) return;
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        DUMMY.position.set(it.pos[0], it.pos[1], it.pos[2]);
        DUMMY.rotation.set(it.rot[0], it.rot[1], it.rot[2]);
        DUMMY.scale.setScalar(it.scale);
        DUMMY.updateMatrix();
        mesh.setMatrixAt(i, DUMMY.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    refs.current.forEach(applyMatrices);
    outRefs.current.forEach(applyMatrices);
  }, [items]);

  if (!items || items.length === 0) return null;

  return parts.map((part, pIdx) => (
    <group key={`${pIdx}-${items.length}`}>
      <instancedMesh
        ref={(el) => {
          refs.current[pIdx] = el;
        }}
        args={[part.geometry, part.material, items.length]}
        castShadow={castShadow}
        receiveShadow={receiveShadow}
        frustumCulled={false}
      />
      {outlineMat && (
        <instancedMesh
          ref={(el) => {
            outRefs.current[pIdx] = el;
          }}
          args={[part.geometry, outlineMat, items.length]}
          frustumCulled={false}
        />
      )}
    </group>
  ));
}

export default function Islands() {
  const { camera, size } = useThree();
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const tierCfg = getTierConfig(effectiveQuality);
  const currentRank = TIER_RANK[effectiveQuality] ?? 1;
  const { partsMap } = useModelCache();
  const foamRefs = useRef([]);
  const emblemRefs = useRef({});
  const wordRefs = useRef({});
  const islandGroupRefs = useRef({});
  const [tuneTick, setTuneTick] = useState(0);
  useEffect(() => subscribeTune(() => setTuneTick((v) => v + 1)), []);

  const useHalftone = effectiveQuality !== 'low';
  const outlineMat = useMemo(() => (useHalftone ? getOutlineMaterial(0.035) : null), [useHalftone]);

  const { emblemObjects, wordObjects } = useMemo(() => {
    const emblems = {};
    const words = {};
    ISLAND_DEFS.forEach((isl) => {
      if (isl.emblem) {
        emblems[isl.id] = createPlaceholderEmblem(isl.emblem, {
          halftone: useHalftone,
          outlines: useHalftone,
        });
      }
      if (isl.word) {
        words[isl.id] = createBlockWord(isl.word, {
          color: '#FFFFFF',
          halftone: useHalftone,
          outlines: useHalftone,
        });
      }
    });
    return { emblemObjects: emblems, wordObjects: words };
  }, [useHalftone]);

  const { terrainEntries, stackRockGeo, stackRockMatrices, allPropsByModel, lighthouseBeaconPos } =
    useMemo(() => {
      const terrains = [];
      const props = [];
      let beacon = null;

      // 1. All 6 chapter islands (Hi, About, Tech, Projects, Certificates, Contact)
      ISLAND_DEFS.forEach((isl) => {
        const asset = createIslandAsset({
          radius: isl.radius,
          seed: isl.seed,
          kind: isl.id === 'projects' ? 'lighthouse-island' : 'hero',
        });
        const foamGeo = createFoamCollarGeometry({
          radius: isl.radius,
          seed: isl.seed,
        });
        const topY = asset.terrainHeight(0, 0);
        terrains.push({
          id: isl.id,
          chapterIndex: isl.chapterIndex,
          center: isl.center,
          radius: isl.radius,
          topY,
          wordOffset: isl.wordOffset || [0, 1.3, isl.radius * 0.65],
          wordScale: isl.wordScale ?? 1,
          hasEmblem: Boolean(isl.emblem),
          geometry: asset.geometry,
          foamGeo,
        });

        const cx = isl.center[0];
        const cz = isl.center[2];
        const rand = mulberry32(isl.seed + 99);

        // Helper to push prop at exact local terrain elevation
        const addProp = (modelKey, lx, lz, scale = 1, rotY = 0, minTier = 'low', sinkY = 0) => {
          const ly = asset.terrainHeight(lx, lz);
          props.push({
            modelKey,
            minTier,
            pos: [cx + lx, ly - sinkY, cz + lz],
            rot: [0, rotY, 0],
            scale,
          });
        };

        // Pier connecting shore to boat docking side
        const dx = isl.dockStop[0] - cx;
        const dz = isl.dockStop[2] - cz;
        const dockTheta = Math.atan2(dz, dx);
        const shoreR = asset.getShoreRadius(dockTheta);
        const dockYaw = Math.atan2(dx, dz);
        const pierAnchorR = shoreR + 1.1;
        if (isl.id === 'hi' || isl.id === 'about') {
          props.push({
            modelKey: 'structure-platform-dock',
            minTier: 'low',
            pos: [
              cx + Math.cos(dockTheta) * pierAnchorR,
              0.05,
              cz + Math.sin(dockTheta) * pierAnchorR,
            ],
            rot: [0, dockYaw, 0],
            scale: 1.0,
          });
          props.push({
            modelKey: 'structure-platform-dock-small',
            minTier: 'medium',
            pos: [
              cx + Math.cos(dockTheta) * (pierAnchorR + 3.2),
              0.05,
              cz + Math.sin(dockTheta) * (pierAnchorR + 3.2),
            ],
            rot: [0, dockYaw, 0],
            scale: 0.9,
          });
        }

        // Core landmarks per island (keep front camera sightline & emblem clear)
        if (isl.id === 'hi') {
          addProp('structure-roof', -2.5, -2.0, 1.05, 0.42, 'low', 0.08);
          addProp('campfire_stones', 4.4, 2.2, 1.1, 0.3, 'medium', 0.04);
          addProp('chest', 2.4, 3.6, 0.9, -0.5, 'high', 0.03);
          addProp('flag-high-pennant', -6.8, -5.8, 1.0, 0.7, 'low', 0.06);
          addProp('barrel', 1.2, 6.2, 0.85, 0.5, 'medium', 0.03);
          addProp('crate', -0.4, 7.2, 0.85, 0.25, 'high', 0.03);
        } else if (isl.id === 'about') {
          addProp('structure', -4.8, -4.6, 0.95, 0.35, 'low', 0.08);
          addProp('tent_detailedClosed', 6.4, -3.2, 0.95, -0.8, 'medium', 0.06);
          addProp('barrel', -5.4, 5.2, 0.9, 1.1, 'low', 0.03);
          addProp('chest', 5.2, 5.0, 0.9, 0.8, 'high', 0.03);
        } else if (isl.id === 'projects') {
          addProp('tower-complete-large', 0, 0, 1.25, 0.35, 'low', 0.12);
          beacon = [cx - 0.25, topY + 5.1, cz + 0.45];
        } else {
          // Tech, Certificates, Contact: keep center flat for emblem, ring trees around outer rim
          addProp('flag-high-pennant', -7.8, -6.8, 0.9, 0.6, 'medium', 0.06);
          addProp('barrel', 7.4, -5.2, 0.85, 0.8, 'high', 0.03);
        }

        // Palms & Oaks ring keeping pier cone & emblem front sightline open
        const palmModels = ['palm-bend', 'palm-detailed-bend', 'palm-detailed-straight'];
        const treeCount = isl.id === 'projects' ? 6 : 10;
        for (let t = 0; t < treeCount; t += 1) {
          const theta = (t / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.28;
          const angDiff = Math.abs(Math.atan2(Math.sin(theta - dockTheta), Math.cos(theta - dockTheta)));
          if (angDiff < 0.62) continue;

          const rFrac = isl.id === 'hi' || isl.id === 'about' ? 0.48 + rand() * 0.26 : 0.66 + rand() * 0.16;
          const dist = asset.getShoreRadius(theta) * rFrac;
          const lx = Math.cos(theta) * dist;
          const lz = Math.sin(theta) * dist;
          const tier = t % 3 === 0 ? 'low' : t % 3 === 1 ? 'medium' : 'high';
          const modelKey =
            t % 4 === 0 ? 'tree_oak' : palmModels[(t + Math.floor(rand() * 3)) % palmModels.length];
          addProp(modelKey, lx, lz, 0.88 + rand() * 0.32, rand() * Math.PI * 2, tier, 0.08);
        }

        // Grass tufts & coastal shore boulders
        const rockModels = ['rocks-a', 'rocks-b', 'rocks-c', 'rocks-sand-a'];
        const rockCount = isl.id === 'projects' ? 5 : 8;
        for (let r = 0; r < rockCount; r += 1) {
          const theta = (r / rockCount) * Math.PI * 2 + 0.35 + (rand() - 0.5) * 0.25;
          const angDiff = Math.abs(Math.atan2(Math.sin(theta - dockTheta), Math.cos(theta - dockTheta)));
          if (angDiff < 0.52) continue;

          const isSand = r % 2 === 0;
          const dist = asset.getShoreRadius(theta) * (isSand ? 0.84 + rand() * 0.12 : 0.7 + rand() * 0.12);
          const lx = Math.cos(theta) * dist;
          const lz = Math.sin(theta) * dist;
          const tier = r < 2 ? 'low' : r < 5 ? 'medium' : 'high';
          if (r % 3 === 0 && !isSand) {
            addProp('patch-grass-foliage', lx, lz, 0.9 + rand() * 0.35, rand() * Math.PI * 2, tier, 0.05);
          } else {
            addProp(
              rockModels[r % rockModels.length],
              lx,
              lz,
              0.85 + rand() * 0.5,
              rand() * Math.PI * 2,
              tier,
              0.12
            );
          }
        }
      });

      // 2. Scenic islands (Lighthouse + Cert islets) & Stack rock outcrops
      const rockMatrices = [];
      SCENIC_DEFS.forEach((sc) => {
        if (sc.kind === 'rock') {
          rockMatrices.push({
            pos: [sc.center[0], -0.15, sc.center[2]],
            rot: [0, (sc.seed % 7) * 0.9, 0],
            scale: 1 + (sc.seed % 3) * 0.22,
          });
          return;
        }

        const asset = createIslandAsset({
          radius: sc.radius,
          seed: sc.seed,
          kind: sc.kind,
        });
        terrains.push({
          id: sc.id,
          center: sc.center,
          geometry: asset.geometry,
          foamGeo: null,
        });

        const cx = sc.center[0];
        const cz = sc.center[2];
        const rand = mulberry32(sc.seed + 31);

        if (sc.kind === 'lighthouse-island') {
          const topY = asset.terrainHeight(0, 0);
          props.push({
            modelKey: 'tower-complete-large',
            minTier: 'low',
            pos: [cx, topY - 0.12, cz],
            rot: [0, 0.4, 0],
            scale: 1.18,
          });
          props.push({
            modelKey: 'rocks-b',
            minTier: 'medium',
            pos: [cx - 4.5, asset.terrainHeight(-4.5, 3.2) - 0.1, cz + 3.2],
            rot: [0, 1.1, 0],
            scale: 1.15,
          });
          props.push({
            modelKey: 'palm-bend',
            minTier: 'high',
            pos: [cx + 4.2, asset.terrainHeight(4.2, -2.5) - 0.08, cz - 2.5],
            rot: [0, 2.2, 0],
            scale: 0.95,
          });
          beacon = [cx - 0.25, topY + 4.85, cz + 0.45];
        } else {
          // Certs islets
          const topY = asset.terrainHeight(0, 0);
          if (sc.id === 'certs-arch-1') {
            props.push({
              modelKey: 'tower-complete-small',
              minTier: 'low',
              pos: [cx, topY - 0.1, cz],
              rot: [0, 0.3, 0],
              scale: 1.15,
            });
          } else {
            props.push({
              modelKey: 'palm-detailed-bend',
              minTier: 'low',
              pos: [cx - 1.2, asset.terrainHeight(-1.2, -0.8) - 0.08, cz - 0.8],
              rot: [0, rand() * Math.PI * 2, 0],
              scale: 1.0,
            });
            props.push({
              modelKey: 'tent_detailedClosed',
              minTier: 'high',
              pos: [cx + 1.8, asset.terrainHeight(1.8, 1.5) - 0.06, cz + 1.5],
              rot: [0, 0.9, 0],
              scale: 0.85,
            });
          }
          props.push({
            modelKey: 'rocks-c',
            minTier: 'medium',
            pos: [cx - 3.4, asset.terrainHeight(-3.4, 2.2) - 0.1, cz + 2.2],
            rot: [0, 0.7, 0],
            scale: 1.0,
          });
        }
      });

      const stackGeo = createRockGeometry({ radius: 2.8, seed: 390 });

      const byModel = new Map();
      for (const p of props) {
        if (!byModel.has(p.modelKey)) byModel.set(p.modelKey, []);
        byModel.get(p.modelKey).push(p);
      }

      return {
        terrainEntries: terrains,
        stackRockGeo: stackGeo,
        stackRockMatrices: rockMatrices,
        allPropsByModel: Array.from(byModel.entries()),
        lighthouseBeaconPos: beacon,
      };
    }, []);

  // Filter props cleanly by tier rank (low / medium / high) and cache parts
  const visibleModelBatches = useMemo(() => {
    return allPropsByModel
      .map(([modelKey, items]) => {
        const filtered = items.filter((it) => (TIER_RANK[it.minTier] ?? 0) <= currentRank);
        if (filtered.length === 0) return null;
        return [modelKey, filtered, getOrFallbackParts(partsMap, modelKey)];
      })
      .filter(Boolean);
  }, [allPropsByModel, currentRank, partsMap]);

  const stackRockRef = useRef(null);

  const stackRockMat = useMemo(
    () => createInkMaterial({ vertexColors: true, halftone: useHalftone }),
    [useHalftone]
  );

  const terrainMat = useMemo(
    () => createInkMaterial({ vertexColors: true, halftone: useHalftone }),
    [useHalftone]
  );

  const foamMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    []
  );

  useLayoutEffect(() => {
    const mesh = stackRockRef.current;
    if (!mesh) return;
    stackRockMatrices.forEach((it, idx) => {
      DUMMY.position.set(it.pos[0], it.pos[1], it.pos[2]);
      DUMMY.rotation.set(it.rot[0], it.rot[1], it.rot[2]);
      DUMMY.scale.setScalar(it.scale);
      DUMMY.updateMatrix();
      mesh.setMatrixAt(idx, DUMMY.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [stackRockMatrices]);

  useFrame((state) => {
    void tuneTick;
    const tune = getTune();
    const emblemScale = tune.emblem?.scale ?? 1;
    const lettersScale = tune.letters?.scale ?? 1;
    const t = state.clock.getElapsedTime();

    worldMotion.islands = ISLAND_DEFS.map((isl) => {
      const islScale = tune.island?.[`scale${isl.chapterIndex}`] ?? 1;
      const g = islandGroupRefs.current[isl.id];
      if (g) g.scale.setScalar(islScale);

      const emb = emblemRefs.current[isl.id];
      if (emb) {
        emb.scale.setScalar(emblemScale);
        // Animate Contact paper plane bobbing gently
        if (isl.id === 'contact' && !worldMotion.reducedMotion) {
          const plane = emb.getObjectByName('plane');
          if (plane) {
            plane.position.y = 5.9 + Math.sin(t * 1.8) * 0.55;
            plane.position.x = 1.85 + Math.cos(t * 1.1) * 0.45;
            plane.rotation.z = -0.22 + Math.sin(t * 1.4) * 0.14;
          }
        }
      }

      const wordGrp = wordRefs.current[isl.id];
      let lettersBox = null;
      if (wordGrp) {
        wordGrp.scale.setScalar((isl.wordScale ?? 1) * lettersScale);
        // Face the camera horizontally so letters always read cleanly
        const dx = camera.position.x - (isl.center[0] + (isl.wordOffset?.[0] ?? 0));
        const dz = camera.position.z - (isl.center[2] + (isl.wordOffset?.[2] ?? 0));
        wordGrp.rotation.y = Math.atan2(dx, dz);
        wordGrp.updateWorldMatrix(true, true);
        TMP_BOX.setFromObject(wordGrp);
        if (!TMP_BOX.isEmpty()) {
          let lMinX = Infinity, lMaxX = -Infinity, lMinY = Infinity, lMaxY = -Infinity;
          for (const xs of [TMP_BOX.min.x, TMP_BOX.max.x]) {
            for (const ys of [TMP_BOX.min.y, TMP_BOX.max.y]) {
              for (const zs of [TMP_BOX.min.z, TMP_BOX.max.z]) {
                TMP_CORNER.set(xs, ys, zs).project(camera);
                const sx = (TMP_CORNER.x + 1) * 0.5 * size.width;
                const sy = (-TMP_CORNER.y + 1) * 0.5 * size.height;
                if (sx < lMinX) lMinX = sx;
                if (sx > lMaxX) lMaxX = sx;
                if (sy < lMinY) lMinY = sy;
                if (sy > lMaxY) lMaxY = sy;
              }
            }
          }
          lettersBox = { left: lMinX, right: lMaxX, top: lMinY, bottom: lMaxY };
        }
      }

      TMP_PROJ.set(isl.center[0], 1.2, isl.center[2]).project(camera);
      // Project 8 rim points for accurate island screen box
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const rScaled = isl.radius * islScale;
      for (let a = 0; a < 8; a += 1) {
        const th = (a / 8) * Math.PI * 2;
        TMP_CORNER.set(
          isl.center[0] + Math.cos(th) * rScaled,
          0.2,
          isl.center[2] + Math.sin(th) * rScaled
        ).project(camera);
        const sx = (TMP_CORNER.x + 1) * 0.5 * size.width;
        const sy = (-TMP_CORNER.y + 1) * 0.5 * size.height;
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }

      return {
        id: isl.id,
        chapterIndex: isl.chapterIndex,
        screen: {
          x: (TMP_PROJ.x + 1) * 0.5 * size.width,
          y: (-TMP_PROJ.y + 1) * 0.5 * size.height,
        },
        box: { left: minX, right: maxX, top: minY, bottom: maxY },
        lettersBox,
      };
    });

    if (!worldMotion.reducedMotion && !worldMotion.moving) {
      foamRefs.current.forEach((el, idx) => {
        if (!el) return;
        const pulse = 1.02 + Math.sin(t * 1.45 + idx * 1.6) * 0.02;
        el.scale.set(pulse, 1, pulse);
      });
    }
  });

  return (
    <group name="world-islands">
      {/* Procedural Low-Poly Island Terrains + Emblems + 3D Letters */}
      {terrainEntries.map((t, idx) => (
        <group
          key={t.id}
          ref={(el) => {
            islandGroupRefs.current[t.id] = el;
          }}
          position={[t.center[0], 0, t.center[2]]}
        >
          <mesh
            geometry={t.geometry}
            material={terrainMat}
            castShadow={tierCfg.shadows}
            receiveShadow={tierCfg.shadows}
          />
          {outlineMat && (
            <mesh geometry={t.geometry} material={outlineMat} />
          )}
          {t.foamGeo && (
            <mesh
              ref={(el) => {
                foamRefs.current[idx] = el;
              }}
              geometry={t.foamGeo}
              material={foamMat}
              renderOrder={1}
            />
          )}
          {emblemObjects[t.id] && (
            <group
              ref={(el) => {
                emblemRefs.current[t.id] = el;
              }}
              position={[0, t.id === 'projects' ? 0 : t.topY - 0.1, 0]}
            >
              <primitive object={emblemObjects[t.id]} />
            </group>
          )}
          {wordObjects[t.id] && (
            <group
              ref={(el) => {
                wordRefs.current[t.id] = el;
              }}
              position={t.wordOffset}
            >
              <primitive object={wordObjects[t.id]} />
            </group>
          )}
        </group>
      ))}

      {/* Stack Rock Outcrops (single InstancedMesh draw call) */}
      <instancedMesh
        ref={stackRockRef}
        args={[stackRockGeo, stackRockMat, stackRockMatrices.length]}
        castShadow={tierCfg.shadows}
        receiveShadow={tierCfg.shadows}
        frustumCulled={false}
      />

      {/* Glowing Lighthouse Beacon */}
      {lighthouseBeaconPos && (
        <group position={lighthouseBeaconPos} name="lighthouse-lantern">
          <mesh>
            <sphereGeometry args={[0.42, 10, 8]} />
            <meshBasicMaterial color="#FFF1B8" />
          </mesh>
          <mesh>
            <sphereGeometry args={[1.05, 10, 8]} />
            <meshBasicMaterial color="#FFE08A" transparent opacity={0.3} depthWrite={false} />
          </mesh>
        </group>
      )}

      {/* All Instanced GLB Props Grouped By Model Key */}
      {visibleModelBatches.map(([modelKey, items, parts]) => (
        <InstancedPropGroup
          key={`${modelKey}-${items.length}`}
          parts={parts}
          items={items}
          castShadow={tierCfg.shadows}
          receiveShadow={tierCfg.shadows}
          outlineMat={outlineMat && OUTLINED_PROPS.has(modelKey) ? outlineMat : null}
        />
      ))}
    </group>
  );
}
