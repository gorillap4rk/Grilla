// The player's name above the head. This is the ONE camera-facing object in the game: a THREE.Sprite
// (billboards toward whichever eye camera renders it, so it is correct in stereo). Every other
// character part keeps its fixed world orientation.

import * as THREE from 'three';
import { CHARACTER } from './config.js';

const W = 512; const H = 96;

export class Nameplate {
  constructor(name) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.magFilter = THREE.NearestFilter; this.tex.minFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false; this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, toneMapped: false }));
    this.sprite.name = 'Nameplate';
    this.sprite.scale.set(0.48, 0.48 * H / W, 1);
    this.sprite.renderOrder = 5;
    this.setName(name);
  }

  setName(name) {
    this.name = name;
    const g = this.canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, W, H);
    g.font = 'bold 56px "Courier New", monospace';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const tw = Math.min(W - 24, g.measureText(name).width + 40);
    // backing plate
    g.fillStyle = 'rgba(10,14,12,0.72)';
    g.fillRect((W - tw) / 2, 8, tw, H - 16);
    g.strokeStyle = '#7dff9a'; g.lineWidth = 4;
    g.strokeRect((W - tw) / 2 + 2, 10, tw - 4, H - 20);
    // outlined retro lettering
    g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = '#000';
    g.strokeText(name, W / 2, H / 2 + 3, W - 60);
    g.fillStyle = '#ffffff';
    g.fillText(name, W / 2, H / 2 + 3, W - 60);
    this.tex.needsUpdate = true;
  }

  /** Place above the head (world position of the head object's anchor). */
  follow(headPos) {
    this.sprite.position.set(headPos.x, headPos.y + CHARACTER.nameplateHeight, headPos.z);
  }
}
