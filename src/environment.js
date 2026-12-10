// The small abandoned-facility spawn hub: one enclosed room built from simple boxes.
// Every solid is registered in the CollisionWorld with a material id that the audio
// system uses to pick the contact sound. Nothing outside this room exists in v0.1.

import * as THREE from 'three';
import { CollisionWorld } from './collision.js';
import { HUB, HAT_ROOM } from './config.js';

export const METAL_PLATE = 'Texture2D/TypeMat/metal_plate_512.png';

const COLORS = {
  concrete: 0x6c6f6b,
  concreteDark: 0x50534f,
  metal: 0x777c80,
  rock: 0x5b5448,
};

export class Hub {
  /** @param {import('./assets.js').Assets} assets */
  constructor(assets) {
    this.assets = assets;
    this.world = new CollisionWorld();
    this.group = new THREE.Group();
    this.group.name = 'SpawnHub';
    this.flicker = [];
    this._time = 0;

    // Interior extents (inner faces of the walls).
    const hw = HUB.width / 2;
    const hd = HUB.depth / 2;
    this.bounds = { hw, hd, h: HUB.height };

    // Panel location (north wall, stood off the wall on brackets), and spawn point.
    this.panelPosition = new THREE.Vector3(0, 0.78, -hd + 0.4);
    this.spawn = { x: 0, y: 1.5, z: -hd + 1.3, yaw: 0 }; // faces -Z (towards the panel)

    this._build();
  }

  /** Solid box: visual mesh + collision box with a material id. */
  solid(id, cx, cy, cz, sx, sy, sz, material, matOpts = {}) {
    this.world.addBox(id, { x: cx, y: cy, z: cz }, { x: sx, y: sy, z: sz }, material);
    return this.deco(cx, cy, cz, sx, sy, sz, material, matOpts);
  }

  /** Visual-only box (no collision). */
  deco(cx, cy, cz, sx, sy, sz, material, matOpts = {}) {
    const mat = matOpts.material
      || new THREE.MeshLambertMaterial({ color: matOpts.color ?? COLORS[material] ?? 0x888888 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(cx, cy, cz);
    if (matOpts.rotY) mesh.rotation.y = matOpts.rotY;
    if (matOpts.rotZ) mesh.rotation.z = matOpts.rotZ;
    this.group.add(mesh);
    return mesh;
  }

  _build() {
    const { hw, hd, h } = this.bounds;
    const t = HUB.wallThickness;

    // Floor: diamond metal plate (uses the supplied metal_plate texture, resized to 512 px).
    const plate = this.assets.tex(METAL_PLATE).clone();
    plate.wrapS = plate.wrapT = THREE.RepeatWrapping;
    plate.repeat.set(HUB.width / 1.4, HUB.depth / 1.4);
    plate.needsUpdate = true;
    this.solid('floor', 0, -t / 2, 0, HUB.width + 2 * t, t, HUB.depth + 2 * t, 'metal', {
      material: new THREE.MeshLambertMaterial({ map: plate, color: 0xb0b4b8 }),
    });

    // Ceiling and walls (concrete). Solid, so heads and hands cannot leave the room.
    const cm = { color: COLORS.concrete };
    this.solid('ceiling', 0, h + t / 2, 0, HUB.width + 2 * t, t, HUB.depth + 2 * t, 'concrete', { color: COLORS.concreteDark });
    this.solid('wallN', 0, h / 2, -hd - t / 2, HUB.width + 2 * t, h, t, 'concrete', cm);
    // South wall has a doorway (to the Hat Room): two wall pieces and a lintel.
    const dw = HAT_ROOM.doorWidth; const dh = HAT_ROOM.doorHeight;
    const sideW = (HUB.width + 2 * t - dw) / 2;
    this.solid('wallS_L', -(dw / 2 + sideW / 2), h / 2, hd + t / 2, sideW, h, t, 'concrete', cm);
    this.solid('wallS_R', dw / 2 + sideW / 2, h / 2, hd + t / 2, sideW, h, t, 'concrete', cm);
    this.solid('wallS_lintel', 0, dh + (h - dh) / 2, hd + t / 2, dw, h - dh, t, 'concrete', cm);
    this.solid('wallW', -hw - t / 2, h / 2, 0, t, h, HUB.depth, 'concrete', cm);
    this.solid('wallE', hw + t / 2, h / 2, 0, t, h, HUB.depth, 'concrete', cm);

    // Observation window on the west wall: glass surface, for a distinct sound/grip.
    this.solid('windowW', -hw + 0.04, 1.5, 0.6, 0.08, 1.1, 2.2, 'glass', {
      material: new THREE.MeshLambertMaterial({ color: 0x6aa9c9, transparent: true, opacity: 0.45 }),
    });
    this.deco(-hw + 0.1, 1.5, 0.6, 0.06, 1.2, 2.3, 'metal', { color: 0x2c2f31 }); // frame

    // Supply crates (metal) and a rubble pile (rock), good for climbing and testing materials.
    this.solid('crateA', 2.4, 0.4, -1.2, 0.8, 0.8, 0.8, 'metal', { color: 0x8a6a2e });
    this.solid('crateB', 2.4, 1.0, -1.2, 0.6, 0.4, 0.6, 'metal', { color: 0x9a7a3a });
    this.solid('crateC', 1.55, 0.3, -1.3, 0.6, 0.6, 0.6, 'metal', { color: 0x7a5d28 });
    this.solid('rubble1', -2.3, 0.25, 2.2, 1.1, 0.5, 0.9, 'rock', {});
    this.solid('rubble2', -2.45, 0.6, 2.35, 0.6, 0.4, 0.5, 'rock', {});
    this.solid('rubble3', -1.5, 0.15, 2.7, 0.5, 0.3, 0.4, 'rock', {});
    this.solid('pillar', -2.6, h / 2, -2.4, 0.5, h, 0.5, 'concrete', { color: COLORS.concreteDark });
    this.solid('ledge', 2.9, 1.3, 1.6, 1.2, 0.2, 2.0, 'concrete', { color: COLORS.concreteDark });

    // Abandoned-feeling details (visual only so they never snag a hand).
    const pipe = new THREE.MeshLambertMaterial({ color: 0x5c4a38 });
    for (const z of [-2.2, 0, 2.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, HUB.width, 8), pipe);
      p.rotation.z = Math.PI / 2;
      p.position.set(0, h - 0.25, z);
      this.group.add(p);
    }
    // Hanging cables from a broken ceiling panel.
    for (let i = 0; i < 5; i++) {
      this.deco(1.2 + i * 0.12, h - 0.45 - (i % 2) * 0.2, 1.0, 0.03, 0.9 + (i % 2) * 0.4, 0.03, 'metal', { color: 0x151515, rotZ: (i - 2) * 0.08 });
    }
    // Fallen ceiling tile and scattered debris on the floor.
    this.deco(0.9, 0.03, 1.8, 0.9, 0.05, 0.6, 'concrete', { color: 0x8c8a80, rotY: 0.5 });
    this.deco(-0.6, 0.02, 0.4, 0.25, 0.04, 0.35, 'concrete', { color: 0x9a9482, rotY: 1.1 });
    this.deco(-1.1, 0.02, -0.9, 0.3, 0.04, 0.2, 'concrete', { color: 0x7e7a6c, rotY: 2.2 });
    // Warning stripe + stain panels on the walls.
    this.deco(-0.9, 0.35, hd - 0.02, 2.2, 0.18, 0.02, 'concrete', { color: 0xc9a227 });
    this.deco(2.0, 2.2, hd - 0.02, 1.4, 1.0, 0.02, 'concrete', { color: 0x3c3f38 });
    this.deco(hw - 0.02, 1.2, -1.0, 0.02, 1.4, 1.2, 'concrete', { color: 0x44473f });

    // Lights: two ceiling fixtures (one flickering) and a dim green emergency lamp by the panel.
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false });
    const fixA = this.deco(0, h - 0.04, 0.5, 1.2, 0.06, 0.25, 'metal', { material: lampMat });
    const lampMat2 = new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false });
    const fixB = this.deco(0, h - 0.04, -2.1, 0.9, 0.06, 0.25, 'metal', { material: lampMat2 });
    const emerg = new THREE.MeshBasicMaterial({ color: 0x2cff72, toneMapped: false });
    this.deco(-hw + 0.1, 3.0, -hd + 0.6, 0.12, 0.12, 0.12, 'metal', { material: emerg });

    this.group.add(new THREE.HemisphereLight(0xaab4c0, 0x40382c, 0.55));
    const keyLight = new THREE.PointLight(0xfff1d0, 14, 11, 1.6);
    keyLight.position.set(0, h - 0.5, 0.5);
    this.group.add(keyLight);
    const panelLight = new THREE.PointLight(0x69ffb0, 4, 5, 1.8);
    panelLight.position.set(0, 1.6, -hd + 1.0);
    this.group.add(panelLight);

    this.flicker.push({ light: keyLight, base: 14, mat: lampMat, mesh: fixA, phase: 0 });
    this.flicker.push({ light: null, base: 1, mat: lampMat2, mesh: fixB, phase: 1.7 });
  }

  update(dt) {
    this._time += dt;
    for (const f of this.flicker) {
      // Occasional dips: mostly steady, sometimes a quick stutter.
      const n = Math.sin(this._time * 23 + f.phase) * Math.sin(this._time * 7.3 + f.phase * 2);
      const dip = n > 0.82 ? 0.25 : 1;
      if (f.light) f.light.intensity = f.base * dip;
      f.mat.color.setScalar(dip < 1 ? 0.5 : 1).multiply(new THREE.Color(0xfff1c4));
    }
  }
}
