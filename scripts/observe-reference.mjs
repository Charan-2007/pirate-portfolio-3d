import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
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
const OUT_DATA = path.resolve(typeof CLI['data-dir'] === 'string' ? CLI['data-dir'] : 'docs/reference-data');
const OUT_FRAMES = path.resolve(typeof CLI['frames-dir'] === 'string' ? CLI['frames-dir'] : 'docs/reference-frames');
const URL = typeof CLI.url === 'string' ? CLI.url : 'https://www.andreysol.in';
const VW = Number(CLI.width) || 1280;
const VH = Number(CLI.height) || 720;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT_DATA, { recursive: true });
fs.mkdirSync(OUT_FRAMES, { recursive: true });

function saveJson(name, data) {
  fs.writeFileSync(path.join(OUT_DATA, name), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function makeDir(sub) {
  const d = path.join(OUT_FRAMES, sub);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

// Fast connected-component chip detector in normalized middle-upper band (excludes header/timeline/side columns)
function detectChipsFromPngBuffer(buf, theme = 'light') {
  const png = PNG.sync.read(buf);
  const { width, height, data } = png;
  const x0 = Math.floor(width * 0.22);
  const x1 = Math.floor(width * 0.78);
  const y0 = Math.floor(height * 0.14);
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
      const isOrange = r > 185 && g > 55 && g < 150 && b < 85 && r - b > 110;
      if (theme === 'light') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        mask[gy * gw + gx] = lum < 62 || isOrange ? 1 : 0;
      } else {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        mask[gy * gw + gx] = lum > 205 || isOrange ? 1 : 0;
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
      let orangeCount = 0;
      while (stack.length) {
        const cur = stack.pop();
        const cy = Math.floor(cur / gw);
        const cx = cur - cy * gw;
        count += 1;
        sumX += cx;
        sumY += cy;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        const px = x0 + cx * step;
        const py = y0 + cy * step;
        const pi = (py * width + px) * 4;
        if (data[pi] > 185 && data[pi + 2] < 85 && data[pi] - data[pi + 2] > 110) orangeCount += 1;

        if (cx > 0 && mask[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; stack.push(cur - 1); }
        if (cx < gw - 1 && mask[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; stack.push(cur + 1); }
        if (cy > 0 && mask[cur - gw] && !visited[cur - gw]) { visited[cur - gw] = 1; stack.push(cur - gw); }
        if (cy < gh - 1 && mask[cur + gw] && !visited[cur + gw]) { visited[cur + gw] = 1; stack.push(cur + gw); }
      }
      const bw = (maxX - minX + 1) * step;
      const bh = (maxY - minY + 1) * step;
      const areaPx = count * step * step;
      const fill = areaPx / Math.max(1, bw * bh);
      // IC chips are solid compact rectangles ~42-155px wide, ~20-62px tall
      if (bw >= 34 && bw <= 175 && bh >= 18 && bh <= 72 && fill > 0.42 && bw / bh > 1.15 && bw / bh < 5.0) {
        comps.push({
          cx: Math.round(x0 + (sumX / count) * step),
          cy: Math.round(y0 + (sumY / count) * step),
          x: x0 + minX * step,
          y: y0 + minY * step,
          w: bw,
          h: bh,
          area: areaPx,
          fill: Number(fill.toFixed(2)),
          orangeRatio: Number((orangeCount / count).toFixed(2)),
        });
      }
    }
  }
  comps.sort((a, b) => a.cx - b.cx);
  return comps;
}

function buildSmoothPath(from, to, durationMs, stepMs = 16) {
  const steps = Math.max(2, Math.round(durationMs / stepMs));
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    // Smooth cubic ease in-out speed profile
    const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    pts.push({
      t: i * stepMs,
      x: Math.round((from.x + (to.x - from.x) * e) * 10) / 10,
      y: Math.round((from.y + (to.y - from.y) * e) * 10) / 10,
    });
  }
  return pts;
}

async function replayPath(page, pts, logArr = null, label = '') {
  const t0 = performance.now();
  const actual = [];
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    const targetAt = t0 + p.t;
    const wait = targetAt - performance.now();
    if (wait > 1) await sleep(wait);
    await page.mouse.move(p.x, p.y);
    actual.push({ t: Math.round(performance.now() - t0), x: p.x, y: p.y });
  }
  if (logArr) logArr.push({ label, planned: pts, actual });
  return actual;
}

async function recordScreencast(cdp, subDir, durationMs, opts = {}) {
  const dir = makeDir(subDir);
  const frames = [];
  let seq = 0;
  let active = true;
  const startWall = performance.now();

  const onFrame = async (evt) => {
    if (!active) {
      await cdp.send('Page.screencastFrameAck', { sessionId: evt.sessionId }).catch(() => {});
      return;
    }
    const localIdx = seq;
    seq += 1;
    const tMs = Math.round((performance.now() - startWall) * 10) / 10;
    const metaTs = evt.metadata?.timestamp ?? null;
    const buf = Buffer.from(evt.data, 'base64');
    const fname = `f-${String(localIdx).padStart(4, '0')}.png`;
    if (opts.saveFrames !== false) {
      fs.writeFileSync(path.join(dir, fname), buf);
    }
    frames.push({ idx: localIdx, file: `${subDir}/${fname}`, tMs, metaTs });
    await cdp.send('Page.screencastFrameAck', { sessionId: evt.sessionId }).catch(() => {});
  };

  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', {
    format: 'png',
    everyNthFrame: 1,
    maxWidth: VW,
    maxHeight: VH,
  });

  if (opts.during) {
    await opts.during({ startWall, getFrameCount: () => frames.length });
  } else {
    await sleep(durationMs);
  }

  active = false;
  await cdp.send('Page.stopScreencast').catch(() => {});
  cdp.off('Page.screencastFrame', onFrame);

  // Normalize timestamps from metadata.timestamp (seconds -> ms relative to first frame)
  const ts0 = frames.find((f) => f.metaTs != null)?.metaTs ?? null;
  for (const f of frames) {
    f.relMs = ts0 != null && f.metaTs != null ? Math.round((f.metaTs - ts0) * 10000) / 10 : f.tMs;
  }
  const spanMs = frames.length >= 2 ? frames[frames.length - 1].relMs - frames[0].relMs : durationMs;
  const fps = spanMs > 0 ? Math.round((frames.length / (spanMs / 1000)) * 10) / 10 : 0;
  return { subDir, frameCount: frames.length, spanMs: Math.round(spanMs), fps, frames };
}

async function clickStop(page, idx) {
  // Click bottom timeline stop button (0..8)
  const clicked = await page.evaluate((targetIdx) => {
    const btns = Array.from(document.querySelectorAll('nav button, footer button, button'));
    const labels = [
      /Intro/i,
      /12 Digital/i,
      /Beta Digital/i,
      /Citymobil/i,
      /Freelance/i,
      /Sumsub/i,
      /Symmetre/i,
      /fatstack/i,
      /Contact/i,
    ];
    const re = labels[targetIdx];
    const hit = btns.find((b) => re && re.test((b.innerText || b.getAttribute('aria-label') || '').trim()));
    if (hit) {
      hit.click();
      return (hit.innerText || '').trim().replace(/\s+/g, ' ');
    }
    const slider = document.querySelector('input[type="range"]');
    if (slider) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(slider, String(targetIdx));
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      slider.dispatchEvent(new Event('change', { bubbles: true }));
      return `slider:${targetIdx}`;
    }
    return null;
  }, idx);
  return clicked;
}

async function sampleRafDeltas(page, ms) {
  return page.evaluate((duration) => new Promise((resolve) => {
    const deltas = [];
    let last = performance.now();
    const start = last;
    const step = (now) => {
      deltas.push(Math.round((now - last) * 100) / 100);
      last = now;
      if (now - start < duration) {
        requestAnimationFrame(step);
      } else {
        resolve(deltas);
      }
    };
    requestAnimationFrame(step);
  }), ms);
}

function summarizeDeltas(deltas) {
  const s = [...deltas].sort((a, b) => a - b);
  const pick = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0;
  const bins = { '<10ms': 0, '10-15ms': 0, '15-18ms': 0, '18-22ms': 0, '22-33ms': 0, '33-50ms': 0, '>50ms': 0 };
  for (const d of deltas) {
    if (d < 10) bins['<10ms'] += 1;
    else if (d < 15) bins['10-15ms'] += 1;
    else if (d < 18) bins['15-18ms'] += 1;
    else if (d < 22) bins['18-22ms'] += 1;
    else if (d < 33) bins['22-33ms'] += 1;
    else if (d < 50) bins['33-50ms'] += 1;
    else bins['>50ms'] += 1;
  }
  return { count: s.length, p50: pick(0.5), p95: pick(0.95), p99: pick(0.99), max: s[s.length - 1] ?? 0, bins };
}

async function main() {
  if (typeof CLI.scenario === 'string') {
    const mod = await import(pathToFileURL(path.resolve(CLI.scenario)).href);
    const targetUrl = typeof CLI.url === 'string' ? CLI.url : (mod.defaultUrl || URL);
    await mod.run({
      chromium,
      PNG,
      url: targetUrl,
      args: CLI,
      outData: OUT_DATA,
      outFrames: OUT_FRAMES,
      VW,
      VH,
      sleep,
      saveJson,
      makeDir,
      buildSmoothPath,
      replayPath,
      recordScreencast,
      sampleRafDeltas,
      summarizeDeltas,
    });
    return;
  }
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: false,
    args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1320,860'],
  });
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);

  const pointerPaths = [];
  const loadedScriptLibs = new Set();
  page.on('response', (res) => {
    const u = res.url();
    const ct = res.headers()['content-type'] || '';
    if (ct.includes('javascript')) {
      for (const kw of ['three', 'gsap', 'lenis', 'framer', 'motion', 'rapier', 'matter', 'cannon', 'pixi', 'turbopack', 'next']) {
        if (u.toLowerCase().includes(kw)) loadedScriptLibs.add(kw);
      }
    }
  });

  console.log('Loading https://www.andreysol.in (single page load)...');
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 45000 });
  await sleep(2200);

  // Park cursor safely at corner
  await page.mouse.move(12, 12);
  await sleep(1000);

  // --- S0: STRUCTURE ---
  const s0 = await page.evaluate(() => {
    const canvases = Array.from(document.querySelectorAll('canvas')).map((c) => {
      const r = c.getBoundingClientRect();
      return {
        w: c.width,
        h: c.height,
        cssW: Math.round(r.width),
        cssH: Math.round(r.height),
        styleCursor: getComputedStyle(c).cursor,
      };
    });
    const navButtons = Array.from(document.querySelectorAll('button')).map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ')).filter(Boolean);
    const globals = {
      __THREE__: typeof window.__THREE__ !== 'undefined',
      __THREE_DEVTOOLS__: typeof window.__THREE_DEVTOOLS__ !== 'undefined',
      gsap: typeof window.gsap !== 'undefined',
      Lenis: typeof window.Lenis !== 'undefined',
      Matter: typeof window.Matter !== 'undefined',
      RAPIER: typeof window.RAPIER !== 'undefined',
      CANNON: typeof window.CANNON !== 'undefined',
      PIXI: typeof window.PIXI !== 'undefined',
      framerMotion: typeof window.Motion !== 'undefined',
      d3: typeof window.d3 !== 'undefined',
    };
    const techDomMatches = ['JavaScript', 'SCSS', 'HTML', 'jQuery', 'Vue', 'TypeScript', 'React', 'GSAP']
      .filter((kw) => document.body.innerText.includes(kw));
    const range = document.querySelector('input[type="range"]');
    return {
      dpr: window.devicePixelRatio,
      canvasCount: canvases.length,
      canvases,
      svgCount: document.querySelectorAll('svg').length,
      hasRangeSlider: Boolean(range),
      rangeMin: range?.min ?? null,
      rangeMax: range?.max ?? null,
      globals,
      buttonCount: navButtons.length,
      sampleButtons: navButtons.slice(0, 16),
      techDomMatchesOnIntro: techDomMatches,
    };
  });
  s0.scriptUrlKeywords = [...loadedScriptLibs];
  saveJson('s0-structure.json', s0);
  console.log('S0 done:', JSON.stringify({ canvases: s0.canvases, globals: s0.globals, kw: s0.scriptUrlKeywords }));

  // Check if a DOM chip label exists on Slide 1
  const slide0Shot = await page.screenshot({ path: path.join(OUT_FRAMES, 's0-intro.png') });
  void slide0Shot;

  // --- S7 IDLE (Slide 1) & S2 IDLE (10s) ---
  await clickStop(page, 1);
  await sleep(2200);
  const s1DomCheck = await page.evaluate(() => ({
    techInBodyText: ['JavaScript', 'SCSS', 'HTML', 'jQuery', 'Vue'].filter((kw) => document.body.innerText.includes(kw)),
    bodyCursor: getComputedStyle(document.body).cursor,
    canvasCursor: getComputedStyle(document.querySelector('canvas')).cursor,
  }));
  s0.slide1TechDomMatches = s1DomCheck.techInBodyText;
  s0.bodyCursor = s1DomCheck.bodyCursor;
  s0.canvasCursor = s1DomCheck.canvasCursor;
  saveJson('s0-structure.json', s0);

  console.log('S1 entrance/exit recording (3 slides x 3 repeats)...');
  const s1Records = [];
  // Pairs giving entrance to slide 1 (light), slide 2 (dark), slide 3 (light), 3 repeats each
  const pairs = [
    { from: 0, to: 1, theme: 'light', name: '0to1' },
    { from: 1, to: 2, theme: 'dark', name: '1to2' },
    { from: 2, to: 3, theme: 'light', name: '2to3' },
  ];
  for (let rep = 1; rep <= 3; rep += 1) {
    for (const pair of pairs) {
      await clickStop(page, pair.from);
      await sleep(1600);
      await page.mouse.move(12, 12);
      await sleep(400);

      let rafPromise = null;
      const rec = await recordScreencast(cdp, `s1-${pair.name}-r${rep}`, 2200, {
        during: async () => {
          if (rep === 1) {
            rafPromise = sampleRafDeltas(page, 1800);
          }
          await sleep(180);
          const clickedLabel = await clickStop(page, pair.to);
          console.log(`  S1 ${pair.name} r${rep}: clicked ${clickedLabel}`);
          await sleep(1900);
        },
      });
      if (rafPromise) {
        rec.rafSummary = summarizeDeltas(await rafPromise);
      }
      s1Records.push({ ...pair, rep, ...rec, frames: rec.frames });
      await sleep(1000);
    }
  }
  saveJson('s1-entrance-exit.json', s1Records.map(({ frames, ...rest }) => ({ ...rest, frameMeta: frames })));
  console.log('S1 fps samples:', s1Records.map((r) => `${r.name}-r${r.rep}:${r.fps}fps(${r.frameCount})`).join(', '));

  // --- S2: IDLE FLOAT (pointer parked at 12,12) ---
  console.log('S2 idle float (Slide 1 10s, Slide 2 7s, Slide 8 7s)...');
  await page.mouse.move(12, 12);
  await clickStop(page, 1);
  await sleep(2200);
  const s7IdleRaf = summarizeDeltas(await sampleRafDeltas(page, 3500));
  const s2Slide1 = await recordScreencast(cdp, 's2-slide1-idle', 10000);

  await clickStop(page, 2);
  await sleep(2200);
  const s2Slide2 = await recordScreencast(cdp, 's2-slide2-idle', 7000);

  await clickStop(page, 8);
  await sleep(2200);
  const s2Slide8 = await recordScreencast(cdp, 's2-slide8-idle', 7000);

  saveJson('s2-idle.json', {
    slide1: { frameCount: s2Slide1.frameCount, spanMs: s2Slide1.spanMs, fps: s2Slide1.fps, frameMeta: s2Slide1.frames },
    slide2: { frameCount: s2Slide2.frameCount, spanMs: s2Slide2.spanMs, fps: s2Slide2.fps, frameMeta: s2Slide2.frames },
    slide8: { frameCount: s2Slide8.frameCount, spanMs: s2Slide8.spanMs, fps: s2Slide8.fps, frameMeta: s2Slide8.frames },
  });
  saveJson('s7-frame-pacing.json', {
    idleSlide1: s7IdleRaf,
    transitions: s1Records.filter((r) => r.rafSummary).map((r) => ({ name: r.name, ...r.rafSummary })),
  });
  console.log('S2 fps:', s2Slide1.fps, s2Slide2.fps, s2Slide8.fps, 'S7 idle p50/p95:', s7IdleRaf.p50, s7IdleRaf.p95);

  // --- S3: POINTER INFLUENCE (Slide 1 light + Slide 2 dark, speeds ~150, 600, 2000 px/s, 3 repeats each on Slide 1 + 1 on Slide 2) ---
  console.log('S3 pointer influence sweeps...');
  await clickStop(page, 1);
  await sleep(2200);
  await page.mouse.move(12, 12);
  await sleep(1000);
  const s1BaseBuf = await page.screenshot({ path: path.join(OUT_FRAMES, 's3-slide1-base.png') });
  const s1Chips = detectChipsFromPngBuffer(s1BaseBuf, 'light');
  console.log('  Detected Slide 1 chips:', s1Chips.map((c) => `(${c.cx},${c.cy},${c.w}x${c.h})`).join(' '));

  // Find a horizontal sweep band that passes between/near chips without hovering directly over them
  const s3Y = s1Chips.length >= 2
    ? Math.max(150, Math.min(410, Math.round(s1Chips[0].cy - 52)))
    : 210;
  const s3Records = [];
  const sweepSpeeds = [
    { speed: 150, dur: Math.round((560 / 150) * 1000) },
    { speed: 600, dur: Math.round((560 / 600) * 1000) },
    { speed: 2000, dur: Math.round((560 / 2000) * 1000) },
  ];

  for (const sw of sweepSpeeds) {
    for (let rep = 1; rep <= 3; rep += 1) {
      await page.mouse.move(12, 12);
      await sleep(1000);
      const pts = buildSmoothPath({ x: 350, y: s3Y }, { x: 910, y: s3Y }, sw.dur, 16);
      const rec = await recordScreencast(cdp, `s3-s1-${sw.speed}-r${rep}`, sw.dur + 1800, {
        during: async () => {
          await sleep(250);
          await replayPath(page, pts, pointerPaths, `s3-s1-${sw.speed}-r${rep}`);
          await sleep(1400);
        },
      });
      s3Records.push({ slide: 1, theme: 'light', speedPxS: sw.speed, rep, sweepY: s3Y, fps: rec.fps, frameCount: rec.frameCount, frameMeta: rec.frames });
    }
  }
  saveJson('s3-pointer-influence.json', s3Records);

  // --- S4: HOVER ON CHIPS (5 chips across Slide 1 light & Slide 2 dark) ---
  console.log('S4 hover on chips (5 chips)...');
  const s4Records = [];
  const hoverTargets = [];
  for (const c of s1Chips.slice(0, 3)) {
    hoverTargets.push({ slide: 1, theme: 'light', chip: c });
  }
  for (let i = 0; i < hoverTargets.length; i += 1) {
    const ht = hoverTargets[i];
    await page.mouse.move(12, 12);
    await sleep(1100);
    // Re-detect chip right before hover since chips gently orbit
    const curBuf = await page.screenshot();
    const curChips = detectChipsFromPngBuffer(curBuf, 'light');
    const targetChip = curChips.reduce((best, c) => (
      !best || Math.hypot(c.cx - ht.chip.cx, c.cy - ht.chip.cy) < Math.hypot(best.cx - ht.chip.cx, best.cy - ht.chip.cy) ? c : best
    ), null) || ht.chip;

    const enterPts = buildSmoothPath({ x: targetChip.cx - 120, y: targetChip.cy - 60 }, { x: targetChip.cx, y: targetChip.cy }, 220, 16);
    const leavePts = buildSmoothPath({ x: targetChip.cx, y: targetChip.cy }, { x: targetChip.cx + 150, y: targetChip.cy - 90 }, 220, 16);
    let hoverCursor = 'unknown';

    const rec = await recordScreencast(cdp, `s4-s1-c${i + 1}`, 3400, {
      during: async () => {
        await sleep(250);
        await replayPath(page, enterPts, pointerPaths, `s4-s1-c${i + 1}-enter`);
        await sleep(150);
        hoverCursor = await page.evaluate(() => getComputedStyle(document.querySelector('canvas')).cursor);
        await sleep(1350);
        await replayPath(page, leavePts, pointerPaths, `s4-s1-c${i + 1}-leave`);
        await sleep(900);
      },
    });
    s4Records.push({ slide: 1, theme: 'light', chipIdx: i + 1, target: targetChip, hoverCursor, fps: rec.fps, frameCount: rec.frameCount, frameMeta: rec.frames });
    console.log(`  S4 s1 chip${i + 1}: target=(${targetChip.cx},${targetChip.cy}) cursor=${hoverCursor} fps=${rec.fps}`);
  }

  // Switch to Slide 2 (dark) and hover 2 chips
  await clickStop(page, 2);
  await sleep(2200);
  await page.mouse.move(12, 12);
  await sleep(1000);
  const s2BaseBuf = await page.screenshot({ path: path.join(OUT_FRAMES, 's4-slide2-base.png') });
  const s2Chips = detectChipsFromPngBuffer(s2BaseBuf, 'dark');
  console.log('  Detected Slide 2 chips:', s2Chips.map((c) => `(${c.cx},${c.cy},${c.w}x${c.h})`).join(' '));

  for (let i = 0; i < Math.min(2, s2Chips.length); i += 1) {
    const baseChip = s2Chips[i === 0 ? 0 : Math.max(1, s2Chips.length - 1)];
    await page.mouse.move(12, 12);
    await sleep(1100);
    const curBuf = await page.screenshot();
    const curChips = detectChipsFromPngBuffer(curBuf, 'dark');
    const targetChip = curChips.reduce((best, c) => (
      !best || Math.hypot(c.cx - baseChip.cx, c.cy - baseChip.cy) < Math.hypot(best.cx - baseChip.cx, best.cy - baseChip.cy) ? c : best
    ), null) || baseChip;

    const enterPts = buildSmoothPath({ x: targetChip.cx - 120, y: targetChip.cy - 60 }, { x: targetChip.cx, y: targetChip.cy }, 220, 16);
    const leavePts = buildSmoothPath({ x: targetChip.cx, y: targetChip.cy }, { x: targetChip.cx + 150, y: targetChip.cy - 90 }, 220, 16);
    let hoverCursor = 'unknown';

    const rec = await recordScreencast(cdp, `s4-s2-c${i + 1}`, 3400, {
      during: async () => {
        await sleep(250);
        await replayPath(page, enterPts, pointerPaths, `s4-s2-c${i + 1}-enter`);
        await sleep(150);
        hoverCursor = await page.evaluate(() => getComputedStyle(document.querySelector('canvas')).cursor);
        await sleep(1350);
        await replayPath(page, leavePts, pointerPaths, `s4-s2-c${i + 1}-leave`);
        await sleep(900);
      },
    });
    s4Records.push({ slide: 2, theme: 'dark', chipIdx: i + 1, target: targetChip, hoverCursor, fps: rec.fps, frameCount: rec.frameCount, frameMeta: rec.frames });
    console.log(`  S4 s2 chip${i + 1}: target=(${targetChip.cx},${targetChip.cy}) cursor=${hoverCursor} fps=${rec.fps}`);
  }

  // Empty space hover check
  await page.mouse.move(1050, 120);
  await sleep(600);
  const emptySpaceCursor = await page.evaluate(() => getComputedStyle(document.querySelector('canvas')).cursor);
  s4Records.push({ emptySpace: true, cursor: emptySpaceCursor });
  saveJson('s4-hover-chip.json', s4Records);

  // --- S5: PRESS, DRAG & THROW (3 speeds on a chip + 3D pedestal text) ---
  console.log('S5 drag/throw checks...');
  await clickStop(page, 1);
  await sleep(2000);
  const s5Records = [];
  const dragTests = [
    { name: 'chip-slow', target: 'chip', dur: 300, dx: 200, dy: -40 },
    { name: 'chip-med', target: 'chip', dur: 120, dx: 220, dy: -50 },
    { name: 'chip-fast', target: 'chip', dur: 48, dx: 240, dy: -40 },
    { name: 'letters-med', target: 'letters', dur: 140, dx: 220, dy: -20 },
  ];
  for (const dt of dragTests) {
    await page.mouse.move(12, 12);
    await sleep(1000);
    const curBuf = await page.screenshot();
    const curChips = detectChipsFromPngBuffer(curBuf, 'light');
    const c = dt.target === 'chip' && curChips.length
      ? curChips[0]
      : { cx: 640, cy: 520, w: 200, h: 60 };
    const pts = buildSmoothPath({ x: c.cx, y: c.cy }, { x: Math.min(1150, c.cx + dt.dx), y: Math.max(110, c.cy + dt.dy) }, dt.dur, 16);

    const rec = await recordScreencast(cdp, `s5-${dt.name}`, 2000, {
      during: async () => {
        await sleep(200);
        await page.mouse.move(c.cx, c.cy);
        await sleep(60);
        await page.mouse.down();
        await replayPath(page, pts, pointerPaths, `s5-${dt.name}`);
        await page.mouse.up();
        await sleep(1400);
      },
    });
    s5Records.push({ ...dt, start: c, fps: rec.fps, frameCount: rec.frameCount, frameMeta: rec.frames });
    console.log(`  S5 ${dt.name}: start=(${c.cx},${c.cy}) fps=${rec.fps}`);
  }
  saveJson('s5-drag-throw.json', s5Records);

  // --- S6: SOCIAL-HANDLES SLIDE (Slide 8: entrance, hover, click check) ---
  console.log('S6 social-handles slide (7->8 entrance, hover, click check)...');
  await clickStop(page, 7);
  await sleep(1800);
  const s6Enter = await recordScreencast(cdp, 's6-7to8', 2200, {
    during: async () => {
      await sleep(180);
      await clickStop(page, 8);
      await sleep(1900);
    },
  });
  await sleep(1000);
  const s8Buf = await page.screenshot({ path: path.join(OUT_FRAMES, 's6-slide8-base.png') });
  const s8Chips = detectChipsFromPngBuffer(s8Buf, 'dark');
  console.log('  Detected Slide 8 social objects:', s8Chips.map((c) => `(${c.cx},${c.cy},${c.w}x${c.h})`).join(' '));

  let s6Hover = null;
  let popupUrl = null;
  if (s8Chips.length) {
    const t = s8Chips[0];
    const enterPts = buildSmoothPath({ x: t.cx - 110, y: t.cy - 60 }, { x: t.cx, y: t.cy }, 220, 16);
    const leavePts = buildSmoothPath({ x: t.cx, y: t.cy }, { x: t.cx + 120, y: t.cy - 70 }, 220, 16);
    s6Hover = await recordScreencast(cdp, 's6-hover-c1', 3000, {
      during: async () => {
        await sleep(200);
        await replayPath(page, enterPts, pointerPaths, 's6-hover-c1-enter');
        await sleep(1200);
        // Check click target without leaving page
        const onPop = (p) => {
          popupUrl = p.url();
          p.close().catch(() => {});
        };
        page.once('popup', onPop);
        await page.mouse.down();
        await sleep(40);
        await page.mouse.up();
        await sleep(400);
        page.off('popup', onPop);
        await replayPath(page, leavePts, pointerPaths, 's6-hover-c1-leave');
        await sleep(700);
      },
    });
  }
  saveJson('s6-social-slide.json', {
    entrance7to8: { fps: s6Enter.fps, frameCount: s6Enter.frameCount, frameMeta: s6Enter.frames },
    detectedObjects: s8Chips,
    hover: s6Hover ? { fps: s6Hover.fps, frameCount: s6Hover.frameCount, frameMeta: s6Hover.frames } : null,
    popupUrlOnClick: popupUrl,
  });

  saveJson('pointer-paths.json', pointerPaths);
  console.log('Done! Closing browser.');
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
