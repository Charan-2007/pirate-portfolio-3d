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

async function waitForSettled(page, expectedChapter, timeout = 4500) {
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

async function waitForUnlocked(page, timeout = 3500) {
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
          if (
            sr.right < br.left ||
            sr.left > br.right ||
            sr.bottom < br.top ||
            sr.top > br.bottom
          ) {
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

async function sampleRouteSandCollision(page, keyPress, expectedChapter) {
  await page.evaluate(() => {
    window.__routeHits = [];
    window.__samplingRoute = true;
    const sample = () => {
      const boat = document.querySelector('[data-testid="boat"]');
      if (boat) {
        const br = boat.getBoundingClientRect();
        const anchorX = br.left + br.width * 0.5;
        const anchorY = br.top + br.height * 0.8;
        const sandPaths = document.querySelectorAll('[data-sand]');
        for (const p of sandPaths) {
          if (getComputedStyle(p).visibility === 'hidden') continue;
          const sr = p.getBoundingClientRect();
          if (
            sr.right < br.left ||
            sr.left > br.right ||
            sr.bottom < br.top ||
            sr.top > br.bottom
          ) {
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
              window.__routeHits.push(p.getAttribute('data-sand'));
            }
          }
        }
      }
      if (window.__samplingRoute) {
        requestAnimationFrame(sample);
      }
    };
    requestAnimationFrame(sample);
  });

  await page.keyboard.press(keyPress);
  await waitForSettled(page, expectedChapter);

  const hits = await page.evaluate(() => {
    window.__samplingRoute = false;
    return window.__routeHits || [];
  });
  return hits;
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

      // 1, 3, 4, 5: Chapters 0..4 via ArrowRight + screenshots + layout/boat checks
      const layoutIssues = [];
      for (let i = 0; i < 5; i += 1) {
        if (i > 0) {
          await page.keyboard.press('ArrowRight');
          await waitForSettled(page, i);
        }
        const shotPath = path.join(VERIFY_DIR, `${vp.name}-${i}-${LABELS[i]}.png`);
        await page.screenshot({ path: shotPath });
        const chIssues = await runBoatAndLayoutChecks(page, i, vp);
        for (const issue of chIssues) {
          layoutIssues.push(`ch${i}: ${issue}`);
        }
      }
      record(
        vp.name,
        'Chapters 0..4, no-scroll, boat & card layout',
        layoutIssues.length === 0,
        layoutIssues.join(' | ')
      );

      // 6: Boat route 4 -> 0 and 0 -> 4 sand collision sampling
      const routeBackHits = [];
      for (let i = 3; i >= 0; i -= 1) {
        const hits = await sampleRouteSandCollision(page, 'ArrowLeft', i);
        if (hits.length > 0) routeBackHits.push(`to ch${i}: ${hits.join(',')}`);
      }
      const routeFwdHits = [];
      for (let i = 1; i <= 4; i += 1) {
        const hits = await sampleRouteSandCollision(page, 'ArrowRight', i);
        if (hits.length > 0) routeFwdHits.push(`to ch${i}: ${hits.join(',')}`);
      }
      const allRouteHits = [...routeBackHits, ...routeFwdHits];
      record(
        vp.name,
        'Boat route never enters sand (0->4 & 4->0)',
        allRouteHits.length === 0,
        allRouteHits.join(' | ')
      );

      // 7: Stuck-input test
      await page.keyboard.press('Home');
      await waitForSettled(page, 0);
      for (let k = 0; k < 10; k += 1) {
        await page.keyboard.press('ArrowRight');
        await sleep(25);
      }
      await waitForUnlocked(page, 3500);
      // Wait for settle if still transitioning
      await sleep(1400);
      await waitForUnlocked(page, 3500);
      const after10Right = await page.evaluate(() => ({
        ch: Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter')),
        locked: document.querySelector('[data-stage]')?.getAttribute('data-locked'),
      }));

      for (let k = 0; k < 10; k += 1) {
        await page.keyboard.press('ArrowLeft');
        await sleep(25);
      }
      await sleep(1400);
      await waitForUnlocked(page, 3500);
      const after10Left = await page.evaluate(() => ({
        ch: Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter')),
        locked: document.querySelector('[data-stage]')?.getAttribute('data-locked'),
      }));

      for (let k = 0; k < 12; k += 1) {
        await page.keyboard.press(k % 2 === 0 ? 'ArrowRight' : 'ArrowLeft');
        await sleep(25);
      }
      await sleep(1400);
      await waitForUnlocked(page, 3500);
      const afterAlternate = await page.evaluate(() => ({
        locked: document.querySelector('[data-stage]')?.getAttribute('data-locked'),
      }));

      const stuckOk =
        after10Right.locked === 'false' &&
        after10Left.locked === 'false' &&
        afterAlternate.locked === 'false';
      record(
        vp.name,
        'Stuck-input stress test',
        stuckOk,
        `right=${JSON.stringify(after10Right)} left=${JSON.stringify(after10Left)} alt=${JSON.stringify(afterAlternate)}`
      );

      // 8: Direction (wheel down/up, timeline click, /#projects hash load)
      await page.keyboard.press('Home');
      await waitForSettled(page, 0);
      await page.mouse.move(vp.width * 0.5, vp.height * 0.5);
      await page.mouse.wheel(0, 120);
      await waitForSettled(page, 1);
      await page.mouse.wheel(0, -120);
      await waitForSettled(page, 0);

      const timelineBtns = page.locator('[data-testid="timeline"] button');
      await timelineBtns.nth(3).click();
      await waitForSettled(page, 3);

      await page.goto(`${BASE_URL}/#projects`, { waitUntil: 'networkidle' });
      await waitForSettled(page, 3);
      const hashChapter = await page.evaluate(() =>
        Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter'))
      );
      record(
        vp.name,
        'Wheel direction, timeline jump & /#projects hash load',
        hashChapter === 3,
        `hashChapter=${hashChapter}`
      );

      // 9: Frame stats (0->1 and 3->4)
      await page.goto(BASE_URL, { waitUntil: 'networkidle' });
      await waitForSettled(page, 0);
      const stats0to1 = await measureTransitionFrames(page, 'ArrowRight', 1);
      await timelineBtns.nth(3).click();
      await waitForSettled(page, 3);
      const stats3to4 = await measureTransitionFrames(page, 'ArrowRight', 4);

      report.viewports[vp.name] = {
        frames0to1: stats0to1,
        frames3to4: stats3to4,
      };
      record(
        vp.name,
        'Frame stats (0->1 & 3->4)',
        true,
        `0->1 p50=${stats0to1.p50} p95=${stats0to1.p95} max=${stats0to1.max} (>33:${stats0to1.over33}) | 3->4 p50=${stats3to4.p50} p95=${stats3to4.p95} max=${stats3to4.max} (>33:${stats3to4.over33})`
      );

      // 10: Physics (chapter 2 chip drag, chapter 4 bubble links)
      await timelineBtns.nth(2).click();
      await waitForSettled(page, 2);
      const chip = page.locator('[data-chip]').first();
      const chipCount = await page.locator('[data-chip]').count();
      let physicsOk = false;
      let physicsDetails = '';
      if (chipCount === 0) {
        physicsDetails = 'No [data-chip] found on chapter 2';
      } else {
        const beforeBox = await chip.boundingBox();
        if (beforeBox) {
          const sx = beforeBox.x + beforeBox.width / 2;
          const sy = beforeBox.y + beforeBox.height / 2;
          await page.mouse.move(sx, sy);
          await page.mouse.down();
          for (let s = 1; s <= 10; s += 1) {
            await page.mouse.move(sx + s * 12, sy + s * 4);
            await sleep(16);
          }
          await page.mouse.up();
          await sleep(120);
          const afterBox = await chip.boundingBox();
          const chAfterDrag = await page.evaluate(() =>
            Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter'))
          );
          const movedDist = afterBox
            ? Math.hypot(afterBox.x - beforeBox.x, afterBox.y - beforeBox.y)
            : 0;

          await timelineBtns.nth(4).click();
          await waitForSettled(page, 4);
          const bubblesCheck = await page.evaluate(() => {
            const bubbles = Array.from(document.querySelectorAll('[data-bubble]'));
            return {
              count: bubbles.length,
              allLinks:
                bubbles.length > 0 &&
                bubbles.every((b) => b.tagName === 'A' && Boolean(b.getAttribute('href'))),
            };
          });
          if (bubblesCheck.count > 0) {
            const bBox = await page.locator('[data-bubble]').first().boundingBox();
            if (bBox) {
              await page.mouse.click(bBox.x + bBox.width / 2, bBox.y + bBox.height / 2);
            }
            await sleep(150);
          }
          const chAfterBubbleClick = await page.evaluate(() =>
            Number(document.querySelector('[data-stage]')?.getAttribute('data-chapter'))
          );

          physicsOk =
            movedDist > 5 &&
            chAfterDrag === 2 &&
            bubblesCheck.allLinks &&
            chAfterBubbleClick === 4;
          physicsDetails = `moved=${movedDist.toFixed(1)}px chDrag=${chAfterDrag} bubbles=${JSON.stringify(bubblesCheck)} chBubble=${chAfterBubbleClick}`;
        }
      }
      record(vp.name, 'Physics drag & bubble links', physicsOk, physicsDetails);

      // 2: Console errors / warnings / page errors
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
