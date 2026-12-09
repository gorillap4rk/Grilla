// VR loading screen: black world, Grilla icon + "GRILLA" wordmark in front of the viewer,
// a progress bar and the version label, then a dithered dissolve that reveals the hub.
//
// The dissolve is a cheap ordered-dither (8x8 Bayer) shader: each pixel of a black sphere
// around the head is discarded once the progress passes its threshold, so the scene is
// revealed in a dithered pattern, never by a plain opacity fade. The pattern is computed
// from the view DIRECTION (not the screen), so both eyes agree and it does not swim in VR.

import * as THREE from 'three';
import { VERSION } from './config.js';

const DISSOLVE_GLSL = /* glsl */`
  uniform float uProgress;     // 0 = fully covered, 1 = fully revealed
  uniform vec2 uCells;         // dither cells around the horizon / pole to pole
  float bayer8(ivec2 p) {
    int x = p.x & 7;
    int y = p.y & 7;
    int a = x ^ y;
    int v = ((a & 1) << 5) | ((y & 1) << 4) | (((a >> 1) & 1) << 3) | (((y >> 1) & 1) << 2) | (((a >> 2) & 1) << 1) | ((y >> 2) & 1);
    return (float(v) + 0.5) / 64.0;
  }
  bool dissolved(vec3 dir) {
    vec3 d = normalize(dir);
    float u = atan(d.x, d.z) / 6.2831853 + 0.5;
    float v = asin(clamp(d.y, -1.0, 1.0)) / 3.1415926 + 0.5;
    ivec2 cell = ivec2(floor(vec2(u, v) * uCells));
    return bayer8(cell) < uProgress;
  }
`;

const VERT = /* glsl */`
  varying vec3 vDir;
  varying vec2 vUv;
  uniform vec3 uCentre;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vDir = wp.xyz - uCentre;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

function dissolveMaterial(map, side) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0 },
      uCells: { value: new THREE.Vector2(384, 192) },
      uCentre: { value: new THREE.Vector3() },
      uMap: { value: map || null },
    },
    vertexShader: VERT,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      varying vec2 vUv;
      uniform sampler2D uMap;
      ${DISSOLVE_GLSL}
      void main() {
        if (dissolved(vDir)) discard;
        ${map ? 'vec4 c = texture2D(uMap, vUv); if (c.a < 0.5) discard; gl_FragColor = vec4(c.rgb, 1.0);' : 'gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);'}
      }
    `,
    side,
    depthTest: false,
    depthWrite: false,
    transparent: false,
  });
}

export class LoadingScreen {
  /**
   * @param {THREE.Object3D} parent object (the player rig) the screen is attached to, so
   *        it lives in tracking space and never moves while loading
   * @param {HTMLImageElement|null} iconImage the Grilla icon (already loaded by the launcher page)
   */
  constructor(parent, iconImage) {
    this.parent = parent;
    this.icon = iconImage;
    this.progress = 0;
    this.label = '';
    this.placed = false;
    this.dissolveT = -1; // < 0: not dissolving
    this.dissolveDuration = 2.4;
    this.done = false;
    this.onDone = () => {};

    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.magFilter = THREE.NearestFilter;
    this.tex.minFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.colorSpace = THREE.SRGBColorSpace;

    // Black sphere around the head (inside faces visible).
    this.coverMat = dissolveMaterial(null, THREE.BackSide);
    this.cover = new THREE.Mesh(new THREE.SphereGeometry(6, 32, 16), this.coverMat);
    this.cover.renderOrder = 998;
    this.cover.frustumCulled = false;

    // UI quad ahead of the viewer, drawn over the black sphere.
    this.uiMat = dissolveMaterial(this.tex, THREE.DoubleSide);
    this.ui = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), this.uiMat);
    this.ui.renderOrder = 999;
    this.ui.frustumCulled = false;

    this.group = new THREE.Group();
    this.group.add(this.cover, this.ui);
    parent.add(this.group);
    this.setProgress(0, 'Starting');
  }

  /** Place the screen 1.9 m in front of the head, level with it, once the first pose is known. */
  place(headLocal, headQuat) {
    if (this.placed) return;
    const q = new THREE.Quaternion(headQuat.x, headQuat.y, headQuat.z, headQuat.w);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();
    this.ui.position.set(headLocal.x + fwd.x * 1.9, headLocal.y, headLocal.z + fwd.z * 1.9);
    this.ui.lookAt(headLocal.x, headLocal.y, headLocal.z); // fixed once, not per frame: no billboarding
    this.placed = true;
  }

  /** Keep the black cover centred on the head (position only; the pattern is direction based). */
  follow(headLocal) {
    this.cover.position.set(headLocal.x, headLocal.y, headLocal.z);
    this.coverMat.uniforms.uCentre.value.copy(this.cover.position).applyMatrix4(this.parent.matrixWorld);
    this.uiMat.uniforms.uCentre.value.copy(this.coverMat.uniforms.uCentre.value);
  }

  setProgress(p, label = '') {
    this.progress = Math.min(1, Math.max(0, p));
    if (label) this.label = label;
    this._draw();
  }

  _draw() {
    const g = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    g.clearRect(0, 0, W, H);

    // Icon + wordmark.
    const iconSize = 200;
    if (this.icon && this.icon.complete && this.icon.naturalWidth) {
      g.drawImage(this.icon, W / 2 - iconSize - 20, 70, iconSize, iconSize); // aspect ratio kept (square)
    }
    g.fillStyle = '#ffffff';
    g.font = 'bold 120px "Courier New", monospace';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText('GRILLA', W / 2 + 5, 170);

    // Progress bar near the bottom, version label beside it.
    const barX = 120;
    const barY = 400;
    const barW = 640;
    const barH = 40;
    g.fillStyle = '#ffffff';
    g.fillRect(barX - 6, barY - 6, barW + 12, barH + 12);
    g.fillStyle = '#000000';
    g.fillRect(barX, barY, barW, barH);
    g.fillStyle = '#57ff7a';
    g.fillRect(barX, barY, Math.round(barW * this.progress), barH);
    g.fillStyle = '#ffffff';
    g.font = 'bold 44px "Courier New", monospace';
    g.textAlign = 'left';
    g.fillText(VERSION, barX + barW + 36, barY + barH / 2 + 2);

    this.tex.needsUpdate = true;
  }

  /** Begin the dithered dissolve once loading has finished. */
  startDissolve() {
    if (this.dissolveT < 0) this.dissolveT = 0;
  }

  update(dt) {
    if (this.dissolveT < 0 || this.done) return;
    this.dissolveT += dt;
    const p = Math.min(1, this.dissolveT / this.dissolveDuration);
    this.coverMat.uniforms.uProgress.value = p;
    this.uiMat.uniforms.uProgress.value = Math.min(1, p * 1.5); // the logo clears slightly ahead
    if (p >= 1) this.dispose();
  }

  dispose() {
    if (this.done) return;
    this.done = true;
    this.parent.remove(this.group);
    this.cover.geometry.dispose();
    this.ui.geometry.dispose();
    this.coverMat.dispose();
    this.uiMat.dispose();
    this.tex.dispose();
    this.onDone();
  }
}
