import { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import Matter from 'matter-js';
import { Download, Github, Linkedin, Mail } from 'lucide-react';
import { gsap } from '../lib/gsap';
import { CHAPTER_CONTENT } from '../data/content';
import { LINKS } from '../data/links';
import { useChapter } from '../lib/ChapterContext';
import { mulberry32 } from '../lib/seeded';
import {
  buildWalls,
  clampBodyToBounds,
  computeFlickVelocity,
  getPlayBounds,
} from '../lib/physics';

const CONTACT_ITEMS = [
  {
    id: 'email',
    label: 'Email',
    href: LINKS.email,
    icon: Mail,
    external: false,
    download: false,
  },
  {
    id: 'github',
    label: 'GitHub',
    href: LINKS.github,
    icon: Github,
    external: true,
    download: false,
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    href: LINKS.linkedin,
    icon: Linkedin,
    external: true,
    download: false,
  },
  {
    id: 'resume',
    label: 'Resume',
    href: LINKS.resume,
    icon: Download,
    external: false,
    download: true,
  },
];

const ACCENT_CHIP_INDICES = new Set([0, 3, 8]);

export default function FloatLayer() {
  const { settled, target, locked } = useChapter();
  const prefersReducedMotion = useReducedMotion();

  const isStack = settled === 2 && target === 2 && !locked;
  const isContact = settled === 4 && target === 4 && !locked;
  const activeMode = isStack ? 'stack' : isContact ? 'contact' : null;

  const [visible, setVisible] = useState(false);
  const itemRefs = useRef([]);
  const physicsRef = useRef({
    engine: null,
    walls: [],
    items: [],
    bounds: null,
    dragConstraint: null,
    dragMeta: null,
    activePointerId: null,
  });

  const phases = useMemo(() => {
    const rand = mulberry32(777);
    return Array.from({ length: 12 }, () => ({
      px: rand() * Math.PI * 2,
      py: rand() * Math.PI * 2,
      sx: 0.7 + rand() * 0.6,
      sy: 0.7 + rand() * 0.6,
    }));
  }, []);

  useEffect(() => {
    if (!activeMode) {
      setVisible(false);
      return undefined;
    }

    const fadeTimer = setTimeout(() => setVisible(true), 20);

    if (prefersReducedMotion) {
      return () => clearTimeout(fadeTimer);
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const bounds = getPlayBounds(w, h);
    const engine = Matter.Engine.create({
      gravity: { x: 0, y: 0 },
      enableSleeping: false,
    });
    const walls = buildWalls(bounds);
    Matter.Composite.add(engine.world, walls);

    const rand = mulberry32(activeMode === 'stack' ? 2026 : 4048);
    const count =
      activeMode === 'stack'
        ? CHAPTER_CONTENT.stack.chips.length
        : CONTACT_ITEMS.length;
    const items = [];

    const centerX = (bounds.left + bounds.right) / 2;
    const centerY = (bounds.top + bounds.bottom) / 2;

    for (let i = 0; i < count; i += 1) {
      const el = itemRefs.current[i];
      if (!el) continue;

      const itemW = el.offsetWidth || (activeMode === 'contact' ? 88 : 110);
      const itemH = el.offsetHeight || (activeMode === 'contact' ? 88 : 36);
      const halfW = itemW / 2;
      const halfH = itemH / 2;

      const edge = i % 4;
      let startX = centerX;
      let startY = centerY;
      if (edge === 0) {
        startX = bounds.left + halfW + 16 + rand() * Math.max(20, bounds.width - itemW - 32);
        startY = bounds.top + halfH + 14;
      } else if (edge === 1) {
        startX = bounds.right - halfW - 14;
        startY = bounds.top + halfH + 16 + rand() * Math.max(20, bounds.height - itemH - 32);
      } else if (edge === 2) {
        startX = bounds.left + halfW + 16 + rand() * Math.max(20, bounds.width - itemW - 32);
        startY = bounds.bottom - halfH - 14;
      } else {
        startX = bounds.left + halfW + 14;
        startY = bounds.top + halfH + 16 + rand() * Math.max(20, bounds.height - itemH - 32);
      }

      const body =
        activeMode === 'contact'
          ? Matter.Bodies.circle(startX, startY, halfW, {
              frictionAir: 0.035,
              restitution: 0.55,
              density: 0.002,
            })
          : Matter.Bodies.rectangle(startX, startY, itemW, itemH, {
              chamfer: { radius: 6 },
              frictionAir: 0.035,
              restitution: 0.55,
              density: 0.002,
            });

      const toCenterX = centerX - startX + (rand() * 2 - 1) * 80;
      const toCenterY = centerY - startY + (rand() * 2 - 1) * 60;
      const mag = Math.hypot(toCenterX, toCenterY) || 1;
      const speed = 2.2 + rand() * 1.4;
      Matter.Body.setVelocity(body, {
        x: (toCenterX / mag) * speed,
        y: (toCenterY / mag) * speed,
      });

      Matter.Composite.add(engine.world, body);
      items.push({ el, body, w: itemW, h: itemH, halfW, halfH, index: i });
    }

    physicsRef.current = {
      engine,
      walls,
      items,
      bounds,
      dragConstraint: null,
      dragMeta: null,
      activePointerId: null,
    };

    let simTime = 0;
    let accumulator = 0;
    const FIXED_STEP = 1000 / 60;

    const tick = (_time, deltaRatio) => {
      const dtMs = Math.min(50, Math.max(4, deltaRatio || FIXED_STEP));
      accumulator += dtMs;
      simTime += dtMs * 0.001;

      while (accumulator >= FIXED_STEP) {
        for (let i = 0; i < items.length; i += 1) {
          const { body } = items[i];
          const ph = phases[i % phases.length];
          const fx = Math.sin(simTime * ph.sx + ph.px) * 0.00018;
          const fy = Math.cos(simTime * ph.sy + ph.py) * 0.00022;
          Matter.Body.applyForce(body, body.position, { x: fx, y: fy });
        }
        Matter.Engine.update(engine, FIXED_STEP);
        accumulator -= FIXED_STEP;
      }

      for (let i = 0; i < items.length; i += 1) {
        const { el, body, w: iw, h: ih } = items[i];
        const x = (body.position.x - iw / 2).toFixed(2);
        const y = (body.position.y - ih / 2).toFixed(2);
        const angle = body.angle.toFixed(4);
        el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${angle}rad)`;
      }
    };

    gsap.ticker.add(tick);

    const handleResize = () => {
      const nextBounds = getPlayBounds(window.innerWidth, window.innerHeight);
      const st = physicsRef.current;
      if (!st.engine) return;
      Matter.Composite.remove(st.engine.world, st.walls);
      const nextWalls = buildWalls(nextBounds);
      Matter.Composite.add(st.engine.world, nextWalls);
      st.walls = nextWalls;
      st.bounds = nextBounds;
      for (const item of st.items) {
        clampBodyToBounds(item.body, nextBounds, item.halfW, item.halfH);
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(fadeTimer);
      gsap.ticker.remove(tick);
      window.removeEventListener('resize', handleResize);
      Matter.World.clear(engine.world, false);
      Matter.Engine.clear(engine);
      physicsRef.current = {
        engine: null,
        walls: [],
        items: [],
        bounds: null,
        dragConstraint: null,
        dragMeta: null,
        activePointerId: null,
      };
    };
  }, [activeMode, prefersReducedMotion, phases]);

  const handlePointerDown = (index, event) => {
    event.stopPropagation();
    const st = physicsRef.current;
    if (!st.engine || prefersReducedMotion) return;

    const item = st.items[index];
    if (!item) return;

    event.currentTarget.setPointerCapture(event.pointerId);

    const now = performance.now();
    const pt = { x: event.clientX, y: event.clientY };

    if (st.dragConstraint) {
      Matter.Composite.remove(st.engine.world, st.dragConstraint);
    }

    const constraint = Matter.Constraint.create({
      pointA: pt,
      bodyB: item.body,
      stiffness: 0.2,
      damping: 0.1,
      length: 0,
    });
    Matter.Composite.add(st.engine.world, constraint);

    st.dragConstraint = constraint;
    st.activePointerId = event.pointerId;
    st.dragMeta = {
      index,
      startX: pt.x,
      startY: pt.y,
      startTime: now,
      moved: false,
      wasDrag: false,
      history: [{ x: pt.x, y: pt.y, t: now }],
    };
  };

  const handlePointerMove = (event) => {
    event.stopPropagation();
    const st = physicsRef.current;
    if (!st.dragConstraint || st.activePointerId !== event.pointerId) return;

    const pt = { x: event.clientX, y: event.clientY };
    st.dragConstraint.pointA = pt;

    if (st.dragMeta) {
      const dist = Math.hypot(
        pt.x - st.dragMeta.startX,
        pt.y - st.dragMeta.startY
      );
      if (dist >= 6) {
        st.dragMeta.moved = true;
      }
      st.dragMeta.history.push({ x: pt.x, y: pt.y, t: performance.now() });
      if (st.dragMeta.history.length > 12) {
        st.dragMeta.history.shift();
      }
    }
  };

  const releaseDrag = (event) => {
    event.stopPropagation();
    const st = physicsRef.current;
    if (!st.engine || !st.dragConstraint || st.activePointerId !== event.pointerId) {
      return;
    }

    Matter.Composite.remove(st.engine.world, st.dragConstraint);
    const meta = st.dragMeta;
    if (meta) {
      const item = st.items[meta.index];
      const elapsed = performance.now() - meta.startTime;
      meta.wasDrag = meta.moved || elapsed >= 300;
      if (item) {
        const vel = computeFlickVelocity(meta.history);
        Matter.Body.setVelocity(item.body, vel);
      }
    }

    st.dragConstraint = null;
    st.activePointerId = null;
  };

  const handleBubbleClick = (event) => {
    const meta = physicsRef.current.dragMeta;
    if (meta && meta.wasDrag) {
      event.preventDefault();
      meta.wasDrag = false;
    }
  };

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

  return (
    <>
      <ul className="sr-only">
        {CHAPTER_CONTENT.stack.chips.map((skill) => (
          <li key={skill}>{skill}</li>
        ))}
        {CONTACT_ITEMS.map((item) => (
          <li key={item.id}>
            <a
              href={item.href}
              target={item.external ? '_blank' : undefined}
              rel={item.external ? 'noopener noreferrer' : undefined}
              download={item.download || undefined}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>

      {activeMode === 'stack' && prefersReducedMotion && (
        <div className="pointer-events-auto fixed inset-x-4 top-1/2 flex -translate-y-1/2 flex-wrap items-center justify-center gap-3">
          {CHAPTER_CONTENT.stack.chips.map((skill, i) => {
            const isAccent = ACCENT_CHIP_INDICES.has(i);
            return (
              <div
                key={skill}
                data-chip=""
                className={`no-nav chip-pins relative rounded-md border px-3.5 py-2 font-mono text-xs ${
                  isAccent
                    ? 'border-accent bg-accent text-white'
                    : 'border-border bg-[#111111] text-text'
                }`}
              >
                {skill}
              </div>
            );
          })}
        </div>
      )}

      {activeMode === 'stack' && !prefersReducedMotion && (
        <div
          className={`pointer-events-none fixed inset-0 transition-opacity duration-300 ${
            visible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {CHAPTER_CONTENT.stack.chips.map((skill, i) => {
            const isAccent = ACCENT_CHIP_INDICES.has(i);
            return (
              <div
                key={skill}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                data-chip=""
                onPointerDown={(e) => handlePointerDown(i, e)}
                onPointerMove={handlePointerMove}
                onPointerUp={releaseDrag}
                onPointerCancel={releaseDrag}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                style={{ touchAction: 'none' }}
                className={`no-nav chip-pins pointer-events-auto absolute left-0 top-0 cursor-grab select-none rounded-md border px-3.5 py-2 font-mono text-xs active:cursor-grabbing ${
                  isAccent
                    ? 'border-accent bg-accent text-white'
                    : 'border-border bg-[#111111] text-text'
                }`}
              >
                {skill}
              </div>
            );
          })}
        </div>
      )}

      {activeMode === 'contact' && prefersReducedMotion && (
        <div className="pointer-events-auto fixed inset-x-4 top-1/2 flex -translate-y-1/2 flex-wrap items-center justify-center gap-4">
          {CONTACT_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.id}
                data-bubble=""
                href={item.href}
                target={item.external ? '_blank' : undefined}
                rel={item.external ? 'noopener noreferrer' : undefined}
                download={item.download || undefined}
                aria-label={item.label}
                className={`no-nav flex h-[76px] w-[76px] flex-col items-center justify-center gap-1 rounded-full border border-border bg-[#111111] text-text transition-colors hover:border-accent sm:h-24 sm:w-24 ${focusRing}`}
              >
                <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
                <span className="font-mono text-[10px] tracking-wide">
                  {item.label}
                </span>
              </a>
            );
          })}
        </div>
      )}

      {activeMode === 'contact' && !prefersReducedMotion && (
        <div
          className={`pointer-events-none fixed inset-0 transition-opacity duration-300 ${
            visible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {CONTACT_ITEMS.map((item, i) => {
            const Icon = item.icon;
            return (
              <a
                key={item.id}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                data-bubble=""
                href={item.href}
                target={item.external ? '_blank' : undefined}
                rel={item.external ? 'noopener noreferrer' : undefined}
                download={item.download || undefined}
                aria-label={item.label}
                onPointerDown={(e) => handlePointerDown(i, e)}
                onPointerMove={handlePointerMove}
                onPointerUp={releaseDrag}
                onPointerCancel={releaseDrag}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onClick={handleBubbleClick}
                style={{ touchAction: 'none' }}
                className={`no-nav pointer-events-auto absolute left-0 top-0 flex h-[76px] w-[76px] cursor-grab select-none flex-col items-center justify-center gap-1 rounded-full border border-border bg-[#111111] text-text transition-colors hover:border-accent active:cursor-grabbing sm:h-24 sm:w-24 ${focusRing}`}
              >
                <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
                <span className="font-mono text-[10px] tracking-wide">
                  {item.label}
                </span>
              </a>
            );
          })}
        </div>
      )}
    </>
  );
}
