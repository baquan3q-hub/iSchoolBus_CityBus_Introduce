// Sound for the TV window: music bed, small SFX and the temporary voice clips S01–S24. Same mix chain as the Display app.
//   music: intro sting on the first tour step, a looping bed (never restarted per step), outro on the end step
//   SFX:   pop when a card appears, whoosh entering a new chapter, chime on the end step, soft tick on each flow arrival.
//          SFX fire only while playing across their time, never on seeks.
//   voice: small MP3 clips (vo/Sxx.mp3) fetched ahead and played as Web Audio buffers, VO_START s into the step,
//          following the speed, restarted only on a real drift; music dips while the voice talks. On by default; the
//          panel turns it off. The WAVs (vo/Sxx.wav) feed the exported film's mix.
// Edge started with --autoplay-policy=no-user-gesture-required (booth/serve.ps1) plays at once; otherwise the first click
// or key on the TV window unlocks audio.
import { VO_START } from '../ui/hud.js';

const BED_START = 8.6;
const GAIN = { intro: 1.0, bed: 0.32, outro: 0.2 };
const MASTER = 2.2, DUCK = 0.35, VO_DIP = 0.5;
const FILES = ['intro', 'bed', 'outro', 'pop', 'whoosh', 'chime'];
const LATE = ['bed', 'outro'];
const SFX = { pop: 0.45, whoosh: 0.35, chime: 0.5, tick: 0.12 };
const SETTINGS_KEY = 'citybus-sound';

// events of one step, [tsec, kind]
function stepEvents(step, dur, chapterEntry) {
  const ev = [];
  if (step.card) ev.push([0.15, 'pop']);
  if (chapterEntry) ev.push([0.02, 'whoosh']);
  if (step.end) ev.push([0.2, 'chime']);
  for (const f of step.flows || []) ev.push([f.t * dur + 1.2, 'tick']);
  return ev;
}

export function createSound() {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
  const set = { on: true, music: 0.8, sfx: 0.8, voice: true, vol: 1, ...saved };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return { loaded: Promise.resolve(), update() {}, apply() {}, prefetch() {}, loadLate() {}, state: () => ({ ...set, unlocked: false, missing: true }) };

  const ctx = new AC();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4; limiter.knee.value = 2; limiter.ratio.value = 16; limiter.attack.value = 0.003; limiter.release.value = 0.25;
  const master = ctx.createGain(); master.connect(limiter); limiter.connect(ctx.destination);
  const musicBus = ctx.createGain(); musicBus.connect(master);
  const duck = ctx.createGain(); duck.connect(musicBus);
  const sfxBus = ctx.createGain(); sfxBus.connect(master);
  const voBus = ctx.createGain(); voBus.connect(master);

  const buf = {};
  const loadFile = async (n) => {
    try { buf[n] = await ctx.decodeAudioData(await (await fetch(`audio/${n}.mp3`)).arrayBuffer()); }
    catch (e) { console.warn(`sound: audio/${n}.mp3 not loaded`, e); }
  };
  // the big music files (bed ~3 MB, outro) wait until the 3D scene is up, so they do not share the first-visit
  // bandwidth with the models; a track asked for before its file arrives starts on the first frame after it does
  const loaded = Promise.all(FILES.filter((n) => !LATE.includes(n)).map(loadFile));
  let late = null;

  // ---------- voice ----------
  // Clips play as decoded buffers on the audio clock: they start at once at the right offset, with no network or
  // media-pipeline wait (an <audio> element took 0.3-0.5 s to restart after each resync and kept falling behind).
  // The small MP3s are fetched ahead in tour order; only the last few clips stay decoded.
  const voRaw = {}, voDec = new Map(), voDecoding = {}, voFailed = {};
  let voClip = null, voNode = null; // voNode: { src, gain, at (ctx time), vt0 (clip time at `at`), rate }
  const fetchRaw = (c) => (voRaw[c] ||= fetch(`vo/${c}.mp3`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }));
  function voBuffer(c) {
    if (voDec.has(c)) { const b = voDec.get(c); voDec.delete(c); voDec.set(c, b); return b; }
    if (!voDecoding[c] && !voFailed[c]) {
      voDecoding[c] = fetchRaw(c)
        .then((raw) => ctx.decodeAudioData(raw.slice(0)))
        .then((b) => { voDec.set(c, b); while (voDec.size > 4) voDec.delete(voDec.keys().next().value); })
        .catch((e) => { voFailed[c] = true; console.warn(`sound: vo/${c}.mp3 not loaded`, e); })
        .finally(() => { delete voDecoding[c]; });
    }
    return null;
  }
  async function prefetchRaw(clips) { for (const c of clips) { try { await fetchRaw(c); } catch { /* retried when its step plays */ delete voRaw[c]; } } }
  function voStop() {
    if (!voNode) return;
    const { src, gain } = voNode, now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(gain.gain.value, now); gain.gain.linearRampToValueAtTime(0, now + 0.03);
    try { src.stop(now + 0.04); } catch { /* already stopped */ }
    voNode = null;
  }
  function voStart(b, vt, rate) {
    voStop();
    const now = ctx.currentTime, src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate; src.connect(gain); gain.connect(voBus);
    gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(1, now + 0.02); // no click on a resync
    src.start(now, vt);
    voNode = { src, gain, at: now, vt0: vt, rate };
  }

  function applyLevels() {
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(set.on ? MASTER * set.vol : 0, now, 0.05);
    musicBus.gain.setTargetAtTime(set.music, now, 0.05);
    sfxBus.gain.setTargetAtTime(set.sfx, now, 0.05);
    voBus.gain.setTargetAtTime(set.voice ? 0.55 : 0, now, 0.05); // wav clips are louder than the mp3 music
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(set));
  }
  applyLevels();

  // ---------- music ----------
  let track = null; // { name, src, gain }
  function stopTrack(tr, fade) {
    if (!tr) return;
    const now = ctx.currentTime;
    tr.gain.gain.cancelScheduledValues(now);
    tr.gain.gain.setValueAtTime(tr.gain.gain.value, now);
    tr.gain.gain.linearRampToValueAtTime(0, now + fade);
    tr.src.stop(now + fade + 0.05);
  }
  function startTrack(name, offset, fadeIn, fadeOld) {
    const b = buf[name];
    stopTrack(track, fadeOld); track = null;
    if (!b) return;
    const src = ctx.createBufferSource(); src.buffer = b;
    const gain = ctx.createGain(); src.connect(gain); gain.connect(duck);
    const now = ctx.currentTime;
    if (name !== 'intro') { src.loop = true; offset %= b.duration; }
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(GAIN[name], now + fadeIn);
    if (name === 'intro') { // sting fades out under the next step, as in the film
      const left = Math.max(0, 7.8 - offset);
      gain.gain.setValueAtTime(GAIN.intro, now + Math.max(fadeIn, left));
      gain.gain.linearRampToValueAtTime(0, now + Math.max(fadeIn, left) + 1.4);
    }
    src.start(now, Math.max(0, Math.min(offset, b.duration - 0.05)));
    track = { name, src, gain };
  }

  // ---------- SFX ----------
  function blip(freq, dur, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain(), now = ctx.currentTime;
    o.frequency.value = freq; o.connect(g); g.connect(sfxBus);
    g.gain.setValueAtTime(vol, now);
    g.gain.setValueAtTime(vol, now + dur * 0.35);
    g.gain.linearRampToValueAtTime(0, now + dur * 0.95);
    o.start(now); o.stop(now + dur);
  }
  function fire(kind) {
    const vol = SFX[kind];
    if (kind === 'tick') return blip(2640, 0.07, vol);
    if (!buf[kind]) return;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf[kind]; g.gain.value = vol; s.connect(g); g.connect(sfxBus); s.start();
  }

  // ---------- unlock (autoplay policy) ----------
  const hint = document.createElement('div');
  hint.className = 'sound-hint'; hint.textContent = '🔈 Bấm để bật âm thanh';
  document.body.append(hint);
  const showHint = () => { hint.style.display = ctx.state === 'running' || !set.on ? 'none' : 'block'; };
  const unlock = () => ctx.resume().then(showHint);
  ['pointerdown', 'keydown', 'touchstart'].forEach((e) => window.addEventListener(e, unlock, { passive: true }));
  ctx.onstatechange = showHint;
  ctx.resume().catch(() => {}).finally(showHint);

  let prevKey = null, prevT = 0, prevPlaying = false, ducked = null, events = [], voDip = null;
  return {
    loaded,
    // every frame. s: { key, step, tsec, dur, playing, speed, natural (step entered by playing on), chapterEntry, intro }
    // Returns how far (s) the tour clock should move to stay with the voice, 0 when it is in step.
    update(s) {
      if (ctx.state !== 'running') { prevKey = s.key; prevT = s.tsec; return; }
      const newStep = s.key !== prevKey;
      if (newStep) events = stepEvents(s.step, s.dur, s.chapterEntry);
      const jumped = newStep ? !s.natural : Math.abs(s.tsec - prevT) > 0.6 * Math.max(1, s.speed);
      if (s.playing && prevPlaying && !jumped) {
        const a = newStep ? -1 : prevT;
        for (const [t, k] of events) if (t > a && t <= s.tsec) fire(k);
      }

      // music
      const want = s.step.end ? 'outro' : s.intro && s.tsec < BED_START ? 'intro' : 'bed';
      if ((!track || track.name !== want) && (buf[want] || !track)) { // next file not here yet: keep the current track
        if (want === 'intro') startTrack('intro', s.tsec, 0.05, 0.6);
        else if (want === 'outro') startTrack('outro', s.tsec, jumped ? 0.8 : 2.5, jumped ? 0.6 : 2.5);
        else startTrack('bed', track?.name === 'intro' ? Math.max(0, s.tsec - BED_START) : 0, jumped ? 0.8 : 1.2, track?.name === 'outro' ? 1.5 : 0.3);
      }

      // voice
      const clip = set.voice && s.step.vo ? s.step.vo : null;
      const vt = s.tsec - VO_START - (s.step.lead || 0);
      const inVo = clip && vt >= 0 && vt < (s.step.voDur || 0) + 0.1;
      if (clip !== voClip) { voStop(); voClip = clip; }
      const vb = clip ? voBuffer(clip) : null;
      let follow = 0;
      if (vb && s.playing && inVo) {
        // While the voice talks it is the clock: a slow or throttled frame makes the picture follow the voice
        // (returned to the caller), and the voice restarts only on a real jump (> 1.5 s), a speed change, or a new
        // clip. Never after its end (it just finishes on its own).
        const pos = voNode ? voNode.vt0 + (ctx.currentTime - voNode.at) * voNode.rate : -1;
        if (vt < vb.duration - 0.05 && (!voNode || voNode.rate !== s.speed || Math.abs(pos - vt) > 1.5)) voStart(vb, vt, s.speed);
        else if (voNode && pos < vb.duration && Math.abs(pos - vt) > 0.08) follow = pos - vt; // small gaps: audio clock granularity, leave them
      } else if (voNode && (!s.playing || !inVo)) voStop();

      const d = (s.playing ? 1 : DUCK) * (inVo && s.playing ? VO_DIP : 1);
      if (d !== ducked) { duck.gain.setTargetAtTime(d, ctx.currentTime, 0.3); ducked = d; }
      voDip = inVo;
      prevKey = s.key; prevT = s.tsec; prevPlaying = s.playing;
      return follow;
    },
    // load the voice clips ahead (tour order), so later steps start at once
    prefetch(clips) { prefetchRaw([...new Set(clips.filter(Boolean))]); },
    // after the scene is ready: fetch the big music files
    loadLate() { return (late ||= Promise.all(LATE.map(loadFile))); },
    apply(patch) { Object.assign(set, patch); applyLevels(); showHint(); if (set.on) ctx.resume().then(showHint).catch(() => {}); },
    state: () => ({ on: set.on, music: set.music, sfx: set.sfx, voice: set.voice, vol: set.vol, unlocked: ctx.state === 'running' }),
  };
}

// ---------- offline mix for the exported video ----------
// The same sound as the TV playing the whole process tour once, rendered off-line in one pass:
// same files, levels, limiter, music schedule (intro -> bed from BED_START s of the first step, never restarted -> outro on the
// end step), SFX timing (stepEvents) and voice clips at VO_START + lead, music dipped while the voice talks.
// list: [{ step, dur }] in play order. Returns { rate, channels, pcm: Int16Array interleaved }.
export async function renderMix(list, { rate = 48000 } = {}) {
  const total = list.reduce((a, x) => a + x.dur, 0);
  const ctx = new OfflineAudioContext(2, Math.ceil(total * rate), rate);
  const decode = async (url) => { try { return await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()); } catch (e) { console.warn('mix: not loaded', url, e); return null; } };
  const buf = {};
  await Promise.all(FILES.map(async (n) => { buf[n] = await decode(`audio/${n}.mp3`); }));
  const vo = {};
  await Promise.all(list.filter((x) => x.step.vo).map(async (x) => { vo[x.step.vo] = await decode(`vo/${x.step.vo}.wav`); }));

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4; limiter.knee.value = 2; limiter.ratio.value = 16; limiter.attack.value = 0.003; limiter.release.value = 0.25;
  const master = ctx.createGain(); master.gain.value = MASTER; master.connect(limiter); limiter.connect(ctx.destination);
  const musicBus = ctx.createGain(); musicBus.gain.value = 0.8; musicBus.connect(master);
  const duck = ctx.createGain(); duck.gain.value = 1; duck.connect(musicBus);
  const sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
  const voBus = ctx.createGain(); voBus.gain.value = 0.55; voBus.connect(master);

  // music track starting at time `at` (offset into the file), faded in; returns its gain for the fade-out
  const track = (name, at, offset, fadeIn) => {
    const b = buf[name]; if (!b) return null;
    const src = ctx.createBufferSource(); src.buffer = b;
    const g = ctx.createGain(); src.connect(g); g.connect(duck);
    if (name !== 'intro') { src.loop = true; offset %= b.duration; }
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(GAIN[name], at + fadeIn);
    if (name === 'intro') { const hold = Math.max(fadeIn, 7.8 - offset); g.gain.setValueAtTime(GAIN.intro, at + hold); g.gain.linearRampToValueAtTime(0, at + hold + 1.4); }
    src.start(at, Math.max(0, Math.min(offset, b.duration - 0.05)));
    return { src, g };
  };
  const fadeOut = (tr, at, fade) => { if (!tr) return; tr.g.gain.cancelAndHoldAtTime(at); tr.g.gain.linearRampToValueAtTime(0, at + fade); tr.src.stop(at + fade + 0.05); };
  const fire = (kind, at) => {
    const vol = SFX[kind];
    if (kind === 'tick') {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 2640; o.connect(g); g.connect(sfxBus);
      g.gain.setValueAtTime(vol, at); g.gain.setValueAtTime(vol, at + 0.07 * 0.35); g.gain.linearRampToValueAtTime(0, at + 0.07 * 0.95);
      o.start(at); o.stop(at + 0.07); return;
    }
    if (!buf[kind]) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[kind]; g.gain.value = vol; s.connect(g); g.connect(sfxBus); s.start(at);
  };

  let at = 0, cur = null, prev = null;
  list.forEach((x, i) => {
    const { step, dur } = x;
    // music
    if (i === 0) { cur = { name: 'intro', ...track('intro', 0, 0, 0.05) }; }
    if (i === 0 || (!step.end && cur?.name === 'intro')) {
      const t = i === 0 ? BED_START : 0;
      if (t < dur) { const old = cur; fadeOut(old?.src ? old : null, at + t, 0.3); cur = { name: 'bed', ...track('bed', at + t, 0, 1.2) }; }
    }
    if (step.end && cur?.name !== 'outro') { const old = cur; fadeOut(old?.src ? old : null, at, 2.5); cur = { name: 'outro', ...track('outro', at, 0, 2.5) }; }
    // SFX
    const chapterEntry = !!prev && prev.ch !== step.ch;
    for (const [t, k] of stepEvents(step, dur, chapterEntry)) if (t <= dur) fire(k, at + t);
    // voice + music dip
    const b = step.vo && vo[step.vo];
    if (b) {
      const v0 = at + VO_START + (step.lead || 0), v1 = v0 + Math.min(b.duration, (step.voDur || b.duration) + 0.1);
      const s = ctx.createBufferSource(); s.buffer = b; s.connect(voBus); s.start(v0, 0, v1 - v0);
      duck.gain.setTargetAtTime(VO_DIP, v0, 0.3); duck.gain.setTargetAtTime(1, v1, 0.3);
    }
    prev = step; at += dur;
  });

  const out = await ctx.startRendering();
  const L = out.getChannelData(0), R = out.getChannelData(1), pcm = new Int16Array(L.length * 2);
  for (let i = 0; i < L.length; i++) {
    pcm[2 * i] = Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767)));
    pcm[2 * i + 1] = Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767)));
  }
  return { rate, channels: 2, pcm };
}
