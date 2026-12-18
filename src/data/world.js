import * as THREE from 'three';
import { CHAPTER_META } from './chapters';

export { CHAPTER_META as CHAPTERS };

export const STOPS = CHAPTER_META.map(
  (ch) => new THREE.Vector3(ch.stop[0], ch.stop[1], ch.stop[2])
);

export const ROUTE_CURVE = new THREE.CatmullRomCurve3(
  STOPS,
  false,
  'catmullrom',
  0.5
);

const SEGMENT_DIVS = 100;
const TOTAL_DIVS = (STOPS.length - 1) * SEGMENT_DIVS;
const CUM_LENGTHS = ROUTE_CURVE.getLengths(TOTAL_DIVS);
const TOTAL_LENGTH = CUM_LENGTHS[CUM_LENGTHS.length - 1] || 1;

export const STOP_U = STOPS.map((_, i) =>
  i === STOPS.length - 1 ? 1 : CUM_LENGTHS[i * SEGMENT_DIVS] / TOTAL_LENGTH
);

export const ISLAND_DEFS = [
  {
    id: 'hi',
    chapterIndex: 0,
    interactive: true,
    center: [-4, 0, -36],
    radius: 20,
    seed: 101,
    building: 'structure-roof',
    dockStop: [0, 0, 0],
    color: '#5BAF7A',
  },
  {
    id: 'about',
    chapterIndex: 1,
    interactive: true,
    center: [106, 0, -56],
    radius: 22,
    seed: 202,
    building: 'structure',
    dockStop: [110, 0, -18],
    color: '#5BAF7A',
  },
];

export const SCENIC_DEFS = [
  {
    id: 'projects-lighthouse',
    chapterIndex: 3,
    kind: 'lighthouse-island',
    center: [344, 0, -76],
    radius: 12,
    seed: 404,
  },
  {
    id: 'certs-arch-1',
    chapterIndex: 4,
    kind: 'islet',
    center: [420, 0, -68],
    radius: 8,
    seed: 501,
  },
  {
    id: 'certs-arch-2',
    chapterIndex: 4,
    kind: 'islet',
    center: [462, 0, -62],
    radius: 7,
    seed: 502,
  },
  {
    id: 'certs-arch-3',
    chapterIndex: 4,
    kind: 'islet',
    center: [446, 0, 68],
    radius: 9,
    seed: 503,
  },
  ...[0, 1, 2, 3, 4, 5].map((i) => {
    const angle = (i / 6) * Math.PI * 2 + 0.35;
    const dist = i % 2 === 0 ? 40 : 46;
    return {
      id: `stack-rock-${i}`,
      chapterIndex: 2,
      kind: 'rock',
      center: [220 + Math.cos(angle) * dist, 0, 12 + Math.sin(angle) * dist],
      radius: 2.5,
      seed: 310 + i,
    };
  }),
];

export const SHADER_ISLANDS = [
  ...ISLAND_DEFS.map((i) => ({ x: i.center[0], z: i.center[2], r: i.radius })),
  ...SCENIC_DEFS.filter((s) => s.kind !== 'rock').map((s) => ({
    x: s.center[0],
    z: s.center[2],
    r: s.radius,
  })),
];

export function getBoatPoseAtU(u) {
  const clamped = Math.max(0, Math.min(1, u));
  const pos = ROUTE_CURVE.getPointAt(clamped);
  const tan = ROUTE_CURVE.getTangentAt(clamped);
  const tangentYaw = Math.atan2(tan.x, tan.z);
  return { pos, tan, tangentYaw };
}

export function getCameraPoseAtU(u, isPortrait) {
  const clamped = Math.max(0, Math.min(1, u));
  const boatPos = ROUTE_CURVE.getPointAt(clamped);

  // Smooth island framing weight near chapters 0 and 1
  const w0 = Math.max(0, 1 - Math.abs(clamped - STOP_U[0]) / (STOP_U[1] || 0.2));
  const w1 = Math.max(0, 1 - Math.abs(clamped - STOP_U[1]) / ((STOP_U[2] - STOP_U[0]) * 0.5 || 0.2));
  const islandWeight = Math.min(1, w0 + w1);

  if (isPortrait) {
    const camPos = new THREE.Vector3(
      boatPos.x - 42 - islandWeight * 6,
      boatPos.y + 24 + islandWeight * 8,
      boatPos.z + 24 + islandWeight * 18
    );
    const lookTarget = new THREE.Vector3(
      boatPos.x - islandWeight * 4,
      boatPos.y - 4 - islandWeight * 8,
      boatPos.z - islandWeight * 22
    );
    return { camPos, lookTarget };
  }

  const camPos = new THREE.Vector3(
    boatPos.x - 44 - islandWeight * 10,
    boatPos.y + 21 + islandWeight * 3,
    boatPos.z + 28 + islandWeight * 14
  );
  const lookTarget = new THREE.Vector3(
    boatPos.x + 12,
    boatPos.y + 1.0,
    boatPos.z - islandWeight * 5
  );
  return { camPos, lookTarget };
}

export function verifyRouteClearance(minCollisionGap = 10, minScenicGap = 25) {
  const issues = [];
  const sampleCount = 300;
  for (let s = 0; s <= sampleCount; s += 1) {
    const u = s / sampleCount;
    const pt = ROUTE_CURVE.getPointAt(u);

    for (const isl of ISLAND_DEFS) {
      const dist = Math.hypot(pt.x - isl.center[0], pt.z - isl.center[2]);
      const gap = dist - isl.radius;
      if (gap < minCollisionGap) {
        issues.push(
          `Route too close to island ${isl.id} at u=${u.toFixed(2)}: gap=${gap.toFixed(2)}u < ${minCollisionGap}u`
        );
      }
    }

    for (const prop of SCENIC_DEFS) {
      const dist = Math.hypot(pt.x - prop.center[0], pt.z - prop.center[2]);
      if (dist < minScenicGap) {
        issues.push(
          `Route too close to scenic ${prop.id} at u=${u.toFixed(2)}: dist=${dist.toFixed(2)}u < ${minScenicGap}u`
        );
      }
    }
  }
  return issues;
}
