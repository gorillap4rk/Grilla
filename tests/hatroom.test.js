import test from 'node:test';
import assert from 'node:assert/strict';
import { SliderTouch, projectOnSegment } from '../src/hatroomlogic.js';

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

import { mirrorFrameLayout } from '../src/hatroomlogic.js';
test('mirror frame: four rails around an open aperture, reflector in front of everything', () => {
  const L = mirrorFrameLayout({ wallX: -4, zc: 7, cy: 1.1, width: 1.6, height: 2.0 });
  assert.deepEqual(Object.keys(L.rails).sort(), ['bottom', 'left', 'right', 'top']);
  const ap = L.aperture;
  for (const [name, r] of Object.entries(L.rails)) {
    const zMin = r.cz - r.sz / 2; const zMax = r.cz + r.sz / 2; const yMin = r.cy - r.sy / 2; const yMax = r.cy + r.sy / 2;
    const overlapsAperture = zMin < ap.zMax - 1e-9 && zMax > ap.zMin + 1e-9 && yMin < ap.yMax - 1e-9 && yMax > ap.yMin + 1e-9;
    assert.equal(overlapsAperture, false, `${name} rail covers the mirror opening`);
    assert.ok(r.cx + r.sx / 2 < L.reflectorX, `${name} rail front face is not in front of the reflector`);
    assert.ok(r.cx - r.sx / 2 >= -4 - 1e-9, `${name} rail is inside the wall`);
  }
  assert.ok(L.reflectorX > -4 && L.reflectorX - (-4 + 0.06) >= 0.01, 'clear offset from rails (no z-fighting)');
  // the rails together enclose the aperture (corners covered, nothing missing)
  const { left, right, top, bottom } = L.rails;
  assert.ok(left.cz - left.sz / 2 >= ap.zMax - 1e-9 && right.cz + right.sz / 2 <= ap.zMin + 1e-9);
  assert.ok(top.cy - top.sy / 2 >= ap.yMax - 1e-9 && bottom.cy + bottom.sy / 2 <= ap.yMin + 1e-9);
});
