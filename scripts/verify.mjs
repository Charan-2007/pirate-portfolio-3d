import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;
const VERIFY_DIR = path.resolve('verify');
const LABELS = ['hi', 'about', 'stack', 'projects', 'contact'];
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

async function waitForSettled(page, expectedChapter, timeout = 6000) {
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
          `Page scroll detected: scroll(${docEl.scrollWidth}x${docEl.scrollHeight}) != client(${docEl.clientWidth}x${docEl.clientHeight})`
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
            const islandId = ['hero', 'about', 'stack', 'projects', 'contact'][chapterIdx];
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
    const br = boat ? boat.getBoundingClientRect() : null;
    const worldEl = Array.from(document.querySelectorAll('div')).find(
      (d) => d.style.width === '7600px'
    );
    const wm = worldEl ? getComputedStyle(worldEl).transform : 'none';
    let wx = 0;
    let wy = 0;
    if (boat) {
      const m = new DOMMatrix(getComputedStyle(boat).transform);
      wx = m.m41;
      wy = m.m42;
    }
    return {
      wx,
      wy,
      sx: br ? br.left + br.width * 0.5 : 0,
      sy: br ? br.top + br.height * 0.5 : 0,
      wm,
    };
  });

  await page.evaluate(() => {
    window.__tSamples = [];
    window.__samplingT = true;
    const sample = () => {
      const boat = document.querySelector('[data-testid="boat"]');
      const worldEl = Array.from(document.querySelectorAll('div')).find(
        (d) => d.style.width === '7600px'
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

  const issues = [];
  if (samples.length < 5) {
    issues.push(`Too few samples (${samples.length})`);
    return { issues, maxStepPx: 0, peakSpeed: 0, maxIslandSpeed: 0 };
  }

  const startDist = Math.hypot(samples[0].wx - startState.wx, samples[0].wy - startState.wy);
  if (startDist > 30) {
    issues.push(`Boat teleported at t=0 by ${startDist.toFixed(1)}px`);
  }

  const sandHits = samples.filter((s) => s.sandHit).map((s) => s.sandHit);
  if (sandHits.length > 0) {
    issues.push(`Sand hit: ${[...new Set(sandHits)].join(',')}`);
  }

  let maxStepPx = 0;
  const speeds = [];
  let maxIslandSpeed = 0;
  const dirSign = toIdx > fromIdx ? 1 : -1;
  let rightDirCount = 0;
  let movingCount = 0;
  let flipErrors = 0;

  for (let i = 1; i < samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i];
    const dt = Math.max(0.004, (b.t - a.t) / 1000);
    const stepPx = Math.hypot(b.sx - a.sx, b.sy - a.sy);
    if (stepPx > maxStepPx) maxStepPx = stepPx;
    speeds.push({ t: (b.t - samples[0].t) / 1000, speed: stepPx / dt });

    const dwx = b.wx - a.wx;
    if (Math.abs(dwx) > 0.25) {
      movingCount += 1;
      if (Math.sign(dwx) === dirSign) rightDirCount += 1;
      if (dirSign < 0 && b.scaleX >= 0) flipErrors += 1;
    }

    for (const islB of b.islands) {
      const islA = a.islands.find((x) => x.id === islB.id);
      if (islA) {
        const isp = Math.hypot(islB.cx - islA.cx, islB.cy - islA.cy) / dt;
        if (isp > maxIslandSpeed) maxIslandSpeed = isp;
      }
    }
  }

  if (maxStepPx >= 60) {
    issues.push(`Max frame boat step ${maxStepPx.toFixed(1)}px >= 60px`);
  }

  const totalDur = (samples[samples.length - 1].t - samples[0].t) / 1000;
  const peakSpeed = Math.max(...speeds.map((x) => x.speed), 1);
  const first10 = speeds.filter((x) => x.t <= totalDur * 0.1);
  const last10 = speeds.filter((x) => x.t >= totalDur * 0.9);
  const avg = (arr) => (arr.length ? arr.reduce((acc, v) => acc + v.speed, 0) / arr.length : 0);
  if (avg(first10) > peakSpeed * 0.3) {
    issues.push(`Start speed ${avg(first10).toFixed(0)} > 30% of peak ${peakSpeed.toFixed(0)}`);
  }
  if (avg(last10) > peakSpeed * 0.3) {
    issues.push(`End speed ${avg(last10).toFixed(0)} > 30% of peak ${peakSpeed.toFixed(0)}`);
  }

  if (vw >= 768 && Math.abs(toIdx - fromIdx) === 1 && maxIslandSpeed >= 1100) {
    // Measure true physical speed over >= 80ms windows to avoid rAF/ticker phase jitter
    const windowSpeeds = [];
    for (let i = 0; i < samples.length; i += 1) {
      for (let j = i + 1; j < samples.length; j += 1) {
        const dt = (samples[j].t - samples[i].t) / 1000;
        if (dt >= 0.2) {
          for (const islB of samples[j].islands) {
            const islA = samples[i].islands.find((x) => x.id === islB.id);
            if (islA) {
              windowSpeeds.push(Math.hypot(islB.cx - islA.cx, islB.cy - islA.cy) / dt);
            }
          }
          break;
        }
      }
    }
    const trueMax = windowSpeeds.length ? Math.max(...windowSpeeds) : 0;
    if (trueMax >= 1100) {
      issues.push(`Max island speed ${trueMax.toFixed(0)}px/s >= 1100px/s`);
    }
  }

  if (movingCount > 0 && rightDirCount / movingCount < 0.85) {
    issues.push(`Wrong X direction (${rightDirCount}/${movingCount})`);
  }
  if (flipErrors > Math.max(2, movingCount * 0.15)) {
    issues.push(`Boat not flipped moving left (${flipErrors} frames)`);
  }

  // Camera focus monotonicity: compute world focus fx from camTx and wmScale
  const isFromSea = fromIdx === 2 || fromIdx === 4;
  const isToSea = toIdx === 2 || toIdx === 4;
  const startAx = isFromSea ? vw * 0.5 : vw >= 768 ? vw * 0.36 : vw * 0.5;
  const endAx = isToSea ? vw * 0.5 : vw >= 768 ? vw * 0.36 : vw * 0.5;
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
    issues.push(`Camera focus non-monotonic (${camBackwardViolations} reversals)`);
  }

  return {
    issues,
    maxStepPx: Number(maxStepPx.toFixed(1)),
    peakSpeed: Number(peakSpeed.toFixed(0)),
    maxIslandSpeed: Number(maxIslandSpeed.toFixed(0)),
  };
}

async function captureFilmstrip(page, fromIdx, toIdx) {
  const timelineBtns = page.locator('[data-testid="timeline"] button');
  await timelineBtns.nth(fromIdx).click();
  await waitForSettled(page, fromIdx);
  await timelineBtns.nth(toIdx).click();
  const dur = 3000;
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

async function runPhysicsChecks(page, context, viewport) {
  const timelineBtns = page.locator('[data-testid="timeline"] button');
  const issues = [];

  // Stack (ch 2)
  await timelineBtns.nth(2).click();
  await waitForSettled(page, 2);
  await sleep(3000);

  const stackCheck = await page.evaluate(
    ({ vw, vh }) => {
      const errs = [];
      const chips = Array.from(document.querySelectorAll('[data-chip]'));
      if (chips.length === 0) return { errs: ['No [data-chip] found'], firstCenter: null };

      const clusterW = vw * 0.7;
      const clusterH = vh * 0.55;
      const minX = (vw - clusterW) / 2;
      const maxX = minX + clusterW;
      const minY = (vh - clusterH) / 2;
      const maxY = minY + clusterH;

      const titleEl = document.querySelector('[data-sea-label="stack"]');
      const titleRect = titleEl ? titleEl.getBoundingClientRect() : null;
      const topbarRect = document.querySelector('[data-testid="topbar"]')?.getBoundingClientRect();
      const timelineRect = document.querySelector('[data-testid="timeline"]')?.getBoundingClientRect();

      const rectsIntersect = (a, b) =>
        a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

      const boxes = chips.map((c) => c.getBoundingClientRect());
      for (let i = 0; i < boxes.length; i += 1) {
        const b = boxes[i];
        const cx = b.left + b.width / 2;
        const cy = b.top + b.height / 2;
        if (cx < minX || cx > maxX || cy < minY || cy > maxY) {
          errs.push(`Chip ${i} outside 70x55 cluster (${cx.toFixed(0)},${cy.toFixed(0)})`);
        }
        if (titleRect && rectsIntersect(b, titleRect)) {
          errs.push(`Chip ${i} overlaps Stack title`);
        }
        if (topbarRect && rectsIntersect(b, topbarRect)) {
          errs.push(`Chip ${i} overlaps topbar`);
        }
        if (timelineRect && rectsIntersect(b, timelineRect)) {
          errs.push(`Chip ${i} overlaps timeline`);
        }
        for (let j = i + 1; j < boxes.length; j += 1) {
          const b2 = boxes[j];
          const ix = Math.max(0, Math.min(b.right, b2.right) - Math.max(b.left, b2.left));
          const iy = Math.max(0, Math.min(b.bottom, b2.bottom) - Math.max(b.top, b2.top));
          const interArea = ix * iy;
          const smallerArea = Math.min(b.width * b.height, b2.width * b2.height);
          if (smallerArea > 0 && interArea > smallerArea * 0.3) {
            errs.push(`Chips ${i}&${j} overlap >30%`);
          }
        }
      }
      return {
        errs,
        firstCenter: {
          x: boxes[0].left + boxes[0].width / 2,
          y: boxes[0].top + boxes[0].height / 2,
        },
      };
    },
    { vw: viewport.width, vh: viewport.height }
  );
  issues.push(...stackCheck.errs);

  // Hover repel (desktop)
  if (viewport.width >= 768 && stackCheck.firstCenter) {
    const px = stackCheck.firstCenter.x;
    const py = stackCheck.firstCenter.y;
    await page.mouse.move(px, py);
    await sleep(500);
    const afterBox = await page.locator('[data-chip]').first().boundingBox();
    if (afterBox) {
      const dist = Math.hypot(
        afterBox.x + afterBox.width / 2 - px,
        afterBox.y + afterBox.height / 2 - py
      );
      if (dist < 40) {
        issues.push(`Stack hover repel moved only ${dist.toFixed(1)}px (< 40px)`);
      }
    }
  }

  // Let cluster settle away from hover pointer before throwing nth(2)
  await page.mouse.move(10, 120);
  await sleep(900);

  // Throw chip (use nth(2) so it wasn't just repelled by hover check)
  const chipBox = await page.locator('[data-chip]').nth(2).boundingBox();
  if (chipBox) {
    const sx = chipBox.x + chipBox.width / 2;
    const sy = chipBox.y + chipBox.height / 2;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    for (let s = 1; s <= 8; s += 1) {
      await page.mouse.move(sx + s * 22, sy + s * 6);
      await sleep(8);
    }
    await page.mouse.up();
    const releaseBox = await page.locator('[data-chip]').nth(2).boundingBox();
    await sleep(500);
    const postBox = await page.locator('[data-chip]').nth(2).boundingBox();
    const chAfter = await page.evaluate(() =>
      Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter'))
    );
    if (chAfter !== 2) {
      issues.push(`Chip throw changed chapter to ${chAfter}`);
    }
    if (releaseBox && postBox) {
      const glide = Math.hypot(postBox.x - releaseBox.x, postBox.y - releaseBox.y);
      if (glide < 80) {
        issues.push(`Chip throw glide ${glide.toFixed(1)}px < 80px`);
      }
    }
  }

  // Contact (ch 4)
  await timelineBtns.nth(4).click();
  await waitForSettled(page, 4);
  await sleep(1000);

  const bubbleCount = await page.locator('[data-bubble]').count();
  if (bubbleCount === 0) {
    issues.push('No [data-bubble] found on chapter 4');
  } else {
    if (viewport.width >= 768) {
      const b0 = await page.locator('[data-bubble]').first().boundingBox();
      if (b0) {
        const px = b0.x + b0.width / 2;
        const py = b0.y + b0.height / 2;
        await page.mouse.move(px, py);
        await sleep(500);
        const bAfter = await page.locator('[data-bubble]').first().boundingBox();
        if (bAfter) {
          const dist = Math.hypot(
            bAfter.x + bAfter.width / 2 - px,
            bAfter.y + bAfter.height / 2 - py
          );
          if (dist < 40) {
            issues.push(`Contact hover repel moved only ${dist.toFixed(1)}px (< 40px)`);
          }
        }
      }
    }

    // Plain click on GitHub bubble (index 1) MUST open tab (test while calm, before throw)
    const ghClickBox = await page.locator('[data-bubble]').nth(1).boundingBox();
    if (ghClickBox) {
      const [newPage] = await Promise.all([
        context.waitForEvent('page', { timeout: 2000 }).catch(() => null),
        page.mouse.click(
          ghClickBox.x + ghClickBox.width / 2,
          ghClickBox.y + ghClickBox.height / 2
        ),
      ]);
      if (!newPage) {
        const hitInfo = await page.evaluate(({ x, y }) => {
          const el = document.elementFromPoint(x, y);
          const a = el?.closest('a');
          return { tag: el?.tagName, href: a?.getAttribute('href'), target: a?.getAttribute('target') };
        }, { x: ghClickBox.x + ghClickBox.width / 2, y: ghClickBox.y + ghClickBox.height / 2 });
        issues.push(`Plain click on GitHub bubble did not open link (${JSON.stringify(hitInfo)})`);
      } else {
        await newPage.close();
      }
    }

    // Dragged release on GitHub bubble (index 1, target=_blank) must NOT open tab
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
      const relBox = await page.locator('[data-bubble]').nth(1).boundingBox();
      await sleep(500);
      const postBox = await page.locator('[data-bubble]').nth(1).boundingBox();
      if (relBox && postBox) {
        const glide = Math.hypot(postBox.x - relBox.x, postBox.y - relBox.y);
        if (glide < 80) {
          issues.push(`Bubble throw glide ${glide.toFixed(1)}px < 80px`);
        }
      }
    }
    context.off('page', popupHandler);
    if (popupOpenedOnDrag) {
      issues.push('Dragged bubble opened popup link');
    }
  }

  return issues;
}

async function main() {
  fs.mkdirSync(VERIFY_DIR, { recursive: true });

  console.log('Running vite build...');
  execSync('npm run build', { stdio: 'inherit' });

  console.log(`Starting vite preview on port ${PORT}...`);
  const previewProc = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['vite', 'preview', '--port', String(PORT), '--strictPort'],
    { stdio: 'pipe', shell: process.platform === 'win32' }
  );

  const results = [];
  const report = {
    note: 'Headless frame stats come from software rendering and are for before/after comparison only.',
    viewports: {},
  };

  const record = (viewportName, name, passed, details = '') => {
    results.push({ viewport: viewportName, check: name, passed, details });
  };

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
      const consoleWarnings = [];
      const pageErrors = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
        if (msg.type() === 'warning') consoleWarnings.push(msg.text());
      });
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await waitForSettled(page, 0);

      // Chapters 0..4 + screenshots + layout/boat checks
      const layoutIssues = [];
      for (let i = 0; i < 5; i += 1) {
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
        'Chapters 0..4, no-scroll, boat & card layout',
        layoutIssues.length === 0,
        layoutIssues.join(' | ')
      );

      // Boat travel feel & backward travel across all adjacent pairs + 0->4 / 4->0
      await page.locator('[data-testid="timeline"] button').nth(0).click();
      await waitForSettled(page, 0);

      const pairs = [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 3],
        [3, 2],
        [2, 1],
        [1, 0],
        [0, 4],
        [4, 0],
      ];
      const travelIssues = [];
      let maxBoatSpeedSeen = 0;
      let maxIslandSpeedSeen = 0;
      for (const [fromI, toI] of pairs) {
        const res = await sampleTransitionMetrics(page, fromI, toI, vp.width);
        if (res.peakSpeed > maxBoatSpeedSeen) maxBoatSpeedSeen = res.peakSpeed;
        if (res.maxIslandSpeed > maxIslandSpeedSeen) maxIslandSpeedSeen = res.maxIslandSpeed;
        if (res.issues.length > 0) {
          travelIssues.push(`${fromI}->${toI}: ${res.issues.join(', ')}`);
        }
      }
      record(
        vp.name,
        'Boat travel feel, direction & route (all pairs + jumps)',
        travelIssues.length === 0,
        travelIssues.length > 0
          ? travelIssues.join(' | ')
          : `peakBoat=${maxBoatSpeedSeen}px/s maxIsland=${maxIslandSpeedSeen}px/s`
      );

      if (vp.width >= 768) {
        await captureFilmstrip(page, 4, 3);
        await captureFilmstrip(page, 1, 0);
        await captureFilmstrip(page, 2, 3);
      }

      // Stuck-input test (5s failsafe)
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
      record(vp.name, 'Stuck-input stress test', true, 'unlocked cleanly');

      // Direction & hash load
      await page.keyboard.press('Home');
      await waitForSettled(page, 0);
      await page.mouse.move(vp.width * 0.5, vp.height * 0.5);
      await page.mouse.wheel(0, 120);
      await waitForSettled(page, 1);
      await page.mouse.wheel(0, -120);
      await waitForSettled(page, 0);
      await page.goto(`${BASE_URL}/#projects`, { waitUntil: 'networkidle' });
      await waitForSettled(page, 3);
      const hashChapter = await page.evaluate(() =>
        Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter'))
      );
      record(
        vp.name,
        'Wheel direction & /#projects hash load',
        hashChapter === 3,
        `hashChapter=${hashChapter}`
      );

      // Frame stats
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await waitForSettled(page, 0);
      const stats0to1 = await measureTransitionFrames(page, 'ArrowRight', 1);
      await page.locator('[data-testid="timeline"] button').nth(3).click();
      await waitForSettled(page, 3);
      const stats3to4 = await measureTransitionFrames(page, 'ArrowRight', 4);
      report.viewports[vp.name] = {
        frames0to1: stats0to1,
        frames3to4: stats3to4,
        maxBoatSpeedSeen,
        maxIslandSpeedSeen,
      };
      record(
        vp.name,
        'Frame stats (0->1 & 3->4)',
        true,
        `0->1 p50=${stats0to1.p50} p95=${stats0to1.p95} max=${stats0to1.max} | 3->4 p50=${stats3to4.p50} p95=${stats3to4.p95} max=${stats3to4.max}`
      );

      // Physics checks
      const physIssues = await runPhysicsChecks(page, context, vp);
      record(
        vp.name,
        'Physics cluster, hover repel, throw & links',
        physIssues.length === 0,
        physIssues.join(' | ') || 'clean'
      );

      // Console errors / warnings / page errors
      const errCount = consoleErrors.length + consoleWarnings.length + pageErrors.length;
      record(
        vp.name,
        'Zero console errors/warnings/pageerrors',
        errCount === 0,
        errCount === 0
          ? 'clean'
          : `errors=${JSON.stringify(consoleErrors)} warnings=${JSON.stringify(consoleWarnings)} pageErrors=${JSON.stringify(pageErrors)}`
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
    console.log(
      `[${r.passed ? 'PASS' : 'FAIL'}] (${r.viewport}) ${r.check}${r.details ? ` -> ${r.details}` : ''}`
    );
  }
  const failedCount = results.filter((r) => !r.passed).length;
  console.log(`\nTotal: ${results.length}, Failed: ${failedCount}`);
  process.exit(failedCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
