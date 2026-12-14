// All tunable values for Grilla v0.5. Units: metres, seconds, radians unless noted.

export const VERSION = 'v0.5';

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

// VIEWPOINT / PLAYER HEIGHT CALIBRATION (the one number to tune).
// Height of the tracked head (the eyes) above the virtual floor when the body rests on it. The
// physics body hangs below the head and the avatar torso is sized to reach the floor from this
// height, so changing this one value moves the viewpoint, the body collision and the torso fit
// together. Lower = a shorter monkey with the floor closer to your hands; higher = the opposite.
// (Hands are always the real controller positions; only the shared tracking origin is placed
// differently, so camera and both controllers stay 1:1 with each other.)
export const REST_HEAD_HEIGHT = 0.75;

export const LOCOMOTION = Object.freeze({
  // --- Virtual body (independent of the real room floor) ---
  // The body hangs below the head. The head sphere sits at head position and a
  // lower body sphere hangs `bodyDrop` below it, so the head rests roughly
  // bodyDrop + bodyRadius above the virtual floor when standing on it.
  headRadius: 0.16,
  bodyRadius: 0.2,
  bodyDrop: REST_HEAD_HEIGHT - 0.2, // head centre -> body sphere centre = REST_HEAD_HEIGHT - bodyRadius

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

const GLASS_TAP = 'AudioClips/Sfx/ogg/crystalorglasshandtap.ogg';

export const AUDIO = Object.freeze({
  masterVolume: 0.9,
  startupChime: 'AudioClips/Music/StartUpChime.ogg',
  // Tutorial background music: played only inside the tutorial map, looped, then stopped.
  tutorialMusic: 'AudioClips/Music/Tutorial.ogg',
  musicVolume: 0.3,
  musicFadeSeconds: 0.6,
  // Per-SURFACE sound overrides, keyed by collision box id. These surfaces ALWAYS play exactly this
  // clip: even a very gentle touch counts (no minimum speed), a hard hit never switches to a heavy
  // clip, and the generic material mapping below is not consulted. Only these two surfaces use it.
  surfaceOverrides: {
    windowW: { clip: GLASS_TAP, rate: 1.0, minVolume: 0.35 }, // main-room observation window pane
    mirrorPane: { clip: GLASS_TAP, rate: 1.0, minVolume: 0.35 }, // Hat Room mirror pane
  },
  overrideSurfaceCooldown: 0.3, // seconds: two hands on one pane at once make one sound, not a burst
  overrideHandCooldown: 0.12,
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
  // Distance from the tracked head (the eyes) down to the neck pivot. The eyes in the head
  // art are ~0.2 m above the neck pivot, so this keeps the drawn eyes at the player's eye level.
  neckBelowHead: 0.2,
  nameplateHeight: 0.62, // metres above the tracked head (clear of eyes and every hat)
  // If the arms look swapped when viewed from the front, flip this.
  swapSides: false,

  // --- Torso / floor contact (v0.2) ---
  // The torso plane is stretched vertically so the VISIBLE bottom of its art sits on the floor
  // when the physics body is resting. The visible bottom is measured from the PNG's alpha at
  // load time; this is only the fallback (torsoFront/torsoBack: opaque rows 146..251, so the
  // bottom edge is at pixel row 252).
  torsoVisibleBottomPx: 252,
  // How far (metres) the bottom of the torso art sinks INTO the floor. A tiny clip beats a gap.
  torsoFloorOffset: 0.02,
  torsoMaxStretch: 2.4,

  // --- Hand orientation (v0.2) ---
  // Extra tuning rotation (degrees, applied in the hand sprite's own axes after the base
  // sprite->grip mapping from rigmath.handSpriteBasis). Leave at 0 unless a controller's grip
  // pose is rotated differently from the WebXR convention.
  leftHandRotationOffsetDeg: { x: 0, y: 0, z: 0 },
  rightHandRotationOffsetDeg: { x: 0, y: 0, z: 0 },
  handOrientationSmoothing: 0, // 0 = raw controller rotation (lowest latency)

  // --- Eyes (v0.2). All values in ORIGINAL canvas pixels. ---
  // Measured from the artwork: each pupil may move inside its eye white by roughly
  // left dx -6..+2, dy -2..+1 and right dx -2..+6, dy -2..+1 relative to where the PNG draws it.
  // The pupil is moved on an ellipse (centre + radii) so corners never leave the eye.
  pupils: {
    left: { centre: { x: -3, y: -1 }, rx: 3, ry: 1 },
    right: { centre: { x: 3, y: -1 }, rx: 3, ry: 1 },
  },
  gazeMaxYawDeg: 35, // head yaw relative to the torso that maps to full sideways pupil travel
  gazeMaxPitchDeg: 30,
  gazeSmoothing: 10, // 1/seconds, higher = snappier pupils
  idleGazeAmount: 0.18, // small smooth wander so the eyes are never frozen (0 disables)
  torsoYawFollow: 2.5, // 1/seconds: how quickly the torso turns to follow the head
});

export const MIC = Object.freeze({
  fftSize: 1024,
  attackSeconds: 0.04, // smoothing when the level rises
  releaseSeconds: 0.14, // smoothing when the level falls
  // Adaptive noise floor: follows the quiet level down quickly and up slowly.
  noiseFloorStart: 0.008,
  noiseFloorMin: 0.002,
  noiseFloorMax: 0.06,
  noiseFloorDownPerSec: 1.5,
  noiseFloorUpPerSec: 0.25,
  // Thresholds are ABOVE the noise floor (RMS, 0..1 full scale).
  speechOn: 0.012, // mouth starts opening
  speechOff: 0.007, // mouth closes again (hysteresis)
  // Level (above floor) at which each talk mouth is used, smallest to largest opening.
  talkSteps: [0.012, 0.045, 0.09, 0.15],
  // Smallest to largest opening, judged from the artwork: Open2 = lips just parted, Open4 = wide
  // smile-open, Open1 = open with tongue, Open3 = tall open mouth. MouthClosed2/3/4 are not used.
  talkSequence: ['open2', 'open4', 'open1', 'open3'],
  talkHysteresis: 0.008,
  shoutOn: 0.28, // MouthOpenShout + eyes closed
  shoutOff: 0.2,
  shoutMinHold: 0.3, // seconds the shout face stays once triggered
  minDwell: 0.07, // seconds a talk mouth is held before it may change (anti-flicker)
});

export const MIRROR = Object.freeze({
  // The mirror is switched ON/OFF by a physical button beside it (no distance switching).
  defaultOn: true, // used only when nothing is saved yet
  textureSize: 512, // reflection render target (per eye pass reuses it)
  multisample: 0,
});

export const AVATAR_STORAGE_KEY = 'grilla.avatar.v1';
export const PLAYER_STORAGE_KEY = 'grilla.player.v1'; // saved player name
export const PROGRESS_STORAGE_KEY = 'grilla.progress.v1'; // { tutorialCompleted: boolean }
export const DEFAULT_PLAYER_NAME = 'gorill4';
export const NAME_MAX_LENGTH = 16;

export const HAT_ROOM = Object.freeze({
  width: 8, // x
  depth: 6, // z (south of the hub)
  doorWidth: 2.0,
  doorHeight: 2.6,
});
