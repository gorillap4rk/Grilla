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

// ---- quaternions ({x,y,z,w}, unit length) ---------------------------------

export const quatIdentity = () => ({ x: 0, y: 0, z: 0, w: 1 });

export function quatMul(a, b) {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

export function quatFromAxisAngle(axis, angle) {
  const n = normalize(axis);
  const s = Math.sin(angle / 2);
  return { x: n.x * s, y: n.y * s, z: n.z * s, w: Math.cos(angle / 2) };
}

/** Rotate vector v by quaternion q. */
export function quatRotate(q, v) {
  const u = { x: q.x, y: q.y, z: q.z };
  const uv = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
  const uuv = { x: u.y * uv.z - u.z * uv.y, y: u.z * uv.x - u.x * uv.z, z: u.x * uv.y - u.y * uv.x };
  return {
    x: v.x + 2 * (q.w * uv.x + uuv.x),
    y: v.y + 2 * (q.w * uv.y + uuv.y),
    z: v.z + 2 * (q.w * uv.z + uuv.z),
  };
}

/** Rotation whose columns are the images of the X, Y and Z axes. */
export function quatFromBasis(bx, by, bz) {
  const m00 = bx.x, m01 = by.x, m02 = bz.x;
  const m10 = bx.y, m11 = by.y, m12 = bz.y;
  const m20 = bx.z, m21 = by.z, m22 = bz.z;
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    q = { w: 0.25 * s, x: (m21 - m12) / s, y: (m02 - m20) / s, z: (m10 - m01) / s };
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    q = { w: (m21 - m12) / s, x: 0.25 * s, y: (m01 + m10) / s, z: (m02 + m20) / s };
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    q = { w: (m02 - m20) / s, x: (m01 + m10) / s, y: 0.25 * s, z: (m12 + m21) / s };
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    q = { w: (m10 - m01) / s, x: (m02 + m20) / s, y: (m12 + m21) / s, z: 0.25 * s };
  }
  const l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
}

/** Euler angles in degrees applied X then Y then Z (intrinsic), as a quaternion. */
export function quatFromEulerDeg(d) {
  const qx = quatFromAxisAngle({ x: 1, y: 0, z: 0 }, deg2rad(d.x || 0));
  const qy = quatFromAxisAngle({ x: 0, y: 1, z: 0 }, deg2rad(d.y || 0));
  const qz = quatFromAxisAngle({ x: 0, y: 0, z: 1 }, deg2rad(d.z || 0));
  return quatMul(quatMul(qx, qy), qz);
}
