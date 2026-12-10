// Local microphone LEVEL metering for the avatar's mouth. PRIVACY: this module never records,
// stores, uploads or streams audio, and the microphone is never connected to the speakers or any
// destination node. It only reads one loudness number per frame from an AnalyserNode.
// Capture starts only from an explicit user action and stops on disable / leaving VR.

import { MIC } from './config.js';

export class MicMeter {
  /**
   * @param {{ctx: AudioContext|null, unlock: ()=>boolean}} audio the game's single AudioSystem
   * @param {MediaDevices|undefined} media navigator.mediaDevices (injectable for tests)
   */
  constructor(audio, media = (typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined)) {
    this.audio = audio;
    this.media = media;
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.buffer = null;
    this.active = false;
    this.onChange = () => {}; // (active:boolean, message:string)
  }

  get supported() {
    return !!(this.media && this.media.getUserMedia);
  }

  /** Must be called from a user gesture (a click). Resolves { ok, message }. */
  async enable() {
    if (this.active) return { ok: true, message: 'Microphone is on.' };
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      return this._fail('The microphone needs a secure page (HTTPS). The game works without it.');
    }
    if (!this.supported) return this._fail('This browser has no microphone support. The game works without it.');
    if (!this.audio.unlock() || !this.audio.ctx) return this._fail('Audio is unavailable here, so the microphone cannot be used.');

    let stream;
    try {
      stream = await this.media.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
        video: false,
      });
    } catch (e) {
      const name = e && e.name;
      if (name === 'NotAllowedError' || name === 'SecurityError') return this._fail('Microphone permission was denied. The mouth will stay closed; everything else works.');
      if (name === 'NotFoundError' || name === 'OverconstrainedError') return this._fail('No microphone was found. The mouth will stay closed.');
      if (name === 'NotReadableError' || name === 'AbortError') return this._fail('The microphone is busy or unavailable. The mouth will stay closed.');
      return this._fail(`Could not start the microphone${e && e.message ? `: ${e.message}` : '.'}`);
    }

    const ctx = this.audio.ctx;
    try {
      this.stream = stream;
      this.source = ctx.createMediaStreamSource(stream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = MIC.fftSize;
      this.analyser.smoothingTimeConstant = 0;
      this.buffer = new Float32Array(this.analyser.fftSize);
      // Analysis only: source -> analyser. Deliberately NOT connected to ctx.destination.
      this.source.connect(this.analyser);
      for (const t of stream.getAudioTracks()) {
        t.addEventListener('ended', () => this.disable('The microphone was disconnected.'));
      }
    } catch (e) {
      this._release();
      return this._fail(`Could not analyse the microphone: ${e && e.message ? e.message : e}`);
    }
    this.active = true;
    const message = 'Microphone is on. It only animates your monkey\'s mouth and is never recorded or sent anywhere.';
    this.onChange(true, message);
    return { ok: true, message };
  }

  /** Stop capture and free every audio resource. */
  disable(message = 'Microphone is off.') {
    const was = this.active;
    this._release();
    this.active = false;
    if (was) this.onChange(false, message);
    return { ok: true, message };
  }

  _release() {
    try { if (this.source && this.analyser) this.source.disconnect(this.analyser); } catch { /* already gone */ }
    try { if (this.source) this.source.disconnect(); } catch { /* ignore */ }
    try { if (this.analyser) this.analyser.disconnect(); } catch { /* ignore */ }
    if (this.stream) {
      for (const t of this.stream.getTracks()) { try { t.stop(); } catch { /* ignore */ } }
    }
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.buffer = null;
  }

  _fail(message) {
    this.active = false;
    this.onChange(false, message);
    return { ok: false, message };
  }

  /** RMS loudness 0..1 of the latest audio block, or null when the microphone is off. */
  readLevel() {
    if (!this.active || !this.analyser) return null;
    this.analyser.getFloatTimeDomainData(this.buffer);
    let sum = 0;
    for (let i = 0; i < this.buffer.length; i++) sum += this.buffer[i] * this.buffer[i];
    return Math.sqrt(sum / this.buffer.length);
  }
}
