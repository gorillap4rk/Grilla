# GRILLA v0.2 (VR prototype)

A Gorilla Tag-inspired, VR-only fan game prototype that runs in the browser with
WebXR. Built with HTML, CSS, JavaScript, Three.js and Vite. No backend, no Unity.

> **Honest status:** the physics, turning, touch-panel and audio logic are covered by
> automated tests (`npm test`). The Three.js/WebXR rendering layer was written without being
> able to install Three.js or open a headset in the authoring environment, so it has
> **not been run in a browser or on any headset**. Expect to tune and possibly fix things
> on first run. See "Not tested / incomplete" at the bottom.

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173 (also served on your LAN)
npm test           # unit tests for locomotion, turning, panel touch, audio gating, rig maths
```
WebXR needs a secure context: `localhost` counts, a LAN IP over plain HTTP does not.

## Meta Quest Browser
1. Easiest: deploy to GitHub Pages (below) and open the HTTPS URL in Quest Browser.
2. Or dev over USB: enable Developer Mode, connect the headset, run
   `adb reverse tcp:5173 tcp:5173`, then open `http://localhost:5173` in Quest Browser.
3. Press **PLAY**, accept the VR prompt. Check: loading screen with `v0.2`, chime, dither reveal,
   then push off the floor/walls with your hands. Right thumbstick left/right = snap turn (45 deg).
4. Walk your hands to the green TURNING SETTINGS panel in front of the spawn and touch a button.

## PCVR
Use a Chromium-based desktop browser with a working OpenXR runtime (SteamVR or the Oculus
app set as active OpenXR runtime), open `http://localhost:5173`, press PLAY. Meta Quest Link
and SteamVR headsets work the same way. The page is VR-only; a plain desktop window only shows
the launcher.

## Build and deploy to GitHub Pages
`vite.config.js` uses a relative base (`./`), so the build works from any repo subpath.
```bash
npm run build      # outputs dist/
npm run preview    # test the production build locally
```
- Automatic: push to `main`; `.github/workflows/deploy.yml` builds and publishes. In the repo,
  set Settings > Pages > Source = "GitHub Actions".
- Manual: publish the contents of `dist/` (for example to a `gh-pages` branch).
- To pin the base instead: `GRILLA_BASE=/your-repo/ npm run build`.

## Project layout
```
index.html            launcher page (blocky pixel style)
src/main.js           startup, WebXR entry, loading flow, frame loop
src/xr.js             support check, session lifecycle, head/grip pose sampling
src/input.js          XRInputSource thumbstick reading (xr-standard axes 2,3)
src/locomotion.js     arm locomotion physics (pure maths, tested)
src/collision.js      AABB world, sphere queries, swept hand test
src/turning.js        No Turn / Snap (default) / Smooth, pure logic
src/settings.js       persisted turning settings (localStorage)
src/touch.js          physical button touch detection (separate from locomotion)
src/panel.js          the wall-mounted turning settings console
src/environment.js    small spawn hub, materials, collision boxes
src/character.js      flat 2D PNG monkey rig (torso stretch, grip-oriented hands, face, hats, hue)
src/face.js           mic level -> mouth/shout state, head pose -> pupils (pure, tested)
src/mic.js            local microphone level meter (never recorded/played/sent)
src/hue.js            red-fill-only hue shift (shader patch + tested JS replica)
src/avatarstyle.js    saved hat + hue (localStorage, own key)
src/hats.js           the free hat list
src/hatroom.js        Hat Room: hat tiles, hue slider, mirror
src/hatroomlogic.js   slider drag + mirror distance hysteresis (pure, tested)
src/micswitch.js      hub wall switch that turns the mic OFF
src/rigmath.js        rig pivot / arm solver maths (tested)
src/audio.js          WebAudio, startup chime, button + material sounds
src/impactgate.js     contact-sound gating (tested)
src/loading.js        VR loading screen + Bayer-dither dissolve shader
src/assets.js         asset URLs, texture/audio loading with real progress, placeholders
src/config.js         every tunable value
public/assets/        supplied images and sounds (see below)
tests/                node:test suites
```

## Tuning
Everything is in `src/config.js`: `LOCOMOTION` (reach scale/drop, body height via `bodyDrop`,
friction, launch multiplier, speeds), `TURNING`, `MATERIALS`, `AUDIO`, `PANEL`, `CHARACTER`
(pixel scale and every joint pivot in original canvas pixels, `swapSides`).

## Assets
Copied from `GrillaAssetsSorted.zip` unchanged: `GrillaIcon.png`, the monkey rig layers
(body, head, eyes, nostrils, mouths), `StartUpChime.ogg` and the five SFX in `Sfx/ogg/`.
Not shipped: `Lobby.ogg`, `Tutorial.ogg` (never played), pickaxes.
**Derived:** `metal_plate.png` is a 2048x2048 16-bit grayscale image; the game uses
`metal_plate_512.png`, an 8-bit, contrast-normalised 512x512 copy (it looks like a tileable
diamond plate) to keep Quest memory low. It is the floor texture.

## Behaviour notes and assumptions
- Locomotion follows the principles of Another-Axiom/GorillaLocomotion (hand contact moves the
  body opposite to hand motion; averaged displacement becomes launch velocity). It is a fresh
  JS implementation, no Unity code copied.
- The virtual floor is independent of the real room: the body hangs `bodyDrop` below the head
  and hands use a reach adjustment, so you never need to touch your real floor.
- The panel is a console stood off the wall on brackets, and its buttons live in a separate
  interaction list, so pressing them never creates a locomotion impulse.
- Arms: the "Left" art follows the left controller. Because the art is flat, the arm planes are
  oriented from the arm direction and world-up only (no billboarding), so one side of the flat
  art may look mirrored. If arms look swapped, set `CHARACTER.swapSides` in `config.js`.
- Material sounds: file names are only clues and the clips were **not auditioned**. The mapping
  is in `AUDIO.materials`: concrete and metal use `ConcreteHit.ogg` (metal pitched up), rock
  uses `grassrockhandtap.ogg`, glass uses `crystalorglasshandtap.ogg` (and `HugeCrystalHit.ogg`
  only for hard glass impacts). Change them freely.

## Not tested / incomplete
- Nothing has been run on a Quest, PCVR headset, or in a browser. `npm install`, `vite build`
  and the Three.js scene code were not executed by the author of this code.
- Locomotion constants (reach, body height, launch strength, friction) are starting guesses;
  expect to tune them by feel.
- The dither dissolve shader and loading screen are untested in stereo rendering.
- Sound-to-material mapping has not been listened to.
- No keyboard/mouse mode, pickaxes, multiplayer, accounts, shops or extra maps (out of scope).
- Hand-tracking (no controllers) input is not supported; controllers are required.

---

# What is new in v0.2

## Changes
1. **Torso height**: the torso plane is stretched vertically about the neck so the *visible* bottom of the art
   (measured from the PNG's alpha at load time, row 252 for both torso images) meets the virtual floor when you
   rest, sinking `CHARACTER.torsoFloorOffset` (0.02 m) into it. `neckBelowHead` is now 0.2 (the drawn eyes sit at
   your real eye height). Physics, floor height and locomotion are untouched; the stretch is purely visual.
2. **Hands follow wrist rotation**: sprites use the `gripSpace` orientation (not the target ray), mapped to the
   art with `rigmath.handSpriteBasis` (fingers along grip -Z, thumbs inward, palm plane = hand plane). The physics
   contact point is unchanged; the wrist is placed so the hand centre stays on it. LeftHand.png is used for the
   left hand and RightHand.png for the right (no mirroring). Not billboarded. If your controller's grip is rotated
   differently, tune `leftHandRotationOffsetDeg` / `rightHandRotationOffsetDeg` (degrees, x/y/z, in the sprite's axes).
3. **Mic-driven mouth**: a launcher button enables the mic (the browser asks permission). Level only: an
   `AnalyserNode` is read for RMS; audio is never recorded, stored, sent, or connected to the speakers. A red
   "MIC ON" indicator shows on the launcher and as a small badge in VR; the hub has a wall switch that turns it off,
   the launcher button disables it, and it is switched off automatically when you leave VR. Silence = MouthClosed,
   speech = MouthOpen1-4 (by loudness), shouting = MouthOpenShout. Denied / missing / unsupported mic = game still
   works with a closed mouth and a status message.
4. **Eyes**: BothEyesPupilLess plus independent left/right pupils moved in whole pixels inside the eye whites (the
   allowed range was measured from the PNGs and is unit-tested). Gaze comes from head pose relative to a smoothly
   lagging torso (not eye tracking), plus a tiny idle wander. On a shout, BothEyesClosed replaces eyes and pupils
   on the same frame the shout mouth appears. The random blink still exists.
5. **Hat Room** (south of the hub, through a new doorway): 7 free hats + NO HAT, touch tiles (either hand,
   ButtonPress.ogg, debounced, one hat at a time, selected tile lit). Paired hats use Front on the front and Back on
   the back; single-image hats are mirrored for the back view.
6. **Monkey colour slider** (hand-drag, 0-360 degrees, starts at the original red, with a colour preview): only the
   red fill of torso, head, arms and hands is recoloured (shader mask); black outlines, alpha, belly/face, eyes and
   hats are unchanged.
7. **Mirror**: a real planar reflection (three.js `Reflector`, rendered per eye so it is stereo-correct). It renders
   only within 3.5 m and stops beyond 4.5 m (hysteresis); when off, a dark placeholder is shown. 512x512 target.
8. **Persistence**: hat id and hue are saved to `localStorage` key `grilla.avatar.v1` and applied before gameplay. The
   turning setting uses its own key and is untouched. Missing/corrupt data falls back to no hat + red.

## New settings (`src/config.js`)
- `CHARACTER`: `torsoFloorOffset`, `torsoVisibleBottomPx` (fallback), `torsoMaxStretch`, `neckBelowHead`,
  `leftHandRotationOffsetDeg`, `rightHandRotationOffsetDeg`, `handOrientationSmoothing`, `pupils` (per-eye centre and
  radii), `gazeMaxYawDeg`, `gazeMaxPitchDeg`, `gazeSmoothing`, `idleGazeAmount`, `torsoYawFollow`.
- `MIC`: `fftSize`, `attackSeconds`, `releaseSeconds`, noise-floor values, `speechOn/Off`, `talkSteps`,
  `talkSequence`, `talkHysteresis`, `shoutOn/Off`, `shoutMinHold`, `minDwell`.
- `MIRROR`: `enterDistance` (3.5), `exitDistance` (4.5), `textureSize` (512), `multisample`.
- `HAT_ROOM`: `width`, `depth`, `doorWidth`, `doorHeight`.

## What was tested, and where
**Automated, in Node (`npm test`, 86 tests):** hand sprite basis (fingers along -Z, thumbs inward, rolls with the
wrist), torso stretch maths, the real torso PNGs' bottom row, mouth state machine (silence, noise-floor calibration,
speech steps, shout, no flicker, shared mouth/eyes state), pupil offsets checked against the real eye PNGs,
mic privacy behaviour with fake audio objects (never connected to the destination, tracks stopped on disable,
denied/missing/unsupported handled), slider drag, mirror hysteresis, avatar persistence, hat files and bounding boxes,
hue replica (red shifts, everything else unchanged).

**Not run anywhere by the author:** anything that needs Three.js, a GPU, a browser or a headset. That includes the
scene/shader code (hue shader patch, hat planes, torso stretch on screen), the `Reflector` mirror, WebXR grip
orientation, Quest/PCVR behaviour, and real microphone input. The GitHub Action will at least build it (`vite build`),
which would surface import-path mistakes (for example `three/addons/objects/Reflector.js`).
**Nothing in v0.2 has been verified on Quest 2/3/3S or PCVR.**

## Known limitations / things to check first
- Mirror in VR: `Reflector` renders a reflection per eye via `onBeforeRender`, which is the standard stereo-correct
  approach, but it has not been verified on a headset. If it looks wrong in one eye, or costs too much on Quest, set
  `MIRROR.textureSize` lower or tell me what you see.
- Hand art orientation assumes the standard WebXR grip convention (-Z along the fingers, +Y out of the back of the
  hand). Controllers differ; use the rotation offsets to correct.
- Hue slider: values within 18 degrees of pure red with strong saturation are treated as "the red fill".
- The grip pose is the controller, not tracked fingers; hand tracking (no controllers) is not supported.
- Mic access in VR: browsers only grant it from a click on the launcher page, so enable it *before* pressing PLAY.
  The in-world switch can only turn it off.
- Gaze is approximated from head vs torso direction and idle motion, so it will not follow your real eyes.
- Sound-to-material mapping from v0.1 remains unauditioned.

## How to test v0.2
- **Mic permission**: on the launcher click ENABLE MICROPHONE, accept the browser prompt; the red MIC ON indicator
  appears. Deny it instead: you should see a message and the game still starts. Click again to disable; the browser's
  mic indicator should go away.
- **Facial animation**: enter VR with the mic on, stay quiet (closed mouth), talk (mouth opens by loudness), shout
  (shout mouth + closed eyes), then go quiet. Look in a mirror (see below) to see it. Look left/right/up/down: pupils move.
- **Hand orientation**: look at your hands; roll, pitch and yaw your wrists. Thumbs should point inward. Palm-up
  shows the same art from the other side.
- **Torso gap**: rest on the floor and look at the mirror or down: the torso's visible bottom should meet the floor.
- **Hat Room**: from the spawn walk through the doorway in the south wall. Touch a hat tile with either hand
  (ButtonPress sound, tile lit, hat appears; wearing another replaces it; NO HAT removes it).
- **Saved cosmetics**: pick a hat and colour, leave VR, reload the page, press PLAY: they should be applied at spawn.
- **Mirror**: stand within about 3.5 m of the west wall mirror to see your reflection (hat, colour, mouth, eyes, arms);
  walk beyond about 4.5 m and it turns into a dark panel.
