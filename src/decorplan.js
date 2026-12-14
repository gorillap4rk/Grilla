// Pure Christmas decoration plans (no Three.js; unit tested). Each item is positioned so it never
// covers a control or sits on a route: KEEP_CLEAR lists the volumes that must stay free.
//
// kinds: tree {x,z,h}  gift {x,y,z,s,color}  wreath {x,y,z,facing,r}
//        lights {a,b,n,sag}  garland {a,b,sag}  sign {x,y,z,facing,text,w,h}
// Decorations are visual only (no collision) unless explicitly noted: none are physical.

export const XMAS = { red: 0xd62828, green: 0x2a9d4a, gold: 0xf2c14e, white: 0xfff3d6, darkGreen: 0x1f6b36 };

const tree = (x, z, h = 2.2) => ({ kind: 'tree', x, z, h });
const gift = (x, y, z, s, color) => ({ kind: 'gift', x, y, z, s, color });
const wreath = (x, y, z, facing, r = 0.3) => ({ kind: 'wreath', x, y, z, facing, r });
const lights = (a, b, n = 24, sag = 0.12) => ({ kind: 'lights', a, b, n, sag });
const garland = (a, b, sag = 0.18) => ({ kind: 'garland', a, b, sag });
const sign = (x, y, z, facing, text, w = 2.4, h = 0.5) => ({ kind: 'sign', x, y, z, facing, text, w, h });

export const DECOR = {
  tutorial: [
    tree(3.0, 2.8, 2.4),
    gift(2.1, 0.15, 3.3, 0.3, XMAS.red), gift(3.4, 0.2, 1.8, 0.4, XMAS.gold), gift(2.3, 0.125, 1.9, 0.25, XMAS.green),
    lights([-3.9, 3.4, 3.6], [-3.9, 3.4, -36.4], 44, 0.15),
    lights([3.9, 3.4, 3.6], [3.9, 3.4, -36.4], 44, 0.15),
    garland([-3.95, 2.3, -9.4], [-3.95, 2.3, -7.1]),
    garland([3.95, 2.3, -9.4], [3.95, 2.3, -7.1]),
    wreath(-3.95, 2.2, -2.0, '+x'), wreath(3.95, 2.2, -2.0, '-x'),
    wreath(-2.6, 6.3, -36.95, '+z', 0.45), wreath(2.6, 6.3, -36.95, '+z', 0.45),
    garland([-3.9, 9.2, -36.9], [3.9, 9.2, -36.9], 0.35),
    sign(0, 8.0, -36.95, '+z', 'HAPPY HOLIDAYS', 3.2, 0.55),
  ],
  hub: [
    tree(3.0, -3.0, 2.2),
    gift(2.2, 0.15, -3.1, 0.3, XMAS.red), gift(3.3, 0.12, -2.55, 0.24, XMAS.gold),
    lights([-3.4, 3.5, -2.2], [3.4, 3.5, -2.2], 30, 0.2),
    garland([-3.4, 3.7, -3.45], [3.4, 3.7, -3.45], 0.25),
    wreath(0, 2.4, -3.45, '+z', 0.3),
    wreath(3.45, 2.25, -2.0, '-x', 0.28),
    wreath(-3.45, 2.8, 2.5, '+x', 0.3),
    sign(0, 3.2, -3.45, '+z', 'MERRY CHRISTMAS', 2.4, 0.4),
  ],
  hat: [
    tree(3.1, 4.8, 2.2),
    gift(2.2, 0.15, 4.5, 0.3, XMAS.red), gift(3.35, 0.12, 5.2, 0.24, XMAS.green),
    lights([-3.95, 3.3, 4.2], [-3.95, 3.3, 9.8], 22, 0.15),
    lights([3.95, 3.3, 4.2], [3.95, 3.3, 9.8], 22, 0.15),
    garland([-3.8, 3.6, 9.95], [3.8, 3.6, 9.95], 0.3),
    wreath(-3.95, 2.85, 7.0, '+x', 0.3),
    sign(0, 3.0, 9.95, '-z', 'MERRY CHRISTMAS', 2.4, 0.4),
  ],
  facility: [
    lights([4.2, 3.0, 0], [11.8, 3.0, 0], 24, 0.1),
    wreath(7.9, 2.0, -0.97, '+z', 0.28),
    lights([12.7, 4.2, -4.8], [20.3, 4.2, -4.8], 26, 0.15),
    lights([12.7, 4.2, 4.8], [20.3, 4.2, 4.8], 26, 0.15),
    gift(13.0, 0.15, 2.6, 0.3, XMAS.red), gift(13.9, 0.1, 2.3, 0.2, XMAS.gold),
    wreath(20.45, 2.6, 0, '-x', 0.4),
    gift(19.4, 0.15, 0.2, 0.3, XMAS.green),
    tree(9.2, -13.3, 3.0),
    gift(10.2, 0.15, -13.2, 0.3, XMAS.red), gift(9.0, 0.2, -14.4, 0.4, XMAS.gold),
    lights([8.2, 8.0, -26.2], [25.8, 8.0, -26.2], 40, 0.4),
    wreath(25.95, 3.0, -20, '-x', 0.5),
    garland([8.2, 4.0, -12.7], [15.2, 4.0, -12.7], 0.3),
    lights([12.7, 3.6, 17.2], [20.3, 3.6, 17.2], 26, 0.15),
    gift(12.9, 0.15, 10.2, 0.3, XMAS.green), gift(20.1, 0.15, 10.3, 0.3, XMAS.red),
    wreath(16.5, 3.3, 17.45, '-z', 0.4),
  ],
};

const box = (id, min, max) => ({ id, min, max });
export const KEEP_CLEAR = {
  tutorial: [
    box('spawn', [-1.0, 0, 0.8], [1.0, 3.0, 3.2]),
    box('ledge', [-4, 0, -9.6], [4, 1.2, -6.9]),
    box('shaft', [-1.0, 0, -17.2], [1.0, 3.5, -13.8]),
    box('stairs', [-3, 3, -29.2], [3, 6.0, -22.9]),
    box('exit hole + rim', [-1.5, 0, -34.8], [1.5, 7.0, -32.2]),
  ],
  main: [
    box('spawn', [-0.9, 0, -3.1], [0.9, 2.5, -1.3]),
    box('panel + mic switch', [-1.2, 0, -3.5], [2.0, 1.4, -2.8]),
    box('terminal screen + keyboard', [-3.4, 0, -3.5], [-0.95, 1.7, -1.6]),
    box('hub window', [-4.0, 0.3, -0.7], [-3.0, 2.7, 1.9]),
    box('hub east door lane', [3.0, 0, -1.2], [4.0, 2.7, 1.2]),
    box('hub south door lane', [-1.2, 0, 3.0], [1.2, 2.7, 5.0]),
    box('mirror + button', [-4.0, 0, 5.1], [-3.0, 2.3, 8.0]),
    box('hat console', [3.0, 0.1, 5.5], [4.0, 1.8, 8.5]),
    box('hue console', [-1.4, 0.1, 9.4], [1.4, 1.4, 10.0]),
    box('corridor1 lane', [4.0, 0, -0.85], [12.0, 2.7, 0.85]),
    box('storage entrance lane', [12.0, 0, -1.2], [15.5, 2.7, 1.2]),
    box('storage north-south lane', [15.5, 0, -5.5], [17.5, 2.7, 5.5]),
    box('corridor 2 + 3 lanes', [15.5, 0, -12.5], [17.5, 2.7, -5.0]),
    box('corridor 3 lane', [15.5, 0, 5.0], [17.5, 2.7, 9.5]),
    box('machinery entrance', [15.5, 0, -16.0], [17.5, 2.7, -12.5]),
    box('chimney climb', [22.9, 0, -17.2], [25.4, 5.2, -13.8]),
    box('pump entrance', [15.5, 0, 9.0], [17.5, 2.7, 13.0]),
  ],
};

/** Axis-aligned footprint samples of an item, for keep-clear checks. */
export function footprint(item) {
  const pts = [];
  const pad = (x, y, z, r) => pts.push({ min: [x - r, y - r, z - r], max: [x + r, y + r, z + r] });
  if (item.kind === 'tree') pad(item.x, item.h / 2, item.z, 0.4);
  else if (item.kind === 'gift') pad(item.x, item.y, item.z, item.s / 2);
  else if (item.kind === 'wreath') {
    const ax = item.facing[1]; // 'x' or 'z': the wall normal axis (the disc is thin along it)
    const h = (a) => (ax === a ? 0.06 : item.r);
    pts.push({ min: [item.x - h('x'), item.y - item.r, item.z - h('z')], max: [item.x + h('x'), item.y + item.r, item.z + h('z')] });
  }
  else if (item.kind === 'sign') {
    const alongX = item.facing === '+z' || item.facing === '-z';
    const hx = alongX ? item.w / 2 : 0.05; const hz = alongX ? 0.05 : item.w / 2;
    pts.push({ min: [item.x - hx, item.y - item.h / 2, item.z - hz], max: [item.x + hx, item.y + item.h / 2, item.z + hz] });
  }
  else if (item.kind === 'lights' || item.kind === 'garland') {
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pad(item.a[0] + (item.b[0] - item.a[0]) * t, item.a[1] + (item.b[1] - item.a[1]) * t - (item.sag || 0.15) * 4 * t * (1 - t), item.a[2] + (item.b[2] - item.a[2]) * t, 0.05);
    }
  }
  return pts;
}

export const mapOf = (key) => (key === 'tutorial' ? 'tutorial' : 'main');
