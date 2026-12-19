import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

const DATA_DIR = path.resolve('docs/reference-data');
const FRAMES_DIR = path.resolve('docs/reference-frames');

const readJson = (n) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, n), 'utf8'));
const loadPng = (rel) => PNG.sync.read(fs.readFileSync(path.join(FRAMES_DIR, rel)));
const rgbToHex = (r, g, b) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const med = (arr) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length & 1 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// Detect ONLY chips inside a tight ROI box (x0,y0,x1,y1) at step=1 for true sub-pixel precision
function findChipInRoi(png, theme, roi) {
  const { width, height, data } = png;
  const x0 = Math.max(0, roi.x0);
  const y0 = Math.max(0, roi.y0);
  const x1 = Math.min(width - 1, roi.x1);
  const y1 = Math.min(height - 1, roi.y1);
  const rw = x1 - x0 + 1;
  const rh = y1 - y0 + 1;
  const mask = new Uint8Array(rw * rh);

  for (let y = 0; y < rh; y += 1) {
    const py = y0 + y;
    for (let x = 0; x < rw; x += 1) {
      const px = x0 + x;
      const i = (py * width + px) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const isWarm = r > 120 && r - b > 45;
      if (theme === 'light') {
        mask[y * rw + x] = lum < 145 || isWarm ? 1 : 0;
      } else {
        mask[y * rw + x] = lum > 105 || isWarm ? 1 : 0;
      }
    }
  }

  // Extract largest compact solid rectangle (excludes tiny grid lines & pins)
  const visited = new Uint8Array(rw * rh);
  let best = null;
  const stack = [];
  for (let y = 0; y < rh; y += 1) {
    for (let x = 0; x < rw; x += 1) {
      const idx = y * rw + x;
      if (!mask[idx] || visited[idx]) continue;
      visited[idx] = 1;
      stack.push(idx);
      let count = 0;
      let minX = x; let maxX = x; let minY = y; let maxY = y;
      let sx = 0; let sy = 0; let sxx = 0; let syy = 0; let sxy = 0;
      const rs = []; const gs = []; const bs = [];
      const textRs = []; const textGs = []; const textBs = [];
      let orangePx = 0;

      while (stack.length) {
        const cur = stack.pop();
        const cy = Math.floor(cur / rw);
        const cx = cur - cy * rw;
        const px = x0 + cx;
        const py = y0 + cy;
        const pi = (py * width + px) * 4;
        const r = data[pi]; const g = data[pi + 1]; const b = data[pi + 2];
        count += 1;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        sx += px; sy += py; sxx += px * px; syy += py * py; sxy += px * py;
        if (r > 180 && b < 90 && r - b > 100) orangePx += 1;

        if (cx > 0 && mask[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; stack.push(cur - 1); }
        if (cx < rw - 1 && mask[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; stack.push(cur + 1); }
        if (cy > 0 && mask[cur - rw] && !visited[cur - rw]) { visited[cur - rw] = 1; stack.push(cur - rw); }
        if (cy < rh - 1 && mask[cur + rw] && !visited[cur + rw]) { visited[cur + rw] = 1; stack.push(cur + rw); }
      }
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const fill = count / Math.max(1, bw * bh);
      if (count >= 450 && fill > 0.35 && bw >= 28 && bw <= 160 && bh >= 16 && bh <= 72) {
        if (!best || count > best.count) {
          // Sample true body & text pixels from inner rectangle (avoiding outer pins)
          const mx = sx / count;
          const my = sy / count;
          const mu20 = sxx / count - mx * mx;
          const mu02 = syy / count - my * my;
          const mu11 = sxy / count - mx * my;
          const angleDeg = (0.5 * Math.atan2(2 * mu11, mu20 - mu02) * 180) / Math.PI;
          const inner = [];
          for (let py = y0 + minY + 6; py <= y0 + maxY - 6; py += 1) {
            for (let px = x0 + minX + 6; px <= x0 + maxX - 6; px += 1) {
              const pi = (py * width + px) * 4;
              const r = data[pi]; const g = data[pi + 1]; const b = data[pi + 2];
              inner.push([r, g, b, 0.299 * r + 0.587 * g + 0.114 * b]);
            }
          }
          // Body = dominant mode color; compute median of middle 50% by distance from corners
          const cornerSamples = [];
          for (let dy = 5; dy <= 8; dy += 1) {
            for (const dx of [6, 7, 8, bw - 9, bw - 8, bw - 7]) {
              const py = y0 + minY + dy;
              const px = x0 + minX + dx;
              if (py < height && px < width) {
                const pi = (py * width + px) * 4;
                cornerSamples.push([data[pi], data[pi + 1], data[pi + 2]]);
              }
            }
          }
          const bodyR = Math.round(med(cornerSamples.map((p) => p[0])));
          const bodyG = Math.round(med(cornerSamples.map((p) => p[1])));
          const bodyB = Math.round(med(cornerSamples.map((p) => p[2])));

          // Text = pixels inside most contrasting from body
          const byContrast = inner
            .map((p) => ({ p, d: Math.hypot(p[0] - bodyR, p[1] - bodyG, p[2] - bodyB) }))
            .sort((a, b) => b.d - a.d);
          const topText = byContrast.slice(0, Math.max(5, Math.floor(byContrast.length * 0.04))).map((e) => e.p);
          const textR = Math.round(med(topText.map((p) => p[0])));
          const textG = Math.round(med(topText.map((p) => p[1])));
          const textB = Math.round(med(topText.map((p) => p[2])));

          // Also compute body-ONLY tight bounding box (excluding pins!)
          let bMinX = maxX; let bMaxX = minX; let bMinY = maxY; let bMaxY = minY;
          let bodyPxCount = 0;
          for (let py = y0 + minY; py <= y0 + maxY; py += 1) {
            for (let px = x0 + minX; px <= x0 + maxX; px += 1) {
              const pi = (py * width + px) * 4;
              const dist = Math.hypot(data[pi] - bodyR, data[pi + 1] - bodyG, data[pi + 2] - bodyB);
              if (dist < 48) {
                bodyPxCount += 1;
                if (px - x0 < bMinX) bMinX = px - x0;
                if (px - x0 > bMaxX) bMaxX = px - x0;
                if (py - y0 < bMinY) bMinY = py - y0;
                if (py - y0 > bMaxY) bMaxY = py - y0;
              }
            }
          }
          const coreW = bMaxX >= bMinX ? bMaxX - bMinX + 1 : bw;
          const coreH = bMaxY >= bMinY ? bMaxY - bMinY + 1 : bh;

          best = {
            cx: Math.round(mx * 100) / 100,
            cy: Math.round(my * 100) / 100,
            w: bw,
            h: bh,
            coreW,
            coreH,
            bodyPxCount,
            count,
            angleDeg: Math.round(angleDeg * 100) / 100,
            orangeRatio: Math.round((orangePx / count) * 1000) / 1000,
            bodyRgb: [bodyR, bodyG, bodyB],
            bodyHex: rgbToHex(bodyR, bodyG, bodyB),
            textHex: rgbToHex(textR, textG, textB),
          };
        }
      }
    }
  }
  return best;
}

// Track S4 hover RGB & scale frame-by-frame for HTML (s4-s1-c3) and Lottie (s4-s2-c1)
const s4Data = readJson('s4-hover-chip.json');
console.log('=== S4 EXACT TRANSITIONS ===');
for (const rec of s4Data.filter((r) => !r.emptySpace)) {
  const tx = rec.target.cx;
  const ty = rec.target.cy;
  const roi = { x0: tx - 95, y0: ty - 65, x1: tx + 95, y1: ty + 65 };
  const rows = [];
  for (const f of rec.frameMeta) {
    const png = loadPng(f.file);
    const c = findChipInRoi(png, rec.theme, roi);
    if (c) rows.push({ t: f.relMs, ...c });
  }
  if (!rows.length) continue;
  const rest = rows.slice(0, 6);
  const restRgb = [med(rest.map((r) => r.bodyRgb[0])), med(rest.map((r) => r.bodyRgb[1])), med(rest.map((r) => r.bodyRgb[2]))];
  const restHex = rgbToHex(restRgb[0], restRgb[1], restRgb[2]);
  const restCoreW = med(rest.map((r) => r.coreW));
  const restCoreH = med(rest.map((r) => r.coreH));
  const restArea = med(rest.map((r) => r.bodyPxCount));
  const maxHover = [...rows].sort((a, b) => (b.bodyRgb[0] - b.bodyRgb[2]) - (a.bodyRgb[0] - a.bodyRgb[2]))[0];
  const peakRB = maxHover.bodyRgb[0] - maxHover.bodyRgb[2];
  const restRB = restRgb[0] - restRgb[2];
  const isHovered = peakRB - restRB > 80;

  if (!isHovered) {
    console.log(`s${rec.slide}-c${rec.chipIdx} (${rec.theme}) cursor=${rec.hoverCursor} NO-HOVER-HIT`);
    continue;
  }

  // Color transition fraction u = ((R-B) - restRB) / (peakRB - restRB)
  const uVals = rows.map((r) => ({ ...r, u: (r.bodyRgb[0] - r.bodyRgb[2] - restRB) / (peakRB - restRB) }));
  const inStart = uVals.findIndex((r) => r.u > 0.04);
  const inEnd = uVals.findIndex((r, i) => i >= Math.max(0, inStart) && r.u >= 0.94);
  const lastFull = [...uVals].reverse().findIndex((r) => r.u >= 0.94);
  const lastFullIdx = lastFull >= 0 ? uVals.length - 1 - lastFull : -1;
  const outEnd = lastFullIdx >= 0 ? uVals.findIndex((r, i) => i > lastFullIdx && r.u <= 0.05) : -1;

  const hoverStable = uVals.filter((r) => r.u >= 0.92);
  const hovCoreW = med(hoverStable.map((r) => r.coreW));
  const hovCoreH = med(hoverStable.map((r) => r.coreH));
  const hovArea = med(hoverStable.map((r) => r.bodyPxCount));

  // Print compact frame samples around hover-in and hover-out
  console.log(`s${rec.slide}-c${rec.chipIdx} (${rec.theme}) cursor=${rec.hoverCursor} rest=${restHex}(txt ${rest[0].textHex}) -> hov=${maxHover.bodyHex}(txt ${maxHover.textHex})`);
  console.log(`  coreSize: ${restCoreW}x${restCoreH} -> ${hovCoreW}x${hovCoreH} | scaleW=${(hovCoreW/restCoreW).toFixed(3)} scaleH=${(hovCoreH/restCoreH).toFixed(3)} sqrtArea=${Math.sqrt(hovArea/restArea).toFixed(3)}`);
  console.log(`  colorIn: ${inStart>=0 && inEnd>=0 ? (uVals[inEnd].t - uVals[inStart].t).toFixed(1) : 'UNK'}ms (${inStart>=0?uVals[inStart].t:0}->${inEnd>=0?uVals[inEnd].t:0}) | colorOut: ${lastFullIdx>=0 && outEnd>=0 ? (uVals[outEnd].t - uVals[lastFullIdx].t).toFixed(1) : 'UNK'}ms`);
  console.log('  IN-CURVE:', uVals.slice(Math.max(0, inStart - 2), Math.min(uVals.length, inEnd + 5)).map((r) => `${Math.round(r.t)}ms:${r.bodyHex}(u=${r.u.toFixed(2)},${r.coreW}x${r.coreH},a=${r.angleDeg})`).join(' | '));
  if (lastFullIdx >= 0) {
    console.log('  OUT-CURVE:', uVals.slice(Math.max(0, lastFullIdx - 1), Math.min(uVals.length, (outEnd >= 0 ? outEnd : lastFullIdx + 8) + 4)).map((r) => `${Math.round(r.t)}ms:${r.bodyHex}(u=${r.u.toFixed(2)},${r.coreW}x${r.coreH},a=${r.angleDeg})`).join(' | '));
  }
}

// Track S2 clean outer chips (JavaScript left, HTML right on Slide 1; Lottie left, Nuxt/Vue right on Slide 2)
console.log('\n=== S2 CLEAN OUTER CHIPS IDLE (10s Slide 1, 7s Slide 2) ===');
const s2 = readJson('s2-idle.json');
function analyzeIdleChip(rec, theme, label, roi) {
  const ts = []; const xs = []; const ys = []; const angs = [];
  for (const f of rec.frameMeta) {
    const c = findChipInRoi(loadPng(f.file), theme, roi);
    if (c) { ts.push(f.relMs); xs.push(c.cx); ys.push(c.cy); angs.push(c.angleDeg); }
  }
  const amp = (arr) => {
    const s = [...arr].sort((a, b) => a - b);
    return Math.round(((s[Math.floor(s.length * 0.95)] - s[Math.floor(s.length * 0.05)]) * 0.5) * 100) / 100;
  };
  const peakPeriod = (arr) => {
    const m = arr.reduce((a, b) => a + b, 0) / arr.length;
    const t0 = ts[0];
    let bestF = 0; let bestP = 0; let bestPh = 0;
    for (let f = 0.05; f <= 1.2; f += 0.005) {
      let re = 0; let im = 0;
      for (let i = 0; i < arr.length; i += 1) {
        const w = 2 * Math.PI * f * ((ts[i] - t0) / 1000);
        re += (arr[i] - m) * Math.cos(w);
        im -= (arr[i] - m) * Math.sin(w);
      }
      if (re * re + im * im > bestP) { bestP = re * re + im * im; bestF = f; bestPh = Math.atan2(im, re); }
    }
    return { periodS: bestF ? +(1 / bestF).toFixed(2) : null, phaseRad: +bestPh.toFixed(2) };
  };
  const drift = (arr) => {
    const dt = (ts[ts.length - 1] - ts[0]) / 1000;
    return +((arr[arr.length - 1] - arr[0]) / dt).toFixed(2);
  };
  console.log(`${label}: n=${ts.length}/${rec.frameCount} xAmp=${amp(xs)}px yAmp=${amp(ys)}px rotAmp=${amp(angs)}deg xPer=${peakPeriod(xs).periodS}s(ph=${peakPeriod(xs).phaseRad}) yPer=${peakPeriod(ys).periodS}s(ph=${peakPeriod(ys).phaseRad}) rotPer=${peakPeriod(angs).periodS}s drift=(${drift(xs)},${drift(ys)})px/s rangeX=[${Math.min(...xs).toFixed(1)},${Math.max(...xs).toFixed(1)}] rangeY=[${Math.min(...ys).toFixed(1)},${Math.max(...ys).toFixed(1)}]`);
}
analyzeIdleChip(s2.slide1, 'light', 's1-JS(left)', { x0: 320, y0: 210, x1: 495, y1: 375 });
analyzeIdleChip(s2.slide1, 'light', 's1-HTML(right)', { x0: 760, y0: 195, x1: 920, y1: 350 });
analyzeIdleChip(s2.slide2, 'dark', 's2-Lottie(left)', { x0: 350, y0: 240, x1: 500, y1: 390 });
analyzeIdleChip(s2.slide2, 'dark', 's2-Nuxt(right)', { x0: 755, y0: 235, x1: 905, y1: 390 });
analyzeIdleChip(s2.slide8, 'dark', 's8-M(left)', { x0: 360, y0: 240, x1: 470, y1: 370 });
analyzeIdleChip(s2.slide8, 'dark', 's8-in(right)', { x0: 750, y0: 200, x1: 880, y1: 340 });

// Check S3 pointer proximity on outer JS and HTML chips vs sweep time
console.log('\n=== S3 POINTER INFLUENCE (outer chips) ===');
const s3 = readJson('s3-pointer-influence.json');
for (const speed of [150, 600, 2000]) {
  const recs = s3.filter((r) => r.speedPxS === speed);
  for (const r of recs) {
    const jsPts = []; const htmlPts = [];
    for (const f of r.frameMeta) {
      const png = loadPng(f.file);
      const js = findChipInRoi(png, 'light', { x0: 320, y0: 200, x1: 500, y1: 380 });
      const html = findChipInRoi(png, 'light', { x0: 750, y0: 190, x1: 930, y1: 360 });
      if (js) jsPts.push({ t: f.relMs, x: js.cx, y: js.cy, a: js.angleDeg });
      if (html) htmlPts.push({ t: f.relMs, x: html.cx, y: html.cy, a: html.angleDeg });
    }
    const maxShift = (pts) => {
      if (pts.length < 4) return null;
      const x0 = pts[0].x; const y0 = pts[0].y;
      let mx = 0; let my = 0; let md = 0; let mr = 0; let tPeak = 0;
      for (const p of pts) {
        const d = Math.hypot(p.x - x0, p.y - y0);
        if (d > md) { md = d; mx = p.x - x0; my = p.y - y0; tPeak = p.t; }
        mr = Math.max(mr, Math.abs(p.a - pts[0].a));
      }
      return { md: +md.toFixed(1), dx: +mx.toFixed(1), dy: +my.toFixed(1), mr: +mr.toFixed(1), tPeak: Math.round(tPeak) };
    };
    console.log(`spd=${speed} r${r.rep}: JS=${JSON.stringify(maxShift(jsPts))} HTML=${JSON.stringify(maxShift(htmlPts))}`);
  }
}

// Check S5 drag/throw frame-by-frame for chip-slow, chip-med, chip-fast
console.log('\n=== S5 DRAG & THROW (JS chip) ===');
const s5 = readJson('s5-drag-throw.json');
for (const r of s5.filter((x) => x.target === 'chip')) {
  const pts = [];
  for (const f of r.frameMeta) {
    const c = findChipInRoi(loadPng(f.file), 'light', { x0: 300, y0: 140, x1: 720, y1: 420 });
    if (c) pts.push({ t: Math.round(f.relMs), x: c.cx, y: c.cy, orange: c.orangeRatio, a: c.angleDeg });
  }
  const s0 = pts[0];
  let maxD = 0; let peak = s0;
  for (const p of pts) {
    const d = Math.hypot(p.x - s0.x, p.y - s0.y);
    if (d > maxD) { maxD = d; peak = p; }
  }
  console.log(`${r.name} (dur=${r.durMs}ms, dx=${r.dx}): n=${pts.length} start=(${s0.x.toFixed(1)},${s0.y.toFixed(1)}) peak=(${peak.x.toFixed(1)},${peak.y.toFixed(1)})@${peak.t}ms maxDisp=${maxD.toFixed(1)}px end=(${pts[pts.length-1].x.toFixed(1)},${pts[pts.length-1].y.toFixed(1)})`);
  const hov = pts.filter((p) => p.orange > 0.2);
  console.log('  sample:', pts.filter((_, i) => i % 6 === 0).map((p) => `${p.t}:(${Math.round(p.x)},${Math.round(p.y)},o=${p.orange})`).join(' '));
  console.log(`  orangeFrames=${hov.length}`);
}

// Check S1 entrance & exit timing on clean outer chips (Slide 1 JS/HTML, Slide 2 Lottie/Nuxt)
console.log('\n=== S1 CLEAN OUTER CHIP ENTRANCE ===');
const s1 = readJson('s1-entrance-exit.json');
for (const rec of s1.filter((r) => r.name === '0to1' || r.name === '1to2')) {
  const roi = rec.name === '0to1' ? { x0: 760, y0: 195, x1: 930, y1: 350 } : { x0: 350, y0: 240, x1: 500, y1: 390 };
  const pts = [];
  for (const f of rec.frameMeta) {
    const c = findChipInRoi(loadPng(f.file), rec.theme, roi);
    if (c && f.relMs > 450) pts.push({ t: Math.round(f.relMs), x: c.cx, y: c.cy, w: c.coreW, h: c.coreH, a: c.angleDeg });
  }
  if (!pts.length) { console.log(`${rec.name} r${rec.rep}: none`); continue; }
  const first = pts[0];
  const last = pts[pts.length - 1];
  const settled = pts.find((p) => Math.hypot(p.x - last.x, p.y - last.y) < 3 && Math.abs(p.w - last.w) <= 3) || last;
  console.log(`${rec.name} r${rec.rep}: first@${first.t}ms(${first.x.toFixed(0)},${first.y.toFixed(0)},${first.w}x${first.h},a=${first.a}) -> settled@${settled.t}ms(${settled.x.toFixed(0)},${settled.y.toFixed(0)},${settled.w}x${settled.h},a=${settled.a}) dur=${settled.t - first.t}ms end=${last.t}ms`);
}
