import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 4178;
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
    try { const r = await fetch(url); if (r.ok) return; } catch {}
    await sleep(200);
  }
  throw new Error('preview server timeout');
}

async function waitReady(page) {
  await page.waitForFunction(() => document.body?.dataset?.ready === 'true' && Boolean(window.__app?.state?.()?.ready), null, { timeout: 30000 });
  await sleep(400);
}

async function waitSettled(page, ch, timeout = 8000) {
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

async function main() {
  const preview = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', shell: process.platform === 'win32' });
  const results = [];
  const add = (name, passed, details = '') => {
    results.push({ name, passed, details });
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name} -> ${details}`);
  };

  try {
    await waitServer(BASE_URL);
    const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--window-size=1320,820'] });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();

    await page.goto(`${BASE_URL}/?test=1&quality=low&debug=input`, { waitUntil: 'domcontentloaded' });
    await waitReady(page);

    // 1. Park pointer on empty sea (640, 260) and never move: full 0->5 and 5->0 (900ms apart)
    await page.mouse.move(640, 260);
    await sleep(200);
    let okRun = true;
    const notes = [];
    for (const ch of [0, 1, 2, 4]) {
      await jumpTo(page, ch);
      await sleep(900);
      await page.mouse.wheel(0, 100);
      await sleep(200);
      const t = await page.evaluate(() => window.__app.state().target);
      if (t !== ch + 1) { okRun = false; notes.push(`fwd ch${ch}->${t}`); }
      await waitSettled(page, Math.min(5, Math.max(0, t)));
    }
    for (const ch of [5, 2, 1]) {
      await jumpTo(page, ch);
      await sleep(900);
      await page.mouse.wheel(0, -100);
      await sleep(200);
      const t = await page.evaluate(() => window.__app.state().target);
      if (t !== ch - 1) { okRun = false; notes.push(`back ch${ch}->${t}`); }
      await waitSettled(page, Math.min(5, Math.max(0, t)));
    }
    add('Empty sea: 1 notch = +1/-1 every non-Projects chapter (900ms)', okRun, notes.join(' | ') || 'clean');

    // 2. Parked directly over center of floating item (Stack, Certificates, Contact) & Certs pill
    const itemIssues = [];
    for (const [ch, dir, exp] of [[2, 100, 3], [4, 100, 5], [4, -100, 3], [5, -100, 4]]) {
      await jumpTo(page, ch);
      await sleep(600);
      const pt = await page.evaluate(() => {
        const it = window.__app.state().items?.[0];
        return it?.screen ? { x: Math.round(it.screen.x), y: Math.round(it.screen.y), id: it.id } : null;
      });
      if (!pt) { itemIssues.push(`ch${ch}: no item`); continue; }
      await page.mouse.move(pt.x, pt.y);
      await sleep(900); // wait without moving pointer so item also gently drifts under parked pointer
      await page.mouse.wheel(0, dir);
      await sleep(220);
      const t = await page.evaluate(() => window.__app.state().target);
      if (t !== exp) itemIssues.push(`ch${ch} over ${pt.id} dir=${dir} -> tgt=${t} (!=${exp})`);
      await waitSettled(page, Math.min(5, Math.max(0, t)));
    }

    // Also test parked on Certificates "All certificates" pill!
    await jumpTo(page, 4);
    await sleep(500);
    const pillBox = await page.locator('[data-testid="sea-header"] a').boundingBox();
    if (pillBox) {
      await page.mouse.move(pillBox.x + pillBox.width / 2, pillBox.y + pillBox.height / 2);
      await sleep(900);
      await page.mouse.wheel(0, 100);
      await sleep(220);
      const t = await page.evaluate(() => window.__app.state().target);
      if (t !== 5) itemIssues.push(`ch4 over All-certificates pill -> tgt=${t} (!=5)`);
      await waitSettled(page, Math.min(5, Math.max(0, t)));
    }
    add('Floating items & Certificates pill: parked wheel never stalls', itemIssues.length === 0, itemIssues.join(' | ') || 'clean');

    await ctx.close();
    await browser.close();
  } finally {
    killTree(preview);
  }

  const fails = results.filter((r) => !r.passed).length;
  console.log(`\nFIX A REAL CHROME failures: ${fails}`);
  process.exit(fails > 0 ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(2); });
