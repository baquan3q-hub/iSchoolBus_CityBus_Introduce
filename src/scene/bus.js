// The bus on its route. Pure part: busState(step, p, dur) → {route, u, door, moving}. Scene part: createBus() applies it.
// Model faces local +X; local +Z is its right side (door side). Door and wheel motion come from the GLB animation.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROUTES, STOPS } from '../data/places.js';

const WHEEL_C = 2.64; // wheel circumference (m), radius 0.42
const DOOR_LOCAL = new THREE.Vector3(0.14, 0, 1.35); // ground point outside the middle door

// ---------- routes (shared, pure) ----------
export const CURVES = {};
for (const [k, pts] of Object.entries(ROUTES)) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  c.arcLengthDivisions = 2000;
  const L = c.getLength();
  const samples = c.getSpacedPoints(2000);
  CURVES[k] = { c, L, samples };
}

function nearestU(route, x, z) {
  const S = CURVES[route].samples;
  let best = 0, bd = Infinity;
  for (let i = 0; i < S.length; i++) {
    const d = (S[i].x - x) ** 2 + (S[i].z - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best / (S.length - 1);
}
const uCache = new Map();
export function stopU(route, s) {
  const key = route + ':' + (Array.isArray(s) ? s.join(',') : s);
  if (uCache.has(key)) return uCache.get(key);
  let v = Array.isArray(s) ? s : STOPS[route][s];
  if (v === undefined) v = 0;
  const u = typeof v === 'number' ? v : nearestU(route, v[0], v[1]);
  uCache.set(key, u);
  return u;
}

const EASE = {
  lin: (k) => k,
  in: (k) => k * k,
  out: (k) => 1 - (1 - k) * (1 - k),
  io: (k) => k * k * (3 - 2 * k),
  inl: (k) => (k < 0.5 ? (4 / 3) * k * k : (4 / 3) * (k - 0.25)), // pull away, then cruise (S01 -> S02 keeps the speed)
};
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Bus state for a step at progress p (0..1), step length dur (s).
export function busState(step, p, dur) {
  const b = step.bus || { route: 'am', at: 'depot' };
  let u, moving = false;
  if (typeof b.at === 'string') u = stopU(b.route, b.at);
  else {
    const [a0, a1] = b.at || [0, 1];
    const k = clamp01((p - a0) / Math.max(1e-6, a1 - a0));
    const u0 = stopU(b.route, b.from), u1 = stopU(b.route, b.to);
    u = u0 + (u1 - u0) * (EASE[b.move] || EASE.io)(k);
    moving = k > 0 && k < 1;
  }
  // door: ramps over 1.2 s inside each window
  let door = 0;
  const t = p * dur;
  for (const [d0, d1] of b.door || []) {
    door = Math.max(door, clamp01(Math.min((t - d0 * dur) / 1.2, (d1 * dur - t) / 1.2)));
  }
  return { route: b.route, u, door, moving, inside: !!b.inside };
}

// Pure position helpers (camera follow, flows from 'bus', walkers at the door).
const _p = new THREE.Vector3(), _t = new THREE.Vector3();
export function busPose(st, out = { pos: new THREE.Vector3(), yaw: 0 }) {
  const C = CURVES[st.route].c;
  C.getPointAt(st.u, _p); C.getTangentAt(st.u, _t);
  out.pos.copy(_p);
  out.yaw = Math.atan2(-_t.z, _t.x);
  return out;
}
export function doorPoint(st, out = new THREE.Vector3()) {
  const P = busPose(st);
  return out.copy(DOOR_LOCAL).applyAxisAngle(THREE.Object3D.DEFAULT_UP, P.yaw).add(P.pos);
}

// Low-detail bus (far LOD, parked buses): boxes + wheels in one vertex-coloured geometry.
export function simpleBusGeometry() {
  const parts = [];
  const add = (g, color) => {
    const c = new THREE.Color(color), n = g.attributes.position.count, rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  add(new THREE.BoxGeometry(7.07, 1.11, 2.155).translate(0, 0.84, 0), 0x7ad327);
  add(new THREE.BoxGeometry(7.03, 1.21, 2.157).translate(0, 2.0, 0), 0x162839);
  add(new THREE.BoxGeometry(6.96, 0.3, 2.12).translate(0, 2.753, 0), 0x83d82a);
  for (const x of [-2.22, 2.08]) add(new THREE.CylinderGeometry(0.42, 0.42, 2.16, 10).rotateX(Math.PI / 2).translate(x, 0.42, 0), 0x171920);
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

// ---------- scene part ----------
export function createBus(scene, gltf, cabin) {
  const root = gltf.scene;
  scene.add(root);

  const anim = gltf.animations[0];
  function moving(prefix) {
    if (!anim) return null;
    const clip = new THREE.AnimationClip(prefix, -1, anim.tracks.filter((t) => t.name.includes(prefix)));
    const mix = new THREE.AnimationMixer(root);
    const a = mix.clipAction(clip);
    a.clampWhenFinished = true; a.setLoop(THREE.LoopOnce, 1); a.play();
    return mix;
  }
  const doorMix = moving('Door_'), wheelMix = moving('Wheel_');

  const mini = new THREE.Mesh(simpleBusGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  mini.castShadow = true; mini.visible = false;
  scene.add(mini);

  // interior light (always in the scene so shaders don't recompile; intensity toggles)
  const lamp = new THREE.PointLight(0xfff1dc, 0, 9, 1.6);
  lamp.position.set(0, 2.2, 0);
  root.add(lamp);

  // hazard blinkers
  const hz = new THREE.Group();
  const hzMat = new THREE.MeshBasicMaterial({ color: 0xffa21a });
  for (const [x, z] of [[3.5, 1.0], [3.5, -1.0], [-3.5, 1.0], [-3.5, -1.0]]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), hzMat);
    m.position.set(x, 1.0, z); hz.add(m);
  }
  hz.visible = false; root.add(hz);

  const pose = { pos: new THREE.Vector3(), yaw: 0 };
  let lastDoor = -1, lastWheel = -1;

  function apply(st, camera, time = 0, hazard = false) {
    busPose(st, pose);
    root.position.copy(pose.pos);
    root.rotation.set(0, pose.yaw, 0);
    mini.position.copy(pose.pos);
    mini.rotation.set(0, pose.yaw, 0);
    if (doorMix && Math.abs(st.door - lastDoor) > 1e-4) { doorMix.setTime(st.door * 35 / 24); lastDoor = st.door; }
    const angle = ((st.u * CURVES[st.route].L) / WHEEL_C) % 1;
    if (wheelMix && Math.abs(angle - lastWheel) > 1e-4) { wheelMix.setTime((94 + angle * 59.99) / 24); lastWheel = angle; }
    const dist = camera.position.distanceTo(pose.pos);
    root.visible = dist < 115 || st.inside;
    mini.visible = !root.visible;
    const showCabin = dist < 52 || st.inside;
    for (const m of cabin) m.visible = showCabin;
    lamp.intensity = st.inside ? 6 : 0;
    hz.visible = hazard && Math.sin(time * 7) > 0;
    return pose;
  }

  return { root, mini, apply, pose };
}
