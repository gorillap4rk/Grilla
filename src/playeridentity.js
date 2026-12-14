// Saved player name + the keyboard editing buffer. Own storage key; never touches the avatar,
// turning or progression keys. Names are 1-16 characters: letters, digits and underscore.

import { PLAYER_STORAGE_KEY, DEFAULT_PLAYER_NAME, NAME_MAX_LENGTH } from './config.js';

const NAME_RE = /^[A-Za-z0-9_]+$/;

export function validateName(name) {
  if (typeof name !== 'string' || name.length === 0) return { ok: false, reason: 'NAME CANNOT BE EMPTY' };
  if (name.length > NAME_MAX_LENGTH) return { ok: false, reason: `MAX ${NAME_MAX_LENGTH} CHARACTERS` };
  if (!NAME_RE.test(name)) return { ok: false, reason: 'LETTERS, NUMBERS AND _ ONLY' };
  return { ok: true, reason: '' };
}

function safeStorage() {
  try { if (typeof localStorage !== 'undefined') return localStorage; } catch { /* blocked */ }
  return null;
}

export class PlayerIdentity {
  constructor(storage = safeStorage()) {
    this.storage = storage;
    this.name = DEFAULT_PLAYER_NAME;
    this.listeners = new Set();
    try {
      const raw = storage && storage.getItem(PLAYER_STORAGE_KEY);
      if (raw != null) {
        const v = JSON.parse(raw);
        if (v && validateName(v.name).ok) this.name = v.name;
      }
    } catch { /* corrupt: keep default */ }
  }

  /** Save a new name. Invalid names are rejected and the saved name is unchanged. */
  setName(name) {
    const v = validateName(name);
    if (!v.ok) return v;
    this.name = name;
    try { if (this.storage) this.storage.setItem(PLAYER_STORAGE_KEY, JSON.stringify({ name })); } catch { /* quota */ }
    for (const fn of this.listeners) fn(name);
    return v;
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}

/** The editing buffer behind the physical keyboard. Nothing is saved until save() succeeds. */
export class NameEditor {
  constructor(identity) {
    this.identity = identity;
    this.buffer = identity.name;
    this.shift = false; // one-shot capital
    this.message = '';
  }

  type(ch) {
    if (!/^[A-Za-z0-9_]$/.test(ch)) return false;
    if (this.buffer.length >= NAME_MAX_LENGTH) { this.message = `MAX ${NAME_MAX_LENGTH} CHARACTERS`; return false; }
    this.buffer += /[a-z]/i.test(ch) ? (this.shift ? ch.toUpperCase() : ch.toLowerCase()) : ch;
    this.shift = false;
    this.message = '';
    return true;
  }

  toggleShift() { this.shift = !this.shift; return this.shift; }
  backspace() { this.buffer = this.buffer.slice(0, -1); this.message = ''; }
  /** Empties the editing buffer only; the previously saved name stays until a valid one is saved. */
  clear() { this.buffer = ''; this.message = ''; }

  save() {
    const r = this.identity.setName(this.buffer);
    this.message = r.ok ? 'SAVED!' : r.reason;
    return { ...r, name: this.identity.name };
  }
}
