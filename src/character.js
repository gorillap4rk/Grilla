// The flat 2D PNG monkey, built from the supplied layers inside the 3D scene.
//
// - Every layer is a full 562x360 canvas plane so the shared canvas alignment (and its
//   transparent padding) is preserved exactly. Layers are never cropped.
// - Rotating parts get a pivot Group whose origin is the joint; the plane sits inside it
//   offset by that pivot (rigmath.planeOffsetFromPivot). Pivots live in config.js.
// - NO billboarding: nothing here reads the camera. Head/torso follow the player's yaw,
//   arm segments are oriented from the arm direction and world-up only.
// - Hats and pickaxes are intentionally not implemented in v0.1.

import * as THREE from 'three';
import { CHARACTER } from './config.js';
import { planeOffsetFromPivot, pixelDistance, segmentBasis, solveArm } from './rigmath.js';
import { v3, add, sub, scale, rotateYaw } from './mathutil.js';

const RIG = 'Texture2D/MonkeyRig/';
export const CHARACTER_TEXTURES = {
  torsoFront: `${RIG}Body/Torso/torsoFront.png`,
  torsoBack: `${RIG}Body/Torso/torsoBack.png`,
  headFront: `${RIG}Head/Head/HeadFront.png`,
  headBack: `${RIG}Head/Head/HeadBack.png`,
  eyesNoPupil: `${RIG}Head/Eyes/BothEyesPupilLess.png`,
  eyesClosed: `${RIG}Head/Eyes/BothEyesClosed.png`,
  pupilL: `${RIG}Head/Eyes/PupilLeft.png`,
  pupilR: `${RIG}Head/Eyes/PupilRight.png`,
  nostrils: `${RIG}Head/Nostrils/Nostrils.png`,
  mouthClosed: `${RIG}Head/Mouth/MouthClosed.png`,
  mouthOpen: `${RIG}Head/Mouth/MouthOpen1.png`,
  mouthShout: `${RIG}Head/Mouth/MouthOpenShout.png`,
  leftTop: `${RIG}Body/LeftArm/LeftTopArm.png`,
  leftBottom: `${RIG}Body/LeftArm/LeftBottomArm.png`,
  leftHand: `${RIG}Body/LeftArm/LeftHand.png`,
  rightTop: `${RIG}Body/RightArm/RightTopArm.png`,
  rightBottom: `${RIG}Body/RightArm/RightBottomArm.png`,
  rightHand: `${RIG}Body/RightArm/RightHand.png`,
};

const S = CHARACTER.metersPerPixel;
const W = CHARACTER.canvasWidth;
const H = CHARACTER.canvasHeight;
const P = CHARACTER.pivots;

export class MonkeyCharacter {
  /** @param {import('./assets.js').Assets} assets */
  constructor(assets) {
    this.assets = assets;
    this.group = new THREE.Group(); // added to the scene root (world space)
    this.group.name = 'MonkeyCharacter';

    // Neck group: head + torso, positioned at the neck and yawed with the player.
    this.neck = new THREE.Group();
    this.group.add(this.neck);

    this.front = new THREE.Group(); // faces -Z (the direction the player looks)
    this.front.rotation.y = Math.PI;
    this.back = new THREE.Group(); // faces +Z
    this.neck.add(this.front, this.back);

    this.mouthMeshes = {};
    this.eyesOpen = new THREE.Group();
    this.eyesClosed = new THREE.Group();
    this._buildTorsoAndHead();
    this._buildFace();

    this.arms = [this._buildArm('left'), this._buildArm('right')];

    this.blinkTimer = 2 + Math.random() * 3;
    this.blinkLeft = 0;
    this.mouthTimer = 0;
  }

  _plane(path, pivotPx, z, side = THREE.FrontSide) {
    const tex = this.assets.tex(path);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, alphaTest: 0.5, transparent: false, side, toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W * S, H * S), mat);
    const off = planeOffsetFromPivot(pivotPx, W, H, S);
    mesh.position.set(off.x, off.y, z);
    return mesh;
  }

  _buildTorsoAndHead() {
    const T = CHARACTER_TEXTURES;
    // Both share the neck pivot; they sit slightly apart in z only to avoid z-fighting.
    this.front.add(this._plane(T.torsoFront, P.neck, 0.000));
    this.front.add(this._plane(T.headFront, P.neck, 0.004));
    this.back.add(this._plane(T.torsoBack, P.neck, 0.000));
    this.back.add(this._plane(T.headBack, P.neck, 0.004));
  }

  _buildFace() {
    const T = CHARACTER_TEXTURES;
    const z = 0.008;
    this.eyesOpen.add(this._plane(T.eyesNoPupil, P.neck, z));
    this.eyesOpen.add(this._plane(T.pupilL, P.neck, z + 0.001));
    this.eyesOpen.add(this._plane(T.pupilR, P.neck, z + 0.001));
    this.eyesClosed.add(this._plane(T.eyesClosed, P.neck, z));
    this.eyesClosed.visible = false;
    this.front.add(this.eyesOpen, this.eyesClosed);
    this.front.add(this._plane(T.nostrils, P.neck, z));

    for (const [key, path] of [['closed', T.mouthClosed], ['open', T.mouthOpen], ['shout', T.mouthShout]]) {
      const m = this._plane(path, P.neck, z);
      m.visible = key === 'closed';
      this.mouthMeshes[key] = m;
      this.front.add(m);
    }
  }

  _buildArm(side) {
    const T = CHARACTER_TEXTURES;
    const piv = {
      shoulder: P[`${side}Shoulder`], elbow: P[`${side}Elbow`],
      wrist: P[`${side}Wrist`], handCentre: P[`${side}HandCentre`],
    };
    const keys = side === 'left'
      ? [T.leftTop, T.leftBottom, T.leftHand]
      : [T.rightTop, T.rightBottom, T.rightHand];

    const mk = (path, pivotPx, z) => {
      const pivot = new THREE.Group(); // origin = joint
      const mesh = this._plane(path, pivotPx, z, THREE.DoubleSide);
      pivot.add(mesh);
      this.group.add(pivot);
      return pivot;
    };
    return {
      side,
      upper: mk(keys[0], piv.shoulder, 0.000),
      lower: mk(keys[1], piv.elbow, 0.002),
      hand: mk(keys[2], piv.wrist, 0.004),
      L1: pixelDistance(piv.shoulder, piv.elbow, S),
      L2: pixelDistance(piv.elbow, piv.wrist, S),
      handLen: pixelDistance(piv.wrist, piv.handCentre, S),
      // Shoulder offset from the neck pivot, in the body frame (x right, y up).
      shoulderOffset: { x: (piv.shoulder.x - P.neck.x) * S, y: (P.neck.y - piv.shoulder.y) * S },
      stretch: 1,
    };
  }

  /**
   * @param {{x,y,z}} headWorld tracked head position (world)
   * @param {number} bodyYaw yaw of the body (radians, positive = left)
   * @param {({x,y,z})[]} handWorld effective hand positions [left, right] (world), null if untracked
   * @param {number} dt seconds
   */
  update(headWorld, bodyYaw, handWorld, dt) {
    const fwd = rotateYaw(v3(0, 0, -1), bodyYaw);
    const right = rotateYaw(v3(1, 0, 0), bodyYaw);

    // Head/torso: neck sits below the head; the face plane is nudged behind the eyes so the
    // wearer's own camera is never inside it.
    const neckPos = {
      x: headWorld.x - fwd.x * 0.12,
      y: headWorld.y - CHARACTER.neckBelowHead,
      z: headWorld.z - fwd.z * 0.12,
    };
    this.neck.position.set(neckPos.x, neckPos.y, neckPos.z);
    this.neck.rotation.set(0, bodyYaw, 0);

    for (let i = 0; i < 2; i++) {
      const arm = this.arms[i];
      const target = handWorld[i];
      const visible = !!target;
      arm.upper.visible = arm.lower.visible = arm.hand.visible = visible;
      if (!visible) continue;

      const sideSign = arm.side === 'left' ? -1 : 1;
      const S0 = add(
        add(neckPos, scale(right, arm.shoulderOffset.x)),
        v3(0, arm.shoulderOffset.y, 0),
      );
      // Elbow prefers to bend down and slightly outward/back.
      const pole = add(add(scale(right, sideSign * 0.5), v3(0, -1, 0)), scale(fwd, 0.4));
      const sol = solveArm(S0, target, arm.L1, arm.L2, arm.handLen, pole, CHARACTER.maxArmStretch);
      arm.stretch = sol.stretch;

      const artAlongDir = (arm.side === 'right') !== CHARACTER.swapSides ? 1 : -1;
      this._place(arm.upper, S0, sol.elbow, artAlongDir, fwd, sol.stretch);
      this._place(arm.lower, sol.elbow, sol.wrist, artAlongDir, fwd, sol.stretch);
      this._place(arm.hand, sol.wrist, target, artAlongDir, fwd, 1);
    }

    this._animateFace(dt);
  }

  /** Orient a joint group from `from` towards `to` using the camera-independent basis. */
  _place(group, from, to, artAlongDir, fwdHint, lengthScale) {
    const d = sub(to, from);
    const b = segmentBasis(d, artAlongDir, fwdHint);
    group.position.set(from.x, from.y, from.z);
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(b.x.x, b.x.y, b.x.z),
      new THREE.Vector3(b.y.x, b.y.y, b.y.z),
      new THREE.Vector3(b.z.x, b.z.y, b.z.z),
    );
    group.quaternion.setFromRotationMatrix(m);
    group.scale.set(lengthScale, 1, 1); // stretch along the art's length axis only
  }

  _animateFace(dt) {
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) { this.blinkLeft = 0.12; this.blinkTimer = 2.5 + Math.random() * 4; }
    if (this.blinkLeft > 0) this.blinkLeft -= dt;
    const blinking = this.blinkLeft > 0;
    this.eyesOpen.visible = !blinking;
    this.eyesClosed.visible = blinking;

    if (this.mouthTimer > 0) {
      this.mouthTimer -= dt;
      if (this.mouthTimer <= 0) this.setMouth('closed');
    }
  }

  /** key: 'closed' | 'open' | 'shout' */
  setMouth(key, holdSeconds = 0) {
    for (const k of Object.keys(this.mouthMeshes)) this.mouthMeshes[k].visible = k === key;
    this.mouthTimer = holdSeconds;
  }

  /** Brief open mouth on a hard hand impact. */
  reactToImpact(speed) {
    if (speed > 3.5) this.setMouth('shout', 0.35);
    else if (speed > 1.5) this.setMouth('open', 0.25);
  }
}
