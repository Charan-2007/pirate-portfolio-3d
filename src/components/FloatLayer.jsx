import { useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import Matter from 'matter-js';
import {
  Award,
  Code2,
  Download,
  ExternalLink,
  FolderOpen,
  Github,
  Instagram,
  Linkedin,
  Mail,
  MessageSquare,
  Send,
  Terminal,
  Trophy,
  Twitter,
} from 'lucide-react';
import { gsap } from '../lib/gsap';
import { CHAPTER_CONTENT, STACK_CHIP_LIST } from '../data/content';
import { LINKS } from '../data/links';
import { useChapter } from '../lib/ChapterContext';
import { mulberry32 } from '../lib/seeded';
import {
  buildTitleObstacle,
  buildWalls,
  clampBodyToBounds,
  computeContactAnchors,
  computeFlickVelocity,
  computeGridAnchors,
  getPlayBounds,
} from '../lib/physics';

const GROUP_DOT_COLORS = {
  lang: '#E8D9B0',
  stack: '#3FB8AF',
  tools: '#5BAF7A',
  cs: '#E2684A',
  ai: '#EDEDED',
  creative: '#7C5CFF',
};

const CONTACT_ITEMS = [
  {
    id: 'email',
    label: 'Email',
    href: LINKS.email,
    icon: Mail,
    tier: 'primary',
    external: false,
    download: false,
    glow: 'rgba(124, 92, 255, 0.34)',
  },
  {
    id: 'github',
    label: 'GitHub',
    href: LINKS.github,
    icon: Github,
    tier: 'primary',
    external: true,
    download: false,
    glow: 'rgba(255, 255, 255, 0.22)',
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    href: LINKS.linkedin,
    icon: Linkedin,
    tier: 'primary',
    external: true,
    download: false,
    glow: 'rgba(59, 130, 246, 0.34)',
  },
  {
    id: 'resume',
    label: 'Resume',
    href: LINKS.resume,
    icon: Download,
    tier: 'primary',
    external: false,
    download: true,
    glow: 'rgba(63, 184, 175, 0.34)',
  },
  {
    id: 'telegram',
    label: 'Telegram',
    href: LINKS.telegram,
    icon: Send,
    tier: 'primary',
    external: true,
    download: false,
    glow: 'rgba(56, 189, 248, 0.3)',
  },
  {
    id: 'leetcode',
    label: 'LeetCode',
    href: LINKS.leetcode,
    icon: Code2,
    tier: 'secondary',
    external: true,
    download: false,
    glow: 'rgba(234, 179, 8, 0.25)',
  },
  {
    id: 'codeforces',
    label: 'Codeforces',
    href: LINKS.codeforces,
    icon: Terminal,
    tier: 'secondary',
    external: true,
    download: false,
    glow: 'rgba(59, 130, 246, 0.25)',
  },
  {
    id: 'codechef',
    label: 'CodeChef',
    href: LINKS.codechef,
    icon: Trophy,
    tier: 'secondary',
    external: true,
    download: false,
    glow: 'rgba(226, 104, 74, 0.25)',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    href: LINKS.instagram,
    icon: Instagram,
    tier: 'secondary',
    external: true,
    download: false,
    glow: 'rgba(236, 72, 153, 0.25)',
  },
  {
    id: 'x',
    label: 'X',
    href: LINKS.x,
    icon: Twitter,
    tier: 'secondary',
    external: true,
    download: false,
    glow: 'rgba(255, 255, 255, 0.2)',
  },
  {
    id: 'reddit',
    label: 'Reddit',
    href: LINKS.reddit,
    icon: MessageSquare,
    tier: 'secondary',
    external: true,
    download: false,
    glow: 'rgba(249, 115, 22, 0.25)',
  },
];

const REPEL_RADIUS = 90;

export default function FloatLayer() {
  const { settled, target, locked } = useChapter();
  const prefersReducedMotion = useReducedMotion();

  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  const activeMode =
    !locked && target === settled
      ? settled === 2
        ? 'stack'
        : settled === 4
          ? 'certificates'
          : settled === 5
            ? 'contact'
            : null
      : null;

  const [visible, setVisible] = useState(false);
  const itemRefs = useRef([]);
  const pointerRef = useRef({
    x: 0,
    y: 0,
    speed: 0,
    lastT: 0,
    active: false,
    down: false,
    repelPauseUntil: 0,
  });
  const hoveredIndexRef = useRef(null);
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
    return Array.from({ length: 28 }, () => ({
      px: rand() * Math.PI * 2,
      py: rand() * Math.PI * 2,
      sx: 0.7 + rand() * 0.6,
      sy: 0.7 + rand() * 0.6,
    }));
  }, []);

  const config = useMemo(() => {
    if (activeMode === 'stack') {
      const items = isMobile
        ? STACK_CHIP_LIST.filter((c) => c.mobile)
        : STACK_CHIP_LIST.slice(0, 20);
      return {
        mode: 'stack',
        items,
        repel: true,
        clickable: false,
        upright: true,
        anchors: (bounds, titleRect, mob) =>
          computeGridAnchors(items.length, bounds, titleRect, mob, 5, 3),
        seed: 2026,
      };
    }

    if (activeMode === 'certificates') {
      const items = CHAPTER_CONTENT.certificates.items;
      return {
        mode: 'certificates',
        items,
        repel: false,
        clickable: true,
        upright: true,
        anchors: (bounds, titleRect, mob) =>
          computeGridAnchors(items.length, bounds, titleRect, mob, 2, 2),
        seed: 3037,
      };
    }

    if (activeMode === 'contact') {
      return {
        mode: 'contact',
        items: CONTACT_ITEMS,
        repel: false,
        clickable: true,
        upright: false,
        anchors: (bounds, titleRect, mob) =>
          computeContactAnchors(CONTACT_ITEMS, bounds, titleRect, mob),
        seed: 4048,
      };
    }

    return null;
  }, [activeMode, isMobile]);

  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const syncHover = () => {
      canHoverRef.current = mq.matches;
      if (!mq.matches) pointerRef.current.active = false;
    };
    syncHover();
    mq.addEventListener('change', syncHover);

    const handleResizeViewport = () => {
      setIsMobile(window.innerWidth < 640);
    };

    const handleWindowPointerMove = (event) => {
      if (!canHoverRef.current) return;
      const now = performance.now();
      const ptr = pointerRef.current;
      if (ptr.active && ptr.lastT > 0) {
        const dt = Math.max(0.004, (now - ptr.lastT) / 1000);
        const dist = Math.hypot(event.clientX - ptr.x, event.clientY - ptr.y);
        ptr.speed = ptr.speed * 0.5 + (dist / dt) * 0.5;
      }
      ptr.x = event.clientX;
      ptr.y = event.clientY;
      ptr.lastT = now;
      ptr.active = true;
    };
    const handleWindowPointerLeave = () => {
      pointerRef.current.active = false;
      pointerRef.current.speed = 0;
    };
    const handleWindowPointerDown = () => {
      pointerRef.current.down = true;
    };
    const handleWindowPointerUp = () => {
      pointerRef.current.down = false;
    };

    window.addEventListener('resize', handleResizeViewport);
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
      window.removeEventListener('resize', handleResizeViewport);
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerleave', handleWindowPointerLeave);
      window.removeEventListener('pointerdown', handleWindowPointerDown);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('pointercancel', handleWindowPointerUp);
    };
  }, []);

  useEffect(() => {
    hoveredIndexRef.current = null;
    if (!config) {
      setVisible(false);
      return undefined;
    }

    const fadeTimer = setTimeout(() => setVisible(true), 20);

    if (prefersReducedMotion) {
      return () => clearTimeout(fadeTimer);
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const mob = w < 640;
    const bounds = getPlayBounds(w, h);
    const engine = Matter.Engine.create({
      gravity: { x: 0, y: 0 },
      enableSleeping: false,
    });
    const walls = buildWalls(bounds);
    Matter.Composite.add(engine.world, walls);

    const titleEl = document.querySelector(`[data-sea-label="${config.mode}"]`);
    const titleRect = titleEl ? titleEl.getBoundingClientRect() : null;
    const titleBody = buildTitleObstacle(titleRect);
    if (titleBody) {
      Matter.Composite.add(engine.world, titleBody);
    }

    const anchors = config.anchors(bounds, titleRect, mob);
    const rand = mulberry32(config.seed);
    const items = [];

    for (let i = 0; i < config.items.length; i += 1) {
      const el = itemRefs.current[i];
      if (!el) continue;

      const domW = el.offsetWidth || 120;
      const domH = el.offsetHeight || 40;
      const pad = config.mode === 'stack' || config.mode === 'certificates' ? 8 : 0;
      const bodyW = domW + pad;
      const bodyH = domH + pad;
      const halfW = bodyW / 2;
      const halfH = bodyH / 2;
      const anchor = anchors[i] || {
        x: (bounds.left + bounds.right) / 2,
        y: (bounds.top + bounds.bottom) / 2,
      };

      const startX = anchor.x + (rand() * 2 - 1) * 10;
      const startY = anchor.y + (rand() * 2 - 1) * 8;

      const body =
        config.mode === 'contact'
          ? Matter.Bodies.circle(startX, startY, domW / 2, {
              frictionAir: 0.02,
              restitution: 0.7,
              density: 0.002,
              inertia: Infinity,
            })
          : Matter.Bodies.rectangle(startX, startY, bodyW, bodyH, {
              chamfer: { radius: 6 },
              frictionAir: 0.02,
              restitution: 0.7,
              density: 0.002,
            });

      Matter.Body.setVelocity(body, {
        x: (rand() * 2 - 1) * 0.5,
        y: (rand() * 2 - 1) * 0.5,
      });

      Matter.Composite.add(engine.world, body);
      items.push({
        el,
        body,
        w: domW,
        h: domH,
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
    const TWO_PI = Math.PI * 2;

    const tick = (_time, deltaRatio) => {
      const dtMs = Math.min(50, Math.max(4, deltaRatio || FIXED_STEP));
      accumulator += dtMs;
      simTime += dtMs * 0.001;

      const now = performance.now();
      const ptr = pointerRef.current;
      const st = physicsRef.current;
      const isDragging = st.dragConstraint !== null;
      if (now - ptr.lastT > 80) {
        ptr.speed *= 0.8;
      }

      while (accumulator >= FIXED_STEP) {
        for (let i = 0; i < items.length; i += 1) {
          const { body, anchor } = items[i];
          const ph = phases[i % phases.length];
          const m = body.mass;

          const springK = config.mode === 'stack' ? 0.000024 : 0.00002;
          const sx = (anchor.x - body.position.x) * springK * m;
          const sy = (anchor.y - body.position.y) * springK * m;

          const bx = Math.sin(simTime * ph.sx + ph.px) * 0.000018 * m;
          const by = Math.cos(simTime * ph.sy + ph.py) * 0.00002 * m;

          let rx = 0;
          let ry = 0;
          if (
            config.repel &&
            canHoverRef.current &&
            ptr.active &&
            !ptr.down &&
            !isDragging &&
            now >= ptr.repelPauseUntil &&
            now - ptr.lastT < 180
          ) {
            const dx = body.position.x - ptr.x;
            const dy = body.position.y - ptr.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < REPEL_RADIUS * REPEL_RADIUS && distSq > 0.5) {
              const dist = Math.sqrt(distSq);
              const speedScale = ptr.speed < 80 ? 0.25 : 1;
              const strength =
                (1 - dist / REPEL_RADIUS) * 0.028 * speedScale * m;
              rx = (dx / dist) * strength;
              ry = (dy / dist) * strength;
            }
          }

          Matter.Body.applyForce(body, body.position, {
            x: sx + bx + rx,
            y: sy + by + ry,
          });

          if (config.upright) {
            const nearestUpright = Math.round(body.angle / TWO_PI) * TWO_PI;
            const angleDiff = nearestUpright - body.angle;
            const linSpeed = Math.hypot(body.velocity.x, body.velocity.y);
            const slowBoost = 1 / (1 + linSpeed * 0.25);
            const torque = angleDiff * (0.015 + 0.05 * slowBoost);
            Matter.Body.setAngularVelocity(
              body,
              body.angularVelocity * 0.88 + torque
            );
          }

          if (config.clickable && hoveredIndexRef.current === i) {
            Matter.Body.setVelocity(body, {
              x: body.velocity.x * 0.85,
              y: body.velocity.y * 0.85,
            });
          }
        }
        Matter.Engine.update(engine, FIXED_STEP);
        accumulator -= FIXED_STEP;
      }

      for (let i = 0; i < items.length; i += 1) {
        const { el, body, w: iw, h: ih } = items[i];
        const x = (body.position.x - iw / 2).toFixed(2);
        const y = (body.position.y - ih / 2).toFixed(2);
        const angle = config.upright ? body.angle.toFixed(4) : '0';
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
      const nextTitleEl = document.querySelector(
        `[data-sea-label="${config.mode}"]`
      );
      const nextTitleRect = nextTitleEl
        ? nextTitleEl.getBoundingClientRect()
        : null;
      const nextTitleBody = buildTitleObstacle(nextTitleRect);
      if (nextTitleBody) {
        Matter.Composite.add(st.engine.world, nextTitleBody);
        st.titleBody = nextTitleBody;
      }

      const nextAnchors = config.anchors(nextBounds, nextTitleRect, nw < 640);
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
  }, [config, prefersReducedMotion, phases]);

  const handlePointerDown = (index, event) => {
    event.stopPropagation();
    const st = physicsRef.current;
    if (!st.engine || prefersReducedMotion || !config) return;

    const item = st.items[index];
    if (!item) return;

    const now = performance.now();
    const pt = { x: event.clientX, y: event.clientY };

    if (st.dragConstraint) {
      Matter.Composite.remove(st.engine.world, st.dragConstraint);
      st.dragConstraint = null;
    }

    if (!config.clickable) {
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
    if (!st.engine || st.activePointerId !== event.pointerId || !st.dragMeta) {
      return;
    }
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
    if (!st.engine || st.activePointerId !== event.pointerId || !config) {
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
      meta.wasDrag = meta.moved || elapsed >= 350;
      if (config.mode === 'stack') {
        pointerRef.current.repelPauseUntil = performance.now() + 800;
      }
      if (item && meta.wasDrag) {
        const vel = computeFlickVelocity(meta.history, 1.8, 32);
        Matter.Body.setVelocity(item.body, vel);
      }
    }

    st.activePointerId = null;
  };

  const handleLinkClick = (event) => {
    const meta = physicsRef.current.dragMeta;
    if (meta && meta.wasDrag) {
      event.preventDefault();
      meta.wasDrag = false;
    }
  };

  const focusRing =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

  const renderChipInner = (chip) => {
    const isWideAccent = chip.label === 'AI-assisted workflows';
    const dotColor = GROUP_DOT_COLORS[chip.group] || '#7C5CFF';

    return (
      <div
        style={{
          background: isWideAccent
            ? 'linear-gradient(145deg, #7C5CFF 0%, #5B3FD6 100%)'
            : 'linear-gradient(180deg, #131316 0%, #1B1B20 100%)',
          boxShadow: isWideAccent
            ? 'inset 0 1px 0 rgba(255,255,255,0.22), 0 6px 14px rgba(0,0,0,0.35)'
            : 'inset 0 1px 0 rgba(255,255,255,0.08), 0 6px 14px rgba(0,0,0,0.35)',
        }}
        className={`ic-chip flex h-[34px] items-center gap-2 rounded-[6px] border px-[18px] font-mono text-[12px] tracking-[0.02em] text-[#EDEDED] transition-transform duration-150 hover:scale-[1.06] sm:h-[38px] ${
          isWideAccent
            ? 'border-white/25'
            : 'border-white/10 hover:border-white/25'
        }`}
      >
        <span
          aria-hidden="true"
          style={{ backgroundColor: dotColor }}
          className="h-1.5 w-1.5 shrink-0 rounded-full"
        />
        <span className="whitespace-nowrap">{chip.label}</span>
      </div>
    );
  };

  const renderCertInner = (cert) => {
    const isFeatured = cert.featured;
    return (
      <div
        style={{
          background: 'linear-gradient(160deg, #16161C 0%, #0F0F13 100%)',
          boxShadow: isFeatured
            ? 'inset 0 1px 0 rgba(124,92,255,0.35), 0 8px 22px rgba(0,0,0,0.4)'
            : 'inset 0 1px 0 rgba(255,255,255,0.08), 0 6px 16px rgba(0,0,0,0.35)',
        }}
        className={`flex flex-col justify-between rounded-[8px] border p-3 transition-transform duration-150 group-hover:scale-[1.06] ${
          isFeatured
            ? 'h-[105px] w-[200px] border-accent/70 group-hover:border-accent sm:h-[120px] sm:w-[238px]'
            : 'h-[84px] w-[160px] border-white/10 group-hover:border-white/30 sm:h-[96px] sm:w-[190px]'
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate font-mono text-[10px] text-muted sm:text-[11px]">
            {cert.issuer}
          </span>
          <Award
            className={`h-3.5 w-3.5 shrink-0 ${
              isFeatured ? 'text-accent' : 'text-muted'
            }`}
            aria-hidden="true"
          />
        </div>
        <p className="line-clamp-2 text-[12px] font-medium leading-snug text-text sm:text-[14px]">
          {cert.title}
        </p>
        <p className="truncate font-mono text-[10px] text-muted sm:text-[11px]">
          {cert.date}
        </p>
      </div>
    );
  };

  const renderBubbleInner = (item) => {
    const Icon = item.icon;
    const isPrimary = item.tier === 'primary';
    return (
      <div className="flex flex-col items-center gap-1.5 transition-transform duration-150 group-hover:scale-[1.08]">
        <div
          style={{
            background:
              'radial-gradient(circle at 30% 25%, rgba(255,255,255,0.18) 0%, #161622 55%, #0B0B11 100%)',
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.24), 0 0 26px ${item.glow}`,
          }}
          className={`flex items-center justify-center rounded-full border border-white/20 transition-colors duration-150 group-hover:border-white/45 ${
            isPrimary
              ? 'h-[76px] w-[76px] sm:h-[112px] sm:w-[112px]'
              : 'h-[52px] w-[52px] sm:h-[72px] sm:w-[72px]'
          }`}
        >
          <Icon
            className={`text-white ${
              isPrimary
                ? 'h-[30px] w-[30px] sm:h-[44px] sm:w-[44px]'
                : 'h-[20px] w-[20px] sm:h-[28px] sm:w-[28px]'
            }`}
            aria-hidden="true"
          />
        </div>
        <span
          className={`rounded-full border border-white/15 bg-[#111116]/90 px-2.5 py-0.5 font-sans text-[12px] font-medium text-text ${
            isPrimary ? '' : 'hidden sm:inline-block'
          }`}
        >
          {item.label}
        </span>
      </div>
    );
  };

  return (
    <>
      <ul className="sr-only">
        {STACK_CHIP_LIST.map((skill) => (
          <li key={skill.label}>{skill.label}</li>
        ))}
        {CHAPTER_CONTENT.certificates.items.map((cert) => (
          <li key={cert.id}>
            {cert.title} — {cert.issuer} ({cert.date})
          </li>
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

      {config?.mode === 'certificates' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[74px] z-30 flex justify-center sm:bottom-[82px]">
          <a
            href={CHAPTER_CONTENT.certificates.folderUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`no-nav pointer-events-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-accent/50 bg-[#111116]/90 px-3.5 py-1.5 font-mono text-[11px] text-text transition-colors hover:border-accent hover:bg-accent/20 ${focusRing}`}
          >
            <FolderOpen className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>View all certificates</span>
            <ExternalLink className="h-3 w-3 text-muted" aria-hidden="true" />
          </a>
        </div>
      )}

      {config && prefersReducedMotion && (
        <div className="pointer-events-auto fixed inset-x-4 top-1/2 flex -translate-y-1/2 flex-wrap items-center justify-center gap-3.5">
          {config.mode === 'stack' &&
            config.items.map((chip) => (
              <div key={chip.label} data-chip="" className="no-nav">
                {renderChipInner(chip)}
              </div>
            ))}

          {config.mode === 'certificates' &&
            config.items.map((cert) => (
              <a
                key={cert.id}
                data-cert=""
                href={CHAPTER_CONTENT.certificates.folderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`no-nav group rounded-[8px] ${focusRing}`}
              >
                {renderCertInner(cert)}
              </a>
            ))}

          {config.mode === 'contact' &&
            config.items.map((item) => (
              <a
                key={item.id}
                data-bubble=""
                href={item.href}
                target={item.external ? '_blank' : undefined}
                rel={item.external ? 'noopener noreferrer' : undefined}
                download={item.download || undefined}
                aria-label={item.label}
                className={`no-nav group cursor-pointer rounded-2xl ${focusRing}`}
              >
                {renderBubbleInner(item)}
              </a>
            ))}
        </div>
      )}

      {config && !prefersReducedMotion && (
        <div className="pointer-events-none fixed inset-0">
          {config.mode === 'stack' &&
            config.items.map((chip, i) => (
              <div
                key={chip.label}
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
                  transitionDelay: visible ? `${i * 30}ms` : '0ms',
                }}
                className={`no-nav pointer-events-auto absolute left-0 top-0 cursor-grab select-none transition-opacity duration-300 active:cursor-grabbing ${
                  visible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                {renderChipInner(chip)}
              </div>
            ))}

          {config.mode === 'certificates' &&
            config.items.map((cert, i) => (
              <a
                key={cert.id}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                data-cert=""
                href={CHAPTER_CONTENT.certificates.folderUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${cert.title} — ${cert.issuer}`}
                onPointerEnter={() => {
                  hoveredIndexRef.current = i;
                }}
                onPointerLeave={() => {
                  if (hoveredIndexRef.current === i) hoveredIndexRef.current = null;
                }}
                onPointerDown={(e) => handlePointerDown(i, e)}
                onPointerMove={handlePointerMove}
                onPointerUp={releaseDrag}
                onPointerCancel={releaseDrag}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onClick={handleLinkClick}
                style={{
                  touchAction: 'none',
                  transitionDelay: visible ? `${i * 40}ms` : '0ms',
                }}
                className={`no-nav group pointer-events-auto absolute left-0 top-0 cursor-pointer select-none rounded-[8px] transition-opacity duration-300 ${focusRing} ${
                  visible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                {renderCertInner(cert)}
              </a>
            ))}

          {config.mode === 'contact' &&
            config.items.map((item, i) => (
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
                onPointerEnter={() => {
                  hoveredIndexRef.current = i;
                }}
                onPointerLeave={() => {
                  if (hoveredIndexRef.current === i) hoveredIndexRef.current = null;
                }}
                onPointerDown={(e) => handlePointerDown(i, e)}
                onPointerMove={handlePointerMove}
                onPointerUp={releaseDrag}
                onPointerCancel={releaseDrag}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onClick={handleLinkClick}
                style={{
                  touchAction: 'none',
                  transitionDelay: visible ? `${i * 35}ms` : '0ms',
                }}
                className={`no-nav group pointer-events-auto absolute left-0 top-0 cursor-pointer select-none rounded-2xl transition-opacity duration-300 ${focusRing} ${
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
