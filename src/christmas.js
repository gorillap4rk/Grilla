// Procedural Christmas decorations (visual only, no collision, no audio): trees, gifts, wreaths,
// string lights, garlands, signs and light snow. Positions come from decorplan.js (unit tested to
// stay clear of controls). Everything static is merged by colour; only the snow animates.

import * as THREE from 'three';
import { StaticBatch } from './batch.js';
import { XMAS } from './decorplan.js';
import { labelTexture } from './panel.js';

const ORN = [0xd62828, 0xf2c14e, 0x3a86ff, 0xffffff, 0xff5fa2];
const BULBS = [0xff3b3b, 0xffd23f, 0x4dd0ff, 0x6bff6b, 0xff7ad9];
const ROT = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };

const cat = (a, b, t, sag) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
  a[2] + (b[2] - a[2]) * t,
];

function tree(b, { x, z, h }) {
  b.cyl(x, 0.15, z, 0.09, 0.3, 'y', 0x5a3a1e);
  const layers = 3;
  for (let i = 0; i < layers; i++) {
    const r = (0.55 - i * 0.14) * (h / 2.2) * 0.95;
    const lh = h * 0.38;
    const y = 0.3 + h * 0.2 + i * h * 0.24 + lh / 2;
    b.cone(x, y, z, r, lh, i % 2 ? XMAS.green : XMAS.darkGreen, { seg: 10 });
    // ornaments hang around each layer (deterministic positions)
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + i * 0.9;
      const rr = r * (0.62 - 0.1 * (k % 2));
      b.sphere(x + Math.cos(ang) * rr, y - lh * 0.28 - (k % 2) * 0.1, z + Math.sin(ang) * rr, 0.045, ORN[(i + k) % ORN.length], { emissive: false });
    }
  }
  b.sphere(x, 0.3 + h * 0.2 + 2 * h * 0.24 + h * 0.38 + 0.04, z, 0.08, XMAS.gold, { emissive: true });
  // a spiral of tiny lights
  for (let k = 0; k < 14; k++) {
    const t = k / 14; const ang = t * Math.PI * 6;
    const rr = (0.5 * (1 - t) + 0.06) * (h / 2.2);
    b.sphere(x + Math.cos(ang) * rr, 0.45 + t * (h * 0.78), z + Math.sin(ang) * rr, 0.03, BULBS[k % BULBS.length], { emissive: true });
  }
}

function gift(b, { x, y, z, s, color }) {
  b.box(x, y, z, s, s, s, color);
  b.box(x, y, z, s + 0.01, s + 0.01, s * 0.16, XMAS.gold);
  b.box(x, y, z, s * 0.16, s + 0.01, s + 0.01, XMAS.gold);
  b.box(x, y + s / 2 + 0.03, z, s * 0.3, 0.06, s * 0.12, XMAS.gold);
}

function wreath(b, { x, y, z, facing, r }) {
  const ry = ROT[facing];
  const geo = new THREE.TorusGeometry(r, r * 0.22, 6, 14);
  b.add(geo, XMAS.darkGreen, { pos: [x, y, z], rot: [0, ry, 0] });
  // red bow + berries, offset along the wall normal
  const nx = Math.sin(ry); const nz = Math.cos(ry);
  const off = r * 0.2;
  b.box(x + nx * off, y - r, z + nz * off, 0.12, 0.1, 0.05, XMAS.red, { rotY: ry });
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05;
    const lx = Math.cos(a) * r; const ly = Math.sin(a) * r;
    // local x axis in world after rotY: (cos ry, 0, -sin ry)
    b.sphere(x + Math.cos(ry) * lx + nx * off, y + ly, z - Math.sin(ry) * lx + nz * off, 0.03, XMAS.red);
  }
}

function lights(b, { a, b: e, n, sag }) {
  for (let i = 0; i <= n; i++) {
    const p = cat(a, e, i / n, sag);
    b.sphere(p[0], p[1] - 0.03, p[2], 0.035, BULBS[i % BULBS.length], { emissive: true });
  }
  const seg = 14;
  for (let i = 0; i < seg; i++) { // thin dark wire as short boxes
    const p0 = cat(a, e, i / seg, sag); const p1 = cat(a, e, (i + 1) / seg, sag);
    const mx = (p0[0] + p1[0]) / 2; const my = (p0[1] + p1[1]) / 2; const mz = (p0[2] + p1[2]) / 2;
    const dx = p1[0] - p0[0]; const dy = p1[1] - p0[1]; const dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz);
    const g = new THREE.BoxGeometry(0.012, 0.012, len);
    const o = new THREE.Object3D();
    o.position.set(mx, my, mz); o.lookAt(mx + dx, my + dy, mz + dz); o.updateMatrix();
    g.applyMatrix4(o.matrix);
    b.add(g, 0x1a1a1a);
  }
}

function garland(b, { a, b: e, sag }) {
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const p = cat(a, e, i / n, sag);
    b.sphere(p[0], p[1], p[2], 0.07, i % 2 ? XMAS.green : XMAS.darkGreen);
    if (i % 3 === 0) b.sphere(p[0], p[1] - 0.05, p[2], 0.03, XMAS.red);
  }
}

function sign(group, { x, y, z, facing, text, w, h }) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: labelTexture(text, 512, Math.max(32, Math.round(512 * h / w)), { bg: '#7a1020', fg: '#ffe9a8', size: 52 }), toneMapped: false }),
  );
  m.position.set(x, y, z);
  m.rotation.y = ROT[facing];
  group.add(m);
}

/** Build all decorations for one plan into `group`. */
export function buildChristmas(items, group) {
  const b = new StaticBatch();
  for (const it of items) {
    if (it.kind === 'tree') tree(b, it);
    else if (it.kind === 'gift') gift(b, it);
    else if (it.kind === 'wreath') wreath(b, it);
    else if (it.kind === 'lights') lights(b, it);
    else if (it.kind === 'garland') garland(b, it);
    else if (it.kind === 'sign') sign(group, it);
  }
  const g = new THREE.Group();
  g.name = 'ChristmasDecor';
  b.build(g);
  group.add(g);
  return g;
}

/** Light snow: one Points object that falls and wraps inside a box. Visual only. */
export class Snow {
  constructor({ min, max, count = 220, speed = 0.35 }) {
    this.min = min; this.max = max; this.speed = speed;
    const pos = new Float32Array(count * 3);
    this.phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = min[0] + Math.random() * (max[0] - min[0]);
      pos[i * 3 + 1] = min[1] + Math.random() * (max[1] - min[1]);
      pos[i * 3 + 2] = min[2] + Math.random() * (max[2] - min[2]);
      this.phase[i] = Math.random() * 6.28;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, sizeAttenuation: true, transparent: true, opacity: 0.9 }));
    this.points.frustumCulled = false;
    this.t = 0;
  }

  update(dt) {
    this.t += dt;
    const a = this.points.geometry.attributes.position;
    const p = a.array;
    const { min, max } = this;
    for (let i = 0; i < p.length / 3; i++) {
      p[i * 3 + 1] -= this.speed * dt * (0.7 + 0.6 * ((i * 37) % 10) / 10);
      p[i * 3] += Math.sin(this.t + this.phase[i]) * 0.04 * dt;
      if (p[i * 3 + 1] < min[1]) p[i * 3 + 1] = max[1];
    }
    a.needsUpdate = true;
  }
}
