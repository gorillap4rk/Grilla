// Static geometry batcher: collects many small boxes/cylinders/cones/spheres and merges them into
// one mesh per (kind, colour). Keeps draw calls low on Quest. Never used for anything animated.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _o = new THREE.Object3D();

export class StaticBatch {
  constructor() { this.lists = new Map(); }

  /** Add a geometry with a transform. `emissive` = unlit (lights, ornaments). */
  add(geo, color, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], emissive = false } = {}) {
    _o.position.set(pos[0], pos[1], pos[2]);
    _o.rotation.set(rot[0], rot[1], rot[2]);
    _o.scale.set(scale[0], scale[1], scale[2]);
    _o.updateMatrix();
    geo.applyMatrix4(_o.matrix);
    const key = `${emissive ? 'e' : 'l'}:${color}`;
    if (!this.lists.has(key)) this.lists.set(key, []);
    this.lists.get(key).push(geo);
  }

  box(cx, cy, cz, sx, sy, sz, color, o = {}) {
    this.add(new THREE.BoxGeometry(sx, sy, sz), color, { ...o, pos: [cx, cy, cz], rot: [0, o.rotY || 0, o.rotZ || 0] });
  }

  /** Cylinder along an axis ('x' | 'y' | 'z'). */
  cyl(cx, cy, cz, r, len, axis, color, o = {}) {
    const rot = axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0];
    this.add(new THREE.CylinderGeometry(r, r, len, o.seg || 8), color, { ...o, pos: [cx, cy, cz], rot });
  }

  cone(cx, cy, cz, r, h, color, o = {}) {
    this.add(new THREE.ConeGeometry(r, h, o.seg || 8), color, { ...o, pos: [cx, cy, cz] });
  }

  sphere(cx, cy, cz, r, color, o = {}) {
    this.add(new THREE.SphereGeometry(r, 6, 4), color, { ...o, pos: [cx, cy, cz] });
  }

  /** Merge everything collected so far into `group` and reset. */
  build(group) {
    for (const [key, geos] of this.lists) {
      const emissive = key[0] === 'e';
      const color = Number(key.slice(2));
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const mat = emissive
        ? new THREE.MeshBasicMaterial({ color, toneMapped: false })
        : new THREE.MeshLambertMaterial({ color });
      const mesh = new THREE.Mesh(merged, mat);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    this.lists.clear();
  }
}
