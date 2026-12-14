import test from 'node:test';
import assert from 'node:assert/strict';
import { ImpactGate } from '../src/impactgate.js';
import { AUDIO, MATERIALS } from '../src/config.js';
import { AudioSystem } from '../src/audio.js';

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

test('the only music referenced is the startup chime and Tutorial.ogg; Lobby.ogg never appears', () => {
  const all = JSON.stringify(AUDIO);
  assert.ok(!/Lobby/.test(all));
  assert.match(AUDIO.startupChime, /StartUpChime\.ogg$/);
  assert.match(AUDIO.tutorialMusic, /Music\/Tutorial\.ogg$/);
  const music = all.match(/AudioClips\/Music\/[A-Za-z]+\.ogg/g);
  assert.deepEqual([...new Set(music)].sort(), ['AudioClips/Music/StartUpChime.ogg', 'AudioClips/Music/Tutorial.ogg']);
});


// ---------------- v0.5: exclusive glass override (mirror pane + observation window) ----------------
const TAP = 'AudioClips/Sfx/ogg/crystalorglasshandtap.ogg';
const HUGE = 'AudioClips/Sfx/ogg/HugeCrystalHit.ogg';

for (const id of ['mirrorPane', 'windowW']) {
  test(`${id}: gentle touch (either hand) plays only crystalorglasshandtap.ogg`, () => {
    const g = new ImpactGate();
    const l = g.check({ hand: 0, speed: 0.02, material: 'glass', boxId: id }, 10);
    assert.ok(l && l.clip === TAP, 'left hand, almost no speed');
    const r = new ImpactGate().check({ hand: 1, speed: 0.05, material: 'glass', boxId: id }, 10);
    assert.ok(r && r.clip === TAP, 'right hand');
    assert.ok(l.volume > 0 && l.volume < 0.6);
  });
  test(`${id}: a hard hit still plays only crystalorglasshandtap.ogg, never HugeCrystalHit`, () => {
    for (const speed of [4, 5, 9, 20]) {
      const r = new ImpactGate().check({ hand: 0, speed, material: 'glass', boxId: id }, 5);
      assert.equal(r.clip, TAP);
      assert.notEqual(r.clip, HUGE);
      assert.ok(r.volume <= 1 && r.volume > 0.5);
    }
  });
}

test('override: two hands on the same pane at once give ONE sound; a later fresh touch sounds again', () => {
  const g = new ImpactGate();
  assert.ok(g.check({ hand: 0, speed: 0.5, material: 'glass', boxId: 'mirrorPane' }, 1.00));
  assert.equal(g.check({ hand: 1, speed: 0.5, material: 'glass', boxId: 'mirrorPane' }, 1.03), null);
  assert.equal(g.check({ hand: 0, speed: 0.5, material: 'glass', boxId: 'mirrorPane' }, 1.10), null);
  assert.ok(g.check({ hand: 0, speed: 0.4, material: 'glass', boxId: 'mirrorPane' }, 1.6), 'released and touched again');
});

test('override applies ONLY to the mirror pane and the window; other glass keeps the generic mapping', () => {
  assert.deepEqual(Object.keys(AUDIO.surfaceOverrides).sort(), ['mirrorPane', 'windowW']);
  assert.equal(MATERIALS.glass.sound, 'glass');
  assert.equal(AUDIO.materials.glass.heavyClip, HUGE);
  const g = new ImpactGate();
  assert.equal(g.check({ hand: 0, speed: 0.1, material: 'glass', boxId: 'someOtherGlass' }, 1), null, 'gentle touch on other glass stays silent');
  assert.equal(g.check({ hand: 0, speed: 5, material: 'glass', boxId: 'someOtherGlass' }, 2).clip, HUGE, 'generic glass unchanged');
});

test('override never produces a second clip: the result is a single clip and the button clip is separate', () => {
  const r = new ImpactGate().check({ hand: 0, speed: 3, material: 'concrete', boxId: 'windowW' }, 1);
  assert.equal(r.clip, TAP, 'even if the collider material were mislabelled, the override wins');
  assert.equal(Object.keys(r).sort().join(), 'clip,rate,volume');
  assert.notEqual(AUDIO.buttonPress, TAP);
});

// ---------------- startup chime completion (real onended, no guessed delay) ----------------
function fakeCtx() {
  const sources = [];
  const gainNode = () => ({ gain: { value: 1, setValueAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime() {} }, connect(n) { return n; }, disconnect() {} });
  const ctx = {
    currentTime: 0,
    destination: {},
    createGain: gainNode,
    createBufferSource() {
      const s = { playbackRate: { value: 1 }, loop: false, started: false, stopped: false, connect(n) { return n; }, disconnect() {}, start() { this.started = true; }, stop() { this.stopped = true; if (this.onended) this.onended(); } };
      sources.push(s);
      return s;
    },
  };
  return { ctx, sources };
}
function audioWith(bufs) {
  const a = new AudioSystem();
  const { ctx, sources } = fakeCtx();
  a.ctx = ctx; a.master = ctx.createGain();
  a.assets = { buf: (p) => bufs[p] || null };
  return { a, sources };
}

test('playStartup resolves only when the source really ends, and plays once per sequence', async () => {
  const { a, sources } = audioWith({ [AUDIO.startupChime]: { duration: 3 } });
  let resolved = false;
  const p = a.playStartup().then((v) => { resolved = v; return v; });
  assert.equal(a.playStartup(), a.playStartup(), 'same promise: never started twice');
  await new Promise((r) => setImmediate(r));
  assert.equal(resolved, false, 'not finished yet');
  assert.equal(sources.length, 1);
  sources[0].onended();
  assert.equal(await p, true);
  a.resetStartup();
  a.playStartup();
  assert.equal(sources.length, 2, 'a new entry may play it again');
  sources[1].onended();
});

test('missing chime file or no audio context resolves false immediately (loading cannot deadlock)', async () => {
  const none = audioWith({});
  assert.equal(await none.a.playStartup(), false);
  const noCtx = new AudioSystem();
  noCtx.assets = { buf: () => ({ duration: 1 }) };
  assert.equal(await noCtx.playStartup(), false);
});

// ---------------- tutorial music ----------------
test('music loops, only the tutorial clip, and stopMusic resolves once actually stopped', async () => {
  const { a, sources } = audioWith({ [AUDIO.tutorialMusic]: { duration: 120 } });
  assert.equal(a.startMusic(), true);
  assert.equal(sources[0].loop, true);
  assert.equal(a.musicPlaying, true);
  await a.stopMusic({ fade: 0 });
  assert.equal(a.musicPlaying, false);
  assert.equal(sources[0].stopped, true);
  await a.stopMusic(); // stopping twice is harmless
  assert.equal(audioWith({}).a.startMusic(), false, 'not loaded: nothing plays, no throw');
});

test('stopMusic with a fade still resolves after the source is stopped', async () => {
  const { a, sources } = audioWith({ [AUDIO.tutorialMusic]: { duration: 120 } });
  a.startMusic();
  const p = a.stopMusic({ fade: 0.5 });
  assert.equal(a.musicPlaying, false, 'marked stopped right away so nothing restarts it');
  await p;
  assert.equal(sources[0].stopped, true);
});
