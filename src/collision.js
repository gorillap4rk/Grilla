// Static collision world made of axis-aligned boxes, plus sphere queries.
// Only boxes in this world affect locomotion. UI buttons are NOT added here
// (they live in the separate interaction layer, see panel.js).

import { v3, sub, add, scale, dot, len, lerp } from './mathutil.js';

export class CollisionWorld {
  constructor() {
    /** @type {{min:{x:number,y:number,z:number},max:{x:number,y:number,z:number},material:string,id:string}[]} */
    this.boxes = [];
  }

  /** Add a box by its centre and full size. Returns the box record. */
  addBox(id, centre, size, material = 'concrete') {
    const h = { x: size.x / 2, y: size.y / 2, z: size.z / 2 };
    const box = {
      id,
      material,
      min: { x: centre.x - h.x, y: centre.y - h.y, z: centre.z - h.z },
      max: { x: centre.x + h.x, y: centre.y + h.y, z: centre.z + h.z },
    };
    this.boxes.push(box);
    return box;
  }
}

/**
 * Sphere vs one box. Returns null when separated, otherwise
 * { depth, normal } where normal points from the box towards the sphere centre.
 */
export function sphereVsBox(c, r, box) {
  const px = Math.max(box.min.x, Math.min(c.x, box.max.x));
  const py = Math.max(box.min.y, Math.min(c.y, box.max.y));
  const pz = Math.max(box.min.z, Math.min(c.z, box.max.z));
  const dx = c.x - px;
  const dy = c.y - py;
  const dz = c.z - pz;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r) return null;

  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    return { depth: r - d, normal: { x: dx / d, y: dy / d, z: dz / d } };
  }

  // Centre is inside the box: exit through the nearest face.
  const faces = [
    [c.x - box.min.x, { x: -1, y: 0, z: 0 }],
    [box.max.x - c.x, { x: 1, y: 0, z: 0 }],
    [c.y - box.min.y, { x: 0, y: -1, z: 0 }],
    [box.max.y - c.y, { x: 0, y: 1, z: 0 }],
    [c.z - box.min.z, { x: 0, y: 0, z: -1 }],
    [box.max.z - c.z, { x: 0, y: 0, z: 1 }],
  ];
  let best = faces[0];
  for (const f of faces) if (f[0] < best[0]) best = f;
  return { depth: best[0] + r, normal: best[1] };
}

/** All overlaps of a sphere with the world, deepest first. */
export function overlaps(world, c, r) {
  const out = [];
  for (const box of world.boxes) {
    const hit = sphereVsBox(c, r, box);
    if (hit) out.push({ box, depth: hit.depth, normal: hit.normal });
  }
  out.sort((a, b) => b.depth - a.depth);
  return out;
}

/**
 * Push a sphere centre out of the world (iterative, because corners need several
 * passes). Returns { pos, moved, contacts } where `contacts` are the overlaps found
 * on the first pass.
 */
export function resolveSphere(world, c, r, iterations = 4) {
  let pos = { x: c.x, y: c.y, z: c.z };
  let first = null;
  for (let i = 0; i < iterations; i++) {
    const hits = overlaps(world, pos, r);
    if (!hits.length) break;
    if (!first) first = hits;
    for (const h of hits) {
      // Re-test after each push so two overlapping boxes do not over-correct.
      const again = sphereVsBox(pos, r, h.box);
      if (!again) continue;
      pos = add(pos, scale(again.normal, again.depth));
    }
  }
  return { pos, moved: sub(pos, c), contacts: first || [] };
}

/**
 * Continuous (swept) test for a sphere moving from `from` to `to`.
 * Walks the path in substeps no longer than `maxStep`, and reports the first
 * substep whose sphere overlaps geometry by more than `radius` (penetrating).
 * Returns null when the path is clear, otherwise
 * { t, point, resolved, normal, box } where `resolved` is the first penetrating
 * substep pushed back out to radius distance.
 */
export function sweepFirstPenetration(world, from, to, radius, maxStep) {
  const dist = len(sub(to, from));
  const steps = Math.max(1, Math.ceil(dist / maxStep));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const p = lerp(from, to, t);
    const hits = overlaps(world, p, radius);
    if (hits.length && hits[0].depth > 1e-4) {
      const res = resolveSphere(world, p, radius);
      return { t, point: p, resolved: res.pos, normal: hits[0].normal, box: hits[0].box };
    }
  }
  return null;
}

export { dot, v3 };
