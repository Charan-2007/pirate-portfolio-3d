import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = 4180;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const OUT_DIR = path.resolve('verify');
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

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const preview = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', shell: process.platform === 'win32' });
  try {
    await waitServer(BASE_URL);
    const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--window-size=1320,820'] });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE_URL}/?test=1&quality=high`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body?.dataset?.ready === 'true' && Boolean(window.__app?.state?.()?.ready), null, { timeout: 30000 });

    // Capture exact staggered sequence frames + final settled frame
    const delays = [
      ['hero-f1-word1.png', 220],
      ['hero-f2-word2.png', 480],
      ['hero-f3-word3.png', 480],
      ['hero-f4-settled.png', 950],
    ];
    for (const [name, waitMs] of delays) {
      await sleep(waitMs);
      await page.screenshot({ path: path.join(OUT_DIR, name) });
      console.log(`Captured ${name}`);
    }

    await ctx.close();
    await browser.close();
  } finally {
    killTree(preview);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
