import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ISLAND_DEFS, STOP_U, getCameraPoseAtU } from '../../data/world';
import { useWorldStore } from '../../lib/worldStore';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

function makeTightWordTexture(text, color = '#14204F') {
  const fontSize = 240;
  const font = `900 ${fontSize}px "Inter Tight", "Inter", "Arial Black", system-ui, -apple-system, "Segoe UI", sans-serif`;
  const cvs = document.createElement('canvas');
  const ctx = cvs.getContext('2d');
  ctx.font = font;
  // Tight display tracking matching mingshendu.com
  if ('letterSpacing' in ctx) ctx.letterSpacing = '-13px';
  const metrics = ctx.measureText(text);
  const padX = 8;
  const padY = 16;
  const w = Math.ceil(metrics.width + padX * 2);
  const h = Math.ceil(fontSize * 1.12 + padY * 2);
  cvs.width = w;
  cvs.height = h;

  ctx.clearRect(0, 0, w, h);
  ctx.font = font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '-13px';
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, padX, padY + fontSize * 0.88);

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { tex, aspect: w / h };
}

// Damped overshoot spring: starts tilted past 90deg (-118deg = -2.06 rad), swings past 0deg, settles cleanly at 0deg
function flipAngleAt(t) {
  if (t <= 0) return -2.06;
  if (t >= 1) return 0;
  const decay = Math.exp(-5.0 * t);
  const osc = Math.cos(t * Math.PI * 2.25);
  return -2.06 * decay * osc;
}

export default function HeroTitle3D() {
  const { size } = useThree();
  const ready = useWorldStore((s) => s.ready);
  const chapter = useWorldStore((s) => s.chapter);
  const target = useWorldStore((s) => s.target);
  const moving = useWorldStore((s) => s.moving);
  const reducedMotion = useWorldStore((s) => s.reducedMotion);

  const isPortrait = size.height > size.width;
  const active = ready && chapter === 0 && target === 0 && !moving;

  const w1Ref = useRef(null);
  const w2Ref = useRef(null);
  const w3Ref = useRef(null);
  const clockRef = useRef({ elapsed: 0, opacity: 0, wasActive: false });

  const words = useMemo(() => {
    const a = makeTightWordTexture('This is');
    const b = makeTightWordTexture("Charan's");
    const c = makeTightWordTexture('portfolio.');
    return { a, b, c };
  }, []);

  useEffect(() => () => {
    words.a.tex.dispose();
    words.b.tex.dispose();
    words.c.tex.dispose();
  }, [words]);

  // Exact frustum-calibrated placement directly behind the Hi island hut & palms,
  // matching mingshendu.com screen coordinates (Line 1: x=2.4%..60%, y=13%; Line 2: x=18%..57%, tucked behind hut/palms).
  const layout = useMemo(() => {
    const aspect = size.width / Math.max(1, size.height);
    const fovDeg = isPortrait ? 55 : 45;
    const { camPos, lookTarget } = getCameraPoseAtU(STOP_U[0], isPortrait, aspect);
    const fwd = new THREE.Vector3().subVectors(lookTarget, camPos).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, WORLD_UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();

    const hiIsl = ISLAND_DEFS[0];
    const islCenter = new THREE.Vector3(hiIsl.center[0], 0, hiIsl.center[2]);
    // Distance along camera forward ray to the Hi island center, then place strictly behind the island/hut/palms (+10u)
    const islDepth = new THREE.Vector3().subVectors(islCenter, camPos).dot(fwd);
    const dist = islDepth + (isPortrait ? 12 : 10);

    const halfH = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5)) * dist;
    const halfW = halfH * aspect;
    const planeW = halfW * 2;
    const planeH = halfH * 2;

    // Helper: screen normalized (0..1 left->right, 0..1 top->bottom) -> local (x, y) on the plane
    const toLocal = (sx, sy) => [
      (sx - 0.5) * planeW,
      (0.5 - sy) * planeH,
    ];

    const origin = new THREE.Vector3().copy(camPos).addScaledVector(fwd, dist);
    const back = fwd.clone().negate();
    const mat = new THREE.Matrix4().makeBasis(right, up, back);
    const quat = new THREE.Quaternion().setFromRotationMatrix(mat);

    if (isPortrait) {
      const h1 = planeH * 0.088;
      const wA = h1 * words.a.aspect;
      const wB = h1 * words.b.aspect;
      const h2 = planeH * 0.088;
      const wC = h2 * words.c.aspect;
      const [l1x, l1y] = toLocal(0.5, 0.19);
      const [l2x, l2y] = toLocal(0.5, 0.285);
      const row1W = wA + wB;
      return {
        position: [origin.x, origin.y, origin.z],
        quaternion: quat,
        a: { w: wA, h: h1, x: l1x - row1W * 0.5 + wA * 0.5, y: l1y },
        b: { w: wB, h: h1, x: l1x - row1W * 0.5 + wA + wB * 0.5, y: l1y },
        c: { w: wC, h: h2, x: l2x, y: l2y },
      };
    }

    // Desktop exact mingshendu.com ratios (clears distant ABOUT island while tucking cleanly behind Hi hut/palms):
    const targetRow1W = planeW * 0.49;
    const natRow1Aspect = words.a.aspect + words.b.aspect;
    const h1 = targetRow1W / natRow1Aspect;
    const wA = h1 * words.a.aspect;
    const wB = h1 * words.b.aspect;
    const wordGap = h1 * 0.14;

    const h2 = h1 * 1.04;
    const wC = h2 * words.c.aspect;

    const [row1Left, row1Top] = toLocal(0.024, 0.105);
    const row1Cy = row1Top - h1 * 0.5;

    const [row2Left, row2Top] = toLocal(0.10, 0.222);
    const row2Cy = row2Top - h2 * 0.5;

    return {
      position: [origin.x, origin.y, origin.z],
      quaternion: quat,
      a: { w: wA, h: h1, x: row1Left + wA * 0.5, y: row1Cy },
      b: { w: wB, h: h1, x: row1Left + wA + wordGap + wB * 0.5, y: row1Cy },
      c: { w: wC, h: h2, x: row2Left + wC * 0.5, y: row2Cy },
    };
  }, [isPortrait, size.width, size.height, words]);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const st = clockRef.current;

    if (active && !st.wasActive) {
      st.elapsed = 0;
      st.wasActive = true;
    } else if (!active && st.wasActive) {
      st.wasActive = false;
    }

    if (active) {
      st.elapsed += dt;
      st.opacity = Math.min(1, st.opacity + dt * 5.0);
    } else {
      st.opacity = Math.max(0, st.opacity - dt * 6.0);
    }

    // 3 chained overlapping animations:
    // Part 1: "This is "   [0.00s -> 0.58s]
    // Part 2: "Charan's"   [0.46s -> 1.04s]  (starts near end of 1st!)
    // Part 3: "portfolio." [0.92s -> 1.50s]  (starts near end of 2nd!)
    const dur = 0.58;
    const t1 = reducedMotion ? 1 : Math.max(0, Math.min(1, (st.elapsed - 0.0) / dur));
    const t2 = reducedMotion ? 1 : Math.max(0, Math.min(1, (st.elapsed - 0.46) / dur));
    const t3 = reducedMotion ? 1 : Math.max(0, Math.min(1, (st.elapsed - 0.92) / dur));

    const apply = (ref, tNorm) => {
      const grp = ref.current;
      if (!grp) return;
      grp.rotation.x = flipAngleAt(tNorm);
      const mesh = grp.children[0];
      if (mesh?.material) {
        // Strictly opacity 0 until this word's animation actually begins (no ghosted flipped word)
        const localFade = tNorm <= 0 ? 0 : Math.min(1, tNorm * 4.5);
        mesh.material.opacity = st.opacity * localFade;
        mesh.visible = tNorm > 0 && mesh.material.opacity > 0.01;
      }
    };

    apply(w1Ref, t1);
    apply(w2Ref, t2);
    apply(w3Ref, t3);
  });

  return (
    <group position={layout.position} quaternion={layout.quaternion} name="hero-title-3d">
      <group ref={w1Ref} position={[layout.a.x, layout.a.y, 0]}>
        <mesh renderOrder={1}>
          <planeGeometry args={[layout.a.w, layout.a.h]} />
          <meshBasicMaterial
            map={words.a.tex}
            transparent
            opacity={0}
            depthTest
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      <group ref={w2Ref} position={[layout.b.x, layout.b.y, 0]}>
        <mesh renderOrder={1}>
          <planeGeometry args={[layout.b.w, layout.b.h]} />
          <meshBasicMaterial
            map={words.b.tex}
            transparent
            opacity={0}
            depthTest
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      <group ref={w3Ref} position={[layout.c.x, layout.c.y, 0]}>
        <mesh renderOrder={1}>
          <planeGeometry args={[layout.c.w, layout.c.h]} />
          <meshBasicMaterial
            map={words.c.tex}
            transparent
            opacity={0}
            depthTest
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
}
