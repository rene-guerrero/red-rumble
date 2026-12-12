// Pixel-art sprites for zone enemies (and their projectiles): a camera-facing billboard that plays
// frames from a sprite sheet. Zone-agnostic: no engine imports. Used by src/zones/plains.js.
//
// ---- SHEET -----------------------------------------------------------------------------------------
// public/sprites/<sheet>.png + <sheet>.json, built by art/build-<sheet>.mjs (see
// art/build-plains-enemies.mjs + art/plains-enemies.px.js for a complete example):
//   { image: 'x.png', size: [w, h], px: 0.06875,        // px = world units per pixel (hero: 2.2 / 32)
//     sprites: { <name>: {
//       cell:   [w, h],                                  // every frame of this sprite is this big
//       anchor: [x, y],                                  // the point that sits on e.body's origin (feet: x centre,
//                                                        //   y = ground line, in cell pixels from the top-left)
//       pivot:  [x, y],                                  // centre of `rot` (e.g. the middle of a rolling ball)
//       frames: { <frame>: [x, y], ... },                // top-left of each frame in the atlas
//       anims:  { <anim>: { frames: [<frame>...], ms: [per-frame ms...], loop?: true,
//                           flip?: [0|1 per frame], events?: { <frame index>: 'name' } } } } } }
// Art is drawn ONCE, facing screen-LEFT (towards the hero); `flip` mirrors it.
//
// ---- API -------------------------------------------------------------------------------------------
//   loadSpriteSheet('plains-enemies')            // optional preload; cached; a sprite is invisible until it is in
//
//   // in EnemyDef.build(e, kit):
//   const sp = spriteEnemy(e, 'plains-enemies', 'slime', { burst: 0x3cc06a });
//       -> adds the billboard to e.body, stores it as e.sprite, registers a flash proxy in e.mats (the
//          engine's white hit flash, burn glow and death-burst colour keep working) and takes over e.shadow
//          (or makes one with kit.blobShadow / opts.shadow = size) so it stays on the ground and shrinks
//          while the enemy is in the air.
//       opts: burst (death-burst colour), tilt = 0.5 (lean towards a high camera, like the hero),
//             autoHurt = true (shows the frame named 'hurt' while e.flash is running),
//             shadow (blob size in world units; default e.radius * 2.8), scale = 1
//
//   sp.play('idle')                              // start a looping anim; a no-op if it is already playing
//   await sp.play('bite', { restart, speed, loop, onEvent: (name, i) => {} })
//                                                // non-looping: resolves true at the end (it then holds the
//                                                // last frame), false if another play()/show() replaced it
//                                                // once the monster has fallen (e.alive false) play()/show() are
//                                                // refused, except play(name, { death: true }) (def.death)
//   sp.freeze()                                  // stop the running anim, hold the frame on screen
//   sp.show('crouch')                            // hold one frame
//   sp.flip = true                               // mirror: look screen-right
//   sp.faceFlip                                  // set by the battle every frame: mirrored on top of flip, so a
//                                                // monster on the hero's screen-left turns to face him (bosses never)
//   sp.rot = 0.4                                 // roll in the screen plane (radians, anticlockwise) about `pivot`
//   sp.scale = 1.2                               // extra uniform scale
//   sp.tint.setRGB(1, .6, .6); sp.flash.setRGB() // multiply / add colours (the engine drives flash via e.mats)
//   sp.hue = Math.PI / 2                         // rotate the art's hues (radians; 0 = off). Shiny monsters
//                                                //   set it on e.sprite and every e.layers sprite
//   sp.dissolve = 0.4                            // death: 0 = whole ... 1 = eaten away from the top (pixel blocks)
//   sp.snapshot()                                // the frame on screen (texture, rect, matrix, pixels): death effects
//   sp.speed = 1.5                               // playback rate of the running anim (play() resets it to 1)
//   sp.frame, sp.anim, sp.ready                  // current frame name, anim name (null after show), sheet loaded
//   sp.onEvent = (name, i) => {}                 // every anim event
//   sp.update(dt)                                // only needed without an owner clock (see below)
//   sp.dispose()
//
// Movement stays where the engine expects it: e.root for the place, e.body.position for offsets (jumps,
// lunges, hover height) and e.body.scale for squash & stretch (x = width, y = height; ctx.hop and
// kit.squash work unchanged). e.body.rotation is ignored: a sprite cannot lean, use frames or sp.rot.
//
// Layered enemies (the boss): one spriteEnemy() for the main body plus
//   spriteLayer(e, sheet, 'sails', { layer: -1, attach: { to: e.sprite, point: 'hub' } })   -> e.layers.sails
// Each layer is a full PixelSprite (play/show/rot/flip). `attach` puts the layer's anchor on a named point of
// the other sprite's current frame (sheet `points`); or set layer.offset (art px, x right, y down) yourself.
//   sp.point('hand')            -> [x, y] px from the anchor, for the frame on screen
//   sp.worldPoint('hand', v3)   -> that point in world space (as last drawn): where a projectile starts
//   sp.hurtFrame = 'tower_hurt' -> which frame autoHurt shows (default 'hurt')
// Sheets in the art/build-enemies-big.mjs layouts (wolf.json: one sprite named like the sheet; gustmill.json:
// `layers` + `props`) are converted on load, see normalise() below. `impact: [i]` fires the event 'impact'.
//
// Clock: the sprite advances by the change of its owner's `t` (the engine adds dt to e.t every frame for
// every enemy, busy or not), sampled right before it is drawn. No timers, no rAF: when the game does not
// update, nothing moves. Without an owner (props) call update(dt) yourself if it has an animation.
//
//   // projectiles / small props: a billboard on its own Group
//   const p = spriteProp('plains-enemies', 'bee_sting');
//   p.aim(from, to);                             // turn the (left-pointing) art along that world direction
//   scene.add(p.object); p.object.position.copy(from);   // p.object works with kit.fire()
// ----------------------------------------------------------------------------------------------------
import * as THREE from 'three';
import { DAY } from '../daytime.js';
import { assetImage, assetJson } from '../preload.js';
import { contactShadow, castShadow } from '../shadows.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const SHEETS = new Map(); // name -> { promise, ready, texture, meta }

/** Loads public/sprites/<name>.json + its image once. Resolves to { texture, meta } (or null on error). */
export function loadSpriteSheet(name) {
  let s = SHEETS.get(name);
  if (s) return s.promise;
  s = { ready: false, texture: null, meta: null, promise: null };
  SHEETS.set(name, s);
  s.promise = (async () => {
    const meta = normalise(name, structuredClone(await assetJson(`${BASE}sprites/${name}.json`)));
    const img = await assetImage(`${BASE}sprites/${meta.image}`);
    const tex = new THREE.Texture(img);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    s.texture = tex;
    s.meta = meta;
    s.ready = true;
    return s;
  })().catch((err) => { console.error(`sprite sheet "${name}" failed to load`, err); return null; });
  return s.promise;
}

// Other sheet layouts are turned into the one above when they load:
//  - one sprite per sheet (art/build-enemies-big.mjs, wolf.json): top-level cell/anchor/anims, frames as
//    { x, y, w, h } -> a sprite named like the sheet
//  - layered (gustmill.json): `layers` { <layer>: { cell, anchor | pivot, frames } } -> one sprite per layer
//    (anchor = its pivot when it has no anchor), `props` -> one single-frame sprite each (frame '0').
//    Per-frame points ({ hub: [x, y], ... }) are kept as sprite.points[frame] (see PixelSprite.point()).
// An anim's `impact: [i, ...]` becomes events { i: 'impact' }.
function normalise(name, meta) {
  if (meta.sprites) return meta;
  const px = meta.px ?? (meta.height && meta.bodyPx ? meta.height / meta.bodyPx : 2.2 / 32);
  const xy = (f) => (Array.isArray(f) ? f : [f.x, f.y]);
  const anims = {};
  for (const [an, a] of Object.entries(meta.anims || {})) {
    const events = { ...(a.events || {}) };
    for (const i of a.impact || []) events[i] = 'impact';
    anims[an] = { ...a, events };
  }
  const sprites = {};
  const animsFor = (frames) => {
    const out = {};
    for (const [an, a] of Object.entries(anims)) if (a.frames.every((f) => frames[f])) out[an] = a;
    return out;
  };
  if (meta.layers) {
    for (const [ln, L] of Object.entries(meta.layers)) {
      const frames = {}, points = {};
      const vals = Array.isArray(L.frames) ? [] : Object.values(L.frames);
      const sets = vals.length && vals.every((v) => Array.isArray(v) && typeof v[0] === 'string'); // { normal: [...], red: [...] }
      const names = Array.isArray(L.frames) ? L.frames : sets ? vals.flat() : Object.keys(L.frames);
      for (const fn of names) {
        if (!meta.frames[fn]) continue;
        frames[fn] = xy(meta.frames[fn]);
        if (!Array.isArray(L.frames) && !sets) points[fn] = L.frames[fn];
      }
      const anchor = L.anchor || L.pivot;
      sprites[ln] = { cell: L.cell, anchor, pivot: L.pivot || anchor, frames, points, anims: animsFor(frames), sets: sets ? L.frames : L.sets || null };
    }
    for (const [pn, P] of Object.entries(meta.props || {})) {
      if (meta.frames[pn]) sprites[pn] = { cell: P.size, anchor: P.anchor, pivot: P.anchor, frames: { 0: xy(meta.frames[pn]) }, anims: {} };
    }
  } else {
    const frames = {};
    for (const [fn, f] of Object.entries(meta.frames)) frames[fn] = xy(f);
    sprites[name] = { cell: meta.cell, anchor: meta.anchor, pivot: meta.pivot || meta.anchor, frames, anims };
  }
  return { image: meta.image, size: meta.size, px, sprites, raw: meta };
}

const VERT = /* glsl */ `
uniform vec4 uRect; // u0, v0 (bottom-left), u1, v1 (top-right); u0 > u1 when mirrored
varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = mix(uRect.xy, uRect.zw, uv);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uTint;
uniform vec3 uDay;   // time of day (src/daytime.js)
uniform vec3 uFlash;
uniform float uHue;  // hue rotation in radians (shiny monsters); 0 = off
uniform float uDissolve; // death: 0 = whole, 1 = gone; eaten away from the top in 2x2 art-pixel blocks
uniform vec2 uSheet;     // sheet size in pixels
uniform vec4 uRect;
uniform float uOutline;
uniform vec3 uOutlineCol;
varying vec2 vUv;
#include <fog_pars_fragment>
// is the art pixel at offset o (in sheet pixels) solid? (never reads past this frame's cell into its neighbours)
float solidAt(vec2 o) {
  vec2 uv = vUv + o / uSheet;
  vec2 lo = min(uRect.xy, uRect.zw), hi = max(uRect.xy, uRect.zw);
  if (uv.x < lo.x || uv.y < lo.y || uv.x > hi.x || uv.y > hi.y) return 0.0;
  return step(0.5, texture2D(map, uv).a);
}
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.5) {
    if (uOutline <= 0.0 || uDissolve > 0.0) discard;
    float n = solidAt(vec2(1.0, 0.0)) + solidAt(vec2(-1.0, 0.0)) + solidAt(vec2(0.0, 1.0)) + solidAt(vec2(0.0, -1.0));
    if (n < 0.5) discard;
    gl_FragColor = vec4(uOutlineCol * (0.55 + 0.45 * uOutline), 1.0);
    #include <colorspace_fragment>
    return;
  }
  float edge = 0.0;
  if (uDissolve > 0.0) {
    vec2 b = floor(vUv * uSheet * 0.5 + 0.001);
    float h = fract(sin(dot(b, vec2(12.9898, 78.233))) * 43758.5453);
    float yn = (uRect.w - vUv.y) / (uRect.w - uRect.y); // 0 = top row, 1 = feet
    float d = (0.62 * yn + 0.38 * h) * 0.9;             // when this block goes
    if (d < uDissolve) discard;
    edge = step(d, uDissolve + 0.09);                   // the edge glows white for a moment
  }
  vec3 rgb = c.rgb;
  if (uHue != 0.0) {
    // rotate the colour around the grey axis (keeps brightness, swaps the palette)
    const vec3 k = vec3(0.57735);
    float ch = cos(uHue);
    rgb = clamp(rgb * ch + cross(k, rgb) * sin(uHue) + k * dot(k, rgb) * (1.0 - ch), 0.0, 1.0);
  }
  gl_FragColor = vec4(mix(min(rgb * uTint * uDay + uFlash, vec3(1.0)), vec3(1.0), edge), 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * The material every pixel sprite is drawn with (src/fx.js reuses it for the pieces of a shattered monster,
 * so they get the same tint, hue, time-of-day colour and fog, and no extra shader has to be compiled).
 */
export function spriteMaterial(tint = new THREE.Color(1, 1, 1), flash = new THREE.Color(0, 0, 0)) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      map: { value: null },
      uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uTint: { value: tint },
      uDay: { value: DAY.actor }, // shared colour, changed in place
      uFlash: { value: flash },
      uHue: { value: 0 },
      uDissolve: { value: 0 },
      uSheet: { value: new THREE.Vector2(1, 1) },
      uOutline: { value: 0 }, // 0..1: a 1-art-pixel outline round the sprite (the picked target), its strength
      uOutlineCol: { value: new THREE.Color(1, 0.86, 0.3) },
    },
    vertexShader: VERT, fragmentShader: FRAG,
    fog: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  });
}

/** the sheet's pixels (RGBA), read once when a death effect first needs them */
function sheetPixels(s) {
  if (s.pixels) return s.pixels;
  const img = s.texture.image;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  s.pixels = { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
  return s.pixels;
}
const _k = new THREE.Vector3(0.57735, 0.57735, 0.57735), _rgb = new THREE.Vector3(), _cr = new THREE.Vector3();

const QUAD = new THREE.PlaneGeometry(1, 1); // shared, never disposed
const DONE = Promise.resolve(true);
const HURT_HOLD = 0.12; // seconds the hurt frame stays after the flash has faded
const _pos = new THREE.Vector3(), _scl = new THREE.Vector3(1, 1, 1), _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _m = new THREE.Matrix4(), _a = new THREE.Matrix4();
const _pt = [0, 0];

function ownShadow(size) { return contactShadow(size); }

export class PixelSprite {
  /**
   * @param sheet  sheet name (public/sprites/<sheet>.json)
   * @param name   sprite name inside the sheet
   * @param opts   { node, owner, tilt, autoHurt, scale }: node = the Object3D the billboard follows
   *               (position and x/y scale; default: its own Group, see `object`), owner = the thing with
   *               the clock `t` and the hit timer `flash` (an enemy)
   */
  constructor(sheet, name, opts = {}) {
    this.sheetName = sheet;
    this.name = name;
    this.owner = opts.owner || null;
    /** a monster's own body (spriteEnemy / spriteLayer): once its owner has fallen (alive === false) only its
     *  death animation plays (play(name, { death: true })), never the rest of an attack it was in the middle of */
    this.deathLock = !!opts.deathLock;
    /** the Object3D the billboard follows; for props: add this to the scene and move it */
    this.object = opts.node || new THREE.Group();
    this.tilt = opts.tilt ?? 0.5;
    this.autoHurt = opts.autoHurt ?? true;
    this.scale = opts.scale ?? 1;
    this.flip = false;
    /** the battle's facing (src/battle.js, monsters on the hero's screen-left look right): mirrors on top of flip */
    this.faceFlip = false;
    this.rot = 0;
    /** shift in art pixels (x right, y DOWN) from the node's origin: where a layer sits on its parent */
    this.offset = new THREE.Vector2(opts.offset ? opts.offset[0] : 0, opts.offset ? opts.offset[1] : 0);
    /** follow a point of another sprite's current frame: { to: PixelSprite, point: 'hub' } (sets offset every frame) */
    this.attach = opts.attach || null;
    /** draw order among sprites on the same node: higher = nearer the camera */
    this.layer = opts.layer ?? 0;
    /** frame shown while the owner's hit flash runs (autoHurt) */
    this.hurtFrame = opts.hurtFrame ?? 'hurt';
    this.frame = null;
    this.anim = null;
    this.onEvent = null;
    this.ready = false;
    /** shadow mesh kept on the ground by the sprite (set by spriteEnemy) */
    this.shadow = null;
    this._shadowBase = 1;

    this.tint = new THREE.Color(1, 1, 1);
    this.flash = new THREE.Color(0, 0, 0);
    this.material = spriteMaterial(this.tint, this.flash);
    this.mesh = new THREE.Mesh(QUAD, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrixWorldAutoUpdate = false;
    this.mesh.visible = false; // until the sheet is in
    this.mesh.onBeforeRender = (renderer, scene, camera) => this._beforeRender(camera);
    this.object.add(this.mesh);

    this._def = null;
    this._sheet = null;
    this._a = null;        // playing anim def
    this._i = 0;           // frame index in it
    this._t = 0;           // ms into that frame
    /** playback rate of the running animation (1 = the sheet's timing); play() resets it */
    this.speed = 1;
    this._loop = false;
    this._cb = null;
    this._res = null;
    this._frameFlip = false;
    this._hurt = 0;
    this._lastT = null;
    this._drawn = '';
    this._aim = null;
    this._pending = null;  // play()/show() asked for before the sheet had loaded

    const s = SHEETS.get(sheet);
    if (s && s.ready) this._attach(s);
    else loadSpriteSheet(sheet).then((r) => { if (r && !this._disposed) this._attach(r); });
  }

  /** hue rotation of the art in radians (0 = the normal colours) */
  get hue() { return this.material.uniforms.uHue.value; }
  set hue(v) { this.material.uniforms.uHue.value = v || 0; }

  /** death: 0 = whole ... 1 = gone, eaten away from the top in 2x2 pixel blocks with a white edge */
  get dissolve() { return this.material.uniforms.uDissolve.value; }
  set dissolve(v) { this.material.uniforms.uDissolve.value = Math.max(0, v || 0); }

  /**
   * The frame on screen as it was last drawn, for death effects (src/fx.js shatter, the dissolve's drifting
   * pixels). Returns null until the sheet is in. Pixel coordinates are those of the picture on screen:
   * i from its left edge, j from its top (a mirrored sprite is already accounted for).
   *   { texture, rect: Vector4 (as uRect), size: [w, h] px, matrix: Matrix4 (unit quad -> world),
   *     tint, hue, pixel(i, j, color?) -> false when transparent, else true (and `color` is set) }
   */
  snapshot() {
    if (!this._def || !this._sheet) return null;
    const s = this._sheet, r = this.material.uniforms.uRect.value, [tw, th] = s.meta.size;
    const w = Math.round(Math.abs(r.z - r.x) * tw), h = Math.round((r.w - r.y) * th);
    const x0 = Math.round(Math.min(r.x, r.z) * tw), y0 = Math.round((1 - r.w) * th), flip = r.x > r.z;
    const hue = this.hue, tint = this.tint.clone();
    const ch = Math.cos(hue), sh = Math.sin(hue);
    const pixel = (i, j, color) => {
      if (i < 0 || j < 0 || i >= w || j >= h) return false;
      const px = sheetPixels(s);
      const o = ((y0 + j) * px.w + x0 + (flip ? w - 1 - i : i)) * 4;
      if (px.data[o + 3] < 128) return false;
      if (color) {
        color.setRGB(px.data[o] / 255, px.data[o + 1] / 255, px.data[o + 2] / 255, THREE.SRGBColorSpace);
        if (hue) { // the shader's rotation about the grey axis
          _rgb.set(color.r, color.g, color.b);
          _cr.crossVectors(_k, _rgb);
          const d = _k.dot(_rgb) * (1 - ch);
          color.setRGB(_rgb.x * ch + _cr.x * sh + _k.x * d, _rgb.y * ch + _cr.y * sh + _k.y * d, _rgb.z * ch + _cr.z * sh + _k.z * d);
        }
        color.multiply(tint);
      }
      return true;
    };
    return { texture: s.texture, rect: r.clone(), size: [w, h], matrix: this.mesh.matrixWorld.clone(), tint, hue, pixel };
  }

  /** Start an animation. Looping ones return a resolved Promise; one-shots resolve when they end. */
  play(name, opts = {}) {
    // its monster has fallen: only its death animation may play (opts.death), not the rest of an attack
    if (this._dead() && !opts.death) return Promise.resolve(false);
    if (!this._def) {
      // the sheet is still loading: start as soon as it is in (a later play()/show() replaces this one)
      this._settle(false);
      return new Promise((res) => { this._res = res; this._pending = () => { this._res = null; this.play(name, opts).then(res); }; });
    }
    const a = this._def.anims[name];
    if (!a) { console.warn(`sprite ${this.name}: no anim "${name}"`); return Promise.resolve(false); }
    const loop = opts.loop ?? !!a.loop;
    if (this.anim === name && this._a === a && !opts.restart && (loop || this._res)) {
      if (opts.speed != null) this.speed = opts.speed;
      return loop ? DONE : new Promise((res) => { const prev = this._res; this._res = (v) => { prev && prev(v); res(v); }; });
    }
    this._settle(false);
    this.anim = name;
    this._a = a;
    this._i = 0;
    this._t = 0;
    this.speed = opts.speed ?? 1;
    this._loop = loop;
    this._cb = opts.onEvent || null;
    this._enter(0);
    if (loop) return DONE;
    return new Promise((res) => { this._res = res; });
  }

  /** Hold one frame (stops the running animation). */
  show(frame, flip) {
    if (this._dead()) return this;
    this._settle(false);
    this._pending = null;
    if (!this._def) { this._pending = () => this.show(frame, flip); return this; }
    if (!this._def.frames[frame]) { console.warn(`sprite ${this.name}: no frame "${frame}"`); return this; }
    this.anim = null;
    this._a = null;
    this.frame = frame;
    this._frameFlip = false;
    if (flip != null) this.flip = flip;
    return this;
  }

  /** Stop the running animation and hold the frame on screen (a monster's death). */
  freeze() {
    this._settle(false);
    this._pending = null;
    this._a = null;
    this.anim = null;
    return this;
  }

  /** Point the art (drawn pointing screen-left) along a world direction, e.g. a projectile's flight. */
  aim(from, to) {
    this._aim = (this._aim || new THREE.Vector3()).copy(to).sub(from);
    return this;
  }

  /** Advance the animation by dt seconds. Called automatically when the owner has a clock `t`. */
  update(dt) {
    if (this._hurt > 0) this._hurt -= dt;
    const a = this._a;
    if (!a || !(dt > 0)) return;
    this._t += dt * 1000 * this.speed;
    const n = a.frames.length;
    let guard = n * 4;
    while (this._t >= a.ms[this._i] && guard-- > 0) {
      this._t -= a.ms[this._i];
      if (this._i + 1 < n) this._enter(this._i + 1);
      else if (this._loop) this._enter(0);
      else { this._t = 0; this._settle(true); break; } // holds the last frame
      if (this._a !== a) return; // an event handler started something else
    }
  }

  dispose() {
    this._disposed = true;
    this._settle(false);
    this.mesh.onBeforeRender = () => {};
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
    this.material.dispose();
  }

  // ---- internals ----------------------------------------------------------------------------------
  _attach(s) {
    const def = s.meta.sprites[this.name];
    if (!def) { console.error(`sheet ${this.sheetName}: no sprite "${this.name}"`); return; }
    this._sheet = s;
    this._def = def;
    this.material.uniforms.map.value = s.texture;
    this.material.uniforms.uSheet.value.set(s.meta.size[0], s.meta.size[1]);
    this.ready = true;
    /** the sprite's sheet entry: cell, anchor, pivot, frames, anims, points, sets */
    this.def = def;
    if (!this.frame) this.frame = def.frames.idle_0 ? 'idle_0' : Object.keys(def.frames)[0];
    const p = this._pending;
    this._pending = null;
    if (p) p();
    this.mesh.visible = true;
  }

  _enter(i) {
    const a = this._a;
    this._i = i;
    this.frame = a.frames[i];
    this._frameFlip = !!(a.flip && a.flip[i]);
    const ev = a.events && a.events[i];
    if (ev) {
      if (this._cb) this._cb(ev, i);
      if (this.onEvent) this.onEvent(ev, i);
    }
  }

  /** the owner monster has fallen (the engine sets e.alive = false when it dies) */
  _dead() { return this.deathLock && !!this.owner && this.owner.alive === false; }

  _settle(done) {
    const r = this._res;
    this._res = null;
    if (r) r(done);
  }

  // the owner's clock drives the animation (safe to call more than once per frame)
  _tick() {
    const o = this.owner;
    if (!o || typeof o.t !== 'number' || o.t === this._lastT) return;
    let dt = this._lastT == null ? 0 : o.t - this._lastT;
    this._lastT = o.t;
    if (!(dt > 0) || dt > 0.25) dt = 0;
    if (this.autoHurt && o.flash > 0) this._hurt = HURT_HOLD;
    this.update(dt);
  }

  /** the frame on screen right now (the hurt frame overrides the animation while it shows) */
  get shown() {
    return this._hurt > 0 && this._def && this._def.frames[this.hurtFrame] ? this.hurtFrame : this.frame;
  }

  /**
   * A named point of the frame on screen (sheet `points`, e.g. the boss tower's 'hub' or an arm's 'hand'),
   * in art pixels from the anchor (x right, y down). Returns `out` ([x, y]) or null.
   */
  point(name, out = [0, 0]) {
    const def = this._def;
    const p = def && def.points && def.points[this.shown] && def.points[this.shown][name];
    if (!p) return null;
    out[0] = p[0] - def.anchor[0];
    out[1] = p[1] - def.anchor[1];
    return out;
  }

  /** World position of a cell pixel ([x, y]) or a named point of the current frame, as last drawn. */
  worldPoint(p, target = new THREE.Vector3()) {
    const def = this._def;
    if (!def) return target.setFromMatrixPosition(this.object.matrixWorld);
    if (typeof p === 'string') p = (def.points && def.points[this.shown] && def.points[this.shown][p]) || def.anchor;
    const [cw, ch] = def.cell;
    const fx = (this.flip !== this._frameFlip) !== this.faceFlip ? cw - p[0] : p[0];
    return target.set(fx / cw - 0.5, 0.5 - p[1] / ch, 0).applyMatrix4(this.mesh.matrixWorld);
  }

  _beforeRender(camera) {
    this._tick();
    const def = this._def;
    if (!def) return;
    const at = this.attach;
    if (at && at.to) {
      at.to._tick();
      const p = at.to.point(at.point, _pt);
      if (p) this.offset.set(p[0] + at.to.offset.x, p[1] + at.to.offset.y);
    }

    const node = this.object;
    const m = node.matrixWorld.elements, c = camera.matrixWorld.elements;
    _pos.set(m[12], m[13], m[14]);
    const dx = c[12] - _pos.x, dy = c[13] - _pos.y, dz = c[14] - _pos.z;
    const camYaw = Math.atan2(dx, dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    _euler.set(Math.max(0, pitch) * this.tilt, camYaw, 0);
    _quat.setFromEuler(_euler);
    _pos.y += 0.01;
    if (this.layer) {
      // layers of one enemy share a plane: nudge the nearer ones towards the camera
      const d = (this.layer * 0.02) / (Math.hypot(dx, dy, dz) || 1);
      _pos.x += dx * d; _pos.y += dy * d; _pos.z += dz * d;
    }

    // frame
    const frame = this.shown;
    const flip = (this.flip !== this._frameFlip) !== this.faceFlip;
    const key = frame + (flip ? '|f' : '');
    if (key !== this._drawn) {
      const f = def.frames[frame];
      if (f) {
        this._drawn = key;
        const [tw, th] = this._sheet.meta.size, [cw, ch] = def.cell;
        const u0 = f[0] / tw, u1 = (f[0] + cw) / tw, v1 = 1 - f[1] / th, v0 = 1 - (f[1] + ch) / th;
        this.material.uniforms.uRect.value.set(flip ? u1 : u0, v0, flip ? u0 : u1, v1);
      }
    }

    // unit quad -> cell, anchored, squashed, rolled about the pivot (all in the billboard's plane)
    const px = this._sheet.meta.px * this.scale;
    const [cw, ch] = def.cell;
    const sx = Math.hypot(m[0], m[1], m[2]) * px, sy = Math.hypot(m[4], m[5], m[6]) * px;
    const ax = flip ? cw - def.anchor[0] : def.anchor[0];
    const e = _a.elements;
    _a.identity();
    e[0] = cw * sx; e[5] = ch * sy;
    const ox = flip ? -this.offset.x : this.offset.x;
    e[12] = (cw / 2 - ax + ox) * sx; e[13] = (def.anchor[1] - ch / 2 - this.offset.y) * sy;
    let rot = this.faceFlip ? -this.rot : this.rot; // a mirrored monster tilts the mirrored way
    if (this._aim) {
      // screen direction of the aim vector; the art points to screen-left
      const rx = this._aim.x * c[0] + this._aim.y * c[1] + this._aim.z * c[2];
      const ry = this._aim.x * c[4] + this._aim.y * c[5] + this._aim.z * c[6];
      rot += Math.atan2(ry, rx) - Math.PI;
    }
    if (rot) {
      const pv = def.pivot || def.anchor;
      const pxv = ((flip ? cw - pv[0] : pv[0]) - ax + ox) * sx, pyv = (def.anchor[1] - pv[1] - this.offset.y) * sy;
      const cs = Math.cos(rot), sn = Math.sin(rot);
      // R about (pxv, pyv), applied after the scale/offset above
      const a0 = e[0], a5 = e[5], t0 = e[12] - pxv, t1 = e[13] - pyv;
      e[0] = cs * a0; e[1] = sn * a0;
      e[4] = -sn * a5; e[5] = cs * a5;
      e[12] = cs * t0 - sn * t1 + pxv; e[13] = sn * t0 + cs * t1 + pyv;
    }
    _m.compose(_pos, _quat, _scl);
    this.mesh.matrixWorld.multiplyMatrices(_m, _a);

    // the blob shadow stays on the ground under the body and shrinks with height
    const sh = this.shadow;
    if (sh && sh.parent) {
      const pm = sh.parent.matrixWorld.elements;
      const ps = Math.hypot(pm[4], pm[5], pm[6]) || 1;
      const h = Math.max(0, m[13]);
      sh.position.y = (0.02 - pm[13]) / ps;
      sh.scale.setScalar(this._shadowBase / (1 + h * 0.3));
      sh.userData.lift = h; // it slides away from the sun with the silhouette (src/shadows.js)
      sh.visible = m[13] > -0.1; // still under the ground (digging out / waiting its turn): no shadow yet
    }
  }
}

/**
 * Give an enemy `e` (CONTRACT.md §2) a sprite body: call it in EnemyDef.build(e, kit).
 * Returns the PixelSprite (also stored as e.sprite). opts: see the top of this file.
 */
/** the sprite's silhouette on the ground (src/shadows.js) */
function addCastShadow(sp, e) {
  const node = sp.object;
  const sh = castShadow(sp.mesh, {
    map: sp.material.uniforms.map, rect: sp.material.uniforms.uRect,
    anchor: (out) => { const m = node.matrixWorld.elements; out.set(m[12], m[13], m[14]); },
    ground: 0,
  });
  (e.root || node).add(sh);
  sp.castShadow = sh;
}

export function spriteEnemy(e, sheet, name, opts = {}) {
  const sp = new PixelSprite(sheet, name, { ...opts, node: e.body, owner: e, deathLock: true });
  addCastShadow(sp, e);
  e.sprite = sp;
  if (!e.mats) e.mats = [];
  if (!e.data) e.data = {};
  // what the engine needs from a "material": emissive for the flash, color for the death burst
  e.mats.unshift({ color: new THREE.Color(opts.burst ?? 0xffffff), emissive: sp.flash, isSpriteFlash: true });
  let sh = e.shadow;
  if (!sh && e.root) {
    // engines that do not keep e.shadow (the zone viewer): reuse a blob that is already on the root
    sh = e.root.children.find((ch) => ch !== e.body && ch.isMesh && ch.material && ch.material.depthWrite === false) || null;
    if (!sh) {
      const size = opts.shadow ?? (e.radius ?? 0.7) * 2.8;
      sh = opts.kit && opts.kit.blobShadow ? opts.kit.blobShadow(size) : ownShadow(size);
      e.root.add(sh);
    }
  }
  if (sh) {
    sp.shadow = sh;
    sp._shadowBase = opts.shadow && e.radius ? opts.shadow / (e.radius * 2.8) : 1;
  }
  return sp;
}

/**
 * One more sprite on the same enemy (a boss built from layers: sails behind, arms in front).
 * It follows e.body like the main sprite, runs on e's clock and flashes with it; stored as e.layers[key].
 * opts: layer (draw order; the main sprite is 0, negative = behind), offset [x, y] in art px,
 *       attach { to: sprite, point } to ride on a named point of another sprite's frame, autoHurt = false.
 */
export function spriteLayer(e, sheet, name, opts = {}) {
  const sp = new PixelSprite(sheet, name, { autoHurt: false, ...opts, node: e.body, owner: e, deathLock: true });
  if (opts.castShadow !== false) addCastShadow(sp, e);
  if (!e.mats) e.mats = [];
  e.mats.push({ color: new THREE.Color(opts.burst ?? 0xffffff), emissive: sp.flash, isSpriteFlash: true });
  (e.layers || (e.layers = {}))[opts.key || name] = sp;
  return sp;
}

/** A small free sprite (projectile, pickup): add `.object` to the scene and move it. */
export function spriteProp(sheet, name, opts = {}) {
  const sp = new PixelSprite(sheet, name, { autoHurt: false, tilt: 0, ...opts });
  if (opts.frame) sp.show(opts.frame);
  return sp;
}
