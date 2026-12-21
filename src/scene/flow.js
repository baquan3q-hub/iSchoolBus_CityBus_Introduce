// Information flows (dots flying between parties), arrival pings and role chips, route trails, stop pins, the ETA
// tag over the bus, the data hub and place labels. All driven by (step, progress), so a seek gives the same frame.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { PLACES, POINTS, STOPS } from '../data/places.js';
import { ROLE } from '../data/roles.js';
import { CURVES, stopU } from './bus.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const POINT_NAMES = { nhaBinh: 'Nhà Bình', nhaKhoi: 'Nhà Khôi', nhaHa: 'Nhà Hà', nhaXe: 'Nhà xe', coQuan: 'Cơ quan quản lý', phuHuynh: 'Phụ huynh' };
const PIN_NAMES = { an: 'Điểm đón · An', chung: 'Điểm đón chung', binh: 'Điểm đón · Bình', school: 'Trường', khoi: 'Điểm trả · Khôi', minh: 'Điểm đón chung', depot: 'Bãi xe' };

function css(cls, html) {
  // outer div is positioned by CSS2DRenderer; the inner one carries the look and is scaled with the stage (--ls)
  const outer = document.createElement('div'), el = document.createElement('div');
  el.className = cls; el.innerHTML = html; outer.append(el);
  const o = new CSS2DObject(outer);
  o.center.set(0.5, 1); o.el = el;
  return o;
}
function ringTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createFlows(scene, labelsRoot) {
  const root = new THREE.Group(); root.name = 'flows';
  scene.add(root);

  // ---------- dots ----------
  const MAXD = 700;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), MAXD);
  dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage); dots.frustumCulled = false; dots.count = 0;
  const col = new THREE.Color();
  for (let i = 0; i < MAXD; i++) dots.setColorAt(i, col.set(0xffffff));
  root.add(dots);

  // ---------- pings ----------
  const ringTex = ringTexture();
  const pings = Array.from({ length: 10 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
    s.visible = false; s.renderOrder = 10; root.add(s); return s;
  });

  // ---------- hub ----------
  const hub = new THREE.Group();
  const hubCore = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 2), new THREE.MeshStandardMaterial({ color: 0x16a085, emissive: 0x16a085, emissiveIntensity: 1.4, roughness: 0.3 }));
  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(3, 0.18, 8, 48), new THREE.MeshBasicMaterial({ color: 0x7ff0d6, toneMapped: false }));
  const hubRing2 = hubRing.clone(); hubRing2.rotation.x = Math.PI / 2;
  hub.add(hubCore, hubRing, hubRing2); hub.visible = false; root.add(hub);
  const hubLabel = css('tag hub', 'iSchoolBus'); hubLabel.visible = false; scene.add(hubLabel);

  // ---------- trails ----------
  const trails = {};
  function trailMesh(route, dashed) {
    const key = route + (dashed ? ':d' : '');
    if (trails[key]) return trails[key];
    const C = CURVES[route], N = Math.ceil(C.L / 1.5), W = 1.25;
    const pos = [], P = new THREE.Vector3(), T = new THREE.Vector3(), Q = new THREE.Vector3(), T2 = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const u0 = i / N, u1 = (i + 1) / N;
      C.c.getPointAt(u0, P); C.c.getTangentAt(u0, T); C.c.getPointAt(u1, Q); C.c.getTangentAt(u1, T2);
      const on = !dashed || Math.floor((i * C.L / N) / 5) % 2 === 0;
      const w = on ? W : 0;
      const a = [P.x - T.z * w, 0.32, P.z + T.x * w], b = [P.x + T.z * w, 0.32, P.z - T.x * w];
      const c = [Q.x - T2.z * w, 0.32, Q.z + T2.x * w], d = [Q.x + T2.z * w, 0.32, Q.z - T2.x * w];
      pos.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: dashed ? 0xffa901 : 0x1a73e8, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.renderOrder = 2; m.visible = false; m.userData.N = N; m.frustumCulled = false;
    root.add(m); trails[key] = m;
    return m;
  }
  function showTrail(tr, p, busU) {
    if (!tr) return null;
    const m = trailMesh(tr.route, tr.dashed);
    let k = 1;
    if (tr.upto === 'bus') k = busU ?? 0;
    else if (tr.t) k = clamp01((p - tr.t[0]) / (tr.t[1] - tr.t[0]));
    m.geometry.setDrawRange(0, Math.floor(m.userData.N * k) * 6);
    m.visible = k > 0;
    return m;
  }

  // ---------- pins ----------
  const pinGeo = new THREE.CylinderGeometry(0.1, 0.1, 5, 6).translate(0, 2.5, 0);
  const pinHead = new THREE.SphereGeometry(0.62, 14, 10).translate(0, 5.4, 0);
  const pinMat = new THREE.MeshBasicMaterial({ color: 0x1a73e8, toneMapped: false });
  const pins = Array.from({ length: 6 }, () => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(pinGeo, pinMat), new THREE.Mesh(pinHead, pinMat));
    const label = css('tag pin', ''); label.position.set(0, 7.2, 0); g.add(label);
    g.visible = false; root.add(g);
    return { g, label };
  });
  function pinPos(id, out) {
    const route = STOPS.am[id] !== undefined ? 'am' : 'pm';
    const u = stopU(route, id);
    CURVES[route].c.getPointAt(u, out);
    out.z += route === 'am' ? -6.8 : 6.8;
    if (id === 'school') out.set(-3, 0, -6.5);
    if (id === 'depot') out.set(602, 0, -40);
    return out;
  }

  // ---------- ETA ----------
  const eta = css('tag eta', ''); eta.visible = false; scene.add(eta);

  // ---------- place labels ----------
  const placeLabels = {};
  for (const [k, pl] of Object.entries(PLACES)) {
    const o = css('place', `<b>${pl.name}</b>`);
    o.position.set(...pl.p); o.visible = false; o.userData.key = k;
    o.el.dataset.place = k;
    scene.add(o); placeLabels[k] = o;
  }

  // ---------- chips (rebuilt per step) ----------
  let chips = [], chipKey = null;
  function buildChips(step, key) {
    for (const c of chips) c?.removeFromParent(); // chip:'none' flows keep a null slot
    chips = [];
    chipKey = key;
    for (const f of step.flows || []) {
      if (f.chip === 'none') { chips.push(null); continue; }
      const r = ROLE[f.role] || { color: '#9aa3b5', name: '' };
      const o = css('chip', `<i style="background:${r.color}"></i>${f.label || r.name}`);
      o.visible = false; scene.add(o); chips.push(o);
    }
  }

  // ---------- endpoint resolve ----------
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3(), tmpP = new THREE.Vector3();
  function resolve(ep, ctx, out) {
    if (Array.isArray(ep)) return out.set(ep[0], ep[1], ep[2]);
    if (ep === 'bus') return out.copy(ctx.busPos).setY(3.6);
    if (ep === 'hub') return out.copy(ctx.hubPos);
    if (PLACES[ep]) return out.set(...PLACES[ep].p);
    if (POINTS[ep]) return out.set(...POINTS[ep]);
    return out.set(0, 0, 0);
  }
  const bez = (a, c, b, k, out) => out.set(
    (1 - k) * (1 - k) * a.x + 2 * (1 - k) * k * c.x + k * k * b.x,
    (1 - k) * (1 - k) * a.y + 2 * (1 - k) * k * c.y + k * k * b.y,
    (1 - k) * (1 - k) * a.z + 2 * (1 - k) * k * c.z + k * k * b.z);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  const hubPos = new THREE.Vector3();
  let nd = 0;
  function dot(pos, color, size, cam) {
    if (nd >= MAXD) return;
    const s = Math.max(0.32, pos.distanceTo(cam.position) * 0.0052) * size;
    M.compose(pos, Q, S.set(s, s, s)); dots.setMatrixAt(nd, M); dots.setColorAt(nd, col.set(color)); nd++;
  }

  return {
    placeLabels,
    // step: current record, key: unique id of (list, index), p: progress, tsec: seconds into step
    update({ step, key, p, tsec, dur, cam, busPos, busU, show, mode, film }) {
      if (key !== chipKey) buildChips(step, key);
      nd = 0;
      // hub
      if (step.hub) {
        if (step.hub === 'dieuhanh') hubPos.set(...PLACES.dieuhanh.p).setY(22);
        else hubPos.set(...step.hub);
      }
      hub.visible = !!step.hub && show.flows;
      if (hub.visible) {
        hub.position.copy(hubPos);
        const s = Math.max(1, hubPos.distanceTo(cam.position) / 70);
        hub.scale.setScalar(s * (1 + 0.06 * Math.sin(tsec * 3)));
        hubRing.rotation.z = tsec * 0.8; hubRing2.rotation.y = tsec * 0.6;
      }
      hubLabel.visible = hub.visible && step.hub !== 'dieuhanh';
      if (hubLabel.visible) hubLabel.position.copy(hubPos).add(tmpP.set(0, 5 * Math.max(1, hubPos.distanceTo(cam.position) / 70), 0));

      // flows
      let pi = 0;
      const ctx = { busPos, hubPos };
      (step.flows || []).forEach((f, i) => {
        const chip = chips[i];
        const a = resolve(f.from, ctx, tmpA), b = resolve(f.to, ctx, tmpB);
        const dist = a.distanceTo(b);
        const c = tmpC.copy(a).add(b).multiplyScalar(0.5); c.y += Math.max(4, dist * 0.35);
        const ts = f.t * dur, travel = Math.min(2.0, Math.max(0.9, dist / 140)), ta = ts + travel;
        const color = (ROLE[f.role] || {}).color || '#9aa3b5';
        if (show.flows && tsec >= ts) {
          const k = (tsec - ts) / travel;
          if (k < 1) {
            for (let j = 0; j < 14; j++) {
              const kk = k - j * 0.035;
              if (kk < 0) break;
              dot(bez(a, c, b, kk, tmpP), color, (j === 0 ? 1.5 : 1 - j / 16), cam);
            }
          } else {
            // link stays as a faint dotted arc, with one packet looping along it
            const steps = Math.max(10, Math.min(28, Math.round(dist / 6)));
            for (let j = 1; j < steps; j++) dot(bez(a, c, b, j / steps, tmpP), color, 0.38, cam);
            const loop = ((tsec - ta) / 2.6) % 1;
            dot(bez(a, c, b, loop, tmpP), color, 0.95, cam);
            const age = tsec - ta;
            if (age < 1.0 && pi < pings.length) {
              const s = pings[pi++];
              s.visible = true; s.position.copy(b);
              s.material.color.set(color); s.material.opacity = 1 - age;
              s.scale.setScalar((0.5 + age * 2.5) * Math.max(1.2, b.distanceTo(cam.position) * 0.03));
            }
          }
        }
        if (chip) {
          const atFrom = f.chip === 'from';
          const on = show.flows && (atFrom ? tsec >= ts - 0.2 : tsec >= ta - 0.1);
          chip.visible = on;
          if (on) {
            chip.position.copy(atFrom ? a : b);
            chip.position.y += Math.max(2.2, chip.position.distanceTo(cam.position) * 0.03);
            chip.el.classList.toggle('on', film || tsec >= (atFrom ? ts : ta) + 0.05);
          }
        }
      });
      for (; pi < pings.length; pi++) pings[pi].visible = false;
      dots.count = nd;
      dots.instanceMatrix.needsUpdate = true;
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true;

      // trails
      for (const m of Object.values(trails)) m.visible = false;
      if (show.trail) { showTrail(step.trail, p, busU); showTrail(step.trail2, p); }

      // pins
      const ids = show.flows ? step.pins || [] : [];
      pins.forEach((pin, i) => {
        const id = ids[i];
        pin.g.visible = !!id;
        if (!id) return;
        pinPos(id, pin.g.position);
        const s = Math.min(7, Math.max(1, pin.g.position.distanceTo(cam.position) / 80));
        pin.g.scale.setScalar(s);
        pin.label.el.textContent = PIN_NAMES[id] || '';
        pin.label.visible = show.labels;
      });

      // ETA
      const e = (step.eta || []).filter((x) => p >= x.at).pop();
      eta.visible = !!e && show.flows;
      if (e) {
        eta.position.copy(busPos); eta.position.y += Math.max(4.6, busPos.distanceTo(cam.position) * 0.035);
        if (eta.el.textContent !== e.text) eta.el.textContent = e.text;
        eta.el.classList.toggle('warn', !!e.warn);
      }

      // place labels
      const used = new Set();
      for (const f of step.flows || []) { used.add(f.from); used.add(f.to); }
      for (const [k, o] of Object.entries(placeLabels)) {
        o.visible = mode === 'khampha' ? true : show.labels && used.has(k) && k !== 'tuyen';
        if (mode === 'khampha') o.el.classList.add('hot'); else o.el.classList.remove('hot');
      }
    },
    hideAll() {
      for (const c of chips) if (c) c.visible = false;
      for (const o of Object.values(placeLabels)) o.visible = false;
      eta.visible = hubLabel.visible = false;
    },
  };
}
