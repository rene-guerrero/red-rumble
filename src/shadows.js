// Shadows for the pixel billboards (hero, monsters, seller), cheap enough for phones:
//
//   1. contact shadow  a small hard-edged pixel ellipse right under the feet (contactShadow)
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
  opacity: { value: 0.34 }, // shared uniform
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
    return;
  }
  // morning sun in the east throws shadows to the left, evening sun to the right; long when the sun is low
  const k = Math.max(-1, Math.min(1, (hour - 13) / 7));
  SHADOW.dir.set(k * 1.1, 0, -0.7).normalize();
  SHADOW.len = 0.45 + 0.75 * Math.abs(k) ** 1.5;
  SHADOW.opacity.value = 0.48 - 0.1 * Math.abs(k) ** 2; // a low sun is softer
}

const stencil = {
  stencilWrite: true, stencilRef: 1,
  stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
};

// ---- 1. contact shadow ------------------------------------------------------------------------------
let _blobTex = null;
function blobTexture() {
  if (_blobTex) return _blobTex;
  // 24x12 pixel ellipse: solid core, dithered rim
  const W = 24, H = 12, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x + 0.5 - W / 2) / (W / 2), dy = (y + 0.5 - H / 2) / (H / 2);
    const d = dx * dx + dy * dy;
    if (d <= 0.55) g.fillStyle = 'rgba(255,255,255,1)';
    else if (d <= 1 && (x + y) % 2 === 0) g.fillStyle = 'rgba(255,255,255,1)';
    else continue;
    g.fillRect(x, y, 1, 1);
  }
  _blobTex = new THREE.CanvasTexture(c);
  _blobTex.magFilter = _blobTex.minFilter = THREE.NearestFilter;
  _blobTex.generateMipmaps = false;
  return _blobTex;
}
/** a flat pixel ellipse `size` wide, for under the feet (same API as the old blob: a Mesh on the ground) */
export function contactShadow(size = 2) {
  const mat = new THREE.MeshBasicMaterial({
    map: blobTexture(), color: SHADOW.color, transparent: true, depthWrite: false, alphaTest: 0.5, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...stencil,
  });
  mat.onBeforeCompile = (sh) => { sh.uniforms.uOp = SHADOW.opacity; sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uOp;\nvoid main() {').replace('#include <opaque_fragment>', 'diffuseColor.a = min(1.0, uOp * 1.45);\n#include <opaque_fragment>'); };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.62, size * 0.31), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  m.renderOrder = -2; // before the silhouettes: the darker core under the feet wins the stencil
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
    e[12] += _o.x + D.x * h * L; e[13] = ground + 0.018; e[14] += _o.z + D.z * h * L;
    e[3] = e[7] = e[11] = 0; e[15] = 1;
    mat.uniforms.uFade.value = 1 / (1 + h * 0.5); // fainter the higher it flies
  };
  return m;
}
