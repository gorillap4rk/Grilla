// Thumbstick turning: No Turn / Snap Turn (default) / Smooth Turn.
// Pure logic: feed it the stick's horizontal axis, it returns a yaw change in radians.
// Positive yaw = turn LEFT. Stick left (negative axis) must turn left, so
// deltaYaw = -axis direction.

import { TURN_MODES, TURNING } from './config.js';
import { deg2rad } from './mathutil.js';

export class TurnController {
  /** @param {import('./settings.js').Settings} settings */
  constructor(settings) {
    this.settings = settings;
    this.armed = false; // snap fires only when armed; arming needs the stick near neutral
    this.cooldown = 0;
    this.lastMode = settings.get('turnMode');
  }

  /**
   * @param {number} dt seconds
   * @param {number} axisX horizontal stick value, -1 (left) .. +1 (right)
   * @returns {number} yaw change in radians
   */
  update(dt, axisX) {
    const mode = this.settings.get('turnMode');
    if (mode !== this.lastMode) {
      // After a mode change, require the stick to return to neutral first.
      this.lastMode = mode;
      this.armed = false;
    }
    this.cooldown = Math.max(0, this.cooldown - dt);

    const x = Number.isFinite(axisX) ? axisX : 0;
    const mag = Math.abs(x);

    if (mode === TURN_MODES.NONE) {
      this.armed = false;
      return 0;
    }

    if (mode === TURN_MODES.SNAP) {
      if (mag <= TURNING.snapResetThreshold) this.armed = true;
      if (this.armed && this.cooldown <= 0 && mag >= TURNING.snapThreshold) {
        this.armed = false; // must come back to neutral before the next snap
        this.cooldown = TURNING.snapCooldown;
        const angle = deg2rad(this.settings.get('snapAngleDeg'));
        return -Math.sign(x) * angle;
      }
      return 0;
    }

    // Smooth turn: deadzone, then proportional to deflection, scaled by dt.
    if (mag < TURNING.deadzone) return 0;
    const strength = (mag - TURNING.deadzone) / (1 - TURNING.deadzone);
    const speed = Math.min(this.settings.get('smoothSpeedDeg'), TURNING.smoothMaxDeg);
    return -Math.sign(x) * deg2rad(speed) * strength * dt;
  }
}
