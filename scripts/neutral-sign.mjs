// Remove the real school name from the gate sign in public/models/campus.glb (the lettering is 3D geometry, so the text
// scan cannot see it). The node School_sign_Mesh stays as an empty anchor; src/scene/city.js hangs a neutral
// "TRƯỜNG HỌC" label on it. The mesh is unlinked and its vertex/index bytes are zeroed, so the name cannot be read back
// from the public file. The original goes to ../models_bak/ (outside public/, not deployed). Safe to run again.
//   node scripts/neutral-sign.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GLB = join(ROOT, 'public/models/campus.glb');
const BAK = join(ROOT, '../models_bak/campus_original_sign.glb');

const buf = readFileSync(GLB);
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8; // BIN chunk header: length + type

const node = json.nodes.find((n) => n.name === 'School_sign_Mesh');
if (!node) throw new Error('School_sign_Mesh not found');
if (node.mesh === undefined) { console.log('campus.glb: sign already neutral'); process.exit(0); }

if (!existsSync(BAK)) { mkdirSync(dirname(BAK), { recursive: true }); copyFileSync(GLB, BAK); console.log('backup ->', BAK); }

const meshId = node.mesh;
// buffer views used by this mesh only
const users = new Map();
json.meshes.forEach((m, mi) => m.primitives.forEach((p) => {
  for (const a of [...Object.values(p.attributes), p.indices].filter((x) => x !== undefined)) {
    const bv = json.accessors[a].bufferView;
    if (!users.has(bv)) users.set(bv, new Set());
    users.get(bv).add(mi);
  }
}));
const mine = [...users].filter(([, s]) => s.size === 1 && s.has(meshId)).map(([bv]) => bv);
for (const bv of mine) {
  const v = json.bufferViews[bv];
  buf.fill(0, binStart + (v.byteOffset || 0), binStart + (v.byteOffset || 0) + v.byteLength);
}
delete node.mesh;
json.meshes[meshId].name = 'Unused';

// JSON chunk keeps its padded length, so the BIN offsets do not move
let text = JSON.stringify(json);
if (text.length > jsonLen) throw new Error('JSON grew');
text = text.padEnd(jsonLen, ' ');
buf.write(text, 20, 'utf8');
writeFileSync(GLB, buf);
console.log(`campus.glb: sign mesh unlinked, ${mine.length} buffer views zeroed`);
