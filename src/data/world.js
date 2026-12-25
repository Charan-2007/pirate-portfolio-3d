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
    color: '#7FCB5A',
    word: 'HI',
    emblem: null,
    wordScale: 1.0,
    wordOffset: [0, 2.6, 13.5],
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
    color: '#7FCB5A',
    word: 'ABOUT',
    emblem: 'about-cap-books',
    wordScale: 0.9,
    wordOffset: [0, 2.6, 14.8],
  },
  {
    id: 'stack',
    chapterIndex: 2,
    interactive: true,
    center: [220, 0, -36],
    radius: 23,
    seed: 303,
    building: null,
    dockStop: [220, 0, 12],
    color: '#7FCB5A',
    word: 'TECH',
    emblem: 'tech-laptop',
    wordScale: 1.1,
    wordOffset: [4.2, 2.85, 13.2],
  },
  {
    id: 'projects',
    chapterIndex: 3,
    interactive: true,
    center: [306, 0, -58],
    radius: 13,
    seed: 404,
    building: 'tower-complete-large',
    dockStop: [330, 0, -14],
    color: '#7FCB5A',
    word: 'PROJECTS',
    emblem: 'projects-screens',
    wordScale: 0.62,
    wordOffset: [0, 2.5, 9.2],
  },
  {
    id: 'certificates',
    chapterIndex: 4,
    interactive: true,
    center: [440, 0, -38],
    radius: 23,
    seed: 505,
    building: null,
    dockStop: [440, 0, 10],
    color: '#7FCB5A',
    word: 'CERTS',
    emblem: 'certs-trophy',
    wordScale: 1.0,
    wordOffset: [4.2, 2.85, 13.2],
  },
  {
    id: 'contact',
    chapterIndex: 5,
    interactive: true,
    center: [550, 0, -56],
    radius: 23,
    seed: 606,
    building: null,
    dockStop: [550, 0, -8],
    color: '#7FCB5A',
    word: 'CONTACT',
    emblem: 'contact-mailbox',
    wordScale: 0.85,
    wordOffset: [4.2, 2.85, 13.2],
  },
];

export const SCENIC_DEFS = [
  {
    id: 'certs-arch-1',
    chapterIndex: 4,
    kind: 'islet',
    center: [392, 0, -90],
    radius: 7,
    seed: 501,
  },
  {
    id: 'certs-arch-2',
    chapterIndex: 4,
    kind: 'islet',
    center: [488, 0, -84],
    radius: 7,
    seed: 502,
  },
  {
    id: 'certs-arch-3',
    chapterIndex: 4,
    kind: 'islet',
    center: [446, 0, 74],
    radius: 8,
    seed: 503,
  },
  ...[-2.15, -1.55, -0.95, 0.95, 1.55, 2.15].map((angle, i) => {
    const dist = i % 2 === 0 ? 58 : 66;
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
      ? { left: 0.68, right: 0.96, top: 0.64, bottom: 0.80 }
      : { left: 0.62, right: 0.84, top: 0.56, bottom: 0.78 };
  }
  if (chapterIdx === 2 || chapterIdx === 4 || chapterIdx === 5) {
    return isPortrait
      ? { left: 0.04, right: 0.34, top: 0.62, bottom: 0.80 }
      : { left: 0.06, right: 0.28, top: 0.62, bottom: 0.84 };
  }
  return null;
}

function getStopLookTarget(stopIdx, boatPos, _camPos, isPortrait) {
  if (stopIdx === 0) {
    return isPortrait
      ? new THREE.Vector3(boatPos.x - 1.5, boatPos.y - 21, boatPos.z - 22)
      : new THREE.Vector3(boatPos.x + 18, boatPos.y + 0, boatPos.z - 12);
  }
  if (stopIdx === 1) {
    return isPortrait
      ? new THREE.Vector3(boatPos.x - 1.5, boatPos.y - 21, boatPos.z - 22)
      : new THREE.Vector3(boatPos.x + 18, boatPos.y + 0, boatPos.z - 14);
  }
  if (stopIdx === 3) {
    // Projects: island left (X<=36%, bottom<=56%), boat bottom-right, carousel shifted right
    return isPortrait
      ? new THREE.Vector3(boatPos.x - 10, boatPos.y + 0, boatPos.z - 28)
      : new THREE.Vector3(boatPos.x - 5, boatPos.y + 0, boatPos.z - 20);
  }
  // Chapters 2, 4, 5: centred island at (50%, 50%), boat bottom-left
  return isPortrait
    ? new THREE.Vector3(boatPos.x + 0, boatPos.y + 0, boatPos.z - 48)
    : new THREE.Vector3(boatPos.x + 0, boatPos.y + 0, boatPos.z - 48);
}

export function getCameraPoseAtU(u, isPortrait, aspect = isPortrait ? 390 / 844 : 1280 / 720) {
  const clamped = Math.max(0, Math.min(1, u));
  const boatPos = ROUTE_CURVE.getPointAt(clamped);

  const pitchDeg = getTune().cam.pitchDeg ?? 40;
  const pitchFactor = Math.max(0.55, Math.min(1.45, Math.tan(THREE.MathUtils.degToRad(pitchDeg)) / Math.tan(THREE.MathUtils.degToRad(40))));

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
    if (idx === 0) {
      return isPortrait ? [-46, 38 * pitchFactor, 44] : [-44, 36 * pitchFactor, 34];
    }
    if (idx === 1) {
      return isPortrait ? [-48, 40 * pitchFactor, 44] : [-46, 38 * pitchFactor, 36];
    }
    if (idx === 3) {
      return isPortrait ? [-26, 48 * pitchFactor, 52] : [-35, 34 * pitchFactor, 25];
    }
    // Centered island stops (2=Tech, 4=Certs, 5=Contact)
    return isPortrait ? [32, 62 * pitchFactor, 64] : [58, 36 * pitchFactor, 22];
  };

  const o0 = camOffsetAt(s0);
  const o1 = camOffsetAt(s1);
  const camPos = new THREE.Vector3(
    boatPos.x + o0[0] + (o1[0] - o0[0]) * t,
    boatPos.y + o0[1] + (o1[1] - o0[1]) * t,
    boatPos.z + o0[2] + (o1[2] - o0[2]) * t
  );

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
