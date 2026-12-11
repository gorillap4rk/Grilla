// A live planar mirror for the Hat Room, built on three.js's official Reflector addon.
//
// How it works (and why it is stereo-correct): Reflector renders the scene from a virtual camera
// that is the viewing camera reflected in the mirror plane, into a small render target, then draws
// that texture on the mirror surface using projective texturing. In WebXR, three.js draws each
// object once per eye with that eye's camera, and Reflector's onBeforeRender runs with that eye's
// camera, so each eye gets its own reflection pass (2 passes per frame while ON).
//
// What this class adds on top of Reflector:
//  - A manual ON/OFF switch. OFF = no reflection pass at all, the render target is freed, and a
//    dark inactive panel is shown instead. (There is NO distance-based switching any more.)
//  - The renderer state is captured before each pass and restored afterwards in a `finally`
//    (render target, XR enabled flag, shadow auto-update, scissor test, the eye's viewport), so a
//    failure inside the pass cannot corrupt the main stereo render.
//  - If the pass throws repeatedly it switches itself off and says so (stats.error), instead of
//    breaking the frame loop every frame.
//  - Counters in `stats` so a developer can confirm in the headset that passes really run:
//    `window.grilla.hatRoom.mirror.stats` (renders should climb ~2 per frame while ON in VR).
//
// The avatar is not hidden from the normal first-person view (its face/torso planes sit behind the
// camera), so no special layer is needed: the reflection pass draws the full scene including the
// local avatar, its hat, colour, mouth, eyes and pupils.

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

const MAX_ERRORS = 3;

export class LiveMirror {
  /** @param {{width:number,height:number,textureSize:number,multisample:number}} o */
  constructor({ width, height, textureSize, multisample }) {
    this.object = new THREE.Group(); // position/rotate this; local +Z is the reflecting side
    this.on = false;
    this.failed = false;
    this.stats = { renders: 0, errors: 0, error: '' };

    this.geometry = new THREE.PlaneGeometry(width, height);
    this.reflector = new Reflector(this.geometry, {
      textureWidth: textureSize, textureHeight: textureSize,
      clipBias: 0.003, color: 0xd0d0d0, multisample,
    });
    this.reflector.visible = false;
    this.object.add(this.reflector);

    // Inactive appearance: dark glassy panel (a plain material, no render pass).
    this.offMaterial = new THREE.MeshBasicMaterial({ color: 0x14171c });
    this.placeholder = new THREE.Mesh(this.geometry, this.offMaterial);
    this.object.add(this.placeholder);

    const inner = this.reflector.onBeforeRender;
    const self = this;
    this.reflector.onBeforeRender = function wrapped(renderer, scene, camera, ...rest) {
      if (!self.on || self.failed) return;
      const prev = {
        target: renderer.getRenderTarget(),
        xr: renderer.xr.enabled,
        shadow: renderer.shadowMap.autoUpdate,
        scissor: renderer.getScissorTest(),
        viewport: camera && camera.viewport ? camera.viewport.clone() : null,
      };
      try {
        inner.call(self.reflector, renderer, scene, camera, ...rest);
        self.stats.renders++;
      } catch (e) {
        self.stats.errors++;
        self.stats.error = e && e.message ? e.message : String(e);
        console.error('[Grilla] mirror pass failed', e);
        if (self.stats.errors >= MAX_ERRORS) self.fail();
      } finally {
        renderer.xr.enabled = prev.xr;
        renderer.shadowMap.autoUpdate = prev.shadow;
        renderer.setRenderTarget(prev.target);
        renderer.setScissorTest(prev.scissor);
        if (prev.viewport) renderer.state.viewport(prev.viewport);
        self.reflector.visible = self.on && !self.failed;
      }
    };
  }

  /** Turn the reflection on or off. Off frees the render target and skips every pass. */
  setOn(on) {
    this.on = !!on && !this.failed;
    this.reflector.visible = this.on;
    this.placeholder.visible = !this.on;
    if (!this.on) this._freeTarget();
  }

  fail() {
    this.failed = true;
    this.setOn(false);
  }

  _freeTarget() {
    // Three re-creates the target the next time it is rendered to, so turning ON again just works.
    try { this.reflector.getRenderTarget().dispose(); } catch { /* not created yet */ }
  }

  dispose() {
    this._freeTarget();
    this.reflector.material.dispose();
    this.offMaterial.dispose();
    this.geometry.dispose();
  }
}
