// Builds THE RED RUMBLE, the final boss, in layers (art only; the runtime, src/zones/sprite-enemy.js, reads the json):
//   art/boss-rumble.px.js -> public/sprites/rumble.png + rumble.json   (the layered layout of gustmill / sphinx / wyrm)
//                         -> public/sprites/rumble-mountain.png        the dormant titan assembled: the zone's far mountain
// The frames are packed here (shelves, tallest first) instead of with pxl's sheet(): the cells differ a lot in size.
// Previews (contact sheets and the assembled mock-ups rumble_assembled / _wake / _moves / _death) land in
// art/out-rumble/_preview/.
// Run: node art/build-rumble.mjs   (or: npm run rumble)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxlDir = resolve(root, '.claude/skills/pxl-pixel-art');
const src = resolve(here, 'boss-rumble.px.js');
const out = resolve(here, 'out-rumble');
const pub = resolve(root, 'public/sprites');
const TAG = '@@RUMBLEMETA';
const MAX_W = 1400;

// previews + one png per sprite
const log = execFileSync(process.execPath, [resolve(pxlDir, 'bin/pxl.js'), 'build', src, '--out', out, '--scale', '3'], { encoding: 'utf8', maxBuffer: 1 << 26 });
for (const w of log.split('\n').filter((l) => l.startsWith('!!') || l.startsWith('error'))) console.warn(w);
const line = log.split('\n').find((l) => l.startsWith(TAG));
if (!line) throw new Error(`boss-rumble.px.js did not print its metadata\n${log}`);
const meta = JSON.parse(line.slice(TAG.length));

// the frames themselves, to pack
process.removeAllListeners('warning');
const { loadProject, writePng, Img } = await import(pathToFileURL(resolve(pxlDir, 'src/index.ts')).href);
const say = console.log;
console.log = () => {};
const proj = loadProject(src);
console.log = say;
const items = meta.sheet.map((name) => ({ name, img: proj.image(name) }));
const order = [...items].sort((a, b) => b.img.h - a.img.h || b.img.w - a.img.w);
const frames = {};
let x = 0, y = 0, rowH = 0, W = 0;
for (const it of order) {
  if (x + it.img.w > MAX_W) { x = 0; y += rowH; rowH = 0; }
  frames[it.name] = { x, y, w: it.img.w, h: it.img.h };
  x += it.img.w; rowH = Math.max(rowH, it.img.h); W = Math.max(W, x);
}
const H = y + rowH;
const atlas = new Img(W, H);
for (const it of items) {
  const f = frames[it.name];
  for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) atlas.data[(f.y + j) * W + f.x + i] = it.img.data[j * f.w + i];
}
mkdirSync(pub, { recursive: true });
writePng(resolve(pub, 'rumble.png'), atlas);
copyFileSync(resolve(out, 'sprites/rumble_mountain.png'), resolve(pub, 'rumble-mountain.png'));

// checks: every anim frame and layer frame is in the sheet and has its layer's cell
for (const [an, a] of Object.entries(meta.anims)) for (const n of a.frames) if (!frames[n]) throw new Error(`rumble: anim ${an} frame "${n}" is not in the sheet`);
for (const [ln, L] of Object.entries(meta.layers)) for (const n of Object.keys(L.frames)) {
  if (!frames[n]) throw new Error(`rumble: layer frame "${n}" is not in the sheet`);
  if (frames[n].w !== L.cell[0] || frames[n].h !== L.cell[1]) throw new Error(`rumble: ${n} is not the ${ln} cell`);
}
for (const steps of Object.values(meta.sequences)) for (const s of steps) if (!meta.anims[s.anim]) throw new Error(`rumble: sequence uses unknown anim "${s.anim}"`);
for (const [k, pr] of Object.entries(meta.props)) pr.size = [frames[k].w, frames[k].h];

const json = {
  image: 'rumble.png',
  size: [W, H],
  bodyPx: meta.bodyPx,       // this many pixels ...
  height: meta.height,       // ... are this many world units (the hero's scale; the titan is ~150 px tall, no extra scale)
  facing: meta.facing,       // drawn straight on
  order: meta.order,         // layer draw order, back to front: body, head, fistL, fistR
  layers: meta.layers,       // body  { cell, anchor (ground under the chest), sets, frames: { name: { neck, chest, shoulderL, shoulderR, fistL, fistR, top } } }
                             // head  { cell, pivot (skull base), attach: { to: 'body', point: 'neck' }, sets, frames: { name: { eyeL, eyeR, mouth, crown } } }
                             // fistL / fistR { cell, anchor (ground under the fist), attach: { to: 'body', point: 'fistL' | 'fistR' }, sets,
                             //        frames: { name: { hit, top, ground } } }      sets: { normal: [...], rage: [...] }
  props: meta.props,         // name -> { anchor, size }
  anims: meta.anims,         // name -> { frames, ms, loop?, impact?, events? }; each anim uses frames of one layer; `_p3` = the rage set
  sequences: meta.sequences, // moves across layers: name -> [{ layer, anim, at (ms) }]
  frames,                    // name -> { x, y, w, h }
};
writeFileSync(resolve(pub, 'rumble.json'), JSON.stringify(json));
console.log(`rumble: ${Object.keys(frames).length} frames, ${W}x${H} -> public/sprites/rumble.png + rumble.json (+ rumble-mountain.png)`);
console.log('rumble: previews -> art/out-rumble/_preview/ (rumble_assembled, rumble_wake, rumble_moves, rumble_death, rumble_faces, rumble_contact_*)');
