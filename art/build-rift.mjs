// Builds the Red Rift environment art: art/rift.px.js ->
//   public/sprites/rift.png + rift.json     atlas of props (frames: name -> [x, y, w, h])
//   public/sprites/rift-ground.png          64x64 repeating cracked red rock
//   public/sprites/rift-path.png            64x64 repeating basalt paving (worn column tops)
//   public/sprites/rift-ridges.png          256x80 far ridges band with spires and a ruined colonnade (repeats sideways)
//   public/sprites/rift-magma.png, rift-magma2.png   256x80 the slow magma rivers on that band, transparent elsewhere
//                                           (two frames; lay over the ridges untinted, swap every second or so)
//   public/sprites/rift-ash.png             256x64 ash clouds, transparent elsewhere (repeats sideways; scroll slowly)
//   public/sprites/rift-mountain.png        288x136 the far mountain (the sleeping boss); also in the atlas as "mountain"
//   public/sprites/rift-sky-day.png, rift-sky-night.png   16x160 banded skies (dusty orange haze / deep red)
//   public/sprites/rift-silhouette-s|m|l.png   the red silhouette for the other zones' horizons (also in the atlas)
// and the previews in art/out-rift-zone/_preview/ (contact sheets from pxl, plus diorama_day.png and
// diorama_night.png: a composed mock-up with the far layers, the mountain, the glow pass and the embers).
// (Its own out folder: art/out-rift/ belongs to the rift enemies and the boss, whose sprite names could collide.)
// Run: node art/build-rift.mjs   (or: npm run rift)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxlDir = resolve(root, '.claude/skills/pxl-pixel-art');
const pxl = resolve(pxlDir, 'bin/pxl.js');
const out = resolve(here, 'out-rift-zone');
const pub = resolve(root, 'public/sprites');

execFileSync(process.execPath, [pxl, 'build', resolve(here, 'rift.px.js'), '--out', out, '--scale', '3'], { stdio: ['ignore', 'ignore', 'inherit'] });
mkdirSync(pub, { recursive: true });

copyFileSync(resolve(out, 'rift.png'), resolve(pub, 'rift.png'));
const EXTRAS = [['ground', 'ground'], ['path_tile', 'path'], ['ridges', 'ridges'], ['magma', 'magma'], ['magma2', 'magma2'], ['ash', 'ash'], ['mountain', 'mountain'],
  ['sky_day', 'sky-day'], ['sky_night', 'sky-night'], ['silhouette_s', 'silhouette-s'], ['silhouette_m', 'silhouette-m'], ['silhouette_l', 'silhouette-l']];
for (const [n, to] of EXTRAS) copyFileSync(resolve(out, `sprites/${n}.png`), resolve(pub, `rift-${to}.png`));

const sheet = JSON.parse(readFileSync(resolve(out, 'rift.json'), 'utf8'));
const frames = {};
for (const [name, f] of Object.entries(sheet.frames)) frames[name] = [f.frame.x, f.frame.y, f.frame.w, f.frame.h];
const json = { image: 'rift.png', size: [sheet.meta.size.w, sheet.meta.size.h], frames };
writeFileSync(resolve(pub, 'rift.json'), JSON.stringify(json));
console.log(`rift: ${Object.keys(frames).length} sprites, ${json.size.join('x')} -> public/sprites/rift.png + rift.json (+ ${EXTRAS.map((e) => e[1]).join(', ')})`);

// ---- diorama mock-up (preview only) -----------------------------------------------------------------
// A flat stand-in for the game view: the sky, the ash clouds, the mountain, the ridges band and its magma, tiled
// ground, decals, props sorted by depth, steam, embers, and at night the glow pass (key colours -> glow colours).
process.removeAllListeners('warning');
const { loadProject, writePng, Img } = await import(pathToFileURL(resolve(pxlDir, 'src/index.ts')).href);
const proj = loadProject(resolve(here, 'rift.px.js'));
const cache = {};
const img = (n) => (cache[n] ||= proj.image(n));
const rgba = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const KEY_LAVA = 0xfff0b0, KEY_RUNE = 0xff9c8a;
const GLOW = { [KEY_LAVA]: 0xff8a2a, [KEY_RUNE]: 0xff3a2a };
// the Rift's own looks (suggested for src/zones/rift.js: the sky bands are rift-sky-day / -night; at night the
// scenery is tinted a dark wine red instead of the shared blue night, so the lava is the only light)
const LOOK = {
  day: { sky: 'sky_day', scene: 0xffffff, hill: 0xffffff, ash: 0xffffff, night: 0 },
  night: { sky: 'sky_night', scene: 0x7a4a5c, hill: 0x5e3040, ash: 0x4a2630, night: 1 },
};
// frames of the animated strips, and which props glow with which mask
const STRIP = { steam: 4, lava_pool_a: 4, lava_pool_b: 4, lava_stream: 4, crack_a: 3, crack_b: 3, crack_c: 3, fissure: 3 };
const MASK = { pillar_a: 1, pillar_b: 1, pillar_c: 1, boulder: 1, vent: 1, dead_tree_a: 1, stump: 1, ruin_arch: 2, ruin_wall: 2, ruin_head: 2, ruin_column: 2 };

function diorama(mode) {
  const W = 384, H = 270, HORIZON = 138, DY = 54, look = LOOK[mode];
  const dst = new Img(W, H);
  const put = (x, y, r, g, b) => { if (x >= 0 && y >= 0 && x < W && y < H) dst.data[y * W + x] = ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0; };
  /** blit: tint multiplies; `glow` draws only the key colours, recoloured; `raw` skips the tint; `f` picks a frame */
  const LAVA = /^(lava_pool_[ab]|lava_stream|crack_|fissure)/; // the untinted batch
  const blit = (name, x, y, { tint = look.scene, glow = false, f = 0, tile = null, raw = false, ox = 0 } = {}) => {
    const s = img(name), [tr, tg, tb] = rgba(tint);
    const w = s.w / (STRIP[name] || 1), sx = (f % (STRIP[name] || 1)) * w, [cw, ch] = tile || [w, s.h];
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const v = s.data[(j % s.h) * s.w + sx + ((i + ox) % w)];
      if ((v & 255) < 128) continue;
      const hex = v >>> 8;
      if (!glow && LAVA.test(name)) raw = true;
      if (glow) { if (GLOW[hex]) put(x + i, y + j, ...rgba(GLOW[hex])); continue; }
      if (raw) { put(x + i, y + j, (hex >> 16) & 255, (hex >> 8) & 255, hex & 255); continue; }
      put(x + i, y + j, ((hex >> 16) & 255) * tr / 255, ((hex >> 8) & 255) * tg / 255, (hex & 255) * tb / 255);
    }
  };
  const fw = (name) => img(name).w / (STRIP[name] || 1);
  const foot = (name, x, y, o) => blit(name, Math.round(x - fw(name) / 2), y - img(name).h, o);
  const flat = (name, x, y, o) => blit(name, Math.round(x - fw(name) / 2), Math.round(y - img(name).h / 2), o);

  // the sky (the lower 86 rows of the 160-row sky texture), ash clouds, the mountain, the ridges and their magma
  blit(look.sky, 0, HORIZON + 2 - 160 + 14, { raw: true, tile: [W, 160] });
  blit('ash', 0, 0, { tint: look.ash, tile: [W, 64], ox: mode === 'day' ? 0 : 70 });
  blit('mountain', 70, HORIZON - 132, { tint: look.hill });
  if (look.night) { blit('mountain', 70, HORIZON - 132, { glow: true }); blit('mountain_eyes', 70, HORIZON - 132, { glow: true }); }
  blit('ridges', 0, HORIZON - 78, { tint: look.hill, tile: [W, 80] });
  blit(mode === 'day' ? 'magma' : 'magma2', 0, HORIZON - 78, { raw: true, tile: [W, 80] });
  blit('ground', 0, HORIZON + 2, { tile: [W, H - HORIZON - 2] });

  // decals: the path, cracks, a fissure, pools, a lava stream with its bridge, scorch marks
  for (let i = 0; i < 6; i++) blit('path', i * 64, 178 + DY);
  for (let i = 0; i < 6; i++) blit('lava_stream', i * 64, 116 + DY, { f: 1 });
  flat('basalt_bridge', 214, 130 + DY);
  const decals = [['crack_a', 70, 160, 0], ['crack_b', 300, 160, 1], ['crack_c', 150, 150, 2], ['crack_a', 250, 208, 2], ['crack_c', 40, 204, 1], ['crack_b', 120, 100, 0],
    ['fissure', 196, 164, 1], ['lava_pool_a', 336, 196, 0], ['lava_pool_b', 96, 146, 2], ['scorch', 28, 170, 0], ['rubble', 176, 206, 0], ['rubble', 318, 150, 0]];
  for (const d of decals) d[2] += DY;
  for (const [n, x, y, f] of decals) {
    if (look.night && n.startsWith('lava_pool')) flat('lava_pool_glow', x, y, { glow: true });
    flat(n, x, y, { f });
  }

  // props: [name, x, feet y]
  const props = [
    ['cliff_b', 30, 110], ['pillar_a', 86, 108], ['dead_tree_a', 128, 106], ['ruin_wall', 176, 108], ['pillar_b', 262, 106], ['cliff_a', 340, 112], ['boulder', 298, 110],
    ['ruin_arch', 44, 150], ['vent', 132, 146], ['pillar_c', 258, 150], ['ruin_head', 352, 158], ['dead_tree_b', 310, 146], ['rock_a', 172, 148], ['obsidian_b', 232, 152],
    ['ash_a', 96, 170], ['stump', 148, 172], ['obsidian_a', 14, 196], ['rock_b', 280, 174], ['ash_b', 364, 176],
    ['ruin_column', 70, 212], ['vent', 300, 214], ['rock_a', 200, 214], ['pillar_c', 366, 214], ['dead_tree_b', 132, 214],
  ].map(([n, x, y]) => [n, x, y + DY]).sort((a, b) => a[2] - b[2]);
  for (const [n, x, y] of props) {
    if (/^ash/.test(n)) continue;
    const w = fw(n);
    if (w >= 40) flat('shadow_l', x + 3, y); else if (w >= 18) flat('shadow', x + 2, y); else flat('shadow_s', x + 1, y);
  }
  if (look.night) for (const [n, x, y] of props) if (MASK[n]) flat(MASK[n] === 1 ? 'glow_pool_lava' : 'glow_pool_red', x, y + 1, { glow: true });
  for (const [n, x, y] of props) {
    foot(n, x, y);
    if (n === 'vent') foot('steam', x, y - 12, { f: x > 200 ? 2 : 0, tint: look.night ? 0xb0909a : 0xffffff });
  }
  if (look.night) {
    for (const [n, x, y] of props) {
      try { foot(n + '_glow', x, y, { glow: true }); } catch { foot(n, x, y, { glow: true }); } // (some props have no halo mask: just their key pixels)
    }
  }

  // embers rising and ash falling (in the game: two particle clouds; the embers untinted)
  let seed = mode === 'day' ? 11 : 29;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < (look.night ? 70 : 40); i++) {
    const r = rnd(), n = r < 0.55 ? 'ember_s' : r < 0.9 ? 'ember_m' : 'ember_l';
    blit(n, Math.floor(rnd() * W), Math.floor(30 + rnd() * (H - 30)), { raw: true });
  }
  for (let i = 0; i < 60; i++) blit(rnd() < 0.7 ? 'ash_s' : 'ash_m', Math.floor(rnd() * W), Math.floor(rnd() * H), { tint: look.night ? 0x9a7a84 : 0xffffff });

  // 3x for viewing
  const S = 3, big = new Img(W * S, H * S);
  for (let y = 0; y < H * S; y++) for (let x = 0; x < W * S; x++) big.data[y * W * S + x] = dst.data[Math.floor(y / S) * W + Math.floor(x / S)];
  writePng(resolve(out, `_preview/diorama_${mode}.png`), big);
}
diorama('day');
diorama('night');
console.log('rift: previews -> art/out-rift-zone/_preview/ (rift_contact, land_contact, glow_contact, far_contact, far_contact_night, diorama_day, diorama_night)');
