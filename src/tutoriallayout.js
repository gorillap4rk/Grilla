// Pure data for the first-time TUTORIAL MAP (no Three.js; unit tested). An original pink training
// course along -Z: spawn pad -> low ledge -> double-wall climb -> stairs -> exit pit.
//
//   z  +4 .. -37       interior (x -4 .. +4), 10 m ceiling
//   ledge              0.45 m high, full width
//   double wall        two walls 1.1 m apart, 3 m high; the only way up to the landing
//   stairs             5 steps of 0.3 m up from the landing (3.0 m) to the top platform (4.5 m)
//   exit pit           a 2.4 x 2.0 m hole in the top platform; falling into it ends the tutorial

const T = 0.5;
let out;
const slab = (id, x0, x1, y0, y1, z0, z1, mat, color, extra = {}) => out.push({
  id, c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], s: [x1 - x0, y1 - y0, z1 - z0], mat, color, ...extra,
});

export const TUTORIAL_SPAWN = { x: 0, y: 1.5, z: 1.8, yaw: 0 };
export const SHAFT_GAP = 1.1;
export const SHAFT = { zNear: -14, zFar: -17 };
export const STAIRS = { count: 5, rise: 0.3, depth: 1.2, baseTop: 3.0, zStart: -23 };
export const LEDGE = { x0: -4, x1: 4, z0: -9.5, z1: -7, height: 0.45 };
export const EXIT_HOLE = { x0: -1.2, x1: 1.2, z0: -34.5, z1: -32.5, platformTop: 4.5 };

export const PINK = { floor: 0xff9ec4, wall: 0xffc2da, accent: 0xff4f93, step: 0xff7fb0, white: 0xfff5f9 };

export function tutorialBoxes() {
  out = [];
  const Z0 = -37; const Z1 = 4; const H = 10;
  slab('t_floor', -4 - T, 4 + T, -T, 0, Z0 - T, Z1 + T, 'concrete', PINK.floor);
  slab('t_ceiling', -4 - T, 4 + T, H, H + T, Z0 - T, Z1 + T, 'concrete', PINK.wall);
  slab('t_wallW', -4 - T, -4, 0, H, Z0 - T, Z1 + T, 'concrete', PINK.wall);
  slab('t_wallE', 4, 4 + T, 0, H, Z0 - T, Z1 + T, 'concrete', PINK.wall);
  slab('t_wallN', -4 - T, 4 + T, 0, H, Z0 - T, Z0, 'concrete', PINK.wall);
  slab('t_wallS', -4 - T, 4 + T, 0, H, Z1, Z1 + T, 'concrete', PINK.wall);

  slab('t_ledge', LEDGE.x0, LEDGE.x1, 0, LEDGE.height, LEDGE.z0, LEDGE.z1, 'concrete', PINK.accent);

  // Double-wall climb: shaft x -0.55..0.55 (gap 1.1 m), z -14..-17, walls 3 m high, solid back mass.
  const g = SHAFT_GAP / 2;
  slab('t_shaftA', -4, -g, 0, 3, SHAFT.zFar, SHAFT.zNear, 'concrete', PINK.step);
  slab('t_shaftB', g, 4, 0, 3, SHAFT.zFar, SHAFT.zNear, 'concrete', PINK.step);
  slab('t_landing', -4, 4, 0, 3, -23, SHAFT.zFar, 'concrete', PINK.floor);

  for (let i = 1; i <= STAIRS.count; i++) {
    const top = STAIRS.baseTop + STAIRS.rise * i;
    const zA = STAIRS.zStart - STAIRS.depth * (i - 1);
    slab(`t_step${i}`, -3, 3, 0, top, zA - STAIRS.depth, zA, 'concrete', i % 2 ? PINK.step : PINK.accent);
  }
  const topY = STAIRS.baseTop + STAIRS.rise * STAIRS.count; // 4.5
  const zTop0 = STAIRS.zStart - STAIRS.depth * STAIRS.count; // -29
  const h = EXIT_HOLE;
  slab('t_top_a', -4, 4, 0, topY, h.z1, zTop0, 'concrete', PINK.floor);
  slab('t_top_wL', -4, h.x0, 0, topY, h.z0, h.z1, 'concrete', PINK.floor);
  slab('t_top_wR', h.x1, 4, 0, topY, h.z0, h.z1, 'concrete', PINK.floor);
  slab('t_top_b', -4, 4, 0, topY, Z0, h.z0, 'concrete', PINK.floor);
  return out;
}

/** The dedicated exit volume: the pit below the platform surface, nowhere else. */
export const EXIT_TRIGGER = {
  min: [EXIT_HOLE.x0 + 0.05, 0.0, EXIT_HOLE.z0 + 0.05],
  max: [EXIT_HOLE.x1 - 0.05, EXIT_HOLE.platformTop - 0.25, EXIT_HOLE.z1 - 0.05],
};

/** Latching trigger: fires once when the tracked head is inside the volume. */
export class ExitTrigger {
  constructor(vol = EXIT_TRIGGER) { this.vol = vol; this.fired = false; }

  contains(p) {
    const { min, max } = this.vol;
    return p.x >= min[0] && p.x <= max[0] && p.y >= min[1] && p.y <= max[1] && p.z >= min[2] && p.z <= max[2];
  }

  /** @returns {boolean} true exactly once, on the frame the head first enters the volume */
  update(head) {
    if (this.fired || !head) return false;
    if (this.contains(head)) { this.fired = true; return true; }
    return false;
  }

  reset() { this.fired = false; }
}
