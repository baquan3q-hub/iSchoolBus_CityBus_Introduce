// Camera rig. A pose is {t:[x,y,z], d, az, el}: camera at t + d·(cos el·sin az, sin el, cos el·cos az), az 0 = south of t.
// Step mode: the pose comes from the step (cam -> cam2, or a multi-key path, follow:'bus' = offset from the bus), with a
// slow hold drift, entered from where the camera was: a 2.2 s blend for a short move, a 3 s crane arc over the roofs for
// a long one (> 150 m), or a cut (step.enter = 'cut' with a white flash between unrelated places, 'jump' for a
// plain edit along the same trip). Free mode (Khám phá): mouse / panel orbit, pan and zoom with smoothing,
// clamped to BOUNDS. Offset mode (every other mode on the TV): the same gestures add a viewer offset to the step's own
// pose (turn, tilt, zoom, slide), so the tour keeps running and the camera keeps following its subject; resetView()
// eases the offset back to 0 ("Về góc cảnh"). The film never uses offsets.
import * as THREE from 'three';
import { BOUNDS } from '../data/places.js';

const D2R = Math.PI / 180;
const BLEND = 2.2, CRANE = 3.0, FAR = 150;
const smoother = (k) => k * k * k * (k * (k * 6 - 15) + 10);
const easeIO = (k) => k * k * (3 - 2 * k);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const poseOf = (p) => ({ t: new THREE.Vector3(...p.t), d: p.d, az: p.az, el: p.el });
// copies a into b in place (callers keep references to b), or into a new pose
function copyPose(a, b = { t: new THREE.Vector3() }) {
  b.t.copy(a.t); b.d = a.d; b.az = a.az; b.el = a.el;
  return b;
}
function lerpPose(a, b, k, out) {
  out.t.lerpVectors(a.t, b.t, k);
  out.d = Math.exp(Math.log(a.d) + (Math.log(b.d) - Math.log(a.d)) * k);
  let daz = ((b.az - a.az) % 360 + 540) % 360 - 180;
  out.az = a.az + daz * k;
  out.el = a.el + (b.el - a.el) * k;
  return out;
}

// Multi-key camera path: step.path = [[p, {t, d, az, el, follow}], ...] with p rising from 0 to 1.
// Each channel (target x/y/z, log distance, unwrapped azimuth, elevation) is a monotone cubic Hermite curve over p:
// time-scaled Catmull-Rom tangents, set to 0 at the end keys, at a turning point or a hold (two equal keys), and
// limited so a segment never overshoots its keys. Two keys give the same smoothstep as cam -> cam2.
const _V = [], _P = [];
function pathPose(path, p, busPos, out) {
  const n = path.length;
  let prevAz = 0;
  for (let i = 0; i < n; i++) {
    const [pk, k] = path[i];
    const az = i === 0 ? k.az : prevAz + ((((k.az - prevAz) % 360) + 540) % 360 - 180);
    prevAz = az;
    const f = k.follow === 'bus' && busPos;
    const v = _V[i] || (_V[i] = new Float64Array(6));
    v[0] = k.t[0] + (f ? busPos.x : 0); v[1] = k.t[1] + (f ? busPos.y : 0); v[2] = k.t[2] + (f ? busPos.z : 0);
    v[3] = Math.log(k.d); v[4] = az; v[5] = k.el;
    _P[i] = pk;
  }
  const q = clamp(p, _P[0], _P[n - 1]);
  let i = 0;
  while (i < n - 2 && q > _P[i + 1]) i++;
  const h = Math.max(1e-6, _P[i + 1] - _P[i]), s = clamp((q - _P[i]) / h, 0, 1);
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const tan = (j, c) => {
    if (j <= 0 || j >= n - 1) return 0;
    const dl = (_V[j][c] - _V[j - 1][c]) / Math.max(1e-6, _P[j] - _P[j - 1]);
    const dr = (_V[j + 1][c] - _V[j][c]) / Math.max(1e-6, _P[j + 1] - _P[j]);
    if (dl * dr <= 0) return 0;
    const m = (_V[j + 1][c] - _V[j - 1][c]) / Math.max(1e-6, _P[j + 1] - _P[j - 1]);
    const lim = 3 * Math.min(Math.abs(dl), Math.abs(dr));
    return Math.sign(m) * Math.min(Math.abs(m), lim);
  };
  const r = (c) => h00 * _V[i][c] + h10 * h * tan(i, c) + h01 * _V[i + 1][c] + h11 * h * tan(i + 1, c);
  out.t.set(r(0), r(1), r(2));
  out.d = Math.exp(r(3)); out.az = r(4); out.el = clamp(r(5), 1, 89);
  return out;
}

// Slow "breathing" while a shot holds: a little azimuth sway and dolly, zero at the start of every step so a step
// always begins on its authored pose. tsec: seconds into the step.
export function holdDrift(pose, tsec, step) {
  if (step && step.drift === false) return pose;
  pose.az += Math.sin(tsec * 0.42) * 1.6;
  pose.d *= 1 + Math.sin(tsec * 0.29) * 0.025;
  return pose;
}

// pose of a step at progress p (pure; busPos needed for follow)
export function stepPose(step, p, busPos, out = { t: new THREE.Vector3(), d: 100, az: 0, el: 30 }) {
  if (step.path) return pathPose(step.path, p, busPos, out);
  const a = step.cam, b = step.cam2 || step.cam;
  const k = easeIO(clamp(p, 0, 1));
  out.t.set(a.t[0] + (b.t[0] - a.t[0]) * k, a.t[1] + (b.t[1] - a.t[1]) * k, a.t[2] + (b.t[2] - a.t[2]) * k);
  out.d = Math.exp(Math.log(a.d) + (Math.log(b.d) - Math.log(a.d)) * k);
  const daz = ((b.az - a.az) % 360 + 540) % 360 - 180;
  out.az = a.az + daz * k; out.el = a.el + (b.el - a.el) * k;
  if ((a.follow || b.follow) === 'bus' && busPos) out.t.add(busPos);
  return out;
}

export function createRig(camera, dom) {
  const cur = { t: new THREE.Vector3(300, 0, 0), d: 500, az: 190, el: 40 };
  const user = copyPose(cur);
  let from = copyPose(cur), blendT = BLEND, mode = 'step'; // 'step' | 'free' | 'fly'
  let blendDur = BLEND, bump = 0, arc = 0; // entry shape of the current step
  let flyTo = null, flyT = 0, flyDur = 2.4;
  const want = { t: new THREE.Vector3(), d: 100, az: 0, el: 30 };
  const tmp = { t: new THREE.Vector3(), d: 100, az: 0, el: 30 };
  let onUser = () => {};
  // viewer offset on top of the step pose: az/el in degrees, dl = log of the distance factor, px/pz = slide in units
  // of the distance, screen-relative. offT is the target, off the smoothed value on screen.
  const ZERO = { az: 0, el: 0, dl: 0, px: 0, pz: 0 };
  const off = { ...ZERO }, offT = { ...ZERO };
  let offsetOn = false;
  const view = { t: new THREE.Vector3(), d: 100, az: 0, el: 30 };
  const offActive = (o) => Math.abs(o.az) > 0.05 || Math.abs(o.el) > 0.05 || Math.abs(o.dl) > 0.002 || Math.abs(o.px) > 0.001 || Math.abs(o.pz) > 0.001;
  function clampOff() {
    offT.az = clamp(offT.az, -1080, 1080); // not wrapped: the smoothed value must not swing the long way round
    offT.el = clamp(offT.el, -60, 60);
    offT.dl = clamp(offT.dl, -2.3, 1.6);
    offT.px = clamp(offT.px, -0.8, 0.8); offT.pz = clamp(offT.pz, -0.8, 0.8);
  }
  const useOffset = () => offsetOn && mode === 'step';
  // view = base pose + offset (the base pose stays the reference for the next step's entry blend)
  function withOffset(base, o, outp) {
    copyPose(base, outp);
    if (!offActive(o)) return outp;
    outp.az = base.az + o.az;
    outp.el = clamp(base.el + o.el, Math.min(base.el, BOUNDS.elmin), Math.max(base.el, BOUNDS.elmax));
    outp.d = clamp(base.d * Math.exp(o.dl), Math.min(base.d, BOUNDS.dmin), Math.max(base.d, BOUNDS.dmax * 2));
    const a = outp.az * D2R, s = outp.d;
    outp.t.x += (Math.cos(a) * o.px - Math.sin(a) * o.pz) * s;
    outp.t.z += (-Math.sin(a) * o.px - Math.cos(a) * o.pz) * s;
    return outp;
  }

  function apply(p) {
    const ce = Math.cos(p.el * D2R);
    camera.position.set(p.t.x + p.d * ce * Math.sin(p.az * D2R), p.t.y + p.d * Math.sin(p.el * D2R), p.t.z + p.d * ce * Math.cos(p.az * D2R));
    camera.lookAt(p.t);
    const near = p.d < 12 ? 0.05 : Math.max(0.3, p.d / 400);
    if (Math.abs(camera.near - near) > 1e-3) { camera.near = near; camera.updateProjectionMatrix(); }
  }
  function clampUser() {
    user.t.x = clamp(user.t.x, BOUNDS.xmin, BOUNDS.xmax);
    user.t.z = clamp(user.t.z, BOUNDS.zmin, BOUNDS.zmax);
    user.t.y = clamp(user.t.y, 0, 40);
    user.d = clamp(user.d, BOUNDS.dmin, BOUNDS.dmax);
    user.el = clamp(user.el, BOUNDS.elmin, BOUNDS.elmax);
  }
  function enterFree() {
    if (mode !== 'free') { copyPose(view, user); if (user.el < BOUNDS.elmin) user.el = BOUNDS.elmin; mode = 'free'; onUser(); }
  }

  const rig = {
    get free() { return mode === 'free' || mode === 'fly'; },
    // what is on screen (base pose + viewer offset)
    get pose() { return view; },
    // the step's own pose, without the viewer offset
    get basePose() { return cur; },
    // offset mode on/off (TV outside Khám phá: on; film and Khám phá: off). Turning it off drops the offset at once.
    offsetMode(on) {
      on = !!on;
      if (on === offsetOn) return;
      offsetOn = on;
      if (!on) { Object.assign(off, ZERO); Object.assign(offT, ZERO); }
    },
    // true while the viewer has turned the camera away from the step's pose (the "Về góc cảnh" button shows)
    get offset() { return offsetOn && offActive(offT); },
    get offsetValue() { return { ...off }; },
    // ease the viewer offset back to the step's own pose
    resetView() { Object.assign(offT, ZERO); },
    onUserInput(fn) { onUser = fn; },
    // a new step begins: blend from the current camera (or a given pose) into the step's own path. toPose (the step's
    // pose at p 0) sets the entry: short blend, crane arc for a long move, or a cut.
    enterStep(fromPose, toPose, enter) {
      from = copyPose(fromPose || cur); blendT = 0; mode = 'step';
      const travel = toPose ? from.t.distanceTo(toPose.t) : 0;
      if (enter === 'cut' || enter === 'jump') { blendDur = 0; bump = 0; arc = 0; }
      else if (travel > FAR) { blendDur = CRANE; bump = Math.min(0.6, travel / 900); arc = Math.min(25, travel / 16); }
      else { blendDur = BLEND; bump = travel > 60 ? Math.min(0.6, travel / 900) : 0; arc = 0; }
      // a wide swing round the subject at a low angle sweeps the camera behind the buildings beside the street:
      // lift it over the roofs on the way (S19 -> S20 turns 154 deg)
      if (toPose && blendDur > 0) {
        const swing = Math.abs((((toPose.az - from.az) % 360) + 540) % 360 - 180);
        if (swing > 70) arc = Math.max(arc, Math.min(28, (swing - 60) * 0.3));
      }
    },
    // true while a step entry blend runs (tests: a camera in transit has no subject to frame yet)
    get blending() { return mode === 'step' && blendT < blendDur; },
    home() { from = copyPose(cur); blendT = 0; blendDur = BLEND; bump = 0; arc = 0; mode = 'step'; },
    // free-camera flight to a hotspot pose, then stays free there
    fly(pose) { from = copyPose(cur); flyTo = poseOf(pose); flyT = 0; mode = 'fly'; },
    orbit(daz, del) {
      if (useOffset()) { offT.az += daz; offT.el += del; clampOff(); onUser(); return; }
      enterFree(); user.az += daz; user.el += del; clampUser();
    },
    zoom(f) {
      if (useOffset()) { offT.dl += Math.log(Math.max(1e-3, f)); clampOff(); onUser(); return; }
      enterFree(); user.d *= f; clampUser();
    },
    pan(dx, dz) { // screen-relative: dx right, dz forward, in units of the distance
      if (useOffset()) { offT.px += dx; offT.pz += dz; clampOff(); onUser(); return; }
      enterFree();
      const a = user.az * D2R, s = user.d;
      user.t.x += (Math.cos(a) * dx - Math.sin(a) * dz) * s;
      user.t.z += (-Math.sin(a) * dx - Math.cos(a) * dz) * s;
      clampUser();
    },
    // dt: frame seconds; step, p, busPos: current step pose source; film: blend clock follows the step clock
    update(dt, step, p, busPos, tsec, film) {
      if (mode === 'step') {
        holdDrift(stepPose(step, p, busPos, want), tsec, step);
        blendT = film ? tsec : blendT + dt;
        if (blendT < blendDur) {
          const k = smoother(clamp(blendT / blendDur, 0, 1)), s = Math.sin(Math.PI * k);
          lerpPose(from, want, k, cur);
          cur.d *= 1 + s * bump;
          cur.el = Math.min(80, cur.el + s * arc);
        } else copyPose(want, cur);
      } else if (mode === 'fly') {
        flyT += dt;
        const k = smoother(clamp(flyT / flyDur, 0, 1));
        lerpPose(from, flyTo, k, cur);
        const travel = from.t.distanceTo(flyTo.t);
        if (travel > 60) cur.d *= 1 + Math.sin(Math.PI * k) * Math.min(0.6, travel / 900);
        if (k >= 1) { copyPose(flyTo, user); mode = 'free'; }
      } else {
        const k = 1 - Math.exp(-dt * 6);
        lerpPose(cur, user, k, tmp); copyPose(tmp, cur);
      }
      // viewer offset, smoothed (~0.6 s to settle); snaps to exactly 0 once back
      if (offsetOn) {
        const k = 1 - Math.exp(-dt * 6);
        for (const c in off) off[c] += (offT[c] - off[c]) * k;
        if (!offActive(offT) && !offActive(off)) Object.assign(off, ZERO);
      }
      withOffset(cur, mode === 'step' ? off : ZERO, view);
      apply(view);
      return view;
    },
  };

  // ---------- direct mouse / touch on the TV window ----------
  if (dom) {
    let drag = null;
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, id: e.pointerId };
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      const h = dom.clientHeight || 1080;
      if (drag.pan) rig.pan(-dx / h * 1.2, dy / h * 1.2);
      else rig.orbit(-dx * 0.25, dy * 0.18);
    });
    const up = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
    dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up);
    dom.addEventListener('wheel', (e) => { e.preventDefault(); rig.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  }
  return rig;
}
