// Reading WebXR controller input. Everything here works from XRInputSource objects
// (session.inputSources); navigator.getGamepads() is deliberately never used, so an
// unrelated desktop gamepad cannot be mistaken for a VR controller.

/**
 * Primary thumbstick of an XRInputSource, or null when unavailable.
 * - 'xr-standard' mapping: axes[0],[1] are the (usually placeholder) touchpad axes and
 *   axes[2],[3] are the thumbstick, per the WebXR Gamepads Module.
 * - Other mappings: fall back to axes[2],[3] when four axes exist (the common
 *   layout); with only two axes assume they are the thumbstick. This is a
 *   deliberate fallback, not a guarantee for every PCVR controller.
 * @returns {{x:number,y:number,source:string}|null}
 */
export function readThumbstick(inputSource) {
  const gp = inputSource && inputSource.gamepad;
  if (!gp || !gp.axes) return null;
  const axes = gp.axes;
  let x;
  let y;
  let source;
  if (gp.mapping === 'xr-standard') {
    if (axes.length < 4) return null; // no thumbstick on this controller
    x = axes[2];
    y = axes[3];
    source = 'xr-standard';
  } else if (axes.length >= 4) {
    x = axes[2];
    y = axes[3];
    source = 'fallback-axes-2-3';
  } else if (axes.length >= 2) {
    x = axes[0];
    y = axes[1];
    source = 'fallback-axes-0-1';
  } else {
    return null;
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y, source };
}

/** Find the input source for a hand ('left' | 'right') that has a gamepad. */
export function findSource(inputSources, handedness) {
  if (!inputSources) return null;
  for (const s of inputSources) {
    if (s.handedness === handedness && s.gamepad) return s;
  }
  return null;
}

/** Horizontal axis of the chosen turning hand's thumbstick (0 when missing). */
export function turnAxis(inputSources, hand) {
  const src = findSource(inputSources, hand);
  const stick = src ? readThumbstick(src) : null;
  return stick ? stick.x : 0;
}
