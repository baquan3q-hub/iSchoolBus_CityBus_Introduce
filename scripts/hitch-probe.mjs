// First-visit smoothness probe: a fresh browser profile (empty shader + HTTP cache, like a first-time viewer)
// opens the TV page, plays the whole process tour at 4x and lists every frame longer than 50 ms with the step it hit.
//   node scripts/hitch-probe.mjs [url]        default: the Vercel site
//   node scripts/hitch-probe.mjs http://localhost:5174/display.html
//   --net  also list files that arrived while the tour played (to match slow frames with downloads)
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const URL = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'https://ischoolbus-cityschoolbus.vercel.app/display';
const SPEED = 4;
const BROWSER = [
  process.env.CAPTURE_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && existsSync(p));

const browser = await puppeteer.launch({
  executablePath: BROWSER, headless: true, userDataDir: mkdtempSync(join(tmpdir(), 'citybus-probe-')),
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
const t0 = Date.now();
await page.goto(URL, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => window.__app, { timeout: 180000, polling: 200 });
console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

const res = await page.evaluate(async (speed) => {
  const { tour } = window.__app;
  tour.setMode('quytrinh'); tour.goto(0); tour.play(); tour.st.speed = speed; tour.st.idle = false;
  const total = tour.total() / speed;
  const hits = []; let n = 0, last = performance.now(); const T0 = last;
  await new Promise((done) => {
    (function f(now) {
      const d = now - last; last = now; n++;
      const st = tour.st;
      if (d > 50) hits.push([Math.round(d), st.list[st.i].id, +st.t.toFixed(1), +((now - T0) / 1000).toFixed(2)]);
      if (now - T0 < total * 1000 + 1500 && !st.ended) requestAnimationFrame(f); else done();
    })(last);
  });
  const sec = (performance.now() - T0) / 1000;
  const net = performance.getEntriesByType('resource').filter((e) => e.responseEnd > T0)
    .map((e) => [e.name.split('/').slice(-2).join('/'), Math.round(e.encodedBodySize / 1024), +((e.responseEnd - T0) / 1000).toFixed(2)]);
  return { net, frames: n, sec: +sec.toFixed(1), fps: +(n / sec).toFixed(1), hits, calls: window.__app.renderer.info.render.calls, programs: window.__app.renderer.info.programs?.length };
}, SPEED);
console.log(`played ${res.sec} s at ${SPEED}x: ${res.frames} frames, ${res.fps} fps, ${res.programs} shader programs`);
console.log(`frames > 50 ms: ${res.hits.length}, > 100 ms: ${res.hits.filter((h) => h[0] > 100).length}`);
for (const h of res.hits) console.log(`  ${String(h[0]).padStart(5)} ms  ${h[1]} t=${h[2]}  (wall ${h[3]} s)`);
if (process.argv.includes('--net')) for (const r of res.net) console.log(`  net ${r[0].padEnd(34)} ${String(r[1]).padStart(6)} KB  in at ${r[2]} s`);
await browser.close();
