// Tour engine: a playlist of step records and a clock. State = (mode, list, index, t). Pure data in, pure data out;
// the TV window renders whatever this says, so jumping, rewinding and auto-play all give the same picture.
import { STEPS, stepDur } from './data/steps.js';
import { stepsForRole } from './data/roles.js';
import { SCENARIOS, scenarioStep } from './data/scenarios.js';
import { SETUP } from './data/setup.js';
import { PLACES } from './data/places.js';

export const MODES = ['quytrinh', 'khampha', 'vai', 'tinhhuong', 'thietlap'];

// The neutral "city at rest" used by Khám phá: bus waiting at the school, people at the stops, no flows.
export function exploreStep(place, hour) {
  const pl = PLACES[place] || PLACES.tuyen;
  return {
    id: 'X-' + (place || 'tuyen'), kind: 'explore', ch: 0, title: pl.name, hour: hour ?? 9.5,
    cam: pl.pose, bus: { route: 'am', at: 'school' }, dur: 3600, place: place || null,
    crowd: [{ at: [300, -6.4], n: 3, c: 'hs', spread: 1.4 }, { at: [190, 17.4], n: 2, c: 'ph', spread: 1 }, { at: [-12, -13], n: 2, c: 'tr', spread: 1.5 }],
    text: '', card: null,
  };
}

export function listFor(mode, arg) {
  if (mode === 'vai') return stepsForRole(arg || 'ph');
  if (mode === 'tinhhuong') return [scenarioStep(SCENARIOS.find((k) => k.id === arg) || SCENARIOS[0])];
  if (mode === 'thietlap') return SETUP;
  if (mode === 'khampha') return [exploreStep(arg)];
  return STEPS;
}

export function createTour({ idleSec = 60, film = false } = {}) {
  const st = { mode: 'quytrinh', arg: null, list: STEPS, i: 0, t: 0, playing: !film, speed: 1, idle: true, hourOverride: null, ended: false };
  let lastInput = performance.now(), listeners = [];
  const emit = (why) => listeners.forEach((fn) => fn(why));

  const tour = {
    st,
    get step() { return st.list[st.i]; },
    get dur() { return stepDur(st.list[st.i]); },
    get p() { return Math.min(1, st.t / stepDur(st.list[st.i])); },
    get key() { return `${st.mode}:${st.arg ?? ''}:${st.i}`; },
    onChange(fn) { listeners.push(fn); },
    touch() { lastInput = performance.now(); },
    setMode(mode, arg = null, { play = true } = {}) {
      st.mode = MODES.includes(mode) ? mode : 'quytrinh'; st.arg = arg;
      st.list = listFor(st.mode, arg); st.i = 0; st.t = 0; st.ended = false;
      st.playing = play; // Khám phá runs too (traffic, people), its step lasts an hour
      emit('mode');
    },
    goto(i, t = 0) {
      st.i = Math.max(0, Math.min(st.list.length - 1, i)); st.t = Math.max(0, Math.min(t, stepDur(st.list[st.i]) - 0.01)); st.ended = false;
      emit('goto');
    },
    gotoId(id) { const i = st.list.findIndex((s) => s.id === id); if (i >= 0) tour.goto(i); else { tour.setMode('quytrinh'); tour.goto(Math.max(0, STEPS.findIndex((s) => s.id === id))); } },
    next() { if (st.i < st.list.length - 1) tour.goto(st.i + 1); else if (st.mode === 'quytrinh') tour.goto(0); },
    prev() { if (st.t > 2.5) tour.goto(st.i); else tour.goto(Math.max(0, st.i - 1)); },
    restart() { tour.goto(0); st.playing = true; },
    play() { if (st.ended) tour.goto(0); st.playing = true; emit('play'); },
    pause() { st.playing = false; emit('pause'); },
    toggle() { st.playing ? tour.pause() : tour.play(); },
    setSpeed(v) { st.speed = [0.5, 1, 2].includes(+v) ? +v : 1; },
    // seek over the whole list (film capture)
    seekGlobal(T) {
      let acc = 0;
      for (let i = 0; i < st.list.length; i++) {
        const d = stepDur(st.list[i]);
        if (T < acc + d || i === st.list.length - 1) { st.i = i; st.t = Math.min(d - 1e-3, Math.max(0, T - acc)); return; }
        acc += d;
      }
    },
    total() { return st.list.reduce((a, s) => a + stepDur(s), 0); },
    tick(dt) {
      // idle: nobody touched anything for idleSec -> back to the process loop
      if (st.idle && !film && performance.now() - lastInput > idleSec * 1000 && (st.mode !== 'quytrinh' || !st.playing)) {
        tour.setMode('quytrinh'); lastInput = performance.now(); emit('idle');
      }
      if (!st.playing) return false;
      st.t += dt * st.speed;
      const d = stepDur(st.list[st.i]);
      if (st.t >= d) {
        if (st.i < st.list.length - 1) { st.i++; st.t -= d; emit('advance'); return true; }
        if (st.mode === 'quytrinh' && !film) { st.i = 0; st.t = 0; emit('advance'); return true; }
        st.t = d - 1e-3; st.playing = false; st.ended = true; emit('end');
      }
      return false;
    },
  };
  return tour;
}
