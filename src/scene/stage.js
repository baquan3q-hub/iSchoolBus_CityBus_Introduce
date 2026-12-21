// Renderer, sky, sun + shadow, fog, environment light. Lighting is a pure function of the clock (hours).
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Light presets by hour. Values in between are interpolated.
// elev / azim: sun position in degrees (azim 0 = north, 90 = east). sky: Sky shader params.
const KEYS = [
  { h: 5.6, elev: 1.5, azim: 98, sun: 0xffb27a, sunI: 0.9, hemi: 0.75, sky: [9, 3.2], fog: 0xd9c3b4, exp: 0.86, lamps: 1 },
  { h: 6.3, elev: 9, azim: 104, sun: 0xffd2a3, sunI: 1.6, hemi: 1.05, sky: [6, 2.4], fog: 0xe3d2c4, exp: 0.95, lamps: 0.55 },
  { h: 7.5, elev: 24, azim: 112, sun: 0xfff0dc, sunI: 2.1, hemi: 1.3, sky: [3, 1.6], fog: 0xcfdeeb, exp: 1.0, lamps: 0 },
  { h: 12, elev: 62, azim: 180, sun: 0xfff6ea, sunI: 2.3, hemi: 1.42, sky: [2, 1.2], fog: 0xc7dbeb, exp: 1.0, lamps: 0 },
  { h: 16.3, elev: 26, azim: 250, sun: 0xffe7c4, sunI: 2.15, hemi: 1.3, sky: [3.2, 1.8], fog: 0xd3dde6, exp: 1.0, lamps: 0 },
  { h: 17.6, elev: 8, azim: 262, sun: 0xffb784, sunI: 1.55, hemi: 1.0, sky: [7, 2.8], fog: 0xe6cdb9, exp: 0.94, lamps: 0.45 },
  { h: 18.6, elev: -1, azim: 270, sun: 0xff9a6a, sunI: 0.55, hemi: 0.62, sky: [10, 3.4], fog: 0x9d8fa3, exp: 0.8, lamps: 1 },
];

const lerp = (a, b, k) => a + (b - a) * k;
const cA = new THREE.Color(), cB = new THREE.Color();
function lerpHex(a, b, k) { return cA.set(a).lerp(cB.set(b), k).getHex(); }

export function lightAt(hour) {
  if (hour <= KEYS[0].h) return { ...KEYS[0] };
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i], b = KEYS[i + 1];
    if (hour <= b.h) {
      const k = (hour - a.h) / (b.h - a.h);
      return {
        elev: lerp(a.elev, b.elev, k), azim: lerp(a.azim, b.azim, k),
        sun: lerpHex(a.sun, b.sun, k), sunI: lerp(a.sunI, b.sunI, k), hemi: lerp(a.hemi, b.hemi, k),
        sky: [lerp(a.sky[0], b.sky[0], k), lerp(a.sky[1], b.sky[1], k)],
        fog: lerpHex(a.fog, b.fog, k), exp: lerp(a.exp, b.exp, k), lamps: lerp(a.lamps, b.lamps, k),
      };
    }
  }
  return { ...KEYS[KEYS.length - 1] };
}

export function createStage(canvasParent, { film = false, quality = 'high' } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: film });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  canvasParent.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc7dbeb, 160, 3400);

  const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  scene.environment = pm.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.38;
  room.dispose(); pm.dispose();

  const sky = new Sky();
  sky.scale.setScalar(9000);
  const su = sky.material.uniforms;
  su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.82;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xe8f6ff, 0xeddec6, 1.41);
  const sun = new THREE.DirectionalLight(0xfff3df, 2.2);
  sun.castShadow = true;
  sun.shadow.bias = -0.0001;
  scene.add(hemi, sun, sun.target);

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.3, 9000);

  const sunDir = new THREE.Vector3();
  let lastSpan = 0, lastTarget = new THREE.Vector3(1e9, 0, 0), lastHour = -1;
  const state = { hour: 12, quality, lamps: 0 };

  function setQuality(q) {
    state.quality = q;
    const size = q === 'high' ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    // three r18x dropped PCFSoftShadowMap; a softer edge on Cao comes from the filter radius instead
    sun.shadow.radius = q === 'high' ? 3 : 1;
    renderer.shadowMap.needsUpdate = true;
  }
  setQuality(quality);

  // Apply clock lighting and move the shadow box to follow what the camera looks at.
  function update(hour, target, range) {
    // film: no hysteresis, so a frame depends only on (hour, target, range) and seeking is repeatable
    if (film || Math.abs(hour - lastHour) > 0.004) {
      lastHour = hour;
      const L = lightAt(hour);
      const phi = THREE.MathUtils.degToRad(90 - L.elev), theta = THREE.MathUtils.degToRad(L.azim);
      // azim 0 = north (-Z), 90 = east (+X)
      sunDir.set(Math.sin(phi) * Math.sin(theta), Math.cos(phi), -Math.sin(phi) * Math.cos(theta)).normalize();
      su.sunPosition.value.copy(sunDir);
      su.turbidity.value = L.sky[0]; su.rayleigh.value = L.sky[1];
      sun.color.set(L.sun); sun.intensity = L.elev < 0 ? L.sunI * 0.4 : L.sunI;
      hemi.intensity = L.hemi;
      if (scene.fog) scene.fog.color.set(L.fog);
      renderer.toneMappingExposure = L.exp;
      state.lamps = L.lamps;
      renderer.shadowMap.needsUpdate = true;
      lastSpan = 0;
    }
    state.hour = hour;
    const span = THREE.MathUtils.clamp(range * 0.9, 14, 420);
    if (film || !lastSpan || Math.abs(span - lastSpan) > lastSpan * 0.18 || lastTarget.distanceTo(target) > span * 0.15) {
      lastSpan = span; lastTarget.copy(target);
      const lift = Math.max(0.25, sunDir.y);
      sun.target.position.copy(target);
      sun.position.copy(target).addScaledVector(new THREE.Vector3(sunDir.x, lift, sunDir.z).normalize(), span * 3);
      Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: span * 7 });
      sun.shadow.normalBias = Math.min(0.35, span * 0.0012);
      sun.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
    }
    if (scene.fog) {
      scene.fog.near = Math.max(140, range * 0.85);
      scene.fog.far = scene.fog.near + Math.max(2600, range * 1.4);
    }
  }

  // Moving things (bus, cars) need the shadow redrawn while they move.
  const dirtyShadow = () => { renderer.shadowMap.needsUpdate = true; };

  return { renderer, scene, camera, sun, hemi, sky, state, update, setQuality, dirtyShadow };
}
