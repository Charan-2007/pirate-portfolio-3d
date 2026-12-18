import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { worldMotion } from '../../lib/worldStore';

const ZENITH_DAY = new THREE.Color('#5B7FD6');
const ZENITH_DUSK = new THREE.Color('#3B539B');
const MID_DAY = new THREE.Color('#8FB3E6');
const MID_DUSK = new THREE.Color('#C48BA4');
const HORIZON_DAY = new THREE.Color('#FFD9A8');
const HORIZON_DUSK = new THREE.Color('#FFA26E');
const FOG_DAY = new THREE.Color('#FFD9A8');
const FOG_DUSK = new THREE.Color('#FFA26E');

const VERT = /* glsl */ `
varying vec3 vLocalPos;
void main() {
  vLocalPos = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uTopColor;
uniform vec3 uMidColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunDir;
uniform float uWarmth;
varying vec3 vLocalPos;

void main() {
  vec3 dir = normalize(vLocalPos);
  float h = clamp(dir.y, -0.25, 1.0);

  vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
  col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));

  // Soft solar glow and crisp sun disc
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  float halo = pow(sunDot, 10.0) * (0.28 + 0.22 * uWarmth);
  float corona = pow(sunDot, 84.0) * 0.42;
  float disc = smoothstep(0.9965, 0.9988, sunDot) * 0.85;
  vec3 sunTint = mix(vec3(1.0, 0.9, 0.72), vec3(1.0, 0.65, 0.36), uWarmth);

  col += sunTint * (halo + corona + disc);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export default function SkyDome() {
  const meshRef = useRef(null);
  const { camera, scene } = useThree();

  const uniforms = useMemo(
    () => ({
      uTopColor: { value: ZENITH_DAY.clone() },
      uMidColor: { value: MID_DAY.clone() },
      uHorizonColor: { value: HORIZON_DAY.clone() },
      uSunDir: { value: new THREE.Vector3(0.58, 0.52, -0.62).normalize() },
      uWarmth: { value: 0 },
    }),
    []
  );

  useEffect(() => {
    if (!scene.fog) {
      scene.fog = new THREE.Fog('#C7D7EA', 140, 620);
    }
    if (!scene.background || !scene.background.isColor) {
      scene.background = new THREE.Color('#C7D7EA');
    }
  }, [scene]);

  useFrame(() => {
    const mesh = meshRef.current;
    if (mesh) {
      mesh.position.copy(camera.position);
    }

    const elevDeg = worldMotion.sunElev ?? 40;
    const warmth = THREE.MathUtils.clamp((40 - elevDeg) / 30, 0, 1);
    const elevRad = THREE.MathUtils.degToRad(elevDeg);
    const azimRad = THREE.MathUtils.degToRad(-42);

    uniforms.uWarmth.value = warmth;
    uniforms.uTopColor.value.copy(ZENITH_DAY).lerp(ZENITH_DUSK, warmth);
    uniforms.uMidColor.value.copy(MID_DAY).lerp(MID_DUSK, warmth);
    uniforms.uHorizonColor.value.copy(HORIZON_DAY).lerp(HORIZON_DUSK, warmth);
    uniforms.uSunDir.value
      .set(
        Math.cos(elevRad) * Math.cos(azimRad),
        Math.sin(elevRad),
        Math.cos(elevRad) * Math.sin(azimRad)
      )
      .normalize();

    if (scene.fog) {
      scene.fog.color.copy(FOG_DAY).lerp(FOG_DUSK, warmth);
    }
    if (scene.background && scene.background.isColor) {
      scene.background.copy(FOG_DAY).lerp(FOG_DUSK, warmth);
    }
  });

  return (
    <mesh ref={meshRef} frustumCulled={false} renderOrder={-10} name="sky-dome">
      <sphereGeometry args={[760, 24, 16]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={VERT}
        fragmentShader={FRAG}
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  );
}
