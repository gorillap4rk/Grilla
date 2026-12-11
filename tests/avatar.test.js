import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AvatarStyle } from '../src/avatarstyle.js';
import { AVATAR_STORAGE_KEY, SETTINGS_STORAGE_KEY } from '../src/config.js';
import { Settings } from '../src/settings.js';
import { HATS, HAT_IDS, hatTexturePaths } from '../src/hats.js';
import { hueShiftRed } from '../src/hue.js';

class Mem {
  constructor(init = {}) { this.d = { ...init }; this.writes = []; }
  getItem(k) { return k in this.d ? this.d[k] : null; }
  setItem(k, v) { this.d[k] = String(v); this.writes.push(k); }
}

test('fresh browser: no hat, original red (hue 0), nothing written yet', () => {
  const st = new Mem();
  const a = new AvatarStyle(HAT_IDS, st);
  assert.equal(a.hat, null);
  assert.equal(a.hue, 0);
  assert.equal(st.writes.length, 0);
});

test('choices are saved promptly and restored on the next visit', () => {
  const st = new Mem();
  const a = new AvatarStyle(HAT_IDS, st);
  assert.ok(a.setHat('top'));
  assert.ok(a.setHue(200));
  const b = new AvatarStyle(HAT_IDS, st);
  assert.equal(b.hat, 'top');
  assert.equal(b.hue, 200);
});

test('only one hat at a time; equipping replaces, null removes', () => {
  const a = new AvatarStyle(HAT_IDS, new Mem());
  a.setHat('party');
  a.setHat('catears');
  assert.equal(a.hat, 'catears');
  assert.equal(a.setHat('catears'), false);
  a.setHat(null);
  assert.equal(a.hat, null);
});

test('unknown hat ids and invalid saved data fall back safely', () => {
  const a = new AvatarStyle(HAT_IDS, new Mem());
  assert.equal(a.setHat('sombrero'), false);
  assert.equal(a.hat, null);
  for (const bad of ['{oops', 'null', '"x"', JSON.stringify({ hat: 7, hue: 'blue' }), JSON.stringify({ hat: 'sombrero', hue: NaN })]) {
    const b = new AvatarStyle(HAT_IDS, new Mem({ [AVATAR_STORAGE_KEY]: bad }));
    assert.equal(b.hat, null, bad);
    assert.equal(b.hue, 0, bad);
  }
  assert.doesNotThrow(() => new AvatarStyle(HAT_IDS, null).setHue(40));
});

test('hue wraps into 0..360', () => {
  const a = new AvatarStyle(HAT_IDS, new Mem());
  a.setHue(-30);
  assert.equal(a.hue, 330);
  a.setHue(725);
  assert.equal(a.hue, 5);
});

test('avatar saving never touches the v0.1 turning settings key', () => {
  const st = new Mem({ [SETTINGS_STORAGE_KEY]: JSON.stringify({ turnMode: 'smooth' }) });
  const a = new AvatarStyle(HAT_IDS, st);
  a.setHat('top');
  a.setHue(90);
  assert.ok(!st.writes.includes(SETTINGS_STORAGE_KEY));
  assert.equal(new Settings(st).get('turnMode'), 'smooth');
});

test('all seven hats exist as files, ids are unique, and paired hats have back art', () => {
  assert.equal(HATS.length, 7);
  assert.equal(new Set(HAT_IDS).size, 7);
  for (const p of hatTexturePaths()) assert.ok(fs.existsSync(`public/assets/${p}`), `missing ${p}`);
  assert.ok(HATS.find((h) => h.id === 'catears').back);
  assert.ok(HATS.find((h) => h.id === 'kenny').back);
  for (const id of ['claude', 'party', 'russian', 'stan', 'top']) assert.equal(HATS.find((h) => h.id === id).back, null);
});

// ---- hue replica ----
const px = (r, g, b) => [r / 255, g / 255, b / 255];
const to255 = (c) => c.map((v) => Math.round(v * 255));

test('hue 0 leaves everything unchanged (original red preserved)', () => {
  for (const c of [px(255, 0, 0), px(0, 0, 0), px(217, 217, 217)]) assert.deepEqual(hueShiftRed(c, 0), c);
});

test('pure red fill rotates to the chosen hue', () => {
  assert.deepEqual(to255(hueShiftRed(px(255, 0, 0), 120)), [0, 255, 0]);
  assert.deepEqual(to255(hueShiftRed(px(255, 0, 0), 240)), [0, 0, 255]);
  assert.deepEqual(to255(hueShiftRed(px(255, 0, 0), 60)), [255, 255, 0]);
  assert.deepEqual(to255(hueShiftRed(px(255, 0, 0), 360)), [255, 0, 0]);
});

test('outlines, greys, eye whites and non-red artwork never change', () => {
  const keep = [px(0, 0, 0), px(217, 217, 217), px(255, 255, 255), px(60, 60, 60), px(0, 0, 255), px(0, 160, 0), px(255, 128, 0)];
  for (const deg of [30, 90, 180, 270]) for (const c of keep) assert.deepEqual(hueShiftRed(c, deg), c, `${c} @${deg}`);
});

test('slightly different reds in the art (252,0,0 etc.) are recoloured too', () => {
  const out = to255(hueShiftRed(px(252, 0, 0), 120));
  assert.ok(out[1] > 240 && out[0] < 5 && out[2] < 5);
  const out2 = to255(hueShiftRed(px(255, 3, 3), 120));
  assert.ok(out2[1] > 240);
});

import { readPng, alphaBounds, ART } from './png.js';
test('hat icon bounding boxes match the real PNG alpha (within a pixel)', () => {
  for (const h of HATS) {
    const b = alphaBounds(readPng(`public/assets/${h.front}`), 8);
    for (const [k, v] of [['x0', b.x0], ['x1', b.x1], ['y0', b.y0], ['y1', b.y1]]) {
      assert.ok(Math.abs(h.bbox[k] - v) <= 1, `${h.id} ${k}: config ${h.bbox[k]} vs art ${v}`);
    }
  }
});

// ---- mirror preference (v0.3) ----
const memStore = (init = {}) => { const m = { ...init }; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
test('mirror: fresh install defaults to ON; the choice persists; old v0.2 saves (no mirror field) still load as ON', () => {
  const s = memStore();
  const a = new AvatarStyle(HAT_IDS, s);
  assert.equal(a.mirror, true);
  assert.equal(a.setMirror(false), true);
  assert.equal(a.setMirror(false), false);
  assert.equal(new AvatarStyle(HAT_IDS, s).mirror, false);
  new AvatarStyle(HAT_IDS, s).setMirror(true);
  assert.equal(new AvatarStyle(HAT_IDS, s).mirror, true);
  const old = memStore({ [AVATAR_STORAGE_KEY]: JSON.stringify({ hat: 'top', hue: 120 }) });
  const b = new AvatarStyle(HAT_IDS, old);
  assert.deepEqual([b.hat, b.hue, b.mirror], ['top', 120, true]);
  const bad = memStore({ [AVATAR_STORAGE_KEY]: JSON.stringify({ mirror: 'yes' }) });
  assert.equal(new AvatarStyle(HAT_IDS, bad).mirror, true);
});
test('mirror: hat and hue changes keep the saved mirror choice', () => {
  const s = memStore();
  const a = new AvatarStyle(HAT_IDS, s);
  a.setMirror(false); a.setHat('top'); a.setHue(200);
  const b = new AvatarStyle(HAT_IDS, s);
  assert.deepEqual([b.hat, b.hue, b.mirror], ['top', 200, false]);
});
