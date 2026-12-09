import { CollisionWorld } from '../src/collision.js';
import { ArmLocomotion } from '../src/locomotion.js';

export const DT = 1 / 72;

/** Large floor (top at y = 0) plus optional extra boxes. */
export function makeWorld(extra = () => {}) {
  const w = new CollisionWorld();
  w.addBox('floor', { x: 0, y: -0.5, z: 0 }, { x: 40, y: 1, z: 40 }, 'concrete');
  extra(w);
  return w;
}

export const HEAD = { x: 0, y: 1.6, z: 0 };
export const REST_L = { x: -0.25, y: 1.15, z: -0.1 };
export const REST_R = { x: 0.25, y: 1.15, z: -0.1 };

export function makePlayer(world, headWorldY = 2.5) {
  const loco = new ArmLocomotion(world);
  loco.spawnAtHead({ x: 0, y: headWorldY, z: 0 }, 0, HEAD);
  return loco;
}

/** Run `frames` frames; `fn(i)` returns [leftLocal|null, rightLocal|null, headLocal?]. */
export function run(loco, frames, fn) {
  const impacts = [];
  for (let i = 0; i < frames; i++) {
    const [l, r, head] = fn(i);
    const res = loco.step(DT, head || HEAD, [l, r]);
    impacts.push(...res.impacts);
  }
  return impacts;
}

export const settle = (loco, frames = 240) => run(loco, frames, () => [{ ...REST_L, y: 1.6 }, { ...REST_R, y: 1.6 }]);
