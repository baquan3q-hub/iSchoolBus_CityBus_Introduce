// Word copy of the script sheet, for review by people who edit in Word (track changes or the "Sửa thành" column).
//   node scripts/script-docx.mjs  ->  ../../01_Brief/Kich_ban_Loi_doc_Man_hinh_CityBus_<date>.docx
// Same source as script-sheet.mjs (src/data/*). Node collects the words, scripts/script_docx.py lays out the .docx
// (python-docx). Edits that come back are carried into src/data/* by hand, then npm run scan + npm test.
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { STEPS, CHAPTERS, stepDur } from '../src/data/steps.js';
import { ROLES } from '../src/data/roles.js';
import { SCENARIOS } from '../src/data/scenarios.js';
import { SETUP } from '../src/data/setup.js';
import { PLACES } from '../src/data/places.js';
import { hhmm, roles, scene } from './sheet-common.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const day = new Date();
const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
const OUT = resolve(ROOT, '..', '..', '01_Brief', `Kich_ban_Loi_doc_Man_hinh_CityBus_${iso}.docx`);
const JSON_OUT = resolve(ROOT, 'scripts', 'out', 'script-docx.json');

const mmss = (s) => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };

// Rows a reader sees on screen, in the order they appear. [label, text, kind]; kind: vo | screen | phao | view
function rows(s) {
  const r = [];
  if (s.text) r.push(['Lời đọc (giọng + phụ đề)', s.text, s.vo ? 'vo' : 'screen']);
  r.push(['Tiêu đề bước (góc màn hình)', s.title, 'screen']);
  if (s.name && s.name !== s.title) r.push(['Tên trên nút bảng điều khiển', s.name, 'screen']);
  if (s.title2) r.push(['Chữ lớn giữa màn', `${s.title2.big}\n${s.title2.small}`, 'screen']);
  if (s.card) {
    r.push(['Thẻ · Chuyện gì xảy ra', s.card.what, 'screen']);
    r.push(['Thẻ · Ai được báo', s.card.who, 'screen']);
    r.push(['Thẻ · Ai làm tiếp', s.card.next, 'screen']);
  }
  if (s.kw) r.push(['Từ khóa lớn', [].concat(s.kw).join(' · '), 'screen']);
  if (s.note?.length) r.push(['Dòng nhỏ dưới thẻ', s.note.join('\n'), 'screen']);
  const labels = (s.flows || []).filter((f) => f.label).map((f) => f.label);
  if (labels.length) r.push(['Nhãn trên chấm thông tin', labels.join(' · '), 'screen']);
  if (s.eta?.length) r.push(['Nhãn giờ trên xe', s.eta.map((e) => e.text).join(' → '), 'screen']);
  if (s.dir?.length) r.push(['Ba ô thông tin', s.dir.map(([a, b]) => `${a}: ${b}`).join('\n'), 'screen']);
  if (s.list?.length) r.push(['Danh sách "Nền tảng iSchoolBus"', s.list.join('\n'), 'screen']);
  if (s.end) r.push(['Màn kết (chữ cố định)', 'Xe chung cho học sinh · Dữ liệu chung cho các bên\nĐồng hành cùng các em trên đường tới trường\nLogo Liberal, iSchoolBus', 'screen']);
  if (s.ui?.length) r.push(['Ảnh giao diện kèm chú thích', `Chú thích: "Ảnh hệ thống đang chạy · đã ẩn thông tin"\nẢnh: ${s.ui.map((u) => u.img).join(', ')}`, 'view']);
  if (s.phao) {
    r.push(['Phao · Người đứng gian nói', s.phao.say, 'phao']);
    r.push(['Phao · Tránh nói', s.phao.avoid, 'phao']);
  }
  r.push(['Hình 3D (chỉ xem)', scene(s), 'view']);
  r.push(['Vai có mặt (chỉ xem)', roles(s.roles), 'view']);
  return r;
}

let t = 0;
const tour = CHAPTERS.map((c) => ({
  id: c.id,
  name: c.name,
  steps: STEPS.filter((s) => s.ch === c.id).map((s) => {
    const d = stepDur(s);
    const o = { id: s.id, title: s.title, start: mmss(t), end: mmss(t + d), dur: d,
      hour: s.hour != null ? `${s.hour0 != null ? `${hhmm(s.hour0)}–` : ''}${hhmm(s.hour)}` : '', vo: s.text || '', rows: rows(s) };
    t += d;
    return o;
  }),
}));

const data = {
  date: day.toLocaleDateString('vi-VN'),
  total: mmss(t),
  tour,
  scenarios: SCENARIOS.map((k) => ({ id: k.id, name: k.name, ref: k.ref || '' })),
  own: SCENARIOS.filter((k) => k.own).map((k) => ({ id: k.own.id, title: k.own.title, dur: stepDur(k.own), rows: rows(k.own) })),
  setup: SETUP.map((s) => ({ id: s.id, title: s.title, dur: stepDur(s), rows: rows(s) })),
  roles: ROLES.map((r) => ({ id: r.id, name: r.name, line: r.line })),
  places: Object.entries(PLACES).map(([id, p]) => ({ id, name: p.name, text: p.text, steps: p.steps.join(', ') })),
};

mkdirSync(dirname(JSON_OUT), { recursive: true });
writeFileSync(JSON_OUT, JSON.stringify(data), 'utf8');
execFileSync('python', [resolve(ROOT, 'scripts', 'script_docx.py'), JSON_OUT, OUT], { stdio: 'inherit' });
