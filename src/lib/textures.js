import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { FLOAT_CONFIG } from '../data/floatConfig';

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

function createCanvasTex(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function drawChipSurface(ctx, { width, height, bodyH, pinH, fontSize, label, dotColor, accent, hovered }) {
  const { hover } = FLOAT_CONFIG;
  ctx.clearRect(0, 0, width, height);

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
    gradTop.addColorStop(0, hovered ? hover.pinTop : accent ? '#C8B6FF' : '#B4B5C0');
    gradTop.addColorStop(1, hovered ? hover.pinBottom : accent ? '#6D4AE2' : '#585862');
    ctx.fillStyle = gradTop;
    roundRectPath(ctx, px, 0, pinW, pinH + 1, 1);
    ctx.fill();

    const gradBot = ctx.createLinearGradient(0, height - pinH, 0, height);
    gradBot.addColorStop(0, hovered ? hover.pinBottom : accent ? '#6D4AE2' : '#585862');
    gradBot.addColorStop(1, hovered ? hover.pinTop : accent ? '#C8B6FF' : '#B4B5C0');
    ctx.fillStyle = gradBot;
    roundRectPath(ctx, px, height - pinH - 1, pinW, pinH + 1, 1);
    ctx.fill();
  }

  // IC Package body
  const bg = ctx.createLinearGradient(0, pinH, 0, pinH + bodyH);
  if (hovered) {
    bg.addColorStop(0, hover.accentColor);
    bg.addColorStop(1, hover.accentColorBottom);
  } else if (accent) {
    bg.addColorStop(0, hover.aiAccentTop);
    bg.addColorStop(1, hover.aiAccentBottom);
  } else {
    bg.addColorStop(0, hover.restBgTop);
    bg.addColorStop(1, hover.restBgBottom);
  }
  ctx.fillStyle = bg;
  roundRectPath(ctx, 1, pinH, width - 2, bodyH, 6);
  ctx.fill();

  // Outer border + top inner bevel
  ctx.strokeStyle = hovered
    ? 'rgba(13,17,23,0.28)'
    : accent
      ? 'rgba(255,255,255,0.28)'
      : hover.restBorder;
  ctx.lineWidth = 1;
  roundRectPath(ctx, 1.5, pinH + 0.5, width - 3, bodyH - 1, 6);
  ctx.stroke();

  ctx.strokeStyle = hovered ? 'rgba(255,255,255,0.35)' : hover.restBevel;
  ctx.beginPath();
  ctx.moveTo(7, pinH + 1.5);
  ctx.lineTo(width - 7, pinH + 1.5);
  ctx.stroke();

  // Pin-1 indicator dot
  ctx.fillStyle = hovered ? hover.textColor : accent ? '#FFFFFF' : dotColor;
  ctx.beginPath();
  ctx.arc(14, height * 0.5, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Monospace label
  ctx.font = `${hovered ? 700 : 600} ${fontSize}px ${FONT_MONO}`;
  ctx.fillStyle = hovered ? hover.textColor : accent ? '#FFFFFF' : hover.restText;
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 23, height * 0.5 + 0.5);
}

export function makeChipTexture({ label, dotColor = '#7C5CFF', accent = false, wide = false, isMobile = false }) {
  const dpr = 2;
  const pinH = 5;
  const bodyH = isMobile ? 32 : 36;
  const height = bodyH + pinH * 2;
  const fontSize = isMobile ? 11 : 12;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  mctx.font = `700 ${fontSize}px ${FONT_MONO}`;
  const textW = Math.ceil(mctx.measureText(label).width);
  const width = Math.max(wide ? 176 : 76, textW + (wide ? 42 : 34));

  const restCanvas = document.createElement('canvas');
  restCanvas.width = width * dpr;
  restCanvas.height = height * dpr;
  const rctx = restCanvas.getContext('2d');
  rctx.scale(dpr, dpr);
  drawChipSurface(rctx, { width, height, bodyH, pinH, fontSize, label, dotColor, accent, hovered: false });

  const hovCanvas = document.createElement('canvas');
  hovCanvas.width = width * dpr;
  hovCanvas.height = height * dpr;
  const hctx = hovCanvas.getContext('2d');
  hctx.scale(dpr, dpr);
  drawChipSurface(hctx, { width, height, bodyH, pinH, fontSize, label, dotColor, accent, hovered: true });

  return {
    texture: createCanvasTex(restCanvas),
    hoverTexture: createCanvasTex(hovCanvas),
    width,
    height,
  };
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

function drawCertSurface(ctx, { width, height, issuer, date, title, actionLabel, accentColor, isMobile, hovered, iconImg }) {
  const { hover } = FLOAT_CONFIG;
  ctx.clearRect(0, 0, width, height);

  const bg = ctx.createLinearGradient(0, 0, width, height);
  if (hovered) {
    bg.addColorStop(0, hover.accentColor);
    bg.addColorStop(1, hover.accentColorBottom);
  } else {
    bg.addColorStop(0, '#181A24');
    bg.addColorStop(1, '#101118');
  }
  ctx.fillStyle = bg;
  roundRectPath(ctx, 1, 1, width - 2, height - 2, 12);
  ctx.fill();

  // Accent bar on top edge
  ctx.save();
  roundRectPath(ctx, 1, 1, width - 2, height - 2, 12);
  ctx.clip();
  ctx.fillStyle = hovered ? hover.textColor : accentColor;
  ctx.fillRect(0, 0, width, 4);
  ctx.restore();

  // Rim highlight
  ctx.strokeStyle = hovered ? 'rgba(13,17,23,0.32)' : hover.restBorder;
  ctx.lineWidth = 1;
  roundRectPath(ctx, 1.5, 1.5, width - 3, height - 3, 12);
  ctx.stroke();

  const padX = isMobile ? 11 : 14;
  ctx.font = `600 ${isMobile ? 9 : 10}px ${FONT_MONO}`;
  ctx.fillStyle = hovered ? 'rgba(13,17,23,0.8)' : '#9EA4B4';
  ctx.textBaseline = 'top';
  ctx.fillText(`${issuer} · ${date}`.slice(0, isMobile ? 20 : 28), padX, isMobile ? 12 : 14);

  const iconBox = isMobile ? 22 : 26;
  const iconX = width - padX - iconBox;
  const iconY = isMobile ? 10 : 12;
  ctx.fillStyle = hovered ? 'rgba(13,17,23,0.12)' : 'rgba(255,255,255,0.06)';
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

  ctx.font = `700 ${isMobile ? 12 : 14}px ${FONT_SANS}`;
  ctx.fillStyle = hovered ? hover.textColor : '#F2F4F8';
  const lines = wrapLines(ctx, title, width - padX * 2 - 4, 2);
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, padX, (isMobile ? 33 : 40) + idx * (isMobile ? 15 : 19));
  });

  const pillH = isMobile ? 20 : 24;
  const pillY = height - pillH - (isMobile ? 10 : 12);
  ctx.font = `600 ${isMobile ? 9.5 : 10.5}px ${FONT_MONO}`;
  const pillTextW = ctx.measureText(actionLabel).width;
  const pillW = pillTextW + 18;
  ctx.fillStyle = hovered ? hover.textColor : 'rgba(124, 92, 255, 0.16)';
  roundRectPath(ctx, padX, pillY, pillW, pillH, pillH * 0.5);
  ctx.fill();
  ctx.strokeStyle = hovered ? hover.textColor : accentColor;
  ctx.lineWidth = 1;
  roundRectPath(ctx, padX, pillY, pillW, pillH, pillH * 0.5);
  ctx.stroke();

  ctx.fillStyle = hovered ? hover.accentColor : '#EDEDED';
  ctx.textBaseline = 'middle';
  ctx.fillText(actionLabel, padX + 9, pillY + pillH * 0.5 + 0.5);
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

  const restCanvas = document.createElement('canvas');
  restCanvas.width = width * dpr;
  restCanvas.height = height * dpr;
  const rctx = restCanvas.getContext('2d');
  rctx.scale(dpr, dpr);

  const hovCanvas = document.createElement('canvas');
  hovCanvas.width = width * dpr;
  hovCanvas.height = height * dpr;
  const hctx = hovCanvas.getContext('2d');
  hctx.scale(dpr, dpr);

  const params = { width, height, issuer, date, title, actionLabel, accentColor, isMobile };
  drawCertSurface(rctx, { ...params, hovered: false, iconImg: null });
  drawCertSurface(hctx, { ...params, hovered: true, iconImg: null });

  const texture = createCanvasTex(restCanvas);
  const hoverTexture = createCanvasTex(hovCanvas);

  loadSvgIcon(IconComponent, isMobile ? 14 : 16, accentColor, (img) => {
    drawCertSurface(rctx, { ...params, hovered: false, iconImg: img });
    texture.needsUpdate = true;
  });
  loadSvgIcon(IconComponent, isMobile ? 14 : 16, FLOAT_CONFIG.hover.textColor, (img) => {
    drawCertSurface(hctx, { ...params, hovered: true, iconImg: img });
    hoverTexture.needsUpdate = true;
  });

  return { texture, hoverTexture, width, height };
}

function drawSocialSurface(ctx, { width, height, diameter, labelH, label, accentColor, isMobile, hovered, iconImg }) {
  const { hover } = FLOAT_CONFIG;
  const cx = width * 0.5;
  const cy = diameter * 0.5 + 3;
  const r = diameter * 0.5 - 2;
  ctx.clearRect(0, 0, width, height);

  // Subtle soft accent halo
  const glow = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r + 6);
  glow.addColorStop(0, hovered ? `${hover.accentColor}66` : `${accentColor}44`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
  ctx.fill();

  const sphere = ctx.createRadialGradient(
    cx - r * 0.34,
    cy - r * 0.34,
    r * 0.08,
    cx,
    cy,
    r
  );
  if (hovered) {
    sphere.addColorStop(0, '#FFE38C');
    sphere.addColorStop(0.55, hover.accentColor);
    sphere.addColorStop(1, hover.accentColorBottom);
  } else {
    sphere.addColorStop(0, '#363A52');
    sphere.addColorStop(0.55, '#191B26');
    sphere.addColorStop(1, '#0D0E14');
  }
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = hovered ? hover.textColor : accentColor;
  ctx.lineWidth = hovered ? 1.8 : 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = hovered ? 'rgba(255,255,255,0.48)' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 3, Math.PI * 1.08, Math.PI * 1.56);
  ctx.stroke();

  if (iconImg) {
    const iSize = Math.round(diameter * 0.42);
    ctx.drawImage(iconImg, cx - iSize * 0.5, cy - iSize * 0.5, iSize, iSize);
  } else {
    ctx.font = `700 ${Math.round(diameter * 0.28)}px ${FONT_SANS}`;
    ctx.fillStyle = hovered ? hover.textColor : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.slice(0, 2), cx, cy);
    ctx.textAlign = 'left';
  }

  ctx.font = `${hovered ? 700 : 600} ${isMobile ? 10 : 11}px ${FONT_SANS}`;
  const txtW = ctx.measureText(label).width;
  const pillW = Math.min(width - 4, txtW + 14);
  const pillX = cx - pillW * 0.5;
  const pillY = height - labelH;
  ctx.fillStyle = hovered ? hover.accentColor : 'rgba(13, 14, 20, 0.94)';
  roundRectPath(ctx, pillX, pillY, pillW, labelH - 1, (labelH - 1) * 0.5);
  ctx.fill();
  ctx.strokeStyle = hovered ? 'rgba(13,17,23,0.28)' : 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, pillX, pillY, pillW, labelH - 1, (labelH - 1) * 0.5);
  ctx.stroke();

  ctx.fillStyle = hovered ? hover.textColor : '#F2F4F8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, pillY + (labelH - 1) * 0.5 + 0.5);
  ctx.textAlign = 'left';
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

  const restCanvas = document.createElement('canvas');
  restCanvas.width = width * dpr;
  restCanvas.height = height * dpr;
  const rctx = restCanvas.getContext('2d');
  rctx.scale(dpr, dpr);

  const hovCanvas = document.createElement('canvas');
  hovCanvas.width = width * dpr;
  hovCanvas.height = height * dpr;
  const hctx = hovCanvas.getContext('2d');
  hctx.scale(dpr, dpr);

  const params = { width, height, diameter, labelH, label, accentColor, isMobile };
  drawSocialSurface(rctx, { ...params, hovered: false, iconImg: null });
  drawSocialSurface(hctx, { ...params, hovered: true, iconImg: null });

  const texture = createCanvasTex(restCanvas);
  const hoverTexture = createCanvasTex(hovCanvas);

  loadSvgIcon(IconComponent, Math.round(diameter * 0.42), '#FFFFFF', (img) => {
    drawSocialSurface(rctx, { ...params, hovered: false, iconImg: img });
    texture.needsUpdate = true;
  });
  loadSvgIcon(IconComponent, Math.round(diameter * 0.42), FLOAT_CONFIG.hover.textColor, (img) => {
    drawSocialSurface(hctx, { ...params, hovered: true, iconImg: img });
    hoverTexture.needsUpdate = true;
  });

  return { texture, hoverTexture, width, height };
}
