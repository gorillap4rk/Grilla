// WebXR session lifecycle and pose sampling.

export async function checkVRSupport() {
  if (typeof navigator === 'undefined' || !navigator.xr) {
    return { ok: false, reason: 'This browser does not expose WebXR (navigator.xr is missing). Use Meta Quest Browser, or a desktop Chromium-based browser with a VR runtime.' };
  }
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return { ok: false, reason: 'WebXR needs a secure context. Open the site over HTTPS (or localhost).' };
  }
  try {
    const supported = await navigator.xr.isSessionSupported('immersive-vr');
    if (!supported) return { ok: false, reason: 'Immersive VR is not supported here. Connect a headset/runtime and use a WebXR-capable browser.' };
    return { ok: true, reason: '' };
  } catch (e) {
    return { ok: false, reason: `WebXR support check failed: ${e && e.message ? e.message : e}` };
  }
}

/**
 * Must be called synchronously from the Play button's click handler so the browser
 * accepts the user activation. Resolves to an XRSession.
 */
export function requestImmersiveSession() {
  // local-floor is requested as optional so runtimes without it still start; the game
  // has its own virtual floor and never depends on the real one.
  return navigator.xr.requestSession('immersive-vr', {
    optionalFeatures: ['local-floor', 'bounded-floor'],
  });
}

export class XRSessionManager {
  constructor(renderer) {
    this.renderer = renderer;
    this.session = null;
    this.onEnd = () => {};
    this.onSourcesChanged = () => {};
    this._endHandler = this._handleEnd.bind(this);
    this._sourcesHandler = (e) => this.onSourcesChanged(e);
  }

  async start(session) {
    this.session = session;
    session.addEventListener('end', this._endHandler);
    session.addEventListener('inputsourceschange', this._sourcesHandler);
    const space = session.enabledFeatures && session.enabledFeatures.includes('local-floor') ? 'local-floor' : 'local';
    this.renderer.xr.setReferenceSpaceType(space);
    this.referenceSpaceType = space;
    await this.renderer.xr.setSession(session);
  }

  get inputSources() {
    return this.session ? this.session.inputSources : [];
  }

  _handleEnd() {
    const s = this.session;
    if (s) {
      s.removeEventListener('end', this._endHandler);
      s.removeEventListener('inputsourceschange', this._sourcesHandler);
    }
    this.session = null;
    this.onEnd();
  }

  async end() {
    if (this.session) {
      try { await this.session.end(); } catch { /* already ended */ }
    }
  }

  /**
   * Sample head and both grip poses in tracking space (not affected by the rig
   * transform). Returns null entries for missing/untracked parts.
   */
  samplePoses(frame) {
    const out = { head: null, hands: [null, null], handQuats: [null, null] };
    const space = this.renderer.xr.getReferenceSpace();
    if (!frame || !space) return out;

    const viewer = frame.getViewerPose(space);
    if (viewer) {
      const p = viewer.transform.position;
      out.head = { x: p.x, y: p.y, z: p.z };
      const o = viewer.transform.orientation;
      out.headQuat = { x: o.x, y: o.y, z: o.z, w: o.w };
    }
    for (const src of this.inputSources) {
      const idx = src.handedness === 'left' ? 0 : src.handedness === 'right' ? 1 : -1;
      if (idx < 0 || !src.gripSpace) continue;
      const pose = frame.getPose(src.gripSpace, space);
      if (pose) {
        const p = pose.transform.position;
        out.hands[idx] = { x: p.x, y: p.y, z: p.z };
        // Orientation of the controller GRIP (the hand/wrist), not the target ray.
        const o = pose.transform.orientation;
        out.handQuats[idx] = { x: o.x, y: o.y, z: o.z, w: o.w };
      }
    }
    return out;
  }
}
