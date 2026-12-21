// 12 scenarios. 6 play a tour step (ref). 6 are web-only: they have their own step record, no voice.
// Web-only cards carry only what has a source (UI images v_suco / v_suco_ok, KB). Anything not yet confirmed
// by the product team stays in the presenter notes as [TO VERIFY] and is never shown on the TV.
import { STEPS } from './steps.js';

const byId = Object.fromEntries(STEPS.map((s) => [s.id, s]));

const OWN = [
  {
    id: 'K7', name: 'Xe gặp sự cố', title: 'Xe gặp sự cố', ch: 3, hour: 6.75,
    cam: { t: [0, 1, 0], d: 46, az: 300, el: 26, follow: 'bus' }, cam2: { t: [0, 1, 0], d: 40, az: 330, el: 22, follow: 'bus' },
    bus: { route: 'am', from: [150, 0], to: [132, 0], move: 'out', at: [0, 0.35] }, hazard: true,
    flows: [
      { from: 'bus', to: 'phuHuynh', role: 'ph', t: 0.42, label: 'Phụ huynh' },
      { from: 'bus', to: 'nhaXe', role: 'nx', t: 0.48, label: 'Quản lý xe' },
      { from: 'bus', to: 'dieuhanh', role: 'dh', t: 0.54, label: 'Điều hành' },
    ],
    ui: [{ img: 'v_suco', f: 'phone' }, { img: 'v_suco_ok', f: 'phone', at: 0.6 }],
    card: { what: 'Xe gặp sự cố trên đường', who: 'Phụ huynh, Quản lý xe', next: 'Điều hành theo dõi; nhà xe điều xe thay' },
    roles: ['gs', 'ph', 'nx', 'dh'],
    phao: { say: 'Giám sinh báo sự cố qua app, các bên cùng nhận.', avoid: '[TO VERIFY] chuyển danh sách học sinh sang xe thay trên hệ thống: chưa nói.' },
  },
  {
    id: 'K8', name: 'Lên nhầm xe', title: 'Lên nhầm xe', ch: 3, hour: 6.5,
    cam: { t: [300, 1.5, -3], d: 40, az: 244, el: 22 }, cam2: { t: [300, 1.5, -3], d: 34, az: 266, el: 18 },
    bus: { route: 'am', at: 'chung', door: [[0, 0.9]] },
    crowd: [{ at: [296.8, -6.2], n: 3, c: 'hs', spread: 1.2 }],
    flows: [{ from: 'bus', to: 'dieuhanh', role: 'dh', t: 0.4, label: 'Điều hành' }],
    ui: [{ img: 'v_diemdanh_len', f: 'phone' }],
    card: { what: 'Học sinh lên nhầm xe', who: 'Điều hành', next: 'Giám sinh đối chiếu danh sách chuyến, đưa học sinh về đúng xe' },
    roles: ['hs', 'gs', 'dh'],
    phao: { say: 'Mỗi chuyến có danh sách riêng; giám sinh đối chiếu khi điểm danh.', avoid: '[TO VERIFY] app có tự cảnh báo khi quét nhầm xe không.' },
  },
  {
    id: 'K9', name: 'Xuống sai điểm', title: 'Xuống sai điểm', ch: 5, hour: 17.1,
    cam: { t: [190, 1.5, 14], d: 40, az: 114, el: 20 }, cam2: { t: [190, 1.5, 13], d: 34, az: 94, el: 18 },
    bus: { route: 'pm', at: 'khoi', door: [[0.1, 0.7]] },
    flows: [{ from: 'bus', to: 'nhaMinh', role: 'ph', t: 0.5, label: 'Phụ huynh' }],
    ui: [{ img: 'n_gs_xuong', f: 'phone' }],
    card: { what: 'Học sinh định xuống sai điểm', who: 'Phụ huynh', next: 'Giám sinh đối chiếu điểm trả trên app, giữ học sinh tới đúng điểm' },
    roles: ['hs', 'gs', 'ph'],
    phao: { say: 'Điểm trả của từng em có trên app giám sinh.', avoid: '' },
  },
  {
    id: 'K10', name: 'Phụ huynh đón trực tiếp', title: 'Phụ huynh đón trực tiếp', ch: 5, hour: 15.5,
    cam: { t: [322, 4, -12], d: 40, az: 340, el: 28 }, cam2: { t: [300, 2, 0], d: 90, az: 320, el: 38 },
    bus: { route: 'pm', at: 'school' },
    flows: [{ from: 'nhaMinh', to: 'bus', role: 'gs', t: 0.3, label: 'Giám sinh' }, { from: 'nhaMinh', to: 'dieuhanh', role: 'dh', t: 0.36, label: 'Điều hành' }],
    ui: [{ img: 'n_ph_home', f: 'phone' }],
    card: { what: 'Phụ huynh đón con trực tiếp', who: 'Giám sinh, Điều hành', next: 'Phụ huynh báo trước trên app; xe không chờ ở điểm trả' },
    roles: ['ph', 'gs', 'dh'],
    phao: { say: 'Báo trước trên app để xe không phải chờ.', avoid: '[TO VERIFY] báo nghỉ riêng từng chiều (chỉ chiều về).' },
  },
  {
    id: 'K11', name: 'Chuyến vượt số chỗ', title: 'Chuyến vượt số chỗ', ch: 2, hour: 10.5,
    cam: { t: [300, 0, -10], d: 320, az: 190, el: 50 }, cam2: { t: [300, 0, -10], d: 420, az: 184, el: 54 },
    bus: { route: 'am', at: 'depot' }, trail: { route: 'am', upto: 1, t: [0, 0.4] }, pins: ['an', 'chung', 'binh', 'school'],
    flows: [{ from: 'chung', to: 'dieuhanh', role: 'dh', t: 0.3, label: 'Điều hành' }],
    ui: [{ img: 'u_dangky_theoxe', f: 'screen' }],
    card: { what: 'Một chuyến vượt số chỗ', who: 'Điều hành', next: 'Xếp lại học sinh theo số chỗ của từng xe' },
    roles: ['dh'],
    phao: { say: 'Đăng ký thống kê theo xe nên thấy ngay chuyến nào vượt chỗ.', avoid: 'Không nói hệ thống tự xếp lại.' },
  },
  {
    id: 'K12', name: 'Học sinh mới, đổi điểm đón', title: 'Học sinh mới, đổi điểm đón', ch: 2, hour: 19.0,
    cam: { t: [205, 4, 34], d: 60, az: 160, el: 26 }, cam2: { t: [250, 0, 10], d: 260, az: 186, el: 42 },
    bus: { route: 'am', at: 'depot' },
    flows: [{ from: 'nhaKhoi', to: 'dieuhanh', role: 'dh', t: 0.3, label: 'Điều hành' }, { from: 'dieuhanh', to: 'nhaKhoi', role: 'ph', t: 0.7, label: 'Phụ huynh' }],
    ui: [{ img: 'n_dangky', f: 'screen' }],
    card: { what: 'Học sinh mới hoặc đổi điểm đón', who: 'Điều hành', next: 'Phụ huynh đăng ký qua link; điều hành xếp vào tuyến, chuyến phù hợp' },
    roles: ['ph', 'dh'],
    phao: { say: 'Cùng một link đăng ký, dùng được giữa năm học.', avoid: 'Không hứa thời gian xếp xong.' },
  },
];
for (const s of OWN) s.kind = 'scenario';

export const SCENARIOS = [
  { id: 'K1', name: 'Học sinh nghỉ ốm', ref: 'S09' },
  { id: 'K2', name: 'Không lên xe, chưa báo', ref: 'S11' },
  { id: 'K3', name: 'Tắc đường', ref: 'S12' },
  { id: 'K4', name: 'Trường tan sớm, đổi giờ', ref: 'S17' },
  { id: 'K5', name: 'Học sinh mệt trên xe', ref: 'S18' },
  { id: 'K6', name: 'Chưa có người đón', ref: 'S19' },
  ...OWN.map((s) => ({ id: s.id, name: s.name, own: s })),
].map((k) => ({ ...k, web: !k.ref }));

// The playlist for one scenario: the tour step itself, or the web-only record.
export const scenarioStep = (k) => (k.ref ? byId[k.ref] : k.own);
