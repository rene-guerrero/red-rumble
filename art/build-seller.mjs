// Builds the nomad seller sprite sheet: runs pxl on art/seller.px.js, then writes
//   public/sprites/seller.png   the atlas
//   public/sprites/seller.json  frame rects, anchor, animations
// Usage: node art/build-seller.mjs   (or: npm run seller)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const outDir = resolve(here, 'out-seller');
const out = execFileSync(process.execPath, [pxl, 'build', resolve(here, 'seller.px.js'), '--out', outDir], { encoding: 'utf8' });
for (const w of out.split('\n').filter((l) => l.startsWith('!!'))) console.warn(w);
const line = out.split('\n').find((l) => l.startsWith('@@SELLERMETA'));
if (!line) throw new Error('seller.px.js did not print its metadata\n' + out);
const meta = JSON.parse(line.slice('@@SELLERMETA'.length));
const sheet = JSON.parse(readFileSync(resolve(outDir, 'seller.json'), 'utf8'));

const frames = {};
for (const [name, f] of Object.entries(sheet.frames)) {
  const r = f.frame;
  frames[name] = { x: r.x, y: r.y, w: r.w, h: r.h };
}
const json = {
  image: 'seller.png',
  size: [sheet.meta.size.w, sheet.meta.size.h],
  cell: meta.cell,      // every frame is this big
  anchor: meta.anchor,  // feet: x centre, y of the ground line, in cell pixels
  bodyPx: meta.bodyPx,  // this many pixels ...
  height: meta.height,  // ... are this many world units (the hero's scale)
  dirs: meta.dirs,      // drawn directions; W is E mirrored
  anims: meta.anims,    // frames are named <dir>_<frame>; idle frames also have a blink twin <dir>_<frame>b
  frames,
};
const dst = resolve(root, 'public/sprites');
mkdirSync(dst, { recursive: true });
copyFileSync(resolve(outDir, 'seller.png'), resolve(dst, 'seller.png'));
writeFileSync(resolve(dst, 'seller.json'), JSON.stringify(json));
console.log(`seller: ${Object.keys(frames).length} frames, ${json.size.join('x')} -> public/sprites/seller.png + seller.json`);
