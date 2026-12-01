// Time of day: the scenery follows the player's clock (night, morning, day, afternoon, dusk).
//
//   getDaytime()                      -> { mode, hour, phase, night, look }
//   applyDaytime(scene, world, zone)  paint sky, fog, lights and tints now (world.setupZone calls it)
//   setDaytimeOverride(mode)          'auto' | 'morning' | 'day' | 'afternoon' | 'dusk' | 'night' | an hour (0..24)
//   preview: ?time=night (or ?time=18.5) in the URL, and window.__daytime('night' | 'auto' | 18.5) in DEV
//
// How the look reaches the pixels (nothing here walks the scene graph, except to find the lights):
//   DAY.scene / cloud / hill / actor / hero are shared THREE.Color objects, changed in place. The sprite
//   shaders (zones/scenery.js, zones/sprite-enemy.js) use them as a multiply uniform, and the hero, the
//   seller, the ground and the hills use them as their material.color.
//   The sky is a 16x160 banded, dithered texture painted here (daySkyMaterial), with pixel stars that
//   twinkle in its shader. The fog and the clear colour are always the sky's horizon colour.
import * as THREE from 'three';

// ---- the looks ------------------------------------------------------------------------------------
// sky: 5 bands, top -> horizon (the last one is the fog colour). cloud / hill / scene: multiply tints.
// hemi: [sky colour, ground colour, intensity factor], sun: [colour, intensity factor] (toon zones).
const LOOKS = {
  night: {
    sky: [0x0d1236, 0x151c4e, 0x202a68, 0x2e3580, 0x41408f],
    cloud: 0x5a66ac, hill: 0x46509a, scene: 0x6470b8,
    hemi: [0x8fa0ff, 0x2a3050, 0.55], sun: [0x9fb4ff, 0.35], night: 1,
  },
  dawn: {
    sky: [0x6c8fda, 0xa6a8e2, 0xe6b6cc, 0xffc8a8, 0xffe0b8],
    cloud: 0xffd2cc, hill: 0xf4c8c4, scene: 0xffe2d4,
    hemi: [0xffe0d0, 0x8a7a6a, 0.9], sun: [0xffc8a0, 0.8], night: 0,
  },
  day: {
    sky: [0x4f9fe0, 0x69b3ea, 0x8cc9f2, 0xb3defa, 0xd8f0fc], // = art/plains.px.js "sky"
    cloud: 0xffffff, hill: 0xffffff, scene: 0xffffff,
    hemi: [0xffffff, 0x7a8a6a, 1], sun: [0xffffff, 1], night: 0,
  },
  afternoon: {
    sky: [0x5a8fd6, 0x9fb2d2, 0xeec894, 0xffbc66, 0xffd684],
    cloud: 0xffd8a4, hill: 0xf2cc8c, scene: 0xffdcae,
    hemi: [0xffe6c0, 0x8a7a50, 0.95], sun: [0xffb870, 1], night: 0,
  },
  dusk: {
    sky: [0x2c2466, 0x5c3180, 0xa0457e, 0xdc6466, 0xf89a62],
    cloud: 0xd884a0, hill: 0x9a6498, scene: 0xc49ab8,
    hemi: [0xd0a0c0, 0x4a3a5a, 0.75], sun: [0xff8a70, 0.6], night: 0.15,
  },
};
// the day as keyframes: [hour, look]; in between two keys the looks blend
const KEYS = [[0, 'night'], [4.75, 'night'], [6, 'dawn'], [8.25, 'day'], [16.5, 'day'], [18, 'afternoon'], [19.6, 'dusk'], [21, 'night'], [24, 'night']];
/** a representative hour for each mode a player or a dev can force */
const MODE_HOUR = { morning: 6.2, dawn: 6, day: 12, afternoon: 18, dusk: 19.6, night: 0 };
export const DAYTIME_MODES = ['auto', 'morning', 'day', 'afternoon', 'dusk', 'night'];

const phaseOf = (h) => (h < 5 || h >= 21 ? 'night' : h < 8 ? 'morning' : h < 17 ? 'day' : h < 19 ? 'afternoon' : 'dusk');
const mixHex = (a, b, k) => {
  const ch = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const num = (a, b, k) => a + (b - a) * k;

function lookAt(hour) {
  let i = 0;
  while (i < KEYS.length - 2 && hour >= KEYS[i + 1][0]) i++;
  const [h0, n0] = KEYS[i], [h1, n1] = KEYS[i + 1];
  const a = LOOKS[n0], b = LOOKS[n1];
  if (n0 === n1) return a;
  const k = THREE.MathUtils.clamp((hour - h0) / (h1 - h0), 0, 1);
  return {
    sky: a.sky.map((c, j) => mixHex(c, b.sky[j], k)),
    cloud: mixHex(a.cloud, b.cloud, k), hill: mixHex(a.hill, b.hill, k), scene: mixHex(a.scene, b.scene, k),
    hemi: [mixHex(a.hemi[0], b.hemi[0], k), mixHex(a.hemi[1], b.hemi[1], k), num(a.hemi[2], b.hemi[2], k)],
    sun: [mixHex(a.sun[0], b.sun[0], k), num(a.sun[1], b.sun[1], k)],
    night: num(a.night, b.night, k),
  };
}

// ---- mode ------------------------------------------------------------------------------------------
const parseMode = (v) => {
  if (v == null || v === '') return null;
  const s = String(v).toLowerCase();
  if (DAYTIME_MODES.includes(s) || s === 'dawn') return s;
  const n = Number(s);
  return Number.isFinite(n) ? ((n % 24) + 24) % 24 : null;
};
let override = 'auto'; // the player's setting
let preview = null;    // ?time= / window.__daytime: wins over the setting until the setting changes
try { preview = parseMode(new URLSearchParams(location.search).get('time')); } catch { /* no location */ }

export function getDaytime() {
  const mode = preview ?? override;
  let hour;
  if (typeof mode === 'number') hour = mode;
  else if (mode in MODE_HOUR) hour = MODE_HOUR[mode];
  else { const d = new Date(); hour = d.getHours() + d.getMinutes() / 60; }
  const look = lookAt(hour);
  return { mode, hour, phase: phaseOf(hour), night: look.night, look };
}

/** the player's choice (settings). `keepPreview`: do not drop a ?time= preview (used when settings load) */
export function setDaytimeOverride(mode, keepPreview = false) {
  override = parseMode(mode) ?? 'auto';
  if (!keepPreview) preview = null;
  refresh();
}

// ---- shared state the materials point at --------------------------------------------------------------
export const DAY = {
  scene: new THREE.Color(1, 1, 1), // ground, props, grass
  cloud: new THREE.Color(1, 1, 1),
  hill: new THREE.Color(1, 1, 1),
  actor: new THREE.Color(1, 1, 1), // enemies, the seller: the scene tint, lifted so they stay readable
  hero: new THREE.Color(1, 1, 1),  // lifted a little more
  night: { value: 0 },             // 0..1, a shared uniform (stars, window lights, fireflies)
};
const WHITE = new THREE.Color(1, 1, 1);

// ---- sky ---------------------------------------------------------------------------------------------
const SKY_W = 16, SKY_H = 160;
const BANDS = [0, 34, 66, 92, 112]; // first row (from the top) of each band, as in the art
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const skyData = new Uint8Array(SKY_W * SKY_H * 4);
const skyTex = new THREE.DataTexture(skyData, SKY_W, SKY_H, THREE.RGBAFormat);
skyTex.magFilter = skyTex.minFilter = THREE.NearestFilter;
skyTex.generateMipmaps = false;
skyTex.colorSpace = THREE.SRGBColorSpace;
let skyKey = '';

function paintSky(cols) {
  const key = cols.join();
  if (key === skyKey) return;
  skyKey = key;
  // seams: 5 dithered steps of 3 rows around each band start (12.5, 25, 50, 75, 87.5 % of the lower colour)
  const STEPS = [[-9, 2], [-6, 4], [-3, 8], [0, 12], [3, 14]];
  for (let y = 0; y < SKY_H; y++) {
    let band = 0;
    while (band < BANDS.length - 1 && y >= BANDS[band + 1]) band++;
    let lo = band, hi = band, level = 0; // `level` of 16 pixels take colour `hi`
    for (let b = 1; b < BANDS.length; b++) {
      for (const [dy, lv] of STEPS) {
        const y0 = BANDS[b] + dy;
        if (y >= y0 && y < y0 + 3) { lo = b - 1; hi = b; level = lv; }
      }
    }
    for (let x = 0; x < SKY_W; x++) {
      const c = cols[level && BAYER[(y & 3) * 4 + (x & 3)] < level ? hi : level ? lo : band];
      const o = ((SKY_H - 1 - y) * SKY_W + x) * 4; // data row 0 = the bottom of the sky
      skyData[o] = c >> 16; skyData[o + 1] = (c >> 8) & 255; skyData[o + 2] = c & 255; skyData[o + 3] = 255;
    }
  }
  skyTex.needsUpdate = true;
}
paintSky(LOOKS.day.sky);

const SKY_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec2 uSize;   // sky pixels around the cylinder, rows
uniform float uNight;
uniform float uTime;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 P = floor(vUv * uSize);
  vec3 col = texture2D(map, (vec2(mod(P.x, ${SKY_W}.0), P.y) + 0.5) / vec2(${SKY_W}.0, uSize.y)).rgb;
  if (uNight > 0.05) {
    // one star at most in every 16 px cell; fewer near the horizon; two brightness steps (pixel twinkle)
    vec2 cell = floor(P / 16.0);
    float h = hash(cell);
    float low = 1.0 - smoothstep(44.0, 84.0, P.y);
    if (h > 0.34 + 0.5 * low && P.y > 46.0) {
      vec2 sp = floor(vec2(hash(cell + 7.3), hash(cell + 3.1)) * 12.0) + 2.0;
      vec2 d = abs(P - cell * 16.0 - sp);
      float big = step(0.9, h);
      if (d.x + d.y < 0.5 + big) {
        float tw = step(-0.35, sin(uTime * (0.5 + h * 1.6) + h * 40.0));
        float core = 1.0 - big * step(0.5, d.x + d.y) * 0.45; // the arms of a plus are dimmer
        vec3 star = mix(vec3(0.72, 0.8, 1.0), vec3(1.0, 0.95, 0.8), hash(cell + 1.7));
        col = mix(col, star, uNight * core * (0.5 + 0.5 * tw));
      }
    }
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const clock = { value: 0 }; // seconds; the sky mesh keeps it running (scenery.js makeSky)
export const tickDaytime = () => { clock.value = performance.now() / 1000; };
/** material for a sky cylinder whose u wraps `repeats` x 16 px (see scenery.js makeSky) */
export function daySkyMaterial(repeats) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: skyTex },
      uSize: { value: new THREE.Vector2(repeats * SKY_W, SKY_H) },
      uNight: DAY.night,
      uTime: clock,
    },
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    side: THREE.BackSide, fog: false, depthWrite: false,
  });
  return mat;
}
export const DAY_SKY_SIZE = [SKY_W, SKY_H];

// ---- night extras: a moon and a few fireflies (two small draw calls, only while it is dark) ------------
const MOON = [
  '....kkkkkk....',
  '..kkaaaaaakk..',
  '.kaaaaaabaaak.',
  '.kaabaaaaaabk.',
  'kaaaaaaaaaabbk',
  'kaaaaabbaaabbk',
  'kaaaaabbaaabbk',
  'kabaaaaaaabbbk',
  'kaaaaaaaaabbbk',
  'kaaaabaaabbbbk',
  '.kaaaaaabbbbk.',
  '.kbaaabbbbbbk.',
  '..kkbbbbbbkk..',
  '....kkkkkk....',
];
const MOON_PAL = { k: [0xa9, 0xb4, 0xe6], a: [0xf8, 0xf4, 0xdc], b: [0xd2, 0xd6, 0xee] };
let night = null;
// walking on between fights (src/battle.js walkOn, zones with `travel`): the fireflies stay where they are
// in the world, slide towards the camera with the land and leave as they pass it; once there, new ones blink in
const walk = { off: 0, arrived: -Infinity, shown: [] };
/** offset = how far the land has come (+z) so far; call with null when the walk is over */
export function daytimeWalk(offset) {
  if (offset == null) { walk.off = 0; walk.arrived = performance.now() / 1000; }
  else walk.off = offset || 1e-6; // stays "walking" at the very first step too
}
function buildNight() {
  const g = new THREE.Group();
  // moon: a pixel disc at the sky's texel size, low enough to be in the battle view
  const n = MOON.length, data = new Uint8Array(n * n * 4);
  MOON.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = MOON_PAL[ch];
    if (c) data.set([c[0], c[1], c[2], 255], ((n - 1 - y) * n + x) * 4);
  }));
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const moon = new THREE.Mesh(
    new THREE.PlaneGeometry(n * 0.4, n * 0.4),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, fog: false, depthWrite: false, toneMapped: false }),
  );
  moon.position.set(-17, 13.5, -84);
  moon.lookAt(0, 13.5, 0);
  moon.renderOrder = -9;
  g.add(moon);

  // fireflies: square points that drift and blink, kept off the fight itself
  const N = 34, pos = new Float32Array(N * 3), seeds = [];
  let s = 4711;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  while (seeds.length < N) {
    // all around the fight, behind and in front of Miro too; only the camera's own spot stays clear
    const x = -18 + 36 * rnd(), z = -12 + 22 * rnd();
    if (z > 7 && Math.abs(x - 1.5) < 4) continue;
    seeds.push([x, 0.35 + 1.3 * rnd(), z, rnd() * 6.28, 0.5 + rnd(), 3 + 4 * rnd()]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const flies = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xeaff7a, size: 0.3, fog: false, toneMapped: false }));
  flies.frustumCulled = false;
  const STEP = 2.2 / 32; // they move in whole sprite pixels
  flies.onBeforeRender = () => {
    const t = performance.now() / 1000;
    const since = t - walk.arrived; // after a walk they come back one by one around the new spot
    for (let i = 0; i < N; i++) {
      const [x, y, z, ph, sp, per] = seeds[i];
      const zz = z + Math.cos(t * 0.27 * sp + ph) * 0.8 + walk.off; // walking: they stay put, the land carries them
      const lit = ((t + ph * 3) % per) / per < 0.62
        && (walk.off ? walk.shown[i] && zz < 9 + ph * 0.4 : (walk.shown[i] = since > 0.4 + ph * 0.55));
      pos[i * 3] = Math.round((x + Math.sin(t * 0.31 * sp + ph) * 1.4) / STEP) * STEP;
      pos[i * 3 + 1] = lit ? Math.round((y + Math.sin(t * 0.83 * sp + ph * 2) * 0.3) / STEP) * STEP : -50;
      pos[i * 3 + 2] = zz;
    }
    geo.attributes.position.needsUpdate = true;
  };
  g.add(flies);
  return { group: g, moon, flies };
}

// ---- apply -------------------------------------------------------------------------------------------
let last = null; // { scene, world, zone }
const _c = new THREE.Color();

export function applyDaytime(scene, world, zone) {
  last = { scene, world, zone };
  const { look } = getDaytime();
  const pixel = !!(zone && zone.pixelScenery);

  DAY.scene.setHex(look.scene);
  DAY.cloud.setHex(look.cloud);
  DAY.hill.setHex(look.hill);
  DAY.actor.copy(DAY.scene).lerp(WHITE, 0.5);
  DAY.hero.copy(DAY.scene).lerp(WHITE, 0.62);
  DAY.night.value = look.night;
  paintSky(look.sky);

  // fog and clear colour: the sky's horizon (a toon zone keeps its own sky colour, dimmed by the light)
  if (pixel) _c.setHex(look.sky[4]);
  else _c.setHex(zone && zone.theme ? zone.theme.sky : 0x7ec8f0).multiply(DAY.scene);
  if (scene.background && scene.background.isColor) scene.background.copy(_c);
  if (scene.fog) scene.fog.color.copy(_c);

  // lights (they only reach toon materials: the pixel sprites are tinted instead)
  for (const o of scene.children) {
    if (!o.isHemisphereLight && !o.isDirectionalLight) continue;
    const base = (o.userData.dayBase ??= o.intensity);
    if (o.isHemisphereLight) {
      o.color.setHex(look.hemi[0]);
      o.groundColor.setHex(look.hemi[1]);
      o.intensity = base * look.hemi[2];
    } else {
      o.color.setHex(look.sun[0]);
      o.intensity = base * look.sun[1];
    }
  }

  // moon + fireflies ride in the zone's decoration group, so they leave with it
  const dark = look.night > 0.3;
  if (dark && pixel && world && world.decor) {
    night ||= buildNight();
    if (night.group.parent !== world.decor) world.decor.add(night.group);
    night.group.visible = true;
    night.moon.material.opacity = THREE.MathUtils.smoothstep(look.night, 0.3, 0.8);
    night.flies.visible = look.night > 0.6 && !['snow', 'desert', 'rift'].includes(zone?.id); // fireflies: green places only
  } else if (night) night.group.visible = false;
}

function refresh() {
  if (last) applyDaytime(last.scene, last.world, last.zone);
}

// the clock: the look is recomputed once in a while, never per frame
if (typeof document !== 'undefined') {
  setInterval(refresh, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}

if (import.meta.env && import.meta.env.DEV && typeof window !== 'undefined') {
  /** DEV: __daytime('night' | 'dusk' | 'afternoon' | 'day' | 'morning' | 'auto' | 18.5) */
  window.__daytime = (mode) => {
    preview = mode === 'auto' ? null : parseMode(mode);
    refresh();
    return getDaytime();
  };
}
