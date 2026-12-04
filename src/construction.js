// Construction sequence. Time t runs from 0 to BUILD_STEPS.length; step i happens while t goes from i to i + 1.
// What is on screen depends only on t, so the slider can jump anywhere.
const concrete = (label, id) => ({ label, add: [`s_${id}`], rebar: [`r_${id}`] });

export const BUILD_STEPS = [
  { label: 'เสาเข็ม', add: ['s_piles'] },
  concrete('ฐานราก', 'footings'),
  concrete('คานคอดิน', 'beams1'),
  concrete('เสาชั้น 1', 'columns1'),
  concrete('พื้นชั้น 1', 'slabs1'),
  concrete('คานชั้น 2', 'beams2'),
  concrete('เสาชั้น 2', 'columns2'),
  concrete('พื้นชั้น 2', 'slabs2'),
  { label: 'โครงเหล็กหลังคา', add: ['s_roof'] },
  { label: 'แปเหล็ก', add: ['s_purlins'] },
  { label: 'ผนังและงานสถาปัตย์ ชั้น 1', add: ['house_floor1'], remove: ['s_beams1', 's_columns1', 's_slabs1'] },
  { label: 'ผนังและงานสถาปัตย์ ชั้น 2', add: ['house_floor2'], remove: ['s_beams2', 's_columns2', 's_slabs2'] },
  { label: 'มุงกระเบื้องหลังคา', add: ['house_roof'], remove: ['s_roof', 's_purlins'] },
  { label: 'บ้านเสร็จสมบูรณ์', add: ['house_site'], remove: ['s_piles', 's_footings'] },
];

/** { layer id: share built, 0..1 from the bottom up } for every layer on screen at time t. */
export function frameAt(t) {
  const shown = {};
  BUILD_STEPS.forEach((step, i) => {
    const p = Math.min(1, Math.max(0, t - i));
    if (p === 0) return;
    // concrete work: the bars go up in the first half of the step, the concrete is poured in the second
    const pour = step.rebar ? Math.max(0, p * 2 - 1) : p;
    if (step.rebar && p < 1) for (const id of step.rebar) shown[id] = Math.min(1, p * 2);
    if (pour > 0) for (const id of step.add) shown[id] = pour;
    if (p === 1) for (const id of step.remove ?? []) delete shown[id]; // now covered by the finished work
  });
  return shown;
}

export const stepAt = (t) => Math.min(BUILD_STEPS.length - 1, Math.max(0, Math.ceil(t) - 1));

/** How a layer is revealed: piles are driven down from the footings, horizontal members are laid along x, the rest rise from the bottom. */
export const sweepOf = (id) => (id === 's_piles' ? 'down' : /^[sr]_(beams|slabs)\d$|^s_purlins$/.test(id) ? 'x' : 'up');
