import fs from 'node:fs';
import path from 'node:path';

export const defaultUrl = 'https://mingshendu.com';

// Crisp 5x7 uppercase/digit bitmap font for timestamp labels on contact sheets (no external deps)
const FONT = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  'C': ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  'D': ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  'G': ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  'I': ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  'J': ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  'Q': ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  'X': ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '>': ['10000', '01000', '00100', '00010', '00100', '01000', '10000'],
};

function drawLabel(png, x0, y0, text, scale = 1) {
  const s = String(text).toUpperCase();
  const tw = s.length * 6 * scale + 6;
  const th = 7 * scale + 4;
  for (let y = Math.max(0, y0); y < Math.min(png.height, y0 + th); y += 1) {
    for (let x = Math.max(0, x0); x < Math.min(png.width, x0 + tw); x += 1) {
      const i = (y * png.width + x) * 4;
      png.data[i] = Math.round(png.data[i] * 0.25);
      png.data[i + 1] = Math.round(png.data[i + 1] * 0.25);
      png.data[i + 2] = Math.round(png.data[i + 2] * 0.3);
      png.data[i + 3] = 255;
    }
  }
  for (let c = 0; c < s.length; c += 1) {
    const g = FONT[s[c]] || FONT[' '];
    for (let r = 0; r < 7; r += 1) {
      for (let k = 0; k < 5; k += 1) {
        if (g[r][k] !== '1') continue;
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            const px = x0 + 3 + c * 6 * scale + k * scale + dx;
            const py = y0 + 2 + r * scale + dy;
            if (px < 0 || py < 0 || px >= png.width || py >= png.height) continue;
            const i = (py * png.width + px) * 4;
            png.data[i] = 250;
            png.data[i + 1] = 248;
            png.data[i + 2] = 230;
            png.data[i + 3] = 255;
          }
        }
      }
    }
  }
}

function buildLabeledSheet(ctx, items, cols, cellW, cellH, outFile) {
  const { PNG, framesDir, loadPng } = ctx;
  if (!items.length) return null;
  const rows = Math.ceil(items.length / cols);
  const out = new PNG({ width: cols * cellW, height: rows * cellH });
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i] = 18;
    out.data[i + 1] = 20;
    out.data[i + 2] = 26;
    out.data[i + 3] = 255;
  }
  items.forEach((it, idx) => {
    const png = typeof it.file === 'string' ? loadPng(it.file) : it.png;
    if (!png) return;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    for (let dy = 0; dy < cellH - 2; dy += 1) {
      const sy = Math.min(png.height - 1, Math.floor((dy / (cellH - 2)) * png.height));
      for (let dx = 0; dx < cellW - 2; dx += 1) {
        const sx = Math.min(png.width - 1, Math.floor((dx / (cellW - 2)) * png.width));
        const si = (sy * png.width + sx) * 4;
        const di = ((row * cellH + dy) * out.width + (col * cellW + dx)) * 4;
        out.data[di] = png.data[si];
        out.data[di + 1] = png.data[si + 1];
        out.data[di + 2] = png.data[si + 2];
        out.data[di + 3] = 255;
      }
    }
    drawLabel(out, col * cellW + 4, row * cellH + 4, it.label, 1);
  });
  fs.writeFileSync(path.join(framesDir, outFile), PNG.sync.write(out));
  return outFile;
}

async function launchChrome(chromium) {
  return chromium.launch({
    channel: 'chrome',
    headless: false,
    args: [
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--window-size=1320,860',
    ],
  });
}

async function waitForInteractive(page, sleep) {
  for (let i = 0; i < 60; i += 1) {
    const ok = await page.evaluate(() => {
      const txt = document.body?.innerText || '';
      const c = document.querySelector('canvas');
      return Boolean(c && c.width >= 600 && !/Loading\s+\d+%/i.test(txt));
    }).catch(() => false);
    if (ok) {
      await sleep(2500);
      return true;
    }
    await sleep(500);
  }
  return false;
}

// Live DOM sampler running inside page via requestAnimationFrame
async function startDomSampler(page, maxMs) {
  return page.evaluate((duration) => {
    window.__msSamples = [];
    window.__msSampling = true;
    const t0 = performance.now();
    const tick = () => {
      const t = Math.round((performance.now() - t0) * 10) / 10;
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const labels = [];
      for (const el of document.querySelectorAll('a, button')) {
        const txt = (el.innerText || '').trim().replace(/\s+/g, ' ');
        if (!txt || txt.length > 36) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const cs = getComputedStyle(el);
        const op = Number(cs.opacity);
        if (op < 0.02 || cs.visibility === 'hidden') continue;
        // Skip left tick list & bottom controls bar during island label tracking
        if (/^(0\d|1\d)\s/.test(txt)) continue;
        labels.push({
          t: txt,
          x: Math.round(r.x * 10) / 10,
          y: Math.round(r.y * 10) / 10,
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
          cx: Math.round(((r.x + r.width * 0.5) / vw) * 10000) / 10000,
          cy: Math.round(((r.y + r.height * 0.5) / vh) * 10000) / 10000,
          op: Math.round(op * 100) / 100,
          tr: cs.transform === 'none' ? '' : cs.transform.slice(0, 60),
        });
      }
      const c = document.querySelector('canvas');
      window.__msSamples.push({
        t,
        hash: location.hash,
        cw: c ? c.width : 0,
        ch: c ? c.height : 0,
        dpr: window.devicePixelRatio,
        labels,
      });
      if (window.__msSampling && performance.now() - t0 < duration) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
    return true;
  }, maxMs);
}

async function stopDomSampler(page) {
  return page.evaluate(() => {
    window.__msSampling = false;
    const out = window.__msSamples || [];
    window.__msSamples = [];
    return out;
  });
}

async function snapshotDom(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const norm = (r) => ({
      x: Math.round(r.x),
      y: Math.round(r.y),
      w: Math.round(r.width),
      h: Math.round(r.height),
      cx: Number(((r.x + r.width * 0.5) / vw).toFixed(4)),
      cy: Number(((r.y + r.height * 0.5) / vh).toFixed(4)),
    });
    const canvases = Array.from(document.querySelectorAll('canvas')).map((c) => {
      const r = c.getBoundingClientRect();
      return { w: c.width, h: c.height, cssW: Math.round(r.width), cssH: Math.round(r.height), rect: norm(r) };
    });
    const controls = Array.from(document.querySelectorAll('button, a')).map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        aria: el.getAttribute('aria-label') || '',
        href: el.getAttribute('href') || '',
        opacity: Number(Number(cs.opacity).toFixed(2)),
        visible: r.width > 0 && r.height > 0 && Number(cs.opacity) > 0.05 && cs.visibility !== 'hidden',
        rect: norm(r),
      };
    }).filter((x) => x.visible);

    const headings = Array.from(document.querySelectorAll('h1, h2, h3, p')).map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 100),
        fontSize: cs.fontSize,
        opacity: Number(Number(cs.opacity).toFixed(2)),
        rect: norm(r),
      };
    }).filter((x) => x.text && x.rect.w > 0 && x.rect.h > 0 && x.opacity > 0.05);

    return { url: location.href, hash: location.hash, dpr: window.devicePixelRatio, canvases, controls, headings };
  });
}

async function clickControlByText(page, reSource) {
  return page.evaluate((src) => {
    const re = new RegExp(src, 'i');
    const els = Array.from(document.querySelectorAll('button, a'));
    const hit = els.find((el) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
      const label = ((el.innerText || '') + ' ' + (el.getAttribute('aria-label') || '')).trim().replace(/\s+/g, ' ');
      return re.test(label);
    });
    if (!hit) return null;
    hit.click();
    return (hit.innerText || hit.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
  }, reSource);
}

async function clickLeftTick(page, labelRe) {
  return page.evaluate((src) => {
    const re = new RegExp(src, 'i');
    const btns = Array.from(document.querySelectorAll('button'));
    const hit = btns.find((b) => re.test((b.innerText || '').trim().replace(/\s+/g, ' ')));
    if (!hit) return null;
    hit.click();
    return (hit.innerText || '').trim().replace(/\s+/g, ' ');
  }, labelRe);
}

export async function run(ctx) {
  const { chromium, url, args, outFrames, VW, VH, sleep, saveJson, buildSmoothPath, replayPath, recordScreencast, sampleRafDeltas, summarizeDeltas } = ctx;
  const phase = args.phase || 'full';

  if (phase === 'clean3') {
    console.log(`[mingshendu clean3] Opening ${url} (Load 3 for true 3D tour M3/M4/M5/M6/M8)...`);
    const browser = await launchChrome(chromium);
    const context = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const cdp = await page.context().newCDPSession(page);

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await waitForInteractive(page, sleep);

    const ensureTourView = async () => {
      await page.evaluate(() => {
        const closeBtn = Array.from(document.querySelectorAll('button')).find((b) => /close the chart|back to the tour/i.test((b.innerText || '') + ' ' + (b.getAttribute('aria-label') || '')));
        if (closeBtn && closeBtn.getBoundingClientRect().width > 0) closeBtn.click();
      });
      await sleep(800);
    };

    const clickAria = async (reSrc) => page.evaluate((src) => {
      const re = new RegExp(src, 'i');
      const hit = Array.from(document.querySelectorAll('button, a')).find((el) => re.test((el.getAttribute('aria-label') || '').trim()));
      if (!hit) return null;
      hit.click();
      return hit.getAttribute('aria-label');
    }, reSrc);

    const goHash = async (hash) => {
      await page.evaluate((h) => { location.hash = h; }, hash);
    };

    // Sample scrollY + active card + floating DOM labels + canvas dimensions
    const startTourSampler = async (maxMs) => page.evaluate((dur) => {
      window.__msT = [];
      window.__msTOn = true;
      const t0 = performance.now();
      const tick = () => {
        const t = Math.round((performance.now() - t0) * 10) / 10;
        const c = document.querySelector('canvas');
        const cards = [];
        for (const h2 of document.querySelectorAll('h2')) {
          const r = h2.getBoundingClientRect();
          if (r.bottom < -120 || r.top > window.innerHeight + 120) continue;
          const card = h2.closest('article, section, div') || h2;
          const cr = card.getBoundingClientRect();
          cards.push({
            title: (h2.innerText || '').trim(),
            hy: Math.round(r.y * 10) / 10,
            hx: Math.round(r.x * 10) / 10,
            hw: Math.round(r.width * 10) / 10,
            cx: Math.round(cr.x * 10) / 10,
            cy: Math.round(cr.y * 10) / 10,
            cw: Math.round(cr.width * 10) / 10,
            ch: Math.round(cr.height * 10) / 10,
            op: Math.round(Number(getComputedStyle(h2).opacity) * 100) / 100,
          });
        }
        window.__msT.push({
          t,
          sy: Math.round(window.scrollY || document.scrollingElement?.scrollTop || 0),
          sh: Math.round(document.scrollingElement?.scrollHeight || 0),
          hash: location.hash,
          cw: c ? c.width : 0,
          ch: c ? c.height : 0,
          dpr: window.devicePixelRatio,
          cards,
        });
        if (window.__msTOn && performance.now() - t0 < dur) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, maxMs);

    const stopTourSampler = async () => page.evaluate(() => {
      window.__msTOn = false;
      const out = window.__msT || [];
      window.__msT = [];
      return out;
    });

    await ensureTourView();

    // First capture the Chart label list cleanly by reading button positions with aria-label on Chart
    const m2Click = await clickAria('^Open the chart|^Chart$');
    await sleep(2200);
    const chartMap = await page.evaluate(() => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      return Array.from(document.querySelectorAll('button, a'))
        .map((el) => {
          const r = el.getBoundingClientRect();
          const aria = el.getAttribute('aria-label') || '';
          const txt = (el.innerText || '').trim().replace(/\s+/g, ' ');
          return {
            txt, aria, href: el.getAttribute('href') || '',
            cx: Number(((r.x + r.width * 0.5) / vw).toFixed(4)),
            cy: Number(((r.y + r.height * 0.5) / vh).toFixed(4)),
            w: Math.round(r.width), h: Math.round(r.height),
            vis: r.width > 0 && r.height > 0 && Number(getComputedStyle(el).opacity) > 0.1 && r.top >= -10 && r.bottom <= vh + 10,
          };
        })
        .filter((x) => x.vis && (x.txt || x.aria));
    });
    saveJson('ms-m2-chart-exact.json', { opened: m2Click, items: chartMap });
    await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => /close the chart/i.test((x.innerText || '') + ' ' + (x.getAttribute('aria-label') || '')));
      if (b) b.click();
    });
    await sleep(2000);

    // M3: Rest on Makerfern (3D sailing view)
    console.log('  M3b: Makerfern & Cuescribe in 3D view...');
    await clickAria('^01 Makerfern');
    await sleep(3600);
    const m3bMf = await snapshotDom(page);
    await page.screenshot({ path: path.join(outFrames, 'ms-m3b-makerfern.png') });
    const m3bScrollInfo = await page.evaluate(() => ({
      sy: Math.round(window.scrollY || 0),
      sh: Math.round(document.scrollingElement?.scrollHeight || 0),
      ih: window.innerHeight,
      hash: location.hash,
    }));

    // 6s idle sway on Makerfern
    await page.mouse.move(12, 12);
    await sleep(800);
    const m3bIdleRec = await recordScreencast(cdp, 'ms-m3b-idle', 5500);

    // Pointer parallax sweep (2s across viewport)
    const pPts = buildSmoothPath({ x: 100, y: 360 }, { x: 1180, y: 360 }, 2000, 16);
    const m3bParallaxRec = await recordScreencast(cdp, 'ms-m3b-parallax', 2600, {
      during: async () => {
        await sleep(200);
        await replayPath(page, pPts);
        await sleep(400);
      },
    });

    await clickAria('^02 Cuescribe');
    await sleep(3600);
    const m3bCue = await snapshotDom(page);
    await page.screenshot({ path: path.join(outFrames, 'ms-m3b-cuescribe.png') });
    saveJson('ms-m3b-rest.json', {
      scrollInfo: m3bScrollInfo,
      makerfern: m3bMf,
      cuescribe: m3bCue,
      idle: { fps: m3bIdleRec.fps, frameCount: m3bIdleRec.frameCount, frameMeta: m3bIdleRec.frames },
      parallax: { fps: m3bParallaxRec.fps, frameCount: m3bParallaxRec.frameCount, frameMeta: m3bParallaxRec.frames },
    });

    // M4: True 3D island-to-island transitions (01->02, 01->05)
    console.log('  M4b: 01->02 and 01->05 transitions...');
    await clickAria('^01 Makerfern');
    await sleep(3600);
    await startTourSampler(4800);
    const m4b12 = await recordScreencast(cdp, 'ms-m4b-1to2', 4200, {
      during: async () => {
        await sleep(250);
        const c = await clickAria('^02 Cuescribe');
        console.log('  M4b 1->2 click:', c);
        await sleep(3600);
      },
    });
    const m4b12Dom = await stopTourSampler(page);

    await sleep(1200);
    await clickAria('^01 Makerfern');
    await sleep(3600);
    await startTourSampler(5600);
    const m4b15 = await recordScreencast(cdp, 'ms-m4b-1to5', 4800, {
      during: async () => {
        await sleep(250);
        const c = await clickAria('^05 OfferVet');
        console.log('  M4b 1->5 click:', c);
        await sleep(4200);
      },
    });
    const m4b15Dom = await stopTourSampler(page);

    // Also test Next: anchor inside active Makerfern card
    await sleep(1200);
    await clickAria('^01 Makerfern');
    await sleep(3400);
    const m4bNext = await page.evaluate(() => {
      const a = Array.from(document.querySelectorAll('a[href="#cuescribe"]')).find((el) => /next/i.test(el.innerText || el.getAttribute('aria-label') || ''));
      if (!a) return { found: false };
      const r = a.getBoundingClientRect();
      a.click();
      return { found: true, txt: a.innerText, rectY: Math.round(r.y) };
    });
    await sleep(3200);
    const m4bNextEnd = await page.evaluate(() => ({ sy: Math.round(window.scrollY || 0), hash: location.hash }));

    saveJson('ms-m4b-trans.json', {
      t1to2: { fps: m4b12.fps, frameCount: m4b12.frameCount, frameMeta: m4b12.frames, dom: m4b12Dom },
      t1to5: { fps: m4b15.fps, frameCount: m4b15.frameCount, frameMeta: m4b15.frames, dom: m4b15Dom },
      nextLinkTest: { clicked: m4bNext, end: m4bNextEnd },
    });

    // M6b: True #house & #credits
    console.log('  M6b: #house & #credits...');
    await clickAria('house');
    await sleep(3800);
    const m6bHouse = await snapshotDom(page);
    await page.screenshot({ path: path.join(outFrames, 'ms-m6b-house.png') });
    await goHash('#credits');
    await sleep(3400);
    const m6bCredits = await snapshotDom(page);
    await page.screenshot({ path: path.join(outFrames, 'ms-m6b-credits.png') });
    saveJson('ms-m6b-end.json', { house: m6bHouse, credits: m6bCredits });

    // M8b: Fast input consistency from Makerfern (real aria clicks + hash + held ArrowRight)
    console.log('  M8b: Fast input stress tests...');
    await clickAria('^01 Makerfern');
    await sleep(3600);
    await startTourSampler(6200);
    const m8bRapid = await recordScreencast(cdp, 'ms-m8b-rapid5', 5600, {
      during: async () => {
        await sleep(150);
        for (const re of ['^02 Cuescribe', '^03 Forthsay', '^04 Firmcounter', '^05 OfferVet', '^06 Fairsize']) {
          await clickAria(re);
          await sleep(80);
        }
        await sleep(4800);
      },
    });
    const m8bRapidDom = await stopTourSampler(page);

    await sleep(1000);
    await clickAria('^01 Makerfern');
    await sleep(3400);
    await startTourSampler(5200);
    await clickAria('^04 Firmcounter');
    await sleep(380);
    await clickAria('^01 Makerfern');
    await sleep(4400);
    const m8bBackDom = await stopTourSampler(page);

    await sleep(1000);
    await clickAria('^01 Makerfern');
    await sleep(3400);
    await startTourSampler(5200);
    await clickAria('^06 Fairsize');
    await sleep(300);
    await goHash('#pencilhop');
    await sleep(4400);
    const m8bHashDom = await stopTourSampler(page);

    await sleep(1000);
    await clickAria('^01 Makerfern');
    await sleep(3400);
    const sy0 = await page.evaluate(() => Math.round(window.scrollY || 0));
    await page.keyboard.down('ArrowDown');
    await sleep(1500);
    await page.keyboard.up('ArrowDown');
    await sleep(2500);
    const sy1 = await page.evaluate(() => ({ sy: Math.round(window.scrollY || 0), hash: location.hash }));

    // Also test Next click at Credits ("Sail again")
    await goHash('#credits');
    await sleep(2600);
    const sail = await page.evaluate(() => {
      const a = Array.from(document.querySelectorAll('a, button')).find((el) => /sail again/i.test(el.innerText || ''));
      if (!a) return null;
      a.click();
      return { text: a.innerText, href: a.getAttribute('href') || '' };
    });
    await sleep(2600);
    const afterSail = await page.evaluate(() => ({ sy: Math.round(window.scrollY || 0), hash: location.hash }));

    // Helm controls text check (enter & read top HUD, exit)
    await clickAria('^Take the helm');
    await sleep(1200);
    const helmHud = await page.evaluate(() =>
      Array.from(document.querySelectorAll('div, span, button, p'))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= 720 && el.children.length === 0;
        })
        .map((el) => (el.innerText || el.getAttribute('aria-label') || '').trim())
        .filter((t) => t && t.length <= 60)
        .slice(0, 40)
    );
    saveJson('ms-m8b-fast.json', {
      rapid5: { fps: m8bRapid.fps, frameCount: m8bRapid.frameCount, frameMeta: m8bRapid.frames, dom: m8bRapidDom },
      midTripReverse: { dom: m8bBackDom },
      hashMidTrip: { dom: m8bHashDom },
      holdArrowDown: { sy0, end: sy1 },
      sailAgain: { clicked: sail, after: afterSail },
      helmHud,
    });

    console.log('[mingshendu clean3] Complete!');
    await browser.close();
    return;
  }

  if (phase === 'probe') {
    const browser = await launchChrome(chromium);
    const context = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const cdp = await page.context().newCDPSession(page);
    const m1Rec = await recordScreencast(cdp, 'm1-loader', 25000, {
      during: async () => {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await page.waitForLoadState('networkidle', { timeout: 25000 }).catch(() => {});
        await sleep(5000);
      },
    });
    saveJson('m1-loader.json', { frameCount: m1Rec.frameCount, spanMs: m1Rec.spanMs, fps: m1Rec.fps, frameMeta: m1Rec.frames });
    await browser.close();
    return;
  }

  console.log(`[mingshendu full] Opening ${url} (single page load for M2-M10)...`);
  const browser = await launchChrome(chromium);
  const context = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const cdp = await page.context().newCDPSession(page);

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const ready = await waitForInteractive(page, sleep);
  console.log('  interactive:', ready);

  // Capture exact M0 hash/chapter list from DOM
  const m0Full = await page.evaluate(() => {
    const anchors = Array.from(document.querySelectorAll('a[href^="#"]')).map((a) => ({
      text: (a.innerText || '').trim().replace(/\s+/g, ' '),
      href: a.getAttribute('href'),
    }));
    const tickButtons = Array.from(document.querySelectorAll('button'))
      .map((b) => ({
        text: (b.innerText || '').trim().replace(/\s+/g, ' '),
        aria: b.getAttribute('aria-label') || '',
        rect: (() => { const r = b.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })(),
      }))
      .filter((b) => /^(0\d|1\d)\s|house|credit|chart|helm|sound|quest|night|day/i.test(b.text + b.aria));
    const canvases = Array.from(document.querySelectorAll('canvas')).map((c) => {
      const r = c.getBoundingClientRect();
      return { w: c.width, h: c.height, cssW: Math.round(r.width), cssH: Math.round(r.height), parentCls: (c.parentElement?.className || '').slice(0, 60) };
    });
    return { anchors, tickButtons, canvases, hash: location.hash, url: location.href };
  });
  saveJson('ms-m0-map.json', m0Full);

  // --- M7 + M2: CHART VIEW (enter, rest, exit) ---
  console.log('  M7/M2: Chart enter, rest, exit...');
  await sleep(1200);
  await startDomSampler(page, 4000);
  const m7Enter = await recordScreencast(cdp, 'ms-m7-enter', 3200, {
    during: async () => {
      await sleep(200);
      await clickControlByText(page, '^Chart$|^Open the chart$');
      await sleep(2600);
    },
  });
  const m7EnterDom = await stopDomSampler(page);
  await sleep(1000);
  const m2ChartDom = await snapshotDom(page);
  await page.screenshot({ path: path.join(outFrames, 'ms-m2-chart-rest.png') });
  saveJson('ms-m2-chart.json', { rest: m2ChartDom });

  await startDomSampler(page, 4000);
  const m7Exit = await recordScreencast(cdp, 'ms-m7-exit', 3200, {
    during: async () => {
      await sleep(200);
      const closed = await clickControlByText(page, '^Close$|^Chart$');
      console.log('  Chart exit click:', closed);
      await sleep(2600);
    },
  });
  const m7ExitDom = await stopDomSampler(page);
  saveJson('ms-m7-chart-trans.json', {
    enter: { fps: m7Enter.fps, frameCount: m7Enter.frameCount, frameMeta: m7Enter.frames, dom: m7EnterDom },
    exit: { fps: m7Exit.fps, frameCount: m7Exit.frameCount, frameMeta: m7Exit.frames, dom: m7ExitDom },
  });

  // --- M3: CAMERA AT REST, IDLE SWAY (6s) & POINTER PARALLAX ---
  console.log('  M3: Rest on Makerfern, idle sway, pointer parallax...');
  await clickLeftTick(page, '^01 Makerfern');
  await sleep(3200);
  await page.mouse.move(12, 12);
  await sleep(1200);
  const m3Snap = await snapshotDom(page);
  await page.screenshot({ path: path.join(outFrames, 'ms-m3-makerfern.png') });
  const m9IdleRaf = summarizeDeltas(await sampleRafDeltas(page, 3500));

  await startDomSampler(page, 6500);
  const m3Idle = await recordScreencast(cdp, 'ms-m3-idle', 6000);
  const m3IdleDom = await stopDomSampler(page);

  // Pointer parallax sweep
  const parallaxPts = buildSmoothPath({ x: 120, y: 360 }, { x: 1160, y: 360 }, 2000, 16);
  await startDomSampler(page, 3200);
  await sleep(200);
  await replayPath(page, parallaxPts);
  await sleep(800);
  const m3ParallaxDom = await stopDomSampler(page);

  // Also grab Cuescribe rest snapshot
  await clickLeftTick(page, '^02 Cuescribe');
  await sleep(3200);
  const m3CueSnap = await snapshotDom(page);
  await page.screenshot({ path: path.join(outFrames, 'ms-m3-cuescribe.png') });
  saveJson('ms-m3-rest.json', {
    makerfern: m3Snap,
    cuescribe: m3CueSnap,
    idleFps: m3Idle.fps,
    idleFrameCount: m3Idle.frameCount,
    idleFrameMeta: m3Idle.frames,
    idleDom: m3IdleDom,
    parallaxDom: m3ParallaxDom,
  });

  // --- M4: ISLAND-TO-ISLAND TRANSITIONS (01->02 Next:, 02->03 Next:, 01->05 jump) ---
  console.log('  M4: Transitions (01->02, 02->03, 01->05)...');
  await clickLeftTick(page, '^01 Makerfern');
  await sleep(3200);

  await startDomSampler(page, 5000);
  let m9TransRaf = null;
  const m4t1 = await recordScreencast(cdp, 'ms-m4-1to2', 4500, {
    during: async () => {
      m9TransRaf = sampleRafDeltas(page, 3200);
      await sleep(250);
      const c = await clickControlByText(page, 'Next:\\s*Cuescribe');
      console.log('  M4 1->2 click:', c);
      await sleep(3800);
    },
  });
  const m4t1Dom = await stopDomSampler(page);
  const m9TransSummary = summarizeDeltas(await m9TransRaf);

  await sleep(1200);
  await startDomSampler(page, 5000);
  const m4t2 = await recordScreencast(cdp, 'ms-m4-2to3', 4500, {
    during: async () => {
      await sleep(250);
      const c = await clickControlByText(page, 'Next:\\s*Forthsay');
      console.log('  M4 2->3 click:', c);
      await sleep(3800);
    },
  });
  const m4t2Dom = await stopDomSampler(page);

  await sleep(1200);
  await clickLeftTick(page, '^01 Makerfern');
  await sleep(3200);
  await startDomSampler(page, 6000);
  const m4Jump = await recordScreencast(cdp, 'ms-m4-1to5', 5200, {
    during: async () => {
      await sleep(250);
      const c = await clickLeftTick(page, '^05 OfferVet');
      console.log('  M4 1->5 click:', c);
      await sleep(4500);
    },
  });
  const m4JumpDom = await stopDomSampler(page);

  saveJson('ms-m4-transitions.json', {
    t1to2: { fps: m4t1.fps, frameCount: m4t1.frameCount, frameMeta: m4t1.frames, dom: m4t1Dom },
    t2to3: { fps: m4t2.fps, frameCount: m4t2.frameCount, frameMeta: m4t2.frames, dom: m4t2Dom },
    t1to5: { fps: m4Jump.fps, frameCount: m4Jump.frameCount, frameMeta: m4Jump.frames, dom: m4JumpDom },
  });
  saveJson('ms-m9-pacing.json', { idle: m9IdleRaf, transition1to2: m9TransSummary });

  // --- M5: TAKE THE HELM ---
  console.log('  M5: Take the helm...');
  await sleep(1200);
  await clickLeftTick(page, '^01 Makerfern');
  await sleep(3000);
  const m5HelmClick = await clickControlByText(page, '^Take the helm$');
  await sleep(1200);
  const m5HelmDom = await snapshotDom(page);
  const m5HelmRec = await recordScreencast(cdp, 'ms-m5-helm', 3600, {
    during: async () => {
      await sleep(200);
      await page.keyboard.down('KeyW');
      await sleep(1600);
      await page.keyboard.down('KeyD');
      await sleep(1000);
      await page.keyboard.up('KeyD');
      await page.keyboard.up('KeyW');
      await sleep(600);
    },
  });
  await clickControlByText(page, 'Exit|Stop|Leave|Dock|Tour|Take the helm|Close');
  await sleep(1200);
  saveJson('ms-m5-helm.json', {
    clicked: m5HelmClick,
    dom: m5HelmDom,
    fps: m5HelmRec.fps,
    frameCount: m5HelmRec.frameCount,
    frameMeta: m5HelmRec.frames,
  });

  // --- M6: HOUSE & CREDITS ---
  console.log('  M6: House & Credits...');
  await page.evaluate(() => { location.hash = '#house'; });
  await sleep(3500);
  const m6HouseDom = await snapshotDom(page);
  await page.screenshot({ path: path.join(outFrames, 'ms-m6-house.png') });

  await startDomSampler(page, 4500);
  await clickControlByText(page, 'Next:\\s*the credits');
  await sleep(3500);
  const m6CreditsDom = await snapshotDom(page);
  const m6ToCreditsDom = await stopDomSampler(page);
  await page.screenshot({ path: path.join(outFrames, 'ms-m6-credits.png') });

  // Test Sail again CTA at end
  await startDomSampler(page, 4500);
  const sailClick = await clickControlByText(page, 'Sail again');
  await sleep(3500);
  const m6AfterSail = await snapshotDom(page);
  const m6SailDom = await stopDomSampler(page);
  saveJson('ms-m6-credits.json', {
    house: m6HouseDom,
    credits: m6CreditsDom,
    toCreditsDom: m6ToCreditsDom,
    sailClick,
    afterSailHash: m6AfterSail.hash,
    sailDom: m6SailDom,
  });

  // --- M8: FAST INPUT CONSISTENCY ---
  console.log('  M8: Fast input stress tests...');
  await clickLeftTick(page, '^01 Makerfern');
  await sleep(3200);

  // (a) Click Next 5x rapidly
  await startDomSampler(page, 6500);
  const m8Rapid = await recordScreencast(cdp, 'ms-m8-rapid5', 6000, {
    during: async () => {
      await sleep(150);
      for (let i = 0; i < 5; i += 1) {
        await clickControlByText(page, '^Next:');
        await sleep(90);
      }
      await sleep(5000);
    },
  });
  const m8RapidDom = await stopDomSampler(page);
  const m8RapidEnd = await snapshotDom(page);

  // (b) Next then Back mid-trip
  await sleep(1000);
  await clickLeftTick(page, '^01 Makerfern');
  await sleep(3000);
  await startDomSampler(page, 5500);
  await clickControlByText(page, '^Next:');
  await sleep(450);
  await page.evaluate(() => history.back());
  await sleep(4500);
  const m8BackDom = await stopDomSampler(page);
  const m8BackEndHash = await page.evaluate(() => location.hash);

  // (c) Hash jump + Chart click mid-trip
  await sleep(1000);
  await clickLeftTick(page, '^01 Makerfern');
  await sleep(3000);
  await startDomSampler(page, 5500);
  await clickLeftTick(page, '^06 Fairsize');
  await sleep(350);
  await page.evaluate(() => { location.hash = '#pencilhop'; });
  await sleep(4500);
  const m8HashMidDom = await stopDomSampler(page);
  const m8HashMidEnd = await page.evaluate(() => location.hash);

  // (d) Hold ArrowRight key for 1.5s
  await sleep(1000);
  await clickLeftTick(page, '^01 Makerfern');
  await sleep(3000);
  const m8KeyStart = await page.evaluate(() => location.hash);
  await page.keyboard.down('ArrowRight');
  await sleep(1500);
  await page.keyboard.up('ArrowRight');
  await sleep(3000);
  const m8KeyEnd = await page.evaluate(() => location.hash);

  saveJson('ms-m8-fast.json', {
    rapid5: { endHash: m8RapidEnd.hash, fps: m8Rapid.fps, frameCount: m8Rapid.frameCount, frameMeta: m8Rapid.frames, dom: m8RapidDom },
    nextThenBack: { endHash: m8BackEndHash, dom: m8BackDom },
    hashMidTrip: { endHash: m8HashMidEnd, dom: m8HashMidDom },
    holdArrowRight: { startHash: m8KeyStart, endHash: m8KeyEnd },
  });

  // --- M10: EXTRAS (Quests, Sound, Night toggle) ---
  console.log('  M10: Quests, Sound, Night...');
  await sleep(1200);
  await clickControlByText(page, '^Quests$|^Open quests$');
  await sleep(800);
  const m10Quests = await snapshotDom(page);
  await page.screenshot({ path: path.join(outFrames, 'ms-m10-quests.png') });
  await clickControlByText(page, '^Close$|^Quests$');
  await sleep(1000);

  const soundBefore = await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find((x) => /sound/i.test((x.innerText || '') + (x.getAttribute('aria-label') || '')));
    return b ? (b.innerText || b.getAttribute('aria-label')) : null;
  });
  await clickControlByText(page, 'Sound');
  await sleep(500);
  const soundAfter = await page.evaluate(() => {
    const b = Array.from(document.querySelectorAll('button')).find((x) => /sound/i.test((x.innerText || '') + (x.getAttribute('aria-label') || '')));
    return b ? (b.innerText || b.getAttribute('aria-label')) : null;
  });
  await clickControlByText(page, 'Sound');
  await sleep(500);

  saveJson('ms-m10-extras.json', {
    questsHeadings: m10Quests.headings,
    questsControlsCount: m10Quests.controls.length,
    soundBefore,
    soundAfter,
  });

  console.log('[mingshendu full] Complete! Closing browser.');
  await browser.close();
}

export async function analyze(ctx) {
  const { PNG, dataDir, framesDir, readJson, saveJson, loadPng, median, dominantPeriod, fitEasing, evenlySpacedIndices } = ctx;
  const sheets = [];

  // M1 sheet
  const m1Path = path.join(dataDir, 'm1-loader.json');
  if (fs.existsSync(m1Path)) {
    const m1 = readJson('m1-loader.json');
    if (m1.frameMeta?.length) {
      const picks = evenlySpacedIndices(m1.frameMeta.length, 16).map((i) => ({
        file: m1.frameMeta[i].file,
        label: `${(m1.frameMeta[i].relMs / 1000).toFixed(1)}S`,
      }));
      sheets.push(buildLabeledSheet(ctx, picks, 4, 320, 180, 'ms-sheet-m1-loader.png'));
    }
  }

  // Helpers to extract island label tracks from DOM samples
  function extractLabelSeries(domSamples, labelName) {
    const ts = [];
    const cxs = [];
    const cys = [];
    const ws = [];
    const ops = [];
    for (const s of domSamples) {
      const hit = s.labels.find((l) => l.t.toLowerCase() === labelName.toLowerCase());
      if (hit) {
        ts.push(s.t);
        cxs.push(hit.cx * 1280);
        cys.push(hit.cy * 720);
        ws.push(hit.w);
        ops.push(hit.op);
      }
    }
    return { ts, cxs, cys, ws, ops };
  }

  function detectTeleport(ts, xs, ys) {
    let maxJump = 0;
    const flags = [];
    for (let i = 1; i < ts.length; i += 1) {
      const d = Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
      if (d > maxJump) maxJump = d;
      const nPrev = i >= 2 ? Math.hypot(xs[i - 1] - xs[i - 2], ys[i - 1] - ys[i - 2]) : d;
      const nNext = i + 1 < ts.length ? Math.hypot(xs[i + 1] - xs[i], ys[i + 1] - ys[i]) : d;
      const neigh = Math.max(1, (nPrev + nNext) * 0.5);
      if (d > 90 && d > 3 * neigh) {
        flags.push({ t: ts[i], jumpPx: Math.round(d * 10) / 10, neighPx: Math.round(neigh * 10) / 10 });
      }
    }
    return { maxJumpPx: Math.round(maxJump * 10) / 10, teleports: flags };
  }

  const summary = {};

  // M2 + M7
  if (fs.existsSync(path.join(dataDir, 'ms-m2-chart.json')) && fs.existsSync(path.join(dataDir, 'ms-m7-chart-trans.json'))) {
    const m2 = readJson('ms-m2-chart.json');
    const m7 = readJson('ms-m7-chart-trans.json');
    const islands = m2.rest.controls.filter((c) => c.href?.startsWith('#') || c.text.length > 1).filter((c) => !/chart|helm|sound|quest|close|night|day|mingshendu/i.test(c.text));
    summary.m2ChartLabels = islands.map((i) => ({ text: i.text, href: i.href, cx: i.rect.cx, cy: i.rect.cy, w: i.rect.w, h: i.rect.h }));

    const ePick = evenlySpacedIndices(m7.enter.frameMeta.length, 8).map((i) => ({
      file: m7.enter.frameMeta[i].file,
      label: `IN ${(m7.enter.frameMeta[i].relMs / 1000).toFixed(2)}S`,
    }));
    const xPick = evenlySpacedIndices(m7.exit.frameMeta.length, 8).map((i) => ({
      file: m7.exit.frameMeta[i].file,
      label: `OUT ${(m7.exit.frameMeta[i].relMs / 1000).toFixed(2)}S`,
    }));
    sheets.push(buildLabeledSheet(ctx, [...ePick, ...xPick], 4, 320, 180, 'ms-sheet-m7-chart.png'));

    const cRest = path.join(framesDir, 'ms-m2-chart-rest.png');
    if (fs.existsSync(cRest)) {
      const png = PNG.sync.read(fs.readFileSync(cRest));
      sheets.push(buildLabeledSheet(ctx, [{ png, label: 'M2 CHART REST 1280X720' }], 1, 960, 540, 'ms-sheet-m2-chart-rest.png'));
    }
    summary.m7 = { enterFps: m7.enter.fps, exitFps: m7.exit.fps, enterSamples: m7.enter.dom.length, exitSamples: m7.exit.dom.length };
  }

  // M3: idle sway + pointer parallax + rest crops
  if (fs.existsSync(path.join(dataDir, 'ms-m3-rest.json'))) {
    const m3 = readJson('ms-m3-rest.json');
    const idleSeries = extractLabelSeries(m3.idleDom, 'Makerfern');
    const pxSeries = extractLabelSeries(m3.parallaxDom, 'Makerfern');
    const pxDisp = pxSeries.cxs.length ? Math.round((Math.max(...pxSeries.cxs) - Math.min(...pxSeries.cxs)) * 100) / 100 : null;
    const pyDisp = pxSeries.cys.length ? Math.round((Math.max(...pxSeries.cys) - Math.min(...pxSeries.cys)) * 100) / 100 : null;
    summary.m3 = {
      makerfernLabelCount: idleSeries.ts.length,
      swayX: idleSeries.ts.length >= 12 ? dominantPeriod(idleSeries.ts, idleSeries.cxs) : null,
      swayY: idleSeries.ts.length >= 12 ? dominantPeriod(idleSeries.ts, idleSeries.cys) : null,
      parallaxXSpanPx: pxDisp,
      parallaxYSpanPx: pyDisp,
      makerfernControls: m3.makerfern.controls.map((c) => ({ text: c.text, rect: c.rect })),
      makerfernHeadings: m3.makerfern.headings.map((h) => ({ text: h.text, rect: h.rect, fontSize: h.fontSize })),
    };

    const m3Imgs = [];
    for (const [f, lbl] of [['ms-m3-makerfern.png', 'M3 MAKERFERN REST'], ['ms-m3-cuescribe.png', 'M3 CUESCRIBE REST']]) {
      const p = path.join(framesDir, f);
      if (fs.existsSync(p)) m3Imgs.push({ png: PNG.sync.read(fs.readFileSync(p)), label: lbl });
    }
    if (m3Imgs.length) sheets.push(buildLabeledSheet(ctx, m3Imgs, 2, 640, 360, 'ms-sheet-m3-rest.png'));
  }

  // M4: transitions
  if (fs.existsSync(path.join(dataDir, 'ms-m4-transitions.json'))) {
    const m4 = readJson('ms-m4-transitions.json');
    summary.m4 = {};
    for (const [key, rec] of Object.entries(m4)) {
      const trackName = key === 't1to2' ? 'Makerfern' : key === 't2to3' ? 'Cuescribe' : 'Makerfern';
      const ser = extractLabelSeries(rec.dom, trackName);
      let fitX = null;
      let durMs = null;
      let moveStartMs = null;
      let moveEndMs = null;
      if (ser.ts.length >= 6) {
        const x0 = ser.cxs[0];
        const x1 = ser.cxs[ser.cxs.length - 1];
        const dxTot = Math.abs(x1 - x0);
        if (dxTot > 20) {
          const iStart = ser.cxs.findIndex((x) => Math.abs(x - x0) > Math.max(3, dxTot * 0.02));
          let iEnd = ser.cxs.length - 1;
          for (let i = ser.cxs.length - 1; i >= 0; i -= 1) {
            if (Math.abs(ser.cxs[i] - x1) > Math.max(3, dxTot * 0.02)) { iEnd = Math.min(ser.cxs.length - 1, i + 1); break; }
          }
          if (iStart >= 0 && iEnd > iStart + 2) {
            moveStartMs = ser.ts[iStart];
            moveEndMs = ser.ts[iEnd];
            durMs = Math.round(moveEndMs - moveStartMs);
            fitX = fitEasing(ser.ts.slice(iStart, iEnd + 1), ser.cxs.slice(iStart, iEnd + 1));
          }
        }
      }
      // Track inter-label horizontal distance ratio for pullback estimate
      const sMaker = extractLabelSeries(rec.dom, 'Makerfern');
      const sCue = extractLabelSeries(rec.dom, 'Cuescribe');
      const gaps = [];
      for (let i = 0; i < Math.min(sMaker.ts.length, sCue.ts.length); i += 1) {
        if (Math.abs(sMaker.ts[i] - sCue.ts[i]) < 25) gaps.push(Math.hypot(sCue.cxs[i] - sMaker.cxs[i], sCue.cys[i] - sMaker.cys[i]));
      }
      summary.m4[key] = {
        fps: rec.fps,
        tracked: trackName,
        samples: ser.ts.length,
        moveStartMs,
        moveEndMs,
        durMs,
        fitX,
        gapMinPx: gaps.length ? Math.round(Math.min(...gaps)) : null,
        gapMaxPx: gaps.length ? Math.round(Math.max(...gaps)) : null,
        gapBasePx: gaps.length ? Math.round(gaps[0]) : null,
        teleport: detectTeleport(ser.ts, ser.cxs, ser.cys),
        hashChanges: rec.dom.filter((s, i) => i === 0 || s.hash !== rec.dom[i - 1].hash).map((s) => ({ t: s.t, hash: s.hash })),
      };
      const picks = evenlySpacedIndices(rec.frameMeta.length, 12).map((i) => ({
        file: rec.frameMeta[i].file,
        label: `${key.toUpperCase()} ${(rec.frameMeta[i].relMs / 1000).toFixed(2)}S`,
      }));
      sheets.push(buildLabeledSheet(ctx, picks, 4, 320, 180, `ms-sheet-m4-${key}.png`));
    }
  }

  // M5 helm sheet
  if (fs.existsSync(path.join(dataDir, 'ms-m5-helm.json'))) {
    const m5 = readJson('ms-m5-helm.json');
    summary.m5 = {
      clicked: m5.clicked,
      fps: m5.fps,
      headings: m5.dom.headings.map((h) => h.text),
      controls: m5.dom.controls.map((c) => c.text),
    };
    const picks = evenlySpacedIndices(m5.frameMeta.length, 8).map((i) => ({
      file: m5.frameMeta[i].file,
      label: `HELM ${(m5.frameMeta[i].relMs / 1000).toFixed(2)}S`,
    }));
    sheets.push(buildLabeledSheet(ctx, picks, 4, 320, 180, 'ms-sheet-m5-helm.png'));
  }

  // M6 house & credits sheet
  if (fs.existsSync(path.join(dataDir, 'ms-m6-credits.json'))) {
    const m6 = readJson('ms-m6-credits.json');
    summary.m6 = {
      houseHeadings: m6.house.headings.map((h) => h.text).slice(0, 12),
      creditsHeadings: m6.credits.headings.map((h) => h.text).slice(0, 16),
      creditsLinks: m6.credits.controls.map((c) => ({ text: c.text, href: c.href })).slice(0, 24),
      sailClick: m6.sailClick,
      afterSailHash: m6.afterSailHash,
    };
    const imgs = [];
    for (const [f, lbl] of [['ms-m6-house.png', 'M6 THE HOUSE'], ['ms-m6-credits.png', 'M6 CREDITS']]) {
      const p = path.join(framesDir, f);
      if (fs.existsSync(p)) imgs.push({ png: PNG.sync.read(fs.readFileSync(p)), label: lbl });
    }
    if (imgs.length) sheets.push(buildLabeledSheet(ctx, imgs, 2, 640, 360, 'ms-sheet-m6-credits.png'));
  }

  // M8 fast input
  if (fs.existsSync(path.join(dataDir, 'ms-m8-fast.json'))) {
    const m8 = readJson('ms-m8-fast.json');
    const rSer = extractLabelSeries(m8.rapid5.dom, 'Makerfern');
    const bSer = extractLabelSeries(m8.nextThenBack.dom, 'Makerfern');
    const hSer = extractLabelSeries(m8.hashMidTrip.dom, 'Makerfern');
    summary.m8 = {
      rapid5: {
        endHash: m8.rapid5.endHash,
        hashChanges: m8.rapid5.dom.filter((s, i) => i === 0 || s.hash !== m8.rapid5.dom[i - 1].hash).map((s) => ({ t: s.t, hash: s.hash })),
        teleport: detectTeleport(rSer.ts, rSer.cxs, rSer.cys),
      },
      nextThenBack: {
        endHash: m8.nextThenBack.endHash,
        hashChanges: m8.nextThenBack.dom.filter((s, i) => i === 0 || s.hash !== m8.nextThenBack.dom[i - 1].hash).map((s) => ({ t: s.t, hash: s.hash })),
        teleport: detectTeleport(bSer.ts, bSer.cxs, bSer.cys),
      },
      hashMidTrip: {
        endHash: m8.hashMidTrip.endHash,
        hashChanges: m8.hashMidTrip.dom.filter((s, i) => i === 0 || s.hash !== m8.hashMidTrip.dom[i - 1].hash).map((s) => ({ t: s.t, hash: s.hash })),
        teleport: detectTeleport(hSer.ts, hSer.cxs, hSer.cys),
      },
      holdArrowRight: m8.holdArrowRight,
    };
    const picks = evenlySpacedIndices(m8.rapid5.frameMeta.length, 12).map((i) => ({
      file: m8.rapid5.frameMeta[i].file,
      label: `M8 ${(m8.rapid5.frameMeta[i].relMs / 1000).toFixed(2)}S`,
    }));
    sheets.push(buildLabeledSheet(ctx, picks, 4, 320, 180, 'ms-sheet-m8-rapid5.png'));
  }

  // M9 + M10
  if (fs.existsSync(path.join(dataDir, 'ms-m9-pacing.json'))) summary.m9 = readJson('ms-m9-pacing.json');
  if (fs.existsSync(path.join(dataDir, 'ms-m10-extras.json'))) {
    summary.m10 = readJson('ms-m10-extras.json');
    const qp = path.join(framesDir, 'ms-m10-quests.png');
    if (fs.existsSync(qp)) sheets.push(buildLabeledSheet(ctx, [{ png: PNG.sync.read(fs.readFileSync(qp)), label: 'M10 QUESTS PANEL' }], 1, 960, 540, 'ms-sheet-m10-quests.png'));
  }

  // Also quick color/ellipse note from m3-makerfern image left/center island foam
  const mfPath = path.join(framesDir, 'ms-m3-makerfern.png');
  if (fs.existsSync(mfPath)) {
    const png = PNG.sync.read(fs.readFileSync(mfPath));
    // Estimate horizon row where sky meets ocean (sharp vertical RGB jump across top half)
    let bestY = 0;
    let bestJump = 0;
    for (let y = Math.floor(png.height * 0.1); y < Math.floor(png.height * 0.5); y += 1) {
      let sum = 0;
      for (let x = 200; x < 1080; x += 20) {
        const i0 = ((y - 2) * png.width + x) * 4;
        const i1 = ((y + 2) * png.width + x) * 4;
        sum += Math.abs(png.data[i1] - png.data[i0]) + Math.abs(png.data[i1 + 1] - png.data[i0 + 1]) + Math.abs(png.data[i1 + 2] - png.data[i0 + 2]);
      }
      if (sum > bestJump) { bestJump = sum; bestY = y; }
    }
    summary.m3HorizonEst = { yPx: bestY, normY: Math.round((bestY / png.height) * 1000) / 1000, jumpScore: Math.round(bestJump) };
    // Unused helper check kept tidy
    void median;
  }

  summary.contactSheets = sheets.filter(Boolean);

  // Clean Load 3 sheets & pixel-diff motion curves (boat/island motion!)
  function frameDiffStats(fA, fB, box = null) {
    const a = loadPng(fA);
    const b = loadPng(fB);
    if (!a || !b) return 0;
    const x0 = box ? box.x : 0;
    const y0 = box ? box.y : 0;
    const x1 = box ? Math.min(a.width, box.x + box.w) : a.width;
    const y1 = box ? Math.min(a.height, box.y + box.h) : a.height;
    let sum = 0;
    let n = 0;
    for (let y = y0; y < y1; y += 6) {
      for (let x = x0; x < x1; x += 6) {
        const i = (y * a.width + x) * 4;
        sum += Math.abs(b.data[i] - a.data[i]) + Math.abs(b.data[i + 1] - a.data[i + 1]) + Math.abs(b.data[i + 2] - a.data[i + 2]);
        n += 1;
      }
    }
    return n ? Math.round((sum / (n * 3)) * 100) / 100 : 0;
  }

  if (fs.existsSync(path.join(dataDir, 'ms-m3b-rest.json'))) {
    const m3b = readJson('ms-m3b-rest.json');
    const imgs = [];
    for (const [f, lbl] of [['ms-m3b-makerfern.png', 'M3B MAKERFERN'], ['ms-m3b-cuescribe.png', 'M3B CUESCRIBE']]) {
      const p = path.join(framesDir, f);
      if (fs.existsSync(p)) imgs.push({ png: PNG.sync.read(fs.readFileSync(p)), label: lbl });
    }
    if (imgs.length) summary.contactSheets.push(buildLabeledSheet(ctx, imgs, 2, 640, 360, 'ms-sheet-m3b-rest.png'));

    // Idle motion & pointer parallax measured via canvas frame difference
    const idleDiffs = [];
    for (let i = 1; i < m3b.idle.frameMeta.length; i += 2) {
      idleDiffs.push(frameDiffStats(m3b.idle.frameMeta[i - 1].file, m3b.idle.frameMeta[i].file, { x: 100, y: 120, w: 680, h: 480 }));
    }
    const parDiffs = [];
    for (let i = 1; i < m3b.parallax.frameMeta.length; i += 2) {
      parDiffs.push(frameDiffStats(m3b.parallax.frameMeta[i - 1].file, m3b.parallax.frameMeta[i].file, { x: 100, y: 120, w: 680, h: 480 }));
    }
    // Horizon row estimate on real 3D Makerfern shot
    let horizon = null;
    const mf3 = path.join(framesDir, 'ms-m3b-makerfern.png');
    if (fs.existsSync(mf3)) {
      const png = PNG.sync.read(fs.readFileSync(mf3));
      let bestY = 0; let bestJ = 0;
      for (let y = 30; y < 300; y += 1) {
        let sum = 0;
        for (let x = 150; x < 760; x += 15) {
          const i0 = ((y - 2) * png.width + x) * 4;
          const i1 = ((y + 2) * png.width + x) * 4;
          sum += Math.abs(png.data[i1] - png.data[i0]) + Math.abs(png.data[i1 + 1] - png.data[i0 + 1]) + Math.abs(png.data[i1 + 2] - png.data[i0 + 2]);
        }
        if (sum > bestJ) { bestJ = sum; bestY = y; }
      }
      horizon = { yPx: bestY, normY: Math.round((bestY / 720) * 1000) / 1000 };
    }
    summary.m3b = {
      scrollInfo: m3b.scrollInfo,
      idleFps: m3b.idle.fps,
      idleMeanDiff: idleDiffs.length ? Math.round((idleDiffs.reduce((a, b) => a + b, 0) / idleDiffs.length) * 100) / 100 : 0,
      parallaxMeanDiff: parDiffs.length ? Math.round((parDiffs.reduce((a, b) => a + b, 0) / parDiffs.length) * 100) / 100 : 0,
      parallaxPeakDiff: parDiffs.length ? Math.max(...parDiffs) : 0,
      horizon,
    };
  }

  if (fs.existsSync(path.join(dataDir, 'ms-m4b-trans.json'))) {
    const m4b = readJson('ms-m4b-trans.json');
    summary.m4b = {};
    for (const key of ['t1to2', 't1to5']) {
      const rec = m4b[key];
      const picks = evenlySpacedIndices(rec.frameMeta.length, 12).map((i) => ({
        file: rec.frameMeta[i].file,
        label: `${key.toUpperCase()} ${(rec.frameMeta[i].relMs / 1000).toFixed(2)}S`,
      }));
      summary.contactSheets.push(buildLabeledSheet(ctx, picks, 4, 320, 180, `ms-sheet-m4b-${key}.png`));

      const sys = rec.dom.map((s) => s.sy);
      const ts = rec.dom.map((s) => s.t);
      const sy0 = sys[0] ?? 0;
      const sy1 = sys[sys.length - 1] ?? 0;
      const dSy = Math.abs(sy1 - sy0);
      let fitSy = null; let durMs = null; let tStart = null; let tEnd = null;
      if (dSy > 50) {
        const i0 = sys.findIndex((v) => Math.abs(v - sy0) > dSy * 0.02);
        let i1 = sys.length - 1;
        for (let i = sys.length - 1; i >= 0; i -= 1) {
          if (Math.abs(sys[i] - sy1) > dSy * 0.02) { i1 = Math.min(sys.length - 1, i + 1); break; }
        }
        if (i0 >= 0 && i1 > i0 + 3) {
          tStart = ts[i0]; tEnd = ts[i1]; durMs = Math.round(tEnd - tStart);
          fitSy = fitEasing(ts.slice(i0, i1 + 1), sys.slice(i0, i1 + 1));
        }
      }
      // Check max single-frame scroll jump (teleport check)
      let maxStep = 0; let tpFlags = [];
      for (let i = 1; i < sys.length; i += 1) {
        const d = Math.abs(sys[i] - sys[i - 1]);
        if (d > maxStep) maxStep = d;
        const nP = i >= 2 ? Math.abs(sys[i - 1] - sys[i - 2]) : d;
        const nN = i + 1 < sys.length ? Math.abs(sys[i + 1] - sys[i]) : d;
        const neigh = Math.max(2, (nP + nN) * 0.5);
        if (d > 90 && d > 3 * neigh) tpFlags.push({ t: ts[i], stepPx: d, neighPx: Math.round(neigh) });
      }
      summary.m4b[key] = {
        fps: rec.fps, sy0, sy1, dSy, tStart, tEnd, durMs, fitSy, maxStep, tpFlags,
        hashChanges: rec.dom.filter((s, i) => i === 0 || s.hash !== rec.dom[i - 1].hash).map((s) => ({ t: s.t, hash: s.hash })),
      };
    }
    summary.m4b.nextLinkTest = m4b.nextLinkTest;
  }

  if (fs.existsSync(path.join(dataDir, 'ms-m6b-end.json'))) {
    const m6b = readJson('ms-m6b-end.json');
    const imgs = [];
    for (const [f, lbl] of [['ms-m6b-house.png', 'M6B THE HOUSE'], ['ms-m6b-credits.png', 'M6B CREDITS']]) {
      const p = path.join(framesDir, f);
      if (fs.existsSync(p)) imgs.push({ png: PNG.sync.read(fs.readFileSync(p)), label: lbl });
    }
    if (imgs.length) summary.contactSheets.push(buildLabeledSheet(ctx, imgs, 2, 640, 360, 'ms-sheet-m6b-house.png'));
    summary.m6b = { houseHeadings: m6b.house.headings.map((h) => h.text).slice(0, 10), creditsHeadings: m6b.credits.headings.map((h) => h.text).slice(0, 10) };
  }

  if (fs.existsSync(path.join(dataDir, 'ms-m8b-fast.json'))) {
    const m8b = readJson('ms-m8b-fast.json');
    const picks = evenlySpacedIndices(m8b.rapid5.frameMeta.length, 12).map((i) => ({
      file: m8b.rapid5.frameMeta[i].file,
      label: `M8B ${(m8b.rapid5.frameMeta[i].relMs / 1000).toFixed(2)}S`,
    }));
    summary.contactSheets.push(buildLabeledSheet(ctx, picks, 4, 320, 180, 'ms-sheet-m8b-rapid5.png'));
    const syStats = (dom) => {
      const sys = dom.map((s) => s.sy);
      const ts = dom.map((s) => s.t);
      let maxJump = 0; const flags = [];
      for (let i = 1; i < sys.length; i += 1) {
        const d = Math.abs(sys[i] - sys[i - 1]);
        if (d > maxJump) maxJump = d;
        const nP = i >= 2 ? Math.abs(sys[i - 1] - sys[i - 2]) : d;
        const nN = i + 1 < sys.length ? Math.abs(sys[i + 1] - sys[i]) : d;
        const neigh = Math.max(2, (nP + nN) * 0.5);
        if (d > 90 && d > 3 * neigh) flags.push({ t: ts[i], stepPx: d, neighPx: Math.round(neigh) });
      }
      return {
        syStart: sys[0], syEnd: sys[sys.length - 1], maxJump, flags,
        hashChanges: dom.filter((s, i) => i === 0 || s.hash !== dom[i - 1].hash).map((s) => ({ t: s.t, hash: s.hash })),
      };
    };
    summary.m8b = {
      rapid5: syStats(m8b.rapid5.dom),
      midTripReverse: syStats(m8b.midTripReverse.dom),
      hashMidTrip: syStats(m8b.hashMidTrip.dom),
      holdArrowDown: m8b.holdArrowDown,
      sailAgain: m8b.sailAgain,
      helmHud: m8b.helmHud,
    };
  }

  saveJson('ms-analysis-summary.json', summary);
  console.log('[mingshendu analyze] Complete! Sheets:', summary.contactSheets.join(', '));
}
