// Switches the active map: shows its group, hides the previous one, points the locomotion solver at
// the new map's collision world, and spawns the player with every trace of the old map cleared.
// Persistent things (the character, mic, settings) live outside the maps and are never touched.

export class MapManager {
  constructor({ scene, loco }) {
    this.scene = scene;
    this.loco = loco;
    this.maps = new Map();
    this.active = null;
    this.activeId = null;
  }

  register(id, map) { this.maps.set(id, map); }
  has(id) { return this.maps.has(id); }

  /**
   * @param {string} id
   * @param {{x,y,z}} headLocal tracked head position (tracking space)
   */
  switchTo(id, headLocal) {
    const next = this.maps.get(id);
    if (!next) throw new Error(`unknown map: ${id}`);
    const prev = this.active;
    if (prev && prev !== next) {
      if (prev.onExit) prev.onExit();
      this.scene.remove(prev.group);
    }
    if (next.group.parent !== this.scene) this.scene.add(next.group);
    this.loco.setWorld(next.world); // velocity, launch history and all hand contacts are cleared
    const s = next.spawn;
    this.loco.spawnAtHead({ x: s.x, y: s.y, z: s.z }, s.yaw, headLocal);
    this.active = next;
    this.activeId = id;
    if (next.onEnter) next.onEnter();
    return next;
  }

  /** Per-frame update of the ACTIVE map only. */
  update(dt, handsWorld, headWorld) {
    if (this.active && this.active.update) this.active.update(dt, handsWorld, headWorld);
  }
}
