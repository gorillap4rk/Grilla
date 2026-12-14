import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, overlaps } from '../src/collision.js';
import { ArmLocomotion } from '../src/locomotion.js';
import { MapManager } from '../src/mapmanager.js';
import { RevealGate } from '../src/revealgate.js';
import { Progression } from '../src/progression.js';
import { AUDIO, MATERIALS, LOCOMOTION, HUB, PROGRESS_STORAGE_KEY, AVATAR_STORAGE_KEY, SETTINGS_STORAGE_KEY, PLAYER_STORAGE_KEY } from '../src/config.js';
import {
  mainMapBoxes, boxesInDoor, DOORS, ROOMS, ROUTES, MIRROR_PANE,
} from '../src/facilitylayout.js';
import {
  tutorialBoxes, ExitTrigger, EXIT_TRIGGER, EXIT_HOLE, LEDGE, SHAFT_GAP, STAIRS, TUTORIAL_SPAWN, PINK,
} from '../src/tutoriallayout.js';
import { DT, HEAD, REST_L, REST_R, run } from './helpers.js';

const worldFrom = (boxes) => { const w = new CollisionWorld(); for (const b of boxes) w.addBox(b.id, { x: b.c[0], y: b.c[1], z: b.c[2] }, { x: b.s[0], y: b.s[1], z: b.s[2] }, b.mat); return w; };
const mem = (init = {}) => { const m = { ...init }; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };

// ---------------------------------------------------------------- main map

test('main map: every solid has a known surface material, a positive size and a unique id', () => {
  const boxes = mainMapBoxes();
  const ids = new Set();
  for (const b of boxes) {
    assert.ok(MATERIALS[b.mat], `${b.id} material ${b.mat}`);
    assert.ok(b.s.every((v) => v > 0), `${b.id} size`);
    assert.ok(!ids.has(b.id), `duplicate id ${b.id}`);
    ids.add(b.id);
  }
  assert.ok(boxes.length > 80);
});

test('main map: much larger than the old single hub, with 5 new connected areas', () => {
  const area = (r) => (r.x1 - r.x0) * (r.z1 - r.z0);
  const old = HUB.width * HUB.depth;
  const total = Object.values(ROOMS).reduce((s, r) => s + area(r), 0);
  assert.ok(total > old * 8, `total ${total} vs hub ${old}`);
  assert.deepEqual(Object.keys(ROOMS).sort(), ['corridor1', 'corridor2', 'corridor3', 'hat', 'hub', 'machinery', 'pump', 'storage']);
  // every room reachable from the hub through doorways
  const seen = new Set(['hub']); const q = ['hub'];
  while (q.length) {
    const r = q.pop();
    for (const d of DOORS) {
      const n = d.a === r ? d.b : d.b === r ? d.a : null;
      if (n && !seen.has(n)) { seen.add(n); q.push(n); }
    }
  }
  assert.deepEqual([...seen].sort(), Object.keys(ROOMS).sort());
});

test('main map: no doorway is blocked by any solid, and every doorway is wide and tall enough', () => {
  const boxes = mainMapBoxes();
  for (const d of DOORS) {
    assert.deepEqual(boxesInDoor(boxes, d), [], `door ${d.id} is blocked`);
    assert.ok(d.max[0] - d.min[0] >= 1.9 || d.max[2] - d.min[2] >= 1.9, `${d.id} narrow`);
    assert.ok(d.max[1] >= 2.5, `${d.id} low`);
  }
});

test('main map: the player body (head + hanging body spheres) can walk every route without touching a solid', () => {
  const world = worldFrom(mainMapBoxes());
  for (const route of ROUTES) {
    for (let i = 0; i + 1 < route.pts.length; i++) {
      const [ax, az] = route.pts[i]; const [bx, bz] = route.pts[i + 1];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1);
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n; const z = az + ((bz - az) * k) / n;
        const head = { x, y: LOCOMOTION.bodyDrop + LOCOMOTION.bodyRadius + 0.01, z };
        const body = { x, y: head.y - LOCOMOTION.bodyDrop, z };
        const h1 = overlaps(world, head, LOCOMOTION.headRadius);
        const h2 = overlaps(world, body, LOCOMOTION.bodyRadius);
        assert.equal(h1.length + h2.length, 0, `route ${route.id} blocked near (${x.toFixed(2)}, ${z.toFixed(2)})`);
      }
    }
  }
});

test('main map: the observation window and the mirror pane are solid glass with the exclusive-sound ids', () => {
  const boxes = mainMapBoxes();
  const glass = boxes.filter((b) => b.mat === 'glass').map((b) => b.id).sort();
  assert.deepEqual(glass, ['mirrorPane', 'windowW'], 'no other glass surfaces get the special rule by accident');
  for (const id of glass) assert.ok(AUDIO.surfaceOverrides[id], id);
  const pane = boxes.find((b) => b.id === 'mirrorPane');
  assert.ok(Math.abs(pane.s[2] - MIRROR_PANE.width) < 1e-9 && Math.abs(pane.s[1] - MIRROR_PANE.height) < 1e-9);
  const win = boxes.find((b) => b.id === 'windowW');
  assert.ok(win.s[0] >= 0.3, 'thick enough that a head or hand cannot pass');
});

test('main map: a hand touching the mirror pane / window produces an impact tagged with the override id', () => {
  const world = worldFrom(mainMapBoxes());
  for (const [id, head, handLocalX] of [['mirrorPane', { x: -3.0, z: 7 }, -1], ['windowW', { x: -2.4, z: 0.6 }, -1]]) {
    const loco = new ArmLocomotion(world);
    loco.spawnAtHead({ x: head.x, y: 1.5, z: head.z }, 0, HEAD);
    run(loco, 200, () => [{ ...REST_L, y: 1.7 }, { ...REST_R, y: 1.7 }]);
    const seen = [];
    for (let i = 0; i < 90; i++) {
      const x = -0.1 + handLocalX * 0.012 * i * 1.5; // right hand sweeps toward -x (west)
      seen.push(...loco.step(DT, HEAD, [{ ...REST_L, y: 1.7 }, { x, y: 1.55, z: -0.1 }]).impacts);
    }
    const hit = seen.find((im) => im.boxId === id);
    assert.ok(hit, `${id}: impacts ${JSON.stringify(seen.map((s) => s.boxId))}`);
  }
});

// ---------------------------------------------------------------- tutorial map

test('tutorial: pink course with a low ledge, a paired-wall climb, stairs and a dedicated exit pit', () => {
  const boxes = tutorialBoxes();
  const byId = Object.fromEntries(boxes.map((b) => [b.id, b]));
  // pink
  const pinks = new Set(Object.values(PINK));
  assert.ok(boxes.filter((b) => pinks.has(b.color)).length / boxes.length > 0.95);
  for (const col of pinks) { const r = (col >> 16) & 255; const g = (col >> 8) & 255; assert.ok(r > g, 'pinkish'); }
  // ledge
  assert.ok(byId.t_ledge && LEDGE.height >= 0.3 && LEDGE.height <= 0.6);
  // paired walls: parallel, same run and height, gap as configured, high enough to need climbing
  const A = byId.t_shaftA; const B = byId.t_shaftB;
  assert.equal(A.s[1], B.s[1]); assert.ok(A.s[1] >= 2.5);
  assert.equal(A.c[2], B.c[2]); assert.equal(A.s[2], B.s[2]);
  const gap = (B.c[0] - B.s[0] / 2) - (A.c[0] + A.s[0] / 2);
  assert.ok(Math.abs(gap - SHAFT_GAP) < 1e-9 && gap >= 0.9 && gap <= 1.4, `gap ${gap}`);
  // stairs: progressively higher, each step reachable
  const tops = [];
  for (let i = 1; i <= STAIRS.count; i++) { const s = byId[`t_step${i}`]; tops.push(s.c[1] + s.s[1] / 2); }
  assert.equal(tops.length, 5);
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] > tops[i - 1] && tops[i] - tops[i - 1] <= 0.35);
  // exit trigger lies inside the hole and overlaps no solid
  assert.ok(EXIT_TRIGGER.min[0] >= EXIT_HOLE.x0 && EXIT_TRIGGER.max[0] <= EXIT_HOLE.x1);
  assert.ok(EXIT_TRIGGER.min[2] >= EXIT_HOLE.z0 && EXIT_TRIGGER.max[2] <= EXIT_HOLE.z1);
  assert.deepEqual(boxesInDoor(boxes, EXIT_TRIGGER, 0), []);
  // the spawn is clear
  const world = worldFrom(boxes);
  assert.equal(overlaps(world, { x: TUTORIAL_SPAWN.x, y: TUTORIAL_SPAWN.y, z: TUTORIAL_SPAWN.z }, 0.2).length, 0);
});

function tutorialPlayer(head) {
  const world = worldFrom(tutorialBoxes());
  const loco = new ArmLocomotion(world);
  loco.spawnAtHead(head, 0, HEAD);
  return loco;
}

test('tutorial: ordinary play (spawn, crouching, hands low, falling slightly) never fires the exit', () => {
  const loco = tutorialPlayer({ x: TUTORIAL_SPAWN.x, y: TUTORIAL_SPAWN.y, z: TUTORIAL_SPAWN.z });
  const trig = new ExitTrigger();
  let fired = false;
  for (let i = 0; i < 700; i++) {
    const y = i < 300 ? 1.7 : 0.5; // hands up, then both hands pressed low
    loco.step(DT, HEAD, [{ ...REST_L, y }, { ...REST_R, y }]);
    fired = trig.update(loco.lastHeadWorld) || fired;
  }
  assert.equal(fired, false);
  // standing on the top platform right next to the hole is also not a completion
  const top = tutorialPlayer({ x: 0, y: 5.6, z: -30 });
  for (let i = 0; i < 400; i++) {
    top.step(DT, HEAD, [{ ...REST_L, y: 1.7 }, { ...REST_R, y: 1.7 }]);
    assert.equal(trig.update(top.lastHeadWorld), false);
  }
  const edge = tutorialPlayer({ x: 1.6, y: 5.6, z: -33.5 }); // beside the hole, on the platform
  for (let i = 0; i < 300; i++) { edge.step(DT, HEAD, [{ ...REST_L, y: 1.7 }, { ...REST_R, y: 1.7 }]); assert.equal(trig.update(edge.lastHeadWorld), false); }
});

test('tutorial: falling into the dedicated exit pit fires the exit exactly once', () => {
  const loco = tutorialPlayer({ x: 0, y: 6.0, z: -33.5 });
  const trig = new ExitTrigger();
  let fires = 0;
  for (let i = 0; i < 400; i++) {
    loco.step(DT, HEAD, [{ ...REST_L, y: 1.7 }, { ...REST_R, y: 1.7 }]);
    if (trig.update(loco.lastHeadWorld)) fires++;
  }
  assert.equal(fires, 1);
  assert.equal(trig.update({ x: 0, y: 1, z: -33.5 }), false, 'latched');
  trig.reset();
  assert.equal(trig.update({ x: 0, y: 1, z: -33.5 }), true);
});

// ---------------------------------------------------------------- map manager

test('map switch: clears momentum and contacts, swaps the collision world, spawns at the new spawn', () => {
  const tut = worldFrom(tutorialBoxes());
  const main = worldFrom(mainMapBoxes());
  const loco = new ArmLocomotion(tut);
  loco.spawnAtHead({ x: 0, y: 1.5, z: 1.8 }, 0, HEAD);
  run(loco, 200, () => [{ ...REST_L, y: 1.7 }, { ...REST_R, y: 1.7 }]);
  // build up contact state and momentum
  for (let i = 0; i < 40; i++) loco.step(DT, HEAD, [{ ...REST_L, y: 0.9 - i * 0.004 }, { ...REST_R, y: 0.9 - i * 0.004 }]);
  loco.velocity = { x: 3, y: 2, z: -4 };
  loco.history.push({ x: 1, y: 1, z: 1 });

  const added = []; const removed = [];
  const scene = { add: (g) => { g.parent = scene; added.push(g.name); }, remove: (g) => { g.parent = null; removed.push(g.name); } };
  const calls = [];
  const mm = new MapManager({ scene, loco });
  mm.register('tutorial', { group: { name: 'tut' }, world: tut, spawn: { x: 0, y: 1.5, z: 1.8, yaw: 0 }, update: () => calls.push('tut'), onExit: () => calls.push('tutExit') });
  mm.register('main', { group: { name: 'main' }, world: main, spawn: { x: 0, y: 1.5, z: -2.2, yaw: 0.5 }, update: () => calls.push('main'), onEnter: () => calls.push('mainEnter') });
  mm.switchTo('tutorial', HEAD);
  mm.update(DT, [], null);
  mm.switchTo('main', HEAD);
  mm.update(DT, [], null);

  assert.equal(mm.activeId, 'main');
  assert.equal(loco.world, main);
  assert.deepEqual(removed, ['tut']);
  assert.deepEqual(added, ['tut', 'main']);
  assert.deepEqual(calls, ['tut', 'tutExit', 'mainEnter', 'main'], 'only the active map updates');
  assert.deepEqual(loco.velocity, { x: 0, y: 0, z: 0 });
  assert.equal(loco.history.length, 0);
  for (const h of loco.hands) assert.deepEqual([h.touching, h.wasTouching, h.prevLocal, h.boxId, h.material], [false, false, null, null, null]);
  const head = loco.headWorld(HEAD);
  assert.ok(Math.hypot(head.x - 0, head.z - -2.2) < 1e-9 && Math.abs(head.y - 1.5) < 1e-9);
  assert.ok(Math.abs(loco.yaw - 0.5) < 1e-9);
  // switching again to the active map does not duplicate its group
  mm.switchTo('main', HEAD);
  assert.deepEqual(added, ['tut', 'main']);
  assert.throws(() => mm.switchTo('nowhere', HEAD));
});

test('map switch: the main world is really used afterwards (the player rests on the main floor)', () => {
  const tut = worldFrom(tutorialBoxes());
  const main = worldFrom(mainMapBoxes());
  const loco = new ArmLocomotion(tut);
  const scene = { add() {}, remove() {} };
  const mm = new MapManager({ scene, loco });
  mm.register('main', { group: { parent: null }, world: main, spawn: { x: 0, y: 1.5, z: -2.2, yaw: 0 } });
  mm.switchTo('main', HEAD);
  run(loco, 300, () => [{ ...REST_L, y: 1.7 }, { ...REST_R, y: 1.7 }]);
  assert.ok(Math.abs(loco.headWorld(HEAD).y - (LOCOMOTION.bodyDrop + LOCOMOTION.bodyRadius)) < 0.03);
});

// ---------------------------------------------------------------- reveal gate

test('reveal gate: needs the scene AND the chime; tutorial->main transition needs no chime', () => {
  const g = new RevealGate({ needChime: true });
  assert.equal(g.ready, false);
  g.markSceneReady();
  assert.equal(g.ready, false, 'scene ready but chime still playing');
  g.markChimeFinished();
  assert.equal(g.ready, true);
  const g2 = new RevealGate({ needChime: true });
  g2.markChimeFinished();
  assert.equal(g2.ready, false, 'chime done but scene not ready');
  const t = new RevealGate({ needChime: false });
  assert.equal(t.ready, false);
  t.markSceneReady();
  assert.equal(t.ready, true);
});

// ---------------------------------------------------------------- progression

test('progression: fresh storage -> tutorial; completion persists; later entries go to main', () => {
  const s = mem();
  const p = new Progression(s);
  assert.equal(p.route(), 'tutorial');
  assert.equal(s.m[PROGRESS_STORAGE_KEY], undefined, 'loading a route writes nothing');
  p.markTutorialCompleted();
  assert.equal(JSON.parse(s.m[PROGRESS_STORAGE_KEY]).tutorialCompleted, true);
  assert.equal(new Progression(s).route(), 'main');
  assert.equal(new Progression(s).route(), 'main');
});

test('progression: leaving before completing keeps the tutorial route; clearing site data resets it', () => {
  const s = mem();
  new Progression(s); // entered the tutorial, quit
  assert.equal(new Progression(s).route(), 'tutorial');
  const done = mem({ [PROGRESS_STORAGE_KEY]: JSON.stringify({ tutorialCompleted: true }) });
  assert.equal(new Progression(done).route(), 'main');
  assert.equal(new Progression(mem()).route(), 'tutorial', 'cleared storage');
  assert.equal(typeof Progression.prototype.reset, 'undefined', 'no in-game reset exists');
  assert.equal(typeof Progression.prototype.replay, 'undefined');
});

test('progression: corrupt or non-boolean data means not completed; writes touch only its own key', () => {
  for (const raw of ['{', 'null', '"x"', JSON.stringify({ tutorialCompleted: 'yes' }), JSON.stringify({ tutorialCompleted: 1 })]) {
    assert.equal(new Progression(mem({ [PROGRESS_STORAGE_KEY]: raw })).route(), 'tutorial', raw);
  }
  const s = mem({ [AVATAR_STORAGE_KEY]: 'A', [SETTINGS_STORAGE_KEY]: 'B', [PLAYER_STORAGE_KEY]: 'C' });
  new Progression(s).markTutorialCompleted();
  assert.equal(s.m[AVATAR_STORAGE_KEY], 'A'); assert.equal(s.m[SETTINGS_STORAGE_KEY], 'B'); assert.equal(s.m[PLAYER_STORAGE_KEY], 'C');
  assert.notEqual(PROGRESS_STORAGE_KEY, AVATAR_STORAGE_KEY);
  assert.notEqual(PLAYER_STORAGE_KEY, AVATAR_STORAGE_KEY);
  assert.notEqual(PLAYER_STORAGE_KEY, SETTINGS_STORAGE_KEY);
  const none = new Progression(null);
  none.markTutorialCompleted(); // no storage available: no throw
  assert.equal(none.tutorialCompleted, true);
});

// ---------------------------------------------------------------- Christmas decoration plans
import { DECOR, KEEP_CLEAR, footprint, mapOf } from '../src/decorplan.js';
import { DOORS as MAIN_DOORS } from '../src/facilitylayout.js';

const overlap3 = (a, b) => a.min.every((_, k) => a.min[k] < b.max[k] && a.max[k] > b.min[k]);

test('every map has Christmas decorations: tree, gifts, lights, and a garland or wreath', () => {
  for (const [name, items] of Object.entries(DECOR)) {
    const kinds = new Set(items.map((i) => i.kind));
    assert.ok(kinds.has('lights'), `${name} lights`);
    assert.ok(kinds.has('wreath') || kinds.has('garland'), `${name} wreath/garland`);
    assert.ok(kinds.has('gift'), `${name} gifts`);
  }
  for (const name of ['tutorial', 'hub', 'hat']) assert.ok(DECOR[name].some((i) => i.kind === 'tree'), `${name} tree`);
  assert.ok(DECOR.facility.some((i) => i.kind === 'tree'), 'facility tree');
  assert.ok(DECOR.hat.length > 0, 'the Hat Room is decorated too');
});

test('decorations never cover a control, window, mirror, spawn, climbing feature or doorway', () => {
  const doorBoxes = MAIN_DOORS.map((d) => ({ id: d.id, min: [d.min[0] - 0.3, d.min[1], d.min[2] - 0.3], max: [d.max[0] + 0.3, d.max[1], d.max[2] + 0.3] }));
  for (const [name, items] of Object.entries(DECOR)) {
    const clear = [...KEEP_CLEAR[mapOf(name)], ...(mapOf(name) === 'main' ? doorBoxes : [])];
    for (const item of items) {
      for (const fp of footprint(item)) {
        for (const k of clear) assert.equal(overlap3(fp, k), false, `${name}: ${item.kind} at ${JSON.stringify(item).slice(0, 80)} overlaps "${k.id}"`);
      }
    }
  }
});

test('decorations are visual only: the decoration plan carries no collision or sound data', () => {
  for (const items of Object.values(DECOR)) for (const i of items) {
    assert.equal(i.solid, undefined); assert.equal(i.mat, undefined); assert.equal(i.sound, undefined);
  }
});
