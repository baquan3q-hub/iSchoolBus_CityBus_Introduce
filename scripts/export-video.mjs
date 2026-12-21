// Export the TV process tour as a video: the same 3D picture, HUD, subtitles, music, SFX and voice as the TV screen.
//   npm run video                       whole tour -> ../export/CityBus_Web_<date>.mp4 (+ .srt)
//   node scripts/export-video.mjs --from 0 --to 20 --out ../export/test.mp4     a part (seconds of the tour)
//   --port 5174 (a running dev server)  --fps 30  --crf 20
// Picture: display.html?mode=film in headless Edge at 1920x1080; every frame is window.__seek(T) then a screenshot piped to
// ffmpeg. Sound: window.__mix() renders the TV mix off-line (src/display/audio.js renderMix), levelled to -16 LUFS, AAC 48 kHz.
import { existsSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; };
const PORT = +opt('--port', 5174), FPS = +opt('--fps', 30), CRF = opt('--crf', '20');
const today = new Date().toISOString().slice(0, 10);
const OUT = resolve(ROOT, opt('--out', `../export/CityBus_Web_${today}.mp4`));
mkdirSync(dirname(OUT), { recursive: true });
const BROWSER = [
  process.env.CAPTURE_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && existsSync(p));

const fmt = (t) => { const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };

const browser = await puppeteer.launch({
  executablePath: BROWSER, headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio'],
  defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
  protocolTimeout: 600000,
});
const pcmPath = OUT.replace(/\.mp4$/, '.mix.pcm');
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${PORT}/display.html?mode=film`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__ready && typeof window.__mix === 'function', { timeout: 180000 });
  await new Promise((r) => setTimeout(r, 1500));

  const total = await page.evaluate(() => window.__total());
  const from = Math.max(0, +opt('--from', 0)), to = Math.min(total, +opt('--to', total));
  const n = Math.round((to - from) * FPS);
  console.log(`tour ${total.toFixed(2)} s; export ${from}-${to} s = ${n} frames -> ${OUT}`);

  // sound: the whole tour, then cut to [from, to] by ffmpeg
  const t0 = Date.now();
  const info = await page.evaluate(() => window.__mix());
  const CH = 4 * 1024 * 1024, parts = [];
  for (let i = 0; i * CH < info.bytes; i++) parts.push(Buffer.from(await page.evaluate((k, s) => window.__mixChunk(k, s), i, CH), 'base64'));
  writeFileSync(pcmPath, Buffer.concat(parts));
  console.log(`mix ${(info.bytes / 1e6).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

  // subtitles: the HUD's own chunks and narration window (src/ui/hud.js), one cue per chunk
  const cues = await page.evaluate(async () => {
    const { chunks, VO_START } = await import('/src/ui/hud.js');
    const { stepDur } = await import('/src/data/steps.js');
    const out = []; let at = 0;
    for (const step of window.__app.tour.st.list) {
      const dur = stepDur(step), subs = chunks(step.text);
      if (subs.length && step.voDur) {
        const w0 = VO_START + (step.lead || 0), w = step.voDur, tot = subs.reduce((a, c) => a + c.length, 0);
        let acc = 0;
        subs.forEach((c, i) => {
          const a = i === 0 ? Math.max(0.2, w0 - 0.6) : w0 + (acc / tot) * w;
          acc += c.length;
          const b = i === subs.length - 1 ? Math.min(dur - 0.1, w0 + w + 0.8) : w0 + (acc / tot) * w;
          out.push([at + a, at + b, c]);
        });
      }
      at += dur;
    }
    return out;
  });
  const srt = cues.filter(([a, b]) => b > from && a < to)
    .map(([a, b, c], i) => `${i + 1}\n${fmt(Math.max(0, a - from))} --> ${fmt(Math.min(to, b) - from)}\n${c}\n`).join('\n');
  writeFileSync(OUT.replace(/\.mp4$/, '.srt'), srt, 'utf8');

  // picture -> ffmpeg (with the sound) in one pass
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-f', 's16le', '-ar', String(info.rate), '-ac', String(info.channels), '-ss', String(from), '-t', String(to - from), '-i', pcmPath,
    '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', CRF, '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exit ${c}`)))));
  const write = (b) => new Promise((r) => { if (ff.stdin.write(b)) r(); else ff.stdin.once('drain', r); });

  const t1 = Date.now();
  for (let f = 0; f < n; f++) {
    await page.evaluate((T) => window.__seek(T), from + f / FPS);
    await write(await page.screenshot({ type: 'jpeg', quality: 94, optimizeForSpeed: true }));
    if (f % (FPS * 10) === 0 || f === n - 1) {
      const el = (Date.now() - t1) / 1000, left = (el / (f + 1)) * (n - f - 1);
      console.log(`frame ${f + 1}/${n}  T ${(from + f / FPS).toFixed(1)} s  ${el.toFixed(0)} s, ~${(left / 60).toFixed(1)} min left`);
    }
  }
  ff.stdin.end();
  await done;
  console.log(`done ${OUT} in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  if (errors.length) console.log('page errors:\n' + [...new Set(errors)].slice(0, 10).join('\n'));
} finally {
  await browser.close();
  try { unlinkSync(pcmPath); } catch { /* none */ }
}
