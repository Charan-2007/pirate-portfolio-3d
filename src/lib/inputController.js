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

  // Projects carousel (chapter 3) wheel gesture & queue state
  let projLastObservedIdx = -1;
  let projEndLockUntil = 0;
  let projGestureStepAcc = 0;
  let projGestureStepsTaken = 0;
  let projStepQueue = [];
  let projLastStepPlayedAt = 0;
  let projQueueTimer = null;
  let projExitEvents = [];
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

  const clearProjQueue = () => {
    projStepQueue = [];
    if (projQueueTimer !== null) {
      clearTimeout(projQueueTimer);
      projQueueTimer = null;
    }
  };

  const resetProjGesture = () => {
    projGestureStepAcc = 0;
    projGestureStepsTaken = 0;
    projPrevAbs = 0;
    projPeakAbs = 0;
    projTailCount = 0;
    projInTail = false;
  };

  const flushProjQueue = () => {
    if (projQueueTimer !== null) {
      clearTimeout(projQueueTimer);
      projQueueTimer = null;
    }
    const store = useWorldStore.getState();
    if (!(store.chapter === 3 && store.target === 3 && !store.locked)) {
      clearProjQueue();
      return;
    }
    if (projStepQueue.length === 0) return;

    const tune = getTune();
    const minStepMs = Math.max(0, tune.carousel.minStepMs ?? 110);
    const now = performance.now();
    const wait = projLastStepPlayedAt + minStepMs - now;
    if (wait > 0) {
      projQueueTimer = setTimeout(flushProjQueue, wait);
      return;
    }

    const stepDir = projStepQueue.shift();
    const curIdx = store.carouselIndex ?? 0;
    const nextIdx = Math.max(0, Math.min(6, curIdx + stepDir));
    if (nextIdx !== curIdx) {
      projLastStepPlayedAt = now;
      store.setCarouselIndex(nextIdx);
      projLastObservedIdx = nextIdx;
      if (nextIdx === 0 || nextIdx === 6) {
        // Reaching an end card locks wheel input for exit.lockMs (no accumulation during lock)
        projEndLockUntil = now + Math.max(0, tune.exit.lockMs ?? 400);
        clearProjQueue();
        projGestureStepAcc = 0;
        projExitEvents = [];
        return;
      }
    }

    if (projStepQueue.length > 0) {
      projQueueTimer = setTimeout(flushProjQueue, minStepMs);
    }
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

  const isWheelIgnoredTarget = (target) => {
    if (!(target instanceof Element)) return false;
    const tag = target.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return 'form-control';
    if (target.closest('[role="dialog"], [data-testid="project-detail"], [data-testid="ai-popover"], [data-testid="tune-panel"]')) {
      return 'modal-overlay';
    }
    if (target.closest('[data-wheel-allow="true"]')) {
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
    const ignoreReason = isWheelIgnoredTarget(event.target);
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

    // Chapter 3 (Projects): continuous queued card steps (minStepMs) + end-card lockMs then rolling 900ms exit
    if (onProjects) {
      const rawDelta = Math.abs(rawDx) > Math.abs(rawDy) ? rawDx : rawDy;
      if (Math.abs(rawDelta) < 1) {
        logWheel(event, false, 'proj-delta-tiny');
        return;
      }

      const lockMs = Math.max(0, tune.exit.lockMs ?? 400);
      const curIdx = store.carouselIndex ?? 0;
      if (curIdx !== projLastObservedIdx) {
        projLastObservedIdx = curIdx;
        projExitEvents = [];
        if (curIdx === 0 || curIdx === 6) {
          const base = worldMotion.carousel.lastIndexChangeAt || now;
          projEndLockUntil = Math.max(projEndLockUntil, base + lockMs);
        }
      }

      const isNewProjGesture =
        projLastActiveWheelAt === 0 || now - projLastActiveWheelAt >= GESTURE_GAP_MS;
      if (isNewProjGesture) {
        resetProjGesture();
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
        projInTail = false;
      }
      projPeakAbs = Math.max(projPeakAbs, absDelta);
      projPrevAbs = absDelta;

      // Predict effective index including already-queued steps
      let queuedOffset = 0;
      for (let i = 0; i < projStepQueue.length; i += 1) queuedOffset += projStepQueue[i];
      const projectedIdx = Math.max(0, Math.min(6, curIdx + queuedOffset));

      // If scrolling inward relative to projected index (or reversing queue), enqueue card steps
      if ((dir > 0 && projectedIdx < 6) || (dir < 0 && projectedIdx > 0)) {
        projExitEvents = [];
        worldMotion.carousel.rubberBand = 0;

        if (absDelta < 8) {
          logWheel(event, false, 'proj-tail-tiny');
          return;
        }

        projGestureStepAcc += rawDelta;
        const pxPerCard = Math.max(40, tune.carousel.pxPerCard || 100);
        const maxCards = Math.max(1, tune.carousel.maxCardsPerGesture ?? 7);
        let enqueued = 0;
        let simIdx = projectedIdx;

        while (Math.abs(projGestureStepAcc) >= pxPerCard - 0.5) {
          const stepDir = projGestureStepAcc > 0 ? 1 : -1;
          if ((stepDir > 0 && simIdx >= 6) || (stepDir < 0 && simIdx <= 0)) {
            projGestureStepAcc = 0;
            break;
          }
          if (projGestureStepsTaken >= maxCards) {
            projGestureStepAcc = 0;
            break;
          }
          projGestureStepAcc -= stepDir * pxPerCard;
          projGestureStepsTaken += 1;
          projStepQueue.push(stepDir);
          simIdx += stepDir;
          enqueued += 1;
        }

        if (enqueued > 0) {
          // Discrete wheel notches (e.g. 125px at 125% Windows DPI) step 1 card without carrying drift
          if (absDelta >= pxPerCard * 0.9 && enqueued === 1) {
            projGestureStepAcc = 0;
          }
          flushProjQueue();
          logWheel(event, true, `proj-queue-${enqueued}`);
        } else {
          logWheel(event, false, 'proj-accumulating');
        }
        return;
      }

      // If queued steps are still animating toward the end card, swallow overshoot cleanly
      if (projStepQueue.length > 0) {
        logWheel(event, false, 'proj-queue-draining');
        return;
      }

      // At end card (0 or 6) pushing outward
      const exitDir = curIdx === 0 ? -1 : curIdx === 6 ? 1 : 0;
      if (dir !== exitDir) {
        logWheel(event, false, 'proj-wrong-dir');
        return;
      }

      // Small rubber-band visual feedback
      const pxToExit = Math.max(80, tune.exit.pxToExit ?? 300);
      worldMotion.carousel.rubberBand =
        dir * Math.min(0.25, Math.max(worldMotion.carousel.rubberBand * dir, (absDelta / pxToExit) * 0.25));

      // End-card lock period: swallow wheel input completely (no accumulation)
      if (now < projEndLockUntil) {
        projExitEvents = [];
        logWheel(event, false, `proj-end-lock-${Math.round(projEndLockUntil - now)}ms`);
        return;
      }

      // After lock: count only events with |deltaY| >= 8 that are not part of a decaying tail
      if (absDelta < 8 || projInTail) {
        logWheel(event, false, absDelta < 8 ? 'proj-exit-tiny' : 'proj-exit-tail');
        return;
      }

      // Rolling 1400ms exit accumulation window (handles 900ms-spaced notches & continuous gestures)
      projExitEvents = projExitEvents.filter((ev) => now - ev.t <= 1400 && ev.dir === dir);
      projExitEvents.push({ t: now, delta: absDelta, dir });
      const exitSum = projExitEvents.reduce((sum, ev) => sum + ev.delta, 0);

      worldMotion.carousel.rubberBand =
        dir * Math.min(0.25, (exitSum / pxToExit) * 0.25);

      if (exitSum >= pxToExit - 0.5) {
        projExitEvents = [];
        projLastActiveWheelAt = 0;
        clearProjQueue();
        worldMotion.carousel.rubberBand = 0;
        wheelCooldownUntil = now + tune.wheel.cooldownMs;
        waitingFreshAfterStep = true;
        resetChapterGesture();
        chapterGestureStepped = true;
        logWheel(event, true, dir > 0 ? 'proj-exit-next' : 'proj-exit-prev');
        if (dir > 0) store.next();
        else store.prev();
      } else {
        logWheel(event, false, `proj-exit-accum-${Math.round(exitSum)}`);
      }
      return;
    }

    clearProjQueue();
    projExitEvents = [];

    // Track fresh gap (>=150ms silence OR past cooldown + 250ms so continuous wheeling never permanently stalls)
    if (waitingFreshAfterStep && (gapSinceLast >= FRESH_GAP_MS || now >= wheelCooldownUntil + 250)) {
      waitingFreshAfterStep = false;
      chapterInTail = false;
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
    clearProjQueue();
    window.removeEventListener('wheel', handleWheel);
    stageEl.removeEventListener('touchstart', handleTouchStart);
    stageEl.removeEventListener('touchmove', handleTouchMove);
    stageEl.removeEventListener('touchend', handleTouchEnd);
    stageEl.removeEventListener('touchcancel', handleTouchEnd);
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('hashchange', handleHashChange);
  };
}
