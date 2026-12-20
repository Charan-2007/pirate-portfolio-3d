import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        out[k] = next;
        i += 1;
      } else {
        out[k] = true;
      }
    }
  }
  return out;
}

const CLI = parseArgs(process.argv);
const DATA_DIR = path.resolve(typeof CLI['data-dir'] === 'string' ? CLI['data-dir'] : 'docs/reference-data');
const FRAMES_DIR = path.resolve(typeof CLI['frames-dir'] === 'string' ? CLI['frames-dir'] : 'docs/reference-frames');

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'));
}

function saveJson(name, obj) {
  fs.writeFileSync(path.join(DATA_DIR, name), `${JSON.stringify(obj, null, 2)}\n`, 'utf8');
}

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function meanStd(arr) {
  if (!arr.length) return { mean: 0, std: 0, min: 0, max: 0, n: 0 };
  const m = arr.reduce((a, b) => a + b, 0) / arr.length;
  const v = arr.reduce((a, b) => a + (b - m) ** 2, 0) / arr.length;
  return {
    mean: Math.round(m * 1000) / 1000,
    std: Math.round(Math.sqrt(v) * 1000) / 1000,
    min: Math.round(Math.min(...arr) * 1000) / 1000,
    max: Math.round(Math.max(...arr) * 1000) / 1000,
    n: arr.length,
  };
}

function loadPng(relFile) {
  const full = path.join(FRAMES_DIR, relFile);
  if (!fs.existsSync(full)) return null;
  return PNG.sync.read(fs.readFileSync(full));
}

function averageBgLum(png) {
  const { width, height, data } = png;
  const samples = [];
  for (let y = Math.floor(height * 0.14); y < Math.floor(height * 0.28); y += 10) {
    for (let x = Math.floor(width * 0.05); x < Math.floor(width * 0.20); x += 12) {
      const i = (y * width + x) * 4;
      samples.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    }
  }
  return median(samples);
}

// High-precision chip detector (step=1 inside candidate boxes for sub-pixel centroid & principal-axis angle)
function detectChips(png, theme = 'light') {
  const { width, height, data } = png;
  const x0 = Math.floor(width * 0.20);
  const x1 = Math.floor(width * 0.80);
  const y0 = Math.floor(height * 0.12);
  const y1 = Math.floor(height * 0.62);
  const step = 2;
  const gw = Math.ceil((x1 - x0) / step);
  const gh = Math.ceil((y1 - y0) / step);
  const mask = new Uint8Array(gw * gh);

  for (let gy = 0; gy < gh; gy += 1) {
    const py = y0 + gy * step;
    for (let gx = 0; gx < gw; gx += 1) {
      const px = x0 + gx * step;
      const i = (py * width + px) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const isOrange = r > 170 && g > 45 && g < 160 && b < 100 && r - b > 90;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (theme === 'light') {
        mask[gy * gw + gx] = lum < 75 || isOrange ? 1 : 0;
      } else {
        mask[gy * gw + gx] = lum > 195 || isOrange ? 1 : 0;
      }
    }
  }

  const visited = new Uint8Array(gw * gh);
  const comps = [];
  const stack = [];
  for (let gy = 0; gy < gh; gy += 1) {
    for (let gx = 0; gx < gw; gx += 1) {
      const idx = gy * gw + gx;
      if (!mask[idx] || visited[idx]) continue;
      visited[idx] = 1;
      stack.push(idx);
      let count = 0;
      let minX = gx;
      let maxX = gx;
      let minY = gy;
      let maxY = gy;
      let sumX = 0;
      let sumY = 0;
      let sumXX = 0;
      let sumYY = 0;
      let sumXY = 0;
      let orangeCount = 0;
      const rs = [];
      const gs = [];
      const bs = [];

      while (stack.length) {
        const cur = stack.pop();
        const cy = Math.floor(cur / gw);
        const cx = cur - cy * gw;
        const px = x0 + cx * step;
        const py = y0 + cy * step;
        const pi = (py * width + px) * 4;
        const r = data[pi];
        const g = data[pi + 1];
        const b = data[pi + 2];
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        count += 1;
        sumX += px;
        sumY += py;
        sumXX += px * px;
        sumYY += py * py;
        sumXY += px * py;
        if (count % 3 === 0) {
          rs.push(r);
          gs.push(g);
          bs.push(b);
        }
        if (r > 170 && b < 100 && r - b > 90) orangeCount += 1;

        if (cx > 0 && mask[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; stack.push(cur - 1); }
        if (cx < gw - 1 && mask[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; stack.push(cur + 1); }
        if (cy > 0 && mask[cur - gw] && !visited[cur - gw]) { visited[cur - gw] = 1; stack.push(cur - gw); }
        if (cy < gh - 1 && mask[cur + gw] && !visited[cur + gw]) { visited[cur + gw] = 1; stack.push(cur + gw); }
      }
      const bw = (maxX - minX + 1) * step;
      const bh = (maxY - minY + 1) * step;
      const areaPx = count * step * step;
      const fill = areaPx / Math.max(1, bw * bh);
      // Chips: compact solid rectangles; exclude tiny text dots and tall portrait/phone silhouettes
      if (bw >= 24 && bw <= 185 && bh >= 16 && bh <= 80 && fill > 0.40 && bw / bh >= 0.72 && bw / bh < 5.2) {
        const mx = sumX / count;
        const my = sumY / count;
        const mu20 = sumXX / count - mx * mx;
        const mu02 = sumYY / count - my * my;
        const mu11 = sumXY / count - mx * my;
        const angleRad = 0.5 * Math.atan2(2 * mu11, mu20 - mu02);
        const angleDeg = (angleRad * 180) / Math.PI;
        const medR = median(rs);
        const medG = median(gs);
        const medB = median(bs);
        comps.push({
          cx: Math.round(mx * 100) / 100,
          cy: Math.round(my * 100) / 100,
          x: x0 + minX * step,
          y: y0 + minY * step,
          w: bw,
          h: bh,
          area: areaPx,
          fill: Math.round(fill * 100) / 100,
          angleDeg: Math.round(angleDeg * 100) / 100,
          orangeRatio: Math.round((orangeCount / count) * 100) / 100,
          bodyHex: rgbToHex(medR, medG, medB),
          bodyRgb: [Math.round(medR), Math.round(medG), Math.round(medB)],
        });
      }
    }
  }
  comps.sort((a, b) => a.cx - b.cx);
  return comps;
}

// Track detected chips over time with greedy nearest-neighbor association
function trackSequence(frameMeta, theme = 'light', maxJump = 65) {
  const tracks = [];
  let nextId = 1;
  const perFrame = [];

  for (const f of frameMeta) {
    const png = loadPng(f.file);
    if (!png) continue;
    const chips = detectChips(png, theme);
    perFrame.push({ relMs: f.relMs, file: f.file, bgLum: Math.round(averageBgLum(png)), count: chips.length, chips });

    const usedTrack = new Set();
    for (const c of chips) {
      let best = null;
      let bestDist = maxJump;
      for (const tr of tracks) {
        if (usedTrack.has(tr.id)) continue;
        const last = tr.samples[tr.samples.length - 1];
        if (f.relMs - last.relMs > 1200) continue;
        const d = Math.hypot(c.cx - last.cx, c.cy - last.cy);
        if (d < bestDist) {
          bestDist = d;
          best = tr;
        }
      }
      if (best) {
        usedTrack.add(best.id);
        best.samples.push({ relMs: f.relMs, ...c });
      } else {
        const tr = { id: nextId++, samples: [{ relMs: f.relMs, ...c }] };
        usedTrack.add(tr.id);
        tracks.push(tr);
      }
    }
  }
  return { perFrame, tracks };
}

// Dominant period via DFT magnitude peak (detrended signal)
function dominantPeriod(timesMs, values) {
  if (timesMs.length < 12) return null;
  const t0 = timesMs[0];
  const durS = (timesMs[timesMs.length - 1] - t0) / 1000;
  if (durS < 2.0) return null;
  const meanV = values.reduce((a, b) => a + b, 0) / values.length;
  // Simple linear detrend
  const n = values.length;
  let st = 0;
  let stt = 0;
  let sv = 0;
  let stv = 0;
  for (let i = 0; i < n; i += 1) {
    const ti = (timesMs[i] - t0) / 1000;
    const vi = values[i] - meanV;
    st += ti;
    stt += ti * ti;
    sv += vi;
    stv += ti * vi;
  }
  const slope = (n * stv - st * sv) / Math.max(1e-9, n * stt - st * st);
  const intercept = (sv - slope * st) / n;
  const det = values.map((v, i) => v - meanV - (slope * ((timesMs[i] - t0) / 1000) + intercept));

  let bestFreq = 0;
  let bestPow = 0;
  let bestPhase = 0;
  for (let f = 0.08; f <= 1.25; f += 0.01) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i += 1) {
      const ang = 2 * Math.PI * f * ((timesMs[i] - t0) / 1000);
      re += det[i] * Math.cos(ang);
      im -= det[i] * Math.sin(ang);
    }
    const pow = re * re + im * im;
    if (pow > bestPow) {
      bestPow = pow;
      bestFreq = f;
      bestPhase = Math.atan2(im, re);
    }
  }
  const ampEst = (2 * Math.sqrt(bestPow)) / n;
  const p5 = [...det].sort((a, b) => a - b)[Math.floor(n * 0.05)];
  const p95 = [...det].sort((a, b) => a - b)[Math.floor(n * 0.95)];
  return {
    periodS: bestFreq > 0 ? Math.round((1 / bestFreq) * 100) / 100 : null,
    freqHz: Math.round(bestFreq * 1000) / 1000,
    phaseRad: Math.round(bestPhase * 100) / 100,
    amplitude: Math.round(((p95 - p5) * 0.5) * 100) / 100,
    fftAmp: Math.round(ampEst * 100) / 100,
    driftPerS: Math.round(slope * 100) / 100,
  };
}

const EASINGS = {
  linear: (t) => t,
  power1Out: (t) => 1 - (1 - t),
  power2Out: (t) => 1 - (1 - t) ** 2,
  power3Out: (t) => 1 - (1 - t) ** 3,
  power2InOut: (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2),
  power3InOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2),
  backOut: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
  springCrit: (t) => 1 - (1 + 6 * t) * Math.exp(-6 * t),
  springUnder: (t) => 1 - Math.exp(-4.2 * t) * (Math.cos(9 * t) + (4.2 / 9) * Math.sin(9 * t)),
};

function fitEasing(ts, ys) {
  if (ts.length < 4) return { best: 'UNKNOWN', rms: null };
  const t0 = ts[0];
  const span = Math.max(1, ts[ts.length - 1] - t0);
  const y0 = ys[0];
  const y1 = ys[ys.length - 1];
  const dy = y1 - y0;
  if (Math.abs(dy) < 1e-3) return { best: 'flat', rms: 0 };

  let bestName = 'linear';
  let bestRms = Infinity;
  const all = {};
  for (const [name, fn] of Object.entries(EASINGS)) {
    let err2 = 0;
    for (let i = 0; i < ts.length; i += 1) {
      const u = Math.max(0, Math.min(1, (ts[i] - t0) / span));
      const normY = (ys[i] - y0) / dy;
      const pred = fn(u);
      err2 += (normY - pred) ** 2;
    }
    const rms = Math.sqrt(err2 / ts.length);
    all[name] = Math.round(rms * 1000) / 1000;
    if (rms < bestRms) {
      bestRms = rms;
      bestName = name;
    }
  }
  return { best: bestName, rms: Math.round(bestRms * 1000) / 1000, all };
}

function buildContactSheet(frameMeta, indices, cols, cellW, cellH, outFile, cropBox = null) {
  const chosen = indices.filter((i) => i >= 0 && i < frameMeta.length);
  if (!chosen.length) return null;
  const rows = Math.ceil(chosen.length / cols);
  const out = new PNG({ width: cols * cellW, height: rows * cellH });
  // Fill dark slate background
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i] = 20;
    out.data[i + 1] = 20;
    out.data[i + 2] = 24;
    out.data[i + 3] = 255;
  }
  chosen.forEach((fIdx, pos) => {
    const png = loadPng(frameMeta[fIdx].file);
    if (!png) return;
    const col = pos % cols;
    const row = Math.floor(pos / cols);
    const sx0 = cropBox ? Math.max(0, cropBox.x) : 0;
    const sy0 = cropBox ? Math.max(0, cropBox.y) : 0;
    const sw = cropBox ? Math.min(png.width - sx0, cropBox.w) : png.width;
    const sh = cropBox ? Math.min(png.height - sy0, cropBox.h) : png.height;

    for (let dy = 0; dy < cellH - 2; dy += 1) {
      const sy = Math.min(png.height - 1, Math.floor(sy0 + (dy / (cellH - 2)) * sh));
      for (let dx = 0; dx < cellW - 2; dx += 1) {
        const sx = Math.min(png.width - 1, Math.floor(sx0 + (dx / (cellW - 2)) * sw));
        const si = (sy * png.width + sx) * 4;
        const di = ((row * cellH + dy) * out.width + (col * cellW + dx)) * 4;
        out.data[di] = png.data[si];
        out.data[di + 1] = png.data[si + 1];
        out.data[di + 2] = png.data[si + 2];
        out.data[di + 3] = 255;
      }
    }
  });
  fs.writeFileSync(path.join(FRAMES_DIR, outFile), PNG.sync.write(out));
  return outFile;
}

function evenlySpacedIndices(len, count) {
  if (len <= count) return Array.from({ length: len }, (_, i) => i);
  return Array.from({ length: count }, (_, i) => Math.round((i / (count - 1)) * (len - 1)));
}

function sampleRectMedianHex(png, x, y, w, h) {
  const rs = [];
  const gs = [];
  const bs = [];
  for (let py = Math.max(0, y); py < Math.min(png.height, y + h); py += 2) {
    for (let px = Math.max(0, x); px < Math.min(png.width, x + w); px += 2) {
      const i = (py * png.width + px) * 4;
      rs.push(png.data[i]);
      gs.push(png.data[i + 1]);
      bs.push(png.data[i + 2]);
    }
  }
  return rgbToHex(median(rs), median(gs), median(bs));
}

function sampleChipInteriorAndText(png, chip, theme, hovered = false) {
  const lums = [];
  const pixels = [];
  for (let py = chip.y + 4; py < chip.y + chip.h - 4; py += 1) {
    for (let px = chip.x + 8; px < chip.x + chip.w - 8; px += 1) {
      if (px < 0 || py < 0 || px >= png.width || py >= png.height) continue;
      const i = (py * png.width + px) * 4;
      const r = png.data[i];
      const g = png.data[i + 1];
      const b = png.data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lums.push(lum);
      pixels.push([r, g, b, lum]);
    }
  }
  if (!pixels.length) return null;
  pixels.sort((a, b) => a[3] - b[3]);
  // Dominant chip body is ~70-85% of pixels; text is opposite extreme ~5-10%
  const pickPercentile = (p) => pixels[Math.min(pixels.length - 1, Math.floor(pixels.length * p))];
  const darkPx = pickPercentile(0.08);
  const lightPx = pickPercentile(0.92);
  const midLow = pickPercentile(0.35);
  const midHigh = pickPercentile(0.75);
  const body = hovered
    ? pixels.filter((p) => p[0] > 180 && p[2] < 95).sort((a, b) => b[0] - a[0])[Math.floor(pixels.length * 0.15)] || midHigh
    : theme === 'light'
      ? midLow
      : midHigh;
  const text = hovered
    ? darkPx
    : theme === 'light'
      ? lightPx
      : darkPx;
  return {
    bodyHex: rgbToHex(body[0], body[1], body[2]),
    textHex: rgbToHex(text[0], text[1], text[2]),
  };
}

function analyzeS1(s1List) {
  const results = [];
  const sheets = [];
  for (const rec of s1List) {
    const firstPng = loadPng(rec.frameMeta[0].file);
    const startBg = firstPng ? averageBgLum(firstPng) : 128;
    const isLightDest = rec.theme === 'light';

    // Detect wipe start & end via bgLum transition
    const bgCurve = [];
    for (const f of rec.frameMeta) {
      const png = loadPng(f.file);
      if (!png) continue;
      bgCurve.push({ relMs: f.relMs, bgLum: Math.round(averageBgLum(png)), file: f.file });
    }
    const endBg = bgCurve[bgCurve.length - 1]?.bgLum ?? startBg;
    const wipeStartIdx = bgCurve.findIndex((b) => Math.abs(b.bgLum - startBg) > 12);
    const wipeEndIdx = bgCurve.findIndex((b, idx) => idx >= Math.max(0, wipeStartIdx) && Math.abs(b.bgLum - endBg) < 12);

    const postMeta = rec.frameMeta.slice(Math.max(0, wipeStartIdx));
    const tracked = trackSequence(postMeta, rec.theme, 85);
    const stableTracks = tracked.tracks.filter((tr) => tr.samples.length >= 6);

    const chips = stableTracks.map((tr) => {
      const s0 = tr.samples[0];
      const sEnd = tr.samples[tr.samples.length - 1];
      // Settled within 4px of end
      const settleIdx = tr.samples.findIndex((s) => Math.hypot(s.cx - sEnd.cx, s.cy - sEnd.cy) < 4);
      const tAppear = s0.relMs - (bgCurve[Math.max(0, wipeStartIdx)]?.relMs ?? 0);
      const tSettle = (settleIdx >= 0 ? tr.samples[settleIdx].relMs : sEnd.relMs) - (bgCurve[Math.max(0, wipeStartIdx)]?.relMs ?? 0);
      const fit = fitEasing(
        tr.samples.slice(0, Math.min(tr.samples.length, 20)).map((s) => s.relMs),
        tr.samples.slice(0, Math.min(tr.samples.length, 20)).map((s) => Math.hypot(s.cx - s0.cx, s.cy - s0.cy))
      );
      return {
        start: { cx: s0.cx, cy: s0.cy, w: s0.w, h: s0.h },
        end: { cx: sEnd.cx, cy: sEnd.cy, w: sEnd.w, h: sEnd.h },
        tAppearMs: Math.round(tAppear),
        tSettleMs: Math.round(tSettle),
        dispPx: Math.round(Math.hypot(sEnd.cx - s0.cx, sEnd.cy - s0.cy) * 10) / 10,
        easingFit: fit.best,
        easingRms: fit.rms,
      };
    });
    const appears = chips.map((c) => c.tAppearMs).sort((a, b) => a - b);
    const staggers = [];
    for (let i = 1; i < appears.length; i += 1) staggers.push(appears[i] - appears[i - 1]);

    results.push({
      name: rec.name,
      rep: rec.rep,
      theme: rec.theme,
      fps: rec.fps,
      wipeStartMs: wipeStartIdx >= 0 ? Math.round(bgCurve[wipeStartIdx].relMs) : null,
      wipeDurationMs: wipeStartIdx >= 0 && wipeEndIdx >= 0 ? Math.round(bgCurve[wipeEndIdx].relMs - bgCurve[wipeStartIdx].relMs) : null,
      chipCountTracked: chips.length,
      staggerMs: staggers,
      chips,
      rafSummary: rec.rafSummary || null,
    });

    if (rec.rep === 1 && (rec.name === '0to1' || rec.name === '1to2')) {
      const startI = Math.max(0, (wipeStartIdx >= 0 ? wipeStartIdx : 2) - 1);
      const endI = Math.min(rec.frameMeta.length - 1, startI + 28);
      const idxs = evenlySpacedIndices(endI - startI + 1, 12).map((k) => startI + k);
      const sheetName = `sheet-s1-${rec.name}.png`;
      buildContactSheet(rec.frameMeta, idxs, 4, 320, 180, sheetName);
      sheets.push(sheetName);
    }
  }
  return { results, sheets };
}

function analyzeS2(s2) {
  const out = {};
  const sheets = [];
  for (const [key, theme] of [['slide1', 'light'], ['slide2', 'dark'], ['slide8', 'dark']]) {
    const rec = s2[key];
    const tracked = trackSequence(rec.frameMeta, theme, 50);
    const valid = tracked.tracks.filter((tr) => tr.samples.length >= Math.max(8, Math.floor(rec.frameCount * 0.45)));
    const chipStats = valid.map((tr) => {
      const ts = tr.samples.map((s) => s.relMs);
      const xs = tr.samples.map((s) => s.cx);
      const ys = tr.samples.map((s) => s.cy);
      const angs = tr.samples.map((s) => s.angleDeg);
      const pxInfo = dominantPeriod(ts, xs);
      const pyInfo = dominantPeriod(ts, ys);
      const paInfo = dominantPeriod(ts, angs);
      return {
        samples: tr.samples.length,
        meanPos: { cx: Math.round(median(xs) * 10) / 10, cy: Math.round(median(ys) * 10) / 10 },
        x: pxInfo,
        y: pyInfo,
        rotDeg: paInfo,
        bodyHex: tr.samples[Math.floor(tr.samples.length / 2)].bodyHex,
      };
    });
    const phasesX = chipStats.map((c) => c.x?.phaseRad).filter((v) => v != null);
    out[key] = {
      theme,
      fps: rec.fps,
      spanMs: rec.spanMs,
      frameCount: rec.frameCount,
      trackedChipCount: chipStats.length,
      chips: chipStats,
      phaseSpreadXRad: phasesX.length >= 2 ? meanStd(phasesX) : null,
      ampXSummary: meanStd(chipStats.map((c) => c.x?.amplitude).filter((v) => v != null)),
      ampYSummary: meanStd(chipStats.map((c) => c.y?.amplitude).filter((v) => v != null)),
      ampRotSummary: meanStd(chipStats.map((c) => c.rotDeg?.amplitude).filter((v) => v != null)),
      periodXSummary: meanStd(chipStats.map((c) => c.x?.periodS).filter((v) => v != null)),
      periodYSummary: meanStd(chipStats.map((c) => c.y?.periodS).filter((v) => v != null)),
      driftXSummary: meanStd(chipStats.map((c) => Math.abs(c.x?.driftPerS ?? 0))),
      driftYSummary: meanStd(chipStats.map((c) => Math.abs(c.y?.driftPerS ?? 0))),
    };
    if (key === 'slide1') {
      const sheetName = 'sheet-s2-idle.png';
      buildContactSheet(rec.frameMeta, evenlySpacedIndices(rec.frameMeta.length, 8), 4, 320, 180, sheetName);
      sheets.push(sheetName);
    }
  }
  return { out, sheets };
}

function analyzeS3(s3List) {
  const results = [];
  const sheets = [];
  for (const rec of s3List) {
    const tracked = trackSequence(rec.frameMeta, rec.theme, 55);
    const valid = tracked.tracks.filter((tr) => tr.samples.length >= 10);
    const chipDisps = valid.map((tr) => {
      const n = tr.samples.length;
      const base = tr.samples.slice(0, Math.min(3, n));
      const bx = median(base.map((s) => s.cx));
      const by = median(base.map((s) => s.cy));
      const bang = median(base.map((s) => s.angleDeg));
      let maxDisp = 0;
      let maxRot = 0;
      let peakIdx = 0;
      let dxPeak = 0;
      let dyPeak = 0;
      for (let i = 0; i < n; i += 1) {
        const d = Math.hypot(tr.samples[i].cx - bx, tr.samples[i].cy - by);
        if (d > maxDisp) {
          maxDisp = d;
          dxPeak = tr.samples[i].cx - bx;
          dyPeak = tr.samples[i].cy - by;
          peakIdx = i;
        }
        maxRot = Math.max(maxRot, Math.abs(tr.samples[i].angleDeg - bang));
      }
      const endD = Math.hypot(tr.samples[n - 1].cx - bx, tr.samples[n - 1].cy - by);
      return {
        rest: { cx: Math.round(bx), cy: Math.round(by) },
        distToSweepY: Math.round(Math.abs(by - rec.sweepY)),
        maxDispPx: Math.round(maxDisp * 10) / 10,
        dxPeakPx: Math.round(dxPeak * 10) / 10,
        dyPeakPx: Math.round(dyPeak * 10) / 10,
        maxRotDeg: Math.round(maxRot * 10) / 10,
        endDispPx: Math.round(endD * 10) / 10,
        peakAtMs: Math.round(tr.samples[peakIdx].relMs),
      };
    });
    results.push({
      speedPxS: rec.speedPxS,
      rep: rec.rep,
      fps: rec.fps,
      sweepY: rec.sweepY,
      maxDispAcrossChips: chipDisps.length ? Math.max(...chipDisps.map((c) => c.maxDispPx)) : 0,
      chips: chipDisps,
    });
    if (rec.speedPxS === 600 && rec.rep === 1) {
      const sheetName = 'sheet-s3-sweep600.png';
      buildContactSheet(rec.frameMeta, evenlySpacedIndices(rec.frameMeta.length, 8), 4, 320, 180, sheetName);
      sheets.push(sheetName);
    }
  }
  return { results, sheets };
}

function analyzeS4(s4List) {
  const results = [];
  const sheets = [];
  for (const rec of s4List) {
    if (rec.emptySpace) {
      results.push(rec);
      continue;
    }
    const tx = rec.target.cx;
    const ty = rec.target.cy;
    const crop = { x: Math.max(0, tx - 110), y: Math.max(0, ty - 70), w: 220, h: 140 };
    const samples = [];
    for (const f of rec.frameMeta) {
      const png = loadPng(f.file);
      if (!png) continue;
      const chips = detectChips(png, rec.theme);
      const near = chips.reduce((best, c) => (
        Math.hypot(c.cx - tx, c.cy - ty) < 95 &&
        (!best || Math.hypot(c.cx - tx, c.cy - ty) < Math.hypot(best.cx - tx, best.cy - ty))
          ? c
          : best
      ), null);
      if (near) {
        samples.push({ relMs: f.relMs, ...near });
      }
    }
    const restSamples = samples.slice(0, Math.min(4, samples.length));
    const restW = median(restSamples.map((s) => s.w));
    const restH = median(restSamples.map((s) => s.h));
    const restArea = median(restSamples.map((s) => s.area));
    const restAng = median(restSamples.map((s) => s.angleDeg));
    const hoveredSamples = samples.filter((s) => s.orangeRatio >= 0.45);
    const firstHover = samples.find((s) => s.orangeRatio >= 0.12);
    const fullHover = samples.find((s) => s.orangeRatio >= 0.55);
    const lastHover = [...samples].reverse().find((s) => s.orangeRatio >= 0.55);
    const leaveDone = lastHover
      ? samples.find((s) => s.relMs > lastHover.relMs && s.orangeRatio < 0.12)
      : null;

    const maxW = hoveredSamples.length ? Math.max(...hoveredSamples.map((s) => s.w)) : restW;
    const maxH = hoveredSamples.length ? Math.max(...hoveredSamples.map((s) => s.h)) : restH;
    const maxArea = hoveredSamples.length ? Math.max(...hoveredSamples.map((s) => s.area)) : restArea;
    const maxAngDelta = hoveredSamples.length
      ? Math.max(...hoveredSamples.map((s) => Math.abs(s.angleDeg - restAng)))
      : 0;

    // Colour transition in timing & easing + raw RGB curve around enter/leave
    let colorInDurMs = null;
    let colorInEasing = 'UNKNOWN';
    let colorInCurve = [];
    if (firstHover && fullHover) {
      const slice = samples.filter((s) => s.relMs >= firstHover.relMs - 60 && s.relMs <= fullHover.relMs + 100);
      colorInDurMs = Math.round(fullHover.relMs - firstHover.relMs);
      colorInEasing = fitEasing(slice.map((s) => s.relMs), slice.map((s) => s.orangeRatio)).best;
      colorInCurve = slice.map((s) => ({ tMs: Math.round(s.relMs), rgb: s.bodyRgb, orangeRatio: s.orangeRatio, w: s.w, h: s.h, angleDeg: s.angleDeg }));
    }
    let colorOutDurMs = null;
    let colorOutEasing = 'UNKNOWN';
    let colorOutCurve = [];
    if (lastHover && leaveDone) {
      const sliceOut = samples.filter((s) => s.relMs >= lastHover.relMs - 40 && s.relMs <= leaveDone.relMs + 100);
      colorOutDurMs = Math.round(leaveDone.relMs - lastHover.relMs);
      colorOutEasing = fitEasing(sliceOut.map((s) => s.relMs), sliceOut.map((s) => s.orangeRatio)).best;
      colorOutCurve = sliceOut.map((s) => ({ tMs: Math.round(s.relMs), rgb: s.bodyRgb, orangeRatio: s.orangeRatio, w: s.w, h: s.h, angleDeg: s.angleDeg }));
    }

    // Scale-in / scale-out timing from width/area during hover
    let scaleInDurMs = null;
    let scaleOutDurMs = null;
    if (firstHover && fullHover) {
      const hovSlice = samples.filter((s) => s.relMs >= firstHover.relMs - 80 && s.relMs <= fullHover.relMs + 250);
      const peakW = hovSlice.length ? Math.max(...hovSlice.map((s) => s.w)) : maxW;
      const hitPeak = hovSlice.find((s) => s.w >= peakW - 1);
      if (hitPeak) scaleInDurMs = Math.round(Math.max(0, hitPeak.relMs - firstHover.relMs));
    }
    if (lastHover && leaveDone) {
      const backSlice = samples.filter((s) => s.relMs >= lastHover.relMs && s.relMs <= leaveDone.relMs + 300);
      const settledBack = backSlice.find((s) => Math.abs(s.w - restW) <= 2 && Math.abs(s.h - restH) <= 2);
      if (settledBack) scaleOutDurMs = Math.round(settledBack.relMs - lastHover.relMs);
    }

    // Rest & Hovered hex colours
    const restPng = loadPng(rec.frameMeta[0].file);
    const hoverFrame = fullHover ? rec.frameMeta.find((f) => Math.abs(f.relMs - fullHover.relMs) < 5) : null;
    const hoverPng = hoverFrame ? loadPng(hoverFrame.file) : null;
    const restCols = restPng && restSamples[0] ? sampleChipInteriorAndText(restPng, restSamples[0], rec.theme, false) : null;
    const hovCols = hoverPng && fullHover ? sampleChipInteriorAndText(hoverPng, fullHover, rec.theme, true) : null;

    results.push({
      slide: rec.slide,
      theme: rec.theme,
      chipIdx: rec.chipIdx,
      fps: rec.fps,
      hoverCursor: rec.hoverCursor,
      sampleCount: samples.length,
      hoveredFrameCount: hoveredSamples.length,
      scaleW: restW ? Math.round((maxW / restW) * 1000) / 1000 : null,
      scaleH: restH ? Math.round((maxH / restH) * 1000) / 1000 : null,
      scaleSqrtArea: restArea ? Math.round(Math.sqrt(maxArea / restArea) * 1000) / 1000 : null,
      maxRotDeltaDeg: Math.round(maxAngDelta * 100) / 100,
      scaleInDurMs,
      scaleOutDurMs,
      colorInDurMs,
      colorInEasing,
      colorInCurve,
      colorOutDurMs,
      colorOutEasing,
      colorOutCurve,
      restCols,
      hovCols,
    });

    if ((rec.slide === 1 && rec.chipIdx === 1) || (rec.slide === 2 && rec.chipIdx === 1)) {
      const sheetName = `sheet-s4-${rec.theme}.png`;
      buildContactSheet(rec.frameMeta, evenlySpacedIndices(rec.frameMeta.length, 12), 4, 220, 140, sheetName, crop);
      sheets.push(sheetName);
    }
  }
  return { results, sheets };
}

function analyzeS5(s5List) {
  const results = [];
  const sheets = [];
  for (const rec of s5List) {
    const tracked = trackSequence(rec.frameMeta, 'light', 90);
    let maxDisp = 0;
    let targetMove = null;
    if (rec.target === 'chip') {
      const near = tracked.tracks.reduce((best, tr) => {
        const d = Math.hypot(tr.samples[0].cx - rec.start.cx, tr.samples[0].cy - rec.start.cy);
        return (!best || d < best.d) ? { tr, d } : best;
      }, null);
      if (near && near.d < 90) {
        const s0 = near.tr.samples[0];
        for (const s of near.tr.samples) {
          maxDisp = Math.max(maxDisp, Math.hypot(s.cx - s0.cx, s.cy - s0.cy));
        }
        targetMove = {
          samples: near.tr.samples.length,
          maxDispPx: Math.round(maxDisp * 10) / 10,
          dxEnd: Math.round((near.tr.samples[near.tr.samples.length - 1].cx - s0.cx) * 10) / 10,
          dyEnd: Math.round((near.tr.samples[near.tr.samples.length - 1].cy - s0.cy) * 10) / 10,
        };
      }
    }
    results.push({ name: rec.name, target: rec.target, durMs: rec.durMs, dx: rec.dx, dy: rec.dy, fps: rec.fps, targetMove });
    if (rec.name === 'chip-med' || rec.name === 'letters-med') {
      const sheetName = `sheet-s5-${rec.name}.png`;
      buildContactSheet(rec.frameMeta, evenlySpacedIndices(rec.frameMeta.length, 8), 4, 320, 180, sheetName);
      sheets.push(sheetName);
    }
  }
  return { results, sheets };
}

async function main() {
  if (typeof CLI.scenario === 'string') {
    const mod = await import(pathToFileURL(path.resolve(CLI.scenario)).href);
    await mod.analyze({
      PNG,
      args: CLI,
      dataDir: DATA_DIR,
      framesDir: FRAMES_DIR,
      readJson,
      saveJson,
      loadPng,
      rgbToHex,
      median,
      meanStd,
      dominantPeriod,
      fitEasing,
      buildContactSheet,
      evenlySpacedIndices,
      sampleRectMedianHex,
    });
    return;
  }
  const s1 = analyzeS1(readJson('s1-entrance-exit.json'));
  const s2 = analyzeS2(readJson('s2-idle.json'));
  const s3 = analyzeS3(readJson('s3-pointer-influence.json'));
  const s4 = analyzeS4(readJson('s4-hover-chip.json'));
  const s5 = analyzeS5(readJson('s5-drag-throw.json'));
  const s6Raw = readJson('s6-social-slide.json');
  const s6Sheet = buildContactSheet(s6Raw.entrance7to8.frameMeta, evenlySpacedIndices(s6Raw.entrance7to8.frameMeta.length, 8), 4, 320, 180, 'sheet-s6-social.png');
  const s7 = readJson('s7-frame-pacing.json');

  // S8 colours directly from clean base frames
  const lightPng = loadPng('s3-slide1-base.png');
  const darkPng = loadPng('s4-slide2-base.png');
  const s8 = {
    lightSlide1: lightPng ? {
      bgHex: sampleRectMedianHex(lightPng, 40, 120, 80, 60),
      chips: detectChips(lightPng, 'light').slice(0, 5).map((c) => sampleChipInteriorAndText(lightPng, c, 'light', false)),
    } : null,
    darkSlide2: darkPng ? {
      bgHex: sampleRectMedianHex(darkPng, 40, 120, 80, 60),
      chips: detectChips(darkPng, 'dark').slice(0, 5).map((c) => sampleChipInteriorAndText(darkPng, c, 'dark', false)),
    } : null,
    hoveredSamples: s4.results.filter((r) => r.hovCols).map((r) => ({ slide: r.slide, theme: r.theme, ...r.hovCols })),
  };

  saveJson('s8-colours.json', s8);
  const summary = {
    s1: s1.results,
    s2: s2.out,
    s3: s3.results,
    s4: s4.results,
    s5: s5.results,
    s6: {
      entranceFps: s6Raw.entrance7to8.fps,
      detectedCount: s6Raw.detectedObjects.length,
      popupUrlOnClick: s6Raw.popupUrlOnClick,
    },
    s7,
    s8,
    contactSheets: [...s1.sheets, ...s2.sheets, ...s3.sheets, ...s4.sheets, ...s5.sheets, s6Sheet].filter(Boolean),
  };
  saveJson('analysis-summary.json', summary);
  console.log('Analysis complete! Contact sheets:', summary.contactSheets.join(', '));
}

main();
