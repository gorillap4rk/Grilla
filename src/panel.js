// The wall-mounted TURNING SETTINGS panel: a physical console with three buttons that
// are pressed by touching them with a tracked hand. Interaction boxes are kept in a
// separate list (see touch.js) and are never added to the locomotion collision world.

import * as THREE from 'three';
import { TURN_MODES, PANEL } from './config.js';
import { TouchButtons } from './touch.js';

const BUTTONS = [
  { id: TURN_MODES.NONE, label: 'NO TURN', x: -0.62 },
  { id: TURN_MODES.SNAP, label: 'SNAP TURN', x: 0.0 },
  { id: TURN_MODES.SMOOTH, label: 'SMOOTH TURN', x: 0.62 },
];
const BTN_W = 0.54;
const BTN_H = 0.3;
const BTN_D = 0.06;

export function labelTexture(text, w, h, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = opts.bg || '#000';
  g.fillRect(0, 0, w, h);
  g.fillStyle = opts.fg || '#fff';
  g.font = `bold ${opts.size || 40}px "Courier New", monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class SettingsPanel {
  /**
   * @param {THREE.Vector3} position world position of the console centre (faces +Z)
   * @param {import('./settings.js').Settings} settings
   * @param {{playButton:()=>void}} audio
   */
  constructor(position, settings, audio) {
    this.settings = settings;
    this.audio = audio;
    this.group = new THREE.Group();
    this.group.position.copy(position);

    // Console body + two brackets back to the wall. Decorative only (no collision).
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 1.05, 0.06),
      new THREE.MeshLambertMaterial({ color: 0x23282b }),
    );
    this.group.add(body);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(2.08, 1.13, 0.04),
      new THREE.MeshLambertMaterial({ color: 0x4a3f2a }),
    );
    frame.position.z = -0.03;
    this.group.add(frame);
    for (const sx of [-0.9, 0.9]) {
      const br = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.08, 0.34),
        new THREE.MeshLambertMaterial({ color: 0x3a3d40 }),
      );
      br.position.set(sx, 0.35, -0.2);
      this.group.add(br);
    }

    // Heading.
    const head = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.2),
      new THREE.MeshBasicMaterial({ map: labelTexture('TURNING SETTINGS', 512, 64, { bg: '#0b1a12', fg: '#7dff9a', size: 38 }), toneMapped: false }),
    );
    head.position.set(0, 0.33, 0.032);
    this.group.add(head);

    // Buttons.
    this.buttons = BUTTONS.map((def) => this._makeButton(def));

    // Interaction boxes in WORLD space, front face = where hands touch.
    this.touch = new TouchButtons(this._interactionBoxes());
    this.sync();
  }

  _makeButton(def) {
    const grp = new THREE.Group();
    grp.position.set(def.x, -0.1, 0.03);

    // Lit border (visible only when selected).
    const border = new THREE.Mesh(
      new THREE.PlaneGeometry(BTN_W + 0.1, BTN_H + 0.1),
      new THREE.MeshBasicMaterial({ color: 0x57ff7a, toneMapped: false }),
    );
    border.position.z = 0.002;
    grp.add(border);

    const key = new THREE.Group(); // this moves when pressed
    const keyMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const face = new THREE.Mesh(new THREE.BoxGeometry(BTN_W, BTN_H, BTN_D), new THREE.MeshLambertMaterial({ color: 0x2f3438 }));
    face.position.z = BTN_D / 2 + 0.004;
    key.add(face);
    const labelMat = new THREE.MeshBasicMaterial({
      map: labelTexture(def.label, 256, 96, { bg: '#2f3438', fg: '#e8e8e8', size: 30 }), toneMapped: false,
    });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(BTN_W - 0.04, BTN_H - 0.06), labelMat);
    label.position.z = BTN_D + 0.006;
    key.add(label);
    grp.add(key);

    // Indicator lamp above the button.
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.02), keyMat.clone());
    lamp.position.set(0, BTN_H / 2 + 0.085, 0.01);
    grp.add(lamp);

    this.group.add(grp);
    return { def, grp, key, border, lamp, labelMat, face, depress: 0, pressTimer: 0, selected: false };
  }

  _interactionBoxes() {
    this.group.updateMatrixWorld(true);
    return this.buttons.map((b) => {
      const c = new THREE.Vector3();
      b.grp.getWorldPosition(c);
      // Front face of the key at rest is BTN_D + 0.004 ahead of the button group origin.
      return {
        id: b.def.id,
        min: { x: c.x - BTN_W / 2, y: c.y - BTN_H / 2, z: c.z },
        max: { x: c.x + BTN_W / 2, y: c.y + BTN_H / 2, z: c.z + BTN_D + 0.004 },
      };
    });
  }

  /** Make the displayed selection match the stored setting (also used after load). */
  sync() {
    const mode = this.settings.get('turnMode');
    for (const b of this.buttons) {
      b.selected = b.def.id === mode;
      b.border.visible = b.selected;
      b.lamp.material.color.set(b.selected ? 0x57ff7a : 0x3a1f1f);
      b.labelMat.color.set(b.selected ? 0xffffff : 0xb5b5b5);
    }
  }

  /**
   * @param {number} dt
   * @param {({x,y,z}|null)[]} handsWorld hands' world positions [left, right]
   */
  update(dt, handsWorld) {
    const fired = this.touch.update(dt, handsWorld);
    for (const f of fired) {
      this.buttons[f.index].pressTimer = PANEL.pressRelease;
      this.settings.set('turnMode', f.id); // applies immediately (no-op if unchanged)
      this.sync();
      this.audio.playButton();
    }
    this.buttons.forEach((b, i) => {
      if (b.pressTimer > 0) b.pressTimer -= dt;
      const target = (b.pressTimer > 0 || this.touch.touching[i]) ? PANEL.buttonPressDepth : 0;
      b.depress += (target - b.depress) * Math.min(1, dt * 30);
      b.key.position.z = -b.depress;
    });
  }
}
