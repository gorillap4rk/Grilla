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

/**
 * Layout of the mirror frame on the west wall (world axes: the mirror faces +X, its width runs
 * along Z and its height along Y). Four separate rails surround an OPEN aperture, and the
 * reflecting plane sits in front of every rail so nothing can cover it.
 * Boxes are { cx, cy, cz, sx, sy, sz } (centre and full size).
 */
export function mirrorFrameLayout({ wallX, zc, cy, width, height, border = 0.09, depth = 0.06, reflectorOffset = 0.015 }) {
  const cx = wallX + depth / 2;
  return {
    rails: {
      left: { cx, cy, cz: zc + width / 2 + border / 2, sx: depth, sy: height + 2 * border, sz: border },
      right: { cx, cy, cz: zc - width / 2 - border / 2, sx: depth, sy: height + 2 * border, sz: border },
      top: { cx, cy: cy + height / 2 + border / 2, cz: zc, sx: depth, sy: border, sz: width },
      bottom: { cx, cy: cy - height / 2 - border / 2, cz: zc, sx: depth, sy: border, sz: width },
    },
    reflectorX: wallX + depth + reflectorOffset,
    aperture: { zMin: zc - width / 2, zMax: zc + width / 2, yMin: cy - height / 2, yMax: cy + height / 2 },
  };
}
