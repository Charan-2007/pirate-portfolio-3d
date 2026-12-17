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

export function computeGridAnchors(
  count,
  bounds,
  titleRect,
  isMobile,
  colsDesktop = 4,
  colsMobile = 2
) {
  const clusterW = bounds.width * (isMobile ? 0.9 : 0.78);
  const minTopY = titleRect
    ? Math.max(bounds.top + 32, titleRect.bottom + 36)
    : bounds.top + 48;
  const maxBotY = bounds.bottom - 38;
  const spanY = Math.max(120, Math.min(bounds.height * 0.64, maxBotY - minTopY));
  const cy = minTopY + spanY * 0.5;
  const cx = (bounds.left + bounds.right) / 2;

  const cols = isMobile ? colsMobile : Math.min(count, colsDesktop);
  const rows = Math.ceil(count / cols);
  const anchors = [];

  for (let i = 0; i < count; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const nx = cols === 1 ? 0 : (col / (cols - 1)) * 2 - 1;
    const ny = rows === 1 ? 0 : (row / (rows - 1)) * 2 - 1;

    const ax = cx + nx * (clusterW * 0.42);
    const ay = cy + ny * (spanY * 0.4);
    anchors.push({
      x: Math.min(Math.max(bounds.left + 64, ax), bounds.right - 64),
      y: Math.min(Math.max(minTopY, ay), maxBotY),
    });
  }

  return anchors;
}

export function computeContactAnchors(items, bounds, titleRect, isMobile) {
  const primaryIndices = [];
  const secondaryIndices = [];
  items.forEach((it, idx) => {
    if (it.tier === 'primary') primaryIndices.push(idx);
    else secondaryIndices.push(idx);
  });

  const minTopY = titleRect
    ? Math.max(bounds.top + 44, titleRect.bottom + 46)
    : bounds.top + 56;
  const maxBotY = bounds.bottom - 48;
  const spanY = Math.max(160, maxBotY - minTopY);
  const cx = (bounds.left + bounds.right) / 2;
  const clusterW = bounds.width * (isMobile ? 0.9 : 0.78);

  const anchors = new Array(items.length);

  const placeRow = (indices, yPos, spreadFactor) => {
    const n = indices.length;
    for (let k = 0; k < n; k += 1) {
      const nx = n === 1 ? 0 : (k / (n - 1)) * 2 - 1;
      const ax = cx + nx * (clusterW * 0.42 * spreadFactor);
      anchors[indices[k]] = {
        x: Math.min(Math.max(bounds.left + 58, ax), bounds.right - 58),
        y: Math.min(Math.max(minTopY + 12, yPos), maxBotY - 12),
      };
    }
  };

  if (isMobile) {
    placeRow(primaryIndices.slice(0, 3), minTopY + spanY * 0.16, 0.92);
    placeRow(primaryIndices.slice(3), minTopY + spanY * 0.48, 0.72);
    placeRow(secondaryIndices, minTopY + spanY * 0.84, 0.96);
  } else {
    placeRow(primaryIndices, minTopY + spanY * 0.28, 0.92);
    placeRow(secondaryIndices, minTopY + spanY * 0.78, 0.86);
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

export function computeFlickVelocity(history, multiplier = 1.8, maxSpeed = 32) {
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
