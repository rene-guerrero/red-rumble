// Builds the zone "paintings" for the zone-travel transition: art/paintings.px.js ->
//   public/ui/paintings/<zone>.png   192x96 each: plains, forest, desert, snow, volcano, rift
// Previews (upscaled) land in art/out-paintings/_preview/.
// Run: node art/build-paintings.mjs   (or: npm run paintings)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const out = resolve(here, 'out-paintings');
const pub = resolve(root, 'public/ui/paintings');

execFileSync(process.execPath, [pxl, 'build', resolve(here, 'paintings.px.js'), '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] });
mkdirSync(pub, { recursive: true });

const ZONES = ['plains', 'forest', 'desert', 'snow', 'volcano', 'rift'];
for (const z of ZONES) {
  const src = resolve(out, `scenes/${z}.png`);
  // sanity check the PNG header: the transition expects exactly 192x96
  const b = readFileSync(src);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  if (w !== 192 || h !== 96) throw new Error(`${z}.png is ${w}x${h}, expected 192x96`);
  copyFileSync(src, resolve(pub, `${z}.png`));
}
console.log(`paintings: ${ZONES.length} x 192x96 -> public/ui/paintings/{${ZONES.join(',')}}.png`);
