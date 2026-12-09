// All tunable values for Grilla v0.1. Units: metres, seconds, radians unless noted.

export const VERSION = 'v0.1';

export const SETTINGS_STORAGE_KEY = 'grilla.settings.v1';

export const TURN_MODES = Object.freeze({
  NONE: 'none',
  SNAP: 'snap',
  SMOOTH: 'smooth',
});

// Defaults used on a genuinely fresh install. Saved values always win over these.
export const DEFAULT_SETTINGS = Object.freeze({
  turnMode: TURN_MODES.SNAP, // Snap Turn is the default
  snapAngleDeg: 45,
  smoothSpeedDeg: 90,
  turnHand: 'right', // which controller's thumbstick turns the player
});

export const TURNING = Object.freeze({
  deadzone: 0.2, // |axis| below this counts as neutral
  snapThreshold: 0.6, // |axis| must exceed this to fire a snap
  snapResetThreshold: 0.25, // stick must come back inside this before another snap
  snapCooldown: 0.18, // seconds between snaps (debounce)
  smoothMaxDeg: 360,
});

export const WORLD = Object.freeze({
  gravity: 9.81,
  // World-space spawn position of the rig origin (tracking-space origin).
  spawn: { x: 0, y: 0.0, z: 0 },
  spawnYaw: 0,
});

export const LOCOMOTION = Object.freeze({
  // --- Virtual body (independent of the real room floor) ---
  // The body hangs below the head. The head sphere sits at head position and a
  // lower body sphere hangs `bodyDrop` below it, so the head rests roughly
  // bodyDrop + bodyRadius above the virtual floor when standing on it.
  headRadius: 0.16,
  bodyRadius: 0.2,
  bodyDrop: 0.75, // head centre -> body sphere centre (head rests ~0.95 m above the floor)

  // --- Hands ---
  handRadius: 0.07,
  contactSkin: 0.02, // hand counts as touching within this distance of a surface
  // Hand reach adjustment: effective hand = head + (hand - head) * reachScale - (0, handDrop, 0).
  // This lets players touch the virtual floor without bending down in the real room.
  reachScale: 1.25,
  handDrop: 0.05,
  maxReach: 1.25, // effective hand may never be farther than this from the head
  maxHandStep: 0.35, // ignore single-frame hand jumps larger than this (tracking glitches)

  // --- Contact solver ---
  maxHandSubstep: 0.04, // swept-collision substep length (smaller than the hand radius)
  maxShiftPerFrame: 0.5, // cap on body displacement from hands per frame
  defaultFriction: 1.0, // fraction of tangential hand motion converted to body motion

  // --- Momentum ---
  velocityHistoryFrames: 6, // frames averaged to get the launch velocity
  launchMultiplier: 1.1,
  maxLaunchSpeed: 9,
  maxSpeed: 14,
  airDrag: 0.05, // per second
  groundDrag: 4.0, // per second, horizontal, only while the body rests on a floor with no hand gripping
  // Gravity pulls the body down but is cancelled while a hand is gripping.
  holdVelocityDamping: 1.0,
});

// Surface materials. `friction` scales how much sliding the surface allows:
// 1 = full grip, 0 = ice. `sound` is a key into AUDIO.materials.
export const MATERIALS = Object.freeze({
  concrete: { friction: 1.0, sound: 'concrete' },
  metal: { friction: 0.9, sound: 'metal' },
  rock: { friction: 1.0, sound: 'rock' },
  glass: { friction: 0.35, sound: 'glass' },
});

export const HUB = Object.freeze({
  width: 7, // x
  depth: 7, // z
  height: 4, // y
  wallThickness: 0.5,
});

export const AUDIO = Object.freeze({
  masterVolume: 0.9,
  startupChime: 'AudioClips/Music/StartUpChime.ogg',
  buttonPress: 'AudioClips/Sfx/ogg/ButtonPress.ogg',
  // material -> clip. Filenames are only clues (the clips have not been auditioned
  // by the author of this code), so the mapping lives here and is easy to change.
  materials: {
    concrete: { clip: 'AudioClips/Sfx/ogg/ConcreteHit.ogg', rate: 1.0 },
    metal: { clip: 'AudioClips/Sfx/ogg/ConcreteHit.ogg', rate: 1.35 }, // same clip, pitched up
    rock: { clip: 'AudioClips/Sfx/ogg/grassrockhandtap.ogg', rate: 1.0 },
    glass: {
      clip: 'AudioClips/Sfx/ogg/crystalorglasshandtap.ogg',
      rate: 1.0,
      // Only for hard impacts on this material.
      heavyClip: 'AudioClips/Sfx/ogg/HugeCrystalHit.ogg',
      heavySpeed: 4.0,
    },
  },
  minImpactSpeed: 0.35, // m/s approach speed below which no sound plays
  maxImpactSpeed: 5.0, // speed at which volume reaches 1
  minVolume: 0.18,
  perHandCooldown: 0.12, // seconds
  perSurfaceCooldown: 0.08,
  maxSimultaneous: 8,
});

export const PANEL = Object.freeze({
  buttonPressDepth: 0.02,
  buttonTouchRadius: 0.06, // hand proximity volume radius used against button boxes
  rearmDistance: 0.04, // hand must leave the button by this much before it can re-trigger
  pressRelease: 0.12, // seconds the button stays depressed after a press
});

export const CHARACTER = Object.freeze({
  canvasWidth: 562,
  canvasHeight: 360,
  metersPerPixel: 0.0042, // pixel-to-world scale shared by every part
  // Pivots in ORIGINAL canvas pixels (origin top-left, y down). Adjust to tune.
  pivots: {
    torso: { x: 280.5, y: 198 },
    neck: { x: 280, y: 142 },
    leftShoulder: { x: 242, y: 160.5 },
    leftElbow: { x: 177, y: 161 },
    leftWrist: { x: 111, y: 161 },
    leftHandCentre: { x: 90, y: 152 },
    rightShoulder: { x: 319, y: 160.5 },
    rightElbow: { x: 384, y: 161 },
    rightWrist: { x: 450, y: 161 },
    rightHandCentre: { x: 471, y: 152 },
  },
  maxArmStretch: 2.2, // arm segments may lengthen up to this factor to reach the hand
  // Position of the neck pivot relative to the head (tracked) position, in the head frame.
  neckBelowHead: 0.1,
  // If the arms look swapped when viewed from the front, flip this.
  swapSides: false,
  // Torso hangs below the neck and yaws with the head, ignoring pitch/roll.
  torsoYawLag: 0.0,
});
