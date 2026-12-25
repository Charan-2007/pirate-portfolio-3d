import * as THREE from 'three';

let cachedGradientMap = null;
let cachedOutlineMat = null;

export const INK_COLORS = {
  outline: '#0E1116',
  halftone: '#1B2B3A',
};

export function getThreeStepGradientMap() {
  if (cachedGradientMap) return cachedGradientMap;
  // 3-step toon ramp: shadow (0.42), mid (0.76), lit (1.0)
  const data = new Uint8Array([
    108, 108, 108, 255,
    194, 194, 194, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradientMap = tex;
  return tex;
}

export function getOutlineMaterial(thickness = 0.035) {
  // We use a shared vertex-extruding BackSide material so outlines have consistent world thickness
  const key = `ink-outline-${thickness.toFixed(4)}`;
  if (!cachedOutlineMat) {
    cachedOutlineMat = new Map();
  }
  if (cachedOutlineMat.has(key)) return cachedOutlineMat.get(key);

  const mat = new THREE.MeshBasicMaterial({
    color: INK_COLORS.outline,
    side: THREE.BackSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineWidth = { value: thickness };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uOutlineWidth;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntransformed += normalize(normal) * uOutlineWidth;`
      );
  };
  mat.customProgramCacheKey = () => key;
  cachedOutlineMat.set(key, mat);
  return mat;
}

export function applyHalftoneShader(mat, cellPx = 5.5, alpha = 0.35) {
  const halftoneColor = new THREE.Color(INK_COLORS.halftone);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHalftoneColor = { value: halftoneColor };
    shader.uniforms.uHalftoneCell = { value: cellPx };
    shader.uniforms.uHalftoneAlpha = { value: alpha };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uHalftoneColor;
uniform float uHalftoneCell;
uniform float uHalftoneAlpha;`
      )
      .replace(
        '#include <dithering_fragment>',
        `
{
  float luma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
  float shadowMask = 1.0 - smoothstep(0.32, 0.58, luma);
  vec2 cell = fract(gl_FragCoord.xy / max(2.0, uHalftoneCell)) - 0.5;
  float r = length(cell);
  float dotMask = smoothstep(0.34, 0.22, r);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHalftoneColor, shadowMask * dotMask * uHalftoneAlpha);
}
#include <dithering_fragment>`
      );
  };
  mat.customProgramCacheKey = () => `ink-halftone-${cellPx}-${alpha}`;
  return mat;
}

export function createInkMaterial({
  color = 0xffffff,
  map = null,
  vertexColors = false,
  side = THREE.FrontSide,
  halftone = true,
  transparent = false,
  opacity = 1,
} = {}) {
  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    vertexColors,
    gradientMap: getThreeStepGradientMap(),
    side,
    transparent,
    opacity,
  });
  if (halftone) {
    applyHalftoneShader(mat, 5.5, 0.35);
  }
  return mat;
}

export function toInkMaterialFromSource(sourceMat, { halftone = true } = {}) {
  if (!sourceMat) return createInkMaterial({ halftone });
  const color = sourceMat.color ? sourceMat.color.clone() : new THREE.Color(0xffffff);
  const map = sourceMat.map || null;
  const vertexColors = Boolean(sourceMat.vertexColors);
  const transparent = Boolean(sourceMat.transparent);
  const opacity = sourceMat.opacity ?? 1;
  const side = sourceMat.side ?? THREE.FrontSide;
  return createInkMaterial({ color, map, vertexColors, side, halftone, transparent, opacity });
}
