import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';

const FONT_MONO =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, sans-serif';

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

function loadSvgIcon(IconComponent, sizePx, color, onReady) {
  if (!IconComponent || typeof Image === 'undefined') return;
  try {
    const markup = renderToStaticMarkup(
      createElement(IconComponent, { size: sizePx, color, strokeWidth: 2.1 })
    );
    const svgStr = markup.includes('xmlns=')
      ? markup
      : markup.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    const img = new Image();
    img.onload = () => onReady(img);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
  } catch {
    // Fallback leaves geometric badge intact cleanly
  }
}

export function makeChipTexture({ label, dotColor = '#7C5CFF', accent = false, wide = false, isMobile = false }) {
  const dpr = 2;
  const pinH = 5;
  const bodyH = isMobile ? 32 : 36;
  const height = bodyH + pinH * 2;
  const fontSize = isMobile ? 11 : 12;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  mctx.font = `600 ${fontSize}px ${FONT_MONO}`;
  const textW = Math.ceil(mctx.measureText(label).width);
  const width = Math.max(wide ? 176 : 76, textW + (wide ? 42 : 34));

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  // Top & bottom metallic IC pins
  const pinW = 3;
  const pinPitch = 9;
  const usableW = Math.max(12, width - 22);
  const pinCount = Math.max(3, Math.floor(usableW / pinPitch));
  const pinsTotalW = (pinCount - 1) * pinPitch + pinW;
  const startX = (width - pinsTotalW) * 0.5;

  for (let i = 0; i < pinCount; i += 1) {
    const px = startX + i * pinPitch;
    const gradTop = ctx.createLinearGradient(0, 0, 0, pinH);
    gradTop.addColorStop(0, accent ? '#C8B6FF' : '#B4B5C0');
    gradTop.addColorStop(1, accent ? '#6D4AE2' : '#585862');
    ctx.fillStyle = gradTop;
    roundRectPath(ctx, px, 0, pinW, pinH + 1, 1);
    ctx.fill();

    const gradBot = ctx.createLinearGradient(0, height - pinH, 0, height);
    gradBot.addColorStop(0, accent ? '#6D4AE2' : '#585862');
    gradBot.addColorStop(1, accent ? '#C8B6FF' : '#B4B5C0');
    ctx.fillStyle = gradBot;
    roundRectPath(ctx, px, height - pinH - 1, pinW, pinH + 1, 1);
    ctx.fill();
  }

  // IC Package body
  const bg = ctx.createLinearGradient(0, pinH, 0, pinH + bodyH);
  if (accent) {
    bg.addColorStop(0, '#8567FF');
    bg.addColorStop(1, '#583AD4');
  } else {
    bg.addColorStop(0, '#1B1C25');
    bg.addColorStop(1, '#121218');
  }
  ctx.fillStyle = bg;
  roundRectPath(ctx, 1, pinH, width - 2, bodyH, 6);
  ctx.fill();

  // Outer border + top inner bevel
  ctx.strokeStyle = accent ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, 1.5, pinH + 0.5, width - 3, bodyH - 1, 6);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(7, pinH + 1.5);
  ctx.lineTo(width - 7, pinH + 1.5);
  ctx.stroke();

  // Pin-1 indicator dot
  ctx.fillStyle = accent ? '#FFFFFF' : dotColor;
  ctx.beginPath();
  ctx.arc(14, height * 0.5, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Monospace label
  ctx.font = `600 ${fontSize}px ${FONT_MONO}`;
  ctx.fillStyle = accent ? '#FFFFFF' : '#EDEDED';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 23, height * 0.5 + 0.5);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return { texture, width, height };
}

function wrapLines(ctx, text, maxWidth, maxLines = 2) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

export function makeCertTexture({
  issuer,
  date,
  title,
  actionLabel,
  accentColor = '#7C5CFF',
  IconComponent,
  isMobile = false,
}) {
  const dpr = 2;
  const width = isMobile ? 156 : 224;
  const height = isMobile ? 104 : 136;

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const drawCard = (iconImg) => {
    ctx.clearRect(0, 0, width, height);

    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#181A24');
    bg.addColorStop(1, '#101118');
    ctx.fillStyle = bg;
    roundRectPath(ctx, 1, 1, width - 2, height - 2, 12);
    ctx.fill();

    // Accent bar on top edge
    ctx.save();
    roundRectPath(ctx, 1, 1, width - 2, height - 2, 12);
    ctx.clip();
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, width, 4);
    ctx.restore();

    // Rim highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, 1.5, 1.5, width - 3, height - 3, 12);
    ctx.stroke();

    const padX = isMobile ? 11 : 14;
    // Issuer badge
    ctx.font = `500 ${isMobile ? 9 : 10}px ${FONT_MONO}`;
    ctx.fillStyle = '#9EA4B4';
    ctx.textBaseline = 'top';
    ctx.fillText(`${issuer} · ${date}`.slice(0, isMobile ? 20 : 28), padX, isMobile ? 12 : 14);

    // Icon chip top-right
    const iconBox = isMobile ? 22 : 26;
    const iconX = width - padX - iconBox;
    const iconY = isMobile ? 10 : 12;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRectPath(ctx, iconX, iconY, iconBox, iconBox, 6);
    ctx.fill();
    if (iconImg) {
      const iSize = isMobile ? 13 : 15;
      ctx.drawImage(
        iconImg,
        iconX + (iconBox - iSize) * 0.5,
        iconY + (iconBox - iSize) * 0.5,
        iSize,
        iSize
      );
    }

    // Certificate title
    ctx.font = `600 ${isMobile ? 12 : 14}px ${FONT_SANS}`;
    ctx.fillStyle = '#F2F4F8';
    const lines = wrapLines(ctx, title, width - padX * 2 - 4, 2);
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, padX, (isMobile ? 33 : 40) + idx * (isMobile ? 15 : 19));
    });

    // Action pill bottom-left
    const pillH = isMobile ? 20 : 24;
    const pillY = height - pillH - (isMobile ? 10 : 12);
    ctx.font = `600 ${isMobile ? 9.5 : 10.5}px ${FONT_MONO}`;
    const pillTextW = ctx.measureText(actionLabel).width;
    const pillW = pillTextW + 18;
    ctx.fillStyle = 'rgba(124, 92, 255, 0.16)';
    roundRectPath(ctx, padX, pillY, pillW, pillH, pillH * 0.5);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1;
    roundRectPath(ctx, padX, pillY, pillW, pillH, pillH * 0.5);
    ctx.stroke();

    ctx.fillStyle = '#EDEDED';
    ctx.textBaseline = 'middle';
    ctx.fillText(actionLabel, padX + 9, pillY + pillH * 0.5 + 0.5);
  };

  drawCard(null);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  loadSvgIcon(IconComponent, isMobile ? 14 : 16, accentColor, (img) => {
    drawCard(img);
    texture.needsUpdate = true;
  });

  return { texture, width, height };
}

export function makeSocialSphereTexture({
  label,
  IconComponent,
  accentColor = '#7C5CFF',
  diameter = 72,
  isMobile = false,
}) {
  const dpr = 2;
  const labelH = isMobile ? 18 : 20;
  const width = Math.max(diameter + 16, isMobile ? 68 : 88);
  const height = diameter + 8 + labelH;
  const cx = width * 0.5;
  const cy = diameter * 0.5 + 3;
  const r = diameter * 0.5 - 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const drawBadge = (iconImg) => {
    ctx.clearRect(0, 0, width, height);

    // Subtle soft accent halo
    const glow = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r + 6);
    glow.addColorStop(0, `${accentColor}44`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.fill();

    // Glossy 3D-lit dark orb
    const sphere = ctx.createRadialGradient(
      cx - r * 0.34,
      cy - r * 0.34,
      r * 0.08,
      cx,
      cy,
      r
    );
    sphere.addColorStop(0, '#363A52');
    sphere.addColorStop(0.55, '#191B26');
    sphere.addColorStop(1, '#0D0E14');
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Crisp tinted rim
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // Top-left glass reflection crescent
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, Math.PI * 1.08, Math.PI * 1.56);
    ctx.stroke();

    if (iconImg) {
      const iSize = Math.round(diameter * 0.42);
      ctx.drawImage(iconImg, cx - iSize * 0.5, cy - iSize * 0.5, iSize, iSize);
    } else {
      ctx.font = `700 ${Math.round(diameter * 0.28)}px ${FONT_SANS}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label.slice(0, 2), cx, cy);
      ctx.textAlign = 'left';
    }

    // Floating label pill beneath orb
    ctx.font = `600 ${isMobile ? 10 : 11}px ${FONT_SANS}`;
    const txtW = ctx.measureText(label).width;
    const pillW = Math.min(width - 4, txtW + 14);
    const pillX = cx - pillW * 0.5;
    const pillY = height - labelH;
    ctx.fillStyle = 'rgba(13, 14, 20, 0.94)';
    roundRectPath(ctx, pillX, pillY, pillW, labelH - 1, (labelH - 1) * 0.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, pillX, pillY, pillW, labelH - 1, (labelH - 1) * 0.5);
    ctx.stroke();

    ctx.fillStyle = '#F2F4F8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, pillY + (labelH - 1) * 0.5 + 0.5);
    ctx.textAlign = 'left';
  };

  drawBadge(null);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  loadSvgIcon(IconComponent, Math.round(diameter * 0.42), '#FFFFFF', (img) => {
    drawBadge(img);
    texture.needsUpdate = true;
  });

  return { texture, width, height };
}
