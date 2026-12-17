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
  buildTitleObstacle,
  buildWalls,
  clampBodyToBounds,
  computeClusterAnchors,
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
    glow: 'rgba(124, 92, 255, 0.3)',
    dot: '#7C5CFF',
  },
  {
    id: 'github',
    label: 'GitHub',
    href: LINKS.github,
    icon: Github,
    external: true,
    download: false,
    glow: 'rgba(255, 255, 255, 0.2)',
    dot: '#EDEDED',
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    href: LINKS.linkedin,
    icon: Linkedin,
    external: true,
    download: false,
    glow: 'rgba(59, 130, 246, 0.3)',
    dot: '#3B82F6',
  },
  {
    id: 'resume',
    label: 'Resume',
    href: LINKS.resume,
    icon: Download,
    external: false,
    download: true,
    glow: 'rgba(63, 184, 175, 0.3)',
    dot: '#3FB8AF',
  },
];

const ACCENT_CHIP_INDICES = new Set([0, 3, 8]);
const CHIP_DOT_COLORS = ['#7C5CFF', '#3FB8AF', '#E2684A', '#5BAF7A'];
const REPEL_RADIUS = 130;

export default function FloatLayer() {
  const { settled, target, locked } = useChapter();
  const prefersReducedMotion = useReducedMotion();

  const isStack = settled === 2 && target === 2 && !locked;
  const isContact = settled === 4 && target === 4 && !locked;
  const activeMode = isStack ? 'stack' : isContact ? 'contact' : null;

  const [visible, setVisible] = useState(false);
  const itemRefs = useRef([]);
  const pointerRef = useRef({ x: 0, y: 0, active: false, down: false });
  const canHoverRef = useRef(false);
  const physicsRef = useRef({
    engine: null,
    walls: [],
    titleBody: null,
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
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const syncHover = () => {
      canHoverRef.current = mq.matches;
      if (!mq.matches) pointerRef.current.active = false;
    };
    syncHover();
    mq.addEventListener('change', syncHover);

    const handleWindowPointerMove = (event) => {
      if (!canHoverRef.current) return;
      pointerRef.current.x = event.clientX;
      pointerRef.current.y = event.clientY;
      pointerRef.current.active = true;
    };
    const handleWindowPointerLeave = () => {
      pointerRef.current.active = false;
    };
    const handleWindowPointerDown = () => {
      pointerRef.current.down = true;
    };
    const handleWindowPointerUp = () => {
      pointerRef.current.down = false;
    };

    window.addEventListener('pointermove', handleWindowPointerMove, {
      passive: true,
    });
    window.addEventListener('pointerleave', handleWindowPointerLeave);
    window.addEventListener('pointerdown', handleWindowPointerDown, {
      passive: true,
    });
    window.addEventListener('pointerup', handleWindowPointerUp, {
      passive: true,
    });
    window.addEventListener('pointercancel', handleWindowPointerUp, {
      passive: true,
    });

    return () => {
      mq.removeEventListener('change', syncHover);
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerleave', handleWindowPointerLeave);
      window.removeEventListener('pointerdown', handleWindowPointerDown);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
    };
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
    const isMobile = w < 640;
    const bounds = getPlayBounds(w, h);
    const engine = Matter.Engine.create({
      gravity: { x: 0, y: 0 },
      enableSleeping: false,
    });
    const walls = buildWalls(bounds);
    Matter.Composite.add(engine.world, walls);

    const titleEl = document.querySelector(`[data-sea-label="${activeMode}"]`);
    const titleRect = titleEl ? titleEl.getBoundingClientRect() : null;
    const titleBody = buildTitleObstacle(titleRect);
    if (titleBody) {
      Matter.Composite.add(engine.world, titleBody);
    }

    const count =
      activeMode === 'stack'
        ? CHAPTER_CONTENT.stack.chips.length
        : CONTACT_ITEMS.length;
    const anchors = computeClusterAnchors(count, bounds, titleRect, isMobile);
    const rand = mulberry32(activeMode === 'stack' ? 2026 : 4048);
    const items = [];

    for (let i = 0; i < count; i += 1) {
      const el = itemRefs.current[i];
      if (!el) continue;

      const itemW = el.offsetWidth || (activeMode === 'contact' ? 112 : 120);
      const itemH = el.offsetHeight || (activeMode === 'contact' ? 112 : 44);
      const halfW = itemW / 2;
      const halfH = itemH / 2;
      const anchor = anchors[i];

      const startX = anchor.x + (rand() * 2 - 1) * 28;
      const startY = anchor.y + (rand() * 2 - 1) * 20;

      const body =
        activeMode === 'contact'
          ? Matter.Bodies.circle(startX, startY, halfW, {
              frictionAir: 0.02,
              restitution: 0.7,
              density: 0.002,
            })
          : Matter.Bodies.rectangle(startX, startY, itemW, itemH, {
              chamfer: { radius: 10 },
              frictionAir: 0.02,
              restitution: 0.7,
              density: 0.002,
            });

      Matter.Body.setVelocity(body, {
        x: (rand() * 2 - 1) * 1.2,
        y: (rand() * 2 - 1) * 1.2,
      });

      Matter.Composite.add(engine.world, body);
      items.push({
        el,
        body,
        w: itemW,
        h: itemH,
        halfW,
        halfH,
        anchor,
        index: i,
      });
    }

    physicsRef.current = {
      engine,
      walls,
      titleBody,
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

      const ptr = pointerRef.current;
      const st = physicsRef.current;
      const isDragging = st.dragConstraint !== null;

      while (accumulator >= FIXED_STEP) {
        for (let i = 0; i < items.length; i += 1) {
          const { body, anchor } = items[i];
          const ph = phases[i % phases.length];
          const m = body.mass;

          // Gentle anchor spring so cluster holds without preventing throws
          const sx = (anchor.x - body.position.x) * 0.000008 * m;
          const sy = (anchor.y - body.position.y) * 0.000008 * m;

          // Subtle buoyancy bob
          const bx = Math.sin(simTime * ph.sx + ph.px) * 0.000025 * m;
          const by = Math.cos(simTime * ph.sy + ph.py) * 0.00003 * m;

          let rx = 0;
          let ry = 0;
          if (canHoverRef.current && ptr.active && !ptr.down && !isDragging) {
            const dx = body.position.x - ptr.x;
            const dy = body.position.y - ptr.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < REPEL_RADIUS * REPEL_RADIUS) {
              if (distSq > 1) {
                const dist = Math.sqrt(distSq);
                const strength = (1 - dist / REPEL_RADIUS) * 0.065 * m;
                rx = (dx / dist) * strength;
                ry = (dy / dist) * strength;
              } else {
                const fallbackAngle = i * 1.3 + 0.4;
                rx = Math.cos(fallbackAngle) * 0.065 * m;
                ry = (dy >= 0 ? 1 : -1) * Math.sin(fallbackAngle) * 0.065 * m;
              }
            }
          }

          Matter.Body.applyForce(body, body.position, {
            x: sx + bx + rx,
            y: sy + by + ry,
          });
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
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      const nextBounds = getPlayBounds(nw, nh);
      const st = physicsRef.current;
      if (!st.engine) return;

      Matter.Composite.remove(st.engine.world, st.walls);
      const nextWalls = buildWalls(nextBounds);
      Matter.Composite.add(st.engine.world, nextWalls);
      st.walls = nextWalls;
      st.bounds = nextBounds;

      if (st.titleBody) {
        Matter.Composite.remove(st.engine.world, st.titleBody);
        st.titleBody = null;
      }
      const nextTitleEl = document.querySelector(`[data-sea-label="${activeMode}"]`);
      const nextTitleRect = nextTitleEl ? nextTitleEl.getBoundingClientRect() : null;
      const nextTitleBody = buildTitleObstacle(nextTitleRect);
      if (nextTitleBody) {
        Matter.Composite.add(st.engine.world, nextTitleBody);
        st.titleBody = nextTitleBody;
      }

      const nextAnchors = computeClusterAnchors(
        st.items.length,
        nextBounds,
        nextTitleRect,
        nw < 640
      );
      for (let i = 0; i < st.items.length; i += 1) {
        const item = st.items[i];
        item.anchor = nextAnchors[i] ?? item.anchor;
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
        titleBody: null,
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

    const now = performance.now();
    const pt = { x: event.clientX, y: event.clientY };

    if (st.dragConstraint) {
      Matter.Composite.remove(st.engine.world, st.dragConstraint);
      st.dragConstraint = null;
    }

    if (activeMode === 'stack') {
      event.currentTarget.setPointerCapture?.(event.pointerId);
      const constraint = Matter.Constraint.create({
        pointA: pt,
        bodyB: item.body,
        stiffness: 0.2,
        damping: 0.1,
        length: 0,
      });
      Matter.Composite.add(st.engine.world, constraint);
      st.dragConstraint = constraint;
    }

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
    const st = physicsRef.current;
    if (!st.engine || st.activePointerId !== event.pointerId || !st.dragMeta) return;
    event.stopPropagation();

    const pt = { x: event.clientX, y: event.clientY };
    const dist = Math.hypot(
      pt.x - st.dragMeta.startX,
      pt.y - st.dragMeta.startY
    );

    if (dist >= 6 && !st.dragMeta.moved) {
      st.dragMeta.moved = true;
      if (!st.dragConstraint) {
        const item = st.items[st.dragMeta.index];
        if (item) {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          const constraint = Matter.Constraint.create({
            pointA: pt,
            bodyB: item.body,
            stiffness: 0.2,
            damping: 0.1,
            length: 0,
          });
          Matter.Composite.add(st.engine.world, constraint);
          st.dragConstraint = constraint;
        }
      }
    }

    if (st.dragConstraint) {
      st.dragConstraint.pointA = pt;
    }

    st.dragMeta.history.push({ x: pt.x, y: pt.y, t: performance.now() });
    if (st.dragMeta.history.length > 12) {
      st.dragMeta.history.shift();
    }
  };

  const releaseDrag = (event) => {
    event.stopPropagation();
    const st = physicsRef.current;
    if (!st.engine || st.activePointerId !== event.pointerId) {
      return;
    }

    if (st.dragConstraint) {
      Matter.Composite.remove(st.engine.world, st.dragConstraint);
      st.dragConstraint = null;
    }

    const meta = st.dragMeta;
    if (meta) {
      const item = st.items[meta.index];
      const elapsed = performance.now() - meta.startTime;
      meta.wasDrag = meta.moved || elapsed >= 300;
      if (item) {
        if (meta.moved) {
          const vel = computeFlickVelocity(meta.history, 1.4, 28);
          Matter.Body.setVelocity(item.body, vel);
        } else if (activeMode === 'stack') {
          const dx = item.body.position.x - event.clientX;
          const dy = item.body.position.y - event.clientY;
          const mag = Math.hypot(dx, dy) || 1;
          Matter.Body.setVelocity(item.body, {
            x: (dx / mag) * 5,
            y: (dy / mag) * 5,
          });
        }
      }
    }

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

  const renderChipInner = (skill, i) => {
    const isAccent = ACCENT_CHIP_INDICES.has(i);
    const dotColor = isAccent
      ? '#EDEDED'
      : CHIP_DOT_COLORS[i % CHIP_DOT_COLORS.length];

    return (
      <div
        style={{
          background: isAccent
            ? 'linear-gradient(145deg, #7C5CFF 0%, #5B3FD6 100%)'
            : 'linear-gradient(145deg, #1c1c26 0%, #111114 100%)',
          boxShadow: isAccent
            ? 'inset 0 1px 0 rgba(255,255,255,0.28), 0 0 22px rgba(124,92,255,0.28)'
            : 'inset 0 1px 0 rgba(255,255,255,0.12), 0 0 18px rgba(124,92,255,0.18)',
        }}
        className={`flex h-[40px] items-center gap-2.5 rounded-xl border px-4 font-sans text-[14px] font-medium tracking-tight transition-transform duration-150 hover:scale-[1.06] sm:h-[44px] ${
          isAccent
            ? 'border-white/25 text-white'
            : 'border-white/15 text-text hover:border-white/30'
        }`}
      >
        <span
          aria-hidden="true"
          style={{ backgroundColor: dotColor }}
          className="h-2 w-2 shrink-0 rounded-full"
        />
        <span className="whitespace-nowrap">{skill}</span>
      </div>
    );
  };

  const renderBubbleInner = (item) => {
    const Icon = item.icon;
    return (
      <div className="flex flex-col items-center gap-2 transition-transform duration-150 hover:scale-[1.06]">
        <div
          style={{
            background:
              'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.18) 0%, #161622 55%, #0B0B11 100%)',
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.24), 0 0 28px ${item.glow}`,
          }}
          className="flex h-[88px] w-[88px] items-center justify-center rounded-full border border-white/20 sm:h-[112px] sm:w-[112px]"
        >
          <Icon
            className="h-[36px] w-[36px] text-white sm:h-[44px] sm:w-[44px]"
            aria-hidden="true"
          />
        </div>
        <span className="rounded-full border border-white/15 bg-[#111116]/90 px-3 py-0.5 font-sans text-[13px] font-medium text-text">
          {item.label}
        </span>
      </div>
    );
  };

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
          {CHAPTER_CONTENT.stack.chips.map((skill, i) => (
            <div key={skill} data-chip="" className="no-nav">
              {renderChipInner(skill, i)}
            </div>
          ))}
        </div>
      )}

      {activeMode === 'stack' && !prefersReducedMotion && (
        <div className="pointer-events-none fixed inset-0">
          {CHAPTER_CONTENT.stack.chips.map((skill, i) => (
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
              style={{
                touchAction: 'none',
                transitionDelay: visible ? `${i * 40}ms` : '0ms',
              }}
              className={`no-nav pointer-events-auto absolute left-0 top-0 cursor-grab select-none transition-opacity duration-300 active:cursor-grabbing ${
                visible ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {renderChipInner(skill, i)}
            </div>
          ))}
        </div>
      )}

      {activeMode === 'contact' && prefersReducedMotion && (
        <div className="pointer-events-auto fixed inset-x-4 top-1/2 flex -translate-y-1/2 flex-wrap items-center justify-center gap-5">
          {CONTACT_ITEMS.map((item) => (
            <a
              key={item.id}
              data-bubble=""
              href={item.href}
              target={item.external ? '_blank' : undefined}
              rel={item.external ? 'noopener noreferrer' : undefined}
              download={item.download || undefined}
              aria-label={item.label}
              className={`no-nav rounded-2xl ${focusRing}`}
            >
              {renderBubbleInner(item)}
            </a>
          ))}
        </div>
      )}

      {activeMode === 'contact' && !prefersReducedMotion && (
        <div className="pointer-events-none fixed inset-0">
          {CONTACT_ITEMS.map((item, i) => (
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
              style={{
                touchAction: 'none',
                transitionDelay: visible ? `${i * 40}ms` : '0ms',
              }}
              className={`no-nav pointer-events-auto absolute left-0 top-0 cursor-grab select-none rounded-2xl transition-opacity duration-300 active:cursor-grabbing ${focusRing} ${
                visible ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {renderBubbleInner(item)}
            </a>
          ))}
        </div>
      )}
    </>
  );
}
