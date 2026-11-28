// Builds the Whisper Forest environment art: art/forest.px.js ->
//   public/sprites/forest.png + forest.json   atlas of props (frames: name -> [x, y, w, h])
//   public/sprites/forest-ground.png          64x64 repeating mossy ground with leaf litter
//   public/sprites/forest-path.png            64x64 repeating trodden dirt
//   public/sprites/forest-canopy.png          128x72 far tree wall (repeats sideways, like plains-hills)
// and the previews in art/out-forest/_preview/ (contact sheets from pxl, plus diorama_day.png and
// diorama_night.png: a composed mock-up, tinted the way src/daytime.js tints the scenery).
// Run: node art/build-forest.mjs   (or: npm run forest)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxlDir = resolve(root, '.claude/skills/pxl-pixel-art');
const pxl = resolve(pxlDir, 'bin/pxl.js');
const out = resolve(here, 'out-forest');
const pub = resolve(root, 'public/sprites');

execFileSync(process.execPath, [pxl, 'build', resolve(here, 'forest.px.js'), '--out', out, '--scale', '3'], { stdio: ['ignore', 'ignore', 'inherit'] });
mkdirSync(pub, { recursive: true });

copyFileSync(resolve(out, 'forest.png'), resolve(pub, 'forest.png'));
for (const [n, to] of [['ground', 'ground'], ['path_tile', 'path'], ['canopy', 'canopy']]) copyFileSync(resolve(out, `sprites/${n}.png`), resolve(pub, `forest-${to}.png`));

const sheet = JSON.parse(readFileSync(resolve(out, 'forest.json'), 'utf8'));
const frames = {};
for (const [name, f] of Object.entries(sheet.frames)) frames[name] = [f.frame.x, f.frame.y, f.frame.w, f.frame.h];
const json = { image: 'forest.png', size: [sheet.meta.size.w, sheet.meta.size.h], frames };
writeFileSync(resolve(pub, 'forest.json'), JSON.stringify(json));
console.log(`forest: ${Object.keys(frames).length} sprites, ${json.size.join('x')} -> public/sprites/forest.png + forest.json (+ ground, path, canopy)`);

// ---- diorama mock-up (preview only) -----------------------------------------------------------------
// A flat stand-in for the game view: sky, the canopy band, tiled ground, decals, props sorted by depth, light
// shafts, and at night the glow pass (key colours -> glow colours, untinted) with a few fireflies.
process.removeAllListeners('warning');
const { loadProject, writePng, Img } = await import(pathToFileURL(resolve(pxlDir, 'src/index.ts')).href);
const proj = loadProject(resolve(here, 'forest.px.js'));
const cache = {};
const img = (n) => (cache[n] ||= proj.image(n));
const rgba = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const KEY_RED = 0xfff2d6, KEY_VIOLET = 0xe9dcff;
const GLOW = { [KEY_RED]: 0xffc46a, [KEY_VIOLET]: 0xb9a2ff };
const LOOK = {
  day: { sky: [0x8cc9f2, 0xb3defa, 0xd8f0fc], scene: 0xffffff, hill: 0xffffff, night: 0 },
  night: { sky: [0x202a68, 0x2e3580, 0x41408f], scene: 0x6470b8, hill: 0x46509a, night: 1 }, // src/daytime.js
};

function diorama(mode) {
  const W = 384, H = 216, HORIZON = 74, look = LOOK[mode];
  const dst = new Img(W, H);
  const put = (x, y, r, g, b) => { if (x >= 0 && y >= 0 && x < W && y < H) dst.data[y * W + x] = ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0; };
  /** blit: tint multiplies; `glow` draws only the key colours, recoloured */
  const blit = (name, x, y, { tint = look.scene, glow = false, sx = 0, sw = 0, tile = null } = {}) => {
    const s = img(name), [tr, tg, tb] = rgba(tint);
    const w = sw || s.w, [cw, ch] = tile || [w, s.h];
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const v = s.data[(j % s.h) * s.w + sx + (i % w)];
      if ((v & 255) < 128) continue;
      const hex = v >>> 8;
      if (glow) { if (GLOW[hex]) put(x + i, y + j, ...rgba(GLOW[hex])); continue; }
      put(x + i, y + j, ((hex >> 16) & 255) * tr / 255, ((hex >> 8) & 255) * tg / 255, (hex & 255) * tb / 255);
    }
  };
  const foot = (name, x, y, o) => { const s = img(name); blit(name, Math.round(x - (o?.sw || s.w) / 2), y - s.h, o); };
  const flat = (name, x, y, o) => { const s = img(name); blit(name, Math.round(x - (o?.sw || s.w) / 2), Math.round(y - s.h / 2), o); };

  // sky, peeking over the canopy
  for (let y = 0; y < HORIZON; y++) { const [r, g, b] = rgba(look.sky[Math.min(2, Math.floor(y / 14))]); for (let x = 0; x < W; x++) put(x, y, r, g, b); }
  if (look.night) for (const [x, y] of [[20, 5], [58, 11], [97, 3], [141, 9], [188, 4], [230, 12], [262, 6], [301, 3], [340, 10], [371, 6]]) put(x, y, 255, 255, 255);
  blit('canopy', 0, HORIZON - 70, { tint: look.hill, tile: [W, 72] });
  blit('ground', 0, HORIZON, { tile: [W, H - HORIZON] });

  // decals
  for (let i = 0; i < 6; i++) blit(i === 4 ? 'stream_stones' : 'stream', i * 64, 102, { sw: 64 });
  for (let i = 0; i < 6; i++) blit('path', i * 64, 178);
  flat('log_bridge', 236, 116);
  for (const [n, x, y] of [['dirt_c', 190, 152], ['dirt_b', 120, 166], ['dirt_a', 268, 160], ['leaves_a', 70, 150], ['leaves_b', 306, 172], ['leaves_a', 330, 96], ['leaves_b', 150, 140]]) flat(n, x, y);

  // props: [name, x, feet y]; trees get a shadow
  const props = [
    ['pine_a', 22, 92], ['oak_a', 84, 96], ['pine_b', 146, 88], ['oak_c', 196, 84], ['pine_c', 262, 86], ['oak_b', 318, 94], ['pine_a', 368, 98],
    ['bush_berry_red', 130, 99], ['rock_c', 226, 98], ['fern_a', 172, 98], ['bush_a', 286, 99], ['fern_b', 50, 100],
    ['log_a', 62, 146], ['mush_red_b', 44, 148], ['mush_red_c', 86, 149], ['fern_c', 24, 140], ['mush_violet_a', 30, 156],
    ['stump_a', 326, 150], ['mush_violet_b', 344, 153], ['mush_violet_c', 310, 154], ['fern_a', 356, 142], ['bush_berry_blue', 372, 164],
    ['rock_a', 102, 136], ['fern_b', 116, 140], ['mush_red_a', 300, 138], ['rock_b', 284, 142], ['grass_a', 160, 138], ['grass_b', 222, 170],
    ['log_b', 150, 210], ['mush_violet_a', 176, 212], ['fern_c', 110, 214], ['stump_b', 258, 212], ['mush_red_b', 282, 213], ['fern_a', 338, 214],
    ['rock_c', 30, 212], ['mush_red_a', 56, 214], ['fern_b', 232, 213], ['mush_violet_c', 205, 150], ['mush_red_c', 252, 136],
  ].sort((a, b) => a[2] - b[2]);
  for (const [n, x, y] of props) {
    const s = img(n);
    if (/^(oak|pine)/.test(n)) flat('shadow', x + 3, y + 1); else if (s.w >= 20 && !/fern/.test(n)) flat('shadow', x + 2, y); else if (!/fern|grass/.test(n)) flat('shadow_s', x + 1, y);
  }
  for (const [n, x, y] of props) foot(n, x, y);

  // light shafts through the gaps (in the game: a late batch without depth write)
  foot('shaft_a', 122, 150); foot('shaft_c', 232, 136); foot('shaft_b', 318, 160);

  if (look.night) {
    const mush = props.filter(([n]) => n.startsWith('mush_'));
    for (const [n, x, y] of mush) flat(n.includes('red') ? 'glow_pool_red' : 'glow_pool_violet', x, y + 1, { glow: true }); // on the ground
    for (const [n, x, y] of mush) { foot(n, x, y); foot(n + '_glow', x, y, { glow: true }); }
    for (const [x, y] of [[66, 120], [104, 150], [140, 124], [182, 160], [214, 128], [250, 150], [292, 118], [336, 132], [170, 190], [40, 176], [356, 186], [128, 84], [302, 70]]) put(x, y, 0xe8, 0xff, 0x8a);
  }

  // 3x for viewing
  const S = 3, big = new Img(W * S, H * S);
  for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) big.data[y * W * S + x] = dst.data[Math.floor(y / S) * W + Math.floor(x / S)];
  writePng(resolve(out, `_preview/diorama_${mode}.png`), big);
}
diorama('day');
diorama('night');
console.log('forest: previews -> art/out-forest/_preview/ (forest_contact, small_contact, glow_contact, canopy_contact, diorama_day, diorama_night)');
