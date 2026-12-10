// Pure maths for the flat 2D monkey rig (no Three.js, unit tested).
//
// Every PNG layer shares a 562x360 canvas. A pixel (px, py) of that canvas maps to a
// point relative to a pivot pixel, in metres, like this:
//   x = (px - pivot.x) * s      (along the part's local +x axis)
//   y = (pivot.y - py) * s      (canvas y points down, world y points up)

import { v3, add, sub, scale, dot, len, normalize, quatFromAxisAngle, quatMul, quatFromBasis, quatFromEulerDeg, quatRotate } from './mathutil.js';

/** Offset of a full-canvas plane's centre from a pivot, in the part's local x/y axes. */
export function planeOffsetFromPivot(pivotPx, canvasW, canvasH, metersPerPixel) {
  return {
    x: (canvasW / 2 - pivotPx.x) * metersPerPixel,
    y: (pivotPx.y - canvasH / 2) * metersPerPixel,
  };
}

/** Distance between two canvas pixels in metres. */
export function pixelDistance(a, b, metersPerPixel) {
  return Math.hypot(a.x - b.x, a.y - b.y) * metersPerPixel;
}

/**
 * Orthonormal basis for a flat arm segment pointing along `dir`.
 * The segment's art axis is `dir` (or its reverse), the "up" axis is perpendicular to
 * it and as close to world-up as possible, and the plane normal follows. Nothing here
 * depends on the camera, so there is no billboarding.
 *   artAlongDir: +1 when the art's local +x should point along dir (right arm art),
 *                -1 when it should point against dir (left arm art, whose outward end is image-left).
 */
export function segmentBasis(dir, artAlongDir, forwardHint) {
  const d = normalize(dir);
  const x = scale(d, artAlongDir);
  let up = v3(0, 1, 0);
  let y = sub(up, scale(x, dot(up, x)));
  if (len(y) < 1e-3) {
    // Arm points straight up/down: use the body's forward direction as the "up" of the art.
    y = sub(forwardHint, scale(x, dot(forwardHint, x)));
  }
  y = normalize(y);
  const z = {
    x: x.y * y.z - x.z * y.y,
    y: x.z * y.x - x.x * y.z,
    z: x.x * y.y - x.y * y.x,
  };
  return { x, y, z };
}

/**
 * Two-bone arm solver with stretch. Returns elbow and wrist world positions and the
 * stretch factor applied to both segment lengths. Segments always stay connected:
 * shoulder -> elbow -> wrist -> hand centre.
 *   S: shoulder, T: target hand centre, L1/L2: rest segment lengths, handLen: wrist->hand centre,
 *   pole: direction the elbow prefers to bend towards.
 */
export function solveArm(S, T, L1, L2, handLen, pole, maxStretch = 2) {
  let toT = sub(T, S);
  let dist = len(toT);
  if (dist < 1e-6) { toT = v3(0, -1, 0); dist = 1e-6; }
  const dirST = scale(toT, 1 / dist);

  // Wrist target sits handLen short of the hand centre, along the arm.
  const wristDist0 = Math.max(0, dist - handLen);
  const rest = L1 + L2;
  const k = Math.min(maxStretch, Math.max(1, wristDist0 / rest));
  const l1 = L1 * k;
  const l2 = L2 * k;
  const wristDist = Math.min(wristDist0, l1 + l2 - 1e-6);
  const wristDir = dirST;
  const wrist = add(S, scale(wristDir, wristDist));

  // Elbow by the law of cosines, bent toward the pole.
  const a = (l1 * l1 - l2 * l2 + wristDist * wristDist) / (2 * Math.max(wristDist, 1e-6));
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let p = sub(pole, scale(wristDir, dot(pole, wristDir)));
  if (len(p) < 1e-4) p = v3(0, -1, 0);
  p = normalize(p);
  const elbow = add(add(S, scale(wristDir, a)), scale(p, h));

  // The hand centre may fall short of T only if the arm is stretched to its limit.
  const hand = add(wrist, scale(normalize(sub(T, wrist)), Math.min(handLen, len(sub(T, wrist)) || handLen)));
  return { elbow, wrist, hand, stretch: k };
}

/**
 * How a hand PNG's own axes map onto WebXR grip-space axes, per side.
 *
 * Measured from the supplied artwork (LeftHand.png / RightHand.png, 562x360 canvas):
 *  - The wrist block is on the torso side; the fingers fan away from it. LeftHand's fingers point
 *    towards image-LEFT (-x), RightHand's towards image-RIGHT (+x).
 *  - In both images the thumb is the short angled finger at the TOP (+y in the image).
 *
 * WebXR grip space (both hands, same convention): -Z is forward along the fingers of a flat
 * hand, +Y is out of the back of the hand (palm down), +X is to the user's right.
 *
 * Palm-down, seen from above/behind (the player's own view of their hands) the left thumb must
 * be on the right (inward) and the right thumb on the left (inward). That gives:
 *   left : image +x -> +Z_grip (fingers -x -> -Z), image +y (thumb) -> +X_grip (inward), image normal -> +Y_grip
 *   right: image +x -> -Z_grip (fingers +x -> -Z), image +y (thumb) -> -X_grip (inward), image normal -> +Y_grip
 * so the sprite lies in the hand's own palm plane and rolls/pitches/yaws with the controller.
 * It is a double-sided plane: palm-up, the same art is seen from the other side (mirrored), which
 * is exactly how the opposite face of a hand looks.
 */
export function handSpriteBasis(side) {
  if (side === 'left') {
    return { x: { x: 0, y: 0, z: 1 }, y: { x: 1, y: 0, z: 0 }, z: { x: 0, y: 1, z: 0 } };
  }
  return { x: { x: 0, y: 0, z: -1 }, y: { x: -1, y: 0, z: 0 }, z: { x: 0, y: 1, z: 0 } };
}

/**
 * Vertical stretch for the torso plane so the VISIBLE bottom of its art reaches the floor.
 *   restHeadHeight: head height above the floor when the physics body rests (bodyDrop + bodyRadius)
 *   neckBelowHead:  head->neck pivot distance
 *   visibleBottomPx / neckPx: canvas pixel rows (bottom measured from the PNG's alpha)
 *   floorOffset: how far the art may sink into the floor (metres)
 */
export function torsoStretch({
  restHeadHeight, neckBelowHead, visibleBottomPx, neckPx, metersPerPixel, floorOffset, maxStretch,
}) {
  const natural = (visibleBottomPx - neckPx) * metersPerPixel;
  if (natural <= 0) return 1;
  const needed = restHeadHeight - neckBelowHead + floorOffset;
  return Math.min(maxStretch, Math.max(1, needed / natural));
}

/**
 * World pose of a hand sprite from the controller GRIP orientation (never the target ray).
 *   side: 'left' | 'right'
 *   gripQuat: grip-space orientation in tracking space
 *   rigYaw: rotation of the tracking space about world-up (the locomotion yaw)
 *   offsetDeg: extra tuning rotation {x,y,z} in the sprite's own axes
 *   target: world position the hand centre must reach (the physics-adjusted hand)
 *   centreLocal: wrist->hand-centre vector inside the sprite plane ({x right, y up}, metres)
 * Returns the sprite's world quaternion and the wrist position that puts the hand centre on target.
 */
export function handSpritePose(side, gripQuat, rigYaw, offsetDeg, target, centreLocal) {
  const b = handSpriteBasis(side);
  const base = quatFromBasis(b.x, b.y, b.z);
  const yaw = quatFromAxisAngle({ x: 0, y: 1, z: 0 }, rigYaw);
  const quat = quatMul(quatMul(quatMul(yaw, gripQuat), base), quatFromEulerDeg(offsetDeg || {}));
  const c = quatRotate(quat, { x: centreLocal.x, y: centreLocal.y, z: 0 });
  return { quat, wrist: { x: target.x - c.x, y: target.y - c.y, z: target.z - c.z } };
}
