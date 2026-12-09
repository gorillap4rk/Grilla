// Physical touch detection for in-world buttons. Pure logic (no Three.js).
// Buttons live in their own interaction list and are NEVER added to the locomotion
// CollisionWorld, so touching one cannot generate a locomotion impulse.

import { sphereVsBox } from './collision.js';
import { PANEL } from './config.js';

export class TouchButtons {
  /**
   * @param {{id:string,min:{x,y,z},max:{x,y,z}}[]} buttons world-space boxes (interaction layer)
   * @param {object} cfg overrides for PANEL
   */
  constructor(buttons, cfg = {}) {
    this.cfg = { ...PANEL, ...cfg };
    this.buttons = buttons;
    // Per hand, per button: whether this hand may trigger it (re-arming needs separation).
    this.armed = [buttons.map(() => true), buttons.map(() => true)];
    this.cooldown = buttons.map(() => 0);
    this.touching = buttons.map(() => false); // any hand currently overlapping
  }

  /**
   * @param {number} dt seconds
   * @param {({x,y,z}|null)[]} hands world positions of [left, right] hands
   * @returns {{hand:number, index:number, id:string}[]} presses triggered this frame (at most one per button)
   */
  update(dt, hands) {
    const fired = [];
    const touchR = this.cfg.buttonTouchRadius;
    const rearmR = touchR + this.cfg.rearmDistance;
    this.touching.fill(false);

    this.buttons.forEach((b, bi) => {
      this.cooldown[bi] = Math.max(0, this.cooldown[bi] - dt);
      let pressedBy = -1;
      for (let h = 0; h < 2; h++) {
        const p = hands[h];
        if (!p) { this.armed[h][bi] = true; continue; }
        const inside = !!sphereVsBox(p, touchR, b);
        if (inside) this.touching[bi] = true;
        if (inside && this.armed[h][bi] && this.cooldown[bi] <= 0 && pressedBy < 0) {
          pressedBy = h;
          this.armed[h][bi] = false; // must leave before this hand can press this button again
        } else if (!inside && !sphereVsBox(p, rearmR, b)) {
          this.armed[h][bi] = true;
        }
      }
      if (pressedBy >= 0) {
        this.cooldown[bi] = 0.15;
        fired.push({ hand: pressedBy, index: bi, id: b.id });
      }
    });
    return fired;
  }
}
