// Pure data for the MAIN MAP's solid geometry (no Three.js, so it is unit tested): the spawn hub's
// shell and props, the Hat Room shell and the mirror pane, and the new facility (corridors, storage
// room, machinery chamber, pump room). Every record is a collision box:
//   { id, c:[x,y,z] centre, s:[sx,sy,sz] size, mat: surface material, color, noVisual?: true }
// `noVisual` boxes are collision-only; the builder draws their visuals itself (plate floor, glass).
//
// Axes: +X east, +Z south, -Z north. The player spawns facing -Z. Floors have their top at y = 0.

import { HUB, HAT_ROOM } from './config.js';

const T = HUB.wallThickness; // wall thickness 0.5
const HW = HUB.width / 2; // 3.5
const HD = HUB.depth / 2; // 3.5
export const DOOR_W = 2.0;
export const DOOR_H = 2.6;

let out;
const box = (id, c, s, mat, color, extra = {}) => out.push({ id, c, s, mat, color, ...extra });
const minmax = (x0, x1, y0, y1, z0, z1) => ({ c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], s: [x1 - x0, y1 - y0, z1 - z0] });

/**
 * A wall segment run with doorway cut-outs.
 *   axis 'z': runs along Z at x in [fixed, fixed + T]; axis 'x': runs along X at z in [fixed, fixed + T].
 *   doors: [{ at, w, h }]  (centre along the run, width, height)
 */
function wall(idp, axis, fixed, lo, hi, height, doors, mat, color, y0 = 0) {
  const ds = [...doors].sort((a, b) => a.at - b.at);
  let cur = lo;
  let n = 0;
  const seg = (a, b, ya, yb, tag) => {
    if (b - a < 1e-6 || yb - ya < 1e-6) return;
    const m = axis === 'z' ? minmax(fixed, fixed + T, ya, yb, a, b) : minmax(a, b, ya, yb, fixed, fixed + T);
    box(`${idp}_${tag}${n++}`, m.c, m.s, mat, color);
  };
  for (const d of ds) {
    seg(cur, d.at - d.w / 2, y0, y0 + height, 'p');
    seg(d.at - d.w / 2, d.at + d.w / 2, y0 + d.h, y0 + height, 'lintel');
    cur = d.at + d.w / 2;
  }
  seg(cur, hi, y0, y0 + height, 'p');
}

const slab = (id, x0, x1, z0, z1, y0, y1, mat, color, extra) => { const m = minmax(x0, x1, y0, y1, z0, z1); box(id, m.c, m.s, mat, color, extra); };

/** Floor slab (top at y=0) and ceiling slab for an interior volume. */
function floorCeiling(id, x0, x1, z0, z1, h, color) {
  slab(`${id}_floor`, x0, x1, z0, z1, -0.5, 0, 'concrete', color);
  slab(`${id}_ceiling`, x0, x1, z0, z1, h, h + 0.5, 'concrete', 0x50534f);
}

const CONC = 0x6c6f6b;
const DARK = 0x50534f;

// Rooms: interior bounds (x0,x1,z0,z1) and height. The hub is the centre of the map.
export const ROOMS = {
  hub: { x0: -HW, x1: HW, z0: -HD, z1: HD, h: HUB.height },
  hat: { x0: -HAT_ROOM.width / 2, x1: HAT_ROOM.width / 2, z0: HD + T, z1: HD + T + HAT_ROOM.depth, h: HUB.height },
  corridor1: { x0: 4.0, x1: 12.0, z0: -1, z1: 1, h: 3.2 },
  storage: { x0: 12.5, x1: 20.5, z0: -5, z1: 5, h: 4.5 },
  corridor2: { x0: 15.5, x1: 17.5, z0: -12.0, z1: -5.5, h: 3.2 },
  machinery: { x0: 8.0, x1: 26.0, z0: -26.5, z1: -12.5, h: 9 },
  corridor3: { x0: 15.5, x1: 17.5, z0: 5.5, z1: 9.0, h: 3.2 },
  pump: { x0: 12.5, x1: 20.5, z0: 9.5, z1: 17.5, h: 4 },
};

/** Doorways between rooms: the open volume (through the wall) a player must be able to pass. */
export const DOORS = [
  { id: 'hub-hat', a: 'hub', b: 'hat', min: [-DOOR_W / 2, 0, HD], max: [DOOR_W / 2, DOOR_H, HD + T] },
  { id: 'hub-corridor1', a: 'hub', b: 'corridor1', min: [HW, 0, -DOOR_W / 2], max: [HW + T, DOOR_H, DOOR_W / 2] },
  { id: 'corridor1-storage', a: 'corridor1', b: 'storage', min: [12.0, 0, -DOOR_W / 2], max: [12.5, DOOR_H, DOOR_W / 2] },
  { id: 'storage-corridor2', a: 'storage', b: 'corridor2', min: [15.5, 0, -5.5], max: [17.5, DOOR_H, -5.0] },
  { id: 'corridor2-machinery', a: 'corridor2', b: 'machinery', min: [15.5, 0, -12.5], max: [17.5, DOOR_H, -12.0] },
  { id: 'storage-corridor3', a: 'storage', b: 'corridor3', min: [15.5, 0, 5.0], max: [17.5, DOOR_H, 5.5] },
  { id: 'corridor3-pump', a: 'corridor3', b: 'pump', min: [15.5, 0, 9.0], max: [17.5, DOOR_H, 9.5] },
];

/** Walk routes (x, z waypoints at standing height) used by tests to prove the map is traversable. */
export const ROUTES = [
  { id: 'hub->hat', pts: [[0, 0], [0, 3.4], [0, 4.5], [0, 7]] },
  { id: 'hub->storage', pts: [[0, 0], [3.2, 0], [4.5, 0], [11.8, 0], [12.25, 0], [13.2, 0], [15.0, -1.5]] },
  { id: 'storage->machinery', pts: [[15.0, -1.5], [16.5, -3.5], [16.5, -5.25], [16.5, -9], [16.5, -12.25], [16.5, -14.5]] },
  { id: 'storage->pump', pts: [[15.0, -1.5], [16.5, 2.5], [16.5, 5.25], [16.5, 8], [16.5, 9.25], [16.5, 11.5]] },
];

// A single large-ish player body for clearance tests (head sphere + hanging body sphere).
export const STAND = { headY: 0.76 };

// Mirror pane (Hat Room, west wall): the solid, hand-touchable surface behind the reflection. The
// reflector draws just in front of it. Id 'mirrorPane' gets the exclusive glass tap sound.
export const MIRROR_PANE = { width: 1.6, height: 2.0, cy: 1.1 };

export function mainMapBoxes() {
  out = [];
  const { hub: H, hat } = ROOMS;
  const hz = (H.z1 - H.z0) / 2; // 3.5

  // ---- Hub shell -------------------------------------------------------------------------
  slab('floor', -HW - T, HW + T, -HD - T, HD + T, -T, 0, 'metal', 0xb0b4b8, { noVisual: true }); // plate drawn by the builder
  slab('ceiling', -HW - T, HW + T, -HD - T, HD + T, HUB.height, HUB.height + T, 'concrete', DARK);
  slab('wallN', -HW - T, HW + T, -HD - T, -HD, 0, HUB.height, 'concrete', CONC);
  // South wall: doorway to the Hat Room.
  wall('wallS', 'x', HD, -HW - T, HW + T, HUB.height, [{ at: 0, w: DOOR_W, h: DOOR_H }], 'concrete', CONC);
  // East wall: doorway to the maintenance corridor.
  wall('wallE', 'z', HW, -HD, HD, HUB.height, [{ at: 0, w: DOOR_W, h: DOOR_H }], 'concrete', CONC);
  // West wall: a real opening for the observation window (the pane is the only thing in it).
  slab('wallW_N', -HW - T, -HW, -HD - T, -0.5, 0, HUB.height, 'concrete', CONC);
  slab('wallW_S', -HW - T, -HW, 1.7, HD + T, 0, HUB.height, 'concrete', CONC);
  slab('wallW_below', -HW - T, -HW, -0.5, 1.7, 0, 0.4, 'concrete', CONC);
  slab('wallW_above', -HW - T, -HW, -0.5, 1.7, 2.6, HUB.height, 'concrete', CONC);
  // Observation window pane: glass, thick enough that heads and hands cannot pass.
  box('windowW', [-HW - T / 2, 1.5, 0.6], [T, 2.2, 2.2], 'glass', 0x6aa9c9, { noVisual: true });

  // ---- Hub props ---------------------------------------------------------------------------
  box('crateA', [2.4, 0.4, -2.0], [0.8, 0.8, 0.8], 'metal', 0x8a6a2e);
  box('crateB', [2.4, 1.0, -2.0], [0.6, 0.4, 0.6], 'metal', 0x9a7a3a);
  box('crateC', [1.55, 0.3, -2.1], [0.6, 0.6, 0.6], 'metal', 0x7a5d28);
  box('rubble1', [-2.3, 0.25, 2.2], [1.1, 0.5, 0.9], 'rock', 0x5b5448);
  box('rubble2', [-2.45, 0.6, 2.35], [0.6, 0.4, 0.5], 'rock', 0x5b5448);
  box('rubble3', [-1.5, 0.15, 2.7], [0.5, 0.3, 0.4], 'rock', 0x5b5448);
  box('pillar', [-3.1, HUB.height / 2, -1.0], [0.5, HUB.height, 0.5], 'concrete', DARK);
  box('ledge', [2.9, 1.3, 2.5], [1.2, 0.2, 2.0], 'concrete', DARK);

  // ---- Hat Room shell + mirror pane ---------------------------------------------------------
  const hw = HAT_ROOM.width / 2;
  slab('hatFloor', -hw - T, hw + T, hat.z0, hat.z1 + T, -T, 0, 'metal', 0xb8a8c8, { noVisual: true });
  slab('hatCeiling', -hw - T, hw + T, hat.z0, hat.z1 + T, hat.h, hat.h + T, 'concrete', DARK);
  slab('hatWallW', -hw - T, -hw, hat.z0, hat.z1, 0, hat.h, 'concrete', CONC);
  slab('hatWallE', hw, hw + T, hat.z0, hat.z1, 0, hat.h, 'concrete', CONC);
  slab('hatWallS', -hw - T, hw + T, hat.z1, hat.z1 + T, 0, hat.h, 'concrete', CONC);
  const zc = (hat.z0 + hat.z1) / 2;
  const mp = MIRROR_PANE;
  slab('mirrorPane', -hw, -hw + 0.075, zc - mp.width / 2, zc + mp.width / 2, mp.cy - mp.height / 2, mp.cy + mp.height / 2, 'glass', 0x14171c, { noVisual: true });

  // ---- Corridor 1: hub -> storage ---------------------------------------------------------
  const R = ROOMS;
  floorCeiling('c1', R.corridor1.x0, R.corridor1.x1, R.corridor1.z0 - T, R.corridor1.z1 + T, R.corridor1.h, DARK);
  slab('c1_wallN', R.corridor1.x0, R.corridor1.x1, R.corridor1.z0 - T, R.corridor1.z0, 0, R.corridor1.h, 'concrete', CONC);
  slab('c1_wallS', R.corridor1.x0, R.corridor1.x1, R.corridor1.z1, R.corridor1.z1 + T, 0, R.corridor1.h, 'concrete', CONC);
  // low overhead duct the player can swing from (not blocking the walkway)
  box('c1_support1', [7.0, 0.3, -0.75], [0.5, 0.6, 0.5], 'concrete', DARK);
  box('c1_support2', [9.5, 0.3, 0.75], [0.5, 0.6, 0.5], 'concrete', DARK);

  // ---- Storage room ------------------------------------------------------------------------
  const S = R.storage;
  floorCeiling('st', S.x0 - T, S.x1 + T, S.z0 - T, S.z1 + T, S.h, DARK);
  wall('st_W', 'z', S.x0 - T, S.z0 - T, S.z1 + T, S.h, [{ at: 0, w: DOOR_W, h: DOOR_H }], 'concrete', CONC);
  wall('st_N', 'x', S.z0 - T, S.x0 - T, S.x1 + T, S.h, [{ at: 16.5, w: DOOR_W, h: DOOR_H }], 'concrete', CONC);
  wall('st_S', 'x', S.z1, S.x0 - T, S.x1 + T, S.h, [{ at: 16.5, w: DOOR_W, h: DOOR_H }], 'concrete', CONC);
  wall('st_E', 'z', S.x1, S.z0 - T, S.z1 + T, S.h, [], 'concrete', CONC);
  box('st_shelfA', [13.4, 1.0, -4.4], [2.2, 2.0, 0.7], 'metal', 0x4d5660);
  box('st_shelfB', [19.2, 1.0, -4.4], [2.6, 2.0, 0.7], 'metal', 0x4d5660);
  box('st_barrelA', [13.2, 0.45, 3.6], [0.9, 0.9, 0.9], 'metal', 0x6b4a2a);
  box('st_barrelB', [14.3, 0.3, 3.9], [0.6, 0.6, 0.6], 'metal', 0x6b4a2a);
  box('st_rock', [13.6, 0.3, -2.8], [1.0, 0.6, 0.7], 'rock', 0x5b5448);
  box('st_mezz', [19.5, 2.1, -0.3], [2.0, 0.2, 6.0], 'metal', 0x8a6a2e);
  box('st_mezzPostA', [18.75, 1.0, -3.1], [0.3, 2.0, 0.3], 'metal', 0x3a3d40);
  box('st_mezzPostB', [18.75, 1.0, 2.5], [0.3, 2.0, 0.3], 'metal', 0x3a3d40);
  box('st_crateA', [19.9, 0.4, 3.9], [0.8, 0.8, 0.8], 'metal', 0x8a6a2e);
  box('st_crateB', [19.9, 1.2, 3.9], [0.8, 0.8, 0.8], 'metal', 0x9a7a3a);

  // ---- Corridor 2 (north) --------------------------------------------------------------------
  const C2 = R.corridor2;
  floorCeiling('c2', C2.x0 - T, C2.x1 + T, C2.z0 - T, C2.z1 + T, C2.h, DARK);
  slab('c2_wallW', C2.x0 - T, C2.x0, C2.z0 - T, C2.z1 + T, 0, C2.h, 'concrete', CONC);
  slab('c2_wallE', C2.x1, C2.x1 + T, C2.z0 - T, C2.z1 + T, 0, C2.h, 'concrete', CONC);
  box('c2_stepA', [15.8, 0.25, -8.0], [0.6, 0.5, 0.8], 'concrete', DARK);

  // ---- Machinery / test chamber -----------------------------------------------------------------
  const M = R.machinery;
  floorCeiling('m', M.x0 - T, M.x1 + T, M.z0 - T, M.z1 + T, M.h, DARK);
  wall('m_W', 'z', M.x0 - T, M.z0 - T, M.z1 + T, M.h, [], 'concrete', CONC);
  wall('m_E', 'z', M.x1, M.z0 - T, M.z1 + T, M.h, [], 'concrete', CONC);
  wall('m_N', 'x', M.z0 - T, M.x0 - T, M.x1 + T, M.h, [], 'concrete', CONC);
  wall('m_S', 'x', M.z1, M.x0 - T, M.x1 + T, M.h, [{ at: 16.5, w: DOOR_W, h: DOOR_H }], 'concrete', CONC);
  for (const [i, [x, z]] of [[12, -17], [21, -17], [12, -23], [21, -23]].entries()) box(`m_pillar${i}`, [x, M.h / 2, z], [0.8, M.h, 0.8], 'concrete', DARK);
  box('m_machine', [16.5, 1.6, -21.5], [4.0, 3.2, 3.0], 'metal', 0x5a4a2a);
  box('m_ledge1', [9.0, 1.0, -18.0], [1.6, 0.25, 1.6], 'metal', 0x4d5660);
  box('m_ledge2', [9.0, 2.0, -20.0], [1.6, 0.25, 1.6], 'metal', 0x4d5660);
  box('m_catwalk', [10.0, 3.0, -23.5], [4.0, 0.3, 5.0], 'metal', 0x4d5660);
  // double-wall climb to the high platform
  box('m_chimneyA', [23.4, 2.5, -15.5], [0.4, 5.0, 3.0], 'concrete', CONC);
  box('m_chimneyB', [24.9, 2.5, -15.5], [0.4, 5.0, 3.0], 'concrete', CONC);
  box('m_highPlat', [24.15, 4.85, -19.5], [1.9, 0.3, 5.0], 'metal', 0x4d5660);
  box('m_stoneA', [13.0, 0.3, -25.7], [2.5, 0.6, 1.2], 'rock', 0x5b5448);
  box('m_stoneB', [15.6, 0.55, -25.7], [1.5, 1.1, 1.2], 'rock', 0x5b5448);
  box('m_stoneC', [17.6, 0.9, -25.7], [1.5, 1.8, 1.2], 'rock', 0x5b5448);

  // ---- Corridor 3 (south) + pump room -----------------------------------------------------------
  const C3 = R.corridor3;
  floorCeiling('c3', C3.x0 - T, C3.x1 + T, C3.z0 - T, C3.z1 + T, C3.h, DARK);
  slab('c3_wallW', C3.x0 - T, C3.x0, C3.z0 - T, C3.z1 + T, 0, C3.h, 'concrete', CONC);
  slab('c3_wallE', C3.x1, C3.x1 + T, C3.z0 - T, C3.z1 + T, 0, C3.h, 'concrete', CONC);
  const P = R.pump;
  floorCeiling('p', P.x0 - T, P.x1 + T, P.z0 - T, P.z1 + T, P.h, DARK);
  wall('p_N', 'x', P.z0 - T, P.x0 - T, P.x1 + T, P.h, [{ at: 16.5, w: DOOR_W, h: DOOR_H }], 'concrete', CONC);
  wall('p_S', 'x', P.z1, P.x0 - T, P.x1 + T, P.h, [], 'concrete', CONC);
  wall('p_W', 'z', P.x0 - T, P.z0 - T, P.z1 + T, P.h, [], 'concrete', CONC);
  wall('p_E', 'z', P.x1, P.z0 - T, P.z1 + T, P.h, [], 'concrete', CONC);
  box('p_tankA', [14.0, 1.2, 12.5], [1.8, 2.4, 1.8], 'metal', 0x4d5660);
  box('p_tankB', [19.0, 1.2, 12.5], [1.8, 2.4, 1.8], 'metal', 0x4d5660);
  box('p_catwalk', [16.5, 1.9, 16.2], [7.0, 0.2, 2.2], 'metal', 0x8a6a2e);
  box('p_crateA', [19.6, 0.4, 14.0], [0.8, 0.8, 0.8], 'metal', 0x8a6a2e);
  box('p_crateB', [18.8, 0.25, 14.0], [0.8, 0.5, 0.8], 'metal', 0x9a7a3a);

  return out;
}

/** The pieces of `boxes` overlapping the open volume `door` (after a small inset). Empty = clear. */
export function boxesInDoor(boxes, door, inset = 0.05) {
  const hit = [];
  for (const b of boxes) {
    const bmin = [b.c[0] - b.s[0] / 2, b.c[1] - b.s[1] / 2, b.c[2] - b.s[2] / 2];
    const bmax = [b.c[0] + b.s[0] / 2, b.c[1] + b.s[1] / 2, b.c[2] + b.s[2] / 2];
    let overlap = true;
    for (let k = 0; k < 3; k++) {
      const lo = door.min[k] + inset; const hi = door.max[k] - inset;
      if (!(bmin[k] < hi && bmax[k] > lo)) overlap = false;
    }
    if (overlap) hit.push(b.id);
  }
  return hit;
}
