# GRILLA v0.5 (VR prototype)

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
3. Press **PLAY**, accept the VR prompt. Check: loading screen with `v0.5`, chime, dither reveal,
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
src/hatroom.js        Hat Room: hat tiles, hue slider, mirror + its ON/OFF button
src/mirror.js         LiveMirror: Reflector-based live mirror with manual ON/OFF and state restore
src/hatroomlogic.js   slider drag logic (pure, tested)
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
`Tutorial.ogg` (v0.5) is played only inside the tutorial map. Not shipped: `Lobby.ogg`, pickaxes.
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

---

# v0.3 (bug-fix update)

## 1. Viewpoint height and floor reach
**Root cause.** In v0.2 I fixed the torso gap by *stretching the torso art* down to the floor, but never
revisited where the viewpoint sits. The tracked head rested 0.95 m above the virtual floor
(`bodyDrop 0.75 + bodyRadius 0.2`), so (a) the eyes stayed high relative to the character, (b) the torso had to be
stretched x1.67 to bridge head-to-floor, putting the shoulders 0.62 m above the floor (more than the 0.55 m arm
without stretching), and (c) with the hand reach scale (x1.25) a hand had to be ~0.72 m below the head to touch the
floor. There was no duplicated camera offset or a separate controller offset: camera, controllers and the hand
collision points already share one tracking origin (the rig), and I did **not** touch the XR camera pose or any
controller pose.

**Fix.** One new calibration value, `REST_HEAD_HEIGHT` in `src/config.js` (now **0.75 m**), is the height of the
eyes above the virtual floor when the body rests. `bodyDrop` is derived from it, and the torso stretch, shoulder
heights, and floor contact all follow. The virtual floor never moves. Because the rig origin is the single transform
applied to the headset *and* both controllers (hands are measured relative to the head), they stay 1:1 with each
other. With 0.75: torso stretch drops from x1.67 to about x1.23, shoulders sit at about 0.45 m (reachable with an
unstretched arm), and a hand ~0.56 m below the head reaches the floor (unit-tested).
Tuning: lower `REST_HEAD_HEIGHT` = closer floor/shorter monkey; raise = the opposite. `LOCOMOTION.handDrop` and
`reachScale` remain the "hand reach" knobs (left unchanged). The Hat Room consoles were lowered to match.

## 2. Mirror
**Why the old mirror looked like a flat colour (honest diagnosis).** I cannot run the headset, so this is from
reading the code, not from reproducing it. (1) The reflection only rendered within 3.5 m of the mirror; everywhere
else (including most of the room from the doorway) a plain dark panel was shown, which reads as "a flat colour".
(2) When it did render, nothing checked or restored renderer state around the pass, and nothing reported whether
the pass really ran in VR, so a failing pass would silently show only the tint. The mirror was correctly oriented
(normal +X into the room) and used the official `Reflector`, so I did not find a wrong normal or unassigned texture.

**New behaviour.** The distance switching is gone. A physical **MIRROR: ON/OFF** button sits directly beside the
mirror (on the right as you face it), works with either hand, toggles once per contact (the hand must leave before it
can fire again), plays ButtonPress.ogg, and shows a lit border/label. The choice is saved (`grilla.avatar.v1`, key
`mirror`); a fresh install (or an older save without it) defaults to ON.
- ON: `Reflector` renders the scene from the reflected eye camera. In WebXR three.js draws the mirror once per eye with
  that eye's camera, so each eye gets its own reflection (2 passes/frame at 512x512). It hides itself during its own
  pass, clips at the mirror plane, and `mirror.js` captures and restores the render target, XR-enabled flag, shadow
  auto-update, scissor test and the eye viewport around every pass (in a `finally`).
- OFF: no pass runs, the render target is freed (`dispose()`), and a dark inactive panel is shown.
- The avatar is not hidden in first person (its planes sit behind the camera), so the reflection already includes the
  avatar, hat, hue, mouth, eyes and pupils; no special layer was needed.
- If the pass throws 3 times it switches itself off and the button says MIRROR ERROR (details in the console and in
  `window.grilla.hatRoom.mirror.stats`).
- WebGL context loss: three.js re-creates render targets when they are next used.

## Files changed in v0.3
`src/config.js` (REST_HEAD_HEIGHT, MIRROR), `src/character.js` (torso fit uses REST_HEAD_HEIGHT), `src/mirror.js` (new),
`src/hatroom.js` (mirror button, no distance gate, lower consoles), `src/hatroomlogic.js` (gate removed),
`src/avatarstyle.js` (mirror preference), `src/main.js` (mirror hook), tests (`hand`, `locomotion`, `avatar`,
`hatroom`, `touch`), this README, `package.json`.

## What was tested
**Actually run (Node, `npm test`, 91 tests):** floor reach with the real locomotion solver (either hand, standing
head), torso stretch and shoulder/arm numbers with the new height, one-value calibration, mirror preference
defaults/persistence (fresh = ON, old saves load, hat/hue saves keep it), plus all earlier tests.
**Not run (needs three.js, a GPU, a browser or a headset):** the mirror reflection itself, the per-eye passes, the
button on screen, and how the new height *feels*. Nothing is verified on Quest 2/3/3S or PCVR.

## Quest Browser checks
1. Push to GitHub; wait for the Action to go green; open the site in Quest Browser; press PLAY.
2. Stand naturally. Lower each hand toward the floor: it should reach comfortably without crouching. Push off with
   each hand and both together. Look down: torso, arms and hands should look proportionate.
3. Walk through the south doorway into the Hat Room. The mirror should show your monkey live (move, turn, talk,
   shout, change hat/colour). Touch **MIRROR: ON/OFF** beside it: it should switch off (dark panel) and back on, once
   per touch. Leave the page and come back: the state should be remembered.
4. If the mirror is blank in VR, open the browser console (remote debugging) and run
   `grilla.hatRoom.mirror.stats` - `renders` should rise about 2 per frame while ON; tell me `errors`/`error`.
5. If the height still feels off, change `REST_HEAD_HEIGHT` in `src/config.js` (try 0.70 or 0.80) and rebuild.

---

# v0.4 (mirror repair)

**Root cause (confirmed in the code):** the v0.3 mirror "frame" was one solid box, `BoxGeometry(0.06, mh+0.16, mw+0.16)`,
centred at `x0 + 0.03` (so it spanned `x0 .. x0+0.06` and covered the whole mirror area), while the reflector plane was
placed at `x0 + 0.05`, i.e. *inside* the box, behind its front face. The orange/brown rectangle in the Quest screenshot is
that box. My v0.3 diagnosis (distance gating) was incomplete: the frame bug was mine and would have hidden the mirror
regardless of whether the reflection pass worked.

**Fix:** the box is replaced by four separate rails (left, right, top, bottom) that surround an open aperture
(`mirrorFrameLayout` in `src/hatroomlogic.js`), and the reflector plane now stands 1.5 cm in front of the rails' front face
(`x0 + 0.075`), so no mesh can cover it and there is no z-fighting. Unit tests check that no rail overlaps the aperture, that
every rail is behind the reflector and inside the wall, and that the rails fully enclose the opening. The OFF placeholder is a
child of the same plane and is hidden while ON. The ON/OFF button, saved state and `LiveMirror` pass/state-restore are unchanged.
A failed reflection still shows `MIRROR ERROR` on the button instead of ON (and logs to the console).

**Files changed:** `src/hatroom.js`, `src/hatroomlogic.js`, `tests/hatroom.test.js`, `src/config.js` (version), `package.json`, README.

**Verified:** `node --test` 92/92 pass (node syntax checks of every module pass).
**NOT verified (the sandbox has no network, so three.js and Vite cannot be installed here):** `npm run build`, any browser render,
and any Quest/PCVR run. The reflection pass itself (Reflector per-eye rendering, render-target sampling, both eyes) has
still never been executed by me. After pushing, the GitHub Action runs `npm test` and `vite build`; then in Quest Browser check the
mirror. If it shows a reflection, the frame was the whole problem. If not, run `grilla.hatRoom.mirror.stats` in the console:
`renders` should rise ~2/frame while you look at the mirror, `errors` should stay 0; send me those numbers.

---

# v0.5 (glass sounds, computer + name, tutorial, bigger map, Christmas)

**Glass contact sounds.** The Hat Room mirror pane (collision id `mirrorPane`, a real hand-contact surface behind the reflection)
and the hub observation window (`windowW`) always play only `crystalorglasshandtap.ogg`: gentle touches trigger it, hard hits never play
HugeCrystalHit, one sound per fresh contact, two hands debounced. Implemented as `AUDIO.surfaceOverrides` (config.js) applied first in
`ImpactGate.check`; generic glass mapping is unchanged and the mirror ON/OFF button still uses ButtonPress.ogg.

**Computer + keyboard (main map, hub north wall).** The screen has an editable NAME section (default `gorill4`) and a locked ROOM CODE
section ("MULTIPLAYER NOT AVAILABLE / COMING SOON", no networking). A big physical keyboard lies on the floor in front of it
(A-Z, 0-9, `_`, SHIFT = one capital, BACKSPACE, CLEAR, ENTER/SAVE; no SPACE). Names are 1-16 letters/digits/underscore. Keys are
interaction boxes only (never in the collision world), depress when pressed, play ButtonPress.ogg, and a hand must leave a key before
pressing it again. Saved in `localStorage` key `grilla.player.v1` (falls back to `gorill4` if invalid). Above the head a camera-facing
**nameplate sprite** (the only billboarded object) updates immediately on save.

**Mic-off mouth.** `MouthClosed4.png` is shown whenever the mic is disabled/denied/unsupported/unavailable or you left VR; mic on and silent
= `MouthClosed.png`; talking = Open1-4; shout = MouthOpenShout + closed eyes. Switches immediately when the mic is toggled. Preloaded.

**Main map expansion.** From the hub's new east doorway: maintenance corridor -> storage room (shelves, barrels, mezzanine) -> north
passage -> machinery chamber (9 m high: pillars, ledges, catwalk, double-wall chimney climb to a high platform) and a south passage -> pump
room (tanks, catwalk). Everything solid is defined in `src/facilitylayout.js`, has a material id, and is covered by tests (doors clear,
a body sphere can walk every route, no trapping). Hat Room, mirror, window and computer are unchanged in purpose.

**Tutorial (first time only).** Pink original course: low ledge -> double-wall climb -> stairs -> top platform with an exit hole. Falling into the
hole (a dedicated latching volume) stops input and the music, shows a black loading screen with real progress (no startup chime), builds
and switches to the main map (velocity/contacts reset, spawn at the main spawn, hat/hue/turn/name kept), reveals through the dither, and only then
sets `tutorialCompleted` in `grilla.progress.v1`. Quitting early leaves it false. There is no replay or reset in the game.

**Audio timing.** `Tutorial.ogg` loops only in the tutorial, starting after the reveal, and stops on exit/VR end. The startup-chime
dissolve waits for BOTH the scene being ready and the chime's real `onended` (with a safety net so a missing chime cannot hang).

**Christmas.** Every map: string lights, wreaths, garlands, a decorated tree, gifts, signs; light snow outside the hub window. Procedural
geometry only, merged by colour, no collision, no music; keep-clear volumes are unit tested.

**New files:** `batch.js, mapvisuals.js, facilitylayout.js, tutoriallayout.js, tutorialmap.js, mapmanager.js, progression.js, revealgate.js,
playeridentity.js, keyboardlogic.js, terminal.js, nameplate.js, decorplan.js, christmas.js`, tests `maps/terminal/release`.
Heavily changed: `environment.js, hatroom.js, main.js, character.js, audio.js, impactgate.js, locomotion.js, face.js, config.js`.

**Verified here:** `node --test` (138 pure-logic tests) pass; syntax checks of every module pass.
**NOT verified:** `npm run build` / `npm run preview` (no network in the authoring sandbox, so Vite and Three.js could not be installed), any
browser render, and any Quest/PCVR run. The first real build will be the GitHub Action. The map manager, the transition, the
merged geometry, nameplate sprite, floor keyboard, snow, and the per-eye mirror have never been executed in a renderer.

**Quest checklist:** (1) fresh storage: tutorial first, pink, music plays after the reveal; (2) ledge, double-wall climb, stairs; (3) drop in the
hole: black loading, no chime, main hub, music gone; (4) reload: goes straight to the hub with the chime, and the dissolve starts after the chime ends;
(5) type a name on the floor keyboard, ENTER/SAVE, nameplate changes; (6) mouth: mic off = MouthClosed4, on = MouthClosed; (7) mirror and window taps
play the glass tap only; (8) walk through corridor, storage, machinery and pump rooms; (9) decorations don't block anything; check frame rate
(if low, reduce lights in `environment.js`); (10) `grilla.hatRoom.mirror.stats` renders ~2/frame.
Known risk: walking hands over the floor keyboard can press keys by accident.
