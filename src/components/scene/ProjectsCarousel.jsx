import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import ASSETS from '../../data/assets.json';
import { PROFILE } from '../../data/profile';
import { subscribeTune } from '../../data/tuneConfig';
import { getCameraPoseAtU, STOP_U } from '../../data/world';
import { makeProjectCardTexture } from '../../lib/texturesProject';
import { useWorldStore, worldMotion } from '../../lib/worldStore';
import { useState } from 'react';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const TMP_A = new THREE.Vector3();
const TMP_B = new THREE.Vector3();
const TMP_FWD = new THREE.Vector3();
const TMP_RIGHT = new THREE.Vector3();
const TMP_UP = new THREE.Vector3();
const TMP_MAT = new THREE.Matrix4();
const TMP_WORLD = new THREE.Vector3();

function getProjectAssetUrl(title) {
  const slug = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return ASSETS.projects?.[slug] || null;
}

function buildCurvedCardGeometry(width, height, arcRadius = 26) {
  const geo = new THREE.PlaneGeometry(width, height, 14, 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const theta = vx / arcRadius;
    const nx = Math.sin(theta) * arcRadius;
    const nz = Math.cos(theta) * arcRadius - arcRadius;
    pos.setXYZ(i, nx, vy, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

export default function ProjectsCarousel() {
  const chapterIdx = useWorldStore((s) => s.chapter);
  const target = useWorldStore((s) => s.target);
  const locked = useWorldStore((s) => s.locked);
  const carouselIndex = useWorldStore((s) => s.carouselIndex);
  const setCarouselIndex = useWorldStore((s) => s.setCarouselIndex);
  const setSelectedProjectId = useWorldStore((s) => s.setSelectedProjectId);
  const reducedMotion = useWorldStore((s) => s.reducedMotion);

  const { camera, size } = useThree();
  const isPortrait = size.height > size.width;
  const projects = PROFILE.projects;
  const activeOnChapter3 = chapterIdx === 3 && target === 3 && !locked;

  const groupRef = useRef(null);
  const cardRefs = useRef([]);
  const hoveredIdxRef = useRef(-1);
  const dragRef = useRef(null);
  const smoothOffsetRef = useRef(carouselIndex);
  const tweenRef = useRef({ active: false, from: carouselIndex, to: carouselIndex, startTs: 0, durMs: 500 });
  const [tuneTick, setTuneTick] = useState(0);

  useEffect(() => subscribeTune(() => setTuneTick((v) => v + 1)), []);

  // Deterministic 0.5s power3.out transition whenever carouselIndex changes
  useEffect(() => {
    const prev = smoothOffsetRef.current;
    if (Math.abs(prev - carouselIndex) < 0.001) return;
    tweenRef.current = {
      active: true,
      from: prev,
      to: carouselIndex,
      startTs: performance.now(),
      durMs: 500,
    };
  }, [carouselIndex]);

  const cardDims = useMemo(
    () =>
      isPortrait
        ? { w: 10.6, h: 6.625, arcR: 26, angleStep: 0.49 }
        : { w: 11.2, h: 7.0, arcR: 32, angleStep: 0.46 },
    [isPortrait]
  );

  const cardGeo = useMemo(
    () => buildCurvedCardGeometry(cardDims.w, cardDims.h, cardDims.arcR),
    [cardDims]
  );

  const prevGeoRef = useRef(null);
  useEffect(() => {
    const old = prevGeoRef.current;
    if (old && old !== cardGeo) old.dispose();
    prevGeoRef.current = cardGeo;
  }, [cardGeo]);

  // Compute ribbon base world frame perpendicular to Chapter 3 camera view (elevated clear of bottom-right boat)
  const ribbonPose = useMemo(() => {
    void tuneTick;
    const aspect = size.width / Math.max(1, size.height);
    const { camPos, lookTarget } = getCameraPoseAtU(STOP_U[3], isPortrait, aspect);
    TMP_FWD.subVectors(lookTarget, camPos).normalize();
    TMP_RIGHT.crossVectors(TMP_FWD, WORLD_UP).normalize();
    TMP_UP.crossVectors(TMP_RIGHT, TMP_FWD).normalize();

    const dist = 38;
    // Shift carousel right on desktop (centre x ~64%, max width ~56%) so Projects island sits clearly on left
    const rightShift = isPortrait ? 0 : 7.8;
    const upShift = isPortrait ? 3.2 : 3.8;

    const anchor = new THREE.Vector3()
      .copy(camPos)
      .addScaledVector(TMP_FWD, dist)
      .addScaledVector(TMP_RIGHT, rightShift)
      .addScaledVector(TMP_UP, upShift);

    // Orient ribbon local +Z back toward camera along -TMP_FWD
    TMP_A.copy(TMP_RIGHT);
    TMP_B.copy(TMP_UP);
    const back = TMP_FWD.clone().negate();
    TMP_MAT.makeBasis(TMP_A, TMP_B, back);
    const quat = new THREE.Quaternion().setFromRotationMatrix(TMP_MAT);
    return { position: [anchor.x, anchor.y, anchor.z], quaternion: quat };
  }, [isPortrait, size.width, size.height, tuneTick]);

  const cardTextures = useMemo(
    () =>
      projects.map((p, idx) =>
        makeProjectCardTexture(p, idx, getProjectAssetUrl(p.title))
      ),
    [projects]
  );

  const prevTexRef = useRef(null);
  useEffect(() => {
    const old = prevTexRef.current;
    if (old && old !== cardTextures) {
      old.forEach((t) => t?.dispose());
    }
    prevTexRef.current = cardTextures;
  }, [cardTextures]);

  // Horizontal drag scrubbing over the 3D carousel
  useEffect(() => {
    const onMove = (e) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      d.movedDist = Math.max(d.movedDist, Math.hypot(dx, dy));
      const pxPerCard = isPortrait ? 190 : 260;
      const raw = d.startOffset - dx / pxPerCard;
      const clamped = THREE.MathUtils.clamp(raw, -0.35, projects.length - 1 + 0.35);
      worldMotion.carousel.offset = clamped;
      const nearest = THREE.MathUtils.clamp(Math.round(clamped), 0, projects.length - 1);
      if (nearest !== useWorldStore.getState().carouselIndex) {
        setCarouselIndex(nearest);
      }
    };

    const onUp = () => {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      worldMotion.activeDragId = null;

      const dtDown = performance.now() - d.downTime;
      const isClick = d.movedDist < 8 && dtDown < 350;
      worldMotion.carousel.offset = useWorldStore.getState().carouselIndex;

      if (isClick) {
        const curIdx = useWorldStore.getState().carouselIndex;
        if (d.cardIdx === curIdx) {
          setSelectedProjectId(projects[d.cardIdx].id);
        } else {
          setCarouselIndex(d.cardIdx);
        }
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
  }, [isPortrait, projects, setCarouselIndex, setSelectedProjectId]);

  useEffect(() => {
    if (!activeOnChapter3) {
      hoveredIdxRef.current = -1;
      worldMotion.carousel.hoveredProjectId = null;
      if (typeof document !== 'undefined') document.body.style.cursor = '';
      const cur = useWorldStore.getState().chapter;
      if (cur !== 2 && cur !== 4 && cur !== 5) {
        worldMotion.items = [];
      }
    }
  }, [activeOnChapter3]);

  useFrame((_, delta) => {
    const grp = groupRef.current;
    if (!grp) return;

    const nearProjects = Math.abs(worldMotion.camera.progress - STOP_U[3]) < 0.25;
    grp.visible = nearProjects;
    if (!nearProjects) return;

    const dt = Math.min(delta, 0.05);
    if (performance.now() - (worldMotion.carousel.lastWheelAt || 0) > 120) {
      const rbDecay = Math.exp(-dt * 12);
      worldMotion.carousel.rubberBand = (worldMotion.carousel.rubberBand || 0) * rbDecay;
      if (Math.abs(worldMotion.carousel.rubberBand) < 0.002) {
        worldMotion.carousel.rubberBand = 0;
      }
    }
    const rb = THREE.MathUtils.clamp(worldMotion.carousel.rubberBand || 0, -0.25, 0.25);

    const targetFloat = dragRef.current
      ? worldMotion.carousel.offset
      : carouselIndex + rb;

    if (reducedMotion || worldMotion.reducedMotion) {
      tweenRef.current.active = false;
      smoothOffsetRef.current = carouselIndex;
    } else if (dragRef.current) {
      tweenRef.current.active = false;
      smoothOffsetRef.current = worldMotion.carousel.offset;
    } else if (tweenRef.current.active) {
      const tw = tweenRef.current;
      const u = Math.max(0, Math.min(1, (performance.now() - tw.startTs) / tw.durMs));
      const eased = 1 - Math.pow(1 - u, 3); // power3.out over 0.5s
      smoothOffsetRef.current = tw.from + (tw.to - tw.from) * eased + rb;
      if (u >= 1) {
        tw.active = false;
        smoothOffsetRef.current = carouselIndex + rb;
      }
    } else {
      smoothOffsetRef.current = carouselIndex + rb;
    }

    const screenItems = [];

    for (let i = 0; i < projects.length; i += 1) {
      const mesh = cardRefs.current[i];
      if (!mesh) continue;

      const deltaIdx = i - smoothOffsetRef.current;
      const theta = deltaIdx * cardDims.angleStep;
      const absDist = Math.abs(deltaIdx);
      const isHovered = hoveredIdxRef.current === i && activeOnChapter3;
      const isActive = i === carouselIndex;

      mesh.position.set(
        Math.sin(theta) * cardDims.arcR,
        -absDist * 0.45 + (isHovered ? 0.22 : 0),
        Math.cos(theta) * cardDims.arcR - cardDims.arcR
      );
      mesh.rotation.set(0, theta, 0);

      const s =
        Math.max(0.68, 1 - absDist * 0.14) * (isHovered && isActive ? 1.035 : 1);
      mesh.scale.setScalar(s);

      if (mesh.material) {
        mesh.material.opacity = THREE.MathUtils.clamp(1.06 - absDist * 0.34, 0.28, 1);
      }

      if (activeOnChapter3) {
        mesh.updateWorldMatrix(true, false);
        const hw = cardDims.w * 0.5;
        const hh = cardDims.h * 0.5;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        const corners = [
          [-hw, -hh, 0],
          [hw, -hh, 0],
          [hw, hh, 0],
          [-hw, hh, 0],
        ];
        for (const [cx, cy, cz] of corners) {
          TMP_WORLD.set(cx, cy, cz).applyMatrix4(mesh.matrixWorld).project(camera);
          const sx = (TMP_WORLD.x + 1) * 0.5 * size.width;
          const sy = (-TMP_WORLD.y + 1) * 0.5 * size.height;
          if (sx < minX) minX = sx;
          if (sx > maxX) maxX = sx;
          if (sy < minY) minY = sy;
          if (sy > maxY) maxY = sy;
        }
        screenItems.push({
          id: projects[i].id,
          label: projects[i].title,
          kind: 'project',
          active: isActive,
          screen: {
            x: (minX + maxX) * 0.5,
            y: (minY + maxY) * 0.5,
            width: maxX - minX,
            height: maxY - minY,
          },
        });
      }
    }

    if (activeOnChapter3) {
      worldMotion.items = screenItems;
    }
  });

  return (
    <group
      ref={groupRef}
      position={ribbonPose.position}
      quaternion={ribbonPose.quaternion}
      name="projects-carousel"
    >
      {projects.map((p, idx) => (
        <mesh
          key={p.id}
          ref={(el) => {
            cardRefs.current[idx] = el;
          }}
          geometry={cardGeo}
          renderOrder={idx === carouselIndex ? 6 : 4}
          onPointerOver={(e) => {
            if (!activeOnChapter3) return;
            e.stopPropagation();
            hoveredIdxRef.current = idx;
            worldMotion.carousel.hoveredProjectId =
              idx === carouselIndex ? p.id : null;
            if (typeof document !== 'undefined') {
              document.body.style.cursor = 'pointer';
            }
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            if (hoveredIdxRef.current === idx) {
              hoveredIdxRef.current = -1;
              worldMotion.carousel.hoveredProjectId = null;
              if (typeof document !== 'undefined') {
                document.body.style.cursor = '';
              }
            }
          }}
          onPointerDown={(e) => {
            if (!activeOnChapter3) return;
            e.stopPropagation();
            const ne = e.nativeEvent;
            dragRef.current = {
              cardIdx: idx,
              startX: ne.clientX ?? 0,
              startY: ne.clientY ?? 0,
              movedDist: 0,
              downTime: performance.now(),
              startOffset: useWorldStore.getState().carouselIndex,
            };
            worldMotion.activeDragId = `project-${p.id}`;
          }}
        >
          <meshBasicMaterial
            map={cardTextures[idx]}
            transparent
            opacity={1}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}
