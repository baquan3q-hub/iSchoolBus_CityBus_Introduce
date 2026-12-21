// Narration S01–S24 with Gemini TTS (free tier of the Gemini API), from the approved step texts in src/data/steps.js.
//   npm run tts -- --sample                     S02 + S16 in 4 voices -> ../vo_samples/ (+ index.html to listen)
//   npm run tts -- --voice Sulafat              all 24 clips -> public/vo/Sxx.wav, then the VO durations in steps.js
//   npm run tts -- --voice Sulafat --only S03,S16   re-record some clips
// Key: GEMINI_API_KEY in .env.local (git-ignored) or in the environment. Never printed.
// Each clip: Gemini WAV 24 kHz -> silence trimmed at both ends -> two-pass loudness to -16 LUFS -> 48 kHz mono WAV.
// The VieNeu clips are kept once in ../vo_vieneu_bak/ before the first overwrite. Raw replies stay in ../vo_gemini_raw/.
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, copyFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { STEPS } from '../src/data/steps.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const has = (k) => argv.includes(k);
const opt = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : argv[i + 1]; };
const MODEL = opt('--model', 'gemini-3.8-flash-tts');
const STYLE = opt('--style', 'Giọng miền Bắc, giọng Hà Nội chuẩn như phát thanh viên truyền hình. Thuyết minh giới thiệu sản phẩm, nghiêm túc và đáng tin cậy. Tốc độ vừa phải, đều, không vội. Phát âm rõ từng chữ, đúng dấu thanh, phân biệt rõ hỏi và ngã. Ngắt nghỉ tự nhiên theo dấu câu, chỉ nhấn giọng ở từ khóa quan trọng.');

// voices offered for the sample (names from the Gemini prebuilt list)
const NOTES = { Sulafat: 'nữ, ấm', Despina: 'nữ, mượt', Charon: 'nam, rõ ràng', Algieba: 'nam, mượt', Laomedeia: 'nữ, sôi nổi', Zephyr: 'nữ, sáng', Puck: 'nam, sôi nổi', Sadachbia: 'nam, năng động', Kore: 'nữ, chắc giọng', Erinome: 'nữ, rõ ràng', Iapetus: 'nam, rõ ràng', Schedar: 'nam, đều giọng' };
const SAMPLE_VOICES = (opt('--voices', null)?.split(',') || ['Laomedeia', 'Zephyr', 'Puck', 'Sadachbia']).map((v) => [v, NOTES[v] || '']);
const SAMPLE_STEPS = ['S02', 'S16'];
// how a word is spoken when the voice gets it wrong (the screen keeps the written form); filled after listening
// pronunciation fixes, spoken text only (on-screen text unchanged). Extra pairs: --say 'A=B;C=D'
const SAY = Object.fromEntries((opt('--say', 'Liberal=Li-be-ral') || '').split(';').filter(Boolean).map((p) => p.split('=')));

function apiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const f = resolve(ROOT, '.env.local');
  if (existsSync(f)) { const m = /^\s*GEMINI_API_KEY\s*=\s*"?([^"\r\n]+)"?/m.exec(readFileSync(f, 'utf8')); if (m) return m[1].trim(); }
  console.error('Chưa có GEMINI_API_KEY: dán key vào 06_Web/app/.env.local dạng GEMINI_API_KEY=...'); process.exit(2);
}
const KEY = apiKey();

const spoken = (text) => Object.entries(SAY).reduce((t, [a, b]) => t.split(a).join(b), text);

// find the audio in the reply: Interactions API (steps[].content[].data) or generateContent (inlineData.data)
function findAudio(o) {
  if (!o || typeof o !== 'object') return null;
  if (typeof o.data === 'string' && o.data.length > 1000) return { b64: o.data, mime: o.mime_type || o.mimeType || '' };
  for (const v of Object.values(o)) { const r = findAudio(v); if (r) return r; }
  return null;
}
// raw 16-bit mono PCM -> WAV
function wav(pcm, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

async function tts(text, voice) {
  const body = {
    model: MODEL,
    input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: STYLE }] }] }],
    response_format: { type: 'audio' },
    generation_config: { speech_config: [{ voice }] },
  };
  for (let attempt = 1; ; attempt++) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST', headers: { 'x-goog-api-key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (r.ok) {
      const a = findAudio(await r.json());
      if (!a) throw new Error('reply has no audio');
      const buf = Buffer.from(a.b64, 'base64');
      return buf.subarray(0, 4).toString() === 'RIFF' ? buf : wav(buf, +(/rate=(\d+)/.exec(a.mime)?.[1] || 24000));
    }
    const msg = (await r.text()).slice(0, 400);
    if ((r.status === 429 || r.status >= 500) && attempt < 6) {
      const wait = Math.min(90, 10 * attempt);
      console.log(`  ${r.status}, thử lại sau ${wait} s`); await new Promise((res) => setTimeout(res, wait * 1000)); continue;
    }
    throw new Error(`HTTP ${r.status}: ${msg}`);
  }
}

const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse';
const run = (args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-y', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${(r.stderr || '').slice(-400)}`);
  return r.stderr || ''; // ffmpeg reports on stderr
};
function finish(raw, out) {
  // pass 1 measures, pass 2 applies a linear gain to -16 LUFS (short clips: no pumping)
  const rep = run(['-i', raw, '-af', `${TRIM},loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json`, '-f', 'null', '-']);
  const j = JSON.parse(rep.slice(rep.lastIndexOf('{'), rep.lastIndexOf('}') + 1));
  const ln = `loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
  run(['-loglevel', 'error', '-i', raw, '-af', `${TRIM},${ln}`, '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', out]);
}
const dur = (f) => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim();

const byId = Object.fromEntries(STEPS.map((s) => [s.id, s]));

if (has('--sample')) {
  const dir = resolve(ROOT, opt('--dir', '../vo_samples')); mkdirSync(dir, { recursive: true });
  const rows = [];
  for (const [voice, note] of SAMPLE_VOICES) {
    const cells = [];
    for (const id of SAMPLE_STEPS) {
      const raw = resolve(dir, `_raw_${voice}_${id}.wav`), out = resolve(dir, `${voice}_${id}.wav`);
      console.log(`mẫu ${voice} ${id}`);
      writeFileSync(raw, await tts(spoken(byId[id].text), voice));
      finish(raw, out);
      // audio embedded (mp3 data URI): the page also plays when opened straight from disk
      run(['-loglevel', 'error', '-i', out, '-c:a', 'libmp3lame', '-b:a', '128k', out.replace(/\.wav$/, '.mp3')]);
      const uri = `data:audio/mpeg;base64,${readFileSync(out.replace(/\.wav$/, '.mp3')).toString('base64')}`;
      cells.push(`<td><audio controls preload="auto" src="${uri}"></audio><div class="d">${dur(out).toFixed(1)} s</div></td>`);
    }
    rows.push(`<tr><th>${voice}<small>${note}</small></th>${cells.join('')}</tr>`);
  }
  writeFileSync(resolve(dir, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Nghe mẫu giọng City SchoolBus</title>
<style>body{font:16px Segoe UI,Arial;background:#f4f6fb;color:#1b2140;margin:32px}h1{font-size:22px}table{border-collapse:collapse;background:#fff}
td,th{border:1px solid #d9deea;padding:12px 16px;text-align:left;vertical-align:top}th small{display:block;font-weight:400;color:#667}
.t{max-width:420px;font-size:14px;color:#445}.d{font-size:12px;color:#889;margin-top:4px}</style>
<h1>Nghe mẫu giọng đọc (Gemini TTS)</h1><p>Mỗi giọng đọc 2 câu trong kịch bản. Anh chọn một giọng để thu cả 24 đoạn.</p>
<table><tr><th>Giọng</th>${SAMPLE_STEPS.map((id) => `<th>${id}<div class="t">${byId[id].text}</div></th>`).join('')}</tr>${rows.join('')}</table>`, 'utf8');
  console.log(`xong: ${dir}\\index.html`);
  process.exit(0);
}

const voice = opt('--voice', null);
if (!voice) { console.error('Dùng --sample hoặc --voice <Tên>'); process.exit(2); }
const only = opt('--only', null)?.split(',');
const list = STEPS.filter((s) => s.vo && (!only || only.includes(s.id)));
const VO_DIR = resolve(ROOT, 'public/vo'), BAK = resolve(ROOT, '../vo_vieneu_bak'), RAW = resolve(ROOT, '../vo_gemini_raw');
mkdirSync(RAW, { recursive: true });
if (!existsSync(BAK)) { mkdirSync(BAK, { recursive: true }); for (const f of readdirSync(VO_DIR)) copyFileSync(resolve(VO_DIR, f), resolve(BAK, f)); console.log(`đã sao lưu giọng cũ -> ${BAK}`); }

for (const s of list) {
  const raw = resolve(RAW, `${s.vo}.wav`);
  console.log(`${s.vo} (${voice})`);
  writeFileSync(raw, await tts(spoken(s.text), voice));
  finish(raw, resolve(VO_DIR, `${s.vo}.wav`));
  // the web plays a small MP3 copy (the WAV stays for the exported film's mix)
  run(['-loglevel', 'error', '-i', resolve(VO_DIR, `${s.vo}.wav`), '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '96k', resolve(VO_DIR, `${s.vo}.mp3`)]);
}

// durations -> the VO table in steps.js (step length and subtitles follow)
const stepsFile = resolve(ROOT, 'src/data/steps.js');
const src = readFileSync(stepsFile, 'utf8');
const m = /const VO = \{([\s\S]*?)\};/.exec(src);
const vo = Object.fromEntries([...m[1].matchAll(/(S\d\d):\s*([\d.]+)/g)].map((x) => [x[1], +x[2]]));
for (const s of list) vo[s.vo] = Math.round(dur(resolve(VO_DIR, `${s.vo}.wav`)) * 100) / 100;
const ids = Object.keys(vo).sort();
const body = ids.map((k, i) => `${k}: ${vo[k]}${i < ids.length - 1 ? ',' : ''}${i === 11 ? '\n ' : ''}`).join(' ');
writeFileSync(stepsFile, src.replace(m[0], `const VO = { ${body} };`), 'utf8');
console.log('VO:', ids.map((k) => `${k} ${vo[k]}`).join(', '));
