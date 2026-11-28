// Builds public/ui/rrpixel.ttf: a tiny home-made proportional pixel font (5x7 caps, 2px descenders).
// 1 font pixel = 100 units, 800 units per em -> crisp at font sizes that are multiples of 8px.
// Run: node art/build-font.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../public/ui/rrpixel.ttf');

// rows top -> bottom, '/' separated. Rows 0-6 sit on the baseline, rows 7-8 are descenders.
const G = {
  A: '.###./#...#/#...#/#####/#...#/#...#/#...#',
  B: '####./#...#/#...#/####./#...#/#...#/####.',
  C: '.###./#...#/#..../#..../#..../#...#/.###.',
  D: '####./#...#/#...#/#...#/#...#/#...#/####.',
  E: '#####/#..../#..../####./#..../#..../#####',
  F: '#####/#..../#..../####./#..../#..../#....',
  G: '.###./#...#/#..../#.###/#...#/#...#/.###.',
  H: '#...#/#...#/#...#/#####/#...#/#...#/#...#',
  I: '###/.#./.#./.#./.#./.#./###',
  J: '..###/...#./...#./...#./...#./#..#./.##..',
  K: '#...#/#..#./#.#../##.../#.#../#..#./#...#',
  L: '#..../#..../#..../#..../#..../#..../#####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
  N: '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#',
  O: '.###./#...#/#...#/#...#/#...#/#...#/.###.',
  P: '####./#...#/#...#/####./#..../#..../#....',
  Q: '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
  R: '####./#...#/#...#/####./#.#../#..#./#...#',
  S: '.####/#..../#..../.###./....#/....#/####.',
  T: '#####/..#../..#../..#../..#../..#../..#..',
  U: '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
  V: '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
  W: '#...#/#...#/#...#/#.#.#/#.#.#/#.#.#/.#.#.',
  X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..',
  Z: '#####/....#/...#./..#../.#.../#..../#####',
  a: '/./.###./....#/.####/#...#/.####',
  b: '#..../#..../####./#...#/#...#/#...#/####.',
  c: '/./.###/#.../#.../#.../.###',
  d: '....#/....#/.####/#...#/#...#/#...#/.####',
  e: '/./.###./#...#/#####/#..../.###.',
  f: '..##/.#../###./.#../.#../.#../.#..',
  g: '/./.####/#...#/#...#/#...#/.####/....#/.###.',
  h: '#..../#..../####./#...#/#...#/#...#/#...#',
  i: '#/./#/#/#/#/#',
  j: '..#/.../..#/..#/..#/..#/..#/#.#/.#.',
  k: '#.../#.../#..#/#.#./##../#.#./#..#',
  l: '#./#./#./#./#./#./.#',
  m: '/./##.#./#.#.#/#.#.#/#.#.#/#.#.#',
  n: '/./####./#...#/#...#/#...#/#...#',
  o: '/./.###./#...#/#...#/#...#/.###.',
  p: '/./####./#...#/#...#/#...#/####./#..../#....',
  q: '/./.####/#...#/#...#/#...#/.####/....#/....#',
  r: '/./#.##/##../#.../#.../#...',
  s: '/./.###/#.../.##./...#/###.',
  t: '.#../.#../###./.#../.#../.#../..##',
  u: '/./#...#/#...#/#...#/#...#/.####',
  v: '/./#...#/#...#/#...#/.#.#./..#..',
  w: '/./#...#/#...#/#.#.#/#.#.#/.#.#.',
  x: '/./#...#/.#.#./..#../.#.#./#...#',
  y: '/./#...#/#...#/#...#/#...#/.####/....#/.###.',
  z: '/./#####/...#./..#../.#.../#####',
  0: '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
  1: '..#../.##../..#../..#../..#../..#../.###.',
  2: '.###./#...#/....#/...#./..#../.#.../#####',
  3: '.###./#...#/....#/..##./....#/#...#/.###.',
  4: '...#./..##./.#.#./#..#./#####/...#./...#.',
  5: '#####/#..../####./....#/....#/#...#/.###.',
  6: '.###./#..../#..../####./#...#/#...#/.###.',
  7: '#####/....#/...#./..#../.#.../.#.../.#...',
  8: '.###./#...#/#...#/.###./#...#/#...#/.###.',
  9: '.###./#...#/#...#/.####/....#/....#/.###.',
  '!': '#/#/#/#/#/./#',
  '"': '#.#/#.#',
  '#': '.#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.',
  $: '..#../.####/#.#../.###./..#.#/####./..#..',
  '%': '##..#/##.#./...#./..#../.#.../.#.##/#..##',
  '&': '.##../#..#./#.#../.#.../#.#.#/#..#./.##.#',
  "'": '#/#',
  '(': '.#/#./#./#./#./#./.#',
  ')': '#./.#/.#/.#/.#/.#/#.',
  '*': './#.#/.#./#.#',
  '+': './..#../..#../#####/..#../..#..',
  ',': '/////.#/.#/#.',
  '-': '///####',
  '.': '//////#',
  '/': '....#/...#./...#./..#../.#.../.#.../#....',
  ':': '//#///#',
  ';': '//.#///.#/.#/#.',
  '<': '...#/..#./.#../#.../.#../..#./...#',
  '=': '//####//####',
  '>': '#.../.#../..#./...#/..#./.#../#...',
  '?': '.###./#...#/....#/...#./..#../...../..#..',
  '@': '.###./#...#/#.###/#.#.#/#.###/#..../.###.',
  '[': '##/#./#./#./#./#./##',
  ']': '##/.#/.#/.#/.#/.#/##',
  '\\': '#..../.#.../.#.../..#../...#./...#./....#',
  '^': '.#./#.#',
  _: '///////#####',
  '|': '#/#/#/#/#/#/#',
  '~': '//.##.#/#.##.',
  '·': '///#',
  '•': '///##/##',
  '–': '///#####',
  '—': '///#######',
  '→': './...#../....#./######/....#./...#..',
  '←': './..#.../.#..../######/.#..../..#...',
  '×': '//#.#/.#./#.#',
  '✓': '//....#/...#./#.#../.#...',
  '✔': '//....#/...#./#.#../.#...',
  '▼': '//#####/.###./..#..',
  '▲': '//..#../.###./#####',
  '▶': './#../##./###/##./#..',
  '…': '//////#.#.#',
  '‘': '#/#',
  '’': '#/#',
  '“': '#.#/#.#',
  '”': '#.#/#.#',
  // Spanish: ü sits in the empty rows above the x-height (accented lowercase lives in GT)
  'ü': '.#.#./...../#...#/#...#/#...#/#...#/.####',
  '¡': '/./#/./#/#/#/#/#',
  '¿': '/./..#../...../..#../.#.../#..../#...#/.###.',
};
// capitals with marks above the cap height: [rows above the baseline box, spec]
const GT = {
  // lowercase: a 2-px slanted acute / wavy tilde, one empty row, then the x-height body
  'á': [1, '....#/...#./...../.###./....#/.####/#...#/.####'],
  'é': [1, '....#/...#./...../.###./#...#/#####/#..../.###.'],
  'í': [1, '.#/#./../#./#./#./#./#.'],
  'ó': [1, '....#/...#./...../.###./#...#/#...#/#...#/.###.'],
  'ú': [1, '....#/...#./...../#...#/#...#/#...#/#...#/.####'],
  'ñ': [1, '.##.#/#.##./...../####./#...#/#...#/#...#/#...#'],
  // capitals: same marks; the letter is one row shorter so the mark only rises 2 px above cap height
  'Á': [2, '....#/...#./...../.###./#...#/#####/#...#/#...#/#...#'],
  'É': [2, '....#/...#./...../#####/#..../####./#..../#..../#####'],
  'Í': [2, '..#/.#./.../###/.#./.#./.#./.#./###'],
  'Ó': [2, '....#/...#./...../.###./#...#/#...#/#...#/#...#/.###.'],
  'Ú': [2, '....#/...#./...../#...#/#...#/#...#/#...#/#...#/.###.'],
  'Ü': [2, '.#.#./...../#...#/#...#/#...#/#...#/#...#/#...#/.###.'],
  'Ñ': [2, '.##.#/#.##./...../#...#/##..#/#.#.#/#..##/#...#/#...#'],
};

const PX = 100, EM = 800, ASC = 700, DESC = 200;

function rects(rows) {
  // greedy merge: horizontal runs, then extend down while the same run repeats
  const h = rows.length, w = Math.max(0, ...rows.map((r) => r.length));
  const on = (x, y) => y < h && rows[y][x] === '#';
  const used = rows.map(() => new Array(w).fill(false));
  const out = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!on(x, y) || used[y][x]) continue;
      let x1 = x;
      while (on(x1 + 1, y) && !used[y][x1 + 1]) x1++;
      let y1 = y;
      const rowOk = (yy) => {
        for (let i = x; i <= x1; i++) if (!on(i, yy) || used[yy][i]) return false;
        return true;
      };
      while (y1 + 1 < h && rowOk(y1 + 1)) y1++;
      for (let yy = y; yy <= y1; yy++) for (let i = x; i <= x1; i++) used[yy][i] = true;
      out.push([x, y, x1 + 1, y1 + 1]);
    }
  }
  return { w, rects: out };
}

const glyphs = [{ cp: -1, rows: '#####/#...#/#...#/#...#/#...#/#...#/#####'.split('/') }, { cp: 32, rows: [], adv: 4 }, { cp: 160, rows: [], adv: 4 }];
for (const [ch, spec] of Object.entries(G)) glyphs.push({ cp: ch.codePointAt(0), rows: spec.split('/') });
for (const [ch, [up, spec]] of Object.entries(GT)) glyphs.push({ cp: ch.codePointAt(0), rows: spec.split('/'), up });
glyphs.sort((a, b) => a.cp - b.cp);

// ---- binary helpers
const u16 = (v) => [(v >> 8) & 255, v & 255];
const i16 = (v) => u16(v < 0 ? v + 65536 : v);
const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
const tag = (s) => [...s].map((c) => c.charCodeAt(0));
const pad4 = (a) => { while (a.length % 4) a.push(0); return a; };

// ---- glyf / loca / hmtx
const glyf = [], loca = [0], hmtx = [];
let maxPts = 0, maxCont = 0, gx0 = 0, gy0 = 0, gx1 = 0, gy1 = 0, advMax = 0, advSum = 0;
for (const g of glyphs) {
  const { w, rects: rs } = rects(g.rows);
  const adv = (g.adv ?? w + 1) * PX;
  advMax = Math.max(advMax, adv);
  advSum += adv;
  if (!rs.length) { hmtx.push(...u16(adv), ...i16(0)); loca.push(glyf.length); continue; }
  const pts = [];
  for (const [x0, y0, x1, y1] of rs) {
    const l = x0 * PX, r = x1 * PX, t = (7 + (g.up || 0) - y0) * PX, b = (7 + (g.up || 0) - y1) * PX;
    pts.push([l, b], [l, t], [r, t], [r, b]); // clockwise in y-up space
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const xMin = Math.min(...xs), xMax = Math.max(...xs), yMin = Math.min(...ys), yMax = Math.max(...ys);
  gx0 = Math.min(gx0, xMin); gy0 = Math.min(gy0, yMin); gx1 = Math.max(gx1, xMax); gy1 = Math.max(gy1, yMax);
  maxPts = Math.max(maxPts, pts.length); maxCont = Math.max(maxCont, rs.length);
  const d = [...i16(rs.length), ...i16(xMin), ...i16(yMin), ...i16(xMax), ...i16(yMax)];
  rs.forEach((_, i) => d.push(...u16(i * 4 + 3)));
  d.push(...u16(0));
  pts.forEach(() => d.push(0x01));
  let px = 0, py = 0;
  for (const p of pts) { d.push(...i16(p[0] - px)); px = p[0]; }
  for (const p of pts) { d.push(...i16(p[1] - py)); py = p[1]; }
  pad4(d);
  glyf.push(...d);
  loca.push(glyf.length);
  hmtx.push(...u16(adv), ...i16(xMin));
}
const n = glyphs.length;

// ---- cmap (format 4)
const segs = [];
glyphs.forEach((g, gid) => {
  if (g.cp < 0) return;
  const s = segs[segs.length - 1];
  if (s && s.end + 1 === g.cp && s.gid + (g.cp - s.start) === gid) s.end = g.cp;
  else segs.push({ start: g.cp, end: g.cp, gid });
});
segs.push({ start: 0xffff, end: 0xffff, gid: 0, last: true });
const sc = segs.length, sr = 2 * 2 ** Math.floor(Math.log2(sc));
const sub = [...u16(4), ...u16(16 + sc * 8), ...u16(0), ...u16(sc * 2), ...u16(sr), ...u16(Math.log2(sr / 2)), ...u16(sc * 2 - sr)];
segs.forEach((s) => sub.push(...u16(s.end)));
sub.push(...u16(0));
segs.forEach((s) => sub.push(...u16(s.start)));
segs.forEach((s) => sub.push(...u16(s.last ? 1 : (s.gid - s.start + 65536) & 0xffff)));
segs.forEach(() => sub.push(...u16(0)));
const cmap = [...u16(0), ...u16(2), ...u16(0), ...u16(3), ...u32(20), ...u16(3), ...u16(1), ...u32(20), ...sub];

// ---- name
const names = { 1: 'RRPixel', 2: 'Regular', 3: 'RRPixel 1.0', 4: 'RRPixel', 5: 'Version 1.0', 6: 'RRPixel-Regular' };
const strs = [], recs = [];
for (const [id, s] of Object.entries(names)) {
  const bytes = [...s].flatMap((c) => u16(c.charCodeAt(0)));
  recs.push(...u16(3), ...u16(1), ...u16(0x409), ...u16(+id), ...u16(bytes.length), ...u16(strs.length));
  strs.push(...bytes);
}
const nameT = [...u16(0), ...u16(Object.keys(names).length), ...u16(6 + recs.length), ...recs, ...strs];

// ---- fixed tables
const head = [...u32(0x00010000), ...u32(0x00010000), ...u32(0), ...u32(0x5f0f3cf5), ...u16(0x000b), ...u16(EM),
  0, 0, 0, 0, 0xd0, 0, 0, 0, 0, 0, 0, 0, 0xd0, 0, 0, 0,
  ...i16(gx0), ...i16(gy0), ...i16(gx1), ...i16(gy1), ...u16(0), ...u16(8), ...i16(2), ...i16(1), ...i16(0)];
const hhea = [...u32(0x00010000), ...i16(ASC), ...i16(-DESC), ...i16(0), ...u16(advMax), ...i16(0), ...i16(0), ...i16(gx1),
  ...i16(1), ...i16(0), ...i16(0), ...i16(0), ...i16(0), ...i16(0), ...i16(0), ...i16(0), ...u16(n)];
const maxp = [...u32(0x00010000), ...u16(n), ...u16(maxPts), ...u16(maxCont), ...u16(0), ...u16(0), ...u16(2), ...u16(0),
  ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u16(0)];
const cps = glyphs.filter((g) => g.cp >= 0).map((g) => g.cp);
const os2 = [...u16(4), ...i16(Math.round(advSum / n)), ...u16(400), ...u16(5), ...u16(0),
  ...i16(400), ...i16(400), ...i16(0), ...i16(100), ...i16(400), ...i16(400), ...i16(0), ...i16(300), ...i16(100), ...i16(300),
  ...i16(0), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(1), ...u32(0), ...u32(0), ...u32(0), ...tag('RRPX'), ...u16(0x40),
  ...u16(Math.min(...cps)), ...u16(Math.min(0xffff, Math.max(...cps))), ...i16(ASC), ...i16(-DESC), ...i16(0), ...u16(ASC), ...u16(DESC),
  ...u32(1), ...u32(0), ...i16(500), ...i16(700), ...u16(0), ...u16(32), ...u16(1)];
const post = [...u32(0x00030000), ...u32(0), ...i16(-100), ...i16(100), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0)];
const locaT = loca.flatMap((o) => u32(o));

const tables = { 'OS/2': os2, cmap, glyf, head, hhea, hmtx, loca: locaT, maxp, name: nameT, post };
const tags = Object.keys(tables).sort((a, b) => (a < b ? -1 : 1));
const sum = (a) => {
  let s = 0;
  for (let i = 0; i < a.length; i += 4) s = (s + (((a[i] << 24) | ((a[i + 1] || 0) << 16) | ((a[i + 2] || 0) << 8) | (a[i + 3] || 0)) >>> 0)) >>> 0;
  return s;
};
const nt = tags.length, es = Math.floor(Math.log2(nt)), srr = 16 * 2 ** es;
const file = [...u32(0x00010000), ...u16(nt), ...u16(srr), ...u16(es), ...u16(nt * 16 - srr)];
let off = 12 + nt * 16, headOff = 0;
const body = [];
for (const t of tags) {
  const data = tables[t].slice();
  const len = data.length;
  pad4(data);
  if (t === 'head') headOff = off;
  file.push(...tag(t.padEnd(4)), ...u32(sum(data)), ...u32(off), ...u32(len));
  body.push(...data);
  off += data.length;
}
file.push(...body);
const adj = (0xb1b0afba - sum(file)) >>> 0;
file.splice(headOff + 8, 4, ...u32(adj));

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, Uint8Array.from(file));
console.log(`rrpixel.ttf: ${n} glyphs, ${file.length} bytes -> ${OUT}`);
