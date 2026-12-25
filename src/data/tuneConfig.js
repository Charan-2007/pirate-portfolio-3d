// Single source of truth for DEV-tunable parameters & defaults.
// Read at use time by CameraRig, BoatRig, inputController, ProjectsCarousel, and world.js.

export const TUNE_STORAGE_KEY = 'portfolio_tune_v1';

export const DEFAULT_TUNE = {
  trip: {
    baseSeconds: 1.9,
    perExtraJump: 0.3,
    maxSeconds: 3.0,
  },
  boat: {
    targetSize: 4.2,
  },
  wheel: {
    cooldownMs: 700,
    cooldownProgress: 0.6,
  },
  carousel: {
    pxPerCard: 100,
    maxCardsPerGesture: 7,
    minStepMs: 110,
  },
  exit: {
    lockMs: 400,
    restMs: 250,
    pxToExit: 300,
  },
  cam: {
    pitchDeg: 40,
    pullback: 5,
  },
  island: {
    scale0: 1.0,
    scale1: 1.0,
    scale2: 1.0,
    scale3: 1.0,
    scale4: 1.0,
    scale5: 1.0,
  },
  letters: {
    scale: 1.0,
    offsetY: 0,
  },
  emblem: {
    scale: 1.0,
  },
  ring: {
    rx: 0.30,
    ry: 0.26,
  },
};

export const TUNE_FIELDS = [
  { path: 'trip.baseSeconds', label: 'Trip Base (s)', min: 0.8, max: 4.0, step: 0.05 },
  { path: 'trip.perExtraJump', label: 'Per Extra Jump (s)', min: 0.0, max: 1.0, step: 0.05 },
  { path: 'trip.maxSeconds', label: 'Trip Max (s)', min: 1.5, max: 6.0, step: 0.1 },
  { path: 'boat.targetSize', label: 'Boat Size', min: 2.0, max: 7.0, step: 0.1 },
  { path: 'wheel.cooldownMs', label: 'Wheel Cooldown (ms)', min: 200, max: 1500, step: 25 },
  { path: 'wheel.cooldownProgress', label: 'Wheel Progress Gate', min: 0.1, max: 1.0, step: 0.05 },
  { path: 'carousel.pxPerCard', label: 'Carousel px / Card', min: 40, max: 220, step: 5 },
  { path: 'carousel.maxCardsPerGesture', label: 'Carousel Max / Gesture', min: 1, max: 10, step: 1 },
  { path: 'carousel.minStepMs', label: 'Carousel Step Interval (ms)', min: 40, max: 300, step: 10 },
  { path: 'exit.lockMs', label: 'End-Card Lock (ms)', min: 100, max: 1000, step: 25 },
  { path: 'exit.restMs', label: 'Exit Rest (ms)', min: 50, max: 1000, step: 25 },
  { path: 'exit.pxToExit', label: 'Exit px Threshold', min: 80, max: 600, step: 10 },
  { path: 'cam.pitchDeg', label: 'Sea Cam Pitch (deg)', min: 15, max: 60, step: 0.5 },
  { path: 'cam.pullback', label: 'Trip Pullback (u)', min: 0, max: 14, step: 0.5 },
  { path: 'island.scale0', label: 'Island 0 (Hi) Scale', min: 0.6, max: 1.6, step: 0.05 },
  { path: 'island.scale1', label: 'Island 1 (About) Scale', min: 0.6, max: 1.6, step: 0.05 },
  { path: 'island.scale2', label: 'Island 2 (Tech) Scale', min: 0.6, max: 1.6, step: 0.05 },
  { path: 'island.scale3', label: 'Island 3 (Proj) Scale', min: 0.6, max: 1.6, step: 0.05 },
  { path: 'island.scale4', label: 'Island 4 (Certs) Scale', min: 0.6, max: 1.6, step: 0.05 },
  { path: 'island.scale5', label: 'Island 5 (Cont) Scale', min: 0.6, max: 1.6, step: 0.05 },
  { path: 'letters.scale', label: '3D Letters Scale', min: 0.5, max: 1.8, step: 0.05 },
  { path: 'letters.offsetY', label: '3D Letters Offset Y (%)', min: -20, max: 20, step: 0.5 },
  { path: 'emblem.scale', label: 'Emblem Scale', min: 0.5, max: 1.8, step: 0.05 },
  { path: 'ring.rx', label: 'Ring Radius X', min: 0.16, max: 0.44, step: 0.01 },
  { path: 'ring.ry', label: 'Ring Radius Y', min: 0.16, max: 0.40, step: 0.01 },
];

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_TUNE));
}

function mergeTune(base, override) {
  if (!override || typeof override !== 'object') return base;
  for (const group of Object.keys(base)) {
    if (override[group] && typeof override[group] === 'object') {
      for (const key of Object.keys(base[group])) {
        const v = Number(override[group][key]);
        if (Number.isFinite(v)) base[group][key] = v;
      }
    }
  }
  return base;
}

function loadInitialTune() {
  const base = cloneDefaults();
  if (typeof window === 'undefined' || !import.meta.env?.DEV) return base;
  try {
    const raw = window.localStorage.getItem(TUNE_STORAGE_KEY);
    if (raw) mergeTune(base, JSON.parse(raw));
  } catch {
    // Ignore storage access or parse errors
  }
  return base;
}

let tuneState = loadInitialTune();
const listeners = new Set();

export function getTune() {
  return tuneState;
}

export function setTuneValue(dotPath, rawValue) {
  const val = Number(rawValue);
  if (!Number.isFinite(val)) return;
  const [group, key] = String(dotPath).split('.');
  if (!tuneState[group] || !(key in tuneState[group])) return;
  tuneState = {
    ...tuneState,
    [group]: { ...tuneState[group], [key]: val },
  };
  if (typeof window !== 'undefined' && import.meta.env?.DEV) {
    try {
      window.localStorage.setItem(TUNE_STORAGE_KEY, JSON.stringify(tuneState));
    } catch {
      // Ignore storage quota errors
    }
  }
  listeners.forEach((fn) => fn(tuneState));
}

export function resetTune() {
  tuneState = cloneDefaults();
  if (typeof window !== 'undefined' && import.meta.env?.DEV) {
    try {
      window.localStorage.removeItem(TUNE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  listeners.forEach((fn) => fn(tuneState));
}

export function subscribeTune(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getTuneJson() {
  return JSON.stringify(tuneState, null, 2);
}

export function getTuneValue(obj, dotPath) {
  const [group, key] = String(dotPath).split('.');
  return obj?.[group]?.[key] ?? 0;
}
