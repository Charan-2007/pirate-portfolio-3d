import { CHAPTER_META, getIndexFromHash } from '../data/chapters';
import { useWorldStore, worldMotion } from './worldStore';

export function attachInputController(stageEl) {
  let wheelAcc = 0;
  let wheelCooldownUntil = 0;
  let lastWheelEventAt = 0;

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
    if (store.locked) return;

    const now = performance.now();
    if (now < wheelCooldownUntil) return;

    // Projects carousel overscroll hook arrives in Phase 5; regular chapter step here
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

    switch (event.key) {
      case 'ArrowDown':
      case 'PageDown':
      case ' ':
      case 'ArrowRight':
        event.preventDefault();
        store.next();
        break;
      case 'ArrowUp':
      case 'PageUp':
      case 'ArrowLeft':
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
    const dy = touchStartY - event.touches[0].clientY;
    const dx = Math.abs(touchStartX - event.touches[0].clientX);
    if (Math.abs(dy) >= 60 && Math.abs(dy) > dx) {
      touchTracking = false;
      const store = useWorldStore.getState();
      if (dy > 0) store.next();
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
