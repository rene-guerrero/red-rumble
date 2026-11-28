import * as THREE from 'three';
import { DAY } from './daytime.js';

// ---------------------------------------------------------------------------
// The nomad seller: a pixel-art sprite on a billboard, like the hero.
// Sheet: public/sprites/seller.png + seller.json, built by art/build-seller.mjs
// (npm run seller) from art/seller.px.js.
//
//   await loadSellerSprites();            // optional: he is invisible until the sheet is in
//   const s = new Seller(); scene.add(s.root);
//   s.update(dt);                          // every frame, with the scene clock's dt
//   await s.walkTo(new THREE.Vector3(3, 0, -2));
//   s.face(hero.root.position); s.greet();
//   s.dispose();
//
// Everything is driven by update(dt): no timers, so a paused game pauses him too.
// ---------------------------------------------------------------------------
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const ATLAS = { texture: null, meta: null, ready: false };
let _atlasPromise = null;

/** Resolves once the seller sprite sheet is loaded (a Seller is invisible until then). */
export function loadSellerSprites() {
  if (_atlasPromise) return _atlasPromise;
  _atlasPromise = (async () => {
    const meta = await (await fetch(`${BASE}sprites/seller.json`)).json();
    const img = new Image();
    img.src = `${BASE}sprites/${meta.image}`;
    await img.decode();
    const tex = new THREE.Texture(img);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    ATLAS.texture = tex;
    ATLAS.meta = meta;
    ATLAS.ready = true;
    return ATLAS;
  })().catch((e) => { console.error('seller sprites failed to load', e); });
  return _atlasPromise;
}

// the sheet's layout, also kept here so the billboard has its size before the sheet has loaded
const CELL_W = 47, CELL_H = 48;
const ANCHOR_X = 23.5, ANCHOR_Y = 46;     // the soles, in frame pixels
const PX = 2.2 / 32;                      // the hero's pixel size in world units
const DEG = Math.PI / 180;
const wrapPi = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

let _shadowTex = null;
function shadowTexture() {
  if (_shadowTex) return _shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.45)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  _shadowTex = new THREE.CanvasTexture(c);
  return _shadowTex;
}

const _pos = new THREE.Vector3(), _scl = new THREE.Vector3(), _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export class Seller {
  constructor() {
    /** THREE.Group at his feet; he faces its local +Z */
    this.root = new THREE.Group();
    this.height = 2.2;

    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 2.3),
      new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.02;
    this.shadow.renderOrder = -1;
    this.root.add(this.shadow);

    this.material = new THREE.MeshBasicMaterial({
      map: null, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
    });
    this.material.color = DAY.actor; // time-of-day tint, shared
    const geo = new THREE.PlaneGeometry(CELL_W * PX, CELL_H * PX);
    // the soles sit exactly on the origin: the billboard pivots (and leans) about them
    geo.translate((CELL_W / 2 - ANCHOR_X) * PX, (ANCHOR_Y - CELL_H / 2) * PX, 0);
    this.sprite = new THREE.Mesh(geo, this.material);
    this.sprite.frustumCulled = false;
    this.sprite.matrixAutoUpdate = false;
    this.sprite.matrixWorldAutoUpdate = false;
    this.sprite.visible = false; // until the sheet is loaded
    this.sprite.onBeforeRender = (renderer, scene, camera) => this._face(camera);
    this.root.add(this.sprite);

    /** 1 = normal size; the sprite is scaled around the feet */
    this.spriteScale = 1;
    /** how far the billboard leans back towards a camera that looks down (0 = upright); same as the hero */
    this.tilt = 0.5;
    /** 'S' | 'E' | 'W' to force a drawing, null = follow the facing */
    this.dirOverride = null;
    /** the drawing shown last frame */
    this.dir = 'S';
    /** 'idle' | 'walk' | 'wave' */
    this.anim = 'idle';
    this.frame = 'idle_0';

    this._t = 0;            // time into the current animation, seconds
    this._blinkIn = 2.5;
    this._blinkT = 0;
    this._walk = null;      // { target, speed, resolve }
    this._greet = null;     // { resolve } while the wave plays
    this._greetQueued = null;
    this._drawn = '';
    this._disposed = false;

    loadSellerSprites();
  }

  /** true while he is walking to a walkTo() target */
  get moving() { return !!this._walk; }

  /**
   * Walk in a straight line to `target` (y is ignored: he stays on his ground height).
   * Returns a Promise resolved with true on arrival, or false if the walk was replaced by
   * another walkTo(), stopped with stop() or the seller was disposed.
   */
  walkTo(target, speed = 2.2) {
    this._endWalk(false);
    return new Promise((resolve) => {
      if (this._disposed) { resolve(false); return; }
      this._walk = { target: new THREE.Vector3(target.x, this.root.position.y, target.z), speed: Math.max(0.01, speed), resolve };
      this._setAnim('walk');
    });
  }

  /** Stop where he stands (a pending walkTo() promise resolves with false). */
  stop() {
    this._endWalk(false);
    if (this.anim === 'walk') this._setAnim('idle');
  }

  /**
   * Play the wave once, then go back to idle. If he is walking, the wave starts on arrival.
   * Returns a Promise resolved when the wave has finished.
   */
  greet() {
    return new Promise((resolve) => {
      if (this._disposed) { resolve(); return; }
      this._finishGreet();
      if (this._walk) { this._greetQueued = { resolve }; return; }
      this._greet = { resolve };
      this._setAnim('wave');
    });
  }

  /** Turn to look at a world position (THREE.Vector3 or {x, z}). */
  face(target) {
    const dx = target.x - this.root.position.x, dz = target.z - this.root.position.z;
    if (dx * dx + dz * dz > 1e-8) this.root.rotation.y = Math.atan2(dx, dz);
  }

  /** Advance animation and movement by dt seconds of scene time. */
  update(dt) {
    if (this._disposed) return;
    if (ATLAS.ready && !this.sprite.visible) {
      this.material.map = ATLAS.texture;
      this.material.needsUpdate = true;
      this.sprite.visible = true;
    }
    const w = this._walk;
    if (w) {
      const p = this.root.position;
      const dx = w.target.x - p.x, dz = w.target.z - p.z;
      const dist = Math.hypot(dx, dz), step = w.speed * dt;
      if (dist > 1e-4) this.root.rotation.y = Math.atan2(dx, dz); // face the way he travels
      if (dist <= step) {
        p.x = w.target.x; p.z = w.target.z;
        this._endWalk(true);
        if (this._greetQueued) {
          this._greet = this._greetQueued;
          this._greetQueued = null;
          this._setAnim('wave');
        } else this._setAnim('idle');
      } else {
        p.x += (dx / dist) * step; p.z += (dz / dist) * step;
      }
    }

    this._t += dt;
    const anims = ATLAS.ready ? ATLAS.meta.anims : null;
    const a = anims && anims[this.anim];
    let frame = this.anim + '_0';
    if (a) {
      // the walk cycle keeps step with the ground speed (2.2 u/s is its natural pace)
      const rate = this.anim === 'walk' && this._walk ? Math.min(1.8, Math.max(0.6, this._walk.speed / 2.2)) : 1;
      if (rate !== 1) this._t += dt * (rate - 1);
      const ms = this._t * 1000;
      const total = a.ms.reduce((s, v) => s + v, 0);
      if (!a.loop && ms >= total) {
        this._finishGreet();
        this._setAnim('idle');
        frame = 'idle_0';
      } else frame = a.frames[frameAt(a, ms, !!a.loop)];
    }

    // blink now and then while idle
    if (this.anim === 'idle') {
      this._blinkIn -= dt;
      if (this._blinkIn <= 0) { this._blinkT = 0.13; this._blinkIn = 2.2 + Math.random() * 3.5; }
      if (this._blinkT > 0) { this._blinkT -= dt; frame += 'b'; }
    } else this._blinkT = 0;
    this.frame = frame;
  }

  /** Remove him from the scene and free his geometry and materials. */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._endWalk(false);
    this._finishGreet();
    if (this._greetQueued) { this._greetQueued.resolve(); this._greetQueued = null; }
    if (this.root.parent) this.root.parent.remove(this.root);
    this.sprite.onBeforeRender = () => {};
    this.sprite.geometry.dispose();
    this.material.dispose();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
  }

  // ---- internals ----------------------------------------------------------
  _setAnim(name) {
    if (this.anim === name) return;
    this.anim = name;
    this._t = 0;
  }

  _endWalk(arrived) {
    const w = this._walk;
    if (!w) return;
    this._walk = null;
    if (!arrived && this._greetQueued) { this._greetQueued.resolve(); this._greetQueued = null; }
    w.resolve(arrived);
  }

  _finishGreet() {
    const g = this._greet;
    if (!g) return;
    this._greet = null;
    g.resolve();
  }

  // Called right before the sprite is drawn, with the camera that draws it: turn the
  // billboard to that camera and pick the drawing (front, or side by screen direction).
  _face(camera) {
    const sp = this.sprite;
    this.root.updateWorldMatrix(true, false);
    const m = this.root.matrixWorld.elements, c = camera.matrixWorld.elements;
    _pos.set(m[12], m[13], m[14]);
    const dx = c[12] - _pos.x, dy = c[13] - _pos.y, dz = c[14] - _pos.z;
    const camYaw = Math.atan2(dx, dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    _euler.set(Math.max(0, pitch) * this.tilt, camYaw, 0);
    _quat.setFromEuler(_euler);
    const s = Math.hypot(m[0], m[1], m[2]) * this.spriteScale;
    _pos.y += 0.01;
    sp.matrixWorld.compose(_pos, _quat, _scl.set(s, s, s));

    let dir = this.dirOverride;
    if (!dir) {
      // 0 = facing the camera. There is no back drawing: walking away shows the side view.
      const rel = wrapPi(Math.atan2(m[8], m[10]) - camYaw) / DEG;
      const a = Math.abs(rel);
      const front = a < (this.dir === 'S' ? 52 : 38); // hysteresis, so he does not flicker
      if (front) dir = 'S';
      else if (a > 150 && this.dir !== 'S') dir = this.dir; // straight away from the camera: keep the side he shows
      else dir = rel > 0 ? 'E' : 'W';
    }
    this.dir = dir;
    this._paint(dir);
  }

  _paint(dir) {
    if (!ATLAS.ready) return;
    const meta = ATLAS.meta;
    const flip = dir === 'W';
    const d = dir === 'S' ? 'S' : 'E';
    const name = `${d}_${this.frame}`;
    const key = name + (flip ? '|f' : '');
    if (key === this._drawn) return;
    const f = meta.frames[name] || meta.frames[`${d}_${this.frame.replace(/b$/, '')}`] || meta.frames[`${d}_idle_0`];
    if (!f) return;
    this._drawn = key;
    const [tw, th] = meta.size;
    let u0 = f.x / tw, u1 = (f.x + f.w) / tw;
    const v1 = 1 - f.y / th, v0 = 1 - (f.y + f.h) / th;
    if (flip) [u0, u1] = [u1, u0]; // the anchor is the cell's centre column, so the mirror needs no shift
    const uv = this.sprite.geometry.attributes.uv; // PlaneGeometry: top-left, top-right, bottom-left, bottom-right
    uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0);
    uv.needsUpdate = true;
  }
}

// index of the frame shown `ms` into an animation
function frameAt(a, ms, loop) {
  const n = a.frames.length;
  let total = 0;
  for (let i = 0; i < n; i++) total += a.ms[i];
  if (total <= 0) return 0;
  if (loop) ms %= total;
  for (let i = 0; i < n; i++) {
    ms -= a.ms[i];
    if (ms < 0) return i;
  }
  return n - 1;
}
