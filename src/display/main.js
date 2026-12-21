// TV window: the 3D city, the HUD and the sound, driven by the tour engine. The control panel (control.html) talks to it
// over BroadcastChannel; the mouse and keyboard on this window work too. Layout is a 16:9 stage letterboxed in the window,
// designed at 1920x1080 and scaled.
//   ?mode=film      capture mode: no clock, no sound, window.__seek(T) renders the frame at global time T
//   ?idle=5         idle timeout in seconds (default 60)      ?step=S05   start at a step      ?q=mid   quality
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import '@fontsource/inter/400.css';
import '../ui/hud.css';
import * as THREE from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { createStage } from '../scene/stage.js';
import { loadCity, setLamps } from '../scene/city.js';
import { createBus, busState, busPose } from '../scene/bus.js';
import { createProps } from '../scene/props.js';
import { createFlows } from '../scene/flow.js';
import { createRig, stepPose, holdDrift } from '../scene/camera.js';
import { createHUD } from '../ui/hud.js';
import { createSound, renderMix } from './audio.js';
import { createTour } from '../tour.js';
import { CHAPTERS, stepDur, chapterStart } from '../data/steps.js';
import { PLACES, CLEAR, ROAD_CLEAR } from '../data/places.js';
import { send, onMessage } from '../sync.js';

const Q = new URLSearchParams(location.search);
const FILM = Q.get('mode') === 'film';
if (FILM) document.body.classList.add('film');

// ---------- toggles (persisted, except the HUD switch) ----------
const TOGGLE_KEY = 'citybus-toggles';
const toggles = {
  hud: true, subs: true, voice: true, music: true, sfx: true, flows: true, labels: true, ui: true,
  quality: 'high', idle: true, sign: true, mute: false,
  ...JSON.parse(localStorage.getItem(TOGGLE_KEY) || '{}'),
};
toggles.hud = true;
if (Q.get('q')) toggles.quality = Q.get('q') === 'mid' ? 'mid' : 'high';
const saveToggles = () => { const { hud, ...rest } = toggles; localStorage.setItem(TOGGLE_KEY, JSON.stringify(rest)); };
// the voice became the real narration (20/12): turn it on once on screens that saved it off while it was a placeholder
if (!FILM && !localStorage.getItem('citybus-voice-v2')) { toggles.voice = true; saveToggles(); localStorage.setItem('citybus-voice-v2', '1'); }

// ---------- DOM + layout ----------
const stageEl = document.getElementById('stage');
const labelsEl = document.getElementById('labels');
const hudEl = document.getElementById('hud');
const loadEl = document.getElementById('loading');
loadEl.innerHTML = '<div>Đang nạp mô hình 3D…</div><div class="bar"><i></i></div>';
const loadBar = loadEl.querySelector('.bar i');

const stage = createStage(stageEl, { film: FILM, quality: toggles.quality });
const { renderer, scene, camera } = stage;
const labels = new CSS2DRenderer({ element: labelsEl });
let SW = 1920, SH = 1080;

function layout() {
  const ww = window.innerWidth, wh = window.innerHeight;
  if (FILM) { SW = ww; SH = wh; } else { SW = Math.round(Math.min(ww, wh * 16 / 9)); SH = Math.round(SW * 9 / 16); }
  Object.assign(stageEl.style, { width: `${SW}px`, height: `${SH}px`, left: `${Math.round((ww - SW) / 2)}px`, top: `${Math.round((wh - SH) / 2)}px` });
  renderer.setSize(SW, SH, false);
  labels.setSize(SW, SH);
  labelsEl.style.setProperty('--ls', (SW / 1920).toFixed(4));
  hudEl.style.transform = `scale(${SW / 1920})`;
  camera.aspect = SW / SH; camera.updateProjectionMatrix();
}
layout();
window.addEventListener('resize', layout);

// ---------- engine ----------
const idleSec = Math.max(3, +(Q.get('idle') || 60));
const tour = createTour({ idleSec, film: FILM });
tour.st.idle = !!toggles.idle;
const rig = createRig(camera, stageEl);
const hud = createHUD(hudEl);
// "Về góc cảnh": shown while the viewer has turned the camera away from the step's pose; C on the keyboard does the same
const backBtn = document.createElement('button');
Object.assign(backBtn, { type: 'button', className: 'backview', textContent: '↺ Về góc cảnh', title: 'Về góc cảnh (phím C)' });
if (!FILM) hudEl.appendChild(backBtn);
backBtn.addEventListener('pointerdown', (e) => e.stopPropagation()); // not a camera drag
backBtn.addEventListener('click', () => { rig.resetView(); tour.touch(); sendState(); });
let lastCamInput = 0;
const sound = FILM ? null : createSound();
const applySound = () => sound?.apply({ on: !toggles.mute, voice: !!toggles.voice, music: toggles.music ? 0.8 : 0, sfx: toggles.sfx ? 0.8 : 0 });
applySound();

let out = null, bus = null, props = null, flows = null;
const bp = { pos: new THREE.Vector3(), yaw: 0 };
const prevBp = { pos: new THREE.Vector3(), yaw: 0 };
const toPose = { t: new THREE.Vector3(), d: 100, az: 0, el: 30 };

// ---------- per-step bookkeeping ----------
let lastKey = null, force = true, hourShown = null, hourFrom = 9.5, frameNo = 0;
let natural = false, prevStep = null, chapterEntry = false, lastLamps = -1, ready = false;
const smoother = (k) => k * k * k * (k * (k * 6 - 15) + 10);

tour.onChange((why) => {
  if (why === 'mode' || why === 'goto' || why === 'idle') force = true;
  if (why === 'idle') rig.resetView();
  if (why === 'play' && rig.free && tour.st.mode !== 'khampha') rig.home();
  sendState();
});
// grabbing the camera during a tour step turns the view round the running scene (offset mode); the tour keeps going
rig.onUserInput(() => { tour.touch(); lastCamInput = performance.now(); });

function enterStep(step) {
  const st = tour.st;
  // hour: blend from what is on screen (live) or from the previous step (film, deterministic); big jumps cut
  const to = step.hour0 ?? step.hour ?? 9.5;
  hourFrom = FILM ? (st.list[st.i - 1]?.hour ?? to) : (hourShown ?? to);
  if (Math.abs(to - hourFrom) > 5) hourFrom = to;
  // camera
  // camera: the entry (blend, crane arc or cut) is decided from the distance to the step's first pose
  busPose(busState(step, 0, stepDur(step)), prevBp);
  stepPose(step, 0, prevBp.pos, toPose);
  if (st.mode === 'khampha') rig.fly((PLACES[st.arg] || PLACES.tuyen).pose);
  else if (FILM) {
    const prev = st.list[st.i - 1];
    if (prev) {
      const pd = stepDur(prev);
      busPose(busState(prev, 1, pd), prevBp);
      rig.enterStep(holdDrift(stepPose(prev, 1, prevBp.pos), pd, prev), toPose, step.enter);
    } else rig.enterStep(toPose, toPose, 'cut');
  } else rig.enterStep(null, toPose, step.enter);
  chapterEntry = natural && st.mode === 'quytrinh' && prevStep && prevStep.ch !== step.ch;
  prevStep = step;
}

// ---------- one frame ----------
// dt drives the camera and motion (kept small so a slow frame never jumps the view); tourDt drives the tour clock,
// which keeps up with real time so the picture stays with the voice after slow frames
function frame(dt, tourDt = dt) {
  const st = tour.st;
  if (!FILM) natural = tour.tick(tourDt) || false;
  const step = tour.step, dur = tour.dur, p = tour.p, tsec = st.t, key = tour.key;
  if (key !== lastKey || force) { enterStep(step); lastKey = key; force = false; }

  // a step may let the clock run (hour0 -> hour over the step, e.g. dawn in the opener, dusk in the closer)
  const to = step.hour ?? 9.5, h0 = step.hour0 ?? to, curve = h0 + (to - h0) * smoother(p);
  const hour = st.hourOverride ?? (hourFrom + (curve - hourFrom) * smoother(Math.min(1, tsec / 2.2)));
  hourShown = hour;

  const bst = busState(step, p, dur);
  busPose(bst, bp);
  rig.offsetMode(!FILM && st.mode !== 'khampha');
  // nobody touched the camera for the idle time: back to the step's own view
  if (rig.offset && st.idle && performance.now() - lastCamInput > idleSec * 1000) rig.resetView();
  rig.update(dt, step, p, bp.pos, tsec, FILM);
  const showBack = rig.offset;
  if (backBtn._on !== showBack) { backBtn._on = showBack; backBtn.classList.toggle('on', showBack); }
  bus.apply(bst, camera, tsec, !!step.hazard);
  props.update(step, p, dur, st.i * 100 + tsec, bst);
  flows.update({ step, key, p, tsec, dur, cam: camera, busPos: bp.pos, busU: bst.u, show: { flows: toggles.flows, trail: toggles.flows, labels: toggles.labels }, mode: st.mode, film: FILM });
  stage.update(hour, rig.pose.t, rig.pose.d);
  const lamps = stage.state.lamps;
  if (Math.abs(lamps - lastLamps) > 0.003) { setLamps(out, lamps); props.setLamps(lamps, hour); lastLamps = lamps; }
  // shadows: cars always move, so redraw every frame on Cao and every other frame on Vừa (always in film)
  if (FILM || toggles.quality === 'high' || bst.moving || (frameNo & 1) === 0) stage.dirtyShadow();
  frameNo++;

  renderer.render(scene, camera);
  labels.render(scene, camera);
  hud.update({ step, key, mode: st.mode, arg: st.arg, i: st.i, n: st.list.length, p, tsec, dur, hour, show: { hud: toggles.hud, subs: toggles.subs, ui: toggles.ui } });
  const follow = sound?.update({ key, step, tsec, dur, playing: st.playing, speed: st.speed, natural, chapterEntry, intro: st.mode === 'quytrinh' && st.i === 0 });
  if (follow && !FILM && st.playing) st.t = Math.max(0, Math.min(st.t + follow, dur - 0.01)); // picture keeps with the voice
  natural = false;
}

// ---------- fps ----------
let fps = 0, fpsN = 0, fpsT = performance.now();
function countFps(now) { fpsN++; if (now - fpsT >= 1000) { fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsN = 0; fpsT = now; } }

// Weak screens: if Cao stays under 40 fps for 3 s, drop to Vừa for this visit (not saved, so the next visit
// tries Cao again). Off for film, for ?q=, for automated browsers, and once anyone picks a quality by hand.
let aqT = 0, aqN = 0, aqOff = FILM || !!Q.get('q') || navigator.webdriver, readyAt = 0;
function autoQuality(now, raw) {
  if (aqOff || !ready || toggles.quality !== 'high' || document.hidden || raw > 0.5 || now - readyAt < 3000) { aqT = 0; return; }
  if (!aqT) { aqT = now; aqN = 0; return; }
  aqN++;
  if (now - aqT < 3000) return;
  const f = aqN * 1000 / (now - aqT); aqT = 0;
  if (f < 40) { aqOff = true; toggles.quality = 'mid'; stage.setQuality('mid'); props?.setQuality('mid'); console.info(`quality: Vừa (${f.toFixed(0)} fps on Cao)`); }
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const raw = Math.max(0, (now - last) / 1000); last = now;
  countFps(now);
  autoQuality(now, raw);
  // the tour clock follows real time (up to 2 s per frame): a covered or background window only gets about one frame
  // a second, and the voice, which plays on the audio clock, must not be pulled back each time
  frame(Math.min(0.1, raw), Math.min(2, raw));
}

// ---------- state for the panel ----------
function sendState() {
  if (!ready) return;
  const st = tour.st, info = renderer.info.render;
  send('state', {
    mode: st.mode, arg: st.arg, i: st.i, n: st.list.length, id: tour.step.id, t: st.t, dur: tour.dur, total: tour.total(),
    playing: st.playing, speed: st.speed, ended: st.ended, hour: hourShown, hourOverride: st.hourOverride,
    free: rig.free, offset: rig.offset, toggles, fps, calls: info.calls, tris: info.triangles, sound: sound?.state() ?? null,
  });
}

// ---------- commands (panel) ----------
function chapterJump(ch) {
  if (tour.st.mode !== 'quytrinh') tour.setMode('quytrinh');
  tour.goto(chapterStart(ch));
}
function setToggle(k, v) {
  if (!(k in toggles)) return;
  toggles[k] = v;
  if (k === 'quality') { aqOff = true; stage.setQuality(v === 'mid' ? 'mid' : 'high'); props?.setQuality(v); }
  if (k === 'idle') tour.st.idle = !!v;
  if (k === 'sign' && out) out.sign.forEach((o) => { o.visible = !!v; });
  if (k === 'labels') labelsEl.classList.toggle('off', !v);
  if (['voice', 'music', 'sfx', 'mute'].includes(k)) applySound();
  saveToggles();
}
function command(m) {
  if (m.type !== 'hello') tour.touch();
  switch (m.type) {
    case 'cmd': {
      const a = m.action;
      if (a === 'play') tour.play(); else if (a === 'pause') tour.pause(); else if (a === 'toggle') tour.toggle();
      else if (a === 'next') tour.next(); else if (a === 'prev') tour.prev(); else if (a === 'restart') tour.restart();
      else if (a === 'goto') tour.goto(+m.i || 0); else if (a === 'gotoId') tour.gotoId(m.id);
      else if (a === 'chapter') chapterJump(+m.ch || 1);
      break;
    }
    case 'mode': tour.setMode(m.mode, m.arg ?? null); break;
    case 'place': tour.setMode('khampha', m.id || null); break;
    case 'cam':
      if (m.op === 'orbit') rig.orbit(+m.daz || 0, +m.del || 0);
      else if (m.op === 'zoom') rig.zoom(+m.f || 1);
      else if (m.op === 'pan') rig.pan(+m.dx || 0, +m.dz || 0);
      else if (m.op === 'home') {
        if (tour.st.mode === 'khampha') rig.fly((PLACES[tour.st.arg] || PLACES.tuyen).pose);
        else { rig.resetView(); if (rig.free) rig.home(); }
      }
      break;
    case 'toggle': setToggle(m.key, m.value); break;
    case 'speed': tour.setSpeed(m.v); break;
    case 'hour': tour.st.hourOverride = m.h === null || m.h === undefined ? null : +m.h; break;
    case 'seek': tour.seekGlobal(+m.T || 0); force = true; break;
    default: break;
  }
  sendState();
}
onMessage(command);

// ---------- keys + mouse on the TV window ----------
for (const ev of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(ev, () => tour.touch(), { passive: true });
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key;
  if (k === ' ') { e.preventDefault(); tour.toggle(); }
  else if (k === 'ArrowRight') tour.next();
  else if (k === 'ArrowLeft') tour.prev();
  else if (/^[1-6]$/.test(k) && CHAPTERS.some((c) => c.id === +k)) chapterJump(+k);
  else if (k === 'f' || k === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
  else if (k === 'h' || k === 'H') { toggles.hud = !toggles.hud; }
  else if (k === 'm' || k === 'M') setToggle('mute', !toggles.mute);
  else if (k === 'r' || k === 'R') { tour.setMode('quytrinh'); }
  else if (k === 'c' || k === 'C') { rig.resetView(); if (rig.free && tour.st.mode !== 'khampha') rig.home(); }
  else return;
  sendState();
});

// Compile every shader and upload every texture while the loading curtain is up, hidden objects included
// (the full-size bus, flow lines, pins...). Without it the first time one of them shows, mid-tour, the browser
// stalls for about a second on a first visit and the voice falls out of step.
async function warmUp() {
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  try { await renderer.compileAsync(scene, camera); } catch { /* older drivers: compile on first draw */ }
  const seen = new Set();
  const up = (v) => { if (v?.isTexture && !seen.has(v)) { seen.add(v); try { renderer.initTexture(v); } catch { /* skip */ } } };
  scene.traverse((o) => {
    const mats = !o.material ? [] : Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      for (const v of Object.values(m)) up(v);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) up(u?.value);
    }
  });
  // one real draw (shadow pass included) with everything shown, so the depth variants are ready as well
  stage.dirtyShadow();
  renderer.render(scene, camera);
  for (const o of hidden) o.visible = false;
}

// ---------- boot ----------
async function boot() {
  try {
    out = await loadCity(renderer, (k) => { loadBar.style.width = `${Math.round(k * 100)}%`; }, CLEAR, ROAD_CLEAR);
  } catch (e) {
    console.error(e);
    loadEl.insertAdjacentHTML('beforeend', `<div class="err">Không nạp được mô hình 3D (public/models/*.glb). ${String(e.message || e).slice(0, 200)}</div>`);
    return;
  }
  // models are in: the big music files download and decode while the scene is built and warmed up behind the curtain
  sound?.loadLate();
  scene.add(out.campus.scene, out.city.scene);
  bus = createBus(scene, out.bus, out.cabin);
  const screenTex = await new THREE.TextureLoader().loadAsync('ui/u_bangchung_dieuhanh.jpg').catch(() => null);
  if (screenTex) { screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 4; }
  props = createProps(scene, { screenTex, kit: out.kit });
  props.setQuality(toggles.quality);
  flows = createFlows(scene, labelsEl);
  out.sign.forEach((o) => { o.visible = !!toggles.sign; });
  labelsEl.classList.toggle('off', !toggles.labels);

  const start = Q.get('step');
  if (start) tour.gotoId(start);
  // warm the shaders on a first frame before the curtain lifts
  frame(0);
  await warmUp();
  stage.dirtyShadow();
  frame(0);
  await sound?.loaded;
  sound?.prefetch(tour.st.list.map((s) => s.vo));
  ready = true; readyAt = performance.now();
  loadEl.classList.add('done');
  setTimeout(() => { loadEl.style.display = 'none'; }, 700);

  window.__app = { tour, stage, rig, renderer, scene, camera, toggles, out, props };
  if (FILM) {
    window.__seek = (T) => { tour.seekGlobal(T); frame(1 / 30); return true; };
    window.__total = () => tour.total();
    // exported video sound: the whole tour mixed off-line, handed to the capture script in base64 chunks
    let mix = null;
    window.__mix = async () => {
      mix = await renderMix(tour.st.list.map((step) => ({ step, dur: stepDur(step) })));
      return { rate: mix.rate, channels: mix.channels, bytes: mix.pcm.byteLength };
    };
    window.__mixChunk = (i, size) => {
      const u8 = new Uint8Array(mix.pcm.buffer, i * size, Math.min(size, mix.pcm.byteLength - i * size));
      let s = ''; for (let k = 0; k < u8.length; k += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(k, k + 0x8000));
      return btoa(s);
    };
    window.__ready = true;
  } else {
    last = performance.now();
    requestAnimationFrame(loop);
    setInterval(sendState, 250);
    sendState();
  }
}
boot();
