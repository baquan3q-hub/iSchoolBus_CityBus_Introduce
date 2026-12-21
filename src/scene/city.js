// Load the three GLB packs (neutral names), fix materials, batch the static city to keep draw calls low.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { kitFrom } from './street.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const CABIN = ['Saloon_floor', 'Seats_and_bolsters', 'Seat_supports', 'Handrails', 'Driver_console', 'Controls', 'Tap_reader_mount', 'Tap_reader', 'Tap_symbol'];

// Merge opaque, untextured meshes that share a look into one vertex-coloured mesh (same idea as the 3D team's viewer).
function batchStatic(group) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (Array.isArray(m) || m.transparent || m.map || m.metalness !== 0 || m.emissive.getHex() || m.roughness < 0.35) return;
    if (m.name === 'M_water') return;
    const id = `${o.name.split('_')[0]}:${m.roughness.toFixed(2)}`;
    if (!buckets.has(id)) buckets.set(id, []);
    buckets.get(id).push(o);
  });
  for (const items of buckets.values()) {
    if (items.length < 3) continue;
    const pieces = items.map((o) => {
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
      if (g.index) { /* keep */ }
      const rgb = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < rgb.length; i += 3) o.material.color.toArray(rgb, i);
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      return g;
    });
    let geo = null;
    try { geo = mergeGeometries(pieces); } catch { geo = null; }
    if (!geo) { pieces.forEach((p) => p.dispose()); continue; }
    const mat = items[0].material.clone(); mat.color.set(0xffffff); mat.vertexColors = true;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `${items[0].name.split('_')[0]}_batch`;
    mesh.castShadow = true; mesh.receiveShadow = true;
    for (const o of items) { o.removeFromParent(); o.geometry.dispose(); }
    pieces.forEach((p) => p.dispose());
    group.add(mesh);
  }
}

// Remove city buildings that sit where our own props go (depot, ops centre, houses, shelters).
// The city pack merges a whole quarter (~1300 m) into one mesh, so we split each mesh into connected
// islands (one building box, one roof cap, one tree...) and drop the islands whose centre is inside a rect.
// Kept: anything wider than 60 m (roads, ground, shore) and flat things on the ground (paving, kerbs).
const dropIsland = (b) => Math.max(b[1] - b[0], b[5] - b[4]) < 60 && (b[3] - b[2] > 2.5 || b[2] > 1.0);
// Parked cars baked into the city pack sit in the traffic lanes; the bus would drive through them. On the road strips
// drop every small island that stands up from the tarmac and stays below 4.5 m. Kept: road markings (flat), kerbs and
// speed bumps (< 0.25 m), the pedestrian bridge deck and hanging signs (bottom > 2.5 m), poles and bollards (slender).
const dropVehicle = (b) => {
  const w = Math.max(b[1] - b[0], b[5] - b[4]), h = b[3] - b[2];
  if (w < 0.36 && h > 0.6) return false; // bollards and sign posts at the kerb
  return w < 12 && b[3] < 4.5 && b[2] < 2.5 && (h > 0.25 || b[2] > 0.12);
};

function islandsOf(o) {
  const g = o.geometry, pos = g.attributes.position, idx = g.index, n = pos.count, e = o.matrixWorld.elements;
  const wp = new Float32Array(n * 3), rep = new Int32Array(n), seen = new Map();
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
    wp[i * 3] = wx; wp[i * 3 + 1] = wy; wp[i * 3 + 2] = wz;
    const k = `${Math.round(wx * 100)},${Math.round(wy * 100)},${Math.round(wz * 100)}`; // weld at 1 cm
    const r = seen.get(k);
    if (r === undefined) { seen.set(k, i); rep[i] = i; } else rep[i] = r;
  }
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
  const tris = idx ? idx.count / 3 : n / 3, v = (t, j) => (idx ? idx.getX(t * 3 + j) : t * 3 + j);
  for (let t = 0; t < tris; t++) { const a = rep[v(t, 0)]; join(a, rep[v(t, 1)]); join(a, rep[v(t, 2)]); }
  const box = new Map(); // root -> [x0,x1,y0,y1,z0,z1]
  for (let i = 0; i < n; i++) {
    const r = find(rep[i]); let b = box.get(r);
    if (!b) { b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; box.set(r, b); }
    const x = wp[i * 3], y = wp[i * 3 + 1], z = wp[i * 3 + 2];
    if (x < b[0]) b[0] = x; if (x > b[1]) b[1] = x; if (y < b[2]) b[2] = y; if (y > b[3]) b[3] = y; if (z < b[4]) b[4] = z; if (z > b[5]) b[5] = z;
  }
  return { tris, v, root: (i) => find(rep[i]), box };
}

// Keep only the listed triangles. Indexed stays indexed and non-indexed stays non-indexed, so batchStatic can still merge.
function keepTriangles(o, keep, v) {
  const g = o.geometry.clone();
  if (g.index) {
    const ix = new (g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(keep.length * 3);
    keep.forEach((t, k) => { ix[k * 3] = v(t, 0); ix[k * 3 + 1] = v(t, 1); ix[k * 3 + 2] = v(t, 2); });
    g.setIndex(new THREE.BufferAttribute(ix, 1));
  } else {
    for (const [name, a] of Object.entries(g.attributes)) {
      const out = new a.array.constructor(keep.length * 3 * a.itemSize);
      keep.forEach((t, k) => out.set(a.array.subarray(t * 3 * a.itemSize, (t + 1) * 3 * a.itemSize), k * 3 * a.itemSize));
      g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize, a.normalized));
    }
  }
  g.computeBoundingBox(); g.computeBoundingSphere();
  o.geometry = g;
}

function clearRects(group, rects, roads = [], log = null) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const inR = (R, x, z) => R.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  const inside = (x, z) => inR(rects, x, z), onRoad = (x, z) => inR(roads, x, z);
  const all = rects.concat(roads);
  const touches = (b) => all.some(([x0, x1, z0, z1]) => b.max.x >= x0 && b.min.x <= x1 && b.max.z >= z0 && b.min.z <= z1);
  const meshes = [];
  group.traverse((o) => { if (o.isMesh) meshes.push(o); });
  let dropped = 0;
  for (const o of meshes) {
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (o.isInstancedMesh) {
      let hit = false;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4);
        box.copy(o.geometry.boundingBox).applyMatrix4(m4).applyMatrix4(o.matrixWorld);
        box.getCenter(c); box.getSize(s);
        const bb = [box.min.x, box.max.x, box.min.y, box.max.y, box.min.z, box.max.z];
        if ((s.y > 2.5 && Math.max(s.x, s.z) < 60 && inside(c.x, c.z)) || (dropVehicle(bb) && onRoad(c.x, c.z))) {
          m4.makeScale(0, 0, 0); o.setMatrixAt(i, m4); hit = true; dropped++; if (log) log.push(bb);
        }
      }
      if (hit) o.instanceMatrix.needsUpdate = true;
      continue;
    }
    box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    if (!touches(box)) continue;
    const isl = islandsOf(o);
    const gone = new Set();
    for (const [r, b] of isl.box) {
      const cx = (b[0] + b[1]) / 2, cz = (b[4] + b[5]) / 2;
      if ((dropIsland(b) && inside(cx, cz)) || (dropVehicle(b) && onRoad(cx, cz))) { gone.add(r); if (log && onRoad(cx, cz)) log.push(b); }
    }
    if (!gone.size) continue;
    dropped += gone.size;
    const keep = [];
    for (let t = 0; t < isl.tris; t++) if (!gone.has(isl.root(isl.v(t, 0)))) keep.push(t);
    if (!keep.length) o.removeFromParent();
    else keepTriangles(o, keep, isl.v);
  }
  return dropped;
}

export async function loadCity(renderer, onProgress = () => {}, clear = [], roads = []) {
  const draco = new DRACOLoader().setDecoderPath('./draco/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const files = ['bus', 'campus', 'city', 'street'];
  const got = { bus: 0, campus: 0, city: 0, street: 0 }, total = { bus: 0.42e6, campus: 1.49e6, city: 3.86e6, street: 0.08e6 };
  const report = () => onProgress(Object.values(got).reduce((a, b) => a + b, 0) / Object.values(total).reduce((a, b) => a + b, 0));
  const [bus, campus, city, street] = await Promise.all(files.map((n) => loader.loadAsync(`./models/${n}.glb`, (e) => {
    got[n] = e.loaded; if (e.total) total[n] = e.total; report();
  })));
  draco.dispose();

  const out = { bus, campus, city, kit: kitFrom(street), cabin: [], water: [], sign: [], lampMats: [], glassMats: [] };
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  // the campus pack also carries avenue trees out to the ops centre, so clear it too
  out.roadLog = [];
  out.cleared = clear.length || roads.length
    ? clearRects(city.scene, clear, roads, out.roadLog) + clearRects(campus.scene, clear, roads, out.roadLog) : 0;
  batchStatic(city.scene);
  for (const g of [bus, campus, city]) {
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.name === 'M_water') { o.scale.set(2, 1, 2); out.water.push(o); }
      if (!m.transparent) m.shadowSide = THREE.FrontSide;
      if (m.transparent) { m.depthWrite = false; m.forceSinglePass = true; m.side = THREE.DoubleSide; }
      if (m.map) m.map.anisotropy = aniso;
      o.castShadow = !m.transparent && m.name !== 'M_water';
      o.receiveShadow = !m.transparent;
      if (m.name === 'M_tint' || m.name === 'M_window') { m.envMapIntensity = 1.18; m.roughness = 0.16; }
      if (m.name === 'M_pane' || m.name === 'M_warm') out.glassMats.push(m);
      if (g === bus) { o.frustumCulled = false; if (CABIN.some((n) => o.name.startsWith(n))) out.cabin.push(o); }
    });
  }
  campus.scene.traverse((o) => { if (o.name === 'School_sign_Mesh' || o.name === 'School_sign') out.sign.push(o); });
  // the gate sign carried a real school name; scripts/neutral-sign.mjs removed it, a neutral label hangs on the anchor
  for (const o of out.sign) if (!o.isMesh) o.add(await neutralSign(aniso));
  out.glassMats = [...new Set(out.glassMats)];
  for (const m of out.glassMats) { m.userData.baseEmissive = m.emissive.clone(); }
  return out;
}

// "TRƯỜNG HỌC" in the old sign's dark red, same letter height (about 0.4 m), centred on the gate beam.
// Anchor space: x along the beam, +y out of the front face, -z up (the node is turned 90° about X).
async function neutralSign(aniso) {
  const W = 9.8, H = 0.9, cw = 2048, ch = Math.round(cw * H / W);
  const font = '800 118px "Be Vietnam Pro", sans-serif';
  try { await document.fonts.load(font, 'TRƯỜNG HỌC'); } catch { /* fall back to the default face */ }
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d');
  g.font = font; g.fillStyle = '#941f1c'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  if ('letterSpacing' in g) g.letterSpacing = '6px';
  g.fillText('TRƯỜNG HỌC', cw / 2, ch * 0.74);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso;
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.58, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
  plane.name = 'School_sign_label';
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0, 0.025, 0);
  return plane;
}

// Warm window glow at dawn and dusk (lamps 0..1).
export function setLamps(city, lamps) {
  for (const m of city.glassMats) {
    if (lamps > 0.02) { m.emissive.setRGB(1.0, 0.78, 0.45).multiplyScalar(lamps * 0.55); }
    else m.emissive.copy(m.userData.baseEmissive);
  }
}
