// Builds the Snowpeak environment art: art/snow.px.js ->
//   public/sprites/snow.png + snow.json   atlas of props (frames: name -> [x, y, w, h])
//   public/sprites/snow-ground.png        64x64 repeating snow with soft drifts and sparkles
//   public/sprites/snow-path.png          64x64 repeating packed snow with boot prints and sled grooves
//   public/sprites/snow-peaks.png         256x80 peaks band with a far monastery and a rope bridge (repeats sideways)
//   public/sprites/snow-aurora.png        256x64 aurora ribbons, transparent elsewhere (repeats sideways; night overlay)
// and the previews in art/out-snow/_preview/ (contact sheets from pxl, plus diorama_day.png and diorama_night.png:
// a composed mock-up, tinted the way src/daytime.js tints the scenery, with the glow pass, aurora and snowfall).
// Run: node art/build-snow.mjs   (or: npm run snow)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxlDir = resolve(root, '.claude/skills/pxl-pixel-art');
const pxl = resolve(pxlDir, 'bin/pxl.js');
const out = resolve(here, 'out-snow');
const pub = resolve(root, 'public/sprites');

execFileSync(process.execPath, [pxl, 'build', resolve(here, 'snow.px.js'), '--out', out, '--scale', '3'], { stdio: ['ignore', 'ignore', 'inherit'] });
mkdirSync(pub, { recursive: true });

copyFileSync(resolve(out, 'snow.png'), resolve(pub, 'snow.png'));
for (const [n, to] of [['ground', 'ground'], ['path_tile', 'path'], ['peaks', 'peaks'], ['aurora', 'aurora']]) copyFileSync(resolve(out, `sprites/${n}.png`), resolve(pub, `snow-${to}.png`));

const sheet = JSON.parse(readFileSync(resolve(out, 'snow.json'), 'utf8'));
const frames = {};
for (const [name, f] of Object.entries(sheet.frames)) frames[name] = [f.frame.x, f.frame.y, f.frame.w, f.frame.h];
const json = { image: 'snow.png', size: [sheet.meta.size.w, sheet.meta.size.h], frames };
writeFileSync(resolve(pub, 'snow.json'), JSON.stringify(json));
console.log(`snow: ${Object.keys(frames).length} sprites, ${json.size.join('x')} -> public/sprites/snow.png + snow.json (+ ground, path, peaks, aurora)`);

// ---- diorama mock-up (preview only) -----------------------------------------------------------------
// A flat stand-in for the game view: sky, the aurora at night, the peaks band, tiled ground, decals, props sorted
// by depth, falling snow, and at night the glow pass (key colours -> glow colours, untinted).
process.removeAllListeners('warning');
const { loadProject, writePng, Img } = await import(pathToFileURL(resolve(pxlDir, 'src/index.ts')).href);
const proj = loadProject(resolve(here, 'snow.px.js'));
const cache = {};
const img = (n) => (cache[n] ||= proj.image(n));
const rgba = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const KEY_ICE = 0xc8fbff, KEY_LAMP = 0xffe0a8;
const GLOW = { [KEY_ICE]: 0x6fe8ff, [KEY_LAMP]: 0xffa040 };
const lift = (hex, k) => { const [r, g, b] = rgba(hex); const m = (v) => Math.round(v + (255 - v) * k); return (m(r) << 16) | (m(g) << 8) | m(b); };
const LOOK = { // src/daytime.js (actor = scene lifted halfway to white: used for the snowflakes)
  day: { sky: [0x4f9fe0, 0x69b3ea, 0x8cc9f2, 0xb3defa, 0xd8f0fc], scene: 0xffffff, hill: 0xffffff, actor: 0xffffff, night: 0 },
  night: { sky: [0x0d1236, 0x151c4e, 0x202a68, 0x2e3580, 0x41408f], scene: 0x6470b8, hill: 0x46509a, actor: lift(0x6470b8, 0.5), night: 1 },
};
const GLOWS = { crystal_a: 1, crystal_b: 1, shard_a: 1, icecave: 1, shrine: 2, lantern: 2 };

function diorama(mode) {
  const W = 384, H = 216, HORIZON = 82, look = LOOK[mode];
  const dst = new Img(W, H);
  const put = (x, y, r, g, b) => { if (x >= 0 && y >= 0 && x < W && y < H) dst.data[y * W + x] = ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0; };
  /** blit: tint multiplies; `glow` draws only the key colours, recoloured; `wave` shifts columns vertically */
  const blit = (name, x, y, { tint = look.scene, glow = false, sx = 0, sw = 0, tile = null, wave = null, raw = false } = {}) => {
    const s = img(name), [tr, tg, tb] = rgba(tint);
    const w = sw || s.w, [cw, ch] = tile || [w, s.h];
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const v = s.data[(j % s.h) * s.w + sx + (i % w)];
      if ((v & 255) < 128) continue;
      const hex = v >>> 8, dy = wave ? wave(i) : 0;
      if (glow) { if (GLOW[hex]) put(x + i, y + j + dy, ...rgba(GLOW[hex])); continue; }
      if (raw) { put(x + i, y + j + dy, (hex >> 16) & 255, (hex >> 8) & 255, hex & 255); continue; }
      put(x + i, y + j + dy, ((hex >> 16) & 255) * tr / 255, ((hex >> 8) & 255) * tg / 255, (hex & 255) * tb / 255);
    }
  };
  const foot = (name, x, y, o) => { const s = img(name); blit(name, Math.round(x - (o?.sw || s.w) / 2), y - s.h, o); };
  const flat = (name, x, y, o) => { const s = img(name); blit(name, Math.round(x - (o?.sw || s.w) / 2), Math.round(y - s.h / 2), o); };

  // sky (5 bands like daytime.js), stars and the aurora at night, the peaks band, the ground
  const BANDS = [0, 16, 32, 48, 64];
  for (let y = 0; y < HORIZON; y++) {
    let b = 0; while (b < 4 && y >= BANDS[b + 1]) b++;
    const [r, g, bl] = rgba(look.sky[b]);
    for (let x = 0; x < W; x++) put(x, y, r, g, bl);
  }
  if (look.night) {
    for (const [x, y] of [[20, 5], [58, 11], [97, 3], [141, 9], [188, 4], [230, 12], [262, 6], [301, 3], [340, 10], [371, 6], [120, 18], [214, 22], [12, 30], [356, 26]]) put(x, y, 255, 255, 255);
    // the aurora: untinted, its columns waving (in the game: a slow sine shift in the shader, plus a slow scroll)
    blit('aurora', 0, 0, { raw: true, tile: [W, 64], wave: (i) => Math.round(2.5 * Math.sin(i / 23)) });
  }
  blit('peaks', 0, HORIZON - 78, { tint: look.hill, tile: [W, 80] });
  blit('ground', 0, HORIZON + 2, { tile: [W, H - HORIZON - 2] });

  // decals: the path, its prints and sled tracks, drifts' sparkles
  for (let i = 0; i < 6; i++) blit('path', i * 64, 176);
  for (const [n, x, y] of [['footprints', 250, 188], ['footprints', 70, 192], ['sled_tracks', 300, 150], ['sled_tracks', 236, 150], ['sparkle_a', 160, 120], ['sparkle_b', 330, 112],
    ['sparkle_a', 40, 140], ['sparkle_b', 210, 206], ['sparkle_a', 300, 208]]) flat(n, x, y);

  // props: [name, x, feet y]
  const props = [
    ['pine_b', 22, 112], ['pine_a', 58, 118], ['pine_c', 92, 104], ['icecave', 156, 112], ['crystal_b', 196, 112], ['dead_tree', 232, 110],
    ['waterfall', 296, 116], ['boulder', 352, 106], ['rock_b', 120, 102], ['drift_a', 264, 104],
    ['shrine', 92, 148], ['lantern', 122, 150], ['flags', 196, 146], ['crystal_a', 30, 156], ['shard_a', 52, 160], ['rock_a', 250, 142],
    ['snowman', 336, 162], ['bank', 370, 150], ['drift_b', 150, 158], ['pine_c', 8, 168], ['lantern', 270, 168],
    ['sled', 160, 206], ['shard_b', 224, 204], ['rock_a', 28, 212], ['crystal_b', 112, 210], ['drift_a', 300, 214], ['pine_c', 374, 214], ['shard_a', 362, 212],
  ].sort((a, b) => a[2] - b[2]);
  const SW = { waterfall: 42, flags: 66 };
  for (const [n, x, y] of props) {
    if (/^(drift|bank)/.test(n)) continue;
    const w = SW[n] || img(n).w;
    if (w >= 40) flat('shadow_l', x + 3, y); else if (w >= 18) flat('shadow', x + 2, y); else flat('shadow_s', x + 1, y);
  }
  if (look.night) for (const [n, x, y] of props) if (GLOWS[n]) flat(GLOWS[n] === 1 ? 'glow_pool_ice' : 'glow_pool_warm', x, y + 1, { glow: true });
  for (const [n, x, y] of props) foot(n, x, y, SW[n] ? { sw: SW[n], sx: n === 'flags' && mode === 'night' ? SW[n] : 0 } : undefined);
  if (look.night) {
    for (const [n, x, y] of props) if (GLOWS[n]) foot(n + '_glow', x, y, { glow: true });
    for (const [n, x, y] of props) if (n === 'waterfall') foot(n, x, y, { glow: true, sw: 42, sx: 42 });
  }

  // falling snow (in the game: a particle batch drifting down and sideways)
  let seed = mode === 'day' ? 11 : 29;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < (look.night ? 150 : 110); i++) {
    const r = rnd(), n = r < 0.55 ? 'flake_s' : r < 0.88 ? 'flake_m' : 'flake_l';
    blit(n, Math.floor(rnd() * W), Math.floor(rnd() * H), { tint: look.actor });
  }

  // 3x for viewing
  const S = 3, big = new Img(W * S, H * S);
  for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) big.data[y * W * S + x] = dst.data[Math.floor(y / S) * W + Math.floor(x / S)];
  writePng(resolve(out, `_preview/diorama_${mode}.png`), big);
}
diorama('day');
diorama('night');
console.log('snow: previews -> art/out-snow/_preview/ (snow_contact, glow_contact, peaks_contact, aurora_contact, diorama_day, diorama_night)');
