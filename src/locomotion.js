// Gorilla Tag-style arm locomotion. Pure maths (no Three.js) so it can be unit tested.
//
// Concepts (this is a re-implementation of the *principles* of the open-source
// Another-Axiom/GorillaLocomotion Unity project, not a port of its code):
//  - The player's tracking space has an origin O (world position) and a yaw.
//    world = O + R(yaw) * trackedLocal. Physics only ever moves O (and yaw).
//  - Each hand is a sphere at an "effective" position derived from the tracked
//    controller (reach adjustment lets the virtual floor be reached comfortably).
//  - When a hand touches a surface it is held there: the body is displaced by the
//    amount that would keep the hand on the surface (pushout along the normal plus
//    the tangential motion scaled by friction). The floor never moves.
//  - While gripping, velocity is zero and displacement per frame is recorded;
//    on release the averaged displacement becomes launch velocity (momentum).

import { LOCOMOTION, MATERIALS } from './config.js';
import {
  v3, add, sub, scale, dot, len, clamp, rotateYaw, clone,
} from './mathutil.js';
import {
  overlaps, resolveSphere, sweepFirstPenetration,
} from './collision.js';

export class ArmLocomotion {
  /**
   * @param {import('./collision.js').CollisionWorld} world
   * @param {object} cfg overrides for LOCOMOTION (used by tests)
   */
  constructor(world, cfg = {}) {
    this.world = world;
    this.cfg = { ...LOCOMOTION, ...cfg };
    this.gravity = cfg.gravity ?? 9.81;

    this.origin = v3(0, 0, 0); // world position of tracking-space origin
    this.yaw = 0;
    this.velocity = v3(0, 0, 0);

    // Per-hand state (index 0 = left, 1 = right).
    this.hands = [this._newHand(), this._newHand()];
    this.history = []; // recent body displacement/dt while gripping
    this.grounded = false;
    this.lastHeadWorld = v3();
  }

  _newHand() {
    return {
      prevLocal: null, // previous effective hand position (tracking space)
      local: v3(), // current effective hand position (tracking space)
      world: v3(), // current effective hand position (world, visual, never inside geometry)
      touching: false,
      wasTouching: false,
      normal: v3(0, 1, 0),
      material: null,
      boxId: null,
      tracked: false,
    };
  }

  // ---- placement and rotation ------------------------------------------------

  /**
   * Switch the active collision world (map change). Clears velocity, launch history and every
   * hand's contact/collision history so nothing from the previous map carries over.
   */
  setWorld(world) {
    this.world = world;
    this.velocity = v3();
    this.history.length = 0;
    this.grounded = false;
    for (const h of this.hands) {
      h.prevLocal = null; h.touching = h.wasTouching = false;
      h.material = null; h.boxId = null; h.tracked = false;
    }
  }

  /** Put the tracked head at `headWorld` facing `yaw`. */
  spawnAtHead(headWorld, yaw, headLocal) {
    this.yaw = yaw;
    const r = rotateYaw(headLocal, yaw);
    this.origin = sub(headWorld, r);
    this.velocity = v3();
    this.history.length = 0;
    for (const h of this.hands) { h.prevLocal = null; h.touching = h.wasTouching = false; }
  }

  headWorld(headLocal) {
    return add(this.origin, rotateYaw(headLocal, this.yaw));
  }

  /**
   * Rotate the player about the head so the head's world position does not move.
   * Positive = turn left (counter-clockwise from above).
   */
  rotateAroundHead(deltaYaw, headLocal) {
    const w = this.headWorld(headLocal);
    this.yaw += deltaYaw;
    this.origin = sub(w, rotateYaw(headLocal, this.yaw));
  }

  // ---- body collision --------------------------------------------------------

  _bodySpheres(headLocal) {
    const c = this.cfg;
    const head = this.headWorld(headLocal);
    return [
      { p: head, r: c.headRadius },
      { p: { x: head.x, y: head.y - c.bodyDrop, z: head.z }, r: c.bodyRadius },
    ];
  }

  /** Push the body out of geometry by moving the origin. Returns contact normals. */
  _resolveBody(headLocal) {
    const normals = [];
    for (let it = 0; it < 4; it++) {
      let moved = false;
      for (const s of this._bodySpheres(headLocal)) {
        const hits = overlaps(this.world, s.p, s.r);
        if (!hits.length) continue;
        const res = resolveSphere(this.world, s.p, s.r, 2);
        this.origin = add(this.origin, res.moved);
        for (const h of hits) normals.push(h.normal);
        moved = true;
      }
      if (!moved) break;
    }
    return normals;
  }

  /** Move the body by `delta` in small steps so it cannot tunnel. */
  _moveBody(delta, headLocal) {
    const maxStep = Math.min(this.cfg.headRadius, this.cfg.bodyRadius) * 0.5;
    const n = Math.max(1, Math.ceil(len(delta) / maxStep));
    const step = scale(delta, 1 / n);
    const normals = [];
    for (let i = 0; i < n; i++) {
      this.origin = add(this.origin, step);
      for (const nn of this._resolveBody(headLocal)) normals.push(nn);
    }
    return normals;
  }

  // ---- main update -----------------------------------------------------------

  /**
   * @param {number} dtRaw seconds since last frame
   * @param {{x:number,y:number,z:number}} headLocal tracked head position (tracking space)
   * @param {({x,y,z}|null)[]} handsLocal tracked grip positions [left, right], null if untracked
   * @returns {{impacts: object[]}} events for audio
   */
  step(dtRaw, headLocal, handsLocal) {
    const c = this.cfg;
    const dt = clamp(dtRaw, 1 / 240, 1 / 20);
    const impacts = [];

    // 1. Real-world head motion must not push the head through walls.
    this._resolveBody(headLocal);
    const head = this.headWorld(headLocal);

    // 2. Hands.
    const shifts = [];
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i];
      const raw = handsLocal[i];
      h.wasTouching = h.touching;
      h.touching = false;
      h.tracked = !!raw;
      if (!raw) { h.prevLocal = null; continue; }

      // Reach adjustment, then clamp so arms cannot stretch unreasonably.
      let eff = add(
        headLocal,
        scale(sub(raw, headLocal), c.reachScale),
      );
      eff.y -= c.handDrop;
      const off = sub(eff, headLocal);
      const offLen = len(off);
      if (offLen > c.maxReach) eff = add(headLocal, scale(off, c.maxReach / offLen));
      h.local = eff;

      if (!h.prevLocal) h.prevLocal = clone(eff);
      let dLocal = sub(eff, h.prevLocal);
      if (len(dLocal) > c.maxHandStep) {
        // Tracking glitch / teleport: ignore this frame's motion.
        h.prevLocal = clone(eff);
        dLocal = v3();
      }
      const dWorld = rotateYaw(dLocal, this.yaw);
      const E1 = add(this.origin, rotateYaw(eff, this.yaw));
      const E0 = sub(E1, dWorld);

      const contact = this._handContact(E0, E1, dWorld);
      if (contact) {
        const prevBox = h.wasTouching ? h.boxId : null;
        h.touching = true;
        h.normal = contact.normal;
        h.material = contact.material;
        h.boxId = contact.boxId;
        shifts.push(contact.shift);
        // Impact = a new contact (or a new surface) approached at some speed.
        const approach = Math.max(0, -dot(dWorld, contact.normal)) / dt;
        if (prevBox !== contact.boxId && approach > 0) {
          impacts.push({
            hand: i, speed: approach, material: contact.material,
            boxId: contact.boxId, normal: contact.normal, position: E1,
          });
        }
      } else {
        h.material = null;
        h.boxId = null;
      }
      h.prevLocal = clone(eff);
    }

    // 3. Combine hand contributions without doubling speed.
    let shift = v3();
    if (shifts.length === 1) shift = shifts[0];
    else if (shifts.length === 2) shift = this._combine(shifts[0], shifts[1]);
    const shiftLen = len(shift);
    if (shiftLen > c.maxShiftPerFrame) shift = scale(shift, c.maxShiftPerFrame / shiftLen);

    const gripping = shifts.length > 0;
    const wasGripping = this.hands.some((h) => h.wasTouching);

    if (gripping) {
      const normals = this._moveBody(shift, headLocal);
      // Displacement actually achieved this frame (after body collision).
      const achieved = shift; // origin delta approximated by requested shift
      this.history.push(scale(achieved, 1 / dt));
      if (this.history.length > c.velocityHistoryFrames) this.history.shift();
      this.velocity = v3(); // gripping: stuck to the surface, no free fall
      this.grounded = normals.some((n) => n.y > 0.6);
    } else {
      if (wasGripping && this.history.length) {
        // Released: launch with the averaged displacement velocity.
        let sum = v3();
        for (const hv of this.history) sum = add(sum, hv);
        let v = scale(sum, c.launchMultiplier / this.history.length);
        const sp = len(v);
        if (sp > c.maxLaunchSpeed) v = scale(v, c.maxLaunchSpeed / sp);
        this.velocity = v;
      }
      this.history.length = 0;
      this._freeMotion(dt, headLocal);
    }

    // 4. Visual hand positions: effective hand, kept out of geometry.
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i];
      if (!h.tracked) continue;
      const w = add(this.origin, rotateYaw(h.local, this.yaw));
      h.world = resolveSphere(this.world, w, c.handRadius, 3).pos;
    }

    this.lastHeadWorld = this.headWorld(headLocal);
    return { impacts };
  }

  _freeMotion(dt, headLocal) {
    const c = this.cfg;
    this.velocity.y -= this.gravity * dt;
    const damp = Math.max(0, 1 - c.airDrag * dt);
    this.velocity = scale(this.velocity, damp);
    const sp = len(this.velocity);
    if (sp > c.maxSpeed) this.velocity = scale(this.velocity, c.maxSpeed / sp);

    const normals = this._moveBody(scale(this.velocity, dt), headLocal);
    this.grounded = false;
    for (const n of normals) {
      const vn = dot(this.velocity, n);
      if (vn < 0) this.velocity = sub(this.velocity, scale(n, vn)); // slide, remove inward speed
      if (n.y > 0.6) this.grounded = true;
    }
    if (this.grounded) {
      const f = Math.max(0, 1 - c.groundDrag * dt);
      this.velocity.x *= f;
      this.velocity.z *= f;
    }
  }

  /**
   * Contact solver for one hand over one frame.
   * E0/E1 are the effective hand positions at the start/end of the frame, both
   * expressed in the *current* origin frame, dWorld = E1 - E0 (tracked motion).
   * Returns null (no contact) or { shift, normal, material, boxId }.
   */
  _handContact(E0, E1, dWorld) {
    const c = this.cfg;
    const r = c.handRadius;

    // Continuous check first: did the path penetrate geometry (fast motion, thin walls)?
    const swept = sweepFirstPenetration(this.world, E0, E1, r, c.maxHandSubstep);
    if (swept) {
      const n = swept.normal;
      const mat = this._friction(swept.box);
      // Whole vector from the end of the tracked path back to the blocked hit point.
      let s = sub(swept.resolved, E1);
      const sn = dot(s, n);
      const sT = sub(s, scale(n, sn));
      s = add(scale(n, sn), scale(sT, c.defaultFriction * mat));
      return { shift: s, normal: n, material: swept.box.material, boxId: swept.box.id };
    }

    // Static contact test with a skin so a resting hand stays gripped.
    const hits = overlaps(this.world, E1, r + c.contactSkin);
    if (!hits.length) return null;
    const top = hits[0];
    const n = top.normal;

    // Separating (moving away from the surface)? Then the grip is released.
    if (dot(dWorld, n) > 1e-4) return null;

    const pen = Math.max(0, top.depth - c.contactSkin); // overlap beyond the true radius
    const dN = dot(dWorld, n);
    const dT = sub(dWorld, scale(n, dN));
    const mat = this._friction(top.box);
    const shift = add(scale(n, pen), scale(dT, -c.defaultFriction * mat));
    return { shift, normal: n, material: top.box.material, boxId: top.box.id };
  }

  _friction(box) {
    const m = MATERIALS[box.material];
    return m ? m.friction : 1;
  }

  /**
   * Merge two gripping hands, per axis. Same-direction contributions take the larger
   * magnitude (so both hands end up out of their surfaces and two hands pushing the
   * same way do not double the speed); opposing contributions are averaged.
   */
  _combine(a, b) {
    const axis = (p, q) => (p * q > 0 ? (Math.abs(p) >= Math.abs(q) ? p : q) : (p + q) / 2);
    return { x: axis(a.x, b.x), y: axis(a.y, b.y), z: axis(a.z, b.z) };
  }
}
