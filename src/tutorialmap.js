// The first-time TUTORIAL MAP (Three.js side): an original pink training course built from
// tutoriallayout.js (pure data, unit tested). Decorated for Christmas. Shown only until the player
// falls into the exit pit once; after that the main map is used for ever.

import * as THREE from 'three';
import { tutorialBoxes, TUTORIAL_SPAWN, ExitTrigger, EXIT_HOLE, PINK } from './tutoriallayout.js';
import { buildWorld, buildBoxVisuals } from './mapvisuals.js';
import { StaticBatch } from './batch.js';
import { DECOR } from './decorplan.js';
import { buildChristmas } from './christmas.js';
import { labelTexture } from './panel.js';

// Instruction signs on the side walls (visual only). facing '+x' = on the west wall, '-x' = east wall.
const SIGNS = [
  { x: -3.93, y: 2.4, z: -3.0, facing: '+x', text: 'WELCOME! LEARN TO MOVE WITH YOUR ARMS', w: 3.0, h: 0.5 },
  { x: 3.93, y: 1.9, z: -6.0, facing: '-x', text: '1. REACH OVER THE LEDGE AND PULL', w: 3.0, h: 0.5 },
  { x: -3.93, y: 2.2, z: -11.5, facing: '+x', text: '2. PUSH BETWEEN THE WALLS TO CLIMB', w: 3.0, h: 0.5 },
  { x: 3.93, y: 4.6, z: -20.0, facing: '-x', text: '3. WALK OR SWING UP THE STAIRS', w: 3.0, h: 0.5 },
  { x: -3.93, y: 6.4, z: -29.5, facing: '+x', text: '4. JUMP INTO THE HOLE TO FINISH', w: 3.0, h: 0.5 },
];
const SIGN_ROT = { '+x': Math.PI / 2, '-x': -Math.PI / 2 };

export function buildTutorialMap() {
  const boxes = tutorialBoxes();
  const world = buildWorld(boxes);
  const group = new THREE.Group();
  group.name = 'TutorialMap';
  buildBoxVisuals(boxes, group);

  const d = new StaticBatch();
  // glowing ceiling strips and a warning frame around the exit hole
  for (const z of [-2, -12, -22, -32]) d.box(0, 9.95, z, 6, 0.05, 0.3, 0xfff0f6, { emissive: true });
  const h = EXIT_HOLE; const y = h.platformTop + 0.01;
  d.box(0, y, h.z0 - 0.15, h.x1 - h.x0 + 0.6, 0.02, 0.15, 0xff4f93, { emissive: true });
  d.box(0, y, h.z1 + 0.15, h.x1 - h.x0 + 0.6, 0.02, 0.15, 0xff4f93, { emissive: true });
  d.box(h.x0 - 0.15, y, (h.z0 + h.z1) / 2, 0.15, 0.02, h.z1 - h.z0, 0xff4f93, { emissive: true });
  d.box(h.x1 + 0.15, y, (h.z0 + h.z1) / 2, 0.15, 0.02, h.z1 - h.z0, 0xff4f93, { emissive: true });
  // pink stripes along the floor
  for (const x of [-3, 3]) d.box(x, 0.01, -10, 0.15, 0.02, 40, PINK.accent);
  d.build(group);

  for (const s of SIGNS) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(s.w, s.h),
      new THREE.MeshBasicMaterial({ map: labelTexture(s.text, 768, Math.round(768 * s.h / s.w), { bg: '#a4165a', fg: '#fff5f9', size: 40 }), toneMapped: false }),
    );
    m.position.set(s.x, s.y, s.z);
    m.rotation.y = SIGN_ROT[s.facing];
    group.add(m);
  }

  group.add(new THREE.HemisphereLight(0xffe6f0, 0x8a4a68, 1.0));
  const l1 = new THREE.PointLight(0xffd6e8, 20, 22, 1.4); l1.position.set(0, 8, -6); group.add(l1);
  const l2 = new THREE.PointLight(0xffd6e8, 20, 22, 1.4); l2.position.set(0, 8.5, -26); group.add(l2);

  buildChristmas(DECOR.tutorial, group);

  const exit = new ExitTrigger();
  return {
    id: 'tutorial',
    group, world, boxes, exit,
    spawn: { ...TUTORIAL_SPAWN },
    update() { /* static course */ },
    onEnter() { exit.reset(); },
  };
}
