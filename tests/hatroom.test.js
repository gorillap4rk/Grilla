import test from 'node:test';
import assert from 'node:assert/strict';
import { SliderTouch, MirrorGate, projectOnSegment } from '../src/hatroomlogic.js';
import { MIRROR } from '../src/config.js';

const A = { x: 0, y: 1, z: 0 }; const B = { x: 2, y: 1, z: 0 };

test('slider: only moves when a hand grabs the knob, then follows the hand along the track', () => {
  const s = new SliderTouch({ a: A, b: B });
  s.update([{ x: 1, y: 1, z: 0 }, null]); // near the track but not the knob (knob at 0)
  assert.equal(s.value, 0);
  assert.equal(s.update([{ x: 0.05, y: 1, z: 0.02 }, null]).dragging, true);
  const r = s.update([{ x: 1.5, y: 1.05, z: 0.1 }, null]);
  assert.ok(Math.abs(r.value - 0.75) < 1e-6 && r.changed);
  // clamps at the ends
  assert.equal(s.update([{ x: 9, y: 1, z: 0.1 }, null]).dragging, false); // too far from the track? (distance to end > hold)
});

test('slider: releasing (hand leaves or is lost) keeps the value; the other hand can grab later', () => {
  const s = new SliderTouch({ a: A, b: B, value: 0.5 });
  s.update([null, { x: 1, y: 1, z: 0 }]);
  s.update([null, { x: 1.4, y: 1, z: 0 }]);
  assert.ok(Math.abs(s.value - 0.7) < 1e-6);
  assert.equal(s.update([null, null]).dragging, false);
  assert.ok(Math.abs(s.value - 0.7) < 1e-6);
  s.update([{ x: 1.4, y: 1, z: 0 }, null]);
  s.update([{ x: 0.4, y: 1, z: 0 }, null]);
  assert.ok(Math.abs(s.value - 0.2) < 1e-6);
});

test('slider: range is exactly 0..1 (maps to 0..360 degrees)', () => {
  const s = new SliderTouch({ a: A, b: B, value: 1 });
  s.update([{ x: 2, y: 1, z: 0 }, null]);
  s.update([{ x: 3.5, y: 1, z: 0 }, null]);
  assert.ok(s.value <= 1 && s.value >= 0);
  assert.equal(projectOnSegment({ x: -5, y: 1, z: 0 }, A, B).t, 0);
});

test('mirror gate: on at 3.5 m, off at 4.5 m, no flicker in between', () => {
  const g = new MirrorGate(MIRROR.enterDistance, MIRROR.exitDistance);
  assert.equal(g.update(6), false);
  assert.equal(g.update(4), false);
  assert.equal(g.update(3.4), true);
  assert.equal(g.update(4.2), true);
  assert.equal(g.update(4.6), false);
  assert.equal(g.update(4.0), false);
  let flips = 0; let last = g.active;
  for (let i = 0; i < 200; i++) { const a = g.update(4 + 0.4 * Math.sin(i)); if (a !== last) { flips++; last = a; } }
  assert.ok(flips <= 2, `${flips}`);
  assert.throws(() => new MirrorGate(5, 4));
});
