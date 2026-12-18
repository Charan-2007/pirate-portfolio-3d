export function isWebGLForcedOff() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('webgl') === 'off';
}

export function detectWebGLSupport() {
  if (typeof window === 'undefined') return false;
  if (isWebGLForcedOff()) return false;

  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2', {
      failIfMajorPerformanceCaveat: false,
    });
    if (gl2) return true;
    const gl1 =
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl1);
  } catch {
    return false;
  }
}
