// Ground around the site that fades into the sky, so the model does not sit on a hard-edged square.
import * as THREE from 'three';

export function buildApron() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  const fade = context.createRadialGradient(128, 128, 0, 128, 128, 128);
  fade.addColorStop(0.45, '#fff');
  fade.addColorStop(1, '#000');
  context.fillStyle = fade;
  context.fillRect(0, 0, 256, 256);
  const apron = new THREE.Mesh(
    new THREE.CircleGeometry(48, 64),
    new THREE.MeshStandardMaterial({ alphaMap: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, roughness: 1 }),
  );
  apron.name = 'apron';
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(4, -0.004, -5); // centre of the ground slab, just under its top so its edge does not show
  apron.receiveShadow = true;
  apron.visible = false;
  return apron;
}
