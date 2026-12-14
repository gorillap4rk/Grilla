// Decides whether a hand impact should make a sound, and how loud / which clip.
// Pure logic so it can be unit tested without WebAudio.

import { AUDIO, MATERIALS } from './config.js';
import { clamp } from './mathutil.js';

export class ImpactGate {
  constructor(cfg = AUDIO, materials = MATERIALS) {
    this.cfg = cfg;
    this.materials = materials;
    this.lastByHand = [-Infinity, -Infinity];
    this.lastBySurface = new Map(); // boxId -> time
  }

  /**
   * @param {{hand:number, speed:number, material:string, boxId:string}} impact
   * @param {number} now seconds
   * @returns {null | {clip:string, rate:number, volume:number}}
   */
  check(impact, now) {
    const c = this.cfg;
    if (!impact) return null;

    // Per-surface override (the mirror pane and the observation window): always this one clip,
    // gentle touches included, never a heavy variant, never the generic material sound.
    const ov = c.surfaceOverrides && c.surfaceOverrides[impact.boxId];
    if (ov) {
      if (now - this.lastByHand[impact.hand] < c.overrideHandCooldown) return null;
      const lastO = this.lastBySurface.get(impact.boxId);
      if (lastO !== undefined && now - lastO < c.overrideSurfaceCooldown) return null;
      this.lastByHand[impact.hand] = now;
      this.lastBySurface.set(impact.boxId, now);
      const t = clamp((impact.speed || 0) / c.maxImpactSpeed, 0, 1);
      return { clip: ov.clip, rate: ov.rate || 1, volume: ov.minVolume + (1 - ov.minVolume) * t };
    }
    if (impact.speed < c.minImpactSpeed) return null; // tiny touches stay silent
    if (now - this.lastByHand[impact.hand] < c.perHandCooldown) return null;
    const lastS = this.lastBySurface.get(impact.boxId);
    if (lastS !== undefined && now - lastS < c.perSurfaceCooldown) return null;

    const matDef = this.materials[impact.material];
    const key = matDef ? matDef.sound : impact.material;
    const map = c.materials[key];
    if (!map) return null; // unknown material: no sound rather than a wrong one

    this.lastByHand[impact.hand] = now;
    this.lastBySurface.set(impact.boxId, now);

    const t = clamp((impact.speed - c.minImpactSpeed) / (c.maxImpactSpeed - c.minImpactSpeed), 0, 1);
    const volume = c.minVolume + (1 - c.minVolume) * t;
    const heavy = map.heavyClip && impact.speed >= map.heavySpeed;
    return { clip: heavy ? map.heavyClip : map.clip, rate: map.rate || 1, volume };
  }
}
