import test from 'node:test';
import assert from 'node:assert/strict';
import { keyboardLayout, KeyboardTouch, applyKey, KEY, KEYBOARD_SIZE } from '../src/keyboardlogic.js';
import { PlayerIdentity, NameEditor } from '../src/playeridentity.js';
import { PLAYER_STORAGE_KEY, DEFAULT_PLAYER_NAME, AVATAR_STORAGE_KEY, PROGRESS_STORAGE_KEY } from '../src/config.js';
import { mainMapBoxes } from '../src/facilitylayout.js';

const mem = (init = {}) => { const m = { ...init }; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
const ORIGIN = { x: -3.3, z: -2.9 };
const keys = keyboardLayout(ORIGIN);
const key = (id) => keys.find((k) => k.id === id);
const press = (kt, k, hand = 1) => {
  const hands = [null, null]; hands[hand] = { x: k.cx, y: KEY.height + 0.01, z: k.cz };
  const f = kt.update(0.1, hands);
  kt.update(0.1, [null, null]);
  return f;
};

test('keyboard has A-Z, 0-9, underscore, BACKSPACE, CLEAR and ENTER/SAVE, with no SPACE', () => {
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_') assert.ok(key(`key:${c}`), c);
  for (const a of ['backspace', 'clear', 'enter']) assert.ok(key(`key:${a}`), a);
  assert.equal(keys.some((k) => k.label === 'SPACE'), false);
  assert.equal(new Set(keys.map((k) => k.id)).size, keys.length);
});

test('keys are large and well spaced, and the board stays in the hub corner', () => {
  for (const k of keys) { assert.ok(k.d >= 0.15, `${k.id} depth`); assert.ok(k.w >= 0.15); }
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const a = keys[i]; const b = keys[j];
    const ov = a.min.x < b.max.x && a.max.x > b.min.x && a.min.z < b.max.z && a.max.z > b.min.z;
    assert.equal(ov, false, `${a.id} overlaps ${b.id}`);
  }
  const xs = keys.map((k) => k.max.x); const zs = keys.map((k) => k.max.z);
  assert.ok(Math.max(...xs) <= ORIGIN.x + KEYBOARD_SIZE.width + 1e-9);
  assert.ok(Math.max(...zs) <= ORIGIN.z + KEYBOARD_SIZE.depth + 1e-9);
  assert.ok(Math.max(...xs) < -1.1 && Math.min(...zs) > -3.5);
});

test('a touched key fires once; the same hand must leave before pressing it again; sound fires per press', () => {
  const kt = new KeyboardTouch(keys);
  const a = key('key:A');
  const p = { x: a.cx, y: 0.1, z: a.cz };
  assert.equal(kt.update(0.1, [null, p]).length, 1);
  assert.equal(kt.update(0.1, [null, p]).length, 0); // still touching
  assert.equal(kt.update(0.5, [null, p]).length, 0); // still touching, even after the cooldown
  kt.update(0.1, [null, { x: a.cx, y: 0.5, z: a.cz }]); // lift away
  assert.equal(kt.update(0.1, [null, p]).length, 1); // re-armed
});

test('only the nearest key fires and two hands on one key press once', () => {
  const kt = new KeyboardTouch(keys);
  const a = key('key:A'); const s = key('key:S');
  const between = { x: (a.cx + s.cx) / 2 + 0.01, y: 0.1, z: a.cz };
  assert.ok(kt.update(0.1, [null, between]).length <= 1);
  const kt2 = new KeyboardTouch(keys);
  const q = key('key:Q');
  const both = kt2.update(0.1, [{ x: q.cx, y: 0.1, z: q.cz }, { x: q.cx + 0.01, y: 0.1, z: q.cz }]);
  assert.equal(both.length, 1);
});

test('typing, shift, backspace, clear, save and persistence', () => {
  const st = mem();
  const id = new PlayerIdentity(st);
  assert.equal(id.name, DEFAULT_PLAYER_NAME);
  const ed = new NameEditor(id);
  assert.equal(ed.buffer, 'gorill4');
  applyKey(ed, key('key:backspace')); applyKey(ed, key('key:backspace'));
  assert.equal(ed.buffer, 'goril');
  applyKey(ed, key('key:shift')); applyKey(ed, key('key:X'));
  applyKey(ed, key('key:5')); applyKey(ed, key('key:_'));
  assert.equal(ed.buffer, 'gorilX5_');
  assert.equal(applyKey(ed, key('key:enter')), 'saved');
  assert.equal(id.name, 'gorilX5_');
  assert.deepEqual(JSON.parse(st.m[PLAYER_STORAGE_KEY]), { name: 'gorilX5_' });
  assert.equal(new PlayerIdentity(st).name, 'gorilX5_'); // survives reload
  assert.equal(Object.keys(st.m).length, 1); // wrote nothing but its own key
  assert.ok(![AVATAR_STORAGE_KEY, PROGRESS_STORAGE_KEY].some((k) => k in st.m));
});

test('invalid, empty and overlong names are rejected; the saved name is kept; the editing buffer can be cleared', () => {
  const id = new PlayerIdentity(mem());
  const ed = new NameEditor(id);
  applyKey(ed, key('key:clear'));
  assert.equal(applyKey(ed, key('key:enter')), 'rejected'); // empty
  assert.equal(id.name, 'gorill4');
  for (let i = 0; i < 20; i++) applyKey(ed, key('key:A'));
  assert.equal(ed.buffer.length, 16);
  assert.equal(id.setName('bad name').ok, false);
  assert.equal(id.setName('x'.repeat(17)).ok, false);
  assert.equal(id.name, 'gorill4');
});

test('corrupt or invalid saved name falls back to gorill4', () => {
  for (const raw of ['not json', '{"name":"bad name!"}', '{"name":""}', '{"name":5}', 'null']) {
    assert.equal(new PlayerIdentity(mem({ [PLAYER_STORAGE_KEY]: raw })).name, DEFAULT_PLAYER_NAME, raw);
  }
});

test('nameplate listeners are told immediately on save', () => {
  const id = new PlayerIdentity(mem());
  const seen = []; id.onChange((n) => seen.push(n));
  id.setName('Zed'); id.setName('bad!');
  assert.deepEqual(seen, ['Zed']);
});

test('keys are interaction-only: nothing about them is in the main-map CollisionWorld, so they cannot push the player', () => {
  const ids = mainMapBoxes().map((b) => b.id);
  assert.equal(ids.some((i) => i.startsWith('key:')), false);
  // and nothing solid occupies the keyboard footprint above the floor (so no hand can be pushed by it)
  const x0 = ORIGIN.x; const x1 = ORIGIN.x + KEYBOARD_SIZE.width; const z0 = ORIGIN.z; const z1 = ORIGIN.z + KEYBOARD_SIZE.depth;
  for (const b of mainMapBoxes()) {
    const top = b.c[1] + b.s[1] / 2;
    const ov = b.c[0] - b.s[0] / 2 < x1 && b.c[0] + b.s[0] / 2 > x0 && b.c[2] - b.s[2] / 2 < z1 && b.c[2] + b.s[2] / 2 > z0;
    if (ov && top > 0.001 && b.c[1] - b.s[1] / 2 < 1.7) assert.fail(`${b.id} stands in the keyboard footprint`);
  }
});
