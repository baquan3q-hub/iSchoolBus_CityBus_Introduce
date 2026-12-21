// W0 content document, generated from src/data/* so the doc and the TV never drift apart.
//   node scripts/content-doc.mjs  ->  ../../01_Brief/Web_quy_trinh_CityBus.md
// Edit the text in src/data/*, then run this again. Do not edit the .md by hand.
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STEPS, CHAPTERS, stepDur } from '../src/data/steps.js';
import { ROLES, ROLE, stepsForRole } from '../src/data/roles.js';
import { SCENARIOS, scenarioStep } from '../src/data/scenarios.js';
import { SETUP } from '../src/data/setup.js';
import { PLACES } from '../src/data/places.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, '..', '..', '01_Brief', 'Web_quy_trinh_CityBus.md');

const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const sec = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const cell = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\n/g, ' ');
const roles = (r) => (r || []).map((id) => ROLE[id]?.name || id).join(', ');
const imgs = (s) => (s.ui || []).map((u) => `\`${u.img}\``).join(', ') || '—';
const toVerify = [];
const scan = (where, s) => {
  for (const v of [s.phao?.say, s.phao?.avoid, s.text, ...(s.note || [])]) if (v && v.includes('[TO VERIFY]')) toVerify.push([where, v]);
};

const total = STEPS.reduce((a, s) => a + stepDur(s), 0);
const L = [];
L.push('# Web 3D City Bus: nội dung W0 (NỘI BỘ)');
L.push('');
L.push(`**Ngày sinh tài liệu:** ${new Date().toLocaleDateString('vi-VN')} · **Nguồn:** \`06_Web/app/src/data/*\` (sinh bằng \`node scripts/content-doc.mjs\`, không sửa tay) · **Đối chiếu claim:** \`01_Brief/Claim_check_CityBus.md\``);
L.push('');
L.push('Tài liệu cho người đứng gian và người duyệt nội dung. Chữ ở đây là chữ đang chạy trên TV. Muốn sửa câu chữ: sửa trong `src/data/*`, chạy lại script.');
L.push('');
L.push('**Nhãn:** `[CONFIRMED]` có ảnh UI thật hoặc registry ✅ · `[INTERNAL]` định hướng nội bộ (chỉ S22, T6) · `[INFERRED]` lợi ích đô thị, chỉ viết "góp phần / hướng tới" · `[TO VERIFY]` chỉ nằm trong phao, không lên TV.');
L.push('');
L.push('## 1. Cách chạy trên gian');
L.push('');
L.push('- Laptop nối TV qua HDMI. Chạy `booth/START_BOOTH.bat`: mở hai cửa sổ Edge, **TV** (`display.html`, toàn màn hình trên TV) và **Bảng điều khiển** (`control.html`, trên laptop). Hai cửa sổ đồng bộ qua BroadcastChannel, chạy offline.');
L.push('- Không ai chạm 60 giây: TV tự về chế độ Quy trình và chạy lại.');
L.push('- Phím trên TV: `Space` dừng/chạy · `←/→` bước trước/sau · `1–6` nhảy chương · `F` toàn màn hình · `H` ẩn HUD · `M` tắt tiếng · `R` về Quy trình.');
L.push('');
L.push('| Chế độ | Dùng khi | Nội dung |');
L.push('|---|---|---|');
L.push(`| Quy trình | Mặc định, khách đứng xem | ${CHAPTERS.length} chương, ${STEPS.length} bước, khoảng ${sec(total)} một vòng |`);
L.push(`| Khám phá | Khách hỏi về một nơi | ${Object.keys(PLACES).length} điểm: ${Object.values(PLACES).map((p) => p.name).join(', ')} |`);
L.push(`| Theo vai | Khách là phụ huynh, nhà trường, nhà xe… | ${ROLES.length} vai, mỗi vai lọc các bước có vai đó |`);
L.push(`| Tình huống | Khách hỏi "nếu… thì sao" | ${SCENARIOS.length} tình huống: ${SCENARIOS.filter((k) => !k.web).length} dùng lại bước tour, ${SCENARIOS.filter((k) => k.web).length} chỉ có trên web (không lời đọc) |`);
L.push(`| Thiết lập | Khách hỏi triển khai thế nào | ${SETUP.length} bước chuẩn bị trước năm học (không lời đọc) |`);
L.push('');

L.push('## 2. Sáu chương');
L.push('');
L.push('| Chương | Bước | Thời lượng |');
L.push('|---|---|---|');
for (const c of CHAPTERS) {
  const ss = STEPS.filter((s) => s.ch === c.id);
  L.push(`| ${c.id}. ${c.name} | ${ss[0].id}–${ss[ss.length - 1].id} (${ss.length}) | ${sec(ss.reduce((a, s) => a + stepDur(s), 0))} |`);
}
L.push('');

L.push(`## 3. Hai mươi bốn bước (chế độ Quy trình)`);
L.push('');
L.push('Thẻ ba dòng trên TV: **Chuyện gì xảy ra** · **Ai được báo** · **Ai làm tiếp**. "Lời" là phụ đề và lời đọc.');
for (const c of CHAPTERS) {
  L.push('');
  L.push(`### Chương ${c.id}. ${c.name}`);
  for (const s of STEPS.filter((x) => x.ch === c.id)) {
    scan(s.id, s);
    L.push('');
    L.push(`#### ${s.id} · ${s.title}  _(${s.hour0 != null ? `${hhmm(s.hour0)}–` : ''}${hhmm(s.hour ?? 9.5)} · ${stepDur(s)} s)_`);
    L.push('');
    if (s.card) L.push(`- **Thẻ:** ${s.card.what} · ${s.card.who} · ${s.card.next}`);
    if (s.kw) L.push(`- **Từ khóa lớn:** ${s.kw}`);
    if (s.text) L.push(`- **Lời:** ${s.text}`);
    for (const n of s.note || []) L.push(`- **Dòng nhỏ:** ${n}`);
    L.push(`- **Ảnh UI:** ${imgs(s)} · **Vai:** ${roles(s.roles)}`);
    if (s.phao?.say) L.push(`- **Phao, nên nói:** ${s.phao.say}`);
    if (s.phao?.avoid) L.push(`- **Phao, tránh:** ${s.phao.avoid}`);
  }
}
L.push('');

L.push('## 4. Mười hai tình huống');
L.push('');
L.push('| # | Tình huống | Loại | Thẻ (chuyện gì · ai được báo · ai làm tiếp) | Phao |');
L.push('|---|---|---|---|---|');
for (const k of SCENARIOS) {
  const s = scenarioStep(k);
  if (k.web) scan(k.id, s);
  const phao = [s.phao?.say, s.phao?.avoid].filter(Boolean).join(' / ');
  L.push(`| ${k.id} | ${cell(k.name)} | ${k.web ? 'Chỉ trên web' : `Bước ${k.ref}`} | ${cell(s.card ? `${s.card.what} · ${s.card.who} · ${s.card.next}` : '')} | ${cell(phao)} |`);
}
L.push('');
L.push('Sáu tình huống "Chỉ trên web" chỉ dùng ảnh UI có nguồn (`v_suco`, `v_suco_ok`, `v_diemdanh_len`, `n_gs_xuong`, `n_ph_home`, `u_dangky_theoxe`, `n_dangky`). Chi tiết chưa xác minh nằm ở cột Phao, không lên TV.');
L.push('');

L.push('## 5. Bảy vai (chế độ Theo vai)');
L.push('');
L.push('| Vai | Màu | Một câu | Các bước |');
L.push('|---|---|---|---|');
for (const r of ROLES) {
  const ss = stepsForRole(r.id);
  L.push(`| ${r.name} | \`${r.color}\` | ${cell(r.line)} | ${ss.length}: ${ss.map((s) => s.id).join(' ')} |`);
}
L.push('');

L.push('## 6. Sáu bước thiết lập (chế độ Thiết lập)');
L.push('');
L.push('| # | Bước | Lời trên màn | Thẻ | Ảnh UI | Vai |');
L.push('|---|---|---|---|---|---|');
for (const s of SETUP) {
  scan(s.id, s);
  const note = (s.note || []).length ? ` _(${s.note.join('; ')})_` : '';
  L.push(`| ${s.id} | ${cell(s.title)} | ${cell(s.text)}${cell(note)} | ${cell(`${s.card.what} · ${s.card.who} · ${s.card.next}`)} | ${imgs(s)} | ${roles(s.roles)} |`);
}
L.push('');
L.push('T6 có dòng nhỏ "Định hướng: thuật toán & AI hỗ trợ" `[INTERNAL]`, roadmap `EP-ISB-AI-01`: đặt tách khỏi phần đang chạy, không trình bày như năng lực hiện có.');
L.push('');

L.push('## 7. Bảy điểm Khám phá');
L.push('');
L.push('| Điểm | Chữ trên TV | Bước liên quan |');
L.push('|---|---|---|');
for (const p of Object.values(PLACES)) L.push(`| ${p.name} | ${cell(p.text)} | ${(p.steps || []).join(' ')} |`);
L.push('');

L.push('## 8. Mục [TO VERIFY] (chỉ trong phao, không lên TV)');
L.push('');
L.push('| Ở đâu | Nội dung |');
L.push('|---|---|');
for (const [w, v] of toVerify) L.push(`| ${w} | ${cell(v)} |`);
L.push('');

L.push('## 9. Bốn câu hỏi cho đội sản phẩm');
L.push('');
L.push('1. Khi phụ huynh báo nghỉ xe, nhà trường có thấy trên SchoolCare không? Có thì thêm lại "nhà trường" vào S09.');
L.push('2. Khi điều hành đổi giờ dự kiến, app phụ huynh có hiện giờ mới hoặc gửi thông báo không? Có thì S16 viết được "phụ huynh nhận giờ mới".');
L.push('3. "Ghi chú" của giám sinh (ví dụ học sinh mệt) gửi tới ai? Câu trả lời quyết định lời S18.');
L.push('4. Báo sự cố có tới nhà trường không, hay chỉ phụ huynh và quản lý xe như chữ trên app? Ảnh hưởng S12 và K7.');
L.push('');
L.push('Thêm cho 6 tình huống chỉ trên web: K7 chuyển danh sách sang xe thay, K8 app có cảnh báo quét nhầm xe, K10 báo nghỉ riêng chiều về.');
L.push('');

L.push('## 10. Quy tắc chữ trên TV');
L.push('');
L.push('- Không địa danh, không tên cơ quan hay doanh nghiệp, không số liệu dự án. Nhãn chung: Trường, Điểm đón chung, Tuyến xe, Trung tâm điều hành.');
L.push('- Khuôn mặt, Tap Card luôn kèm "(tùy chọn)". Xếp tuyến viết "Xếp tuyến theo nhu cầu thực tế". "AI", "tối ưu" chỉ ở S22 và T6.');
L.push('- Lợi ích đô thị chỉ viết "góp phần / hướng tới". Xe trên web không gắn logo (chốt 18/12).');
L.push('- Ảnh UI chỉ lấy từ bộ đã che `public/ui/`. Không dùng `_raw_frames`, `_sheets`, ảnh có khuôn mặt hoặc số tiền.');
L.push('');

writeFileSync(OUT, L.join('\n'), 'utf8');
console.log('wrote', OUT, `(${STEPS.length} steps, ${SCENARIOS.length} scenarios, ${SETUP.length} setup, ${toVerify.length} TO VERIFY)`);
