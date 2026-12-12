// SPOTLIGHT: a short cinematic beat on the big moments only (a weapon signature, a PERFECT press that also rolled a
// crit, the killing blow on an elite or a boss). Thin black bars slide in at the top and bottom, the camera pushes
// in a little (lens zoom) and re-frames on Miro and the target, and everything else in the scene dims.
// Purely visual: nothing waits on it, so it never changes turn flow or the timing rings. The camera move is an
// offset added on top of the normal camera every frame (it never touches camPos / camGoal) plus camera.zoom, so when
// it fades out the camera is exactly where the game left it.
import * as THREE from 'three';

/** the tuning, all in one place (on: false turns the whole thing off) */
export const SPOTLIGHT = {
  on: true,
  zoom: 0.18,     // the push-in: 0.18 = everything 18% bigger (a lens zoom, so the near hero doesn't balloon; keep it modest)
  reframe: 0.4,   // how far the view slides toward the middle of Miro and the target (a pan, no change of angle)
  dim: 0.6,       // how dark everything else gets: 0.6 = down to 40%
  in: 0.22, hold: 0.5, out: 0.3, // seconds
  cooldown: 4,    // seconds of rest between two spotlights, so a lucky streak doesn't turn into a slideshow
};

const smooth = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

export class Spotlight {
  constructor(hud) {
    // the letterbox: under every HUD element (first child), over the 3D picture
    this.bars = document.createElement('div');
    this.bars.className = 'spot-bars';
    this.bars.innerHTML = '<i></i><i></i>';
    hud.prepend(this.bars);
    // the dim: one black quad over the whole frame, then the spotlit ones are drawn again on top of it
    this.dimScene = new THREE.Scene();
    this.dimCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.dimMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
    this.dimScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.dimMat));
    this.list = null;   // the spotlit monsters (null = off)
    this.t = 0;
    this.k = 0;         // 0..1 how far in it is right now
    this.clock = 0;     // real seconds, for the cooldown
    this.lastEnd = -1e9;
    this.mid = new THREE.Vector3();
    this._m = new THREE.Vector3();
    this._d = new THREE.Vector3();
  }

  get active() { return !!this.list; }

  /**
   * start one on `list` (monsters). opts.hold: seconds at full (Infinity = until release()); opts.force skips the
   * cooldown. Returns false when it doesn't run (off, already running, resting).
   */
  start(list, heroPos, opts = {}) {
    list = (list || []).filter(Boolean);
    if (!SPOTLIGHT.on || this.list || !list.length) return false;
    if (!opts.force && this.clock - this.lastEnd < SPOTLIGHT.cooldown) return false;
    this.list = list;
    this.t = 0;
    this.k = 0;
    this.holdFor = opts.hold ?? SPOTLIGHT.hold;
    this.midOf(heroPos, this.mid);
    this.bars.classList.add('on');
    return true;
  }
  /** end a held one (opts.hold = Infinity): it fades out from here */
  release() {
    if (!this.list) return;
    this.holdFor = Math.max(0, Math.min(this.holdFor, this.t - SPOTLIGHT.in));
  }
  stop() {
    if (this.list) this.lastEnd = this.clock;
    this.list = null;
    this.k = 0;
    this.bars.classList.remove('on');
    this.setZoom(1);
  }
  setZoom(z) {
    const cam = this.camera;
    if (!cam || cam.zoom === z) return;
    cam.zoom = z;
    cam.updateProjectionMatrix();
  }
  includes(e) { return !!this.list && this.list.includes(e); }

  /** the middle of Miro and the spotlit monsters, at chest height */
  midOf(heroPos, out) {
    out.set(0, 0, 0);
    for (const e of this.list) out.add(e.home || e.root.position);
    out.divideScalar(this.list.length).add(heroPos).multiplyScalar(0.5);
    out.y = 1.0;
    return out;
  }

  /**
   * every frame, after the game has placed the camera and before camera.lookAt(look): pans the camera and look
   * (changed in place) and sets camera.zoom. `on` false (left the fight) ends it at once.
   */
  frame(real, on, camera, look, heroPos) {
    this.clock += real;
    this.camera = camera;
    if (!this.list) return;
    if (!on) { this.stop(); return; }
    this.t += real;
    const S = SPOTLIGHT, t = this.t, outAt = S.in + this.holdFor;
    if (t >= outAt + S.out) { this.stop(); return; }
    this.k = t < S.in ? smooth(t / S.in) : t < outAt ? 1 : 1 - smooth((t - outAt) / S.out);
    if (t >= outAt) this.bars.classList.remove('on'); // the bars leave with the fade-out
    // the hero walks up to the target during a signature: follow the middle gently
    this.mid.lerp(this.midOf(heroPos, this._m), 1 - Math.exp(-4 * real));
    const d = this._d.copy(this.mid).sub(look).multiplyScalar(S.reframe * this.k);
    look.add(d);
    camera.position.add(d);
    this.setZoom(1 + S.zoom * this.k);
  }

  /**
   * after the normal render: dims the frame, then draws the scene again on top with everything in `hidden()`
   * switched off (scenery, the other monsters and their HP plates), so Miro, the target and the effects stay bright
   */
  render(renderer, scene, camera, hidden) {
    if (!this.list || this.k <= 0.001) return;
    this.dimMat.opacity = SPOTLIGHT.dim * this.k;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.dimScene, this.dimCam);
    renderer.clear(false, true, true); // depth + stencil (the shadows' stencil would block them a second time)
    const off = hidden().filter((o) => o.visible);
    for (const o of off) o.visible = false;
    const bg = scene.background;
    scene.background = null;
    renderer.render(scene, camera);
    scene.background = bg;
    for (const o of off) o.visible = true;
    renderer.autoClear = auto;
  }
}
