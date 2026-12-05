// Site machines for the construction animation: a pile driver and a tower crane, modelled in tools/make_rigs.py.
// Everything depends only on build time t, so the slider can scrub. Model coordinates (metres): piles sit at x 0-8, z -9-0, ground y 0.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function buildRigs() {
  const group = new THREE.Group();
  group.name = 'rigs';
  group.visible = false;
  let parts; // named nodes of rigs.glb, once loaded

  new GLTFLoader().load('./models/rigs.glb', ({ scene }) => {
    scene.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const get = (name) => scene.getObjectByName(name);
    parts = { piler: get('piler'), crane: get('crane'), hammer: get('hammer'), slew: get('slew'), cable: get('cable'), block: get('block') };
    parts.piler.position.set(10, 0, -4);
    parts.crane.position.set(-4, 0, -4);
    group.add(parts.piler, parts.crane);
  }, undefined, console.error);

  // pile driver works during step 1 (t 0-1); crane lifts through steps 2-10 (t 1-10)
  group.update = (t) => {
    if (!parts) return;
    parts.piler.visible = t > 0 && t < 1;
    parts.crane.visible = t >= 1 && t < 10;
    parts.piler.position.z = -8.5 + 8 * Math.min(1, t); // shortcut: crawls along the rows, not stopping at each pile
    parts.hammer.position.y = 4 + 4.5 * Math.abs(Math.sin(t * 60)); // drops and lifts in the leader
    parts.slew.rotation.y = 0.6 * Math.sin(t * 1.5) + 0.3; // swings over the house
    const drop = 2 + 1.5 * (1 + Math.sin(t * 6)); // hook height, 2-5 m below the jib
    parts.cable.scale.y = drop;
    parts.block.position.y = parts.cable.position.y - drop;
  };
  return group;
}
