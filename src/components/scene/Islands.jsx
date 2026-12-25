import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ISLAND_DEFS, SCENIC_DEFS } from '../../data/world';
import {
  createFoamCollarGeometry,
  createIslandAsset,
  createRockGeometry,
} from '../../lib/makeIsland';
import { mulberry32 } from '../../lib/seeded';
import { createInkMaterial, getOutlineMaterial } from '../../lib/inkMaterial';
import { getTierConfig, useWorldStore, worldMotion } from '../../lib/worldStore';
import { getOrFallbackParts, useModelCache } from './ModelCache';

const TMP_PROJ = new THREE.Vector3();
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

  const { terrainEntries, stackRockGeo, stackRockMatrices, allPropsByModel, lighthouseBeaconPos } =
    useMemo(() => {
      const terrains = [];
      const props = [];
      let beacon = null;

      // 1. Hero & About islands
      ISLAND_DEFS.forEach((isl) => {
        const asset = createIslandAsset({
          radius: isl.radius,
          seed: isl.seed,
          kind: 'hero',
        });
        const foamGeo = createFoamCollarGeometry({
          radius: isl.radius,
          seed: isl.seed,
        });
        terrains.push({
          id: isl.id,
          center: isl.center,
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

        // Core Hero landmarks & supplies (always keep front camera sightline clear)
        if (isl.id === 'hi') {
          addProp('structure-roof', -2.5, -2.0, 1.05, 0.42, 'low', 0.08);
          addProp('campfire_stones', 4.4, 2.2, 1.1, 0.3, 'medium', 0.04);
          addProp('chest', 2.4, 3.6, 0.9, -0.5, 'high', 0.03);
          addProp('flag-high-pennant', -6.8, -5.8, 1.0, 0.7, 'low', 0.06);
          addProp('barrel', 1.2, 6.2, 0.85, 0.5, 'medium', 0.03);
          addProp('crate', -0.4, 7.2, 0.85, 0.25, 'high', 0.03);
        } else {
          addProp('structure', -1.8, -2.6, 1.05, 0.35, 'low', 0.08);
          addProp('tent_detailedClosed', 5.2, -1.2, 1.05, -0.8, 'medium', 0.06);
          addProp('campfire_stones', 2.5, 4.2, 1.05, 0.2, 'medium', 0.04);
          addProp('barrel', -4.2, 5.8, 0.9, 1.1, 'low', 0.03);
          addProp('crate', -5.4, 4.9, 0.85, 0.6, 'high', 0.03);
          addProp('chest', 4.4, 5.0, 0.9, 0.8, 'high', 0.03);
        }

        // Palms & Oaks ring keeping pier cone open (|angle - dockTheta| > 0.42)
        const palmModels = ['palm-bend', 'palm-detailed-bend', 'palm-detailed-straight'];
        const treeCount = 12;
        for (let t = 0; t < treeCount; t += 1) {
          const theta = (t / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.28;
          const angDiff = Math.abs(Math.atan2(Math.sin(theta - dockTheta), Math.cos(theta - dockTheta)));
          if (angDiff < 0.48) continue;

          const rFrac = 0.44 + rand() * 0.28;
          const dist = asset.getShoreRadius(theta) * rFrac;
          const lx = Math.cos(theta) * dist;
          const lz = Math.sin(theta) * dist;
          const tier = t % 3 === 0 ? 'low' : t % 3 === 1 ? 'medium' : 'high';
          const modelKey =
            t % 4 === 0 ? 'tree_oak' : palmModels[(t + Math.floor(rand() * 3)) % palmModels.length];
          addProp(modelKey, lx, lz, 0.88 + rand() * 0.34, rand() * Math.PI * 2, tier, 0.08);
        }

        // Grass tufts & coastal shore boulders
        const rockModels = ['rocks-a', 'rocks-b', 'rocks-c', 'rocks-sand-a'];
        for (let r = 0; r < 10; r += 1) {
          const theta = (r / 10) * Math.PI * 2 + 0.35 + (rand() - 0.5) * 0.25;
          const angDiff = Math.abs(Math.atan2(Math.sin(theta - dockTheta), Math.cos(theta - dockTheta)));
          if (angDiff < 0.42) continue;

          const isSand = r % 2 === 0;
          const dist = asset.getShoreRadius(theta) * (isSand ? 0.84 + rand() * 0.14 : 0.62 + rand() * 0.16);
          const lx = Math.cos(theta) * dist;
          const lz = Math.sin(theta) * dist;
          const tier = r < 3 ? 'low' : r < 7 ? 'medium' : 'high';
          if (r % 3 === 0 && !isSand) {
            addProp('patch-grass-foliage', lx, lz, 0.9 + rand() * 0.35, rand() * Math.PI * 2, tier, 0.05);
          } else {
            addProp(
              rockModels[r % rockModels.length],
              lx,
              lz,
              0.85 + rand() * 0.55,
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
  const useHalftone = effectiveQuality !== 'low';
  const outlineMat = useMemo(() => (useHalftone ? getOutlineMaterial(0.035) : null), [useHalftone]);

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
    worldMotion.islands = ISLAND_DEFS.map((isl) => {
      TMP_PROJ.set(isl.center[0], 1.2, isl.center[2]).project(camera);
      return {
        id: isl.id,
        screen: {
          x: (TMP_PROJ.x + 1) * 0.5 * size.width,
          y: (-TMP_PROJ.y + 1) * 0.5 * size.height,
        },
      };
    });

    if (!worldMotion.reducedMotion && !worldMotion.moving) {
      const t = state.clock.getElapsedTime();
      foamRefs.current.forEach((el, idx) => {
        if (!el) return;
        const pulse = 1.02 + Math.sin(t * 1.45 + idx * 1.6) * 0.02;
        el.scale.set(pulse, 1, pulse);
      });
    }
  });

  return (
    <group name="world-islands">
      {/* Procedural Low-Poly Island Terrains */}
      {terrainEntries.map((t, idx) => (
        <group key={t.id} position={[t.center[0], 0, t.center[2]]}>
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
