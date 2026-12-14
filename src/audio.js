// WebAudio: startup chime (once per startup, with a completion promise), UI button sound, material
// contact sounds, and the tutorial music. Only the clips named in config.js are ever played.
// Lobby.ogg is not shipped and never referenced. The only music is Tutorial.ogg, in the tutorial.

import { AUDIO } from './config.js';
import { ImpactGate } from './impactgate.js';

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.assets = null;
    this.gate = new ImpactGate();
    this.active = 0;
    this.startupPlayed = false;
    this.startupPromise = null;
    this.music = null; // { src, gain, path }
  }

  /** Create/resume the AudioContext. Call synchronously from the Play button's click handler. */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = AUDIO.masterVolume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  }

  attach(assets) { this.assets = assets; }

  _play(path, { volume = 1, rate = 1, onEnded = null } = {}) {
    if (!this.ctx || !this.assets) return false;
    const buf = this.assets.buf(path);
    if (!buf) return false;
    if (this.active >= AUDIO.maxSimultaneous) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(this.master);
    this.active++;
    src.onended = () => { this.active--; src.disconnect(); g.disconnect(); if (onEnded) onEnded(); };
    src.start();
    return true;
  }

  /**
   * Startup chime: plays at most once per startup sequence, never loops. Returns a Promise that
   * resolves when the chime has REALLY finished (AudioBufferSourceNode.onended): true if it played,
   * false if it could not (no audio, missing/undecodable file, or the watchdog below fired), so
   * loading can never be left waiting forever. Calling it again returns the same promise.
   */
  playStartup() {
    if (this.startupPromise) return this.startupPromise;
    this.startupPlayed = true;
    this.startupPromise = new Promise((resolve) => {
      const buf = this.assets && this.assets.buf(AUDIO.startupChime);
      if (!this.ctx || !buf) {
        console.warn('[Grilla] startup chime unavailable; not waiting for it');
        resolve(false);
        return;
      }
      let done = false;
      let timer = null;
      const finish = (ok) => { if (done) return; done = true; if (timer) clearTimeout(timer); resolve(ok); };
      const started = this._play(AUDIO.startupChime, { volume: 1, onEnded: () => finish(true) });
      if (!started) { finish(false); return; }
      // Watchdog only for a context the browser keeps suspended (onended would never fire). It is
      // clip length plus a margin, not a substitute for the real end event.
      timer = setTimeout(() => { console.warn('[Grilla] startup chime end event never arrived'); finish(false); }, (buf.duration + 1.5) * 1000);
    });
    return this.startupPromise;
  }

  /** Allow the chime again for a fresh startup sequence (re-entering VR). */
  resetStartup() { this.startupPlayed = false; this.startupPromise = null; }

  // ---- tutorial music (the only music in the game) ----------------------------------------

  get musicPlaying() { return !!this.music; }

  /** Loop a music clip. Returns false (and plays nothing) if it is not loaded. */
  startMusic(path = AUDIO.tutorialMusic, { volume = AUDIO.musicVolume } = {}) {
    if (!this.ctx || !this.assets) return false;
    const buf = this.assets.buf(path);
    if (!buf) { console.warn('[Grilla] music not loaded:', path); return false; }
    if (this.music) this.stopMusic({ fade: 0 });
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(this.master);
    src.start();
    this.music = { src, gain, path };
    return true;
  }

  /**
   * Stop the music (optionally with a short fade). Returns a Promise that resolves once it is
   * actually stopped, so callers can wait before starting the next map.
   */
  stopMusic({ fade = AUDIO.musicFadeSeconds } = {}) {
    const m = this.music;
    if (!m) return Promise.resolve();
    this.music = null;
    return new Promise((resolve) => {
      const cleanup = () => { try { m.src.disconnect(); m.gain.disconnect(); } catch { /* ignore */ } resolve(); };
      m.src.onended = cleanup;
      try {
        if (fade > 0 && this.ctx) {
          const t = this.ctx.currentTime;
          m.gain.gain.cancelScheduledValues(t);
          m.gain.gain.setValueAtTime(m.gain.gain.value, t);
          m.gain.gain.linearRampToValueAtTime(0, t + fade);
          m.src.stop(t + fade + 0.02);
        } else {
          m.src.stop();
        }
      } catch { cleanup(); }
    });
  }

  playButton() { this._play(AUDIO.buttonPress, { volume: 1 }); }

  /** Hand-vs-surface impact from the locomotion solver. */
  handleImpact(impact) {
    if (!this.ctx) return;
    const r = this.gate.check(impact, this.ctx.currentTime);
    if (r) this._play(r.clip, { volume: r.volume, rate: r.rate });
  }

  /** Every audio path the game needs (registered with the loader so progress is real). */
  static requiredClips() {
    const set = new Set([AUDIO.startupChime, AUDIO.buttonPress]);
    for (const m of Object.values(AUDIO.materials)) {
      set.add(m.clip);
      if (m.heavyClip) set.add(m.heavyClip);
    }
    return [...set];
  }
}
