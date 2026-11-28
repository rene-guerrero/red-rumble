// Builds the Sunscorch Desert environment art: art/desert.px.js ->
//   public/sprites/desert.png + desert.json   atlas of props (frames: name -> [x, y, w, h])
//   public/sprites/desert-ground.png          64x64 repeating warm sand with ripples and pebbles
//   public/sprites/desert-path.png            64x64 repeating packed sand
//   public/sprites/desert-dunes.png           128x72 dunes band with a far pyramid and ruined columns (repeats sideways)
// and the previews in art/out-desert/_preview/ (contact sheets from pxl, plus diorama_day.png and
// diorama_night.png: a composed mock-up, tinted the way src/daytime.js tints the scenery).
// Run: node art/build-desert.mjs   (or: npm run desert)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxlDir = resolve(root, '.claude/skills/pxl-pixel-art');
const pxl = resolve(pxlDir, 'bin/pxl.js');
const out = resolve(here, 'out-desert');
const pub = resolve(root, 'public/sprites');

execFileSync(process.execPath, [pxl, 'build', resolve(here, 'desert.px.js'), '--out', out, '--scale', '3'], { stdio: ['ignore', 'ignore', 'inherit'] });
mkdirSync(pub, { recursive: true });

copyFileSync(resolve(out, 'desert.png'), resolve(pub, 'desert.png'));
for (const [n, to] of [['ground', 'ground'], ['path_tile', 'path'], ['dunes', 'dunes']]) copyFileSync(resolve(out, `sprites/${n}.png`), resolve(pub, `desert-${to}.png`));

const sheet = JSON.parse(readFileSync(resolve(out, 'desert.json'), 'utf8'));
const frames = {};
for (const [name, f] of Object.entries(sheet.frames)) frames[name] = [f.frame.x, f.frame.y, f.frame.w, f.frame.h];
const json = { image: 'desert.png', size: [sheet.meta.size.w, sheet.meta.size.h], frames };
writeFileSync(resolve(pub, 'desert.json'), JSON.stringify(json));
console.log(`desert: ${Object.keys(frames).length} sprites, ${json.size.join('x')} -> public/sprites/desert.png + desert.json (+ ground, path, dunes)`);

// ---- diorama mock-up (preview only) -----------------------------------------------------------------
// A flat stand-in for the game view: sky, the dunes band, tiled ground, decals, props sorted by depth, heat
// shimmer by day, and at night the glow pass (key colours -> glow colours, untinted) and a moon.
process.removeAllListeners('warning');
const { loadProject, writePng, Img } = await import(pathToFileURL(resolve(pxlDir, 'src/index.ts')).href);
const proj = loadProject(resolve(here, 'desert.px.js'));
const cache = {};
const img = (n) => (cache[n] ||= proj.image(n));
const rgba = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const KEY_RUNE = 0xffe7a0, KEY_OASIS = 0xd2fff2;
const GLOW = { [KEY_RUNE]: 0xffc24a, [KEY_OASIS]: 0x7ff0dc };
const LOOK = {
  day: { sky: [0x8cc9f2, 0xb3defa, 0xd8f0fc], scene: 0xffffff, hill: 0xffffff, night: 0 },
  night: { sky: [0x202a68, 0x2e3580, 0x41408f], scene: 0x6470b8, hill: 0x46509a, night: 1 }, // src/daytime.js
};
const RUINS = /^(pillar_|statue_head|arch)/;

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

  // sky, the moon at night, the dunes band, the ground
  for (let y = 0; y < HORIZON; y++) { const [r, g, b] = rgba(look.sky[Math.min(2, Math.floor(y / 14))]); for (let x = 0; x < W; x++) put(x, y, r, g, b); }
  if (look.night) {
    for (const [x, y] of [[20, 5], [58, 11], [97, 3], [141, 9], [188, 4], [230, 12], [262, 6], [301, 3], [340, 10], [371, 6], [120, 18], [214, 22]]) put(x, y, 255, 255, 255);
    for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) {
      const d = Math.hypot(x, y); if (d > 10) continue;
      const lit = d < 9 ? (x + y < 6 ? [0xf8, 0xf4, 0xdc] : [0xd2, 0xd6, 0xee]) : [0xa9, 0xb4, 0xe6];
      put(300 + x, 22 + y, ...lit);
    }
  }
  blit('dunes', 0, HORIZON - 70, { tint: look.hill, tile: [W, 72] });
  blit('ground', 0, HORIZON, { tile: [W, H - HORIZON] });

  // decals
  for (let i = 0; i < 6; i++) blit('path', i * 64, 176);
  const POND = [112, 152];
  flat('pond', POND[0], POND[1], { sw: 64, sx: 0 });
  for (const [n, x, y] of [['ripples_a', 200, 140], ['ripples_b', 330, 150], ['ripples_a', 40, 96], ['footprints', 250, 162], ['ripples_b', 150, 206], ['ripples_a', 300, 210]]) flat(n, x, y);

  // props: [name, x, feet y]
  const props = [
    ['saguaro_a', 34, 104], ['saguaro_b', 172, 98], ['boulder', 362, 96], ['bush_dry_a', 300, 94], ['statue_head', 216, 104], ['rock_b', 120, 96],
    ['palm_a', 64, 140], ['palm_b', 146, 138], ['palm_c', 34, 160], ['reeds_a', 140, 164], ['reeds_b', 86, 162], ['reeds_b', 96, 142],
    ['pillar_a', 256, 126], ['pillar_b', 288, 128], ['arch', 338, 132], ['barrel_a', 192, 150], ['saguaro_c', 206, 152],
    ['pillar_c', 356, 172], ['barrel_b', 228, 168], ['bush_dry_b', 20, 176], ['rock_a', 300, 170],
    ['ribcage', 236, 210], ['skull', 290, 206], ['tumbleweed', 176, 202], ['rock_a', 24, 212], ['bush_dry_a', 110, 212], ['bones_s', 64, 206], ['barrel_b', 360, 212],
  ].sort((a, b) => a[2] - b[2]);
  const SW = { tumbleweed: 22 };
  for (const [n, x, y] of props) {
    const w = SW[n] || img(n).w;
    if (/^(palm|arch|statue|boulder)/.test(n)) flat('shadow_l', x + 3, y); else if (w >= 18) flat('shadow', x + 2, y); else flat('shadow_s', x + 1, y);
  }
  if (look.night) for (const [n, x, y] of props) if (RUINS.test(n)) flat('glow_pool_gold', x, y + 1, { glow: true });
  if (look.night) flat('pond_glow', POND[0], POND[1], { glow: true });
  if (look.night) flat('pond', POND[0], POND[1], { sw: 64, glow: true });
  for (const [n, x, y] of props) foot(n, x, y, SW[n] ? { sw: SW[n] } : undefined);

  if (look.night) {
    for (const [n, x, y] of props) if (RUINS.test(n)) foot(n + '_glow', x, y, { glow: true });
  } else {
    // heat shimmer over the far sand (in the game: a late batch without depth write)
    blit('shimmer_a', 10, 80, { sw: 96 }); blit('shimmer_a', 150, 84, { sw: 96, sx: 96 }); blit('shimmer_b', 280, 82, { sw: 64, sx: 128 });
    blit('shimmer_b', 200, 118, { sw: 64, sx: 64 });
  }

  // 3x for viewing
  const S = 3, big = new Img(W * S, H * S);
  for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) big.data[y * W * S + x] = dst.data[Math.floor(y / S) * W + Math.floor(x / S)];
  writePng(resolve(out, `_preview/diorama_${mode}.png`), big);
}
diorama('day');
diorama('night');
console.log('desert: previews -> art/out-desert/_preview/ (desert_contact, glow_contact, dunes_contact, diorama_day, diorama_night)');
