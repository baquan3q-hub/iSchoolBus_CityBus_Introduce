// Physical-logic probes, loaded into the running display page (dev server or test runner):
//   const P = await import('/scripts/probe.js'); await P.ready();
// All probes use ray casts against the static scene (city, campus, our props), never against the moving things
// (the bus itself, its far-LOD copy, traffic, people, info flows). The 'street' group (lamps, trees, benches...) is static.
import * as THREE from 'three';
import { CURVES, busPose, stopU } from '/src/scene/bus.js';

export async function ready(timeout = 40000) {
  const t0 = performance.now();
  while (!(window.__app && window.__seek) && performance.now() - t0 < timeout) await new Promise((r) => setTimeout(r, 200));
  return !!window.__app;
}

const under = (o, r) => { for (; o; o = o.parent) if (o === r) return true; return false; };
let _targets = null;
export function targets() {
  if (_targets) return _targets;
  const a = window.__app, props = a.scene.getObjectByName('props'), flows = a.scene.getObjectByName('flows'), busRoot = a.out.bus.scene;
  _targets = [];
  a.scene.traverse((o) => {
    if (!o.isMesh || under(o, busRoot) || (flows && under(o, flows))) return;
    if (o.parent === a.scene && o.geometry.attributes.position.count === 348) return;            // far-LOD bus
    if (o.isInstancedMesh && o.parent === props && o.geometry.attributes.position.count !== 348) return; // cars, people
    if (o.userData.kind === 'people' || o.userData.kind === 'car') return;
    if (o.name === 'street_paving') return; // 8 cm slabs, under every probe ray and ~10k triangles to test
    _targets.push(o);
  });
  return _targets;
}
const rc = new THREE.Raycaster();
const label = (o) => o.name || o.parent?.name || '?';

// Bus body sweep along a route: rays along the heading from the rear bumper, 7.2 m long, at 3 lateral offsets and 2 heights.
export function sweep(route, u0 = 0, u1 = 1, stepM = 2.5) {
  const T = targets(), C = CURVES[route].c, du = stepM / C.getLength();
  const P = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3(), O = new THREE.Vector3(), hits = [];
  for (let u = u0; u <= u1 + 1e-9; u += du) {
    const uu = Math.min(u, 1); C.getPointAt(uu, P); C.getTangentAt(uu, D); D.y = 0; D.normalize(); S.set(-D.z, 0, D.x);
    for (const lat of [-1.0, 0, 1.0]) for (const h of [0.6, 2.9]) {
      O.copy(P).addScaledVector(D, -3.6).addScaledVector(S, lat); O.y = h;
      rc.set(O, D); rc.far = 7.2;
      const r = rc.intersectObjects(T, false)[0];
      if (r) hits.push([+uu.toFixed(3), +r.point.x.toFixed(1), +r.point.z.toFixed(1), h, label(r.object)]);
    }
  }
  return hits;
}

// People: follow each walker between frames (nearest neighbour) and cast a ray at 0.8 m along the step it took.
export function walkCheck(t0, t1, dt = 0.1) {
  // walls only: street furniture lies outside the walk zones (zoneCheck), and testing every lamp and tree along the
  // avenue for each step costs minutes over the whole film
  const a = window.__app, props = a.scene.getObjectByName('props'), street = a.scene.getObjectByName('street');
  const T = targets().filter((o) => !street || !under(o, street));
  // story characters only: the background walkers keep to the paving runs (checked against CLEAR in test.mjs)
  a.props?.setQuality('mid');
  try { return walkSweep(t0, t1, dt, props, T); } finally { a.props?.setQuality(a.toggles?.quality ?? 'high'); }
}
function walkSweep(t0, t1, dt, props, T) {
  const bodies = []; props.traverse((o) => { if (o.isInstancedMesh && o.userData.kind === 'people') bodies.push(o); });
  const M = new THREE.Matrix4(), P = new THREE.Vector3();
  const read = () => {
    const out = [];
    for (const body of bodies) for (let i = 0; i < body.count; i++) {
      body.getMatrixAt(i, M);
      if (M.elements[0] === 0 && M.elements[10] === 0) continue;
      P.setFromMatrixPosition(M); out.push([P.x, P.z]);
    }
    return out;
  };
  const hits = []; let prev = null, rays = 0;
  const speeds = [];
  for (let t = t0; t <= t1 + 1e-9; t += dt) {
    window.__seek(t); const cur = read();
    if (prev) for (const c of cur) {
      let best = null, bd = 0.6;
      for (const p of prev) { const d = Math.hypot(c[0] - p[0], c[1] - p[1]); if (d < bd) { bd = d; best = p; } }
      if (!best || bd < 0.01) continue;
      speeds.push(bd / dt);
      rc.set(new THREE.Vector3(best[0], 0.8, best[1]), new THREE.Vector3((c[0] - best[0]) / bd, 0, (c[1] - best[1]) / bd)); rc.far = bd; rays++;
      const r = rc.intersectObjects(T, false)[0];
      if (r) hits.push([+t.toFixed(2), +r.point.x.toFixed(1), +r.point.z.toFixed(1), label(r.object)]);
    }
    prev = cur;
  }
  speeds.sort((x, y) => x - y);
  const q = (f) => (speeds.length ? +speeds[Math.min(speeds.length - 1, Math.floor(f * speeds.length))].toFixed(2) : 0);
  return { rays, v50: q(0.5), v95: q(0.95), hits };
}

// Camera occlusion: share of a 3x3 grid of rays from the camera to points around `target` that reach it unblocked.
export function visible(target, half = [1, 1], cam = window.__app.camera) {
  const T = targets(), O = cam.getWorldPosition(new THREE.Vector3()); let ok = 0;
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
    const Q = new THREE.Vector3(target[0] + i * half[0], target[1] + j * half[1], target[2]);
    const D = Q.clone().sub(O), L = D.length(); rc.set(O, D.normalize()); rc.far = L - 0.3;
    if (!rc.intersectObjects(T, false).length) ok++;
  }
  return ok;
}

// Step start times in the film (global seconds).
export function starts() {
  const a = window.__app, out = {}; let last = null;
  for (let t = 0; t < (a.tour.total?.() ?? 300); t += 0.5) {
    window.__seek(t); const id = a.tour.step?.id;
    if (id !== last) { out[id] = t; last = id; }
  }
  return out;
}

// Traffic: 2D oriented boxes of every shown car against the bus and against each other, frame by frame.
// Real body sizes (no safety gap); cars shrinking in at the loop ends (scale < 0.6) are skipped.
export function carCheck(t0, t1, dt = 0.25) {
  const a = window.__app, props = a.scene.getObjectByName('props');
  const kinds = []; props.traverse((o) => { if (o.isInstancedMesh && o.userData.kind === 'car') kinds.push(o); });
  const CHof = new Map(kinds.map((m) => { m.geometry.computeBoundingBox(); const cb = m.geometry.boundingBox; return [m, [(cb.max.x - cb.min.x) / 2, (cb.max.z - cb.min.z) / 2]]; }));
  const CH = CHof.get(kinds.find((m) => m.name === 'car_sedan') || kinds[0]);
  const bb = new THREE.Box3().setFromObject(a.out.bus.scene, true);
  const busRoot = a.out.bus.scene;
  // bus half sizes measured once in its own frame
  const saveR = busRoot.rotation.y; busRoot.rotation.y = 0; busRoot.updateMatrixWorld(true);
  bb.setFromObject(busRoot, true); const BH = [(bb.max.x - bb.min.x) / 2, (bb.max.z - bb.min.z) / 2];
  busRoot.rotation.y = saveR; busRoot.updateMatrixWorld(true);
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), Qn = new THREE.Quaternion(), S = new THREE.Vector3();
  const axes = (yaw) => [[Math.cos(yaw), -Math.sin(yaw)], [Math.sin(yaw), Math.cos(yaw)]];
  const overlap = (A, B) => { // A, B: {c:[x,z], ax:[[ux,uz],[vx,vz]], h:[hu,hv]}
    for (const n of [...A.ax, ...B.ax]) {
      const pr = (O) => Math.abs(n[0] * O.ax[0][0] + n[1] * O.ax[0][1]) * O.h[0] + Math.abs(n[0] * O.ax[1][0] + n[1] * O.ax[1][1]) * O.h[1];
      const d = Math.abs(n[0] * (A.c[0] - B.c[0]) + n[1] * (A.c[1] - B.c[1]));
      if (d > pr(A) + pr(B)) return false;
    }
    return true;
  };
  const out = { frames: 0, bus: [], car: [], minGap: Infinity };
  for (let t = t0; t <= t1 + 1e-9; t += dt) {
    window.__seek(t); out.frames++;
    busRoot.updateMatrixWorld(true);
    const e = busRoot.matrixWorld.elements, byaw = Math.atan2(-e[2], e[0]);
    const B = { c: [busRoot.position.x, busRoot.position.z], ax: axes(byaw), h: BH };
    const list = [];
    let i = 0;
    for (const cars of kinds) for (let k = 0; k < cars.count; k++, i++) {
      cars.getMatrixAt(k, M);
      if (M.elements[0] === 0 && M.elements[10] === 0) continue;
      M.decompose(P, Qn, S); if (S.x < 0.6) continue;
      const m = M.elements, yaw = Math.atan2(-m[2], m[0]);
      list.push({ i, c: [P.x, P.z], ax: axes(yaw), h: CHof.get(cars) });
    }
    for (const C of list) {
      const d = Math.hypot(C.c[0] - B.c[0], C.c[1] - B.c[1]);
      if (d < 14 && overlap(C, B)) out.bus.push([+t.toFixed(2), C.i, +C.c[0].toFixed(1), +C.c[1].toFixed(1)]);
    }
    for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
      const A = list[x], Bc = list[y];
      if (Math.abs(A.c[0] - Bc.c[0]) < 6 && Math.abs(A.c[1] - Bc.c[1]) < 3 && overlap(A, Bc)) out.car.push([+t.toFixed(2), A.i, Bc.i, +A.c[0].toFixed(1), +A.c[1].toFixed(1)]);
    }
  }
  out.BH = BH.map((v) => +v.toFixed(2)); out.CH = CH.map((v) => +v.toFixed(2));
  delete out.minGap;
  return out;
}

// Camera: share of 9 rays from the camera to a 2 m grid round the rig target that are blocked, frame by frame.
export function camCheck(t0, t1, dt = 0.25, need = 7) {
  // Two failures:
  // 1. something in the first 35 % of the way (camera inside or right behind a wall, roof or tree): every frame,
  //    step entries and fly-overs included;
  // 2. a close shot (d < 120 m) that frames its subject with fewer than `need` of 9 rays reaching it. The rays aim at a
  //    2 x 1.4 m patch from 0.5 m above the look-at point, so a subject on the ground does not lose a row to the ground.
  //    Not checked while the camera is in transit (entry blend, or the look-at point moving > 4 m per sample, faster
  //    than any bus it follows): the point then slides across the town and frames nothing yet. Far aerials look at a
  //    ground point among roofs on purpose, so only test 1 applies to them.
  const a = window.__app, T = targets(), bad = [], O = new THREE.Vector3(), Q = new THREE.Vector3();
  const last = new THREE.Vector3(Infinity, 0, 0);
  for (let t = t0; t <= t1 + 1e-9; t += dt) {
    window.__seek(t);
    const P = a.rig.pose, c = P.t; a.camera.getWorldPosition(O);
    Q.set(c.x, c.y + 0.5, c.z).sub(O); const L = Q.length(); rc.set(O, Q.normalize()); rc.far = L * 0.35;
    const hit = rc.intersectObjects(T, false)[0];
    const transit = a.rig.blending || last.distanceTo(c) > 4 * (dt / 0.25); last.copy(c);
    const n = P.d < 120 && !transit ? visible([c.x, c.y + 1.2, c.z], [1, 0.7]) : 9;
    if (hit || n < need) bad.push([+t.toFixed(2), a.tour.step.id, n, hit ? label(hit.object) : '', Math.round(P.d)]);
  }
  return bad;
}

// Static ground and buildings only (city + campus packs), for checks about the town itself.
function staticMeshes() {
  const a = window.__app, M = [];
  const street = a.scene.getObjectByName('street');
  for (const r of [a.out.city.scene, a.out.campus.scene, street].filter(Boolean)) r.traverse((o) => { if (o.isMesh && o.visible) M.push(o); });
  return M;
}
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);

// Door side at each stop: distance from the bus body side (1.08 m off the centre line, level with the middle door) to the
// kerb, found as the first ground height change of more than 4 cm going outward (downward rays every 5 cm, out to 3 m).
export const STOP_LIST = [['am', 'chung'], ['am', 'binh'], ['am', 'school'], ['pm', 'school'], ['pm', 'khoi'], ['pm', 'minh']];
export function kerbGaps(list = STOP_LIST) {
  const M = staticMeshes(), out = [], Q = new THREE.Vector3();
  for (const [route, name] of list) {
    const P = busPose({ route, u: stopU(route, name) });
    const side = new THREE.Vector3(0, 0, 1).applyAxisAngle(UP, P.yaw);
    const door = new THREE.Vector3(0.14, 0, 0).applyAxisAngle(UP, P.yaw).add(P.pos);
    let h0 = null, gap = null;
    for (let d = 0; d <= 3.0001; d += 0.05) {
      Q.copy(door).addScaledVector(side, 1.08 + d); Q.y = 20; rc.set(Q, DOWN); rc.far = 40;
      const hit = rc.intersectObjects(M, false)[0];
      if (!hit) continue;
      if (h0 === null) { h0 = hit.point.y; continue; }
      if (Math.abs(hit.point.y - h0) > 0.04) { gap = d; break; }
    }
    out.push({ stop: `${route}:${name}`, x: +P.pos.x.toFixed(1), z: +P.pos.z.toFixed(1), gap: gap === null ? null : +gap.toFixed(2) });
  }
  return out;
}

// Zones where something happens (yard, stop pavement, gate...): rays across the zone at body height (1 m and 2 m),
// along x and along z every `step` m, 0.5 m in from the edges. Any wall, trunk or fence they meet stands in the zone.
// Tree crowns hanging over the edge high up do not count. zones: [[name, xmin, xmax, zmin, zmax], ...]
export function zoneCheck(zones, step = 2) {
  const M = staticMeshes(), bad = [], O = new THREE.Vector3(), D = new THREE.Vector3();
  let rays = 0;
  const cast = (name, x, z, dx, dz, L, h) => {
    O.set(x, h, z); D.set(dx, 0, dz); rc.set(O, D); rc.far = L; rays++;
    const hit = rc.intersectObjects(M, false)[0];
    if (hit) bad.push([name, +hit.point.x.toFixed(1), +hit.point.z.toFixed(1), h]);
  };
  for (const [name, x0, x1, z0, z1] of zones) for (const h of [1, 2]) {
    for (let z = z0 + 0.5; z <= z1 - 0.5 + 1e-9; z += step) cast(name, x0 + 0.5, z, 1, 0, x1 - x0 - 1, h);
    for (let x = x0 + 0.5; x <= x1 - 0.5 + 1e-9; x += step) cast(name, x, z0 + 0.5, 0, 1, z1 - z0 - 1, h);
  }
  return { rays, bad };
}
