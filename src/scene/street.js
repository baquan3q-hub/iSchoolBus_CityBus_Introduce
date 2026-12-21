// Street kit (public/models/street.glb, built by 06_Web/blender/build_street_kit.py): low-poly people, cars, trees,
// lamps, benches, signs and facade bits, all flat vertex colours, no text, no logos.
// Every vertex colour carries a code in its alpha: code = part * 2 + tint, part 0 static, 1/2 left/right leg,
// 3/4 left/right arm, 5 warm lamp, 6 red lamp; tint 1 = multiplied by the instance colour (shirts, car bodies).
// Facing in three: people and furniture face +Z, vehicles face +X, facade bits stick out to +Z from the wall at z = 0.
import * as THREE from 'three';

export const glowU = { value: 0 };       // dusk/night: car lamps, street lamps

// glTF meshes -> plain geometries with 'color' (rgb) and 'kcode' (part * 2 + tint)
export function kitFrom(gltf) {
  const geo = {}, info = {};
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.geometry, c = src.attributes.color, n = src.attributes.position.count;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', src.attributes.position);
    g.setAttribute('normal', src.attributes.normal);
    if (src.index) g.setIndex(src.index);
    const rgb = new Float32Array(n * 3), code = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      rgb[i * 3] = c.getX(i); rgb[i * 3 + 1] = c.getY(i); rgb[i * 3 + 2] = c.getZ(i);
      code[i] = c.itemSize > 3 ? Math.round(c.getW(i) * 15) : 0;
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.setAttribute('kcode', new THREE.BufferAttribute(code, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    const name = o.name.replace(/_\d+$/, '');
    geo[name] = g; info[name] = { ...(o.userData || {}), ...(o.parent?.userData || {}) };
  });
  return { geo, info };
}

// One material per mesh kind. gait: { hip, shoulder } swings the limbs by a per-instance (phase, amplitude).
export function kitMaterial({ gait = null, roughness = 0.72, metalness = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
  const U = { uGlow: glowU, uHip: { value: gait?.hip ?? 0 }, uShoulder: { value: gait?.shoulder ?? 0 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    let v = 'attribute float kcode;\nvarying float vKPart;\nuniform float uHip;\nuniform float uShoulder;\n' +
      (gait ? 'attribute vec2 iGait;\n' : '') + sh.vertexShader;
    v = v.replace('void main() {', `void main() {
  float kPart = floor(kcode * 0.5 + 0.01), kTint = kcode - 2.0 * kPart; vKPart = kPart;
  float kAng = 0.0, kPiv = 0.0;
  ${gait ? `if (kPart > 0.5 && kPart < 4.5) {
    float s = (kPart < 1.5 || kPart > 3.5) ? 1.0 : -1.0;
    kAng = s * iGait.y * sin(iGait.x) * (kPart > 2.5 ? 0.75 : 1.0);
    kPiv = kPart > 2.5 ? uShoulder : uHip;
  }` : ''}
  float kc = cos(kAng), ks = sin(kAng);`);
    v = v.replace('#include <color_vertex>', `vColor = vec4(1.0);
#ifdef USE_COLOR
  vColor.rgb *= color.rgb;
#endif
#ifdef USE_INSTANCING_COLOR
  vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, kTint);
#endif`);
    v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal = vec3(objectNormal.x, objectNormal.y * kc - objectNormal.z * ks, objectNormal.y * ks + objectNormal.z * kc);');
    v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float yy = transformed.y - kPiv; transformed = vec3(transformed.x, kPiv + yy * kc - transformed.z * ks, yy * ks + transformed.z * kc); }');
    sh.vertexShader = v;
    sh.fragmentShader = 'uniform float uGlow;\nvarying float vKPart;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += (vKPart > 5.5 ? vec3(1.0, 0.1, 0.06) * 0.9 : vec3(1.0, 0.92, 0.72) * 1.6) * step(4.5, vKPart) * uGlow;');
  };
  m.customProgramCacheKey = () => (gait ? 'kit-gait' : 'kit');
  return m;
}

// An instanced mesh of one kit piece for things that stand still: items [[x, y, z, yaw, scale, color?], ...]
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _P = new THREE.Vector3(), _S = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0), _C = new THREE.Color();
export function staticInstances(kit, name, items, { shadow = true, mat = null } = {}) {
  const im = new THREE.InstancedMesh(kit.geo[name], mat || kitMaterial(), Math.max(1, items.length));
  const coloured = items.some((it) => it[5] !== undefined);
  items.forEach(([x, y, z, yaw = 0, s = 1, col], i) => {
    im.setMatrixAt(i, _M.compose(_P.set(x, y, z), _Q.setFromAxisAngle(_UP, yaw), _S.set(s, s, s)));
    if (coloured) im.setColorAt(i, _C.set(col ?? 0xffffff));
  });
  im.count = items.length;
  im.name = `kit_${name}`;
  im.castShadow = shadow; im.receiveShadow = false;
  im.computeBoundingBox(); im.computeBoundingSphere();
  return im;
}

// ---------- layout along the avenue, from the survey in src/data/street-scan.json ----------
// Survey letters: r road level, k kerb strip, g grass / low ground, p raised paving, o obstacle, x nothing.
const GROUND_Y = { g: -0.09, k: 0.01, p: 0.15, r: 0 }, PAVE_TOP = 0.08;
// stretches kept free: stops, the two house rows, school front, ops centre, depot entrance, the west junction, far west
const SKIP = {
  N: [[165, 215], [250, 335], [445, 495], [-40, 22], [-136, -82], [572, 628], [-92, -52], [-400, -298]],
  S: [[165, 215], [275, 325], [-40, 22], [-92, -52], [-400, -298], [560, 640]],
};
const rnd = (i, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

function survey(scan) {
  const out = (side) => (side === 'N' ? -1 : 1);                       // outward direction in z
  const z0 = (side) => (side === 'N' ? scan.north[0] : scan.south[0]);
  const dz = (side) => (side === 'N' ? scan.north[1] : scan.south[1]);
  const at = (side, x, z) => {
    const xi = Math.round((x - scan.x0) / scan.dx), row = scan[side][xi];
    if (!row) return 'x';
    const k = Math.round((z - z0(side)) / dz(side));
    return k < 0 ? 'r' : row[k] || 'x';
  };
  // road edge: first sample going outward that is not road level
  const edge = (side, x) => {
    const xi = Math.round((x - scan.x0) / scan.dx), row = scan[side][xi];
    if (!row) return null;
    const k = row.search(/[^r]/);
    return k < 0 ? null : z0(side) + (k - 0.5) * dz(side);
  };
  const skip = (side, x) => SKIP[side].some(([a, b]) => x >= a && x <= b);
  // every sample in a box (x +-rx, outward offsets d0..d1 from the edge) is one of `ok`
  const clear = (side, x, e, d0, d1, rx, ok = 'gpk') => {
    for (let xx = x - rx; xx <= x + rx + 1e-6; xx += 1) for (let d = d0; d <= d1 + 1e-6; d += 0.5) {
      if (!ok.includes(at(side, xx, e + out(side) * d))) return false;
    }
    return true;
  };
  return { at, edge, skip, clear, out };
}

export function layoutStreet(kit, scan) {
  const S = survey(scan), X0 = Math.ceil(scan.x0), X1 = Math.floor(scan.x1);
  const items = {}; const put = (name, it) => (items[name] ||= []).push(it);
  const lowItems = new Set(['bush', 'planter', 'bin', 'bench']);
  const paving = [], walkLines = [];
  for (const side of ['N', 'S']) {
    const o = S.out(side), face = side === 'N' ? 0 : Math.PI;       // furniture fronts / lamp arms toward the road
    let lastLamp = -1e9, lastTree = -1e9, lastBench = -1e9, n = 0;
    const paved = new Set();
    // grass verges get a light paving strip to walk on (from the edge out 2.6 m, top 0.08 m)
    for (let x = X0 + 2; x <= X1 - 2; x += 1) {
      const e = S.edge(side, x);
      if (e === null || S.skip(side, x) || S.at(side, x, e + o * 0.5) !== 'g' || !S.clear(side, x, e, 0.25, 2.25, 0, 'gk')) continue;
      paving.push([side, x, e]); paved.add(x);
    }
    for (let x = X0 + 2; x <= X1 - 2; x += 1) {
      if (S.skip(side, x)) continue;
      const e = S.edge(side, x); if (e === null) continue;
      const ground = (d) => (paved.has(x) && d < 2.6 ? PAVE_TOP : GROUND_Y[S.at(side, x, e + o * d)] ?? 0);
      // lamps every ~32 m, a bin beside every other one
      if (x - lastLamp >= 32 && S.clear(side, x, e, 0.25, 0.75, 0)) {
        put('lamp_post', [x, ground(0.5), e + o * 0.5, face]);
        if ((n++ & 1) === 0 && S.clear(side, x + 1.5, e, 0.25, 0.75, 0)) put('bin', [x + 1.5, ground(0.5), e + o * 0.55, face]);
        lastLamp = x;
      }
      // benches on the grass behind the walk, facing the road
      if (x - lastBench >= 47 && x - lastLamp > 6 && S.clear(side, x, e, 2.5, 3.5, 1, 'gp')) {
        put('bench', [x, ground(3), e + o * 3.0, face]); lastBench = x;
      }
      // trees: a canopy needs ~2.5 m free round the trunk and no wall in reach
      const td = side === 'N' ? 4.6 : 3.4;
      if (x - lastTree >= 13 + Math.floor(rnd(x, 2) * 6) && Math.abs(x - lastLamp) > 5 && S.clear(side, x, e, td - 1.5, td + 2.0, 2, 'gp')) {
        const r = rnd(x, 4), kind = r < 0.38 ? 'tree_round' : r < 0.62 ? 'tree_flame' : r < 0.82 ? 'tree_tall' : r < 0.92 ? 'tree_palm' : 'bush';
        put(kind, [x + rnd(x, 6) - 0.5, ground(td), e + o * td, rnd(x, 8) * 6.28, 0.85 + rnd(x, 9) * 0.3]);
        lastTree = x;
      } else if (rnd(x, 13) < 0.06 && S.clear(side, x, e, 2.5, 3.5, 0, 'g')) put('bush', [x, ground(3), e + o * 3.0, rnd(x, 3) * 6.28, 0.8 + rnd(x, 5) * 0.4]);
    }
    // walk lines 1.0 m and 1.9 m out from the edge: runs of free walkable ground, at least 24 m long
    for (const [d, dir] of [[1.0, side === 'N' ? 1 : -1], [1.9, side === 'N' ? -1 : 1]]) {
      let run = null;
      const close = () => { if (run && run.x1 - run.x0 >= 24) walkLines.push(run); run = null; };
      for (let x = X0 + 2; x <= X1 - 2; x += 1) {
        const e = S.edge(side, x), c = e === null ? 'x' : S.at(side, x, e + S.out(side) * d);
        const okc = !S.skip(side, x) && (c === 'p' || (paved.has(x) && 'gk'.includes(c)));
        if (!okc) { close(); continue; }
        const y = c === 'p' ? GROUND_Y.p : PAVE_TOP;
        if (!run) run = { side, dir, x0: x, x1: x, pts: [] };
        run.x1 = x; run.pts.push([x, e + S.out(side) * d, y]);
        if (run.pts.length > 1 && Math.abs(run.pts.at(-1)[1] - run.pts.at(-2)[1]) > 0.6) { run.pts.pop(); run.x1 = x - 1; close(); }
      }
      close();
    }
  }
  // signs and lights near the school: a crossing light each side, a children-crossing sign further out
  for (const [x, side, name] of [[-46, 'N', 'traffic_light'], [27, 'S', 'traffic_light'], [-58, 'S', 'sign_tri'], [40, 'N', 'sign_tri'], [140, 'N', 'sign_round'], [-150, 'S', 'sign_round']]) {
    const e = S.edge(side, x); if (e === null) continue;
    const o = S.out(side), c = S.at(side, x, e + o * 0.5);
    if (!'gpk'.includes(c)) continue;
    put(name, [x, (GROUND_Y[c] ?? 0) + (c === 'g' ? 0.12 : 0), e + o * 0.45, side === 'N' ? 0 : Math.PI]);
  }

  const g = new THREE.Group(); g.name = 'street';
  const low = [];
  for (const [name, list] of Object.entries(items)) {
    if (!kit.geo[name]) continue;
    const im = staticInstances(kit, name, list, { shadow: !lowItems.has(name) });
    g.add(im); if (name === 'bush' || name.startsWith('tree_palm') || name === 'bench') low.push(im);
  }
  // paving strip, merged per side: thin slabs 1 m long laid along the edge
  if (paving.length) {
    const geos = paving.map(([side, x, e]) => {
      const o = side === 'N' ? -1 : 1;
      return new THREE.BoxGeometry(1.02, 0.2, 2.6).translate(x, -0.1 + 0.08, e + o * 1.3);
    });
    const m = new THREE.Mesh(mergeBoxes(geos), new THREE.MeshStandardMaterial({ color: 0xcfc9bd, roughness: 0.9 }));
    m.name = 'street_paving'; m.receiveShadow = true;
    g.add(m);
  }
  return { group: g, low, walkLines, counts: Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.length])), paving: paving.length };
}

function mergeBoxes(geos) {
  let n = 0; for (const q of geos) n += q.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx = [];
  let off = 0;
  for (const q of geos) {
    pos.set(q.attributes.position.array, off * 3); nor.set(q.attributes.normal.array, off * 3);
    for (const i of q.index.array) idx.push(i + off);
    off += q.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

// Background walkers on the walk lines: each loops along its run at its own pace, shrinking in at the run ends.
// A pure function of the clock T, like the traffic.
const SHIRTS = [0x6f8fb5, 0xc9b79c, 0x8aa37b, 0xb7847a, 0x9a9fb0, 0xd8d2c4, 0x5f6f86, 0xa88f6b];
export function ambientWalkers(walkLines) {
  const list = [];
  walkLines.forEach((run, ri) => {
    const len = run.x1 - run.x0, n = Math.max(1, Math.floor(len / 20));
    for (let i = 0; i < n; i++) {
      const id = 9000 + ri * 50 + i;
      list.push({ run, len, id, v: 1.05 + rnd(id, 1) * 0.5, base: rnd(id, 2) * len, kid: rnd(id, 3) < 0.18, col: SHIRTS[Math.floor(rnd(id, 4) * SHIRTS.length)] });
    }
  });
  return {
    count: list.length,
    place(ppl, T) {
      for (const w of list) {
        const s = (((w.base + w.v * T) % w.len) + w.len) % w.len;
        const f = smooth(0, 1.5, Math.min(s, w.len - s));
        if (f < 0.05) continue;
        const x = w.run.dir > 0 ? w.run.x0 + s : w.run.x1 - s;
        const p = w.run.pts[Math.min(w.run.pts.length - 1, Math.max(0, Math.round(x - w.run.x0)))];
        const ph = T * 3.6 * w.v + w.id;
        ppl.add(x, p[2] + Math.abs(Math.sin(ph)) * 0.03 * f, p[1], w.kid ? 'hs' : 'nen', w.run.dir > 0 ? Math.PI / 2 : -Math.PI / 2, f, w.id, ph, 0.4, w.kid ? null : w.col);
      }
    },
  };
}
