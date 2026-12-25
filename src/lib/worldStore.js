import { create } from 'zustand';
import { CHAPTER_META, getIndexFromHash } from '../data/chapters';

const QUALITY_STORAGE_KEY = 'portfolio_quality_tier';
const VALID_QUALITIES = new Set(['auto', 'high', 'medium', 'low']);
const VALID_TIERS = new Set(['high', 'medium', 'low']);

export function resolveAutoTier() {
  if (typeof window === 'undefined') return 'medium';
  const isPhone = window.innerWidth < 640;
  const lowCores =
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency <= 4;
  return isPhone || lowCores ? 'low' : 'medium';
}

export function getInitialQualityState() {
  if (typeof window === 'undefined') {
    return { quality: 'auto', effectiveQuality: 'medium', urlOverride: null };
  }
  const params = new URLSearchParams(window.location.search);
  const urlQ = params.get('quality')?.toLowerCase();
  if (urlQ && VALID_TIERS.has(urlQ)) {
    return { quality: urlQ, effectiveQuality: urlQ, urlOverride: urlQ };
  }

  let saved = 'auto';
  try {
    const raw = window.localStorage.getItem(QUALITY_STORAGE_KEY);
    if (raw && VALID_QUALITIES.has(raw)) saved = raw;
  } catch {
    // Ignore storage quota / access issues
  }

  const effective = saved === 'auto' ? resolveAutoTier() : saved;
  return { quality: saved, effectiveQuality: effective, urlOverride: null };
}

export function getTierConfig(tier) {
  if (tier === 'high') {
    return {
      dpr: typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 2,
      antialias: true,
      shadows: true,
      shadowSize: 2048,
      clouds: 12,
      propRatio: 1,
    };
  }
  if (tier === 'low') {
    return {
      dpr: 1,
      antialias: false,
      shadows: false,
      shadowSize: 512,
      clouds: 0,
      propRatio: 0.3,
    };
  }
  return {
    dpr: typeof window !== 'undefined' ? Math.min(1.5, window.devicePixelRatio || 1) : 1.5,
    antialias: true,
    shadows: true,
    shadowSize: 512,
    clouds: 6,
    propRatio: 0.6,
  };
}

// Mutable high-frequency state updated in useFrame/GSAP (never triggers React renders)
export const worldMotion = {
  boatU: 0,
  camU: 0,
  pullback: 0,
  fovBoost: 0,
  moving: false,
  tripProgress: 1,
  timeScale: 1,
  boat: { x: 0, y: 0, z: 0, yaw: Math.PI / 2, screen: { x: 0, y: 0 } },
  boatHasMap: false,
  camera: { x: -30, y: 15, z: 22, progress: 0 },
  sunElev: 40,
  fps: 60,
  drawCalls: 0,
  triangles: 0,
  items: [],
  playArea: null,
  activeDragId: null,
  carousel: {
    index: 0,
    offset: 0,
    rubberBand: 0,
    lastWheelAt: 0,
    lastIndexChangeAt: 0,
    hoveredProjectId: null,
  },
  islands: [],
  activeLetters: null,
  stopPos: { x: 0, y: 0, z: 0 },
  reducedMotion: false,
  debugWheelLog: [],
};

const initialIdx =
  typeof window !== 'undefined' ? getIndexFromHash(window.location.hash) : 0;
const initialQ = getInitialQualityState();

let failsafeTimer = null;
let reducedFadeTimer = null;

function clearFailsafe() {
  if (failsafeTimer !== null) {
    clearTimeout(failsafeTimer);
    failsafeTimer = null;
  }
}

export const useWorldStore = create((set, get) => ({
  ready: false,
  chapter: initialIdx,
  target: initialIdx,
  pendingTarget: null,
  locked: false,
  moving: false,
  tripId: 0,
  quality: initialQ.quality,
  effectiveQuality: initialQ.effectiveQuality,
  webglFallback: false,
  physicsError: null,
  physicsRetryKey: 0,
  injectPhysicsError: false,
  reducedMotion: false,
  transitionFade: false,
  carouselIndex: 0,
  carouselOverscrollProgress: 0,
  selectedProjectId: null,
  aiPopoverOpen: false,

  setReady: () => {
    if (!get().ready) {
      set({ ready: true });
      if (typeof document !== 'undefined') {
        document.body.dataset.ready = 'true';
      }
    }
  },

  setWebglFallback: (val) => set({ webglFallback: Boolean(val) }),

  setPhysicsError: (err) =>
    set({ physicsError: err ? String(err?.message || err) : null }),

  retryPhysics: () =>
    set((s) => ({
      physicsError: null,
      injectPhysicsError: false,
      physicsRetryKey: s.physicsRetryKey + 1,
    })),

  setInjectPhysicsError: (val) => set({ injectPhysicsError: Boolean(val) }),

  setReducedMotion: (val) => {
    worldMotion.reducedMotion = Boolean(val);
    set({ reducedMotion: Boolean(val) });
  },

  setQuality: (nextQ) => {
    if (!VALID_QUALITIES.has(nextQ)) return;
    const effective = nextQ === 'auto' ? resolveAutoTier() : nextQ;
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, nextQ);
    } catch {
      // Ignore storage errors
    }
    set({ quality: nextQ, effectiveQuality: effective });
  },

  downgradeAutoQuality: () => {
    const { quality, effectiveQuality } = get();
    if (quality !== 'auto') return;
    if (effectiveQuality === 'medium') {
      set({ effectiveQuality: 'low' });
    }
  },

  setCarouselIndex: (idx) => {
    const clamped = Math.max(0, Math.min(6, idx));
    const prev = worldMotion.carousel.index;
    worldMotion.carousel.index = clamped;
    worldMotion.carousel.offset = clamped;
    worldMotion.carousel.rubberBand = 0;
    if (clamped !== prev) {
      worldMotion.carousel.lastIndexChangeAt = performance.now();
    }
    set({ carouselIndex: clamped });
  },

  setSelectedProjectId: (id) => set({ selectedProjectId: id }),
  setAiPopoverOpen: (open) => set({ aiPopoverOpen: Boolean(open) }),

  goTo: (index, options = {}) => {
    const force = Boolean(options?.force);
    const state = get();
    if (index < 0 || index >= CHAPTER_META.length) return;

    // Keep lock model: requests arriving while locked go into a single pending slot (last wins)
    if (!force && state.locked) {
      if (index === state.target) {
        set({ pendingTarget: null });
      } else {
        set({ pendingTarget: index });
      }
      return;
    }

    if (index === state.target) return;

    clearFailsafe();

    if (state.reducedMotion) {
      if (reducedFadeTimer !== null) clearTimeout(reducedFadeTimer);
      worldMotion.moving = false;
      worldMotion.tripProgress = 1;
      if (index === 3) {
        worldMotion.carousel.index = 0;
        worldMotion.carousel.offset = 0;
        worldMotion.carousel.rubberBand = 0;
        worldMotion.carousel.lastIndexChangeAt = performance.now();
        worldMotion.carousel.hoveredProjectId = null;
      }
      set({
        target: index,
        chapter: index,
        pendingTarget: null,
        locked: false,
        moving: false,
        tripId: state.tripId + 1,
        transitionFade: true,
        aiPopoverOpen: false,
        selectedProjectId: null,
        ...(index === 3 ? { carouselIndex: 0 } : {}),
      });
      const ch = CHAPTER_META[index];
      if (ch && typeof window !== 'undefined') {
        const nextHash = `#${ch.id}`;
        if (window.location.hash !== nextHash) {
          window.history.replaceState(null, '', nextHash);
        }
      }
      reducedFadeTimer = setTimeout(() => {
        set({ transitionFade: false });
        reducedFadeTimer = null;
      }, 250);
      return;
    }

    worldMotion.moving = true;
    worldMotion.tripProgress = 0;
    if (index === 3) {
      worldMotion.carousel.index = 0;
      worldMotion.carousel.offset = 0;
      worldMotion.carousel.rubberBand = 0;
      worldMotion.carousel.lastIndexChangeAt = performance.now();
      worldMotion.carousel.hoveredProjectId = null;
    }
    set({
      target: index,
      pendingTarget: null,
      locked: true,
      moving: true,
      tripId: state.tripId + 1,
      aiPopoverOpen: false,
      selectedProjectId: null,
      ...(index === 3 ? { carouselIndex: 0 } : {}),
    });
    failsafeTimer = setTimeout(() => {
      failsafeTimer = null;
      worldMotion.moving = false;
      worldMotion.tripProgress = 1;
      if (get().locked || get().moving) {
        get().unlock();
      }
    }, 5000);
  },

  next: () => {
    const { target, pendingTarget, goTo } = get();
    const base = pendingTarget !== null ? Math.max(target, pendingTarget) : target;
    goTo(Math.min(CHAPTER_META.length - 1, base + 1));
  },

  prev: () => {
    const { target, pendingTarget, goTo } = get();
    const base = pendingTarget !== null ? Math.max(target, pendingTarget) : target;
    goTo(Math.max(0, base - 1));
  },

  setSettled: (index) => {
    set({ chapter: index });
    const ch = CHAPTER_META[index];
    if (ch && typeof window !== 'undefined') {
      const nextHash = `#${ch.id}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
    }
  },

  unlock: () => {
    clearFailsafe();
    const { locked, pendingTarget, target, goTo } = get();
    if (locked) {
      set({ locked: false });
    }
    if (pendingTarget !== null && pendingTarget !== target) {
      const nextIdx = pendingTarget;
      set({ pendingTarget: null });
      goTo(nextIdx, { force: true });
    } else if (pendingTarget !== null) {
      set({ pendingTarget: null });
    }
  },

  finishMoving: () => {
    clearFailsafe();
    worldMotion.moving = false;
    worldMotion.tripProgress = 1;
    const { pendingTarget, target, goTo } = get();
    set({ locked: false, moving: false });
    if (pendingTarget !== null && pendingTarget !== target) {
      const nextIdx = pendingTarget;
      set({ pendingTarget: null });
      goTo(nextIdx, { force: true });
    }
  },
}));
