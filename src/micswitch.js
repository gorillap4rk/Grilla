// A small wall switch in the hub: touching it turns the microphone OFF (it cannot turn it on -
// browsers only grant microphone access from a click on the launcher page).

import * as THREE from 'three';
import { TouchButtons } from './touch.js';
import { labelTexture } from './panel.js';

export class MicSwitch {
  constructor(position, audio, onOff) {
    this.audio = audio; this.onOff = onOff; this.active = false;
    this.group = new THREE.Group();
    this.group.position.copy(position);
    this.group.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.06), new THREE.MeshLambertMaterial({ color: 0x23282b })));
    this.mat = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.label = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.3), this.mat);
    this.label.position.z = 0.032;
    this.group.add(this.label);
    this.on = labelTexture('MIC ON: TOUCH TO TURN OFF', 320, 120, { bg: '#3a1010', fg: '#ff9a9a', size: 24 });
    this.off = labelTexture('MIC IS OFF', 320, 120, { bg: '#1c2124', fg: '#9aa', size: 32 });
    this.group.updateMatrixWorld(true);
    const c = new THREE.Vector3(); this.group.getWorldPosition(c);
    this.touch = new TouchButtons([{ id: 'micoff', min: { x: c.x - 0.4, y: c.y - 0.25, z: c.z }, max: { x: c.x + 0.4, y: c.y + 0.25, z: c.z + 0.07 } }]);
    this.sync(false);
  }

  sync(active) {
    this.active = active;
    this.mat.map = active ? this.on : this.off;
    this.mat.needsUpdate = true;
  }

  update(dt, hands) {
    if (this.touch.update(dt, hands).length && this.active) {
      this.audio.playButton();
      this.onOff();
    }
  }
}
