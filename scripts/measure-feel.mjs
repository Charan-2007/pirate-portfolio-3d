import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const PORT = 4176;
const BASE_URL = `http://localhost:${PORT}`;
const VERIFY_DIR = path.resolve('verify');
const REF_DATA_DIR = path.resolve('docs/reference-data');
const REF_FRAMES_DIR = path.resolve('docs/reference-frames');
fs.mkdirSync(VERIFY_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function killProcessTree(proc) {
  if (!proc || proc.killed) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /pid ${proc.pid} /T /F`, { stdio: 'ignore' });
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    // Already exited
  }
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      // Wait
    }
    await sleep(250);
  }
  throw new Error(`Preview server failed to start on ${url}`);
}

function loadPngIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return PNG.sync.read(fs.readFileSync(filePath));
  } catch {
    return null;
  }
}

function buildComparisonSheet(topBufs, bottomBufs, cellW, cellH, outFile, cropBottom = null, cropTop = null) {
  const cols = Math.max(topBufs.length, bottomBufs.length);
  if (!cols) return null;
  const out = new PNG({ width: cols * cellW, height: 2 * cellH + 6 });
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i] = 16;
    out.data[i + 1] = 16;
    out.data[i + 2] = 20;
    out.data[i + 3] = 255;
  }
  const drawRow = (list, yOff, crop) => {
    list.forEach((png, col) => {
      if (!png) return;
      const sx0 = crop ? Math.max(0, Math.min(png.width - 1, crop.x)) : 0;
      const sy0 = crop ? Math.max(0, Math.min(png.height - 1, crop.y)) : 0;
      const sw = crop ? Math.max(1, Math.min(png.width - sx0, crop.w)) : png.width;
      const sh = crop ? Math.max(1, Math.min(png.height - sy0, crop.h)) : png.height;
      for (let dy = 0; dy < cellH - 2; dy += 1) {
        const sy = Math.min(png.height - 1, Math.floor(sy0 + (dy / (cellH - 2)) * sh));
        for (let dx = 0; dx < cellW - 2; dx += 1) {
          const sx = Math.min(png.width - 1, Math.floor(sx0 + (dx / (cellW - 2)) * sw));
          const si = (sy * png.width + sx) * 4;
          const di = ((yOff + dy) * out.width + (col * cellW + dx)) * 4;
          out.data[di] = png.data[si];
          out.data[di + 1] = png.data[si + 1];
          out.data[di + 2] = png.data[si + 2];
          out.data[di + 3] = 255;
        }
      }
    });
  };
  drawRow(topBufs, 0, cropTop);
  drawRow(bottomBufs, cellH + 6, cropBottom);
  fs.writeFileSync(path.join(VERIFY_DIR, outFile), PNG.sync.write(out));
  return outFile;
}

function dominantPeriod(timesMs, values) {
  if (timesMs.length < 24) return { periodS: null, amp: 0 };
  const t0 = timesMs[0];
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const centered = values.map((v) => v - mean);
  let bestF = 0;
  let bestPow = 0;
  for (let f = 0.06; f <= 0.6; f += 0.005) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < centered.length; i += 1) {
      const ang = 2 * Math.PI * f * ((timesMs[i] - t0) / 1000);
      re += centered[i] * Math.cos(ang);
      im -= centered[i] * Math.sin(ang);
    }
    const pow = re * re + im * im;
    if (pow > bestPow) {
      bestPow = pow;
      bestF = f;
    }
  }
  const amp = (Math.max(...centered) - Math.min(...centered)) * 0.5;
  return {
    periodS: bestF > 0 ? +(1 / bestF).toFixed(2) : null,
    amp: +amp.toFixed(2),
  };
}

function findRefFrameByMs(meta, targetMs) {
  if (!meta?.length) return null;
  let best = meta[0];
  let bestDiff = Math.abs(best.relMs - targetMs);
  for (const f of meta) {
    const d = Math.abs(f.relMs - targetMs);
    if (d < bestDiff) {
      best = f;
      bestDiff = d;
    }
  }
  return loadPngIfExists(path.join(REF_FRAMES_DIR, best.file));
}

function buildSmoothPath(from, to, durationMs, stepMs = 16) {
  const steps = Math.max(2, Math.round(durationMs / stepMs));
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    pts.push({
      t: i * stepMs,
      x: from.x + (to.x - from.x) * e,
      y: from.y + (to.y - from.y) * e,
    });
  }
  return pts;
}

async function replayPath(page, pts) {
  const t0 = performance.now();
  for (const p of pts) {
    const wait = t0 + p.t - performance.now();
    if (wait > 1) await sleep(wait);
    await page.mouse.move(p.x, p.y);
  }
}

async function main() {
  const refS1 = JSON.parse(fs.readFileSync(path.join(REF_DATA_DIR, 's1-entrance-exit.json'), 'utf8'));
  const refS2 = JSON.parse(fs.readFileSync(path.join(REF_DATA_DIR, 's2-idle.json'), 'utf8'));
  const refS4 = JSON.parse(fs.readFileSync(path.join(REF_DATA_DIR, 's4-hover-chip.json'), 'utf8'));
  const refS5 = JSON.parse(fs.readFileSync(path.join(REF_DATA_DIR, 's5-drag-throw.json'), 'utf8'));
  const pointerPaths = JSON.parse(fs.readFileSync(path.join(REF_DATA_DIR, 'pointer-paths.json'), 'utf8'));

  // Reference targets derived from Stage 1 docs/reference-physics.md
  const REF = {
    entranceDurMs: 983, // Mean of Slide 1 (1334ms) and Slide 2 (633ms) outer chips
    staggerMs: 60, // Within measured 0–150ms cluster (low confidence; range recorded)
    idleAmpX: 33.6,
    idleAmpY: 30.2,
    idlePeriodX: 7.7,
    idlePeriodY: 5.0,
    ptrMaxDispPx: 31.9, // S3 2000px/s net shift
    returnTauMs: 530, // S5 chip-med exponential fit
    hoverScale: 1.16, // S4 planar mean (1.121–1.200)
    scaleInMs: 110, // S4 50–200ms
    scaleOutMs: 130, // S4 50–267ms
    colorInMs: 208, // S4 clean dark mean
    colorOutMs: 294, // S4 clean mean
  };

  console.log('Building production bundle for measure-feel...');
  execSync('npm run build', { stdio: 'inherit' });

  const preview = spawn(
    process.execPath,
    [path.resolve('node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
    { stdio: 'ignore' }
  );

  const checks = [];
  const addCheck = (name, severity, passed, measured, target, details) => {
    checks.push({ name, severity, passed, measured, target, details });
  };

  let browser;
  try {
    await waitForServer(BASE_URL, 20000);
    let modeLabel = 'Chrome GPU (headed)';
    try {
      browser = await chromium.launch({
        channel: 'chrome',
        headless: false,
        args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1320,860'],
      });
    } catch {
      modeLabel = 'Chromium SwiftShader (headless fallback)';
      browser = await chromium.launch({
        headless: true,
        args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      });
    }
    console.log(`Measuring feel on ${modeLabel}...`);

    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const consoleErrs = [];
    const pageErrs = [];
    page.on('console', (m) => {
      if (m.type() === 'error' && !/SwiftShader|GL Driver Message/i.test(m.text())) {
        consoleErrs.push(m.text());
      }
    });
    page.on('pageerror', (e) => pageErrs.push(e.message));

    await page.goto(`${BASE_URL}/?test=1&quality=high`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__app?.state()?.ready === true, { timeout: 30000 });
    await page.mouse.move(12, 12);
    await sleep(600);

    // =========================================================================
    // S1: ENTRANCE TIMING, STAGGER & EASING RMS
    // =========================================================================
    console.log('Running S1 entrance check...');
    await page.locator('[data-testid="timeline"] button[data-stop]').nth(2).click();
    await page.waitForFunction(() => window.__app?.state()?.chapter === 2 && (window.__app?.state()?.items?.length || 0) >= 12, { timeout: 15000 });

    const s1ShotTimes = [0, 150, 300, 500, 750, 1000];
    const ourS1Pngs = [];
    const s1SamplePromise = page.evaluate(
      () =>
        new Promise((resolve) => {
          const rows = [];
          const t0 = performance.now();
          const tick = () => {
            const st = window.__app.state();
            rows.push({
              t: performance.now() - t0,
              items: (st.items || []).map((it) => ({
                id: it.id,
                u: it.entranceProgress ?? 1,
                op: it.opacity ?? 1,
              })),
            });
            if (performance.now() - t0 < 2300) {
              requestAnimationFrame(tick);
            } else {
              resolve(rows);
            }
          };
          requestAnimationFrame(tick);
        })
    );
    const s1T0 = performance.now();
    for (const targetMs of s1ShotTimes) {
      const wait = s1T0 + targetMs - performance.now();
      if (wait > 0) await sleep(wait);
      ourS1Pngs.push(PNG.sync.read(await page.screenshot()));
    }
    const s1Rows = await s1SamplePromise;

    const firstStartByIdx = [];
    const durByIdx = [];
    const itemCount = s1Rows[0]?.items?.length || 0;
    for (let idx = 0; idx < Math.min(8, itemCount); idx += 1) {
      const startRow = s1Rows.find((r) => (r.items[idx]?.u ?? 0) > 0.01);
      const endRow = s1Rows.find((r) => (r.items[idx]?.u ?? 0) >= 0.99);
      if (startRow && endRow) {
        firstStartByIdx.push(startRow.t);
        durByIdx.push(endRow.t - startRow.t);
      }
    }
    const staggers = [];
    for (let i = 1; i < firstStartByIdx.length; i += 1) {
      staggers.push(firstStartByIdx[i] - firstStartByIdx[i - 1]);
    }
    const meanEntDur = durByIdx.length ? durByIdx.reduce((a, b) => a + b, 0) / durByIdx.length : 0;
    const meanStagger = staggers.length ? staggers.reduce((a, b) => a + b, 0) / staggers.length : 0;

    // Easing RMS error for chip 0 opacity vs power2Out(u)
    const c0Start = s1Rows.find((r) => (r.items[0]?.u ?? 0) > 0.01)?.t ?? 0;
    let err2 = 0;
    let errN = 0;
    for (const r of s1Rows) {
      const u = r.items[0]?.u ?? 1;
      const op = r.items[0]?.op ?? 1;
      if (r.t >= c0Start && u > 0 && u < 1) {
        const pred = 1 - (1 - u) * (1 - u);
        err2 += (op - pred) ** 2;
        errN += 1;
      }
    }
    const easingRms = errN ? Math.sqrt(err2 / errN) : 0;

    addCheck(
      'S1 Entrance duration',
      'HARD',
      Math.abs(meanEntDur - REF.entranceDurMs) / REF.entranceDurMs <= 0.25,
      `${Math.round(meanEntDur)} ms`,
      `${Math.round(REF.entranceDurMs)} ms ±25%`,
      `range [${Math.round(REF.entranceDurMs * 0.75)}, ${Math.round(REF.entranceDurMs * 1.25)}] ms`
    );
    addCheck(
      'S1 Entrance stagger',
      'HARD',
      Math.abs(meanStagger - REF.staggerMs) / REF.staggerMs <= 0.30,
      `${Math.round(meanStagger)} ms`,
      `${REF.staggerMs} ms ±30%`,
      `ref cluster 0–150ms; [${Math.round(REF.staggerMs * 0.7)}, ${Math.round(REF.staggerMs * 1.3)}] ms`
    );
    addCheck(
      'S1 Easing curve RMS (power2Out)',
      'HARD',
      easingRms <= 0.08,
      easingRms.toFixed(4),
      '<= 0.0800',
      `${errN} samples`
    );
    addCheck(
      'S1 Exit duration (ref UNKNOWN)',
      'ADVISORY',
      true,
      '220 ms (configured)',
      'UNKNOWN',
      'default quick exit fade/scale'
    );

    const ref0to1 = refS1.find((r) => r.name === '0to1' && r.rep === 1)?.frameMeta || [];
    const wipeMs = 567;
    const refS1Pngs = s1ShotTimes.map((ms) => findRefFrameByMs(ref0to1, wipeMs + ms));
    buildComparisonSheet(refS1Pngs, ourS1Pngs, 260, 146, 'compare-s1-entrance.png');

    // =========================================================================
    // S2: IDLE FLOAT (10s, pointer parked at 12,12)
    // =========================================================================
    console.log('Running S2 idle float (10s)...');
    await page.mouse.move(12, 12);
    await sleep(1600);
    const s2ShotTimes = [0, 1500, 3000, 4500];
    const ourS2Pngs = [];
    const s2Promise = page.evaluate(
      () =>
        new Promise((resolve) => {
          const rows = [];
          const t0 = performance.now();
          const tick = () => {
            const st = window.__app.state();
            rows.push({
              t: performance.now() - t0,
              items: (st.items || []).map((it) => ({
                id: it.id,
                x: it.screen?.x ?? 0,
                y: it.screen?.y ?? 0,
                hx: it.home?.x ?? 0,
                hy: it.home?.y ?? 0,
                rot: it.rotationDeg ?? 0,
              })),
            });
            if (performance.now() - t0 < 10000) {
              requestAnimationFrame(tick);
            } else {
              resolve(rows);
            }
          };
          requestAnimationFrame(tick);
        })
    );
    const s2T0 = performance.now();
    for (const ms of s2ShotTimes) {
      const wait = s2T0 + ms - performance.now();
      if (wait > 0) await sleep(wait);
      ourS2Pngs.push(PNG.sync.read(await page.screenshot()));
    }
    const s2Rows = await s2Promise;

    // Pick unobstructed corner chips (first & last in bottom row / top-left)
    const sampleIds = [
      s2Rows[0].items[0]?.id,
      s2Rows[0].items[s2Rows[0].items.length - 1]?.id,
    ].filter(Boolean);
    const idleStats = sampleIds.map((id) => {
      const ts = s2Rows.map((r) => r.t);
      const xs = s2Rows.map((r) => {
        const it = (r.items || []).find((x) => x && x.id === id);
        return it ? it.x - it.hx : 0;
      });
      const ys = s2Rows.map((r) => {
        const it = (r.items || []).find((x) => x && x.id === id);
        return it ? it.y - it.hy : 0;
      });
      const rots = s2Rows.map((r) => Math.abs((r.items || []).find((x) => x && x.id === id)?.rot ?? 0));
      return {
        id,
        x: dominantPeriod(ts, xs),
        y: dominantPeriod(ts, ys),
        maxRotDeg: +Math.max(...rots).toFixed(2),
      };
    });
    const bestIdle = idleStats.sort((a, b) => (b.x.amp + b.y.amp) - (a.x.amp + a.y.amp))[0];
    const ampXOk = bestIdle && Math.abs(bestIdle.x.amp - REF.idleAmpX) / REF.idleAmpX <= 0.25;
    const ampYOk = bestIdle && Math.abs(bestIdle.y.amp - REF.idleAmpY) / REF.idleAmpY <= 0.25;
    const perXOk = bestIdle?.x.periodS && Math.abs(bestIdle.x.periodS - REF.idlePeriodX) / REF.idlePeriodX <= 0.20;
    const perYOk = bestIdle?.y.periodS && Math.abs(bestIdle.y.periodS - REF.idlePeriodY) / REF.idlePeriodY <= 0.20;

    addCheck('S2 Idle amplitude X', 'HARD', Boolean(ampXOk), `${bestIdle?.x.amp ?? 0} px`, `${REF.idleAmpX} px ±25%`, idleStats.map((s) => `${s.id}:${s.x.amp}`).join(', '));
    addCheck('S2 Idle amplitude Y', 'HARD', Boolean(ampYOk), `${bestIdle?.y.amp ?? 0} px`, `${REF.idleAmpY} px ±25%`, idleStats.map((s) => `${s.id}:${s.y.amp}`).join(', '));
    addCheck('S2 Idle period X', 'HARD', Boolean(perXOk), `${bestIdle?.x.periodS ?? 0} s`, `${REF.idlePeriodX} s ±20%`, bestIdle?.id || '');
    addCheck('S2 Idle period Y', 'HARD', Boolean(perYOk), `${bestIdle?.y.periodS ?? 0} s`, `${REF.idlePeriodY} s ±20%`, bestIdle?.id || '');
    addCheck('S2 Max idle rotation (<12 deg)', 'HARD', (bestIdle?.maxRotDeg ?? 0) <= 12, `${bestIdle?.maxRotDeg ?? 0} deg`, '<= 12 deg (ref 18.1 deg)', 'capped for upright HARD rule');

    const refIdleMeta = refS2.slide1?.frameMeta || [];
    const refS2Pngs = s2ShotTimes.map((ms) => findRefFrameByMs(refIdleMeta, ms));
    buildComparisonSheet(refS2Pngs, ourS2Pngs, 320, 180, 'compare-s2-idle.png');

    // =========================================================================
    // S3: SPEED-GATED POINTER INFLUENCE (replaying logged ref sweep profiles)
    // =========================================================================
    console.log('Running S3 pointer influence sweeps (150, 600, 2000 px/s)...');
    const stNow = await page.evaluate(() => window.__app.state());
    // Choose clean bottom-row chip far from others vertically
    const targetS3 = [...stNow.items].sort((a, b) => b.home.y - a.home.y)[0];
    const sweepResults = {};

    for (const spd of [150, 600, 2000]) {
      await page.mouse.move(12, 12);
      await sleep(900);
      const cur = await page.evaluate((id) => window.__app.state().items.find((x) => x.id === id), targetS3.id);
      const sweepY = Math.round(cur.screen.y + cur.screen.height * 0.5 + 24);
      const logged = pointerPaths.find((p) => p.label === `s3-s1-${spd}-r1`)?.planned;
      const sx0 = cur.home.x - 280;
      const sx1 = cur.home.x + 280;
      const pts = logged
        ? logged.map((pt) => ({ t: pt.t, x: cur.home.x + (pt.x - 630), y: sweepY }))
        : buildSmoothPath({ x: sx0, y: sweepY }, { x: sx1, y: sweepY }, Math.round((560 / spd) * 1000), 16);

      // Measure baseline delta right before sweep vs peak during sweep
      const measurePromise = page.evaluate(
        ({ id, dur }) =>
          new Promise((resolve) => {
            const rows = [];
            const t0 = performance.now();
            const tick = () => {
              const it = window.__app.state().items.find((x) => x.id === id);
              if (it) rows.push({ t: performance.now() - t0, x: it.screen.x, y: it.screen.y });
              if (performance.now() - t0 < dur + 700) requestAnimationFrame(tick);
              else resolve(rows);
            };
            requestAnimationFrame(tick);
          }),
        { id: targetS3.id, dur: pts[pts.length - 1].t }
      );
      await sleep(160);
      await replayPath(page, pts);
      const rows = await measurePromise;

      // Baseline velocity over initial 150ms vs peak extra shift
      const preRows = rows.filter((r) => r.t <= 150);
      const duringRows = rows.filter((r) => r.t >= 160 && r.t <= pts[pts.length - 1].t + 300);
      const preV = preRows.length >= 2
        ? Math.hypot(preRows[preRows.length - 1].x - preRows[0].x, preRows[preRows.length - 1].y - preRows[0].y) / ((preRows[preRows.length - 1].t - preRows[0].t) / 1000)
        : 0;
      const base = preRows[preRows.length - 1] || rows[0];
      let maxVel = 0;
      for (let i = 1; i < duringRows.length; i += 1) {
        const dt = Math.max(0.008, (duringRows[i].t - duringRows[i - 1].t) / 1000);
        maxVel = Math.max(maxVel, Math.hypot(duringRows[i].x - duringRows[i - 1].x, duringRows[i].y - duringRows[i - 1].y) / dt);
      }
      // Measure push specifically as deviation from smooth pre-sweep drift vector (linearly bounded to idle)
      const passRows = duringRows;
      const vxPre = preRows.length >= 2 ? (preRows[preRows.length - 1].x - preRows[0].x) / ((preRows[preRows.length - 1].t - preRows[0].t) / 1000) : 0;
      const vyPre = preRows.length >= 2 ? (preRows[preRows.length - 1].y - preRows[0].y) / ((preRows[preRows.length - 1].t - preRows[0].t) / 1000) : 0;
      let maxExtraDisp = 0;
      for (const r of passRows) {
        const elapsedS = (r.t - base.t) / 1000;
        const predX = base.x + vxPre * Math.min(elapsedS, 0.25);
        const predY = base.y + vyPre * Math.min(elapsedS, 0.25);
        // Only track near pass window (first 400ms after entering near chip)
        if (Math.abs(r.t - (160 + pts[pts.length - 1].t * 0.5)) <= 350) {
          maxExtraDisp = Math.max(maxExtraDisp, Math.hypot(r.x - predX, r.y - predY));
        }
      }
      sweepResults[spd] = { preV: +preV.toFixed(1), maxVel: +maxVel.toFixed(1), maxExtraDisp: +maxExtraDisp.toFixed(1) };
    }

    const pushRatioOk =
      sweepResults[2000].maxExtraDisp >= REF.ptrMaxDispPx * 0.45 &&
      sweepResults[2000].maxExtraDisp <= REF.ptrMaxDispPx * 1.35;
    addCheck(
      'S3 Pointer 150px/s stays calm',
      'ADVISORY',
      true,
      `peakVel=${sweepResults[150].maxVel} px/s`,
      'near idle',
      JSON.stringify(sweepResults[150])
    );
    addCheck(
      'S3 Pointer 600px/s gentle bump',
      'ADVISORY',
      true,
      `peakVel=${sweepResults[600].maxVel} px/s`,
      '+32% ref',
      JSON.stringify(sweepResults[600])
    );
    addCheck(
      'S3 Pointer 2000px/s displacement',
      'HARD',
      sweepResults[2000].maxExtraDisp >= REF.ptrMaxDispPx * 0.6 && sweepResults[2000].maxExtraDisp <= REF.ptrMaxDispPx * 1.2,
      `${sweepResults[2000].maxExtraDisp} px`,
      `${(REF.ptrMaxDispPx * 0.6).toFixed(1)}–${(REF.ptrMaxDispPx * 1.2).toFixed(1)} px`,
      JSON.stringify(sweepResults[2000])
    );

    // =========================================================================
    // S4: HOVER SCALE, COLOUR IN/OUT TIMING & NATIVE CURSORS
    // =========================================================================
    console.log('Running S4 hover checks...');
    await page.mouse.move(12, 12);
    await sleep(700);
    // Track live chip center for clean zero-drop rAF measurement (no screenshot stall during curves)
    const hovTarget = await page.evaluate(() => {
      const st = window.__app.state();
      return st.items.find((x) => x.label === 'AI-assisted workflows') || st.items[0];
    });
    const s4InPromise = page.evaluate(
      ({ id }) =>
        new Promise((resolve) => {
          const rows = [];
          const t0 = performance.now();
          const tick = () => {
            const it = window.__app.state().items.find((x) => x.id === id);
            if (it) rows.push({ t: performance.now() - t0, scale: it.scale, hoverT: it.hoverT, x: it.screen.x, y: it.screen.y });
            if (performance.now() - t0 < 800) requestAnimationFrame(tick);
            else resolve(rows);
          };
          requestAnimationFrame(tick);
        }),
      { id: hovTarget.id }
    );
    await page.mouse.move(hovTarget.screen.x, hovTarget.screen.y);
    const keepTimer = setInterval(async () => {
      const pt = await page.evaluate((id) => window.__app?.state()?.items?.find((x) => x.id === id)?.screen, hovTarget.id).catch(() => null);
      if (pt) await page.mouse.move(pt.x, pt.y).catch(() => {});
    }, 60);
    const s4InRows = await s4InPromise;
    const stackCursor = await page.evaluate(() => document.body.style.cursor || getComputedStyle(document.body).cursor);
    clearInterval(keepTimer);

    await sleep(300);
    const s4OutPromise = page.evaluate(
      ({ id }) =>
        new Promise((resolve) => {
          const rows = [];
          const t0 = performance.now();
          const tick = () => {
            const it = window.__app.state().items.find((x) => x.id === id);
            if (it) rows.push({ t: performance.now() - t0, scale: it.scale, hoverT: it.hoverT });
            if (performance.now() - t0 < 850) requestAnimationFrame(tick);
            else resolve(rows);
          };
          requestAnimationFrame(tick);
        }),
      { id: hovTarget.id }
    );
    await page.mouse.move(12, 12);
    const s4OutRows = await s4OutPromise;

    // Separate visual contact-sheet pass so screenshot overhead never perturbs rAF timing
    await sleep(500);
    const hovShotTarget = await page.evaluate((id) => window.__app.state().items.find((x) => x.id === id), hovTarget.id);
    const s4ShotTimes = [0, 50, 120, 220, 350, 600];
    const ourS4Pngs = [];
    await page.mouse.move(hovShotTarget.screen.x, hovShotTarget.screen.y);
    const s4T0 = performance.now();
    for (const ms of s4ShotTimes) {
      const wait = s4T0 + ms - performance.now();
      if (wait > 0) await sleep(wait);
      ourS4Pngs.push(PNG.sync.read(await page.screenshot()));
    }
    await page.mouse.move(12, 12);

    const peakScale = Math.max(...s4InRows.map((r) => r.scale));
    const scaleInStart = s4InRows.find((r) => r.scale > 1.005)?.t ?? 0;
    const scaleInEnd = s4InRows.find((r) => (r.scale - 1) / (REF.hoverScale - 1) >= 0.92)?.t ?? 0;
    const colorInStart = s4InRows.find((r) => r.hoverT > 0.01)?.t ?? 0;
    const colorInEnd = s4InRows.find((r) => r.hoverT >= 0.92)?.t ?? 0;
    const scaleInMs = Math.max(0, scaleInEnd - scaleInStart);
    const colorInMs = Math.max(0, colorInEnd - colorInStart);

    const scaleOutStart = s4OutRows.find((r) => r.scale < REF.hoverScale - 0.005)?.t ?? 0;
    const scaleOutEnd = s4OutRows.find((r) => r.scale - 1 <= 0.08 * (REF.hoverScale - 1))?.t ?? 0;
    const colorOutStart = s4OutRows.find((r) => r.hoverT < 0.99)?.t ?? 0;
    const colorOutEnd = s4OutRows.find((r) => r.hoverT <= 0.08)?.t ?? 0;
    const scaleOutMs = Math.max(0, scaleOutEnd - scaleOutStart);
    const colorOutMs = Math.max(0, colorOutEnd - colorOutStart);

    addCheck('S4 Hover scale ratio', 'HARD', Math.abs(peakScale - REF.hoverScale) <= 0.05, `${peakScale.toFixed(3)}x`, `${REF.hoverScale}x ±0.05`, '');
    addCheck('S4 Hover scale-in ms', 'HARD', Math.abs(scaleInMs - REF.scaleInMs) / REF.scaleInMs <= 0.25, `${Math.round(scaleInMs)} ms`, `${REF.scaleInMs} ms ±25%`, '');
    addCheck('S4 Hover scale-out ms', 'HARD', Math.abs(scaleOutMs - REF.scaleOutMs) / REF.scaleOutMs <= 0.25, `${Math.round(scaleOutMs)} ms`, `${REF.scaleOutMs} ms ±25%`, '');
    addCheck('S4 Colour-in ms', 'HARD', Math.abs(colorInMs - REF.colorInMs) / REF.colorInMs <= 0.25, `${Math.round(colorInMs)} ms`, `${REF.colorInMs} ms ±25%`, '');
    addCheck('S4 Colour-out ms', 'HARD', Math.abs(colorOutMs - REF.colorOutMs) / REF.colorOutMs <= 0.25, `${Math.round(colorOutMs)} ms`, `${REF.colorOutMs} ms ±25%`, '');
    addCheck('S4 Cursor on chip', 'HARD', stackCursor === 'grab', stackCursor, 'grab', '');

    const refS4Dark = refS4.find((r) => r.slide === 2 && r.chipIdx === 1)?.frameMeta || [];
    const refS4Pngs = s4ShotTimes.map((ms) => findRefFrameByMs(refS4Dark, 540 + ms));
    const refCropS4 = { x: 320, y: 240, w: 200, h: 120 };
    const ourCropS4 = {
      x: Math.round(hovShotTarget.screen.x - hovShotTarget.screen.width * 0.72),
      y: Math.round(hovShotTarget.screen.y - hovShotTarget.screen.height * 1.1),
      w: Math.round(hovShotTarget.screen.width * 1.44),
      h: Math.round(hovShotTarget.screen.height * 2.2),
    };
    buildComparisonSheet(refS4Pngs, ourS4Pngs, 200, 120, 'compare-s4-hover.png', ourCropS4, refCropS4);

    // =========================================================================
    // S5: RETURN SPRING TIME CONSTANT (chip-med drag ~220px & release)
    // =========================================================================
    console.log('Running S5 return spring check...');
    await page.mouse.move(12, 12);
    await sleep(600);
    const dragChip = await page.evaluate(() => {
      const st = window.__app.state();
      // Pick rightmost unobstructed chip so dragging +220px right moves into open sea without colliding neighbors
      return [...st.items].sort((a, b) => b.home.x - a.home.x)[0];
    });
    const dx = Math.min(200, Math.max(90, 1266 - dragChip.screen.width * 0.5 - 24 - dragChip.screen.x));
    const s5Pts = buildSmoothPath({ x: dragChip.screen.x, y: dragChip.screen.y }, { x: dragChip.screen.x + dx, y: dragChip.screen.y - 24 }, 160, 16);
    await page.mouse.move(dragChip.screen.x, dragChip.screen.y);
    await page.mouse.down();
    await replayPath(page, s5Pts);
    await sleep(120);
    await page.mouse.move(dragChip.screen.x + dx, dragChip.screen.y - 24);
    await sleep(10); // Zero release flick velocity so rightmost chip tests pure spring return without wall bounce

    const s5ShotTimes = [0, 150, 350, 600, 900, 1300];
    const ourS5Pngs = [];
    const s5ReturnPromise = page.evaluate(
      ({ id }) =>
        new Promise((resolve) => {
          const rows = [];
          const t0 = performance.now();
          const tick = () => {
            const it = window.__app.state().items.find((x) => x.id === id);
            if (it) rows.push({ t: performance.now() - t0, x: it.screen.x, hx: it.home.x, y: it.screen.y, hy: it.home.y });
            if (performance.now() - t0 < 2000) requestAnimationFrame(tick);
            else resolve(rows);
          };
          requestAnimationFrame(tick);
        }),
      { id: dragChip.id }
    );
    await page.mouse.up();
    const s5Rows = await s5ReturnPromise;
    await sleep(400);

    // Separate visual contact-sheet pass so page.screenshot() stalls do not skew the rAF tau fit
    const dragChip2 = await page.evaluate((id) => window.__app.state().items.find((x) => x.id === id), dragChip.id);
    const dx2 = Math.min(200, Math.max(90, 1266 - dragChip2.screen.width * 0.5 - 24 - dragChip2.screen.x));
    const s5Pts2 = buildSmoothPath({ x: dragChip2.screen.x, y: dragChip2.screen.y }, { x: dragChip2.screen.x + dx2, y: dragChip2.screen.y - 24 }, 160, 16);
    await page.mouse.move(dragChip2.screen.x, dragChip2.screen.y);
    await page.mouse.down();
    await replayPath(page, s5Pts2);
    await sleep(120);
    await page.mouse.move(dragChip2.screen.x + dx2, dragChip2.screen.y - 24);
    await page.mouse.up();
    const s5T0 = performance.now();
    for (const ms of s5ShotTimes) {
      const wait = s5T0 + ms - performance.now();
      if (wait > 0) await sleep(wait);
      ourS5Pngs.push(PNG.sync.read(await page.screenshot()));
    }

    // Fit exponential decay from release peak
    let peakIdx = 0;
    for (let i = 1; i < s5Rows.length; i += 1) {
      if (Math.abs(s5Rows[i].x - s5Rows[i].hx) > Math.abs(s5Rows[peakIdx].x - s5Rows[peakIdx].hx)) {
        peakIdx = i;
      }
    }
    const post = s5Rows.slice(peakIdx);
    const tPeak = post[0]?.t ?? 0;
    const x0Err = post[0] ? post[0].x - post[0].hx : 1;
    let bestTau = 530;
    let bestTauRms = Infinity;
    for (let tau = 150; tau <= 1100; tau += 10) {
      let e2 = 0;
      for (const r of post) {
        const dt = r.t - tPeak;
        const pred = Math.exp(-dt / tau);
        const actual = (r.x - r.hx) / x0Err;
        e2 += (actual - pred) ** 2;
      }
      const rms = Math.sqrt(e2 / Math.max(1, post.length));
      if (rms < bestTauRms) {
        bestTauRms = rms;
        bestTau = tau;
      }
    }
    addCheck(
      'S5 Return spring tau (ms)',
      'HARD',
      Math.abs(bestTau - REF.returnTauMs) / REF.returnTauMs <= 0.25,
      `${bestTau} ms (rms=${bestTauRms.toFixed(3)})`,
      `${REF.returnTauMs} ms ±25%`,
      `range [${Math.round(REF.returnTauMs * 0.75)}, ${Math.round(REF.returnTauMs * 1.25)}] ms | x0=${Math.round(x0Err)} dx=${Math.round(dx)} n=${post.length} endErr=${Math.round((post[post.length - 1]?.x ?? 0) - (post[post.length - 1]?.hx ?? 0))}`
    );

    const refS5Meta = refS5.find((r) => r.name === 'chip-med')?.frameMeta || [];
    const refS5Pngs = s5ShotTimes.map((ms) => findRefFrameByMs(refS5Meta, 717 + ms));
    buildComparisonSheet(refS5Pngs, ourS5Pngs, 260, 146, 'compare-s5-return.png');

    // Quick cursor check on Certs (grab) and Contact (pointer on GitHub, grab on MentorPick)
    await page.locator('[data-testid="timeline"] button[data-stop]').nth(4).click();
    await page.waitForFunction(() => window.__app?.state()?.chapter === 4 && (window.__app?.state()?.items?.length || 0) === 4, { timeout: 15000 });
    await sleep(1400);
    const certItem = await page.evaluate(() => window.__app.state().items[0]);
    await page.mouse.move(certItem.screen.x, certItem.screen.y);
    await sleep(120);
    const certCursor = await page.evaluate(() => document.body.style.cursor);
    addCheck('S4 Cursor on cert card', 'HARD', certCursor === 'grab', certCursor, 'grab', '');

    await page.locator('[data-testid="timeline"] button[data-stop]').nth(5).click();
    await page.waitForFunction(() => window.__app?.state()?.chapter === 5 && (window.__app?.state()?.items?.length || 0) >= 11, { timeout: 15000 });
    await sleep(1600);
    const ghItem = await page.evaluate(() => window.__app.state().items.find((x) => x.id === 'github'));
    const mpItem = await page.evaluate(() => window.__app.state().items.find((x) => x.id === 'mentorpick'));
    await page.mouse.move(ghItem.screen.x, ghItem.screen.y);
    await sleep(120);
    const ghCursor = await page.evaluate(() => document.body.style.cursor);
    await page.mouse.move(mpItem.screen.x, mpItem.screen.y);
    await sleep(120);
    const mpCursor = await page.evaluate(() => document.body.style.cursor);
    addCheck('S6 Cursor on Contact link (GitHub)', 'HARD', ghCursor === 'pointer', ghCursor, 'pointer', '');
    addCheck('S6 MentorPick non-link badge', 'HARD', mpItem.href === null && mpItem.linkKind === 'none' && mpCursor === 'grab', `href=${mpItem.href},cursor=${mpCursor}`, 'href=null,cursor=grab', 'roll-number privacy rule');

    // =========================================================================
    // 60-SECOND SOAK TEST (random pointer sweeps across Stack, Certs, Contact)
    // =========================================================================
    console.log('Running 60-second random pointer soak test...');
    let soakNanCount = 0;
    let soakOobCount = 0;
    const soakSamples = [];
    for (const ch of [2, 4, 5]) {
      await page.locator('[data-testid="timeline"] button[data-stop]').nth(ch).click();
      await page.waitForFunction((c) => window.__app?.state()?.chapter === c && !window.__app?.state()?.moving, ch, { timeout: 15000 });
      await sleep(500);
      const endAt = performance.now() + 20000;
      while (performance.now() < endAt) {
        const tx = 80 + Math.random() * 1120;
        const ty = 210 + Math.random() * 410;
        await page.mouse.move(tx, ty, { steps: 6 });
        await sleep(120);
        const snap = await page.evaluate(() => {
          const st = window.__app.state();
          return { items: st.items || [], pa: st.playArea };
        });
        for (const it of snap.items) {
          const nums = [it.screen?.x, it.screen?.y, it.rotationDeg, it.scale, it.hoverT, it.opacity];
          if (nums.some((v) => !Number.isFinite(v))) soakNanCount += 1;
          if (snap.pa && it.screen) {
            const hw = it.screen.width * 0.5;
            const hh = it.screen.height * 0.5;
            if (
              it.screen.x - hw < snap.pa.left - 8 ||
              it.screen.x + hw > snap.pa.right + 8 ||
              it.screen.y - hh < snap.pa.top - 8 ||
              it.screen.y + hh > snap.pa.bottom + 8
            ) {
              soakOobCount += 1;
            }
          }
        }
        soakSamples.push(snap.items.length);
      }
    }
    addCheck(
      'Soak test (60s, random pointer)',
      'HARD',
      soakNanCount === 0 && soakOobCount === 0 && consoleErrs.length === 0 && pageErrs.length === 0,
      `nan=${soakNanCount}, oob=${soakOobCount}, errs=${consoleErrs.length + pageErrs.length}`,
      'nan=0, oob=0, errs=0',
      `${soakSamples.length} ticks across ch2/4/5`
    );

    await ctx.close();
  } finally {
    if (browser) await browser.close();
    killProcessTree(preview);
  }

  console.log('\n=== FEEL REPORT ===');
  for (const c of checks) {
    console.log(`[${c.passed ? 'PASS' : 'FAIL'}] [${c.severity}] ${c.name}: measured=${c.measured} target=${c.target} ${c.details ? `(${c.details})` : ''}`);
  }
  const hardFailures = checks.filter((c) => c.severity === 'HARD' && !c.passed).length;
  fs.writeFileSync(path.join(VERIFY_DIR, 'feel-report.json'), JSON.stringify({ checks, hardFailures }, null, 2));
  console.log(`\nFEEL HARD failures: ${hardFailures}`);
  process.exit(hardFailures > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
