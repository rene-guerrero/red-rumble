// Pixel-art scenery for zones: one instanced draw call per sprite batch (billboards, ground decals,
// fixed panels such as fences), a tiled pixel ground, a banded sky cylinder, far hills and clouds.
// Zone-agnostic: a zone loads its own atlas (built by art/build-<zone>.mjs) and places sprites.
import * as THREE from 'three';
import { DAY, DAY_SKY_SIZE, daySkyMaterial, tickDaytime } from '../daytime.js';
import { assetImage, assetJson } from '../preload.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
/** world units per sprite pixel: the hero's scale (32 px = 2.2 units) */
export const PX = 2.2 / 32;

function pixelTexture(url, repeat) {
  return assetImage(url).then((img) => {
    const t = new THREE.Texture(img);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  });
}

/** loads public/sprites/<name>.json + .png and any repeating extras (<name>-<extra>.png) */
export async function loadScenery(name, extras = []) {
  const meta = await assetJson(`${BASE}sprites/${name}.json`);
  const [atlas, ...rest] = await Promise.all([
    pixelTexture(`${BASE}sprites/${meta.image}`),
    ...extras.map((e) => pixelTexture(`${BASE}sprites/${name}-${e}.png`, true)),
  ]);
  const tex = {};
  extras.forEach((e, i) => { tex[e] = rest[i]; });
  return { atlas, frames: meta.frames, size: meta.size, tex };
}

// ---- sprite batch --------------------------------------------------------------------------------
const VERT = /* glsl */ `
attribute vec3 iPos;   // anchor: bottom-centre (billboard, panel) or centre (flat)
attribute vec4 iRect;  // atlas rect in px: x, y (from the top), w, h (one frame)
attribute vec4 iOpt;   // world units per px, mode (0 billboard, 1 flat on the ground, 2 upright panel), yaw, sway px
attribute vec4 iAnim;  // frames, fps, drift speed (units/s along x), drift half-range
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTime;
varying vec2 vPx;
varying vec4 vRect;
varying vec3 vFx;      // sway px, sway phase, frame
#include <fog_pars_vertex>
const float PAD = 2.0;
void main() {
  float s = iOpt.x;
  vec2 size = iRect.zw + 2.0 * PAD;
  vec2 lp = vec2(position.x * size.x, position.y * size.y - PAD);
  vPx = vec2(lp.x + iRect.z * 0.5, lp.y);
  vRect = iRect;
  vec3 r = uRight, u = uUp;
  float cy = cos(iOpt.z), sy = sin(iOpt.z);
  if (iOpt.y > 1.5) { r = vec3(cy, 0.0, -sy); u = vec3(0.0, 1.0, 0.0); }
  else if (iOpt.y > 0.5) { r = vec3(cy, 0.0, -sy); u = vec3(-sy, 0.0, -cy); lp.y -= iRect.w * 0.5; }
  vec3 p = iPos;
  if (iAnim.w > 0.0) {
    p.x = mod(p.x + uTime * iAnim.z + iAnim.w, 2.0 * iAnim.w) - iAnim.w;
    p.x = floor(p.x / s) * s; // drift in whole pixels
  }
  vFx = vec3(iOpt.w, iPos.x * 0.55 + iPos.z * 0.35, iAnim.x > 1.0 ? floor(mod(uTime * iAnim.y, iAnim.x)) : 0.0);
  vec4 mvPosition = viewMatrix * modelMatrix * vec4(p + r * (lp.x * s) + u * (lp.y * s), 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec2 uTex;
uniform float uTime;
uniform vec3 uTint;   // time of day (src/daytime.js)
#ifdef GLOW
uniform vec3 uKey;    // only texels of this colour are drawn...
uniform vec3 uGlow;   // ...in this colour, and only at night
uniform float uNight;
#endif
varying vec2 vPx;
varying vec4 vRect;
varying vec3 vFx;
#include <fog_pars_fragment>
void main() {
  vec2 p = floor(vPx);
  if (vFx.x > 0.0) {
    // wind: rows slide sideways by whole pixels, more towards the top
    float k = p.y / vRect.w;
    p.x -= floor(vFx.x * sin(uTime * 1.4 + vFx.y) * k * k + 0.5);
  }
  if (p.x < 0.0 || p.x >= vRect.z || p.y < 0.0 || p.y >= vRect.w) discard;
  vec2 uv = vec2(vRect.x + vFx.z * vRect.z + p.x + 0.5, vRect.y + vRect.w - p.y - 0.5) / uTex;
  vec4 c = texture2D(map, vec2(uv.x, 1.0 - uv.y));
  if (c.a < 0.5) discard;
  #ifdef GLOW
  if (uNight < 0.45 || distance(c.rgb, uKey) > 0.01) discard;
  gl_FragColor = vec4(uGlow, 1.0);
  #else
  gl_FragColor = vec4(c.rgb * uTint, 1.0);
  #endif
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const QUAD = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); // x -0.5..0.5, y 0..1
const _fwd = new THREE.Vector3();

/**
 * Collects sprites, then build() returns one instanced mesh.
 * add(name, x, y, z, opts): opts = { scale = 1, mode = 'billboard' | 'flat' | 'panel', yaw = 0,
 *   sway = 0 (px), frames = 1, fps = 0, drift = 0 (units/s), range = 0, px (world units per pixel) }
 * Batch options: tint = 'scene' | 'cloud' | a THREE.Color (which time-of-day tint multiplies the sprites),
 *   glow = { key, color }: a night-light pass, draws only the texels of colour `key`, as `color`, at night.
 */
export class SpriteBatch {
  constructor(scenery, { fog = true, tilt = 0.5, depthWrite = true, renderOrder = 0, px = PX, tint = 'scene', glow = null } = {}) {
    this.scenery = scenery;
    this.opts = { fog, tilt, depthWrite, renderOrder, tint, glow };
    this.px = px;
    this.items = [];
  }

  add(name, x, y, z, o = {}) {
    const f = this.scenery.frames[name];
    if (!f) { console.warn('scenery: no sprite', name); return this; }
    const frames = o.frames || 1;
    const mode = o.mode === 'flat' ? 1 : o.mode === 'panel' ? 2 : 0;
    this.items.push([x, y, z, f[0], f[1], f[2] / frames, f[3], (o.px || this.px) * (o.scale || 1), mode, o.yaw || 0, o.sway || 0,
      frames, o.fps || 0, o.drift || 0, o.range || 0]);
    return this;
  }

  /** frame size in world units */
  size(name, scale = 1) {
    const f = this.scenery.frames[name];
    return f ? [f[2] * this.px * scale, f[3] * this.px * scale] : [0, 0];
  }

  build() {
    const n = this.items.length;
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = QUAD.index;
    geo.setAttribute('position', QUAD.getAttribute('position'));
    const pos = new Float32Array(n * 3), rect = new Float32Array(n * 4), opt = new Float32Array(n * 4), an = new Float32Array(n * 4);
    this.items.forEach((it, i) => {
      pos.set(it.slice(0, 3), i * 3);
      rect.set(it.slice(3, 7), i * 4);
      opt.set(it.slice(7, 11), i * 4);
      an.set(it.slice(11, 15), i * 4);
    });
    geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 3));
    geo.setAttribute('iRect', new THREE.InstancedBufferAttribute(rect, 4));
    geo.setAttribute('iOpt', new THREE.InstancedBufferAttribute(opt, 4));
    geo.setAttribute('iAnim', new THREE.InstancedBufferAttribute(an, 4));
    geo.instanceCount = n;
    const { fog, tilt, depthWrite, renderOrder, tint, glow } = this.opts;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        map: { value: this.scenery.atlas },
        uTex: { value: new THREE.Vector2(this.scenery.size[0], this.scenery.size[1]) },
        uRight: { value: new THREE.Vector3(1, 0, 0) },
        uUp: { value: new THREE.Vector3(0, 1, 0) },
        uTime: { value: 0 },
        // shared colour, src/daytime.js changes it in place (or a zone's own THREE.Color it keeps up to date)
        uTint: { value: tint && tint.isColor ? tint : DAY[tint] || DAY.scene },
        ...(glow ? { uKey: { value: new THREE.Color(glow.key) }, uGlow: { value: new THREE.Color(glow.color) }, uNight: DAY.night } : {}),
      },
      defines: glow ? { GLOW: 1 } : {},
      vertexShader: VERT,
      fragmentShader: FRAG,
      fog,
      depthWrite,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    mesh.onBeforeRender = (renderer, scene, camera) => {
      const u = mat.uniforms;
      u.uTime.value = performance.now() / 1000;
      // cylindrical billboard that leans back a little towards a camera that looks down (like the hero)
      camera.getWorldDirection(_fwd);
      const a = Math.asin(THREE.MathUtils.clamp(-_fwd.y, -1, 1)) * tilt;
      const len = Math.hypot(_fwd.x, _fwd.z) || 1;
      const fx = _fwd.x / len, fz = _fwd.z / len;
      u.uRight.value.set(-fz, 0, fx);
      u.uUp.value.set(fx * Math.sin(a), Math.cos(a), fz * Math.sin(a));
      mat.uniformsNeedUpdate = true;
    };
    return mesh;
  }
}

// ---- big pieces ----------------------------------------------------------------------------------
/** flat tiled ground, `size` units across; the texture keeps the sprite pixel scale */
export function makeGround(tex, size = 150, px = PX) {
  tex.minFilter = THREE.LinearMipmapLinearFilter; // crisp up close, calm in the distance
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  const tile = tex.image.width * px;
  tex.repeat.set(size / tile, size / tile);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }),
  );
  m.material.color = DAY.scene; // time-of-day tint, shared
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = -5;
  return m;
}

/**
 * sky cylinder around the arena; the texture's lowest rows are the horizon colour (= fog colour).
 * tex = null: the time-of-day sky from src/daytime.js (banded gradient per phase, stars at night).
 */
export function makeSky(tex, { radius = 90, bottom = -10, texel = 0.4 } = {}) {
  const [tw, th] = tex ? [tex.image.width, tex.image.height] : DAY_SKY_SIZE;
  const h = th * texel;
  const repeats = Math.round((Math.PI * 2 * radius) / texel / tw);
  if (tex) tex.repeat.set(repeats, 1);
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, h, 40, 1, true),
    tex ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }) : daySkyMaterial(repeats),
  );
  if (!tex) m.onBeforeRender = tickDaytime; // star twinkle clock
  m.position.y = bottom + h / 2;
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

/**
 * the red silhouette on a zone's far horizon (docs/rift-plan.md): the Red Rumble, asleep far away. size 's' | 'm' | 'l'
 * (public/sprites/rift-silhouette-*.png). A flat picture far down -z, drawn before the hills without depth, so the
 * hills, the trees and everything else cover its foot; `y` = where its foot is, `texel` = world units per pixel.
 */
export function makeSilhouette(size, { x = 12, y = 0, z = -90, texel = 0.3, opacity = 1 } = {}) {
  const g = new THREE.Group();
  pixelTexture(`${BASE}sprites/rift-silhouette-${size}.png`).then((tex) => {
    const w = tex.image.width * texel, h = tex.image.height * texel;
    // opacity < 1: a ghost in a haze (the Forest): it blends into the clear colour and draws after the trees,
    // which still cover it by depth
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0),
      new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5 * opacity, fog: false, depthWrite: false, transparent: opacity < 1, opacity }),
    );
    m.material.color = DAY.hill; // time-of-day tint, shared
    m.position.set(x, y, z);
    m.renderOrder = -9.7;
    g.add(m);
  }).catch(() => {});
  return g;
}

/** a ring of far hills (texture repeats `repeats` times around) */
export function makeHills(tex, { radius = 48, repeats = 9 } = {}) {
  const texel = (Math.PI * 2 * radius) / repeats / tex.image.width;
  const h = tex.image.height * texel;
  tex.repeat.set(repeats, 1);
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, h, 48, 1, true),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, alphaTest: 0.5 }),
  );
  m.material.color = DAY.hill; // time-of-day tint, shared
  m.position.y = h / 2 - 0.02;
  m.renderOrder = -9;
  return m;
}
