import { CHAPTER_META, getIndexFromHash } from '../data/chapters';
import { useWorldStore, worldMotion } from './worldStore';

const WHEEL_GESTURE_GAP_MS = 180;
const WHEEL_END_REST_MS = 400;
const WHEEL_EXIT_PX = 900;
const WHEEL_EXIT_WINDOW_MS = 1000;
const WHEEL_ARRIVAL_IGNORE_MS = 500;
const WHEEL_COOLDOWN_MS = 600;
// Previous speed: 1 card / 40px = 0.025 cards/px. New (~72%): 1 card / 56px ≈ 0.0179 cards/px.
const WHEEL_PX_PER_CARD = 56;
const WHEEL_MAX_CARDS_PER_GESTURE = 4;

export function attachInputController(stageEl) {
  let wheelAcc = 0;
  let wheelCooldownUntil = 0;
  let arrivalIgnoreUntil = 0;
  let lastWheelEventAt = 0;

  let gestureStartTime = 0;
  let gestureStartIdx = 0;
  let gestureCanExit = false;
  let gestureExitDir = 0;
  let gestureExitAcc = 0;
  let gestureStepAcc = 0;
  let gesturePrevAbs = 0;
  let gesturePeakAbs = 0;
  let gestureTailCount = 0;
  let gestureInTail = false;
  let endRestSince = performance.now();
  let lastObservedIdx = -1;
  let failedExitTimer = null;

  let touchStartX = 0;
  let touchStartY = 0;
  let touchTracking = false;

  const clearFailedExitTimer = () => {
    if (failedExitTimer !== null) {
      clearTimeout(failedExitTimer);
      failedExitTimer = null;
    }
  };

  const resetGesture = () => {
    gestureCanExit = false;
    gestureExitDir = 0;
    gestureExitAcc = 0;
    gestureStepAcc = 0;
    gesturePrevAbs = 0;
    gesturePeakAbs = 0;
    gestureTailCount = 0;
    gestureInTail = false;
    clearFailedExitTimer();
  };

  const isIgnoredTarget = (target) => {
    if (!(target instanceof Element)) return false;
    if (target.closest('.no-nav')) return true;
    const tag = target.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select';
  };

  const handleWheel = (event) => {
    const store = useWorldStore.getState();
    if (isIgnoredTarget(event.target)) return;

    event.preventDefault();
    if (store.locked || store.selectedProjectId || store.aiPopoverOpen) return;

    const now = performance.now();

    // Chapter 3 (Projects): strict gesture-gated wheel scrub & deliberate end-stop exit
    if (store.chapter === 3 && store.target === 3) {
      const rawDelta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (Math.abs(rawDelta) < 1) return;

      const curIdx = store.carouselIndex ?? 0;
      if (curIdx !== lastObservedIdx) {
        lastObservedIdx = curIdx;
        endRestSince = curIdx === 0 || curIdx === 6 ? (worldMotion.carousel.lastIndexChangeAt || now) : null;
      }

      if (now < wheelCooldownUntil || now < arrivalIgnoreUntil) {
        lastWheelEventAt = now;
        return;
      }

      const dir = rawDelta > 0 ? 1 : -1;
      const absDelta = Math.abs(rawDelta);

      // Start a fresh gesture after >= 180ms gap
      const isNewGesture = lastWheelEventAt === 0 || now - lastWheelEventAt >= WHEEL_GESTURE_GAP_MS;
      if (isNewGesture) {
        resetGesture();
        gestureStartTime = now;
        gestureStartIdx = curIdx;
        const atEnd = curIdx === 0 || curIdx === 6;
        const restBase = endRestSince !== null ? endRestSince : worldMotion.carousel.lastIndexChangeAt;
        gestureCanExit = atEnd && restBase !== null && now - restBase >= WHEEL_END_REST_MS;
        gestureExitDir = curIdx === 0 ? -1 : curIdx === 6 ? 1 : 0;
      }
      lastWheelEventAt = now;
      worldMotion.carousel.lastWheelAt = now;

      // Track monotonic inertia tail (3+ strictly decreasing deltas after a larger one)
      if (gesturePeakAbs > 0 && absDelta < gesturePrevAbs - 0.1) {
        gestureTailCount += 1;
        if (gestureTailCount >= 3) gestureInTail = true;
      } else if (absDelta > gesturePrevAbs + 0.1) {
        gestureTailCount = 0;
      }
      gesturePeakAbs = Math.max(gesturePeakAbs, absDelta);
      gesturePrevAbs = absDelta;

      // Moving inward between cards (never exits)
      if ((dir > 0 && curIdx < 6) || (dir < 0 && curIdx > 0)) {
        gestureExitAcc = 0;
        worldMotion.carousel.rubberBand = 0;
        gestureStepAcc += rawDelta;

        while (Math.abs(gestureStepAcc) >= WHEEL_PX_PER_CARD) {
          const stepDir = gestureStepAcc > 0 ? 1 : -1;
          const liveIdx = useWorldStore.getState().carouselIndex ?? 0;
          const nextIdx = Math.max(0, Math.min(6, liveIdx + stepDir));
          if (Math.abs(nextIdx - gestureStartIdx) > WHEEL_MAX_CARDS_PER_GESTURE) {
            gestureStepAcc = 0;
            break;
          }
          if (nextIdx === liveIdx) {
            gestureStepAcc = 0;
            break;
          }
          gestureStepAcc -= stepDir * WHEEL_PX_PER_CARD;
          store.setCarouselIndex(nextIdx);
          lastObservedIdx = nextIdx;
          if (nextIdx === 0 || nextIdx === 6) {
            // Reached end card by wheel/momentum -> block further wheel for 500ms & disallow exit
            endRestSince = now;
            arrivalIgnoreUntil = now + WHEEL_ARRIVAL_IGNORE_MS;
            gestureCanExit = false;
            gestureStepAcc = 0;
            break;
          }
        }
        return;
      }

      // At end card pushing outward (rubber-band feedback, max 0.25 card)
      const rbTarget = dir * Math.min(0.25, Math.max(worldMotion.carousel.rubberBand * dir, absDelta / 380 * 0.25));
      worldMotion.carousel.rubberBand = rbTarget;

      if (!gestureCanExit || gestureInTail || dir !== gestureExitDir) {
        return;
      }

      if (now - gestureStartTime > WHEEL_EXIT_WINDOW_MS) {
        resetGesture();
        wheelCooldownUntil = now + WHEEL_COOLDOWN_MS;
        return;
      }

      gestureExitAcc += absDelta;
      worldMotion.carousel.rubberBand = dir * Math.min(0.25, (gestureExitAcc / WHEEL_EXIT_PX) * 0.25);

      clearFailedExitTimer();
      if (gestureExitAcc >= WHEEL_EXIT_PX) {
        resetGesture();
        worldMotion.carousel.rubberBand = 0;
        wheelCooldownUntil = now + WHEEL_COOLDOWN_MS;
        if (dir > 0) store.next();
        else store.prev();
      } else {
        failedExitTimer = setTimeout(() => {
          failedExitTimer = null;
          if (gestureExitAcc > 0 && gestureExitAcc < WHEEL_EXIT_PX) {
            resetGesture();
            wheelCooldownUntil = performance.now() + WHEEL_COOLDOWN_MS;
          }
        }, WHEEL_GESTURE_GAP_MS + 30);
      }
      return;
    }

    lastObservedIdx = -1;
    resetGesture();
    if (now < wheelCooldownUntil) return;
    if (now - lastWheelEventAt > 240) {
      wheelAcc = 0;
    }
    lastWheelEventAt = now;
    wheelAcc += event.deltaY;

    if (Math.abs(wheelAcc) >= 24) {
      const dir = wheelAcc > 0 ? 1 : -1;
      wheelAcc = 0;
      wheelCooldownUntil = now + WHEEL_COOLDOWN_MS;
      if (dir > 0) store.next();
      else store.prev();
    }
  };

  const handleKeyDown = (event) => {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const store = useWorldStore.getState();
    if (store.selectedProjectId || store.aiPopoverOpen) return;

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
    useWorldStore.getState().goTo(idx, { force: true });
  };

  stageEl.addEventListener('wheel', handleWheel, { passive: false });
  stageEl.addEventListener('touchstart', handleTouchStart, { passive: true });
  stageEl.addEventListener('touchmove', handleTouchMove, { passive: true });
  stageEl.addEventListener('touchend', handleTouchEnd, { passive: true });
  stageEl.addEventListener('touchcancel', handleTouchEnd, { passive: true });
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('hashchange', handleHashChange);

  return () => {
    clearFailedExitTimer();
    stageEl.removeEventListener('wheel', handleWheel);
    stageEl.removeEventListener('touchstart', handleTouchStart);
    stageEl.removeEventListener('touchmove', handleTouchMove);
    stageEl.removeEventListener('touchend', handleTouchEnd);
    stageEl.removeEventListener('touchcancel', handleTouchEnd);
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('hashchange', handleHashChange);
  };
}
