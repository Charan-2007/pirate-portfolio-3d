import Matter from 'matter-js';

export function getPlayBounds(viewportW, viewportH) {
  const top = 88;
  const bottom = Math.max(top + 140, viewportH - 76);
  const left = 12;
  const right = Math.max(left + 140, viewportW - 12);
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

export function buildWalls(bounds) {
  const thickness = 80;
  const halfT = thickness / 2;
  const midX = (bounds.left + bounds.right) / 2;
  const midY = (bounds.top + bounds.bottom) / 2;
  const spanW = bounds.width + thickness * 2;
  const spanH = bounds.height + thickness * 2;

  const opts = { isStatic: true, restitution: 0.7, friction: 0.05 };
  return [
    Matter.Bodies.rectangle(midX, bounds.top - halfT, spanW, thickness, opts),
    Matter.Bodies.rectangle(midX, bounds.bottom + halfT, spanW, thickness, opts),
    Matter.Bodies.rectangle(bounds.left - halfT, midY, thickness, spanH, opts),
    Matter.Bodies.rectangle(bounds.right + halfT, midY, thickness, spanH, opts),
  ];
}

export function buildTitleObstacle(rect) {
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  const pad = 12;
  return Matter.Bodies.rectangle(
    rect.left + rect.width / 2,
    rect.top + rect.height / 2,
    rect.width + pad * 2,
    rect.height + pad * 2,
    { isStatic: true, restitution: 0.7, friction: 0.05 }
  );
}

export function computeClusterAnchors(count, bounds, titleRect, isMobile) {
  const clusterW = bounds.width * 0.56;
  const clusterH = bounds.height * 0.42;
  const cx = (bounds.left + bounds.right) / 2;
  const cy =
    titleRect && titleRect.bottom < bounds.bottom - 120
      ? Math.max((bounds.top + bounds.bottom) / 2 + 24, titleRect.bottom + clusterH * 0.48)
      : (bounds.top + bounds.bottom) / 2;

  const cols = isMobile ? (count <= 4 ? 2 : 2) : count <= 4 ? 4 : 3;
  const rows = Math.ceil(count / cols);
  const anchors = [];

  for (let i = 0; i < count; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const nx = cols === 1 ? 0 : (col / (cols - 1)) * 2 - 1;
    const ny = rows === 1 ? 0 : (row / (rows - 1)) * 2 - 1;
    const jitterX = ((i % 3) - 1) * (isMobile ? 8 : 18);
    const jitterY = ((i % 2) * 2 - 1) * (isMobile ? 6 : 12);

    const ax = cx + nx * (clusterW * 0.36) + jitterX;
    const ay = cy + ny * (clusterH * 0.34) + jitterY;
    anchors.push({
      x: Math.min(Math.max(bounds.left + 64, ax), bounds.right - 64),
      y: Math.min(Math.max(bounds.top + 48, ay), bounds.bottom - 48),
    });
  }

  return anchors;
}

export function clampBodyToBounds(body, bounds, halfW, halfH) {
  const minX = bounds.left + halfW + 4;
  const maxX = Math.max(minX, bounds.right - halfW - 4);
  const minY = bounds.top + halfH + 4;
  const maxY = Math.max(minY, bounds.bottom - halfH - 4);

  const clampedX = Math.min(Math.max(minX, body.position.x), maxX);
  const clampedY = Math.min(Math.max(minY, body.position.y), maxY);

  if (clampedX !== body.position.x || clampedY !== body.position.y) {
    Matter.Body.setPosition(body, { x: clampedX, y: clampedY });
  }
}

export function computeFlickVelocity(history, multiplier = 1.4, maxSpeed = 26) {
  if (!history || history.length < 2) return { x: 0, y: 0 };
  const latest = history[history.length - 1];
  const cutoff = latest.t - 80;

  let anchor = history[0];
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i].t <= cutoff) {
      anchor = history[i];
      break;
    }
    anchor = history[i];
  }

  const dt = Math.max(8, latest.t - anchor.t);
  const vx = ((latest.x - anchor.x) / dt) * 16 * multiplier;
  const vy = ((latest.y - anchor.y) / dt) * 16 * multiplier;
  const clamp = (v) => Math.max(-maxSpeed, Math.min(maxSpeed, v));
  return { x: clamp(vx), y: clamp(vy) };
}
