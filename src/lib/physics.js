import Matter from 'matter-js';

export function getPlayBounds(viewportW, viewportH) {
  const top = 88;
  const bottom = Math.max(top + 120, viewportH - 76);
  const left = 12;
  const right = Math.max(left + 120, viewportW - 12);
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

  const opts = { isStatic: true, restitution: 0.55, friction: 0.1 };
  return [
    Matter.Bodies.rectangle(midX, bounds.top - halfT, spanW, thickness, opts),
    Matter.Bodies.rectangle(midX, bounds.bottom + halfT, spanW, thickness, opts),
    Matter.Bodies.rectangle(bounds.left - halfT, midY, thickness, spanH, opts),
    Matter.Bodies.rectangle(bounds.right + halfT, midY, thickness, spanH, opts),
  ];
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

export function computeFlickVelocity(history) {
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
  const vx = ((latest.x - anchor.x) / dt) * 16;
  const vy = ((latest.y - anchor.y) / dt) * 16;
  const clamp = (v) => Math.max(-18, Math.min(18, v));
  return { x: clamp(vx), y: clamp(vy) };
}
