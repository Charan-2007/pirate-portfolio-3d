import { CHAPTER_META, getIndexFromHash } from '../data/chapters';
import { useWorldStore, worldMotion } from './worldStore';

export function attachInputController(stageEl) {
  let wheelAcc = 0;
  let wheelCooldownUntil = 0;
  let lastWheelEventAt = 0;
  let carouselWheelAcc = 0;
  let carouselCooldownUntil = 0;
  let overscrollAcc = 0;
  let overscrollStart = 0;
  let overscrollDir = 0;

  let touchStartX = 0;
  let touchStartY = 0;
  let touchTracking = false;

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
    if (now < wheelCooldownUntil) return;

    // Chapter 3 (Projects): scrub 01-07 carousel, require 500px or 800ms overscroll to sail out
    if (store.chapter === 3 && store.target === 3) {
      const rawDelta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      if (Math.abs(rawDelta) < 1) return;

      const dir = rawDelta > 0 ? 1 : -1;
      const curIdx = store.carouselIndex ?? 0;

      if ((dir > 0 && curIdx < 6) || (dir < 0 && curIdx > 0)) {
        overscrollAcc = 0;
        overscrollStart = 0;
        overscrollDir = 0;
        if (now - lastWheelEventAt > 240) carouselWheelAcc = 0;
        lastWheelEventAt = now;
        carouselWheelAcc += rawDelta;

        if (now >= carouselCooldownUntil && Math.abs(carouselWheelAcc) >= 40) {
          carouselWheelAcc = 0;
          carouselCooldownUntil = now + 110;
          store.setCarouselIndex(curIdx + dir);
        }
        return;
      }

      // Boundary overscroll toward adjacent chapter
      if (overscrollDir !== dir || now - lastWheelEventAt > 750) {
        overscrollAcc = 0;
        overscrollStart = now;
        overscrollDir = dir;
      }
      lastWheelEventAt = now;
      overscrollAcc += Math.abs(rawDelta);

      const sustained =
        overscrollStart > 0 &&
        now - overscrollStart >= 800 &&
        overscrollAcc >= 160;
      if (overscrollAcc >= 500 || sustained) {
        overscrollAcc = 0;
        overscrollStart = 0;
        overscrollDir = 0;
        wheelCooldownUntil = now + 650;
        if (dir > 0) store.next();
        else store.prev();
      }
      return;
    }

    overscrollAcc = 0;
    overscrollStart = 0;
    if (now - lastWheelEventAt > 240) {
      wheelAcc = 0;
    }
    lastWheelEventAt = now;
    wheelAcc += event.deltaY;

    if (Math.abs(wheelAcc) >= 24) {
      const dir = wheelAcc > 0 ? 1 : -1;
      wheelAcc = 0;
      wheelCooldownUntil = now + 600;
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
    stageEl.removeEventListener('wheel', handleWheel);
    stageEl.removeEventListener('touchstart', handleTouchStart);
    stageEl.removeEventListener('touchmove', handleTouchMove);
    stageEl.removeEventListener('touchend', handleTouchEnd);
    stageEl.removeEventListener('touchcancel', handleTouchEnd);
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('hashchange', handleHashChange);
  };
}
