// Builds the favicon: art/favicon.px.js -> public/favicon-16.png, favicon-32.png,
// apple-touch-icon.png (180x180) and favicon.ico (the 16 and 32 PNGs in one .ico).
// Review sheet with every size: art/out-favicon/sprites/zz_preview.png
// Run: node art/build-favicon.mjs   (or: npm run favicon)
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const out = resolve(here, 'out-favicon');
const pub = resolve(root, 'public');

const log = execFileSync(process.execPath, [pxl, 'build', resolve(here, 'favicon.px.js'), '--out', out], { encoding: 'utf8' });
for (const w of log.split('\n').filter((l) => l.startsWith('!!'))) console.warn(w);
mkdirSync(pub, { recursive: true });

const SIZES = { 'favicon-16': 16, 'favicon-32': 32, 'apple-touch-icon': 180 };
const png = {};
for (const [name, size] of Object.entries(SIZES)) {
  const src = resolve(out, `sprites/${name}.png`);
  png[name] = readFileSync(src);
  // IHDR: width and height at bytes 16 and 20
  const w = png[name].readUInt32BE(16), h = png[name].readUInt32BE(20);
  if (w !== size || h !== size) throw new Error(`${name}.png is ${w}x${h}, expected ${size}x${size}`);
  copyFileSync(src, resolve(pub, `${name}.png`));
}

// .ico with PNG-compressed entries: 6 byte header, one 16 byte directory entry per image, then the PNGs
const icons = [[16, png['favicon-16']], [32, png['favicon-32']]];
const head = Buffer.alloc(6 + 16 * icons.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(icons.length, 4);
let offset = head.length;
icons.forEach(([size, data], i) => {
  const e = 6 + 16 * i;
  head.writeUInt8(size, e); head.writeUInt8(size, e + 1); // width, height
  head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);   // no palette, reserved
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); // planes, bits per pixel
  head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(offset, e + 12);
  offset += data.length;
});
writeFileSync(resolve(pub, 'favicon.ico'), Buffer.concat([head, ...icons.map(([, d]) => d)]));

console.log('favicon: public/favicon-16.png, favicon-32.png, apple-touch-icon.png, favicon.ico; review sheet art/out-favicon/sprites/zz_preview.png');
