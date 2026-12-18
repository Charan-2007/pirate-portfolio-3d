import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CHAPTER_META } from '../../data/chapters';
import {
  STOP_U,
  STOPS,
  getBoatPoseAtU,
  getCameraPoseAtU,
} from '../../data/world';
import { gsap } from '../../lib/gsap';
import { useWorldStore, worldMotion } from '../../lib/worldStore';

function shortestAngleLerp(a, b, t) {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

export default function CameraRig() {
  const { camera, size, gl } = useThree();
  const target = useWorldStore((s) => s.target);
  const reducedMotion = useWorldStore((s) => s.reducedMotion);
  const setSettled = useWorldStore((s) => s.setSettled);
  const unlock = useWorldStore((s) => s.unlock);
  const setReady = useWorldStore((s) => s.setReady);

  const activeTlRef = useRef(null);
  const prevTargetRef = useRef(target);
  const tripMetaRef = useRef({
    active: false,
    backward: false,
    startDockYaw: Math.PI / 2,
    progress: 1,
    endU: STOP_U[target] ?? 0,
  });
  const readyMarkedRef = useRef(false);
  const fpsAccRef = useRef({ frames: 0, elapsed: 0 });

  // Snap on initial mount
  useEffect(() => {
    const initIdx = useWorldStore.getState().target;
    const initU = STOP_U[initIdx] ?? 0;
    const pose = getBoatPoseAtU(initU);
    worldMotion.boatU = initU;
    worldMotion.camU = initU;
    worldMotion.pullback = 0;
    worldMotion.fovBoost = 0;
    worldMotion.transitioning = false;
    worldMotion.boat.x = pose.pos.x;
    worldMotion.boat.y = pose.pos.y;
    worldMotion.boat.z = pose.pos.z;
    worldMotion.boat.yaw = pose.tangentYaw;
    worldMotion.stopPos = {
      x: STOPS[initIdx].x,
      y: STOPS[initIdx].y,
      z: STOPS[initIdx].z,
    };
    worldMotion.sunElev = CHAPTER_META[initIdx]?.sunElev ?? 40;
    prevTargetRef.current = initIdx;

    return () => {
      activeTlRef.current?.kill();
      activeTlRef.current = null;
    };
  }, []);

  useEffect(() => {
    const fromIdx = prevTargetRef.current;
    if (fromIdx === target) return undefined;

    if (activeTlRef.current) {
      activeTlRef.current.kill();
      activeTlRef.current = null;
    }

    const endU = STOP_U[target] ?? 0;
    const stopVec = STOPS[target] ?? STOPS[0];

    if (reducedMotion) {
      const endPose = getBoatPoseAtU(endU);
      worldMotion.boatU = endU;
      worldMotion.camU = endU;
      worldMotion.pullback = 0;
      worldMotion.fovBoost = 0;
      worldMotion.transitioning = false;
      worldMotion.boat.x = endPose.pos.x;
      worldMotion.boat.y = endPose.pos.y;
      worldMotion.boat.z = endPose.pos.z;
      worldMotion.boat.yaw = endPose.tangentYaw;
      worldMotion.stopPos = { x: stopVec.x, y: stopVec.y, z: stopVec.z };
      worldMotion.sunElev = CHAPTER_META[target]?.sunElev ?? 40;
      prevTargetRef.current = target;
      tripMetaRef.current.active = false;
      return undefined;
    }

    const startBoatU = worldMotion.boatU;
    const startCamU = worldMotion.camU;
    const backward = endU < startBoatU;
    const jumps = Math.max(1, Math.abs(target - fromIdx));
    const totalDuration = Math.min(3.6, 1.8 + 0.5 * (jumps - 1));
    const camDelay = 0.1;
    const camDuration = Math.max(0.5, totalDuration - camDelay);
    const startPose = getBoatPoseAtU(startBoatU);

    prevTargetRef.current = target;
    tripMetaRef.current = {
      active: true,
      backward,
      startDockYaw: worldMotion.boat.yaw || startPose.tangentYaw,
      progress: 0,
      endU,
    };
    worldMotion.transitioning = true;

    const animState = {
      boatU: startBoatU,
      camU: startCamU,
      tripProgress: 0,
      pullPhase: 0,
      sunElev: worldMotion.sunElev,
    };
    const targetSunElev = CHAPTER_META[target]?.sunElev ?? 25;

    let settledDone = false;
    let unlockedDone = false;

    const tl = gsap.timeline({
      onComplete: () => {
        activeTlRef.current = null;
        tripMetaRef.current.active = false;
        worldMotion.transitioning = false;
        worldMotion.boatU = endU;
        worldMotion.camU = endU;
        worldMotion.pullback = 0;
        worldMotion.fovBoost = 0;
        worldMotion.stopPos = { x: stopVec.x, y: stopVec.y, z: stopVec.z };
        if (!settledDone) {
          settledDone = true;
          setSettled(target);
        }
        if (!unlockedDone) {
          unlockedDone = true;
          unlock();
        }
      },
    });
    activeTlRef.current = tl;

    // Boat leads at t=0, camera lags 0.10s, both finish at totalDuration
    tl.to(
      animState,
      {
        boatU: endU,
        tripProgress: 1,
        duration: totalDuration,
        ease: 'power2.inOut',
        onUpdate: () => {
          worldMotion.boatU = animState.boatU;
          tripMetaRef.current.progress = animState.tripProgress;
        },
      },
      0
    );

    tl.to(
      animState,
      {
        camU: endU,
        sunElev: targetSunElev,
        duration: camDuration,
        ease: 'power2.inOut',
        onUpdate: () => {
          worldMotion.camU = animState.camU;
          worldMotion.sunElev = animState.sunElev;
        },
      },
      camDelay
    );

    tl.to(
      animState,
      {
        pullPhase: 1,
        duration: camDuration,
        ease: 'none',
        onUpdate: () => {
          const bell = 0.5 * (1 - Math.cos(Math.PI * 2 * animState.pullPhase));
          worldMotion.pullback = bell * 5;
          worldMotion.fovBoost = bell * 4;
        },
      },
      camDelay
    );

    tl.call(
      () => {
        if (!settledDone) {
          settledDone = true;
          setSettled(target);
        }
      },
      null,
      totalDuration * 0.78
    );

    tl.call(
      () => {
        if (!unlockedDone) {
          unlockedDone = true;
          unlock();
        }
      },
      null,
      totalDuration * 0.85
    );

    return undefined;
  }, [target, reducedMotion, setSettled, unlock]);

  useFrame((_, delta) => {
    const dt = Math.min(0.1, Math.max(0.001, delta));
    const acc = fpsAccRef.current;
    acc.frames += 1;
    acc.elapsed += dt;
    if (acc.elapsed >= 0.4) {
      worldMotion.fps = acc.frames / acc.elapsed;
      acc.frames = 0;
      acc.elapsed = 0;
    }

    const boatPose = getBoatPoseAtU(worldMotion.boatU);
    worldMotion.boat.x = boatPose.pos.x;
    worldMotion.boat.y = boatPose.pos.y;
    worldMotion.boat.z = boatPose.pos.z;

    const trip = tripMetaRef.current;
    if (trip.active) {
      const p = trip.progress;
      if (trip.backward) {
        const revYaw = boatPose.tangentYaw + Math.PI;
        if (p < 0.12) {
          worldMotion.boat.yaw = shortestAngleLerp(
            trip.startDockYaw,
            revYaw,
            p / 0.12
          );
        } else if (p > 0.9) {
          worldMotion.boat.yaw = shortestAngleLerp(
            revYaw,
            boatPose.tangentYaw,
            (p - 0.9) / 0.1
          );
        } else {
          worldMotion.boat.yaw = revYaw;
        }
      } else {
        worldMotion.boat.yaw = shortestAngleLerp(
          trip.startDockYaw,
          boatPose.tangentYaw,
          Math.min(1, p / 0.12)
        );
      }
    } else {
      worldMotion.boat.yaw = boatPose.tangentYaw;
    }

    const isPortrait = size.height > size.width;
    const baseFov = isPortrait ? 55 : 45;
    const desiredFov = baseFov + worldMotion.fovBoost;
    if (Math.abs(camera.fov - desiredFov) > 0.01) {
      camera.fov = desiredFov;
      camera.updateProjectionMatrix();
    }

    const { camPos, lookTarget } = getCameraPoseAtU(
      worldMotion.camU,
      isPortrait
    );
    // Mid-trip orthogonal pull-out (Y up, Z away from route) keeps X monotonic
    camPos.y += worldMotion.pullback * 0.72;
    camPos.z += worldMotion.pullback * 0.7;

    camera.position.copy(camPos);
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();

    worldMotion.camera.x = camPos.x;
    worldMotion.camera.y = camPos.y;
    worldMotion.camera.z = camPos.z;
    worldMotion.camera.progress = worldMotion.camU;

    worldMotion.drawCalls = gl.info.render.calls;
    worldMotion.triangles = gl.info.render.triangles;

    if (!readyMarkedRef.current) {
      readyMarkedRef.current = true;
      setReady();
    }
  });

  return null;
}
