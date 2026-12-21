// Review frames of the TV film at 1920x1080 in headless Edge, laid out on one sheet.
//   node scripts/shots.mjs S01@0.5 S01@8 152.5 ...   (a step id @ seconds into the step, or a global time in seconds)
//   --port 5174 (default: a running dev server)  --cols 3  --out scripts/out/shots.jpg
//   --clip x,y,w,h  (a 16:9 region of the 1920x1080 frame, shown 1:1 when 640x360: a close look at small details)
// Each tile is labelled with its time, step and the step-local second.
import { existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { STEPS, stepDur } from '../src/data/steps.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const PORT = +opt('--port', 5174), COLS = +opt('--cols', 3);
const OUT = resolve(ROOT, opt('--out', 'scripts/out/shots.jpg'));
const CLIP = opt('--clip', null)?.split(',').map(Number);
mkdirSync(dirname(OUT), { recursive: true });
const BROWSER = [
  process.env.CAPTURE_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && existsSync(p));

const OFF = {}; { let a = 0; for (const s of STEPS) { OFF[s.id] = a; a += stepDur(s); } }
const times = argv.map((a) => {
  const m = /^(S\d\d)@([\d.]+)$/.exec(a);
  return m ? { T: OFF[m[1]] + +m[2], label: a } : { T: +a, label: `T${a}` };
});

const browser = await puppeteer.launch({
  executablePath: BROWSER, headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio'],
  defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
});
try {
  const film = await browser.newPage();
  const errors = [];
  film.on('pageerror', (e) => errors.push(e.message));
  film.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await film.goto(`http://localhost:${PORT}/display.html?mode=film`, { waitUntil: 'load', timeout: 120000 });
  await film.waitForFunction(() => typeof window.__seek === 'function' && window.__app?.out, { timeout: 120000 });
  await new Promise((r) => setTimeout(r, 1500));
  const tiles = [];
  for (const t of times) {
    const info = await film.evaluate((T) => { window.__seek(T); const a = window.__app; return `${a.tour.step.id} +${a.tour.st.t.toFixed(1)}s`; }, t.T);
    await film.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
    await film.evaluate((T) => window.__seek(T), t.T);
    const b64 = await film.screenshot({ type: 'jpeg', quality: 82, encoding: 'base64', ...(CLIP ? { clip: { x: CLIP[0], y: CLIP[1], width: CLIP[2], height: CLIP[3] } } : {}) });
    tiles.push({ b64, cap: `${t.label} · T ${t.T.toFixed(1)} · ${info}` });
  }
  const sheet = await browser.newPage();
  const W = Math.round(1920 / COLS * 0.5 * 2) / 2;
  await sheet.setViewport({ width: Math.round(COLS * 640 + (COLS + 1) * 8), height: 400, deviceScaleFactor: 1 });
  await sheet.setContent(`<body style="margin:0;background:#1b2140;font:600 15px Segoe UI,Arial;color:#fff">
    <div style="display:grid;grid-template-columns:repeat(${COLS},640px);gap:8px;padding:8px">
    ${tiles.map((x) => `<div><img style="width:640px;height:360px;display:block" src="data:image/jpeg;base64,${x.b64}"><div style="padding:4px 2px">${x.cap}</div></div>`).join('')}
    </div></body>`, { waitUntil: 'load' });
  await sheet.screenshot({ path: OUT, type: 'jpeg', quality: 80, fullPage: true });
  console.log(`${tiles.length} frames -> ${OUT}${errors.length ? `\nERRORS:\n${errors.join('\n')}` : ''}`);
  void W;
} finally {
  await browser.close();
}
