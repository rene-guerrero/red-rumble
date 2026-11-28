// Builds the Snowpeak enemy sheets (art only; the runtime, src/zones/sprite-enemy.js, reads the json):
//   art/snow-enemies.px.js -> public/sprites/snow-enemies.png + .json   Snowpuff, Icicle Bat, Yeti Cub, Frost Golem, Whiteout Wolf + props
//        { image, size, px, sprites: { <name>: { cell, anchor, pivot, anims, frames } } }   (the plains-enemies layout)
//   art/boss-wyrm.px.js    -> public/sprites/wyrm.png + wyrm.json             The Frost Wyrm, in layers (the sphinx layout)
// Previews (strips, line-up, contact sheets, the composed boss mock-ups) land in art/out-snow/_preview/
// (se_* for the small enemies, wyrm_* for the boss).
// Usage: node art/build-snow-enemies.mjs [small|wyrm]   (or: npm run snow-enemies)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const outDir = resolve(here, 'out-snow');
const dst = resolve(root, 'public/sprites');
mkdirSync(dst, { recursive: true });

function build(src, sheetName, tag, scale) {
  const out = execFileSync(process.execPath, [pxl, 'build', resolve(here, src), '--out', outDir, '--scale', String(scale)], { encoding: 'utf8', maxBuffer: 1 << 26 });
  for (const w of out.split('\n').filter((l) => l.startsWith('!!') || l.startsWith('error'))) console.warn(w);
  const line = out.split('\n').find((l) => l.startsWith(tag));
  if (!line) throw new Error(`${src} did not print its metadata\n${out}`);
  const meta = JSON.parse(line.slice(tag.length));
  const sheet = JSON.parse(readFileSync(resolve(outDir, `${sheetName}.json`), 'utf8'));
  copyFileSync(resolve(outDir, `${sheetName}.png`), resolve(dst, `${sheetName}.png`));
  return { meta, sheet, size: [sheet.meta.size.w, sheet.meta.size.h] };
}

const only = process.argv[2];

if (!only || only === 'small') {
  const NAME = 'snow-enemies';
  const { meta, sheet, size } = build(`${NAME}.px.js`, NAME, '@@ENEMYMETA', 4);
  // hand every sheet frame "<sprite>_<frame>" to its sprite (longest sprite name first)
  const pool = Object.entries(sheet.frames).map(([name, f]) => [name, f.frame]);
  const sprites = {};
  for (const name of Object.keys(meta.sprites).sort((a, b) => b.length - a.length)) {
    const def = meta.sprites[name];
    const frames = {};
    for (let i = pool.length - 1; i >= 0; i--) {
      const [fn, r] = pool[i];
      if (fn !== name && !fn.startsWith(name + '_')) continue;
      if (r.w !== def.cell[0] || r.h !== def.cell[1]) throw new Error(`${fn}: ${r.w}x${r.h}, expected the ${name} cell ${def.cell}`);
      frames[fn === name ? '0' : fn.slice(name.length + 1)] = [r.x, r.y];
      pool.splice(i, 1);
    }
    if (!Object.keys(frames).length) throw new Error(`no frames for sprite ${name}`);
    for (const [an, a] of Object.entries(def.anims || {})) {
      for (const f of a.frames) if (!frames[f]) throw new Error(`${name}.${an}: unknown frame ${f}`);
    }
    // anims: { frames, ms, loop?, impact? (indices where the hit lands), events? ({ index: name }; every impact is also an 'impact' event) }
    sprites[name] = { cell: def.cell, anchor: def.anchor, pivot: def.pivot, anims: def.anims || {}, frames };
  }
  if (pool.length) console.warn('frames without a sprite:', pool.map((p) => p[0]).join(', '));
  const json = { image: `${NAME}.png`, size, px: meta.px, sprites };
  writeFileSync(resolve(dst, `${NAME}.json`), JSON.stringify(json));
  const count = Object.values(sprites).reduce((n, s) => n + Object.keys(s.frames).length, 0);
  console.log(`${NAME}: ${Object.keys(sprites).length} sprites, ${count} frames, ${size.join('x')} -> public/sprites/${NAME}.png + ${NAME}.json`);
}

if (!only || only === 'wyrm') {
  const { meta, sheet, size } = build('boss-wyrm.px.js', 'wyrm', '@@WYRMMETA', 3);
  const frames = {};
  for (const [name, f] of Object.entries(sheet.frames)) frames[name] = { x: f.frame.x, y: f.frame.y, w: f.frame.w, h: f.frame.h };
  for (const [an, a] of Object.entries(meta.anims)) for (const n of a.frames) if (!frames[n]) throw new Error(`wyrm: anim ${an} frame "${n}" is not in the sheet`);
  for (const [ln, L] of Object.entries(meta.layers)) for (const n of Object.keys(L.frames)) {
    if (!frames[n]) throw new Error(`wyrm: layer frame "${n}" is not in the sheet`);
    if (frames[n].w !== L.cell[0] || frames[n].h !== L.cell[1]) throw new Error(`wyrm: ${n} is not the ${ln} cell`);
  }
  for (const [k, pr] of Object.entries(meta.props)) pr.size = [frames[k].w, frames[k].h];
  const json = {
    image: 'wyrm.png',
    size,
    bodyPx: meta.bodyPx,   // this many pixels ...
    height: meta.height,   // ... are this many world units (the hero's scale; the Wyrm is ~70 px tall, no extra scale needed)
    facing: meta.facing,   // drawn facing screen-left
    order: meta.order,     // layer draw order, back to front: body, tail, head
    layers: meta.layers,   // body { cell, anchor (ground under the crag), frames: { name: { neck, tail, peak } } }
                           // tail { cell, pivot (tail root), attach: { to: 'body', point: 'tail' }, frames: { name: { tip } } }
                           // head { cell, pivot (base of the neck), attach: { to: 'body', point: 'neck' },
                           //        sets: { normal, blizzard: [frame names] }, frames: { name: { mouth, eye } } }
    props: meta.props,     // name -> { anchor, size, tile? }
    anims: meta.anims,     // name -> { frames, ms, loop?, impact?, events? }; each anim uses frames of one layer
    frames,                // name -> { x, y, w, h }
  };
  writeFileSync(resolve(dst, 'wyrm.json'), JSON.stringify(json));
  console.log(`wyrm: ${Object.keys(frames).length} frames, ${size.join('x')} -> public/sprites/wyrm.png + wyrm.json`);
}
