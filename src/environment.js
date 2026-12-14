// The MAIN MAP: the spawn hub (centre), the Hat Room to its south, and the expanded facility to the
// east (maintenance corridor, storage room, machinery chamber, pump room, connecting passages).
// All solid geometry comes from facilitylayout.js (pure data, unit tested): the same records build
// the CollisionWorld and the merged visual meshes, so what you see is what you touch.
// Visual-only details (pipes, lamps, stripes, Christmas decor) never get collision.

import * as THREE from 'three';
import { HUB, HAT_ROOM } from './config.js';
import { mainMapBoxes, ROOMS } from './facilitylayout.js';
import { buildWorld, buildBoxVisuals } from './mapvisuals.js';
import { StaticBatch } from './batch.js';
import { DECOR } from './decorplan.js';
import { buildChristmas, Snow } from './christmas.js';

export const METAL_PLATE = 'Texture2D/TypeMat/metal_plate_512.png';

export class Hub {
  /** @param {import('./assets.js').Assets} assets */
  constructor(assets) {
    this.assets = assets;
    this.boxes = mainMapBoxes();
    this.world = buildWorld(this.boxes);
    this.group = new THREE.Group();
    this.group.name = 'MainMap';
    this.flicker = [];
    this._time = 0;
    this.snow = null;

    const hw = HUB.width / 2;
    const hd = HUB.depth / 2;
    this.bounds = { hw, hd, h: HUB.height };
    this.panelPosition = new THREE.Vector3(0, 0.78, -hd + 0.4);
    this.spawn = { x: 0, y: 1.5, z: -hd + 1.3, yaw: 0 }; // faces -Z (towards the panel)

    this._build();
  }

  /** Visual-only box (used by the Hat Room for its lamp). */
  deco(cx, cy, cz, sx, sy, sz, material, matOpts = {}) {
    const mat = matOpts.material || new THREE.MeshLambertMaterial({ color: matOpts.color ?? 0x888888 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(cx, cy, cz);
    if (matOpts.rotY) mesh.rotation.y = matOpts.rotY;
    if (matOpts.rotZ) mesh.rotation.z = matOpts.rotZ;
    this.group.add(mesh);
    return mesh;
  }

  _plate(x0, x1, z0, z1, tint) {
    const tex = this.assets.tex(METAL_PLATE).clone();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set((x1 - x0) / 1.4, (z1 - z0) / 1.4);
    tex.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshLambertMaterial({ map: tex, color: tint }));
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, 0.0, (z0 + z1) / 2);
    this.group.add(m);
  }

  _build() {
    const { hw, hd, h } = this.bounds;
    const T = HUB.wallThickness;

    // ---- structural visuals (merged per colour) ------------------------------------------------
    buildBoxVisuals(this.boxes, this.group);
    this._plate(-hw - T, hw + T, -hd - T, hd + T, 0xb0b4b8); // hub floor
    const hat = ROOMS.hat;
    this._plate(-HAT_ROOM.width / 2 - T, HAT_ROOM.width / 2 + T, hat.z0, hat.z1 + T, 0xb8a8c8); // Hat Room floor

    // ---- observation window (visual): thin translucent pane in the thick glass collider ---------
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.2, 2.2), new THREE.MeshLambertMaterial({ color: 0x6aa9c9, transparent: true, opacity: 0.35, depthWrite: false }));
    glass.position.set(-hw - T / 2, 1.5, 0.6);
    this.group.add(glass);
    const fb = new StaticBatch();
    const fx = -hw - 0.05;
    fb.box(fx, 2.6, 0.6, 0.1, 0.1, 2.3, 0x2c2f31); fb.box(fx, 0.4, 0.6, 0.1, 0.1, 2.3, 0x2c2f31);
    fb.box(fx, 1.5, -0.5, 0.1, 2.2, 0.1, 0x2c2f31); fb.box(fx, 1.5, 1.7, 0.1, 2.2, 0.1, 0x2c2f31);
    fb.box(fx, 1.5, 0.6, 0.08, 2.2, 0.06, 0x2c2f31); // mullion
    fb.build(this.group);
    // outside: night backdrop and light snow
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(40, 16), new THREE.MeshBasicMaterial({ color: 0x0b1424 }));
    sky.position.set(-hw - T - 9, 4, 0.6);
    sky.rotation.y = Math.PI / 2;
    this.group.add(sky);
    this.snow = new Snow({ min: [-hw - T - 7, 0, -2.5], max: [-hw - T - 0.15, 6, 3.7], count: 220 });
    this.group.add(this.snow.points);

    // ---- hub details (visual only) --------------------------------------------------------------
    const d = new StaticBatch();
    for (const z of [-2.2, 0, 2.2]) d.cyl(0, h - 0.25, z, 0.07, HUB.width, 'x', 0x5c4a38);
    for (let i = 0; i < 5; i++) d.box(1.2 + i * 0.12, h - 0.45 - (i % 2) * 0.2, 1.0, 0.03, 0.9 + (i % 2) * 0.4, 0.03, 0x151515, { rotZ: (i - 2) * 0.08 });
    d.box(0.9, 0.03, 1.8, 0.9, 0.05, 0.6, 0x8c8a80, { rotY: 0.5 });
    d.box(-0.6, 0.02, 0.4, 0.25, 0.04, 0.35, 0x9a9482, { rotY: 1.1 });
    d.box(-1.1, 0.02, -0.9, 0.3, 0.04, 0.2, 0x7e7a6c, { rotY: 2.2 });
    d.box(-0.9, 0.35, hd - 0.02, 2.2, 0.18, 0.02, 0xc9a227);
    d.box(2.0, 2.2, hd - 0.02, 1.4, 1.0, 0.02, 0x3c3f38);
    d.box(hw - 0.02, 1.2, -1.0, 0.02, 1.4, 1.2, 0x44473f);
    d.box(-hw + 0.1, 3.0, -hd + 0.6, 0.12, 0.12, 0.12, 0x2cff72, { emissive: true }); // emergency lamp
    this._facilityDetails(d);
    d.build(this.group);

    // flickering hub fixtures + lights
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false });
    const fixA = this.deco(0, h - 0.04, 0.5, 1.2, 0.06, 0.25, 'metal', { material: lampMat });
    const lampMat2 = new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false });
    const fixB = this.deco(0, h - 0.04, -2.1, 0.9, 0.06, 0.25, 'metal', { material: lampMat2 });

    this.group.add(new THREE.HemisphereLight(0xaab4c0, 0x40382c, 0.7));
    const keyLight = new THREE.PointLight(0xfff1d0, 14, 11, 1.6);
    keyLight.position.set(0, h - 0.5, 0.5);
    this.group.add(keyLight);
    const panelLight = new THREE.PointLight(0x69ffb0, 4, 5, 1.8);
    panelLight.position.set(0, 1.6, -hd + 1.0);
    this.group.add(panelLight);
    // Facility: one warm light each in the two big rooms; the rest use emissive strips + ambient.
    const stLight = new THREE.PointLight(0xffd9a0, 16, 14, 1.6);
    stLight.position.set(16.5, ROOMS.storage.h - 0.7, 0);
    this.group.add(stLight);
    const mLight = new THREE.PointLight(0xffc890, 22, 24, 1.4);
    mLight.position.set(16.5, 6.0, -19.5);
    this.group.add(mLight);

    this.flicker.push({ light: keyLight, base: 14, mat: lampMat, mesh: fixA, phase: 0 });
    this.flicker.push({ light: null, base: 1, mat: lampMat2, mesh: fixB, phase: 1.7 });

    // ---- Christmas ------------------------------------------------------------------------------
    for (const key of ['hub', 'hat', 'facility']) buildChristmas(DECOR[key], this.group);
  }

  /** Lamp strips, ducts and markings in the new rooms: merged, visual only. */
  _facilityDetails(d) {
    const R = ROOMS;
    const strip = (x, y, z, sx, sz) => d.box(x, y, z, sx, 0.05, sz, 0xfff1c4, { emissive: true });
    strip(8.0, R.corridor1.h - 0.05, 0, 5.0, 0.2);
    strip(16.5, R.storage.h - 0.05, -2.5, 6.0, 0.25); strip(16.5, R.storage.h - 0.05, 2.5, 6.0, 0.25);
    strip(16.5, R.corridor2.h - 0.05, -8.75, 0.2, 3.0);
    strip(16.5, R.corridor3.h - 0.05, 7.25, 0.2, 2.0);
    strip(16.5, R.pump.h - 0.05, 13.5, 5.0, 0.25);
    for (const x of [11, 16.5, 22]) strip(x, R.machinery.h - 0.05, -19.5, 0.3, 8.0);
    // ceiling ducts
    d.cyl(8.0, R.corridor1.h - 0.3, -0.6, 0.12, 7.8, 'x', 0x5c4a38);
    d.cyl(16.5, R.storage.h - 0.35, -3.8, 0.14, 7.8, 'x', 0x5c4a38);
    d.cyl(16.5, R.machinery.h - 0.5, -15.0, 0.25, 17.0, 'x', 0x4a4338);
    d.cyl(16.5, R.pump.h - 0.35, 11.0, 0.14, 7.8, 'x', 0x5c4a38);
    // tank caps and hazard stripes
    d.cyl(14.0, 2.45, 12.5, 0.9, 0.1, 'y', 0x3a3d40); d.cyl(19.0, 2.45, 12.5, 0.9, 0.1, 'y', 0x3a3d40);
    d.box(16.5, 0.05, -12.45, 2.0, 0.02, 0.3, 0xc9a227);
    d.box(16.5, 0.05, 9.55, 2.0, 0.02, 0.3, 0xc9a227);
    d.box(12.45, 0.05, 0, 0.3, 0.02, 2.0, 0xc9a227);
    d.box(16.5, 3.25, -19.99, 3.6, 0.1, 0.02, 0xc9a227); // machine top stripe
    // machinery: dials on the machine face
    for (let i = 0; i < 4; i++) d.cyl(15.0 + i * 0.9, 1.6, -19.97, 0.16, 0.04, 'z', i % 2 ? 0x2cff72 : 0xff4a3a, { emissive: true });
  }

  update(dt) {
    this._time += dt;
    if (this.snow) this.snow.update(dt);
    for (const f of this.flicker) {
      const n = Math.sin(this._time * 23 + f.phase) * Math.sin(this._time * 7.3 + f.phase * 2);
      const dip = n > 0.82 ? 0.25 : 1;
      if (f.light) f.light.intensity = f.base * dip;
      f.mat.color.setScalar(dip < 1 ? 0.5 : 1).multiply(new THREE.Color(0xfff1c4));
    }
  }
}
