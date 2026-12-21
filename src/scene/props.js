// Procedural props on the v8 city: bus shelters, the two tube-house rows, the ops centre with its LED wall, the depot,
// people (instanced, role colours) and street traffic (instanced cars). Everything here is a pure function of the
// step and its progress, so seeks and film capture give the same picture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHELTERS } from '../data/places.js';
import { ROLE } from '../data/roles.js';
import { simpleBusGeometry, doorPoint, busState, busPose } from './bus.js';
import { kitMaterial, glowU, layoutStreet, ambientWalkers, staticInstances } from './street.js';
import SCAN from '../data/street-scan.json';

const tint = (g, color) => {
  g = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color), n = g.attributes.position.count, rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
};
const box = (w, h, d, x, y, z, color) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const rnd = (i, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const smooth = (k) => k * k * (3 - 2 * k);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// ---------- shelters ----------
function shelters() {
  const metal = [], glass = [], sign = [];
  for (const s of SHELTERS) {
    const north = s.side === 'N';
    // south side: the building line is ~20 m out (17.6 m east of the shared stop), so the shelter stands nearer the kerb
    // and its sign pole goes on the west end
    const z = north ? -8.5 : 19.0, back = north ? -0.75 : 0.75, x = s.x + (s.dx || 0), px = x + (north ? 2.6 : -2.6);
    metal.push(box(4.2, 0.14, 1.7, x, 2.6, z, 0xdfe5ec));
    for (const dx of [-1.95, 1.95]) metal.push(box(0.09, 2.6, 0.09, x + dx, 1.3, z + back, 0x8c96a3));
    for (const dx of [-1.95, 1.95]) metal.push(box(0.09, 2.6, 0.09, x + dx, 1.3, z - back * 0.6, 0x8c96a3));
    metal.push(box(2.6, 0.08, 0.42, x, 0.46, z + back * 0.6, 0x6c7684));
    metal.push(box(0.1, 0.42, 0.1, x - 1.1, 0.23, z + back * 0.6, 0x6c7684), box(0.1, 0.42, 0.1, x + 1.1, 0.23, z + back * 0.6, 0x6c7684));
    glass.push(box(3.9, 2.2, 0.04, x, 1.35, z + back, 0xffffff));
    metal.push(box(0.1, 3.4, 0.1, px, 1.7, z + back * 0.2, 0x8c96a3));
    sign.push(box(0.7, 0.9, 0.08, px, 3.1, z + back * 0.2, 0x1a73e8));
  }
  const g = new THREE.Group();
  const m1 = new THREE.Mesh(mergeGeometries(metal), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }));
  const m2 = new THREE.Mesh(mergeGeometries(glass), new THREE.MeshStandardMaterial({ color: 0xbfd8ea, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false }));
  const m3 = new THREE.Mesh(mergeGeometries(sign), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0x0b3a8a, emissiveIntensity: 0.6 }));
  m1.castShadow = m3.castShadow = true; m1.receiveShadow = true;
  g.add(m1, m2, m3);
  return g;
}

// ---------- tube houses (front at z = -10, facing the avenue) ----------
const FACADES = [0xf3e6cf, 0xe8d3c0, 0xdfe7ee, 0xf1dccd, 0xe9e2d0, 0xd9e4dc];
// kit facade bits per house: an awning or a plain shop sign over the shutter, AC units by the windows, pots on balconies
const AWNINGS = [0x2f7d6d, 0xb5473a, 0x3d6fa8, 0xd9a441, 0x6d5a8f];
function houses(cx, seed) {
  const body = [], win = [], litWin = [], bits = { awning: [], shop_sign: [], ac_unit: [], plant_pot: [] };
  for (let k = -1; k <= 1; k++) {
    const x = cx + k * 6.1, H = 11 + Math.round(rnd(k + 2, seed) * 3), col = FACADES[(k + 1 + seed) % FACADES.length];
    const tone = AWNINGS[(k + 1 + seed * 2) % AWNINGS.length];
    if ((k + seed) & 1) bits.shop_sign.push([x, 2.55, -9.82, 0, 1, tone]);
    else bits.awning.push([x, 3.25, -9.83, 0, 1, tone]);
    body.push(box(5.9, H, 14, x, H / 2, -17, col));
    body.push(box(6.1, 0.35, 14.2, x, H + 0.17, -17, 0x8f5b45));               // roof slab
    body.push(box(4.2, 2.6, 4.0, x - 0.4, H + 1.3, -20, col));                  // roof room
    body.push(box(5.9, 3.1, 0.25, x, 1.55, -9.95, 0x3d4652));                   // shutter / shop front
    for (let f = 1; f * 3.3 + 1 < H; f++) {
      const y = f * 3.3 + 1.6;
      body.push(box(5.6, 0.16, 1.1, x, y - 1.55, -9.5, 0xb9c2cb));               // balcony slab
      body.push(box(5.6, 0.9, 0.05, x, y - 1.05, -8.98, 0x56606b));              // railing
      (k === 0 ? litWin : win).push(box(3.6, 2.0, 0.06, x, y, -9.98, 0xffffff));  // window
      if (rnd(k * 7 + f, seed + 1) > 0.3) bits.ac_unit.push([x + (rnd(f, k + seed) > 0.5 ? 2.35 : -2.35), y - 0.55, -10, 0, 1]);
      if (rnd(k * 5 + f, seed + 2) > 0.35) bits.plant_pot.push([x - 1.9 + rnd(f, k + 9) * 0.6, y - 1.47, -9.3, rnd(f, k) * 6.28, 1]);
      if (rnd(k * 3 + f, seed + 4) > 0.55) bits.plant_pot.push([x + 1.2 + rnd(f, k + 4) * 0.6, y - 1.47, -9.3, rnd(f, k + 1) * 6.28, 0.9]);
    }
  }
  return { body, win, litWin, bits };
}

// ---------- ops centre ----------
function opsCentre(screenTex) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(40, 14, 30).translate(-109, 7, -33),
    new THREE.MeshStandardMaterial({ color: 0x31485f, roughness: 0.12, metalness: 0.55, envMapIntensity: 1.25 }));
  const frame = [];
  for (let x = -128; x <= -90; x += 4) frame.push(box(0.25, 14, 0.25, x, 7, -17.9, 0xcfd6dd));
  for (const y of [0.15, 4.8, 9.4, 14]) frame.push(box(40.2, 0.3, 0.3, -109, y, -17.9, 0xcfd6dd));
  frame.push(box(42, 0.6, 32, -109, 14.3, -33, 0xe6eaee));
  frame.push(box(18, 10.3, 0.4, -109, 7.05, -17.8, 0x15191f));               // screen bezel
  frame.push(box(8, 0.2, 3, -109, 2.2, -16.1, 0xe6eaee));                    // entrance canopy, below the screen's bottom edge (y 2.5)
  const fm = new THREE.Mesh(mergeGeometries(frame), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2 }));
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(16, 9.1), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screen.position.set(-109, 7.05, -17.55);
  shell.castShadow = fm.castShadow = true; shell.receiveShadow = true;
  g.add(shell, fm, screen);
  return { group: g, screen };
}

// ---------- depot ----------
function depot() {
  const g = new THREE.Group(), parts = [];
  parts.push(box(70, 0.12, 60, 602, 0.06, -48, 0x8d939b));
  parts.push(box(24, 0.1, 14, 602, 0.07, -11, 0x8d939b));                     // apron from the avenue to the fence gap
  for (let x = 568; x <= 636; x += 4) for (const z of [-78, -18]) if (!(z === -18 && x > 590 && x < 614)) parts.push(box(0.08, 1.8, 0.08, x, 0.9, z, 0x5b636d));
  for (const z of [-78, -18]) { parts.push(box(23, 0.06, 0.06, 579, 1.7, z, 0x5b636d), box(23, 0.06, 0.06, 625, 1.7, z, 0x5b636d)); }
  parts.push(box(0.06, 0.06, 60, 567, 1.7, -48, 0x5b636d), box(0.06, 0.06, 60, 637, 1.7, -48, 0x5b636d));
  parts.push(box(26, 0.3, 34, 582, 5.2, -58, 0xe2e6ea));                     // canopy roof
  for (const x of [570, 594]) for (const z of [-74, -42]) parts.push(box(0.4, 5.2, 0.4, x, 2.6, z, 0x9aa3ad));
  parts.push(box(12, 4, 8, 626, 2, -72, 0xeef0f2), box(12.4, 0.3, 8.4, 626, 4.1, -72, 0x7d8894));  // office
  for (let i = 0; i < 6; i++) parts.push(box(0.15, 0.02, 12, 575 + i * 3.6 - 0.6, 0.13, -58, 0xf4f4f4)); // bay lines
  const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  m.receiveShadow = true; m.castShadow = true;
  g.add(m);
  // parked buses (low-detail), facing north
  const geo = simpleBusGeometry();
  const parked = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), 4);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  [[577, -60], [584, -60], [591, -60], [624, -48]].forEach(([x, z], i) => { M.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, 1, 1)); parked.setMatrixAt(i, M); });
  parked.castShadow = true;
  g.add(parked);
  return g;
}

// ---------- people ----------
// Kit figures: 3 adult and 2 pupil (backpack) variants, one instanced mesh each, picked by a stable id. The shirt takes
// the role colour; legs and arms swing in the shader from a per-instance (phase, amplitude).
const MAXP = 160;
const ADULTS = ['person_adult_a', 'person_adult_b', 'person_adult_c'], KIDS = ['person_kid_a', 'person_kid_b'];
function people(kit) {
  const meshes = {}, n = {};
  for (const name of [...ADULTS, ...KIDS]) {
    const g = kit.geo[name], inf = kit.info[name];
    const gait = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 2), 2);
    gait.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iGait', gait);
    const m = new THREE.InstancedMesh(g, kitMaterial({ gait: { hip: inf.hip, shoulder: inf.shoulder }, roughness: 0.66 }), MAXP);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = true; m.frustumCulled = false;
    m.name = name; m.userData.kind = 'people';
    m.setColorAt(0, new THREE.Color(0xffffff));
    m.count = 0;
    meshes[name] = m; n[name] = 0;
  }
  const c = new THREE.Color();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return {
    meshes: Object.values(meshes),
    begin() { for (const k in n) n[k] = 0; },
    // id: a stable number per figure (variant choice); phase / amp: limb swing (amp 0 = standing)
    add(x, y, z, role, yaw = 0, scale = 1, id = 0, phase = 0, amp = 0, color = null) {
      const list = role === 'hs' ? KIDS : ADULTS, name = list[Math.floor(rnd(id, 5) * list.length) % list.length];
      const m = meshes[name], i = n[name];
      if (i >= MAXP) return;
      M.compose(P.set(x, y, z), Q.setFromAxisAngle(up, yaw), S.set(scale, scale, scale));
      m.setMatrixAt(i, M);
      m.setColorAt(i, c.set(color ?? ROLE[role]?.color ?? '#9aa3b5'));
      m.geometry.attributes.iGait.setXY(i, phase, amp);
      n[name] = i + 1;
    },
    end() {
      for (const k in meshes) {
        const m = meshes[k];
        m.count = n[k];
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.geometry.attributes.iGait.needsUpdate = true;
      }
    },
  };
}

// ---------- traffic ----------
const NCARS = 44, PER_LANE = 11;
const CAR_COLORS = [0xf4f5f7, 0x1e2a38, 0xb8bec6, 0x9d2b2b, 0x2d5aa0, 0xf4f5f7, 0x3c3f44, 0xe0c56e, 0x5f7f5a, 0xd7dade];
// lanes: [z, dir (+1 east / -1 west), kerb lane?, speed m/s]. The bus shares the kerb lanes (z 0 west, z 11 east).
// One speed per lane, so cars in a lane never run through each other. A kerb-lane car moves out to the inner lane
// while it passes the bus.
const LANES = [[0, -1, true, 9], [3.6, -1, false, 11.5], [8.4, 1, false, 11.5], [11, 1, true, 9]];
const INNER = [1, 1, 2, 2];
const X0 = -330, SPAN = 990, FADE = 30;
const CAR_HL = 2.6, CAR_HW = 1.05, BUS_HL = 3.9, BUS_HW = 1.35; // half sizes, a small gap included
const sstep = (a, b, v) => smooth(clamp01((v - a) / (b - a)));
const SHIFT = [0, 9, -9, 18, -18, 27, -27, 36, -36, 45, -45];  // tried in order when a car would touch the bus
const PLAN_DT = 0.2, PLAN_MAX = 120;                            // planning samples (s), longest step planned

// x of a car on the loop at clock T (before the end fade)
const carX = (car, T) => {
  const [, dir, , v] = LANES[car.lane];
  const s = (((car.base + car.shift + v * T) % SPAN) + SPAN) % SPAN;
  return dir > 0 ? X0 + s : X0 + SPAN - s;
};
// z of a car: kerb-lane cars ease out to the inner lane within ~20 m of the bus when the bus is near that kerb lane
const carZ = (car, x, bx, bz) => {
  const [z, , kerb] = LANES[car.lane];
  if (!kerb || Math.abs(bz - z) > 4.5) return z;
  return z + (LANES[INNER[car.lane]][0] - z) * (1 - sstep(13, 24, Math.abs(x - bx)));
};
// does a car (heading along x) at (x, z) touch the bus at (bx, bz, yaw)?
const hitsBus = (x, z, bx, bz, yaw) => {
  const dx = x - bx, dz = z - bz;
  if (Math.abs(dx) > 9 || Math.abs(dz) > 9) return false;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;            // car centre in the bus frame (bus +X forward)
  const ac = Math.abs(c), as = Math.abs(s);
  return Math.abs(lx) < BUS_HL + ac * CAR_HL + as * CAR_HW && Math.abs(lz) < BUS_HW + as * CAR_HL + ac * CAR_HW;
};

// Kit vehicles (front = local +x): head and tail lamps are tagged in the vertex codes and lit by glowU, no extra draw.
// Each car keeps its slot; the variant only picks which instanced mesh draws it.
const CAR_KINDS = ['car_sedan', 'car_suv', 'car_taxi', 'car_van', 'car_moto'];
const CAR_KIND_OF = [0, 1, 0, 3, 4, 0, 1, 2, 0, 4, 1];
function traffic(kit) {
  const meshes = CAR_KINDS.map((name) => {
    const m = new THREE.InstancedMesh(kit.geo[name], kitMaterial({ roughness: 0.38, metalness: 0.22 }), NCARS);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = true; m.frustumCulled = false;
    m.name = name; m.userData.kind = 'car';
    m.count = 0;
    return m;
  });
  const c = new THREE.Color();
  const cars = [];
  for (let i = 0; i < NCARS; i++) {
    // evenly spaced slots per lane (slot order spread so the always-on cars are not bunched), a little jitter
    const lane = i % LANES.length, slot = Math.floor(i / LANES.length), pos = (slot * 7) % PER_LANE;
    const kind = CAR_KIND_OF[i % CAR_KIND_OF.length], m = meshes[kind], k = m.count++;
    cars.push({ i, lane, base: (pos + 0.3 * rnd(i, 3)) * (SPAN / PER_LANE), shift: 0, busy: i >= 26, m, k });
    m.setColorAt(k, c.set(kind === 2 ? 0xf2f1ea : CAR_COLORS[i % CAR_COLORS.length]));
  }
  // inner lanes first: kerb-lane cars swerve into them, so they are checked against the inner cars already placed
  const order = [...cars].sort((a, b) => (LANES[a.lane][2] ? 1 : 0) - (LANES[b.lane][2] ? 1 : 0));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const qW = new THREE.Quaternion().setFromAxisAngle(up, Math.PI), qE = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 0), SF = new THREE.Vector3();
  const pose = { pos: new THREE.Vector3(), yaw: 0 };
  let planned = null;
  const active = (car, mode) => (!car.busy || !!mode) && !(mode === 'jam' && LANES[car.lane][1] < 0);

  // Once per step: sample the bus along the step and give each car the first loop shift (multiples of 9 m) that keeps
  // it clear of the bus and of the cars placed before it. Depends only on the step, so seeks stay deterministic.
  function plan(step, dur, T0, mode) {
    for (const car of cars) car.shift = 0;
    if (!(dur > 0) || dur > PLAN_MAX) return;
    const bus = [];
    for (let t = 0; t <= dur + 1e-6; t += PLAN_DT) {
      busPose(busState(step, t / dur, dur), pose);
      bus.push([t, pose.pos.x, pose.pos.z, pose.yaw]);
    }
    const placed = [];
    for (const car of order) {
      if (!active(car, mode)) continue;
      const dir = LANES[car.lane][1];
      let ok = false;
      for (const sh of SHIFT) {
        car.shift = sh;
        ok = true;
        for (const [t, bx, bz, yaw] of bus) {
          const x = carX(car, T0 + t), z = carZ(car, x, bx, bz);
          if (hitsBus(x, z, bx, bz, yaw)) { ok = false; break; }
          for (const o of placed) {
            if (LANES[o.lane][1] !== dir) continue;
            const ox = carX(o, T0 + t);
            if (Math.abs(ox - x) < 2 * CAR_HL + 1 && Math.abs(carZ(o, ox, bx, bz) - z) < 2 * CAR_HW) { ok = false; break; }
          }
          if (!ok) break;
        }
        if (ok) break;
      }
      if (!ok) car.shift = 0;
      placed.push(car);
    }
  }

  return {
    meshes,
    // T: step-local clock (s) offset by step index, so each step is deterministic. mode: undefined | 'busy' | 'jam'
    update(T, step, p, dur, bst) {
      const mode = step.traffic;
      const T0 = Math.round(T - p * dur);                     // the step's clock at p = 0 (index * 100)
      const key = step.id + '|' + dur + '|' + T0 + '|' + mode;
      if (planned !== key) { plan(step, dur, T0, mode); planned = key; }
      busPose(bst, pose);
      const bx = pose.pos.x, bz = pose.pos.z;
      let jk = 0, ji = 0;
      for (const car of cars) {
        const i = car.i, [lz, dir] = LANES[car.lane];
        if (car.busy && !mode) { M.compose(Z, Q, Z); car.m.setMatrixAt(car.k, M); continue; }
        if (mode === 'jam' && dir < 0) {
          // westbound jam: the kerb lane is a queue the bus is part of, the inner lane creeps a little faster
          let x, z;
          if (LANES[car.lane][2]) { const k = jk++, m = k < 6 ? k + 1 : -(k - 5); x = bx + m * 9.6; z = lz; }
          else { const k = ji++; x = 250 - k * 9.4 - 0.4 * rnd(i, 9) - 1.8 * (T - T0); z = lz; }
          M.compose(P.set(x, 0, z), qW, S); car.m.setMatrixAt(car.k, M);
          continue;
        }
        const x = carX(car, T), z = carZ(car, x, bx, bz);
        // ease out of / into the inner lane: turn the car a little along its sideways motion
        const z2 = carZ(car, x + dir * 2, bx, bz);
        Q.setFromAxisAngle(up, (dir > 0 ? 0 : Math.PI) + Math.atan2(-(z2 - z), 2) * (dir > 0 ? 1 : -1));
        // shrink in at the ends of the loop instead of popping
        const e = sstep(0, FADE, Math.min(x - X0, X0 + SPAN - x));
        M.compose(P.set(x, 0, z), Q, SF.set(e, e, e)); car.m.setMatrixAt(car.k, M);
      }
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- assemble ----------
export function createProps(scene, { screenTex, kit }) {
  const root = new THREE.Group(); root.name = 'props';
  root.add(shelters());
  const H = [houses(470, 0), houses(322, 3)];
  const bodyMesh = new THREE.Mesh(mergeGeometries(H.flatMap((h) => h.body)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
  bodyMesh.castShadow = bodyMesh.receiveShadow = true;
  const winMat = new THREE.MeshStandardMaterial({ color: 0x29374a, roughness: 0.2, metalness: 0.3, emissive: 0xffc777, emissiveIntensity: 0 });
  const litMat = winMat.clone();
  const winMesh = new THREE.Mesh(mergeGeometries(H.flatMap((h) => h.win)), winMat);
  const litMesh = new THREE.Mesh(mergeGeometries(H.flatMap((h) => h.litWin)), litMat);
  root.add(bodyMesh, winMesh, litMesh);
  const ops = opsCentre(screenTex);
  root.add(ops.group, depot());
  const ppl = people(kit); root.add(...ppl.meshes);
  // street details (static, so they go in their own group the physics probes cast rays against)
  const street = layoutStreet(kit, SCAN);
  for (const name of ['awning', 'shop_sign', 'ac_unit', 'plant_pot']) {
    const im = staticInstances(kit, name, H.flatMap((h) => h.bits[name]), { shadow: name !== 'plant_pot' });
    street.group.add(im); if (name !== 'awning' && name !== 'shop_sign') street.low.push(im);
  }
  scene.add(street.group);
  const amb = ambientWalkers(street.walkLines);
  let quality = 'high';
  const cars = traffic(kit); root.add(...cars.meshes);
  scene.add(root);

  const tmp = new THREE.Vector3();
  function placeCrowd(step, T) {
    for (const [ci, cr] of (step.crowd || []).entries()) {
      for (let i = 0; i < cr.n; i++) {
        const a = rnd(i, ci + 7) * Math.PI * 2, r = cr.spread * Math.sqrt(rnd(i, ci + 11));
        const x = cr.at[0] + Math.cos(a) * r, z = cr.at[1] + Math.sin(a) * r * 0.6;
        const bob = Math.sin(T * 1.6 + i * 1.7) * 0.012;
        ppl.add(x, (cr.y ?? 0) + bob, z, cr.c, Math.PI + (rnd(i, ci) - 0.5) * 0.9, 1, ci * 1000 + i);
      }
    }
  }
  // People walk along a polyline: from -> via... -> to ('door' = the bus door). The free end (not the door) is spread
  // over a disc of radius `spread` (default 1) so a group does not stand on one spot. Pure function of p.
  const path = [], cum = [];
  function walkPath(w, i, wi, door) {
    path.length = 0; cum.length = 0;
    const sp = w.spread ?? 1;
    const end = (q, salt) => {
      if (q === 'door') return [door.x, door.z];
      const a = rnd(i, wi + salt) * Math.PI * 2, r = sp * Math.sqrt(rnd(i, wi + salt + 3));
      return [q[0] + Math.cos(a) * r, q[1] + Math.sin(a) * r * 0.7];
    };
    path.push(end(w.from, 31), ...(w.via || []), end(w.to, 51));
    let L = 0; cum.push(0);
    for (let j = 1; j < path.length; j++) { L += Math.hypot(path[j][0] - path[j - 1][0], path[j][1] - path[j - 1][1]); cum.push(L); }
    return L;
  }
  // Timing is physical: a brisk walk of WALK_V m/s, kids leave (or board) one after another FILE_GAP s apart.
  // A boarding group must be on the bus by the end of its window, so it may walk faster (up to WALK_VMAX).
  // A group leaving the bus may run past its window; it keeps walking until the step ends.
  const WALK_V = 1.8, WALK_VMAX = 2.6, FILE_GAP = 0.6, FILE_MIN = 0.35;
  // walking pace: speed up over ~0.5 s, walk at an even pace, slow down over ~0.5 s (trapezoid speed profile)
  const walkEase = (k, tw) => {
    const r = Math.min(0.3, 0.5 / Math.max(tw, 0.01)), c = 2 * r * (1 - r);
    return k < r ? (k * k) / c : k > 1 - r ? 1 - ((1 - k) * (1 - k)) / c : (k - r / 2) / (1 - r);
  };
  function placeWalkers(step, p, dur, bst) {
    const door = doorPoint(bst, tmp), tsec = p * dur;
    for (const [wi, w] of (step.walk || []).entries()) {
      const n = w.n || 1, [t0, t1] = w.t, avail = (t1 - t0) * dur;
      const tw0 = walkPath(w, 0, wi, door) / WALK_V + 0.5;
      const gap = n > 1 ? Math.max(FILE_MIN, Math.min(FILE_GAP, (avail - tw0) / (n - 1))) : 0;
      for (let i = 0; i < n; i++) {
        const L = walkPath(w, i, wi, door);
        let tw = L / WALK_V + 0.5;                          // + time spent speeding up and slowing down
        if (w.to === 'door') tw = Math.max(L / WALK_VMAX + 0.5, Math.min(tw, avail - gap * (n - 1)));
        const s0 = t0 + (gap * i) / dur, s1 = s0 + tw / dur;
        const k = clamp01((p - s0) / (s1 - s0));
        if (w.from === 'door' && p < s0) continue;           // still on the bus
        if (w.to === 'door' && p > s1) continue;             // boarded
        if (w.hideAt !== undefined && p > w.hideAt) continue;
        const d = walkEase(k, tw) * L;
        let j = 1; while (j < path.length - 1 && cum[j] < d) j++;
        const a = path[j - 1], b = path[j], segL = (cum[j] - cum[j - 1]) || 1, f = clamp01((d - cum[j - 1]) / segL);
        const dx = b[0] - a[0], dz = b[1] - a[1];
        // walk side by side: a small fixed sideways offset, zero at both ends (door, spread point)
        const side = (rnd(i, wi + 21) - 0.5) * 1.2 * Math.sin(Math.PI * k);
        const x = a[0] + dx * f + (-dz / segL) * side, z = a[1] + dz * f + (dx / segL) * side;
        const moving = k > 0 && k < 1, ph = tsec * 6.5 + i * 1.3;          // ~2 steps a second
        const bob = moving ? Math.abs(Math.sin(ph)) * 0.035 : 0;
        ppl.add(x, bob, z, w.c, Math.atan2(dx, dz), 1, 5000 + wi * 100 + i, ph, moving ? 0.42 : 0);
      }
    }
  }

  return {
    root, ops, street, amb,
    setQuality(q) {
      quality = q === 'mid' ? 'mid' : 'high';
      for (const m of street.low) m.visible = quality === 'high';
    },
    setLamps(lamps, hour) {
      winMat.emissiveIntensity = lamps * 0.7;
      glowU.value = lamps;
      const night = hour < 6.4 || hour > 18.2;
      litMat.emissiveIntensity = Math.max(lamps * 1.6, night ? 1.2 : 0);
    },
    // per frame
    update(step, p, dur, T, bst) {
      ppl.begin();
      placeCrowd(step, T);
      placeWalkers(step, p, dur, bst);
      if (quality === 'high') amb.place(ppl, T);
      ppl.end();
      cars.update(T, step, p, dur, bst);
    },
  };
}
