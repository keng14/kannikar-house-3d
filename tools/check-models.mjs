// npm test: every layer the app lists must exist as a mesh in its GLB, and presets must name real layers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { CONCRETE, MODELS, NIGHT_LAMPS, PLANS, REBAR_FILE, SECTIONS, crosses } from '../src/layers.js';
import { ROOF_MATERIAL, roofUV } from '../src/roofTiles.js';
import { cutPlane } from '../src/sectionCut.js';
import { line, sum, toCsv } from '../src/boqMath.js';
import { RIG_NAMES } from '../src/rigs.js';
import { BUILD_STEPS, frameAt, stepAt, sweepOf } from '../src/construction.js';
import { DAY, clock, sunAt } from '../src/lighting.js';

function gltf(file) {
  const data = readFileSync(new URL(`../public/models/${file}`, import.meta.url));
  assert.equal(data.toString('ascii', 0, 4), 'glTF', `${file} is not a GLB`);
  return JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
}

function hasLayers(file, ids) {
  const names = new Set(gltf(file).nodes.filter((n) => n.mesh !== undefined).map((n) => n.name));
  for (const id of ids) assert.ok(names.has(id), `${file}: missing layer ${id}`);
  assert.equal(names.size, ids.length, `${file}: has layers the app does not list`);
}

for (const model of Object.values(MODELS)) {
  const ids = model.layers.map((l) => l.id);
  hasLayers(model.file, ids);
  const grouped = model.layers.filter((l) => l.group).length;
  assert.ok(grouped === 0 || grouped === ids.length, `${model.file}: group all layers or none`);
  for (const room of model.rooms ?? []) {
    assert.ok(ids.includes(room.layer) && room.at.length === 3, `room ${room.name}: bad layer or position`);
  }
  for (const preset of model.presets) {
    for (const id of preset.show) assert.ok(ids.includes(id), `preset ${preset.label}: unknown layer ${id}`);
  }
}
hasLayers(REBAR_FILE, MODELS.structure.layers.flatMap((l) => l.rebar ?? []));
assert.ok(gltf(MODELS.structure.file).materials.some((m) => CONCRETE.test(m.name)), 'no concrete material to fade');

// construction sequence: only real layers, and it ends as the finished house
const allIds = new Set(Object.values(MODELS).flatMap((m) => m.layers.flatMap((l) => [l.id, l.rebar])).filter(Boolean));
for (const step of BUILD_STEPS) {
  for (const id of [...step.add, ...(step.rebar ?? []), ...(step.remove ?? [])]) assert.ok(allIds.has(id), `step ${step.label}: unknown layer ${id}`);
}
assert.deepEqual(frameAt(0), {});
assert.deepEqual(frameAt(1.25), { s_piles: 1, r_footings: 0.5 }); // bars first
assert.deepEqual(frameAt(1.75), { s_piles: 1, r_footings: 1, s_footings: 0.5 }); // then concrete
assert.deepEqual(Object.keys(frameAt(BUILD_STEPS.length)).sort(), MODELS.house.layers.map((l) => l.id).sort());
assert.deepEqual(['s_piles', 'r_slabs1', 's_columns1'].map(sweepOf), ['down', 'x', 'up']);
assert.equal(stepAt(0), 0);
assert.equal(stepAt(2), 1);
assert.equal(stepAt(BUILD_STEPS.length), BUILD_STEPS.length - 1);

// site machines: every node the animation moves must exist in rigs.glb
const rigNodes = new Set(gltf('rigs.glb').nodes.map((n) => n.name));
for (const name of RIG_NAMES) assert.ok(rigNodes.has(name), `rigs.glb: missing node ${name}`);

// daylight: the sun stays above the horizon, moves left to right and is highest and brightest at noon
for (let h = DAY.min; h <= DAY.max; h += 0.25) assert.ok(sunAt(h).dir[1] > 0 && sunAt(h).sun > 0, `sun at ${h}`);
assert.ok(sunAt(8).dir[0] < 0 && sunAt(16).dir[0] > 0 && sunAt(12).dir[2] > 0);
assert.ok(sunAt(12).dir[1] > sunAt(8).dir[1] && sunAt(12).sun > sunAt(17).sun);
assert.ok(Math.abs(Math.hypot(...sunAt(9.5).dir) - 1) < 1e-9);
assert.equal(clock(9.25), '9:15');

// the ridge caps keep their own plain material, so the tile pattern is not wrapped round them
assert.ok(gltf(MODELS.house.file).materials.some((m) => m.name === 'RoofRidge'), 'no ridge material');

// roof texture: the material must exist, and UVs must follow the slope
assert.ok(gltf(MODELS.house.file).materials.some((m) => m.name === ROOF_MATERIAL), 'no roof tile material');
const pitch = (28 * Math.PI) / 180;
const normal = new Vector3(0, Math.cos(pitch), Math.sin(pitch)); // front slope
const onSlope = (x, run) => roofUV(new Vector3(x, 6.35 + run * Math.tan(pitch), 1 - run), normal);
assert.deepEqual(onSlope(0, 0).map(Math.abs), [0, 0]);
assert.ok(Math.abs(onSlope(0.6, 0)[0] - 1) < 1e-9, 'two 0.30 m tiles along the eave = one repeat');
assert.ok(Math.abs(onSlope(0, 0.64 * Math.cos(pitch))[1] - 1) < 1e-9, 'two 0.32 m courses up the slope = one repeat');

// plans: each shows its floor, and the floor is one of the house layers
const houseLayers = new Set(MODELS.house.layers.map((l) => l.id));
assert.equal(PLANS.length, 2);
for (const plan of PLANS) {
  assert.ok(houseLayers.has(plan.floor) && plan.show.includes(plan.floor), `plan ${plan.label}: bad floor`);
  assert.ok(plan.show.every((id) => houseLayers.has(id)), `plan ${plan.label}: unknown layer`);
}

// night lamps: every name must be a room, so a renamed room cannot silently lose its lamp
const roomNames = new Set(MODELS.house.rooms.map((r) => r.name));
for (const name of NIGHT_LAMPS) assert.ok(roomNames.has(name), `night lamp for unknown room ${name}`);

// sections: the default cuts name the same rooms as drawings A-A and B-B, and keep the right side
const cutRooms = (s) => MODELS.house.rooms.filter((r) => crosses(r.span, s, s.at)).map((r) => r.name).sort();
// rooms the cuts pass through, as on drawings A-08 and A-09
assert.deepEqual(cutRooms(SECTIONS.A),
  ['เฉลียง', 'ห้องรับแขก', 'พักผ่อน', 'ทานอาหาร', 'ห้องนอนใหญ่', 'โถงชั้น 2', 'ห้องนอน 3'].sort());
assert.deepEqual(cutRooms(SECTIONS.B), ['พักผ่อน', 'บันได', 'โถงชั้น 2', 'ห้องน้ำ 2'].sort());
const keeps = (s, x, y) => cutPlane(s, s.at).distanceToPoint(new Vector3(x, 1, -y)) > 0;
assert.ok(keeps(SECTIONS.A, 2, 4) && !keeps(SECTIONS.A, 7, 4), 'A-A keeps the grid 1 side');
assert.ok(keeps(SECTIONS.B, 4, 8) && !keeps(SECTIONS.B, 4, 1), 'B-B keeps the back');

// BOQ: quantities that follow directly from the drawings, and the page arithmetic
const boq = JSON.parse(readFileSync(new URL('../public/boq.json', import.meta.url), 'utf8'));
const qty = Object.fromEntries(boq.map((i) => [i.id, i.qty]));
assert.equal(Object.keys(qty).length, boq.length, 'duplicate BOQ id');
assert.ok(boq.every((i) => i.qty > 0 && i.name && i.unit && i.group), 'incomplete BOQ row');
assert.ok(boq.every((i) => i.material > 0 && i.labour > 0 && i.priceNote), 'BOQ row without price');
assert.equal(qty.pile, 13);
assert.equal(qty['footing-concrete'], 1.053); // 13 x 0.45 x 0.45 x 0.40
assert.equal(qty.plate, 13);
assert.deepEqual(['D1', 'D3', 'D4', 'D5', 'D6', 'W1', 'W2', 'W2A', 'W7', 'W8', 'W9'].map((c) => qty[`open-${c}`]),
  [1, 3, 3, 1, 1, 8, 2, 1, 1, 3, 2]);
assert.ok(qty['roof-tile'] > 105 && qty['roof-tile'] < 111, 'roof area'); // 95.5 m2 on plan at 28 degrees
assert.deepEqual([qty.toilet, qty.basin, qty.shower], [3, 3, 3]);
const row = { id: 'x', group: 'g', name: 'a "b"', unit: 'u', qty: 10, basis: '' };
assert.deepEqual(line(row, { waste: '10', material: '5', labour: '2' }), { quantity: 11, amount: 77 });
assert.equal(line(row, { waste: '', material: '-3', labour: 'abc' }).amount, 0);
assert.equal(sum([row], { x: { material: '2' } }), 20);
assert.equal(line({ ...row, material: 3, labour: 4 }, undefined).amount, 70); // untouched price uses the estimate
assert.equal(line({ ...row, material: 3 }, { material: '' }).amount, 0); // cleared price counts as 0, not the estimate
assert.ok(toCsv([row], {}).startsWith('﻿') && toCsv([row], {}).includes('"a ""b"""'));

console.log('models OK');
