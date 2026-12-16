import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { gsap } from '../lib/gsap';
import { ISLANDS } from '../data/world';
import { useChapter } from '../lib/ChapterContext';
import Sea from './Sea';
import Island from './Island';
import Boat from './Boat';

function getViewportLayout() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const isDesktop = w >= 768;
  const anchorX = isDesktop ? w * 0.36 : w * 0.5;
  const anchorY = isDesktop ? h * 0.55 : h * 0.36;
  const baseZoom = Math.min(1.1, Math.max(0.55, w / 1280));
  return { anchorX, anchorY, baseZoom };
}

function clampBoatAngle(deg) {
  return Math.max(-30, Math.min(30, deg));
}

export default function World() {
  const { target, locked, unlock, markSettled, initialIndex } = useChapter();

  const worldRef = useRef(null);
  const wave1Ref = useRef(null);
  const wave2Ref = useRef(null);
  const boatRef = useRef(null);
  const flipRef = useRef(null);

  const initialIsland = ISLANDS[initialIndex] ?? ISLANDS[0];
  const cameraRef = useRef({
    fx: initialIsland.cx,
    fy: initialIsland.cy,
    s: 1,
  });
  const prevTargetRef = useRef(initialIndex);

  const applyCamera = useCallback(() => {
    const worldEl = worldRef.current;
    if (!worldEl) return;

    const { anchorX, anchorY } = getViewportLayout();
    const { fx, fy, s } = cameraRef.current;
    const tx = anchorX - fx * s;
    const ty = anchorY - fy * s;

    worldEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s})`;

    if (wave1Ref.current) {
      wave1Ref.current.style.backgroundPosition = `${tx * 0.5}px ${ty * 0.5}px`;
    }
    if (wave2Ref.current) {
      wave2Ref.current.style.backgroundPosition = `${tx * 0.75}px ${ty * 0.75}px`;
    }
  }, []);

  const snapBoatToDock = useCallback((island) => {
    if (!boatRef.current) return;
    gsap.set(boatRef.current, {
      x: island.dock.x,
      y: island.dock.y,
      rotation: 0,
    });
    if (flipRef.current) {
      gsap.set(flipRef.current, { scaleX: 1 });
    }
  }, []);

  useEffect(() => {
    const { baseZoom } = getViewportLayout();
    const startIsland = ISLANDS[prevTargetRef.current] ?? ISLANDS[0];
    cameraRef.current = {
      fx: startIsland.cx,
      fy: startIsland.cy,
      s: baseZoom,
    };
    applyCamera();
    snapBoatToDock(startIsland);

    const handleResize = () => {
      const { baseZoom: nextZoom } = getViewportLayout();
      const currentIsland = ISLANDS[prevTargetRef.current] ?? ISLANDS[0];
      cameraRef.current.fx = currentIsland.cx;
      cameraRef.current.fy = currentIsland.cy;
      cameraRef.current.s = nextZoom;
      applyCamera();
      snapBoatToDock(currentIsland);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [applyCamera, snapBoatToDock]);

  useLayoutEffect(() => {
    const fromIndex = prevTargetRef.current;
    if (fromIndex === target) return undefined;

    const fromIsland = ISLANDS[fromIndex] ?? ISLANDS[0];
    const toIsland = ISLANDS[target] ?? ISLANDS[0];
    const { baseZoom } = getViewportLayout();

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    if (reducedMotion) {
      cameraRef.current = {
        fx: toIsland.cx,
        fy: toIsland.cy,
        s: baseZoom,
      };
      applyCamera();
      snapBoatToDock(toIsland);
      prevTargetRef.current = target;
      markSettled(target);
      unlock();
      return undefined;
    }

    const distance = Math.abs(target - fromIndex);
    const dipRatio = Math.max(0.35, 0.62 - Math.max(0, distance - 1) * 0.08);
    const dipZoom = baseZoom * dipRatio;

    const p0 = boatRef.current
      ? {
          x: Number(gsap.getProperty(boatRef.current, 'x')) || fromIsland.dock.x,
          y: Number(gsap.getProperty(boatRef.current, 'y')) || fromIsland.dock.y,
        }
      : fromIsland.dock;
    const p3 = toIsland.dock;
    const seaFloorY = Math.max(p0.y, p3.y) + 140;
    const dx = p3.x - p0.x;
    const c1 = { x: p0.x + dx * 0.3, y: seaFloorY };
    const c2 = { x: p0.x + dx * 0.7, y: seaFloorY };

    const pathD = `M ${p0.x} ${p0.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p3.x} ${p3.y}`;
    const movingLeft = dx < 0;

    let settledFired = false;
    let unlockedFired = false;

    const ctx = gsap.context(() => {
      const totalDuration = 1.3;
      const halfDuration = totalDuration * 0.5;

      const tl = gsap.timeline({
        onComplete: () => {
          prevTargetRef.current = target;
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

      tl.to(
        cameraRef.current,
        {
          fx: toIsland.cx,
          fy: toIsland.cy,
          duration: totalDuration,
          ease: 'power3.inOut',
          onUpdate: applyCamera,
        },
        0
      );

      tl.to(
        cameraRef.current,
        {
          s: dipZoom,
          duration: halfDuration,
          ease: 'power2.out',
          onUpdate: applyCamera,
        },
        0
      );

      tl.to(
        cameraRef.current,
        {
          s: baseZoom,
          duration: halfDuration,
          ease: 'power2.inOut',
          onUpdate: applyCamera,
        },
        halfDuration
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
              path: pathD,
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
          prevTargetRef.current = target;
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
        totalDuration * 0.8
      );
    });

    return () => {
      ctx.revert();
    };
  }, [target, applyCamera, snapBoatToDock, markSettled, unlock]);

  return (
    <>
      <Sea wave1Ref={wave1Ref} wave2Ref={wave2Ref} />

      <div
        ref={worldRef}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: '7600px',
          height: '1200px',
          transformOrigin: '0 0',
          willChange: 'transform',
        }}
        className="pointer-events-none z-0"
      >
        {ISLANDS.map((island) => (
          <Island key={island.id} island={island} />
        ))}
        <Boat ref={boatRef} flipRef={flipRef} isTraveling={locked} />
      </div>

      <div
        id="physics-layer"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20"
      />
    </>
  );
}
