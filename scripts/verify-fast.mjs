import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { verifyRouteClearance } from '../src/data/world.js';
import { DEFAULT_TUNE } from '../src/data/tuneConfig.js';

const PORT = 4174;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const VERIFY_DIR = path.resolve('verify');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const VIEWPORTS = [
  { name: '1280x720', width: 1280, height: 720, mobile: false },
  { name: '390x844', width: 390, height: 844, mobile: true },
];

const CHAPTER_IDS = ['hi', 'about', 'stack', 'projects', 'certificates', 'contact'];

function runBuild() {
  return new Promise((resolve, reject) => {
    const p = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`build failed ${code}`))));
  });
}

function killTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/f', '/t'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  } catch {}
}

async function waitServer(url, timeoutMs = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await sleep(200);
  }
  throw new Error('preview server timeout');
}

async function waitReady(page) {
  await page.waitForFunction(
    () => document.body?.dataset?.ready === 'true' && Boolean(window.__app?.state?.()?.ready),
    null,
    { timeout: 30000 }
  );
  await sleep(350);
}

async function waitSettled(page, ch, timeout = 9000) {
  await page.waitForFunction(
    (exp) => {
      const s = window.__app?.state?.();
      return s && !s.moving && !s.locked && s.chapter === exp && s.target === exp;
    },
    ch,
    { timeout }
  );
  await sleep(200);
}

async function jumpTo(page, ch) {
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(ch).click();
  await waitSettled(page, ch);
}

async function dispatchWheel(page, events, vp) {
  const x = Math.round(vp.width * 0.5);
  const y = Math.round(vp.height * 0.35);
  await page.evaluate(
    async ({ evs, px, py }) => {
      const target = document.elementFromPoint(px, py) || document.querySelector('[data-stage]') || document.body;
      for (const ev of evs) {
        if (ev.waitMs > 0) await new Promise((r) => setTimeout(r, ev.waitMs));
        target.dispatchEvent(
          new WheelEvent('wheel', {
            deltaY: ev.dy,
            deltaX: 0,
            deltaMode: 0,
            clientX: px,
            clientY: py,
            bubbles: true,
            cancelable: true,
          })
        );
      }
    },
    { evs: events, px: x, py: y }
  );
}

function rectsOverlap(a, b, pad = 0) {
  return (
    a.left - pad < b.right &&
    a.right + pad > b.left &&
    a.top - pad < b.bottom &&
    a.bottom + pad > b.top
  );
}

function itemRect(it) {
  const hw = (it.screen?.width || 40) * 0.5;
  const hh = (it.screen?.height || 40) * 0.5;
  return { left: it.screen.x - hw, right: it.screen.x + hw, top: it.screen.y - hh, bottom: it.screen.y + hh };
}

function trackpadStream(dir, count = 30, durationMs = 600, startDelta = 40) {
  const stepWait = Math.round(durationMs / count);
  const evs = [];
  for (let i = 0; i < count; i += 1) {
    const dy = dir * Math.max(1, Number((startDelta * Math.exp(-i * 0.085)).toFixed(2)));
    evs.push({ dy, waitMs: i === 0 ? 0 : stepWait });
  }
  return evs;
}

function trackpadSumStream(dir, targetSum = 300, count = 12, durationMs = 240) {
  const stepWait = Math.round(durationMs / count);
  const weights = Array.from({ length: count }, (_, i) => Math.exp(-i * 0.04));
  const wSum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w, i) => ({
    dy: dir * Number(((w / wSum) * targetSum).toFixed(2)),
    waitMs: i === 0 ? 0 : stepWait,
  }));
}

async function runViewportChecks(browser, vp, results) {
  const add = (check, passed, details = '') => results.push({ viewport: vp.name, check, passed, details });
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 1,
    hasTouch: vp.mobile,
  });
  const page = await ctx.newPage();
  const consoleIssues = [];
  page.on('pageerror', (e) => consoleIssues.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') consoleIssues.push(`console.error: ${m.text()}`);
    if (m.type() === 'warning' && !/GL_INVALID_OPERATION: glBlitFramebuffer|GPU stall due to ReadPixels/i.test(m.text())) {
      consoleIssues.push(`console.warn: ${m.text()}`);
    }
  });

  try {
    await page.goto(`${BASE_URL}/?test=1&quality=low`, { waitUntil: 'domcontentloaded' });
    await waitReady(page);

    // 1. Overlap checks + screenshots across all 6 stops
    const overlapIssues = [];
    for (let ch = 0; ch < 6; ch += 1) {
      if (ch > 0) await jumpTo(page, ch);
      else await waitSettled(page, 0);
      await sleep(ch === 2 || ch === 4 || ch === 5 ? 900 : 350);

      await page.screenshot({ path: path.join(VERIFY_DIR, `fast-${vp.name}-${ch}-${CHAPTER_IDS[ch]}.png`) });

      const snap = await page.evaluate(() => {
        const getR = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return null;
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        };
        const rows = Array.from(document.querySelectorAll('[data-testid="projects-list"] [data-project-row]')).map((el) => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        });
        return {
          state: window.__app.state(),
          card: getR('[data-testid="card"]'),
          seaHeader: getR('[data-testid="sea-header"]'),
          timeline: getR('[data-testid="timeline"]'),
          topbar: getR('[data-testid="topbar"]'),
          rows,
        };
      });

      const b = snap.state.boat.box;
      if (!b) {
        overlapIssues.push(`ch${ch}: missing boat.box`);
        continue;
      }
      const checks = [
        ['card', snap.card],
        ['seaHeader', snap.seaHeader],
        ['timeline', snap.timeline],
        ['topbar', snap.topbar],
      ];
      for (const [name, rect] of checks) {
        if (rect && rectsOverlap(b, rect, 12)) {
          overlapIssues.push(`ch${ch}: boat overlaps ${name}`);
        }
      }
      for (const r of snap.rows) {
        if (rectsOverlap(b, r, 12)) {
          overlapIssues.push(`ch${ch}: boat overlaps project row`);
          break;
        }
      }
      for (const it of snap.state.items || []) {
        if (rectsOverlap(b, itemRect(it), 12)) {
          overlapIssues.push(`ch${ch}: boat overlaps item ${it.id}`);
          break;
        }
      }

      // Phase 2 HARD layout checks (desktop)
      if (!vp.mobile) {
        const isl = (snap.state.islands || []).find((i) => i.chapterIndex === ch);
        if (!isl || !isl.box) {
          overlapIssues.push(`ch${ch}: missing island box`);
        } else {
          const icx = ((isl.box.left + isl.box.right) * 0.5) / vp.width;
          const icy = ((isl.box.top + isl.box.bottom) * 0.5) / vp.height;
          if (ch === 2 || ch === 4 || ch === 5) {
            if (Math.abs(icx - 0.5) > 0.05 || Math.abs(icy - 0.5) > 0.05) {
              overlapIssues.push(`ch${ch}: island center ${(icx * 100).toFixed(1)}%,${(icy * 100).toFixed(1)}% off 50%/50% (>5%)`);
            }
          }
          if (ch === 3) {
            if (isl.box.right > vp.width * 0.365) {
              overlapIssues.push(`ch3: island right ${(isl.box.right / vp.width * 100).toFixed(1)}% > 36%`);
            }
            if (isl.box.bottom > vp.height * 0.565) {
              overlapIssues.push(`ch3: island bottom ${(isl.box.bottom / vp.height * 100).toFixed(1)}% > 56%`);
            }
          }
          if ((ch === 0 || ch === 1) && snap.card && rectsOverlap(isl.box, snap.card, 0)) {
            overlapIssues.push(`ch${ch}: island overlaps card`);
          }
          if (isl.lettersBox) {
            const lb = isl.lettersBox;
            if (lb.left < 0 || lb.right > vp.width || lb.top < 0 || lb.bottom > vp.height) {
              overlapIssues.push(`ch${ch}: 3D letters out of viewport`);
            }
            if (snap.card && rectsOverlap(lb, snap.card, 0)) overlapIssues.push(`ch${ch}: 3D letters covered by card`);
            if (snap.timeline && rectsOverlap(lb, snap.timeline, 0)) overlapIssues.push(`ch${ch}: 3D letters covered by timeline`);
            if (snap.topbar && rectsOverlap(lb, snap.topbar, 0)) overlapIssues.push(`ch${ch}: 3D letters covered by topbar`);
          }
        }
        // Floating items clear of topbar, seaHeader/hint, timeline
        if (ch === 2 || ch === 4 || ch === 5) {
          for (const it of snap.state.items || []) {
            const ir = itemRect(it);
            if (snap.topbar && rectsOverlap(ir, snap.topbar, 0)) {
              overlapIssues.push(`ch${ch}: item ${it.id} overlaps topbar`);
              break;
            }
            if (snap.seaHeader && rectsOverlap(ir, snap.seaHeader, 0)) {
              overlapIssues.push(`ch${ch}: item ${it.id} overlaps hint/header`);
              break;
            }
            if (snap.timeline && rectsOverlap(ir, snap.timeline, 0)) {
              overlapIssues.push(`ch${ch}: item ${it.id} overlaps timeline`);
              break;
            }
          }
        }
      }
    }
    add('Boat/UI/Island/Letters layout (all 6 stops)', overlapIssues.length === 0, overlapIssues.join(' | ') || 'clean');

    // 1b. Fix B HARD checks: static frontal 3D letters (orientation, sizes, 2s zero-drift)
    const letterIssues = [];
    for (let ch = 0; ch < 6; ch += 1) {
      await jumpTo(page, ch);
      await sleep(320); // allow 0.25s opacity fade to finish
      const l0 = await page.evaluate(() => window.__app.state().activeLetters);
      if (!l0) {
        letterIssues.push(`ch${ch}: missing activeLetters`);
        continue;
      }
      if (Math.abs(l0.topEdgeDeg) > 1 || Math.abs(l0.bottomEdgeDeg) > 1) {
        letterIssues.push(`ch${ch}: edge tilt ${l0.topEdgeDeg}/${l0.bottomEdgeDeg}deg`);
      }
      if (Math.abs(l0.leftRightHeightDiffPct) > 3) {
        letterIssues.push(`ch${ch}: height diff ${l0.leftRightHeightDiffPct}%`);
      }
      if (Math.abs(l0.faceNormalDeg) > 2) {
        letterIssues.push(`ch${ch}: normal ${l0.faceNormalDeg}deg`);
      }
      const minH = vp.mobile ? 0.07 : 0.09;
      if (l0.heightPct < minH) {
        letterIssues.push(`ch${ch}: h=${(l0.heightPct * 100).toFixed(1)}% < ${minH * 100}%`);
      }
      if (l0.widthPct < 0.28 || l0.widthPct > 0.55) {
        letterIssues.push(`ch${ch}: w=${(l0.widthPct * 100).toFixed(1)}% outside 28-55%`);
      }
      if (ch === 0 || ch === 2) {
        // 2-second zero-motion sample
        await sleep(2000);
        const l1 = await page.evaluate(() => window.__app.state().activeLetters);
        if (l1) {
          const dp = Math.hypot(l1.pos.x - l0.pos.x, l1.pos.y - l0.pos.y, l1.pos.z - l0.pos.z);
          const dr = Math.hypot(l1.rot.x - l0.rot.x, l1.rot.y - l0.rot.y, l1.rot.z - l0.rot.z);
          if (dp > 0.001 || dr > 0.01) {
            letterIssues.push(`ch${ch}: drifted dp=${dp.toFixed(4)} dr=${dr.toFixed(4)}`);
          }
        }
      }
    }
    add('Static frontal 3D letters (angles, sizes, 2s stability)', letterIssues.length === 0, letterIssues.join(' | ') || 'clean');

    // 2. Single notch +1 / -1 on every non-Projects chapter (0,1,2,4,5)
    const notchIssues = [];
    for (const ch of [0, 1, 2, 4]) {
      await jumpTo(page, ch);
      await sleep(750);
      await dispatchWheel(page, [{ dy: 100, waitMs: 0 }], vp);
      await sleep(250);
      const t = await page.evaluate(() => window.__app.state().target);
      if (t !== ch + 1) notchIssues.push(`fwd ch${ch}->${t} (!=${ch + 1})`);
      await waitSettled(page, Math.min(5, Math.max(0, t)));
    }
    for (const ch of [5, 2, 1]) {
      await jumpTo(page, ch);
      await sleep(750);
      await dispatchWheel(page, [{ dy: -100, waitMs: 0 }], vp);
      await sleep(250);
      const t = await page.evaluate(() => window.__app.state().target);
      if (t !== ch - 1) notchIssues.push(`back ch${ch}->${t} (!=${ch - 1})`);
      await waitSettled(page, Math.min(5, Math.max(0, t)));
    }
    add('Wheel 1 notch = exactly +1/-1 chapter', notchIssues.length === 0, notchIssues.join(' | ') || 'clean');

    // 3. Multi-notch / trackpad inertia guards + fresh gesture after cooldown
    const guardIssues = [];
    // 2 notches 80ms apart = +1
    await jumpTo(page, 0);
    await sleep(750);
    await dispatchWheel(page, [{ dy: 100, waitMs: 0 }, { dy: 100, waitMs: 80 }], vp);
    await waitSettled(page, 1);
    await sleep(400);
    let after = await page.evaluate(() => window.__app.state());
    if (after.chapter !== 1 || after.target !== 1) guardIssues.push(`2x80ms ended ch=${after.chapter},tgt=${after.target}`);

    // 3 notches 300ms apart = +1 in total after settling
    await jumpTo(page, 0);
    await sleep(750);
    await dispatchWheel(page, [{ dy: 100, waitMs: 0 }, { dy: 100, waitMs: 300 }, { dy: 100, waitMs: 300 }], vp);
    await waitSettled(page, 1);
    await sleep(500);
    after = await page.evaluate(() => window.__app.state());
    if (after.chapter !== 1 || after.target !== 1) guardIssues.push(`3x300ms ended ch=${after.chapter},tgt=${after.target}`);

    // Trackpad stream (30 events over 600ms, start 40) = +1
    await jumpTo(page, 0);
    await sleep(750);
    await dispatchWheel(page, trackpadStream(1, 30, 600, 40), vp);
    await waitSettled(page, 1);
    await sleep(400);
    after = await page.evaluate(() => window.__app.state());
    if (after.chapter !== 1 || after.target !== 1) guardIssues.push(`trackpad ended ch=${after.chapter},tgt=${after.target}`);

    // After cooldown + fresh gap -> +1 more (1 -> 2)
    await sleep(800);
    await dispatchWheel(page, [{ dy: 100, waitMs: 0 }], vp);
    await waitSettled(page, 2);
    after = await page.evaluate(() => window.__app.state());
    if (after.chapter !== 2) guardIssues.push(`fresh-after-cooldown ended ch=${after.chapter}`);
    add('Wheel gesture guards (2x80ms, 3x300ms, trackpad, fresh+1)', guardIssues.length === 0, guardIssues.join(' | ') || 'clean');

    // 4. Lock + pending slot: 5 timeline clicks within 600ms, Next x5, unlock time <= duration + 0.5s
    const pendIssues = [];
    await jumpTo(page, 0);
    const tlBtns = page.locator('[data-testid="timeline"] button[data-stop]');
    for (const target of [2, 4, 1, 5, 3]) {
      await tlBtns.nth(target).click();
      await sleep(110);
    }
    await waitSettled(page, 3, 9000);
    after = await page.evaluate(() => window.__app.state());
    if (after.chapter !== 3 || after.target !== 3) pendIssues.push(`5-clicks ended ch=${after.chapter}`);

    // Next x5 from ch0 ends on ch5
    await jumpTo(page, 0);
    const tNext0 = Date.now();
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press('ArrowDown');
      await sleep(60);
    }
    await waitSettled(page, 5, 10000);
    after = await page.evaluate(() => window.__app.state());
    if (after.chapter !== 5) pendIssues.push(`next x5 ended ch=${after.chapter}`);

    // Unlock within duration + 0.5s on single step
    await jumpTo(page, 0);
    const tStep0 = Date.now();
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => !window.__app.state().locked, null, { timeout: 5000 });
    const unlockMs = Date.now() - tStep0;
    const maxUnlockMs = (DEFAULT_TUNE.trip.baseSeconds + 0.5) * 1000;
    if (unlockMs > maxUnlockMs) pendIssues.push(`unlock took ${unlockMs}ms > ${maxUnlockMs}ms`);
    await waitSettled(page, 1);
    void tNext0;
    add('Pending slot (5 clicks, Next x5, unlock <= dur+0.5s)', pendIssues.length === 0, pendIssues.join(' | ') || `unlock=${unlockMs}ms`);

    // 5. Projects deterministic carousel, exit restMs/pxToExit, pills & arrow keys
    const projIssues = [];
    await jumpTo(page, 3);
    await sleep(300);
    // 1 notch = +1 card, -1 notch = -1 card
    await dispatchWheel(page, [{ dy: 100, waitMs: 0 }], vp);
    await sleep(220);
    let idx = await page.evaluate(() => window.__app.state().carousel.index);
    if (idx !== 1) projIssues.push(`1 notch +1 got idx=${idx}`);
    await sleep(220);
    await dispatchWheel(page, [{ dy: -100, waitMs: 0 }], vp);
    await sleep(220);
    idx = await page.evaluate(() => window.__app.state().carousel.index);
    if (idx !== 0) projIssues.push(`1 notch -1 got idx=${idx}`);

    // Trackpad stream of 300px = 3 cards (0 -> 3)
    await sleep(240);
    await dispatchWheel(page, trackpadSumStream(1, 300, 12, 220), vp);
    await sleep(250);
    idx = await page.evaluate(() => window.__app.state().carousel.index);
    if (idx !== 3) projIssues.push(`300px trackpad got idx=${idx} (!=3)`);

    // Jump to card 3 (index 2), then 2 notches up -> card 1 (index 0) and 2 notches within 250ms -> stay on ch3
    await page.keyboard.press('ArrowLeft');
    await sleep(160);
    await dispatchWheel(page, [
      { dy: -100, waitMs: 0 },
      { dy: -100, waitMs: 60 },
      // Immediate follow-up within 250ms (same-window arrival guard) must NOT exit ch3
      { dy: -100, waitMs: 60 },
      { dy: -100, waitMs: 50 },
    ], vp);
    await sleep(120);
    const stArr = await page.evaluate(() => window.__app.state());
    if (stArr.carousel.index !== 0 || stArr.target !== 3) {
      projIssues.push(`2 notches up + early exit from card3 got ch=${stArr.target},idx=${stArr.carousel.index}`);
    }

    // Resting 450ms on card 1 then 4 notches up -> previous chapter (2)
    await sleep(450);
    await dispatchWheel(page, [
      { dy: -100, waitMs: 0 },
      { dy: -100, waitMs: 100 },
      { dy: -100, waitMs: 100 },
      { dy: -100, waitMs: 100 },
    ], vp);
    await waitSettled(page, 2);

    // Return to Projects, go to card 7 (index 6), rest 450ms, 4 notches down -> ch4
    await jumpTo(page, 3);
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('ArrowRight');
      await sleep(30);
    }
    await sleep(450);
    await dispatchWheel(page, [
      { dy: 100, waitMs: 0 },
      { dy: 100, waitMs: 100 },
      { dy: 100, waitMs: 100 },
      { dy: 100, waitMs: 100 },
    ], vp);
    await waitSettled(page, 4);

    // Pills & ArrowUp/Down in Projects
    await jumpTo(page, 3);
    await page.locator('[data-testid="projects-prev-pill"]').click();
    await waitSettled(page, 2);
    await jumpTo(page, 3);
    await page.locator('[data-testid="projects-next-pill"]').click();
    await waitSettled(page, 4);
    await jumpTo(page, 3);
    await page.keyboard.press('ArrowDown');
    await waitSettled(page, 4);
    await jumpTo(page, 3);
    await page.keyboard.press('ArrowUp');
    await waitSettled(page, 2);
    add('Projects deterministic carousel, exit gates, pills & keys', projIssues.length === 0, projIssues.join(' | ') || 'clean');

    // 5b. Parked-pointer 10-position wheel test (Phase 0c HARD)
    const parkedIssues = [];
    await jumpTo(page, 3);
    await sleep(300);
    await page.evaluate(() => window.__app?.state && null);
    const positions = await page.evaluate(() => {
      const s = window.__app.state();
      const items = s.items || [];
      const center = items.find((i) => i.active) || items[0];
      const byX = [...items].sort((a, b) => a.screen.x - b.screen.x);
      const rows = Array.from(document.querySelectorAll('[data-testid="projects-list"] [data-project-row]')).map((el) => {
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      });
      const pill = document.querySelector('[data-testid="projects-prev-pill"]')?.getBoundingClientRect();
      const boat = s.boat?.box;
      const pts = [];
      if (center) pts.push({ name: 'centre-card', x: Math.round(center.screen.x), y: Math.round(center.screen.y) });
      if (byX[0]) pts.push({ name: 'left-card', x: Math.round(byX[0].screen.x + 12), y: Math.round(byX[0].screen.y) });
      if (byX[byX.length - 1]) pts.push({ name: 'right-card', x: Math.round(byX[byX.length - 1].screen.x - 12), y: Math.round(byX[byX.length - 1].screen.y) });
      rows.slice(0, 3).forEach((r, idx) => pts.push({ name: `list-row-${idx + 1}`, x: r.x, y: r.y }));
      if (pill) pts.push({ name: 'pill', x: Math.round(pill.left + pill.width / 2), y: Math.round(pill.top + pill.height / 2) });
      if (center) pts.push({ name: 'view-label', x: Math.round(center.screen.x + 16), y: Math.round(center.screen.y + 16) });
      pts.push({ name: 'empty-sea', x: Math.round(window.innerWidth * 0.5), y: Math.round(window.innerHeight * 0.25) });
      if (boat) pts.push({ name: 'boat-zone', x: Math.round((boat.left + boat.right) / 2), y: Math.round((boat.top + boat.bottom) / 2) });
      return pts;
    });
    for (const pos of positions) {
      let cur = await page.evaluate(() => window.__app.state().carousel.index);
      while (cur > 0) {
        await page.keyboard.press('ArrowLeft');
        await sleep(30);
        cur = await page.evaluate(() => window.__app.state().carousel.index);
      }
      const chCheck = await page.evaluate(() => window.__app.state().chapter);
      if (chCheck !== 3) {
        await jumpTo(page, 3);
      }
      // Dispatch 6 notches 700ms apart (without moving mouse) to document.elementFromPoint(x, y)
      for (let n = 0; n < 6; n += 1) {
        const expected = n + 1;
        await page.evaluate(
          ({ px, py, dy }) => {
            const target = document.elementFromPoint(px, py) || document.body;
            target.dispatchEvent(
              new WheelEvent('wheel', { deltaY: dy, deltaX: 0, deltaMode: 0, clientX: px, clientY: py, bubbles: true, cancelable: true })
            );
          },
          { px: pos.x, py: pos.y, dy: 100 }
        );
        await sleep(700);
        const got = await page.evaluate(() => window.__app.state().carousel.index);
        if (got !== expected) {
          parkedIssues.push(`${pos.name} notch ${n + 1}: got ${got} != ${expected}`);
          break;
        }
      }
    }
    add('Projects parked-pointer 10-position wheel (6x700ms)', parkedIssues.length === 0, parkedIssues.join(' | ') || `${positions.length} positions clean`);

    // 6. Teleport & heading check on 2->3 and 3->2 (boat safe-zone switch)
    const moveIssues = [];
    for (const [from, to] of [[2, 3], [3, 2], [0, 1], [1, 0]]) {
      await jumpTo(page, from);
      await page.evaluate(() => {
        window.__vf = [];
        window.__vfOn = true;
        const tick = () => {
          const s = window.__app?.state?.();
          if (s) window.__vf.push({ t: performance.now(), bx: s.boat.x, bz: s.boat.z, yaw: s.boat.yaw, sx: s.boat.screen.x, sy: s.boat.screen.y });
          if (window.__vfOn) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.locator('[data-testid="timeline"] button[data-stop]').nth(to).click();
      await waitSettled(page, to);
      const samples = await page.evaluate(() => {
        window.__vfOn = false;
        return window.__vf || [];
      });
      for (let i = 2; i < samples.length - 1; i += 1) {
        const dt = Math.max(0.008, (samples[i].t - samples[i - 1].t) / 1000);
        const step = Math.hypot(samples[i].sx - samples[i - 1].sx, samples[i].sy - samples[i - 1].sy);
        const nb = Math.max(
          Math.hypot(samples[i - 1].sx - samples[i - 2].sx, samples[i - 1].sy - samples[i - 2].sy),
          Math.hypot(samples[i + 1].sx - samples[i].sx, samples[i + 1].sy - samples[i].sy)
        );
        if (step > 90 && nb > 0 && step / dt > 3 * (nb / dt)) {
          moveIssues.push(`${from}->${to} teleport ${step.toFixed(1)}px`);
          break;
        }
      }
      let mv = 0;
      let aligned = 0;
      for (let i = 0; i < samples.length - 1; i += 1) {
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
        moveIssues.push(`${from}->${to} heading ${aligned}/${mv} (<76%)`);
      }
    }
    add('Teleport & heading (0<->1, 2<->3)', moveIssues.length === 0, moveIssues.join(' | ') || 'clean');

    add('Console clean', consoleIssues.length === 0, consoleIssues.join(' | ') || 'clean');
  } finally {
    await ctx.close();
  }
}

async function main() {
  fs.mkdirSync(VERIFY_DIR, { recursive: true });
  const results = [];
  const clr = verifyRouteClearance(10, 25);
  results.push({ viewport: 'repo', check: 'Route clearance >= 10u', passed: clr.length === 0, details: clr.join(' | ') || 'clean' });

  await runBuild();
  const preview = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
    { stdio: 'ignore', shell: process.platform === 'win32' }
  );

  try {
    await waitServer(BASE_URL);
    const browser = await chromium.launch({
      headless: true,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });
    try {
      for (const vp of VIEWPORTS) {
        await runViewportChecks(browser, vp, results);
      }
    } finally {
      await browser.close();
    }
  } finally {
    killTree(preview);
  }

  console.log('\n=== VERIFY:FAST REPORT ===');
  let fails = 0;
  for (const r of results) {
    if (!r.passed) fails += 1;
    console.log(`[${r.passed ? 'PASS' : 'FAIL'}] (${r.viewport}) ${r.check} -> ${r.details}`);
  }
  console.log(`\nFAST failures: ${fails}`);
  process.exit(fails > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
