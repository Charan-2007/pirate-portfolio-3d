import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { FLOAT_CONFIG } from '../../data/floatConfig';
import { PROFILE } from '../../data/profile';
import { getTune } from '../../data/tuneConfig';
import { getBoatSafeZone } from '../../data/world';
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

const BLEND_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BLEND_FRAGMENT = `
  uniform sampler2D uRest;
  uniform sampler2D uHover;
  uniform float uHoverT;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec4 c0 = texture2D(uRest, vUv);
    vec4 c1 = texture2D(uHover, vUv);
    vec4 col = mix(c0, c1, uHoverT);
    col.a *= uOpacity;
    if (col.a < 0.004) discard;
    gl_FragColor = col;
    #include <colorspace_fragment>
  }
`;

function createBlendMaterial(restTex, hoverTex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRest: { value: restTex },
      uHover: { value: hoverTex },
      uHoverT: { value: 0 },
      uOpacity: { value: 1 },
    },
    vertexShader: BLEND_VERTEX,
    fragmentShader: BLEND_FRAGMENT,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
}

function easePower2Out(u) {
  const t = Math.max(0, Math.min(1, u));
  return 1 - (1 - t) * (1 - t);
}

function computePointerSpeedGate(speedPxS) {
  const { speedZeroBelowPxS, speedMidPxS, speedMidGain, speedFullPxS } = FLOAT_CONFIG.pointer;
  if (speedPxS <= speedZeroBelowPxS) return 0;
  if (speedPxS >= speedFullPxS) return 1;
  if (speedPxS <= speedMidPxS) {
    const u = (speedPxS - speedZeroBelowPxS) / Math.max(1, speedMidPxS - speedZeroBelowPxS);
    return speedMidGain * (u * u * (3 - 2 * u));
  }
  const u = (speedPxS - speedMidPxS) / Math.max(1, speedFullPxS - speedMidPxS);
  return speedMidGain + (1 - speedMidGain) * Math.pow(u, 1.15);
}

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
  const fallbackTop = chapterIdx === 5 || chapterIdx === 4 ? (isMobile ? 156 : 158) : isMobile ? 126 : 128;
  const fallbackBottom = vh - (isMobile ? 76 : 74);

  let top = fallbackTop;
  let bottom = fallbackBottom;

  if (typeof document !== 'undefined') {
    const tb = document.querySelector('[data-testid="topbar"]')?.getBoundingClientRect();
    const sh = document.querySelector('[data-testid="sea-header"]')?.getBoundingClientRect();
    const tl = document.querySelector('[data-testid="timeline"]')?.getBoundingClientRect();
    if (tb) top = Math.max(top, Math.ceil(tb.bottom) + 10);
    if (sh) top = Math.max(top, Math.ceil(sh.bottom) + 10);
    if (tl) bottom = Math.min(bottom, Math.floor(tl.top) - 10);
  }

  const left = FLOAT_CONFIG.layout.edgePadX;
  const right = vw - FLOAT_CONFIG.layout.edgePadX;
  if (bottom - top < 200) {
    top = Math.min(fallbackTop, vh * 0.22);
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
  const isPortrait = vh > vw;
  const boatZone = getBoatSafeZone(chapterIdx, isPortrait);
  const boatRect = boatZone
    ? {
        left: boatZone.left * vw - 14,
        right: boatZone.right * vw + 14,
        top: boatZone.top * vh - 14,
        bottom: boatZone.bottom * vh + 14,
      }
    : null;
  const islEntry = (worldMotion.islands || []).find((i) => i.chapterIndex === chapterIdx);
  const tune = getTune();
  const ringRxFrac = tune.ring?.rx ?? 0.30;
  const ringRyFrac = tune.ring?.ry ?? 0.26;
  const islCx = islEntry?.screen?.x && islEntry.screen.x > 40 && islEntry.screen.x < vw - 40 ? islEntry.screen.x : vw * 0.5;
  const islCy = islEntry?.screen?.y && islEntry.screen.y > 40 && islEntry.screen.y < vh - 40 ? islEntry.screen.y : vh * 0.5;

  const paW = playArea.right - playArea.left;
  const paH = Math.max(200, playArea.bottom - playArea.top);
  const isMobile = vw < 640;

  const hitsBoat = (px, py, hw, hh) => {
    if (!boatRect) return false;
    return (
      px + hw > boatRect.left &&
      px - hw < boatRect.right &&
      py + hh > boatRect.top &&
      py - hh < boatRect.bottom
    );
  };

  const clampAnchor = (px, py, hw, hh) => [
    Math.max(playArea.left + hw + 4, Math.min(playArea.right - hw - 4, px)),
    Math.max(playArea.top + hh + 4, Math.min(playArea.bottom - hh - 4, py)),
  ];

  const toHud = (px, py) => [px - vw * 0.5, vh * 0.5 - py];
  const anchors = [];

  if (chapterIdx === 2) {
    // Tech chips float on an ellipse around the centred island (skipping boat zone & chrome)
    const rx = isMobile ? vw * 0.34 : vw * ringRxFrac;
    const ry = isMobile ? vh * 0.24 : vh * ringRyFrac;
    const outerRx = isMobile ? vw * 0.38 : Math.min(paW * 0.44, rx * 1.24);
    const outerRy = isMobile ? vh * 0.28 : Math.min(paH * 0.43, ry * 1.24);
    const candidates = [];
    const rings = isMobile ? 2 : 2;
    const totalAngles = Math.max(items.length + 6, 26);
    for (let ring = 0; ring < rings; ring += 1) {
      const aRx = ring === 0 ? rx : outerRx;
      const aRy = ring === 0 ? ry : outerRy;
      for (let k = 0; k < totalAngles; k += 1) {
        const ang = -Math.PI * 0.92 + (k / totalAngles) * Math.PI * 2 + (ring * Math.PI) / totalAngles;
        const px = islCx + Math.cos(ang) * aRx;
        const py = islCy + Math.sin(ang) * aRy;
        // Skip bottom-center front of island where the 3D TECH letters sit
        if (Math.sin(ang) > 0.65 && Math.abs(Math.cos(ang)) < 0.55) continue;
        if (hitsBoat(px, py, 56, 24)) continue;
        candidates.push({ px, py, ring });
      }
    }
    const used = [];
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      const hw = (it.width || 110) * 0.5;
      const hh = (it.height || 42) * 0.5;
      let picked = null;
      for (const c of candidates) {
        const [cx, cy] = clampAnchor(c.px, c.py, hw, hh);
        if (hitsBoat(cx, cy, hw, hh)) continue;
        const overlaps = used.some(
          (u) => Math.abs(cx - u.x) < hw + u.hw + 8 && Math.abs(cy - u.y) < hh + u.hh + 8
        );
        if (!overlaps) {
          picked = { x: cx, y: cy, hw, hh };
          break;
        }
      }
      if (!picked) {
        const fb = clampAnchor(
          islCx + Math.cos((i / Math.max(1, items.length)) * Math.PI * 2) * outerRx,
          islCy + Math.sin((i / Math.max(1, items.length)) * Math.PI * 2) * outerRy,
          hw,
          hh
        );
        picked = { x: fb[0], y: fb[1], hw, hh };
      }
      used.push(picked);
      anchors.push(toHud(picked.x, picked.y));
    }
  } else if (chapterIdx === 4) {
    // 4 Certificate cards flanking left & right of the centred island with generous vertical gap
    const hw = (items[0]?.width || 224) * 0.5;
    const hh = (items[0]?.height || 138) * 0.5;
    const rx = isMobile ? Math.min(paW * 0.28, 102) : Math.max(vw * ringRxFrac, 385);
    const ry = isMobile ? Math.min(paH * 0.26, 130) : Math.min(paH * 0.45, 200);
    if (isMobile) {
      const angles = [-2.35, -0.78, 2.35, 0.78];
      items.forEach((_, idx) => {
        const ang = angles[idx % 4];
        const [cx, cy] = clampAnchor(islCx + Math.cos(ang) * rx, islCy + Math.sin(ang) * ry, hw, hh);
        anchors.push(toHud(cx, cy));
      });
    } else {
      // Explicit clean 2-left / 2-right layout guaranteed clear of Download PDF buttons & boat
      const leftX = Math.max(playArea.left + hw + 12, islCx - rx);
      const rightX = Math.min(playArea.right - hw - 12, islCx + rx);
      const topLeftY = Math.max(playArea.top + hh - 6, 195);
      const botLeftY = Math.max(topLeftY + hh * 2 + 26, Math.min(boatRect ? boatRect.top - hh - 4 : 365, 365));
      const topRightY = Math.max(playArea.top + hh + 6, islCy - ry * 0.72);
      const botRightY = Math.min(playArea.bottom - hh - 12, Math.max(topRightY + hh * 2 + 28, islCy + ry * 0.62));
      const slots = [
        [leftX - 18, topLeftY],
        [rightX, topRightY],
        [leftX + 12, botLeftY],
        [rightX + 12, botRightY],
      ];
      items.forEach((_, idx) => {
        const [sx, sy] = slots[idx % 4];
        const [cx, cy] = clampAnchor(sx, sy, hw, hh);
        anchors.push(toHud(cx, cy));
      });
    }
  } else if (chapterIdx === 5) {
    // 11 Contact badges on a crisp ellipse around the centred island (clear of bottle top & front letters)
    const rx = isMobile ? vw * 0.34 : Math.max(vw * ringRxFrac, 385);
    const ry = isMobile ? vh * 0.25 : Math.min(paH * 0.44, 215);
    const placed = [];
    const total = items.length;
    for (let i = 0; i < total; i += 1) {
      const ang = -Math.PI * 0.85 + (i / total) * Math.PI * 2;
      let px = islCx + Math.cos(ang) * rx;
      let py = islCy + Math.sin(ang) * ry;
      const hw = (items[i]?.width || 72) * 0.5;
      const hh = (items[i]?.height || 72) * 0.5;
      // Keep top-center clear so the message-in-a-bottle cork & rope read unobstructed
      if (Math.sin(ang) < -0.68 && Math.abs(Math.cos(ang)) < 0.42) {
        px += Math.cos(ang) >= 0 ? 115 : -115;
      }
      if (Math.sin(ang) > 0.58 && Math.abs(Math.cos(ang)) < 0.62) {
        py = Math.max(py, islCy + Math.min(paH * 0.45, 200));
        px += Math.cos(ang) >= 0 ? 160 : -160;
      }
      if (hitsBoat(px, py, hw, hh) && boatRect) {
        px += 130;
      }
      const [cx, cy] = clampAnchor(px, py, hw, hh);
      placed.push({ x: cx, y: cy, hw, hh });
    }
    // 4-pass pairwise repulsion so zero badges ever kiss or overlap
    for (let pass = 0; pass < 4; pass += 1) {
      for (let i = 0; i < placed.length; i += 1) {
        for (let j = i + 1; j < placed.length; j += 1) {
          const a = placed[i];
          const b = placed[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = Math.max(a.hw, b.hw) + Math.max(a.hh, b.hh) + 22;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.52;
            const ang = dist > 0.5 ? Math.atan2(dy, dx) : i * 0.7;
            const ox = Math.cos(ang) * push;
            const oy = Math.sin(ang) * push;
            [a.x, a.y] = clampAnchor(a.x - ox, a.y - oy, a.hw, a.hh);
            [b.x, b.y] = clampAnchor(b.x + ox, b.y + oy, b.hw, b.hh);
          }
        }
      }
    }
    placed.forEach((p) => anchors.push(toHud(p.x, p.y)));
  }

  return anchors;
}

function ActiveChapterBodies({ chapterIdx, items, playArea, exiting = false }) {
  const { size, gl } = useThree();
  const reducedMotion = useWorldStore((s) => s.reducedMotion);
  const setAiPopoverOpen = useWorldStore((s) => s.setAiPopoverOpen);
  const bodyRefs = useRef([]);
  const meshRefs = useRef([]);
  const hoverTRefs = useRef([]);
  const scaleRefs = useRef([]);
  const wakeOffsetsRef = useRef([]);
  const lastDragEndRef = useRef(0);
  const hoveredIdRef = useRef(null);
  const dragRef = useRef(null);
  const pendingExternalClickRef = useRef(null);
  const pointerStateRef = useRef({
    x: -9999,
    y: -9999,
    hudX: -9999,
    hudY: -9999,
    vx: 0,
    vy: 0,
    speed: 0,
    lastTs: 0,
    inside: false,
  });
  const mountedAtRef = useRef(performance.now());
  const exitStartedAtRef = useRef(0);
  const isMobile = size.width < 640;

  useEffect(() => {
    if (exiting && exitStartedAtRef.current === 0) {
      exitStartedAtRef.current = performance.now();
      hoveredIdRef.current = null;
      dragRef.current = null;
      worldMotion.activeDragId = null;
      lastDragEndRef.current = performance.now();
      pointerStateRef.current.vx = 0;
      pointerStateRef.current.vy = 0;
      pointerStateRef.current.speed = 0;
      worldMotion.items = [];
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    } else if (!exiting) {
      exitStartedAtRef.current = 0;
    }
  }, [exiting]);

  const anchors = useMemo(
    () => buildLayouts(items, chapterIdx, playArea, size.width, size.height),
    [items, chapterIdx, playArea, size.width, size.height]
  );

  const materials = useMemo(
    () => items.map((it) => createBlendMaterial(it.texture, it.hoverTexture)),
    [items]
  );

  useEffect(() => {
    return () => {
      materials.forEach((m) => m.dispose());
    };
  }, [materials]);

  useEffect(() => {
    mountedAtRef.current = performance.now();
    hoverTRefs.current = items.map(() => 0);
    scaleRefs.current = items.map(() => 1);
    worldMotion.playArea = { ...playArea };
    return () => {
      hoveredIdRef.current = null;
      dragRef.current = null;
      worldMotion.activeDragId = null;
      lastDragEndRef.current = performance.now();
      pointerStateRef.current.vx = 0;
      pointerStateRef.current.vy = 0;
      pointerStateRef.current.speed = 0;
      worldMotion.items = [];
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    };
  }, [chapterIdx, playArea, items]);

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

  useEffect(() => {
    const domEl = gl.domElement;
    const { pointer: ptrCfg, throw: throwCfg } = FLOAT_CONFIG;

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
      const now = performance.now();
      const pt = getCanvasCoords(e.clientX, e.clientY);
      const prev = pointerStateRef.current;

      if (prev.inside && prev.lastTs > 0) {
        const dtMs = Math.max(8, Math.min(80, now - prev.lastTs));
        const instVx = ((pt.x - prev.x) / dtMs) * 1000;
        const instVy = ((pt.y - prev.y) / dtMs) * 1000;
        const alpha = 1 - Math.exp(-dtMs / ptrCfg.velSmoothMs);
        prev.vx += (instVx - prev.vx) * alpha;
        prev.vy += (instVy - prev.vy) * alpha;
        prev.speed = Math.hypot(prev.vx, prev.vy);
      }
      prev.x = pt.x;
      prev.y = pt.y;
      prev.hudX = pt.hudX;
      prev.hudY = pt.hudY;
      prev.lastTs = now;
      prev.inside = true;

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
      drag.samples.push({ x: pt.hudX, y: pt.hudY, t: now });
      while (drag.samples.length > 2 && now - drag.samples[0].t > throwCfg.sampleWindowMs) {
        drag.samples.shift();
      }
    };

    const finishDrag = () => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      worldMotion.activeDragId = null;
      lastDragEndRef.current = performance.now();
      pointerStateRef.current.vx = 0;
      pointerStateRef.current.vy = 0;
      pointerStateRef.current.speed = 0;

      const dtDown = performance.now() - drag.downTime;
      const isClick =
        drag.movedDist < throwCfg.clickMaxDistPx && dtDown < throwCfg.clickMaxDurationMs;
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
        const vx = THREE.MathUtils.clamp(
          ((last.x - first.x) / dtMs) * 1000 * throwCfg.gain,
          -throwCfg.maxSpeedPxS,
          throwCfg.maxSpeedPxS
        );
        const vy = THREE.MathUtils.clamp(
          ((last.y - first.y) / dtMs) * 1000 * throwCfg.gain,
          -throwCfg.maxSpeedPxS,
          throwCfg.maxSpeedPxS
        );
        body.setLinvel({ x: vx, y: vy, z: 0 }, true);
        if (chapterIdx === 2) {
          body.setAngvel(
            {
              x: 0,
              y: 0,
              z: THREE.MathUtils.clamp(vx * throwCfg.angularGain, -throwCfg.maxAngVel, throwCfg.maxAngVel),
            },
            true
          );
        }
      }
    };

    const handleCanvasClick = () => {
      const pending = pendingExternalClickRef.current;
      if (!pending) return;
      pendingExternalClickRef.current = null;
      if (performance.now() - pending.ts <= throwCfg.externalClickWindowMs) {
        window.open(pending.href, '_blank', 'noopener,noreferrer');
      }
    };

    const handleLeave = () => {
      const prev = pointerStateRef.current;
      prev.inside = false;
      prev.vx = 0;
      prev.vy = 0;
      prev.speed = 0;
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
    const dtMs = dt * 1000;
    const t = state.clock.getElapsedTime();
    const elapsedMs = performance.now() - mountedAtRef.current;
    const drag = dragRef.current;
    const ptr = pointerStateRef.current;

    const { idle, spring, pointer: ptrCfg, hover, entrance, throw: throwCfg } = FLOAT_CONFIG;

    // Decay pointer velocity smoothly when cursor pauses so resting cursor exerts zero wake
    if (ptr.speed > 0 && performance.now() - ptr.lastTs > 20) {
      const decay = Math.exp(-dtMs / ptrCfg.velDecayMs);
      ptr.vx *= decay;
      ptr.vy *= decay;
      ptr.speed = Math.hypot(ptr.vx, ptr.vy);
      if (ptr.speed < 1) {
        ptr.vx = 0;
        ptr.vy = 0;
        ptr.speed = 0;
      }
    }

    const hudLeft = playArea.left - size.width * 0.5;
    const hudRight = playArea.right - size.width * 0.5;
    const hudTop = size.height * 0.5 - playArea.top;
    const hudBottom = size.height * 0.5 - playArea.bottom;

    const ampX = isMobile
      ? idle.mobileAmpX
      : chapterIdx === 2
        ? idle.ampX
        : chapterIdx === 4
          ? idle.certAmpX
          : idle.contactAmpX;
    const ampY = isMobile
      ? idle.mobileAmpY
      : chapterIdx === 2
        ? idle.ampY
        : chapterIdx === 4
          ? idle.certAmpY
          : idle.contactAmpY;
    const omegaX = (2 * Math.PI) / idle.periodX;
    const omegaY = (2 * Math.PI) / idle.periodY;
    const omegaRot = (2 * Math.PI) / idle.rotPeriodS;
    const rotAmpRad = THREE.MathUtils.degToRad(
      chapterIdx === 2 ? idle.rotAmpDeg : chapterIdx === 4 ? idle.certRotAmpDeg : 0
    );

    const kUnit = spring.omegaN * spring.omegaN;
    const cUnit = 2 * spring.zeta * spring.omegaN;
    const dampScale = Math.min(spring.maxDampStep, cUnit * dt);
    const speedGate = computePointerSpeedGate(ptr.speed);

    const liveItems = new Array(items.length);

    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      const anc = anchors[i] || [0, 0];
      const b = bodyRefs.current[i];
      const mesh = meshRefs.current[i];
      const mat = materials[i];
      const isHovered = hoveredIdRef.current === it.id;

      // S1 Entrance / Exit progression (visual offset + scale + opacity, never breaks physics colliders)
      const uEnt = reducedMotion
        ? 1
        : Math.max(0, Math.min(1, (elapsedMs - i * entrance.staggerMs) / entrance.durationMs));
      const eEnt = easePower2Out(uEnt);
      let visScale = entrance.startScale + (1 - entrance.startScale) * eEnt;
      let visOpacity = eEnt;
      let entOffX = (anc[0] >= 0 ? 1 : -1) * (1 - eEnt) * entrance.originOffsetSideX;
      let entOffY = -(1 - eEnt) * entrance.originOffsetY;

      if (exiting && exitStartedAtRef.current > 0) {
        const uExit = reducedMotion
          ? 1
          : Math.max(0, Math.min(1, (performance.now() - exitStartedAtRef.current) / FLOAT_CONFIG.exit.durationMs));
        const eExit = easePower2Out(uExit);
        visOpacity *= 1 - eExit;
        visScale *= 1 + (FLOAT_CONFIG.exit.endScale - 1) * eExit;
        entOffY += eExit * 12;
      }

      // S4 Exponential hover colour & scale transitions (refs + uniforms only, zero setState)
      const targetHoverT = isHovered && !exiting ? 1 : 0;
      const targetScale = isHovered && !exiting ? hover.scaleTarget : 1;
      if (reducedMotion) {
        hoverTRefs.current[i] = targetHoverT;
        scaleRefs.current[i] = targetScale;
      } else {
        const tauColor = isHovered && !exiting ? hover.tauColorInMs : hover.tauColorOutMs;
        const tauScale = isHovered && !exiting ? hover.tauScaleInMs : hover.tauScaleOutMs;
        hoverTRefs.current[i] +=
          (targetHoverT - hoverTRefs.current[i]) * (1 - Math.exp(-dtMs / tauColor));
        scaleRefs.current[i] +=
          (targetScale - scaleRefs.current[i]) * (1 - Math.exp(-dtMs / tauScale));
      }
      const hoverT = hoverTRefs.current[i];
      const curScale = scaleRefs.current[i];

      if (mat) {
        mat.uniforms.uHoverT.value = hoverT;
        mat.uniforms.uOpacity.value = visOpacity;
      }
      if (mesh) {
        mesh.position.set(entOffX, entOffY, i * 0.1 + (isHovered ? 2.5 : 0));
        mesh.scale.setScalar(curScale * visScale);
      }

      if (exiting) {
        continue;
      }

      if (!b) {
        liveItems[i] = {
          id: it.id,
          label: it.label,
          kind: it.kind,
          linkKind: it.linkKind,
          href: it.href || null,
          rotationDeg: 0,
          scale: curScale,
          hoverT,
          opacity: eEnt,
          entranceProgress: uEnt,
          home: { x: anc[0] + size.width * 0.5, y: size.height * 0.5 - anc[1] },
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

      const hw = it.width * 0.5 + 2;
      const hh = it.height * 0.5 + 2;

      if (!reducedMotion && !exiting) {
        const mass = b.mass() || 1;
        let wake = wakeOffsetsRef.current[i];
        if (!wake) {
          wake = { x: 0, y: 0 };
          wakeOffsetsRef.current[i] = wake;
        }
        if (drag && drag.idx === i) {
          wake.x = 0;
          wake.y = 0;
        } else if (chapterIdx === 2) {
          const wDecay = Math.exp(-dt * ptrCfg.wakeDecayRate);
          wake.x *= wDecay;
          wake.y *= wDecay;
          if (Math.hypot(wake.x, wake.y) < 0.05) {
            wake.x = 0;
            wake.y = 0;
          }
          // S3 Speed-gated pointer influence (Stack only, zero below 180px/s, clamped to 32px)
          if (
            isFinePointer &&
            !drag &&
            ptr.inside &&
            speedGate > 0 &&
            performance.now() - lastDragEndRef.current > ptrCfg.postDragSuppressMs
          ) {
            const rx = pos.x - ptr.hudX;
            const ry = pos.y - ptr.hudY;
            const dist = Math.hypot(rx, ry);
            const radius = Math.max(ptrCfg.radiusPx, it.width * 0.65);
            if (dist > 1 && dist < radius) {
              const falloff = 1 - dist / radius;
              const nx = rx / dist;
              const ny = ry / dist;
              const wakeStep = ptrCfg.wakeGain * speedGate * falloff * dt;
              wake.x += nx * wakeStep;
              wake.y += ny * wakeStep;
              const wakeCap = ptrCfg.maxDispPx * speedGate;
              const wakeLen = Math.hypot(wake.x, wake.y);
              if (wakeLen > wakeCap) {
                const s = wakeCap / wakeLen;
                wake.x *= s;
                wake.y *= s;
              }
              const curOffX = pos.x - (anc[0] + Math.sin(omegaX * t + it.seed) * ampX);
              const curOffY = pos.y - (anc[1] + Math.cos(omegaY * t + it.seed * 1.37) * ampY);
              const pushAlong = curOffX * nx + curOffY * ny;
              const impulseGate = Math.max(0, 1 - Math.max(0, pushAlong) / Math.max(1, wakeCap));
              if (impulseGate > 0) {
                const dv = Math.min(
                  ptrCfg.maxPushSpeedPxS * speedGate * falloff * impulseGate,
                  ptrCfg.pushStrength * speedGate * falloff * impulseGate * dt
                );
                const mag = dv * mass;
                b.applyImpulse({ x: nx * mag, y: ny * mag, z: 0 }, true);
              }
            }
          }
        } else {
          wake.x = 0;
          wake.y = 0;
        }

        const swayX = Math.sin(omegaX * t + it.seed) * ampX;
        const swayY = Math.cos(omegaY * t + it.seed * 1.37) * ampY;
        const targetX = THREE.MathUtils.clamp(anc[0] + swayX + wake.x, hudLeft + hw, hudRight - hw);
        const targetY = THREE.MathUtils.clamp(anc[1] + swayY + wake.y, hudBottom + hh, hudTop - hh);

        if (drag && drag.idx === i) {
          const dtx = THREE.MathUtils.clamp(
            drag.curHudX - drag.offsetX,
            hudLeft + hw,
            hudRight - hw
          );
          const dty = THREE.MathUtils.clamp(
            drag.curHudY - drag.offsetY,
            hudBottom + hh,
            hudTop - hh
          );
          b.setLinvel(
            {
              x: (dtx - pos.x) * throwCfg.dragFollowGain,
              y: (dty - pos.y) * throwCfg.dragFollowGain,
              z: 0,
            },
            true
          );
        } else {
          // Measured home spring: k = m * ω^2, c = 2 * m * ζ * ω (Rapier linearDamping ≈ 0)
          const vel = b.linvel();
          const dx = targetX - pos.x;
          const dy = targetY - pos.y;
          const ix = mass * (kUnit * dx * dt - vel.x * dampScale);
          const iy = mass * (kUnit * dy * dt - vel.y * dampScale);
          b.applyImpulse({ x: ix, y: iy, z: 0 }, true);

          // Upright restoring torque + subtle idle rotation oscillation (kept below 12° HARD cap)
          if (chapterIdx === 2 || chapterIdx === 4) {
            const targetRot = Math.sin(omegaRot * t + it.seed * 0.83) * rotAmpRad;
            const errRot = Math.atan2(Math.sin(angleZ - targetRot), Math.cos(angleZ - targetRot));
            const av = b.angvel().z;
            const iz = mass * ((it.width * it.width + it.height * it.height) / 12);
            const tz = (-errRot * spring.uprightK - av * spring.uprightC) * iz * dt;
            b.applyTorqueImpulse({ x: 0, y: 0, z: tz }, true);
          }

          // Gentle velocity brake while cursor hovers over a clickable Contact sphere
          if (chapterIdx === 5 && isHovered) {
            const v = b.linvel();
            b.setLinvel(
              { x: v.x * hover.contactHoverBrake, y: v.y * hover.contactHoverBrake, z: 0 },
              true
            );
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
        scale: curScale,
        hoverT,
        opacity: eEnt,
        entranceProgress: uEnt,
        home: { x: anc[0] + size.width * 0.5, y: size.height * 0.5 - anc[1] },
        screen: {
          x: pos.x + size.width * 0.5,
          y: size.height * 0.5 - pos.y,
          width: it.width,
          height: it.height,
        },
      };
    }

    if (!exiting) {
      worldMotion.items = liveItems;
    }
  });

  const hudLeft = playArea.left - size.width * 0.5;
  const hudRight = playArea.right - size.width * 0.5;
  const hudTop = size.height * 0.5 - playArea.top;
  const hudBottom = size.height * 0.5 - playArea.bottom;
  const wallHalf = 30;
  const { spring, throw: throwCfg } = FLOAT_CONFIG;

  // Boat safe-zone static collider obstacle (Stack, Certificates, Contact) with 12px margin
  const isPortrait = size.height > size.width;
  const boatZone = getBoatSafeZone(chapterIdx, isPortrait);
  let boatObs = null;
  if (boatZone) {
    const pad = 14;
    const zL = boatZone.left * size.width - pad;
    const zR = boatZone.right * size.width + pad;
    const zT = boatZone.top * size.height - pad;
    const zB = boatZone.bottom * size.height + pad;
    boatObs = {
      x: (zL + zR) * 0.5 - size.width * 0.5,
      y: size.height * 0.5 - (zT + zB) * 0.5,
      hw: (zR - zL) * 0.5,
      hh: (zB - zT) * 0.5,
    };
  }

  return (
    <group name={`hud-physics-${chapterIdx}`}>
      <RigidBody type="fixed" colliders={false} position={[0, hudTop + wallHalf, 0]}>
        <CuboidCollider args={[size.width, wallHalf, 25]} restitution={throwCfg.wallRestitution} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} position={[0, hudBottom - wallHalf, 0]}>
        <CuboidCollider args={[size.width, wallHalf, 25]} restitution={throwCfg.wallRestitution} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} position={[hudLeft - wallHalf, 0, 0]}>
        <CuboidCollider args={[wallHalf, size.height, 25]} restitution={throwCfg.wallRestitution} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} position={[hudRight + wallHalf, 0, 0]}>
        <CuboidCollider args={[wallHalf, size.height, 25]} restitution={throwCfg.wallRestitution} />
      </RigidBody>
      {boatObs && (
        <RigidBody type="fixed" colliders={false} position={[boatObs.x, boatObs.y, 0]}>
          <CuboidCollider args={[boatObs.hw, boatObs.hh, 25]} restitution={throwCfg.wallRestitution} />
        </RigidBody>
      )}

      {items.map((it, idx) => {
        const anc = anchors[idx] || [0, 0];
        const lockRot = chapterIdx === 5;
        const itemCursor =
          chapterIdx === 5 && it.linkKind !== 'none' ? 'pointer' : 'grab';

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
            linearDamping={spring.rapierLinearDamping}
            angularDamping={spring.rapierAngularDamping}
            restitution={chapterIdx === 4 ? throwCfg.certRestitution : throwCfg.restitution}
            friction={throwCfg.friction}
          >
            {it.shape === 'ball' ? (
              <BallCollider args={[it.radius]} />
            ) : (
              <CuboidCollider args={[it.width * 0.5 + 2, it.height * 0.5 + 2, 10]} />
            )}

            <mesh
              ref={(el) => {
                meshRefs.current[idx] = el;
              }}
              position={[0, 0, idx * 0.1]}
              renderOrder={idx}
              material={materials[idx]}
              onPointerOver={(e) => {
                if (exiting) return;
                e.stopPropagation();
                hoveredIdRef.current = it.id;
                if (typeof document !== 'undefined') {
                  document.body.style.cursor = itemCursor;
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
                if (exiting) return;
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
                pointerStateRef.current.x = sx;
                pointerStateRef.current.y = sy;
                pointerStateRef.current.hudX = hudX;
                pointerStateRef.current.hudY = hudY;
                pointerStateRef.current.inside = true;
              }}
            >
              <planeGeometry args={[it.width, it.height]} />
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
      // MentorPick intentionally omitted in PROFILE.links (contains roll number) -> stays non-link badge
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
      prev.stackChips.forEach((c) => {
        c.texture?.dispose();
        c.hoverTexture?.dispose();
      });
      prev.certCards.forEach((c) => {
        c.texture?.dispose();
        c.hoverTexture?.dispose();
      });
      prev.socialItems.forEach((c) => {
        c.texture?.dispose();
        c.hoverTexture?.dispose();
      });
    }
    prevBundleRef.current = bundle;
  }, [bundle]);

  const [mountedChapter, setMountedChapter] = useState(null);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (isPhysicsChapter) {
      setMountedChapter(chapterIdx);
      setExiting(false);
      return undefined;
    }
    if (mountedChapter !== null) {
      worldMotion.items = [];
      if (reducedMotion) {
        setMountedChapter(null);
        setExiting(false);
        return undefined;
      }
      setExiting(true);
      const timer = window.setTimeout(() => {
        setMountedChapter(null);
        setExiting(false);
      }, FLOAT_CONFIG.exit.durationMs);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isPhysicsChapter, chapterIdx, mountedChapter, reducedMotion]);

  const activeItems = useMemo(() => {
    if (mountedChapter === null) return [];
    if (mountedChapter === 2) return bundle.stackChips.slice(0, maxStack);
    if (mountedChapter === 4) return bundle.certCards;
    if (mountedChapter === 5) return bundle.socialItems;
    return [];
  }, [mountedChapter, bundle, maxStack]);

  const playArea = useMemo(
    () => computePlayArea(size.width, size.height, mountedChapter ?? chapterIdx),
    [size.width, size.height, mountedChapter, chapterIdx]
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
    <Hud renderPriority={3}>
      <OrthoHudCamera />
      <Physics
        gravity={[0, 0, 0]}
        colliders={false}
        timeStep={1 / 60}
        paused={!isPhysicsChapter || exiting || reducedMotion}
      >
        {mountedChapter !== null && activeItems.length > 0 && (
          <ActiveChapterBodies
            key={mountedChapter}
            chapterIdx={mountedChapter}
            items={activeItems}
            playArea={playArea}
            exiting={exiting}
          />
        )}
      </Physics>
    </Hud>
  );
}
