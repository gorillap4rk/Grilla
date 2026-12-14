// One-time tutorial progression. Stored under its own key; nothing else is ever written here and
// no code path resets it (clearing the site's stored data is the only way to see the tutorial again).

import { PROGRESS_STORAGE_KEY } from './config.js';

function safeStorage() {
  try { if (typeof localStorage !== 'undefined') return localStorage; } catch { /* blocked */ }
  return null;
}

export class Progression {
  constructor(storage = safeStorage()) {
    this.storage = storage;
    this.tutorialCompleted = false;
    try {
      const raw = storage && storage.getItem(PROGRESS_STORAGE_KEY);
      if (raw != null) {
        const v = JSON.parse(raw);
        this.tutorialCompleted = !!v && v.tutorialCompleted === true; // anything else = not completed
      }
    } catch { this.tutorialCompleted = false; }
  }

  /** Which map a VR entry starts in. */
  route() { return this.tutorialCompleted ? 'main' : 'tutorial'; }

  /** Call only AFTER the tutorial -> main transition has succeeded. */
  markTutorialCompleted() {
    if (this.tutorialCompleted) return;
    this.tutorialCompleted = true;
    try { if (this.storage) this.storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ tutorialCompleted: true })); } catch { /* quota/blocked */ }
  }
}
