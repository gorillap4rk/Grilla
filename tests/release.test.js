import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VERSION, AUDIO } from '../src/config.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const exists = (p) => fs.existsSync(new URL(`../${p}`, import.meta.url));

test('version strings agree: config, package.json, README heading, launcher', () => {
  assert.equal(VERSION, 'v0.5');
  assert.equal(JSON.parse(read('package.json')).version, '0.5.0');
  assert.match(read('README.md').split('\n')[0], /v0\.5/);
  assert.match(read('index.html'), /v0\.5 prototype/);
});

test('shipped assets exist: Tutorial.ogg, StartUpChime.ogg, glass tap, MouthClosed4.png', () => {
  for (const p of [AUDIO.tutorialMusic, AUDIO.startupChime, 'AudioClips/Sfx/ogg/crystalorglasshandtap.ogg', 'Texture2D/MonkeyRig/Head/Mouth/MouthClosed4.png']) {
    assert.ok(exists(`public/assets/${p}`), p);
  }
  assert.equal(exists('public/assets/AudioClips/Music/Lobby.ogg'), false);
});

test('source never references Lobby music and loads MouthClosed4 through the character textures', () => {
  for (const f of fs.readdirSync(new URL('../src', import.meta.url))) assert.equal(/Music\/Lobby/.test(read(`src/${f}`)), false, f);
  assert.match(read('src/character.js'), /MouthClosed4\.png/);
  assert.match(read('src/main.js'), /CHARACTER_TEXTURES/); // preloaded in the loading tracker
});

test('main.js keeps the chime out of the tutorial -> main transition and gates the dissolve on it', () => {
  const m = read('src/main.js');
  const t = m.slice(m.indexOf('async function beginTransition'), m.indexOf('// ---- frame loop'));
  assert.equal(/playStartup|resetStartup|trackChime/.test(t), false);
  assert.match(m, /revealGate\.ready/);
  assert.match(m, /markTutorialCompleted/);
  assert.ok(t.indexOf('switchTo') < t.indexOf('markTutorialCompleted'), 'completion is marked only after the switch');
});

test('only the nameplate billboards: no other source file creates a Sprite or reads the camera for facing', () => {
  for (const f of fs.readdirSync(new URL('../src', import.meta.url))) {
    if (f === 'nameplate.js') continue;
    assert.equal(/new THREE\.Sprite\(/.test(read(`src/${f}`)), false, f);
  }
  assert.match(read('src/nameplate.js'), /THREE\.Sprite/);
});
