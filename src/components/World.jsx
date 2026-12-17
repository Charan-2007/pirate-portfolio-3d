import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { gsap } from '../lib/gsap';
import { CHAPTERS } from '../data/world';
import { LINKS } from '../data/links';
import { useChapter } from '../lib/ChapterContext';
import Sea, { SEA_TILE_SIZES } from './Sea';
import Island from './Island';
import Boat from './Boat';

function computeViewport(w, h, chapterType) {
  const isDesktop = w >= 768;
  const isSea = chapterType === 'sea';
  const anchorX = isSea ? w * 0.5 : isDesktop ? w * 0.36 : w * 0.5;
  const anchorY = isSea ? h * 0.5 : isDesktop ? h * 0.55 : h * 0.36;
  const baseZoom = Math.min(1.1, Math.max(0.4, w / 1280));
  return { anchorX, anchorY, baseZoom };
}

function clampBoatAngle(deg) {
  return Math.max(-30, Math.min(30, deg));
}

function wrapMod(val, period) {
  return ((val % period) + period) % period - period;
}

export default function World() {
  const { target, settled, locked, unlock, markSettled, initialIndex } =
    useChapter();

  const worldRef = useRef(null);
  const wave1Ref = useRef(null);
  const wave2Ref = useRef(null);
  const isletsRef = useRef(null);
  const boatRef = useRef(null);
  const flipRef = useRef(null);
  const activeTlRef = useRef(null);

  const initialChapter = CHAPTERS[initialIndex] ?? CHAPTERS[0];
  const viewportRef = useRef({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  });
  const cameraRef = useRef({
    fx: initialChapter.cx,
    fy: initialChapter.cy,
    s: 1,
    ax: 460,
    ay: 396,
  });
  const cameraDirtyRef = useRef(true);
  const prevTargetRef = useRef(initialIndex);

  const flushCamera = useCallback(() => {
    if (!cameraDirtyRef.current) return;
    cameraDirtyRef.current = false;

    const worldEl = worldRef.current;
    if (!worldEl) return;

    const { fx, fy, s, ax, ay } = cameraRef.current;
    const tx = ax - fx * s;
    const ty = ay - fy * s;

    worldEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s})`;

    if (wave1Ref.current) {
      const wx1 = wrapMod(tx * 0.5, SEA_TILE_SIZES.w1);
      const wy1 = wrapMod(ty * 0.5, SEA_TILE_SIZES.h1);
      wave1Ref.current.style.transform = `translate3d(${wx1}px, ${wy1}px, 0)`;
    }
    if (wave2Ref.current) {
      const wx2 = wrapMod(tx * 0.75, SEA_TILE_SIZES.w2);
      const wy2 = wrapMod(ty * 0.75, SEA_TILE_SIZES.h2);
      wave2Ref.current.style.transform = `translate3d(${wx2}px, ${wy2}px, 0)`;
    }
    if (isletsRef.current) {
      isletsRef.current.style.transform = `translate3d(${tx * 0.5}px, ${ty * 0.5}px, 0)`;
    }
  }, []);

  const snapBoatToDock = useCallback((chapter) => {
    if (!boatRef.current) return;
    gsap.set(boatRef.current, {
      x: chapter.dock.x,
      y: chapter.dock.y,
      rotation: 0,
    });
    if (flipRef.current) {
      gsap.set(flipRef.current, { scaleX: 1 });
    }
  }, []);

  useEffect(() => {
    const syncInitial = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      viewportRef.current = { w, h };
      const ch = CHAPTERS[prevTargetRef.current] ?? CHAPTERS[0];
      const { anchorX, anchorY, baseZoom } = computeViewport(w, h, ch.type);
      cameraRef.current = {
        fx: ch.cx,
        fy: ch.cy,
        s: baseZoom,
        ax: anchorX,
        ay: anchorY,
      };
      cameraDirtyRef.current = true;
      flushCamera();
      snapBoatToDock(ch);
    };

    syncInitial();

    gsap.ticker.lagSmoothing(0);
    let lastPerf = performance.now();

    const tickerCb = () => {
      const nowPerf = performance.now();
      const rawDt = Math.max(0, (nowPerf - lastPerf) / 1000);
      lastPerf = nowPerf;
      const dt = Math.min(rawDt, 0.025);
      const activeTl = activeTlRef.current;
      if (activeTl) {
        const nextTime = Math.min(activeTl.duration(), activeTl.time() + dt);
        activeTl.time(nextTime, false);
      }
      flushCamera();
    };
    gsap.ticker.add(tickerCb);
    window.addEventListener('resize', syncInitial);

    return () => {
      activeTlRef.current?.kill();
      activeTlRef.current = null;
      gsap.ticker.remove(tickerCb);
      window.removeEventListener('resize', syncInitial);
    };
  }, [flushCamera, snapBoatToDock]);

  useLayoutEffect(() => {
    const fromIndex = prevTargetRef.current;
    if (fromIndex === target) return undefined;

    if (activeTlRef.current) {
      activeTlRef.current.kill();
      activeTlRef.current = null;
    }

    const fromChapter = CHAPTERS[fromIndex] ?? CHAPTERS[0];
    const toChapter = CHAPTERS[target] ?? CHAPTERS[0];
    const { w, h } = viewportRef.current;
    const {
      anchorX: toAx,
      anchorY: toAy,
      baseZoom,
    } = computeViewport(w, h, toChapter.type);

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    if (reducedMotion) {
      cameraRef.current = {
        fx: toChapter.cx,
        fy: toChapter.cy,
        s: baseZoom,
        ax: toAx,
        ay: toAy,
      };
      cameraDirtyRef.current = true;
      flushCamera();
      snapBoatToDock(toChapter);
      prevTargetRef.current = target;
      markSettled(target);
      unlock();
      return undefined;
    }

    const distance = Math.abs(target - fromIndex);
    const totalDuration = Math.min(3.6, 1.8 + 0.5 * Math.max(0, distance - 1));
    const camDelay = 0.1;
    const camDuration = Math.max(0.8, totalDuration - camDelay);
    const camHalf = camDuration * 0.5;
    const dipZoom = baseZoom * 0.88;

    const p0 = boatRef.current
      ? {
          x:
            Number(gsap.getProperty(boatRef.current, 'x')) ||
            fromChapter.dock.x,
          y:
            Number(gsap.getProperty(boatRef.current, 'y')) ||
            fromChapter.dock.y,
        }
      : fromChapter.dock;
    const pEnd = toChapter.dock;

    const minIdx = Math.min(fromIndex, target);
    const maxIdx = Math.max(fromIndex, target);
    let safeSeaY = Math.max(p0.y, pEnd.y) + 140;
    for (let idx = minIdx; idx <= maxIdx; idx += 1) {
      const ch = CHAPTERS[idx];
      const bottomY =
        ch.type === 'island' ? ch.cy + 1.7 * ch.r : ch.cy + 200;
      if (bottomY > safeSeaY) {
        safeSeaY = bottomY;
      }
    }

    const dx = pEnd.x - p0.x;
    const movingLeft = dx < 0;
    const stepEdge = Math.min(60, Math.abs(dx) * 0.12);
    const wp1 = { x: p0.x + Math.sign(dx) * stepEdge, y: safeSeaY };
    const wpMid = { x: p0.x + dx * 0.5, y: safeSeaY + 85 };
    const wp2 = { x: pEnd.x - Math.sign(dx) * stepEdge, y: safeSeaY };
    const waypoints = [p0, wp1, wpMid, wp2, pEnd];

    prevTargetRef.current = target;
    let settledFired = false;
    let unlockedFired = false;

    const tl = gsap.timeline({
      paused: true,
      onComplete: () => {
        activeTlRef.current = null;
        if (!settledFired) {
          settledFired = true;
          markSettled(target);
        }
        if (!unlockedFired) {
          unlockedFired = true;
          unlock();
        }
      },
    });
    activeTlRef.current = tl;

    tl.to(
      cameraRef.current,
      {
        fx: toChapter.cx,
        fy: toChapter.cy,
        ax: toAx,
        ay: toAy,
        duration: camDuration,
        ease: 'power2.inOut',
        onUpdate: () => {
          cameraDirtyRef.current = true;
        },
      },
      camDelay
    );

    tl.to(
      cameraRef.current,
      {
        s: dipZoom,
        duration: camHalf,
        ease: 'power2.out',
        onUpdate: () => {
          cameraDirtyRef.current = true;
        },
      },
      camDelay
    );

    tl.to(
      cameraRef.current,
      {
        s: baseZoom,
        duration: camHalf,
        ease: 'power2.inOut',
        onUpdate: () => {
          cameraDirtyRef.current = true;
        },
      },
      camDelay + camHalf
    );

    if (flipRef.current) {
      gsap.set(flipRef.current, { scaleX: movingLeft ? -1 : 1 });
    }

    if (boatRef.current) {
      let lastX = p0.x;
      let lastY = p0.y;

      tl.to(
        boatRef.current,
        {
          motionPath: {
            path: waypoints,
            curviness: 0.25,
            autoRotate: false,
          },
          duration: totalDuration,
          ease: 'power2.inOut',
          onUpdate: () => {
            if (!boatRef.current) return;
            const curX = Number(gsap.getProperty(boatRef.current, 'x'));
            const curY = Number(gsap.getProperty(boatRef.current, 'y'));
            const stepX = curX - lastX;
            const stepY = curY - lastY;
            lastX = curX;
            lastY = curY;

            if (Math.abs(stepX) > 0.05 || Math.abs(stepY) > 0.05) {
              const rawAngle =
                (Math.atan2(stepY, Math.abs(stepX) || 0.01) * 180) / Math.PI;
              const clamped = clampBoatAngle(movingLeft ? -rawAngle : rawAngle);
              gsap.set(boatRef.current, { rotation: clamped });
            }
          },
        },
        0
      );

      tl.to(
        boatRef.current,
        {
          rotation: 0,
          duration: 0.25,
          ease: 'power2.out',
        },
        totalDuration - 0.25
      );
    }

    tl.call(
      () => {
        if (!settledFired) {
          settledFired = true;
          markSettled(target);
        }
      },
      null,
      totalDuration * 0.7
    );

    tl.call(
      () => {
        if (!unlockedFired) {
          unlockedFired = true;
          unlock();
        }
      },
      null,
      totalDuration * 0.85
    );

    return undefined;
  }, [target, flushCamera, snapBoatToDock, markSettled, unlock]);

  const contactEmail = LINKS.email.replace(/^mailto:/i, '');

  return (
    <>
      <Sea wave1Ref={wave1Ref} wave2Ref={wave2Ref} isletsRef={isletsRef} />

      <div
        ref={worldRef}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: '9600px',
          height: '1200px',
          transformOrigin: '0 0',
          willChange: 'transform',
        }}
        className="pointer-events-none z-0"
      >
        {CHAPTERS.map((chapter) => {
          const isNear =
            Math.abs(chapter.index - settled) <= 1 ||
            Math.abs(chapter.index - target) <= 1;

          if (chapter.type === 'island') {
            return (
              <Island
                key={chapter.id}
                island={chapter}
                isTraveling={locked}
                isVisible={!locked || isNear}
              />
            );
          }

          const hintText = chapter.hint;

          return (
            <div
              key={chapter.id}
              data-sea-label={chapter.id}
              style={{
                position: 'absolute',
                left: `${chapter.cx - 260}px`,
                top: `${chapter.cy - 265}px`,
                width: '520px',
                visibility: !locked || isNear ? 'visible' : 'hidden',
              }}
              className="pointer-events-none select-none text-center"
            >
              <p className="text-6xl font-bold tracking-tight text-white/90 md:text-5xl">
                {chapter.label}
              </p>
              <p className="mt-3 font-mono text-[24px] tracking-wide text-white/75 md:mt-2 md:text-sm md:text-white/60">
                {hintText}
              </p>
              {chapter.id === 'contact' && contactEmail && (
                <p className="mt-1.5 font-mono text-[20px] tracking-wide text-white/50 md:text-xs">
                  {contactEmail}
                </p>
              )}
            </div>
          );
        })}

        <Boat ref={boatRef} flipRef={flipRef} isTraveling={locked} />
      </div>
    </>
  );
}
