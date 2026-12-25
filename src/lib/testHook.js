import { gsap } from './gsap';
import { getTierConfig, useWorldStore, worldMotion } from './worldStore';

export function installTestHookIfEnabled() {
  if (typeof window === 'undefined') return () => {};
  const params = new URLSearchParams(window.location.search);
  const isTest = params.get('test') === '1';

  const syncBodyAttrs = (state) => {
    document.body.dataset.ready = state.ready ? 'true' : 'false';
    document.body.dataset.chapter = String(state.chapter);
    document.body.dataset.target = String(state.target);
    document.body.dataset.locked = state.locked ? 'true' : 'false';
  };

  syncBodyAttrs(useWorldStore.getState());
  const unsub = useWorldStore.subscribe(syncBodyAttrs);

  if (isTest) {
    window.__app = {
      state: () => {
        const s = useWorldStore.getState();
        const cfg = getTierConfig(s.effectiveQuality);
        return {
          ready: s.ready,
          chapter: s.chapter,
          target: s.target,
          pendingTarget: s.pendingTarget,
          tripProgress: Number((worldMotion.tripProgress ?? 1).toFixed(3)),
          locked: s.locked,
          moving: Boolean(worldMotion.moving || s.moving),
          quality: s.effectiveQuality,
          dpr: cfg.dpr,
          shadows: cfg.shadows,
          fps: Number(worldMotion.fps.toFixed(1)),
          drawCalls: worldMotion.drawCalls,
          triangles: worldMotion.triangles,
          boatHasMap: Boolean(worldMotion.boatHasMap),
          stopPos: { ...worldMotion.stopPos },
          camera: { ...worldMotion.camera },
          boat: {
            x: worldMotion.boat.x,
            y: worldMotion.boat.y,
            z: worldMotion.boat.z,
            yaw: worldMotion.boat.yaw,
            screen: { ...worldMotion.boat.screen },
            box: worldMotion.boat.box ? { ...worldMotion.boat.box } : null,
          },
          items: worldMotion.items,
          playArea: worldMotion.playArea ? { ...worldMotion.playArea } : null,
          carousel: { ...worldMotion.carousel },
          islands: worldMotion.islands,
          activeLetters: worldMotion.activeLetters ? { ...worldMotion.activeLetters } : null,
        };
      },
      timeScale: (scale) => {
        const nextScale = Number(scale) || 1;
        worldMotion.timeScale = nextScale;
        gsap.globalTimeline.timeScale(nextScale);
      },
      setQuality: (q) => {
        useWorldStore.getState().setQuality(q);
      },
      injectPhysicsError: (msg) => {
        if (msg === false) {
          useWorldStore.getState().retryPhysics();
        } else {
          useWorldStore.getState().setInjectPhysicsError(true);
        }
      },
      physicsError: () => useWorldStore.getState().physicsError,
    };
  }

  return () => {
    unsub();
    if (isTest && window.__app) {
      delete window.__app;
    }
  };
}
