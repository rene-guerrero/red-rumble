// Builds the house (title screen) art: art/house.px.js ->
//   public/sprites/house.png + house.json   atlas of props (frames: name -> [x, y, w, h])
//   public/sprites/house-wall.png           32x32 repeating plank wall
//   public/sprites/house-floor.png          32x32 repeating floor boards
// Run: node art/build-house.mjs   (or: npm run house)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const out = resolve(here, 'out-house');
const pub = resolve(root, 'public/sprites');

execFileSync(process.execPath, [pxl, 'build', resolve(here, 'house.px.js'), '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] });
mkdirSync(pub, { recursive: true });

copyFileSync(resolve(out, 'house.png'), resolve(pub, 'house.png'));
for (const n of ['wall', 'floor']) copyFileSync(resolve(out, `sprites/${n}.png`), resolve(pub, `house-${n}.png`));

const sheet = JSON.parse(readFileSync(resolve(out, 'house.json'), 'utf8'));
const frames = {};
for (const [name, f] of Object.entries(sheet.frames)) frames[name] = [f.frame.x, f.frame.y, f.frame.w, f.frame.h];
const json = { image: 'house.png', size: [sheet.meta.size.w, sheet.meta.size.h], frames };
writeFileSync(resolve(pub, 'house.json'), JSON.stringify(json));
console.log(`house: ${Object.keys(frames).length} sprites, ${json.size.join('x')} -> public/sprites/house.png + house.json (+ wall, floor)`);
