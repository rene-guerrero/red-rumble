// Red Rumble favicon: the hero's real side-view head (E, looking right) from art/hero.px.js, with
// his palette: the curly mop, both eyes, the red scarf wrap.
//   favicon-32   the exact pixels of frame E_idle_0 (rows 7..28, columns 13..33: head + scarf),
//                centred; only the outline row under the scarf is new, it closes the crop
//   favicon-16   a hand-cleaned reduction of that same head (same clumps, fringe, eyes, scarf)
//   apple-touch-icon   the 32's head at 6x (nearest neighbour) centred on a solid 180x180 cream tile
//   zz_preview   every size on a dark and a light browser-tab colour (review only)
// If the hero's E head changes, re-copy it:  pxl ascii art/hero.px.js E_idle_0
// Build with  node art/build-favicon.mjs  (npm run favicon), which writes public/favicon-16.png,
// favicon-32.png, apple-touch-icon.png and favicon.ico.

pal({
  k: "#30160d", // outline (dark brown, not black)
  o: "#40211a", // outline around the hair
  K: "#47261c", // soft inner outline
  D: "#45251b", d: "#583328", h: "#734435", H: "#93604b", // hair: pocket, shadow, base, light
  S: "#dca07c", s: "#f3bc97", // skin
  e: "#1e0d08", // eyes
  R: "#6f2b25", r: "#96392f", q: "#b8523f", // scarf
})

const rows = (str) => str.trim().split(/\r?\n/).map((r) => r.trim())
const check = (name, g, w) => g.forEach((r, i) => { if (r.length !== w) console.log(`!! ${name} row ${i}: ${r.length} wide, expected ${w}`) })

// E_idle_0, head and scarf, 21x23
const HEAD = rows(`
..........ooo........
....oo...ohHho...o...
...ohhooohhhhhoooho..
...ohHhdhhhhhhhdhHho.
...ohhhhhhHhhhhhhhho.
..ohhhhhhhhhhhhhhhho.
.ohHhhhhhhhhhhhhhho..
ohhhhhhhhhhhhhhhhhho.
ohhhhhhhhhhhhhhhhhhho
.oohhhhhhhddhhddhhddo
.ohhhhhhddhhhddhddddo
ohhhhhhhhddssddssdddo
oddhhdddhdsssdsssddo.
odddddDdddssessesko..
.oddddDddsssessesk...
.odddssDSsssessesk...
..oodsssssssssssSk...
....kSSsssssssssk....
..kkkkkkSSsssssk.....
.krrrRrrKKKKKKKRk....
kqrrrrRrrrrrrrrk.....
krrrKkkkRrrrrrrkk....
.kkk....kkkkkkk......`)
check("HEAD", HEAD, 21)
// centred in 32x32
const F32 = Array.from({ length: 32 }, (_, y) => {
  const r = HEAD[y - 4]
  return r ? ".".repeat(5) + r + ".".repeat(6) : ".".repeat(32)
})

// the same head at 16x16: three curl bumps on top, the fringe pockets, 1x2 eyes, scarf band
const F16 = rows(`
.......ooo......
..oo.oohHhoo.o..
.ohhohhhhhhhoho.
.ohHhhhHhhhhhHo.
ohHhhhhhhhhhhho.
ohhhhhhhhhhhhhho
ohhhhhhhhhhhhhho
.ohhhhhddhddhddo
ohhhhhhdssdssddo
oddhdddssesesdo.
.odddDdssesesk..
.oddsDsssssssk..
..kkkkkSSsssk...
.kqrrRrrrrrrk...
.krrrrRrrrrk....
..kkkkkkkkk.....`)
check("favicon-16", F16, 16)

sprite("favicon-16", { w: 16, h: 16 }, (c) => blit(c, F16, 0, 0, 1))
sprite("favicon-32", { w: 32, h: 32 }, (c) => blit(c, F32, 0, 0, 1))

// draw a key grid at an integer scale
const blit = (c, g, x0, y0, s) => g.forEach((row, j) => {
  for (let i = 0; i < row.length; i++) if (row[i] !== ".") c.rect(x0 + i * s, y0 + j * s, s, s, row[i])
})

const TILE = "#ecd0ad" // the hero's shirt cream: hair, skin and scarf all stand out on it
sprite("apple-touch-icon", { w: 180, h: 180 }, (c) => {
  c.rect(0, 0, 180, 180, TILE)
  blit(c, HEAD, 27, 21, 6) // the 32's pixels without its empty margin, so 6x fits
})

// review sheet: both icons at 1x and enlarged on a dark and a light tab colour, plus the touch icon
sprite("zz_preview", { w: 508, h: 304 }, (c) => {
  ;["#202124", "#f1f3f4"].forEach((bg, n) => {
    const y = n * 152
    c.rect(0, y, 508, 152, bg)
    blit(c, F16, 12, y + 68, 1)
    blit(c, F32, 40, y + 60, 1)
    blit(c, F16, 84, y + 28, 6)
    blit(c, F32, 192, y + 12, 4)
  })
  c.rect(328, 62, 180, 180, TILE)
  blit(c, HEAD, 355, 83, 6)
})
