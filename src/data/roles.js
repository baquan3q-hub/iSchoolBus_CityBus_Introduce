// 7 roles. Colour = the info-flow colour, the people colour and the legend colour.
import { STEPS } from './steps.js';

export const ROLES = [
  { id: 'ph', name: 'Phụ huynh', color: '#F2994A', line: 'Đăng ký, báo nghỉ, nhận thông báo lên và xuống xe.' },
  { id: 'hs', name: 'Học sinh', color: '#F2C94C', line: 'Đi chung một tuyến, lên xuống xe được điểm danh.' },
  { id: 'gs', name: 'Giám sinh / Tài xế', color: '#27AE60', line: 'Điểm danh trên app, báo sự cố, bàn giao học sinh.' },
  { id: 'tr', name: 'Nhà trường', color: '#1A73E8', line: 'Gửi link đăng ký, bàn giao, theo dõi trên SchoolCare.' },
  { id: 'nx', name: 'Nhà xe', color: '#8E44AD', line: 'Quản lý xe, đối soát chuyến, GPS và điểm danh.' },
  { id: 'dh', name: 'Điều hành', color: '#16A085', line: 'Một bảng chung cho mọi chuyến xe; đổi giờ, theo dõi, hỗ trợ.' },
  { id: 'cq', name: 'Cơ quan quản lý', color: '#9AA3B5', line: 'Xem dữ liệu chung để rà soát tuyến và mở rộng dịch vụ.' },
];

export const ROLE = Object.fromEntries(ROLES.map((r) => [r.id, r]));

// Theo vai: the tour steps in which a role takes part (same order as the tour).
export const stepsForRole = (id) => STEPS.filter((s) => s.roles?.includes(id));
