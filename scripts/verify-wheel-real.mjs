import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 4175;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
  await sleep(400);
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
  await sleep(250);
}

async function jumpTo(page, ch) {
  await page.locator('[data-testid="timeline"] button[data-stop]').nth(ch).click();
  await waitSettled(page, ch);
}

async function resetToCard(page, targetIdx) {
  await jumpTo(page, 3);
  await sleep(150);
  let cur = await page.evaluate(() => window.__app.state().carousel.index);
  while (cur < targetIdx) {
    await page.keyboard.press('ArrowRight');
    await sleep(40);
    cur = await page.evaluate(() => window.__app.state().carousel.index);
  }
  while (cur > targetIdx) {
    await page.keyboard.press('ArrowLeft');
    await sleep(40);
    cur = await page.evaluate(() => window.__app.state().carousel.index);
  }
  await sleep(500); // Ensure any end-card lock has elapsed before starting test
}

async function parkPointerOverProjectsSea(page) {
  // Park mouse once over open area of Projects scene and NEVER move it again
  await page.mouse.move(640, 320);
  await sleep(150);
}

function makeTrackpadStream(dir, count = 30, durationMs = 600, startDelta = 40) {
  const stepWait = Math.round(durationMs / count);
  return Array.from({ length: count }, (_, i) => ({
    dy: dir * Math.max(1, Number((startDelta * Math.exp(-i * 0.085)).toFixed(2))),
    waitMs: i === 0 ? 0 : stepWait,
  }));
}

async function sendRealNotches(page, count, dy, intervalMs) {
  for (let i = 0; i < count; i += 1) {
    await page.mouse.wheel(0, dy);
    if (i < count - 1) await sleep(intervalMs);
  }
}

async function sendRealStream(page, events) {
  for (const ev of events) {
    if (ev.waitMs > 0) await sleep(ev.waitMs);
    await page.mouse.wheel(0, ev.dy);
  }
}

async function main() {
  const preview = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'],
    { stdio: 'ignore', shell: process.platform === 'win32' }
  );

  const results = [];
  const add = (name, passed, details = '') => {
    results.push({ name, passed, details });
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name} -> ${details}`);
  };

  try {
    await waitServer(BASE_URL);
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: false,
      args: ['--window-size=1320,820'],
    });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();

    try {
      await page.goto(`${BASE_URL}/?test=1&quality=high`, { waitUntil: 'domcontentloaded' });
      await waitReady(page);
      await page.evaluate(() => {
        window.__dbgW = [];
        window.addEventListener('wheel', (e) => {
          const s = window.__app?.state?.();
          window.__dbgW.push(`${Math.round(performance.now())}:dy=${Math.round(e.deltaY)}:i=${s?.carousel?.index}:t=${s?.target}`);
          if (window.__dbgW.length > 20) window.__dbgW.shift();
        }, { capture: true, passive: true });
      });
      await jumpTo(page, 3);
      await parkPointerOverProjectsSea(page);
      const dpr = await page.evaluate(() => window.devicePixelRatio || 1);
      const scaleWheel = (v) => v / dpr;

      // (a) 6 notches 100 ms apart from card 1 reach card 7 and stay in Projects, <= 1.6s
      await resetToCard(page, 0);
      const tA0 = Date.now();
      await sendRealNotches(page, 6, scaleWheel(100), 100);
      let reached = false;
      while (Date.now() - tA0 < 1600) {
        const s = await page.evaluate(() => window.__app.state());
        if (s.carousel.index === 6 && s.target === 3 && s.chapter === 3) {
          reached = true;
          break;
        }
        await sleep(30);
      }
      const elapsedA = Date.now() - tA0;
      await sleep(350);
      const endA = await page.evaluate(() => window.__app.state());
      add(
        '(a) 6 notches 100ms apart: card 1 -> card 7, stay in Projects (<=1.6s)',
        reached && endA.carousel.index === 6 && endA.target === 3 && elapsedA <= 1600,
        `idx=${endA.carousel.index} ch=${endA.chapter} tgt=${endA.target} time=${elapsedA}ms`
      );

      // (b) from card 4 (idx 3), 5 notches 100 ms apart toward card 1 (2 extra) end on card 1, no exit
      await resetToCard(page, 3);
      await sendRealNotches(page, 5, scaleWheel(-100), 100);
      await sleep(600);
      const endB = await page.evaluate(() => window.__app.state());
      add(
        '(b) card 4 -> 5 notches -100px @100ms: end on card 1, no exit',
        endB.carousel.index === 0 && endB.target === 3 && endB.chapter === 3,
        `idx=${endB.carousel.index} ch=${endB.chapter} tgt=${endB.target}`
      );

      // (c) at card 7 (idx 6) after lock, 4 more notches 100 ms apart exit to next chapter (4)
      await resetToCard(page, 6);
      await sendRealNotches(page, 4, scaleWheel(100), 100);
      await page.waitForFunction(() => window.__app.state().target === 4, null, { timeout: 2500 }).catch(() => {});
      const tgtC = await page.evaluate(() => window.__app.state().target);
      add(
        '(c) card 7 -> 4 notches +100px @100ms exit to Certificates (4)',
        tgtC === 4,
        `tgt=${tgtC}`
      );
      await waitSettled(page, tgtC);

      // (d) trackpad stream 30 events / 600ms from card 1 moves ~3 cards, no exit;
      //     same stream at card 7 after lock does NOT exit unless accumulating 300px
      await resetToCard(page, 0);
      await page.evaluate(() => { window.__dbgSum = 0; window.__dbgSumFn = (e) => { if (Math.abs(e.deltaY) >= 8) window.__dbgSum += Math.abs(e.deltaY); }; window.addEventListener('wheel', window.__dbgSumFn, { capture: true, passive: true }); });
      await sendRealStream(page, makeTrackpadStream(1, 30, 600, 28));
      await sleep(500);
      const endD1 = await page.evaluate(() => {
        window.removeEventListener('wheel', window.__dbgSumFn, { capture: true });
        return { s: window.__app.state(), sum: Math.round(window.__dbgSum) };
      });
      const expectedD1 = Math.floor(endD1.sum / 100);
      const d1Ok = endD1.s.carousel.index === expectedD1 && endD1.s.carousel.index >= 2 && endD1.s.carousel.index <= 4 && endD1.s.target === 3;

      await resetToCard(page, 6);
      await sendRealStream(page, makeTrackpadStream(1, 30, 600, 28));
      await sleep(500);
      const endD2 = await page.evaluate(() => window.__app.state());
      const d2Ok = endD2.target === 3 && endD2.carousel.index === 6;
      add(
        '(d) trackpad stream fwd: card 1 moves ~3 cards & no exit; end card no exit',
        d1Ok && d2Ok,
        `from0->idx=${endD1.s.carousel.index} (deliveredSum=${endD1.sum}px, exp=${expectedD1}),tgt=${endD1.s.target} | from6->idx=${endD2.carousel.index},tgt=${endD2.target}`
      );

      // (e) reverse: trackpad stream at card 1 after lock does NOT exit;
      //     4 notches -100px @100ms exit back to Stack (2)
      await resetToCard(page, 0);
      await sendRealStream(page, makeTrackpadStream(-1, 30, 600, scaleWheel(40)));
      await sleep(500);
      const endE1 = await page.evaluate(() => window.__app.state());
      const e1Ok = endE1.target === 3 && endE1.carousel.index === 0;

      await page.evaluate(() => { window.__dbgW = []; });
      await sendRealNotches(page, 4, scaleWheel(-100), 100);
      await page.waitForFunction(() => window.__app.state().target === 2, null, { timeout: 2500 }).catch(() => {});
      const endE2 = await page.evaluate(() => ({ s: window.__app.state(), log: window.__dbgW }));
      add(
        '(e) reverse: card 1 trackpad no exit; 4 notches -100px @100ms exit to Stack (2)',
        e1Ok && endE2.s.target === 2,
        `trackpad->tgt=${endE1.target} | 4notches->tgt=${endE2.s.target},idx=${endE2.s.carousel.index}`
      );
    } finally {
      await ctx.close();
      await browser.close();
    }
  } finally {
    killTree(preview);
  }

  const fails = results.filter((r) => !r.passed).length;
  console.log(`\nREAL CHROME WHEEL failures: ${fails}`);
  process.exit(fails > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('REAL CHROME WHEEL ERROR:', err.message);
  process.exit(2);
});
