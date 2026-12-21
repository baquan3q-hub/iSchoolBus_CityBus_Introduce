// Places, stops and bus routes on the v8 city (three.js coords: +X east, +Z south, metres).
// Measured on the running scene (ray casts). Main avenue runs east-west; tarmac z -2..14 in front of the school
// (x -100..100, kerbs at -2 and 14) and z -4..16 elsewhere (kerbs at -4 and 16). Centre line z 6.
//   westbound: kerb lane z 0 (bus), inner lane z 3.6 · eastbound: inner lane z 8.4, kerb lane z 11 (bus).
//   At a city stop the bus pulls in to the kerb: z -2.6 (north side) or 14.6 (south side), door ~0.1 m from the kerb.
// Labels are generic on purpose: no place names, no project numbers.

export const LANE_W = 0, LANE_E = 11, KERB_N = -2.6, KERB_S = 14.6, WAIT_N = -6.4, WAIT_S = 17.0;
// school stop: the middle door (0.14 m behind the bus centre, heading west) faces the main gate opening (x -15.5..-8.5);
// the bus stands 0.5 m in from the lane centre so its side is ~0.45 m from the kerb (z -2)
export const SCHOOL_STOP_X = -11.9, SCHOOL_STOP_Z = -0.5;
export const GATE = { x: -12, z: -9.9, yard: -17 };

// Hotspots (Khám phá) and flow endpoints. pose: camera {t:[x,y,z], d, az, el} (az 0 = camera south of target).
export const PLACES = {
  truong:   { name: 'Trường', p: [-5, 6, -40], pose: { t: [-5, 0, -30], d: 140, az: 250, el: 34 }, text: 'Đón và trả học sinh, bàn giao theo xe. Nhà trường theo dõi trên SchoolCare.', steps: ['S03', 'S05', 'S13', 'S14', 'S17'] },
  chung:    { name: 'Điểm đón chung', p: [300, 3, -9], pose: { t: [300, 0, 2], d: 62, az: 150, el: 30 }, text: 'Điểm đón gom từ nhu cầu thực tế. Học sinh lên xuống được điểm danh, phụ huynh nhận thông báo.', steps: ['S08', 'S10', 'S20'] },
  nhaAn:    { name: 'Nhà An', p: [470, 9, -20], pose: { t: [470, 4, -12], d: 38, az: 20, el: 22 }, text: 'Phụ huynh báo nghỉ trên app. Giám sinh và điều hành cùng nhận được.', steps: ['S09'] },
  nhaMinh:  { name: 'Nhà Minh', p: [322, 9, -20], pose: { t: [322, 4, -12], d: 38, az: 340, el: 22 }, text: 'Phụ huynh đăng ký trên điện thoại, nhận thông báo khi con lên và xuống xe.', steps: ['S06', 'S10', 'S20'] },
  dieuhanh: { name: 'Trung tâm điều hành', p: [-109, 16, -33], pose: { t: [-109, 6, -17], d: 64, az: 18, el: 12 }, text: 'Một bảng chung cho mọi chuyến xe: trạng thái học sinh, trạng thái và vị trí từng xe.', steps: ['S07', 'S16', 'S17'] },
  baixe:    { name: 'Bãi xe', p: [602, 6, -48], pose: { t: [602, 0, -40], d: 95, az: 205, el: 32 }, text: 'Nhà xe đối soát chuyến, GPS và điểm danh cuối ngày.', steps: ['S21'] },
  tuyen:    { name: 'Tuyến xe', p: [300, 2, 5], pose: { t: [290, 0, 0], d: 560, az: 185, el: 52 }, text: 'Một tuyến mẫu: bãi xe → các điểm đón → trường. Chiều đi ngược lại.', steps: ['S08', 'S22'] },
};

// Extra flow endpoints that are not hotspots.
export const POINTS = {
  nhaBinh: [190, 8, -26], nhaKhoi: [205, 8, 40], nhaHa: [420, 8, 42], nhaXe: [602, 9, -48],
  coQuan: [140, 40, -150],       // a generic "cơ quan quản lý" marker in the sky over the city
  phuHuynh: [380, 12, -30],      // generic parents' homes along the avenue
};

// Stop shelters: x of the stop, side 'N' faces the westbound lane, 'S' the eastbound lane; dx shifts the shelter off the stop.
export const SHELTERS = [
  { id: 'an', x: 470, side: 'N' }, { id: 'chungN', x: 300, side: 'N' }, { id: 'chungS', x: 300, side: 'S', dx: -0.9 },
  { id: 'binh', x: 190, side: 'N' }, { id: 'khoi', x: 190, side: 'S' },
];

// Rectangles where city buildings are removed so our own props fit: [xmin, xmax, zmin, zmax].
export const CLEAR = [
  [562, 642, -84, -11],      // bãi xe
  [-134, -84, -54, -11],     // trung tâm điều hành
  [461, 485, -34, -9],       // nhà An
  [313, 331, -34, -9],       // nhà Minh
  [290, 310, -12, -8], [290, 310, 16, 22], [180, 200, -12, -8], [180, 200, 16, 22], [460, 480, -12, -8],
  [588, 616, -11, -4],       // lối vào bãi xe
  [-124, -94, -11, -3],      // hàng cây trước trung tâm điều hành
];

// Road strips (tarmac only, inside the kerbs) where parked cars baked into the city pack are removed.
export const ROAD_CLEAR = [
  [-100, 100, -1.9, 13.9],
  [-340, -100, -3.9, 15.9],
  [100, 670, -3.9, 15.9],
];

// A stop where the bus pulls in to the kerb: ease out of the lane over ~22 m, stand parallel at x, ease back.
const pullIn = (x, lane, kerb, dir) => {
  const m = (a, b) => a + (b - a) * 0.85;
  return [[x - dir * 22, lane], [x - dir * 8, m(lane, kerb)], [x, kerb], [x + dir * 8, m(lane, kerb)], [x + dir * 22, lane]];
};

// Route control points [x, z]. Smoothed with a centripetal Catmull-Rom curve in scene/bus.js.
export const ROUTES = {
  // morning: leave the depot through the fence gap, turn right into the westbound kerb lane, pull in at the shared stop
  // and at Bình's stop (An is off sick, so no stop there), arrive at the school stop in front of the main gate.
  am: [[602, -58], [602, -34], [601.5, -18], [599, -8], [591, -1.4], [578, 0], [540, 0], [470, 0], [380, 0],
    ...pullIn(300, LANE_W, KERB_N, -1), [240, 0], ...pullIn(190, LANE_W, KERB_N, -1), [120, 0], [60, 0], [20, -0.2], [SCHOOL_STOP_X, SCHOOL_STOP_Z]],
  // afternoon: leave the school westbound, U-turn at the west junction, drop off at the kerb on the south side,
  // a wide left turn across the avenue and through the fence gap, back to the depot.
  pm: [[SCHOOL_STOP_X, SCHOOL_STOP_Z], [-32, -0.2], [-50, 0], [-62, 0.5], [-73, 4], [-74, 8.5], [-64, 11], [-44, 11], [0, 11], [100, 11],
    ...pullIn(190, LANE_E, KERB_S, 1), [250, 11], ...pullIn(300, LANE_E, KERB_S, 1), [400, 11], [540, 11], [570, 10.2],
    [589, 5.5], [598.5, -4], [601.5, -18], [602, -34], [602, -46], [602, -58]],
  // development direction (S22): a proposed alternative drawn dashed in another colour. Not a running route.
  proposal: [[602, -58], [602, -112], [480, -112], [320, -112], [160, -112], [40, -112], [-40, -112], [-72, -100], [-72, -40], [-72, -6], [-64, 8], [-44, 11], [-10, 11]],
};

// Named positions along routes, by x on the main avenue (resolved to curve parameter u at load).
export const STOPS = {
  am: { depot: 0, exit: [580, 0], an: [470, 0], chung: [300, KERB_N], binh: [190, KERB_N], jam0: [165, 0], jam1: [70, 0], school: 1 },
  pm: { school: 0, uturn: [-74, 6], back: [0, 11], ha0: [40, 11], ha1: [150, 11], khoi: [190, KERB_S], minh: [300, KERB_S], home: [560, 11], depot: 1 },
};

// Camera limits for free mode.
export const BOUNDS = { xmin: -360, xmax: 680, zmin: -470, zmax: 360, dmin: 6, dmax: 640, elmin: 12, elmax: 82 };
