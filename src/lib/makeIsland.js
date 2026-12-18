import * as THREE from 'three';
import { mulberry32 } from './seeded';

const SAND_WET = new THREE.Color('#CABD88');
const SAND_DRY = new THREE.Color('#E9D9A6');
const SAND_WARM = new THREE.Color('#F2E4B7');
const ROCK_DARK = new THREE.Color('#7D8794');
const ROCK_LIGHT = new THREE.Color('#A2ACB9');
const GRASS_RIM = new THREE.Color('#58A85D');
const GRASS_MID = new THREE.Color('#6DBB6A');
const GRASS_TOP = new THREE.Color('#74C46B');

function createNoiseParams(seed) {
  const rand = mulberry32(seed);
  return {
    p1: rand() * Math.PI * 2,
    p2: rand() * Math.PI * 2,
    p3: rand() * Math.PI * 2,
    a1: 0.065 + rand() * 0.035,
    a2: 0.045 + rand() * 0.025,
    a3: 0.025 + rand() * 0.02,
    hillX: (rand() - 0.5) * 0.24,
    hillZ: (rand() - 0.5) * 0.24 - 0.08,
    rand,
  };
}

function wobbleFactor(theta, params) {
  return (
    1 +
    params.a1 * Math.sin(theta * 2 + params.p1) +
    params.a2 * Math.cos(theta * 3 + params.p2) +
    params.a3 * Math.sin(theta * 5 + params.p3)
  );
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

function evalHeight(lx, lz, radius, kind, params) {
  const r = Math.hypot(lx, lz);
  const theta = Math.atan2(lz, lx);
  const shoreR = radius * wobbleFactor(theta, params);
  const nr = r / (shoreR || 1);

  const hx = lx - params.hillX * radius;
  const hz = lz - params.hillZ * radius;
  const hillNr = Math.hypot(hx, hz) / (radius * 0.88);
  const micro =
    Math.sin(lx * 0.35 + params.p1) * Math.cos(lz * 0.35 + params.p2) * 0.22;

  if (kind === 'lighthouse-island') {
    if (nr > 1.12) return -2.2;
    const beach = -1.9 + smoothstep(1.12, 0.84, nr) * 2.55;
    const cliff = smoothstep(0.82, 0.54, nr) * 3.1;
    const crown = smoothstep(0.5, 0.24, hillNr) * 1.1;
    return beach + cliff + crown + micro * 0.6;
  }

  if (kind === 'islet') {
    if (nr > 1.12) return -2.0;
    const beach = -1.8 + smoothstep(1.12, 0.8, nr) * 2.45;
    const top = smoothstep(0.76, 0.42, nr) * 1.75;
    const cap = smoothstep(0.4, 0.14, hillNr) * 0.9;
    return beach + top + cap + micro * 0.5;
  }

  // Hero / About island: wide sandy beach, crisp grassy mid-terrace, upper ridge
  if (nr > 1.12) return -2.2;
  const beach = -2.1 + smoothstep(1.12, 0.86, nr) * 2.75;
  const mainTerrace = smoothstep(0.82, 0.66, nr) * 1.65;
  const upperTerrace = smoothstep(0.5, 0.3, hillNr) * 1.65;
  return beach + mainTerrace + upperTerrace + micro;
}

function buildPolarTerrainGeometry(radius, kind, params) {
  const rings = kind === 'hero' ? 8 : 6;
  const segs = kind === 'hero' ? 28 : 20;
  const positions = [];
  const uvs = [];
  const indices = [];

  // Ring 0 is center vertex
  const centerY = evalHeight(0, 0, radius, kind, params);
  positions.push(0, centerY, 0);
  uvs.push(0.5, 0.5);

  const ringFactors =
    kind === 'hero'
      ? [0.14, 0.28, 0.42, 0.58, 0.72, 0.85, 0.98, 1.12]
      : [0.18, 0.38, 0.56, 0.74, 0.92, 1.12];

  for (let ri = 0; ri < rings; ri += 1) {
    const f = ringFactors[ri];
    for (let si = 0; si < segs; si += 1) {
      const theta = (si / segs) * Math.PI * 2;
      const shoreR = radius * wobbleFactor(theta, params);
      const r = shoreR * f;
      const jitter =
        ri > 0 && ri < rings - 1 ? (params.rand() - 0.5) * radius * 0.018 : 0;
      const lx = Math.cos(theta) * (r + jitter);
      const lz = Math.sin(theta) * (r + jitter);
      const ly = evalHeight(lx, lz, radius, kind, params);
      positions.push(lx, ly, lz);
      uvs.push(0.5 + (lx / (radius * 2.4)), 0.5 + (lz / (radius * 2.4)));
    }
  }

  // Center fan
  for (let si = 0; si < segs; si += 1) {
    const next = (si + 1) % segs;
    indices.push(0, 1 + next, 1 + si);
  }

  // Outer rings
  for (let ri = 1; ri < rings; ri += 1) {
    const prevStart = 1 + (ri - 1) * segs;
    const currStart = 1 + ri * segs;
    for (let si = 0; si < segs; si += 1) {
      const next = (si + 1) % segs;
      const a = prevStart + si;
      const b = prevStart + next;
      const c = currStart + si;
      const d = currStart + next;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  indexed.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  indexed.setIndex(indices);

  const geo = indexed.toNonIndexed();
  indexed.dispose();
  geo.computeVertexNormals();

  // Assign crisp flat-shaded per-triangle vertex colors based on height + cliff slope
  const posAttr = geo.getAttribute('position');
  const normAttr = geo.getAttribute('normal');
  const colors = new Float32Array(posAttr.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i += 3) {
    const avgY = (posAttr.getY(i) + posAttr.getY(i + 1) + posAttr.getY(i + 2)) / 3;
    const ny = Math.abs(normAttr.getY(i));
    const jitter = (params.rand() - 0.5) * 0.05;

    if (avgY < 0.08) {
      tmpColor.copy(SAND_WET).lerp(SAND_DRY, smoothstep(-1.8, 0.08, avgY));
    } else if (avgY < 1.05) {
      tmpColor.copy(SAND_DRY).lerp(SAND_WARM, smoothstep(0.08, 1.05, avgY));
    } else if (ny < 0.72) {
      tmpColor.copy(ROCK_DARK).lerp(ROCK_LIGHT, smoothstep(0.42, 0.72, ny));
    } else if (avgY < 2.65) {
      tmpColor.copy(GRASS_RIM).lerp(GRASS_MID, smoothstep(1.05, 2.45, avgY));
    } else {
      tmpColor.copy(GRASS_MID).lerp(GRASS_TOP, smoothstep(2.65, 3.8, avgY));
    }

    tmpColor.offsetHSL(0, 0, jitter);
    for (let k = 0; k < 3; k += 1) {
      const idx = (i + k) * 3;
      colors[idx] = tmpColor.r;
      colors[idx + 1] = tmpColor.g;
      colors[idx + 2] = tmpColor.b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function createFoamCollarGeometry({ radius = 20, seed = 101 }) {
  const params = createNoiseParams(seed);
  const segs = 32;
  const positions = [];
  const indices = [];

  for (let si = 0; si < segs; si += 1) {
    const theta = (si / segs) * Math.PI * 2;
    const shoreR = radius * wobbleFactor(theta, params);
    const innerR = shoreR * 0.87;
    const outerR = shoreR * 1.01;
    positions.push(
      Math.cos(theta) * innerR,
      0.06,
      Math.sin(theta) * innerR,
      Math.cos(theta) * outerR,
      0.04,
      Math.sin(theta) * outerR
    );
  }

  for (let si = 0; si < segs; si += 1) {
    const next = (si + 1) % segs;
    const a = si * 2;
    const b = si * 2 + 1;
    const c = next * 2;
    const d = next * 2 + 1;
    indices.push(a, c, d);
    indices.push(a, d, b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createIslandAsset({ radius = 20, seed = 101, kind = 'hero' }) {
  const params = createNoiseParams(seed);
  const geometry = buildPolarTerrainGeometry(radius, kind, params);

  const terrainHeight = (lx, lz) => evalHeight(lx, lz, radius, kind, params);
  const getShoreRadius = (theta) => radius * wobbleFactor(theta, params);

  return {
    geometry,
    terrainHeight,
    getShoreRadius,
  };
}

export function createRockGeometry({ radius = 2.5, seed = 310 }) {
  const rand = mulberry32(seed);
  const base = new THREE.IcosahedronGeometry(radius, 1);
  const geo = base.index ? base.toNonIndexed() : base;
  if (geo !== base) base.dispose();

  const pos = geo.getAttribute('position');
  const offsets = new Map();
  const keyOf = (x, y, z) => `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)}`;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = keyOf(x, y, z);
    let disp = offsets.get(key);
    if (!disp) {
      disp = {
        s: 0.78 + rand() * 0.44,
        yScale: y > 0 ? 1.05 + rand() * 0.45 : 0.65,
      };
      offsets.set(key, disp);
    }
    pos.setXYZ(i, x * disp.s, y * disp.yScale + radius * 0.18, z * disp.s);
  }

  geo.computeVertexNormals();
  const norm = geo.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 3) {
    const avgY = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const wet = smoothstep(-0.3, radius * 0.85, avgY);
    tmp.copy(ROCK_DARK).lerp(ROCK_LIGHT, wet);
    tmp.offsetHSL(0, 0, (rand() - 0.5) * 0.05);
    if (norm.getY(i) > 0.78 && avgY > radius * 0.7) {
      tmp.lerp(GRASS_RIM, 0.25);
    }
    for (let k = 0; k < 3; k += 1) {
      const idx = (i + k) * 3;
      colors[idx] = tmp.r;
      colors[idx + 1] = tmp.g;
      colors[idx + 2] = tmp.b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}
