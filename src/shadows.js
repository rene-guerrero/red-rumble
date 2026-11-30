// Shadows for the pixel billboards (hero, monsters, seller), cheap enough for phones:
//
//   1. contact shadow  a one-tone pixel ellipse under the feet, in the sprites' own pixel size (contactShadow)
//   2. cast shadow     the sprite's own silhouette laid flat on the ground, leaning away from the sun,
//                      so it follows every pose (castShadow). Off on the Low quality setting.
//   3. colour          shadows are tinted per zone (cool blue in the snow, warm brown in the desert...)
//
// SHADOW holds the look; updateShadowLook(hour, zoneId) sets it from the time of day (src/daytime.js).
// Every shadow writes the stencil buffer once per pixel, so overlapping shadows never stack darker.
import * as THREE from 'three';

export const SHADOW = {
  color: new THREE.Color(0x2a2340), // shared, changed in place
  dir: new THREE.Vector3(-0.4, 0, -1).normalize(), // on the ground, away from the sun
  len: 0.6,     // shadow length per unit of sprite height
  opacity: { value: 0.34 }, // the silhouettes (shared uniform)
  contact: { value: 0.45 }, // the ellipse under the feet: a step darker, and it never fades out at night (shared uniform)
  cast: true,   // silhouettes on (Low quality turns them off)
};

// a dark tone that belongs to each zone's ground
const ZONE_TONE = { plains: 0x15283a, forest: 0x0e1c26, desert: 0x4a2216, snow: 0x2a2e7a, volcano: 0x240e14 };

/** time of day -> shadow direction, length, strength; zone -> colour */
export function updateShadowLook(hour, zoneId, night = 0) {
  SHADOW.color.setHex(ZONE_TONE[zoneId] ?? 0x2a2340);
  if (night > 0.5 || hour < 5.5 || hour > 20.5) {
    // moonlight: short, faint, straight back
    SHADOW.dir.set(0.25, 0, -1).normalize();
    SHADOW.len = 0.55;
    SHADOW.opacity.value = 0.22;
    SHADOW.contact.value = 0.55; // the ground is dark: keep the feet planted
    return;
  }
  // morning sun in the east throws shadows to the left, evening sun to the right; long when the sun is low
  const k = Math.max(-1, Math.min(1, (hour - 13) / 7));
  SHADOW.dir.set(k * 1.1, 0, -0.7).normalize();
  SHADOW.len = 0.45 + 0.75 * Math.abs(k) ** 1.5;
  SHADOW.opacity.value = 0.48 - 0.1 * Math.abs(k) ** 2; // a low sun is softer
  SHADOW.contact.value = Math.max(0.45, SHADOW.opacity.value * 1.3);
}

const stencil = {
  stencilWrite: true, stencilRef: 1,
  stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
};

// A thing in the air throws its shadow away from the sun. Physically that is height * length, but a flyer
// would then lose its shadow somewhere across the arena, so the throw is compressed above 1 unit.
const throwOf = (h) => (h <= 1 ? h : 1 + (h - 1) / (1 + (h - 1) * 0.8));
const fadeOf = (h) => 1 / (1 + h * 0.3); // fainter the higher it flies

// ---- 1. contact shadow ------------------------------------------------------------------------------
// A one-tone pixel ellipse drawn in the sprites' own pixel size. It is laid on the ground along the camera's
// right / forward axes and stretched in depth so that its texels come out square on screen: next to the
// sprite it reads as part of the same drawing, not as a squashed decal. It is one flat tone, a step darker
// than the silhouette that grows out of it (the stencil stops the two from stacking).
const ART_PX = 0.06875; // world size of one sprite pixel (hero and monsters share it)
const _blobTex = new Map();
function blobTexture(W, H) {
  const key = W + 'x' + H;
  let tex = _blobTex.get(key);
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  for (let y = 0; y < H; y++) {
    // one clean span per row: no dither, no holes
    const dy = Math.min(1, Math.abs(y + 0.5 - H / 2) / (H / 2) + 0.5 / H); // sampled a quarter row outwards: rounder ends
    const half = Math.max(1, Math.round((W / 2) * Math.sqrt(Math.max(0, 1 - dy * dy)) + 0.25));
    g.fillRect(W / 2 - half, y, half * 2, 1);
  }
  tex = new THREE.CanvasTexture(c);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  _blobTex.set(key, tex);
  return tex;
}
const BLOB_GEO = new THREE.PlaneGeometry(1, 1); // shared, never disposed
const BLOB_FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uColor;
uniform float uOp;
uniform float uFade;
varying vec2 vUv;
void main() {
  if (texture2D(map, vUv).a < 0.5) discard;
  gl_FragColor = vec4(uColor, uOp * uFade);
  #include <colorspace_fragment>
}`;
const _bp = new THREE.Vector3();

/**
 * The pixel ellipse under a character's feet (same API as the old blob: a Mesh the owner adds to its root;
 * position / scale / visible keep working). `size` is the owner's footprint in world units.
 * Owners that leave the ground may set mesh.userData.lift = height, so it travels with the silhouette.
 */
export function contactShadow(size = 2) {
  const W = Math.max(6, Math.round((size * 0.72) / ART_PX / 2) * 2);
  const H = Math.max(3, Math.round(W * 0.3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: blobTexture(W, H) }, uRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uColor: { value: SHADOW.color }, uOp: SHADOW.contact, uFade: { value: 1 } },
    vertexShader: VERT, fragmentShader: BLOB_FRAG,
    transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...stencil,
  });
  const m = new THREE.Mesh(BLOB_GEO, mat);
  m.position.y = 0.02;
  m.frustumCulled = false;
  m.renderOrder = -2; // before the silhouettes
  const e = m.matrixWorld.elements;
  // the matrix is written right before drawing (position / scale are read by hand)
  m.matrixAutoUpdate = false;
  m.matrixWorldAutoUpdate = false;
  m.onBeforeRender = (renderer, scene, camera) => {
    const p = m.parent ? m.parent.matrixWorld.elements : null;
    _bp.copy(m.position);
    let s = m.scale.x;
    if (p) { _bp.applyMatrix4(m.parent.matrixWorld); s *= Math.hypot(p[0], p[1], p[2]) || 1; }
    // the camera's right and forward, flat on the ground
    const c = camera.matrixWorld.elements;
    let rx = c[0], rz = c[2];
    const rl = Math.hypot(rx, rz);
    if (rl < 1e-4) { rx = 1; rz = 0; } else { rx /= rl; rz /= rl; }
    const fx = rz, fz = -rx;
    // how steeply the camera looks at this spot: rows are stretched by 1 / sin so they stay square on screen
    const dx = c[12] - _bp.x, dy = c[13] - _bp.y, dz = c[14] - _bp.z;
    const sin = Math.min(1, Math.max(0.3, Math.abs(dy) / (Math.hypot(dx, dy, dz) || 1)));
    const w = W * ART_PX * s, d = (H * ART_PX * s) / sin;
    // the soles stand a little in front of the middle; in the air it slides away from the sun with the silhouette
    const lift = Math.max(0, m.userData.lift || 0);
    const t = SHADOW.cast ? throwOf(lift) * SHADOW.len : 0;
    const back = d * 0.2;
    e[0] = rx * w; e[1] = 0; e[2] = rz * w; e[3] = 0;
    e[4] = fx * d; e[5] = 0; e[6] = fz * d; e[7] = 0;
    e[8] = 0; e[9] = 1; e[10] = 0; e[11] = 0;
    e[12] = _bp.x + fx * back + SHADOW.dir.x * t; e[13] = _bp.y; e[14] = _bp.z + fz * back + SHADOW.dir.z * t; e[15] = 1;
    mat.uniforms.uFade.value = fadeOf(lift);
  };
  return m;
}

// ---- 2. cast shadow (silhouette) --------------------------------------------------------------------
const VERT = /* glsl */ `
uniform vec4 uRect;
varying vec2 vUv;
void main() {
  vUv = mix(uRect.xy, uRect.zw, uv);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uColor;
uniform float uOp;
uniform float uFade;
varying vec2 vUv;
void main() {
  if (uFade <= 0.0 || texture2D(map, vUv).a < 0.5) discard;
  gl_FragColor = vec4(uColor, uOp * uFade);
  #include <colorspace_fragment>
}`;
const _n = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Vector3();
const _o = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

/**
 * The silhouette of `src` (a billboard Mesh whose matrixWorld is set by its own onBeforeRender) on the ground.
 * opts: map / rect = uniform objects shared with the sprite's material (so the frame always matches),
 *       anchor(out) = writes the world point the sprite stands on (its feet), ground = y of the floor.
 */
export function castShadow(src, opts) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      map: opts.map, uRect: opts.rect || { value: new THREE.Vector4(0, 0, 1, 1) },
      uColor: { value: SHADOW.color }, uOp: SHADOW.opacity, uFade: { value: 1 },
    },
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...stencil,
  });
  const m = new THREE.Mesh(src.geometry, mat);
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.matrixWorldAutoUpdate = false;
  m.renderOrder = -1;
  const ground = opts.ground ?? 0;
  m.onBeforeRender = () => {
    // (never toggle m.visible here: a hidden mesh gets no more onBeforeRender calls)
    if (!SHADOW.cast || !src.visible) { mat.uniforms.uFade.value = 0; return; }
    const s = src.matrixWorld.elements, e = m.matrixWorld.elements;
    // the billboard's plane: normal, and its horizontal right / tilted up axes
    _c.set(s[0], s[1], s[2]);
    _n.set(s[4], s[5], s[6]).cross(_c).negate();
    if (_n.lengthSq() < 1e-8) return;
    _n.normalize();
    _r.crossVectors(_up, _n);
    if (_r.lengthSq() < 1e-8) return;
    _r.normalize();
    _u.crossVectors(_n, _r);
    opts.anchor(_o);
    if (_o.y < ground - 0.1) { mat.uniforms.uFade.value = 0; return; } // under the ground: no shadow
    const h = Math.max(0, _o.y - ground);
    const L = SHADOW.len, D = SHADOW.dir;
    // billboard coords (a along right, b along up) -> ground coords (a along right, b along the shadow)
    const put = (i, x, y, z) => {
      const a = x * _r.x + y * _r.y + z * _r.z, b = x * _u.x + y * _u.y + z * _u.z;
      e[i] = _r.x * a + D.x * b * L; e[i + 1] = 0; e[i + 2] = _r.z * a + D.z * b * L;
    };
    put(0, s[0], s[1], s[2]);
    put(4, s[4], s[5], s[6]);
    e[8] = 0; e[9] = 1; e[10] = 0;
    put(12, s[12] - _o.x, s[13] - _o.y, s[14] - _o.z);
    const t = throwOf(h) * L;
    e[12] += _o.x + D.x * t; e[13] = ground + 0.018; e[14] += _o.z + D.z * t;
    e[3] = e[7] = e[11] = 0; e[15] = 1;
    mat.uniforms.uFade.value = fadeOf(h);
  };
  return m;
}
