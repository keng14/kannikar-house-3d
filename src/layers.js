// Layer ids are the mesh names written by tools/export_web.py.
const FRONT = [0.75, 0.45, 1]; // camera direction in glTF axes: +x right, +y up, +z front
const ABOVE = [0.3, 1.1, 0.75];

// Plan coordinates as on the drawings (metres): x along grid 1→4 (0, 1.8, 4.8, 7.8),
// y along grid D→A (0, 3.5, 5.7, 8.7). Floor 1 is at +0.70, floor 2 at +3.70.
export const MODELS = {
  house: {
    label: 'บ้าน',
    file: 'house.glb',
    layers: [
      { id: 'house_roof', label: 'หลังคา' },
      { id: 'house_floor2', label: 'ชั้น 2' },
      { id: 'house_floor1', label: 'ชั้น 1' },
      { id: 'house_site', label: 'พื้นดินและที่จอดรถ', noFit: true },
    ],
    presets: [
      { label: 'ทั้งหลัง', show: ['house_roof', 'house_floor2', 'house_floor1', 'house_site'], view: FRONT },
      { label: 'ชั้น 1', show: ['house_floor1', 'house_site'], view: ABOVE },
      { label: 'ชั้น 2', show: ['house_floor2', 'house_floor1', 'house_site'], view: ABOVE },
      { label: 'หลังคา', show: ['house_roof'], view: ABOVE },
    ],
    // room names from plans A-02 / A-03. at = [x, y, floor level]; span = [x0, x1, y0, y1].
    // outside: also readable from the front of the closed house
    rooms: [
      { name: 'ที่จอดรถ', at: [2.4, 0.2, 0.2], span: [0, 4.8, -3, 3.5], layer: 'house_floor1', outside: true, cars: 1 },
      { name: 'เฉลียง', at: [6.3, -0.75, 0.6], span: [4.8, 7.8, -1.5, 0], layer: 'house_floor1', outside: true },
      { name: 'ห้องรับแขก', at: [6.3, 1.75, 0.7], span: [4.8, 8.3, 0, 3.5], layer: 'house_floor1' },
      { name: 'พักผ่อน', at: [6.3, 4.6, 0.7], span: [4.8, 7.8, 3.5, 5.7], layer: 'house_floor1' },
      { name: 'ทานอาหาร', at: [6.3, 7.2, 0.7], span: [4.8, 7.8, 5.7, 8.7], layer: 'house_floor1' },
      { name: 'ครัว', at: [3.0, 7.9, 0.7], span: [1.8, 4.8, 7.16, 8.7], layer: 'house_floor1' },
      { name: 'ห้องน้ำ 3', at: [2.9, 6.4, 0.6], span: [1.8, 3.97, 5.7, 7.16], layer: 'house_floor1' },
      { name: 'บันได', at: [3.4, 4.2, 0.7], span: [1.8, 4.8, 3.5, 5.7], layer: 'house_floor1' },
      { name: 'ลานซักล้าง', at: [3.3, 9.3, 0.3], span: [1.8, 4.8, 8.7, 9.9], layer: 'house_floor1', outside: true },
      { name: 'ห้องนอนใหญ่', at: [5.3, 1.6, 3.7], span: [2.8, 7.8, 0, 3.5], layer: 'house_floor2' },
      { name: 'ห้องน้ำใหญ่', at: [1.4, 2.6, 3.6], span: [0, 2.8, 1.69, 3.5], layer: 'house_floor2' },
      { name: 'ห้องนอน 2', at: [3.3, 7.2, 3.7], span: [1.8, 4.8, 5.7, 8.7], layer: 'house_floor2' },
      { name: 'ห้องนอน 3', at: [6.3, 7.2, 3.7], span: [4.8, 7.8, 5.7, 8.7], layer: 'house_floor2' },
      { name: 'โถงชั้น 2', at: [5.5, 4.6, 3.7], span: [4.8, 6.38, 3.5, 5.7], layer: 'house_floor2' },
      { name: 'ห้องน้ำ 2', at: [7.1, 4.6, 3.6], span: [6.38, 7.8, 3.5, 5.7], layer: 'house_floor2' },
    ],
  },
  structure: {
    label: 'โครงสร้าง',
    file: 'structure.glb',
    layers: [
      { id: 's_roof', group: 'หลังคา', label: 'โครงเหล็กหลังคา' },
      { id: 's_purlins', group: 'หลังคา', label: 'แปเหล็ก' },
      { id: 's_columns2', group: 'ชั้น 2', label: 'เสาชั้น 2', rebar: 'r_columns2' },
      { id: 's_slabs2', group: 'ชั้น 2', label: 'พื้นชั้น 2', rebar: 'r_slabs2' },
      { id: 's_beams2', group: 'ชั้น 2', label: 'คานชั้น 2', rebar: 'r_beams2' },
      { id: 's_columns1', group: 'ชั้น 1', label: 'เสาชั้น 1', rebar: 'r_columns1' },
      { id: 's_slabs1', group: 'ชั้น 1', label: 'พื้นชั้น 1', rebar: 'r_slabs1' },
      { id: 's_beams1', group: 'ชั้น 1', label: 'คานคอดิน', rebar: 'r_beams1' },
      { id: 's_footings', group: 'ฐานราก', label: 'ฐานราก', rebar: 'r_footings' },
      { id: 's_piles', group: 'ฐานราก', label: 'เสาเข็ม (ย่อเหลือ 5.33 ม.)' },
    ],
    presets: [
      {
        label: 'ทั้งหมด',
        show: ['s_roof', 's_purlins', 's_columns2', 's_slabs2', 's_beams2', 's_columns1', 's_slabs1', 's_beams1',
          's_footings', 's_piles'],
        view: FRONT,
      },
      { label: 'ฐานราก', show: ['s_footings', 's_piles'], view: FRONT },
      { label: 'ชั้น 1', show: ['s_footings', 's_columns1', 's_slabs1', 's_beams1'], view: ABOVE },
      { label: 'ชั้น 2', show: ['s_columns2', 's_slabs2', 's_beams2'], view: ABOVE },
      { label: 'โครงหลังคา', show: ['s_roof', 's_purlins'], view: ABOVE },
    ],
  },
};

// elevations as numbered on the drawings (A-04..A-07); dir = from the building towards the viewer (glTF axes)
export const ELEVATIONS = [
  { label: '1 หน้า', dir: [0, 0, 1] },
  { label: '2 ซ้าย', dir: [-1, 0, 0] },
  { label: '3 หลัง', dir: [0, 0, -1] },
  { label: '4 ขวา', dir: [1, 0, 0] },
];

// plans as on the drawings. floor = the layer whose rooms are named; cut = height of the horizontal cut
// (1 m above the floor: +0.70 and +3.70).
export const PLANS = [
  { label: 'แปลนชั้น 1', floor: 'house_floor1', show: ['house_floor1', 'house_site'], cut: 1.7 },
  { label: 'แปลนชั้น 2', floor: 'house_floor2', show: ['house_floor2', 'house_floor1', 'house_site'], cut: 4.7 },
];

// sections A-A (A-08) and B-B (A-09). axis/at = cut plane in plan coordinates (as rooms.at).
// A-A cuts between grids 3 and 4, keeps the grid 1 side and is seen from grid 4;
// B-B cuts through the stair, keeps the back (grid A) and is seen from the front.
export const SECTIONS = {
  A: { label: 'A-A', axis: 'x', at: 5.5, min: 0.1, max: 8.2, keep: -1, dir: [1, 0, 0], dir3d: [1, 0.5, 0.55] },
  B: { label: 'B-B', axis: 'y', at: 4.9, min: -1.4, max: 9.8, keep: 1, dir: [0, 0, 1], dir3d: [0.55, 0.5, 1] },
};

/** Does the cut at `at` pass through a room's plan rectangle [x0, x1, y0, y1]? */
export function crosses([x0, x1, y0, y1], section, at) {
  const [a, b] = section.axis === 'x' ? [x0, x1] : [y0, y1];
  return a < at && at < b;
}

// rooms with a warm lamp at night (dark theme); names as in MODELS.house.rooms
export const NIGHT_LAMPS = ['ห้องรับแขก', 'ทานอาหาร', 'พักผ่อน', 'ครัว', 'เฉลียง', 'โถงชั้น 2', 'ห้องนอนใหญ่', 'ห้องนอน 2'];

export const REBAR_FILE = 'rebar.glb';

// materials faded when rebar is on (roof steel stays solid); names from kannikar_house.blend
export const CONCRETE = /^STR_(Concrete|Pile)$/;
