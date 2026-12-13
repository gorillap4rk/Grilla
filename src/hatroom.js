// The Hat Room: a single new room south of the spawn hub (through a doorway in the hub's south wall).
// Contents: a hat console (touch tiles), a monkey-hue slider, and a real-time mirror.
// Solid walls/floor go into the locomotion CollisionWorld; consoles, tiles and the slider knob are
// interaction-only (never added to it), so touching them cannot affect locomotion.

import * as THREE from 'three';
import { LiveMirror } from './mirror.js';
import { HUB, HAT_ROOM, MIRROR, PANEL } from './config.js';
import { HATS } from './hats.js';
import { TouchButtons } from './touch.js';
import { labelTexture } from './panel.js';
import { SliderTouch, mirrorFrameLayout } from './hatroomlogic.js';
import { hueShiftRed } from './hue.js';
import { METAL_PLATE } from './environment.js';

const CW = 562; const CH = 360;
const TILE_W = 0.54; const TILE_H = 0.5; const TILE_D = 0.06;

function rainbowTexture() {
  const c = document.createElement('canvas');
  c.width = 360; c.height = 8;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 360, 0);
  for (let i = 0; i <= 12; i++) grad.addColorStop(i / 12, `hsl(${i * 30}, 100%, 50%)`);
  g.fillStyle = grad; g.fillRect(0, 0, 360, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class HatRoom {
  /**
   * @param {import('./environment.js').Hub} hub
   * @param {import('./assets.js').Assets} assets
   * @param {{audio:{playButton:()=>void}, onHat:(id:string|null)=>void, onHue:(deg:number)=>void, onMirror:(on:boolean)=>void}} hooks
   */
  constructor(hub, assets, hooks) {
    this.hub = hub; this.assets = assets; this.hooks = hooks;
    this.group = new THREE.Group();
    this.group.name = 'HatRoom';
    hub.group.add(this.group);
    const t = HUB.wallThickness;
    this.h = HUB.height;
    this.x0 = -HAT_ROOM.width / 2; this.x1 = HAT_ROOM.width / 2;
    this.z0 = HUB.depth / 2 + t; // outer face of the hub's south wall = start of the room
    this.z1 = this.z0 + HAT_ROOM.depth;
    this.zc = (this.z0 + this.z1) / 2;
    this._structure(t);
    this._signs();
    this._hatConsole();
    this._hueConsole();
    this._mirror();
    this.group.updateMatrixWorld(true);
    this._finishInteraction();
    this.syncStyle({ hat: null, hue: 0, mirror: MIRROR.defaultOn });
  }

  _structure(t) {
    const hub = this.hub; const h = this.h;
    const w = HAT_ROOM.width + 2 * t; const d = HAT_ROOM.depth + t;
    const cz = this.z0 + d / 2;
    const plate = this.assets.tex(METAL_PLATE).clone();
    plate.wrapS = plate.wrapT = THREE.RepeatWrapping;
    plate.repeat.set(w / 1.4, d / 1.4);
    plate.needsUpdate = true;
    hub.solid('hatFloor', 0, -t / 2, cz, w, t, d, 'metal', { material: new THREE.MeshLambertMaterial({ map: plate, color: 0xb8a8c8 }) });
    hub.solid('hatCeiling', 0, h + t / 2, cz, w, t, d, 'concrete', { color: 0x50534f });
    hub.solid('hatWallW', this.x0 - t / 2, h / 2, this.zc, t, h, HAT_ROOM.depth, 'concrete', { color: 0x6c6f6b });
    hub.solid('hatWallE', this.x1 + t / 2, h / 2, this.zc, t, h, HAT_ROOM.depth, 'concrete', { color: 0x6c6f6b });
    hub.solid('hatWallS', 0, h / 2, this.z1 + t / 2, w, h, t, 'concrete', { color: 0x6c6f6b });
    // Lighting: a warm lamp and its fixture.
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false });
    hub.deco(0, h - 0.04, this.zc, 1.6, 0.06, 0.3, 'metal', { material: lampMat });
    const light = new THREE.PointLight(0xffe6c0, 16, 13, 1.5);
    light.position.set(0, h - 0.6, this.zc);
    this.group.add(light);
  }

  _signs() {
    const mk = (text, w, hgt, bg, fg) => new THREE.Mesh(
      new THREE.PlaneGeometry(w, hgt),
      new THREE.MeshBasicMaterial({ map: labelTexture(text, 512, Math.round(512 * hgt / w), { bg, fg, size: 56 }), toneMapped: false }),
    );
    const inHub = mk('HAT ROOM', 1.8, 0.4, '#1a1226', '#ffd36b');
    inHub.position.set(0, 3.2, HUB.depth / 2 - 0.03);
    inHub.rotation.y = Math.PI; // faces the hub interior (-Z)
    this.hub.group.add(inHub);
    const inRoom = mk('HAT ROOM', 1.8, 0.4, '#1a1226', '#ffd36b');
    inRoom.position.set(0, 3.2, this.z0 + 0.03);
    this.group.add(inRoom);
    const back = mk('EXIT: SPAWN HUB', 1.8, 0.3, '#0b1a12', '#7dff9a');
    back.position.set(0, 2.95, this.z0 + 0.03);
    this.group.add(back);
  }

  // ---- hat console ------------------------------------------------------------------------
  _hatConsole() {
    const con = new THREE.Group();
    con.position.set(this.x1 - 0.12, 0.8, this.zc);
    con.rotation.y = -Math.PI / 2; // local +Z faces -X (into the room); local +X = world +Z
    this.group.add(con);
    this.console = con;
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.55, 0.06), new THREE.MeshLambertMaterial({ color: 0x23202b }));
    con.add(body);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.63, 0.04), new THREE.MeshLambertMaterial({ color: 0x5a4a2a }));
    frame.position.z = -0.03;
    con.add(frame);
    const head = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.2),
      new THREE.MeshBasicMaterial({ map: labelTexture('FREE HATS - TOUCH TO WEAR', 704, 64, { bg: '#1a1226', fg: '#ffd36b', size: 38 }), toneMapped: false }),
    );
    head.position.set(0, 0.62, 0.032);
    con.add(head);

    const defs = [...HATS.map((hat) => ({ id: hat.id, hat })), { id: 'none', hat: null }];
    this.tiles = defs.map((def, i) => {
      const col = i % 4; const row = Math.floor(i / 4);
      return this._tile(con, def, -0.9 + col * 0.6, row === 0 ? 0.2 : -0.38);
    });
  }

  _tile(parent, def, x, y) {
    const grp = new THREE.Group();
    grp.position.set(x, y, 0.03);
    const border = new THREE.Mesh(new THREE.PlaneGeometry(TILE_W + 0.07, TILE_H + 0.07), new THREE.MeshBasicMaterial({ color: 0x57ff7a, toneMapped: false }));
    border.position.z = 0.002;
    grp.add(border);
    const key = new THREE.Group();
    const face = new THREE.Mesh(new THREE.BoxGeometry(TILE_W, TILE_H, TILE_D), new THREE.MeshLambertMaterial({ color: 0x2f3038 }));
    face.position.z = TILE_D / 2 + 0.004;
    key.add(face);
    const zf = TILE_D + 0.006;
    if (def.hat) {
      const b = def.hat.bbox;
      const bw = b.x1 - b.x0 + 1; const bh = b.y1 - b.y0 + 1;
      const f = 0.32 / Math.max(bw, bh);
      const tex = this.assets.tex(def.hat.front).clone();
      tex.repeat.set(bw / CW, bh / CH);
      tex.offset.set(b.x0 / CW, 1 - (b.y1 + 1) / CH);
      tex.needsUpdate = true;
      const icon = new THREE.Mesh(new THREE.PlaneGeometry(bw * f, bh * f), new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, toneMapped: false }));
      icon.position.set(0, 0.06, zf);
      key.add(icon);
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(TILE_W - 0.04, 0.1), new THREE.MeshBasicMaterial({ map: labelTexture(def.hat.name, 256, 48, { bg: '#2f3038', fg: '#e8e8e8', size: 30 }), toneMapped: false }));
      lab.position.set(0, -0.19, zf);
      key.add(lab);
    } else {
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(TILE_W - 0.04, TILE_H - 0.06), new THREE.MeshBasicMaterial({ map: labelTexture('NO HAT', 256, 240, { bg: '#4a2a2a', fg: '#ffd0d0', size: 46 }), toneMapped: false }));
      lab.position.set(0, 0, zf);
      key.add(lab);
    }
    grp.add(key);
    parent.add(grp);
    return { id: def.id, grp, key, border, depress: 0, pressTimer: 0, selected: false };
  }

  // ---- hue slider -------------------------------------------------------------------------
  _hueConsole() {
    const con = new THREE.Group();
    con.position.set(0, 0.8, this.z1 - 0.1);
    con.rotation.y = Math.PI; // faces -Z, into the room
    this.group.add(con);
    this.hueConsole = con;
    con.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 0.06), new THREE.MeshLambertMaterial({ color: 0x23202b })));
    const fr = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.03, 0.04), new THREE.MeshLambertMaterial({ color: 0x5a4a2a }));
    fr.position.z = -0.03;
    con.add(fr);
    const title = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.17), new THREE.MeshBasicMaterial({ map: labelTexture('MONKEY COLOUR - DRAG THE KNOB', 704, 60, { bg: '#1a1226', fg: '#ffd36b', size: 34 }), toneMapped: false }));
    title.position.set(0, 0.36, 0.032);
    con.add(title);
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.1), new THREE.MeshBasicMaterial({ map: rainbowTexture(), toneMapped: false }));
    bar.position.set(0, 0.1, 0.034);
    con.add(bar);
    this.knob = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.07), new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }));
    this.knob.position.set(-0.9, 0.1, 0.07);
    con.add(this.knob);
    this.swatchMat = new THREE.MeshBasicMaterial({ color: 0xff0000, toneMapped: false });
    const swatch = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.2), this.swatchMat);
    swatch.position.set(0.55, -0.22, 0.034);
    con.add(swatch);
    const swFrame = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.25), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    swFrame.position.set(0.55, -0.22, 0.032);
    con.add(swFrame);
    this.hueTextCanvas = document.createElement('canvas');
    this.hueTextCanvas.width = 256; this.hueTextCanvas.height = 64;
    this.hueTex = new THREE.CanvasTexture(this.hueTextCanvas);
    this.hueTex.colorSpace = THREE.SRGBColorSpace;
    const txt = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshBasicMaterial({ map: this.hueTex, toneMapped: false }));
    txt.position.set(-0.45, -0.22, 0.034);
    con.add(txt);
  }

  _drawHueText(deg) {
    const g = this.hueTextCanvas.getContext('2d');
    g.fillStyle = '#0b0b10'; g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#ffffff'; g.font = 'bold 34px "Courier New", monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`HUE ${String(Math.round(deg)).padStart(3, '0')}°`, 128, 34);
    this.hueTex.needsUpdate = true;
  }

  _setHueVisual(deg) {
    const v = deg / 360;
    this.knob.position.x = -0.9 + 1.8 * v;
    const c = hueShiftRed([1, 0, 0], deg);
    this.swatchMat.color.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
    this._drawHueText(deg);
  }

  // ---- mirror + its physical ON/OFF button --------------------------------------------------
  _mirror() {
    const mw = 1.6; const mh = 2.0; const cy = 1.1;
    // Four separate rails around an OPEN aperture (never a solid plate), and the reflecting plane
    // stands 1.5 cm in front of the rails' front face, so nothing can hide it.
    const lay = mirrorFrameLayout({ wallX: this.x0, zc: this.zc, cy, width: mw, height: mh });
    const frameMat = new THREE.MeshLambertMaterial({ color: 0x8a6a2e });
    for (const r of Object.values(lay.rails)) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(r.sx, r.sy, r.sz), frameMat);
      rail.position.set(r.cx, r.cy, r.cz);
      this.group.add(rail);
    }
    this.mirrorCentre = new THREE.Vector3(lay.reflectorX, cy, this.zc);
    // Real planar reflection (see mirror.js). Normal +X = into the room.
    this.mirror = new LiveMirror({ width: mw, height: mh, textureSize: MIRROR.textureSize, multisample: MIRROR.multisample });
    this.mirror.object.position.copy(this.mirrorCentre);
    this.mirror.object.rotation.y = Math.PI / 2;
    this.group.add(this.mirror.object);
    this.mirror.setOn(MIRROR.defaultOn);

    // Toggle button directly beside the mirror (on the viewer's right: -Z when facing the wall).
    const con = new THREE.Group();
    con.position.set(this.x0 + 0.12, 0.85, this.zc - (mw / 2 + 0.55));
    con.rotation.y = Math.PI / 2; // local +Z faces +X (into the room)
    this.group.add(con);
    this.mirrorConsole = con;
    con.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.62, 0.06), new THREE.MeshLambertMaterial({ color: 0x23202b })));
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.7, 0.04), new THREE.MeshLambertMaterial({ color: 0x5a4a2a }));
    fr.position.z = -0.03;
    con.add(fr);
    this.mirrorBorder = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.34), new THREE.MeshBasicMaterial({ color: 0x57ff7a, toneMapped: false }));
    this.mirrorBorder.position.set(0, -0.06, 0.034);
    con.add(this.mirrorBorder);
    this.mirrorKey = new THREE.Group();
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.28, TILE_D), new THREE.MeshLambertMaterial({ color: 0x2f3038 }));
    face.position.z = TILE_D / 2 + 0.004;
    this.mirrorKey.add(face);
    this.mirrorLabelMat = new THREE.MeshBasicMaterial({ toneMapped: false });
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.24), this.mirrorLabelMat);
    lab.position.z = TILE_D + 0.006;
    this.mirrorKey.add(lab);
    this.mirrorKey.position.set(0, -0.06, 0.03);
    con.add(this.mirrorKey);
    this.mirrorLamp = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.07), new THREE.MeshBasicMaterial({ color: 0x57ff7a, toneMapped: false }));
    this.mirrorLamp.position.set(0, 0.2, 0.034);
    con.add(this.mirrorLamp);
    this.mirrorLabels = {
      on: labelTexture('MIRROR: ON', 256, 112, { bg: '#17331f', fg: '#9dffb5', size: 34 }),
      off: labelTexture('MIRROR: OFF', 256, 112, { bg: '#2a2a2e', fg: '#b0b0b8', size: 34 }),
      err: labelTexture('MIRROR ERROR', 256, 112, { bg: '#4a1515', fg: '#ffb0b0', size: 28 }),
    };
    this.mirrorDepress = 0; this.mirrorPressTimer = 0;
  }

  _setMirrorVisual() {
    const on = this.mirror.on;
    this.mirrorLabelMat.map = this.mirror.failed ? this.mirrorLabels.err : (on ? this.mirrorLabels.on : this.mirrorLabels.off);
    this.mirrorLabelMat.needsUpdate = true;
    this.mirrorBorder.visible = on;
    this.mirrorLamp.material.color.set(on ? 0x57ff7a : 0x4a2020);
  }

  _finishInteraction() {
    const boxes = this.tiles.map((tile) => {
      const m = tile.grp.matrixWorld;
      const b = new THREE.Box3(
        new THREE.Vector3(-TILE_W / 2, -TILE_H / 2, 0),
        new THREE.Vector3(TILE_W / 2, TILE_H / 2, TILE_D + 0.004),
      ).applyMatrix4(m);
      return { id: tile.id, min: { x: b.min.x, y: b.min.y, z: b.min.z }, max: { x: b.max.x, y: b.max.y, z: b.max.z } };
    });
    this.touch = new TouchButtons(boxes);
    const a = new THREE.Vector3(-0.9, 0.1, 0.07).applyMatrix4(this.hueConsole.matrixWorld);
    const b = new THREE.Vector3(0.9, 0.1, 0.07).applyMatrix4(this.hueConsole.matrixWorld);
    this.slider = new SliderTouch({ a, b, value: 0 });
    const k = new THREE.Box3(
      new THREE.Vector3(-0.3, -0.14, 0), new THREE.Vector3(0.3, 0.14, TILE_D + 0.004),
    ).applyMatrix4(new THREE.Matrix4().multiplyMatrices(this.mirrorConsole.matrixWorld, new THREE.Matrix4().makeTranslation(0, -0.06, 0.03)));
    // Own TouchButtons instance: needs the hand to leave the button before it can fire again.
    this.mirrorTouch = new TouchButtons([{ id: 'mirror', min: { x: k.min.x, y: k.min.y, z: k.min.z }, max: { x: k.max.x, y: k.max.y, z: k.max.z } }]);
  }

  /** Make the room display the stored avatar style (also used after load and on any change). */
  syncStyle(style) {
    for (const tile of this.tiles) {
      tile.selected = tile.id === (style.hat || 'none');
      tile.border.visible = tile.selected;
    }
    if (!this.slider.dragging) this.slider.value = Math.min(1, (style.hue || 0) / 360);
    this._setHueVisual(this.slider.value * 360);
    if (style.mirror !== undefined) { this.mirror.setOn(style.mirror); this._setMirrorVisual(); }
  }

  /** @param {({x,y,z}|null)[]} hands effective hand world positions; @param {{x,y,z}|null} head */
  update(dt, hands, head) {
    const fired = this.touch.update(dt, hands);
    for (const f of fired) {
      this.tiles[f.index].pressTimer = PANEL.pressRelease;
      this.hooks.audio.playButton();
      this.hooks.onHat(f.id === 'none' ? null : f.id);
    }
    this.tiles.forEach((tile, i) => {
      if (tile.pressTimer > 0) tile.pressTimer -= dt;
      const target = (tile.pressTimer > 0 || this.touch.touching[i]) ? PANEL.buttonPressDepth : 0;
      tile.depress += (target - tile.depress) * Math.min(1, dt * 30);
      tile.key.position.z = -tile.depress;
    });

    const r = this.slider.update(hands);
    this.slider.dragging = r.dragging;
    if (r.changed) {
      const deg = Math.round(r.value * 3600) / 10;
      this._setHueVisual(deg);
      this.hooks.onHue(deg);
    }

    // Mirror ON/OFF button: one toggle per contact (the hand must leave before it can fire again).
    for (const f of this.mirrorTouch.update(dt, hands)) {
      this.mirrorPressTimer = PANEL.pressRelease;
      this.hooks.audio.playButton();
      this.hooks.onMirror(!this.mirror.on);
    }
    if (this.mirrorPressTimer > 0) this.mirrorPressTimer -= dt;
    const md = (this.mirrorPressTimer > 0 || this.mirrorTouch.touching[0]) ? PANEL.buttonPressDepth : 0;
    this.mirrorDepress += (md - this.mirrorDepress) * Math.min(1, dt * 30);
    this.mirrorKey.position.z = 0.03 - this.mirrorDepress;
    if (this.mirror.failed && this.mirrorLabelMat.map !== this.mirrorLabels.err) this._setMirrorVisual();
  }
}
