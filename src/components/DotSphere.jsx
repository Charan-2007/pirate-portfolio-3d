import { useEffect, useRef } from 'react';

const ACCENT_COLOR = '124, 92, 255';
const LERP_FACTOR = 0.08;
const REPEL_RADIUS = 140;
const MAX_PUSH = 36;
const ROTATION_SPEED = 0.0018;

function createFibonacciPoints(count) {
  const points = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;

    points.push({
      x: Math.cos(theta) * radiusAtY,
      y,
      z: Math.sin(theta) * radiusAtY,
      dx: 0,
      dy: 0,
      isAccent: i % 12 === 0,
    });
  }

  return points;
}

export default function DotSphere({ heroRef }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const hero = heroRef?.current;
    if (!canvas || !hero) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let angleY = 0;
    let rafId = null;
    let isHeroVisible = true;
    let isDocHidden = document.hidden;

    let points = createFibonacciPoints(window.innerWidth < 640 ? 450 : 900);

    const targetPointer = { x: 0, y: 0, active: false };
    const smoothPointer = { x: 0, y: 0 };

    const updateCanvasSize = () => {
      const container = canvas.parentElement;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      width = Math.max(0, rect.width);
      height = Math.max(0, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const desiredCount = window.innerWidth < 640 ? 450 : 900;
      if (points.length !== desiredCount) {
        points = createFibonacciPoints(desiredCount);
      }
    };

    const drawFrame = () => {
      if (width === 0 || height === 0) return;

      ctx.clearRect(0, 0, width, height);

      const isMobile = width < 768;
      const centerX = isMobile ? width * 0.5 : width * 0.7;
      const centerY = height * 0.5;
      const sphereRadius = isMobile
        ? Math.min(width * 0.42, height * 0.34, 210)
        : Math.min(width * 0.28, height * 0.36, 280);
      const fov = sphereRadius * 2.8;
      const baseAlphaScale = isMobile ? 0.38 : 1;

      if (!reducedMotion) {
        if (targetPointer.active) {
          smoothPointer.x += (targetPointer.x - smoothPointer.x) * LERP_FACTOR;
          smoothPointer.y += (targetPointer.y - smoothPointer.y) * LERP_FACTOR;
        }
        angleY += ROTATION_SPEED;
      }

      const cosY = Math.cos(angleY);
      const sinY = Math.sin(angleY);

      for (let i = 0; i < points.length; i += 1) {
        const p = points[i];

        const rx = p.x * cosY - p.z * sinY;
        const rz = p.x * sinY + p.z * cosY;
        const ry = p.y;

        const z3d = rz * sphereRadius;
        const perspective = fov / (fov - z3d);

        const baseX = centerX + rx * sphereRadius * perspective;
        const baseY = centerY + ry * sphereRadius * perspective;

        if (!reducedMotion) {
          let targetDx = 0;
          let targetDy = 0;

          if (targetPointer.active) {
            const vx = baseX - smoothPointer.x;
            const vy = baseY - smoothPointer.y;
            const distSq = vx * vx + vy * vy;

            if (distSq < REPEL_RADIUS * REPEL_RADIUS && distSq > 0.001) {
              const dist = Math.sqrt(distSq);
              const strength = (1 - dist / REPEL_RADIUS) * MAX_PUSH;
              targetDx = (vx / dist) * strength;
              targetDy = (vy / dist) * strength;
            }
          }

          p.dx += (targetDx - p.dx) * LERP_FACTOR;
          p.dy += (targetDy - p.dy) * LERP_FACTOR;
        }

        const drawX = baseX + (reducedMotion ? 0 : p.dx);
        const drawY = baseY + (reducedMotion ? 0 : p.dy);

        const depthNorm = (rz + 1) * 0.5;
        const dotSize = (0.8 + depthNorm * 1.45) * perspective;
        const alpha = (0.08 + depthNorm * 0.34) * baseAlphaScale;

        ctx.beginPath();
        ctx.arc(drawX, drawY, Math.max(0.5, dotSize), 0, Math.PI * 2);
        if (p.isAccent) {
          ctx.fillStyle = `rgba(${ACCENT_COLOR}, ${Math.min(0.85, alpha * 1.85)})`;
        } else {
          ctx.fillStyle = `rgba(237, 237, 237, ${alpha})`;
        }
        ctx.fill();
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = () => {
      if (reducedMotion || !isHeroVisible || isDocHidden) {
        rafId = null;
        return;
      }
      drawFrame();
      rafId = requestAnimationFrame(tick);
    };

    const syncPlayback = () => {
      if (reducedMotion) {
        stopLoop();
        drawFrame();
        return;
      }

      if (isHeroVisible && !isDocHidden && rafId === null) {
        rafId = requestAnimationFrame(tick);
      } else if ((!isHeroVisible || isDocHidden) && rafId !== null) {
        stopLoop();
      }
    };

    const handlePointerMove = (event) => {
      if (reducedMotion) return;
      const rect = hero.getBoundingClientRect();
      const nextX = event.clientX - rect.left;
      const nextY = event.clientY - rect.top;

      if (!targetPointer.active) {
        smoothPointer.x = nextX;
        smoothPointer.y = nextY;
      }

      targetPointer.x = nextX;
      targetPointer.y = nextY;
      targetPointer.active = true;
    };

    const handlePointerLeave = () => {
      targetPointer.active = false;
    };

    const handleVisibilityChange = () => {
      isDocHidden = document.hidden;
      syncPlayback();
    };

    const handleMotionChange = (event) => {
      reducedMotion = event.matches;
      syncPlayback();
    };

    updateCanvasSize();
    drawFrame();

    const resizeObserver = new ResizeObserver(() => {
      updateCanvasSize();
      if (reducedMotion) {
        drawFrame();
      }
    });

    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        if (entries.length > 0) {
          isHeroVisible = entries[0].isIntersecting;
          syncPlayback();
        }
      },
      { threshold: 0 }
    );
    intersectionObserver.observe(hero);

    hero.addEventListener('pointermove', handlePointerMove, { passive: true });
    hero.addEventListener('pointerleave', handlePointerLeave);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery.addEventListener('change', handleMotionChange);

    syncPlayback();

    return () => {
      stopLoop();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      hero.removeEventListener('pointermove', handlePointerMove);
      hero.removeEventListener('pointerleave', handlePointerLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, [heroRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none block h-full w-full"
    />
  );
}
