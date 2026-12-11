// Saved avatar look: equipped hat id (or none) and monkey hue (0..360, 0 = the original red).
// Same-browser, same-origin only (localStorage). Missing/invalid data falls back to no hat + red.
// This uses its own key, so the v0.1 turning settings are never touched.

import { AVATAR_STORAGE_KEY, MIRROR } from './config.js';

function safeStorage() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* blocked */ }
  return null;
}

export class AvatarStyle {
  /**
   * @param {string[]} validHatIds ids that may be loaded (anything else is ignored)
   * @param {Storage|null} storage injectable for tests
   */
  constructor(validHatIds, storage = safeStorage()) {
    this.validHatIds = new Set(validHatIds);
    this.storage = storage;
    this.hat = null; // hat id or null
    this.hue = 0; // degrees
    this.mirror = MIRROR.defaultOn; // Hat Room mirror ON/OFF (default ON on a fresh install)
    this.listeners = new Set();
    this._load();
  }

  _load() {
    if (!this.storage) return;
    let raw = null;
    try { raw = this.storage.getItem(AVATAR_STORAGE_KEY); } catch { return; }
    if (raw == null) return;
    try {
      const saved = JSON.parse(raw);
      if (saved && typeof saved.hat === 'string' && this.validHatIds.has(saved.hat)) this.hat = saved.hat;
      if (saved && Number.isFinite(saved.hue)) this.hue = AvatarStyle.normaliseHue(saved.hue);
      if (saved && typeof saved.mirror === 'boolean') this.mirror = saved.mirror;
    } catch { /* corrupt: keep defaults */ }
  }

  static normaliseHue(h) {
    const v = ((h % 360) + 360) % 360;
    return Math.round(v * 10) / 10;
  }

  _save() {
    if (!this.storage) return;
    try { this.storage.setItem(AVATAR_STORAGE_KEY, JSON.stringify({ hat: this.hat, hue: this.hue, mirror: this.mirror })); } catch { /* quota */ }
  }

  _emit() { for (const fn of this.listeners) fn(this); }

  /** Equip a hat by id, or null for none. Only one hat can ever be worn. */
  setHat(id) {
    const next = id && this.validHatIds.has(id) ? id : null;
    if (next === this.hat) return false;
    this.hat = next;
    this._save();
    this._emit();
    return true;
  }

  setHue(deg) {
    const next = AvatarStyle.normaliseHue(deg);
    if (next === this.hue) return false;
    this.hue = next;
    this._save();
    this._emit();
    return true;
  }

  setMirror(on) {
    const next = !!on;
    if (next === this.mirror) return false;
    this.mirror = next;
    this._save();
    this._emit();
    return true;
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}
