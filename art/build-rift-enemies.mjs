// Builds the Red Rift enemy sheet (art only; the runtime, src/zones/sprite-enemy.js, reads the json):
//   art/rift-enemies.px.js -> public/sprites/rift-enemies.png + .json
//        Lava Slime (sprite cindermite), Magma Hound, Fissure Worm, Ruby Sentinel, Rumble Totem + props (ember, rock, ruby shard, prism beam)
//        { image, size, px, sprites: { <name>: { cell, anchor, pivot, anims, frames, points? } } }   (the plains-enemies layout)
// Previews (strips, the line-up) land in art/out-rift/_preview/ (re_*).
// Usage: node art/build-rift-enemies.mjs   (or: npm run rift-enemies)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const outDir = resolve(here, 'out-rift');
const dst = resolve(root, 'public/sprites');
mkdirSync(dst, { recursive: true });

const NAME = 'rift-enemies';
const TAG = '@@ENEMYMETA';
const out = execFileSync(process.execPath, [pxl, 'build', resolve(here, `${NAME}.px.js`), '--out', outDir, '--scale', '4'], { encoding: 'utf8', maxBuffer: 1 << 26 });
for (const w of out.split('\n').filter((l) => l.startsWith('!!') || l.startsWith('error'))) console.warn(w);
const line = out.split('\n').find((l) => l.startsWith(TAG));
if (!line) throw new Error(`${NAME}.px.js did not print its metadata\n${out}`);
const meta = JSON.parse(line.slice(TAG.length));
const sheet = JSON.parse(readFileSync(resolve(outDir, `${NAME}.json`), 'utf8'));
copyFileSync(resolve(outDir, `${NAME}.png`), resolve(dst, `${NAME}.png`));
const size = [sheet.meta.size.w, sheet.meta.size.h];

// hand every sheet frame "<sprite>_<frame>" to its sprite (longest sprite name first)
const pool = Object.entries(sheet.frames).map(([name, f]) => [name, f.frame]);
const sprites = {};
for (const name of Object.keys(meta.sprites).sort((a, b) => b.length - a.length)) {
  const { cell, anchor, pivot, anims = {}, ...extra } = meta.sprites[name];
  const frames = {};
  for (let i = pool.length - 1; i >= 0; i--) {
    const [fn, r] = pool[i];
    if (fn !== name && !fn.startsWith(name + '_')) continue;
    if (r.w !== cell[0] || r.h !== cell[1]) throw new Error(`${fn}: ${r.w}x${r.h}, expected the ${name} cell ${cell}`);
    frames[fn === name ? '0' : fn.slice(name.length + 1)] = [r.x, r.y];
    pool.splice(i, 1);
  }
  if (!Object.keys(frames).length) throw new Error(`no frames for sprite ${name}`);
  for (const [an, a] of Object.entries(anims)) {
    for (const f of a.frames) if (!frames[f]) throw new Error(`${name}.${an}: unknown frame ${f}`);
  }
  // anims: { frames, ms, loop?, impact? (indices where the hit lands), events? ({ index: name }; every impact is also an 'impact' event) }
  // extra: points ({ frame: { name: [x, y] } }, e.g. where a projectile leaves) when the sprite has them
  sprites[name] = { cell, anchor, pivot, anims, frames, ...extra };
}
if (pool.length) console.warn('frames without a sprite:', pool.map((p) => p[0]).join(', '));
writeFileSync(resolve(dst, `${NAME}.json`), JSON.stringify({ image: `${NAME}.png`, size, px: meta.px, sprites }));
const count = Object.values(sprites).reduce((n, s) => n + Object.keys(s.frames).length, 0);
console.log(`${NAME}: ${Object.keys(sprites).length} sprites, ${count} frames, ${size.join('x')} -> public/sprites/${NAME}.png + ${NAME}.json`);
