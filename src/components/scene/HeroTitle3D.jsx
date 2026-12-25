import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getCameraPoseAtU, STOP_U } from '../../data/world';
import { useWorldStore } from '../../lib/worldStore';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

function makeWordTexture(text, fontSize = 190, color = '#141E3A') {
  const cvs = document.createElement('canvas');
  const ctx = cvs.getContext('2d');
  const font = `800 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.font = font;
  const metrics = ctx.measureText(text);
  const padX = 24;
  const padY = 30;
  const w = Math.ceil(metrics.width + padX * 2);
  const h = Math.ceil(fontSize * 1.18 + padY * 2);
  cvs.width = w;
  cvs.height = h;

  ctx.clearRect(0, 0, w, h);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, padX, h * 0.5);

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return { tex, aspect: w / h };
}

// Damped overshoot curve: starts rotated >90deg (1.98 rad ≈ 113deg), swings past 0 to negative overshoot, settles at 0
function flipAngleAt(t) {
  if (t <= 0) return -1.98;
  if (t >= 1) return 0;
  // Critically-underdamped spring response feel
  const decay = Math.exp(-5.2 * t);
  const osc = Math.cos(t * Math.PI * 2.15);
  return -1.98 * decay * osc;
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
    const a = makeWordTexture('This is ');
    const b = makeWordTexture("Charan's");
    const c = makeWordTexture('portfolio.');
    return { a, b, c };
  }, []);

  useEffect(() => () => {
    words.a.tex.dispose();
    words.b.tex.dispose();
    words.c.tex.dispose();
  }, [words]);

  // Compute exact 3D placement strictly BEHIND the Hi island (island center is [-4, 0, -36]),
  // facing straight at the settled Hi camera pose so true 3D depth occlusion hides lower letters behind the hut/island.
  const pose = useMemo(() => {
    const aspect = size.width / Math.max(1, size.height);
    const { camPos, lookTarget } = getCameraPoseAtU(STOP_U[0], isPortrait, aspect);
    const fwd = new THREE.Vector3().subVectors(lookTarget, camPos).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, WORLD_UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();

    // Place behind the Hi island (~82u from camera vs island at ~70u), raised clear of water plane
    const dist = isPortrait ? 105 : 88;
    const center = new THREE.Vector3()
      .copy(camPos)
      .addScaledVector(fwd, dist)
      .addScaledVector(right, isPortrait ? 0 : -11.0)
      .addScaledVector(up, isPortrait ? 18 : 16.2);

    const back = fwd.clone().negate();
    const mat = new THREE.Matrix4().makeBasis(right, up, back);
    const quat = new THREE.Quaternion().setFromRotationMatrix(mat);
    return { position: [center.x, center.y, center.z], quaternion: quat };
  }, [isPortrait, size.width, size.height]);

  const wordH = isPortrait ? 11.5 : 10.6;
  const wA = wordH * words.a.aspect;
  const wB = wordH * words.b.aspect;
  const wC = wordH * words.c.aspect;
  const row1Total = wA + wB;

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
      st.opacity = Math.min(1, st.opacity + dt * 4.5);
    } else {
      st.opacity = Math.max(0, st.opacity - dt * 5.0);
    }

    // 3 chained overlapping animations (overshoot >90deg, swing back):
    // Part 1: "This is "   [0.00s -> 0.56s]
    // Part 2: "Charan's"   [0.42s -> 0.98s]  (starts near end of 1st!)
    // Part 3: "portfolio." [0.84s -> 1.40s]  (starts near end of 2nd!)
    const dur = 0.56;
    const t1 = reducedMotion ? 1 : Math.max(0, Math.min(1, (st.elapsed - 0.0) / dur));
    const t2 = reducedMotion ? 1 : Math.max(0, Math.min(1, (st.elapsed - 0.42) / dur));
    const t3 = reducedMotion ? 1 : Math.max(0, Math.min(1, (st.elapsed - 0.84) / dur));

    const apply = (ref, tNorm) => {
      const grp = ref.current;
      if (!grp) return;
      grp.rotation.x = flipAngleAt(tNorm);
      const mesh = grp.children[0];
      if (mesh?.material) {
        const localFade = Math.min(1, 0.15 + tNorm * 4.0);
        mesh.material.opacity = st.opacity * localFade;
        mesh.visible = mesh.material.opacity > 0.01;
      }
    };

    apply(w1Ref, t1);
    apply(w2Ref, t2);
    apply(w3Ref, t3);
  });

  return (
    <group position={pose.position} quaternion={pose.quaternion} name="hero-title-3d">
      {/* Row 1: "This is " (left) */}
      <group
        ref={w1Ref}
        position={[-row1Total * 0.5 + wA * 0.5, wordH * 0.48, 0]}
      >
        <mesh renderOrder={1}>
          <planeGeometry args={[wA, wordH]} />
          <meshBasicMaterial
            map={words.a.tex}
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Row 1: "Charan's" (right) */}
      <group
        ref={w2Ref}
        position={[-row1Total * 0.5 + wA + wB * 0.5, wordH * 0.48, 0]}
      >
        <mesh renderOrder={1}>
          <planeGeometry args={[wB, wordH]} />
          <meshBasicMaterial
            map={words.b.tex}
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Row 2: "portfolio." (lower, occluded behind the Hi island & hut!) */}
      <group
        ref={w3Ref}
        position={[wC * 0.08, -wordH * 0.42, 0]}
      >
        <mesh renderOrder={1}>
          <planeGeometry args={[wC, wordH]} />
          <meshBasicMaterial
            map={words.c.tex}
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
}
