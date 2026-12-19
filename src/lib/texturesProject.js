import * as THREE from 'three';

const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, sans-serif';
const FONT_MONO =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

const ACCENTS = [
  '#7C5CFF',
  '#3FB8AF',
  '#5BAF7A',
  '#7C5CFF',
  '#3FB8AF',
  '#E2684A',
  '#7C5CFF',
];

function drawProjectMotif(ctx, idx, accent, x, y, w, h) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 14);
  ctx.clip();

  // Subtle backdrop panel + blueprint grid
  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, '#141724');
  bg.addColorStop(1, '#0B0D14');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  for (let gx = x + 28; gx < x + w; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.lineTo(gx, y + h);
    ctx.stroke();
  }
  for (let gy = y + 28; gy < y + h; gy += 32) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.lineTo(x + w, gy);
    ctx.stroke();
  }

  const cx = x + w * 0.5;
  const cy = y + h * 0.5;

  if (idx === 0) {
    // Show / Star: fanned playing cards
    const cards = [
      { ang: -0.24, ox: -54, oy: 10, fill: '#1C1E2D', label: 'A♠', col: '#EDEDED' },
      { ang: 0.0, ox: 0, oy: -4, fill: '#7C5CFF', label: '★', col: '#FFFFFF' },
      { ang: 0.24, ox: 54, oy: 10, fill: '#1C1E2D', label: 'K♦', col: '#E2684A' },
    ];
    cards.forEach((c) => {
      ctx.save();
      ctx.translate(cx + c.ox, cy + c.oy);
      ctx.rotate(c.ang);
      ctx.fillStyle = c.fill;
      roundRectPath(ctx, -44, -62, 88, 124, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      roundRectPath(ctx, -44, -62, 88, 124, 10);
      ctx.stroke();
      ctx.font = `700 28px ${FONT_SANS}`;
      ctx.fillStyle = c.col;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.label, 0, 0);
      ctx.restore();
    });
  } else if (idx === 1) {
    // NeoVault / PayWave: fintech card + flow curve
    ctx.fillStyle = '#191C2B';
    roundRectPath(ctx, cx - 125, cy - 68, 250, 136, 14);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, cx - 125, cy - 68, 250, 136, 14);
    ctx.stroke();
    ctx.fillStyle = '#E8D9B0';
    roundRectPath(ctx, cx - 102, cy - 38, 34, 24, 4);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 102, cy + 32);
    ctx.bezierCurveTo(cx - 40, cy - 10, cx + 25, cy + 44, cx + 102, cy - 12);
    ctx.stroke();
  } else if (idx === 2) {
    // Eco Plastic: connected sustainability ring nodes
    const nodes = [
      [cx - 95, cy + 16],
      [cx, cy - 42],
      [cx + 95, cy + 16],
    ];
    ctx.strokeStyle = '#5BAF7A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(nodes[0][0], nodes[0][1]);
    ctx.lineTo(nodes[1][0], nodes[1][1]);
    ctx.lineTo(nodes[2][0], nodes[2][1]);
    ctx.closePath();
    ctx.stroke();
    nodes.forEach(([nx, ny], i) => {
      ctx.fillStyle = i === 1 ? '#5BAF7A' : '#1E2A28';
      ctx.beginPath();
      ctx.arc(nx, ny, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#92E3AF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    });
  } else if (idx === 3) {
    // Algo Visual Pro: sorted bars & path line
    const heights = [38, 72, 54, 108, 86, 126, 96, 142];
    const barW = 24;
    const gap = 10;
    const totalW = heights.length * barW + (heights.length - 1) * gap;
    const startX = cx - totalW * 0.5;
    heights.forEach((bh, i) => {
      ctx.fillStyle = i === 5 || i === 7 ? accent : 'rgba(255,255,255,0.2)';
      roundRectPath(ctx, startX + i * (barW + gap), y + h - 22 - bh, barW, bh, 5);
      ctx.fill();
    });
  } else if (idx === 4) {
    // EcoEcho: bio-acoustic oscilloscope wave
    ctx.strokeStyle = '#3FB8AF';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let px = x + 36; px <= x + w - 36; px += 4) {
      const t = (px - x) / w;
      const env = Math.sin(t * Math.PI);
      const amp = Math.sin(t * 28) * 44 * env + Math.cos(t * 13) * 16 * env;
      if (px === x + 36) ctx.moveTo(px, cy + amp);
      else ctx.lineTo(px, cy + amp);
    }
    ctx.stroke();
  } else if (idx === 5) {
    // Pulse Music Player: spectrum + playhead bar
    const eq = [32, 68, 98, 52, 114, 82, 46, 90, 62, 34];
    const ew = 16;
    const eGap = 10;
    const startX = cx - (eq.length * (ew + eGap) - eGap) * 0.5;
    eq.forEach((eh, i) => {
      ctx.fillStyle = i >= 3 && i <= 6 ? accent : 'rgba(255,255,255,0.26)';
      roundRectPath(ctx, startX + i * (ew + eGap), cy - eh * 0.5 - 10, ew, eh, 6);
      ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRectPath(ctx, cx - 150, y + h - 26, 300, 6, 3);
    ctx.fill();
    ctx.fillStyle = accent;
    roundRectPath(ctx, cx - 150, y + h - 26, 175, 6, 3);
    ctx.fill();
  } else {
    // 3D Interactive Portfolio: ocean contours + geometric sail silhouette
    ctx.strokeStyle = 'rgba(124, 92, 255, 0.42)';
    ctx.lineWidth = 2;
    [34, 58, 84].forEach((r) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 28, r * 2.2, r * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.fillStyle = '#EDEDED';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 52);
    ctx.lineTo(cx + 36, cy + 16);
    ctx.lineTo(cx - 26, cy + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy + 22);
    ctx.lineTo(cx + 46, cy + 22);
    ctx.lineTo(cx + 30, cy + 40);
    ctx.lineTo(cx - 32, cy + 40);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

export function drawProjectPreviewToCanvas(canvas, project, idx, photoImg = null) {
  const width = 768;
  const height = 480;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const accent = ACCENTS[idx % ACCENTS.length];

  ctx.clearRect(0, 0, width, height);

  // Main card surface
  const cardBg = ctx.createLinearGradient(0, 0, 0, height);
  cardBg.addColorStop(0, '#161822');
  cardBg.addColorStop(1, '#0C0D13');
  ctx.fillStyle = cardBg;
  roundRectPath(ctx, 2, 2, width - 4, height - 4, 22);
  ctx.fill();

  // Visual showcase frame (top 58%)
  const frameX = 24;
  const frameY = 58;
  const frameW = width - 48;
  const frameH = 240;

  if (photoImg) {
    ctx.save();
    roundRectPath(ctx, frameX, frameY, frameW, frameH, 14);
    ctx.clip();
    ctx.drawImage(photoImg, frameX, frameY, frameW, frameH);
    ctx.restore();
  } else {
    drawProjectMotif(ctx, idx, accent, frameX, frameY, frameW, frameH);
  }

  // Top bar pills: project index + status badge
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = '#9EA4B4';
  ctx.textBaseline = 'middle';
  ctx.fillText(`PROJECT ${project.id}`, 28, 32);

  if (project.status) {
    const label = project.status.toUpperCase();
    const tw = ctx.measureText(label).width;
    const bw = tw + 22;
    const bx = width - 28 - bw;
    ctx.fillStyle = 'rgba(124, 92, 255, 0.22)';
    roundRectPath(ctx, bx, 19, bw, 26, 13);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, bx, 19, bw, 26, 13);
    ctx.stroke();
    ctx.fillStyle = '#EDEDED';
    ctx.fillText(label, bx + 11, 32);
  }

  // Title + summary line
  ctx.font = `700 30px ${FONT_SANS}`;
  ctx.fillStyle = '#F5F7FA';
  ctx.textBaseline = 'top';
  ctx.fillText(project.title, 28, 316);

  ctx.font = `400 16px ${FONT_SANS}`;
  ctx.fillStyle = '#9FA6B6';
  const sumText =
    project.summary.length > 68
      ? `${project.summary.slice(0, 65)}...`
      : project.summary;
  ctx.fillText(sumText, 28, 358);

  // Stack chips row
  let chipX = 28;
  const chipY = 406;
  ctx.font = `500 13px ${FONT_MONO}`;
  (project.stack || []).slice(0, 4).forEach((tech) => {
    const tw = ctx.measureText(tech).width;
    const cw = tw + 22;
    if (chipX + cw > width - 28) return;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRectPath(ctx, chipX, chipY, cw, 30, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, chipX, chipY, cw, 30, 8);
    ctx.stroke();
    ctx.fillStyle = '#E0E4EE';
    ctx.textBaseline = 'middle';
    ctx.fillText(tech, chipX + 11, chipY + 15.5);
    chipX += cw + 10;
  });

  // Crisp outer rim
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 2, 2, width - 4, height - 4, 22);
  ctx.stroke();
}

export function makeProjectCardTexture(project, idx, assetUrl = null) {
  const canvas = document.createElement('canvas');
  drawProjectPreviewToCanvas(canvas, project, idx, null);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  if (assetUrl && typeof Image !== 'undefined') {
    const img = new Image();
    img.onload = () => {
      drawProjectPreviewToCanvas(canvas, project, idx, img);
      texture.needsUpdate = true;
    };
    img.src = assetUrl;
  }

  return texture;
}
