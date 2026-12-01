// Builds the hero sprite sheet: runs pxl on art/hero.px.js, then writes
//   public/sprites/hero.png   the atlas
//   public/sprites/hero.json  frame rects, anchors, face-patch positions, animations
//   public/sprites/hero-gear.png + hero-gear.json  the gear he wears (run items): per piece and per
//     body frame one overlay cell with only that piece's pixels, drawn over the body frame
//   art/out-hero/_preview/gear-sheet.png  review sheet of the gear at 4x
// Usage: node art/build-hero.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const out = execFileSync(process.execPath, [pxl, 'build', resolve(here, 'hero.px.js'), '--no-preview'], { encoding: 'utf8' });
// hero.px.js reports problems (a sword below the sole line, a ragged grid) on lines starting with !!
for (const w of out.split('\n').filter((l) => l.startsWith('!!'))) console.warn(w);
const line = out.split('\n').find((l) => l.startsWith('@@HEROMETA'));
if (!line) throw new Error('hero.px.js did not print its metadata\n' + out);
const meta = JSON.parse(line.slice('@@HEROMETA'.length));
const sheet = JSON.parse(readFileSync(resolve(here, 'out/hero.json'), 'utf8'));

const frames = {};
for (const [name, f] of Object.entries(sheet.frames)) {
  const r = f.frame;
  frames[name] = { x: r.x, y: r.y, w: r.w, h: r.h, ...(meta.frames[name] || {}) };
}
const json = {
  image: 'hero.png',
  size: [sheet.meta.size.w, sheet.meta.size.h],
  cell: meta.cell,          // every body frame is this big
  anchor: meta.anchor,      // feet: x centre, y of the ground line, in cell pixels
  faces: meta.faces,        // eye patches: face_<S|E|NE>_<expression>, drawn at frames[name].face (W uses E's, NW uses NE's)
  weapon: meta.weapon,      // weapon_<id>_<angle> sprites and the hand pixel inside them; frames[name].wp = [handX, handY, angle, behind]
  dirs: meta.dirs,          // frame sets; W and NW are drawn facing right and mirrored at runtime
  anims: meta.anims,        // frames are named <dir>_<frame>
  two: meta.two,            // two-handed weapons: two[<weapon>][<frame>] = the frame drawn instead (both hands on it)
  frames,
};
const dst = resolve(root, 'public/sprites');
mkdirSync(dst, { recursive: true });
copyFileSync(resolve(here, 'out/hero.png'), resolve(dst, 'hero.png'));
writeFileSync(resolve(dst, 'hero.json'), JSON.stringify(json));

// gear overlays: frames[<piece>][<body frame>] = [x, y] of a cell-sized overlay in hero-gear.png
const gsheet = JSON.parse(readFileSync(resolve(here, 'out/hero-gear.json'), 'utf8'));
const gear = { image: 'hero-gear.png', size: [gsheet.meta.size.w, gsheet.meta.size.h], cell: meta.cell, ids: meta.gear, frames: {} };
for (const id of meta.gear) gear.frames[id] = {};
for (const [name, f] of Object.entries(gsheet.frames)) {
  const id = meta.gear.find((g) => name.startsWith(`gear_${g}_`));
  gear.frames[id][name.slice(id.length + 6)] = [f.frame.x, f.frame.y];
}
copyFileSync(resolve(here, 'out/hero-gear.png'), resolve(dst, 'hero-gear.png'));
writeFileSync(resolve(dst, 'hero-gear.json'), JSON.stringify(gear));
// the review sheet (plain / each piece / all four, on grass and on a dark background)
execFileSync(process.execPath, [pxl, 'build', resolve(here, 'hero.px.js'), '--only', 'zz_gear_sheet', '--scale', '4', '--out', resolve(here, 'out-hero')], { encoding: 'utf8' });
copyFileSync(resolve(here, 'out-hero/_preview/zz_gear_sheet.png'), resolve(here, 'out-hero/_preview/gear-sheet.png'));
console.log(`gear: ${meta.gear.join(', ')} -> public/sprites/hero-gear.png + hero-gear.json, art/out-hero/_preview/gear-sheet.png`);
console.log(`hero: ${Object.keys(frames).length} frames, ${json.size.join('x')} -> public/sprites/hero.png + hero.json`);
