// Persistent turning settings. Storage is injectable so the logic is testable in Node.

import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY, TURN_MODES } from './config.js';

const VALID_MODES = new Set(Object.values(TURN_MODES));

function safeStorage() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* storage blocked (private mode, sandboxed iframe) */ }
  return null;
}

export class Settings {
  constructor(storage = safeStorage()) {
    this.storage = storage;
    this.listeners = new Set();
    this.values = { ...DEFAULT_SETTINGS };
    this.fresh = true; // true when nothing was stored (first launch)
    this._load();
  }

  _load() {
    if (!this.storage) return;
    let raw = null;
    try { raw = this.storage.getItem(SETTINGS_STORAGE_KEY); } catch { return; }
    if (raw == null) return; // genuinely fresh: keep defaults, do not write anything yet
    try {
      const saved = JSON.parse(raw);
      this.fresh = false;
      if (VALID_MODES.has(saved.turnMode)) this.values.turnMode = saved.turnMode;
      if (Number.isFinite(saved.snapAngleDeg) && saved.snapAngleDeg > 0 && saved.snapAngleDeg <= 180) {
        this.values.snapAngleDeg = saved.snapAngleDeg;
      }
      if (Number.isFinite(saved.smoothSpeedDeg) && saved.smoothSpeedDeg > 0 && saved.smoothSpeedDeg <= 720) {
        this.values.smoothSpeedDeg = saved.smoothSpeedDeg;
      }
      if (saved.turnHand === 'left' || saved.turnHand === 'right') this.values.turnHand = saved.turnHand;
    } catch {
      // Corrupt entry: fall back to defaults in memory; it is replaced on the next change.
    }
  }

  get(key) { return this.values[key]; }

  set(key, value) {
    if (key === 'turnMode' && !VALID_MODES.has(value)) return false;
    if (this.values[key] === value) return false;
    this.values[key] = value;
    this._save();
    for (const fn of this.listeners) fn(key, value, this.values);
    return true;
  }

  _save() {
    if (!this.storage) return;
    try { this.storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.values)); } catch { /* quota/blocked */ }
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}
