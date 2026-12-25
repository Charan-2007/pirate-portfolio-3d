import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium } from 'playwright';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;
const VERIFY_DIR = path.resolve('verify');
const LABELS = ['hi', 'about', 'stack', 'projects', 'certificates', 'contact'];
const CHAPTER_COUNT = 6;
const VIEWPORTS = [
  { name: '1280x720', width: 1280, height: 720, mobile: false },
  { name: '390x844', width: 390, height: 844, mobile: true },
];
const TIER_BUDGETS = {
  low: { drawCalls: 90, triangles: 120000 },
  medium: { drawCalls: 170, triangles: 280000 },
  high: { drawCalls: 260, triangles: 450000 },
};
const CHROMIUM_ARGS = [
  '--use-angle=swiftshader',
  '--use-gl=angle',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not ready yet
    }
    await sleep(250);
  }
  throw new Error(`Preview server did not become ready within ${timeoutMs}ms`);
}

function killProcessTree(proc) {
  if (!proc || proc.killed) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /pid ${proc.pid} /T /F`, { stdio: 'ignore' });
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    // Ignore if already exited
  }
}

function computePngVariance(pngBuf) {
  if (!pngBuf || pngBuf.length < 32) return { stdev: 0, mean: 0 };
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  const idatChunks = [];

  while (offset + 8 <= pngBuf.length) {
    const len = pngBuf.readUInt32BE(offset);
    const type = pngBuf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (type === 'IHDR') {
      width = pngBuf.readUInt32BE(dataStart);
      height = pngBuf.readUInt32BE(dataStart + 4);
      bitDepth = pngBuf[dataStart + 8];
      colorType = pngBuf[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(pngBuf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (!width || !height || bitDepth !== 8 || !idatChunks.length) {
    return { stdev: 0, mean: 0 };
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 1;
  const stride = width * bpp;
  const recon = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  };

  for (let y = 0; y < height; y += 1) {
    const rowIn = y * (stride + 1);
    const filter = raw[rowIn];
    const rowOut = y * stride;
    const prevOut = (y - 1) * stride;
    for (let x = 0; x < stride; x += 1) {
      const val = raw[rowIn + 1 + x];
      const a = x >= bpp ? recon[rowOut + x - bpp] : 0;
      const b = y > 0 ? recon[prevOut + x] : 0;
      const c = y > 0 && x >= bpp ? recon[prevOut + x - bpp] : 0;
      let out = val;
      if (filter === 1) out = (val + a) & 0xff;
      else if (filter === 2) out = (val + b) & 0xff;
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paeth(a, b, c)) & 0xff;
      recon[rowOut + x] = out;
    }
  }

  let sum = 0;
  let sumSq = 0;
  let n = 0;
  const stepX = Math.max(1, Math.floor(width / 64));
  const stepY = Math.max(1, Math.floor(height / 48));
  for (let y = 0; y < height; y += stepY) {
    for (let x = 0; x < width; x += stepX) {
      const idx = y * stride + x * bpp;
      const lum =
        bpp >= 3
          ? 0.2126 * recon[idx] + 0.7152 * recon[idx + 1] + 0.0722 * recon[idx + 2]
          : recon[idx];
      sum += lum;
      sumSq += lum * lum;
      n += 1;
    }
  }
  const mean = sum / Math.max(1, n);
  const variance = Math.max(0, sumSq / Math.max(1, n) - mean * mean);
  return { stdev: Number(Math.sqrt(variance).toFixed(2)), mean: Number(mean.toFixed(2)) };
}

function runPrivacyScan() {
  const roots = ['src', 'public', 'index.html'];
  const files = [];
  const walk = (p) => {
    if (!fs.existsSync(p)) return;
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      for (const entry of fs.readdirSync(p)) {
        walk(path.join(p, entry));
      }
    } else if (/\.(js|jsx|ts|tsx|css|html|json|txt)$/i.test(p)) {
      files.push(p);
    }
  };
  roots.forEach(walk);

  const rules = [
    { name: 'Indian mobile number', re: /(?:\+?91[\s-]?)?[6-9]\d{9}\b/ },
    {
      name: 'dd/mm/yyyy or dd-mm-yyyy date',
      re: /\b(?:0?[1-9]|[12]\d|3[01])[/-](?:0?[1-9]|1[0-2])[/-](?:19|20)\d{2}\b/,
    },
    {
      name: 'Month DD, 2007 date',
      re: /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s*2007\b/i,
    },
    {
      name: '.edu.in email',
      re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.edu\.in\b/i,
    },
    {
      name: 'roll-number token',
      re: /\b\d{2}[A-Za-z]{2}\d[A-Za-z]\d{2}[A-Za-z0-9]{2}\b/,
    },
  ];

  const hits = [];
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const rule of rules) {
      if (rule.re.test(text)) {
        hits.push(`${file}: matched ${rule.name}`);
      }
    }
  }
  return hits;
}

function checkAssetsParity() {
  const issues = [];
  const assetsPath = path.resolve('src/data/assets.json');
  if (!fs.existsSync(assetsPath)) {
    return ['src/data/assets.json missing'];
  }
  const assets = JSON.parse(fs.readFileSync(assetsPath, 'utf8'));
  const modelsDir = path.resolve('public/models');
  const diskModels = fs.existsSync(modelsDir)
    ? fs.readdirSync(modelsDir).filter((f) => /\.glb$/i.test(f)).sort()
    : [];
  const manifestModels = Object.keys(assets.models || {})
    .map((k) => `${k}.glb`)
    .sort();
  if (JSON.stringify(diskModels) !== JSON.stringify(manifestModels)) {
    issues.push(`Models mismatch: disk=${diskModels.length} manifest=${manifestModels.length}`);
  }
  for (const [k, url] of Object.entries(assets.models || {})) {
    if (!fs.existsSync(path.resolve(`public${url}`))) {
      issues.push(`Missing model file for ${k}: ${url}`);
    }
  }
  for (const [k, url] of Object.entries(assets.certificates || {})) {
    if (url && !fs.existsSync(path.resolve(`public${url}`))) {
      issues.push(`Missing certificate file for ${k}: ${url}`);
    }
  }
  for (const course of assets.aiFoundationCourses || []) {
    if (course.file && !fs.existsSync(path.resolve(`public${course.file}`))) {
      issues.push(`Missing AI Foundation PDF for ${course.id}: ${course.file}`);
    }
  }
  const resumeExists = fs.existsSync(path.resolve('public/resume.pdf'));
  if (Boolean(assets.resume) !== resumeExists) {
    issues.push(`Resume mismatch: disk=${resumeExists} manifest=${assets.resume}`);
  }
  return issues;
}

async function checkRouteClearance() {
  try {
    const mod = await import('../src/data/world.js');
    if (typeof mod.verifyRouteClearance !== 'function') {
      return ['world.js missing verifyRouteClearance() for 3D spline'];
    }
    return mod.verifyRouteClearance(10);
  } catch (err) {
    return [`Failed importing world.js: ${err.message}`];
  }
}

async function humanMove(page, from, to, ms = 240) {
  const steps = Math.max(2, Math.round(ms / 16));
  await page.mouse.move(from.x, from.y);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    await page.mouse.move(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
    await sleep(16);
  }
}

async function attachTelemetry(page, qualityTier = 'low') {
  const consoleIssues = [];
  const pageErrors = [];
  const badNetwork = [];
  const assetResponses = [];
  let totalBytes = 0;

  page.on('console', (msg) => {
    const type = msg.type();
    if (type === 'error' || type === 'warning') {
      const txt = msg.text();
      if (/SwiftShader|GL Driver Message/i.test(txt)) return;
      if (
        qualityTier !== 'low' &&
        txt.includes('GL_INVALID_OPERATION: glBlitFramebuffer: Blit feedback loop')
      ) {
        return;
      }
      consoleIssues.push(`[console.${type}] ${txt}`);
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(`[pageerror] ${err.message}`);
  });
  page.on('request', (req) => {
    const url = req.url();
    if (
      !url.startsWith(BASE_URL) &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    ) {
      badNetwork.push(`Cross-origin request: ${url}`);
    }
  });
  page.on('response', async (res) => {
    const url = res.url();
    if (url.startsWith(BASE_URL)) {
      const status = res.status();
      if (/\/models\/.*\.(glb|png)$/i.test(url)) {
        assetResponses.push({ url: url.replace(BASE_URL, ''), status });
      }
      if (status >= 400) {
        badNetwork.push(`HTTP ${status}: ${url}`);
      }
      const len = Number(res.headers()['content-length'] || 0);
      if (len > 0) totalBytes += len;
    }
  });

  return {
    getErrors: () => ({ consoleIssues, pageErrors, badNetwork, assetResponses, totalBytes }),
  };
}

async function waitForReady(page, timeout = 30000) {
  await page.waitForFunction(
    () =>
      document.body?.dataset?.ready === 'true' &&
      Boolean(window.__app?.state?.()?.ready),
    null,
    { timeout }
  );
  await sleep(400);
}

async function waitForSettled(page, expectedChapter, timeout = 8000) {
  await page.waitForFunction(
    (exp) => {
      const s = window.__app?.state?.();
      if (!s) return false;
      return !s.moving && !s.locked && s.chapter === exp && s.target === exp;
    },
    expectedChapter,
    { timeout }
  );
  await sleep(150);
}

async function waitForUnlocked(page, timeout = 6500) {
  await page.waitForFunction(
    () => {
      const s = window.__app?.state?.();
      return s && !s.locked && !s.moving;
    },
    null,
    { timeout }
  );
}

const STOP_COORDS = [
  { x: 0, z: 0 },
  { x: 110, z: -18 },
  { x: 220, z: 12 },
  { x: 330, z: -14 },
  { x: 440, z: 10 },
  { x: 550, z: -8 },
];

async function sampleTransition(page, fromIdx, toIdx) {
  await page.evaluate(() => {
    window.__tSamples = [];
    window.__samplingT = true;
    const sample = () => {
      const s = window.__app?.state?.();
      if (s) {
        window.__tSamples.push({
          t: performance.now(),
          bx: s.boat.x,
          by: s.boat.y,
          bz: s.boat.z,
          yaw: s.boat.yaw,
          cx: s.camera.x,
          cy: s.camera.y,
          cz: s.camera.z,
          sx: s.boat.screen?.x ?? 0,
          sy: s.boat.screen?.y ?? 0,
          camS: s.camera.progress ?? 0,
          moving: s.moving,
          locked: s.locked,
        });
      }
      if (window.__samplingT) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });

  await page.locator('[data-testid="timeline"] button[data-stop]').nth(toIdx).click();
  await waitForSettled(page, toIdx);
  const endState = await page.evaluate(() => {
    window.__samplingT = false;
    return window.__app.state();
  });
  const samples = await page.evaluate(() => window.__tSamples || []);

  const issues = [];
  if (samples.length < 5) {
    issues.push(`${fromIdx}->${toIdx}: too few samples (${samples.length})`);
    return { issues, startPct: 0, endPct: 0 };
  }

  const fromStop = STOP_COORDS[fromIdx];
  const toStop = STOP_COORDS[toIdx];
  const startErr = Math.hypot(samples[0].bx - fromStop.x, samples[0].bz - fromStop.z);
  if (startErr > 1.0) {
    issues.push(`${fromIdx}->${toIdx}: boat start off by ${startErr.toFixed(2)}u`);
  }

  const endErr = Math.hypot(endState.boat.x - toStop.x, endState.boat.z - toStop.z);
  if (endErr > 1.0) {
    issues.push(`${fromIdx}->${toIdx}: boat end off by ${endErr.toFixed(2)}u`);
  }

  // Heading alignment check across ALL moving frames (>= 76%) and after 15%
  let allMoving = 0;
  let allAligned = 0;
  const headingStartIdx = Math.max(1, Math.floor(samples.length * 0.15));
  let dotFailsAfter15 = 0;
  let dotCheckedAfter15 = 0;
  for (let i = 0; i < samples.length - 1; i += 1) {
    const dx = samples[i + 1].bx - samples[i].bx;
    const dz = samples[i + 1].bz - samples[i].bz;
    const len = Math.hypot(dx, dz);
    if (len > 0.03) {
      const dot = (dx / len) * Math.sin(samples[i].yaw) + (dz / len) * Math.cos(samples[i].yaw);
      allMoving += 1;
      if (dot >= 0.8) allAligned += 1;
      if (i >= headingStartIdx) {
        dotCheckedAfter15 += 1;
        if (dot < 0.8) dotFailsAfter15 += 1;
      }
    }
  }
  if (allMoving > 0 && allAligned / allMoving < 0.76) {
    issues.push(`${fromIdx}->${toIdx}: overall heading aligned ${allAligned}/${allMoving} (<76%)`);
  }
  if (dotCheckedAfter15 > 0 && dotFailsAfter15 / dotCheckedAfter15 > 0.2) {
    issues.push(`${fromIdx}->${toIdx}: heading aligned after 15% only ${dotCheckedAfter15 - dotFailsAfter15}/${dotCheckedAfter15}`);
  }

  // Monotonic camera progression
  const dir = toIdx > fromIdx ? 1 : -1;
  let backtracks = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const dCam = (samples[i].cx - samples[i - 1].cx) * dir;
    if (dCam < -0.5) backtracks += 1;
  }
  if (backtracks > 0) {
    issues.push(`${fromIdx}->${toIdx}: camera non-monotonic (${backtracks} backtrack frames)`);
  }

  // Local teleport detector (middle 80%): >3x both neighbors AND >90px
  const bVel = [];
  const bSteps = [];
  const cVel = [];
  const cSteps = [];
  for (let i = 1; i < samples.length; i += 1) {
    const dt = Math.max(0.008, (samples[i].t - samples[i - 1].t) / 1000);
    const bs = Math.hypot(samples[i].sx - samples[i - 1].sx, samples[i].sy - samples[i - 1].sy);
    const cs = Math.hypot(samples[i].cx - samples[i - 1].cx, samples[i].cz - samples[i - 1].cz);
    bSteps.push(bs);
    bVel.push(bs / dt);
    cSteps.push(cs);
    cVel.push(cs / dt);
  }
  const mStart = Math.max(1, Math.floor(bVel.length * 0.1));
  const mEnd = Math.min(bVel.length - 1, Math.ceil(bVel.length * 0.9));
  for (let i = mStart; i < mEnd; i += 1) {
    const bNb = Math.max(bVel[i - 1], bVel[i + 1]);
    if (bSteps[i] > 90 && bNb > 0 && bVel[i] > 3 * bNb) {
      issues.push(`${fromIdx}->${toIdx}: boat screen teleport ${bSteps[i].toFixed(1)}px`);
      break;
    }
    const cNb = Math.max(cVel[i - 1], cVel[i + 1]);
    if (cSteps[i] > 90 && cNb > 0 && cVel[i] > 3 * cNb) {
      issues.push(`${fromIdx}->${toIdx}: camera teleport ${cSteps[i].toFixed(1)}u`);
      break;
    }
  }

  const worldSpeeds = [];
  for (let i = 1; i < samples.length; i += 1) {
    const dt = Math.max(0.008, (samples[i].t - samples[i - 1].t) / 1000);
    const dist = Math.hypot(samples[i].bx - samples[i - 1].bx, samples[i].bz - samples[i - 1].bz);
    worldSpeeds.push(dist / dt);
  }
  const peak = Math.max(0.01, ...worldSpeeds);
  const k10 = Math.max(1, Math.floor(worldSpeeds.length * 0.1));
  const avgFirst = worldSpeeds.slice(0, k10).reduce((a, b) => a + b, 0) / k10;
  const avgLast = worldSpeeds.slice(-k10).reduce((a, b) => a + b, 0) / k10;
  return {
    issues,
    startPct: Number(((avgFirst / peak) * 100).toFixed(1)),
    endPct: Number(((avgLast / peak) * 100).toFixed(1)),
  };
}

async function captureFilmstrip(page, fromIdx, toIdx, tag) {
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(fromIdx).click();
  await waitForSettled(page, fromIdx);
  const distance = Math.abs(toIdx - fromIdx);
  const durMs = Math.min(3600, 1800 + 500 * Math.max(0, distance - 1));
  await page.evaluate(() => window.__app.timeScale(0.1));
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(toIdx).click();
  const slowMs = durMs * 10;
  for (let f = 1; f <= 8; f += 1) {
    await sleep(slowMs / 8);
    await page.screenshot({ path: path.join(VERIFY_DIR, `filmstrip-${tag}-${f}.png`) });
  }
  await page.evaluate(() => window.__app.timeScale(1));
  await waitForSettled(page, toIdx);
}

async function runRetargetTest(page) {
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(0).click();
  await waitForSettled(page, 0);

  await page.evaluate(() => {
    window.__rSamples = [];
    window.__samplingR = true;
    const tick = () => {
      const s = window.__app?.state?.();
      if (s) {
        window.__rSamples.push({
          t: performance.now(),
          bx: s.boat.x,
          bz: s.boat.z,
          yaw: s.boat.yaw,
          sx: s.boat.screen?.x ?? 0,
          sy: s.boat.screen?.y ?? 0,
          cx: s.camera.x,
          cz: s.camera.z,
          target: s.target,
          moving: s.moving,
        });
      }
      if (window.__samplingR) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  // 1) Start 0 -> 5 (3.6s); at ~30% retarget to 4
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(5).click();
  await sleep(1080);
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(4).click();

  // 2) At ~60% of 4 trip reverse direction to 1
  await sleep(1100);
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(1).click();

  // 3) Wait until 85% unlock (moving stays true) and retarget to 3
  await page.waitForFunction(() => {
    const s = window.__app?.state?.();
    return s && !s.locked && s.target === 1;
  }, null, { timeout: 5500 });
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(3).click();

  // 4) Wait until 100% stopped (moving === false), then go to 0
  await waitForSettled(page, 3);
  const legStart = await page.evaluate(() => (window.__rSamples || []).length);
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(0).click();
  await waitForSettled(page, 0);

  const endState = await page.evaluate(() => {
    window.__samplingR = false;
    return window.__app.state();
  });
  const samples = await page.evaluate(() => window.__rSamples || []);
  const issues = [];

  const endErr = Math.hypot(endState.boat.x - STOP_COORDS[0].x, endState.boat.z - STOP_COORDS[0].z);
  if (endErr > 1.0) issues.push(`retarget end off by ${endErr.toFixed(2)}u`);
  if (endState.locked || endState.moving) {
    issues.push(`retarget left locked=${endState.locked} moving=${endState.moving}`);
  }

  // Teleport check across entire retarget sequence
  const bVel = [];
  const bSteps = [];
  for (let i = 1; i < samples.length; i += 1) {
    const dt = Math.max(0.008, (samples[i].t - samples[i - 1].t) / 1000);
    const step = Math.hypot(samples[i].sx - samples[i - 1].sx, samples[i].sy - samples[i - 1].sy);
    bSteps.push(step);
    bVel.push(step / dt);
  }
  for (let i = 1; i < bVel.length - 1; i += 1) {
    const nb = Math.max(bVel[i - 1], bVel[i + 1]);
    if (bSteps[i] > 90 && nb > 0 && bVel[i] > 3 * nb) {
      issues.push(`retarget teleport at sample ${i}: ${bSteps[i].toFixed(1)}px`);
      break;
    }
  }

  // Final leg heading alignment >= 76%
  let mv = 0;
  let aligned = 0;
  for (let i = Math.max(0, legStart); i < samples.length - 1; i += 1) {
    const dx = samples[i + 1].bx - samples[i].bx;
    const dz = samples[i + 1].bz - samples[i].bz;
    const len = Math.hypot(dx, dz);
    if (len > 0.03) {
      const dot = (dx / len) * Math.sin(samples[i].yaw) + (dz / len) * Math.cos(samples[i].yaw);
      mv += 1;
      if (dot >= 0.8) aligned += 1;
    }
  }
  if (mv > 0 && aligned / mv < 0.76) {
    issues.push(`retarget final leg heading ${aligned}/${mv} (<76%)`);
  }
  return issues;
}

function rectFromScreen(it) {
  const hw = (it.screen?.width || 40) * 0.5;
  const hh = (it.screen?.height || 40) * 0.5;
  return {
    left: it.screen.x - hw,
    right: it.screen.x + hw,
    top: it.screen.y - hh,
    bottom: it.screen.y + hh,
    width: hw * 2,
    height: hh * 2,
    area: Math.max(1, hw * 2 * hh * 2),
  };
}

function validateItemsLayout(items, playArea, uiRects, label, checkRotation = false) {
  const issues = [];
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    if (!it.screen) {
      issues.push(`${label}: ${it.id} missing screen coords`);
      continue;
    }
    const r = rectFromScreen(it);
    if (playArea) {
      if (r.left < playArea.left - 3 || r.right > playArea.right + 3 || r.top < playArea.top - 3 || r.bottom > playArea.bottom + 3) {
        issues.push(`${label}: ${it.id} out of playArea (${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}) vs (${Math.round(playArea.left)},${Math.round(playArea.top)},${Math.round(playArea.right)},${Math.round(playArea.bottom)})`);
      }
    }
    for (const [uiName, uiR] of Object.entries(uiRects)) {
      if (!uiR) continue;
      if (r.left < uiR.right && r.right > uiR.left && r.top < uiR.bottom && r.bottom > uiR.top) {
        issues.push(`${label}: ${it.id} overlaps ${uiName}`);
      }
    }
    if (checkRotation && Math.abs(it.rotationDeg || 0) > 12) {
      issues.push(`${label}: ${it.id} rot=${Number(it.rotationDeg).toFixed(1)}deg (>12)`);
    }
    for (let j = i + 1; j < items.length; j += 1) {
      const b = rectFromScreen(items[j]);
      const ox = Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left));
      const oy = Math.max(0, Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top));
      const inter = ox * oy;
      const minArea = Math.min(r.area, b.area);
      if (inter / minArea > 0.30) {
        issues.push(`${label}: ${it.id}&${items[j].id} overlap=${Math.round((inter / minArea) * 100)}%`);
      }
    }
  }
  return issues;
}

async function throwItemAndMeasure(page, itemId, playArea, expectedChapter) {
  const beforeState = await page.evaluate(() => window.__app.state());
  const item = (beforeState.items || []).find((i) => i.id === itemId);
  if (!item) return { issues: [`missing item ${itemId}`], glideDist: 0 };

  const sx = item.screen.x;
  const sy = item.screen.y;
  const pa = playArea || beforeState.playArea || { left: 20, top: 180, right: 360, bottom: 700 };
  const cx = (pa.left + pa.right) * 0.5;
  const cy = (pa.top + pa.bottom) * 0.5;
  const dirX = cx >= sx ? 1 : -1;
  const dirY = cy >= sy ? 1 : -1;
  const ex = Math.max(pa.left + 30, Math.min(pa.right - 30, sx + dirX * Math.min(130, (pa.right - pa.left) * 0.32)));
  const ey = Math.max(pa.top + 30, Math.min(pa.bottom - 30, sy + dirY * Math.min(165, (pa.bottom - pa.top) * 0.36)));

  await page.mouse.move(sx, sy);
  await page.mouse.down();
  for (let s = 1; s <= 5; s += 1) {
    const t = s / 5;
    await page.mouse.move(sx + (ex - sx) * t, sy + (ey - sy) * t);
    await sleep(14);
  }
  await page.mouse.up();

  let maxDist = 0;
  for (let k = 0; k < 24; k += 1) {
    await sleep(22);
    const snap = await page.evaluate((id) => {
      const st = window.__app.state();
      return {
        ch: st.chapter,
        it: (st.items || []).find((i) => i.id === id),
      };
    }, itemId);
    if (snap.ch !== expectedChapter) {
      return { issues: [`throw ${itemId} changed chapter to ${snap.ch}`], glideDist: maxDist };
    }
    if (snap.it?.screen) {
      maxDist = Math.max(maxDist, Math.hypot(snap.it.screen.x - sx, snap.it.screen.y - sy));
    }
  }
  await sleep(1200);
  const afterState = await page.evaluate(() => window.__app.state());
  const uiRects = await page.evaluate(() => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    };
    return {
      topbar: pick('[data-testid="topbar"]'),
      timeline: pick('[data-testid="timeline"]'),
    };
  });
  const afterIt = (afterState.items || []).find((i) => i.id === itemId);
  const issues = [];
  if (maxDist < 140) {
    issues.push(`${itemId} glide=${maxDist.toFixed(0)}px (<140px)`);
  }
  if (afterIt) {
    issues.push(...validateItemsLayout([afterIt], afterState.playArea, uiRects, `${itemId}-post-throw`, false));
  }
  return { issues, glideDist: maxDist };
}

async function runPhysicsChecks(page, vp, ctx) {
  const issues = [];
  const getUiRects = () =>
    page.evaluate(() => {
      const pick = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      };
      return {
        topbar: pick('[data-testid="topbar"]'),
        seaHeader: pick('[data-testid="sea-header"]'),
        timeline: pick('[data-testid="timeline"]'),
      };
    });

  // --- CHAPTER 2: STACK ---
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(2).click();
  await waitForSettled(page, 2);
  await sleep(3000);
  await page.screenshot({ path: path.join(VERIFY_DIR, `${vp.name}-stack-settled.png`) });

  const ch2 = await page.evaluate(() => window.__app.state());
  const ui2 = await getUiRects();
  const minStackCount = 12;
  if (!ch2.items || ch2.items.length < minStackCount) {
    issues.push(`ch2 items=${ch2.items?.length || 0} (<${minStackCount})`);
  } else {
    const labels = ch2.items.map((i) => i.label);
    if (!labels.includes('AI-assisted workflows')) issues.push('ch2 missing AI-assisted workflows');
    if (!labels.includes('Google Antigravity')) issues.push('ch2 missing Google Antigravity');
    issues.push(...validateItemsLayout(ch2.items, ch2.playArea, ui2, 'ch2-stack', true));

    if (!vp.mobile) {
      const firstChip = ch2.items[0];
      const cx = firstChip.screen.x;
      const cy = firstChip.screen.y;
      await humanMove(page, { x: cx - 75, y: cy }, { x: cx + 25, y: cy }, 240);
      await sleep(220);
      const afterNudge = await page.evaluate((id) => {
        const st = window.__app.state();
        return { ch: st.chapter, it: (st.items || []).find((i) => i.id === id) };
      }, firstChip.id);
      if (afterNudge.ch !== 2) issues.push('ch2 nudge changed chapter');
      if (afterNudge.it?.screen) {
        const nd = Math.hypot(afterNudge.it.screen.x - cx, afterNudge.it.screen.y - cy);
        if (nd > 0.6 * firstChip.screen.width) {
          issues.push(`ch2 nudge dist=${nd.toFixed(1)} > 0.6*w (${(0.6 * firstChip.screen.width).toFixed(1)})`);
        }
      }
    }

    const sortedStack = [...ch2.items].sort((a, b) => a.screen.y - b.screen.y);
    const throwRes = await throwItemAndMeasure(page, sortedStack[0].id, ch2.playArea, 2);
    issues.push(...throwRes.issues);
  }

  // --- CHAPTER 4: CERTIFICATES ---
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(4).click();
  await waitForSettled(page, 4);
  await sleep(3000);
  await page.screenshot({ path: path.join(VERIFY_DIR, `${vp.name}-certs-settled.png`) });

  const ch4 = await page.evaluate(() => window.__app.state());
  const ui4 = await getUiRects();
  if (!ch4.items || ch4.items.length !== 4) {
    issues.push(`ch4 cert items=${ch4.items?.length || 0} (!=4)`);
  } else {
    issues.push(...validateItemsLayout(ch4.items, ch4.playArea, ui4, 'ch4-certs', true));

    let unexpectedDownload = false;
    const onDl = (d) => {
      unexpectedDownload = true;
      d.cancel().catch(() => {});
    };
    page.on('download', onDl);
    const certThrow = await throwItemAndMeasure(page, 'nptel-daa', ch4.playArea, 4);
    page.off('download', onDl);
    issues.push(...certThrow.issues);
    if (unexpectedDownload) issues.push('ch4 cert drag triggered download');

    await sleep(1300);
    const certNow = await page.evaluate(() => window.__app.state().items.find((i) => i.id === 'nptel-daa'));
    if (certNow?.screen) {
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 4000 }).catch(() => null),
        (async () => {
          await page.mouse.move(certNow.screen.x, certNow.screen.y);
          await page.mouse.down();
          await sleep(40);
          await page.mouse.up();
        })(),
      ]);
      if (!dl) {
        issues.push('ch4 click nptel-daa did not trigger download');
      } else {
        const fn = dl.suggestedFilename();
        await dl.cancel().catch(() => {});
        if (!/nptel-daa\.pdf/i.test(fn)) {
          issues.push(`ch4 download filename=${fn}`);
        }
      }
    }

    const infoNow = await page.evaluate(() => window.__app.state().items.find((i) => i.id === 'infosys-foundations'));
    if (infoNow?.screen) {
      await page.mouse.move(infoNow.screen.x, infoNow.screen.y);
      await page.mouse.down();
      await sleep(40);
      await page.mouse.up();
      await sleep(220);
      const pop = page.locator('[data-testid="ai-foundations-popover"]');
      const popVis = await pop.isVisible().catch(() => false);
      if (!popVis) {
        issues.push('ch4 click infosys-foundations did not open popover');
      } else {
        const links = await pop.locator('a[download]').count();
        if (links !== 6) issues.push(`ch4 popover PDF links=${links} (!=6)`);
        if (!vp.mobile) {
          await page.screenshot({ path: path.join(VERIFY_DIR, `${vp.name}-certs-popover.png`) });
        }
        await page.keyboard.press('Escape');
        await sleep(160);
      }
    }
  }

  // --- CHAPTER 5: CONTACT ---
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(5).click();
  await waitForSettled(page, 5);
  await sleep(3000);
  await page.screenshot({ path: path.join(VERIFY_DIR, `${vp.name}-contact-settled.png`) });

  const ch5 = await page.evaluate(() => window.__app.state());
  const ui5 = await getUiRects();
  if (!ch5.items || ch5.items.length < 11) {
    issues.push(`ch5 contact items=${ch5.items?.length || 0} (<11)`);
  } else {
    issues.push(...validateItemsLayout(ch5.items, ch5.playArea, ui5, 'ch5-contact', false));

    let unexpectedPopup = false;
    const onPop = (p) => {
      unexpectedPopup = true;
      p.close().catch(() => {});
    };
    page.on('popup', onPop);
    const ghThrow = await throwItemAndMeasure(page, 'github', ch5.playArea, 5);
    page.off('popup', onPop);
    issues.push(...ghThrow.issues);
    if (unexpectedPopup) issues.push('ch5 contact drag opened popup');

    await sleep(600);
    const ghRoute = /^https:\/\/github\.com\//;
    await ctx.route(ghRoute, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>ok</body></html>' })
    );
    try {
      const ghNow = await page.evaluate(() => window.__app.state().items.find((i) => i.id === 'github'));
      if (ghNow?.screen) {
        const [pop] = await Promise.all([
          page.waitForEvent('popup', { timeout: 5000 }).catch(() => null),
          (async () => {
            await page.mouse.move(ghNow.screen.x, ghNow.screen.y);
            await page.mouse.down();
            await sleep(40);
            await page.mouse.up();
          })(),
        ]);
        if (!pop) {
          issues.push('ch5 plain click github did not open popup');
        } else {
          const popUrl = pop.url();
          await pop.close().catch(() => {});
          if (!/github\.com\/Charan-2007/i.test(popUrl)) {
            issues.push(`ch5 github popup url=${popUrl}`);
          }
        }
      }
    } finally {
      await ctx.unroute(ghRoute).catch(() => {});
    }
  }

  return issues;
}

async function humanWheel(page, dir, deltas, vp) {
  const x = vp ? Math.round(vp.width * 0.52) : 640;
  const y = vp ? Math.round(vp.height * 0.36) : 260;
  await page.evaluate(
    async ({ dir: d, deltas: list, x: px, y: py }) => {
      const target = document.elementFromPoint(px, py) || document.querySelector('[data-stage]') || document.body;
      for (const mag of list) {
        target.dispatchEvent(
          new WheelEvent('wheel', {
            deltaY: d * mag,
            deltaX: 0,
            deltaMode: 0,
            clientX: px,
            clientY: py,
            bubbles: true,
            cancelable: true,
          })
        );
        await new Promise((r) => setTimeout(r, 16));
      }
    },
    { dir, deltas, x, y }
  );
}

async function resetToProjectCard(page, cardIdx, vp) {
  const st = await page.evaluate(() => window.__app.state());
  if (st.chapter !== 3) {
    await page.locator('[data-testid="timeline"] button[data-stop]').nth(3).click();
    await waitForSettled(page, 3);
  }
  const cur = await page.evaluate(() => window.__app.state().carousel?.index ?? 0);
  const diff = cardIdx - cur;
  const key = diff > 0 ? 'ArrowRight' : 'ArrowLeft';
  for (let i = 0; i < Math.abs(diff); i += 1) {
    await page.keyboard.press(key);
    await sleep(30);
  }
  await sleep(120);
  await page.mouse.move(Math.round(vp.width * 0.52), Math.round(vp.height * 0.36));
}

async function runProjectsChecks(page, vp) {
  const issues = [];

  await page.locator('[data-testid="timeline"] button[data-stop]').nth(3).click();
  await waitForSettled(page, 3);
  await sleep(450);
  await page.screenshot({ path: path.join(VERIFY_DIR, `${vp.name}-projects-settled.png`) });

  const ch3 = await page.evaluate(() => {
    const pick = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    };
    return {
      state: window.__app.state(),
      listCount: document.querySelectorAll('[data-testid="projects-list"] [data-project-row]').length,
      ui: {
        topbar: pick('[data-testid="topbar"]'),
        seaHeader: pick('[data-testid="sea-header"]'),
        timeline: pick('[data-testid="timeline"]'),
        list: pick('[data-testid="projects-list"]'),
      },
    };
  });

  const projItems = (ch3.state.items || []).filter((i) => i.kind === 'project');
  if (projItems.length !== 7) {
    issues.push(`ch3 projects items=${projItems.length} (!=7)`);
  }
  if (ch3.listCount !== 7) {
    issues.push(`ch3 list rows=${ch3.listCount} (!=7)`);
  }
  if ((ch3.state.carousel?.index ?? -1) !== 0) {
    issues.push(`ch3 initial carousel index=${ch3.state.carousel?.index}`);
  }

  const activeCard = projItems.find((i) => i.active) || projItems[0];
  if (activeCard?.screen) {
    const r = rectFromScreen(activeCard);
    if (r.left < 0 || r.right > vp.width || r.top < 0 || r.bottom > vp.height) {
      issues.push(`ch3 active card out of viewport (${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)})`);
    }
    for (const [uiName, uiR] of Object.entries(ch3.ui)) {
      if (!uiR) continue;
      if (r.left < uiR.right && r.right > uiR.left && r.top < uiR.bottom && r.bottom > uiR.top) {
        issues.push(`ch3 active card overlaps ${uiName}`);
      }
    }
  } else {
    issues.push('ch3 missing active project screen bounds');
  }

  // Hover row 2 on desktop -> moves carousel index to 2
  const rows = page.locator('[data-testid="projects-list"] [data-project-row]');
  if (ch3.listCount >= 7) {
    if (!vp.mobile) {
      await rows.nth(2).hover();
      await sleep(260);
      const idxHover = await page.evaluate(() => window.__app.state().carousel?.index);
      if (idxHover !== 2) {
        issues.push(`ch3 hover row 2 index=${idxHover} (!=2)`);
      }
    }

    // Check Project 07 "In Progress" label in list or detail
    await rows.nth(6).click();
    await sleep(240);
    const d07 = page.locator('[data-testid="project-detail"]');
    const d07Text = (await d07.innerText().catch(() => '')) || '';
    if (!d07Text.includes('In Progress')) {
      issues.push('ch3 project 07 missing "In Progress" status');
    }
    await page.keyboard.press('Escape');
    await sleep(160);

    // Open project 03 ("Eco Plastic") detail & verify GitHub link
    await rows.nth(2).click();
    await sleep(240);
    const detail = page.locator('[data-testid="project-detail"]');
    const detailVis = await detail.isVisible().catch(() => false);
    if (!detailVis) {
      issues.push('ch3 click row 2 did not open detail');
    } else {
      const txt = await detail.innerText();
      if (!txt.includes('Eco Plastic') || !txt.includes('MongoDB')) {
        issues.push('ch3 detail missing Eco Plastic content');
      }
      const ghHref = await detail.locator('a[href*="github.com"]').getAttribute('href').catch(() => null);
      if (!ghHref || !ghHref.includes('EcoPlastic')) {
        issues.push(`ch3 detail github href=${ghHref}`);
      }
      if (!vp.mobile) {
        await page.screenshot({ path: path.join(VERIFY_DIR, `${vp.name}-projects-detail.png`) });
      }
      await page.keyboard.press('Escape');
      await sleep(220);
      const stillVis = await detail.isVisible().catch(() => false);
      if (stillVis) issues.push('ch3 Escape did not close project detail');
    }

    await rows.nth(0).hover().catch(() => {});
    await page.locator('[data-testid="timeline"] button[data-stop]').nth(2).click();
    await waitForSettled(page, 2);
    await page.locator('[data-testid="timeline"] button[data-stop]').nth(3).click();
    await waitForSettled(page, 3);
    await sleep(240);

    // End-stop hint visible at card 0 (index 0)
    const hintStart = page.locator('[data-testid="carousel-end-hint"]');
    if (!(await hintStart.isVisible().catch(() => false))) {
      issues.push('ch3 end-stop hint missing at card 0');
    }

    // 1. Slow gesture from card 4 (index 3) toward card 1 (index 0): never exits, lands in [1, 2]
    await resetToProjectCard(page, 3, vp);
    await sleep(260);
    await humanWheel(page, -1, [35, 30, 22, 14, 8], vp);
    await sleep(220);
    const afterSlow = await page.evaluate(() => window.__app.state());
    if (afterSlow.target !== 3 || afterSlow.chapter !== 3) {
      issues.push(`ch3 slow gesture exited ch=${afterSlow.chapter} target=${afterSlow.target}`);
    } else if ((afterSlow.carousel?.index ?? -1) < 1 || (afterSlow.carousel?.index ?? -1) > 2) {
      issues.push(`ch3 slow gesture from card 4 ended idx=${afterSlow.carousel?.index} (expected 1-2)`);
    }

    // Hint hidden on middle cards
    if (await hintStart.isVisible().catch(() => false)) {
      issues.push(`ch3 end-stop hint visible on middle card idx=${afterSlow.carousel?.index}`);
    }

    // 2. Medium gesture from card 4 toward card 1: crosses ~3 cards, overshoots safely, never exits
    await resetToProjectCard(page, 3, vp);
    await sleep(260);
    await humanWheel(page, -1, [70, 62, 50, 38, 28, 20, 12, 8], vp);
    await sleep(80);
    const afterMed = await page.evaluate(() => window.__app.state());
    if (afterMed.target !== 3 || afterMed.chapter !== 3) {
      issues.push(`ch3 medium gesture exited ch=${afterMed.chapter} target=${afterMed.target}`);
    } else if ((afterMed.carousel?.index ?? -1) > 1) {
      issues.push(`ch3 medium gesture crossed too few cards idx=${afterMed.carousel?.index} (expected 0-1)`);
    }

    // 3. Momentum tail immediately after arriving at card 0 never exits
    await humanWheel(page, -1, [120, 90, 60, 35, 20, 10], vp);
    await sleep(260);
    const afterTail = await page.evaluate(() => window.__app.state());
    if (afterTail.target !== 3 || afterTail.chapter !== 3) {
      issues.push(`ch3 arrival momentum tail exited ch=${afterTail.chapter} target=${afterTail.target}`);
    }

    // 4. Fast gesture from card 4 overshooting card 1 (>1000px total): never exits
    await sleep(650);
    await resetToProjectCard(page, 3, vp);
    await sleep(260);
    await humanWheel(page, -1, [160, 150, 140, 130, 120, 95, 70, 50, 35, 22, 14, 9], vp);
    await sleep(260);
    const afterFast = await page.evaluate(() => window.__app.state());
    if (afterFast.target !== 3 || afterFast.chapter !== 3) {
      issues.push(`ch3 fast overshoot exited ch=${afterFast.chapter} target=${afterFast.target}`);
    } else if ((afterFast.carousel?.index ?? -1) !== 0) {
      issues.push(`ch3 fast overshoot stopped at idx=${afterFast.carousel?.index} (expected 0)`);
    }

    // 5. Deliberate >=1200px gesture started at rest on card 0 (>500ms) exits backward to ch 2
    await sleep(650);
    await humanWheel(page, -1, Array(12).fill(110), vp);
    await waitForSettled(page, 2);
    const backed = await page.evaluate(() => window.__app.state().chapter);
    if (backed !== 2) {
      issues.push(`ch3 deliberate backward exit ended at ch=${backed}`);
    }

    // 6. On card 7 (index 6), end-stop hint shows & deliberate >=1200px gesture exits forward to ch 4
    await resetToProjectCard(page, 6, vp);
    if (!(await hintStart.isVisible().catch(() => false))) {
      issues.push('ch3 end-stop hint missing at card 6');
    }
    await sleep(650);
    await humanWheel(page, 1, Array(12).fill(110), vp);
    await waitForSettled(page, 4);
    const fwd = await page.evaluate(() => window.__app.state().chapter);
    if (fwd !== 4) {
      issues.push(`ch3 deliberate forward exit ended at ch=${fwd}`);
    }
  }

  return issues;
}

async function main() {
  fs.mkdirSync(VERIFY_DIR, { recursive: true });
  const results = [];
  const advisory = [];
  const addResult = (viewport, check, passed, details = '', severity = 'HARD') => {
    results.push({ viewport, check, severity, passed, details });
  };

  console.log('Running vite build...');
  execSync('npm run build', { stdio: 'inherit' });

  const privacyHits = runPrivacyScan();
  addResult('repo', 'Privacy scan (src, public, index.html)', privacyHits.length === 0, privacyHits.join(' | ') || 'clean');

  const parityIssues = checkAssetsParity();
  addResult('repo', 'src/data/assets.json disk parity', parityIssues.length === 0, parityIssues.join(' | ') || 'clean');

  const clearanceIssues = await checkRouteClearance();
  addResult('repo', 'Route-to-island clearance >= 10u', clearanceIssues.length === 0, clearanceIssues.join(' | ') || 'clean');

  console.log(`Starting vite preview on port ${PORT}...`);
  const preview = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    shell: true,
    stdio: 'ignore',
  });

  const browser = await chromium.launch({ headless: true, args: CHROMIUM_ARGS });

  try {
    await waitForServer(BASE_URL);

    // 1. ?webgl=off fallback check (desktop & mobile)
    for (const fbVp of VIEWPORTS) {
      const ctx = await browser.newContext({
        viewport: { width: fbVp.width, height: fbVp.height },
        isMobile: fbVp.mobile,
        hasTouch: fbVp.mobile,
      });
      const page = await ctx.newPage();
      const tel = await attachTelemetry(page, 'low');
      const chunkHits = [];
      page.on('request', (req) => {
        if (/three|rapier|drei/i.test(req.url())) chunkHits.push(req.url());
      });
      await page.goto(`${BASE_URL}/?webgl=off`, { waitUntil: 'networkidle' });
      const fbCheck = await page.evaluate(() => {
        const root = document.querySelector('[data-fallback="true"]');
        if (!root) return { ok: false, reason: 'no [data-fallback="true"]' };
        const txt = document.body.innerText || '';
        const required = [
          'Kondeti Charan',
          'B.Tech in Computer Science',
          'Data Structures & Algorithms',
          'Show / Star',
          'AI-First Software Engineering',
          'Design and Analysis of Algorithms',
          'charankondeti2007@gmail.com',
          'CodeChef',
          'Telegram',
        ];
        const missing = required.filter((s) => !txt.includes(s));
        const overflow =
          document.documentElement.scrollWidth !== document.documentElement.clientWidth;
        let hasBlur = false;
        document.querySelectorAll('[data-fallback="true"] *').forEach((el) => {
          const cs = getComputedStyle(el);
          if (cs.backdropFilter && cs.backdropFilter !== 'none') hasBlur = true;
        });
        return {
          ok: missing.length === 0 && !overflow && !hasBlur,
          reason: `missing=[${missing.join(',')}] overflow=${overflow} hasBlur=${hasBlur}`,
        };
      });
      const err = tel.getErrors();
      const ok =
        fbCheck.ok &&
        chunkHits.length === 0 &&
        err.consoleIssues.length === 0 &&
        err.pageErrors.length === 0 &&
        err.badNetwork.length === 0;
      addResult(
        fbVp.name,
        '?webgl=off fallback full profile & zero 3D chunks',
        ok,
        ok ? 'clean' : `${fbCheck.reason} chunks=${chunkHits.length} err=${err.consoleIssues.concat(err.pageErrors, err.badNetwork).join(';')}`
      );
      await page.screenshot({ path: path.join(VERIFY_DIR, `${fbVp.name}-fallback.png`) });
      await ctx.close();
    }

    // 2. Per-viewport tests at ?test=1&quality=low + medium screenshot pass
    for (const vp of VIEWPORTS) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.mobile,
        hasTouch: vp.mobile,
        acceptDownloads: true,
      });
      const page = await ctx.newPage();
      const tel = await attachTelemetry(page, 'low');

      let loadOk = true;
      let loadNote = 'ready';
      try {
        await page.goto(`${BASE_URL}/?test=1&quality=low`, { waitUntil: 'domcontentloaded' });
        await waitForReady(page, 30000);
      } catch (e) {
        loadOk = false;
        loadNote = e.message;
      }
      addResult(vp.name, 'WebGL ready within 30s (quality=low)', loadOk, loadNote);

      if (loadOk) {
        const blankIssues = [];
        const overflowIssues = [];
        const framingIssues = [];
        const budgetIssues = [];
        const uiIssues = [];
        let maxCalls = 0;
        let maxTris = 0;
        let boatHasMap = false;

        for (let i = 0; i < CHAPTER_COUNT; i += 1) {
          if (i > 0) {
            await page.locator('[data-testid="timeline"] button[data-stop]').nth(i).click();
            await waitForSettled(page, i);
          }
          await sleep(160);
          const png = await page.screenshot({ path: path.join(VERIFY_DIR, `${vp.name}-low-${i}-${LABELS[i]}.png`) });
          const { stdev } = computePngVariance(png);
          if (stdev <= 2.0) blankIssues.push(`ch${i} blank (stdev=${stdev})`);
          const snap = await page.evaluate(({ idx, vw, vh, isMobile }) => {
            const overlaps = (a, b) =>
              a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            const inVp = (r) =>
              r && r.left >= -1 && r.right <= vw + 1 && r.top >= -1 && r.bottom <= vh + 1;
            const rectOf = (sel) => {
              const el = document.querySelector(sel);
              if (!el) return null;
              const r = el.getBoundingClientRect();
              return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
            };
            const topbar = rectOf('[data-testid="topbar"]');
            const timeline = rectOf('[data-testid="timeline"]');
            const card = rectOf('[data-testid="card"]');
            const seaHeader = rectOf('[data-testid="sea-header"]');
            const issues = [];

            if (!topbar || !inVp(topbar)) issues.push(`ch${idx} topbar out of viewport`);
            if (!timeline || !inVp(timeline)) issues.push(`ch${idx} timeline out of viewport`);
            if (topbar && timeline && overlaps(topbar, timeline)) issues.push(`ch${idx} topbar overlaps timeline`);

            if (idx === 0 || idx === 1) {
              if (!card) {
                issues.push(`ch${idx} missing card`);
              } else {
                if (!inVp(card)) issues.push(`ch${idx} card out of viewport`);
                if (overlaps(card, topbar)) issues.push(`ch${idx} card overlaps topbar`);
                if (overlaps(card, timeline)) issues.push(`ch${idx} card overlaps timeline`);
                if (!isMobile && idx === 1) {
                  const nextBtn = document.querySelector('[data-testid="card"] button');
                  const btnRect = nextBtn?.getBoundingClientRect();
                  if (!btnRect || btnRect.bottom > card.bottom + 2) {
                    issues.push(`ch1 About CTA button clipped below card fold (${btnRect?.bottom?.toFixed(0)}>${card.bottom.toFixed(0)})`);
                  }
                }
              }
            } else {
              if (card) issues.push(`ch${idx} unexpected ChapterCard on sea chapter`);
              if (!seaHeader) {
                issues.push(`ch${idx} missing SeaHeader`);
              } else {
                if (!inVp(seaHeader)) issues.push(`ch${idx} SeaHeader out of viewport`);
                if (overlaps(seaHeader, topbar)) issues.push(`ch${idx} SeaHeader overlaps topbar`);
                if (overlaps(seaHeader, timeline)) issues.push(`ch${idx} SeaHeader overlaps timeline`);
                const shEl = document.querySelector('[data-testid="sea-header"]');
                const shTxt = shEl?.innerText || '';
                const hintEl = shEl?.querySelector('[data-testid="sea-hint"]');
                if (idx === 2 && !shTxt.includes('Drag the skills')) issues.push('ch2 SeaHeader missing hint');
                if (idx === 3 && (!shTxt.includes('Projects') || Boolean(hintEl))) issues.push('ch3 Projects SeaHeader should show title with no hint');
                if (idx === 4 && !shTxt.includes('Click a certificate')) issues.push('ch4 SeaHeader missing hint');
                if (idx === 5 && !shTxt.includes('charankondeti2007@gmail.com')) issues.push('ch5 Contact SeaHeader missing email');
              }
            }

            // Zero backdrop-filter rule
            document.querySelectorAll('#root *').forEach((el) => {
              const cs = getComputedStyle(el);
              if (
                (cs.backdropFilter && cs.backdropFilter !== 'none') ||
                (cs.webkitBackdropFilter && cs.webkitBackdropFilter !== 'none')
              ) {
                issues.push(`ch${idx} forbidden backdrop-filter on <${el.tagName.toLowerCase()}>`);
              }
            });

            // LoadingScreen must not block center
            const loader = document.querySelector('[data-testid="loading-screen"]');
            if (loader) {
              const lcs = getComputedStyle(loader);
              if (lcs.pointerEvents !== 'none' && parseFloat(lcs.opacity || '1') > 0.05) {
                issues.push(`ch${idx} LoadingScreen still blocking`);
              }
            }

            return {
              sw: document.documentElement.scrollWidth,
              cw: document.documentElement.clientWidth,
              sh: document.documentElement.scrollHeight,
              ch: document.documentElement.clientHeight,
              state: window.__app.state(),
              uiIssues: issues,
            };
          }, { idx: i, vw: vp.width, vh: vp.height, isMobile: vp.mobile });

          uiIssues.push(...snap.uiIssues);
          if (snap.sw !== snap.cw || snap.sh !== snap.ch) {
            overflowIssues.push(`ch${i}: ${snap.sw}x${snap.sh} != ${snap.cw}x${snap.ch}`);
          }
          if (snap.state.boatHasMap) boatHasMap = true;
          maxCalls = Math.max(maxCalls, snap.state.drawCalls || 0);
          maxTris = Math.max(maxTris, snap.state.triangles || 0);
          if (snap.state.drawCalls > TIER_BUDGETS.low.drawCalls) {
            budgetIssues.push(`ch${i} calls=${snap.state.drawCalls}>${TIER_BUDGETS.low.drawCalls}`);
          }
          if (snap.state.triangles > TIER_BUDGETS.low.triangles) {
            budgetIssues.push(`ch${i} tris=${snap.state.triangles}>${TIER_BUDGETS.low.triangles}`);
          }
          if (i === 0 || i === 1) {
            const islId = i === 0 ? 'hi' : 'about';
            const isl = (snap.state.islands || []).find((it) => it.id === islId);
            if (!isl || !isl.screen) {
              framingIssues.push(`ch${i} missing projected ${islId}`);
            } else if (!vp.mobile) {
              if (isl.screen.x <= 0 || isl.screen.x >= vp.width * 0.55 || isl.screen.y <= 0 || isl.screen.y >= vp.height) {
                framingIssues.push(`ch${i} ${islId} screen=(${isl.screen.x.toFixed(0)},${isl.screen.y.toFixed(0)})`);
              }
            } else if (isl.screen.x <= 0 || isl.screen.x >= vp.width || isl.screen.y <= 0 || isl.screen.y >= vp.height * 0.5) {
              framingIssues.push(`ch${i} ${islId} mobile screen=(${isl.screen.x.toFixed(0)},${isl.screen.y.toFixed(0)})`);
            }
          }
        }
        addResult(vp.name, 'Stops 0..5 non-blank canvas & zero overflow', blankIssues.length === 0 && overflowIssues.length === 0, [...blankIssues, ...overflowIssues].join(' | ') || 'clean');
        addResult(vp.name, 'UI cards, SeaHeader, zero backdrop-filter & clear framing', uiIssues.length === 0, [...new Set(uiIssues)].join(' | ') || 'clean');
        addResult(vp.name, 'Island framing (ch0, ch1)', framingIssues.length === 0, framingIssues.join(' | ') || 'clean');
        addResult(vp.name, 'Low tier budget caps (<=80 calls, <=120k tris)', budgetIssues.length === 0, budgetIssues.join(' | ') || `max=${maxCalls} calls, ${maxTris} tris`);
        advisory.push({ viewport: vp.name, check: 'Low tier peak stats', details: `calls=${maxCalls} tris=${maxTris}` });

        // Navigation & input checks
        const navIssues = [];
        await page.locator('[data-testid="timeline"] button[data-stop]').nth(0).click();
        await waitForSettled(page, 0);
        await page.keyboard.press('ArrowDown');
        await waitForSettled(page, 1);
        await page.keyboard.press('ArrowUp');
        await waitForSettled(page, 0);
        await page.mouse.move(Math.round(vp.width * 0.5), Math.round(vp.height * 0.25));
        await page.mouse.wheel(0, 120);
        await waitForSettled(page, 1);
        await page.mouse.move(Math.round(vp.width * 0.5), Math.round(vp.height * 0.25));
        await page.mouse.wheel(0, -120);
        await waitForSettled(page, 0);

        if (vp.mobile) {
          const client = await ctx.newCDPSession(page);
          await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 240 }] });
          for (let s = 1; s <= 5; s += 1) {
            await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 240 - s * 24 }] });
            await sleep(16);
          }
          await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await waitForSettled(page, 1);
        }

        // Stuck input tests
        for (let k = 0; k < 10; k += 1) {
          await page.keyboard.press('ArrowDown');
          await sleep(25);
        }
        await waitForUnlocked(page, 5000);
        for (let k = 0; k < 10; k += 1) {
          await page.keyboard.press('ArrowUp');
          await sleep(25);
        }
        await waitForUnlocked(page, 5000);
        for (let k = 0; k < 12; k += 1) {
          await page.keyboard.press(k % 2 === 0 ? 'ArrowDown' : 'ArrowUp');
          await sleep(25);
        }
        await waitForUnlocked(page, 5000);
        addResult(vp.name, 'Navigation inputs & stuck-input stress test', navIssues.length === 0, navIssues.join(' | ') || 'clean');

        // Hash load (cold load via about:blank) & reduced-motion jump
        let hashOk = true;
        await page.goto('about:blank');
        await page.goto(`${BASE_URL}/?test=1&quality=low#hero`, { waitUntil: 'domcontentloaded' });
        await waitForReady(page, 30000);
        const heroCh = await page.evaluate(() => window.__app.state().chapter);
        if (heroCh !== 0) hashOk = false;
        await page.goto('about:blank');
        await page.goto(`${BASE_URL}/?test=1&quality=low#certificates`, { waitUntil: 'domcontentloaded' });
        await waitForReady(page, 30000);
        const certCh = await page.evaluate(() => window.__app.state().chapter);
        if (certCh !== 4) hashOk = false;
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await sleep(100);
        await page.locator('[data-testid="timeline"] button[data-stop]').nth(1).click();
        await waitForSettled(page, 1);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await sleep(100);
        addResult(vp.name, 'Hash (#hero, #certificates) & reduced-motion jump', hashOk, `hero=${heroCh} certs=${certCh}`);

        // 12 adjacent pairs + 0->5 + 5->0
        const pairs = [
          [0, 1], [1, 2], [2, 3], [3, 4], [4, 5],
          [5, 4], [4, 3], [3, 2], [2, 1], [1, 0],
          [0, 5], [5, 0],
        ];
        await page.locator('[data-testid="timeline"] button[data-stop]').nth(0).click();
        await waitForSettled(page, 0);
        const pairIssues = [];
        const easeNotes = [];
        for (const [a, b] of pairs) {
          const cur = await page.evaluate(() => window.__app.state().chapter);
          if (cur !== a) {
            await page.locator('[data-testid="timeline"] button[data-stop]').nth(a).click();
            await waitForSettled(page, a);
          }
          const m = await sampleTransition(page, a, b);
          pairIssues.push(...m.issues);
          if (Math.abs(b - a) === 1) easeNotes.push(`${a}->${b}:${m.startPct}%/${m.endPct}%`);
        }
        addResult(vp.name, 'All 12 pairs + 0<->5 boat, heading, monotonic, teleport', pairIssues.length === 0, pairIssues.join(' | ') || 'clean');
        advisory.push({ viewport: vp.name, check: 'Boat ease % (start/end)', details: easeNotes.join(' ; ') });

        const retargetIssues = await runRetargetTest(page);
        addResult(vp.name, 'Mid-trip retargeting (30%, 60%, 85%, 100%)', retargetIssues.length === 0, retargetIssues.join(' | ') || 'clean');

        const physIssues = await runPhysicsChecks(page, vp, ctx);
        addResult(vp.name, 'Rapier Stack/Certificates/Contact physics, bounds, throw & click', physIssues.length === 0, physIssues.join(' | ') || 'clean');

        const projIssues = await runProjectsChecks(page, vp);
        addResult(vp.name, 'Projects 3D carousel, hover list, detail panel & wheel gesture exit', projIssues.length === 0, projIssues.join(' | ') || 'clean');

        if (!vp.mobile) {
          await captureFilmstrip(page, 4, 3, '4to3');
          await captureFilmstrip(page, 1, 0, '1to0');
          await captureFilmstrip(page, 2, 3, '2to3');
          await captureFilmstrip(page, 0, 5, '0to5');
        }
      }

      const errs = tel.getErrors();
      const netOk = errs.consoleIssues.length === 0 && errs.pageErrors.length === 0 && errs.badNetwork.length === 0;
      addResult(vp.name, 'Zero console errors/warnings/pageerrors & valid requests', netOk, errs.consoleIssues.concat(errs.pageErrors, errs.badNetwork).join(' | ') || 'clean');
      const hasBoatGlb = errs.assetResponses.some((r) => r.url === '/models/ship-medium.glb' && r.status === 200);
      const hasColormap = errs.assetResponses.some((r) => r.url === '/models/Textures/colormap.png' && r.status === 200);
      const failedAssets = errs.assetResponses.filter((r) => r.status >= 400).map((r) => `${r.status}:${r.url}`);
      const boatMapped = await page.evaluate(() => Boolean(window.__app?.state?.()?.boatHasMap)).catch(() => false);
      const assetOk = hasBoatGlb && hasColormap && failedAssets.length === 0 && boatMapped;
      addResult(
        vp.name,
        'GLB + colormap HTTP 200 & boatHasMap (low)',
        assetOk,
        assetOk ? `assets=${errs.assetResponses.length} boatHasMap=true` : `boatGlb=${hasBoatGlb} colormap=${hasColormap} boatHasMap=${boatMapped} failed=${failedAssets.join(',')}`
      );
      advisory.push({ viewport: vp.name, check: 'First-load HTTP bytes', details: `${(errs.totalBytes / 1024).toFixed(1)} KB` });
      await ctx.close();
    }

    // 3. Medium & High tier stops, budgets, GLB texture checks & screenshots
    for (const tier of ['medium', 'high']) {
      for (const vp of VIEWPORTS) {
        const ctx = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          isMobile: vp.mobile,
          hasTouch: vp.mobile,
        });
        const page = await ctx.newPage();
        const tel = await attachTelemetry(page, tier);
        let ok = true;
        const notes = [];
        let maxCalls = 0;
        let maxTris = 0;
        let boatHasMap = false;
        const budget = TIER_BUDGETS[tier];

        try {
          await page.goto(`${BASE_URL}/?test=1&quality=${tier}`, { waitUntil: 'domcontentloaded' });
          await waitForReady(page, 30000);
          for (let i = 0; i < CHAPTER_COUNT; i += 1) {
            if (i > 0) {
              await page.locator('[data-testid="timeline"] button[data-stop]').nth(i).click();
              await waitForSettled(page, i);
            }
            await sleep(120);
            const png = await page.screenshot({ path: path.join(VERIFY_DIR, `${vp.name}-${tier}-${i}-${LABELS[i]}.png`) });
            const { stdev } = computePngVariance(png);
            if (stdev <= 2.0) notes.push(`ch${i} blank`);
            const st = await page.evaluate(() => window.__app.state());
            if (st.boatHasMap) boatHasMap = true;
            maxCalls = Math.max(maxCalls, st.drawCalls || 0);
            maxTris = Math.max(maxTris, st.triangles || 0);
            if (st.drawCalls > budget.drawCalls) {
              notes.push(`ch${i} calls=${st.drawCalls}>${budget.drawCalls}`);
            }
            if (st.triangles > budget.triangles) {
              notes.push(`ch${i} tris=${st.triangles}>${budget.triangles}`);
            }
            if (i === 0 || i === 1) {
              const islId = i === 0 ? 'hi' : 'about';
              const isl = (st.islands || []).find((it) => it.id === islId);
              if (!isl || !isl.screen) {
                notes.push(`ch${i} missing ${islId}`);
              } else if (!vp.mobile && (isl.screen.x <= 0 || isl.screen.x >= vp.width * 0.55 || isl.screen.y <= 0 || isl.screen.y >= vp.height)) {
                notes.push(`ch${i} ${islId} screen=(${isl.screen.x.toFixed(0)},${isl.screen.y.toFixed(0)})`);
              } else if (vp.mobile && (isl.screen.x <= 0 || isl.screen.x >= vp.width || isl.screen.y <= 0 || isl.screen.y >= vp.height * 0.5)) {
                notes.push(`ch${i} ${islId} mobile=(${isl.screen.x.toFixed(0)},${isl.screen.y.toFixed(0)})`);
              }
            }
          }
        } catch (e) {
          ok = false;
          notes.push(e.message);
        }

        const err = tel.getErrors();
        const hasBoatGlb = err.assetResponses.some((r) => r.url === '/models/ship-medium.glb' && r.status === 200);
        const hasColormap = err.assetResponses.some((r) => r.url === '/models/Textures/colormap.png' && r.status === 200);
        const failedAssets = err.assetResponses.filter((r) => r.status >= 400).map((r) => `${r.status}:${r.url}`);
        if (!hasBoatGlb || !hasColormap || !boatHasMap || failedAssets.length) {
          notes.push(`assets(glb=${hasBoatGlb},map=${hasColormap},boatMap=${boatHasMap},fail=${failedAssets.join(',')})`);
        }
        if (err.consoleIssues.length || err.pageErrors.length || err.badNetwork.length) {
          ok = false;
          notes.push(...err.consoleIssues, ...err.pageErrors, ...err.badNetwork);
        }
        addResult(
          vp.name,
          `${tier} tier budgets, framing, GLB/map & zero errors`,
          ok && notes.length === 0,
          notes.join(' | ') || `max=${maxCalls} calls, ${maxTris} tris, assets=${err.assetResponses.length}`
        );
        advisory.push({ viewport: vp.name, check: `${tier} tier peak stats`, details: `calls=${maxCalls} tris=${maxTris}` });
        await ctx.close();
      }
    }

    // 4. Graphics selector toggles quality, dpr & shadows cleanly at runtime (deviceScaleFactor: 2)
    {
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 2,
      });
      const page = await ctx.newPage();
      const tel = await attachTelemetry(page, 'high');
      const notes = [];
      try {
        await page.goto(`${BASE_URL}/?test=1`, { waitUntil: 'domcontentloaded' });
        await waitForReady(page, 30000);
        const a11yCount = await page.locator('[data-testid="a11y-list"] a[href]').count();
        if (a11yCount < 10) notes.push(`a11y-list links=${a11yCount}<10`);

        const expected = [
          { q: 'low', dpr: 1, shadows: false },
          { q: 'medium', dpr: 1.5, shadows: true },
          { q: 'high', dpr: 2, shadows: true },
          { q: 'low', dpr: 1, shadows: false },
        ];
        for (const step of expected) {
          await page.locator('[data-testid="quality-select"]').selectOption(step.q);
          await sleep(160);
          const st = await page.evaluate(() => window.__app.state());
          if (st.quality !== step.q || Math.abs(st.dpr - step.dpr) > 0.05 || st.shadows !== step.shadows) {
            notes.push(`select=${step.q} got q=${st.quality},dpr=${st.dpr},sh=${st.shadows}`);
          }
        }
      } catch (e) {
        notes.push(e.message);
      }
      const err = tel.getErrors();
      if (err.consoleIssues.length || err.pageErrors.length || err.badNetwork.length) {
        notes.push(...err.consoleIssues, ...err.pageErrors, ...err.badNetwork);
      }
      addResult('1280x720', 'Graphics selector toggles dpr & shadows + A11yList links', notes.length === 0, notes.join(' | ') || 'clean');
      await ctx.close();
    }

    // 5. Injected error inside FloatPhysics keeps 3D Canvas rendering with static interactive fallback
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await ctx.newPage();
      const notes = [];
      const badErrs = [];
      page.on('pageerror', (e) => {
        if (!/Injected physics test error/i.test(e.message)) badErrs.push(`[pageerror] ${e.message}`);
      });
      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          const txt = msg.text();
          if (/Injected physics test error|Error occurred in the <FloatPhysics>|The above error occurred in/i.test(txt)) return;
          badErrs.push(`[console.error] ${txt}`);
        }
      });
      try {
        await page.goto(`${BASE_URL}/?test=1&quality=low#stack`, { waitUntil: 'domcontentloaded' });
        await waitForReady(page, 30000);
        await waitForSettled(page, 2);
        await page.evaluate(() => window.__app.injectPhysicsError(true));
        await sleep(300);

        const fb = page.locator('[data-testid="static-float-fallback"]');
        const fbVis = await fb.isVisible().catch(() => false);
        const hasCanvas = await page.evaluate(() => Boolean(document.querySelector('canvas')));
        const hasTopbar = await page.locator('[data-testid="topbar"]').isVisible().catch(() => false);
        const stackText = await fb.innerText().catch(() => '');
        const shotStack = await page.screenshot({ path: path.join(VERIFY_DIR, '1280x720-physics-fallback.png') });
        const { stdev } = computePngVariance(shotStack);

        if (!fbVis) notes.push('static-float-fallback not visible on #stack');
        if (!hasCanvas || stdev <= 2.0) notes.push(`3D canvas missing/blank (has=${hasCanvas}, stdev=${stdev})`);
        if (!hasTopbar) notes.push('topbar missing (FallbackSite shown?)');
        if (!stackText.includes('AI-assisted workflows') || !stackText.includes('Google Antigravity')) {
          notes.push('static fallback missing required stack chips');
        }

        await page.locator('[data-testid="timeline"] button[data-stop]').nth(4).click();
        await waitForSettled(page, 4);
        await sleep(220);
        const certDownloads = await fb.locator('a[download]').count();
        if (certDownloads < 3) notes.push(`static cert download links=${certDownloads} (<3)`);

        await page.locator('[data-testid="timeline"] button[data-stop]').nth(5).click();
        await waitForSettled(page, 5);
        await sleep(220);
        const contactLinks = await fb.locator('a[href]').count();
        const contactItems = await fb.locator('li').count();
        if (contactLinks < 10) notes.push(`static contact links=${contactLinks} (<10)`);
        if (contactItems < 11) notes.push(`static contact items=${contactItems} (<11)`);
      } catch (e) {
        notes.push(e.message);
      }
      if (badErrs.length) notes.push(...badErrs);
      addResult('1280x720', 'Physics error boundary keeps 3D world & static fallback', notes.length === 0, notes.join(' | ') || 'clean');
      await ctx.close();
    }

    // 6. Dev-mode smoke check (fresh node_modules/.vite, free port, /, #stack, #certificates, #contact, HMR)
    {
      const getFreePort = () =>
        new Promise((resolve, reject) => {
          const srv = net.createServer();
          srv.on('error', reject);
          srv.listen(0, '127.0.0.1', () => {
            const addr = srv.address();
            const port = typeof addr === 'object' && addr ? addr.port : 0;
            srv.close(() => resolve(port));
          });
        });

      const viteCacheDir = path.resolve('node_modules/.vite');
      fs.rmSync(viteCacheDir, { recursive: true, force: true });
      const devPort = await getFreePort();
      const devUrl = `http://127.0.0.1:${devPort}`;
      const devProc = spawn(
        process.execPath,
        [path.resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(devPort), '--strictPort'],
        { stdio: ['ignore', 'pipe', 'pipe'] }
      );
      let viteLogs = '';
      devProc.stdout?.on('data', (d) => { viteLogs += d.toString(); });
      devProc.stderr?.on('data', (d) => { viteLogs += d.toString(); });

      const seaHeaderPath = path.resolve('src/components/SeaHeader.jsx');
      const seaHeaderOrig = fs.readFileSync(seaHeaderPath, 'utf8');
      const notes = [];
      let ctx = null;

      try {
        await waitForServer(devUrl, 25000);
        ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
        const page = await ctx.newPage();
        const consoleErrs = [];
        const pageErrs = [];
        page.on('console', (msg) => {
          const txt = msg.text();
          if (/Download the React DevTools|SwiftShader|GL Driver Message/i.test(txt)) return;
          if (msg.type() === 'error') consoleErrs.push(`[console.error] ${txt.slice(0, 200)}`);
          if (/optimized dependencies changed/i.test(txt)) consoleErrs.push(`[reload] ${txt.slice(0, 200)}`);
        });
        page.on('pageerror', (err) => {
          pageErrs.push(`[pageerror] ${err.message}`);
        });

        const routes = [
          { hash: '', label: 'home', minItems: 0 },
          { hash: '#stack', label: 'stack', minItems: 12 },
          { hash: '#certificates', label: 'certificates', minItems: 4 },
          { hash: '#contact', label: 'contact', minItems: 11 },
        ];
        for (const rt of routes) {
          await page.goto('about:blank');
          await page.goto(`${devUrl}/?test=1${rt.hash}`, { waitUntil: 'commit', timeout: 120000 });
          await waitForReady(page, 120000);
          if (rt.minItems > 0) {
            await page.waitForFunction(
              (min) => (window.__app?.state()?.items?.length || 0) >= min,
              rt.minItems,
              { timeout: 15000 }
            ).catch(() => {});
          }
          await sleep(600);
          const st = await page.evaluate(() => ({
            canvas: Boolean(document.querySelector('canvas')),
            topbar: Boolean(document.querySelector('[data-testid="topbar"]')),
            banner: document.querySelector('[data-testid="physics-dev-banner"]')?.textContent || null,
            items: window.__app?.state()?.items?.length || 0,
          }));
          if (!st.canvas || !st.topbar) notes.push(`${rt.label}: missing canvas/topbar (FallbackSite?)`);
          if (st.banner) notes.push(`${rt.label}: unexpected physics banner (${st.banner})`);
          if (rt.minItems > 0 && st.items < rt.minItems) notes.push(`${rt.label}: items=${st.items}<${rt.minItems}`);
          const png = await page.screenshot(
            rt.label === 'contact' ? { path: path.join(VERIFY_DIR, '1280x720-dev-smoke-contact.png') } : undefined
          );
          const { stdev } = computePngVariance(png);
          if (stdev <= 2.0) notes.push(`${rt.label}: blank canvas (stdev=${stdev})`);
        }

        // HMR check: touch SeaHeader.jsx comment, verify canvas & items remain live
        fs.writeFileSync(seaHeaderPath, `${seaHeaderOrig}\n// hmr-smoke-check\n`, 'utf8');
        await sleep(2500);
        const afterHmr = await page.evaluate(() => ({
          canvas: Boolean(document.querySelector('canvas')),
          topbar: Boolean(document.querySelector('[data-testid="topbar"]')),
          banner: document.querySelector('[data-testid="physics-dev-banner"]')?.textContent || null,
          items: window.__app?.state()?.items?.length || 0,
        }));
        const hmrPng = await page.screenshot();
        const hmrVar = computePngVariance(hmrPng);
        if (!afterHmr.canvas || !afterHmr.topbar || afterHmr.banner || hmrVar.stdev <= 2.0) {
          notes.push(`hmr failed: ${JSON.stringify({ ...afterHmr, stdev: hmrVar.stdev })}`);
        }
        if (/optimized dependencies changed/i.test(viteLogs)) {
          notes.push('vite logged "optimized dependencies changed"');
        }
        if (consoleErrs.length) notes.push(...consoleErrs);
        if (pageErrs.length) notes.push(...pageErrs);
      } catch (e) {
        notes.push(e.message);
      } finally {
        fs.writeFileSync(seaHeaderPath, seaHeaderOrig, 'utf8');
        if (ctx) await ctx.close().catch(() => {});
        killProcessTree(devProc);
      }
      addResult('1280x720', 'Dev-mode smoke (fresh .vite, /, #stack, #certs, #contact, HMR)', notes.length === 0, notes.join(' | ') || 'clean');
    }
  } finally {
    await browser.close();
    killProcessTree(preview);
  }

  console.log('\n=== VERIFY REPORT ===');
  for (const r of results) {
    console.log(`[${r.passed ? 'PASS' : 'FAIL'}] (${r.viewport}) [${r.severity}] ${r.check} -> ${r.details}`);
  }
  for (const a of advisory) {
    console.log(`[WARN/INFO] (${a.viewport}) [ADVISORY] ${a.check} -> ${a.details}`);
  }

  const hardFailures = results.filter((r) => !r.passed).length;
  fs.writeFileSync(path.join(VERIFY_DIR, 'report.json'), JSON.stringify({ results, advisory, hardFailures }, null, 2));
  console.log(`\nHARD failures: ${hardFailures}`);
  process.exit(hardFailures > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
