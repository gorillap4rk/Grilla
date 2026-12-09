// WebAudio: startup chime (once per startup), UI button sound, and material contact sounds.
// Only the clips named in config.js are ever played. Lobby.ogg and Tutorial.ogg are not
// shipped in public/assets and are never referenced; there is no music of any kind.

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

  _play(path, { volume = 1, rate = 1 } = {}) {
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
    src.onended = () => { this.active--; src.disconnect(); g.disconnect(); };
    src.start();
    return true;
  }

  /** Startup chime: plays exactly once per call sequence, never loops. */
  playStartup() {
    if (this.startupPlayed) return;
    this.startupPlayed = true;
    this._play(AUDIO.startupChime, { volume: 1 });
  }

  /** Allow the chime again for a fresh startup sequence (re-entering VR). */
  resetStartup() { this.startupPlayed = false; }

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
