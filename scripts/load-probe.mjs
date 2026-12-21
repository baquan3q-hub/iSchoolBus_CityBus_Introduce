// First-visit loading probe: fresh browser profile (empty caches), opens the TV page and reports when each model
// finished downloading and when the 3D scene was ready. --phone emulates a mid-range phone (4x slower CPU, 4G-like
// network, small screen).
//   node scripts/load-probe.mjs [url] [--phone]
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer, { KnownDevices } from 'puppeteer-core';

const args = process.argv.slice(2);
const PHONE = args.includes('--phone');
const URL = args.find((a) => !a.startsWith('--')) || 'https://ischoolbus-cityschoolbus.vercel.app/display';
const BROWSER = [
  process.env.CAPTURE_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && existsSync(p));

const browser = await puppeteer.launch({
  executablePath: BROWSER, headless: true, userDataDir: mkdtempSync(join(tmpdir(), 'citybus-load-')),
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11', '--mute-audio'],
  defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
if (PHONE) {
  await page.emulate(KnownDevices['Pixel 5']);
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  // ~12 Mbit/s down, 70 ms latency: an ordinary 4G phone
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 70, downloadThroughput: 1.5e6, uploadThroughput: 0.4e6 });
}
const t0 = Date.now();
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120000 });
let ok = true;
try { await page.waitForFunction(() => window.__app, { timeout: 240000, polling: 250 }); } catch { ok = false; }
const total = (Date.now() - t0) / 1000;
const res = await page.evaluate(() => performance.getEntriesByType('resource')
  .filter((e) => /\.(glb|wasm|mp3|jpg)$|draco/.test(e.name))
  .map((e) => [e.name.split('/').slice(-2).join('/'), Math.round(e.encodedBodySize / 1024), +(e.responseEnd / 1000).toFixed(1)]));
console.log(`${PHONE ? 'phone' : 'desktop'}  ${URL}`);
console.log(ok ? `3D ready after ${total.toFixed(1)} s` : `NOT ready after ${total.toFixed(1)} s`);
for (const [n, kb, end] of res.sort((a, b) => a[2] - b[2])) if (/glb|draco|wasm/.test(n)) console.log(`  ${n.padEnd(28)} ${String(kb).padStart(6)} KB  done at ${end} s`);
const lastModel = Math.max(0, ...res.filter((r) => /glb/.test(r[0])).map((r) => r[2]));
if (ok) console.log(`  after the last model: ${(total - lastModel).toFixed(1)} s (decode, build, warm-up)`);
if (errors.length) console.log('errors:', errors.slice(0, 8));
await browser.close();
