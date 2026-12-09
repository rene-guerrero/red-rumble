// Builds the Plains environment art: art/plains.px.js ->
//   public/sprites/plains.png + plains.json   atlas of props (frames: name -> [x, y, w, h])
//   public/sprites/plains-ground.png          128x128 repeating grass
//   public/sprites/plains-sky.png             16x160 banded sky (repeats sideways)
//   public/sprites/plains-hills.png           128x24 far hills (repeats sideways)
// Run: node art/build-plains.mjs   (or: npm run plains)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const out = resolve(here, 'out-plains');
const pub = resolve(root, 'public/sprites');

execFileSync(process.execPath, [pxl, 'build', resolve(here, 'plains.px.js'), '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] });
mkdirSync(pub, { recursive: true });

copyFileSync(resolve(out, 'plains.png'), resolve(pub, 'plains.png'));
for (const n of ['ground', 'sky', 'hills']) copyFileSync(resolve(out, `sprites/${n}.png`), resolve(pub, `plains-${n}.png`));

const sheet = JSON.parse(readFileSync(resolve(out, 'plains.json'), 'utf8'));
const frames = {};
for (const [name, f] of Object.entries(sheet.frames)) frames[name] = [f.frame.x, f.frame.y, f.frame.w, f.frame.h];
const json = { image: 'plains.png', size: [sheet.meta.size.w, sheet.meta.size.h], frames };
writeFileSync(resolve(pub, 'plains.json'), JSON.stringify(json));
console.log(`plains: ${Object.keys(frames).length} sprites, ${json.size.join('x')} -> public/sprites/plains.png + plains.json (+ ground, sky, hills)`);
