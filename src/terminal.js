// The in-world computer (main map only): a wall screen with an editable NAME section and a locked
// ROOM CODE section ("multiplayer not available"), plus a big physical keyboard on the floor.
// Keys are interaction boxes (see keyboardlogic.js), never locomotion colliders. No networking.

import * as THREE from 'three';
import { NameEditor } from './playeridentity.js';
import { keyboardLayout, KeyboardTouch, applyKey, KEY, KEYBOARD_SIZE } from './keyboardlogic.js';
import { NAME_MAX_LENGTH, VERSION } from './config.js';

export const TERMINAL_LAYOUT = {
  screen: { x: -2.1, y: 1.1, z: -3.5, w: 1.7, h: 0.96 }, // wall-mounted, faces +Z
  keyboardOrigin: { x: -3.3, z: -2.9 }, // keyboard top-left corner (north-west)
};

const SW = 512; const SH = 288;
const CELL_W = 256; const CELL_H = 64; const COLS = 4; const UNIT_PX = 64;

function makeAtlas(keys) {
  const rows = Math.ceil(keys.length / COLS);
  const c = document.createElement('canvas');
  c.width = CELL_W * COLS; c.height = CELL_H * rows;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  keys.forEach((k, i) => {
    const cx = (i % COLS) * CELL_W + CELL_W / 2; const cy = Math.floor(i / COLS) * CELL_H + CELL_H / 2;
    const maxW = k.units * UNIT_PX - 8;
    g.font = `bold ${k.units > 1 ? 30 : 44}px "Courier New", monospace`;
    g.fillText(k.label, cx, cy + 2, maxW);
  });
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return { tex: t, rows, W: c.width, H: c.height };
}

export class Terminal {
  /**
   * @param {{identity: import('./playeridentity.js').PlayerIdentity, audio: {playButton:()=>void}}} deps
   */
  constructor({ identity, audio }) {
    this.audio = audio;
    this.editor = new NameEditor(identity);
    this.identity = identity;
    this.group = new THREE.Group();
    this.group.name = 'Terminal';
    this.dirty = true;
    this.t = 0;
    this.lastBlink = true;
    this.savedFlash = 0;
    this.keys = keyboardLayout(TERMINAL_LAYOUT.keyboardOrigin);
    this.touch = new KeyboardTouch(this.keys);
    this.press = new Float32Array(this.keys.length); // 0..1, decays
    this._buildScreen();
    this._buildKeyboard();
    // When the saved name changes elsewhere (or on save), keep the buffer showing it.
    identity.onChange((n) => { if (this.editor.buffer !== n) this.editor.buffer = n; this.dirty = true; });
  }

  // ---- screen ----------------------------------------------------------------------------------
  _buildScreen() {
    const s = TERMINAL_LAYOUT.screen;
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.14, s.h + 0.14, 0.08), new THREE.MeshLambertMaterial({ color: 0x23282b }));
    bezel.position.set(s.x, s.y, s.z + 0.04);
    this.group.add(bezel);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, 0.45), new THREE.MeshLambertMaterial({ color: 0x3a3f44 }));
    tower.position.set(s.x - s.w / 2 - 0.35, 0.4, s.z + 0.3);
    this.group.add(tower);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.01), new THREE.MeshBasicMaterial({ color: 0x2cff72, toneMapped: false }));
    led.position.set(tower.position.x, 0.7, tower.position.z + 0.226);
    this.group.add(led);
    this.canvas = document.createElement('canvas');
    this.canvas.width = SW; this.canvas.height = SH;
    this.ctx = this.canvas.getContext('2d');
    this.screenTex = new THREE.CanvasTexture(this.canvas);
    this.screenTex.magFilter = THREE.NearestFilter; this.screenTex.minFilter = THREE.NearestFilter;
    this.screenTex.generateMipmaps = false; this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false }));
    screen.position.set(s.x, s.y, s.z + 0.082);
    this.group.add(screen);
    this._drawScreen(true);
  }

  _drawScreen(blink) {
    const g = this.ctx;
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#04120b'; g.fillRect(0, 0, SW, SH);
    g.strokeStyle = '#2f9a5a'; g.lineWidth = 4; g.strokeRect(4, 4, SW - 8, SH - 8);
    g.textBaseline = 'middle';
    g.font = 'bold 22px "Courier New", monospace'; g.fillStyle = '#7dff9a'; g.textAlign = 'left';
    g.fillText(`GRILLA TERMINAL  ${VERSION}`, 20, 28);
    // NAME section (editable)
    g.fillStyle = '#ffd36b'; g.font = 'bold 24px "Courier New", monospace';
    g.fillText('NAME', 20, 66);
    g.fillStyle = '#0a2a18'; g.fillRect(20, 84, SW - 40, 50);
    g.strokeStyle = '#7dff9a'; g.lineWidth = 2; g.strokeRect(20, 84, SW - 40, 50);
    g.fillStyle = '#e8fff0'; g.font = 'bold 34px "Courier New", monospace';
    const buf = this.editor.buffer;
    g.fillText(buf + (blink ? '_' : ' '), 32, 110);
    g.font = 'bold 16px "Courier New", monospace'; g.textAlign = 'right';
    g.fillStyle = '#7fb592'; g.fillText(`${buf.length}/${NAME_MAX_LENGTH}`, SW - 30, 150);
    g.textAlign = 'left';
    const m = this.editor.message;
    g.fillStyle = m === 'SAVED!' ? '#7dff9a' : '#ff9a7a';
    g.fillText(m || (this.editor.shift ? 'SHIFT ON: NEXT LETTER IS A CAPITAL' : 'TOUCH THE KEYS ON THE FLOOR. ENTER/SAVE KEEPS IT.'), 24, 150);
    g.fillStyle = '#7fb592';
    g.fillText(`SAVED NAME: ${this.identity.name}`, 24, 172);
    // ROOM CODE section (locked)
    g.fillStyle = '#6a6f6c'; g.font = 'bold 24px "Courier New", monospace';
    g.fillText('ROOM CODE', 20, 206);
    g.fillStyle = '#15191a'; g.fillRect(20, 224, SW - 40, 50);
    g.strokeStyle = '#4a4f4c'; g.lineWidth = 2; g.strokeRect(20, 224, SW - 40, 50);
    // padlock
    g.fillStyle = '#8a8f8c'; g.fillRect(34, 244, 22, 18);
    g.strokeStyle = '#8a8f8c'; g.lineWidth = 4; g.beginPath(); g.arc(45, 244, 8, Math.PI, 0); g.stroke();
    g.fillStyle = '#c9a227'; g.font = 'bold 17px "Courier New", monospace';
    g.fillText('MULTIPLAYER NOT AVAILABLE', 72, 241);
    g.fillStyle = '#8a8f8c';
    g.fillText('COMING SOON', 72, 261);
    this.screenTex.needsUpdate = true;
  }

  // ---- keyboard --------------------------------------------------------------------------------
  _buildKeyboard() {
    const o = TERMINAL_LAYOUT.keyboardOrigin;
    const base = new THREE.Mesh(new THREE.BoxGeometry(KEYBOARD_SIZE.width + 0.1, 0.03, KEYBOARD_SIZE.depth + 0.1), new THREE.MeshLambertMaterial({ color: 0x1d2024 }));
    base.position.set(o.x + KEYBOARD_SIZE.width / 2, 0.015, o.z + KEYBOARD_SIZE.depth / 2);
    this.group.add(base);

    const n = this.keys.length;
    this.caps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
    this.caps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.caps.frustumCulled = false;
    this.group.add(this.caps);
    this._colors = this.keys.map((k) => new THREE.Color(k.action === 'enter' ? 0x2f7a46 : k.action === 'char' ? 0x3b3f4a : 0x6a3b4a));
    this._flash = new THREE.Color(0xffe38a);

    // One merged quad mesh for the labels; its vertices follow each key's depress animation.
    const atlas = makeAtlas(this.keys);
    const pos = new Float32Array(n * 4 * 3); const uv = new Float32Array(n * 4 * 2); const idx = [];
    this.keys.forEach((k, i) => {
      const col = i % COLS; const row = Math.floor(i / COLS);
      const u0 = (col * CELL_W + (CELL_W - k.units * UNIT_PX) / 2) / atlas.W;
      const u1 = u0 + (k.units * UNIT_PX) / atlas.W;
      const vTop = 1 - (row * CELL_H) / atlas.H; const vBot = 1 - ((row + 1) * CELL_H) / atlas.H;
      uv.set([u0, vTop, u1, vTop, u1, vBot, u0, vBot], i * 8);
      idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2); // faces up
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.labels = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: atlas.tex, transparent: true, alphaTest: 0.5, toneMapped: false }));
    this.labels.frustumCulled = false;
    this.group.add(this.labels);
    this._m = new THREE.Matrix4();
    this._applyKeys();
  }

  _capTop(i) { return 0.09 - 0.035 * this.press[i]; }

  _applyKeys() {
    const lp = this.labels.geometry.attributes.position.array;
    this.keys.forEach((k, i) => {
      const top = this._capTop(i);
      this._m.makeScale(k.w, top, k.d).setPosition(k.cx, top / 2 + 0.03, k.cz);
      this.caps.setMatrixAt(i, this._m);
      this.caps.setColorAt(i, this.press[i] > 0.02 ? this._flash : this._colors[i]);
      const y = top + 0.031; const x0 = k.cx - k.w / 2; const x1 = k.cx + k.w / 2; const z0 = k.cz - k.d / 2; const z1 = k.cz + k.d / 2;
      lp.set([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], i * 12);
    });
    this.caps.instanceMatrix.needsUpdate = true;
    if (this.caps.instanceColor) this.caps.instanceColor.needsUpdate = true;
    this.labels.geometry.attributes.position.needsUpdate = true;
  }

  // ---- per frame -------------------------------------------------------------------------------
  /** @param {({x,y,z}|null)[]} hands world positions of [left, right] hands */
  update(dt, hands) {
    this.t += dt;
    let animating = false;
    for (const f of this.touch.update(dt, hands)) {
      const key = this.keys[f.index];
      this.audio.playButton();
      this.press[f.index] = 1;
      const r = applyKey(this.editor, key);
      if (r !== 'none') this.dirty = true;
    }
    for (let i = 0; i < this.press.length; i++) {
      if (this.press[i] > 0) { this.press[i] = Math.max(0, this.press[i] - dt / 0.14); animating = true; }
    }
    if (animating) this._applyKeys();
    const blink = Math.floor(this.t * 2) % 2 === 0;
    if (this.dirty || blink !== this.lastBlink) {
      this.lastBlink = blink; this.dirty = false;
      this._drawScreen(blink);
    }
  }
}
