// The flat 2D PNG monkey, built from the supplied layers inside the 3D scene.
//
// - Every layer is a full 562x360 canvas plane so the shared canvas alignment (and its
//   transparent padding) is preserved exactly. Layers are never cropped.
// - Rotating parts get a pivot Group whose origin is the joint; the plane sits inside it
//   offset by that pivot (rigmath.planeOffsetFromPivot). Pivots live in config.js.
// - NO billboarding: nothing here reads the camera. Head/torso follow the player's yaw,
//   arm segments are oriented from the arm direction and world-up only, and hands are oriented
//   from the controller GRIP pose.
// - v0.2: torso stretched so its visible bottom meets the floor; hands follow wrist rotation;
//   mic-driven mouth; independent pupils; hats; red-fill hue shift (shader mask).

import * as THREE from 'three';
import { CHARACTER } from './config.js';
import { planeOffsetFromPivot, pixelDistance, segmentBasis, solveArm, torsoStretch, handSpritePose } from './rigmath.js';
import { v3, add, sub, scale, rotateYaw } from './mathutil.js';
import { visibleBottomPx } from './assets.js';
import { patchHue, hueUniform } from './hue.js';
import { REST_HEAD_HEIGHT } from './config.js';
import { HATS, hatById } from './hats.js';
import { Nameplate } from './nameplate.js';
import { DEFAULT_PLAYER_NAME } from './config.js';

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
  mouthMicOff: `${RIG}Head/Mouth/MouthClosed4.png`, // shown whenever the microphone is not active
  mouthOpen1: `${RIG}Head/Mouth/MouthOpen1.png`,
  mouthOpen2: `${RIG}Head/Mouth/MouthOpen2.png`,
  mouthOpen3: `${RIG}Head/Mouth/MouthOpen3.png`,
  mouthOpen4: `${RIG}Head/Mouth/MouthOpen4.png`,
  mouthShout: `${RIG}Head/Mouth/MouthOpenShout.png`,
  leftTop: `${RIG}Body/LeftArm/LeftTopArm.png`,
  leftBottom: `${RIG}Body/LeftArm/LeftBottomArm.png`,
  leftHand: `${RIG}Body/LeftArm/LeftHand.png`,
  rightTop: `${RIG}Body/RightArm/RightTopArm.png`,
  rightBottom: `${RIG}Body/RightArm/RightBottomArm.png`,
  rightHand: `${RIG}Body/RightArm/RightHand.png`,
};
// Mouth meshes by controller key (face.js uses 'closed' | 'open1'..'open4' | 'shout').
const MOUTH_TEXTURES = {
  micoff: CHARACTER_TEXTURES.mouthMicOff,
  closed: CHARACTER_TEXTURES.mouthClosed,
  open1: CHARACTER_TEXTURES.mouthOpen1,
  open2: CHARACTER_TEXTURES.mouthOpen2,
  open3: CHARACTER_TEXTURES.mouthOpen3,
  open4: CHARACTER_TEXTURES.mouthOpen4,
  shout: CHARACTER_TEXTURES.mouthShout,
};

const S = CHARACTER.metersPerPixel;
const W = CHARACTER.canvasWidth;
const H = CHARACTER.canvasHeight;
const P = CHARACTER.pivots;
const HAT_Z = { front: 0.012, back: 0.008 };

const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class MonkeyCharacter {
  /** @param {import('./assets.js').Assets} assets */
  constructor(assets, uniform = hueUniform) {
    this.assets = assets;
    this.hue = uniform;
    this.group = new THREE.Group(); // added to the scene root (world space)
    this.group.name = 'MonkeyCharacter';

    // Head group follows the player's head yaw; torso group follows it with a smooth lag.
    // The difference between the two drives the pupils (an approximation of gaze).
    this.headRig = new THREE.Group();
    this.torsoRig = new THREE.Group();
    this.group.add(this.headRig, this.torsoRig);
    // The ONLY camera-facing part: a sprite nameplate above the head.
    this.nameplate = new Nameplate(DEFAULT_PLAYER_NAME);
    this.group.add(this.nameplate.sprite);
    this.headFront = new THREE.Group(); // faces -Z (the direction the player looks)
    this.headFront.rotation.y = Math.PI;
    this.headBack = new THREE.Group(); // faces +Z
    this.headRig.add(this.headFront, this.headBack);
    this.torsoFront = new THREE.Group();
    this.torsoFront.rotation.y = Math.PI;
    this.torsoBack = new THREE.Group();
    this.torsoRig.add(this.torsoFront, this.torsoBack);
    // Legacy aliases used by tests/tools.
    this.front = this.headFront;
    this.back = this.headBack;

    this.mouthMeshes = {};
    this.eyesOpen = new THREE.Group();
    this.eyesClosedGroup = new THREE.Group();
    this.pupils = {};
    this.hatMeshes = [];
    this.hatId = null;
    this._hatMirrorTex = new Map();

    this.torsoStretchFactor = 1;
    this._buildTorso();
    this._buildHead();
    this._buildFace();

    this.arms = [this._buildArm('left'), this._buildArm('right')];

    this.torsoYaw = null;
    this.face = { mouth: 'micoff', eyesClosed: false };
    this.gaze = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };
    this.blinkTimer = 2 + Math.random() * 3;
    this.blinkLeft = 0;
    this._q = new THREE.Quaternion();
  }

  /** `tint` = true for body parts that take the hue shift (not the face or hats). */
  _plane(path, pivotPx, z, side = THREE.FrontSide, tint = false, texOverride = null) {
    const tex = texOverride || this.assets.tex(path);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, alphaTest: 0.5, transparent: false, side, toneMapped: false,
    });
    if (tint) patchHue(mat, this.hue);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W * S, H * S), mat);
    const off = planeOffsetFromPivot(pivotPx, W, H, S);
    mesh.position.set(off.x, off.y, z);
    return mesh;
  }

  _buildTorso() {
    const T = CHARACTER_TEXTURES;
    // Torso planes live in a group scaled vertically about the neck pivot, so the stretch
    // cannot distort anything else. The visible bottom is measured from the real PNG alpha.
    const bottom = Math.max(
      visibleBottomPx(this.assets.tex(T.torsoFront), CHARACTER.torsoVisibleBottomPx),
      visibleBottomPx(this.assets.tex(T.torsoBack), CHARACTER.torsoVisibleBottomPx),
    );
    this.torsoBottomPx = bottom;
    this.torsoStretchFactor = torsoStretch({
      restHeadHeight: REST_HEAD_HEIGHT,
      neckBelowHead: CHARACTER.neckBelowHead,
      visibleBottomPx: bottom,
      neckPx: P.neck.y,
      metersPerPixel: S,
      floorOffset: CHARACTER.torsoFloorOffset,
      maxStretch: CHARACTER.torsoMaxStretch,
    });
    this.torsoScaleFront = new THREE.Group();
    this.torsoScaleBack = new THREE.Group();
    this.torsoScaleFront.scale.y = this.torsoScaleBack.scale.y = this.torsoStretchFactor;
    this.torsoScaleFront.add(this._plane(T.torsoFront, P.neck, 0, THREE.FrontSide, true));
    this.torsoScaleBack.add(this._plane(T.torsoBack, P.neck, 0, THREE.FrontSide, true));
    this.torsoFront.add(this.torsoScaleFront);
    this.torsoBack.add(this.torsoScaleBack);
  }

  _buildHead() {
    const T = CHARACTER_TEXTURES;
    this.headFront.add(this._plane(T.headFront, P.neck, 0.004, THREE.FrontSide, true));
    this.headBack.add(this._plane(T.headBack, P.neck, 0.004, THREE.FrontSide, true));
  }

  _buildFace() {
    const T = CHARACTER_TEXTURES;
    const z = 0.008;
    this.eyesOpen.add(this._plane(T.eyesNoPupil, P.neck, z));
    for (const [side, path] of [['left', T.pupilL], ['right', T.pupilR]]) {
      const m = this._plane(path, P.neck, z + 0.001);
      m.userData.base = m.position.clone();
      this.pupils[side] = m;
      this.eyesOpen.add(m);
    }
    this.eyesClosedGroup.add(this._plane(T.eyesClosed, P.neck, z));
    this.eyesClosedGroup.visible = false;
    this.headFront.add(this.eyesOpen, this.eyesClosedGroup);
    this.headFront.add(this._plane(T.nostrils, P.neck, z));

    for (const [key, path] of Object.entries(MOUTH_TEXTURES)) {
      const m = this._plane(path, P.neck, z);
      m.visible = key === 'micoff';
      this.mouthMeshes[key] = m;
      this.headFront.add(m);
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
      pivot.add(this._plane(path, pivotPx, z, THREE.DoubleSide, true));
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
      // Wrist -> hand centre inside the sprite plane (x along image-x, y up), metres.
      centreLocal: { x: (piv.handCentre.x - piv.wrist.x) * S, y: (piv.wrist.y - piv.handCentre.y) * S },
      // Shoulder offset from the neck pivot, in the body frame (x right, y up). The torso art is
      // stretched about the neck, so the vertical offset stretches with it.
      shoulderOffset: { x: (piv.shoulder.x - P.neck.x) * S, y: (P.neck.y - piv.shoulder.y) * S * this.torsoStretchFactor },
      stretch: 1,
      q: null,
    };
  }

  /**
   * @param {{x,y,z}} headWorld tracked head position (world)
   * @param {number} bodyYaw yaw of the head/body (radians, positive = left)
   * @param {({x,y,z})[]} handWorld effective hand positions [left, right] (world), null if untracked
   * @param {number} dt seconds
   * @param {{handQuats?:(object|null)[], rigYaw?:number, headPitch?:number, face?:object}} [extra]
   */
  update(headWorld, bodyYaw, handWorld, dt, extra = {}) {
    this._headWorld = headWorld;
    // Torso yaw trails the head yaw smoothly.
    if (this.torsoYaw === null) this.torsoYaw = bodyYaw;
    const k = 1 - Math.exp(-dt * CHARACTER.torsoYawFollow);
    this.torsoYaw += angleDiff(bodyYaw, this.torsoYaw) * k;
    this.yawRel = angleDiff(bodyYaw, this.torsoYaw);

    const fwd = rotateYaw(v3(0, 0, -1), bodyYaw);
    const tFwd = rotateYaw(v3(0, 0, -1), this.torsoYaw);
    const right = rotateYaw(v3(1, 0, 0), this.torsoYaw);

    // The neck sits below the head; the face plane is nudged behind the eyes so the wearer's
    // own camera is never inside it.
    const neckPos = {
      x: headWorld.x - fwd.x * 0.12,
      y: headWorld.y - CHARACTER.neckBelowHead,
      z: headWorld.z - fwd.z * 0.12,
    };
    this.headRig.position.set(neckPos.x, neckPos.y, neckPos.z);
    this.headRig.rotation.set(0, bodyYaw, 0);
    this.torsoRig.position.set(neckPos.x, neckPos.y, neckPos.z);
    this.torsoRig.rotation.set(0, this.torsoYaw, 0);

    const hq = extra.handQuats || [];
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
      const pole = add(add(scale(right, sideSign * 0.5), v3(0, -1, 0)), scale(tFwd, 0.4));
      const artAlongDir = (arm.side === 'right') !== CHARACTER.swapSides ? 1 : -1;

      if (hq[i]) {
        // Hand sprite follows the controller GRIP orientation; the physics contact point
        // (`target`) is untouched and stays where the hand centre is drawn.
        const off = arm.side === 'left' ? CHARACTER.leftHandRotationOffsetDeg : CHARACTER.rightHandRotationOffsetDeg;
        const pose = handSpritePose(arm.side, hq[i], extra.rigYaw || 0, off, target, arm.centreLocal);
        const sol = solveArm(S0, pose.wrist, arm.L1, arm.L2, 0, pole, CHARACTER.maxArmStretch);
        arm.stretch = sol.stretch;
        this._place(arm.upper, S0, sol.elbow, artAlongDir, tFwd, sol.stretch);
        this._place(arm.lower, sol.elbow, sol.wrist, artAlongDir, tFwd, sol.stretch);
        this._q.set(pose.quat.x, pose.quat.y, pose.quat.z, pose.quat.w);
        const sm = CHARACTER.handOrientationSmoothing;
        if (sm > 0 && arm.q) arm.q.slerp(this._q, 1 - Math.exp(-dt * sm));
        else arm.q = (arm.q || new THREE.Quaternion()).copy(this._q);
        arm.hand.quaternion.copy(arm.q);
        arm.hand.scale.set(1, 1, 1);
        arm.hand.position.set(sol.wrist.x, sol.wrist.y, sol.wrist.z);
      } else {
        // No grip pose available: fall back to pointing along the forearm.
        const sol = solveArm(S0, target, arm.L1, arm.L2, arm.handLen, pole, CHARACTER.maxArmStretch);
        arm.stretch = sol.stretch;
        this._place(arm.upper, S0, sol.elbow, artAlongDir, tFwd, sol.stretch);
        this._place(arm.lower, sol.elbow, sol.wrist, artAlongDir, tFwd, sol.stretch);
        this._place(arm.hand, sol.wrist, target, artAlongDir, tFwd, 1);
        arm.q = null;
      }
    }

    if (extra.face) this.face = extra.face;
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

  /** Pupil offsets in canvas pixels, from face.js GazeController. */
  setGaze(g) { this.gaze = g; }

  _animateFace(dt) {
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) { this.blinkLeft = 0.12; this.blinkTimer = 2.5 + Math.random() * 4; }
    if (this.blinkLeft > 0) this.blinkLeft -= dt;
    const blinking = this.blinkLeft > 0;
    const closed = this.face.eyesClosed || blinking;
    // On a shout the closed-eyes layer replaces the open eyes AND the pupils (they live inside
    // eyesOpen), using the same smoothed shout state as the mouth.
    this.eyesOpen.visible = !closed;
    this.eyesClosedGroup.visible = closed;
    for (const side of ['left', 'right']) {
      const m = this.pupils[side];
      m.position.set(m.userData.base.x + this.gaze[side].x * S, m.userData.base.y - this.gaze[side].y * S, m.userData.base.z);
    }
    this.nameplate.follow(this._headWorld || this.headRig.position);
    const key = this.mouthMeshes[this.face.mouth] ? this.face.mouth : 'micoff';
    for (const k of Object.keys(this.mouthMeshes)) this.mouthMeshes[k].visible = k === key;
  }

  setName(name) { this.nameplate.setName(name); }

  /** Equip one hat by id, or null for none. Paired hats use Front/Back; single images are mirrored behind. */
  setHat(id) {
    for (const m of this.hatMeshes) { m.parent && m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); }
    this.hatMeshes = [];
    this.hatId = null;
    const hat = id ? hatById(id) : null;
    if (!hat) return;
    this.hatId = hat.id;
    const front = this._plane(hat.front, P.neck, HAT_Z.front);
    this.headFront.add(front);
    this.hatMeshes.push(front);
    let backMesh;
    if (hat.back) {
      backMesh = this._plane(hat.back, P.neck, HAT_Z.back);
    } else {
      backMesh = this._plane(hat.front, P.neck, HAT_Z.back, THREE.FrontSide, false, this._mirroredTexture(hat.front));
    }
    this.headBack.add(backMesh);
    this.hatMeshes.push(backMesh);
  }

  /** Same image mirrored about the neck pivot column, for the back of a single-image hat. */
  _mirroredTexture(path) {
    let t = this._hatMirrorTex.get(path);
    if (!t) {
      t = this.assets.tex(path).clone();
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.repeat.x = -1;
      t.offset.x = (2 * P.neck.x) / W;
      t.needsUpdate = true;
      this._hatMirrorTex.set(path, t);
    }
    return t;
  }
}

export { HATS };
