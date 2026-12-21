// End-to-end check of the City Bus web (TV + panel), headless Edge on this laptop's GPU.
//   npm test                 -> all checks, pictures in scripts/out/
//   npm test -- --only sheet -> one group: sheet | determinism | framing | physics | modes | idle | shots
// Groups
//   sheet        contact sheet of the 24 steps (display.html?mode=film + window.__seek), one shot per step at 60 % of the step
//   determinism  seek T, scramble, seek T again: the two frames must match
//   framing      no wall, tree or roof between the camera and the step target (raycast, 9 points per step)
//   physics      the film obeys the town: subtitles never under another HUD box, nothing standing in the yard, gate and
//                stop pavements, bus side <= 1 m from the kerb at every stop, the bus body clear of buildings along both
//                routes, people never walking through a wall, no car inside the bus or another car, the S16 wall screen
//                in sight, the camera never inside or right behind a building (scripts/probe.js)
//   modes        the panel drives the TV through the 5 modes, the transport and a chapter jump (BroadcastChannel)
//   idle         display.html?idle=5: no input for 5 s -> back to Quy trình, playing
//   shots        panel at 1440x900 and 1920x1080, TV at 1920x1080 (for review)
// Any console error or page error on any page fails the run.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { createServer } from 'vite';
import { STEPS, CHAPTERS, stepDur, chapterStart } from '../src/data/steps.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'scripts', 'out');
mkdirSync(resolve(OUT, 'steps'), { recursive: true });
const PORT = 4180;
const BASE = `http://localhost:${PORT}`;
const onlyIdx = process.argv.indexOf('--only');
const ONLY = onlyIdx >= 0 ? process.argv[onlyIdx + 1].split(',') : null;
const want = (g) => !ONLY || ONLY.includes(g);
const BROWSER = [
  process.env.CAPTURE_BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && existsSync(p));
if (!BROWSER) { console.error('Install Microsoft Edge or set CAPTURE_BROWSER.'); process.exit(1); }

const results = [];
const errors = [];
const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await createServer({ root: ROOT, server: { port: PORT, strictPort: true, open: false }, logLevel: 'warn' });
await server.listen();
const browser = await puppeteer.launch({
  executablePath: BROWSER, headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11', '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
  protocolTimeout: 600000, // the physics sweeps seek the whole film several times
});
async function open(path, vp = { width: 1920, height: 1080 }) {
  const page = await browser.newPage();
  await page.setViewport({ ...vp, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${path}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${path}: ${e.message}`));
  await page.goto(BASE + '/' + path, { waitUntil: 'load', timeout: 120000 });
  return page;
}
// step start times over the whole Quy trình list
const OFF = []; { let a = 0; for (const s of STEPS) { OFF.push(a); a += stepDur(s); } }

try {
  // ---------------- film: contact sheet + determinism ----------------
  if (want('sheet') || want('determinism') || want('framing') || want('physics')) {
    const film = await open('display.html?mode=film');
    await film.waitForFunction('window.__ready === true', { timeout: 120000 });
    const gpu = await film.evaluate(() => {
      const c = document.createElement('canvas').getContext('webgl2'); const e = c && c.getExtension('WEBGL_debug_renderer_info');
      return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });
    console.log('GPU:', gpu);
    const shotAt = async (T, type = 'png') => { await film.bringToFront(); await film.evaluate((x) => window.__seek(x), T); return film.screenshot({ type, ...(type === 'jpeg' ? { quality: 88 } : {}), encoding: 'base64' }); };

    if (want('sheet')) {
      const tiles = [];
      for (let i = 0; i < STEPS.length; i++) {
        const s = STEPS[i], T = OFF[i] + stepDur(s) * 0.6;
        const b64 = await shotAt(T, 'jpeg');
        writeFileSync(resolve(OUT, 'steps', `${s.id}.jpg`), Buffer.from(b64, 'base64'));
        tiles.push({ id: s.id, ch: s.ch, title: s.title, b64 });
      }
      const sheet = await browser.newPage();
      await sheet.setViewport({ width: 6 * 480 + 7 * 8, height: 4 * 300 + 5 * 8 + 40, deviceScaleFactor: 1 });
      await sheet.setContent(`<html><body style="margin:0;background:#0b1953;font:600 15px system-ui;color:#fff">
        <div style="height:40px;line-height:40px;padding-left:12px">City SchoolBus · 24 bước · ${new Date().toLocaleString('vi-VN')}</div>
        <div style="display:grid;grid-template-columns:repeat(6,480px);gap:8px;padding:0 8px 8px">${tiles.map((t) => `
          <div><img src="data:image/jpeg;base64,${t.b64}" style="width:480px;height:270px;display:block;border-radius:6px">
          <div style="height:30px;line-height:30px;white-space:nowrap;overflow:hidden"><b style="color:#FFA901">${t.id}</b> · C${t.ch} · ${t.title}</div></div>`).join('')}
        </div></body></html>`, { waitUntil: 'load' });
      await sheet.screenshot({ path: resolve(OUT, 'contact_sheet.jpg'), type: 'jpeg', quality: 85, fullPage: true });
      await sheet.close();
      ok('sheet: 24 bước', tiles.length === 24, 'scripts/out/contact_sheet.jpg');
    }

    if (want('determinism')) {
      const probes = [OFF[9] + 3.1, OFF[14] + 5.5, OFF[21] + 2.0];
      const diffPage = await browser.newPage();
      for (const T of probes) {
        const a = await shotAt(T);
        for (const x of [OFF[22] + 1, 4.2, OFF[5] + 2, T + 7]) await shotAt(x);
        const b = await shotAt(T);
        const bad = await diffPage.evaluate(async (A, B) => {
          const load = (s) => new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.src = 'data:image/png;base64,' + s; });
          const [ia, ib] = await Promise.all([load(A), load(B)]);
          const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height; const g = c.getContext('2d', { willReadFrequently: true });
          g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data;
          g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
          let n = 0; for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 24) n++;
          return n / (da.length / 4);
        }, a, b);
        ok(`determinism: T=${T.toFixed(1)} s`, bad < 0.002, `${(bad * 100).toFixed(3)} % điểm ảnh lệch`);
      }
      await diffPage.close();
    }

    if (want('framing')) {
      // ray from the camera to the target at 9 points of each tour step, web-only scenario and setup step: nothing may cover the first 28 % of the way
      const res = await film.evaluate(async () => {
        const THREE = await import('/node_modules/.vite/deps/three.js');
        const { STEPS, stepDur: sd } = await import('/src/data/steps.js');
        const { SCENARIOS } = await import('/src/data/scenarios.js'); const { SETUP } = await import('/src/data/setup.js');
        const S = [...STEPS, ...SCENARIOS.filter((k) => k.own).map((k) => k.own), ...SETUP];
        const cam = await import('/src/scene/camera.js'); const bus = await import('/src/scene/bus.js');
        // static city + campus only: people and props belong to whichever step is on screen
        const meshes = []; const { out: M } = window.__app; for (const r of [M.city.scene, M.campus.scene]) r.traverse((o) => { if (o.isMesh && o.visible) meshes.push(o); });
        const rc = new THREE.Raycaster(), D = Math.PI / 180, out = [];
        for (const s of S) {
          if (s.bus?.inside) continue; // cabin shots are meant to be inside
          let w = 1;
          for (let k = 0; k <= 8; k++) {
            const p = k / 8, P = cam.stepPose(s, p, bus.busPose(bus.busState(s, p, sd(s))).pos), ce = Math.cos(P.el * D);
            const c = new THREE.Vector3(P.t.x + P.d * ce * Math.sin(P.az * D), P.t.y + P.d * Math.sin(P.el * D), P.t.z + P.d * ce * Math.cos(P.az * D));
            rc.set(c, new THREE.Vector3().subVectors(P.t, c).normalize()); rc.far = P.d;
            const h = rc.intersectObjects(meshes, false)[0]; if (h) w = Math.min(w, h.distance / P.d);
          }
          if (w < 0.72) out.push(`${s.id} ${(w * 100).toFixed(0)} %`);
        }
        // Khám phá hotspots: the pose the camera flies to
        const { PLACES } = await import('/src/data/places.js');
        for (const [id, v] of Object.entries(PLACES)) {
          const P = v.pose, t = new THREE.Vector3(...P.t), ce = Math.cos(P.el * D);
          const c = new THREE.Vector3(t.x + P.d * ce * Math.sin(P.az * D), t.y + P.d * Math.sin(P.el * D), t.z + P.d * ce * Math.cos(P.az * D));
          rc.set(c, new THREE.Vector3().subVectors(t, c).normalize()); rc.far = P.d;
          const h = rc.intersectObjects(meshes, false)[0]; const w = h ? h.distance / P.d : 1;
          if (w < 0.72) out.push(`${id} ${(w * 100).toFixed(0)} %`);
        }
        return out;
      });
      ok('framing: camera không bị che', res.length === 0, res.join(', '));
    }
    if (want('physics')) {
      await film.bringToFront();
      const TOTAL = OFF[STEPS.length - 1] + stepDur(STEPS[STEPS.length - 1]);
      const run = (fn, ...a) => film.evaluate(fn, ...a);
      const t0 = Date.now();

      // HUD: at 10 points of every step, no visible box of the HUD may overlap the visible subtitle
      const hud = await run(async (OFF) => {
        const { STEPS, stepDur } = await import('/src/data/steps.js');
        const sub = document.querySelector('.sub'), root = sub.parentElement;
        const SEL = ['.kw', '.card', '.uiframe', '.dirs', '.plist', '.title2', '.endcard', '.placecard', '.legend'];
        const box = (el) => {
          if (!el) return null; const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || +cs.opacity < 0.05) return null;
          const b = el.getBoundingClientRect(); return b.width > 2 && b.height > 2 ? b : null;
        };
        const bad = new Set();
        for (let i = 0; i < STEPS.length; i++) for (let k = 1; k <= 10; k++) {
          window.__seek(OFF[i] + stepDur(STEPS[i]) * (k / 10 - 0.03));
          const S = sub.textContent.trim() && box(sub); if (!S) continue;
          for (const q of SEL) {
            const B = box(root.querySelector(q)); if (!B) continue;
            const ix = Math.min(B.right, S.right) - Math.max(B.left, S.left), iy = Math.min(B.bottom, S.bottom) - Math.max(B.top, S.top);
            if (ix > 2 && iy > 2) bad.add(`${STEPS[i].id} ${q}`);
          }
        }
        return [...bad];
      }, OFF);
      ok('physics: phụ đề không bị hộp nào che', hud.length === 0, hud.join(', '));

      // town: buildings cleared, zones free at body height, kerb gaps, the bus body along both routes
      const town = await run(async () => {
        const P = await import('/scripts/probe.js'); await P.ready();
        const Z = [['bãi xe', 568, 636, -77, -19], ['lối vào bãi xe', 590, 614, -18, -4], ['trung tâm điều hành', -134, -84, -54, -11],
          ['trước trung tâm điều hành', -124, -94, -11, -3], ['nhà An', 461, 485, -34, -9], ['nhà Minh', 313, 331, -34, -9],
          ['vỉa hè điểm chung (bắc)', 290, 310, -9, -4.4], ['vỉa hè nhà Bình', 180, 200, -9, -4.4], ['vỉa hè nhà An', 460, 480, -9, -4.4],
          ['vỉa hè điểm chung (nam)', 290, 310, 16.1, 17.6], ['vỉa hè nhà Khôi', 180, 200, 16.1, 17.6], ['cổng trường', -15, -9, -12, -2.4]];
        return { cleared: window.__app.out.cleared, zones: P.zoneCheck(Z), kerb: P.kerbGaps(), am: P.sweep('am'), pm: P.sweep('pm') };
      });
      ok('physics: dọn nhà trong các ô CLEAR', town.cleared > 0, `${town.cleared} khối`);
      // background walkers and the street kit stay out of the CLEAR rects and the activity zones
      const amb = await run(async () => {
        const { CLEAR } = await import('/src/data/places.js'); const st = window.__app.props.street, bad = [];
        const R = CLEAR.map((c) => (Array.isArray(c) ? c : [c.x0 ?? c[0], c.x1 ?? c[1], c.z0 ?? c[2], c.z1 ?? c[3]]));
        for (const r of st.walkLines) for (const [x, z] of r.pts) for (const q of R) if (x >= q[0] - 0.5 && x <= q[1] + 0.5 && z >= q[2] - 0.5 && z <= q[3] + 0.5) bad.push(`${x},${z.toFixed(1)}`);
        return { lines: st.walkLines.length, walkers: window.__app.props.amb.count, counts: st.counts, bad };
      });
      ok('physics: người đi bộ nền ngoài các ô CLEAR', amb.bad.length === 0, `${amb.walkers} người · ${amb.lines} đoạn` + (amb.bad.length ? ' · ' + amb.bad.slice(0, 6).join(' | ') : ''));
      console.log('street kit:', JSON.stringify(amb.counts));
      ok('physics: vùng hoạt động không có tường, cây, rào', town.zones.bad.length === 0,
        `${town.zones.rays} tia` + (town.zones.bad.length ? ' · ' + town.zones.bad.slice(0, 6).map((b) => b.join(' ')).join(' | ') : ''));
      const far = town.kerb.filter((k) => k.gap === null || k.gap > 1.0);
      ok('physics: thân xe cách lề ≤ 1 m ở mọi điểm dừng', far.length === 0, town.kerb.map((k) => `${k.stop} ${k.gap ?? '?'} m`).join(', '));
      ok('physics: thân xe không xuyên nhà (tuyến sáng, chiều)', town.am.length + town.pm.length === 0,
        [...town.am, ...town.pm].slice(0, 5).map((h) => h.join(' ')).join(' | '));

      // people and cars over the whole film
      const walk = await run(async (T) => { const P = await import('/scripts/probe.js'); return P.walkCheck(0, T, 0.15); }, TOTAL);
      ok('physics: người không đi xuyên tường', walk.hits.length === 0,
        `${walk.rays} bước đi · tốc độ ${walk.v50}/${walk.v95} m/s` + (walk.hits.length ? ' · ' + walk.hits.slice(0, 5).map((h) => h.join(' ')).join(' | ') : ''));
      const cars = await run(async (T) => { const P = await import('/scripts/probe.js'); return P.carCheck(0, T, 0.25); }, TOTAL);
      ok('physics: xe con không lọt vào xe buýt hay xe khác', cars.bus.length + cars.car.length === 0,
        `${cars.frames} khung` + (cars.bus.length + cars.car.length ? ` · buýt ${cars.bus.length}, xe con ${cars.car.length}: ` + [...cars.bus, ...cars.car].slice(0, 4).map((h) => h.join(' ')).join(' | ') : ''));

      // the S16 wall screen and the camera along every step
      const i15 = STEPS.findIndex((x) => x.id === 'S16');
      const scr = await run(async (T0, D) => {
        const P = await import('/scripts/probe.js');
        return [0.4, 0.6, 0.8, 0.95].map((p) => { window.__seek(T0 + D * p); return P.visible([-109, 7.05, -17.55], [7, 4]); });
      }, OFF[i15], stepDur(STEPS[i15]));
      ok('physics: S16 thấy trọn màn hình điều hành', Math.min(...scr) >= 8, `${scr.join(', ')} / 9 tia`);
      const cam = await run(async (T) => { const P = await import('/scripts/probe.js'); return P.camCheck(0, T, 0.25); }, TOTAL);
      ok('physics: camera không trong hay sát sau nhà', cam.length === 0, cam.slice(0, 6).map((h) => h.join(' ')).join(' | '));
      console.log(`physics: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
    await film.close();
  }

  // ---------------- live: TV + panel ----------------
  if (want('modes') || want('idle') || want('shots')) {
    const tv = await open(`display.html?idle=5`);
    await tv.waitForFunction('window.__app && document.getElementById("loading")?.classList.contains("done")', { timeout: 120000 });
    const panel = await open('control.html', { width: 1440, height: 900 });
    // the panel keeps the last TV state in window.__last for the checks
    await panel.evaluate(() => { const ch = new BroadcastChannel('citybus-tour'); ch.onmessage = (e) => { if (e.data.type === 'state') window.__last = e.data; }; });
    await panel.waitForFunction('window.__last && document.querySelector("#conn.on")', { timeout: 20000 });
    ok('panel: kết nối màn TV', true);
    // headless Edge pauses rAF in pages that are not in front: keep the TV in front, the panel works from the background
    await tv.bringToFront();
    const click = (sel, idx = 0) => panel.evaluate((s, k) => { const b = document.querySelectorAll(s)[k]; if (!b) throw new Error('missing ' + s); b.click(); }, sel, idx);
    const st = async (ms = 700) => { await sleep(ms); return panel.evaluate(() => window.__last); };

    if (want('modes')) {
      await click('[data-tab="quytrinh"]'); await click('[data-chapter="4"]');
      let s = await st(); ok('quytrinh: nhảy chương 4', s.mode === 'quytrinh' && s.i === chapterStart(4), s.id);
      await click('[data-cmd="next"]'); s = await st(); ok('transport: tới', s.i === chapterStart(4) + 1, s.id);
      await click('[data-cmd="prev"]'); s = await st(); ok('transport: lùi', s.i === chapterStart(4), s.id);
      await click('[data-cmd="toggle"]'); s = await st(); ok('transport: dừng', s.playing === false);
      await click('[data-cmd="toggle"]'); s = await st(); ok('transport: chạy', s.playing === true);
      await click('[data-speed="2"]'); s = await st(); ok('tốc độ 2×', s.speed === 2); await click('[data-speed="1"]');
      await click('[data-tab="khampha"]'); await click('[data-place]', 3); s = await st(1200);
      ok('khampha: hotspot', s.mode === 'khampha' && !!s.arg, s.arg);
      await click('[data-tab="vai"]'); await click('[data-role="gs"]'); s = await st();
      ok('vai: Giám sinh / Tài xế', s.mode === 'vai' && s.arg === 'gs' && s.n > 0, `${s.n} bước`);
      await click('[data-tab="tinhhuong"]'); await click('[data-scen="K9"]'); s = await st();
      ok('tinhhuong: K9', s.mode === 'tinhhuong' && s.arg === 'K9', s.id);
      await click('[data-tab="thietlap"]'); await click('#list [data-goto]', 5); s = await st();
      ok('thietlap: bước 6', s.mode === 'thietlap' && s.i === 5, s.id);
      const playing0 = s.playing;
      await click('[data-zoom="0.8"]'); s = await st();
      ok('camera: phóng khi đang chiếu → lệch góc, tour không dừng', s.offset === true && s.free === false && s.playing === playing0, `offset ${s.offset} · playing ${s.playing}`);
      await click('#camHome'); s = await st(1500);
      const back = await tv.evaluate(() => { const r = window.__app.rig, a = r.pose, b = r.basePose; return Math.max(Math.abs(a.d - b.d) / b.d, Math.abs(a.az - b.az) / 360, Math.abs(a.el - b.el) / 90, a.t.distanceTo(b.t) / b.d); });
      ok('camera: Về góc cảnh đúng góc dựng sẵn (< 0,5 %)', s.offset === false && back < 0.005, `${(back * 100).toFixed(3)} %`);
      await click('[data-hour="17.75"]'); s = await st(); ok('giờ: chọn tay 17:45', s.hourOverride === 17.75);
      await click('[data-hour="auto"]'); s = await st(); ok('giờ: tự động', s.hourOverride === null);
      await panel.evaluate(() => document.querySelector('[data-t="labels"]').click()); s = await st(); ok('công tắc: nhãn tắt', s.toggles.labels === false);
      await panel.evaluate(() => document.querySelector('[data-t="labels"]').click()); s = await st(); ok('công tắc: nhãn bật', s.toggles.labels === true);
      await click('[data-q="mid"]'); s = await st(); ok('chất lượng Vừa', s.toggles.quality === 'mid'); await click('[data-q="high"]');
      const perf = await panel.evaluate(() => document.getElementById('perf').textContent);
      console.log('perf (panel):', perf);
    }

    if (want('shots')) {
      await click('[data-tab="quytrinh"]'); await panel.evaluate(() => document.querySelector('[data-goto="9"]').click()); await sleep(4500);
      await tv.screenshot({ path: resolve(OUT, 'tv_S10.jpg'), type: 'jpeg', quality: 90 });
      await panel.bringToFront(); await sleep(400);
      await panel.screenshot({ path: resolve(OUT, 'panel_1440.jpg'), type: 'jpeg', quality: 90 });
      await panel.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 }); await sleep(600);
      await panel.screenshot({ path: resolve(OUT, 'panel_1920.jpg'), type: 'jpeg', quality: 90 });
      await panel.setViewport({ width: 1180, height: 800, deviceScaleFactor: 1 }); await sleep(600);
      await panel.screenshot({ path: resolve(OUT, 'panel_1180.jpg'), type: 'jpeg', quality: 90, fullPage: true });
      ok('shots: tv_S10, panel_1440/1920/1180', true, 'scripts/out/');
      await panel.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 }); await tv.bringToFront();
    }

    if (want('idle')) {
      await click('[data-tab="tinhhuong"]'); await click('[data-scen="K3"]');
      let s = await st(500); const before = s.mode;
      s = await st(7000);
      ok('idle 5 s → Quy trình', before === 'tinhhuong' && s.mode === 'quytrinh' && s.playing === true, `${before} → ${s.mode}`);
    }
    await panel.close(); await tv.close();
  }
} finally {
  await browser.close();
  await server.close();
}

ok('console sạch', errors.length === 0, errors.length ? `${errors.length} lỗi` : '');
errors.slice(0, 20).forEach((e) => console.log('   ', e));
const failed = results.filter((r) => !r.pass);
writeFileSync(resolve(OUT, 'report.json'), JSON.stringify({ at: new Date().toISOString(), results, errors }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
