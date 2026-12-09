import test from 'node:test';
import assert from 'node:assert/strict';
import { Settings } from '../src/settings.js';
import { TurnController } from '../src/turning.js';
import { TURN_MODES, SETTINGS_STORAGE_KEY } from '../src/config.js';
import { readThumbstick, turnAxis } from '../src/input.js';

class MemStorage {
  constructor(init = {}) { this.d = { ...init }; this.writes = 0; }
  getItem(k) { return k in this.d ? this.d[k] : null; }
  setItem(k, v) { this.d[k] = String(v); this.writes++; }
}

const deg = (r) => (r * 180) / Math.PI;

test('fresh install defaults to Snap Turn at 45 degrees and writes nothing', () => {
  const st = new MemStorage();
  const s = new Settings(st);
  assert.equal(s.get('turnMode'), TURN_MODES.SNAP);
  assert.equal(s.get('snapAngleDeg'), 45);
  assert.equal(s.get('turnHand'), 'right');
  assert.equal(st.writes, 0);
});

test('a saved choice is not overwritten by the default on startup', () => {
  const st = new MemStorage({ [SETTINGS_STORAGE_KEY]: JSON.stringify({ turnMode: 'smooth', snapAngleDeg: 30, smoothSpeedDeg: 120, turnHand: 'left' }) });
  const s = new Settings(st);
  assert.equal(s.get('turnMode'), TURN_MODES.SMOOTH);
  assert.equal(s.get('snapAngleDeg'), 30);
  assert.equal(s.get('turnHand'), 'left');
  assert.equal(st.writes, 0);
});

test('changing the mode persists and survives a reload', () => {
  const st = new MemStorage();
  const s = new Settings(st);
  assert.ok(s.set('turnMode', TURN_MODES.NONE));
  assert.equal(new Settings(st).get('turnMode'), TURN_MODES.NONE);
});

test('corrupt or invalid stored data falls back to safe defaults', () => {
  assert.equal(new Settings(new MemStorage({ [SETTINGS_STORAGE_KEY]: '{oops' })).get('turnMode'), TURN_MODES.SNAP);
  const s = new Settings(new MemStorage({ [SETTINGS_STORAGE_KEY]: JSON.stringify({ turnMode: 'warp', snapAngleDeg: -5 }) }));
  assert.equal(s.get('turnMode'), TURN_MODES.SNAP);
  assert.equal(s.get('snapAngleDeg'), 45);
  assert.equal(s.set('turnMode', 'warp'), false);
});

test('missing storage does not crash', () => {
  const s = new Settings(null);
  assert.equal(s.get('turnMode'), TURN_MODES.SNAP);
  assert.doesNotThrow(() => s.set('turnMode', TURN_MODES.SMOOTH));
});

function snapper() { return new TurnController(new Settings(new MemStorage())); }

test('snap: one 45 degree step per deflection, left is +yaw (left), right is -yaw', () => {
  const t = snapper();
  t.update(0.014, 0); // arm at neutral
  const left = t.update(0.014, -1);
  assert.ok(Math.abs(deg(left) - 45) < 1e-9);
  const t2 = snapper();
  t2.update(0.014, 0);
  assert.ok(Math.abs(deg(t2.update(0.014, 1)) + 45) < 1e-9);
});

test('snap: holding the stick only snaps once; must return to neutral', () => {
  const t = snapper();
  t.update(0.014, 0);
  let total = 0;
  for (let i = 0; i < 500; i++) total += t.update(0.014, 1); // 7 s of held deflection
  assert.ok(Math.abs(deg(total) + 45) < 1e-9, `total ${deg(total)}`);
  // Mid-range (between reset and threshold) does not re-arm.
  for (let i = 0; i < 50; i++) total += t.update(0.014, 0.4);
  assert.ok(Math.abs(deg(total) + 45) < 1e-9);
  // Return to neutral then deflect again -> second snap.
  for (let i = 0; i < 20; i++) t.update(0.014, 0);
  assert.ok(Math.abs(deg(t.update(0.014, 1)) + 45) < 1e-9);
});

test('snap: cooldown debounces a noisy stick bouncing through neutral', () => {
  const t = snapper();
  t.update(0.014, 0);
  let snaps = 0;
  for (let i = 0; i < 6; i++) {
    if (t.update(0.014, 1) !== 0) snaps++;
    if (t.update(0.014, 0) !== 0) snaps++;
  }
  assert.ok(snaps <= 1, `snaps ${snaps}`);
});

test('no turn: stick never rotates', () => {
  const s = new Settings(new MemStorage());
  s.set('turnMode', TURN_MODES.NONE);
  const t = new TurnController(s);
  let total = 0;
  for (let i = 0; i < 200; i++) total += t.update(0.014, i % 2 ? 1 : -1);
  assert.equal(total, 0);
});

test('smooth: rotates continuously at the configured rate, frame-rate independent, with deadzone', () => {
  const s = new Settings(new MemStorage());
  s.set('turnMode', TURN_MODES.SMOOTH);
  const run = (dt) => {
    const t = new TurnController(s);
    let total = 0;
    for (let i = 0; i < Math.round(1 / dt); i++) total += t.update(dt, 1);
    return deg(total);
  };
  assert.ok(Math.abs(run(1 / 72) + 90) < 1e-6);
  assert.ok(Math.abs(run(1 / 120) + 90) < 1e-6);
  const t = new TurnController(s);
  assert.equal(t.update(0.014, 0.1), 0); // inside deadzone: drift ignored
  assert.ok(t.update(0.014, -1) > 0); // left stick -> positive (left) yaw
});

test('changing mode while the stick is held does not fire a snap', () => {
  const s = new Settings(new MemStorage());
  s.set('turnMode', TURN_MODES.NONE);
  const t = new TurnController(s);
  t.update(0.014, 1);
  s.set('turnMode', TURN_MODES.SNAP);
  assert.equal(t.update(0.014, 1), 0);
  t.update(0.014, 0);
  assert.notEqual(t.update(0.014, 1), 0);
});

test('thumbstick reading follows the xr-standard mapping (axes 2,3), ignoring placeholders', () => {
  const src = { handedness: 'right', gamepad: { mapping: 'xr-standard', axes: [0, 0, 0.7, -0.2] } };
  assert.deepEqual(readThumbstick(src), { x: 0.7, y: -0.2, source: 'xr-standard' });
  assert.equal(readThumbstick({ gamepad: { mapping: 'xr-standard', axes: [0, 0] } }), null);
  assert.equal(readThumbstick({ gamepad: null }), null);
  assert.equal(readThumbstick({ gamepad: { mapping: '', axes: [0.5, 0.1] } }).source, 'fallback-axes-0-1');
  assert.equal(readThumbstick({ gamepad: { mapping: '', axes: [0, 0, 0.9, 0] } }).x, 0.9);
  assert.equal(readThumbstick({ gamepad: { mapping: 'xr-standard', axes: [0, 0, NaN, 0] } }), null);
});

test('turnAxis picks the configured hand and tolerates a disconnected controller', () => {
  const sources = [
    { handedness: 'left', gamepad: { mapping: 'xr-standard', axes: [0, 0, -0.9, 0] } },
    { handedness: 'right', gamepad: { mapping: 'xr-standard', axes: [0, 0, 0.5, 0] } },
  ];
  assert.equal(turnAxis(sources, 'right'), 0.5);
  assert.equal(turnAxis(sources, 'left'), -0.9);
  assert.equal(turnAxis([sources[0]], 'right'), 0);
  assert.equal(turnAxis([], 'right'), 0);
});
