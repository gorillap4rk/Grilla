// Asset URLs and a progress-tracking loader. Progress reflects real work: every
// registered task (a texture or audio file download+decode, or an initialisation step)
// counts once when it actually finishes.

import * as THREE from 'three';

const BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || './';

/** URL for a file under public/assets/, correct for dev, production and GitHub Pages subpaths. */
export const assetUrl = (path) => `${BASE}assets/${path}`;

export class LoadTracker {
  constructor() {
    this.tasks = [];
    this.done = 0;
    this.onProgress = () => {};
    this.missing = []; // exact paths that failed to load
  }

  get total() { return this.tasks.length; }
  get progress() { return this.total ? this.done / this.total : 1; }
  get currentLabel() { return this._label || ''; }

  /** `opts.after`: run this task only once every normal (download) task has finished. */
  add(label, fn, opts = {}) { this.tasks.push({ label, fn, after: !!opts.after }); }

  async _runTask(t) {
    try { await t.fn(); } catch (e) {
      console.error(`[Grilla] task failed: ${t.label}`, e);
    }
    this.done++;
    this._label = t.label;
    this.onProgress(this.progress, t.label);
  }

  /**
   * Download tasks run concurrently; `after` tasks (scene construction that needs the
   * downloads) then run in order. Progress advances only when a task really completes.
   */
  async runAll() {
    this.onProgress(0, 'Starting');
    await Promise.all(this.tasks.filter((t) => !t.after).map((t) => this._runTask(t)));
    for (const t of this.tasks.filter((x) => x.after)) await this._runTask(t);
  }
}

function placeholderTexture(path, w = 64, h = 64) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#ff00ff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#000'; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2);
  g.fillStyle = '#fff'; g.font = '8px monospace'; g.fillText('MISSING', 4, h / 2 + 3);
  const t = new THREE.CanvasTexture(c);
  t.userData.placeholderFor = path;
  pixelArtTexture(t);
  return t;
}

/** Crisp pixel art: nearest filtering, no mipmaps, sRGB. */
export function pixelArtTexture(tex) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 1;
  tex.needsUpdate = true;
  return tex;
}

export class Assets {
  constructor(tracker, audioContext) {
    this.tracker = tracker;
    this.audioContext = audioContext;
    this.textures = new Map();
    this.buffers = new Map();
    this.loader = new THREE.TextureLoader();
  }

  /** Register a texture to be loaded. `opts.pixelArt` (default true) applies nearest filtering. */
  texture(path, opts = {}) {
    this.tracker.add(`texture ${path}`, async () => {
      const url = assetUrl(path);
      try {
        const tex = await this.loader.loadAsync(url);
        if (opts.pixelArt !== false) pixelArtTexture(tex);
        else {
          // Detail texture (e.g. metal plate): smooth filtering with mipmaps.
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 4;
        }
        if (opts.repeat) {
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        }
        this.textures.set(path, tex);
      } catch (e) {
        console.error(`[Grilla] Missing or unreadable image: ${path} (${url})`);
        this.tracker.missing.push(path);
        this.textures.set(path, placeholderTexture(path));
      }
    });
  }

  /**
   * Register an audio file to be fetched and decoded. A failure leaves a silent gap.
   * `opts.onLoaded` runs as soon as the clip is decoded (used to play the startup chime
   * during loading rather than after it).
   */
  audio(path, opts = {}) {
    this.tracker.add(`audio ${path}`, async () => {
      const url = assetUrl(path);
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.arrayBuffer();
        const buf = await this.audioContext.decodeAudioData(data);
        this.buffers.set(path, buf);
        if (opts.onLoaded) opts.onLoaded();
      } catch (e) {
        console.error(`[Grilla] Missing or undecodable audio: ${path} (${url}): ${e && e.message ? e.message : e}`);
        this.tracker.missing.push(path);
      }
    });
  }

  tex(path) { return this.textures.get(path) || placeholderTexture(path); }
  buf(path) { return this.buffers.get(path) || null; }
}

/**
 * Lowest pixel row (exclusive edge) that is visibly opaque in a texture's image, measured from
 * its real alpha channel (rows with alpha >= 128, the same cut-off as the material's alphaTest).
 * Falls back to `fallback` if the pixels cannot be read.
 */
export function visibleBottomPx(tex, fallback) {
  try {
    const img = tex && tex.image;
    if (!img || !img.width || typeof document === 'undefined') return fallback;
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    for (let y = c.height - 1; y >= 0; y--) {
      for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] >= 128) return y + 1;
    }
  } catch { /* tainted or unsupported canvas */ }
  return fallback;
}
