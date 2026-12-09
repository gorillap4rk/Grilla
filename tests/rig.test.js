import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTER } from '../src/config.js';
import { planeOffsetFromPivot, pixelDistance, segmentBasis, solveArm } from '../src/rigmath.js';
import { len, sub, dot } from '../src/mathutil.js';

const s = CHARACTER.metersPerPixel;
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

test('canvas is 562 x 360 and every pivot lies inside it', () => {
  assert.equal(CHARACTER.canvasWidth, 562);
  assert.equal(CHARACTER.canvasHeight, 360);
  for (const [name, p] of Object.entries(CHARACTER.pivots)) {
    assert.ok(p.x >= 0 && p.x <= 562 && p.y >= 0 && p.y <= 360, name);
  }
});

test('a plane whose pivot is the canvas centre has zero offset', () => {
  const o = planeOffsetFromPivot({ x: 281, y: 180 }, 562, 360, s);
  assert.ok(near(o.x, 0) && near(o.y, 0));
});

test('pixel positions keep their shared-canvas relationship around different pivots', () => {
  // A pixel at canvas (300, 100), measured relative to two different pivots on the SAME canvas,
  // must differ by exactly the pivot separation (this is what preserves alignment).
  const pA = { x: 280, y: 142 };
  const pB = CHARACTER.pivots.leftShoulder;
  const rel = (pivot) => {
    const off = planeOffsetFromPivot(pivot, 562, 360, s);
    // pixel (300,100) relative to plane centre is ((300-281)*s, (180-100)*s); add the plane offset.
    return { x: off.x + (300 - 281) * s, y: off.y + (180 - 100) * s };
  };
  const a = rel(pA);
  const b = rel(pB);
  assert.ok(near(a.x - b.x, (pB.x - pA.x) * s));
  assert.ok(near(a.y - b.y, (pA.y - pB.y) * s)); // canvas y points down, world y up
});

test('rest segment lengths on the artwork are consistent left and right', () => {
  const P = CHARACTER.pivots;
  assert.ok(near(pixelDistance(P.leftShoulder, P.leftElbow, s), pixelDistance(P.rightShoulder, P.rightElbow, s), 0.002));
  assert.ok(near(pixelDistance(P.leftElbow, P.leftWrist, s), pixelDistance(P.rightElbow, P.rightWrist, s), 0.002));
});

test('segment basis is orthonormal, art points along/against dir, and ignores the camera', () => {
  const dir = { x: -1, y: -0.3, z: -0.4 };
  const b = segmentBasis(dir, -1, { x: 0, y: 0, z: -1 });
  assert.ok(near(len(b.x), 1) && near(len(b.y), 1) && near(len(b.z), 1));
  assert.ok(near(dot(b.x, b.y), 0) && near(dot(b.x, b.z), 0) && near(dot(b.y, b.z), 0));
  assert.ok(dot(b.x, dir) < 0);
  assert.ok(b.y.y > 0, 'art stays upright');
  // Straight down: falls back to the forward hint instead of producing NaN.
  const down = segmentBasis({ x: 0, y: -1, z: 0 }, 1, { x: 0, y: 0, z: -1 });
  assert.ok(Number.isFinite(down.y.x + down.y.y + down.y.z));
});

test('arm solver keeps segments connected with correct lengths when not stretched', () => {
  const S = { x: 0, y: 0, z: 0 };
  const L1 = 0.27;
  const L2 = 0.27;
  const T = { x: -0.4, y: -0.2, z: -0.1 };
  const r = solveArm(S, T, L1, L2, 0.09, { x: 0, y: -1, z: 0.5 }, 2);
  assert.ok(near(len(sub(r.elbow, S)), L1, 1e-6));
  assert.ok(near(len(sub(r.wrist, r.elbow)), L2, 1e-6));
  assert.ok(near(r.stretch, 1));
  assert.ok(len(sub(T, r.hand)) < 1e-6, 'hand reaches the target');
});

test('arm solver stretches (up to the limit) to keep reaching the hand', () => {
  const S = { x: 0, y: 0, z: 0 };
  const T = { x: -1.0, y: 0, z: 0 };
  const r = solveArm(S, T, 0.27, 0.27, 0.09, { x: 0, y: -1, z: 0 }, 2);
  assert.ok(r.stretch > 1 && r.stretch <= 2);
  assert.ok(near(len(sub(r.elbow, S)), 0.27 * r.stretch, 1e-6));
  assert.ok(near(len(sub(r.wrist, r.elbow)), 0.27 * r.stretch, 1e-6));
  assert.ok(len(sub(T, r.hand)) < 0.02);
  // Beyond the stretch limit the hand falls short rather than the arm disconnecting.
  const far = solveArm(S, { x: -3, y: 0, z: 0 }, 0.27, 0.27, 0.09, { x: 0, y: -1, z: 0 }, 2);
  assert.ok(near(len(sub(far.wrist, far.elbow)), 0.27 * 2, 1e-6));
});
