// Editable script sheet: every word the web shows or says, one block per record, for anh Quân to edit.
//   node scripts/script-sheet.mjs  ->  ../../01_Brief/Kich_ban_Web_CityBus.md
// After anh edits the .md, the changes are carried back into src/data/* by hand (then npm run scan + npm test),
// and this sheet is regenerated. Codes (S01, K7, T1, truong...) and field labels are the keys: keep them.
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STEPS, CHAPTERS, stepDur } from '../src/data/steps.js';
import { ROLES, ROLE } from '../src/data/roles.js';
import { SCENARIOS } from '../src/data/scenarios.js';
import { SETUP } from '../src/data/setup.js';
import { PLACES } from '../src/data/places.js';
import { hhmm, roles, scene } from './sheet-common.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, '..', '..', '01_Brief', 'Kich_ban_Web_CityBus.md');

const v = (x) => (x == null || x === '' ? '—' : x);
function block(L, s, { kind, dur, extra = [] }) {
  L.push(`#### ${s.id} · ${s.title}`);
  L.push('');
  L.push(`*${[kind, s.hour != null ? `${s.hour0 != null ? `${hhmm(s.hour0)}–` : ''}${hhmm(s.hour)} trong cảnh` : null, dur ? `${dur} s` : null].filter(Boolean).join(' · ')}*`);
  L.push('');
  L.push(`- **Tiêu đề:** ${s.title}`);
  if (s.title2) L.push(`- **Chữ lớn giữa màn:** ${s.title2.big} / **dòng nhỏ:** ${s.title2.small}`);
  L.push(`- **Lời đọc / phụ đề:** ${v(s.text)}`);
  if (s.card) {
    L.push(`- **Thẻ · Việc gì:** ${v(s.card.what)}`);
    L.push(`- **Thẻ · Ai nhận:** ${v(s.card.who)}`);
    L.push(`- **Thẻ · Tiếp theo:** ${v(s.card.next)}`);
  }
  if (s.kw) L.push(`- **Từ khóa lớn:** ${s.kw}`);
  if (s.note?.length) L.push(`- **Dòng nhỏ dưới thẻ:** ${s.note.join(' · ')}`);
  const labels = (s.flows || []).filter((f) => f.label).map((f) => f.label);
  if (labels.length) L.push(`- **Nhãn trên chấm thông tin:** ${labels.join(' · ')}`);
  if (s.eta?.length) L.push(`- **Nhãn giờ trên xe:** ${s.eta.map((e) => e.text).join(' → ')}`);
  if (s.dir?.length) L.push(`- **Thẻ định hướng:** ${s.dir.map(([a, b]) => `${a}: ${b}`).join(' · ')}`);
  if (s.list?.length) L.push(`- **Danh sách "Nền tảng iSchoolBus":** ${s.list.join(' · ')}`);
  if (s.end) L.push('- **Màn kết (cố định trong hud.js):** Xe chung cho học sinh · Dữ liệu chung cho các bên / Đồng hành cùng các em trên đường tới trường / logo Liberal, iSchoolBus');
  for (const e of extra) L.push(e);
  if (s.phao) {
    L.push(`- **Phao · Nói:** ${v(s.phao.say)}`);
    L.push(`- **Phao · Tránh:** ${v(s.phao.avoid)}`);
  }
  L.push(`- *(chỉ xem)* Vai: ${roles(s.roles)} · Ảnh UI: ${(s.ui || []).map((u) => u.img).join(', ') || '—'}`);
  L.push(`- *(chỉ xem)* Hình 3D: ${scene(s)}`);
  L.push('');
}

const L = [];
const total = STEPS.reduce((a, s) => a + stepDur(s), 0);
L.push('# Kịch bản và lời đọc web 3D City SchoolBus (BẢN ĐỂ SỬA · NỘI BỘ)');
L.push('');
L.push(`**Sinh ngày:** ${new Date().toLocaleDateString('vi-VN')} từ \`06_Web/app/src/data/*\` bằng \`node scripts/script-sheet.mjs\`. Đây là đúng chữ đang chạy trên TV và bảng điều khiển.`);
L.push('');
L.push('## Cách sửa');
L.push('');
L.push('- Sửa thẳng chữ sau dấu hai chấm. Giữ nguyên mã (S01, K7, T1…) và tên mục in đậm để em đối chiếu.');
L.push('- Muốn bỏ một dòng: thay chữ bằng `—`. Muốn thêm ý: viết thêm dòng `- **Ghi chú anh:** …` ngay trong khối đó.');
L.push('- Dòng *(chỉ xem)* là mô tả hình 3D và vai, để anh biết chữ nằm trên cảnh nào. Muốn đổi cảnh thì ghi vào "Ghi chú anh".');
L.push('- Sửa xong anh báo em: em đưa vào `src/data/*`, chạy quét bảo mật + từ cấm (`npm run scan`) và bộ test, rồi sinh lại file này.');
L.push('');
L.push('**Lưu ý trước khi sửa**');
L.push('');
L.push('- **Lời đọc S01–S24 đang có giọng** (`public/vo/Sxx.wav`, dùng chung với phim). Sửa lời đọc bước nào thì bước đó phải thu giọng lại (Gemini TTS, giọng Erinome miền Bắc) và phim cũng lệch theo, trừ khi anh chỉ muốn đổi phụ đề. Thời lượng mỗi bước = độ dài giọng + 2,2 s.');
L.push('- Tình huống K7–K12 và Thiết lập T1–T6 **không có giọng**: sửa thoải mái, thời lượng tự tính theo số chữ.');
L.push('- Chữ trên TV: không tên địa danh, không tên đơn vị/đối tác, không số liệu dự án. Khuôn mặt và Tap Card luôn kèm "(tùy chọn)". Lợi ích viết "góp phần / hướng tới". "AI", "tối ưu" chỉ ở S22 và T6 (thế mạnh thuật toán & AI tối ưu tuyến). Mục `[TO VERIFY]` chỉ để trong Phao, không lên TV.');
L.push('- Từ không dùng: hàng đầu, đột phá, tốt nhất, số 1, vượt trội, triệt để, tuyệt đối, 100%, duy nhất, then chốt, tự hào, độc quyền.');
L.push('');
L.push(`**Tổng thời lượng Quy trình:** ${Math.floor(total / 60)} phút ${Math.round(total % 60)} giây · 6 chương · 24 bước.`);
L.push('');

L.push('## A. Quy trình: 24 bước (có giọng đọc)');
L.push('');
for (const ch of CHAPTERS) {
  const list = STEPS.filter((s) => s.ch === ch.id);
  const d = list.reduce((a, s) => a + stepDur(s), 0);
  L.push(`### Chương ${ch.id}. ${ch.name} *(${Math.round(d)} s)*`);
  L.push('');
  L.push(`- **Tên chương:** ${ch.name}`);
  L.push('');
  for (const s of list) block(L, s, { kind: `Chương ${ch.id}`, dur: stepDur(s) });
}

L.push('## B. Tình huống: 12 tình huống');
L.push('');
L.push('K1–K6 phát lại một bước của Quy trình (sửa chữ ở bước đó trong mục A). K7–K12 chỉ có trên web, không giọng đọc.');
L.push('');
L.push('| Mã | Tên trên nút | Phát bước |');
L.push('|---|---|---|');
for (const k of SCENARIOS) L.push(`| ${k.id} | ${k.name} | ${k.ref || 'riêng (bên dưới)'} |`);
L.push('');
for (const k of SCENARIOS.filter((k) => k.own)) {
  const s = k.own;
  block(L, s, { kind: 'Tình huống chỉ trên web', dur: stepDur(s), extra: s.name !== s.title ? [`- **Tên trên nút:** ${s.name}`] : [] });
}

L.push('## C. Thiết lập đầu năm học: 6 bước (không giọng đọc)');
L.push('');
for (const s of SETUP) block(L, s, { kind: 'Thiết lập', dur: stepDur(s) });

L.push('## D. Theo vai: 7 vai');
L.push('');
L.push('Mỗi vai có một dòng mô tả hiện trên TV khi chọn vai.');
L.push('');
for (const r of ROLES) L.push(`- **${r.id} · ${r.name}:** ${r.line}`);
L.push('');

L.push('## E. Khám phá: 7 điểm bấm trên bản đồ');
L.push('');
for (const [id, p] of Object.entries(PLACES)) {
  L.push(`- **${id} · Tên:** ${p.name}`);
  L.push(`  - **Mô tả:** ${p.text}`);
  L.push(`  - *(chỉ xem)* Mở các bước: ${p.steps.join(', ')}`);
}
L.push('');

writeFileSync(OUT, L.join('\n'), 'utf8');
console.log(`wrote ${OUT} (${L.length} lines)`);
