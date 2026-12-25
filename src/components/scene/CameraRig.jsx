import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CHAPTER_META } from '../../data/chapters';
import { getTune } from '../../data/tuneConfig';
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

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export default function CameraRig() {
  const { camera, size, gl } = useThree();
  const target = useWorldStore((s) => s.target);
  const tripId = useWorldStore((s) => s.tripId);
  const reducedMotion = useWorldStore((s) => s.reducedMotion);
  const setSettled = useWorldStore((s) => s.setSettled);
  const unlock = useWorldStore((s) => s.unlock);
  const finishMoving = useWorldStore((s) => s.finishMoving);
  const setReady = useWorldStore((s) => s.setReady);

  const activeTlRef = useRef(null);
  const tripMetaRef = useRef({
    active: false,
    backward: false,
    startYaw: Math.PI / 2,
    targetIndex: target,
    endU: STOP_U[target] ?? 0,
  });
  const readyMarkedRef = useRef(false);
  const fpsAccRef = useRef({ frames: 0, elapsed: 0 });

  useEffect(() => {
    const initIdx = useWorldStore.getState().target;
    const initU = STOP_U[initIdx] ?? 0;
    const pose = getBoatPoseAtU(initU);
    worldMotion.boatU = initU;
    worldMotion.camU = initU;
    worldMotion.pullback = 0;
    worldMotion.fovBoost = 0;
    worldMotion.moving = false;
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

    return () => {
      activeTlRef.current?.kill();
      activeTlRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (tripId === 0) return undefined;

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
      worldMotion.moving = false;
      worldMotion.boat.x = endPose.pos.x;
      worldMotion.boat.y = endPose.pos.y;
      worldMotion.boat.z = endPose.pos.z;
      worldMotion.boat.yaw = endPose.tangentYaw;
      worldMotion.stopPos = { x: stopVec.x, y: stopVec.y, z: stopVec.z };
      worldMotion.sunElev = CHAPTER_META[target]?.sunElev ?? 40;
      tripMetaRef.current.active = false;
      return undefined;
    }

    // Derive trip from LIVE worldMotion state (never from cached stop index / onComplete)
    const startBoatU = worldMotion.boatU;
    const startCamU = worldMotion.camU;
    const startPull = worldMotion.pullback;
    const startFov = worldMotion.fovBoost;
    const startYaw = worldMotion.boat.yaw;
    const backward = endU < startBoatU;

    const tune = getTune();
    const uSpan = Math.abs(endU - startBoatU);
    const approxJumps = Math.max(1, uSpan * (CHAPTER_META.length - 1));
    const totalDuration = Math.min(
      tune.trip.maxSeconds,
      tune.trip.baseSeconds + tune.trip.perExtraJump * (approxJumps - 1)
    );
    const isRetarget = Boolean(tripMetaRef.current.active);
    const camDelay = isRetarget ? 0 : 0.1;
    const camDuration = Math.max(0.5, totalDuration - camDelay);

    tripMetaRef.current = {
      active: true,
      backward,
      startYaw,
      targetIndex: target,
      endU,
    };
    worldMotion.moving = true;
    worldMotion.tripProgress = 0;
    worldMotion.stopPos = { x: stopVec.x, y: stopVec.y, z: stopVec.z };

    const animState = {
      boatU: startBoatU,
      camU: startCamU,
      pullPhase: 0,
      sunElev: worldMotion.sunElev,
    };
    const targetSunElev = CHAPTER_META[target]?.sunElev ?? 25;

    let settledDone = false;
    let unlockedDone = false;

    const tl = gsap.timeline({
      onUpdate: () => {
        worldMotion.tripProgress = tl.progress();
      },
      onComplete: () => {
        activeTlRef.current = null;
        tripMetaRef.current.active = false;
        worldMotion.moving = false;
        worldMotion.tripProgress = 1;
        worldMotion.boatU = endU;
        worldMotion.camU = endU;
        worldMotion.pullback = 0;
        worldMotion.fovBoost = 0;
        worldMotion.stopPos = { x: stopVec.x, y: stopVec.y, z: stopVec.z };
        if (!settledDone) {
          settledDone = true;
          setSettled(target);
        }
        finishMoving();
      },
    });
    activeTlRef.current = tl;

    // Boat leads at t=0, camera lags 0.10s, both finish at totalDuration
    tl.to(
      animState,
      {
        boatU: endU,
        duration: totalDuration,
        ease: 'power2.inOut',
        onUpdate: () => {
          worldMotion.boatU = animState.boatU;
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
          const q = animState.pullPhase;
          const bell = 0.5 * (1 - Math.cos(Math.PI * 2 * q));
          const blend = Math.min(1, q / 0.22);
          const maxPull = getTune().cam.pullback;
          worldMotion.pullback = lerp(startPull, bell * maxPull, blend);
          worldMotion.fovBoost = lerp(startFov, bell * Math.min(4, maxPull * 0.8), blend);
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
  }, [tripId, target, reducedMotion, setSettled, unlock, finishMoving]);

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
    const tl = activeTlRef.current;
    if (trip.active && tl) {
      // Yaw turn phases strictly use linear timeline progress (tl.progress())
      const p = tl.progress();
      const travelYaw = trip.backward
        ? boatPose.tangentYaw + Math.PI
        : boatPose.tangentYaw;

      if (p < 0.12) {
        worldMotion.boat.yaw = shortestAngleLerp(
          trip.startYaw,
          travelYaw,
          p / 0.12
        );
      } else if (trip.backward && p > 0.88) {
        worldMotion.boat.yaw = shortestAngleLerp(
          travelYaw,
          boatPose.tangentYaw,
          (p - 0.88) / 0.12
        );
      } else {
        worldMotion.boat.yaw = travelYaw;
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
      isPortrait,
      size.width / Math.max(1, size.height)
    );
    camPos.y += worldMotion.pullback * 0.72;
    camPos.z += worldMotion.pullback * 0.7;

    const camPosX = camPos.x;
    const camPosY = camPos.y;
    const camPosZ = camPos.z;
    camera.position.set(camPosX, camPosY, camPosZ);
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();

    worldMotion.camera.x = camPosX;
    worldMotion.camera.y = camPosY;
    worldMotion.camera.z = camPosZ;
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
