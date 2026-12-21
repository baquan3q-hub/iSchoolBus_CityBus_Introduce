// Tour "Quy trình": 6 chapters, 24 steps. One record per step; the 3D state is a pure function of (step, progress).
// Text follows the approved script v2.2 and 01_Brief/Claim_check_CityBus.md. Labels stay generic: no place names, no project numbers.
//
// Record fields
//   cam / cam2   camera pose at the start / end of the step {t:[x,y,z], d, az, el}; az 0 = camera south of the target.
//                follow:'bus' makes t an offset from the bus.
//   bus          {route:'am'|'pm', from, to, move:'io'|'in'|'out'|'lin', at:[p0,p1], door:[[p0,p1]], inside:bool}
//                from/to: stop name (data/places.js STOPS) or [x,z]. at = progress window of the move.
//   flows        [{from, to, role, t, label?, chip:'to'|'from'}] info dots between places ('bus' = the bus).
//   crowd        [{at:[x,z], n, c:role, spread}] people standing.
//   walk         [{c, from, to, via:[[x,z]...], t:[p0,p1], n, spread, hideAt}] people moving along from -> via -> to
//                ('door' = the bus door); the free end is spread over a disc of radius `spread` (default 1).
//   trail        {route, upto:'bus'|1, t:[p0,p1], dashed}; pins: stop pins; eta: label over the bus.
//   card         {what, who, next}; kw: big keyword; ui: [{img, f:'phone'|'screen'}]; note: small lines under the card.
//   text         narration (subtitles); vo: clip id; dur: override (s); phao: presenter notes {say, avoid}.
//   roles        roles in this step (Theo vai): ph hs gs tr nx dh cq.

import { GATE, WAIT_N, WAIT_S } from './places.js';

export const CHAPTERS = [
  { id: 1, name: 'Mở đầu' },
  { id: 2, name: 'Đăng ký & xếp tuyến' },
  { id: 3, name: 'Ca sáng' },
  { id: 4, name: 'Điều hành' },
  { id: 5, name: 'Ca chiều' },
  { id: 6, name: 'Quản trị & mở rộng' },
];

const VO = { S01: 20.47, S02: 9.89, S03: 6.37, S04: 12.85, S05: 4.92, S06: 4.56, S07: 7.44, S08: 10.73, S09: 6.13, S10: 11.87, S11: 6.13, S12: 7.87,
  S13: 10.58, S14: 11.23, S15: 7.98, S16: 12.36, S17: 10.3, S18: 11.32, S19: 6.47, S20: 4.7, S21: 13.6, S22: 8.71, S23: 9.22, S24: 10.18 };

// School stop: the bus door faces the main gate opening; walkers go door -> kerb -> gate -> just inside the yard
// (places.js GATE). Walk speed is physical (scene/props.js), so the end points stay close to the gate.
const TO_GATE = [[GATE.x, -2.6], [GATE.x, GATE.z]];
const FROM_GATE = [...TO_GATE].reverse();

const KW = { right: 'Đúng người · đúng giờ · đúng điểm' }; // the triad is kept once, at S20

export const STEPS = [
  // ---------------- 1. Mở đầu ----------------
  {
    id: 'S01', min: 28, lead: 1, chromeAt: 2.5, ch: 1, title: 'Buổi sáng hàng ngày', hour0: 5.5, hour: 6.05,
    // opener (~28 s): the introduction is read over the flight. High over the bay looking north at the coast and a slow
    // drift, a quick pass by the cable-stayed bridge over the inlet west of the avenue (~2 s, the distance keeps
    // shrinking so the camera never settles there), up over the cable-car pylons and the big wheel, east over the roofs
    // of the town to the depot, then ride behind the bus. Keys sit at fixed seconds of a 28 s step.
    path: [
      [0, { t: [-300, 0, 500], d: 3200, az: 10, el: 28 }],
      [0.2, { t: [-260, 0, 420], d: 2700, az: 16, el: 31 }],
      [0.34, { t: [-560, 0, 6], d: 650, az: 25, el: 22 }],
      [0.42, { t: [-330, 0, 0], d: 560, az: 70, el: 40 }],
      [0.55, { t: [150, 0, -10], d: 430, az: 118, el: 30 }],
      [0.69, { t: [600, 0, -36], d: 140, az: 162, el: 31 }],
      [0.86, { t: [0, 1.6, 0], d: 34, az: 150, el: 18, follow: 'bus' }],
      [1, { t: [0, 1.6, 0], d: 27, az: 62, el: 13, follow: 'bus' }],
    ],
    bus: { route: 'am', from: 'depot', to: 'exit', at: [0.62, 1], move: 'inl' },
    crowd: [{ at: [299, WAIT_N], n: 4, c: 'hs', spread: 1.6 }, { at: [190, WAIT_N], n: 3, c: 'hs', spread: 1.4 }],
    text: 'City SchoolBus là tổ chức và triển khai đưa đón học sinh trong một thành phố hoặc đô thị. Hoạt động đưa đón học sinh đô thị hướng đến chất lượng, đáp ứng nhu cầu đưa đón của nhà trường, gia đình, an toàn, góp phần vào hiệu quả giao thông đô thị, thu hút đông đảo học sinh tham gia. Sáng sớm, từng xe bus xuất phát đi đón các em học sinh tới trường.',
    vo: 'S01', roles: ['hs', 'ph', 'tr', 'cq'],
    phao: { say: 'Giới thiệu mô hình trên cảnh bay toàn thành phố, rồi vào buổi sáng: xe rời bãi.', avoid: 'Không nêu tên thành phố, tên tuyến, số xe.' },
  },
  {
    id: 'S02', ch: 1, title: 'Mô hình dịch vụ', hour: 6.6,
    // orbit the moving bus from its rear quarter round the side to the front quarter. The camera keeps within 13 m
    // of the bus across the road (south kerb 14.6), and the look point rides 2-3 m above the roof so the bus sits
    // under the title card instead of behind it.
    path: [
      [0, { t: [0, 1.6, 0], d: 27, az: 62, el: 13, follow: 'bus' }],
      [0.25, { t: [0, 3.9, 0], d: 15, az: 33, el: 10, follow: 'bus' }],
      [0.5, { t: [0, 3.9, 0], d: 13, az: 0, el: 8, follow: 'bus' }],
      [0.75, { t: [0, 4.0, 0], d: 15, az: 327, el: 10, follow: 'bus' }],
      [1, { t: [0, 4.6, 0], d: 26, az: 298, el: 13, follow: 'bus' }],
    ],
    bus: { route: 'am', from: 'exit', to: [505, 0], move: 'lin' },
    title2: { big: 'Mô hình dịch vụ City SchoolBus', small: 'Xe buýt đưa đón học sinh nhiều trường' },
    text: 'City SchoolBus là xe buýt đưa đón học sinh nhiều trường trong thành phố. Một hệ thống thông tin đồng nhất và phù hợp giúp việc vận hành hiệu quả, thông suốt.', vo: 'S02', roles: ['hs', 'gs', 'cq'],
    phao: { say: 'Dịch vụ dùng chung: nhiều trường, nhiều gia đình trên cùng một hệ thống thông tin.', avoid: 'Không nêu tên đối tác vận hành hay số tuyến.' },
  },
  {
    id: 'S03', ch: 1, title: 'Đi chung một tuyến', hour: 7.0,
    cam: { t: [-11, 0, -16], d: 110, az: 205, el: 38 }, cam2: { t: [15, 0, -10], d: 175, az: 225, el: 44 },
    bus: { route: 'am', at: 'school', door: [[0.12, 0.85]] },
    walk: [{ c: 'hs', from: 'door', via: TO_GATE, to: [-12, -14.5], spread: 2.5, t: [0.14, 1], n: 6, hide: true }],
    crowd: [{ at: [-9, -27], n: 6, c: 'hs', spread: 3 }, { at: [-15, -12], n: 1, c: 'tr', spread: 0 }],
    text: 'Một xe chở học sinh của nhiều gia đình. Giờ cao điểm bớt được nhiều lượt xe đưa đón riêng, góp phần giảm ùn tắc.',
    vo: 'S03', roles: ['hs', 'cq'], traffic: 'busy',
    phao: { say: 'Lợi ích nói bằng "góp phần", "hướng tới".', avoid: 'Không đưa số xe giảm, số km, số CO2.' },
  },
  {
    id: 'S04', min: 11, ch: 1, title: 'Một nguồn dữ liệu chung', hour: 7.4,
    cam: { t: [230, 0, -40], d: 560, az: 192, el: 46 }, cam2: { t: [210, 0, -50], d: 600, az: 186, el: 52 },
    bus: { route: 'am', from: [420, 0], to: [300, 0], move: 'lin' },
    hub: 'dieuhanh',
    flows: [
      { from: 'truong', to: 'dieuhanh', role: 'tr', t: 0.1, chip: 'from' },
      { from: 'phuHuynh', to: 'dieuhanh', role: 'ph', t: 0.18, chip: 'from' },
      { from: 'bus', to: 'dieuhanh', role: 'gs', t: 0.26, chip: 'from' },
      { from: 'nhaXe', to: 'dieuhanh', role: 'nx', t: 0.36, chip: 'from' },
      { from: 'coQuan', to: 'dieuhanh', role: 'cq', t: 0.46, chip: 'from' },
      { from: 'dieuhanh', to: 'truong', role: 'dh', t: 0.62, chip: 'none' },
      { from: 'dieuhanh', to: 'phuHuynh', role: 'dh', t: 0.66, chip: 'none' },
      { from: 'dieuhanh', to: 'nhaXe', role: 'dh', t: 0.7, chip: 'none' },
    ],
    kw: 'Một hệ thống thông tin cho các bên', kwHi: 'một hệ thống thông tin', note: ['Học sinh · Tuyến xe · Chuyến · Lượt lên xuống xe'],
    text: 'Nhà trường, phụ huynh, giám sinh, tài xế, nhà xe, đơn vị vận hành và cơ quan quản lý cùng dùng một hệ thống thông tin: học sinh, tuyến xe, chuyến và lượt lên xuống xe.',
    vo: 'S04', roles: ['ph', 'gs', 'tr', 'nx', 'dh', 'cq'],
    phao: { say: 'Bảy bên, một hệ thống thông tin. Mỗi bên thấy phần việc của mình.', avoid: 'Không nói hệ thống "thay thế" công cụ nào đang dùng.' },
  },

  // ---------------- 2. Đăng ký & xếp tuyến ----------------
  {
    id: 'S05', ch: 2, title: 'Đăng ký & Xác nhận', hour: 9.0,
    cam: { t: [-5, 0, -32], d: 120, az: 250, el: 40 }, cam2: { t: [200, 0, -20], d: 430, az: 241, el: 52 },
    bus: { route: 'am', at: 'school' },
    flows: [
      { from: 'truong', to: 'nhaMinh', role: 'ph', t: 0.3 }, { from: 'truong', to: 'nhaAn', role: 'ph', t: 0.36, chip: 'none' },
      { from: 'truong', to: 'nhaBinh', role: 'ph', t: 0.42, chip: 'none' }, { from: 'truong', to: 'nhaKhoi', role: 'ph', t: 0.48, chip: 'none' },
      { from: 'truong', to: 'nhaHa', role: 'ph', t: 0.54, chip: 'none' },
    ],
    ui: [{ img: 'n_dangky', f: 'screen' }],
    card: { what: 'Nhà tổ chức & nhà trường gửi đăng ký', who: 'Phụ huynh', next: 'Phụ huynh đăng ký trên điện thoại' },
    text: 'Đầu tiên, nhà tổ chức và nhà trường gửi đăng ký cho phụ huynh qua kênh liên lạc sẵn có.', vo: 'S05', roles: ['dh', 'tr', 'ph'],
    phao: { say: 'Gửi qua kênh trường đang dùng, phụ huynh không phải cài thêm gì để đăng ký.', avoid: 'Không phê phán kênh liên lạc hiện tại của trường.' },
  },
  {
    id: 'S06', ch: 2, title: 'Phụ huynh đăng ký', hour: 19.0,
    // look-at point just in front of the house (wall z -10, balcony slabs to z -9), not inside it; camera where it was
    cam: { t: [322, 4, -8.6], d: 43, az: 338, el: 20 }, cam2: { t: [322, 5, -8.6], d: 29, az: 352, el: 16 },
    bus: { route: 'am', at: 'depot' },
    flows: [{ from: 'nhaMinh', to: 'dieuhanh', role: 'dh', t: 0.55, label: 'Đơn vị vận hành' }],
    kw: 'Phụ huynh nhập thông tin', kwHi: 'nhập thông tin học sinh',
    card: { what: 'Nhập thông tin học sinh, điểm xe, giờ dự kiến', who: 'Đơn vị vận hành', next: 'Đơn vị vận hành nhận đăng ký' },
    text: 'Phụ huynh có nhu cầu nhập thông tin học sinh, các điểm xe, giờ dự kiến.', vo: 'S06', roles: ['ph', 'hs'],
    phao: { say: 'Buổi tối ở nhà, vài thao tác trên điện thoại.', avoid: 'Không nêu thời gian đăng ký cụ thể (số phút) khi chưa đo.' },
  },
  {
    id: 'S07', ch: 2, title: 'Hệ thống thông tin', hour: 10.0,
    cam: { t: [150, 0, -24], d: 470, az: 190, el: 42 }, cam2: { t: [-109, 6, -17], d: 70, az: 18, el: 13 },
    bus: { route: 'am', at: 'school' },
    flows: [
      { from: 'nhaMinh', to: 'dieuhanh', role: 'dh', t: 0.08, chip: 'none' }, { from: 'nhaAn', to: 'dieuhanh', role: 'dh', t: 0.12, chip: 'none' },
      { from: 'nhaBinh', to: 'dieuhanh', role: 'dh', t: 0.16, chip: 'none' }, { from: 'nhaKhoi', to: 'dieuhanh', role: 'dh', t: 0.2, chip: 'none' },
      { from: 'nhaHa', to: 'dieuhanh', role: 'dh', t: 0.24, chip: 'none' }, { from: 'phuHuynh', to: 'dieuhanh', role: 'dh', t: 0.28, label: 'Đơn vị vận hành' },
    ],
    ui: [{ img: 'u_dangky_theotruong', f: 'screen' }], kw: 'Tổng hợp nhu cầu thực tế', kwHi: 'tổng hợp nhu cầu thực tế',
    card: { what: 'Tổng hợp nhu cầu thực tế', who: 'Đơn vị vận hành', next: 'So sánh với kế hoạch tuyến, chuyến, giờ đưa đón' },
    text: 'Hệ thống dựa trên kế hoạch tuyến, chuyến xe, giờ đưa đón có thể tổng hợp nhu cầu thực tế, so sánh với kế hoạch dự kiến.', vo: 'S07', roles: ['dh'],
    phao: { say: 'Nhu cầu đăng ký về một nơi, đặt cạnh kế hoạch tuyến dự kiến.', avoid: 'Không đưa số đăng ký thực tế của dự án.' },
  },
  {
    id: 'S08', min: 13, ch: 2, title: 'Kết quả xếp tuyến', hour: 10.5,
    cam: { t: [300, 0, -10], d: 300, az: 190, el: 50 }, cam2: { t: [290, 0, -6], d: 580, az: 184, el: 56 },
    bus: { route: 'am', at: 'depot' },
    flows: [
      { from: 'nhaMinh', to: 'chung', role: 'hs', t: 0.08, chip: 'none' }, { from: [345, 6, -40], to: 'chung', role: 'hs', t: 0.11, chip: 'none' },
      { from: [262, 6, -38], to: 'chung', role: 'hs', t: 0.14, chip: 'none' }, { from: [330, 6, 44], to: 'chung', role: 'hs', t: 0.17, chip: 'none' },
      { from: 'dieuhanh', to: 'nhaMinh', role: 'ph', t: 0.72 }, { from: 'dieuhanh', to: 'nhaAn', role: 'ph', t: 0.76, chip: 'none' },
      { from: 'dieuhanh', to: 'nhaBinh', role: 'ph', t: 0.8, chip: 'none' },
    ],
    trail: { route: 'am', upto: 1, t: [0.25, 0.65] }, pins: ['an', 'chung', 'binh', 'school'],
    ui: [{ img: 'u_dangky_theoxe', f: 'screen' }, { img: 'xep_tuyen', f: 'screen', at: 0.5 }], kw: 'Kết quả xếp tuyến', kwHi: 'đã đáp ứng·gợi ý điều chỉnh·chưa đáp ứng', note: ['Đã đáp ứng · Gợi ý điều chỉnh · Chưa đáp ứng'],
    card: { what: 'Đơn vị tổ chức gửi kết quả xếp tuyến', who: 'Phụ huynh', next: 'Xác nhận, gợi ý điều chỉnh hoặc báo chưa đáp ứng' },
    text: 'Đơn vị tổ chức xác nhận với các trường hợp đã đáp ứng, thông báo điều chỉnh với các trường hợp gợi ý điều chỉnh và xác nhận chưa đáp ứng đối với các trường hợp từ chối.',
    vo: 'S08', roles: ['dh', 'ph', 'hs'],
    phao: { say: 'Ba nhóm kết quả: đáp ứng, gợi ý điều chỉnh, chưa đáp ứng. Xếp theo nhu cầu thực tế (F-08).', avoid: 'Không nói hệ thống tự xếp tuyến; không nêu số đơn thực tế.' },
  },

  // ---------------- 3. Ca sáng ----------------
  {
    id: 'S09', ch: 3, title: 'Báo nghỉ', hour: 6.0,
    cam: { t: [470, 4, -8.6], d: 37, az: 14, el: 26 }, cam2: { t: [462, 3, -6], d: 52, az: 332, el: 28 },
    bus: { route: 'am', from: [560, 0], to: [396, 0], move: 'lin', at: [0.3, 1] },
    flows: [{ from: 'nhaAn', to: 'bus', role: 'gs', t: 0.2, label: 'Giám sinh' }, { from: 'nhaAn', to: 'dieuhanh', role: 'dh', t: 0.26, label: 'Điều hành' }],
    pins: ['an'],
    ui: [{ img: 'n_ph_home', f: 'phone' }],
    card: { what: 'An nghỉ ốm', who: 'Giám sinh, Điều hành', next: 'Xe không chờ ở điểm của An' },
    text: 'An bị sốt. Mẹ báo nghỉ trên app. Giám sinh và hệ thống nhận tin cùng lúc, nên xe không phải chờ An.', vo: 'S09', roles: ['ph', 'hs', 'gs', 'dh'],
    scenario: 'nghi',
    phao: { say: 'Báo nghỉ trước giờ đón: xe đi tiếp, không ai phải gọi điện hỏi.', avoid: '[TO VERIFY] nhà trường có thấy báo nghỉ không: chưa nói.' },
  },
  {
    id: 'S10', min: 10, ch: 3, title: 'Lên xe tại điểm đón chung', hour: 6.5,
    path: [
      [0, { t: [0, 1.5, 0], d: 36, az: 262, el: 14, follow: 'bus' }],
      [0.3, { t: [300, 1.5, -3], d: 44, az: 244, el: 22 }],
      [1, { t: [298, 1.5, -2], d: 36, az: 266, el: 18 }],
    ],
    bus: { route: 'am', from: [352, 0], to: 'chung', move: 'out', at: [0, 0.3], door: [[0.34, 0.86]] },
    crowd: [{ at: [302.6, WAIT_N], n: 1, c: 'ph', spread: 0 }, { at: [296.8, -6.2], n: 3, c: 'hs', spread: 1.2 }],
    walk: [{ c: 'hs', from: [299.2, -6.3], to: 'door', spread: 0.3, t: [0.4, 0.7], hide: true }, { c: 'hs', from: [296.8, -6.2], to: 'door', spread: 0.8, t: [0.46, 0.8], n: 3, hide: true, hideAt: 0.84 }],
    flows: [{ from: 'bus', to: [302.6, 3, WAIT_N], role: 'ph', t: 0.7, label: 'Bố mẹ Minh' }],
    pins: ['chung'],
    ui: [{ img: 'v_diemdanh_len', f: 'phone' }, { img: 'n_ph_map', f: 'phone', at: 0.62 }], kw: 'Điểm danh khi lên xe', kwHi: 'điểm danh',
    note: ['Cách điểm danh: App giám sinh · Quẹt thẻ (tùy chọn) · Khuôn mặt (tùy chọn)'],
    card: { what: 'Minh lên xe', who: 'Bố mẹ Minh', next: 'Giám sinh điểm danh trên app; thẻ hoặc khuôn mặt nếu trường chọn dùng' },
    text: 'Tại điểm đón chung, Minh lên xe. Giám sinh điểm danh trên app; nếu trường chọn dùng, Minh quẹt thẻ hoặc nhận diện khuôn mặt ở cửa xe. Bố mẹ Minh nhận thông báo con đã lên xe thành công.',
    vo: 'S10', roles: ['hs', 'gs', 'ph'],
    phao: { say: 'Ba cách điểm danh; trường chọn cách phù hợp.', avoid: 'Thẻ và khuôn mặt luôn kèm "nếu trường chọn dùng".' },
  },
  {
    id: 'S11', ch: 3, title: 'Học sinh chưa lên xe', hour: 6.63, enter: 'jump', // the bus is 62 m on from S10's stop
    path: [
      // ahead of the bus over its lane, then settle west of the stop over the road (the stop is on the north kerb)
      [0, { t: [0, 1.5, 0], d: 34, az: 270, el: 13, follow: 'bus' }],
      [0.3, { t: [190, 1.5, -3], d: 40, az: 282, el: 22 }],
      [1, { t: [191, 1.5, -3], d: 34, az: 290, el: 18 }],
    ],
    bus: { route: 'am', from: [236, 0], to: 'binh', move: 'out', at: [0, 0.3], door: [[0.32, 0.9]] },
    flows: [{ from: 'bus', to: 'nhaBinh', role: 'ph', t: 0.45, label: 'Phụ huynh' }, { from: 'bus', to: 'dieuhanh', role: 'dh', t: 0.66, label: 'Điều hành' }],
    pins: ['binh'],
    ui: [{ img: 'v_baonghi_lydo', f: 'phone' }, { img: 'v_lydo_nghi', f: 'phone', at: 0.55 }],
    card: { what: 'Bình không lên xe', who: 'Phụ huynh, Điều hành', next: 'Giám sinh ghi lý do' },
    text: 'Bình chưa có mặt và chưa báo nghỉ. Giám sinh gọi phụ huynh và ghi lý do trên app; điều hành xem được ngay.', vo: 'S11', roles: ['hs', 'gs', 'ph', 'dh'],
    scenario: 'vang',
    phao: { say: 'Không bỏ qua một em nào: có lý do ghi lại, điều hành thấy ngay.', avoid: 'Không nói hệ thống tự gọi phụ huynh.' },
  },
  {
    id: 'S12', ch: 3, title: 'Tắc đường', hour: 6.83, traffic: 'jam',
    cam: { t: [0, 1, 0], d: 70, az: 300, el: 34, follow: 'bus' }, cam2: { t: [0, 1, 0], d: 58, az: 322, el: 30, follow: 'bus' },
    bus: { route: 'am', from: [170, 0], to: [146, 0], move: 'lin' },
    trail: { route: 'am', upto: 'bus' },
    flows: [
      { from: 'bus', to: 'phuHuynh', role: 'ph', t: 0.5, label: 'Phụ huynh' },
      { from: 'bus', to: 'nhaXe', role: 'nx', t: 0.55, label: 'Quản lý xe' },
      { from: 'bus', to: 'dieuhanh', role: 'dh', t: 0.6, label: 'Điều hành' },
    ],
    ui: [{ img: 'v_hanhtrinh', f: 'phone' }, { img: 'v_suco', f: 'phone', at: 0.4 }, { img: 'v_suco_ok', f: 'phone', at: 0.72 }], kw: 'Theo dõi thời gian thực', kwHi: 'thời gian thực',
    card: { what: 'Tắc đường, xe đến muộn', who: 'Phụ huynh, Quản lý xe', next: 'Điều hành theo dõi, hỗ trợ' },
    text: 'Vị trí xe hiện theo thời gian thực. Gặp tắc đường, giám sinh báo sự cố qua app; phụ huynh và bộ phận quản lý xe nhận được thông báo.',
    vo: 'S12', roles: ['gs', 'ph', 'nx', 'dh'], scenario: 'tac',
    phao: { say: 'GPS thời gian thực (F-06). Phụ huynh biết trước, không phải gọi hỏi.', avoid: '[TO VERIFY] phụ huynh có nhận giờ dự kiến mới tự động không; báo sự cố có tới trường không.' },
  },
  {
    id: 'S13', min: 11.5, ch: 3, title: 'Đến trường', hour: 7.08,
    // street side, south-east: door, pavement and gate opening in one view (from the yard side the gate block hides the walk)
    cam: { t: [-12, 1, -6], d: 40, az: 55, el: 40 }, cam2: { t: [-12.5, 1, -8], d: 44, az: 68, el: 42 },
    bus: { route: 'am', from: [64, 0], to: 'school', move: 'out', at: [0, 0.3], door: [[0.34, 0.95]] },
    walk: [{ c: 'hs', from: 'door', via: TO_GATE, to: [-12, -16], spread: 2.5, t: [0.36, 1], n: 7, hide: true }],
    crowd: [{ at: [-15, -12], n: 1, c: 'tr', spread: 0 }, { at: [-9, -12.5], n: 1, c: 'tr', spread: 0 }],
    flows: [{ from: 'bus', to: 'phuHuynh', role: 'ph', t: 0.62, label: 'Phụ huynh' }, { from: 'bus', to: 'truong', role: 'tr', t: 0.68, label: 'Nhà trường' }],
    ui: [{ img: 'v_diemdanh_xuong', f: 'phone' }, { img: 'u_schoolcare_xebus', f: 'screen', at: 0.55 }],
    note: ['Xe đưa đón → Điểm danh cổng → Lớp học · Kết nối dữ liệu'],
    card: { what: 'Đến trường', who: 'Phụ huynh, Nhà trường', next: 'Nhà trường theo dõi danh sách, trạng thái từng em trên SchoolCare' },
    text: 'Đi đến mỗi trường, các em điểm danh xuống xe và vào trường. Trên SchoolCare, nhà trường theo dõi và giám sát được toàn bộ danh sách học sinh trường mình, trạng thái của từng học sinh.',
    vo: 'S13', roles: ['hs', 'gs', 'ph', 'tr'],
    phao: { say: 'Kết nối SchoolCare (F-05): xe, cổng, lớp trên cùng dữ liệu.', avoid: 'Không nói kết nối với hệ thống của trường khác ngoài SchoolCare.' },
  },
  {
    id: 'S14', ch: 3, title: 'Học sinh tới trường', hour: 7.12,
    // the morning group is through the gate; seen from higher over the street so the yard behind the gate is in view
    cam: { t: [-12, 1, -10], d: 50, az: 110, el: 36 }, cam2: { t: [-12, 1, -11], d: 44, az: 120, el: 33 },
    bus: { route: 'am', at: 'school', door: [[0, 0.55]] },
    crowd: [{ at: [-15, -12], n: 1, c: 'tr', spread: 0 }, { at: [-9, -12.5], n: 1, c: 'tr', spread: 0 }, { at: [-10, -24], n: 6, c: 'hs', spread: 3 }],
    walk: [{ c: 'hs', from: 'door', via: TO_GATE, to: [-12, -16], spread: 2, t: [0.04, 0.6], n: 2, hide: true }],
    ui: [{ img: 'n_schoolcare_bus', f: 'screen' }],
    card: { what: 'Hạnh đến trường đúng giờ', who: 'Nhà trường', next: 'Nắm danh sách, trạng thái đi xe; phối hợp xử lý kịp thời' },
    text: 'Hạnh đã đến trường an toàn và đúng giờ. Nhà trường quản lý được chính xác danh sách học sinh sử dụng dịch vụ, trạng thái đi xe mỗi ngày, phối hợp liên lạc và xử lý vấn đề kịp thời.',
    vo: 'S14', roles: ['tr', 'hs', 'gs'],
    phao: { say: 'Nhà trường nắm danh sách học sinh đi xe và trạng thái mỗi ngày trên SchoolCare.', avoid: 'Không nêu số học sinh mỗi xe.' },
  },
  {
    id: 'S15', ch: 3, title: 'Kết thúc chuyến', hour: 7.2, enter: 'cut',
    cam: { t: [-8.54, 1.25, 0], d: 6.4, az: 270, el: 4 }, cam2: { t: [-8.24, 1.2, 0], d: 5.4, az: 266, el: 3 },
    bus: { route: 'am', at: 'school', inside: true },
    crowd: [{ at: [-9.14, 0.25], n: 1, c: 'gs', spread: 0, y: 0.36 }],
    ui: [{ img: 'v_ketthuc_chuyen', f: 'phone' }], kw: 'Kiểm tra cuối xe', kwHi: 'cuối xe quét mã',
    card: { what: 'Kết thúc chuyến', next: 'Giám sinh quét mã cuối xe; soát học sinh, đồ dùng còn trên xe' },
    text: 'Kết thúc chuyến, giám sinh xuống cuối xe quét mã để kết thúc chuyến, góp phần giảm nguy cơ bỏ sót học sinh, đồ dùng, điện thoại trên xe.', vo: 'S15', roles: ['gs', 'hs'],
    phao: { say: 'F-19: quét mã cuối xe góp phần giảm nguy cơ bỏ sót.', avoid: 'Không hứa "không bao giờ sót", không nêu tỉ lệ phần trăm.' },
  },

  // ---------------- 4. Điều hành ----------------
  {
    id: 'S16', min: 11, ch: 4, title: 'Bảng chung', hour: 8.0, enter: 'cut',
    path: [
      // dolly in over the south-side trees; the look point rides above the screen so the screen ends low in the
      // frame, between the card (top left) and the dashboard frame (right)
      [0, { t: [-109, 6, -17], d: 92, az: 26, el: 14 }],
      [0.6, { t: [-107.5, 9.5, -17.5], d: 56, az: 10, el: 8 }],
      [1, { t: [-106, 11, -17.5], d: 48, az: 4, el: 6 }],
    ],
    bus: { route: 'am', at: 'school' },
    ui: [{ img: 'u_bangchung_dieuhanh', f: 'screen' }], kw: 'Một bảng cho mọi chuyến', kwHi: 'trên cùng một bảng',
    card: { what: 'Mọi chuyến xe trên một bảng', who: 'Điều hành', next: 'Theo dõi học sinh và vị trí từng xe' },
    text: 'Ở trung tâm điều hành, các chuyến xe hiện trên cùng một bảng. Hệ thống điều hành thấy em nào nghỉ, em nào chưa lên, em nào đang trên xe, đang chờ xe hay đã xuống, và từng xe đang ở đâu.',
    vo: 'S16', roles: ['dh'],
    phao: { say: 'Năm trạng thái học sinh + vị trí từng xe.', avoid: 'Không đưa số xe, số chuyến thực tế.' },
  },
  {
    id: 'S17', ch: 4, title: 'Đổi giờ dự kiến', hour: 9.5,
    cam: { t: [-50, 0, -30], d: 220, az: 200, el: 36 }, cam2: { t: [180, 0, -30], d: 520, az: 192, el: 46 },
    bus: { route: 'am', at: 'school' },
    flows: [
      { from: 'truong', to: 'dieuhanh', role: 'dh', t: 0.12, label: 'Điều hành' },
      { from: 'dieuhanh', to: 'nhaXe', role: 'nx', t: 0.48, label: 'Nhà xe' },
      { from: 'dieuhanh', to: 'bus', role: 'gs', t: 0.53, label: 'Giám sinh' },
      { from: 'dieuhanh', to: 'phuHuynh', role: 'ph', t: 0.58, label: 'Phụ huynh' },
    ],
    ui: [{ img: 'n_doigio', f: 'screen' }, { img: 'v_gio_dukien', f: 'phone', at: 0.5 }], kw: 'Cập nhật giờ đón dự kiến', kwHi: 'cập nhật giờ đón dự kiến',
    note: ['Xe A · đón chiều 16:30 → 14:30', 'Xe B · đón chiều 16:45 → 14:45'],
    card: { what: 'Trường tan sớm', who: 'Nhà xe, Giám sinh, Phụ huynh cùng xem giờ mới trên hệ thống', next: 'Điều hành cập nhật giờ đón dự kiến' },
    text: 'Một trường đổi lịch thi nên tan sớm. Điều hành cập nhật giờ đón dự kiến của các xe liên quan nhanh chóng, thuận tiện. Các bên đều theo dõi được theo thời gian mới trên hệ thống.',
    vo: 'S17', roles: ['tr', 'dh', 'nx', 'gs', 'ph'], scenario: 'doigio',
    phao: { say: 'Đổi giờ tạm thời, chỉ cho xe liên quan.', avoid: '[TO VERIFY] phụ huynh có nhận thông báo đẩy giờ mới không: nói "cùng xem trên hệ thống".' },
  },

  // ---------------- 5. Ca chiều ----------------
  {
    id: 'S18', ch: 5, title: 'Học sinh mệt trên xe', hour: 16.83,
    cam: { t: [0, 1, 0], d: 42, az: 69, el: 40, follow: 'bus' }, cam2: { t: [0, 1, 0], d: 36, az: 95, el: 30, follow: 'bus' },
    bus: { route: 'pm', from: [42, 11], to: [132, 11], move: 'lin' },
    flows: [
      { from: 'bus', to: 'nhaHa', role: 'ph', t: 0.42, label: 'Phụ huynh' },
      { from: 'bus', to: 'truong', role: 'tr', t: 0.48, label: 'Nhà trường' },
      { from: 'bus', to: 'dieuhanh', role: 'dh', t: 0.54, label: 'Điều hành' },
    ],
    ui: [{ img: 'v_ghichu_metmoi', f: 'phone' }],
    card: { what: 'Hà thấy mệt', who: 'Phụ huynh, Nhà trường, Điều hành', next: 'Giám sinh hỗ trợ, ghi nhận trên app' },
    text: 'Trên đường về, Hà thấy mệt. Giám sinh hỗ trợ học sinh trên xe, ghi nhận trên app. Phụ huynh, nhà trường, điều hành đều nắm được thông tin và sẽ xử lý khi cần thiết.', vo: 'S18', roles: ['hs', 'gs', 'ph', 'tr', 'dh'],
    scenario: 'met',
    phao: { say: 'Có ghi nhận trên app, các bên cùng biết.', avoid: '[TO VERIFY] ai nhận "Ghi chú" của giám sinh: giữ đúng câu lời đọc.' },
  },
  {
    id: 'S19', ch: 5, title: 'Chưa có người đón', hour: 17.17,
    cam: { t: [190, 1.5, 14], d: 40, az: 114, el: 20 }, cam2: { t: [190, 1.5, 13], d: 34, az: 92, el: 18 },
    bus: { route: 'pm', from: [150, 11], to: 'khoi', move: 'out', at: [0, 0.32], door: [[0.34, 0.6]] },
    flows: [{ from: 'bus', to: 'nhaKhoi', role: 'ph', t: 0.5, label: 'Phụ huynh' }, { from: 'bus', to: 'dieuhanh', role: 'dh', t: 0.58, label: 'Điều hành' }],
    pins: ['khoi'],
    card: { what: 'Không có người đón', who: 'Phụ huynh, Điều hành', next: 'Giữ học sinh trên xe, giám sinh liên hệ phụ huynh' },
    text: 'Tùy quy định của trường, ở điểm trả chưa có người đón, Khôi được giữ lại trên xe trong khi giám sinh liên hệ phụ huynh.', vo: 'S19', roles: ['hs', 'gs', 'ph', 'dh'],
    scenario: 'khongdon',
    phao: { say: 'Tùy quy định bàn giao của từng trường: chưa có người nhận thì giữ học sinh trên xe.', avoid: 'Không hứa thời gian chờ cụ thể.' },
  },
  {
    id: 'S20', ch: 5, title: 'Về tới nhà', hour: 17.3,
    cam: { t: [300, 1.5, 14], d: 36, az: 246, el: 18 }, cam2: { t: [301, 1.5, 15], d: 30, az: 262, el: 16 },
    bus: { route: 'pm', from: [256, 11], to: 'minh', move: 'out', at: [0, 0.3], door: [[0.32, 0.8]] },
    crowd: [{ at: [302.8, WAIT_S], n: 1, c: 'ph', spread: 0 }],
    walk: [{ c: 'hs', from: 'door', to: [301.9, 16.9], spread: 0.2, t: [0.38, 0.75] }],
    flows: [{ from: 'bus', to: [302.8, 3, WAIT_S], role: 'ph', t: 0.6, label: 'Bố mẹ Minh · Đã bàn giao' }],
    pins: ['minh'],
    ui: [{ img: 'n_gs_xuong', f: 'phone' }], kw: KW.right,
    card: { what: 'Minh xuống đúng điểm', who: 'Bố mẹ Minh', next: 'Đã bàn giao' },
    text: 'Minh xuống đúng điểm và về nhà. Bố mẹ đều nắm được trạng thái.', vo: 'S20', roles: ['hs', 'gs', 'ph'],
    phao: { say: 'Khép vòng: lên xe có thông báo, xuống xe có thông báo.', avoid: '' },
  },

  // ---------------- 6. Quản trị & mở rộng ----------------
  {
    id: 'S21', ch: 6, title: 'Quản lý thông tin', hour: 18.5,
    path: [
      [0, { t: [0, 1.6, 0], d: 32, az: 240, el: 16, follow: 'bus' }],
      [0.45, { t: [0, 1.8, 0], d: 40, az: 330, el: 24, follow: 'bus' }],
      [0.78, { t: [602, 0, -52], d: 84, az: 30, el: 36 }],
      [1, { t: [604, 0, -50], d: 112, az: 36, el: 44 }],
    ],
    bus: { route: 'pm', from: [566, 11], to: 'depot', move: 'out', at: [0, 0.75] },
    flows: [{ from: 'bus', to: 'nhaXe', role: 'nx', t: 0.5, label: 'Nhà xe' }, { from: 'nhaXe', to: 'dieuhanh', role: 'dh', t: 0.66, label: 'Đơn vị vận hành' }],
    ui: [{ img: 'n_thongke_xe', f: 'screen' }],
    card: { what: 'Thông tin hiển thị theo thời gian thực', who: 'Nhà tổ chức · Cơ quan quản lý · Nhà trường · Đơn vị vận tải', next: 'Tổng hợp theo chức năng nhiệm vụ' },
    text: 'Hàng ngày, thông tin đều được tổ chức khoa học, hướng vào vận hành, hiển thị theo thời gian thực. Nhà tổ chức, cơ quan quản lý, nhà trường và đơn vị vận tải đều có thể nhanh chóng nắm bắt hoạt động và tổng hợp theo chức năng nhiệm vụ.',
    vo: 'S21', roles: ['dh', 'cq', 'tr', 'nx'],
    phao: { say: 'Thông tin theo thời gian thực; mỗi bên tổng hợp theo nhiệm vụ của mình.', avoid: 'Không nói về thanh toán, doanh thu, giá; không nêu tên cơ quan.' },
  },
  {
    id: 'S22', min: 13, ch: 6, title: 'Nâng cấp & Mở rộng', hour: 11.0,
    cam: { t: [270, 0, -40], d: 520, az: 186, el: 52 }, cam2: { t: [260, 0, -50], d: 600, az: 180, el: 58 },
    bus: { route: 'am', at: 'depot' },
    trail: { route: 'am', upto: 1, t: [0, 0.3] }, trail2: { route: 'proposal', upto: 1, t: [0.35, 0.8], dashed: true },
    pins: ['chung', 'school'],
    dir: [['Căn cứ', 'Hiệu quả thực tế'], ['Nhu cầu', 'Mở rộng địa bàn, học sinh, tuyến xe'], ['Hệ thống', 'Hỗ trợ công cụ thực hiện']],
    text: 'Sau một thời gian vận hành, căn cứ vào mức độ hiệu quả thực tế và nhu cầu mở rộng địa bàn, học sinh, tuyến xe, hệ thống sẽ hỗ trợ công cụ thực hiện.',
    vo: 'S22', roles: ['dh', 'cq'],
    phao: { say: 'Mở rộng dựa trên hiệu quả thực tế; nét đứt là phương án mở rộng, hệ thống hỗ trợ công cụ.', avoid: 'Không nêu nơi đang áp dụng, không kèm số liệu, không hứa mốc thời gian.' },
  },
  {
    id: 'S23', ch: 6, title: 'Một nền tảng chung nhất', hour: 12.0,
    cam: { t: [200, 0, -40], d: 470, az: 196, el: 48 }, cam2: { t: [190, 0, -40], d: 500, az: 206, el: 50 },
    bus: { route: 'am', from: [300, 0], to: [190, 0], move: 'lin' },
    hub: [220, 70, -60],
    flows: [
      { from: 'phuHuynh', to: 'hub', role: 'ph', t: 0.12, label: 'App phụ huynh', chip: 'from' },
      { from: 'bus', to: 'hub', role: 'gs', t: 0.24, label: 'App giám sinh · Tap Card (tùy chọn)', chip: 'from' },
      { from: 'dieuhanh', to: 'hub', role: 'dh', t: 0.36, label: 'Web điều hành', chip: 'from' },
      { from: 'truong', to: 'hub', role: 'tr', t: 0.48, label: 'SchoolCare (nhà trường)', chip: 'from' },
    ],
    list: ['App phụ huynh', 'App giám sinh', 'Tap Card Mobility Box (tùy chọn)', 'Web điều hành', 'SchoolCare cho nhà trường: xe tuyến · cổng · bán trú · lớp'],
    text: 'Các bên dùng chung nền tảng iSchoolBus: app phụ huynh, app giám sinh, web điều hành và thiết bị Tap Card nếu trường chọn dùng. Trường tham gia dịch vụ được tích hợp SchoolCare để quản lý: dữ liệu xe tuyến nối với điểm danh cổng, bán trú và lớp học.',
    vo: 'S23', roles: ['ph', 'gs', 'dh', 'tr'],
    phao: { say: 'Tap Card là tùy chọn (F-18). SchoolCare nối xe tuyến với cổng, bán trú, lớp (F-05).', avoid: 'Không nói chạy offline (F-20).' },
  },
  {
    id: 'S24', ch: 6, title: 'Đồng hành cùng các em', hour0: 17.5, hour: 18.35, dur: 16,
    // bookend of the opener: from behind the bus, rise and pull back to the whole city at dusk; the end card sits on it
    path: [
      [0, { t: [0, 1.6, 0], d: 30, az: 240, el: 14, follow: 'bus' }],
      [0.3, { t: [0, 2, 0], d: 95, az: 228, el: 24, follow: 'bus' }],
      [1, { t: [330, 0, -20], d: 680, az: 206, el: 33 }],
    ],
    bus: { route: 'pm', from: [380, 11], to: [520, 11], move: 'lin' },
    end: true,
    text: 'Xe chung cho học sinh, dữ liệu chung cho các bên, hướng tới một thành phố xanh hơn. iSchoolBus đồng hành cùng các em trên đường tới trường an toàn, vui vẻ.',
    vo: 'S24', roles: ['ph', 'hs', 'gs', 'tr', 'nx', 'dh', 'cq'],
    phao: { say: 'Thông điệp khép lại. Mời khách thử bảng điều khiển: chọn vai hoặc tình huống.', avoid: 'Không nêu tên đối tác, địa danh.' },
  },
];

for (const s of STEPS) { s.voDur = VO[s.vo] ?? 0; s.kind = 'step'; }

// Step length (s), same rule as the animatic: voice + 2.2 s rounded up to 0.5 s, with a per-step minimum (default 6 s).
// lead: seconds of picture before the voice starts (the S01 opener). Steps without voice (setup, web-only scenarios)
// get reading time at ~3 words/s.
export function stepDur(s) {
  if (s.dur) return s.dur;
  if (s.voDur) return Math.max(Math.ceil((s.voDur + 2.2 + (s.lead || 0)) * 2) / 2, s.min ?? 6);
  const words = [s.text, s.card?.what, s.card?.who, s.card?.next].filter(Boolean).join(' ').split(/\s+/).length;
  return Math.max(Math.ceil((words / 3 + 2) * 2) / 2, s.min ?? 7);
}

export const chapterStart = (ch) => STEPS.findIndex((s) => s.ch === ch);
