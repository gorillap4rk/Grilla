import test from 'node:test';
import assert from 'node:assert/strict';
import { ArmLocomotion } from '../src/locomotion.js';
import { overlaps } from '../src/collision.js';
import { LOCOMOTION } from '../src/config.js';
import { DT, HEAD, REST_L, REST_R, makeWorld, makePlayer, run, settle } from './helpers.js';

const restingHeadY = LOCOMOTION.bodyDrop + LOCOMOTION.bodyRadius;
// Hands raised so they are well clear of the floor while the body settles.
const UP_L = { ...REST_L, y: 1.7 };
const UP_R = { ...REST_R, y: 1.7 };

test('body falls under gravity and rests on the virtual floor', () => {
  const loco = makePlayer(makeWorld());
  run(loco, 360, () => [UP_L, UP_R]);
  const head = loco.headWorld(HEAD);
  assert.ok(Math.abs(head.y - restingHeadY) < 0.02, `head y ${head.y}`);
  assert.ok(Math.abs(loco.velocity.y) < 0.5);
});

test('virtual floor height does not depend on the real-room floor (tracking origin)', () => {
  // Same game, but the runtime reports a head 0.0 m (local space) or 1.6 m (local-floor).
  const a = makePlayer(makeWorld());
  run(a, 360, () => [UP_L, UP_R]);
  const headLocal0 = { x: 0, y: 0, z: 0 };
  const b = new ArmLocomotion(makeWorld());
  b.spawnAtHead({ x: 0, y: 2.5, z: 0 }, 0, headLocal0);
  run(b, 360, () => [{ x: -0.25, y: 0.1, z: -0.1 }, { x: 0.25, y: 0.1, z: -0.1 }, headLocal0]);
  assert.ok(Math.abs(a.headWorld(HEAD).y - b.headWorld(headLocal0).y) < 0.02);
});

// Lower both hands slowly until the effective hands first touch the floor.
function lowerHandsToFloor(loco) {
  let y = 1.7;
  for (let i = 0; i < 600; i++) {
    y -= 0.002;
    loco.step(DT, HEAD, [{ ...REST_L, y }, { ...REST_R, y }]);
    if (loco.hands[0].touching && loco.hands[1].touching) return y;
  }
  throw new Error('hands never reached the floor');
}

test('pushing a hand down against the floor moves the player up', () => {
  const loco = makePlayer(makeWorld());
  settle(loco);
  const y0 = lowerHandsToFloor(loco);
  const before = loco.headWorld(HEAD).y;
  let y = y0;
  run(loco, 30, () => { y -= 0.01; return [{ ...REST_L, y }, { ...REST_R, y }]; });
  assert.ok(loco.headWorld(HEAD).y > before + 0.15, `rose ${loco.headWorld(HEAD).y - before}`);
});

test('pushing a hand backward along the floor moves the player forward', () => {
  const loco = makePlayer(makeWorld());
  settle(loco);
  const y = lowerHandsToFloor(loco);
  const z0 = loco.headWorld(HEAD).z;
  // Keep the hand pressed on the floor and pull it back (+z in tracking space = backward).
  let z = REST_L.z;
  run(loco, 30, () => { z += 0.01; return [{ ...REST_L, y, z }, null]; });
  assert.ok(loco.headWorld(HEAD).z < z0 - 0.2, `moved ${loco.headWorld(HEAD).z - z0}`);
});

test('pushing against a wall moves the player away from it', () => {
  const world = makeWorld((w) => w.addBox('wall', { x: -1.0, y: 2, z: 0 }, { x: 0.5, y: 4, z: 6 }, 'concrete'));
  const loco = makePlayer(world);
  loco.spawnAtHead({ x: -0.3, y: 2.5, z: 0 }, 0, HEAD);
  run(loco, 300, () => [UP_L, UP_R]);
  const x0 = loco.headWorld(HEAD).x;
  // Push left hand outward (-x) into the wall at head height.
  let x = REST_L.x;
  run(loco, 40, () => { x -= 0.01; return [{ x, y: 1.55, z: -0.1 }, UP_R]; });
  assert.ok(loco.hands[0].touching, 'hand should be touching the wall');
  assert.ok(loco.headWorld(HEAD).x > x0 + 0.05, `moved ${loco.headWorld(HEAD).x - x0}`);
});

test('releasing keeps momentum (launch) and gravity then takes over', () => {
  const loco = makePlayer(makeWorld());
  settle(loco);
  const y0 = lowerHandsToFloor(loco);
  let y = y0;
  run(loco, 12, () => { y -= 0.025; return [{ ...REST_L, y }, { ...REST_R, y }]; });
  // Pull both hands away from the floor quickly.
  run(loco, 2, () => { y += 0.05; return [{ ...REST_L, y }, { ...REST_R, y }]; });
  assert.ok(loco.velocity.y > 1.5, `launch vy ${loco.velocity.y}`);
  const top = [];
  run(loco, 60, () => { top.push(loco.headWorld(HEAD).y); return [UP_L, UP_R]; });
  const apex = Math.max(...top);
  assert.ok(apex > restingHeadY + 0.3, `apex ${apex}`);
  // ...and gravity brings the player back down.
  assert.ok(loco.headWorld(HEAD).y < apex - 0.05);
});

test('two hands do not double the movement speed of one hand', () => {
  const travel = (both) => {
    const loco = makePlayer(makeWorld());
    settle(loco);
    const y = lowerHandsToFloor(loco);
    const z0 = loco.headWorld(HEAD).z;
    let z = REST_L.z;
    run(loco, 20, () => { z += 0.01; return [{ ...REST_L, y, z }, both ? { ...REST_R, y, z } : UP_R]; });
    return Math.abs(loco.headWorld(HEAD).z - z0);
  };
  const one = travel(false);
  const two = travel(true);
  assert.ok(two < one * 1.2, `one ${one}, two ${two}`);
  assert.ok(two > one * 0.8);
});

test('hand does not tunnel through a thin wall at high speed', () => {
  const world = makeWorld((w) => w.addBox('thin', { x: 0, y: 1.5, z: -1.0 }, { x: 4, y: 3, z: 0.05 }, 'metal'));
  const loco = makePlayer(world);
  run(loco, 300, () => [UP_L, UP_R]);
  // Punch the right hand forward (-z) ~ 0.34 m per frame (about 25 m/s): enough to cross the wall.
  let z = -0.1;
  const worldZ = [];
  run(loco, 3, () => { z -= 0.3; worldZ.push(null); return [UP_L, { x: 0.25, y: 1.5, z }]; });
  const hand = loco.hands[1];
  assert.ok(hand.world.z > -1.0 + 0.0, `hand world z ${hand.world.z}`);
  assert.equal(overlaps(world, hand.world, LOCOMOTION.handRadius - 0.001).length, 0);
});

test('real head movement into a wall is blocked (head never inside geometry)', () => {
  const world = makeWorld((w) => w.addBox('wall', { x: 0, y: 2, z: -1.5 }, { x: 6, y: 4, z: 0.5 }, 'concrete'));
  const loco = makePlayer(world);
  run(loco, 300, () => [UP_L, UP_R]);
  // The user physically walks forward 2 m in the real room.
  for (let i = 0; i < 100; i++) {
    const head = { x: 0, y: 1.6, z: -0.02 * i };
    loco.step(DT, head, [{ x: -0.25, y: 1.7, z: head.z }, { x: 0.25, y: 1.7, z: head.z }]);
    const hw = loco.headWorld(head);
    assert.equal(overlaps(world, hw, LOCOMOTION.headRadius - 0.001).length, 0, `head inside wall at i=${i}`);
  }
});

test('rotating around the head keeps the head fixed in the world', () => {
  const loco = makePlayer(makeWorld());
  const head = { x: 0.3, y: 1.6, z: -0.2 };
  loco.spawnAtHead({ x: 1, y: 2, z: 1 }, 0, head);
  const before = loco.headWorld(head);
  loco.rotateAroundHead(Math.PI / 4, head);
  loco.rotateAroundHead(-Math.PI / 2, head);
  const after = loco.headWorld(head);
  assert.ok(Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z) < 1e-9);
  assert.ok(Math.abs(loco.yaw + Math.PI / 4) < 1e-9);
});

test('contact reports an impact event with material and approach speed', () => {
  const loco = makePlayer(makeWorld());
  settle(loco);
  let y = 1.5;
  const impacts = run(loco, 120, () => { y -= 0.02; return [{ ...REST_L, y }, UP_R]; });
  assert.ok(impacts.length >= 1);
  assert.equal(impacts[0].material, 'concrete');
  assert.ok(impacts[0].speed > 0.5);
  assert.equal(impacts[0].hand, 0);
});

test('a resting hand holding the floor reports no repeated impacts', () => {
  const loco = makePlayer(makeWorld());
  settle(loco);
  const y = lowerHandsToFloor(loco);
  const impacts = run(loco, 120, () => [{ ...REST_L, y: y - 0.004 }, UP_R]);
  assert.equal(impacts.length, 0);
});

test('v0.3: with a standing head (1.6 m), either hand ~0.55 m below the head touches the virtual floor', () => {
  for (const side of [0, 1]) {
    const loco = makePlayer(makeWorld());
    run(loco, 360, () => [UP_L, UP_R]); // settle at rest height
    let touched = false;
    for (let i = 0; i < 120 && !touched; i++) {
      const y = 1.7 - i * 0.01; // lower the hand slowly; head stays at 1.6, so this is 0.1 .. below
      const hands = side === 0 ? [{ ...REST_L, y }, UP_R] : [UP_L, { ...REST_R, y }];
      loco.step(DT, HEAD, hands);
      touched = loco.hands[side].touching;
      if (touched) assert.ok(HEAD.y - y <= 0.62, `needed hand ${(HEAD.y - y).toFixed(2)} m below head`);
    }
    assert.ok(touched, `hand ${side} never reached the floor`);
  }
});
