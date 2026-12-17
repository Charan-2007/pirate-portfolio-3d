import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;
const VERIFY_DIR = path.resolve('verify');
const LABELS = ['hi', 'about', 'stack', 'projects', 'certificates', 'contact'];
const CHAPTER_COUNT = 6;
const VIEWPORTS = [
  { name: '1280x720', width: 1280, height: 720 },
  { name: '390x844', width: 390, height: 844 },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(url, timeoutMs = 15000) {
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

function computeFrameStats(deltas) {
  if (!deltas || deltas.length === 0) {
    return { count: 0, p50: 0, p95: 0, max: 0, over33: 0, over100: 0 };
  }
  const sorted = [...deltas].sort((a, b) => a - b);
  const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))];
  return {
    count: deltas.length,
    p50: Number(pick(0.5).toFixed(2)),
    p95: Number(pick(0.95).toFixed(2)),
    max: Number(sorted[sorted.length - 1].toFixed(2)),
    over33: deltas.filter((d) => d > 33).length,
    over100: deltas.filter((d) => d > 100).length,
  };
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

async function waitForSettled(page, expectedChapter, timeout = 6500) {
  await page.waitForFunction(
    (exp) => {
      const stage = document.querySelector('[data-stage]');
      if (!stage) return false;
      return (
        stage.getAttribute('data-locked') === 'false' &&
        Number(stage.getAttribute('data-chapter')) === exp
      );
    },
    expectedChapter,
    { timeout }
  );
  await sleep(500);
}

async function waitForUnlocked(page, timeout = 5500) {
  await page.waitForFunction(
    () => {
      const stage = document.querySelector('[data-stage]');
      return stage && stage.getAttribute('data-locked') === 'false';
    },
    null,
    { timeout }
  );
}

async function runBoatAndLayoutChecks(page, chapterIdx, viewport) {
  return page.evaluate(
    ({ chapterIdx, vw, vh }) => {
      const issues = [];
      const docEl = document.documentElement;
      if (docEl.scrollWidth !== docEl.clientWidth || docEl.scrollHeight !== docEl.clientHeight) {
        issues.push(
          `Page overflow: scroll(${docEl.scrollWidth}x${docEl.scrollHeight}) != client(${docEl.clientWidth}x${docEl.clientHeight})`
        );
      }

      const boat = document.querySelector('[data-testid="boat"]');
      const timeline = document.querySelector('[data-testid="timeline"]');
      const topbar = document.querySelector('[data-testid="topbar"]');
      const card = document.querySelector('[data-testid="card"]');

      const rectsIntersect = (a, b) =>
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

      if (!boat) {
        issues.push('Boat element missing');
      } else {
        const br = boat.getBoundingClientRect();
        if (br.left < 0 || br.top < 0 || br.right > vw || br.bottom > vh) {
          issues.push(
            `Boat outside viewport: (${br.left.toFixed(1)}, ${br.top.toFixed(1)}, ${br.right.toFixed(1)}, ${br.bottom.toFixed(1)})`
          );
        }

        const anchorX = br.left + br.width * 0.5;
        const anchorY = br.top + br.height * 0.8;
        const sandPaths = document.querySelectorAll('[data-sand]');
        for (const p of sandPaths) {
          if (getComputedStyle(p).visibility === 'hidden') continue;
          const sr = p.getBoundingClientRect();
          if (sr.right < br.left || sr.left > br.right || sr.bottom < br.top || sr.top > br.bottom) {
            continue;
          }
          const svg = p.ownerSVGElement;
          const ctm = p.getScreenCTM();
          if (svg && ctm) {
            const pt = svg.createSVGPoint();
            pt.x = anchorX;
            pt.y = anchorY;
            const localPt = pt.matrixTransform(ctm.inverse());
            if (p.isPointInFill(localPt)) {
              issues.push(`Boat anchor inside sand path: ${p.getAttribute('data-sand')}`);
            }
          }
        }

        if (timeline && rectsIntersect(br, timeline.getBoundingClientRect())) {
          issues.push('Boat intersects timeline');
        }
        if (topbar && rectsIntersect(br, topbar.getBoundingClientRect())) {
          issues.push('Boat intersects topbar');
        }
        if (card && rectsIntersect(br, card.getBoundingClientRect())) {
          issues.push('Boat intersects card');
        }
      }

      const isIslandChapter = chapterIdx === 0 || chapterIdx === 1 || chapterIdx === 3;
      if (isIslandChapter) {
        if (!card) {
          issues.push(`Expected card on island chapter ${chapterIdx}`);
        } else {
          const cr = card.getBoundingClientRect();
          if (cr.left < 0 || cr.top < 0 || cr.right > vw || cr.bottom > vh) {
            issues.push(
              `Card outside viewport: (${cr.left.toFixed(1)}, ${cr.top.toFixed(1)}, ${cr.right.toFixed(1)}, ${cr.bottom.toFixed(1)})`
            );
          }
          if (vw >= 768) {
            const islandId = ['hi', 'about', 'stack', 'projects', 'certificates', 'contact'][
              chapterIdx
            ];
            const sand = document.querySelector(`[data-sand="${islandId}"]`);
            if (sand) {
              const sr = sand.getBoundingClientRect();
              if (rectsIntersect(sr, cr)) {
                issues.push(`Island ${islandId} sand overlaps card on desktop`);
              }
            }
          }
        }
      } else if (card) {
        issues.push(`Sea chapter ${chapterIdx} should not render ChapterCard`);
      }

      return issues;
    },
    { chapterIdx, vw: viewport.width, vh: viewport.height }
  );
}

async function sampleTransitionMetrics(page, fromIdx, toIdx, vw) {
  const startState = await page.evaluate(() => {
    const boat = document.querySelector('[data-testid="boat"]');
    let wx = 0;
    let wy = 0;
    if (boat) {
      const m = new DOMMatrix(getComputedStyle(boat).transform);
      wx = m.m41;
      wy = m.m42;
    }
    return { wx, wy };
  });

  await page.evaluate(() => {
    window.__tSamples = [];
    window.__samplingT = true;
    const sample = () => {
      const boat = document.querySelector('[data-testid="boat"]');
      const worldEl = Array.from(document.querySelectorAll('div')).find(
        (d) => d.style.width === '9600px'
      );
      if (boat && worldEl) {
        const br = boat.getBoundingClientRect();
        const bm = new DOMMatrix(getComputedStyle(boat).transform);
        const flipEl = boat.firstElementChild;
        const fm = flipEl ? new DOMMatrix(getComputedStyle(flipEl).transform) : null;
        const wm = new DOMMatrix(getComputedStyle(worldEl).transform);
        const wmScale = wm.a || 1;
        const camTx = wm.m41;

        const islands = Array.from(document.querySelectorAll('[data-island]'))
          .filter((el) => getComputedStyle(el).visibility !== 'hidden')
          .map((el) => {
            const ir = el.getBoundingClientRect();
            return {
              id: el.getAttribute('data-island'),
              cx: ir.left + ir.width * 0.5,
              cy: ir.top + ir.height * 0.5,
            };
          });

        let sandHit = null;
        const anchorX = br.left + br.width * 0.5;
        const anchorY = br.top + br.height * 0.8;
        const sandPaths = document.querySelectorAll('[data-sand]');
        for (const p of sandPaths) {
          if (getComputedStyle(p).visibility === 'hidden') continue;
          const sr = p.getBoundingClientRect();
          if (sr.right < br.left || sr.left > br.right || sr.bottom < br.top || sr.top > br.bottom) {
            continue;
          }
          const svg = p.ownerSVGElement;
          const ctm = p.getScreenCTM();
          if (svg && ctm) {
            const pt = svg.createSVGPoint();
            pt.x = anchorX;
            pt.y = anchorY;
            const localPt = pt.matrixTransform(ctm.inverse());
            if (p.isPointInFill(localPt)) {
              sandHit = p.getAttribute('data-sand');
            }
          }
        }

        window.__tSamples.push({
          t: performance.now(),
          wx: bm.m41,
          wy: bm.m42,
          sx: br.left + br.width * 0.5,
          sy: br.top + br.height * 0.5,
          scaleX: fm ? fm.a : 1,
          camTx,
          wmScale,
          islands,
          sandHit,
        });
      }
      if (window.__samplingT) {
        requestAnimationFrame(sample);
      }
    };
    requestAnimationFrame(sample);
  });

  const timelineBtns = page.locator('[data-testid="timeline"] button');
  await timelineBtns.nth(toIdx).click();
  await waitForSettled(page, toIdx);

  const samples = await page.evaluate(() => {
    window.__samplingT = false;
    return window.__tSamples || [];
  });

  const hardIssues = [];
  if (samples.length < 5) {
    hardIssues.push(`Too few samples (${samples.length})`);
    return {
      hardIssues,
      advisory: { maxStepPx: 0, peakSpeed: 0, startPct: 0, endPct: 0, maxIslandSpeed: 0 },
    };
  }

  const startDist = Math.hypot(samples[0].wx - startState.wx, samples[0].wy - startState.wy);
  if (startDist > 30) {
    hardIssues.push(`Boat teleported at t=0 by ${startDist.toFixed(1)}px`);
  }

  const sandHits = samples.filter((s) => s.sandHit).map((s) => s.sandHit);
  if (sandHits.length > 0) {
    hardIssues.push(`Sand hit: ${[...new Set(sandHits)].join(',')}`);
  }

  let maxStepPx = 0;
  const speeds = [];
  const boatScreenSteps = [];
  const camSteps = [];
  const dirSign = toIdx > fromIdx ? 1 : -1;
  let rightDirCount = 0;
  let movingCount = 0;
  let flipErrors = 0;

  const isFromSea = fromIdx === 2 || fromIdx === 4 || fromIdx === 5;
  const isToSea = toIdx === 2 || toIdx === 4 || toIdx === 5;
  const startAx = isFromSea ? vw * 0.5 : vw >= 768 ? vw * 0.36 : vw * 0.5;
  const endAx = isToSea ? vw * 0.5 : vw >= 768 ? vw * 0.36 : vw * 0.5;

  for (let i = 1; i < samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i];
    const dt = Math.max(0.004, (b.t - a.t) / 1000);
    const stepPx = Math.hypot(b.sx - a.sx, b.sy - a.sy);
    if (stepPx > maxStepPx) maxStepPx = stepPx;
    speeds.push({ t: (b.t - samples[0].t) / 1000, speed: stepPx / dt });
    boatScreenSteps.push(stepPx);

    const dwx = b.wx - a.wx;
    if (Math.abs(dwx) > 0.25) {
      movingCount += 1;
      if (Math.sign(dwx) === dirSign) rightDirCount += 1;
      if (dirSign < 0 && b.scaleX >= 0) flipErrors += 1;
    }

    const pPrev = (i - 1) / (samples.length - 1);
    const pCur = i / (samples.length - 1);
    const axPrev = startAx + (endAx - startAx) * pPrev;
    const axCur = startAx + (endAx - startAx) * pCur;
    const fxPrev = (axPrev - a.camTx) / (a.wmScale || 1);
    const fxCur = (axCur - b.camTx) / (b.wmScale || 1);
    camSteps.push(Math.abs(fxCur - fxPrev));
  }

  // Local teleport detector in middle 80%: speed[i] > 3 * max(speed[i-1], speed[i+1]) AND step > 90px
  const boatVel = [];
  const boatSteps = [];
  const camVel = [];
  const camStepsRaw = [];
  for (let i = 1; i < samples.length; i += 1) {
    const dt = Math.max(0.008, (samples[i].t - samples[i - 1].t) / 1000);
    const bStep = boatScreenSteps[i - 1];
    const cStep = camSteps[i - 1];
    boatSteps.push(bStep);
    boatVel.push(bStep / dt);
    camStepsRaw.push(cStep);
    camVel.push(cStep / dt);
  }
  const midStart = Math.max(1, Math.floor(boatVel.length * 0.1));
  const midEnd = Math.min(boatVel.length - 1, Math.ceil(boatVel.length * 0.9));
  for (let i = midStart; i < midEnd; i += 1) {
    const bPrevNext = Math.max(boatVel[i - 1], boatVel[i + 1]);
    if (boatSteps[i] > 90 && bPrevNext > 0 && boatVel[i] > 3 * bPrevNext) {
      hardIssues.push(
        `Boat teleport at frame ${i}: ${boatVel[i].toFixed(0)}px/s > 3x neighbors, step=${boatSteps[i].toFixed(1)}px`
      );
      break;
    }
    const cPrevNext = Math.max(camVel[i - 1], camVel[i + 1]);
    if (camStepsRaw[i] > 90 && cPrevNext > 0 && camVel[i] > 3 * cPrevNext) {
      hardIssues.push(
        `Camera teleport at frame ${i}: ${camVel[i].toFixed(0)}px/s > 3x neighbors, step=${camStepsRaw[i].toFixed(1)}px`
      );
      break;
    }
  }

  if (movingCount > 0 && rightDirCount / movingCount < 0.85) {
    hardIssues.push(`Wrong X direction (${rightDirCount}/${movingCount})`);
  }
  if (flipErrors > Math.max(2, movingCount * 0.15)) {
    hardIssues.push(`Boat not flipped moving left (${flipErrors} frames)`);
  }

  // Camera focus monotonicity
  let camBackwardViolations = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const pPrev = (i - 1) / (samples.length - 1);
    const pCur = i / (samples.length - 1);
    const axPrev = startAx + (endAx - startAx) * pPrev;
    const axCur = startAx + (endAx - startAx) * pCur;
    const fxPrev = (axPrev - samples[i - 1].camTx) / (samples[i - 1].wmScale || 1);
    const fxCur = (axCur - samples[i].camTx) / (samples[i].wmScale || 1);
    const dfx = fxCur - fxPrev;
    if (dirSign > 0 && dfx < -25) camBackwardViolations += 1;
    if (dirSign < 0 && dfx > 25) camBackwardViolations += 1;
  }
  if (camBackwardViolations > 2) {
    hardIssues.push(`Camera focus non-monotonic (${camBackwardViolations} reversals)`);
  }

  const totalDur = Math.max(0.1, (samples[samples.length - 1].t - samples[0].t) / 1000);
  const peakSpeed = Math.max(...speeds.map((x) => x.speed), 1);
  const first10 = speeds.filter((x) => x.t <= totalDur * 0.1);
  const last10 = speeds.filter((x) => x.t >= totalDur * 0.9);
  const avg = (arr) => (arr.length ? arr.reduce((acc, v) => acc + v.speed, 0) / arr.length : 0);

  return {
    hardIssues,
    advisory: {
      maxStepPx: Number(maxStepPx.toFixed(1)),
      peakSpeed: Number(peakSpeed.toFixed(0)),
      startPct: Math.round((avg(first10) / peakSpeed) * 100),
      endPct: Math.round((avg(last10) / peakSpeed) * 100),
    },
  };
}

async function captureFilmstrip(page, fromIdx, toIdx) {
  const timelineBtns = page.locator('[data-testid="timeline"] button');
  await timelineBtns.nth(fromIdx).click();
  await waitForSettled(page, fromIdx);
  await timelineBtns.nth(toIdx).click();
  const dur = 1800;
  for (let n = 1; n <= 8; n += 1) {
    await sleep(Math.round(dur / 8));
    await page.screenshot({
      path: path.join(VERIFY_DIR, `filmstrip-${fromIdx}to${toIdx}-${n}.png`),
    });
  }
  await waitForSettled(page, toIdx);
}

async function measureTransitionFrames(page, keyPress, expectedChapter) {
  await page.evaluate(() => {
    window.__frameDeltas = [];
    window.__measuringFrames = true;
    let last = performance.now();
    const tick = (now) => {
      window.__frameDeltas.push(now - last);
      last = now;
      if (window.__measuringFrames) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  });

  await page.keyboard.press(keyPress);
  await waitForSettled(page, expectedChapter);

  const deltas = await page.evaluate(() => {
    window.__measuringFrames = false;
    return (window.__frameDeltas || []).slice(1);
  });
  return computeFrameStats(deltas);
}

async function checkFloatingItems(page, selector, labelSelector, vw, vh) {
  return page.evaluate(
    ({ selector, labelSelector, vw, vh }) => {
      const errs = [];
      const els = Array.from(document.querySelectorAll(selector));
      if (els.length === 0) return { errs: [`No ${selector} found`], boxes: [] };

      const playTop = 88;
      const playBottom = vh - 76;
      const playLeft = 12;
      const playRight = vw - 12;
      const titleRect = document.querySelector(labelSelector)?.getBoundingClientRect();
      const topbarRect = document.querySelector('[data-testid="topbar"]')?.getBoundingClientRect();
      const timelineRect = document.querySelector('[data-testid="timeline"]')?.getBoundingClientRect();
      const rectsIntersect = (a, b) =>
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

      const boxes = els.map((el) => {
        const b = el.getBoundingClientRect();
        const tf = getComputedStyle(el).transform;
        let deg = 0;
        if (tf && tf !== 'none') {
          const m = new DOMMatrix(tf);
          deg = (Math.atan2(m.b, m.a) * 180) / Math.PI;
        }
        return { el, b, deg, cx: b.left + b.width / 2, cy: b.top + b.height / 2 };
      });

      for (let i = 0; i < boxes.length; i += 1) {
        const { el, b, deg, cx, cy } = boxes[i];
        if (b.left < playLeft || b.right > playRight || b.top < playTop || b.bottom > playBottom) {
          errs.push(`${selector}[${i}] outside play area`);
        }
        if (Math.abs(deg) > 12) {
          errs.push(`${selector}[${i}] rotation ${deg.toFixed(1)}deg > +/-12deg`);
        }
        if (titleRect && rectsIntersect(b, titleRect)) errs.push(`${selector}[${i}] overlaps title`);
        if (topbarRect && rectsIntersect(b, topbarRect)) errs.push(`${selector}[${i}] overlaps topbar`);
        if (timelineRect && rectsIntersect(b, timelineRect)) errs.push(`${selector}[${i}] overlaps timeline`);
        for (let j = i + 1; j < boxes.length; j += 1) {
          if (rectsIntersect(b, boxes[j].b)) {
            errs.push(`${selector}[${i}] & [${j}] overlap`);
          }
        }
        if (el.tagName === 'A') {
          const hit = document.elementFromPoint(cx, cy);
          if (!hit || !el.contains(hit)) {
            errs.push(`${selector}[${i}] center elementFromPoint not inside <a>`);
          }
        }
      }

      return {
        errs,
        centers: boxes.map((x) => ({ x: x.cx, y: x.cy })),
      };
    },
    { selector, labelSelector, vw, vh }
  );
}

async function runPhysicsChecks(page, context, viewport) {
  const timelineBtns = page.locator('[data-testid="timeline"] button');
  const hardIssues = [];
  const advisoryWarnings = [];

  // 1. Stack (ch 2)
  await timelineBtns.nth(2).click();
  await waitForSettled(page, 2);
  await sleep(4000);
  await page.screenshot({
    path: path.join(VERIFY_DIR, `${viewport.name}-2-stack-settled.png`),
  });

  const stackRes = await checkFloatingItems(
    page,
    '[data-chip]',
    '[data-sea-label="stack"]',
    viewport.width,
    viewport.height
  );
  hardIssues.push(...stackRes.errs);

  // Throw chip: start outside 90px repel radius, let speed decay, then approach < 80px/s
  if (stackRes.centers?.[2]) {
    const sx = stackRes.centers[2].x;
    const sy = stackRes.centers[2].y;
    const startX = Math.max(10, sx - 110);
    await page.mouse.move(startX, sy);
    await sleep(250);
    for (let k = 1; k <= 11; k += 1) {
      await page.mouse.move(startX + k * 10, sy);
      await sleep(150);
    }
    const grabBox = await page.locator('[data-chip]').nth(2).boundingBox();
    const gx = grabBox ? grabBox.x + grabBox.width / 2 : sx;
    const gy = grabBox ? grabBox.y + grabBox.height / 2 : sy;
    await page.mouse.move(gx, gy);
    await page.mouse.down();
    for (let s = 1; s <= 8; s += 1) {
      await page.mouse.move(gx + s * 22, gy + s * 6);
      await sleep(8);
    }
    await page.mouse.up();
    const relBox = await page.locator('[data-chip]').nth(2).boundingBox();
    await sleep(500);
    const postBox = await page.locator('[data-chip]').nth(2).boundingBox();
    const chAfter = await page.evaluate(() =>
      Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter'))
    );
    if (chAfter !== 2) hardIssues.push(`Chip drag changed chapter to ${chAfter}`);
    if (relBox && postBox) {
      const glide = Math.hypot(postBox.x - relBox.x, postBox.y - relBox.y);
      if (glide < 80) advisoryWarnings.push(`chipGlide=${glide.toFixed(1)}px (<80)`);
    }
  }

  // 2. Certificates (ch 4)
  await timelineBtns.nth(4).click();
  await waitForSettled(page, 4);
  await sleep(4000);
  await page.screenshot({
    path: path.join(VERIFY_DIR, `${viewport.name}-4-certificates-settled.png`),
  });

  const certRes = await checkFloatingItems(
    page,
    '[data-cert]',
    '[data-sea-label="certificates"]',
    viewport.width,
    viewport.height
  );
  hardIssues.push(...certRes.errs);

  if (certRes.centers?.[0]) {
    const { x, y } = certRes.centers[0];
    await page.evaluate(() => {
      window.__certClick = null;
      const el = document.querySelectorAll('[data-cert]')[0];
      if (el) {
        el.addEventListener(
          'click',
          (e) => {
            window.__certClick = { defaultPrevented: e.defaultPrevented, href: el.getAttribute('href') };
          },
          { once: true }
        );
      }
    });
    const [newPage] = await Promise.all([
      context.waitForEvent('page', { timeout: 3000 }).catch(() => null),
      page.mouse.click(x, y),
    ]);
    const clickDiag = await page.evaluate(() => window.__certClick);
    if (!newPage && !(clickDiag && !clickDiag.defaultPrevented && clickDiag.href)) {
      hardIssues.push('Plain click on Certificate card did not open link');
    } else if (newPage) {
      await newPage.close();
    }

    let openedOnDrag = false;
    const onPage = () => {
      openedOnDrag = true;
    };
    context.on('page', onPage);
    const cBox = await page.locator('[data-cert]').first().boundingBox();
    if (cBox) {
      const sx = cBox.x + cBox.width / 2;
      const sy = cBox.y + cBox.height / 2;
      await page.mouse.move(sx, sy);
      await page.mouse.down();
      for (let s = 1; s <= 8; s += 1) {
        await page.mouse.move(sx + s * 22, sy + s * 6);
        await sleep(8);
      }
      await page.mouse.up();
      await sleep(150);
    }
    context.off('page', onPage);
    const chAfterCertDrag = await page.evaluate(() =>
      Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter'))
    );
    if (openedOnDrag) hardIssues.push('Dragged certificate opened link');
    if (chAfterCertDrag !== 4) hardIssues.push(`Cert drag changed chapter to ${chAfterCertDrag}`);
  }

  // 3. Contact (ch 5)
  await timelineBtns.nth(5).click();
  await waitForSettled(page, 5);
  await sleep(4000);
  await page.screenshot({
    path: path.join(VERIFY_DIR, `${viewport.name}-5-contact-settled.png`),
  });

  const contactRes = await checkFloatingItems(
    page,
    '[data-bubble]',
    '[data-sea-label="contact"]',
    viewport.width,
    viewport.height
  );
  hardIssues.push(...contactRes.errs);

  if (contactRes.centers?.[1]) {
    const { x, y } = contactRes.centers[1];
    await page.evaluate(() => {
      window.__ghClick = null;
      const el = document.querySelectorAll('[data-bubble]')[1];
      if (el) {
        el.addEventListener(
          'click',
          (e) => {
            window.__ghClick = { defaultPrevented: e.defaultPrevented, href: el.getAttribute('href') };
          },
          { once: true }
        );
      }
    });
    const [newPage] = await Promise.all([
      context.waitForEvent('page', { timeout: 3000 }).catch(() => null),
      page.mouse.click(x, y),
    ]);
    const clickDiag = await page.evaluate(() => window.__ghClick);
    if (!newPage && !(clickDiag && !clickDiag.defaultPrevented && clickDiag.href)) {
      hardIssues.push(`Plain click on GitHub bubble did not open link (${JSON.stringify(clickDiag)})`);
    } else if (newPage) {
      await newPage.close();
    }

    let popupOpenedOnDrag = false;
    const popupHandler = () => {
      popupOpenedOnDrag = true;
    };
    context.on('page', popupHandler);
    const ghBox = await page.locator('[data-bubble]').nth(1).boundingBox();
    if (ghBox) {
      const sx = ghBox.x + ghBox.width / 2;
      const sy = ghBox.y + ghBox.height / 2;
      await page.mouse.move(sx, sy);
      await page.mouse.down();
      for (let s = 1; s <= 8; s += 1) {
        await page.mouse.move(sx + s * 22, sy + s * 6);
        await sleep(8);
      }
      await page.mouse.up();
      await sleep(150);
    }
    context.off('page', popupHandler);
    const chAfterBubbleDrag = await page.evaluate(() =>
      Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter'))
    );
    if (popupOpenedOnDrag) hardIssues.push('Dragged bubble opened link');
    if (chAfterBubbleDrag !== 5) hardIssues.push(`Bubble drag changed chapter to ${chAfterBubbleDrag}`);
  }

  return { hardIssues, advisoryWarnings };
}

async function main() {
  fs.mkdirSync(VERIFY_DIR, { recursive: true });

  const results = [];
  const report = {
    note: 'Headless frame stats come from software rendering and are for before/after comparison only.',
    viewports: {},
  };
  const record = (viewportName, name, severity, passed, details = '') => {
    results.push({ viewport: viewportName, check: name, severity, passed, details });
  };

  const privacyHits = runPrivacyScan();
  record(
    'repo',
    'Privacy scan (src, public, index.html)',
    'HARD',
    privacyHits.length === 0,
    privacyHits.join(' | ') || 'clean'
  );

  console.log('Running vite build...');
  execSync('npm run build', { stdio: 'inherit' });

  console.log(`Starting vite preview on port ${PORT}...`);
  const previewProc = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['vite', 'preview', '--port', String(PORT), '--strictPort'],
    { stdio: 'pipe', shell: process.platform === 'win32' }
  );

  let browser;
  try {
    await waitForServer(BASE_URL);
    browser = await chromium.launch({ headless: true });

    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
      });
      const page = await context.newPage();

      const consoleErrors = [];
      const pageErrors = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await waitForSettled(page, 0);

      // HARD: Chapters 0..5, no overflow, boat & card layout
      const layoutIssues = [];
      for (let i = 0; i < CHAPTER_COUNT; i += 1) {
        if (i > 0) {
          await page.keyboard.press('ArrowRight');
          await waitForSettled(page, i);
        }
        await page.screenshot({
          path: path.join(VERIFY_DIR, `${vp.name}-${i}-${LABELS[i]}.png`),
        });
        const chIssues = await runBoatAndLayoutChecks(page, i, vp);
        for (const issue of chIssues) layoutIssues.push(`ch${i}: ${issue}`);
      }
      record(
        vp.name,
        'Chapters 0..5, no-overflow, boat & card layout',
        'HARD',
        layoutIssues.length === 0,
        layoutIssues.join(' | ')
      );

      // HARD + ADVISORY: Boat travel across all adjacent pairs + 0->5 & 5->0
      await page.locator('[data-testid="timeline"] button').nth(0).click();
      await waitForSettled(page, 0);

      const pairs = [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 4],
        [4, 3],
        [3, 2],
        [2, 1],
        [1, 0],
        [0, 5],
        [5, 0],
      ];
      const travelHardIssues = [];
      const travelAdv = [];
      for (const [fromI, toI] of pairs) {
        const res = await sampleTransitionMetrics(page, fromI, toI, vp.width);
        if (res.hardIssues.length > 0) {
          travelHardIssues.push(`${fromI}->${toI}: ${res.hardIssues.join(', ')}`);
        }
        travelAdv.push(
          `${fromI}->${toI}: start=${res.advisory.startPct}% end=${res.advisory.endPct}% step=${res.advisory.maxStepPx}px`
        );
      }
      record(
        vp.name,
        'Boat direction, sand & local teleport detector (all 12 pairs)',
        'HARD',
        travelHardIssues.length === 0,
        travelHardIssues.join(' | ') || 'clean'
      );
      record(
        vp.name,
        'Boat ease % & step px',
        'ADVISORY',
        true,
        travelAdv.slice(0, 5).join(' ; ')
      );

      if (vp.width >= 768) {
        await captureFilmstrip(page, 4, 3);
        await captureFilmstrip(page, 5, 4);
        await captureFilmstrip(page, 2, 3);
      }

      // HARD: Stuck-input stress test (5s failsafe)
      await page.keyboard.press('Home');
      await waitForSettled(page, 0);
      for (let k = 0; k < 10; k += 1) {
        await page.keyboard.press('ArrowRight');
        await sleep(25);
      }
      await sleep(2200);
      await waitForUnlocked(page, 5500);
      for (let k = 0; k < 10; k += 1) {
        await page.keyboard.press('ArrowLeft');
        await sleep(25);
      }
      await sleep(2200);
      await waitForUnlocked(page, 5500);
      for (let k = 0; k < 12; k += 1) {
        await page.keyboard.press(k % 2 === 0 ? 'ArrowRight' : 'ArrowLeft');
        await sleep(25);
      }
      await sleep(2200);
      await waitForUnlocked(page, 5500);
      record(vp.name, 'Stuck-input stress test', 'HARD', true, 'unlocked cleanly');

      // HARD: Wheel direction, #hero alias & /#certificates hash load
      await page.keyboard.press('Home');
      await waitForSettled(page, 0);
      await page.mouse.move(vp.width * 0.5, 160);
      await page.mouse.wheel(0, 120);
      await waitForSettled(page, 1);
      await sleep(200);
      await page.mouse.wheel(0, -120);
      await waitForSettled(page, 0);
      await page.goto(`${BASE_URL}/#hero`, { waitUntil: 'networkidle' });
      await waitForSettled(page, 0);
      await page.goto(`${BASE_URL}/#certificates`, { waitUntil: 'networkidle' });
      await waitForSettled(page, 4);
      const hashChapter = await page.evaluate(() =>
        Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter'))
      );
      record(
        vp.name,
        'Wheel direction, #hero alias & /#certificates hash load',
        'HARD',
        hashChapter === 4,
        `hashChapter=${hashChapter}`
      );

      // ADVISORY: Frame stats
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await waitForSettled(page, 0);
      const stats0to1 = await measureTransitionFrames(page, 'ArrowRight', 1);
      await page.locator('[data-testid="timeline"] button').nth(4).click();
      await waitForSettled(page, 4);
      const stats4to5 = await measureTransitionFrames(page, 'ArrowRight', 5);
      report.viewports[vp.name] = { frames0to1: stats0to1, frames4to5: stats4to5 };
      record(
        vp.name,
        'Frame stats (0->1 & 4->5)',
        'ADVISORY',
        true,
        `0->1 p50=${stats0to1.p50} p95=${stats0to1.p95} max=${stats0to1.max} | 4->5 p50=${stats4to5.p50} p95=${stats4to5.p95} max=${stats4to5.max}`
      );

      // HARD + ADVISORY: Physics checks (Stack, Certificates, Contact)
      const { hardIssues: physHard, advisoryWarnings: physAdv } = await runPhysicsChecks(
        page,
        context,
        vp
      );
      record(
        vp.name,
        'Physics Stack, Certificates & Contact checks',
        'HARD',
        physHard.length === 0,
        physHard.join(' | ') || 'clean'
      );
      if (physAdv.length > 0) {
        record(vp.name, 'Physics advisory (glide)', 'ADVISORY', true, physAdv.join(' | '));
      }

      // HARD: Console errors / pageerrors
      const errCount = consoleErrors.length + pageErrors.length;
      record(
        vp.name,
        'Zero console errors/pageerrors',
        'HARD',
        errCount === 0,
        errCount === 0
          ? 'clean'
          : `errors=${JSON.stringify(consoleErrors)} pageErrors=${JSON.stringify(pageErrors)}`
      );

      await context.close();
    }
  } finally {
    if (browser) await browser.close();
    killProcessTree(previewProc);
  }

  report.results = results;
  fs.writeFileSync(path.join(VERIFY_DIR, 'report.json'), JSON.stringify(report, null, 2));

  console.log('\n=== VERIFY REPORT ===');
  for (const r of results) {
    const tag = r.passed ? (r.severity === 'ADVISORY' ? 'WARN/INFO' : 'PASS') : 'FAIL';
    console.log(
      `[${tag}] (${r.viewport}) [${r.severity}] ${r.check}${r.details ? ` -> ${r.details}` : ''}`
    );
  }
  const hardFailures = results.filter((r) => r.severity === 'HARD' && !r.passed).length;
  console.log(`\nHARD failures: ${hardFailures}`);
  process.exit(hardFailures > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
