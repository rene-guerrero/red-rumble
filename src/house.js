// The hero's house: the title screen's background. A small 2.5D diorama (a box room of pixel-textured
// planes, with flat pixel cards for the furniture) that lives far away from the battle arena.
//
//   const house = new House(scene)
//   house.show(save) / house.hide()      visible only on the title; show() also re-reads the unlocked weapons
//   house.setGear(save)                  weapon rack (every unlocked weapon) and the two armour stands
//   house.update(dt)                     fire, sparks, steam, clock, cat, curtains, dust, window view, the drag easing
//   house.frame(camera, pos, look)       writes the title camera (default framing + the player's pan)
//   house.viewShift(aspect)              how far the picture slides up (portrait: the menu covers the bottom)
//   house.bindDrag(el)                   drag / swipe on `el` (not on its buttons) pans; it eases back on release
//   house.seat, house.heroDir, house.heroTint   where the hero sits, the drawing to use, his interior light
//   fadeThrough(fn) / fadeIn(until)      the black wipe between the house and a zone
//
//   house.lightHero(hero, on)            the fire's one-pixel rim light on the hero while he sits here
//   house.rumble(k)                      a tremor now (k 0..1); they also come by themselves, see RUMBLE below
//
// Art: art/house.px.js -> public/sprites/house*.png (npm run house): crisp pixel art, nearest-neighbour.
// Light: no real lights. The art is untouched; only the light on it is smooth. One small shader multiplies
// every texel by ambient + soft pools (lantern, fire, candle, window), darkens the room's corners and grades
// the colour; on top come bloom halos, god rays, a warm haze, a mirror of the room in the floor boards and a
// light vignette. Halos and rays are depth-tested at their source, so whatever stands in front of a flame
// (the hero, his stool, the pot) covers its glow. (?time=night | day in the URL previews a time of day.)
import * as THREE from 'three';
import { loadScenery, PX } from './zones/scenery.js';
import { getDaytime } from './daytime.js';
import { playSfx } from './audio.js';

// room, in sprite pixels: x across (-HW..HW), y up, z from the back wall (0) to the open front (D)
const W = 152, H = 72, D = 80, HW = W / 2;
const ORIGIN = new THREE.Vector3(300, 0, 0); // far from the arena (the camera's far plane is 120)
const WIN = { x: 2, y: 18, w: 36, h: 28 };   // the hole in the back wall (x = centre, y = bottom)
const SEAT = { x: -31, z: 32, lift: 5 };     // the stool; the hero is lifted onto it
const RACK = { x: 49, y: 40, order: ['sword', 'axe', 'katana', 'spear', 'bow'] };
const LANTERN = { x: -8, y: 46, z: 40.6 };   // hangs from the middle beam
const TABLE = { x: 32, z: 40 };
const CLOCK = { x: -32, y: 36 };             // bottom of the wall clock, between the hearth and the window
const MANTEL = 36;                           // top of the mantel shelf (the tapers stand on it)
const CAT = { x: WIN.x - 7, y: 13, z: 4.5 }; // asleep on the window seat
const STANDS = [44, 56, 62, 64];             // armour stands: x, x, z, z
const VOID = 0x1a0f0c;

// ---- the rumble that comes before (docs/rift-plan.md) -------------------------------------------------
// Now and then the ground growls under the house: a low sound, a small shake in whole pixels, dust and
// little stones out of the beams, the lantern swings, the jars hop, the cat's ears go flat, the fire ducks.
// It grows with the zones cleared (index = how many of these four), and stops for good once the Rift is beaten.
const RUMBLE_ZONES = ['plains', 'forest', 'desert', 'snow'];
const RUMBLE = [ // k: strength 0..1; wait: seconds between two rumbles (min, max)
  { k: 0.22, wait: [170, 300] }, // nothing cleared: rare, and so faint it could be the wind
  { k: 0.42, wait: [90, 150] },
  { k: 0.62, wait: [70, 120] },
  { k: 0.82, wait: [55, 100] },
  { k: 1.0, wait: [40, 70] },    // Snowpeak cleared: the strongest, the most often
];
// dev: ?rumble = one 2 s after the house loads (then the normal rhythm); ?rumble=0..4 also picks the strength
let RUMBLE_TEST = null;
try { const q = new URLSearchParams(location.search); if (q.has('rumble')) RUMBLE_TEST = q.get('rumble'); } catch { /* no location */ }
const GRIT = ['dust_0', 'dust_1', 'puff_0', 'puff_1', 'puff_2', 'pebble_0', 'pebble_1', 'pebble_2'];
const BEAM_Y = H - 7; // the underside of the tie beams (they span the room at the eaves)
// the roof: an A-frame seen from inside. The side walls stop at the eaves (y = H); two sloped planes climb
// at 1:2 to the ridge over the middle of the room, and the back wall ends in a triangular gable.
const RISE = HW / 2, RIDGE = H + RISE;
const RAFTERS = [0.9, 20, 40, 60, D - 0.3];  // z of each pair (40 and the front one sit on a tie beam: trusses)
const ATTIC = { x: 0, y: H + 18 };          // the round window in the gable (its centre)
const roofY = (x) => H + RISE * (1 - Math.abs(x) / HW);
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

const wx = (x) => ORIGIN.x + x * PX, wy = (y) => ORIGIN.y + y * PX, wz = (z) => ORIGIN.z + z * PX;
const clamp = THREE.MathUtils.clamp;

// ---- light shader -----------------------------------------------------------------------------------
const LIGHTS = 4; // lantern, fire, candle, window
const VERT = /* glsl */ `
attribute float aMul;
varying vec2 vUv;
varying vec3 vW;
varying float vMul;
void main() {
  vUv = uv;
  vMul = aMul;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uAmbient;
uniform vec4 uLPos[${LIGHTS}];  // xyz, radius
uniform vec3 uLCol[${LIGHTS}];
uniform float uPx;
uniform vec4 uRoom;   // room: centre x, half width, height (the eaves), depth (world)
uniform float uRoof;  // how far the ridge rises above the eaves (world)
uniform float uAlpha; // the floor lets the mirrored room show through
varying vec2 vUv;
varying vec3 vW;
varying float vMul;
void main() {
  vec4 c = texture2D(map, vUv); // the art: nearest-neighbour, crisp
  if (c.a < 0.5) discard;
  vec3 P = vW;
  #ifdef MIRROR
  // the room upside down under the floor: only what the eye sees THROUGH the floor, fading with depth
  P.y = -P.y;
  float mt = cameraPosition.y / (cameraPosition.y - vW.y);
  vec3 hit = cameraPosition + (vW - cameraPosition) * mt;
  float deep = P.y / (30.0 * uPx);
  if (deep < 0.0 || deep > 1.0 || hit.z > uRoom.w || abs(hit.x - uRoom.x) > uRoom.y) discard;
  #endif
  #ifdef UNLIT
  vec3 col = c.rgb * vMul;
  #else
  // the light is worked out per screen pixel: smooth pools, no bands, no dither
  vec3 light = uAmbient;
  for (int i = 0; i < ${LIGHTS}; i++) {
    float f = clamp(1.0 - distance(P, uLPos[i].xyz) / uLPos[i].w, 0.0, 1.0);
    light += uLCol[i] * f * f;
  }
  // corners: where two of the room's faces meet it gets darker (the median of the three distances)
  // (the ceiling is the pitched roof: the distance to the slope above this point)
  float roof = uRoom.z + uRoof * (1.0 - abs(P.x - uRoom.x) / uRoom.y);
  vec3 r = vec3(max(uRoom.y - abs(P.x - uRoom.x), 0.0), min(P.y, max(roof - P.y, 0.0) * 0.894), P.z);
  float a = max(min(r.x, r.y), min(max(r.x, r.y), r.z));
  float ao = clamp(1.0 - a / (11.0 * uPx), 0.0, 1.0);
  light *= 1.0 - 0.62 * ao * ao;
  vec3 col = c.rgb * min(light, vec3(1.9)) * vMul;
  // grade: richer colour, deeper shadows that lean cool
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = max(mix(vec3(l), col, 1.18), 0.0);
  vec3 cc = clamp(col, 0.0, 1.0);
  col = mix(col, cc * cc * (3.0 - 2.0 * cc), 0.35) + vec3(0.004, 0.003, 0.012) * (1.0 - min(l * 4.0, 1.0));
  #endif
  #ifdef MIRROR
  col *= 0.9 * (1.0 - deep) * (1.0 - deep);
  #endif
  gl_FragColor = vec4(col / uAlpha, uAlpha); // (the floor: its own colour in full, plus the mirror behind it)
  #include <colorspace_fragment>
}`;

// ---- geometry: many textured quads in one mesh ----------------------------------------------------------
class Quads {
  constructor(frames, size) {
    this.frames = frames; this.size = size;
    this.pos = []; this.uv = []; this.mul = []; this.idx = [];
  }
  /** corners bottom-left, bottom-right, top-right, top-left (world), uv rect u0 v0 u1 v1 */
  quad(a, b, c, d, u0, v0, u1, v1, mul = 1) {
    const n = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c, ...d);
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.mul.push(mul, mul, mul, mul);
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  /** a triangle: three corners (world), each with its own uv */
  tri(a, b, c, ua, ub, uc, mul = 1) {
    const n = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c);
    this.uv.push(...ua, ...ub, ...uc);
    this.mul.push(mul, mul, mul);
    this.idx.push(n, n + 1, n + 2);
  }
  /** frame -> [w, h, u0, v0, u1, v1]; o.cw / o.ch keep only the left cw px / the bottom ch px; o.flip mirrors */
  rect(name, o = {}) {
    const f = this.frames[name];
    if (!f) { console.warn('house: no sprite', name); return null; }
    const [tw, th] = this.size;
    const w = Math.min(o.cw || f[2], f[2]), h = Math.min(o.ch || f[3], f[3]);
    let u0 = f[0] / tw, u1 = (f[0] + w) / tw;
    const v0 = 1 - (f[1] + f[3]) / th, v1 = 1 - (f[1] + f[3] - h) / th;
    if (o.flip) [u0, u1] = [u1, u0];
    return [w, h, u0, v0, u1, v1];
  }
  /** upright card facing the camera side (+z): x = centre, y = bottom, in room pixels */
  up(name, x, y, z, o = {}) {
    const r = this.rect(name, o);
    if (!r) return this;
    const [w, h, u0, v0, u1, v1] = r, x0 = o.left ? x : x - w / 2;
    this.quad([wx(x0), wy(y), wz(z)], [wx(x0 + w), wy(y), wz(z)], [wx(x0 + w), wy(y + h), wz(z)], [wx(x0), wy(y + h), wz(z)], u0, v0, u1, v1, o.mul);
    return this;
  }
  /** lying on the floor: x, z = centre */
  flat(name, x, z, o = {}) {
    const r = this.rect(name, o);
    if (!r) return this;
    const [w, h, u0, v0, u1, v1] = r, y = wy(o.y ?? 0.15);
    this.quad([wx(x - w / 2), y, wz(z + h / 2)], [wx(x + w / 2), y, wz(z + h / 2)], [wx(x + w / 2), y, wz(z - h / 2)], [wx(x - w / 2), y, wz(z - h / 2)], u0, v0, u1, v1, o.mul);
    return this;
  }
  /** on a side wall (side = -1 left, +1 right), facing into the room: z = centre, y = bottom */
  side(name, side, z, y, o = {}) {
    const r = this.rect(name, o);
    if (!r) return this;
    const [w, h, u0, v0, u1, v1] = r, x = wx(side * (HW - (o.off ?? 0.4)));
    const z0 = side < 0 ? z - w / 2 : z + w / 2, z1 = side < 0 ? z + w / 2 : z - w / 2;
    this.quad([x, wy(y), wz(z0)], [x, wy(y), wz(z1)], [x, wy(y + h), wz(z1)], [x, wy(y + h), wz(z0)], u0, v0, u1, v1, o.mul);
    return this;
  }
  mesh(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aMul', new THREE.Float32BufferAttribute(this.mul, 1));
    g.setIndex(this.idx);
    const m = new THREE.Mesh(g, material);
    m.frustumCulled = false;
    return m;
  }
}

// ---- dynamic quads: each slot shows one of its frames (or nothing) at its place, one draw call ----------
class Live extends Quads {
  constructor(frames, size) { super(frames, size); this.slots = []; this.dirty = false; }
  /** names: the frames this slot can show; x = centre (or left edge with o.left), y = bottom, in room px */
  add(names, x, y, z, o = {}) {
    this.slots.push({ rects: names.map((n) => this.rect(n, o)), x, y, z, left: o.left, cur: -2, dx: 0, dy: 0 });
    this.quad([0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], 0, 0, 0, 0, o.mul ?? 1);
    return this.slots.length - 1;
  }
  mesh(material) {
    const m = super.mesh(material);
    this.posA = m.geometry.attributes.position; this.uvA = m.geometry.attributes.uv;
    this.posA.setUsage(THREE.DynamicDrawUsage); this.uvA.setUsage(THREE.DynamicDrawUsage);
    this.slots.forEach((_, i) => this.set(i, -1));
    return m;
  }
  /** show frame f (-1: hide), moved by dx, dy px; `force` after changing the slot's x / z */
  set(i, f, dx = 0, dy = 0, force = false) {
    const s = this.slots[i];
    if (!force && s.cur === f && s.dx === dx && s.dy === dy) return;
    s.cur = f; s.dx = dx; s.dy = dy;
    const P = this.posA.array, o = i * 12, r = f >= 0 && s.rects[f];
    if (!r) { P.fill(0, o, o + 12); } else {
      const [w, h, u0, v0, u1, v1] = r, x0 = wx((s.left ? s.x : s.x - w / 2) + dx), x1 = x0 + w * PX;
      const y0 = wy(s.y + dy), y1 = y0 + h * PX, z = wz(s.z);
      P.set([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z], o);
      this.uvA.array.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8);
    }
    this.dirty = true;
  }
  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    this.posA.needsUpdate = true; this.uvA.needsUpdate = true;
  }
}

// ---- fade between the house and a zone -------------------------------------------------------------------
let fadeEl = null, fadeBusy = false;
function fader() {
  if (fadeEl) return fadeEl;
  fadeEl = document.createElement('div');
  fadeEl.id = 'house-fade';
  fadeEl.style.cssText = 'position:absolute;inset:0;z-index:900;background:#1a0f0c;opacity:0;pointer-events:none;';
  (document.getElementById('app') || document.body).appendChild(fadeEl);
  return fadeEl;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function setFade(on, ms) {
  const el = fader();
  el.style.transition = ms ? `opacity ${ms}ms steps(6)` : 'none';
  el.style.pointerEvents = on ? 'auto' : 'none';
  void el.offsetWidth;
  el.style.opacity = on ? '1' : '0';
  return sleep(ms);
}
let fadeQueue = Promise.resolve();
const queued = (fn) => (fadeQueue = fadeQueue.then(fn, fn));
/** black out in a few steps, run `mid` (swap the scene), come back. Clicks are swallowed meanwhile. */
export function fadeThrough(mid) {
  if (fadeBusy) return fadeQueue; // one at a time: a second press while it runs does nothing
  fadeBusy = true;
  return queued(async () => {
    await setFade(true, 240);
    try { mid(); } catch (e) { console.error(e); }
    await sleep(90);
    await setFade(false, 360);
    fadeBusy = false;
  });
}
/** start black and come up (once `until` has settled, if given): used when the title opens */
export function fadeIn(until = null) {
  setFade(true, 0);
  return queued(async () => {
    try { if (until) await Promise.race([until, sleep(2500)]); } catch { /* show whatever loaded */ }
    await sleep(60);
    await setFade(false, 420);
  });
}

// ---- the house -------------------------------------------------------------------------------------
const WHITE = new THREE.Color(1, 1, 1);
const _c = new THREE.Color();
const css = (h) => '#' + h.toString(16).padStart(6, '0');
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// the window view (a small canvas behind the hole): its size, and where the hole sits in it
const SKY_W = 64, SKY_H = 48;
const HOLE = { x0: (SKY_W - WIN.w) / 2, y0: (SKY_H - WIN.h) / 2 };
const STARS = Array.from({ length: 24 }, (_, i) => [Math.floor(HOLE.x0 + 1 + hash(i) * (WIN.w - 2)), Math.floor(HOLE.y0 + 1 + hash(i + 40) * 17), i]);

export class House {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);

    /** where the hero sits (world), which drawing he uses, and his light (a material colour) */
    this.seat = new THREE.Vector3(wx(SEAT.x), wy(SEAT.lift), wz(SEAT.z));
    this.heroDir = 'E'; // side view, as in battle: he faces into the room, towards the window
    this.heroTint = new THREE.Color(1, 1, 1);

    this.uniforms = {
      uAmbient: { value: new THREE.Color(1, 1, 1) },
      uLPos: { value: [
        new THREE.Vector4(wx(LANTERN.x), wy(LANTERN.y + 6), wz(LANTERN.z + 1), 66 * PX), // lantern
        new THREE.Vector4(wx(-56), wy(12), wz(9), 60 * PX),                               // fire
        new THREE.Vector4(wx(TABLE.x + 3), wy(27), wz(TABLE.z + 1), 26 * PX),            // candle
        new THREE.Vector4(wx(WIN.x - 4), wy(WIN.y + 10), wz(10), 74 * PX),               // window
      ] },
      uLCol: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
      uPx: { value: PX },
      uRoom: { value: new THREE.Vector4(wx(0), HW * PX, H * PX, D * PX) },
      uRoof: { value: RISE * PX },
    };
    this.lamp = 0;        // 0..1: lantern and candles are lit (the hearth fire always burns)
    this.pan = new THREE.Vector2();    // the player's look-around offset (world units), eased
    this.panVel = new THREE.Vector2();
    this.panGoal = new THREE.Vector2();
    this.dragging = false;
    this.t = 0;
    this.dayKey = '';
    this.dayTimer = 0;
    this.skyTimer = 0;
    this.save = null;
    this.loaded = false;
    this.quake = null;          // the rumble that is running: { t, k, seed }
    this.rumbleIn = Infinity;   // seconds until the next one
    this.rumbleLevel = 0;
    this.rumbleTest = RUMBLE_TEST !== null;
    this.shakeX = 0; this.shakeY = 0; // the camera's shake, in world units (whole art pixels)
    this.fireDip = 0;
    this.lanternSwing = 0;
    this.fireBase = new THREE.Color();

    // a dark shell, so nothing of the arena's sky or fog colour ever shows round the room
    const shell = new THREE.Mesh(new THREE.BoxGeometry(70, 50, 70), new THREE.MeshBasicMaterial({ color: VOID, side: THREE.BackSide, fog: false }));
    shell.position.set(wx(0), wy(H / 2), wz(D));
    shell.frustumCulled = false;
    this.group.add(shell);

    this.ready = loadScenery('house', ['wall', 'floor']).then((s) => this._build(s)).catch((e) => console.error('house failed to load', e));
  }

  /** the lit material for a texture; defs: MIRROR (the room under the floor), UNLIT (things that glow) */
  _mat(map, defs = null) {
    return new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, map: { value: map }, uAlpha: { value: 1 } },
      defines: { ...defs }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    });
  }

  _build(s) {
    this.art = s;
    const g = this.group;
    const lit = this.lit = this._mat(s.atlas);
    const glow = this.glow = new THREE.MeshBasicMaterial({ map: s.atlas, alphaTest: 0.5, fog: false, toneMapped: false, side: THREE.DoubleSide });
    const q = () => new Quads(s.frames, s.size);
    const seq = (name, n) => Array.from({ length: n }, (_, i) => `${name}_${i}`);

    // ---- shell of the room: repeating planks (uv in tiles of 32 px) ----
    const T = 32;
    const walls = new Quads({}, [1, 1]);
    const wall = (x0, y0, x1, y1, mul = 1) => walls.quad([wx(x0), wy(y0), wz(0)], [wx(x1), wy(y0), wz(0)], [wx(x1), wy(y1), wz(0)], [wx(x0), wy(y1), wz(0)], (x0 + HW) / T, y0 / T, (x1 + HW) / T, y1 / T, mul);
    const hx0 = WIN.x - WIN.w / 2, hx1 = WIN.x + WIN.w / 2, hy0 = WIN.y, hy1 = WIN.y + WIN.h;
    wall(-HW, 0, hx0, H); wall(hx1, 0, HW, H); wall(hx0, 0, hx1, hy0); wall(hx0, hy1, hx1, H);
    for (const sd of [-1, 1]) {
      const x = wx(sd * HW);
      walls.quad([x, wy(0), wz(sd < 0 ? D : 0)], [x, wy(0), wz(sd < 0 ? 0 : D)], [x, wy(H), wz(sd < 0 ? 0 : D)], [x, wy(H), wz(sd < 0 ? D : 0)], sd < 0 ? D / T : 0, 0, sd < 0 ? 0 : D / T, H / T, 0.84);
    }
    // the gable: the back wall goes on up to the ridge as a triangle, its boards upright (uv turned a quarter)
    walls.tri([wx(-HW), wy(H), wz(0)], [wx(HW), wy(H), wz(0)], [wx(0), wy(RIDGE), wz(0)], [H / T, 0], [H / T, W / T], [RIDGE / T, HW / T], 0.86);
    // the two roof slopes, eave to ridge: the same planks running along the ridge, in shadow
    const SL = Math.hypot(HW, RISE);
    for (const sd of [-1, 1]) {
      const x = wx(sd * HW), u0 = sd < 0 ? D / T : 0, u1 = sd < 0 ? 0 : D / T;
      walls.quad([x, wy(H), wz(sd < 0 ? D : 0)], [x, wy(H), wz(sd < 0 ? 0 : D)], [wx(0), wy(RIDGE), wz(sd < 0 ? 0 : D)], [wx(0), wy(RIDGE), wz(sd < 0 ? D : 0)], u0, 0, u1, SL / T, sd < 0 ? 0.78 : 0.68);
    }
    // the cut edge of the floor at the open front
    walls.quad([wx(-HW - 6), wy(-8), wz(D)], [wx(HW + 6), wy(-8), wz(D)], [wx(HW + 6), wy(0), wz(D)], [wx(-HW - 6), wy(0), wz(D)], 0, 0, (W + 12) / T, 0.25, 0.45);
    const wallMat = this._mat(s.tex.wall), wallMesh = walls.mesh(wallMat);
    g.add(wallMesh);

    const ft = s.tex.floor; // seen at a low angle: mipmaps keep the board lines calm
    ft.minFilter = THREE.LinearMipmapLinearFilter; ft.generateMipmaps = true; ft.anisotropy = 4; ft.needsUpdate = true;
    const floor = new Quads({}, [1, 1]);
    floor.quad([wx(-HW), wy(0), wz(D)], [wx(HW), wy(0), wz(D)], [wx(HW), wy(0), wz(0)], [wx(-HW), wy(0), wz(0)], 0, D / T, W / T, 0);
    const floorMat = this._mat(ft), floorMesh = floor.mesh(floorMat);
    g.add(floorMesh);

    // ---- furniture and decoration (static: one mesh) ----
    const b = q();
    for (let x = -HW; x < HW; x += 32) b.up('skirting', x, 0, 0.3, { left: true, cw: Math.min(32, HW - x) });
    for (const z of [40, D - 0.3]) for (let x = -HW; x < HW; x += 32) b.up('beam', x, H - 7, z, { left: true, cw: Math.min(32, HW - x), mul: z < D - 1 ? 0.8 : 1 });
    for (const sd of [-1, 1]) for (const z of [0.5, D - 0.2]) for (let y = 0; y < H; y += 32) b.up('post', sd * (HW - 3), y, z, { ch: Math.min(32, H - y) });
    // the roof timbers: a tie beam along the foot of the gable, pairs of rafters climbing the slopes (the
    // further back, the more in shadow), and the ridge beam they meet under (its underside, two cheeks, cut end)
    for (let x = -HW; x < HW; x += 32) b.up('beam', x, H - 7, 0.45, { left: true, cw: Math.min(32, HW - x), mul: 0.72 });
    RAFTERS.forEach((z, i) => {
      const mul = 0.66 + 0.085 * i;
      b.up('rafter', -HW, H - 6, z, { left: true, mul }).up('rafter', 0, H - 6, z, { left: true, flip: true, mul });
    });
    const RB = { w: 3, y0: RIDGE - 9, y1: RIDGE - 1 }; // half width, underside, top
    for (let z = 0; z < D; z += 32) {
      const n = Math.min(32, D - z), r = b.rect('beam', { cw: n });
      if (!r) break;
      const [, , u0, v0, u1, v1] = r, za = wz(z), zb = wz(z + n);
      b.quad([wx(-RB.w), wy(RB.y0), za], [wx(-RB.w), wy(RB.y0), zb], [wx(RB.w), wy(RB.y0), zb], [wx(RB.w), wy(RB.y0), za], u0, v0, u1, v1, 0.8);
      for (const sd of [-1, 1]) b.quad([wx(sd * RB.w), wy(RB.y0), za], [wx(sd * RB.w), wy(RB.y0), zb], [wx(sd * RB.w), wy(RB.y1), zb], [wx(sd * RB.w), wy(RB.y1), za], u0, v0, u1, v1, 0.66);
    }
    b.up('ridge_end', 0, RB.y0 - 0.5, D - 0.1);
    // the chimney breast goes on up through the gable to the roof; the round attic window looks at the sky
    b.up('chimney', -70, H, 0.6, { left: true });
    b.up('attic', ATTIC.x, ATTIC.y - 10, 0.4);
    // back wall, left to right: hearth (stew pot, tapers on the mantel), clock, window, rack and shelf
    b.up('fireplace', -56, 0, 0.6);
    b.up('pot', -68, 2, 1.6);
    b.up('taper', -50, MANTEL, 1.0).up('taper', -45, MANTEL, 1.1);
    b.up('clock', CLOCK.x, CLOCK.y, 0.5);
    b.up('window', WIN.x, WIN.y - 6, 0.4);
    b.up('rod', WIN.x, WIN.y + WIN.h + 3, 1.3);
    b.up('flowerpot', WIN.x + 14, WIN.y - 3, 1.4);
    b.up('seat', WIN.x, 0, 4).up('pillow', WIN.x + 18, 13, 4.6);
    b.up('rack', RACK.x, RACK.y, 0.4);
    b.flat('shadow', 50, 13, { cw: 30 }).up('bed', 50, 0, 10, { flip: true });
    // the floor
    b.flat('rug', -8, 48, { y: 0.1 });
    b.flat('shadow', TABLE.x, TABLE.z + 2).up('table', TABLE.x, 0, TABLE.z);
    b.up('books', TABLE.x - 5, 15, TABLE.z + 0.4).up('mug', TABLE.x + 10, 15, TABLE.z + 0.4).up('candle', TABLE.x + 3, 15, TABLE.z + 0.6);
    b.flat('shadow_s', SEAT.x, SEAT.z - 0.5).up('stool', SEAT.x, 0, SEAT.z - 2);
    b.flat('shadow_s', -66, 67).up('fern', -66, 0, 66);
    b.flat('shadow_s', 68, 59).up('barrel', 68, 0, 58);
    b.flat('shadow_s', -64, 41).up('logs', -64, 0, 40);
    b.up('vine', 60, Math.round(roofY(60)) - 6 - 22, 20.3); // from the second rafter
    // hanging from the middle beam: dried herbs over the hearth
    b.up('herbs_1', -66, H - 7 - 14, 40.4).up('herbs_0', -59, H - 7 - 14, 40.4).up('herbs_2', -52, H - 7 - 16, 40.4).up('herbs_0', -46, H - 7 - 14, 40.4, { flip: true });
    // cobwebs in the front corners, under the front beam
    b.up('cobweb', -HW + 6, H - 7 - 10, D - 0.6, { left: true }).up('cobweb', HW - 18, H - 7 - 10, D - 0.6, { left: true, flip: true });
    b.side('door', -1, 50, 0);
    b.side('picture', 1, 46, 34);
    const staticMesh = b.mesh(lit);
    g.add(staticMesh);

    // ---- things that move: two dynamic batches (one draw call each), frames switched by uv ----
    const L = this.live = new Live(s.frames, s.size);
    const G = this.liveGlow = new Live(s.frames, s.size);
    this.slot = {
      curtainL: L.add(seq('curtain', 4), WIN.x - WIN.w / 2 - 8, WIN.y - 1, 1.2, { left: true }),
      curtainR: L.add(seq('curtain', 4), WIN.x + WIN.w / 2 - 3, WIN.y - 1, 1.2, { left: true, flip: true }),
      lanternOff: L.add(seq('lantern_off', 7), LANTERN.x, LANTERN.y, LANTERN.z),
      cat: L.add(seq('cat', 3), CAT.x, CAT.y, CAT.z), // asleep (breathing out, in), startled
      shelfHi: L.add(seq('shelf_hi', 3), WIN.x, WIN.y + WIN.h + 7, 0.5),   // at rest, two jiggles
      shelfLo: L.add(seq('shelf_lo', 3), RACK.x, RACK.y - 14, 0.5),
      tail: L.add(seq('cattail', 3), CAT.x + 9, CAT.y, CAT.z - 0.1, { left: true }),
      pendulum: L.add(seq('pendulum', 5), CLOCK.x, CLOCK.y + 4, 0.7),
      mhand: L.add(seq('mhand', 8), CLOCK.x, CLOCK.y + 18, 0.7),
      hhand: L.add(seq('hhand', 8), CLOCK.x, CLOCK.y + 19, 0.75),
      steam: [0, 1, 2].map(() => L.add(seq('steam', 4), -68, 13, 1.8)),
      fire: G.add([...seq('fire', 4), ...seq('firemid', 4), ...seq('firelow', 4)], -56, 6, 1.2), // full, ducking, low
      flame: G.add(seq('flame', 2), TABLE.x + 3, 23, TABLE.z + 0.7),
      taperFlames: [[-50, 1.05], [-45, 1.15]].map(([x, z]) => G.add(seq('flame', 2), x, MANTEL + 7, z)),
      lanternOn: G.add(seq('lantern_on', 7), LANTERN.x, LANTERN.y, LANTERN.z + 0.01),
      sparks: Array.from({ length: 7 }, () => G.add(['dot_x', 'dot_O', 'dot_o'], -56, 8, 1.4)),
    };
    // what a rumble shakes out of the beams: dust specks and little stones (a pool of slots, hidden until then)
    this.grit = Array.from({ length: 28 }, () => ({ slot: L.add(GRIT, 0, 0, 41, { mul: 1.25 }), on: false }));
    const glowMesh = G.mesh(glow);
    g.add(L.mesh(lit), glowMesh);
    this.sparks = this.slot.sparks.map((_, i) => ({ life: hash(i + 3), speed: 0.7 + hash(i + 9) * 0.6, x: 0 }));

    // the window's light: a pool on the floor and a faint shaft through the air (additive, tinted by the
    // sun or the moon), and dust motes drifting in it
    this.patchMat = new THREE.MeshBasicMaterial({ map: s.atlas, alphaTest: 0.5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    this.shaftMat = this.patchMat.clone();
    this.shaftMat.side = THREE.DoubleSide;
    this.patch = q().flat('lightpatch', WIN.x - 12, 30, { y: 0.3 }).mesh(this.patchMat);
    const sh = q(), r = sh.rect('lightpatch');
    if (r) { // top edge across the middle of the window, bottom edge across the middle of the pool
      const [, , u0, v0, u1, v1] = r, yT = WIN.y + WIN.h / 2, x0 = WIN.x - WIN.w / 2, x1 = WIN.x + WIN.w / 2;
      sh.quad([wx(x0 - 12), wy(0.4), wz(30)], [wx(x1 - 12), wy(0.4), wz(30)], [wx(x1), wy(yT), wz(0.9)], [wx(x0), wy(yT), wz(0.9)], u0, v0, u1, v1);
    }
    this.shaft = sh.mesh(this.shaftMat);
    this.dustMat = this.patchMat.clone();
    const M = this.liveDust = new Live(s.frames, s.size);
    this.motes = Array.from({ length: 30 }, (_, i) => ({ slot: M.add(['dot_w'], 0, 0, 0), a: hash(i + 1), b: hash(i + 21), c: hash(i + 51), sp: 0.5 + hash(i + 71) }));
    g.add(this.patch, this.shaft, M.mesh(this.dustMat));

    // ---- what the window looks at: a little canvas painted from the time of day ----
    this.sky = document.createElement('canvas');
    this.sky.width = SKY_W; this.sky.height = SKY_H;
    this.skyCtx = this.sky.getContext('2d');
    this.skyCtx.imageSmoothingEnabled = false;
    this.tinted = new Map(); // name|tint -> canvas, cleared when the time of day changes
    this.skyTex = new THREE.CanvasTexture(this.sky);
    this.skyTex.magFilter = this.skyTex.minFilter = THREE.NearestFilter;
    this.skyTex.generateMipmaps = false;
    this.skyTex.colorSpace = THREE.SRGBColorSpace;
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(SKY_W * PX, SKY_H * PX), new THREE.MeshBasicMaterial({ map: this.skyTex, fog: false, toneMapped: false }));
    bd.position.set(wx(WIN.x), wy(WIN.y + WIN.h / 2), wz(-8));
    bd.frustumCulled = false;
    g.add(bd);
    // the attic window shows a patch of the same sky, higher up (stars at night, a cloud drifting past by day)
    const ag = new THREE.PlaneGeometry(13 * PX, 13 * PX), au = (HOLE.x0 + 21) / SKY_W, av = 1 - (HOLE.y0 + 1) / SKY_H;
    ag.setAttribute('uv', new THREE.Float32BufferAttribute([au, av, au + 13 / SKY_W, av, au, av - 13 / SKY_H, au + 13 / SKY_W, av - 13 / SKY_H], 2));
    const attic = new THREE.Mesh(ag, bd.material);
    attic.position.set(wx(ATTIC.x), wy(ATTIC.y), wz(0.2));
    attic.frustumCulled = false;
    g.add(attic);
    this._cinema({ wallMesh, floorMesh, floorMat, staticMesh, glowMesh });

    this.loaded = true;
    this.dayKey = '';
    this._daytime();
    if (this.save) this.setGear(this.save);
  }

  // ---- gear ---------------------------------------------------------------------------------------
  /** at home he carries nothing: the rack shows every unlocked weapon, empty pegs for the rest */
  setGear(save) {
    this.save = save;
    if (!this.loaded) return;
    if (this.gear) { this.group.remove(this.gear); this.gear.geometry.dispose(); }
    const k = new Quads(this.art.frames, this.art.size);
    const u = save.unlocked || {};
    const has = (list, id) => Array.isArray(list) && list.includes(id);
    RACK.order.forEach((id, i) => {
      if (!has(u.weapons, id)) return;
      const f = this.art.frames['w_' + id];
      if (f) k.up('w_' + id, RACK.x - 17 + 8 * i, RACK.y + 12 - Math.round(f[3] / 2), 0.9);
    });
    // the armour stands are just furniture now (there's no armour to unlock)
    k.flat('shadow_s', STANDS[0], STANDS[2] + 1).up('stand_vest', STANDS[0], 0, STANDS[2]);
    k.flat('shadow_s', STANDS[1], STANDS[3] + 1).up('stand', STANDS[1], 0, STANDS[3]);
    this.gear = k.mesh(this.lit);
    this.group.add(this.gear);
  }

  show(save) {
    this.group.visible = true;
    this.pan.set(0, 0); this.panVel.set(0, 0); this.panGoal.set(0, 0);
    this.dragging = false;
    this.dayKey = '';
    if (save) this.setGear(save);
    this._daytime();
    this._rumblePlan(save || this.save);
  }

  hide() {
    this.group.visible = false;
    this.dragging = false;
    this._rumbleEnd();
  }

  // ---- the rumble -------------------------------------------------------------------------------------
  /** how strong and how often, from the save's cleared zones; and when the next one comes */
  _rumblePlan(save) {
    const cleared = (save && save.cleared) || [];
    this.rumbleLevel = RUMBLE_ZONES.filter((z) => cleared.includes(z)).length;
    this.rumbleCalm = cleared.includes('rift'); // the Red Rumble is beaten: the house is calm for good
    if (RUMBLE_TEST !== null) {
      this.rumbleCalm = false;
      if (/^[0-4]$/.test(RUMBLE_TEST)) this.rumbleLevel = +RUMBLE_TEST;
    }
    const [a, b] = RUMBLE[this.rumbleLevel].wait;
    this.rumbleIn = this.rumbleCalm ? Infinity : this.rumbleTest ? 2 : a + Math.random() * (b - a);
    this.rumbleTest = false;
  }

  /** a tremor, now. k = strength 0..1 (default: what the cleared zones give) */
  rumble(k = RUMBLE[this.rumbleLevel].k) {
    if (!this.loaded || !this.group.visible) return;
    k = clamp(k, 0.1, 1);
    this.quake = { t: 0, k, seed: Math.random() * 50 };
    playSfx('rumble', { gain: 0.3 + 0.7 * k });
    // dust from both beams (the middle one, and behind the front one); every fourth bit is a little stone
    const n = Math.round(5 + 21 * k);
    this.grit.forEach((p, i) => {
      p.on = i < n;
      if (!p.on) return;
      const front = Math.random() < 0.45, s = this.live.slots[p.slot];
      p.stone = k > 0.3 && i % 4 === 3;
      p.puff = !p.stone && i % 3 === 0;
      p.i = i;
      p.delay = 0.04 + Math.random() * (0.5 + 0.5 * k);
      p.x = Math.round((Math.random() * 2 - 1) * (HW - 10));
      p.y = BEAM_Y - 1;
      p.vx = p.stone ? (Math.random() - 0.5) * 8 : 0;
      p.vy = p.stone ? -6 : -(8 + Math.random() * 9);
      p.life = 1.5 + Math.random() * 1.5;
      p.hits = 0; p.rest = 0;
      s.z = front ? D - 1.4 : 40.8;
    });
  }

  /** per frame: the wait, then the running tremor (everything it moves reads this.quake) */
  _rumbleTick(dt) {
    if (!this.quake) {
      this.rumbleIn -= dt;
      if (this.rumbleIn <= 0) {
        const [a, b] = RUMBLE[this.rumbleLevel].wait;
        this.rumbleIn = a + Math.random() * (b - a);
        this.rumble();
      }
      if (!this.quake) return;
    }
    const q = this.quake, L = this.live, k = q.k;
    q.t += dt;
    const t = q.t;
    // the shake: whole art pixels, re-rolled 30 times a second, swelling fast and dying over a second
    const env = t < 0.12 ? t / 0.12 : Math.max(0, 1 - (t - 0.12) / 1.0);
    const amp = Math.max(1, Math.round(3 * k)) * env, step = Math.floor(t * 30);
    this.shakeX = Math.round((hash(step + q.seed) * 2 - 1) * (amp + 0.49)) * PX;
    this.shakeY = Math.round((hash(step * 1.7 + q.seed + 9) * 2 - 1) * (amp * 0.7 + 0.49)) * PX;
    if (env <= 0) this.shakeX = this.shakeY = 0;
    // the lantern is knocked into a wide swing that dies down; the fire ducks, then climbs back
    this.lanternSwing = k * 3.3 * Math.exp(-t / 1.5) * Math.sin(t * 6);
    this.fireDip = k * smooth(0, 0.25, t) * (1 - smooth(0.9, 2.4, t));
    // dust drifts down and fades; stones drop, bounce once and lie there a moment
    let busy = false;
    for (const p of this.grit) {
      if (!p.on) { L.set(p.slot, -1); continue; }
      const a = t - p.delay, s = L.slots[p.slot];
      if (a < 0) { busy = true; L.set(p.slot, -1); continue; }
      let f;
      if (p.stone) {
        if (p.rest > 0) { p.rest -= dt; if (p.rest <= 0) p.on = false; } else {
          p.vy -= 170 * dt; p.y += p.vy * dt; p.x += p.vx * dt;
          if (p.y <= 0) { p.y = 0; if (p.hits++ < 1) { p.vy = -p.vy * 0.28; p.vx *= 0.5; } else p.rest = 0.5 + hash(p.i) * 0.6; }
        }
        f = 5 + (p.i >> 2) % 3;
      } else if (p.puff && a < 0.3) f = 2 + Math.floor(a / 0.1); // it comes loose in a little puff
      else {
        const b = a - (p.puff ? 0.3 : 0);
        p.y = BEAM_Y - 1 + p.vy * b;
        if (b > p.life || p.y < 1) p.on = false;
        f = b > p.life * 0.6 ? (b > p.life * 0.85 && Math.floor(b * 12) % 2 ? -1 : 1) : 0;
        s.x = Math.round(p.x + Math.sin(b * 2.2 + p.i) * 1.5);
      }
      if (!p.on) { L.set(p.slot, -1); continue; }
      busy = true;
      if (p.stone) s.x = Math.round(p.x);
      else if (f >= 2) s.x = p.x;
      s.y = f >= 2 && f <= 4 ? BEAM_Y - 3 : Math.round(p.y);
      L.set(p.slot, f, 0, 0, true);
    }
    if (!busy && t > 3.2) this._rumbleEnd();
  }

  _rumbleEnd() {
    this.quake = null;
    this.lanternSwing = 0; this.fireDip = 0; this.shakeX = this.shakeY = 0;
    if (this.grit && this.live.posA) for (const p of this.grit) { p.on = false; this.live.set(p.slot, -1); }
  }

  // ---- time of day ----------------------------------------------------------------------------------
  _daytime() {
    const d = getDaytime(), look = d.look;
    const key = `${d.mode}|${Math.round(d.hour * 12)}`;
    if (key === this.dayKey) return;
    this.dayKey = key;
    this.day = d;
    const night = look.night;
    this.lamp = clamp(night * 5, 0, 1);
    // indoors: the outside tint, softened, and darker as the daylight goes
    const amb = this.uniforms.uAmbient.value.setHex(look.scene).lerp(WHITE, 0.4).multiplyScalar(1 - 0.48 * night);
    const [lantern, fire, candle] = this.uniforms.uLCol.value;
    lantern.setRGB(1.0, 0.72, 0.38).multiplyScalar(0.8 * this.lamp);
    fire.setRGB(1.0, 0.5, 0.2).multiplyScalar(0.9 * Math.max(this.lamp, 0.3)); // the hearth burns all day
    candle.setRGB(1.0, 0.78, 0.45).multiplyScalar(0.45 * this.lamp);
    this._cinemaLight(look, night, d.hour);
    this.fireBase.copy(fire); // (a rumble dims it from here, every frame)
    // the hero is one flat colour: the light where he sits, kept bright enough to read
    this.heroTint.copy(amb);
    this.uniforms.uLPos.value.forEach((p, i) => {
      const f = clamp(1 - Math.hypot(p.x - this.seat.x, p.y - (this.seat.y + 1.1), p.z - this.seat.z) / p.w, 0, 1);
      this.heroTint.add(_c.copy(this.uniforms.uLCol.value[i]).multiplyScalar(f * f));
    });
    this.heroTint.r = Math.min(this.heroTint.r, 1.15); this.heroTint.g = Math.min(this.heroTint.g, 1.1); this.heroTint.b = Math.min(this.heroTint.b, 1.1);
    this.heroTint.lerp(WHITE, 0.2);
    this._heroRim();
    if (!this.loaded) return;
    // sun or moon through the window
    const sunUp = d.hour > 6.5 && d.hour < 19.2;
    this.sunUp = sunUp;
    const lightOn = sunUp || night > 0.6;
    this.patch.visible = this.shaft.visible = lightOn;
    if (sunUp) this.patchMat.color.setHex(look.sun[0]).multiplyScalar(0.2 * (1 - night));
    else this.patchMat.color.setRGB(0.5, 0.62, 1).multiplyScalar(0.13);
    this.shaftMat.color.copy(this.patchMat.color).multiplyScalar(0.22);
    this.dustMat.color.copy(this.patchMat.color).multiplyScalar(sunUp ? 2.6 : 2);
    this.motesOn = lightOn;
    this._cinemaDay(look, night, sunUp, lightOn);
    this.tinted.clear();
    this._paintSky();
  }

  /** a sprite from the atlas, multiplied by a tint (cached until the time of day changes) */
  _tint(name, tint = 0xffffff) {
    const key = name + '|' + tint;
    let cv = this.tinted.get(key);
    if (cv !== undefined) return cv;
    const f = this.art.frames[name], img = this.art.atlas.image;
    if (!f) { this.tinted.set(key, null); return null; }
    cv = document.createElement('canvas');
    cv.width = f[2]; cv.height = f[3];
    const t = cv.getContext('2d');
    t.drawImage(img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
    if (tint !== 0xffffff) {
      t.globalCompositeOperation = 'multiply';
      t.fillStyle = css(tint);
      t.fillRect(0, 0, f[2], f[3]);
      t.globalCompositeOperation = 'destination-in';
      t.drawImage(img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
    }
    this.tinted.set(key, cv);
    return cv;
  }

  _stamp(name, x, y, tint) {
    const cv = this._tint(name, tint);
    if (cv) this.skyCtx.drawImage(cv, Math.round(x), Math.round(y));
  }

  _paintSky() {
    if (!this.loaded || !this.day) return;
    const g = this.skyCtx, { look, hour } = this.day, night = look.night, t = this.t;
    const X = HOLE.x0, Y = HOLE.y0, hw = WIN.w, hh = WIN.h;
    // bands, top -> horizon, with one checkered row at each seam
    const rows = [0, Y + 4, Y + 9, Y + 14, Y + 19];
    for (let i = 0; i < 5; i++) {
      g.fillStyle = css(look.sky[i]);
      g.fillRect(0, rows[i], SKY_W, SKY_H - rows[i]);
      if (i) { g.fillStyle = css(look.sky[i - 1]); for (let x = 0; x < SKY_W; x += 2) g.fillRect(x, rows[i], 1, 1); }
    }
    if (night > 0.3) {
      STARS.forEach(([x, y, i]) => {
        const tw = Math.sin(t * (0.7 + (i % 5) * 0.35) + i * 2.1) > -0.3;
        g.fillStyle = i % 3 ? (tw ? '#dfe6ff' : '#6d76a8') : (tw ? '#fff3cf' : '#8f8770');
        g.fillRect(x, y, 1, 1);
      });
      // now and then a shooting star across the top panes
      const ss = t % 11;
      if (ss < 0.6) {
        const k = ss / 0.6, sx = X + hw - 4 - k * 18, sy = Y + 2 + k * 6;
        g.fillStyle = '#ffffff'; g.fillRect(Math.round(sx), Math.round(sy), 1, 1);
        g.fillStyle = '#b9c4ff'; g.fillRect(Math.round(sx + 2), Math.round(sy - 1), 1, 1);
        g.fillStyle = '#6d76a8'; g.fillRect(Math.round(sx + 4), Math.round(sy - 1), 1, 1);
      }
      this._stamp('bd_moon', X + 4, Y + 2);
    }
    if (night < 0.6 && hour > 5.6 && hour < 20) {
      const k = (hour - 5.6) / 14.4; // rises bottom-left, sets bottom-right
      this._stamp('bd_sun', X + 1 + k * (hw - 11), Y + hh - 11 - Math.sin(k * Math.PI) * 13, hour > 16.5 || hour < 7.5 ? look.sun[0] : 0xffffff);
    }
    // clouds drift at their own speeds, wrapping round the view
    const wrap = (v, w) => ((v % (SKY_W + w)) + SKY_W + w) % (SKY_W + w) - w;
    this._stamp('bd_cloud', wrap(10 + t * 0.55, 18), Y + 3, look.cloud);
    this._stamp('bd_cloud2', wrap(40 + t * 0.9, 11), Y + 9, look.cloud);
    this._stamp('bd_cloud', wrap(-20 + t * 0.4, 18), Y + 12, look.cloud);
    this._stamp('bd_mtn', 0, Y + 8, look.hill);
    this._stamp(`bd_mill_${Math.floor(t * 3) % 2}`, X + hw - 11, Y + hh - 19, look.hill);
    this._stamp('bd_hills', -2, Y + hh - 16, look.hill);
    // a pair of birds crosses now and then in the daytime
    if (night < 0.3) {
      const bt = t % 16;
      if (bt < 8) {
        const bx = X - 6 + (bt / 8) * (hw + 12), by = Y + 6 + Math.sin(t * 1.3) * 1.2, f = Math.floor(t * 4) % 2;
        this._stamp(`bd_bird_${f}`, bx, by, 0x3a2a3a);
        this._stamp(`bd_bird_${1 - f}`, bx - 5, by + 2, 0x3a2a3a);
      }
    }
    this.skyTex.needsUpdate = true;
  }

  // ---- per frame ------------------------------------------------------------------------------------
  update(dt) {
    if (!this.group.visible) return;
    this.t += dt;
    const t = this.t;
    // look-around: follows the finger, then a calm critically-damped return
    const goalX = this.dragging ? this.panGoal.x : 0, goalY = this.dragging ? this.panGoal.y : 0;
    const smooth = this.dragging ? 0.06 : 0.55;
    this.pan.x = damp(this.pan.x, goalX, this.panVel, 'x', smooth, dt);
    this.pan.y = damp(this.pan.y, goalY, this.panVel, 'y', smooth, dt);

    this.dayTimer -= dt;
    if (this.dayTimer <= 0) { this.dayTimer = 1; this._daytime(); }
    if (!this.loaded) return;
    this.skyTimer -= dt;
    if (this.skyTimer <= 0) { this.skyTimer = 0.16; this._paintSky(); }

    const S = this.slot, L = this.live, G = this.liveGlow;
    const on = this.lamp > 0.2, f = Math.floor(t * 7) % 4, c = Math.floor(t * 4) % 2;
    this._rumbleTick(dt);
    const q = this.quake, qt = q ? q.t : 0, dip = this.fireDip;
    // fire (it ducks in a rumble), candle flames and the lantern (it swings slowly on its chain: frames
    // 2..4 of 7; a rumble throws it wider)
    G.set(S.fire, f + (dip > 0.6 ? 8 : dip > 0.25 ? 4 : 0));
    G.set(S.flame, on ? c : -1);
    S.taperFlames.forEach((s, i) => G.set(s, on ? (c + i) % 2 : -1));
    const sw = Math.sin(t * 1.4), calm = sw < -0.55 ? -1 : sw > 0.55 ? 1 : 0;
    const lf = 3 + (Math.abs(this.lanternSwing) > 0.5 ? clamp(Math.round(this.lanternSwing), -3, 3) : calm);
    G.set(S.lanternOn, on ? lf : -1);
    L.set(S.lanternOff, on ? -1 : lf);
    // sparks: rise from the logs, cool from white to orange, and die
    this.sparks.forEach((p, i) => {
      p.life += dt * p.speed;
      if (p.life >= 1) { p.life -= 1; p.x = (hash(i + Math.floor(t)) - 0.5) * 10; }
      const fr = p.life < 0.3 ? 0 : p.life < 0.65 ? 1 : 2;
      G.set(S.sparks[i], p.life < 0.85 ? fr : -1, Math.round(p.x + Math.sin(p.life * 6 + i) * 1.5), Math.round(p.life * 16));
    });
    // steam from the stew pot: three puffs rising out of step
    S.steam.forEach((s, i) => {
      const k = (t / 2.6 + i / 3) % 1;
      L.set(s, Math.min(3, Math.floor(k * 4)), Math.round(Math.sin(k * 4 + i * 2) * 1.5), Math.round(k * 13));
    });
    // the clock: a pendulum beat, hands showing the time of day
    const ph = Math.sin(t * Math.PI * 0.9);
    L.set(S.pendulum, Math.round((ph + 1) * 2));
    const hr = this.day ? this.day.hour : 12;
    L.set(S.hhand, Math.round(((hr % 12) / 12) * 8) % 8);
    L.set(S.mhand, Math.round((hr % 1) * 8) % 8);
    // the cat breathes slowly; every few seconds the tail tip flicks. A rumble wakes it for a moment:
    // ears flat, eyes open, the tail lashing (a faint one only makes the tail twitch)
    const scared = q && qt > 0.1 && qt < 1.5 + q.k;
    L.set(S.cat, scared && q.k > 0.3 ? 2 : Math.floor(t / 1.5) % 2);
    const tt = t % 7;
    L.set(S.tail, scared ? [1, 2][Math.floor(qt / 0.12) % 2] : tt < 0.8 ? [1, 2, 1, 2, 1, 0][Math.floor(tt / 0.14)] ?? 0 : 0);
    // the jars, bottles and pots on the two shelves hop while the ground shakes
    const jig = q && qt < 0.5 + 0.7 * q.k ? 1 + Math.floor(qt * 14) % 2 : 0;
    L.set(S.shelfHi, jig);
    L.set(S.shelfLo, jig ? 3 - jig : 0);
    // curtains stir in gusts (and in a rumble)
    const gust = Math.sin(t * 0.6) > 0.1 || (q && qt < 1.6);
    L.set(S.curtainL, gust ? Math.floor(t * 3) % 4 : 0);
    L.set(S.curtainR, gust ? (Math.floor(t * 3) + 2) % 4 : 0);
    // dust motes drifting in the window light (in the shaft between the window and the pool)
    const M = this.liveDust;
    this.motes.forEach((m) => {
      if (!this.motesOn) { M.set(m.slot, -1); return; }
      const y = 3 + ((m.a * 40 + t * 0.8 * m.sp) % 40);           // slowly upwards, wrapping
      const zc = (WIN.y + WIN.h / 2 - y) * (30 / (WIN.y + WIN.h / 2)); // the shaft's mid plane
      const z = clamp(zc + (m.b - 0.5) * 14 + Math.sin(t * 0.5 + m.c * 6) * 2, 1.5, 40);
      const x = WIN.x - WIN.w / 2 + m.c * WIN.w - 12 * (1 - y / (WIN.y + WIN.h / 2)) + Math.sin(t * 0.3 * m.sp + m.a * 9) * 3;
      M.slots[m.slot].x = Math.round(x); M.slots[m.slot].z = z;
      M.set(m.slot, Math.sin(t * 1.7 * m.sp + m.b * 9) > -0.6 ? 0 : -1, 0, Math.round(y), true);
    });
    L.flush(); G.flush(); M.flush();
    // the fire's pool of light breathes in whole pixels
    const P = this.uniforms.uLPos.value;
    P[1].w = (60 + [0, 2, -1, 1][f] - 14 * dip) * PX;
    P[2].w = (26 + c) * PX;
    this.uniforms.uLCol.value[1].copy(this.fireBase).multiplyScalar(1 - 0.5 * dip);
    this._cinemaTick(t, f);
  }

  // ---- the cinematic layer: mirror floor, bloom halos, god rays, haze, vignette ------------------------------
  _cinema({ wallMesh, floorMesh, floorMat, staticMesh, glowMesh }) {
    const g = this.group, s = this.art;
    // -- the polished floor: the room, upside down under the boards, seen through them
    const REFLECT = 0.2;
    floorMat.transparent = true;
    floorMat.uniforms.uAlpha.value = 1 - REFLECT;
    floorMesh.renderOrder = -5; // before every other see-through thing
    const flip = (mesh, mat) => { const m = new THREE.Mesh(mesh.geometry, mat); m.scale.y = -1; m.frustumCulled = false; g.add(m); };
    flip(wallMesh, this._mat(s.tex.wall, { MIRROR: 1 }));
    flip(staticMesh, this._mat(s.atlas, { MIRROR: 1 }));
    flip(glowMesh, this._mat(s.atlas, { MIRROR: 1, UNLIT: 1 }));

    // -- soft textures, painted once: a round halo and a sheet of rays
    const canvasTex = (w, h, paint) => {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      paint(cv.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const grey = (v) => { const n = Math.round(v * 255); return `rgb(${n},${n},${n})`; };
    const halo = canvasTex(64, 64, (c) => {
      const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (const [k, v] of [[0, 1], [0.12, 0.62], [0.3, 0.3], [0.55, 0.11], [0.8, 0.03], [1, 0]]) gr.addColorStop(k, grey(v));
      c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    });
    const rays = canvasTex(128, 64, (c, w, h) => { // top row = the floor end, bottom row = the window
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x++) {
        const pane = Math.abs(x - w / 2) < 4 ? 0 : 1; // the mullion's shadow
        const k = pane * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(x * 0.37 + Math.sin(x * 0.11) * 4), 2)) * Math.min(1, x / 8, (w - 1 - x) / 8);
        const gr = c.createLinearGradient(0, h, 0, 0);
        gr.addColorStop(0, grey(k)); gr.addColorStop(0.5, grey(k * 0.45)); gr.addColorStop(1, '#000');
        c.fillStyle = gr; c.fillRect(x, 0, 1, h);
      }
    });
    // Depth: every glow is a plane AT ITS SOURCE's depth and is depth-tested. It lights what is behind the
    // flame (the hearth, the wall) and whatever stands in front of it (the hero, his stool, the pot) covers it.
    const soft = (map) => new THREE.MeshBasicMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false, side: THREE.DoubleSide, color: 0x000000 });
    const plane = new THREE.PlaneGeometry(1, 1);
    /** an upright halo (x, y = centre; w, h in room px) or, with flat, a pool of light lying on the floor */
    const bloom = (x, y, z, w, h, flat = false) => {
      const m = new THREE.Mesh(plane, soft(halo));
      m.position.set(wx(x), flat ? wy(0.5) : wy(y), wz(z));
      if (flat) m.rotation.x = -Math.PI / 2;
      m.scale.set(w * PX, h * PX, 1);
      m.userData.size = [w * PX, h * PX];
      m.renderOrder = flat ? 2 : 6;
      m.frustumCulled = false;
      g.add(m);
      return m;
    };
    this.fx = {
      // just in front of the flames (z 1.2), behind the pot (1.6)
      fire: bloom(-56, 15, 1.3, 104, 84), fireCore: bloom(-56, 12, 1.35, 40, 34), firePool: bloom(-54, 0, 17, 96, 46, true),
      lantern: bloom(LANTERN.x, LANTERN.y + 7, LANTERN.z + 0.1, 64, 60), lanternPool: bloom(LANTERN.x, 0, LANTERN.z + 2, 80, 40, true),
      candle: bloom(TABLE.x + 3, 25, TABLE.z + 0.8, 30, 30),
      tapers: [bloom(-50, MANTEL + 9, 1.2, 18, 18), bloom(-45, MANTEL + 9, 1.25, 18, 18)],
      window: bloom(WIN.x, WIN.y + WIN.h / 2, 0.45, 96, 84), // on the frame: curtains, seat and cat cover it
      haze: bloom(-10, 30, 20, 230, 110),                   // warm air in the back half of the room
    };
    // -- god rays: two soft sheets from the window down to the floor. They end behind the hero's depth, so
    // the depth test keeps them off him; over the window seat they are in front, as a shaft of light is.
    const rayMat = this.rayMat = soft(rays);
    const rq = new Quads({}, [1, 1]);
    const x0 = WIN.x - WIN.w / 2, x1 = WIN.x + WIN.w / 2;
    for (const [yT, zB, sh] of [[WIN.y + WIN.h - 2, 27, 11], [WIN.y + 3, 14, 5]]) {
      rq.quad([wx(x0 - sh - 5), wy(0.5), wz(zB)], [wx(x1 - sh + 5), wy(0.5), wz(zB)], [wx(x1), wy(yT), wz(1)], [wx(x0), wy(yT), wz(1)], 0, 1, 1, 0);
    }
    // ... and the pool itself: soft, in place of the pixel patch
    rq.quad([wx(x0 - 18), wy(0.45), wz(30)], [wx(x1 - 8), wy(0.45), wz(30)], [wx(x1 - 2), wy(0.45), wz(11)], [wx(x0 - 6), wy(0.45), wz(11)], 0, 0.62, 1, 0.3);
    this.rays = rq.mesh(rayMat);
    this.rays.renderOrder = 5;
    g.add(this.rays);

    // -- over everything: a light vignette (no grain: the pixels stay clean)
    const post = this.post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'varying vec2 vUv; void main() { vec2 p = vUv * 2.0 - 1.0; gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(0.55, 1.5, length(p * vec2(0.92, 1.0))) * 0.4); }',
      transparent: true, depthTest: false, depthWrite: false,
    }));
    post.renderOrder = 50;
    post.frustumCulled = false;
    g.add(post);
  }

  /**
   * the hero sits by the fire: his edges that face it catch its light (a one-pixel warm rim on his own
   * sprite grid). on = false takes it away again (outside the house). (battle.js calls it on entering / leaving the house.)
   */
  lightHero(hero, on = true) {
    if (!hero || !hero.material) return;
    const mat = hero.material;
    if (!this.heroRim) {
      const u = this.heroRim = { uRim: { value: new THREE.Color(0, 0, 0) }, uRimStep: { value: new THREE.Vector2(1 / 64, 1 / 64) } };
      const img = mat.map && mat.map.image;
      if (img) u.uRimStep.value.set(1 / img.width, 1 / img.height);
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uRim = u.uRim; sh.uniforms.uRimStep = u.uRimStep;
        sh.fragmentShader = sh.fragmentShader
          .replace('void main() {', 'uniform vec3 uRim;\nuniform vec2 uRimStep;\nvoid main() {')
          .replace('#include <color_fragment>', `#include <color_fragment>
          #ifdef USE_MAP
          { // the fire is to his left and low: an empty texel on that side, or below, means a lit edge
            float sx = dFdx(vMapUv.x) > 0.0 ? -1.0 : 1.0;
            float side = texture2D(map, vMapUv + vec2(sx * uRimStep.x, 0.0)).a;
            if (side < 0.5) diffuseColor.rgb += uRim * (0.3 + 0.6 * diffuseColor.rgb);
          }
          #endif`);
      };
      mat.customProgramCacheKey = () => 'house-rim';
      mat.needsUpdate = true;
    }
    this.heroRimOn = on;
    this._heroRim();
  }

  _heroRim() {
    if (!this.heroRim) return;
    const c = this.heroRim.uRim.value.setRGB(0, 0, 0);
    if (!this.heroRimOn) return;
    const p = this.uniforms.uLPos.value[1], f = clamp(1 - Math.hypot(p.x - this.seat.x, p.y - (this.seat.y + 1.1), p.z - this.seat.z) / (p.w * 1.6), 0, 1);
    c.copy(this.uniforms.uLCol.value[1]).multiplyScalar(f);
  }

  /** the room's light: a dim ambient, a strong warm fire, and the window as a cool (or sunny) light of its own */
  _cinemaLight(look, night, hour) {
    const [lantern, fire, candle, win] = this.uniforms.uLCol.value;
    const sunUp = hour > 6.5 && hour < 19.2;
    this.uniforms.uAmbient.value.multiplyScalar(0.8 - 0.16 * night).lerp(_c.setRGB(0.2, 0.26, 0.5), 0.3 * night);
    this.uniforms.uLPos.value[1].w = 84 * PX;
    lantern.setRGB(1.0, 0.66, 0.3).multiplyScalar(1.1 * this.lamp);
    fire.setRGB(1.0, 0.46, 0.16).multiplyScalar(1.4 * Math.max(this.lamp, 0.5));
    candle.setRGB(1.0, 0.74, 0.4).multiplyScalar(0.55 * this.lamp);
    if (sunUp) win.setHex(look.sun[0]).lerp(_c.setHex(look.sky[2]), 0.35).multiplyScalar(0.42 * (1 - night));
    else win.setRGB(0.3, 0.45, 1.0).multiplyScalar(0.42);
  }

  _cinemaDay(look, night, sunUp, lightOn) {
    const fx = this.fx;
    if (!fx) return;
    const lamp = this.lamp;
    this.shaft.visible = this.patch.visible = false; // the pixel shaft and patch are replaced by the soft rays
    this.patchMat.color.multiplyScalar(1.5);
    this.dustMat.color.copy(this.patchMat.color).multiplyScalar(1.6);
    this.rays.visible = lightOn;
    this.rayMat.color.copy(this.patchMat.color).multiplyScalar(sunUp ? 0.55 : 0.5);
    fx.fire.material.color.setRGB(1.0, 0.42, 0.12).multiplyScalar(0.34 + 0.2 * night);
    fx.fireCore.material.color.setRGB(1.0, 0.7, 0.3).multiplyScalar(0.5);
    fx.firePool.material.color.setRGB(1.0, 0.42, 0.14).multiplyScalar(0.3 + 0.22 * night);
    fx.lantern.material.color.setRGB(1.0, 0.62, 0.22).multiplyScalar(0.5 * lamp);
    fx.lanternPool.material.color.setRGB(1.0, 0.6, 0.25).multiplyScalar(0.2 * lamp);
    fx.candle.material.color.setRGB(1.0, 0.7, 0.3).multiplyScalar(0.42 * lamp);
    fx.tapers.forEach((m) => m.material.color.setRGB(1.0, 0.7, 0.3).multiplyScalar(0.36 * lamp));
    // the window blooms in the colour of the sky near the horizon (a pale blue glow at night)
    if (sunUp) fx.window.material.color.setHex(look.sky[3]).multiplyScalar(0.34 * (1 - night));
    else fx.window.material.color.setRGB(0.25, 0.36, 0.9).multiplyScalar(0.3);
    fx.haze.material.color.setRGB(1.0, 0.5, 0.22).multiplyScalar(0.035 + 0.035 * night);
    for (const m of [fx.lantern, fx.lanternPool, fx.candle, ...fx.tapers]) m.visible = lamp > 0.2;
  }

  _cinemaTick(t, f) {
    const fx = this.fx;
    if (!fx) return;
    // the fire's halo breathes with the flames; the lantern's follows its swing
    const k = (1 + [0, 0.05, -0.03, 0.03][f]) * (1 - 0.4 * this.fireDip);
    for (const m of [fx.fire, fx.fireCore, fx.firePool]) m.scale.set(m.userData.size[0] * k, m.userData.size[1] * k, 1);
    fx.lantern.position.x = wx(LANTERN.x + (Math.abs(this.lanternSwing) > 0.5 ? this.lanternSwing : Math.sin(t * 1.4) * 1.2));
  }

  /** portrait: the menu covers the lower half, so the picture slides up by this fraction of the height */
  viewShift(aspect) {
    return aspect < 1 ? 0.21 : 0; // (less than the menu would allow: the roof's peak needs the room above)
  }

  /** the title camera: the whole room in landscape, a slice round the hero in portrait, plus the pan */
  frame(camera, pos, look) {
    const aspect = camera.aspect, tv = Math.tan((camera.fov * Math.PI) / 360), th = tv * aspect;
    const room = W * PX, tall = RIDGE * PX; // (up to the ridge: the peak of the roof stays in the picture)
    let x, y, lookY, dist, span;
    if (aspect >= 1) {
      // the menu sits on the right half: the room fills the left ~70 % of the width
      dist = Math.min(30, Math.max(room / 0.7 / (2 * th), (tall * 1.2) / (2 * tv)));
      x = 0.1 * 2 * dist * th;
      y = 3.0; lookY = 3.3;
      span = 0.7;
    } else {
      dist = clamp(8.6 / (2 * th), 9, 28);
      x = (SEAT.x + 13) * PX; // the hero left of centre, the window and the ridge still in the picture
      y = 3.0; lookY = 2.6;
      span = room / 2 - dist * th + 0.6; // how far the view can slide before it leaves the room
    }
    const front = D * PX;
    // keep the default view inside the room, then allow the pan up to the walls
    const lim = Math.max(0.5, span);
    const minX = aspect >= 1 ? -0.7 : Math.min(-0.5, -lim - x), maxX = aspect >= 1 ? 0.7 : Math.max(0.5, lim - x);
    this.panMin = minX; this.panMaxX = maxX;
    const px = softClamp(this.pan.x, minX, maxX), py = softClamp(this.pan.y, -0.45, 0.6);
    // (the rumble's shake moves the eye and its target together, by whole art pixels: the picture hops, the
    // DOM menu on top of it does not)
    pos.set(ORIGIN.x + x + px * 0.9 + this.shakeX, y + py * 0.5 + this.shakeY, ORIGIN.z + front + dist);
    look.set(ORIGIN.x + x + px * 1.12 + this.shakeX, lookY + py + this.shakeY, ORIGIN.z + front * 0.5);
    this.dist = dist; this.th = th;
  }

  // ---- drag / swipe to look around --------------------------------------------------------------------
  bindDrag(el) {
    let id = null, sx = 0, sy = 0, px0 = 0, py0 = 0;
    const end = (e) => {
      if (id === null || (e && e.pointerId !== id)) return;
      try { el.releasePointerCapture(id); } catch { /* already gone */ }
      id = null;
      this.dragging = false;
      el.style.cursor = '';
    };
    el.addEventListener('pointerdown', (e) => {
      if (id !== null || !this.group.visible || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.target.closest('button, a, input, select, label')) return; // the menu keeps its clicks
      id = e.pointerId;
      sx = e.clientX; sy = e.clientY; px0 = this.pan.x; py0 = this.pan.y;
      this.panGoal.set(px0, py0);
      this.dragging = true;
      try { el.setPointerCapture(id); } catch { /* fine without */ }
      el.style.cursor = 'grabbing';
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const k = (2 * (this.dist || 12) * (this.th || 0.3)) / Math.max(1, el.clientWidth);
      // dragging pulls the picture: the camera goes the other way; past the limits it resists
      this.panGoal.x = clamp(px0 - (e.clientX - sx) * k, (this.panMin ?? -1) - 0.6, (this.panMaxX ?? 1) + 0.6);
      this.panGoal.y = clamp(py0 + (e.clientY - sy) * k * 0.6, -0.8, 1.0);
    });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    addEventListener('blur', () => end());
  }
}

// critically damped spring towards `goal` (Unity's SmoothDamp); `vel[key]` carries the speed
function damp(cur, goal, vel, key, smoothTime, dt) {
  const w = 2 / Math.max(1e-4, smoothTime), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - goal, tmp = (vel[key] + w * change) * dt;
  vel[key] = (vel[key] - w * tmp) * e;
  return goal + (change + tmp) * e;
}
// inside [a, b] unchanged; outside, the overshoot is squashed to at most `soft`
function softClamp(v, a, b, soft = 0.35) {
  if (v < a) return a - soft * (1 - 1 / (1 + (a - v) / soft));
  if (v > b) return b + soft * (1 - 1 / (1 + (v - b) / soft));
  return v;
}
