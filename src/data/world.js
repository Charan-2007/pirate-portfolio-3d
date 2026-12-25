import * as THREE from 'three';
import { CHAPTER_META } from './chapters.js';
import { getTune } from './tuneConfig.js';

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
  ...[-2.15, -1.55, -0.95, 0.95, 1.55, 2.15].map((angle, i) => {
    const dist = i % 2 === 0 ? 48 : 56;
    return {
      id: `stack-rock-${i}`,
      chapterIndex: 2,
      kind: 'rock',
      center: [220 + Math.cos(angle) * dist, 0, 12 + Math.sin(angle) * dist],
      radius: 2.5,
      seed: 310 + i,
    };
  }),
  // 8 distant small scenic islets framing the bright blue sea
  ...[
    [-68, -98, 5.5, 601],
    [52, -112, 6.0, 602],
    [168, -108, 5.2, 603],
    [275, -118, 6.5, 604],
    [388, -116, 5.8, 605],
    [508, -106, 6.2, 606],
    [612, -92, 5.0, 607],
    [152, 82, 5.6, 608],
  ].map(([x, z, r, seed], i) => ({
    id: `distant-islet-${i}`,
    chapterIndex: -1,
    kind: 'islet',
    center: [x, 0, z],
    radius: r,
    seed,
  })),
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

// Reserved normalized screen boxes for the boat on sea chapters (used by camera & physics obstacle)
export function getBoatSafeZone(chapterIdx, isPortrait) {
  if (chapterIdx === 3) {
    return isPortrait
      ? { left: 0.72, right: 0.96, top: 0.62, bottom: 0.80 }
      : { left: 0.72, right: 0.94, top: 0.58, bottom: 0.76 };
  }
  if (chapterIdx === 2 || chapterIdx === 4 || chapterIdx === 5) {
    return isPortrait
      ? { left: 0.04, right: 0.30, top: 0.64, bottom: 0.80 }
      : { left: 0.04, right: 0.24, top: 0.58, bottom: 0.76 };
  }
  return null;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

function getSeaLookTarget(boatPos, camPos, targetXNorm, targetYNorm, fovDeg, aspect) {
  const baseFwd = new THREE.Vector3().subVectors(boatPos, camPos).normalize();
  const baseRight = new THREE.Vector3().crossVectors(baseFwd, WORLD_UP).normalize();
  const baseUp = new THREE.Vector3().crossVectors(baseRight, baseFwd).normalize();
  const dist = camPos.distanceTo(boatPos);
  const halfH = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5)) * dist;
  const halfW = halfH * aspect;
  const ndcX = targetXNorm * 2 - 1;
  const ndcY = 1 - targetYNorm * 2;
  // Offset lookTarget opposite the desired boat NDC so the boat lands directly in the safe zone
  return new THREE.Vector3()
    .copy(boatPos)
    .addScaledVector(baseRight, -ndcX * halfW)
    .addScaledVector(baseUp, -ndcY * halfH);
}

function getStopLookTarget(stopIdx, boatPos, camPos, isPortrait, aspect) {
  if (stopIdx === 0 || stopIdx === 1) {
    return isPortrait
      ? new THREE.Vector3(boatPos.x - 1.5, boatPos.y - 21, boatPos.z - 20)
      : new THREE.Vector3(boatPos.x + 12, boatPos.y + 1.0, boatPos.z - 5);
  }
  const fovDeg = isPortrait ? 55 : 45;
  const zone = getBoatSafeZone(stopIdx, isPortrait);
  const tx = zone ? (zone.left + zone.right) * 0.5 : 0.14;
  const ty = zone ? (zone.top + zone.bottom) * 0.5 : 0.77;
  return getSeaLookTarget(boatPos, camPos, tx, ty, fovDeg, aspect);
}

export function getCameraPoseAtU(u, isPortrait, aspect = isPortrait ? 390 / 844 : 1280 / 720) {
  const clamped = Math.max(0, Math.min(1, u));
  const boatPos = ROUTE_CURVE.getPointAt(clamped);

  const pitchDeg = getTune().cam.pitchDeg ?? 40;
  const seaHoriz = 52.15;
  const seaCamY = seaHoriz * Math.tan(THREE.MathUtils.degToRad(pitchDeg));

  // Smoothly blend between exact per-stop camera poses along the route (keeps camPos.x monotonic!)
  let s0 = 0;
  for (let i = 0; i < STOP_U.length - 1; i += 1) {
    if (clamped >= STOP_U[i]) s0 = i;
  }
  const s1 = Math.min(STOP_U.length - 1, s0 + 1);
  const span = Math.max(1e-5, STOP_U[s1] - STOP_U[s0]);
  const rawT = Math.max(0, Math.min(1, (clamped - STOP_U[s0]) / span));
  const t = rawT * rawT * (3 - 2 * rawT);

  const camOffsetAt = (idx) => {
    if (idx === 0 || idx === 1) {
      return isPortrait ? [-48, Math.max(38, seaCamY * 0.96), 44] : [-50, Math.max(34, seaCamY * 0.92), 40];
    }
    return isPortrait ? [-32, seaCamY + 12, 48] : [-36, seaCamY, 38];
  };

  const o0 = camOffsetAt(s0);
  const o1 = camOffsetAt(s1);
  const camPos = new THREE.Vector3(
    boatPos.x + o0[0] + (o1[0] - o0[0]) * t,
    boatPos.y + o0[1] + (o1[1] - o0[1]) * t,
    boatPos.z + o0[2] + (o1[2] - o0[2]) * t
  );

  // Compute each stop's look offset relative to its boatPos, then blend smoothly
  const c0 = new THREE.Vector3(boatPos.x + o0[0], boatPos.y + o0[1], boatPos.z + o0[2]);
  const c1 = new THREE.Vector3(boatPos.x + o1[0], boatPos.y + o1[1], boatPos.z + o1[2]);
  const l0 = getStopLookTarget(s0, boatPos, c0, isPortrait, aspect);
  const l1 = getStopLookTarget(s1, boatPos, c1, isPortrait, aspect);
  const lookTarget = new THREE.Vector3().lerpVectors(l0, l1, t);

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
