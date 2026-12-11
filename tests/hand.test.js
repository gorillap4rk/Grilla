import test from 'node:test';
import assert from 'node:assert/strict';
import { handSpriteBasis, torsoStretch } from '../src/rigmath.js';
import { quatFromBasis, quatRotate, quatMul, quatFromAxisAngle, quatFromEulerDeg } from '../src/mathutil.js';
import { CHARACTER, LOCOMOTION } from '../src/config.js';

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const vnear = (a, b, e = 1e-9) => near(a.x, b.x, e) && near(a.y, b.y, e) && near(a.z, b.z, e);
const spriteQuat = (side) => { const b = handSpriteBasis(side); return quatFromBasis(b.x, b.y, b.z); };

// Directions in the SPRITE's own image axes (x right, y up, normal toward the viewer).
const FINGERS = { left: { x: -1, y: 0, z: 0 }, right: { x: 1, y: 0, z: 0 } };
const THUMB_SIDE = { x: 0, y: 1, z: 0 }; // thumb is at the top of both images

test('base basis is a proper rotation (right-handed, orthonormal)', () => {
  for (const side of ['left', 'right']) {
    const b = handSpriteBasis(side);
    const cross = {
      x: b.x.y * b.y.z - b.x.z * b.y.y,
      y: b.x.z * b.y.x - b.x.x * b.y.z,
      z: b.x.x * b.y.y - b.x.y * b.y.x,
    };
    assert.ok(vnear(cross, b.z), `${side}: x cross y must equal z`);
  }
});

test('neutral grip pose (palm down): fingers point forward (-Z) for both hands', () => {
  for (const side of ['left', 'right']) {
    const f = quatRotate(spriteQuat(side), FINGERS[side]);
    assert.ok(vnear(f, { x: 0, y: 0, z: -1 }), `${side} fingers ${JSON.stringify(f)}`);
  }
});

test('thumbs are anatomically inward: left thumb to the right (+X), right thumb to the left (-X)', () => {
  const l = quatRotate(spriteQuat('left'), THUMB_SIDE);
  const r = quatRotate(spriteQuat('right'), THUMB_SIDE);
  assert.ok(vnear(l, { x: 1, y: 0, z: 0 }), 'left thumb');
  assert.ok(vnear(r, { x: -1, y: 0, z: 0 }), 'right thumb');
});

test('the sprite normal is the back of the hand (+Y grip), so the art lies in the palm plane', () => {
  for (const side of ['left', 'right']) {
    const n = quatRotate(spriteQuat(side), { x: 0, y: 0, z: 1 });
    assert.ok(vnear(n, { x: 0, y: 1, z: 0 }));
  }
});

test('wrist roll rotates the sprite: rolling the grip 90 deg about its forward axis turns the thumb', () => {
  const roll = quatFromAxisAngle({ x: 0, y: 0, z: -1 }, Math.PI / 2); // roll about the finger axis
  for (const side of ['left', 'right']) {
    const q = quatMul(roll, spriteQuat(side));
    const fingers = quatRotate(q, FINGERS[side]);
    assert.ok(vnear(fingers, { x: 0, y: 0, z: -1 }), 'fingers stay on the roll axis');
    const thumb0 = quatRotate(spriteQuat(side), THUMB_SIDE);
    const thumb1 = quatRotate(q, THUMB_SIDE);
    assert.ok(!vnear(thumb0, thumb1), `${side} thumb should move with the wrist`);
    assert.ok(near(thumb0.x * thumb1.x + thumb0.y * thumb1.y + thumb0.z * thumb1.z, 0, 1e-9), 'quarter turn');
  }
});

test('pitching the controller up pitches the fingers up (no sideways/upside-down flip)', () => {
  const pitchUp = quatFromAxisAngle({ x: 1, y: 0, z: 0 }, Math.PI / 4); // +X axis, positive = nose up
  for (const side of ['left', 'right']) {
    const f = quatRotate(quatMul(pitchUp, spriteQuat(side)), FINGERS[side]);
    assert.ok(f.y > 0.6 && f.z < -0.6 && near(f.x, 0), `${side} ${JSON.stringify(f)}`);
  }
});

test('left and right use different transforms (no mirroring shortcut)', () => {
  assert.notDeepEqual(handSpriteBasis('left'), handSpriteBasis('right'));
});

test('extra offset of zero degrees changes nothing; non-zero rotates', () => {
  const id = quatFromEulerDeg({ x: 0, y: 0, z: 0 });
  assert.ok(near(id.w, 1) && near(id.x, 0));
  const q = quatFromEulerDeg({ x: 0, y: 90, z: 0 });
  const v = quatRotate(q, { x: 0, y: 0, z: -1 });
  assert.ok(vnear(v, { x: -1, y: 0, z: 0 }, 1e-9));
});

test('torso stretch puts the visible bottom of the art on the floor (with the configured sink)', () => {
  const P = CHARACTER.pivots;
  const rest = LOCOMOTION.bodyDrop + LOCOMOTION.bodyRadius;
  const k = torsoStretch({
    restHeadHeight: rest, neckBelowHead: CHARACTER.neckBelowHead,
    visibleBottomPx: CHARACTER.torsoVisibleBottomPx, neckPx: P.neck.y,
    metersPerPixel: CHARACTER.metersPerPixel, floorOffset: CHARACTER.torsoFloorOffset,
    maxStretch: CHARACTER.torsoMaxStretch,
  });
  const neckY = rest - CHARACTER.neckBelowHead;
  const bottomY = neckY - (CHARACTER.torsoVisibleBottomPx - P.neck.y) * CHARACTER.metersPerPixel * k;
  assert.ok(near(bottomY, -CHARACTER.torsoFloorOffset, 1e-9), `bottom at ${bottomY}`);
  assert.ok(k > 1 && k <= CHARACTER.torsoMaxStretch);
});

test('torso stretch never shrinks the art and respects the cap', () => {
  const base = { neckBelowHead: 0.2, visibleBottomPx: 252, neckPx: 142, metersPerPixel: 0.0042, floorOffset: 0.02, maxStretch: 2 };
  assert.equal(torsoStretch({ ...base, restHeadHeight: 0.3 }), 1);
  assert.equal(torsoStretch({ ...base, restHeadHeight: 5 }), 2);
});

import { handSpritePose } from '../src/rigmath.js';
test('handSpritePose: wrist is placed so the hand centre lands exactly on the target for any grip', () => {
  const grips = [{ x: 0, y: 0, z: 0, w: 1 }, { x: 0.5, y: 0.5, z: -0.5, w: 0.5 }, { x: 0.2, y: 0.7, z: 0.1, w: 0.68 }];
  for (const side of ['left', 'right']) for (const g of grips) {
    const n = Math.hypot(g.x, g.y, g.z, g.w); const q = { x: g.x / n, y: g.y / n, z: g.z / n, w: g.w / n };
    const centreLocal = { x: side === 'left' ? -0.088 : 0.088, y: 0.038 };
    const target = { x: 1, y: 2, z: 3 };
    const { quat, wrist } = handSpritePose(side, q, 0.7, { x: 0, y: 0, z: 0 }, target, centreLocal);
    const c = quatRotate(quat, { x: centreLocal.x, y: centreLocal.y, z: 0 });
    assert.ok(Math.hypot(wrist.x + c.x - 1, wrist.y + c.y - 2, wrist.z + c.z - 3) < 1e-9);
  }
});

// ---- v0.3: viewpoint height and floor reach ----
import { REST_HEAD_HEIGHT } from '../src/config.js';
test('v0.3: one calibration value drives body height; physics body rests with the head at REST_HEAD_HEIGHT', () => {
  assert.ok(Math.abs(LOCOMOTION.bodyDrop + LOCOMOTION.bodyRadius - REST_HEAD_HEIGHT) < 1e-9);
});
test('v0.3: a hand ~0.6 m below the head (comfortable, no crouch) reaches the virtual floor', () => {
  const needed = (REST_HEAD_HEIGHT - LOCOMOTION.handDrop) / LOCOMOTION.reachScale; // real hand-below-head distance
  assert.ok(needed <= 0.62, `needs ${needed.toFixed(2)} m below the head`);
  assert.ok(REST_HEAD_HEIGHT - LOCOMOTION.handDrop <= LOCOMOTION.maxReach, 'reach clamp must not stop hands short of the floor');
});
test('v0.3: avatar is not stretched, and its shoulders are within natural arm length of the floor', () => {
  const S = CHARACTER.metersPerPixel;
  const stretch = torsoStretch({
    restHeadHeight: REST_HEAD_HEIGHT, neckBelowHead: CHARACTER.neckBelowHead, visibleBottomPx: CHARACTER.torsoVisibleBottomPx,
    neckPx: CHARACTER.pivots.neck.y, metersPerPixel: S, floorOffset: CHARACTER.torsoFloorOffset, maxStretch: CHARACTER.torsoMaxStretch,
  });
  assert.ok(stretch >= 1 && stretch <= 1.4, `torso stretch ${stretch.toFixed(2)}`);
  const P = CHARACTER.pivots;
  const shoulderY = REST_HEAD_HEIGHT - CHARACTER.neckBelowHead - (P.leftShoulder.y - P.neck.y) * S * stretch;
  const arm = (Math.hypot(P.leftShoulder.x - P.leftElbow.x, P.leftShoulder.y - P.leftElbow.y)
    + Math.hypot(P.leftElbow.x - P.leftWrist.x, P.leftElbow.y - P.leftWrist.y)
    + Math.hypot(P.leftWrist.x - P.leftHandCentre.x, P.leftWrist.y - P.leftHandCentre.y)) * S;
  assert.ok(arm >= shoulderY, `arm ${arm.toFixed(2)} m vs shoulder height ${shoulderY.toFixed(2)} m (no stretching needed to touch the floor)`);
  // torso bottom lands on the floor (sinks by the configured offset)
  const bottom = REST_HEAD_HEIGHT - CHARACTER.neckBelowHead - (CHARACTER.torsoVisibleBottomPx - P.neck.y) * S * stretch;
  assert.ok(Math.abs(bottom + CHARACTER.torsoFloorOffset) < 1e-6 || stretch === 1, `torso bottom at ${bottom}`);
});
