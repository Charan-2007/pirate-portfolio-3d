import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { createPortal } from '@react-three/fiber';
import * as THREE from 'three';
import { ISLAND_DEFS } from '../../data/world';
import { getTune, subscribeTune } from '../../data/tuneConfig';
import { createBlockWord } from '../../lib/placeholderEmblems';
import { useWorldStore, worldMotion } from '../../lib/worldStore';

const TMP_BOX = new THREE.Box3();
const TMP_SIZE = new THREE.Vector3();
const TMP_CENTER = new THREE.Vector3();

// Static, perfectly frontal 3D extruded block letters rendered in an ortho overlay pass
// after the world. Never rotates, bobs, or sways; fades opacity only (0.25s) on arrival.
export default function ChapterLetters() {
  const { gl, size } = useThree();
  const chapter = useWorldStore((s) => s.chapter);
  const target = useWorldStore((s) => s.target);
  const locked = useWorldStore((s) => s.locked);
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const reducedMotion = useWorldStore((s) => s.reducedMotion);

  const [tuneTick, setTuneTick] = useState(0);
  useEffect(() => subscribeTune(() => setTuneTick((v) => v + 1)), []);

  const orthoScene = useMemo(() => new THREE.Scene(), []);
  const orthoCam = useMemo(() => {
    const c = new THREE.OrthographicCamera(-640, 640, 360, -360, 0.1, 200);
    c.position.set(0, 0, 100);
    c.lookAt(0, 0, 0);
    return c;
  }, []);

  // Crisp directional + ambient lighting dedicated to the static 3D block letters
  useEffect(() => {
    const amb = new THREE.AmbientLight('#FFFFFF', 0.92);
    const key = new THREE.DirectionalLight('#FFFFFF', 1.45);
    key.position.set(20, 45, 80);
    orthoScene.add(amb, key);
    return () => {
      orthoScene.remove(amb, key);
    };
  }, [orthoScene]);

  useEffect(() => {
    orthoCam.left = -size.width * 0.5;
    orthoCam.right = size.width * 0.5;
    orthoCam.top = size.height * 0.5;
    orthoCam.bottom = -size.height * 0.5;
    orthoCam.updateProjectionMatrix();
  }, [orthoCam, size.width, size.height]);

  const useHalftone = effectiveQuality !== 'low';
  const words = useMemo(() => {
    const map = {};
    ISLAND_DEFS.forEach((isl) => {
      const grp = createBlockWord(isl.word, {
        color: '#FFFFFF',
        depth: 0.72,
        cell: 0.42,
        halftone: useHalftone,
        outlines: useHalftone,
      });
      // Reset any tilt so letters sit strictly frontal with zero perspective slant
      grp.rotation.set(0, 0, 0);
      grp.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          obj.material = obj.material.clone();
          obj.material.transparent = true;
          obj.material.opacity = 1;
        }
      });
      // Measure unscaled bounds once for exact viewport sizing
      grp.updateMatrixWorld(true);
      TMP_BOX.setFromObject(grp);
      TMP_BOX.getSize(TMP_SIZE);
      TMP_BOX.getCenter(TMP_CENTER);
      map[isl.id] = {
        group: grp,
        natW: Math.max(0.01, TMP_SIZE.x),
        natH: Math.max(0.01, TMP_SIZE.y),
        centerOffsetX: TMP_CENTER.x,
        centerOffsetY: TMP_CENTER.y,
      };
    });
    return map;
  }, [useHalftone]);

  const fadeRef = useRef({ activeId: null, startedAt: 0, opacity: 0 });
  const settledPoseRef = useRef({});
  const rootRef = useRef(null);

  const visible = !locked && chapter === target;
  const activeIsl = ISLAND_DEFS.find((i) => i.chapterIndex === chapter) || null;

  useEffect(() => {
    if (visible && activeIsl) {
      fadeRef.current = {
        activeId: activeIsl.id,
        startedAt: performance.now(),
        opacity: reducedMotion ? 1 : 0,
      };
    } else {
      fadeRef.current = { activeId: null, startedAt: 0, opacity: 0 };
      worldMotion.activeLetters = null;
    }
  }, [visible, activeIsl, reducedMotion]);

  // Clear cached pose on viewport resize or tune change so letters recompute strictly on settle
  useEffect(() => {
    settledPoseRef.current = {};
  }, [size.width, size.height, tuneTick]);

  // Render strictly after main world (priority 2) without clearing color
  useFrame(() => {
    if (!visible || !activeIsl) {
      worldMotion.activeLetters = null;
      return;
    }

    const entry = words[activeIsl.id];
    if (!entry) return;

    // Fade opacity only (0.25s), never move or rotate
    const f = fadeRef.current;
    if (reducedMotion || worldMotion.reducedMotion) {
      f.opacity = 1;
    } else {
      const elapsed = Math.max(0, (performance.now() - f.startedAt) / 250);
      f.opacity = Math.min(1, elapsed);
    }

    entry.group.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.material.opacity = f.opacity;
      }
    });

    // Compute exact frontal placement strictly ONCE per settled stop (+resize/tune)
    let pose = settledPoseRef.current[activeIsl.id];
    if (!pose) {
      const vw = size.width;
      const vh = size.height;
      const isMobile = vw < 640;
      const tune = getTune();
      const lScale = tune.letters?.scale ?? 1.0;
      const offsetYPct = tune.letters?.offsetY ?? 0;

      // Enforce exact size bands: height >= 9% vh desktop (>= 7% vh phone), width 28%-55% vw
      const minH = vh * (isMobile ? 0.075 : 0.095);
      const minW = vw * 0.285;
      const maxW = vw * 0.54;
      let targetH = Math.max(minH, vh * (isMobile ? 0.088 : 0.105)) * lScale;
      let targetW = targetH * (entry.natW / entry.natH);

      if (targetW < minW) {
        targetW = minW;
        // Keep height natural or at least minH
        targetH = Math.max(minH, targetW * (entry.natH / entry.natW));
      }
      if (targetW > maxW) {
        targetW = maxW;
        // On narrow viewports keep height >= minH by condensing horizontally cleanly
        const naturalH = targetW * (entry.natH / entry.natW);
        targetH = Math.max(minH, naturalH);
      }
      // Clamp desktop height cleanly so tall short words (HI) don't swallow the island
      const maxH = vh * (isMobile ? 0.13 : 0.16);
      if (targetH > maxH) {
        targetH = maxH;
      }

      const scaleX = targetW / entry.natW;
      const scaleY = targetH / entry.natH;
      const scaleZ = Math.min(scaleX, scaleY);

      // Anchor horizontally at island center, vertically near lower front of island screen box
      const islScreen = (worldMotion.islands || []).find((i) => i.chapterIndex === chapter);
      let cx = islScreen?.box
        ? (islScreen.box.left + islScreen.box.right) * 0.5
        : isMobile
          ? vw * 0.5
          : chapter === 0 || chapter === 1
            ? vw * 0.26
            : chapter === 3
              ? vw * 0.22
              : vw * 0.5;
      let cy = islScreen?.box
        ? islScreen.box.bottom - targetH * 0.35
        : vh * 0.58;

      cy += (offsetYPct / 100) * vh;

      // Clamp away from topbar, timeline, and right-side DOM card / Projects bottom list
      const tbBottom = typeof document !== 'undefined'
        ? document.querySelector('[data-testid="topbar"]')?.getBoundingClientRect()?.bottom || 64
        : 64;
      const tlTop = typeof document !== 'undefined'
        ? document.querySelector('[data-testid="timeline"]')?.getBoundingClientRect()?.top || (vh - 64)
        : vh - 64;
      const cardRect = typeof document !== 'undefined'
        ? document.querySelector('[data-testid="card"]')?.getBoundingClientRect() || null
        : null;

      if (!isMobile && cardRect && cardRect.width > 0) {
        cx = Math.min(cx, cardRect.left - targetW * 0.5 - 16);
      }
      if (!isMobile && chapter === 3) {
        // Place cleanly above Projects bottom-left list and in left half
        const listRect = typeof document !== 'undefined'
          ? document.querySelector('[data-testid="projects-list"]')?.getBoundingClientRect() || null
          : null;
        if (listRect && listRect.height > 0) {
          cy = Math.min(cy, listRect.top - targetH * 0.5 - 14);
        }
        cx = Math.min(cx, vw * 0.45 - targetW * 0.5 + targetW * 0.25);
        // Keep left-half PROJECTS readable inside viewport
        cx = Math.max(targetW * 0.5 + 14, Math.min(cx, vw * 0.52 - targetW * 0.5));
      }
      if (isMobile && cardRect && cardRect.height > 0) {
        cy = Math.min(cy, cardRect.top - targetH * 0.5 - 14);
      }
      if (isMobile && chapter === 3) {
        const listRect = typeof document !== 'undefined'
          ? document.querySelector('[data-testid="projects-list"]')?.getBoundingClientRect() || null
          : null;
        if (listRect && listRect.height > 0) {
          cy = Math.min(cy, listRect.top - targetH * 0.5 - 16);
        }
      }
      // On centered island chapters keep letters centered cleanly between island base and timeline
      if (chapter === 2 || chapter === 4 || chapter === 5) {
        cx = vw * 0.5;
        if (isMobile) {
          cy = Math.min(cy, tlTop - targetH * 0.5 - 18);
        } else {
          cy = Math.min(tlTop - targetH * 0.5 - 24, Math.max(tbBottom + 80, vh * 0.65 + (offsetYPct / 100) * vh));
        }
      }

      cx = Math.max(targetW * 0.5 + 12, Math.min(vw - targetW * 0.5 - 12, cx));
      cy = Math.max(tbBottom + targetH * 0.5 + 12, Math.min(tlTop - targetH * 0.5 - 12, cy));

      pose = {
        cx,
        cy,
        w: targetW,
        h: targetH,
        scaleX,
        scaleY,
        scaleZ,
        hudX: cx - vw * 0.5 - entry.centerOffsetX * scaleX,
        hudY: vh * 0.5 - cy - entry.centerOffsetY * scaleY,
      };
      settledPoseRef.current[activeIsl.id] = pose;
    }

    const root = rootRef.current;
    if (root) {
      root.position.set(pose.hudX, pose.hudY, 0);
      root.rotation.set(0, 0, 0);
      root.scale.set(pose.scaleX, pose.scaleY, pose.scaleZ);
    }

    const box = {
      left: pose.cx - pose.w * 0.5,
      right: pose.cx + pose.w * 0.5,
      top: pose.cy - pose.h * 0.5,
      bottom: pose.cy + pose.h * 0.5,
    };

    // Update active letters metadata for HARD test verification
    worldMotion.activeLetters = {
      id: activeIsl.id,
      chapterIndex: activeIsl.chapterIndex,
      box,
      width: pose.w,
      height: pose.h,
      widthPct: pose.w / size.width,
      heightPct: pose.h / size.height,
      topEdgeDeg: 0,
      bottomEdgeDeg: 0,
      leftRightHeightDiffPct: 0,
      faceNormalDeg: 0,
      pos: { x: pose.hudX, y: pose.hudY, z: 0 },
      rot: { x: 0, y: 0, z: 0 },
      corners: [
        { x: box.left, y: box.top },
        { x: box.right, y: box.top },
        { x: box.right, y: box.bottom },
        { x: box.left, y: box.bottom },
      ],
    };

    // Also mirror onto worldMotion.islands[chapter].lettersBox
    const islMeta = (worldMotion.islands || []).find((i) => i.chapterIndex === chapter);
    if (islMeta) {
      islMeta.lettersBox = box;
    }

    const prevAutoClear = gl.autoClear;
    gl.autoClear = false;
    gl.clearDepth();
    gl.render(orthoScene, orthoCam);
    gl.autoClear = prevAutoClear;
  }, 2);

  return createPortal(
    <group ref={rootRef} name="static-frontal-letters">
      {visible && activeIsl && words[activeIsl.id] && (
        <primitive object={words[activeIsl.id].group} />
      )}
    </group>,
    orthoScene
  );
}
