// Pure logic for the physical floor keyboard (no Three.js; unit tested).
// Keys are INTERACTION boxes only: they are never added to the locomotion CollisionWorld, so
// touching them cannot push the player. A hand fires at most the single nearest key, and must
// leave a key before the same hand can press it again.

import { sphereVsBox } from './collision.js';

export const KEY = { pitch: 0.21, gap: 0.04, height: 0.12, hand: 0.035, rearm: 0.05, handCooldown: 0.09 };

const ROWS = [
  { keys: '1234567890'.split('').map((c) => ({ label: c, ch: c, w: 1 })) },
  { keys: 'QWERTYUIOP'.split('').map((c) => ({ label: c, ch: c, w: 1 })) },
  { keys: [...'ASDFGHJKL'].map((c) => ({ label: c, ch: c, w: 1 })).concat([{ label: '_', ch: '_', w: 1 }]) },
  { keys: [...'ZXCVBNM'].map((c) => ({ label: c, ch: c, w: 1 })).concat([{ label: 'BACKSPACE', action: 'backspace', w: 3 }]) },
  { keys: [{ label: 'CLEAR', action: 'clear', w: 3 }, { label: 'SHIFT', action: 'shift', w: 3 }, { label: 'ENTER/SAVE', action: 'enter', w: 4 }] },
];

/**
 * @param {{x:number,z:number}} origin world position of the keyboard's top-left corner (west edge, north row)
 * Rows run south (+Z) from the origin; row 0 (digits) is nearest the screen.
 */
export function keyboardLayout(origin) {
  const keys = [];
  ROWS.forEach((row, r) => {
    let u = 0;
    for (const k of row.keys) {
      const w = k.w * KEY.pitch - KEY.gap;
      const d = KEY.pitch - KEY.gap;
      const cx = origin.x + (u + k.w / 2) * KEY.pitch;
      const cz = origin.z + (r + 0.5) * KEY.pitch;
      u += k.w;
      keys.push({
        id: `key:${k.action || k.label}`,
        label: k.label,
        ch: k.ch || null,
        action: k.action || 'char',
        units: k.w,
        cx, cz, w, d,
        min: { x: cx - w / 2, y: 0, z: cz - d / 2 },
        max: { x: cx + w / 2, y: KEY.height, z: cz + d / 2 },
      });
    }
  });
  return keys;
}

export const KEYBOARD_SIZE = { width: 10 * KEY.pitch, depth: ROWS.length * KEY.pitch };

export class KeyboardTouch {
  constructor(keys) {
    this.keys = keys;
    this.armed = [keys.map(() => true), keys.map(() => true)];
    this.handCooldown = [0, 0];
  }

  /** @returns {{hand:number,index:number,id:string}[]} presses this frame (max one per hand) */
  update(dt, hands) {
    const fired = [];
    for (let h = 0; h < 2; h++) {
      this.handCooldown[h] = Math.max(0, this.handCooldown[h] - dt);
      const p = hands[h];
      if (!p) { this.armed[h].fill(true); continue; }
      let best = -1; let bestDepth = 0;
      this.keys.forEach((k, i) => {
        const hit = sphereVsBox(p, KEY.hand, k);
        if (hit) {
          if (hit.depth > bestDepth) { bestDepth = hit.depth; best = i; }
        } else if (!sphereVsBox(p, KEY.hand + KEY.rearm, k)) {
          this.armed[h][i] = true;
        }
      });
      if (best >= 0 && this.armed[h][best] && this.handCooldown[h] <= 0) {
        this.armed[h][best] = false;
        this.handCooldown[h] = KEY.handCooldown;
        fired.push({ hand: h, index: best, id: this.keys[best].id });
      }
    }
    // Both hands on the same key in the same frame: one press only.
    if (fired.length === 2 && fired[0].index === fired[1].index) fired.pop();
    return fired;
  }
}

/** Apply a pressed key to the NameEditor. @returns {'char'|'backspace'|'clear'|'shift'|'saved'|'rejected'|'none'} */
export function applyKey(editor, key) {
  if (key.action === 'char') return editor.type(key.ch) ? 'char' : 'rejected';
  if (key.action === 'backspace') { editor.backspace(); return 'backspace'; }
  if (key.action === 'clear') { editor.clear(); return 'clear'; }
  if (key.action === 'shift') { editor.toggleShift(); return 'shift'; }
  if (key.action === 'enter') return editor.save().ok ? 'saved' : 'rejected';
  return 'none';
}
