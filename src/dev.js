// Dev-only top-down map (not in the build): dev.html?cx=0&cz=0&size=400&grid=50
import * as THREE from 'three';
import { createStage } from './scene/stage.js';
import { loadCity } from './scene/city.js';
const q = new URLSearchParams(location.search);
const cx = +(q.get('cx') ?? 0), cz = +(q.get('cz') ?? 0), size = +(q.get('size') ?? 400), grid = +(q.get('grid') ?? 50);
const S = createStage(document.body, {});
const W = innerWidth, H = innerHeight; S.renderer.setSize(W, H);
const asp = W / H;
const cam = new THREE.OrthographicCamera(-size * asp / 2, size * asp / 2, size / 2, -size / 2, 1, 4000);
cam.position.set(cx, 1500, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz);
const L = await loadCity(S.renderer);
for (const g of [L.campus, L.city]) S.scene.add(g.scene);
L.bus.scene.position.set(-11.9, 0, 0); L.bus.scene.rotation.y = Math.PI; S.scene.add(L.bus.scene);
S.scene.fog = null;
S.update(12, new THREE.Vector3(cx, 0, cz), 4000);
S.sun.shadow.camera.left = -size; S.sun.shadow.camera.right = size; S.sun.shadow.camera.top = size; S.sun.shadow.camera.bottom = -size;
const lab = document.getElementById('lab');
const pts = (q.get('pts') || '').split(';').filter(Boolean).map((s) => s.split(',').map(Number));
const lines = [];
const g0x = Math.ceil((cx - size * asp / 2) / grid) * grid, g0z = Math.ceil((cz - size / 2) / grid) * grid;
const mat = new THREE.LineBasicMaterial({ color: 0xffff00, transparent: true, opacity: 0.35, depthTest: false });
for (let x = g0x; x < cx + size * asp / 2; x += grid) lines.push(new THREE.Vector3(x, 60, cz - size), new THREE.Vector3(x, 60, cz + size));
for (let z = g0z; z < cz + size / 2; z += grid) lines.push(new THREE.Vector3(cx - size * asp, 60, z), new THREE.Vector3(cx + size * asp, 60, z));
const lg = new THREE.BufferGeometry().setFromPoints(lines); const ls = new THREE.LineSegments(lg, mat); ls.renderOrder = 9; S.scene.add(ls);
S.renderer.render(S.scene, cam);
const proj = (x, z) => { const v = new THREE.Vector3(x, 0, z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
for (let x = g0x; x < cx + size * asp / 2; x += grid) for (let z = g0z; z < cz + size / 2; z += grid) {
  if ((Math.round(x / grid) + Math.round(z / grid)) % 2) continue;
  const [sx, sy] = proj(x, z); const d = document.createElement('div'); d.textContent = `${x},${z}`; d.style.left = sx + 'px'; d.style.top = sy + 'px'; lab.append(d);
}
pts.forEach(([x, z], i) => { const [sx, sy] = proj(x, z); const d = document.createElement('div'); d.style.cssText = `left:${sx}px;top:${sy}px;color:#f0f;font-weight:bold;background:#000c`; d.textContent = '●' + i; lab.append(d); });
window.__ready = true;
