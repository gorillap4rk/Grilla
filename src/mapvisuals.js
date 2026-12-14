// Turns collision-box records ({id,c,s,color,noVisual}) into merged visual meshes (one draw call per
// colour). Used by the main map and the tutorial map. Collision itself is built separately.

import { StaticBatch } from './batch.js';
import { CollisionWorld } from './collision.js';

export function buildWorld(boxes) {
  const world = new CollisionWorld();
  for (const b of boxes) world.addBox(b.id, { x: b.c[0], y: b.c[1], z: b.c[2] }, { x: b.s[0], y: b.s[1], z: b.s[2] }, b.mat);
  return world;
}

export function buildBoxVisuals(boxes, group, batch = new StaticBatch()) {
  for (const r of boxes) {
    if (r.noVisual) continue;
    batch.box(r.c[0], r.c[1], r.c[2], r.s[0], r.s[1], r.s[2], r.color);
  }
  batch.build(group);
}
