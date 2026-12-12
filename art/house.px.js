// Red Rumble – the hero's house (the title screen): plank walls and floor, bed, table, stool, fireplace,
// window, weapon rack, armour stands, charm shelf, plants, chest and small clutter.
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline.
// Build with  node art/build-house.mjs  (npm run house)
//   -> public/sprites/house.png + house.json, house-wall.png, house-floor.png

pal({
  k: "#30160d", // outline (the hero's)
  A: "#4f2d20", a: "#6b3f2a", b: "#84512f", c: "#9a633a", // wall planks: seam, shadow, base, light
  E: "#7a5034", e: "#96663f", f: "#b07c4c", g: "#c6935c", // floor boards: seam, grain, base, light
  T: "#5a3324", W: "#8a5a36", w: "#b9824e", v: "#dba86a", // furniture wood
  D: "#6f2b25", r: "#96392f", R: "#b8523f",               // reds (the scarf's)
  M: "#f7e6cc", m: "#ecd0ad", n: "#cfa684",               // cream cloth
  S: "#6f6a72", s: "#9c98a0", q: "#c6c5cc", Q: "#ebeaf0", // stone
  F: "#2a6a48", G: "#43984a", l: "#7cc653", L: "#b6e06c", // leaves
  I: "#b4b8c4", J: "#f1f3f7", y: "#d9a441", Y: "#f8e07a", N: "#7a4a2e", B: "#40221a", // steel, gold, grips
  o: "#e8742c", O: "#f6b63a", x: "#fff1b0",               // fire
  u: "#4f86d0", U: "#8cc9f2",                             // blue (gel, book)
  X: "#3a2a3a", Z: "#241a22",                             // soot
  h: "#734435", H: "#93604b",                             // leather
  p: "#c0703f", P: "#8f4a2c",                             // clay pot
  1: "#ffffff",
  5: "#a8d7c4", 6: "#8ccb92", 7: "#74b77a",               // far hills (the Plains')
})

// ---------------------------------------------------------------------------------------------
// repeating textures
// ---------------------------------------------------------------------------------------------
// wall: horizontal planks, 8 px each, butt joints staggered row to row
sprite("wall", { w: 32, h: 32 }, (c) => {
  c.rect(0, 0, 32, 32, "b")
  const joints = [5, 21, 13, 29]
  for (let r = 0; r < 4; r++) {
    const y = r * 8
    c.hline(0, y, 32, "c")
    c.hline(0, y + 6, 32, "a")
    c.hline(0, y + 7, 32, "A")
    c.vline(joints[r], y, 7, "a")
    c.px(joints[r] + 1, y + 1, "A"); c.px(joints[r] - 1, y + 1, "A") // nails
  }
  // grain: short strokes along the boards, a knot or two
  for (const [x, y, n] of [[10, 3, 5], [24, 2, 4], [1, 11, 6], [20, 12, 4], [3, 19, 4], [18, 20, 6], [8, 27, 5], [22, 28, 3]]) c.hline(x, y, n, "a")
  for (const [x, y, n] of [[13, 4, 3], [26, 13, 4], [22, 19, 3], [2, 26, 4]]) c.hline(x, y, n, "c")
  for (const [x, y] of [[28, 4], [9, 20]]) { c.rect(x, y, 2, 2, "a"); c.px(x, y, "A") }
})

// floor: boards running towards the camera (u = across the room, v = depth)
sprite("floor", { w: 32, h: 32 }, (c) => {
  c.rect(0, 0, 32, 32, "f")
  const joints = [6, 22, 14, 28]
  for (let i = 0; i < 4; i++) {
    const x = i * 8
    c.vline(x, 0, 32, "E")
    c.vline(x + 1, 0, 32, "g")
    c.hline(x + 1, joints[i], 7, "E")
    c.hline(x + 1, (joints[i] + 1) % 32, 7, "g")
  }
  for (const [x, y, n] of [[4, 10, 6], [5, 24, 4], [11, 2, 5], [13, 18, 7], [19, 4, 4], [21, 20, 6], [27, 8, 5], [29, 16, 4]]) c.vline(x, y, n, "e")
  for (const [x, y] of [[12, 26], [28, 2]]) { c.rect(x, y, 2, 2, "e"); c.px(x, y, "E") }
})

// trims: skirting board, ceiling beam (both tile left-right), corner post (tiles up-down)
sprite("skirting", { w: 32, h: 4 }, (c) => {
  c.rect(0, 0, 32, 4, "W"); c.hline(0, 0, 32, "k"); c.hline(0, 1, 32, "w"); c.hline(0, 3, 32, "T")
  c.vline(15, 1, 3, "T")
})
sprite("beam", { w: 32, h: 7 }, (c) => {
  c.rect(0, 0, 32, 7, "W"); c.hline(0, 0, 32, "T"); c.hline(0, 1, 32, "w"); c.hline(0, 5, 32, "T"); c.hline(0, 6, 32, "k")
  for (const [x, y, n] of [[4, 3, 6], [18, 2, 5], [24, 4, 4]]) c.hline(x, y, n, "T")
})
sprite("post", { w: 6, h: 32 }, (c) => {
  c.rect(0, 0, 6, 32, "W"); c.vline(0, 0, 32, "k"); c.vline(5, 0, 32, "k"); c.vline(1, 0, 32, "w"); c.vline(4, 0, 32, "T")
  for (const [x, y, n] of [[2, 4, 6], [3, 15, 5], [2, 24, 4]]) c.vline(x, y, n, "T")
})

// ---------------------------------------------------------------------------------------------
// fireplace: a stone hearth and chimney breast up to the ceiling, a wooden mantel
// ---------------------------------------------------------------------------------------------
function stones(c, x0, y0, w, h, seed) {
  c.rect(x0, y0, w, h, "s")
  const rnd = c.rng(seed)
  let row = 0
  for (let y = y0; y < y0 + h; y += 6, row++) {
    const hh = Math.min(6, y0 + h - y)
    c.hline(x0, y + hh - 1, w, "S")
    let x = x0 + (row % 2 ? 4 : 8)
    while (x < x0 + w - 2) {
      c.vline(x, y, hh, "S")
      x += 7 + Math.floor(rnd() * 4)
    }
  }
  // light on the top-left of each stone, one stone in a few a tone darker
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    if (!c.is(x, y, "s")) continue
    const top = y === y0 || c.is(x, y - 1, "S"), left = x === x0 || c.is(x - 1, y, "S")
    if (top && !left) c.px(x, y, "q")
  }
}
sprite("fireplace", { w: 36, h: 70, outline: "k" }, (c) => {
  stones(c, 5, 0, 26, 36, 3)
  c.vline(5, 0, 36, "q"); c.vline(30, 0, 36, "S")
  stones(c, 1, 40, 34, 28, 8)
  c.vline(1, 40, 28, "q"); c.vline(34, 40, 28, "S")
  // mantel
  c.rect(0, 35, 36, 5, "w"); c.hline(0, 35, 36, "v"); c.hline(0, 38, 36, "W"); c.hline(1, 39, 34, "T")
  // opening: an arch of soot, a little lighter at the back
  c.rect(8, 49, 20, 19, "Z"); c.rect(9, 47, 18, 2, "Z"); c.rect(11, 46, 14, 1, "Z")
  c.rect(11, 51, 14, 17, "X"); c.rect(12, 50, 12, 1, "X")
  // keystone row round the arch
  c.hline(11, 45, 14, "S"); c.px(9, 46, "S"); c.px(10, 46, "S"); c.px(25, 46, "S"); c.px(26, 46, "S")
  c.vline(7, 48, 20, "S"); c.vline(28, 48, 20, "S")
  // hearth slab
  c.rect(0, 68, 36, 2, "S"); c.hline(0, 68, 36, "q")
  // logs on the fire bed
  c.rect(11, 64, 14, 3, "T"); c.hline(11, 64, 14, "W"); c.px(11, 65, "w"); c.px(24, 65, "w")
  c.rect(13, 61, 10, 3, "T"); c.hline(13, 61, 10, "W"); c.px(13, 62, "w"); c.px(22, 62, "w")
  c.hline(10, 67, 16, "S")
})

// flames: 4 frames, no outline (they glow)
// s = how tall the flames stand (1 = the full fire; lower = the fire ducking down in a rumble)
function flames(c, s) {
  const k = c.frame
  const a = [0, 1, 2, 1][k], b = [1, 0, 1, 2][k], d = [0, 1, 0, -1][k]
  const P = (pts) => pts.map((v, i) => (i % 2 ? Math.round(16 - (16 - v) * s) : v))
  c.poly(P([2, 16, 1, 12, 3, 8 + a, 4 + d, 4 + b, 6, 9, 8 + d, 1 + a, 10, 8, 12 - d, 3 + b, 13, 9 + a, 15, 12, 14, 16]), "o")
  c.poly(P([4, 16, 3, 12, 5, 9 + b, 6, 12, 8 + d, 6 + a, 10, 11, 11, 8 + b, 13, 12, 12, 16]), "O")
  c.poly(P([6, 16, 6, 13, 8 + d, 10 + a, 10, 13, 10, 16]), "x")
  if (s < 1) return
  // a spark or two
  if (k === 1) c.px(4, 2, "O")
  if (k === 2) c.px(12, 1, "o")
  if (k === 3) c.px(7, 0, "O")
}
anim("fire", { w: 16, h: 16, frames: 4, fps: 6 }, (c) => flames(c, 1))
// the rumble: the fire ducks (two steps down), then climbs back
anim("firemid", { w: 16, h: 16, frames: 4, fps: 6 }, (c) => flames(c, 0.72))
anim("firelow", { w: 16, h: 16, frames: 4, fps: 6 }, (c) => flames(c, 0.48))
// glowing embers for the hours when the fire is out
sprite("embers", { w: 12, h: 3 }, `
  ..D.r..D.r..
  .DrDDrDDrDD.
  DDDrDDDrDDrD`)

// ---------------------------------------------------------------------------------------------
// bed (head on the left), table, stool, chest, barrel
// ---------------------------------------------------------------------------------------------
sprite("bed", { w: 46, h: 26, outline: "k" }, (c) => {
  // headboard and footboard
  c.rect(0, 0, 5, 24, "w"); c.vline(0, 0, 24, "v"); c.vline(4, 1, 23, "W"); c.hline(0, 0, 5, "v")
  c.rect(1, 4, 3, 1, "W"); c.rect(1, 9, 3, 1, "W")
  c.rect(41, 9, 5, 15, "w"); c.vline(41, 9, 15, "v"); c.vline(45, 10, 14, "W"); c.hline(41, 9, 5, "v")
  // mattress and sheet
  c.rect(5, 9, 36, 7, "M"); c.rect(5, 16, 36, 4, "m"); c.hline(5, 19, 36, "n")
  // pillow
  c.rect(6, 6, 11, 6, "M"); c.px(6, 6, "_"); c.px(16, 6, "_"); c.hline(7, 11, 10, "m"); c.vline(16, 7, 5, "m"); c.px(8, 7, "1"); c.px(9, 7, "1")
  // blanket: top, the fold by the pillow, the side hanging down
  c.rect(20, 9, 21, 7, "R"); c.rect(20, 16, 21, 5, "r"); c.hline(20, 20, 21, "D")
  c.rect(18, 9, 3, 7, "M"); c.rect(18, 16, 3, 5, "m"); c.vline(20, 9, 12, "n")
  // woven stripes on the blanket
  for (const x of [26, 34]) { c.vline(x, 9, 7, "m"); c.vline(x, 16, 4, "n"); c.vline(x + 2, 9, 7, "D"); c.vline(x + 2, 16, 4, "D") }
  c.hline(21, 9, 20, "R"); c.px(22, 10, "m"); c.px(23, 10, "m")
  // side rail and legs
  c.rect(5, 20, 36, 2, "W"); c.hline(5, 20, 36, "w"); c.rect(20, 20, 21, 1, "D")
  c.rect(5, 21, 36, 1, "W")
  c.rect(1, 24, 3, 2, "T"); c.rect(42, 24, 3, 2, "T")
  c.hline(5, 22, 36, "T")
  for (let x = 5; x < 41; x++) c.px(x, 23, "_")
})

sprite("table", { w: 32, h: 18, outline: "k" }, (c) => {
  // back legs first
  c.rect(5, 7, 2, 8, "T"); c.rect(25, 7, 2, 8, "T")
  // top: a slab seen a little from above
  c.poly([2, 0, 30, 0, 32, 5, 0, 5], "w")
  c.hline(2, 0, 28, "v"); c.hline(1, 2, 30, "v"); c.hline(3, 3, 9, "W"); c.hline(18, 1, 8, "W"); c.hline(20, 4, 7, "W")
  c.rect(0, 5, 32, 2, "W"); c.hline(0, 6, 32, "T")
  // front legs, a stretcher
  c.rect(2, 7, 3, 11, "w"); c.vline(4, 7, 11, "W"); c.rect(27, 7, 3, 11, "w"); c.vline(29, 7, 11, "W")
  c.rect(5, 12, 22, 1, "W")
})

sprite("stool", { w: 12, h: 9, outline: "k" }, (c) => {
  c.rect(3, 4, 1, 4, "T"); c.rect(8, 4, 1, 4, "T")
  c.poly([1, 0, 11, 0, 12, 3, 0, 3], "w"); c.hline(1, 0, 10, "v"); c.hline(3, 1, 5, "v")
  c.rect(0, 3, 12, 1, "W")
  c.rect(1, 4, 2, 5, "w"); c.vline(2, 4, 5, "W"); c.rect(9, 4, 2, 5, "w"); c.vline(10, 4, 5, "W")
  c.hline(3, 6, 6, "W")
})

sprite("chest", { w: 20, h: 15, outline: "k" }, (c) => {
  // lid (rounded top), body
  c.rect(0, 2, 20, 5, "w"); c.rect(1, 0, 18, 2, "w"); c.hline(1, 0, 18, "v"); c.hline(0, 2, 20, "v"); c.hline(0, 6, 20, "T")
  c.rect(0, 7, 20, 8, "W"); c.hline(0, 7, 20, "w"); c.hline(0, 14, 20, "T")
  for (const x of [6, 13]) c.vline(x, 8, 6, "T")
  // iron bands, lock
  for (const x of [2, 16]) { c.rect(x, 0, 2, 15, "S"); c.vline(x, 0, 15, "s"); c.px(x, 0, "q") }
  c.rect(8, 5, 4, 4, "y"); c.hline(8, 5, 4, "Y"); c.px(9, 7, "B"); c.px(10, 7, "B")
})

sprite("barrel", { w: 12, h: 16, outline: "k" }, (c) => {
  c.rect(1, 0, 10, 16, "W"); c.rect(0, 3, 12, 10, "W")
  c.rect(2, 0, 3, 16, "w"); c.rect(1, 3, 1, 10, "w"); c.vline(3, 1, 14, "v")
  c.vline(6, 0, 16, "T"); c.vline(9, 0, 16, "T")
  c.hline(1, 0, 10, "w")
  for (const y of [3, 12]) { c.rect(0, y, 12, 2, "S"); c.hline(0, y, 12, "s"); c.px(2, y, "q"); c.px(3, y, "q") }
})

// ---------------------------------------------------------------------------------------------
// soft furnishings and plants
// ---------------------------------------------------------------------------------------------
// rug, seen from above (lies on the floor): red field, cream border, diamonds, tassels on the short ends
sprite("rug", { w: 66, h: 36 }, (c) => {
  const W = 66, H = 36
  for (let y = 1; y < H - 1; y += 2) { c.px(0, y, "m"); c.px(1, y, "n"); c.px(W - 1, y, "m"); c.px(W - 2, y, "n") } // tassels
  c.rect(2, 0, W - 4, H, "D")
  c.rect(3, 1, W - 6, H - 2, "m")
  // a band of little zigzags in the cream border
  for (let x = 4; x < W - 4; x++) { const z = x % 4; c.px(x, z < 2 ? 2 : 3, "R"); c.px(x, H - 1 - (z < 2 ? 2 : 3), "R") }
  for (let y = 4; y < H - 4; y++) { const z = y % 4; c.px(z < 2 ? 4 : 5, y, "R"); c.px(W - 1 - (z < 2 ? 4 : 5), y, "R") }
  c.rect(7, 5, W - 14, H - 10, "D")
  c.rect(8, 6, W - 16, H - 12, "r")
  // centre medallion: nested diamonds
  const cx = W / 2, cy = H / 2
  c.poly([cx, cy - 10, cx + 16, cy, cx, cy + 10, cx - 16, cy], "D")
  c.poly([cx, cy - 8, cx + 13, cy, cx, cy + 8, cx - 13, cy], "R")
  c.poly([cx, cy - 5, cx + 8, cy, cx, cy + 5, cx - 8, cy], "m")
  c.poly([cx, cy - 3, cx + 5, cy, cx, cy + 3, cx - 5, cy], "D")
  c.rect(cx - 1, cy - 1, 2, 2, "y")
  // corner motifs and little crosses down the sides
  for (const [x, y] of [[10, 8], [W - 13, 8], [10, H - 11], [W - 13, H - 11]]) { c.rect(x, y, 3, 3, "m"); c.px(x + 1, y + 1, "D") }
  for (const x of [14, W - 15]) for (const y of [cy - 1]) { c.px(x, y, "m"); c.px(x - 1, y + 1, "m"); c.px(x + 1, y + 1, "m"); c.px(x, y + 2, "m") }
})

sprite("fern", { w: 16, h: 20, outline: "k" }, (c) => {
  // fronds: arcs out of the pot, light on the upper side
  for (const [x1, y1, k] of [[1, 6, "G"], [14, 5, "G"], [3, 1, "G"], [12, 0, "G"], [0, 11, "F"], [15, 10, "F"], [7, 0, "l"]]) {
    c.line(8, 13, x1, y1, k, 2)
  }
  c.line(7, 12, 4, 2, "l"); c.line(8, 12, 11, 2, "l"); c.line(7, 12, 2, 7, "l"); c.px(7, 1, "L"); c.px(4, 2, "L"); c.px(12, 1, "L")
  // pot
  c.rect(4, 13, 9, 2, "p"); c.hline(4, 13, 9, "R"); c.poly([5, 15, 12, 15, 11, 20, 6, 20], "p")
  c.vline(10, 15, 5, "P"); c.px(11, 15, "P"); c.px(11, 16, "P"); c.px(6, 16, "R")
})

sprite("flowerpot", { w: 8, h: 11, outline: "k" }, `
  .R...R..
  RYR.RYR.
  .R.l.R..
  ..lGl...
  .l.G.l..
  ..lGl...
  .pppppp.
  .pppppP.
  ..ppPP..
  ..ppPP..
  ........`)

// a hanging basket: cord, pot, trailing vines
sprite("vine", { w: 12, h: 22, outline: "k" }, (c) => {
  c.vline(5, 0, 6, "n"); c.vline(6, 0, 6, "n")
  c.rect(2, 8, 8, 2, "p"); c.hline(2, 8, 8, "R"); c.poly([3, 10, 9, 10, 8, 13, 4, 13], "P")
  c.rect(3, 5, 6, 3, "G"); c.px(4, 5, "l"); c.px(6, 4, "l"); c.px(7, 5, "l"); c.px(5, 4, "G")
  for (const [x, y0, n] of [[1, 8, 9], [10, 8, 7], [0, 10, 4], [11, 11, 8]]) {
    for (let i = 0; i < n; i++) c.px(x + (i % 4 === 2 ? (x < 6 ? 1 : -1) : 0), y0 + i, i % 3 === 1 ? "l" : "G")
  }
  c.px(1, 17, "L"); c.px(11, 19, "L")
})

// ---------------------------------------------------------------------------------------------
// lights
// ---------------------------------------------------------------------------------------------
// the lantern swings on its chain: 7 frames, the body 3 px left ... centre (frame 3) ... 3 px right.
// The calm sway uses the middle three; the wide ones are for a rumble (at the ends the body lifts 1 px).
function lantern(c, off) {
  const d = c.frame - 3, up = Math.abs(d) === 3 ? 1 : 0, cx = 7, n = 6 - up
  for (let y = 0; y < n; y++) c.px(cx + (y < 2 ? 0 : Math.round((d * (y - 1)) / (n - 2))), y, y % 3 === 2 ? "s" : "S")
  const x = cx - 4 + d, t = -up
  c.rect(x + 2, t + 6, 5, 1, "S"); c.rect(x + 1, t + 7, 7, 2, "s"); c.hline(x + 1, t + 7, 7, "q")
  c.rect(x + 1, t + 9, 7, 7, off ? "X" : "O"); c.rect(x + 2, t + 10, 5, 5, off ? "X" : "Y"); c.rect(x + 3, t + 11, 3, 3, off ? "S" : "x")
  c.vline(x + 1, t + 9, 7, "S"); c.vline(x + 7, t + 9, 7, "S"); c.vline(x + 4, t + 9, 2, "S")
  c.rect(x + 1, t + 16, 7, 2, "s"); c.hline(x + 1, t + 17, 7, "S")
}
anim("lantern_on", { w: 15, h: 18, frames: 7, outline: "k" }, (c) => lantern(c, false))
anim("lantern_off", { w: 15, h: 18, frames: 7, outline: "k" }, (c) => lantern(c, true))

sprite("candle", { w: 5, h: 7, outline: "k" }, `
  ..M..
  ..M..
  ..m..
  ..m..
  .yyy.
  yyYyy
  .yyy.`)
anim("flame", { w: 3, h: 5, fps: 4 }, frame(`
  .O.
  .x.
  OxO
  .o.
  ...`), frame(`
  ...
  .O.
  OxO
  .x.
  .o.`))

// ---------------------------------------------------------------------------------------------
// window (the panes are holes: the sky behind shows through), curtains, window seat, its light
// ---------------------------------------------------------------------------------------------
// frame round a 36x28 opening, two by two panes, a deep sill. With the outline: 48x38, the opening
// at (6, 4), so it sits 6 px above the sprite's bottom edge.
sprite("window", { w: 46, h: 36, outline: "k" }, (c) => {
  c.rect(2, 0, 42, 32, "w")
  c.hline(2, 0, 42, "v"); c.vline(2, 0, 32, "v"); c.vline(43, 1, 31, "W"); c.hline(3, 31, 41, "W")
  c.rect(4, 2, 38, 30, "T")                       // the reveal: a dark ring inside the frame
  c.rect(5, 3, 36, 28, "_")
  // mullion and transom, light on the top-left edges
  c.rect(22, 3, 2, 28, "w"); c.vline(23, 3, 28, "W")
  c.rect(5, 16, 36, 2, "w"); c.hline(5, 17, 36, "W"); c.hline(5, 16, 17, "v"); c.hline(24, 16, 17, "v")
  c.px(22, 16, "y"); c.px(23, 16, "Y"); c.px(22, 17, "y"); c.px(23, 17, "y") // the latch
  // sill
  c.rect(0, 32, 46, 4, "w"); c.hline(0, 32, 46, "v"); c.hline(1, 34, 44, "W"); c.hline(0, 35, 46, "T")
})
// curtain rod with brass finials (the curtains hang from it)
sprite("rod", { w: 56, h: 3, outline: "k" }, (c) => {
  c.rect(2, 1, 52, 1, "T"); c.hline(2, 0, 52, "W")
  c.rect(0, 0, 3, 3, "y"); c.px(0, 0, "Y"); c.rect(53, 0, 3, 3, "y"); c.px(53, 0, "Y")
  for (let x = 6; x < 14; x += 3) { c.px(x, 1, "y"); c.px(55 - x, 1, "y") }
})
// a loose curtain (the left one; the right one is the same drawing flipped): folds in light and dark
// stripes, a cream band near the hem. 4 frames: the hem sways 0, 1, 0, -1 px, more towards the bottom
anim("curtain", { w: 9, h: 34, frames: 4, outline: "k" }, (c) => {
  const sway = [0, 1, 0, -1][c.frame]
  const fold = ["r", "R", "r", "D", "r", "R", "D"]
  for (let y = 1; y < 34; y++) {
    const t = y / 33, s = Math.round(sway * t * t * 1.4)
    const wd = 7 - (y > 6 && y < 14 ? 1 : 0)       // gathered a little under the rod
    for (let x = 0; x < wd; x++) {
      let k = fold[x]
      if (y >= 28 && y <= 29) k = x % 3 === 1 ? "m" : "M"
      if (y === 33) k = x % 2 ? "D" : "r"
      c.px(1 + x + s, y, k)
    }
  }
  for (const x of [1, 4, 7]) c.px(x, 0, "y")        // rings
})
// window seat: a plank box with two panels, a red cushion with cream piping, a little pillow
sprite("seat", { w: 44, h: 13, outline: "k" }, (c) => {
  c.rect(0, 4, 44, 9, "W"); c.hline(0, 4, 44, "w"); c.hline(0, 12, 44, "T")
  for (const x of [2, 23]) { c.box(x, 6, 19, 5, "T"); c.hline(x + 1, 7, 17, "w"); c.px(x + 9, 8, "y") }
  c.rect(1, 0, 42, 4, "r"); c.hline(1, 0, 42, "R"); c.hline(1, 3, 42, "M"); c.hline(1, 2, 42, "D")
  for (const x of [11, 22, 33]) c.px(x, 1, "D")    // buttons
  // pillow, propped against the left end
  c.rect(1, -1, 0, 0, "."); 
})
sprite("pillow", { w: 9, h: 7, outline: "k" }, `
  .MMMMMMM.
  MM1MMMMMm
  MMMRRRMMm
  MMRRDRRMm
  MMMRRRMmm
  MMMMMMmmn
  .mmmmmnn.`)

// the window's light: four panes (sheared), drawn additively by the game, on the floor and as the shaft
sprite("lightpatch", { w: 46, h: 34 }, (c) => {
  for (let y = 0; y < 34; y++) {
    if (y === 16 || y === 17) continue
    const sh = Math.floor(y / 5)
    c.hline(2 + sh, y, 17, "1"); c.hline(21 + sh, y, 17, "1")
  }
})
// a 1-pixel dot in a few colours (dust motes, sparks)
for (const [n, k] of [["x", "x"], ["O", "O"], ["o", "o"], ["w", "1"], ["r", "r"]]) sprite("dot_" + n, { w: 1, h: 1 }, (c) => c.px(0, 0, k))

// the rumble shakes these out of the ceiling beams: dust specks (two tones: fresh, fading), a puff where
// it comes loose (3 stages, thinning), and little stones (lit from the top-left)
sprite("dust_0", { w: 1, h: 1 }, (c) => c.px(0, 0, "m"))
sprite("dust_1", { w: 1, h: 1 }, (c) => c.px(0, 0, "n"))
anim("puff", { w: 5, h: 3 }, frame(`
  .mmm.
  nmmmn
  .n.n.`), frame(`
  .m.m.
  n.m.n
  .n.n.`), frame(`
  .....
  n...n
  ..n..`))
sprite("pebble_0", { w: 2, h: 2 }, `
  qs
  sS`)
sprite("pebble_1", { w: 1, h: 1 }, (c) => c.px(0, 0, "s"))
sprite("pebble_2", { w: 2, h: 1 }, `sS`)

// what the window looks at (tinted by the time of day at runtime)
sprite("bd_hills", { w: 64, h: 18 }, (c) => {
  const T = Math.PI * 2 / 64
  for (let x = 0; x < 64; x++) {
    const far = Math.round(6 + 3 * Math.sin(x * T + 1) + 1.5 * Math.sin(x * T * 3))
    const near = Math.round(11 + 2 * Math.sin(x * T * 2 + 2) + Math.sin(x * T * 5))
    c.vline(x, far, 18 - far, "5")
    c.vline(x, near, 18 - near, "6")
    c.px(x, near, "7")
  }
  for (const x of [5, 9, 22, 37, 41, 55]) {
    const near = Math.round(11 + 2 * Math.sin(x * T * 2 + 2) + Math.sin(x * T * 5))
    c.rect(x, near - 2, 3, 3, "7"); c.px(x + 1, near - 3, "7")
  }
})
sprite("bd_cloud", { w: 18, h: 7 }, `
  ......1111........
  ...11111111..11...
  ..11111111111111..
  .1111111111111111.
  111111111111111111
  .UUU1111111UUUU11.
  ...UUUUUUUUU......`)
sprite("bd_sun", { w: 9, h: 9 }, (c) => { c.circ(4, 4, 4, "Y"); c.circ(4, 4, 2, "x"); c.px(3, 3, "1") })
sprite("bd_moon", { w: 9, h: 9 }, (c) => {
  c.circ(4, 4, 4, "M"); c.px(5, 3, "q"); c.px(6, 4, "q"); c.px(3, 6, "q"); c.px(6, 6, "q"); c.px(5, 6, "q"); c.px(2, 3, "1"); c.px(3, 2, "1")
})

// ---------------------------------------------------------------------------------------------
// gear: weapon rack, the five weapons (the hero's own drawings, turned point up), armour stands,
// the charm shelf and the charms
// ---------------------------------------------------------------------------------------------
// two rails with a pair of pegs per weapon; slot i is centred on x = 4 + 8 * i
sprite("rack", { w: 42, h: 22, outline: "k" }, (c) => {
  for (const y of [0, 18]) {
    c.rect(0, y, 42, 4, "W"); c.hline(0, y, 42, "w"); c.hline(0, y + 3, 42, "T")
    c.px(1, y + 1, "T"); c.px(40, y + 1, "T")
    for (let i = 0; i < 5; i++) {
      const x = 4 + 8 * i
      c.px(x - 2, y + 1, "S"); c.px(x - 2, y + 2, "s"); c.px(x + 2, y + 1, "S"); c.px(x + 2, y + 2, "s")
    }
  }
})
const KEYMAP = { n: "N", L: "J", G: "I", C: "n" }
// the grids point right (as in art/hero.px.js); up() turns them point up
function up(str) {
  const g = str.trim().split("\n").map((r) => r.trim())
  const w = Math.max(...g.map((r) => r.length))
  const out = []
  for (let r = 0; r < w; r++) out.push(g.map((row) => KEYMAP[row[w - 1 - r]] || row[w - 1 - r] || ".").join(""))
  return out.join("\n")
}
sprite("w_sword", { outline: "k" }, up(`
  ...y..........
  ynnyLLLLLLLLLL
  ynnyGGGGGGGGG.
  ...y..........`))
sprite("w_katana", { outline: "k" }, up(`
  ....y..............
  BBBByLLLLLLLLLLLLL.
  BBBByGGGGGGGGGGGG..
  ....y..............`))
sprite("w_axe", { outline: "k" }, up(`
  .........GGLL..
  ........GLLLLL.
  nnnnnnnnnnLLLLL
  nnnnnnnnnnnLLLL
  .........GGLL..`))
sprite("w_spear", { outline: "k" }, up(`
  ..................r.L...
  nnnnnnnnnnnnnnnnnnyLLLL.
  nnnnnnnnnnnnnnnnnnyGGGGL
  ..................r.G...`))
sprite("w_bow", { outline: "k" }, `
  Cn......
  C.n.....
  C..n....
  C...n...
  C....n..
  C....n..
  C.....n.
  C.....n.
  C.....n.
  C.....n.
  C....n..
  C....n..
  C...n...
  C..n....
  C.n.....
  Cn......`.replace(/[nC]/g, (k) => KEYMAP[k]))

// armour stand: a wooden cross on a foot
sprite("stand", { w: 12, h: 24, outline: "k" }, (c) => {
  c.rect(5, 5, 2, 18, "w"); c.vline(6, 5, 18, "W")
  c.rect(1, 8, 10, 2, "w"); c.hline(1, 9, 10, "W")
  c.rect(4, 1, 4, 4, "w"); c.px(4, 1, "v"); c.px(5, 1, "v"); c.vline(7, 2, 3, "W")
  c.rect(2, 22, 8, 2, "W"); c.hline(2, 22, 8, "w")
})
sprite("stand_vest", { base: "stand" }, (c) => {
  // drawn over the outlined stand (1 px in)
  c.rect(2, 8, 10, 11, "k")
  c.rect(3, 9, 8, 9, "H"); c.rect(9, 9, 2, 9, "h"); c.hline(3, 17, 8, "h")
  c.vline(6, 9, 9, "k"); c.vline(7, 9, 9, "w")       // open front: the pole shows
  c.px(3, 9, "v"); c.px(4, 9, "v"); c.px(5, 11, "y"); c.px(5, 14, "y"); c.px(8, 11, "y"); c.px(8, 14, "y")
  c.rect(1, 9, 2, 3, "k"); c.rect(11, 9, 2, 3, "k"); c.px(2, 10, "H"); c.px(11, 10, "h")
})
sprite("stand_gel", { base: "stand" }, (c) => {
  c.rect(2, 8, 10, 11, "k"); c.px(2, 18, "_"); c.px(11, 18, "_"); c.px(2, 8, "_"); c.px(11, 8, "_")
  c.rect(3, 9, 8, 9, "u"); c.px(3, 17, "k"); c.px(10, 17, "k")
  c.rect(3, 9, 5, 2, "U"); c.vline(3, 11, 4, "U"); c.px(4, 10, "1"); c.px(5, 10, "1"); c.px(4, 11, "1")
  c.rect(5, 13, 4, 3, "U"); c.px(6, 14, "1")
  c.rect(1, 9, 2, 3, "k"); c.rect(11, 9, 2, 3, "k"); c.px(2, 10, "U"); c.px(11, 10, "u")
})

// wall shelf with a few books; the charms stand on it (slots at x = 15 and x = 23, top of the board y = 9)
sprite("shelf", { w: 30, h: 14, outline: "k" }, (c) => {
  c.rect(0, 9, 30, 2, "w"); c.hline(0, 9, 30, "v"); c.hline(0, 10, 30, "W")
  for (const x of [3, 25]) { c.rect(x, 11, 2, 3, "W"); c.px(x + (x < 15 ? 2 : -1), 11, "W") }
  // books
  c.rect(1, 3, 2, 6, "r"); c.px(1, 5, "M"); c.px(2, 5, "M")
  c.rect(3, 2, 2, 7, "u"); c.px(3, 4, "Y"); c.px(4, 4, "Y")
  c.rect(5, 4, 2, 5, "G"); c.px(5, 6, "M"); c.px(6, 6, "M")
  c.line(8, 8, 10, 3, "n", 2); c.px(8, 8, "D"); c.px(9, 8, "D")
})
sprite("charm_clover", { outline: "k" }, `
  .ll.ll.
  lLlGlll
  llGGGlG
  .GlGlG.
  lllGlGG
  llG.GG.
  ...G...
  .ppppp.
  ..pPP..`)
sprite("charm_feather", { outline: "k" }, `
  ...MM.
  ..M1Mm
  ..M1m.
  .M1Mm.
  .M1m..
  .MMm..
  ..n...
  ..n...
  .XXX.
  XXuXX
  .XXX.`.replace(/^(\s*)\.XXX\.$/gm, "$1.XXX.."))

// ---------------------------------------------------------------------------------------------
// small clutter
// ---------------------------------------------------------------------------------------------
sprite("mug", { outline: "k" }, `
  qqqq..
  ssssS.
  sssS.S
  ssssS.
  SSSS..`)
sprite("books", { outline: "k" }, `
  .uuuuuu.
  .UMMMMu.
  rrrrrrrr
  RMMMMMMr`)
sprite("picture", { w: 14, h: 12, outline: "k" }, (c) => {
  c.rect(0, 0, 14, 12, "y"); c.hline(0, 0, 14, "Y"); c.vline(0, 0, 12, "Y")
  c.rect(2, 2, 10, 8, "U"); c.rect(2, 7, 10, 3, "l"); c.poly([4, 7, 7, 3, 10, 7], "s"); c.px(7, 3, "1"); c.px(7, 4, "q"); c.px(10, 3, "Y")
  c.hline(2, 9, 10, "G")
})
sprite("logs", { w: 16, h: 10, outline: "k" }, (c) => {
  for (const [x, y] of [[0, 5], [6, 5], [11, 5], [3, 0], [9, 0]]) {
    c.rect(x, y, 5, 5, "W"); c.rect(x + 1, y + 1, 3, 3, "v"); c.px(x + 2, y + 2, "w"); c.hline(x, y, 5, "T")
  }
})
sprite("door", { w: 24, h: 44, outline: "k" }, (c) => {
  c.rect(0, 0, 24, 44, "W")
  c.rect(2, 2, 20, 42, "w")
  for (const x of [8, 15]) c.vline(x, 2, 42, "W")
  c.hline(2, 2, 20, "v")
  for (const y of [8, 34]) { c.rect(2, y, 20, 3, "S"); c.hline(2, y, 20, "s"); c.px(4, y + 1, "q"); c.px(19, y + 1, "q") }
  c.rect(17, 21, 3, 3, "y"); c.px(17, 21, "Y")
})
// soft shadows on the floor (seen from above)
sprite("shadow", { w: 30, h: 10 }, ellipse(15, 5, 14, 4, "e"))
sprite("shadow_s", { w: 14, h: 6 }, ellipse(7, 3, 6, 2, "e"))

// ---------------------------------------------------------------------------------------------
// life in the room: the cat, the clock, the stew pot and its steam, herbs, cobwebs, shelves
// ---------------------------------------------------------------------------------------------
// MANGO, the hero's ginger tabby (the pet in art/pets.px.js: same colours, the same head mirrored to
// face left), asleep in a loaf with his head on the left: pointed pink-lined ears, striped forehead,
// cream muzzle with a pink nose, tabby stripes down the back, cream paws tucked under the chin.
// 3 frames: breathing out / in (the back rises 1 px) / startled.
pal({ "φ": "#f6cd8c", "π": "#ea8d80" }) // Mango's ginger highlight and ear/nose pink (the rest of his palette is already here)
anim("cat", { outline: "k", fps: 1 }, frame(`
  ..................
  ..........vvvvv...
  .p.....p.vφvPvvPv.
  pπp...pπpPpPvpPppP
  vvpPvPvppPpPppPppP
  vφvpPvpPpPpPppPppP
  vvpppppppPpPppPppP
  pkkMMkkppPppPppPpP
  MMMπMMMppPpppppppP
  .MMmMMmnPMMmPPPPP.`), frame(`
  ..........vvvvv...
  .........vφvPvvPv.
  .p.....p.vpPvpPppP
  pπp...pπpPpPppPppP
  vvpPvPvppPpPppPppP
  vφvpPvpPpPpPppPppP
  vvpppppppPpPppPppP
  pkkMMkkppPppPppPpP
  MMMπMMMppPpppppppP
  .MMmMMmnPMMmPPPPP.`), frame(`
  ..................
  ..........vvvvv...
  .........vφvPvvPv.
  .pp....ppPpPvpPppP
  pπpPvPvpπPpPppPppP
  vφvpPvpPpPpPppPppP
  vk1ppk1ppPpPppPppP
  pkYMMkYppPppPppPpP
  MMMπMMMppPpppppppP
  .MMmMMmnPMMmPPPPP.`))
// (frame 2: the rumble wakes it: ears flat out to the sides, his gold eyes wide open)
// his tail along the cushion (two px thick, striped, cream tip); 3 frames: down, tip up, tip curled (a lazy flick)
anim("cattail", { w: 8, h: 5, frames: 3, outline: "k" }, (c) => {
  c.rect(0, 3, 5, 2, "p"); c.vline(1, 3, 2, "P"); c.vline(3, 3, 2, "P"); c.px(2, 3, "v")
  if (c.frame === 0) { c.rect(5, 3, 2, 2, "p"); c.vline(7, 3, 2, "M") }
  if (c.frame === 1) { c.vline(5, 3, 2, "p"); c.vline(6, 2, 2, "p"); c.vline(7, 1, 2, "M") }
  if (c.frame === 2) { c.vline(5, 2, 3, "p"); c.vline(6, 1, 2, "p"); c.vline(7, 0, 2, "M") }
})

// wall clock: hood with a face, a case with a glass door where the pendulum swings
sprite("clock", { w: 13, h: 28, outline: "k" }, (c) => {
  c.rect(1, 2, 11, 12, "W"); c.rect(2, 1, 9, 1, "W"); c.hline(2, 1, 9, "w"); c.hline(1, 2, 11, "w"); c.vline(1, 2, 12, "w")
  c.rect(5, 0, 3, 1, "y")                                     // a brass knob on top
  c.circ(6, 7, 4, "y"); c.circ(6, 7, 3, "M")
  for (const [x, y] of [[6, 5], [8, 7], [6, 9], [4, 7]]) c.px(x, y, "n") // 12, 3, 6, 9
  c.rect(0, 13, 13, 2, "w"); c.hline(0, 13, 13, "v"); c.hline(0, 14, 13, "T")
  c.rect(2, 15, 9, 11, "W"); c.vline(2, 15, 11, "w"); c.vline(10, 15, 11, "T")
  c.rect(3, 16, 7, 9, "X"); c.px(4, 17, "S"); c.px(4, 18, "S") // glass, a glint
  c.rect(1, 26, 11, 2, "w"); c.hline(1, 27, 11, "T")
})
// the hands: hour (2 px) and minute (3 px), 8 directions each, drawn on the face at runtime
anim("hhand", { w: 5, h: 5, frames: 8 }, (c) => {
  const a = (c.frame * Math.PI) / 4, dx = Math.round(Math.sin(a)), dy = Math.round(-Math.cos(a))
  c.px(2, 2, "k"); c.px(2 + dx, 2 + dy, "k")
})
anim("mhand", { w: 7, h: 7, frames: 8 }, (c) => {
  const a = (c.frame * Math.PI) / 4, dx = Math.round(Math.sin(a)), dy = Math.round(-Math.cos(a))
  c.px(3 + dx, 3 + dy, "B"); c.px(3 + 2 * dx, 3 + 2 * dy, "B")
})
// pendulum: rod and brass bob; 5 frames from far left to far right
anim("pendulum", { w: 7, h: 9, frames: 5 }, (c) => {
  const d = c.frame - 2
  c.px(3, 0, "y")
  for (let y = 1; y < 6; y++) c.px(3 + Math.round((d * y) / 6), y, "y")
  const bx = 3 + Math.round((d * 7) / 6)
  c.rect(bx - 1, 6, 3, 3, "y"); c.px(bx - 1, 6, "Y"); c.px(bx + 1, 8, "N")
})

// a black iron stew pot on a little trivet, stew inside
sprite("pot", { w: 13, h: 10, outline: "k" }, (c) => {
  c.rect(1, 2, 11, 6, "X"); c.rect(2, 8, 9, 1, "X"); c.hline(0, 1, 13, "S"); c.hline(1, 0, 11, "s")
  c.hline(2, 1, 9, "r"); c.px(4, 1, "R"); c.px(8, 1, "o")      // stew
  c.vline(2, 3, 4, "S"); c.px(3, 3, "S")                       // highlight
  c.px(0, 3, "S"); c.px(12, 3, "S")                            // handles
  c.px(2, 9, "Z"); c.px(10, 9, "Z")                            // feet
})
// steam puffs: 4 stages as one rises and thins out
anim("steam", { w: 7, h: 6, fps: 4 }, frame(`
  .......
  .......
  ...M...
  ..MMm..
  ...m...`), frame(`
  .......
  ..MM...
  .MMMm..
  .MMmm..
  ..mm...`), frame(`
  ..MM...
  .MM.mm.
  M.Mmm.m
  .m.mm..
  ...m...`), frame(`
  ..M....
  ......m
  m..m...
  ....m..`))

// dried herbs hanging from the beam: green sprigs, golden ones, a string of chillies
for (const [i, a, b, d] of [[0, "G", "l", "F"], [1, "y", "Y", "N"]]) {
  sprite("herbs_" + i, { w: 7, h: 12, outline: "k" }, (c) => {
    c.vline(3, 0, 4, "n"); c.rect(2, 4, 3, 2, "D"); c.hline(2, 4, 3, "R")
    for (const [x, y, n] of [[1, 6, 4], [2, 6, 6], [3, 6, 5], [4, 6, 6], [5, 6, 3], [0, 7, 3], [6, 7, 2]]) c.vline(x, y, n, a)
    for (const [x, y] of [[1, 7], [3, 8], [4, 10], [2, 9], [5, 8]]) c.px(x, y, b)
    for (const [x, y] of [[2, 11], [4, 11], [0, 9], [6, 8]]) c.px(x, y, d)
  })
}
sprite("herbs_2", { w: 5, h: 14, outline: "k" }, (c) => {
  c.vline(2, 0, 14, "n")
  for (let i = 0; i < 5; i++) { const y = (2 + i * 2.4) | 0, x = i % 2 ? 3 : 0; c.rect(x, y, 2, 2, "r"); c.px(x, y, "R"); c.px(x + (i % 2 ? 1 : 0), y + 2, "D") }
})

// a cobweb for a top-left corner (flip it for the right)
sprite("cobweb", { w: 12, h: 10 }, (c) => {
  for (const [x, y] of [[11, 0], [10, 4], [7, 7], [3, 9], [0, 9]]) c.line(0, 0, x, y, "q")
  for (const r of [4, 8]) for (let a = 0; a <= 8; a++) {
    const t = (a / 8) * (Math.PI / 2)
    c.px(Math.round(Math.cos(t) * r * 1.2), Math.round(Math.sin(t) * r), "s")
  }
})

// shelf parts: books, jars, bottles, a jug, a little potted plant, a skull
sprite("_bookR", { w: 2, h: 7 }, (c) => { c.rect(0, 0, 2, 7, "r"); c.hline(0, 1, 2, "y"); c.hline(0, 5, 2, "y"); c.vline(1, 0, 7, "D") })
sprite("_bookB", { w: 2, h: 8 }, (c) => { c.rect(0, 0, 2, 8, "u"); c.hline(0, 2, 2, "M"); c.vline(1, 0, 8, "S") })
sprite("_bookG", { w: 3, h: 6 }, (c) => { c.rect(0, 0, 3, 6, "G"); c.hline(0, 1, 3, "Y"); c.vline(2, 0, 6, "F") })
sprite("_bookH", { w: 2, h: 7 }, (c) => { c.rect(0, 0, 2, 7, "h"); c.hline(0, 3, 2, "y"); c.vline(1, 0, 7, "B") })
sprite("_jar", { w: 5, h: 6 }, (c) => { c.rect(1, 0, 3, 1, "W"); c.rect(0, 1, 5, 5, "U"); c.rect(1, 3, 3, 3, "l"); c.px(1, 3, "L"); c.vline(0, 1, 2, "1"); c.vline(4, 1, 5, "u") })
sprite("_jarH", { w: 5, h: 5 }, (c) => { c.rect(1, 0, 3, 1, "n"); c.rect(0, 1, 5, 4, "U"); c.rect(1, 2, 3, 3, "O"); c.px(1, 2, "Y"); c.px(0, 1, "1"); c.vline(4, 1, 4, "u") })
sprite("_bottle", { w: 3, h: 7 }, (c) => { c.px(1, 0, "h"); c.px(1, 1, "u"); c.rect(0, 2, 3, 5, "u"); c.px(0, 3, "U"); c.px(0, 2, "1"); c.vline(2, 3, 4, "S") })
sprite("_jug", { w: 6, h: 6 }, (c) => { c.rect(1, 0, 3, 1, "p"); c.rect(0, 1, 5, 5, "p"); c.vline(4, 1, 5, "P"); c.px(1, 2, "R"); c.px(5, 2, "p"); c.px(5, 3, "P") })
sprite("_sprout", { w: 5, h: 7 }, (c) => { c.px(2, 0, "l"); c.px(1, 1, "G"); c.px(3, 1, "l"); c.px(0, 2, "G"); c.px(4, 2, "G"); c.px(2, 2, "G"); c.rect(1, 3, 3, 1, "R"); c.rect(1, 4, 3, 3, "p"); c.vline(3, 4, 3, "P") })
sprite("_skull", { w: 5, h: 5 }, (c) => { c.rect(0, 0, 5, 3, "M"); c.rect(1, 3, 3, 2, "M"); c.px(1, 1, "X"); c.px(3, 1, "X"); c.px(2, 3, "n"); c.vline(4, 0, 3, "n") })
// the high shelf over the window: board on two brackets, books leaning, jars, a jug, a sprout
// Both shelves have 3 frames: at rest, and two jiggles for the rumble (the jars, bottles and pots hop
// 1 px up or slide 1 px sideways, out of step with each other; the books and the board stay put).
function jig(c, items) {
  const j = c.frame
  items.forEach(([name, x, y], i) => {
    const a = (i + j) % 2
    c.stamp(name, x + (j && !a ? (i % 4 < 2 ? 1 : -1) : 0), y - (j && a ? 1 : 0))
  })
}
anim("shelf_hi", { w: 44, h: 13, frames: 3, outline: "k" }, (c) => {
  c.rect(0, 8, 44, 2, "w"); c.hline(0, 8, 44, "v"); c.hline(0, 9, 44, "W")
  for (const x of [4, 38]) { c.rect(x, 10, 2, 3, "W"); c.px(x + (x < 20 ? 2 : -1), 10, "W") }
  c.stamp("_bookR", 2, 1); c.stamp("_bookB", 4, 0); c.stamp("_bookH", 6, 1); c.stamp("_bookG", 8, 2)
  c.line(11, 7, 13, 2, "n", 2); c.px(11, 7, "D"); c.px(12, 7, "D")      // one leaning
  jig(c, [["_jar", 17, 2], ["_jarH", 23, 3], ["_bottle", 29, 1], ["_jug", 33, 2], ["_sprout", 39, 1]])
})
// the low shelf under the weapon rack
anim("shelf_lo", { w: 46, h: 12, frames: 3, outline: "k" }, (c) => {
  c.rect(0, 8, 46, 2, "w"); c.hline(0, 8, 46, "v"); c.hline(0, 9, 46, "W")
  for (const x of [4, 40]) c.rect(x, 10, 2, 2, "W")
  c.stamp("_bookG", 21, 2); c.stamp("_bookR", 24, 1); c.stamp("_bookB", 26, 0); c.stamp("_bookH", 28, 1); c.stamp("_bookR", 30, 1)
  jig(c, [["_jug", 1, 2], ["_skull", 8, 3], ["_jarH", 14, 3], ["_bottle", 34, 1], ["_jar", 39, 2]])
})
// a tall candle in a brass dish (for the mantel and the sill)
sprite("taper", { outline: "k" }, `
  .M.
  .M.
  .m.
  .M.
  .m.
  yYy`)

// more for the window view: far mountains, a small cloud, a windmill (2 frames), a bird (2 frames)
sprite("bd_mtn", { w: 64, h: 14 }, (c) => {
  const T = Math.PI * 2 / 64
  for (let x = 0; x < 64; x++) {
    const h = Math.round(5 + 3 * Math.sin(x * T * 2 + 0.5) + 2 * Math.abs(Math.sin(x * T * 3.5)))
    c.vline(x, h, 14 - h, "5")
    if (h < 6) c.px(x, h, "1")
  }
})
sprite("bd_cloud2", { w: 11, h: 4 }, `
  ...111.....
  .11111111..
  11111111111
  .UUUUUUUU..`)
anim("bd_mill", { w: 9, h: 11, frames: 2 }, (c) => {
  c.rect(3, 4, 3, 7, "M"); c.px(4, 3, "D"); c.rect(3, 3, 3, 1, "D"); c.px(4, 9, "B"); c.px(4, 10, "B")
  if (c.frame === 0) { c.line(4, 4, 0, 0, "W"); c.line(4, 4, 8, 0, "W"); c.line(4, 4, 0, 8, "W"); c.line(4, 4, 8, 8, "W") }
  else { c.vline(4, 0, 9, "W"); c.hline(0, 4, 9, "W") }
  c.px(4, 4, "k")
})
anim("bd_bird", { w: 3, h: 2, frames: 2 }, frame(`
  k.k
  .k.`), frame(`
  ...
  kkk`))

// ---------------------------------------------------------------------------------------------
// the pitched roof (an A-frame seen from inside): rafters, ridge beam end, chimney top, attic window
// ---------------------------------------------------------------------------------------------
// rafter: the left one, from the eave (bottom-left) up to the ridge at a clean 1:2; flip it for the right.
// Its top edge lies in the roof plane, it hangs 6 px below it.
sprite("rafter", { w: 76, h: 44 }, (c) => {
  for (let x = 0; x < 76; x++) {
    const y = 38 - (x >> 1)
    c.vline(x, y, 6, "W"); c.px(x, y, "T"); c.px(x, y + 1, "w"); c.px(x, y + 4, "T"); c.px(x, y + 5, "k")
  }
  // grain: short strokes that climb with the timber
  for (const [x0, n, r] of [[6, 6, 2], [20, 4, 3], [33, 6, 2], [47, 4, 3], [58, 6, 2], [69, 4, 3]]) for (let x = x0; x < x0 + n; x++) c.px(x, 38 - (x0 >> 1) + r, "T")
})
// the ridge beam's cut end (end grain) at the open front
sprite("ridge_end", { w: 8, h: 8 }, (c) => {
  c.rect(0, 0, 8, 8, "k"); c.rect(1, 1, 6, 6, "w"); c.hline(1, 1, 6, "v"); c.vline(6, 1, 6, "W"); c.hline(1, 6, 6, "W")
  c.box(2, 3, 3, 3, "W"); c.px(3, 4, "T")
})
// the chimney breast going on up through the gable, cut along the roof (placed with its left edge at x = -70)
sprite("chimney", { w: 28, h: 17 }, (c) => {
  stones(c, 1, 0, 26, 17, 5)
  c.vline(1, 0, 17, "q"); c.vline(26, 0, 17, "S"); c.vline(0, 0, 17, "k"); c.vline(27, 0, 17, "k")
  for (let x = 0; x < 28; x++) { const keep = Math.floor((6 + x) / 2); c.vline(x, 0, 17 - keep, "_") }
})
// round attic window in the gable: a wooden ring, a dark reveal, a cross of glazing bars; the panes are holes
sprite("attic", { w: 20, h: 20 }, (c) => {
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
    const d = Math.hypot(x - 9.5, y - 9.5)
    if (d > 10.2) continue
    c.px(x, y, d > 9.2 ? "k" : d > 7.1 ? (x + y < 15 ? "v" : x + y > 24 ? "W" : "w") : d > 6.1 ? "T" : "_")
  }
  c.rect(9, 4, 2, 12, "w"); c.vline(10, 4, 12, "W")
  c.rect(4, 9, 12, 2, "w"); c.hline(4, 10, 12, "W")
  c.px(9, 9, "v")
})

sheet("house", [
  "skirting", "beam", "post", "rafter", "ridge_end", "chimney", "attic", "fireplace", "fire", "firemid", "firelow", "dust_*", "puff", "pebble_*", "bed", "table", "stool", "barrel", "rug", "fern", "flowerpot", "vine",
  "lantern_*", "candle", "flame", "taper", "window", "rod", "curtain", "seat", "pillow", "lightpatch", "dot_*", "bd_*",
  "rack", "w_*", "stand", "stand_*", "shelf_hi", "shelf_lo", "charm_*", "cat", "cattail", "clock", "hhand", "mhand", "pendulum",
  "pot", "steam", "herbs_*", "cobweb", "mug", "books", "picture", "logs", "door", "shadow", "shadow_s",
], { pad: 2 })

// contact sheet: the back wall roughly as the game lays it out, for a quick look
scene("house_contact", { w: 152, h: 100, bg: "f" },
  pattern("wall", 0, 0, 152, 72), pattern("floor", 0, 72, 152, 28), pattern("skirting", 0, 68, 152, 4),
  stamp("fireplace", 2, 2), stamp("fire", 12, 50), stamp("pot", 26, 62), stamp("steam", 28, 52),
  stamp("charm_clover", 6, 26), stamp("charm_feather", 14, 24), stamp("taper", 24, 30), stamp("flame", 24, 26),
  stamp("clock", 39, 12), stamp("pendulum", 43, 30), stamp("hhand", 43, 17), stamp("mhand", 42, 16),
  stamp("shelf_hi", 56, 6), stamp("rod", 54, 18), stamp("window", 56, 20), stamp("curtain", 55, 20), stamp("curtain", 99, 20, { flip: "x" }),
  stamp("seat", 57, 58), stamp("cat", 62, 49), stamp("cattail", 80, 54), stamp("pillow", 92, 52),
  stamp("rack", 102, 10), stamp("w_sword", 105, 13), stamp("w_axe", 114, 12), stamp("w_bow", 142, 13), stamp("shelf_lo", 104, 34),
  stamp("herbs_0", 30, 0), stamp("herbs_1", 20, 0), stamp("herbs_2", 38, 0), stamp("cobweb", 0, 0),
  stamp("lantern_on", 50, 0), stamp("rug", 40, 74), stamp("stand_vest", 120, 72), stamp("stand_gel", 134, 72))
