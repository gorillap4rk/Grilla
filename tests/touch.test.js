import test from 'node:test';
import assert from 'node:assert/strict';
import { TouchButtons } from '../src/touch.js';
import { CollisionWorld } from '../src/collision.js';
import { ArmLocomotion } from '../src/locomotion.js';
import { DT, HEAD, makeWorld, makePlayer, run, REST_L, REST_R } from './helpers.js';

const box = (id, cx) => ({ id, min: { x: cx - 0.25, y: 0.4, z: -3.1 }, max: { x: cx + 0.25, y: 0.7, z: -3.0 } });
const buttons = () => [box('none', -0.6), box('snap', 0), box('smooth', 0.6)];
const away = { x: 0, y: 1.5, z: 0 };

test('touching a button with either hand fires exactly one press', () => {
  const t = new TouchButtons(buttons());
  assert.equal(t.update(DT, [away, away]).length, 0);
  const onSnap = { x: 0, y: 0.55, z: -2.97 };
  const fired = t.update(DT, [away, onSnap]);
  assert.deepEqual(fired.map((f) => [f.id, f.hand]), [['snap', 1]]);
  const t2 = new TouchButtons(buttons());
  assert.equal(t2.update(DT, [onSnap, away])[0].hand, 0);
});

test('staying in contact does not spam; the hand must leave and come back', () => {
  const t = new TouchButtons(buttons());
  const onSnap = { x: 0, y: 0.55, z: -2.97 };
  let presses = 0;
  for (let i = 0; i < 300; i++) presses += t.update(DT, [onSnap, away]).length;
  assert.equal(presses, 1);
  // Slight jitter that stays near the button does not re-arm it.
  for (let i = 0; i < 60; i++) presses += t.update(DT, [{ x: 0, y: 0.55, z: -2.97 - (i % 2) * 0.01 }, away]).length;
  assert.equal(presses, 1);
  // Move well away, then touch again.
  for (let i = 0; i < 10; i++) t.update(DT, [away, away]);
  presses += t.update(DT, [onSnap, away]).length;
  assert.equal(presses, 2);
});

test('each button is independent', () => {
  const t = new TouchButtons(buttons());
  const fired = t.update(DT, [{ x: -0.6, y: 0.55, z: -2.97 }, { x: 0.6, y: 0.55, z: -2.97 }]);
  assert.deepEqual(fired.map((f) => f.id).sort(), ['none', 'smooth']);
});

test('missing hands are tolerated', () => {
  const t = new TouchButtons(buttons());
  assert.doesNotThrow(() => t.update(DT, [null, null]));
});

test('buttons are not part of the locomotion world: pressing one creates no locomotion impulse', () => {
  const world = makeWorld(); // floor only; the buttons are NOT added to it
  const loco = makePlayer(world);
  // Spawn near the console so the hand can reach the button boxes.
  loco.spawnAtHead({ x: 0, y: 2.0, z: -2.2 }, 0, HEAD);
  run(loco, 300, () => [{ ...REST_L, y: 1.7 }, { ...REST_R, y: 1.7 }]);
  const t = new TouchButtons(buttons());
  const before = loco.headWorld(HEAD);
  let fired = 0;
  // Reach the right hand forward into the button.
  for (let i = 0; i < 80; i++) {
    const z = -0.1 - i * 0.012;
    loco.step(DT, HEAD, [{ ...REST_L, y: 1.7 }, { x: 0.0, y: 1.3, z }]);
    fired += t.update(DT, [loco.hands[0].tracked ? loco.hands[0].world : null, loco.hands[1].world]).length;
  }
  const after = loco.headWorld(HEAD);
  assert.ok(fired >= 1, 'the hand reached the button');
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 0.02, 'player was not pushed');
  assert.equal(loco.hands[1].touching, false);
  assert.equal(new CollisionWorld().boxes.length, 0);
  assert.ok(loco instanceof ArmLocomotion);
});
