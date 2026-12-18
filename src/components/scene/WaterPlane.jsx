import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { SHADER_ISLANDS } from '../../data/world';
import { useWorldStore, worldMotion } from '../../lib/worldStore';

const WATER_HORIZON_DAY = new THREE.Color('#FFD9A8');
const WATER_HORIZON_DUSK = new THREE.Color('#FFA26E');

const VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uQuality;
uniform float uWarmth;
uniform vec3 uDeepColor;
uniform vec3 uMidColor;
uniform vec3 uShallowColor;
uniform vec3 uHorizonColor;
uniform vec3 uFogColor;
uniform vec3 uSunDir;
uniform vec4 uIslands[8];
uniform int uIslandCount;

varying vec3 vWorldPos;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float seaNoise(vec2 p, float quality) {
  float n = valueNoise(p);
  if (quality > 0.5) {
    n = n * 0.65 + valueNoise(p * 2.13 + vec2(3.7, -2.1)) * 0.35;
  }
  return n;
}

void main() {
  float distToCam = length(vWorldPos - cameraPosition);

  float shallow = 0.0;
  float foam = 0.0;

  for (int i = 0; i < 8; i++) {
    if (i >= uIslandCount) break;
    vec4 isl = uIslands[i];
    float dist = length(vWorldPos.xz - isl.xy) - isl.z;
    float s = smoothstep(20.0, -0.8, dist);
    shallow = max(shallow, s);

    // Animated breaking foam rings along shoreline
    float ringBand = smoothstep(5.0, 0.0, dist) * smoothstep(-1.4, 0.4, dist);
    float wave = sin(dist * 2.1 - uTime * 1.4 + float(i) * 1.3);
    float pulseFoam = smoothstep(0.35, 0.72, wave) * ringBand * 0.65;
    float rimFoam = smoothstep(1.35, 0.0, abs(dist - 0.35)) * 0.78;
    foam = max(foam, max(pulseFoam, rimFoam));
  }

  vec2 uv = vWorldPos.xz * 0.026 + vec2(uTime * 0.016, -uTime * 0.012);
  float n = seaNoise(uv, uQuality);

  vec3 waterCol = mix(uDeepColor, uMidColor, smoothstep(0.25, 0.78, n) * 0.55);
  waterCol = mix(waterCol, uShallowColor, shallow * 0.88);

  // Subtle topographic contour lines with distance-adaptive AA fade
  float contourDistFade = 1.0 - smoothstep(95.0, 310.0, distToCam);
  float phase = n * 4.5 + uTime * 0.04;
  float f = fract(phase);
  float fw = max(fwidth(phase), 0.002);
  float lineDist = abs(f - 0.5);
  float halfWidth = 0.01 + fw * 0.88;
  float contour = (1.0 - smoothstep(0.004, halfWidth, lineDist)) * contourDistFade;
  waterCol = mix(waterCol, vec3(0.84, 0.95, 1.0), contour * 0.28);

  // Sun shimmer and grazing Fresnel horizon tint
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 3.0);
  waterCol = mix(waterCol, uHorizonColor * 0.9, fresnel * (0.36 + 0.12 * uWarmth));

  vec3 sunRefl = reflect(-normalize(uSunDir), vec3(0.0, 1.0, 0.0));
  float spec = pow(max(dot(viewDir, sunRefl), 0.0), 40.0) * 0.3;
  waterCol += uHorizonColor * spec;

  // Crisp shoreline foam
  waterCol = mix(waterCol, vec3(0.95, 0.98, 1.0), clamp(foam, 0.0, 0.82));

  // Match Three.js linear fog band (140..620)
  float fogFactor = smoothstep(140.0, 620.0, distToCam);
  vec3 finalCol = mix(waterCol, uFogColor, fogFactor);

  gl_FragColor = vec4(finalCol, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export default function WaterPlane() {
  const meshRef = useRef(null);
  const { camera, scene } = useThree();
  const effectiveQuality = useWorldStore((s) => s.effectiveQuality);
  const frozenTimeRef = useRef(0);

  const uniforms = useMemo(() => {
    const padded = Array.from({ length: 8 }, (_, idx) => {
      const isl = SHADER_ISLANDS[idx];
      return isl
        ? new THREE.Vector4(isl.x, isl.z, isl.r, 1)
        : new THREE.Vector4(0, 0, 0, 0);
    });

    return {
      uTime: { value: 0 },
      uQuality: { value: 1 },
      uWarmth: { value: 0 },
      uDeepColor: { value: new THREE.Color('#0E4C7A') },
      uMidColor: { value: new THREE.Color('#16689A') },
      uShallowColor: { value: new THREE.Color('#3FC7C0') },
      uHorizonColor: { value: new THREE.Color('#FFD9A8') },
      uFogColor: { value: new THREE.Color('#FFD9A8') },
      uSunDir: { value: new THREE.Vector3(0.58, 0.52, -0.62).normalize() },
      uIslands: { value: padded },
      uIslandCount: { value: Math.min(8, SHADER_ISLANDS.length) },
    };
  }, []);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (mesh) {
      // Snap to 10-unit world grid so ocean extends infinitely along camera travel
      mesh.position.x = Math.round(camera.position.x / 10) * 10;
      mesh.position.z = Math.round(camera.position.z / 10) * 10;
    }

    if (!worldMotion.reducedMotion) {
      frozenTimeRef.current += Math.min(delta, 0.05);
    }
    uniforms.uTime.value = frozenTimeRef.current;
    uniforms.uQuality.value = effectiveQuality === 'low' ? 0 : 1;

    const elevDeg = worldMotion.sunElev ?? 40;
    const warmth = THREE.MathUtils.clamp((40 - elevDeg) / 30, 0, 1);
    const elevRad = THREE.MathUtils.degToRad(elevDeg);
    const azimRad = THREE.MathUtils.degToRad(-42);

    uniforms.uWarmth.value = warmth;
    uniforms.uSunDir.value
      .set(
        Math.cos(elevRad) * Math.cos(azimRad),
        Math.sin(elevRad),
        Math.cos(elevRad) * Math.sin(azimRad)
      )
      .normalize();
    uniforms.uHorizonColor.value
      .copy(WATER_HORIZON_DAY)
      .lerp(WATER_HORIZON_DUSK, warmth);
    if (scene.fog?.color) {
      uniforms.uFogColor.value.copy(scene.fog.color);
    }
  });

  return (
    <mesh
      ref={meshRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0, 0]}
      receiveShadow
      renderOrder={0}
      name="water-plane"
    >
      <planeGeometry args={[1600, 1600, 1, 1]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={VERT}
        fragmentShader={FRAG}
      />
    </mesh>
  );
}
