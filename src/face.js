// Face animation logic (pure, unit tested): microphone level -> mouth/eyes state, and head
// motion -> pupil offsets. No audio is handled here, only a single number per frame.

import { MIC, CHARACTER } from './config.js';
import { clamp } from './mathutil.js';

export class MouthController {
  constructor(cfg = MIC) {
    this.cfg = cfg;
    this.reset();
  }

  reset() {
    this.level = 0; // smoothed RMS
    this.floor = this.cfg.noiseFloorStart; // adaptive noise floor
    this.speaking = false;
    this.shout = false;
    this.shoutTimer = 0;
    this.step = -1; // -1 = closed, otherwise index into talkSequence
    this.mouth = 'micoff'; // microphone not running: the distinct MouthClosed4 resting state
    this.held = 0;
  }

  /**
   * @param {number} dt seconds
   * @param {number|null} raw instantaneous RMS level, or null when the microphone is off
   * @returns {{mouth:string, shout:boolean, eyesClosed:boolean, level:number, floor:number}}
   */
  update(dt, raw) {
    const c = this.cfg;
    if (raw === null || raw === undefined || !Number.isFinite(raw)) {
      // Microphone disabled / denied / unsupported / unavailable: the mic-off mouth, immediately.
      this.reset();
      return this._out();
    }

    if (this.mouth === 'micoff') { this.mouth = 'closed'; this.held = c.minDwell; } // mic is running: normal closed mouth

    // Smooth with a fast attack and a slower release so the mouth does not flutter.
    const tau = raw > this.level ? c.attackSeconds : c.releaseSeconds;
    this.level += (raw - this.level) * (1 - Math.exp(-dt / Math.max(1e-4, tau)));

    // Noise floor: tracks the quietest recent level (falls fast, rises slowly), so a
    // constantly noisy room is calibrated out. Not updated during a shout.
    if (!this.shout) {
      const rate = this.level < this.floor ? c.noiseFloorDownPerSec : c.noiseFloorUpPerSec;
      this.floor += (this.level - this.floor) * (1 - Math.exp(-dt * rate));
      this.floor = clamp(this.floor, c.noiseFloorMin, c.noiseFloorMax);
    }
    const above = Math.max(0, this.level - this.floor);

    // Shout state (shared by mouth and eyes), with hysteresis and a minimum hold.
    if (!this.shout && above >= c.shoutOn) { this.shout = true; this.shoutTimer = c.shoutMinHold; }
    else if (this.shout) {
      this.shoutTimer -= dt;
      if (above <= c.shoutOff && this.shoutTimer <= 0) this.shout = false;
    }

    // Speech gate with hysteresis.
    if (!this.speaking && above >= c.speechOn) this.speaking = true;
    else if (this.speaking && above <= c.speechOff) this.speaking = false;

    // Talk step with hysteresis (rises at step[i], falls below step[i] - hysteresis).
    let step = this.step;
    if (!this.speaking) step = -1;
    else {
      while (step + 1 < c.talkSteps.length && above >= c.talkSteps[step + 1]) step++;
      while (step >= 0 && above < c.talkSteps[step] - c.talkHysteresis) step--;
      if (step < 0) step = 0; // speaking gate is open, so at least the smallest opening
    }

    // Name of the mouth we want now.
    const want = this.shout ? 'shout' : (step < 0 ? 'closed' : c.talkSequence[step]);
    this.held += dt;
    if (want !== this.mouth) {
      // Shout starts immediately (so eyes+mouth change together); other changes respect a dwell.
      if (want === 'shout' || this.mouth === 'shout' || this.held >= c.minDwell) {
        this.mouth = want;
        this.step = step;
        this.held = 0;
      }
    } else {
      this.step = step;
    }
    return this._out();
  }

  _out() {
    return {
      mouth: this.mouth,
      shout: this.shout,
      eyesClosed: this.shout, // the same smoothed state drives both
      level: this.level,
      floor: this.floor,
    };
  }
}

/**
 * Pupil offsets (in ORIGINAL canvas pixels, relative to where each pupil PNG draws it).
 * True eye tracking is not required: gaze is approximated from the head's direction relative
 * to the (lagging) torso, plus a small smooth idle wander so the eyes never freeze.
 */
export class GazeController {
  constructor(cfg = CHARACTER) {
    this.cfg = cfg;
    this.gx = 0;
    this.gy = 0;
    this.t = 0;
  }

  /**
   * @param {number} dt
   * @param {number} yawRel head yaw minus torso yaw in radians (positive = looking left)
   * @param {number} pitch head pitch in radians (positive = looking up)
   */
  update(dt, yawRel, pitch) {
    const c = this.cfg;
    this.t += dt;
    const maxYaw = (c.gazeMaxYawDeg * Math.PI) / 180;
    const maxPitch = (c.gazeMaxPitchDeg * Math.PI) / 180;
    let tx = clamp(yawRel / maxYaw, -1, 1);
    let ty = clamp(pitch / maxPitch, -1, 1);
    const w = c.idleGazeAmount;
    if (w > 0) {
      tx += w * (Math.sin(this.t * 0.9) * 0.6 + Math.sin(this.t * 2.3 + 1.3) * 0.4);
      ty += w * 0.5 * (Math.sin(this.t * 1.1 + 0.7) * 0.6 + Math.sin(this.t * 2.9) * 0.4);
    }
    const m = Math.hypot(tx, ty);
    if (m > 1) { tx /= m; ty /= m; }
    const k = 1 - Math.exp(-dt * c.gazeSmoothing);
    this.gx += (tx - this.gx) * k;
    this.gy += (ty - this.gy) * k;
    return this.offsets();
  }

  /** Whole-pixel offsets so the pixel art stays crisp; always inside the eye ellipse. */
  offsets() {
    const P = this.cfg.pupils;
    const one = (e) => ({
      x: Math.round(e.centre.x + this.gx * e.rx),
      y: Math.round(e.centre.y - this.gy * e.ry), // canvas y points down
    });
    return { left: one(P.left), right: one(P.right) };
  }
}
