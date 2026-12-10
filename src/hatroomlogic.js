// Pure interaction logic for the Hat Room (no Three.js; unit tested).

const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Closest point parameter (0..1) of p along segment a->b, and the distance to the segment. */
export function projectOnSegment(p, a, b) {
  const abx = b.x - a.x; const aby = b.y - a.y; const abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz || 1e-9;
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l2;
  t = Math.max(0, Math.min(1, t));
  const q = { x: a.x + abx * t, y: a.y + aby * t, z: a.z + abz * t };
  return { t, distance: dist3(p, q) };
}

/**
 * A hand-dragged slider. A hand grabs the knob by touching it, then drags it along the track while
 * it stays near the track; moving away (or tracking loss) lets go. Either hand works; one at a time.
 */
export class SliderTouch {
  constructor({ a, b, value = 0, grabRadius = 0.13, holdRadius = 0.32 }) {
    this.a = a; this.b = b; this.value = value;
    this.grabRadius = grabRadius; this.holdRadius = holdRadius;
    this.hand = -1; // index of the dragging hand, or -1
  }

  knobPosition() {
    const t = this.value;
    return { x: this.a.x + (this.b.x - this.a.x) * t, y: this.a.y + (this.b.y - this.a.y) * t, z: this.a.z + (this.b.z - this.a.z) * t };
  }

  /** @returns {{value:number, changed:boolean, dragging:boolean}} */
  update(hands) {
    let changed = false;
    if (this.hand >= 0) {
      const p = hands[this.hand];
      if (!p) this.hand = -1;
      else {
        const r = projectOnSegment(p, this.a, this.b);
        if (r.distance > this.holdRadius) this.hand = -1;
        else if (Math.abs(r.t - this.value) > 1e-6) { this.value = r.t; changed = true; }
      }
    }
    if (this.hand < 0) {
      const knob = this.knobPosition();
      for (let h = 0; h < 2; h++) {
        const p = hands[h];
        if (p && dist3(p, knob) <= this.grabRadius) { this.hand = h; break; }
      }
    }
    return { value: this.value, changed, dragging: this.hand >= 0 };
  }
}

/** Enter/exit hysteresis so the mirror does not flicker on and off at the boundary. */
export class MirrorGate {
  constructor(enter = 3.5, exit = 4.5) {
    if (exit < enter) throw new Error('exit distance must be >= enter distance');
    this.enter = enter; this.exit = exit; this.active = false;
  }

  update(distance) {
    if (!Number.isFinite(distance)) { this.active = false; return false; }
    if (!this.active && distance <= this.enter) this.active = true;
    else if (this.active && distance >= this.exit) this.active = false;
    return this.active;
  }
}
