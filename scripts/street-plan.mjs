// Survey the avenue verges once and save src/data/street-scan.json (read by src/scene/street.js to place street details).
//   node scripts/street-plan.mjs [--port 5174]   (needs a running dev server)
import { existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const PORT = +(argv[argv.indexOf('--port') + 1] || 5174);
const BROWSER = [
  process.env.CAPTURE_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && existsSync(p));

const browser = await puppeteer.launch({ executablePath: BROWSER, headless: true, protocolTimeout: 1800000, args: ['--use-angle=d3d11', '--mute-audio'], defaultViewport: { width: 960, height: 540 } });
try {
  const page = await browser.newPage();
  await page.goto(`http://localhost:${PORT}/display.html?mode=film`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => typeof window.__seek === 'function' && window.__app?.out, { timeout: 120000 });
  const res = await page.evaluate(async () => (await import('/scripts/street-scan.js')).scan());
  const out = resolve(ROOT, 'src/data/street-scan.json');
  writeFileSync(out, JSON.stringify(res));
  console.log(`${res.rays} rays in ${res.ms} ms -> ${out}`);
} finally {
  await browser.close();
}
