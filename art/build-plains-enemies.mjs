// Builds the Plains enemy sprite sheet: runs pxl on art/plains-enemies.px.js, then writes
//   public/sprites/plains-enemies.png   the atlas
//   public/sprites/plains-enemies.json  { image, size, px, sprites: { <name>: { cell, anchor, pivot, anims, frames } } }
// (the format src/zones/sprite-enemy.js loads; see the top of that file).
// Usage: node art/build-plains-enemies.mjs   (or: npm run enemies)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = 'plains-enemies';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const outDir = resolve(here, `out-${NAME}`);
const out = execFileSync(process.execPath, [pxl, 'build', resolve(here, `${NAME}.px.js`), '--out', outDir], { encoding: 'utf8' });
for (const w of out.split('\n').filter((l) => l.startsWith('!!'))) console.warn(w);
const line = out.split('\n').find((l) => l.startsWith('@@ENEMYMETA'));
if (!line) throw new Error(`${NAME}.px.js did not print its metadata\n` + out);
const meta = JSON.parse(line.slice('@@ENEMYMETA'.length));
const sheet = JSON.parse(readFileSync(resolve(outDir, `${NAME}.json`), 'utf8'));

// hand every sheet frame "<sprite>_<frame>" to its sprite (longest sprite name first: bee_sting before bee)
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
  sprites[name] = { cell: def.cell, anchor: def.anchor, pivot: def.pivot, anims: def.anims || {}, frames };
}
if (pool.length) console.warn('frames without a sprite:', pool.map((p) => p[0]).join(', '));

const json = { image: `${NAME}.png`, size: [sheet.meta.size.w, sheet.meta.size.h], px: meta.px, sprites };
const dst = resolve(root, 'public/sprites');
mkdirSync(dst, { recursive: true });
copyFileSync(resolve(outDir, `${NAME}.png`), resolve(dst, `${NAME}.png`));
writeFileSync(resolve(dst, `${NAME}.json`), JSON.stringify(json));
const count = Object.values(sprites).reduce((n, s) => n + Object.keys(s.frames).length, 0);
console.log(`${NAME}: ${Object.keys(sprites).length} sprites, ${count} frames, ${json.size.join('x')} -> public/sprites/${NAME}.png + ${NAME}.json`);
