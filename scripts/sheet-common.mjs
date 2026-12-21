// Shared by script-sheet.mjs (.md) and script-docx.mjs (.docx): names for stops and places, and one line describing the 3D picture.
import { ROLE } from '../src/data/roles.js';
import { PLACES } from '../src/data/places.js';

export const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
export const roles = (r) => (r || []).map((id) => ROLE[id]?.name || id).join(', ') || '—';
const STOP = {
  depot: 'Bãi xe', exit: 'cổng bãi xe', an: 'điểm nhà An', chung: 'Điểm đón chung', binh: 'điểm nhà Bình', school: 'Trường',
  jam0: 'đoạn tắc', jam1: 'đoạn tắc', uturn: 'chỗ quay đầu', back: 'đường về', ha0: 'đoạn đường về', ha1: 'đoạn đường về',
  khoi: 'điểm nhà Khôi', minh: 'điểm nhà Minh', home: 'gần bãi xe', door: 'cửa xe',
};
const PLACE = { ...Object.fromEntries(Object.entries(PLACES).map(([k, v]) => [k, v.name])),
  bus: 'xe', nhaBinh: 'nhà Bình', nhaKhoi: 'nhà Khôi', nhaHa: 'nhà Hà', nhaXe: 'Nhà xe', coQuan: 'Cơ quan quản lý', phuHuynh: 'Phụ huynh' };
export const where = (p) => (typeof p === 'string' ? STOP[p] || PLACE[p] || p : 'giữa đường');

// One line describing the 3D picture, so the reader knows what the words sit on. Read-only.
export function scene(s) {
  const out = [];
  const b = s.bus;
  if (b) {
    const shift = b.route === 'pm' ? 'chiều' : 'sáng';
    if (b.inside) out.push(`trong xe (ca ${shift})`);
    else if (b.from || b.to) { const a = where(b.from), z = where(b.to); out.push(a === z ? `xe ca ${shift} chạy dọc đại lộ` : `xe ca ${shift} chạy ${a} → ${z}`); }
    else if (b.at) out.push(`xe đứng ở ${where(b.at)}`);
    if (b.door) out.push('mở cửa');
  }
  if (s.walk?.length) out.push(`người đi bộ: ${s.walk.map((w) => `${ROLE[w.c]?.name || w.c} ${where(w.from)} → ${where(w.to)}`).join('; ')}`);
  if (s.crowd?.length) out.push(`người đứng: ${s.crowd.map((c) => `${c.n} ${ROLE[c.c]?.name || c.c}`).join(', ')}`);
  if (s.flows?.length) out.push(`luồng thông tin: ${s.flows.map((f) => `${where(f.from)} → ${where(f.to)}`).join('; ')}`);
  if (s.trail) out.push(s.trail.dashed ? 'vẽ tuyến nét đứt' : 'vẽ vệt tuyến');
  if (s.traffic) out.push({ busy: 'đường đông xe', jam: 'tắc đường' }[s.traffic] || s.traffic);
  if (s.hazard) out.push('đèn cảnh báo trên xe');
  return out.join(' · ') || '—';
}

