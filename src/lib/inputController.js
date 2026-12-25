import { CHAPTER_META, getIndexFromHash } from '../data/chapters';
import { getTune } from '../data/tuneConfig';
import { useWorldStore, worldMotion } from './worldStore';

const GESTURE_GAP_MS = 180;
const FRESH_GAP_MS = 150;
const KEY_REPEAT_GUARD_MS = 600;
const CHAPTER_WHEEL_THRESHOLD = 24;

function normalizeWheelDelta(val, deltaMode) {
  if (deltaMode === 1) return val * 33; // lines -> ~100px per 3-line notch
  if (deltaMode === 2) return val * (typeof window !== 'undefined' ? window.innerHeight : 720);
  return val;
}

export function attachInputController(stageEl) {
  let lastRawWheelAt = 0;
  let lastKeyRepeatAt = 0;

  // Chapter-level wheel gesture state (strictly 1 step per gesture)
  let wheelAcc = 0;
  let wheelCooldownUntil = 0;
  let chapterGestureStepped = false;
  let chapterInTail = false;
  let chapterPrevAbs = 0;
  let chapterPeakAbs = 0;
  let chapterTailCount = 0;
  let waitingFreshAfterStep = false;

  // Projects carousel (chapter 3) wheel gesture state
  let projLastObservedIdx = -1;
  let projEndRestSince = performance.now();
  let projGestureStartIdx = 0;
  let projGestureCanExit = false;
  let projGestureExitDir = 0;
  let projGestureExitAcc = 0;
  let projGestureStepAcc = 0;
  let projGestureStepsTaken = 0;
  let projPrevAbs = 0;
  let projPeakAbs = 0;
  let projTailCount = 0;
  let projInTail = false;
  let projLastActiveWheelAt = 0;

  let touchStartX = 0;
  let touchStartY = 0;
  let touchTracking = false;

  const resetChapterGesture = () => {
    wheelAcc = 0;
    chapterGestureStepped = false;
    chapterInTail = false;
    chapterPrevAbs = 0;
    chapterPeakAbs = 0;
    chapterTailCount = 0;
  };

  const resetProjGesture = (curIdx, now, restMs) => {
    projGestureStartIdx = curIdx;
    projGestureStepAcc = 0;
    projGestureExitAcc = 0;
    projGestureStepsTaken = 0;
    projPrevAbs = 0;
    projPeakAbs = 0;
    projTailCount = 0;
    projInTail = false;
    const atEnd = curIdx === 0 || curIdx === 6;
    const restBase = projEndRestSince !== null ? projEndRestSince : worldMotion.carousel.lastIndexChangeAt || 0;
    projGestureCanExit = atEnd && now - restBase >= restMs;
    projGestureExitDir = curIdx === 0 ? -1 : curIdx === 6 ? 1 : 0;
  };

  const formatTarget = (target) => {
    if (!(target instanceof Element)) return String(target?.nodeName || 'unknown');
    const tag = target.tagName.toLowerCase();
    const tid = target.getAttribute('data-testid');
    const cls =
      typeof target.className === 'string' && target.className.trim()
        ? `.${target.className.trim().split(/\s+/).slice(0, 2).join('.')}`
        : '';
    return tid ? `${tag}[${tid}]` : `${tag}${cls}`;
  };

  const logWheel = (event, handled, reason) => {
    const log = worldMotion.debugWheelLog;
    if (!Array.isArray(log)) return;
    log.push({
      time: Math.round(performance.now()),
      deltaY: Math.round(event.deltaY ?? 0),
      target: formatTarget(event.target),
      handled,
      reason,
    });
    if (log.length > 8) log.splice(0, log.length - 8);
  };

  const isWheelIgnoredTarget = (target, onProjects) => {
    if (!(target instanceof Element)) return false;
    const tag = target.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return 'form-control';
    if (target.closest('[role="dialog"], [data-testid="project-detail"], [data-testid="ai-popover"], [data-testid="tune-panel"]')) {
      return 'modal-overlay';
    }
    if (onProjects && target.closest('[data-wheel-allow="true"]')) {
      return false;
    }
    if (target.closest('.no-nav')) return 'no-nav';
    return false;
  };

  const isIgnoredTarget = (target) => {
    if (!(target instanceof Element)) return false;
    if (target.closest('.no-nav')) return true;
    const tag = target.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select';
  };

  const handleWheel = (event) => {
    const store = useWorldStore.getState();
    const onProjects = store.chapter === 3 && store.target === 3 && !store.locked;
    const ignoreReason = isWheelIgnoredTarget(event.target, onProjects);
    if (ignoreReason) {
      logWheel(event, false, ignoreReason);
      return;
    }

    event.preventDefault();
    if (store.selectedProjectId || store.aiPopoverOpen) {
      logWheel(event, false, store.selectedProjectId ? 'project-detail-open' : 'ai-popover-open');
      return;
    }

    const now = performance.now();
    const tune = getTune();
    const rawDy = normalizeWheelDelta(event.deltaY, event.deltaMode);
    const rawDx = normalizeWheelDelta(event.deltaX, event.deltaMode);
    const gapSinceLast = lastRawWheelAt === 0 ? Infinity : now - lastRawWheelAt;
    lastRawWheelAt = now;

    // Chapter 3 (Projects): completely independent of chapter gate, tripProgress, or pointer movement
    if (onProjects) {
      const rawDelta = Math.abs(rawDx) > Math.abs(rawDy) ? rawDx : rawDy;
      if (Math.abs(rawDelta) < 1) {
        logWheel(event, false, 'proj-delta-tiny');
        return;
      }

      const curIdx = store.carouselIndex ?? 0;
      if (curIdx !== projLastObservedIdx) {
        projLastObservedIdx = curIdx;
        projEndRestSince =
          curIdx === 0 || curIdx === 6
            ? worldMotion.carousel.lastIndexChangeAt || now
            : null;
      }

      const isNewProjGesture =
        projLastActiveWheelAt === 0 || now - projLastActiveWheelAt >= GESTURE_GAP_MS;
      if (isNewProjGesture) {
        resetProjGesture(curIdx, now, tune.exit.restMs);
      }
      projLastActiveWheelAt = now;
      worldMotion.carousel.lastWheelAt = now;

      const dir = rawDelta > 0 ? 1 : -1;
      const absDelta = Math.abs(rawDelta);

      if (projPeakAbs > 0 && absDelta < projPrevAbs - 0.5) {
        projTailCount += 1;
        if (projTailCount >= 3) projInTail = true;
      } else if (absDelta > projPrevAbs + 0.5) {
        projTailCount = 0;
      }
      projPeakAbs = Math.max(projPeakAbs, absDelta);
      projPrevAbs = absDelta;

      // Inward movement between cards (never exits)
      if ((dir > 0 && curIdx < 6) || (dir < 0 && curIdx > 0)) {
        projGestureExitAcc = 0;
        worldMotion.carousel.rubberBand = 0;
        projGestureStepAcc += rawDelta;

        const pxPerCard = Math.max(40, tune.carousel.pxPerCard || 100);
        const maxCards = Math.max(1, tune.carousel.maxCardsPerGesture || 3);

        let moved = 0;
        while (Math.abs(projGestureStepAcc) >= pxPerCard - 0.5) {
          if (projGestureStepsTaken >= maxCards) {
            projGestureStepAcc = 0;
            break;
          }
          const stepDir = projGestureStepAcc > 0 ? 1 : -1;
          const liveIdx = useWorldStore.getState().carouselIndex ?? 0;
          const nextIdx = Math.max(0, Math.min(6, liveIdx + stepDir));
          if (nextIdx === liveIdx) {
            projGestureStepAcc = 0;
            break;
          }
          projGestureStepAcc -= stepDir * pxPerCard;
          projGestureStepsTaken += 1;
          moved += 1;
          store.setCarouselIndex(nextIdx);
          projLastObservedIdx = nextIdx;
          if (nextIdx === 0 || nextIdx === 6) {
            projEndRestSince = now;
            projGestureCanExit = false;
            projGestureStepAcc = 0;
            break;
          }
        }
        logWheel(event, moved > 0, moved > 0 ? `proj-step-${moved}` : 'proj-accumulating');
        return;
      }

      // At end card pushing outward -> small rubber-band feedback
      worldMotion.carousel.rubberBand =
        dir * Math.min(0.25, Math.max(worldMotion.carousel.rubberBand * dir, (absDelta / Math.max(80, tune.exit.pxToExit)) * 0.25));

      if (!projGestureCanExit || projInTail || dir !== projGestureExitDir) {
        logWheel(
          event,
          false,
          !projGestureCanExit ? 'proj-end-rest' : projInTail ? 'proj-tail' : 'proj-wrong-dir'
        );
        return;
      }

      projGestureExitAcc += absDelta;
      worldMotion.carousel.rubberBand =
        dir * Math.min(0.25, (projGestureExitAcc / Math.max(80, tune.exit.pxToExit)) * 0.25);

      if (projGestureExitAcc >= tune.exit.pxToExit - 0.5) {
        projGestureCanExit = false;
        projGestureExitAcc = 0;
        projLastActiveWheelAt = 0;
        worldMotion.carousel.rubberBand = 0;
        wheelCooldownUntil = now + tune.wheel.cooldownMs;
        waitingFreshAfterStep = true;
        resetChapterGesture();
        chapterGestureStepped = true;
        logWheel(event, true, dir > 0 ? 'proj-exit-next' : 'proj-exit-prev');
        if (dir > 0) store.next();
        else store.prev();
      } else {
        logWheel(event, false, 'proj-exit-accum');
      }
      return;
    }

    // Track fresh gap (>=150ms silence) after a chapter wheel step (non-Projects only)
    if (waitingFreshAfterStep && gapSinceLast >= FRESH_GAP_MS) {
      waitingFreshAfterStep = false;
    }

    projLastObservedIdx = -1;
    projLastActiveWheelAt = 0;

    // Gate non-Projects chapter wheel: require cooldownMs AND cooldownProgress AND fresh gap
    const progressOk = !store.moving || worldMotion.tripProgress >= tune.wheel.cooldownProgress;
    if (now < wheelCooldownUntil || !progressOk || waitingFreshAfterStep) {
      logWheel(
        event,
        false,
        now < wheelCooldownUntil ? 'ch-cooldown' : !progressOk ? 'ch-progress-gate' : 'ch-wait-fresh'
      );
      return;
    }

    if (gapSinceLast >= GESTURE_GAP_MS) {
      resetChapterGesture();
    }

    const absDy = Math.abs(rawDy);
    if (chapterPeakAbs > 0 && absDy < chapterPrevAbs - 0.5) {
      chapterTailCount += 1;
      if (chapterTailCount >= 3) chapterInTail = true;
    } else if (absDy > chapterPrevAbs + 0.5) {
      chapterTailCount = 0;
    }
    chapterPeakAbs = Math.max(chapterPeakAbs, absDy);
    chapterPrevAbs = absDy;

    if (chapterGestureStepped || chapterInTail) {
      logWheel(event, false, chapterGestureStepped ? 'ch-already-stepped' : 'ch-tail');
      return;
    }

    wheelAcc += rawDy;
    if (Math.abs(wheelAcc) >= CHAPTER_WHEEL_THRESHOLD) {
      const dir = wheelAcc > 0 ? 1 : -1;
      wheelAcc = 0;
      chapterGestureStepped = true;
      waitingFreshAfterStep = true;
      wheelCooldownUntil = now + tune.wheel.cooldownMs;
      logWheel(event, true, dir > 0 ? 'ch-next' : 'ch-prev');
      if (dir > 0) store.next();
      else store.prev();
    } else {
      logWheel(event, false, 'ch-accum');
    }
  };

  const handleKeyDown = (event) => {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const store = useWorldStore.getState();
    if (store.selectedProjectId || store.aiPopoverOpen) return;

    const now = performance.now();
    if (event.repeat) {
      if (now - lastKeyRepeatAt < KEY_REPEAT_GUARD_MS) {
        event.preventDefault();
        return;
      }
      lastKeyRepeatAt = now;
    } else {
      lastKeyRepeatAt = now;
    }

    const onProjects = store.chapter === 3 && store.target === 3 && !store.locked;

    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        if (onProjects) {
          if (store.carouselIndex < 6) store.setCarouselIndex(store.carouselIndex + 1);
          else store.next();
        } else {
          store.next();
        }
        break;
      case 'ArrowLeft':
        event.preventDefault();
        if (onProjects) {
          if (store.carouselIndex > 0) store.setCarouselIndex(store.carouselIndex - 1);
          else store.prev();
        } else {
          store.prev();
        }
        break;
      case 'ArrowDown':
      case 'PageDown':
      case ' ':
        event.preventDefault();
        store.next();
        break;
      case 'ArrowUp':
      case 'PageUp':
        event.preventDefault();
        store.prev();
        break;
      case 'Home':
        event.preventDefault();
        store.goTo(0);
        break;
      case 'End':
        event.preventDefault();
        store.goTo(CHAPTER_META.length - 1);
        break;
      default:
        break;
    }
  };

  const isPointInPhysicsItem = (clientX, clientY) => {
    const items = worldMotion.items || [];
    for (let i = 0; i < items.length; i += 1) {
      const s = items[i]?.screen;
      if (!s) continue;
      const hw = (s.width || 40) * 0.5 + 8;
      const hh = (s.height || 40) * 0.5 + 8;
      if (clientX >= s.x - hw && clientX <= s.x + hw && clientY >= s.y - hh && clientY <= s.y + hh) {
        return true;
      }
    }
    return false;
  };

  const handleTouchStart = (event) => {
    if (event.touches.length !== 1) {
      touchTracking = false;
      return;
    }
    if (worldMotion.activeDragId !== null || isIgnoredTarget(event.target)) {
      touchTracking = false;
      return;
    }
    const tx = event.touches[0].clientX;
    const ty = event.touches[0].clientY;
    if (isPointInPhysicsItem(tx, ty)) {
      touchTracking = false;
      return;
    }
    touchStartX = tx;
    touchStartY = ty;
    touchTracking = true;
  };

  const handleTouchMove = (event) => {
    if (worldMotion.activeDragId !== null || !touchTracking || event.touches.length !== 1) return;
    const rawDy = touchStartY - event.touches[0].clientY;
    const rawDx = touchStartX - event.touches[0].clientX;
    const store = useWorldStore.getState();

    if (store.chapter === 3 && store.target === 3 && !store.locked && Math.abs(rawDx) >= 48 && Math.abs(rawDx) > Math.abs(rawDy)) {
      touchTracking = false;
      const dir = rawDx > 0 ? 1 : -1;
      if (dir > 0 && store.carouselIndex < 6) store.setCarouselIndex(store.carouselIndex + 1);
      else if (dir < 0 && store.carouselIndex > 0) store.setCarouselIndex(store.carouselIndex - 1);
      else if (dir > 0) store.next();
      else store.prev();
      return;
    }

    if (Math.abs(rawDy) >= 60 && Math.abs(rawDy) > Math.abs(rawDx)) {
      touchTracking = false;
      if (rawDy > 0) store.next();
      else store.prev();
    }
  };

  const handleTouchEnd = () => {
    touchTracking = false;
  };

  const handleHashChange = () => {
    const idx = getIndexFromHash(window.location.hash);
    useWorldStore.getState().goTo(idx);
  };

  window.addEventListener('wheel', handleWheel, { passive: false });
  stageEl.addEventListener('touchstart', handleTouchStart, { passive: true });
  stageEl.addEventListener('touchmove', handleTouchMove, { passive: true });
  stageEl.addEventListener('touchend', handleTouchEnd, { passive: true });
  stageEl.addEventListener('touchcancel', handleTouchEnd, { passive: true });
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('hashchange', handleHashChange);

  return () => {
    window.removeEventListener('wheel', handleWheel);
    stageEl.removeEventListener('touchstart', handleTouchStart);
    stageEl.removeEventListener('touchmove', handleTouchMove);
    stageEl.removeEventListener('touchend', handleTouchEnd);
    stageEl.removeEventListener('touchcancel', handleTouchEnd);
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('hashchange', handleHashChange);
  };
}
