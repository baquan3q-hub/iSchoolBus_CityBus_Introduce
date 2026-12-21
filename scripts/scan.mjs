// Security + wording scan before anything leaves this laptop.
//   node scripts/scan.mjs   (run after npm run build so dist/ is fresh)
// 1. Partner names (case-sensitive) in: src/, *.html, dist/ text files, every file NAME under public/ and dist/,
//    and the JSON chunk of every .glb (node, mesh, material, image names; a raw grep on the binary gives false hits).
// 2. Banned words (case-insensitive) in the text people read: src/data, src/ui, src/control, src/display, *.html.
// 3. "AI" and "tối ưu" may appear only inside the S22 and T6 records (the route-optimisation strength, F-08 log 20/12/2026).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, dirname, relative, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Partner terms live in scripts/private/partner_terms.txt (one regex fragment per line, git-ignored),
// so the public repo never lists them. Without that file the partner check is skipped with a warning.
const TERMS_FILE = resolve(ROOT, 'scripts/private/partner_terms.txt');
const TERMS = existsSync(TERMS_FILE)
  ? readFileSync(TERMS_FILE, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  : [];
if (!TERMS.length) console.warn('! scripts/private/partner_terms.txt missing: partner-name check skipped');
const PARTNER = TERMS.length ? new RegExp(TERMS.join('|'), 'g') : /(?!)/g;
const BANNED = /hàng đầu|đột phá|tốt nhất|số 1(?!\d)|vượt trội|triệt để|tuyệt đối|100%|duy nhất|then chốt|tự hào|độc quyền|triệt tiêu/gi;
const ROADMAP = /\bAI\b|tối ưu/g;
const TEXT = new Set(['.js', '.mjs', '.css', '.html', '.json', '.md', '.svg', '.txt']);

const walk = (d) => readdirSync(d).flatMap((n) => {
  const p = resolve(d, n);
  if (n === 'node_modules' || n === '.git' || n === 'out' || n === 'private') return [];
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const rel = (p) => relative(ROOT, p).replace(/\\/g, '/');
const hits = { partner: [], banned: [], roadmap: [] };
const ctx = (s, i, n = 40) => s.slice(Math.max(0, i - n), i + n).replace(/\s+/g, ' ');

function glbJson(p) {
  const b = readFileSync(p);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${rel(p)}: not a GLB`);
  const len = b.readUInt32LE(12), type = b.readUInt32LE(16);
  if (type !== 0x4e4f534a) throw new Error(`${rel(p)}: first chunk is not JSON`);
  return b.subarray(20, 20 + len).toString('utf8');
}

// 1. partner names
const files = [...walk(resolve(ROOT, 'src')), ...readdirSync(ROOT).filter((n) => n.endsWith('.html')).map((n) => resolve(ROOT, n)),
  ...walk(resolve(ROOT, 'public')), ...walk(resolve(ROOT, 'dist')), ...walk(resolve(ROOT, 'booth')), ...walk(resolve(ROOT, 'scripts'))];
let nGlb = 0, nText = 0;
for (const p of files) {
  for (const m of basename(p).matchAll(PARTNER)) hits.partner.push(`${rel(p)} (tên file): ${m[0]}`);
  const ext = extname(p).toLowerCase();
  let s = null;
  if (ext === '.glb') { s = glbJson(p); nGlb++; } else if (TEXT.has(ext)) { s = readFileSync(p, 'utf8'); nText++; }
  if (!s || p.endsWith('scan.mjs')) continue;
  for (const m of s.matchAll(PARTNER)) hits.partner.push(`${rel(p)}: …${ctx(s, m.index)}…`);
}

// 2 + 3. wording, in the source people read (dist holds the same strings, minified)
const shown = [...['data', 'ui', 'control', 'display'].flatMap((d) => walk(resolve(ROOT, 'src', d))),
  ...readdirSync(ROOT).filter((n) => n.endsWith('.html')).map((n) => resolve(ROOT, n))];
// code comments are not shown to anyone: blank them out (same length, so positions stay)
const noComments = (s) => s.replace(/(^|[^:'"`])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length)).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
for (const p of shown) {
  const s = noComments(readFileSync(p, 'utf8'));
  const lines = s.split('\n');
  for (const m of s.matchAll(BANNED)) {
    const line = lines[s.slice(0, m.index).split('\n').length - 1];
    if (m[0] === '100%' && /^\s*[-a-z]+\s*:|[{;]\s*[-a-z]+\s*:|calc\(|`\$\{|style/.test(line) && !/['"][^'"]*100%[^'"]*['"]/.test(line.replace(/style[^;]*;?/g, ''))) continue; // CSS sizes
    hits.banned.push(`${rel(p)}: …${ctx(s, m.index)}…`);
  }
  if (!p.includes('/data/') && !p.includes('\\data\\')) {
    for (const m of s.matchAll(ROADMAP)) hits.roadmap.push(`${rel(p)}: …${ctx(s, m.index)}…`);
    continue;
  }
  // inside src/data: allowed only within the S22 / T6 record (from its id to the next id)
  for (const m of s.matchAll(ROADMAP)) {
    const before = s.slice(0, m.index);
    const ids = [...before.matchAll(/id: '([A-Z]\d+)'/g)];
    const owner = ids.length ? ids[ids.length - 1][1] : null;
    if (owner !== 'S22' && owner !== 'T6') hits.roadmap.push(`${rel(p)} (${owner ?? 'ngoài bản ghi'}): …${ctx(s, m.index)}…`);
  }
}

// 1b. the gate sign's lettering is geometry (no text to grep): the real-name mesh must be unlinked (scripts/neutral-sign.mjs)
for (const p of files.filter((f) => basename(f) === 'campus.glb')) {
  const sign = JSON.parse(glbJson(p)).nodes.find((n) => n.name === 'School_sign_Mesh');
  if (sign && sign.mesh !== undefined) hits.partner.push(`${rel(p)}: biển tên trường thật vẫn còn (chạy node scripts/neutral-sign.mjs)`);
}

console.log(`Đã quét ${nText} file chữ, ${nGlb} GLB (chunk JSON), ${files.length} tên file.`);
for (const [k, name] of [['partner', 'Tên riêng, địa danh'], ['banned', 'Từ cấm'], ['roadmap', '"AI" / "tối ưu" ngoài S22, T6']]) {
  console.log(`${hits[k].length ? 'FAIL' : 'PASS'}  ${name}: ${hits[k].length}`);
  for (const h of hits[k].slice(0, 40)) console.log('   ', h);
}
process.exit(Object.values(hits).some((h) => h.length) ? 1 : 0);
