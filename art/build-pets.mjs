// Builds the pets sprite sheet: runs pxl on art/pets.px.js, then writes
//   public/sprites/pets.png   the atlas
//   public/sprites/pets.json  { image, size, px, sprites: { <name>: { cell, anchor, pivot, anims, frames } } }
// (the plains-enemies layout, loaded by src/zones/sprite-enemy.js: spriteProp('pets', 'cat') ...)
// and two review sheets next to Miro (his E idle frame from art/out/sprites, same pixel scale):
//   art/out-pets/_preview/pets-sheet.png  every frame of every pet at 4x, labelled
//   art/out-pets/_preview/pets-1x.png     each pet's idle at 1x beside Miro at 1x (+ pets-1x-x3.png, the same at 3x)
// Usage: node art/build-pets.mjs   (or: npm run pets)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync, deflateSync } from 'node:zlib';

const NAME = 'pets';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pxl = resolve(root, '.claude/skills/pxl-pixel-art/bin/pxl.js');
const outDir = resolve(here, `out-${NAME}`);
const out = execFileSync(process.execPath, [pxl, 'build', resolve(here, `${NAME}.px.js`), '--out', outDir], { encoding: 'utf8' });
for (const w of out.split('\n').filter((l) => l.startsWith('!!'))) console.warn(w);
const line = out.split('\n').find((l) => l.startsWith('@@PETMETA'));
if (!line) throw new Error(`${NAME}.px.js did not print its metadata\n` + out);
const meta = JSON.parse(line.slice('@@PETMETA'.length));
const sheet = JSON.parse(readFileSync(resolve(outDir, `${NAME}.json`), 'utf8'));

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

// ---------------------------------------------------------------------------------------------
// review sheets
// ---------------------------------------------------------------------------------------------
// minimal PNG io: 8-bit RGBA / RGB / palette in, RGBA out
function readPng(file) {
  const buf = readFileSync(file);
  let pos = 8, w = 0, h = 0, type = 0, plte = null, trns = null;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), kind = buf.toString('latin1', pos + 4, pos + 8), data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9];
      if (data[8] !== 8 || data[12]) throw new Error(`${file}: only 8-bit non-interlaced PNGs`);
    } else if (kind === 'PLTE') plte = data;
    else if (kind === 'tRNS') trns = data;
    else if (kind === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = { 6: 4, 2: 3, 3: 1 }[type];
  if (!bpp) throw new Error(`${file}: unsupported colour type ${type}`);
  const raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? px[row + i - bpp] : 0, b = y ? px[row - stride + i] : 0, c = i >= bpp && y ? px[row - stride + i - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      px[row + i] = (raw[src + i] + pred) & 255;
    }
  }
  const img = { w, h, d: Buffer.alloc(w * h * 4) };
  for (let i = 0; i < w * h; i++) {
    if (type === 6) px.copy(img.d, i * 4, i * 4, i * 4 + 4);
    else if (type === 2) { px.copy(img.d, i * 4, i * 3, i * 3 + 3); img.d[i * 4 + 3] = 255; }
    else { const k = px[i]; plte.copy(img.d, i * 4, k * 3, k * 3 + 3); img.d[i * 4 + 3] = trns && k < trns.length ? trns[k] : 255; }
  }
  return img;
}
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function writePng(file, img) {
  const chunk = (kind, data) => {
    const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(kind, 4, 'latin1');
    const tail = Buffer.alloc(4); tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, tail]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(img.w, 0); ihdr.writeUInt32BE(img.h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((img.w * 4 + 1) * img.h);
  for (let y = 0; y < img.h; y++) img.d.copy(raw, y * (img.w * 4 + 1) + 1, y * img.w * 4, (y + 1) * img.w * 4);
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
const canvas = (w, h, hex) => {
  const img = { w, h, d: Buffer.alloc(w * h * 4) };
  fill(img, 0, 0, w, h, hex);
  return img;
};
function fill(img, x0, y0, w, h, hex) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let y = Math.max(0, y0); y < Math.min(img.h, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(img.w, x0 + w); x++) {
    const o = (y * img.w + x) * 4; img.d[o] = v[0]; img.d[o + 1] = v[1]; img.d[o + 2] = v[2]; img.d[o + 3] = 255;
  }
}
// copy the opaque pixels of src (hard alpha, like the game's alphaTest)
function blit(img, src, x0, y0) {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const s = (y * src.w + x) * 4, X = x0 + x, Y = y0 + y;
    if (src.d[s + 3] < 128 || X < 0 || Y < 0 || X >= img.w || Y >= img.h) continue;
    src.d.copy(img.d, (Y * img.w + X) * 4, s, s + 3); img.d[(Y * img.w + X) * 4 + 3] = 255;
  }
}
function scale(img, n) {
  const o = { w: img.w * n, h: img.h * n, d: Buffer.alloc(img.w * n * img.h * n * 4) };
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) img.d.copy(o.d, (y * o.w + x) * 4, (((y / n) | 0) * img.w + ((x / n) | 0)) * 4, (((y / n) | 0) * img.w + ((x / n) | 0)) * 4 + 4);
  return o;
}

const heroFile = resolve(here, 'out/sprites/E_idle_0.png');
if (!existsSync(heroFile)) throw new Error('art/out/sprites/E_idle_0.png is missing: run npm run sprites first');
const hero = readPng(heroFile);
const heroAnchor = JSON.parse(readFileSync(resolve(dst, 'hero.json'), 'utf8')).anchor; // [x, y] feet in the cell
const spr = (n) => readPng(resolve(outDir, `sprites/${n}.png`));
const txt = (t) => spr(`zz_txt_${t.toLowerCase()}`);
const SKY = '#eef5e6', GROUND = '#d4e6c2', GROUND_EDGE = '#bcd6a6';
const NAMES = { cat: 'MANGO', dog: 'BRUNO', hawk: 'TALON', tortoise: 'TANK', capybara: 'COCO' };
const HOVER = 22; // the hawk's centre hovers this many px above the ground line
const pets = Object.keys(meta.order);
// where a pet's cell goes so its anchor sits on the ground line gy (the hawk hovers)
const placeY = (name, gy) => gy - sprites[name].anchor[1] - (name === 'hawk' ? HOVER : 0);
const heroY = (gy) => gy - heroAnchor[1];
const previewDir = resolve(outDir, '_preview');
mkdirSync(previewDir, { recursive: true });

// 1) every frame at 4x: one row per pet, Miro first, frame names under the frames, the pet's name in front
{
  const GAP = 6, LABEL_W = 26, TOP = 4, ROW_H = 58, GROUND_AT = 44;
  const rowW = (p) => LABEL_W + hero.w + GAP + meta.order[p].length * (sprites[p].cell[0] + GAP);
  const W = Math.max(...pets.map(rowW)) + 2, H = TOP + pets.length * ROW_H;
  const img = canvas(W, H, SKY);
  pets.forEach((p, r) => {
    const y0 = TOP + r * ROW_H, gy = y0 + GROUND_AT;
    fill(img, 0, gy, W, ROW_H - GROUND_AT, GROUND); fill(img, 0, gy, W, 1, GROUND_EDGE);
    const name = txt(NAMES[p]);
    blit(img, name, 2, gy - 22);
    let x = LABEL_W;
    blit(img, hero, x, heroY(gy));
    blit(img, txt('MIRO'), x + ((hero.w - 16) >> 1), gy + 4);
    x += hero.w + GAP;
    for (const f of meta.order[p]) {
      const cw = sprites[p].cell[0];
      blit(img, spr(`${p}_${f}`), x, placeY(p, gy));
      const t = txt(f);
      blit(img, t, x + ((cw - t.w) >> 1), gy + 4);
      x += cw + GAP;
    }
  });
  writePng(resolve(previewDir, 'pets-sheet.png'), scale(img, 4));
}

// 2) each pet's idle at 1x beside Miro at 1x, on one ground line (and the same at 3x)
{
  const first = (p) => meta.order[p][0];
  const GAP = 2, gy = 46;
  const W = 4 + hero.w + pets.reduce((n, p) => n + sprites[p].cell[0] + GAP, 0) + 4;
  const img = canvas(W, gy + 8, SKY);
  fill(img, 0, gy, W, 8, GROUND); fill(img, 0, gy, W, 1, GROUND_EDGE);
  let x = 4;
  blit(img, hero, x, heroY(gy));
  x += hero.w - 10;
  for (const p of pets) { blit(img, spr(`${p}_${first(p)}`), x, placeY(p, gy)); x += sprites[p].cell[0] + GAP; }
  writePng(resolve(previewDir, 'pets-1x.png'), img);
  writePng(resolve(previewDir, 'pets-1x-x3.png'), scale(img, 3));
}
console.log(`previews: art/out-${NAME}/_preview/pets-sheet.png, pets-1x.png, pets-1x-x3.png`);
