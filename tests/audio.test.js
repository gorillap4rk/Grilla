import test from 'node:test';
import assert from 'node:assert/strict';
import { ImpactGate } from '../src/impactgate.js';
import { AUDIO } from '../src/config.js';

const hit = (o = {}) => ({ hand: 0, speed: 2, material: 'concrete', boxId: 'floor', ...o });

test('tiny touches are silent, harder hits are louder', () => {
  const g = new ImpactGate();
  assert.equal(g.check(hit({ speed: 0.1 }), 0), null);
  const soft = g.check(hit({ speed: 0.8, hand: 0 }), 1);
  const hard = g.check(hit({ speed: 4.5, hand: 1, boxId: 'wall' }), 1);
  assert.ok(soft.volume < hard.volume);
  assert.ok(soft.volume >= AUDIO.minVolume && hard.volume <= 1);
});

test('per-hand and per-surface cooldowns prevent spam', () => {
  const g = new ImpactGate();
  assert.ok(g.check(hit(), 0));
  assert.equal(g.check(hit(), 0.05), null); // same hand too soon
  assert.equal(g.check(hit({ hand: 1 }), 0.05), null); // same surface too soon
  assert.ok(g.check(hit({ hand: 1, boxId: 'wall' }), 0.05)); // other hand, other surface is fine
  assert.ok(g.check(hit(), 0.5)); // after the cooldown
});

test('material mapping selects the configured clip; metal reuses concrete pitched up', () => {
  const g = new ImpactGate();
  assert.match(g.check(hit({ material: 'concrete' }), 0).clip, /ConcreteHit\.ogg$/);
  const metal = g.check(hit({ material: 'metal', hand: 1, boxId: 'm' }), 0);
  assert.match(metal.clip, /ConcreteHit\.ogg$/);
  assert.ok(metal.rate > 1);
  assert.match(g.check(hit({ material: 'rock', boxId: 'r', hand: 0 }), 1).clip, /grassrockhandtap\.ogg$/);
});

test('huge crystal clip only on hard glass impacts', () => {
  const g = new ImpactGate();
  assert.match(g.check(hit({ material: 'glass', speed: 1.5, boxId: 'g1' }), 0).clip, /crystalorglasshandtap\.ogg$/);
  assert.match(g.check(hit({ material: 'glass', speed: 4.8, boxId: 'g2', hand: 1 }), 0).clip, /HugeCrystalHit\.ogg$/);
  assert.match(g.check(hit({ material: 'concrete', speed: 4.8, boxId: 'c', hand: 0 }), 1).clip, /ConcreteHit/);
});

test('unknown material produces no sound rather than a wrong one', () => {
  assert.equal(new ImpactGate().check(hit({ material: 'lava' }), 0), null);
});

test('no music clips are referenced anywhere in the audio config', () => {
  const all = JSON.stringify(AUDIO);
  assert.ok(!/Lobby|Tutorial/.test(all));
  assert.match(AUDIO.startupChime, /StartUpChime\.ogg$/);
});
