// Grilla v0.2 - application entry. Orchestrates launcher -> WebXR session -> loading
// screen -> spawn hub, and runs the per-frame update.

import * as THREE from 'three';
import { AUDIO, WORLD } from './config.js';
import { Settings } from './settings.js';
import { TurnController } from './turning.js';
import { turnAxis } from './input.js';
import { ArmLocomotion } from './locomotion.js';
import { Assets, LoadTracker } from './assets.js';
import { AudioSystem } from './audio.js';
import { Hub, METAL_PLATE } from './environment.js';
import { MonkeyCharacter, CHARACTER_TEXTURES } from './character.js';
import { SettingsPanel } from './panel.js';
import { LoadingScreen } from './loading.js';
import { XRSessionManager, checkVRSupport, requestImmersiveSession } from './xr.js';
import { clamp } from './mathutil.js';
import { MicMeter } from './mic.js';
import { MouthController, GazeController } from './face.js';
import { AvatarStyle } from './avatarstyle.js';
import { hueUniform } from './hue.js';
import { HatRoom } from './hatroom.js';
import { MicSwitch } from './micswitch.js';
import { HAT_IDS, hatTexturePaths } from './hats.js';
import { labelTexture } from './panel.js';

const $ = (id) => document.getElementById(id);
const els = {
  play: $('play'), status: $('status'), launcher: $('launcher'), icon: $('icon'), note: $('note'),
  mic: $('mic'), micStatus: $('micstatus'), micDot: $('micdot'),
};

function setStatus(msg, kind = '') {
  els.status.textContent = msg;
  els.status.className = kind;
}

// ---- renderer / scene -------------------------------------------------------

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.xr.enabled = true;
renderer.domElement.id = 'xr-canvas';
$('canvas-holder').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.FogExp2(0x0b0d0c, 0.035);

const rig = new THREE.Group(); // tracking-space origin; physics moves/rotates this
rig.name = 'PlayerRig';
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 60);
rig.add(camera);
scene.add(rig);

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---- game objects -----------------------------------------------------------

const settings = new Settings();
const turner = new TurnController(settings);
const audio = new AudioSystem();
const xrm = new XRSessionManager(renderer);
const mic = new MicMeter(audio);
const mouthCtl = new MouthController();
const gazeCtl = new GazeController();
const avatar = new AvatarStyle(HAT_IDS); // saved hat + hue, loaded before anything is built
hueUniform.value = avatar.hue;
let hatRoom = null;
let micSwitch = null;

// Head-locked "MIC" badge, only ever visible inside VR (it is a child of the camera).
const micBadge = new THREE.Mesh(
  new THREE.PlaneGeometry(0.09, 0.034),
  new THREE.MeshBasicMaterial({ map: labelTexture('\u25cf MIC ON', 192, 72, { bg: '#7a0d0d', fg: '#ffffff', size: 34 }), toneMapped: false, depthTest: false }),
);
micBadge.position.set(0.15, -0.14, -0.5);
micBadge.renderOrder = 999;
micBadge.visible = false;
camera.add(micBadge);

let hub = null;
let loco = null;
let character = null;
let panel = null;
let loading = null;
let built = false; // scene content built once; reused if the player re-enters VR
let state = 'launcher'; // launcher | loading | ready | running
let lastTime = 0;
let lastBodyYaw = 0;

// ---- launcher ---------------------------------------------------------------

async function initLauncher() {
  els.play.disabled = true;
  setStatus('Checking VR support...');
  const support = await checkVRSupport();
  if (support.ok) {
    els.play.disabled = false;
    setStatus('VR is available. Press PLAY to put on your headset.', 'ok');
  } else {
    setStatus(support.reason, 'warn');
    els.note.hidden = false;
  }
}

els.play.addEventListener('click', onPlay);

// ---- microphone (optional; only ever started by clicking this button) --------------------------

mic.onChange = (active, message) => {
  els.mic.textContent = active ? 'DISABLE MICROPHONE' : 'ENABLE MICROPHONE';
  els.micDot.hidden = !active;
  els.micStatus.textContent = message || (active ? 'Microphone is ON. Your voice moves the monkey\'s mouth.' : 'Microphone is off.');
  els.micStatus.className = active ? 'ok' : '';
  micBadge.visible = active;
  if (micSwitch) micSwitch.sync(active);
  if (!active) mouthCtl.reset();
};
els.mic.addEventListener('click', async () => {
  if (mic.active) { mic.disable(); return; }
  els.mic.disabled = true;
  els.micStatus.textContent = 'Waiting for microphone permission...';
  const r = await mic.enable(); // the browser shows its own permission prompt
  els.mic.disabled = false;
  if (!r.ok) { els.micStatus.textContent = r.message; els.micStatus.className = 'warn'; }
});

async function onPlay() {
  if (state !== 'launcher' || els.play.disabled) return;
  els.play.disabled = true;
  setStatus('Starting VR...');

  // Both of these must happen synchronously inside the click so the browser grants
  // user activation: unlock WebAudio, and request the immersive session.
  audio.unlock();
  let sessionPromise;
  try {
    sessionPromise = requestImmersiveSession();
  } catch (e) {
    return failEntry(e);
  }

  let session;
  try {
    session = await sessionPromise;
  } catch (e) {
    return failEntry(e);
  }
  try {
    xrm.onEnd = onSessionEnd;
    await xrm.start(session);
  } catch (e) {
    try { await session.end(); } catch { /* ignore */ }
    return failEntry(e);
  }
  startLoading();
}

function failEntry(e) {
  console.error('[Grilla] could not start VR', e);
  const name = e && e.name ? e.name : 'Error';
  let msg = 'Could not start VR.';
  if (name === 'NotAllowedError' || name === 'SecurityError') msg = 'VR was blocked: the browser did not allow the headset session. Try pressing PLAY again and accept any permission prompt.';
  else if (name === 'NotSupportedError') msg = 'This browser or headset cannot start an immersive VR session.';
  else if (name === 'InvalidStateError') msg = 'Another VR session is already active. Close it and try again.';
  else if (e && e.message) msg = `Could not start VR: ${e.message}`;
  setStatus(msg, 'warn');
  state = 'launcher';
  els.play.disabled = false;
}

function onSessionEnd() {
  renderer.setAnimationLoop(null);
  if (mic.active) {
    mic.disable(); // release the microphone when leaving VR; the player must re-enable it
    els.micStatus.textContent = 'Microphone turned off because you left VR. Press Enable to use it again.';
  }
  if (loading && !loading.done) loading.dispose();
  loading = null;
  state = 'launcher';
  els.launcher.hidden = false;
  els.play.disabled = false;
  setStatus('VR session ended. Press PLAY to go back in.', 'ok');
}

// ---- loading ----------------------------------------------------------------

function startLoading() {
  state = 'loading';
  els.launcher.hidden = true;
  lastTime = performance.now() / 1000;
  rig.position.set(WORLD.spawn.x, WORLD.spawn.y, WORLD.spawn.z);
  rig.rotation.set(0, 0, 0);
  loading = new LoadingScreen(rig, els.icon);
  renderer.setAnimationLoop(onFrame);

  if (built) {
    // Re-entering VR: nothing to download. Show the sequence again quickly.
    audio.resetStartup();
    audio.playStartup();
    loading.setProgress(1, 'Ready');
    state = 'ready';
    return;
  }

  const tracker = new LoadTracker();
  tracker.onProgress = (p, label) => { if (loading) loading.setProgress(p, label); };
  const assets = new Assets(tracker, audio.ctx);
  audio.attach(assets);

  // Real work, each counted when it actually completes.
  assets.texture(CHARACTER_TEXTURES.torsoFront);
  for (const path of Object.values(CHARACTER_TEXTURES)) if (path !== CHARACTER_TEXTURES.torsoFront) assets.texture(path);
  for (const path of hatTexturePaths()) assets.texture(path);
  assets.texture(METAL_PLATE, { pixelArt: false, repeat: true });
  if (audio.ctx) {
    // Startup chime first, played as soon as it is decoded (once, never looped).
    assets.audio(AUDIO.startupChime, { onLoaded: () => audio.playStartup() });
    for (const clip of AudioSystem.requiredClips()) if (clip !== AUDIO.startupChime) assets.audio(clip);
  }

  tracker.add('Building spawn hub', () => {
    hub = new Hub(assets);
    scene.add(hub.group);
  }, { after: true });
  tracker.add('Building character', () => {
    character = new MonkeyCharacter(assets);
    scene.add(character.group);
    character.setHat(avatar.hat); // saved look is applied before gameplay starts
  }, { after: true });
  tracker.add('Building settings panel', () => {
    panel = new SettingsPanel(hub.panelPosition, settings, audio);
    hub.group.add(panel.group);
  }, { after: true });
  tracker.add('Building hat room', () => {
    hatRoom = new HatRoom(hub, assets, {
      audio,
      onHat: (id) => avatar.setHat(id),
      onHue: (deg) => avatar.setHue(deg),
      onMirror: (on) => avatar.setMirror(on),
    });
    hatRoom.syncStyle(avatar);
    avatar.onChange((a) => {
      hueUniform.value = a.hue;
      if (character) character.setHat(a.hat);
      hatRoom.syncStyle(a);
    });
    micSwitch = new MicSwitch(new THREE.Vector3(1.65, 0.78, -hub.bounds.hd + 0.4), audio, () => mic.disable());
    micSwitch.sync(mic.active);
    hub.group.add(micSwitch.group);
  }, { after: true });
  tracker.add('Preparing physics', () => {
    loco = new ArmLocomotion(hub.world, { gravity: WORLD.gravity });
  }, { after: true });

  tracker.runAll().then(() => {
    built = true;
    if (tracker.missing.length) {
      console.warn('[Grilla] Missing assets (placeholders in use):', tracker.missing);
    }
    if (loading) loading.setProgress(1, 'Ready');
    if (state === 'loading') state = 'ready';
    window.grilla = { settings, loco, hub, character, panel, hatRoom, avatar, mic, missing: tracker.missing };
  }).catch((e) => {
    console.error('[Grilla] loading failed', e);
    setStatus(`Loading failed: ${e && e.message ? e.message : e}`, 'warn');
    xrm.end();
  });
}

// ---- frame loop -------------------------------------------------------------

const _q = new THREE.Quaternion();
const _f = new THREE.Vector3();

function localHeadYaw(q) {
  _q.set(q.x, q.y, q.z, q.w);
  _f.set(0, 0, -1).applyQuaternion(_q);
  if (_f.x * _f.x + _f.z * _f.z < 1e-4) return null; // looking straight up/down
  return Math.atan2(-_f.x, -_f.z);
}

function applyRig() {
  rig.position.set(loco.origin.x, loco.origin.y, loco.origin.z);
  rig.rotation.set(0, loco.yaw, 0);
}

function onFrame(timeMs, frame) {
  const now = timeMs / 1000;
  const dt = clamp(now - lastTime, 0, 0.1);
  lastTime = now;
  if (!frame) return;

  const poses = xrm.samplePoses(frame);

  if (loading && !loading.done && poses.head) {
    loading.place(poses.head, poses.headQuat);
    loading.follow(poses.head);
  }

  if (state === 'ready' && poses.head && loco) {
    // Everything is loaded: put the player in the hub, then reveal it through the dither.
    loco.spawnAtHead(
      { x: hub.spawn.x, y: hub.spawn.y, z: hub.spawn.z }, hub.spawn.yaw, poses.head,
    );
    applyRig();
    if (loading) loading.startDissolve();
    state = 'running';
  } else if (state === 'running' && poses.head) {
    tick(dt, poses);
  }

  if (loading) loading.update(dt);
  if (hub) hub.update(dt);
  renderer.render(scene, camera);
}

function tick(dt, poses) {
  const head = poses.head;

  // Turning (thumbstick) is independent of arm locomotion.
  const dy = turner.update(dt, turnAxis(xrm.inputSources, settings.get('turnHand')));
  if (dy !== 0) loco.rotateAroundHead(dy, head);

  const { impacts } = loco.step(dt, head, poses.hands);
  applyRig();

  const handsWorld = loco.hands.map((h) => (h.tracked ? h.world : null));
  panel.update(dt, handsWorld);

  for (const im of impacts) audio.handleImpact(im);

  hatRoom.update(dt, handsWorld, loco.lastHeadWorld);
  micSwitch.update(dt, handsWorld);

  const yawLocal = poses.headQuat ? localHeadYaw(poses.headQuat) : null;
  if (yawLocal !== null) lastBodyYaw = loco.yaw + yawLocal;

  // Face: mouth from the mic level (null when the mic is off -> closed mouth); pupils from head pose.
  const face = mouthCtl.update(dt, mic.readLevel());
  let pitch = 0;
  if (poses.headQuat) {
    _q.set(poses.headQuat.x, poses.headQuat.y, poses.headQuat.z, poses.headQuat.w);
    _f.set(0, 0, -1).applyQuaternion(_q);
    pitch = Math.asin(clamp(_f.y, -1, 1));
  }
  character.setGaze(gazeCtl.update(dt, character.yawRel || 0, pitch));
  character.update(loco.lastHeadWorld, lastBodyYaw, handsWorld, dt, {
    handQuats: poses.handQuats, rigYaw: loco.yaw, face,
  });
}

// ---- go ---------------------------------------------------------------------

initLauncher();
