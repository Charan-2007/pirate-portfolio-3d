import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Hud } from '@react-three/drei/core/Hud.js';
import {
  BallCollider,
  CuboidCollider,
  Physics,
  RigidBody,
} from '@react-three/rapier';
import {
  Award,
  Code2,
  Compass,
  Cpu,
  ExternalLink,
  Github,
  Globe,
  Instagram,
  Linkedin,
  Mail,
  MessageSquare,
  Send,
  Sparkles,
  Terminal,
  Trophy,
  Twitter,
} from 'lucide-react';
import * as THREE from 'three';
import ASSETS from '../../data/assets.json';
import { STACK_CHIP_LIST } from '../../data/content';
import { PROFILE } from '../../data/profile';
import { mulberry32 } from '../../lib/seeded';
import {
  makeChipTexture,
  makeCertTexture,
  makeSocialSphereTexture,
} from '../../lib/textures';
import { useWorldStore, worldMotion } from '../../lib/worldStore';

const GROUP_DOT_COLORS = {
  ai: '#7C5CFF',
  language: '#3FB8AF',
  stack: '#5BAF7A',
  core: '#E8D9B0',
  creative: '#E2684A',
};

const CERT_META = {
  'nptel-daa': { accent: '#7C5CFF', Icon: Award },
  'infosys-aifirst': { accent: '#3FB8AF', Icon: Cpu },
  'infosys-foundations': { accent: '#E89A3C', Icon: Sparkles },
  abhinava: { accent: '#5BAF7A', Icon: Trophy },
};

const SOCIAL_SPECS = [
  { id: 'email', label: 'Email', key: 'email', primary: true, color: '#7C5CFF', Icon: Mail, linkKind: 'mailto' },
  { id: 'github', label: 'GitHub', key: 'github', primary: true, color: '#EDEDED', Icon: Github, linkKind: 'external' },
  { id: 'linkedin', label: 'LinkedIn', key: 'linkedin', primary: true, color: '#0A66C2', Icon: Linkedin, linkKind: 'external' },
  { id: 'leetcode', label: 'LeetCode', key: 'leetcode', primary: true, color: '#FFA116', Icon: Code2, linkKind: 'external' },
  { id: 'codechef', label: 'CodeChef', key: 'codechef', primary: true, color: '#E89A3C', Icon: Trophy, linkKind: 'external' },
  { id: 'codeforces', label: 'Codeforces', key: 'codeforces', primary: false, color: '#1F8ACB', Icon: Terminal, linkKind: 'external' },
  { id: 'mentorpick', label: 'MentorPick', key: 'mentorpick', primary: false, color: '#3FB8AF', Icon: Compass, linkKind: 'external' },
  { id: 'instagram', label: 'Instagram', key: 'instagram', primary: false, color: '#E4405F', Icon: Instagram, linkKind: 'external' },
  { id: 'x', label: 'X', key: 'x', primary: false, color: '#D0D4E0', Icon: Twitter, linkKind: 'external' },
  { id: 'telegram', label: 'Telegram', key: 'telegram', primary: false, color: '#26A5E4', Icon: Send, linkKind: 'external' },
  { id: 'reddit', label: 'Reddit', key: 'reddit', primary: false, color: '#FF5722', Icon: MessageSquare, linkKind: 'external' },
];

const TMP_POS = new THREE.Vector3();

function triggerDownload(href, filename = '') {
  const a = document.createElement('a');
  a.href = href;
  a.setAttribute('download', filename);
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function triggerMailto(href) {
  const a = document.createElement('a');
  a.href = href;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function selectStackItems(maxCount) {
  const mustFirst = ['AI-assisted workflows', 'Google Antigravity'];
  const dropFirst = new Set(['After Effects', 'Premiere Pro']);

  const prioritized = [];
  for (const label of mustFirst) {
    const found = STACK_CHIP_LIST.find((s) => s.label === label);
    if (found) prioritized.push(found);
  }
  for (const item of STACK_CHIP_LIST) {
    if (!mustFirst.includes(item.label) && !dropFirst.has(item.label)) {
      prioritized.push(item);
    }
  }
  for (const item of STACK_CHIP_LIST) {
    if (dropFirst.has(item.label)) {
      prioritized.push(item);
    }
  }
  return prioritized.slice(0, maxCount);
}

function computePlayArea(vw, vh, chapterIdx) {
  const isMobile = vw < 640;
  const fallbackTop = chapterIdx === 5 || chapterIdx === 4 ? (isMobile ? 196 : 204) : isMobile ? 162 : 168;
  const fallbackBottom = vh - (isMobile ? 76 : 74);

  let top = fallbackTop;
  let bottom = fallbackBottom;

  if (typeof document !== 'undefined') {
    const tb = document.querySelector('[data-testid="topbar"]')?.getBoundingClientRect();
    const sh = document.querySelector('[data-testid="sea-header"]')?.getBoundingClientRect();
    const tl = document.querySelector('[data-testid="timeline"]')?.getBoundingClientRect();
    if (tb) top = Math.max(top, Math.ceil(tb.bottom) + 12);
    if (sh) top = Math.max(top, Math.ceil(sh.bottom) + 14);
    if (tl) bottom = Math.min(bottom, Math.floor(tl.top) - 12);
  }

  const left = 14;
  const right = vw - 14;
  if (bottom - top < 200) {
    top = Math.min(fallbackTop, vh * 0.25);
    bottom = Math.max(top + 220, vh - 80);
  }
  return { left, top, right, bottom };
}

function OrthoHudCamera() {
  const camRef = useRef(null);
  const { size, set, get } = useThree();

  useLayoutEffect(() => {
    const cam = camRef.current;
    if (!cam) return undefined;
    const prev = get().camera;
    set({ camera: cam });
    return () => {
      set({ camera: prev });
    };
  }, [set, get]);

  useLayoutEffect(() => {
    const cam = camRef.current;
    if (!cam) return;
    cam.left = -size.width * 0.5;
    cam.right = size.width * 0.5;
    cam.top = size.height * 0.5;
    cam.bottom = -size.height * 0.5;
    cam.updateProjectionMatrix();
  }, [size.width, size.height]);

  return (
    <orthographicCamera
      ref={camRef}
      position={[0, 0, 120]}
      near={0.1}
      far={400}
    />
  );
}

function buildLayouts(items, chapterIdx, playArea, vw, vh) {
  const paW = playArea.right - playArea.left;
  const paH = playArea.bottom - playArea.top;
  const centerPxX = (playArea.left + playArea.right) * 0.5;
  const centerPxY = (playArea.top + playArea.bottom) * 0.5;
  const isMobile = vw < 640;

  const toHud = (px, py) => [px - vw * 0.5, vh * 0.5 - py];
  const anchors = [];

  if (chapterIdx === 2) {
    // Cluster chips cleanly in wrapped centered rows inside 84% play area
    const maxRowW = Math.min(paW * 0.88, isMobile ? paW - 12 : 960);
    const gapX = isMobile ? 12 : 18;
    const gapY = isMobile ? 16 : 22;
    const rows = [];
    let curRow = [];
    let curW = 0;

    for (const it of items) {
      const needed = curRow.length === 0 ? it.width : curW + gapX + it.width;
      if (curRow.length > 0 && needed > maxRowW) {
        rows.push({ items: curRow, width: curW });
        curRow = [it];
        curW = it.width;
      } else {
        curRow.push(it);
        curW = needed;
      }
    }
    if (curRow.length > 0) rows.push({ items: curRow, width: curW });

    const rowH = (items[0]?.height || 44) + gapY;
    const totalH = rows.length * rowH - gapY;
    const startY = centerPxY - totalH * 0.5 + (items[0]?.height || 44) * 0.5;

    rows.forEach((row, rIdx) => {
      let cursorX = centerPxX - row.width * 0.5;
      const py = startY + rIdx * rowH;
      row.items.forEach((it) => {
        const px = cursorX + it.width * 0.5;
        cursorX += it.width + gapX;
        anchors.push(toHud(px, py));
      });
    });
  } else if (chapterIdx === 4) {
    // Certificates: 2x2 on narrow viewports (<980px), 4-across staggered on wide desktop
    if (vw < 980) {
      const gapX = isMobile ? 20 : 28;
      const gapY = isMobile ? 22 : 28;
      const w = items[0]?.width || 156;
      const h = items[0]?.height || 104;
      const coords = [
        [-0.5 * (w + gapX), -0.5 * (h + gapY)],
        [0.5 * (w + gapX), -0.5 * (h + gapY)],
        [-0.5 * (w + gapX), 0.5 * (h + gapY)],
        [0.5 * (w + gapX), 0.5 * (h + gapY)],
      ];
      items.forEach((_, idx) => {
        const [ox, oy] = coords[idx % 4];
        anchors.push(toHud(centerPxX + ox, centerPxY + oy));
      });
    } else {
      const w = items[0]?.width || 224;
      const gapX = Math.min(34, (paW - w * 4) / 5);
      const totalW = 4 * w + 3 * gapX;
      const startX = centerPxX - totalW * 0.5 + w * 0.5;
      items.forEach((_, idx) => {
        const px = startX + idx * (w + gapX);
        const py = centerPxY + (idx % 2 === 0 ? -18 : 18);
        anchors.push(toHud(px, py));
      });
    }
  } else if (chapterIdx === 5) {
    // Contact: 5 primary top + 6 secondary bottom on desktop; clean 3/2/3/3 rows on phone
    if (isMobile) {
      const primary = items.filter((i) => i.primary);
      const secondary = items.filter((i) => !i.primary);
      const rowDefs = [
        { list: primary.slice(0, 3), stepX: 108 },
        { list: primary.slice(3, 5), stepX: 118 },
        { list: secondary.slice(0, 3), stepX: 104 },
        { list: secondary.slice(3, 6), stepX: 104 },
      ];
      const totalH = Math.min(paH - 30, 348);
      const rowStepY = totalH / 3.4;
      const topY = centerPxY - (rowStepY * 3) * 0.5;

      const byId = new Map();
      rowDefs.forEach((row, rIdx) => {
        const py = topY + rIdx * rowStepY;
        const n = row.list.length;
        const rowW = (n - 1) * row.stepX;
        row.list.forEach((it, cIdx) => {
          const px = centerPxX - rowW * 0.5 + cIdx * row.stepX;
          byId.set(it.id, toHud(px, py));
        });
      });
      items.forEach((it) => anchors.push(byId.get(it.id) || toHud(centerPxX, centerPxY)));
    } else {
      const primary = items.filter((i) => i.primary);
      const secondary = items.filter((i) => !i.primary);
      const stepPrimary = Math.min(138, paW / 6.2);
      const stepSecondary = Math.min(112, paW / 7.2);
      const yTop = centerPxY - 58;
      const yBot = centerPxY + 62;

      const byId = new Map();
      primary.forEach((it, idx) => {
        const px = centerPxX - ((primary.length - 1) * stepPrimary) * 0.5 + idx * stepPrimary;
        byId.set(it.id, toHud(px, yTop + (idx % 2 === 1 ? -10 : 8)));
      });
      secondary.forEach((it, idx) => {
        const px = centerPxX - ((secondary.length - 1) * stepSecondary) * 0.5 + idx * stepSecondary;
        byId.set(it.id, toHud(px, yBot + (idx % 2 === 0 ? 8 : -8)));
      });
      items.forEach((it) => anchors.push(byId.get(it.id) || toHud(centerPxX, centerPxY)));
    }
  }

  return anchors;
}

function ActiveChapterBodies({ chapterIdx, items, playArea }) {
  const { size, gl, pointer } = useThree();
  const reducedMotion = useWorldStore((s) => s.reducedMotion);
  const setAiPopoverOpen = useWorldStore((s) => s.setAiPopoverOpen);
  const bodyRefs = useRef([]);
  const hoveredIdRef = useRef(null);
  const dragRef = useRef(null);
  const pendingExternalClickRef = useRef(null);
  const pointerPxRef = useRef({ x: -9999, y: -9999, inside: false });
  const mountedAtRef = useRef(performance.now());

  const anchors = useMemo(
    () => buildLayouts(items, chapterIdx, playArea, size.width, size.height),
    [items, chapterIdx, playArea, size.width, size.height]
  );

  // Sync playArea & reset items array when chapter activates/deactivates
  useEffect(() => {
    mountedAtRef.current = performance.now();
    worldMotion.playArea = { ...playArea };
    return () => {
      hoveredIdRef.current = null;
      dragRef.current = null;
      worldMotion.activeDragId = null;
      worldMotion.items = [];
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    };
  }, [chapterIdx, playArea]);

  // Snap bodies cleanly to non-overlapping anchors on initial entry or layout size change
  useLayoutEffect(() => {
    anchors.forEach((anc, idx) => {
      const b = bodyRefs.current[idx];
      if (!b || !anc) return;
      b.setTranslation({ x: anc[0], y: anc[1], z: 0 }, true);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true);
      b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    });
  }, [anchors]);

  // Track window pointer moves/ups globally during active drag + desktop hover nudge
  useEffect(() => {
    const domEl = gl.domElement;

    const getCanvasCoords = (clientX, clientY) => {
      const r = domEl.getBoundingClientRect();
      return {
        x: clientX - r.left,
        y: clientY - r.top,
        hudX: clientX - r.left - size.width * 0.5,
        hudY: size.height * 0.5 - (clientY - r.top),
      };
    };

    const handlePointerMove = (e) => {
      const pt = getCanvasCoords(e.clientX, e.clientY);
      pointerPxRef.current = { x: pt.x, y: pt.y, inside: true };

      const drag = dragRef.current;
      if (!drag) return;
      drag.curX = pt.x;
      drag.curY = pt.y;
      drag.curHudX = pt.hudX;
      drag.curHudY = pt.hudY;
      drag.movedDist = Math.max(
        drag.movedDist,
        Math.hypot(pt.x - drag.startX, pt.y - drag.startY)
      );
      const now = performance.now();
      drag.samples.push({ x: pt.hudX, y: pt.hudY, t: now });
      while (drag.samples.length > 2 && now - drag.samples[0].t > 90) {
        drag.samples.shift();
      }
    };

    const finishDrag = () => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      worldMotion.activeDragId = null;

      const dtDown = performance.now() - drag.downTime;
      const isClick = drag.movedDist < 8 && dtDown < 350;
      const item = items[drag.idx];
      const body = bodyRefs.current[drag.idx];

      if (isClick && item) {
        if (body) {
          body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        }
        if (item.linkKind === 'download' && item.href) {
          triggerDownload(item.href, item.filename || '');
        } else if (item.linkKind === 'popover') {
          setAiPopoverOpen(true);
        } else if (item.linkKind === 'mailto' && item.href) {
          triggerMailto(item.href);
        } else if (item.linkKind === 'external' && item.href) {
          pendingExternalClickRef.current = {
            href: item.href,
            ts: performance.now(),
          };
        }
        return;
      }

      if (body && drag.samples.length >= 2) {
        const first = drag.samples[0];
        const last = drag.samples[drag.samples.length - 1];
        const dtMs = Math.max(16, last.t - first.t);
        const vx = THREE.MathUtils.clamp(((last.x - first.x) / dtMs) * 1000 * 1.4, -1400, 1400);
        const vy = THREE.MathUtils.clamp(((last.y - first.y) / dtMs) * 1000 * 1.4, -1400, 1400);
        body.setLinvel({ x: vx, y: vy, z: 0 }, true);
        if (chapterIdx === 2) {
          body.setAngvel(
            { x: 0, y: 0, z: THREE.MathUtils.clamp(vx * 0.0025, -1.6, 1.6) },
            true
          );
        }
      }
    };

    const handleCanvasClick = () => {
      const pending = pendingExternalClickRef.current;
      if (!pending) return;
      pendingExternalClickRef.current = null;
      if (performance.now() - pending.ts <= 400) {
        window.open(pending.href, '_blank', 'noopener,noreferrer');
      }
    };

    const handleLeave = () => {
      pointerPxRef.current.inside = false;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    window.addEventListener('blur', finishDrag);
    domEl.addEventListener('click', handleCanvasClick);
    domEl.addEventListener('pointerleave', handleLeave);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      window.removeEventListener('blur', finishDrag);
      domEl.removeEventListener('click', handleCanvasClick);
      domEl.removeEventListener('pointerleave', handleLeave);
    };
  }, [gl, size.width, size.height, items, chapterIdx, setAiPopoverOpen]);

  const isFinePointer =
    typeof window !== 'undefined' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const drag = dragRef.current;

    const hudLeft = playArea.left - size.width * 0.5;
    const hudRight = playArea.right - size.width * 0.5;
    const hudTop = size.height * 0.5 - playArea.top;
    const hudBottom = size.height * 0.5 - playArea.bottom;

    // Fallback hover pointer from R3F pointer when pointermove hasn't fired yet
    const pxHud = pointerPxRef.current.inside
      ? pointerPxRef.current.hudX ?? (pointerPxRef.current.x - size.width * 0.5)
      : pointer.x * size.width * 0.5;
    const pyHud = pointerPxRef.current.inside
      ? pointerPxRef.current.hudY ?? (size.height * 0.5 - pointerPxRef.current.y)
      : pointer.y * size.height * 0.5;

    const liveItems = new Array(items.length);

    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      const anc = anchors[i] || [0, 0];
      const b = bodyRefs.current[i];

      if (!b) {
        liveItems[i] = {
          id: it.id,
          label: it.label,
          kind: it.kind,
          linkKind: it.linkKind,
          href: it.href || null,
          rotationDeg: 0,
          screen: {
            x: anc[0] + size.width * 0.5,
            y: size.height * 0.5 - anc[1],
            width: it.width,
            height: it.height,
          },
        };
        continue;
      }

      const pos = b.translation();
      const rot = b.rotation();
      const angleZ = 2 * Math.atan2(rot.z, rot.w);

      if (!reducedMotion) {
        const mass = b.mass() || 1;

        if (drag && drag.idx === i) {
          const hw = it.width * 0.5 + 2;
          const hh = it.height * 0.5 + 2;
          const targetX = THREE.MathUtils.clamp(
            drag.curHudX - drag.offsetX,
            hudLeft + hw,
            hudRight - hw
          );
          const targetY = THREE.MathUtils.clamp(
            drag.curHudY - drag.offsetY,
            hudBottom + hh,
            hudTop - hh
          );
          b.setLinvel(
            {
              x: (targetX - pos.x) * 24,
              y: (targetY - pos.y) * 24,
              z: 0,
            },
            true
          );
        } else {
          // Gentle anchor spring + buoyancy idle sway
          const swayX = Math.sin(t * 1.15 + it.seed) * 6;
          const swayY = Math.cos(t * 1.45 + it.seed * 1.3) * 7;
          const dx = anc[0] + swayX - pos.x;
          const dy = anc[1] + swayY - pos.y;
          const kSpring = chapterIdx === 2 ? 1.55 : chapterIdx === 4 ? 1.85 : 1.55;
          b.applyImpulse(
            { x: dx * kSpring * mass * dt, y: dy * kSpring * mass * dt, z: 0 },
            true
          );

          // Upright restoring torque for chips & certificates
          if (chapterIdx === 2 || chapterIdx === 4) {
            const wrapped = Math.atan2(Math.sin(angleZ), Math.cos(angleZ));
            const av = b.angvel().z;
            const iz = mass * ((it.width * it.width + it.height * it.height) / 12);
            const tz = (-wrapped * 26 - av * 8) * iz * dt;
            b.applyTorqueImpulse({ x: 0, y: 0, z: tz }, true);
          }

          // Subtle hover nudge on Stack only (capped well under 0.6x width)
          if (chapterIdx === 2 && isFinePointer && !drag && pointerPxRef.current.inside) {
            const rx = pos.x - pxHud;
            const ry = pos.y - pyHud;
            const dist = Math.hypot(rx, ry);
            const radius = Math.max(84, it.width * 0.72);
            if (dist > 1 && dist < radius) {
              const strength = 150 * (1 - dist / radius) * mass * dt;
              b.applyImpulse(
                { x: (rx / dist) * strength, y: (ry / dist) * strength, z: 0 },
                true
              );
            }
          }

          // Gentle velocity brake while cursor hovers over a clickable Contact sphere
          if (chapterIdx === 5 && hoveredIdRef.current === it.id) {
            const v = b.linvel();
            b.setLinvel({ x: v.x * 0.85, y: v.y * 0.85, z: 0 }, true);
          }
        }
      }

      liveItems[i] = {
        id: it.id,
        label: it.label,
        kind: it.kind,
        linkKind: it.linkKind,
        href: it.href || null,
        rotationDeg: THREE.MathUtils.radToDeg(Math.atan2(Math.sin(angleZ), Math.cos(angleZ))),
        screen: {
          x: pos.x + size.width * 0.5,
          y: size.height * 0.5 - pos.y,
          width: it.width,
          height: it.height,
        },
      };
    }

    worldMotion.items = liveItems;
  });

  // Play-area static boundary colliders in HUD coords
  const hudLeft = playArea.left - size.width * 0.5;
  const hudRight = playArea.right - size.width * 0.5;
  const hudTop = size.height * 0.5 - playArea.top;
  const hudBottom = size.height * 0.5 - playArea.bottom;
  const wallHalf = 30;

  return (
    <group name={`hud-physics-${chapterIdx}`}>
      <RigidBody type="fixed" colliders={false} position={[0, hudTop + wallHalf, 0]}>
        <CuboidCollider args={[size.width, wallHalf, 25]} restitution={0.65} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} position={[0, hudBottom - wallHalf, 0]}>
        <CuboidCollider args={[size.width, wallHalf, 25]} restitution={0.65} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} position={[hudLeft - wallHalf, 0, 0]}>
        <CuboidCollider args={[wallHalf, size.height, 25]} restitution={0.65} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} position={[hudRight + wallHalf, 0, 0]}>
        <CuboidCollider args={[wallHalf, size.height, 25]} restitution={0.65} />
      </RigidBody>

      {items.map((it, idx) => {
        const anc = anchors[idx] || [0, 0];
        const lockRot = chapterIdx === 5;
        return (
          <RigidBody
            key={`${chapterIdx}-${it.id}`}
            ref={(el) => {
              bodyRefs.current[idx] = el;
            }}
            type="dynamic"
            colliders={false}
            canSleep={false}
            position={[anc[0], anc[1], 0]}
            enabledTranslations={[true, true, false]}
            enabledRotations={[false, false, !lockRot]}
            linearDamping={chapterIdx === 4 ? 1.55 : 0.85}
            angularDamping={3.6}
            restitution={chapterIdx === 4 ? 0.45 : 0.68}
            friction={0.08}
          >
            {it.shape === 'ball' ? (
              <BallCollider args={[it.radius]} />
            ) : (
              <CuboidCollider args={[it.width * 0.5 + 2, it.height * 0.5 + 2, 10]} />
            )}

            <mesh
              position={[0, 0, idx * 0.1]}
              renderOrder={idx}
              onPointerOver={(e) => {
                e.stopPropagation();
                hoveredIdRef.current = it.id;
                if (typeof document !== 'undefined') {
                  document.body.style.cursor = it.linkKind === 'none' ? 'grab' : 'pointer';
                }
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                if (hoveredIdRef.current === it.id) {
                  hoveredIdRef.current = null;
                  if (typeof document !== 'undefined') {
                    document.body.style.cursor = '';
                  }
                }
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                const domRect = gl.domElement.getBoundingClientRect();
                const ne = e.nativeEvent;
                const sx = (ne.clientX ?? 0) - domRect.left;
                const sy = (ne.clientY ?? 0) - domRect.top;
                const hudX = sx - size.width * 0.5;
                const hudY = size.height * 0.5 - sy;
                const b = bodyRefs.current[idx];
                const curPos = b ? b.translation() : TMP_POS.set(anc[0], anc[1], 0);
                dragRef.current = {
                  idx,
                  id: it.id,
                  startX: sx,
                  startY: sy,
                  curX: sx,
                  curY: sy,
                  curHudX: hudX,
                  curHudY: hudY,
                  offsetX: hudX - curPos.x,
                  offsetY: hudY - curPos.y,
                  movedDist: 0,
                  downTime: performance.now(),
                  samples: [{ x: hudX, y: hudY, t: performance.now() }],
                };
                worldMotion.activeDragId = it.id;
                pointerPxRef.current = { x: sx, y: sy, hudX, hudY, inside: true };
              }}
            >
              <planeGeometry args={[it.width, it.height]} />
              <meshBasicMaterial
                map={it.texture}
                transparent
                toneMapped={false}
                depthWrite={false}
              />
            </mesh>
          </RigidBody>
        );
      })}
    </group>
  );
}

export default function FloatPhysics() {
  const injectPhysicsError = useWorldStore((s) => s.injectPhysicsError);
  if (injectPhysicsError) {
    throw new Error('Injected physics test error');
  }
  const chapterIdx = useWorldStore((s) => s.chapter);
  const target = useWorldStore((s) => s.target);
  const locked = useWorldStore((s) => s.locked);
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const reducedMotion = useWorldStore((s) => s.reducedMotion);
  const { size } = useThree();
  const isMobile = size.width < 640;

  const isPhysicsChapter =
    (chapterIdx === 2 || chapterIdx === 4 || chapterIdx === 5) &&
    target === chapterIdx &&
    !locked;

  const maxStack = effectiveQuality === 'low' ? 12 : isMobile ? 14 : 20;

  // Build & cache Stack, Certificates, and Contact textures cleanly
  const bundle = useMemo(() => {
    const rand = mulberry32(808);
    const stackChips = selectStackItems(STACK_CHIP_LIST.length).map((s, idx) => {
      const isAi = s.label === 'AI-assisted workflows';
      const tex = makeChipTexture({
        label: s.label,
        dotColor: GROUP_DOT_COLORS[s.group] || '#7C5CFF',
        accent: isAi,
        wide: isAi,
        isMobile,
      });
      return {
        id: `stack-${idx}-${s.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        label: s.label,
        kind: 'chip',
        linkKind: 'none',
        href: null,
        shape: 'box',
        seed: 1 + rand() * 6,
        ...tex,
      };
    });

    const certCards = PROFILE.certificates.map((cert, idx) => {
      const file = ASSETS.certificates?.[cert.id] || null;
      const meta = CERT_META[cert.id] || { accent: '#7C5CFF', Icon: Award };
      const isPop = cert.id === 'infosys-foundations';
      const tex = makeCertTexture({
        id: cert.id,
        issuer: cert.issuer,
        date: cert.date,
        title: cert.title,
        actionLabel: isPop ? '6 Courses ->' : 'Download PDF',
        accentColor: meta.accent,
        IconComponent: meta.Icon,
        isMobile,
      });
      return {
        id: cert.id,
        label: cert.title,
        kind: 'cert',
        linkKind: isPop ? 'popover' : file ? 'download' : 'none',
        href: file,
        filename: file ? file.split('/').pop() : '',
        shape: 'box',
        seed: 10 + idx * 1.7,
        ...tex,
      };
    });

    const socialItems = SOCIAL_SPECS.map((sp, idx) => {
      const href = PROFILE.links[sp.key] || null;
      const diameter = isMobile ? (sp.primary ? 54 : 44) : sp.primary ? 78 : 64;
      const tex = makeSocialSphereTexture({
        label: sp.label,
        IconComponent: sp.Icon || ExternalLink || Globe,
        accentColor: sp.color,
        diameter,
        isMobile,
      });
      return {
        id: sp.id,
        label: sp.label,
        kind: 'social',
        linkKind: href ? sp.linkKind : 'none',
        href,
        primary: sp.primary,
        shape: 'ball',
        radius: Math.max(tex.width, tex.height) * 0.44,
        seed: 20 + idx * 1.4,
        ...tex,
      };
    });

    return { stackChips, certCards, socialItems };
  }, [isMobile]);

  const prevBundleRef = useRef(null);
  useEffect(() => {
    const prev = prevBundleRef.current;
    if (prev && prev !== bundle) {
      prev.stackChips.forEach((c) => c.texture?.dispose());
      prev.certCards.forEach((c) => c.texture?.dispose());
      prev.socialItems.forEach((c) => c.texture?.dispose());
    }
    prevBundleRef.current = bundle;
  }, [bundle]);

  const activeItems = useMemo(() => {
    if (!isPhysicsChapter) return [];
    if (chapterIdx === 2) return bundle.stackChips.slice(0, maxStack);
    if (chapterIdx === 4) return bundle.certCards;
    if (chapterIdx === 5) return bundle.socialItems;
    return [];
  }, [isPhysicsChapter, chapterIdx, bundle, maxStack]);

  const playArea = useMemo(
    () => computePlayArea(size.width, size.height, chapterIdx),
    [size.width, size.height, chapterIdx]
  );

  useEffect(() => {
    if (!isPhysicsChapter) {
      worldMotion.items = [];
      return undefined;
    }
    const sync = () => {
      worldMotion.playArea = computePlayArea(size.width, size.height, chapterIdx);
    };
    sync();
    const t1 = window.setTimeout(sync, 90);
    const t2 = window.setTimeout(sync, 280);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isPhysicsChapter, chapterIdx, size.width, size.height]);

  return (
    <Hud renderPriority={2}>
      <OrthoHudCamera />
      <Physics
        gravity={[0, 0, 0]}
        colliders={false}
        timeStep={1 / 60}
        paused={!isPhysicsChapter || reducedMotion}
      >
        {isPhysicsChapter && activeItems.length > 0 && (
          <ActiveChapterBodies
            key={chapterIdx}
            chapterIdx={chapterIdx}
            items={activeItems}
            playArea={playArea}
          />
        )}
      </Physics>
    </Hud>
  );
}
