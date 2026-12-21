// One-off survey of the avenue verges, run inside the display page by scripts/street-plan.mjs.
// Downward rays against the static town (city + campus packs) every 1 m in x and 0.5 m in z on both sides of the avenue.
// Each sample becomes one letter: r road level, k kerb strip, g grass/low ground, p raised paving, o obstacle, x nothing.
import * as THREE from 'three';

export const SCAN = { x0: -305, x1: 650, dx: 1, north: [-2.5, -0.5, 24], south: [14.5, 0.5, 24] }; // [z start, z step, count]

const code = (y) => (y === null ? 'x' : y > 0.3 ? 'o' : y > 0.075 ? 'p' : y > 0.035 ? 'k' : y > -0.035 ? 'r' : 'g');

export function scan() {
  const a = window.__app, meshes = [];
  for (const r of [a.out.city.scene, a.out.campus.scene]) r.traverse((o) => { if (o.isMesh && o.visible) meshes.push(o); });
  const boxes = meshes.map((m) => new THREE.Box3().setFromObject(m));
  const rc = new THREE.Raycaster(), O = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
  const rows = { N: [], S: [] }; let rays = 0;
  const t0 = performance.now();
  for (let x0 = SCAN.x0; x0 <= SCAN.x1; x0 += 10) {
    // only the meshes that reach this 10 m slice of the corridor
    const sl = meshes.filter((m, i) => boxes[i].max.x >= x0 - 0.5 && boxes[i].min.x <= x0 + 10.5 && boxes[i].max.z >= -16 && boxes[i].min.z <= 28);
    for (let x = x0; x < x0 + 10 && x <= SCAN.x1; x += SCAN.dx) {
      for (const [side, [z0, dz, n]] of [['N', SCAN.north], ['S', SCAN.south]]) {
        let s = '';
        for (let k = 0; k < n; k++) {
          O.set(x, 30, z0 + k * dz); rc.set(O, DOWN); rc.far = 40; rays++;
          const h = rc.intersectObjects(sl, false)[0];
          s += code(h ? h.point.y : null);
        }
        rows[side].push(s);
      }
    }
  }
  return { ...SCAN, rays, ms: Math.round(performance.now() - t0), N: rows.N, S: rows.S };
}
