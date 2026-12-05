// Site machines for the construction animation, built in code like the car: a pile driver and a tower crane.
// Everything depends only on build time t, so the slider can scrub. Model coordinates (metres): piles sit at x 0-8, z -9-0, ground y 0.
import * as THREE from 'three';

const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.2, flatShading: true });
const YELLOW = mat(0xe8b923), STEEL = mat(0x5b6670), DARK = mat(0x2a2d31);

function box(parent, [w, h, d], material, [x, y, z]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function buildPiler() {
  const rig = new THREE.Group();
  box(rig, [2.6, 0.5, 3.2], DARK, [0, 0.25, 0]); // tracks
  box(rig, [2.2, 1.2, 2.2], YELLOW, [0, 1.1, 0.4]); // body and cab
  box(rig, [0.35, 10, 0.35], STEEL, [-1.6, 5.5, 0]); // leader mast
  const hammer = box(rig, [0.7, 1.2, 0.7], DARK, [-1.6, 9, 0]);
  return { rig, hammer };
}

function buildCrane() {
  const rig = new THREE.Group();
  box(rig, [2, 0.6, 2], DARK, [0, 0.3, 0]);
  box(rig, [0.7, 15, 0.7], YELLOW, [0, 8, 0]); // tower
  const slew = new THREE.Group();
  slew.position.y = 15.5;
  rig.add(slew);
  box(slew, [18, 0.5, 0.6], YELLOW, [3, 0, 0]); // jib, longer on the working side
  box(slew, [2, 1.4, 1.4], DARK, [-5, -0.4, 0]); // counterweight
  const cable = box(slew, [0.06, 1, 0.06], DARK, [9, -0.5, 0]);
  const block = box(slew, [0.5, 0.5, 0.5], STEEL, [9, -1, 0]);
  return { rig, slew, cable, block };
}

export function buildRigs() {
  const piler = buildPiler(), crane = buildCrane();
  piler.rig.position.set(10, 0, -4);
  crane.rig.position.set(-4, 0, -4);
  const group = new THREE.Group();
  group.name = 'rigs';
  group.add(piler.rig, crane.rig);
  group.visible = false;

  // pile driver works during step 1 (t 0-1); crane lifts through steps 2-10 (t 1-10)
  group.update = (t) => {
    piler.rig.visible = t > 0 && t < 1;
    crane.rig.visible = t >= 1 && t < 10;
    piler.rig.position.z = -8.5 + 8 * Math.min(1, t); // crawls along the pile rows
    piler.hammer.position.y = 7.5 + 1.5 * Math.abs(Math.sin(t * 60)); // drops and lifts
    crane.slew.rotation.y = 0.6 * Math.sin(t * 1.5) + 0.3; // swings over the house
    const drop = 2 + 1.5 * (1 + Math.sin(t * 6)); // hook height, 2-5 m below the jib
    crane.cable.scale.y = drop;
    crane.cable.position.y = -drop / 2;
    crane.block.position.y = -drop - 0.25;
  };
  return group;
}
