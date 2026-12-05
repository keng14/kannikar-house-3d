import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { CONCRETE, ELEVATIONS, MODELS, NIGHT_LAMPS, PLANS, REBAR_FILE, SECTIONS, crosses } from './layers.js';
import { ROOF_MATERIAL, applyRoofTiles } from './roofTiles.js';
import { CAR_ICON, buildBay, buildCar } from './car.js';
import { createSectionCut } from './sectionCut.js';
import { apply, getLang, setLang, tr } from './i18n.js';
import { buildRigs } from './rigs.js';
import { BUILD_STEPS, frameAt, stepAt, sweepOf } from './construction.js';
import { DAY, clock, sunAt } from './lighting.js';
import { buildApron } from './scenery.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = (id) => document.getElementById(id);
const view = $('view');
const panel = $('panel');
const phone = matchMedia('(max-width: 820px) and (min-height: 501px)')  // phones and tablets in portrait: bottom sheet;

// ---------------------------------------------------------------- scene
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true }); // stencil: section fill
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; // soft shadows from the sun onto the house and ground
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping; // keeps brick and roof colours closer to the model
renderer.toneMappingExposure = 0.9; // keeps the cream walls from washing out in the morning sun

view.append(renderer.domElement);
const labelRenderer = new CSS2DRenderer(); // room names as HTML over the canvas
labelRenderer.domElement.className = 'labels';
view.append(labelRenderer.domElement);

const scene = new THREE.Scene();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
// soft image-based light so shaded sides keep their shape and glass has something to reflect
const pmrem = new THREE.PMREMGenerator(renderer);
const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();
const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x7d745f, 0.6); // blue sky above, warm ground bounce below
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
const fill = new THREE.DirectionalLight(0xdbe8ff, 0.4); // from the far side, no shadow
fill.position.set(8, 5, -9);
const HOUSE_CENTRE = new THREE.Vector3(3.9, 2, -3.5);
sun.target.position.copy(HOUSE_CENTRE);
sun.castShadow = true; // one shadow-casting sun keeps the phone GPU budget
Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 });
Object.assign(sun.shadow, { bias: -0.0002, normalBias: 0.025, radius: 3 });
sun.shadow.mapSize.set(2048, 2048);
scene.add(hemi, sun, sun.target, fill);
const apron = buildApron();
scene.add(apron);
const car = buildCar();
const bay = buildBay();
scene.add(car, bay);
const rigs = buildRigs();
scene.add(rigs);
// night (dark theme): warm lamps in the rooms that are lit and glowing windows; off in day
const lamps = MODELS.house.rooms.filter((r) => NIGHT_LAMPS.includes(r.name)).map((r) => {
  const lamp = new THREE.PointLight(0xffc98a, 0, 10, 1.5);
  lamp.position.set(r.at[0], r.at[2] + 2.2, -r.at[1]);
  scene.add(lamp);
  return lamp;
});
let night = false;
let hour = DAY.start;
function applyLight() {
  const day = sunAt(hour);
  const low = document.documentElement.classList.contains('low'); // low graphics: no environment map
  sun.position.set(...(night ? [-0.4, 0.8, 0.45] : day.dir)).multiplyScalar(30).add(HOUSE_CENTRE);
  sun.color.set(night ? 0x9db4ff : day.color); // moonlight at night
  sun.intensity = night ? 0.3 : day.sun;
  hemi.intensity = (night ? 0.25 : day.sky) + (low ? 0.35 : 0);
  fill.intensity = night ? 0.05 : 0.4;
  scene.environment = low ? null : environment;
  scene.environmentIntensity = night ? 0.06 : day.environment;
  for (const lamp of lamps) lamp.intensity = night ? 7 : 0;
  for (const mesh of Object.values(meshes)) {
    mesh.traverse((o) => {
      if (o.material?.name !== 'Glass') return;
      o.material.emissive.set(night ? 0xffb35c : 0x000000);
      o.material.emissiveIntensity = night ? 0.7 : 0;
    });
  }
  $('sun-time').disabled = night;
  $('sun-time-value').textContent = clock(hour);
  render();
}
const perspective = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500); // elevations and sections, true to scale
let camera = perspective;
let flatHalfHeight = 10; // metres from the middle to the top edge of the flat view
const sectionCut = createSectionCut(scene, renderer);
const planCutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0); // keeps everything below the height
const planCut = (height) => { planCutPlane.constant = height; return planCutPlane; };
const controls = new OrbitControls(camera, renderer.domElement);
const render = () => { // draw only when something changes
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
};
controls.addEventListener('change', render);

// orbit camera: circles the building (one turn in 30 s) until switched off; dragging still works
controls.autoRotateSpeed = 2;
let lastFrame;
function setOrbit(on) {
  controls.autoRotate = on;
  lastFrame = undefined;
  renderer.setAnimationLoop(on ? (time) => {
    controls.update((time - (lastFrame ?? time)) / 1000);
    lastFrame = time;
  } : null);
  const label = tr(on ? 'หยุดหมุนรอบอาคาร' : 'หมุนรอบอาคาร');
  Object.assign($('orbit'), { ariaPressed: String(on), ariaLabel: label, title: label });
}

// state is declared early because the room labels read it when they are first drawn
const state = {
  model: 'house',
  rebar: false,
  names: true,
  dims: false,
  lowGfx: false,
  preset: { house: 0, structure: 0 }, // null once the user changes a checkbox
  shown: Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, new Set(m.presets[0].show)])),
  openGroups: new Set(),
  build: null, // construction animation: { t, playing, ready }
  drawing: null, // { elevation: index } or { section: 'A' | 'B', at }; null = free 3D view
  section3d: true, // sections open as a 3D cutaway; false = flat drawing
};
const roomSize = ({ span: [x0, x1, y0, y1] }) => `${(x1 - x0).toFixed(1)} × ${(y1 - y0).toFixed(1)} ${tr('ม.')}`;
const roomText = (room) => [tr(room.name), room.cars && tr(`${room.cars} คัน`), state.dims && roomSize(room)]
  .filter(Boolean).join(' · ');
const paintRoom = (room) => { // name text, plus the car symbol where the room parks cars
  const el = room.label.element;
  el.textContent = roomText(room);
  if (room.cars) el.insertAdjacentHTML('afterbegin', CAR_ICON);
};
const rooms = MODELS.house.rooms.map((room) => {
  const el = document.createElement('div');
  el.className = 'room';
  const label = new CSS2DObject(el);
  const [x, y, level] = room.at;
  label.position.set(x, level + 1, -y); // Blender z-up to glTF y-up, 1 m above the floor
  label.visible = false;
  scene.add(label);
  const item = { ...room, label };
  paintRoom(item);
  return item;
});

// colour choices: null keeps the colour from the model. Roof tiles are lit brighter in code (x1.35), so they get the same boost.
const ROOF_COLORS = [['สีเดิม', null], ['เทาเข้ม', '#4a4f55'], ['น้ำตาลดิน', '#6b4a32'], ['เขียวเข้ม', '#3f5a4a']];
const WALL_COLORS = [['สีเดิม', null], ['ขาว', '#f1efe8'], ['เทาอ่อน', '#c9c9c4'], ['เขียวเซจ', '#b9c4a8']];
const TRIM_COLORS = [['สีเดิม', null], ['ขาว', '#f7f5ef'], ['เทาอ่อน', '#bdbdb8'], ['น้ำตาลดิน', '#6b4a32']];
const paints = {}; // material name -> [{ material, original }]
const WALL = 'Wall'; // material names from kannikar_house.blend
const TRIM = 'Trim';
function collectPaints() {
  const found = (root, name) => {
    const list = [];
    root?.traverse((o) => { for (const m of [o.material].flat()) if (m?.name === name) list.push(m); });
    return list;
  };
  // the model shares one wall material across both floors; give floor 2 its own so they can differ
  meshes.house_floor2?.traverse((o) => {
    if (o.material?.name === WALL) o.material = o.material.clone();
  });
  paints.roof = [...found(meshes.house_roof, ROOF_MATERIAL), ...found(meshes.house_roof, 'RoofRidge')]; // tiles first
  paints.wall1 = found(meshes.house_floor1, WALL);
  paints.wall2 = found(meshes.house_floor2, WALL);
  paints.trim = ['house_roof', 'house_floor1', 'house_floor2'].flatMap((id) => found(meshes[id], TRIM));
  for (const kind of Object.keys(paints)) {
    paints[kind] = [...new Set(paints[kind])].map((material) => ({ material, original: material.color.clone() }));
  }
}
function paint(kind, hex) {
  for (const { material, original } of paints[kind]) {
    if (!hex) { material.color.copy(original); continue; }
    material.color.set(hex);
    if (material.map) material.color.multiplyScalar(1.35); // see applyRoofTiles
    if (material.name === 'RoofRidge') material.color.multiplyScalar(0.75); // caps read a shade darker than tiles
  }
  render();
}
function swatches(id, choices, kind) {
  const box = $(id);
  for (const [name, hex] of choices) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.ta = 'aria-label,title';
    b.setAttribute('aria-label', name);
    b.title = name;
    b.setAttribute('aria-pressed', String(!hex));
    // the original swatch shows the colour the model really has
    b.style.setProperty('--c', hex ?? `#${paints[kind]?.[0]?.original.getHexString() ?? 'c0b090'}`);
    b.addEventListener('click', () => {
      for (const other of box.children) other.setAttribute('aria-pressed', String(other === b));
      paint(kind, hex);
    });
    box.append(b);
  }
}

// dimension lines around the whole house: width along the front, length down the right, height at the left corner
const dims = new THREE.Group();
scene.add(dims);
const dimLabels = []; // { obj, el, key, value } in metres
let dimsBuilt = false;
const paintDims = () => {
  for (const { el, key, value } of dimLabels) el.textContent = `${tr(key)} ${value.toFixed(2)} ${tr('ม.')}`;
};
function buildDims() {
  const box = new THREE.Box3();
  for (const layer of MODELS.house.layers) if (!layer.noFit) box.expandByObject(meshes[layer.id]);
  const { min, max } = box;
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const gy = min.y, zf = max.z + 1.2, xr = max.x + 1.2, xl = min.x - 1.2; // ground line, offsets from the walls
  const segments = [
    [v(min.x, gy, zf), v(max.x, gy, zf)],
    [v(min.x, gy, max.z + 0.1), v(min.x, gy, zf + 0.2)], [v(max.x, gy, max.z + 0.1), v(max.x, gy, zf + 0.2)],
    [v(min.x - 0.2, gy, zf - 0.2), v(min.x + 0.2, gy, zf + 0.2)], [v(max.x - 0.2, gy, zf - 0.2), v(max.x + 0.2, gy, zf + 0.2)],
    [v(xr, gy, min.z), v(xr, gy, max.z)],
    [v(max.x + 0.1, gy, min.z), v(xr + 0.2, gy, min.z)], [v(max.x + 0.1, gy, max.z), v(xr + 0.2, gy, max.z)],
    [v(xr - 0.2, gy, min.z - 0.2), v(xr + 0.2, gy, min.z + 0.2)], [v(xr - 0.2, gy, max.z - 0.2), v(xr + 0.2, gy, max.z + 0.2)],
    [v(xl, gy, max.z), v(xl, max.y, max.z)],
    [v(min.x - 0.1, gy, max.z), v(xl - 0.2, gy, max.z)], [v(min.x - 0.1, max.y, max.z), v(xl - 0.2, max.y, max.z)],
    [v(xl - 0.2, gy, max.z), v(xl + 0.2, gy, max.z)], [v(xl - 0.2, max.y, max.z), v(xl + 0.2, max.y, max.z)],
  ];
  const lines = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(segments.flat()),
    new THREE.LineBasicMaterial({ color: 0xd9480f, depthTest: false, transparent: true }),
  );
  lines.renderOrder = 999; // drawn over the walls
  dims.add(lines);
  const text = [
    ['กว้าง', max.x - min.x, (max.x + min.x) / 2, gy + 0.3, zf + 0.4],
    ['ยาว', max.z - min.z, xr + 0.4, gy + 0.3, (max.z + min.z) / 2],
    ['สูง', max.y - min.y, xl - 0.4, (max.y + min.y) / 2, max.z],
  ];
  for (const [key, value, x, y, z] of text) {
    const el = document.createElement('div');
    el.className = 'room';
    const obj = new CSS2DObject(el);
    obj.position.set(x, y, z);
    dims.add(obj);
    dimLabels.push({ obj, el, key, value });
  }
  paintDims();
  dimsBuilt = true;
}

// canvas hidden by controls: left of the panel on desktop; toolbar and bottom sheet on phones
function covered() {
  if (state.build) { // only the toolbar and the player cover the canvas
    const toolbar = $('toolbar');
    return { left: 0, top: phone.matches ? toolbar.offsetTop + toolbar.offsetHeight : 0, bottom: $('player').offsetHeight };
  }
  if (phone.matches) {
    const toolbar = $('toolbar');
    return { left: 0, top: toolbar.offsetTop + toolbar.offsetHeight, bottom: panel.offsetHeight };
  }
  const open = !panel.classList.contains('closed');
  return { left: open ? panel.offsetLeft + panel.offsetWidth : 0, top: 0, bottom: 0 };
}

// keep the model centred in the uncovered area
function resize() {
  const { clientWidth: w, clientHeight: h } = view;
  const { left, top, bottom } = covered();
  renderer.setSize(w, h, false);
  labelRenderer.setSize(w, h);
  perspective.aspect = w / h;
  Object.assign(flat, {
    left: -flatHalfHeight * (w / h), right: flatHalfHeight * (w / h), top: flatHalfHeight, bottom: -flatHalfHeight,
  });
  for (const each of [perspective, flat]) {
    each.setViewOffset(w, h, -left / 2, (bottom - top) / 2, w, h); // also updates the projection
  }
  render();
}
const observer = new ResizeObserver(resize);
observer.observe(view);
observer.observe(panel);

// ---------------------------------------------------------------- state and loading
const isFlat = () => Boolean(state.drawing && !(state.drawing.section && state.section3d));
const meshes = {}; // layer id -> Object3D, filled as files load
const files = {}; // file -> promise
const loader = new GLTFLoader();

// claude.ai does not serve .glb, so its build (tools/artifact.mjs) ships each model as base64 text and sets the flag
async function fetchModel(file) {
  const url = `${import.meta.env.BASE_URL}models/${file}`;
  if (!window.MODELS_AS_TEXT) return loader.loadAsync(url);
  const response = await fetch(`${url}.txt`);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  const bytes = Uint8Array.from(atob((await response.text()).trim()), (c) => c.charCodeAt(0));
  return loader.parseAsync(bytes.buffer, '');
}

function load(file, ids) {
  files[file] ??= fetchModel(file).then((gltf) => {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material.name === 'Glass') Object.assign(o.material, { roughness: 0.08, metalness: 0.45, envMapIntensity: 2.2 });
      if (o.material.name === 'Grass') apron.material.color.copy(o.material.color);
    });
    for (const id of ids) {
      const object = gltf.scene.getObjectByName(id);
      if (!object) throw new Error(`${file}: layer ${id} is missing`);
      object.visible = false;
      meshes[id] = object;
    }
    scene.add(gltf.scene);
    if (ids.includes('house_roof')) {
      applyRoofTiles(meshes.house_roof, renderer);
      collectPaints();
      if (!$('roof-colors').children.length) { swatches('roof-colors', ROOF_COLORS, 'roof'); swatches('wall1-colors', WALL_COLORS, 'wall1'); swatches('wall2-colors', WALL_COLORS, 'wall2'); swatches('trim-colors', TRIM_COLORS, 'trim'); apply(); }
    }
    applyLight();
  }).catch((error) => {
    delete files[file]; // allow a retry
    throw error;
  });
  return files[file];
}

function needed() {
  const model = MODELS[state.model];
  const list = [load(model.file, model.layers.map((l) => l.id))];
  if (state.model === 'structure' && state.rebar) {
    list.push(load(REBAR_FILE, model.layers.flatMap((l) => l.rebar ?? [])));
  }
  return list;
}

// ---------------------------------------------------------------- visibility and camera
function applyVisibility() {
  if (state.build) {
    drawBuild();
    return;
  }
  apron.visible = car.visible = bay.visible = state.model === 'house' && state.shown.house.has('house_site');
  for (const [key, model] of Object.entries(MODELS)) {
    for (const layer of model.layers) {
      const on = key === state.model && state.shown[key].has(layer.id);
      if (meshes[layer.id]) meshes[layer.id].visible = on;
      if (meshes[layer.rebar]) meshes[layer.rebar].visible = on && state.rebar;
    }
  }
  for (const layer of MODELS.structure.layers) {
    meshes[layer.id]?.traverse(({ material }) => {
      if (!material || !CONCRETE.test(material.name)) return;
      if (material.transparent !== state.rebar) material.needsUpdate = true;
      material.transparent = state.rebar;
      material.opacity = state.rebar ? 0.12 : 1;
      material.depthWrite = !state.rebar;
    });
  }
  const section = SECTIONS[state.drawing?.section];
  const layers = MODELS[state.model].layers.flatMap((l) => [meshes[l.id], meshes[l.rebar]]).filter(Boolean);
  // with rebar on, a solid fill would hide the bars
  sectionCut.show(section ?? null, state.drawing?.at, state.rebar && state.model === 'structure' ? [] : layers);
  if (state.drawing?.plan !== undefined) renderer.clippingPlanes = [planCut(PLANS[state.drawing.plan].cut)];
  // 3D: a room is named when nothing above hides it; outside areas are also named on the closed house.
  // section: the rooms the cut passes through. elevation: none.
  const has = (id) => state.shown.house.has(id);
  for (const { at, span, layer, outside, label } of rooms) {
    const open = !has('house_roof') && (layer === 'house_floor2' || !has('house_floor2'));
    const closed = outside && has('house_roof') && has('house_floor2') && has('house_floor1');
    const plan = state.drawing?.plan;
    const named = section ? crosses(span, section, state.drawing.at)
      : plan !== undefined ? layer === PLANS[plan].floor : !state.drawing && (open || closed);
    const [x, y] = [section?.axis === 'x' ? state.drawing.at : at[0], section?.axis === 'y' ? state.drawing.at : at[1]];
    label.position.set(x, at[2] + 1, -y);
    // CSS2DRenderer hides only on exactly `false`
    label.visible = Boolean(state.names && state.model === 'house' && has(layer) && meshes[layer] && named);
  }
  if (state.dims && state.model === 'house' && !dimsBuilt && meshes.house_roof && meshes.house_floor1) buildDims();
  const showDims = Boolean(state.dims && state.model === 'house' && dimsBuilt);
  dims.visible = showDims;
  for (const { obj } of dimLabels) obj.visible = showDims; // CSS2D labels ignore their group's visibility
  render();
}

// flat camera for elevations and 2D sections, perspective otherwise
function useCamera() {
  camera = isFlat() ? flat : perspective;
  controls.object = camera;
  flat.up.set(...(state.drawing?.plan !== undefined ? [0, 0, -1] : [0, 1, 0])); // plans: grid A at the top
  controls.enableRotate = !isFlat(); // drawings stay square
  controls.mouseButtons.LEFT = isFlat() ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  controls.touches.ONE = isFlat() ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
}

function fitFlat(direction) {
  const box = visibleBox();
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const { clientWidth: w, clientHeight: h } = view;
  const { left, top, bottom } = covered();
  const fromAbove = direction[1] > 0.9; // a plan: depth runs up the screen
  const across = fromAbove ? size.x : direction[0] ? size.z : size.x;
  const forHeight = ((fromAbove ? size.z : size.y) / 2) * (h / (h - top - bottom));
  const forWidth = (across / 2) * (w / (w - left)) / (w / h);
  flatHalfHeight = Math.max(forHeight, forWidth) * 1.1;
  flat.zoom = 1;
  flat.position.copy(new THREE.Vector3(...direction).multiplyScalar(100).add(center));
  controls.target.copy(center);
  resize();
  controls.update();
  render();
}

function drawingDirection() {
  if (state.drawing.plan !== undefined) return [0, 1, 0.0001]; // seen from above
  const section = SECTIONS[state.drawing.section];
  if (!section) return ELEVATIONS[state.drawing.elevation].dir;
  return state.section3d ? section.dir3d : section.dir;
}

function openDrawing(drawing) {
  setOrbit(false);
  state.drawing = drawing;
  state.preset[state.model] = 0; // drawings start from the whole building
  state.shown[state.model] = new Set(drawing.plan !== undefined ? PLANS[drawing.plan].show : MODELS[state.model].presets[0].show);
  useCamera();
  refresh(drawingDirection());
}

function closeDrawing() {
  if (!state.drawing) return;
  state.drawing = null;
  useCamera();
}

function setSection3d(on) {
  setOrbit(false);
  state.section3d = on;
  useCamera();
  refresh(drawingDirection());
}

/** Back to the 3D camera, looking from `direction`. */
function view3d(direction) {
  closeDrawing();
  buildPanel();
  applyVisibility();
  fit(direction);
}

function visibleBox() {
  const box = new THREE.Box3();
  for (const layer of MODELS[state.model].layers) {
    if (!layer.noFit && meshes[layer.id]?.visible) box.expandByObject(meshes[layer.id]);
  }
  return box;
}

function fit(direction) {
  if (isFlat()) {
    fitFlat(direction);
    return;
  }
  frame(visibleBox(), direction);
}

/** Put the perspective camera where the whole box fills the uncovered canvas, seen from `direction`. */
function frame(box, direction) {
  if (box.isEmpty()) return;
  const { center, radius } = box.getBoundingSphere(new THREE.Sphere());
  const { clientWidth: w, clientHeight: h } = view;
  const { left, top, bottom } = covered();
  const tan = Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2));
  const narrowest = Math.atan(Math.min(tan * (h - top - bottom) / h, tan * perspective.aspect * (w - left) / w));
  const distance = radius / Math.sin(narrowest);
  moveCamera(new THREE.Vector3(...direction).normalize().multiplyScalar(distance).add(center), center);
}

let flight = 0; // id of the running camera move; any newer move or a drag cancels it
let placed = false; // the first view appears at once
controls.addEventListener('start', () => { flight++; });
function moveCamera(position, target) {
  const mine = ++flight;
  const put = (p, t) => {
    camera.position.copy(p);
    controls.target.copy(t);
    controls.update();
    render();
  };
  if (!placed || reducedMotion.matches) {
    placed = true;
    put(position, target);
    return;
  }
  const fromTarget = controls.target.clone();
  const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(fromTarget));
  const to = new THREE.Spherical().setFromVector3(position.clone().sub(target));
  const turn = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta)); // the short way round
  const began = performance.now();
  const step = (now) => {
    if (mine !== flight || camera !== perspective) return;
    const k = Math.min(1, (now - began) / 600);
    const e = 1 - (1 - k) ** 3; // ease out
    const at = fromTarget.clone().lerp(target, e);
    const offset = new THREE.Vector3().setFromSphericalCoords(
      THREE.MathUtils.lerp(from.radius, to.radius, e), THREE.MathUtils.lerp(from.phi, to.phi, e), from.theta + turn * e);
    put(offset.add(at), at);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const currentDirection = () =>
  state.drawing ? drawingDirection() : MODELS[state.model].presets[state.preset[state.model] ?? 0].view;

function showStatus(text, busy = false) {
  $('status').textContent = text;
  $('status').classList.toggle('busy', busy);
}

let request = 0;
async function refresh(direction) {
  const mine = ++request;
  buildPanel();
  resize();
  applyVisibility();
  showStatus(tr('กำลังโหลดโมเดล…'), true);
  try {
    await Promise.all(needed());
  } catch (error) {
    console.error(error);
    if (mine === request) showStatus(tr('โหลดโมเดลไม่สำเร็จ กดปุ่มเลือกโมเดลอีกครั้งเพื่อลองใหม่'));
    return;
  }
  if (mine !== request) return; // a newer choice is already loading
  showStatus('');
  applyVisibility();
  if (direction) fit(direction);
}

// ---------------------------------------------------------------- construction animation
const STEP_SECONDS = 1.8;
renderer.localClippingEnabled = true;

// show the bottom `share` of a layer, on temporary copies of its materials so the real ones stay untouched
function reveal(layer, share, how = 'up') {
  const parts = [];
  layer.traverse((o) => { if (o.isMesh && !o.userData.isHelper) parts.push(o); });
  if (share >= 1) {
    for (const mesh of parts) {
      if (!mesh.userData.whole) continue;
      for (const m of [mesh.material].flat()) m.dispose();
      mesh.material = mesh.userData.whole;
      delete mesh.userData.whole;
    }
    return;
  }
  layer.userData.box ??= new THREE.Box3().setFromObject(layer);
  const { min, max } = layer.userData.box;
  const plane = layer.userData.plane ??= new THREE.Plane();
  if (how === 'down') plane.set(new THREE.Vector3(0, 1, 0), -(max.y - (max.y - min.y) * share)); // keeps what is above the cut: grows downward
  else if (how === 'x') plane.set(new THREE.Vector3(-1, 0, 0), min.x + (max.x - min.x) * share); // laid from left to right
  else plane.set(new THREE.Vector3(0, -1, 0), min.y + (max.y - min.y) * share);
  for (const mesh of parts) {
    if (mesh.userData.whole) continue;
    mesh.userData.whole = mesh.material;
    const copy = (m) => Object.assign(m.clone(), {
      clippingPlanes: [layer.userData.plane], clipShadows: true,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, // new walls win over the frame inside them
    });
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
  }
}

function drawBuild() {
  if (!state.build.ready) return;
  const shown = frameAt(state.build.t);
  for (const [id, object] of Object.entries(meshes)) {
    object.visible = id in shown;
    reveal(object, shown[id] ?? 1, sweepOf(id));
  }
  apron.visible = car.visible = bay.visible = shown.house_site === 1;
  rigs.visible = true;
  rigs.update(state.build.t);
  dims.visible = false;
  for (const { obj } of dimLabels) obj.visible = false;
  for (const { label } of rooms) label.visible = false;
  renderer.clippingPlanes = [];
  sectionCut.show(null, undefined, []);
  const i = stepAt(state.build.t);
  $('step-name').textContent = `${i + 1}/${BUILD_STEPS.length} · ${tr(BUILD_STEPS[i].label)}`;
  $('timeline').value = state.build.t;
  const label = tr(state.build.playing ? 'หยุดชั่วคราว' : 'เล่น');
  Object.assign($('play'), { ariaPressed: String(state.build.playing), ariaLabel: label, title: label });
  render();
}

function play(on) {
  const build = state.build;
  build.playing = on;
  if (on && build.t >= BUILD_STEPS.length) build.t = 0;
  let last;
  const tick = (time) => {
    if (state.build !== build || !build.playing) return;
    build.t = Math.min(BUILD_STEPS.length, build.t + Math.min(0.1, (time - (last ?? time)) / 1000) / STEP_SECONDS);
    last = time;
    if (build.t >= BUILD_STEPS.length) build.playing = false;
    drawBuild();
    requestAnimationFrame(tick);
  };
  if (on) requestAnimationFrame(tick);
  drawBuild();
}

async function startBuild() {
  closeDrawing();
  const build = { t: 0, playing: false, ready: false };
  state.build = build;
  document.documentElement.classList.add('building');
  $('player').hidden = false;
  $('step-name').textContent = tr('กำลังโหลดโมเดล…');
  resize();
  const { house, structure } = MODELS;
  try {
    await Promise.all([
      load(house.file, house.layers.map((l) => l.id)),
      load(structure.file, structure.layers.map((l) => l.id)),
      load(REBAR_FILE, structure.layers.flatMap((l) => l.rebar ?? [])),
    ]);
  } catch (error) {
    console.error(error);
    if (state.build === build) $('step-name').textContent = tr('โหลดโมเดลไม่สำเร็จ กดปุ่มเลือกโมเดลอีกครั้งเพื่อลองใหม่');
    return;
  }
  if (state.build !== build) return; // closed while loading
  for (const layer of structure.layers) { // solid concrete, whatever the rebar switch last did
    meshes[layer.id].traverse(({ material }) => {
      if (!material || !CONCRETE.test(material.name)) return;
      Object.assign(material, { transparent: false, opacity: 1, depthWrite: true, needsUpdate: true });
    });
  }
  const box = new THREE.Box3(); // frame the whole house, down to the pile tips
  for (const id of ['house_roof', 'house_floor2', 'house_floor1', 's_piles']) box.expandByObject(meshes[id]);
  box.expandByObject(rigs); // keep the machines in view too
  frame(box, MODELS.house.presets[0].view);
  build.ready = true;
  play(!reducedMotion.matches); // reduced motion: start paused, the viewer steps through with the slider
}

function stopBuild() {
  state.build = null;
  document.documentElement.classList.remove('building');
  $('player').hidden = true;
  rigs.visible = false;
  for (const object of Object.values(meshes)) {
    object.visible = false;
    reveal(object, 1);
  }
  refresh(currentDirection());
}

$('build-start').addEventListener('click', startBuild);
$('build-close').addEventListener('click', stopBuild);
addEventListener('keydown', (event) => { if (event.key === 'Escape' && state.build && !document.querySelector('dialog[open]')) stopBuild(); });
$('play').addEventListener('click', () => { if (state.build?.ready) play(!state.build.playing); });
$('timeline').max = BUILD_STEPS.length;
$('timeline').addEventListener('input', (event) => {
  if (!state.build?.ready) return;
  state.build.playing = false;
  state.build.t = Number(event.target.value);
  drawBuild();
});

// ---------------------------------------------------------------- panel
// `key` lets keyboard focus survive a rebuild
function element(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

function button(key, label, pressed, onClick) {
  const el = element('button', { type: 'button', onclick: onClick }, label);
  el.dataset.key = key;
  el.setAttribute('aria-pressed', pressed);
  return el;
}

function checkbox(key, checked, onChange) {
  const el = element('input', { type: 'checkbox', checked });
  el.dataset.key = key;
  el.addEventListener('change', () => onChange(el.checked));
  return el;
}

function setShown(layers, on) {
  for (const { id } of layers) state.shown[state.model][on ? 'add' : 'delete'](id);
  state.preset[state.model] = null;
  refresh(); // keep the camera where the user put it
}

const layerRow = (layer) => element('label', { className: 'check' },
  checkbox(layer.id, state.shown[state.model].has(layer.id), (on) => setShown([layer], on)), tr(layer.label));

function layerGroup(name, layers) {
  const on = layers.filter((l) => state.shown[state.model].has(l.id)).length;
  const all = checkbox(`all-${name}`, on === layers.length, (checked) => setShown(layers, checked));
  all.indeterminate = on > 0 && on < layers.length;
  all.setAttribute('aria-label', `${tr('แสดงทั้งกลุ่ม')} ${tr(name)}`);
  const open = state.openGroups.has(name);
  const toggle = element('button', {
    type: 'button',
    className: 'disclosure',
    onclick: () => {
      state.openGroups[open ? 'delete' : 'add'](name);
      buildPanel();
    },
  }, tr(name), element('small', {}, `${on}/${layers.length}`));
  toggle.dataset.key = `open-${name}`;
  toggle.setAttribute('aria-expanded', open);
  return element('div', { className: 'group' },
    element('div', { className: 'group-head' }, all, toggle),
    element('div', { className: 'group-body', hidden: !open }, ...layers.map(layerRow)));
}

function buildPanel() {
  const key = state.model;
  const model = MODELS[key];
  const focused = document.activeElement?.dataset.key;

  $('tabs').replaceChildren(...Object.entries(MODELS).map(([k, m]) => button(`tab-${k}`, tr(m.label), k === key, () => {
    state.model = k;
    refresh(currentDirection());
  })));
  $('presets').replaceChildren(...model.presets.map((p, i) => button(`preset-${i}`, tr(p.label), state.preset[key] === i, () => {
    closeDrawing();
    state.preset[key] = i;
    state.shown[key] = new Set(p.show);
    refresh(p.view);
  })));
  const { drawing } = state;
  $('plans').replaceChildren(...PLANS.map((p, i) => button(`plan-${i}`, tr(p.label), drawing?.plan === i, () => openDrawing({ plan: i }))));
  $('plans-box').hidden = key !== 'house';
  $('elevations').replaceChildren(...ELEVATIONS.map((e, i) =>
    button(`elevation-${i}`, tr(e.label), drawing?.elevation === i, () => openDrawing({ elevation: i }))));
  $('sections').replaceChildren(...Object.entries(SECTIONS).map(([id, s]) =>
    button(`section-${id}`, s.label, drawing?.section === id, () => openDrawing({ section: id, at: s.at }))));
  const section = SECTIONS[drawing?.section];
  $('cut-box').hidden = !section;
  $('section-mode').replaceChildren(...[['mode-3d', 'ตัด 3 มิติ', true], ['mode-2d', 'รูปตัด 2 มิติ', false]]
    .map(([id, label, on]) => button(id, tr(label), state.section3d === on, () => setSection3d(on))));
  if (section) {
    Object.assign($('cut'), { min: section.min, max: section.max, value: drawing.at });
    $('cut-value').textContent = `${drawing.at.toFixed(1)} ${tr('ม.')}`;
  }
  const groups = [...new Set(model.layers.map((l) => l.group))];
  $('layers').replaceChildren(...groups.flatMap((name) => {
    const layers = model.layers.filter((l) => l.group === name);
    return name ? layerGroup(name, layers) : layers.map(layerRow);
  }));

  $('names-box').hidden = key !== 'house';
  $('dims-box').hidden = key !== 'house';
  $('color-box').hidden = key !== 'house';
  $('dims').checked = state.dims;
  $('lowgfx').checked = state.lowGfx;
  $('rebar-box').hidden = key !== 'structure';
  $('legend').hidden = !state.rebar;
  $('rebar').checked = state.rebar;
  if (focused) document.querySelector(`[data-key="${focused}"]`)?.focus();
}

function setPanel(open) {
  panel.classList.toggle('closed', !open);
  const label = tr(open ? 'ย่อแผงควบคุม' : 'ขยายแผงควบคุม');
  Object.assign($('collapse'), { ariaExpanded: String(open), ariaLabel: label, title: label });
}

// which panel sections are open is remembered per viewer
let folds = {};
try { folds = JSON.parse(localStorage.getItem('folds')) ?? {}; } catch {} // blocked or damaged storage: keep the defaults
for (const fold of document.querySelectorAll('[data-fold]')) {
  fold.open = folds[fold.dataset.fold] ?? fold.open;
  fold.addEventListener('toggle', () => {
    folds[fold.dataset.fold] = fold.open;
    try { localStorage.setItem('folds', JSON.stringify(folds)); } catch {}
  });
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  night = theme === 'dark';
  applyLight();
  const label = tr(theme === 'dark' ? 'เปลี่ยนเป็นธีมสว่าง' : 'เปลี่ยนเป็นธีมมืด');
  Object.assign($('theme'), { ariaLabel: label, title: label });
}

$('rebar').addEventListener('change', (event) => {
  state.rebar = event.target.checked;
  refresh();
});
$('names').addEventListener('change', (event) => {
  state.names = event.target.checked;
  applyVisibility();
});
$('dims').addEventListener('change', (event) => {
  state.dims = event.target.checked;
  for (const room of rooms) paintRoom(room); // room sizes join the names
  applyVisibility();
});
// low graphics: no shadows, one pixel per CSS pixel, no blur on the panels
function setLowGfx(on, remember = true) {
  state.lowGfx = on;
  document.documentElement.classList.toggle('low', on);
  renderer.shadowMap.enabled = !on;
  renderer.setPixelRatio(on ? 1 : Math.min(devicePixelRatio, 2));
  const shadowSize = on || phone.matches ? 2048 : 4096; // sharper shadows where the GPU can afford them
  if (sun.shadow.mapSize.x !== shadowSize) {
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  applyLight();
  resize();
  $('lowgfx').checked = on;
  if (remember) try { localStorage.setItem('lowgfx', on ? '1' : '0'); } catch {} // private window: just not remembered
}
Object.assign($('sun-time'), { min: DAY.min, max: DAY.max, value: hour });
$('sun-time').addEventListener('input', (event) => {
  hour = Number(event.target.value);
  applyLight();
});
$('lowgfx').addEventListener('change', (event) => setLowGfx(event.target.checked));
$('orbit').addEventListener('click', () => {
  const on = !controls.autoRotate;
  if (on && isFlat()) view3d(MODELS[state.model].presets[0].view); // a 3D cutaway keeps its cut while circling
  setOrbit(on);
});
$('cut').addEventListener('input', (event) => {
  state.drawing.at = Number(event.target.value);
  $('cut-value').textContent = `${state.drawing.at.toFixed(1)} ${tr('ม.')}`;
  applyVisibility(); // moves the cut; the camera stays
});
$('collapse').addEventListener('click', () => setPanel(panel.classList.contains('closed')));
$('reset').addEventListener('click', () => fit(currentDirection()));
$('top').addEventListener('click', () => view3d([0, 1, 0.001]));
$('theme').addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(theme);
  try { localStorage.setItem('theme', theme); } catch {} // private window: just not remembered
});
$('about').addEventListener('click', () => $('cover').showModal());
phone.addEventListener('change', () => setPanel(!phone.matches));

// ---------------------------------------------------------------- language, welcome and how-to
// everything the language touches is rebuilt from the Thai source text through tr()
function relabel() {
  $('lang').firstElementChild.textContent = getLang() === 'th' ? 'EN' : 'ไทย'; // the language you would switch to
  for (const room of rooms) paintRoom(room);
  paintDims();
  setOrbit(controls.autoRotate);
  setPanel(!panel.classList.contains('closed'));
  setTheme(document.documentElement.dataset.theme);
  buildPanel();
  if (state.drawing?.section) $('cut-value').textContent = `${state.drawing.at.toFixed(1)} ${tr('ม.')}`;
  render();
}
function chooseLang(next) {
  setLang(next);
  relabel();
}
$('lang').addEventListener('click', () => chooseLang(getLang() === 'th' ? 'en' : 'th'));

const welcome = $('welcome');
function showWelcome(step) {
  $('step-lang').hidden = step !== 1;
  $('step-help').hidden = step !== 2;
  for (const b of welcome.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === getLang());
  welcome.showModal();
}
welcome.addEventListener('click', (event) => {
  const choice = event.target.closest('[data-lang]');
  if (!choice) return;
  chooseLang(choice.dataset.lang);
  showWelcome(2);
});
$('back').addEventListener('click', () => showWelcome(1));
$('howto').addEventListener('click', () => { $('cover').close(); showWelcome(2); });
welcome.addEventListener('close', () => {
  try { sessionStorage.setItem('welcomed', '1'); } catch {} // asked once per visit, not on every return from the BOQ page
});

apply();
setTheme(document.documentElement.dataset.theme);
setOrbit(false);
let savedGfx = null;
try { savedGfx = localStorage.getItem('lowgfx'); } catch {}
// first visit: guess from the CPU (4 cores or fewer = low-end); not saved, so the user's own choice still wins later
setLowGfx(savedGfx === null ? (navigator.hardwareConcurrency ?? 8) <= 4 : savedGfx === '1', savedGfx !== null);
setPanel(!phone.matches); // phones start with the sheet folded so the model is visible
$('lang').firstElementChild.textContent = getLang() === 'th' ? 'EN' : 'ไทย';
let welcomed = false;
try { welcomed = sessionStorage.getItem('welcomed') === '1'; } catch {}
if (!welcomed) showWelcome(1);
refresh(currentDirection());
