// Decides when the loading screen's dither dissolve may begin: only when the scene is fully
// ready AND (if a startup chime is part of this sequence) the chime has really finished.

export class RevealGate {
  constructor({ needChime = true } = {}) {
    this.needChime = needChime;
    this.scene = false;
    this.chime = !needChime;
  }

  markSceneReady() { this.scene = true; }
  markChimeFinished() { this.chime = true; }
  get ready() { return this.scene && this.chime; }
}
