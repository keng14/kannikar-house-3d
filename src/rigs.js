// Site machines for the construction animation, modelled in tools/make_rigs.py (public/models/rigs.glb):
// pile driver, tower crane, excavator, wheel loader, dump truck, concrete mixer.
// Everything depends only on build time t, so the slider can scrub. Model coordinates (metres): piles sit at x 0-8, z -9-0, ground y 0.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const NAMES = ['piler', 'hammer', 'crane', 'slew', 'cable', 'block', 'excavator', 'ex_upper', 'ex_boom', 'ex_arm', 'ex_bucket',
  'loader', 'ld_arm', 'ld_bucket', 'dumper', 'dump_bed', 'mixer', 'drum'];
export const RIG_NAMES = NAMES;

export function buildRigs() {
  const group = new THREE.Group();
  group.name = 'rigs';
  group.visible = false;
  let p; // named nodes of rigs.glb, once loaded
  let lastT = 0;

  new GLTFLoader().load('./models/rigs.glb', ({ scene }) => {
    scene.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    p = Object.fromEntries(NAMES.map((name) => [name, scene.getObjectByName(name)]));
    p.piler.position.set(10, 0, -4);
    p.crane.position.set(-3, 0, -4);
    p.crane.scale.setScalar(0.7); // full size would tower over the house
    p.excavator.position.set(4, 0, -14);
    p.excavator.rotation.y = -Math.PI / 2; // faces the footings
    p.loader.position.set(-7, 0, -12);
    p.dumper.position.set(13, 0, -13);
    p.mixer.position.set(14.5, 0, -3); // rear chute reaches towards the house
    group.add(p.piler, p.crane, p.excavator, p.loader, p.dumper, p.mixer);
    group.update(lastT); // a paused animation would otherwise show every machine
  }, undefined, console.error);

  // Machines work in the steps they belong to: piling t 0-1, ground work 1-3.5, concrete pours in the second half of steps 2-8,
  // the loader hauls t 3.5-8, the crane lifts t 1-10. Everything leaves when the house is finished.
  group.update = (t) => {
    lastT = t;
    if (!p) return;
    const pour = t >= 1 && t < 8 && t % 1 > 0.45;
    p.piler.visible = t > 0 && t < 1;
    p.crane.visible = t >= 1 && t < 10;
    p.excavator.visible = p.dumper.visible = t >= 1 && t < 3.5;
    p.loader.visible = t >= 3.5 && t < 8; // arrives as the excavator leaves
    p.mixer.visible = pour;

    p.piler.position.z = -8.5 + 8 * Math.min(1, t); // shortcut: crawls along the rows, not stopping at each pile
    p.hammer.position.y = 4 + 4.5 * Math.abs(Math.sin(t * 60)); // drops and lifts in the leader
    p.slew.rotation.y = 0.6 * Math.sin(t * 1.5) + 0.3; // swings over the house
    const drop = 2 + 1.5 * (1 + Math.sin(t * 6)); // hook height, 2-5 m below the jib
    p.cable.scale.y = drop;
    p.block.position.y = p.cable.position.y - drop;

    p.ex_upper.rotation.y = 0.5 * Math.sin(t * 5); // digs, swings, dumps
    p.ex_boom.rotation.z = 0.15 * Math.sin(t * 10);
    p.ex_arm.rotation.z = 0.3 * Math.sin(t * 10 + 1);
    p.ex_bucket.rotation.z = 0.4 * Math.sin(t * 10 + 2);
    p.dumper.position.z = -13 + 2 * Math.sin(t * 1.5);
    p.dump_bed.rotation.z = 0.7 * Math.max(0, Math.sin(t * 3));
    p.loader.position.x = -7 + 1.5 * Math.sin(t * 0.8); // each machine keeps to its own lane so none cross
    p.ld_arm.rotation.z = 0.3 * Math.sin(t * 4);
    p.ld_bucket.rotation.z = 0.5 * Math.sin(t * 4 + 1);
    p.drum.rotation.y = t * 40; // the drum keeps turning
  };
  return group;
}
