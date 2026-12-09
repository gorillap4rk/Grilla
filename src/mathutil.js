// Tiny dependency-free vector helpers. Vectors are plain {x, y, z} objects so the
// physics core can be unit-tested in Node without Three.js.

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const clone = (a) => ({ x: a.x, y: a.y, z: a.z });
export const set = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };
export const copy = (o, a) => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a) => Math.hypot(a.x, a.y, a.z);
export const lerp = (a, b, t) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const normalize = (a) => {
  const l = len(a);
  return l > 1e-9 ? scale(a, 1 / l) : v3(0, 0, 0);
};

// Rotate a vector about +Y by `yaw` radians. Positive yaw turns counter-clockwise
// seen from above, i.e. turns LEFT (the same convention as THREE.Object3D.rotation.y).
export function rotateYaw(a, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: a.x * c + a.z * s, y: a.y, z: -a.x * s + a.z * c };
}

export const wrapAngle = (a) => {
  const twoPi = Math.PI * 2;
  a = (a + Math.PI) % twoPi;
  if (a < 0) a += twoPi;
  return a - Math.PI;
};

export const deg2rad = (d) => (d * Math.PI) / 180;
export const rad2deg = (r) => (r * 180) / Math.PI;
