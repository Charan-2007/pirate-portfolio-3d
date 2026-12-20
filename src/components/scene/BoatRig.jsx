import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore, worldMotion } from '../../lib/worldStore';
import { getTune } from '../../data/tuneConfig';
import { useModelCache } from './ModelCache';

const TEMP_VEC = new THREE.Vector3();
const BOX_CORNER = new THREE.Vector3();
const WAKE_DUMMY = new THREE.Object3D();
const WAKE_COLOR_START = new THREE.Color('#F5FBFF');
const WAKE_COLOR_END = new THREE.Color('#2F9EC0');
const WAKE_COLOR_TMP = new THREE.Color();
const WAKE_COUNT = 16;

function FallbackBoat() {
  return (
    <>
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.4, 0.7, 2.8]} />
        <meshStandardMaterial color="#C86D44" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.38, 1.7]} rotation={[Math.PI * 0.5, 0, 0]} castShadow>
        <coneGeometry args={[0.7, 0.9, 4]} />
        <meshStandardMaterial color="#E8D9B0" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.92, -0.3]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.55, 1.05]} />
        <meshStandardMaterial color="#EDEDED" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.75, 0.25]} castShadow>
        <cylinderGeometry args={[0.06, 0.08, 2.1, 8]} />
        <meshStandardMaterial color="#6D4C3D" roughness={0.9} />
      </mesh>
      <mesh position={[0, 2.45, -0.15]}>
        <boxGeometry args={[0.08, 0.45, 0.75]} />
        <meshStandardMaterial color="#7C5CFF" roughness={0.6} />
      </mesh>
    </>
  );
}

export default function BoatRig() {
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const wakeRef = useRef(null);
  const { camera, size } = useThree();
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const showWake = effectiveQuality !== 'low';
  const { boatTemplate } = useModelCache();

  const wakeStateRef = useRef({
    lastX: worldMotion.boat.x,
    lastZ: worldMotion.boat.z,
    emitCooldown: 0,
    cursor: 0,
    side: 1,
    particles: Array.from({ length: WAKE_COUNT }, () => ({
      active: false,
      age: 0,
      life: 1.0,
      x: 0,
      z: 0,
      yaw: 0,
    })),
  });

  const { wakeGeo, wakeMat } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.95, 0.95);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    return { wakeGeo: geo, wakeMat: mat };
  }, []);

  useEffect(() => {
    worldMotion.boatHasMap = Boolean(boatTemplate?.hasMap);
    return () => {
      worldMotion.boatHasMap = false;
    };
  }, [boatTemplate]);

  useFrame((state, delta) => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer) return;

    const bx = worldMotion.boat.x;
    const by = worldMotion.boat.y;
    const bz = worldMotion.boat.z;
    const yaw = worldMotion.boat.yaw;

    outer.position.set(bx, by, bz);
    outer.rotation.set(0, yaw, 0);

    // Live boat scale from tuneConfig.boat.targetSize (ModelCache normalizes ship-medium to 3.2u)
    const targetBoatSize = getTune().boat.targetSize ?? 4.2;
    const liveScale = targetBoatSize / 3.2;

    if (inner) {
      inner.scale.setScalar(liveScale);
      if (worldMotion.reducedMotion || worldMotion.moving) {
        inner.position.y = 0;
        inner.rotation.z = 0;
      } else {
        const t = state.clock.getElapsedTime();
        inner.position.y = Math.sin(t * ((Math.PI * 2) / 3)) * 0.12;
        inner.rotation.z =
          Math.cos(t * ((Math.PI * 2) / 3.4)) * THREE.MathUtils.degToRad(2);
      }
    }

    // Update instanced fading wake quads behind stern on Medium/High
    const wakeMesh = wakeRef.current;
    if (wakeMesh && showWake) {
      const ws = wakeStateRef.current;
      const dt = Math.min(delta, 0.05);
      const stepDist = Math.hypot(bx - ws.lastX, bz - ws.lastZ);
      ws.lastX = bx;
      ws.lastZ = bz;

      if (!worldMotion.reducedMotion && worldMotion.moving && stepDist > 0.02) {
        ws.emitCooldown -= dt;
        if (ws.emitCooldown <= 0) {
          ws.emitCooldown = 0.065;
          const p = ws.particles[ws.cursor];
          ws.cursor = (ws.cursor + 1) % WAKE_COUNT;
          ws.side *= -1;
          const fwdX = Math.sin(yaw);
          const fwdZ = Math.cos(yaw);
          const rightX = Math.cos(yaw);
          const rightZ = -Math.sin(yaw);
          p.active = true;
          p.age = 0;
          p.life = 0.95;
          p.x = bx - fwdX * 1.65 + rightX * (0.42 * ws.side);
          p.z = bz - fwdZ * 1.65 + rightZ * (0.42 * ws.side);
          p.yaw = yaw + 0.35 * ws.side;
        }
      }

      for (let i = 0; i < WAKE_COUNT; i += 1) {
        const p = ws.particles[i];
        if (!p.active || worldMotion.reducedMotion) {
          WAKE_DUMMY.position.set(bx, -5, bz);
          WAKE_DUMMY.scale.setScalar(0.0001);
          WAKE_DUMMY.updateMatrix();
          wakeMesh.setMatrixAt(i, WAKE_DUMMY.matrix);
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          WAKE_DUMMY.position.set(bx, -5, bz);
          WAKE_DUMMY.scale.setScalar(0.0001);
          WAKE_DUMMY.updateMatrix();
          wakeMesh.setMatrixAt(i, WAKE_DUMMY.matrix);
          continue;
        }

        const tNorm = p.age / p.life;
        const sz =
          tNorm < 0.35
            ? 0.45 + (tNorm / 0.35) * 0.95
            : Math.max(0.001, 1.4 * (1 - (tNorm - 0.35) / 0.65));
        WAKE_DUMMY.position.set(p.x, 0.05, p.z);
        WAKE_DUMMY.rotation.set(0, p.yaw, 0);
        WAKE_DUMMY.scale.set(sz * 0.85, 1, sz * 1.25);
        WAKE_DUMMY.updateMatrix();
        wakeMesh.setMatrixAt(i, WAKE_DUMMY.matrix);

        WAKE_COLOR_TMP.copy(WAKE_COLOR_START).lerp(WAKE_COLOR_END, tNorm);
        wakeMesh.setColorAt(i, WAKE_COLOR_TMP);
      }
      wakeMesh.instanceMatrix.needsUpdate = true;
      if (wakeMesh.instanceColor) wakeMesh.instanceColor.needsUpdate = true;
    }

    TEMP_VEC.set(bx, by, bz);
    TEMP_VEC.project(camera);
    worldMotion.boat.screen.x = (TEMP_VEC.x + 1) * 0.5 * size.width;
    worldMotion.boat.screen.y = (-TEMP_VEC.y + 1) * 0.5 * size.height;

    // Project approximate 3D hull bounding box onto screen pixels for safe-zone overlap checks
    const hl = targetBoatSize * 0.52;
    const hw = targetBoatSize * 0.25;
    const hh = targetBoatSize * 0.85;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const cY = Math.cos(yaw);
    const sY = Math.sin(yaw);
    for (const lx of [-hw, hw]) {
      for (const lz of [-hl, hl]) {
        const wx = bx + lx * cY + lz * sY;
        const wz = bz - lx * sY + lz * cY;
        for (const wy of [0, hh]) {
          BOX_CORNER.set(wx, wy, wz).project(camera);
          const sx = (BOX_CORNER.x + 1) * 0.5 * size.width;
          const sy = (-BOX_CORNER.y + 1) * 0.5 * size.height;
          if (sx < minX) minX = sx;
          if (sx > maxX) maxX = sx;
          if (sy < minY) minY = sy;
          if (sy > maxY) maxY = sy;
        }
      }
    }
    worldMotion.boat.box = { left: minX, right: maxX, top: minY, bottom: maxY };
  });

  return (
    <>
      <group ref={outerRef} name="boat-root">
        <group ref={innerRef} name="boat-bob">
          {boatTemplate?.group ? (
            <primitive object={boatTemplate.group} />
          ) : (
            <FallbackBoat />
          )}
        </group>
      </group>
      {showWake && (
        <instancedMesh
          ref={wakeRef}
          args={[wakeGeo, wakeMat, WAKE_COUNT]}
          frustumCulled={false}
          renderOrder={2}
          name="boat-wake"
        />
      )}
    </>
  );
}
