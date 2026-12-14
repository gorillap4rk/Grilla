import test from 'node:test';
import assert from 'node:assert/strict';
import { MouthController, GazeController } from '../src/face.js';
import { MicMeter } from '../src/mic.js';
import { MIC, CHARACTER } from '../src/config.js';
import { readPng, alphaBounds, ART } from './png.js';

const DT = 1 / 72;
const run = (mc, seconds, level) => { let o; for (let i = 0; i < Math.round(seconds / DT); i++) o = mc.update(DT, typeof level === 'function' ? level(i * DT) : level); return o; };

test('silence and quiet room noise keep the default MouthClosed and open eyes', () => {
  const m = new MouthController();
  assert.equal(run(m, 3, 0.004).mouth, 'closed');
  const noisy = run(m, 6, (t) => 0.012 + 0.003 * Math.sin(t * 40));
  assert.equal(noisy.mouth, 'closed');
  assert.equal(noisy.eyesClosed, false);
});

test('a noisy room is calibrated out: constant 0.03 background does not animate after the floor adapts', () => {
  const m = new MouthController();
  run(m, 0.2, 0.03);
  const o = run(m, 8, 0.03);
  assert.equal(o.mouth, 'closed');
  assert.ok(o.floor > 0.02, `floor ${o.floor}`);
});

test('microphone off (null) uses the distinct mic-off mouth (MouthClosed4), immediately', () => {
  const m = new MouthController();
  assert.equal(m.update(DT, null).mouth, 'micoff', 'starts in the mic-off state');
  run(m, 1, 0.1);
  assert.notEqual(m.mouth, 'micoff');
  const o = m.update(DT, null);
  assert.equal(o.mouth, 'micoff');
  assert.equal(o.shout, false);
  assert.equal(o.eyesClosed, false);
});

test('mic enabled + silent returns to the normal MouthClosed, not the mic-off mouth', () => {
  const m = new MouthController();
  m.update(DT, null);
  const o = m.update(DT, 0.002);
  assert.equal(o.mouth, 'closed');
  assert.equal(run(m, 2, 0.002).mouth, 'closed');
});

test('toggling the mic off and on: speech, shout, off, on, quiet', () => {
  const m = new MouthController();
  assert.ok(MIC.talkSequence.includes(run(m, 1, 0.1).mouth), 'speech uses the open variants');
  assert.equal(run(m, 0.6, 0.5).mouth, 'shout');
  assert.equal(m.update(DT, null).mouth, 'micoff', 'mic turned off mid-shout: back to MouthClosed4 at once');
  assert.equal(m.update(DT, null).eyesClosed, false);
  assert.equal(run(m, 1, 0.003).mouth, 'closed', 'mic back on and quiet');
});

test('denied / unavailable mic never produces a level, so the mic-off mouth is kept', async () => {
  const mic = new MicMeter(fakeAudio(), { getUserMedia: async () => { const e = new Error('x'); e.name = 'NotAllowedError'; throw e; } });
  await mic.enable();
  const m = new MouthController();
  assert.equal(m.update(DT, mic.readLevel()).mouth, 'micoff');
  const unsupported = new MicMeter(fakeAudio(), undefined);
  await unsupported.enable();
  assert.equal(m.update(DT, unsupported.readLevel()).mouth, 'micoff');
});

test('normal speech uses the open-mouth variants in order of loudness, never the shout', () => {
  const seen = new Set();
  for (const level of [0.03, 0.06, 0.11, 0.18]) {
    const m = new MouthController();
    run(m, 1, 0.003);
    const o = run(m, 1, level);
    seen.add(o.mouth);
    assert.notEqual(o.mouth, 'shout');
    assert.notEqual(o.mouth, 'closed');
    assert.ok(MIC.talkSequence.includes(o.mouth));
  }
  assert.ok(seen.size >= 3, `variants used: ${[...seen]}`);
  const quiet = new MouthController(); run(quiet, 1, 0.003);
  const loud = new MouthController(); run(loud, 1, 0.003);
  const idx = (m, l) => MIC.talkSequence.indexOf(run(m, 1, l).mouth);
  assert.ok(idx(loud, 0.17) > idx(quiet, 0.03));
});

test('shouting shows the shout mouth and closed eyes together, then returns to normal', () => {
  const m = new MouthController();
  run(m, 1, 0.003);
  let o = run(m, 0.5, 0.5);
  assert.equal(o.mouth, 'shout');
  assert.equal(o.eyesClosed, true);
  o = run(m, 1.5, 0.003);
  assert.equal(o.shout, false);
  assert.equal(o.eyesClosed, false);
  assert.equal(o.mouth, 'closed');
});

test('mouth and eyes change on the very same frame (one shared shout state)', () => {
  const m = new MouthController();
  run(m, 1, 0.003);
  for (let i = 0; i < 400; i++) {
    const o = m.update(DT, i < 100 ? 0.003 : i < 200 ? 0.5 : 0.003);
    assert.equal(o.mouth === 'shout', o.eyesClosed, `frame ${i}`);
  }
});

test('a level hovering around the speech/shout thresholds does not flicker', () => {
  const m = new MouthController();
  run(m, 1, 0.003);
  let changes = 0; let last = m.mouth; let shoutChanges = 0; let lastShout = false;
  for (let i = 0; i < 72 * 6; i++) {
    const o = m.update(DT, 0.016 + 0.005 * Math.sin(i * 1.7)); // wobbles around the speech threshold
    if (o.mouth !== last) { changes++; last = o.mouth; }
    if (o.shout !== lastShout) { shoutChanges++; lastShout = o.shout; }
  }
  assert.ok(changes <= 14, `mouth changed ${changes} times in 6 s`);
  assert.equal(shoutChanges, 0);
  const s = new MouthController(); run(s, 1, 0.003);
  let flips = 0; let ls = false;
  for (let i = 0; i < 72 * 4; i++) {
    const o = s.update(DT, 0.30 + 0.06 * Math.sin(i * 1.3));
    if (o.shout !== ls) { flips++; ls = o.shout; }
  }
  assert.ok(flips <= 2, `shout flipped ${flips} times`);
});

test('talk mouth is held for the minimum dwell before changing', () => {
  const m = new MouthController();
  run(m, 1, 0.003);
  const seq = [];
  for (let i = 0; i < 72 * 3; i++) seq.push(m.update(DT, i % 4 < 2 ? 0.14 : 0.03).mouth);
  let run1 = 1; let minRun = Infinity;
  for (let i = 1; i < seq.length; i++) {
    if (seq[i] === seq[i - 1]) run1++; else { minRun = Math.min(minRun, run1); run1 = 1; }
  }
  assert.ok(minRun * DT >= MIC.minDwell - DT * 1.5 || minRun === Infinity, `shortest hold ${minRun * DT}s`);
});

// ---------------- pupils ----------------

test('pupils move smoothly, in whole pixels, and respond to where the head looks', () => {
  const g = new GazeController();
  let o = g.update(DT, 0, 0);
  for (let i = 0; i < 200; i++) o = g.update(DT, 0.6, 0);
  const lookingLeft = o;
  for (let i = 0; i < 200; i++) o = g.update(DT, -0.6, 0);
  assert.ok(lookingLeft.left.x > o.left.x, 'looking left moves the pupils towards image-right (the front view)');
  for (const e of [o.left, o.right, lookingLeft.left, lookingLeft.right]) {
    assert.ok(Number.isInteger(e.x) && Number.isInteger(e.y));
  }
  // smoothness: one step of a big gaze jump moves only a fraction of the distance
  const s = new GazeController();
  s.idleAmount = 0;
  const before = s.update(DT, 0, 0).left.x;
  const afterOne = s.update(DT, 1, 0).left.x;
  assert.ok(Math.abs(afterOne - before) <= 2);
});

test('pupils never leave the eye whites at any gaze direction (checked against the real PNGs)', () => {
  const eyes = readPng(`${ART}Head/Eyes/BothEyesPupilLess.png`);
  const isWhite = (x, y) => { const c = eyes.px(x, y); return c[3] > 200 && c[0] > 240 && c[1] > 240 && c[2] > 240; };
  for (const [side, file] of [['left', 'PupilLeft.png'], ['right', 'PupilRight.png']]) {
    const pupil = readPng(`${ART}Head/Eyes/${file}`);
    const pix = [];
    for (let y = 0; y < pupil.h; y++) for (let x = 0; x < pupil.w; x++) if (pupil.px(x, y)[3] > 8) pix.push([x, y]);
    const own = new Set(pix.map(([x, y]) => `${x},${y}`));
    const inside = (dx, dy) => pix.every(([x, y]) => isWhite(x + dx, y + dy) || own.has(`${x + dx},${y + dy}`));
    const e = CHARACTER.pupils[side];
    for (let a = 0; a < 360; a += 5) {
      for (const r of [0, 0.5, 1]) {
        const gx = Math.cos((a * Math.PI) / 180) * r; const gy = Math.sin((a * Math.PI) / 180) * r;
        const dx = Math.round(e.centre.x + gx * e.rx); const dy = Math.round(e.centre.y - gy * e.ry);
        assert.ok(inside(dx, dy), `${side} pupil at gaze (${gx.toFixed(2)},${gy.toFixed(2)}) -> offset (${dx},${dy}) leaves the eye`);
      }
    }
  }
});

test('GazeController output always stays within the configured ellipse', () => {
  const g = new GazeController();
  for (let i = 0; i < 2000; i++) {
    const o = g.update(DT, Math.sin(i * 0.05) * 3, Math.cos(i * 0.07) * 3);
    for (const s of ['left', 'right']) {
      const e = CHARACTER.pupils[s];
      const nx = (o[s].x - e.centre.x) / e.rx; const ny = (o[s].y - e.centre.y) / e.ry;
      assert.ok(nx * nx + ny * ny <= 1.6, `${s} ${nx},${ny}`); // rounding to whole pixels may overshoot slightly
    }
  }
});

// ---------------- torso art ----------------

test('torso art: the visible bottom is row 251 (edge at 252) in both front and back PNGs', () => {
  for (const f of ['torsoFront.png', 'torsoBack.png']) {
    const b = alphaBounds(readPng(`${ART}Body/Torso/${f}`));
    assert.equal(b.y1 + 1, CHARACTER.torsoVisibleBottomPx, f);
  }
});

// ---------------- microphone ----------------

function fakeAudio() {
  const log = { connects: [], created: 0 };
  const node = (name) => ({ name, connect(to) { log.connects.push([name, to && to.name]); return to; }, disconnect() {}, getFloatTimeDomainData(b) { b.fill(0.1); } });
  const ctx = {
    destination: { name: 'destination' },
    createMediaStreamSource() { log.created++; return node('source'); },
    createAnalyser() { return Object.assign(node('analyser'), { fftSize: 0, smoothingTimeConstant: 0 }); },
  };
  return { ctx, unlock: () => true, log };
}
const fakeStream = () => {
  const t = { stopped: false, stop() { this.stopped = true; }, addEventListener() {} };
  return { track: t, getTracks: () => [t], getAudioTracks: () => [t] };
};

test('mic: works only after enable(), reports a level, and never connects to the speakers', async () => {
  const audio = fakeAudio();
  const stream = fakeStream();
  const mic = new MicMeter(audio, { getUserMedia: async () => stream });
  assert.equal(mic.readLevel(), null);
  const r = await mic.enable();
  assert.ok(r.ok && mic.active);
  assert.ok(Math.abs(mic.readLevel() - 0.1) < 1e-6);
  assert.ok(audio.log.connects.every(([, to]) => to !== 'destination'), JSON.stringify(audio.log.connects));
});

test('mic: disable stops every track and releases the analyser', async () => {
  const stream = fakeStream();
  const mic = new MicMeter(fakeAudio(), { getUserMedia: async () => stream });
  await mic.enable();
  mic.disable();
  assert.equal(stream.track.stopped, true);
  assert.equal(mic.active, false);
  assert.equal(mic.readLevel(), null);
  assert.equal(mic.analyser, null);
});

test('mic: denied, missing and unsupported all fail gracefully with a message', async () => {
  const denied = new MicMeter(fakeAudio(), { getUserMedia: async () => { const e = new Error('x'); e.name = 'NotAllowedError'; throw e; } });
  let r = await denied.enable();
  assert.ok(!r.ok && /denied/i.test(r.message) && !denied.active && denied.readLevel() === null);
  const none = new MicMeter(fakeAudio(), { getUserMedia: async () => { const e = new Error('x'); e.name = 'NotFoundError'; throw e; } });
  r = await none.enable();
  assert.ok(!r.ok && /no microphone/i.test(r.message));
  const unsupported = new MicMeter(fakeAudio(), undefined);
  r = await unsupported.enable();
  assert.ok(!r.ok && /support/i.test(r.message));
});

test('mic: reports state changes for the on-screen indicator', async () => {
  const mic = new MicMeter(fakeAudio(), { getUserMedia: async () => fakeStream() });
  const states = [];
  mic.onChange = (a) => states.push(a);
  await mic.enable();
  mic.disable();
  assert.deepEqual(states, [true, false]);
});
