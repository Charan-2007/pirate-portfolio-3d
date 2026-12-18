import { createContext, useContext, useEffect, useMemo } from 'react';
import { useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import ASSETS from '../../data/assets.json';
import { MODEL_SPECS, getNormalizedScale } from '../../data/models';

const ModelCacheContext = createContext({
  partsMap: {},
  boatTemplate: null,
});

function buildProceduralFallbackParts(key) {
  const geo =
    key && key.includes('palm') || key?.includes('tree')
      ? new THREE.ConeGeometry(0.9, 3.2, 6)
      : key && key.includes('rock')
        ? new THREE.DodecahedronGeometry(0.85, 0)
        : new THREE.BoxGeometry(1.4, 1.4, 1.4);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  const color = key?.includes('palm') || key?.includes('tree')
    ? '#4D9F56'
    : key?.includes('rock')
      ? '#8A93A0'
      : key?.includes('tower')
        ? '#EAE4D8'
        : '#C86D44';
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    metalness: 0.05,
  });
  return [{ geometry: geo, material: mat }];
}

function normalizeMaterial(srcMat, fallbackMap, hasColorAttr, spec) {
  const mat = srcMat ? srcMat.clone() : new THREE.MeshStandardMaterial({ color: '#CCCCCC' });
  if (!mat.map && fallbackMap && spec?.externalTexture) {
    mat.map = fallbackMap;
  }
  if (mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.map.flipY = false;
    mat.color?.set('#ffffff');
  }
  mat.vertexColors = Boolean(hasColorAttr);
  mat.roughness = Math.max(mat.roughness ?? 0.85, 0.72);
  mat.metalness = Math.min(mat.metalness ?? 0.05, 0.12);
  mat.needsUpdate = true;
  return mat;
}

function extractInstancedParts(gltfScene, spec, fallbackMap) {
  if (!gltfScene) return null;
  const normScale = spec ? getNormalizedScale(spec) : 1;

  gltfScene.updateMatrixWorld(true);
  const rawMeshes = [];
  gltfScene.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      rawMeshes.push(obj);
    }
  });
  if (rawMeshes.length === 0) return null;

  let globalMinY = Infinity;
  const transformed = rawMeshes.map((mesh) => {
    const geom = mesh.geometry.clone();
    geom.applyMatrix4(mesh.matrixWorld);
    geom.scale(normScale, normScale, normScale);
    geom.computeBoundingBox();
    if (geom.boundingBox) {
      globalMinY = Math.min(globalMinY, geom.boundingBox.min.y);
    }
    return { geom, srcMat: Array.isArray(mesh.material) ? mesh.material[0] : mesh.material };
  });

  if (!Number.isFinite(globalMinY)) globalMinY = 0;

  // Group sub-meshes by source material uuid so multi-material props stay faithful in 1 draw call per material
  const byMat = new Map();
  for (const item of transformed) {
    item.geom.translate(0, -globalMinY, 0);
    const nonIdx = item.geom.index ? item.geom.toNonIndexed() : item.geom;
    if (nonIdx !== item.geom) item.geom.dispose();
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();

    const matKey = item.srcMat ? item.srcMat.uuid : 'default';
    if (!byMat.has(matKey)) {
      byMat.set(matKey, { srcMat: item.srcMat, geos: [] });
    }
    byMat.get(matKey).geos.push(nonIdx);
  }

  const parts = [];
  for (const entry of byMat.values()) {
    const { geos, srcMat } = entry;
    const allHaveUv = geos.every((g) => Boolean(g.getAttribute('uv')));
    const allHaveColor = geos.every((g) => Boolean(g.getAttribute('color')));

    const normalizedGeos = geos.map((g) => {
      const keep = new Set(['position', 'normal']);
      if (allHaveUv) keep.add('uv');
      if (allHaveColor) keep.add('color');
      for (const attrName of Object.keys(g.attributes)) {
        if (!keep.has(attrName)) g.deleteAttribute(attrName);
      }
      return g;
    });

    const merged = normalizedGeos.length === 1
      ? normalizedGeos[0]
      : mergeGeometries(normalizedGeos, false);

    if (normalizedGeos.length > 1) {
      normalizedGeos.forEach((g) => g.dispose());
    }

    if (merged) {
      merged.computeBoundingSphere();
      const mat = normalizeMaterial(srcMat, fallbackMap, allHaveColor, spec);
      parts.push({ geometry: merged, material: mat });
    }
  }

  return parts.length > 0 ? parts : null;
}

function buildBoatTemplate(gltfScene, spec, fallbackMap) {
  if (!gltfScene) return null;
  const clone = gltfScene.clone(true);
  const normScale = spec ? getNormalizedScale(spec) : 1;

  clone.scale.setScalar(normScale);
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
  // Slightly nest lower keel (-0.12) so hull meets waterline cleanly
  clone.position.y = -minY - 0.12;
  clone.updateMatrixWorld(true);

  let hasMap = false;
  clone.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const nextMats = mats.map((m) => {
      const cloned = normalizeMaterial(
        m,
        fallbackMap,
        Boolean(obj.geometry?.getAttribute('color')),
        spec
      );
      if (cloned.map) hasMap = true;
      return cloned;
    });
    obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
  });

  const wrapper = new THREE.Group();
  wrapper.name = 'ship-medium-template';
  wrapper.add(clone);
  return { group: wrapper, hasMap };
}

function ModelCacheCore({ modelEntries, modelUrls, fallbackMap, children }) {
  const loadedGltfs = useLoader(GLTFLoader, modelUrls);

  useEffect(() => {
    if (!fallbackMap) return;
    fallbackMap.colorSpace = THREE.SRGBColorSpace;
    fallbackMap.flipY = false;
    fallbackMap.needsUpdate = true;
  }, [fallbackMap]);

  const cacheValue = useMemo(() => {
    const partsMap = {};
    let boatTemplate = null;

    modelEntries.forEach(([key], idx) => {
      const gltf = loadedGltfs[idx];
      const spec = MODEL_SPECS[key];
      if (!gltf?.scene) return;

      if (key === 'ship-medium') {
        boatTemplate = buildBoatTemplate(gltf.scene, spec, fallbackMap);
      } else {
        const parts = extractInstancedParts(gltf.scene, spec, fallbackMap);
        if (parts) {
          partsMap[key] = parts;
        }
      }
    });

    return { partsMap, boatTemplate };
  }, [modelEntries, loadedGltfs, fallbackMap]);

  return (
    <ModelCacheContext.Provider value={cacheValue}>
      {children}
    </ModelCacheContext.Provider>
  );
}

function LoadedModelCacheWithTexture({ modelEntries, modelUrls, colormapUrl, children }) {
  const fallbackMap = useLoader(THREE.TextureLoader, colormapUrl);
  return (
    <ModelCacheCore modelEntries={modelEntries} modelUrls={modelUrls} fallbackMap={fallbackMap}>
      {children}
    </ModelCacheCore>
  );
}

export function ModelCacheProvider({ children }) {
  const modelEntries = useMemo(
    () => Object.entries(ASSETS.models || {}).filter(([, url]) => Boolean(url)),
    []
  );
  const modelUrls = useMemo(() => modelEntries.map(([, url]) => url), [modelEntries]);
  const colormapUrl = ASSETS.modelTextures?.colormap || null;

  if (modelUrls.length === 0) {
    return (
      <ModelCacheContext.Provider value={{ partsMap: {}, boatTemplate: null }}>
        {children}
      </ModelCacheContext.Provider>
    );
  }

  if (colormapUrl) {
    return (
      <LoadedModelCacheWithTexture
        modelEntries={modelEntries}
        modelUrls={modelUrls}
        colormapUrl={colormapUrl}
      >
        {children}
      </LoadedModelCacheWithTexture>
    );
  }

  return (
    <ModelCacheCore
      modelEntries={modelEntries}
      modelUrls={modelUrls}
      fallbackMap={null}
    >
      {children}
    </ModelCacheCore>
  );
}

export function useModelCache() {
  return useContext(ModelCacheContext);
}

export function getOrFallbackParts(partsMap, key) {
  if (partsMap && partsMap[key]) return partsMap[key];
  return buildProceduralFallbackParts(key);
}
