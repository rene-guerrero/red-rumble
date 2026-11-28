// Builds the big-enemy sprite sheets (art only; the runtime reads the json):
//   art/wolf.px.js           -> public/sprites/wolf.png + wolf.json           the Plains wolf (one 80x48 cell per frame)
//   art/boss-gustmill.px.js  -> public/sprites/gustmill.png + gustmill.json   King Gustmill, in layers
// Previews (contact sheets, the composed boss mock-up) land in art/out-enemies/_preview/.
// Usage: node art/build-enemies-big.mjs [wolf|gustmill]   (or: npm run enemies-big)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const outDir = resolve(here, 'out-enemies');
const dst = resolve(root, 'public/sprites');
mkdirSync(dst, { recursive: true });

function build(src, sheetName, tag) {
  const out = execFileSync(process.execPath, [pxl, 'build', resolve(here, src), '--out', outDir, '--scale', '3'], { encoding: 'utf8' });
  for (const w of out.split('\n').filter((l) => l.startsWith('!!'))) console.warn(w);
  const line = out.split('\n').find((l) => l.startsWith(tag));
  if (!line) throw new Error(`${src} did not print its metadata\n${out}`);
  const meta = JSON.parse(line.slice(tag.length));
  const sheet = JSON.parse(readFileSync(resolve(outDir, `${sheetName}.json`), 'utf8'));
  const frames = {};
  for (const [name, f] of Object.entries(sheet.frames)) frames[name] = { x: f.frame.x, y: f.frame.y, w: f.frame.w, h: f.frame.h };
  for (const a of Object.values(meta.anims)) for (const n of a.frames) if (!frames[n]) throw new Error(`${sheetName}: anim frame "${n}" is not in the sheet`);
  copyFileSync(resolve(outDir, `${sheetName}.png`), resolve(dst, `${sheetName}.png`));
  return { meta, frames, size: [sheet.meta.size.w, sheet.meta.size.h] };
}

const only = process.argv[2];

if (!only || only === 'wolf') {
  const { meta, frames, size } = build('wolf.px.js', 'wolf', '@@WOLFMETA');
  const json = {
    image: 'wolf.png',
    size,
    cell: meta.cell,       // every frame is this big
    anchor: meta.anchor,   // feet: [x, y of the ground line] in cell pixels
    bodyPx: meta.bodyPx,   // this many pixels ...
    height: meta.height,   // ... are this many world units (the hero's scale)
    facing: meta.facing,   // drawn facing screen-left
    anims: meta.anims,     // name -> { frames, ms, loop?, impact? (indices into frames where the hit lands) }
    frames,                // name -> { x, y, w, h }
  };
  writeFileSync(resolve(dst, 'wolf.json'), JSON.stringify(json));
  console.log(`wolf: ${Object.keys(frames).length} frames, ${size.join('x')} -> public/sprites/wolf.png + wolf.json`);
}

if (!only || only === 'gustmill') {
  const { meta, frames, size } = build('boss-gustmill.px.js', 'gustmill', '@@GUSTMETA');
  for (const [k, pr] of Object.entries(meta.props)) pr.size = [frames[k].w, frames[k].h];
  const json = {
    image: 'gustmill.png',
    size,
    bodyPx: meta.bodyPx,
    height: meta.height,
    facing: meta.facing,
    order: meta.order,     // layer draw order, back to front
    layers: meta.layers,   // tower { cell, anchor, frames: { name: { hub, shoulderL, shoulderR, mouth, eyes } } }
                           // sails { cell, pivot, stepDeg, frames: { normal: [...], red: [...] } }
                           // armL / armR { cell, pivot, frames: { name: { hand, tip, elbow, wrist } } }
    props: meta.props,     // name -> { anchor, size }
    anims: meta.anims,     // name -> { frames, ms, loop?, impact? }
    frames,                // name -> { x, y, w, h }
  };
  writeFileSync(resolve(dst, 'gustmill.json'), JSON.stringify(json));
  console.log(`gustmill: ${Object.keys(frames).length} frames, ${size.join('x')} -> public/sprites/gustmill.png + gustmill.json`);
}
