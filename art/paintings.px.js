// Red Rumble zone "paintings": 192x96 landscapes shown in the black-screen zone transition, where the
// hero walks out of one painting into the next. The frame is CSS; these are only the picture.
// Build with `node art/build-paintings.mjs` (or: npm run paintings) -> public/ui/paintings/<zone>.png
//
// Shared layout (keep it, the transition relies on it):
//   y  0..~60  sky        y ~56..80  far / mid layers (horizon around the lower third)
//   y 80..95   ground strip, flat, full width: grass rows 80..82, path 83..92 (rims on 83 and 92),
//              front edge 93..95. The hero (~20 px) walks left -> right with his feet around y 89.
// Every zone section sets its own pal() (colours copied from that zone's art file), so keys are
// reused from section to section.

const W = 192, H = 96, GY = 80, PY = 83, PB = 92

// tiny deterministic RNG so every painting rebuilds identically
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// silhouette band: top edge y = f(x), filled down to `bottom`. Left-facing (rising) slopes get the
// `lit` key on their top pixel, right-facing (falling) ones `dim`; light comes from the top-left.
function ridge(c, key, bottom, f, lit, dim) {
  for (let x = 0; x < W; x++) {
    const t = Math.round(f(x)), n = Math.round(f(x + 1)), p = Math.round(f(x - 1))
    c.vline(x, t, bottom - t, key)
    if (lit && (n < t || p > t)) c.px(x, t, lit)
    else if (dim && (n > t || p < t)) c.px(x, t, dim)
  }
}

// flat-bottomed pixel cloud: lobes of `a`, underside `b`, a shadow row `s`
function cloud(c, x, y, w, a, b, s) {
  const r = rng(x * 31 + y)
  const h = Math.max(4, Math.round(w / 4))
  c.rect(x, y + h - 2, w, 2, b)
  for (let lx = x + 2; lx < x + w - 2; lx += 3 + Math.floor(r() * 3)) {
    const rr = 2 + Math.floor(r() * (h - 1))
    c.circ(lx, y + h - 2 - Math.floor(rr * 0.6), rr, a)
  }
  c.hline(x + 1, y + h, w - 2, s)
  c.rect(x, y + h - 1, w, 1, b)
}

// the shared ground strip (rows 80..95): same rows in every painting so the walk lines up.
// k = { g: ground, d: ground dark, l: ground light, p: path, r: path rim, s: path streak, q: path dark }
function strip(c, k, seed) {
  const r = rng(seed)
  c.rect(0, GY, W, H - GY, k.g)
  c.rect(0, PY, W, PB - PY + 1, k.p)
  c.hline(0, PY, W, k.r)
  c.hline(0, PB, W, k.r)
  // ragged path edges: the ground bites into the rim here and there, in 2-4 px runs
  for (let x = 0; x < W; x += 5 + Math.floor(r() * 9)) c.hline(x, PY, 2 + Math.floor(r() * 3), k.g)
  for (let x = 3; x < W; x += 6 + Math.floor(r() * 9)) c.hline(x, PB, 2 + Math.floor(r() * 3), k.g)
  // worn light streaks along the walking line + a few darker pits
  for (let i = 0; i < 16; i++) c.hline(Math.floor(r() * (W - 8)), 85 + Math.floor(r() * 6), 3 + Math.floor(r() * 6), k.s)
  for (let i = 0; i < 9; i++) { const x = Math.floor(r() * (W - 3)), y = 85 + Math.floor(r() * 6); c.hline(x, y, 2, k.q); c.px(x, y - 1, k.s) }
  // front edge: darker band with tufts
  c.rect(0, 94, W, 2, k.d)
  for (let x = 1; x < W; x += 3 + Math.floor(r() * 5)) { c.px(x, 93, k.d); if (r() < 0.5) c.px(x + 1, 93, k.l) }
  // back edge (rows 80..82): light tufts poking up
  for (let x = 2; x < W; x += 4 + Math.floor(r() * 6)) { c.px(x, 81, k.l); c.px(x, 82, k.d) }
}

// =============================================================================================
// 1. PLAINS: rolling green plains, a dirt road, a far windmill, fences, hay, bright sky
// =============================================================================================
pal({
  k: "#30160d", o: "#1f4030",
  F: "#2a6a48", f: "#43984a", l: "#7cc653", L: "#b6e06c",
  a: "#7cc45a", A: "#66b050", b: "#98d568", B: "#72bb55", S: "#58a04a",
  T: "#5a3324", t: "#7d4a30", u: "#a2683f",
  W: "#8a5a36", w: "#b9824e", v: "#dba86a",
  Y: "#c48a2a", y: "#ecc04a", z: "#f8e07a",
  p: "#f7f1e3", P: "#d9cdb8", c: "#f0b63a",
  M: "#f7e6cc", m: "#ecd0ad", n: "#cfa684",
  D: "#6f2b25", d: "#96392f", e: "#b8523f",
  x: "#3a2a3a",
  E: "#a57a4a", g: "#bd9058", G: "#d4aa72",
  1: "#ffffff", 2: "#d9ecfb", 3: "#b4d6f2",
  4: "#4f9fe0", 5: "#69b3ea", 6: "#8cc9f2", 7: "#b3defa", 8: "#d8f0fc",
  h: "#a8d7c4", H: "#8ccb92", i: "#74b77a",
})

// a far windmill, ~17 px tall: plaster tower, red cap, four lattice sails
sprite("_mill", { w: 17, h: 21 },
  line(2, 1, 14, 13, "W"), line(14, 1, 2, 13, "W"),
  line(3, 1, 6, 4, "p"), line(13, 1, 10, 4, "p"), line(3, 13, 6, 10, "P"), line(13, 13, 10, 10, "P"),
  poly([5, 21, 6, 8, 11, 8, 12, 21], "M"), poly([9, 8, 11, 8, 12, 21, 10, 21], "m"),
  poly([5, 9, 8, 5, 9, 5, 12, 9], "d"), poly([9, 5, 12, 9, 10, 9], "D"), hline(5, 9, 7, "D"),
  line(2, 1, 14, 13, "W"), line(14, 1, 2, 13, "W"), px(8, 7, "x"),
  rect(7, 17, 3, 4, "x"), px(8, 12, "x"), px(8, 13, "x"))

// round hay bale, seen from the side: spiral face on the left
sprite("_bale", { w: 12, h: 9, outline: "k" }, `
  ...yyyyyy...
  .yyzzzzyyyy.
  yyzyyyyzyyYY
  yzyYYYyyzyYY
  yzyYzYyyzyYY
  yzyyYyyzyyYY
  yyzyyyzyyyYY
  .yyzzzyyyYY.
  ...yyyYYY...`)

// fence: posts + two rails, broken into a few runs
function fence(c, x0, x1, y) {
  for (let x = x0; x <= x1; x += 9) {
    c.rect(x, y, 2, 9, "w"); c.vline(x + 1, y, 9, "W"); c.px(x, y, "v")
  }
  c.hline(x0, y + 2, x1 - x0 + 2, "v"); c.hline(x0, y + 3, x1 - x0 + 2, "W")
  c.hline(x0, y + 5, x1 - x0 + 2, "v"); c.hline(x0, y + 6, x1 - x0 + 2, "W")
}

scene("plains", { w: W, h: H, bg: "4" },
  grad(0, 0, W, 68, "45678", "v", 0.5),
  (c) => {
    cloud(c, 14, 10, 30, "1", "2", "3")
    cloud(c, 70, 4, 18, "1", "2", "3")
    cloud(c, 118, 14, 36, "1", "2", "3")
    cloud(c, 170, 6, 16, "1", "2", "3")
    // far hills (haze), the windmill sits on the far ridge
    ridge(c, "h", GY, (x) => 57 + 3 * Math.sin(x / 21) + 2 * Math.sin(x / 8 + 1), "8")
  },
  stamp("_mill", 140, 39),
  (c) => {
    ridge(c, "H", GY, (x) => 64 + 3 * Math.sin(x / 27 + 2) + 1.5 * Math.sin(x / 11), "h", "i")
    ridge(c, "i", GY, (x) => 69 + 2.5 * Math.sin(x / 19 + 4), "H")
    // near meadow
    ridge(c, "a", GY, (x) => 73 + 1.5 * Math.sin(x / 33 + 1), "b", "A")
    // tilled field rows on the middle hill (left), following its slope
    for (let i = 0; i < 4; i++) c.line(8 + i * 7, 70, 20 + i * 9, 66, "B")
    // dotted yellow flowers in the meadow
    const r = rng(11)
    for (let i = 0; i < 14; i++) { const x = Math.floor(r() * W), y = 75 + Math.floor(r() * 4); c.px(x, y, i % 3 ? "c" : "p") }
  },
  (c) => fence(c, 96, 186, 70),
  stamp("_bale", 22, 69), stamp("_bale", 38, 71),
  (c) => {
    // haystack cone in the middle distance
    c.poly([66, 72, 71, 63, 73, 63, 78, 72], "y"); c.poly([72, 63, 73, 63, 78, 72, 74, 72], "Y"); c.line(70, 66, 68, 70, "z")
    c.hline(65, 72, 14, "S")
    c.hline(21, 80, 15, "S"); c.hline(37, 82, 13, "S")
  },
  (c) => strip(c, { g: "a", d: "A", l: "b", p: "g", r: "E", s: "G", q: "E" }, 101),
  (c) => {
    // wheel ruts along the road
    for (let x = 0; x < W; x += 1) { if ((x * 7) % 23 < 15) c.px(x, 86, "E"); if ((x * 5 + 9) % 29 < 19) c.px(x, 90, "E") }
    // grass blades and a flower on the front edge
    for (const x of [12, 47, 88, 131, 170]) { c.vline(x, 92, 2, "B"); c.px(x + 1, 93, "b") }
    c.px(60, 93, "p"); c.px(150, 93, "c")
  })

// =============================================================================================
// 2. FOREST (Whisper Forest): tall dark trees, closed canopy, light shafts, ferns, mushrooms
// =============================================================================================
pal({
  k: "#30160d", o: "#143a32",
  F: "#1d5a4b", f: "#2f8048", l: "#5aab4c", L: "#b4d85e",
  N: "#17463f", n: "#235f4a", j: "#3a8852", J: "#84c264",
  a: "#468b50", A: "#3a7549", b: "#5ca156", B: "#40814c", S: "#2f6655",
  T: "#4a2a22", t: "#6b3f2c", u: "#8f5a3a", U: "#b9844e",
  m: "#4f9a48", M: "#8fc957",
  E: "#6a4c36", g: "#876544", G: "#a5835a",
  y: "#c98a34", Y: "#a8602a", z: "#e3b550",
  D: "#8e2a2a", d: "#c8463a", e: "#ea7a5e",
  V: "#4e3484", v: "#7d55c0", w: "#a98be8",
  p: "#f4e3c1", P: "#cdb592",
  4: "#ffe08c", 5: "#fff0b4",
  1: "#fff2d6", 2: "#e9dcff",
  I: "#3d7d6c", 6: "#5c9c7e", h: "#2c6660", H: "#22524f", i: "#183c3c",
})
ramps("iHhI6", "TtuU", "FflL", "NnjJ", "AaBb", "EgG")

// tree trunk with roots: dark outline, lit left edge
function trunk(c, x, w, top, bottom, lit, base, dark) {
  c.rect(x, top, w, bottom - top, base)
  c.vline(x + 1, top, bottom - top, lit)
  c.vline(x + w - 2, top, bottom - top, dark)
  c.vline(x, top, bottom - top, "k"); c.vline(x + w - 1, top, bottom - top, "k")
  // root flare
  c.poly([x - 3, bottom + 1, x, bottom - 4, x + w, bottom - 4, x + w + 3, bottom + 1], base)
  c.line(x - 3, bottom, x, bottom - 4, "k"); c.line(x + w + 2, bottom, x + w - 1, bottom - 4, "k")
  c.line(x - 2, bottom, x + 1, bottom - 3, lit)
  // bark furrows
  for (let y = top + 3; y < bottom - 6; y += 7) { c.vline(x + 2 + ((y >> 2) % Math.max(1, w - 4)), y, 3, dark) }
}

sprite("_fern", { w: 11, h: 6 }, `
  ..j.....j..
  .jnj...jnj.
  j.n.j.j.n.j
  ..nn.n.nn..
  ...nnnnn...
  ....ooo....`)
sprite("_shroom", { w: 5, h: 5, outline: "k" }, `
  .ddd.
  d1dd1
  DdDdD
  ..p..
  ..P..`)
sprite("_shroomv", { base: "_shroom", swap: { d: "v", D: "V", 1: "2" } })

scene("forest", { w: W, h: H, bg: "i" },
  // the deep: hazy glow at the end of the path, darker up into the canopy
  grad(0, 0, W, 80, "iiHhI", "v", 0.5),
  (c) => {
    // far trunks in haze, then nearer ones
    const r = rng(5)
    for (let x = 2; x < W; x += 7 + Math.floor(r() * 6)) c.rect(x, 0, 2 + Math.floor(r() * 2), 80, "h")
    for (let x = 6; x < W; x += 15 + Math.floor(r() * 10)) { const w = 3 + Math.floor(r() * 3); c.rect(x, 0, w, 80, "H"); c.vline(x, 0, 80, "h") }
    // mid-ground bushes along the horizon line
    ridge(c, "H", GY, (x) => 72 + 2 * Math.sin(x / 9) + 1.5 * Math.sin(x / 4 + 2), "h")
    ridge(c, "S", GY, (x) => 76 + 1.5 * Math.sin(x / 13 + 1), "A")
  },
  // light shafts slanting down from canopy gaps (top-left light)
  layer("shafts", { light: true, density: 0.5 },
    poly([40, 0, 50, 0, 78, 80, 64, 80], "k"), poly([112, 0, 118, 0, 140, 80, 130, 80], "k"), poly([160, 0, 164, 0, 182, 80, 176, 80], "k")),
  layer("shaftcore", { light: true, density: 0.25 },
    poly([43, 0, 47, 0, 73, 80, 67, 80], "k"), poly([114, 0, 116, 0, 137, 80, 133, 80], "k")),
  (c) => {
    // big near trunks
    trunk(c, 16, 9, 0, 80, "u", "t", "T")
    trunk(c, 92, 7, 0, 79, "u", "t", "T")
    trunk(c, 150, 11, 0, 81, "u", "t", "T")
    // moss on the trunks' lit side
    c.vline(17, 50, 12, "m"); c.vline(17, 66, 4, "M"); c.vline(151, 58, 10, "m"); c.px(151, 57, "M")
  },
  (c) => {
    // closed canopy: leafy lobes across the top, shadowed underside
    const r = rng(9)
    c.rect(0, 0, W, 10, "N")
    for (let x = -4; x < W + 4; x += 6 + Math.floor(r() * 5)) {
      const y = 6 + Math.floor(r() * 10), rr = 4 + Math.floor(r() * 4)
      c.circ(x, y, rr, "F")
      c.circ(x - 1, y - 2, rr - 2, "f")
      c.px(x - 2, y - rr + 1, "l"); c.px(x - 3, y - rr + 2, "l")
    }
    for (let x = 0; x < W; x += 3 + Math.floor(r() * 4)) c.vline(x, 14 + Math.floor(r() * 6), 2, "N")
    // a few hanging vines
    for (const [x, len] of [[34, 18], [60, 10], [124, 22], [178, 14]]) { c.vline(x, 12, len, "n"); c.px(x, 12 + len, "j"); c.px(x - 1, 14 + (len >> 1), "j") }
  },
  stamp("_fern", 2, 74), stamp("_fern", 54, 75), stamp("_fern", 104, 74, { flip: "x" }), stamp("_fern", 170, 75),
  (c) => strip(c, { g: "a", d: "A", l: "b", p: "g", r: "E", s: "G", q: "E" }, 202),
  (c) => {
    // leaf litter on the path
    for (const [x, y, k] of [[20, 87, "y"], [41, 89, "Y"], [77, 86, "z"], [99, 90, "y"], [128, 87, "Y"], [163, 89, "y"], [185, 86, "z"]]) { c.px(x, y, k); c.px(x + 1, y, k) }
  },
  stamp("_shroom", 30, 75), stamp("_shroom", 36, 77), stamp("_shroomv", 140, 76), stamp("_shroom", 184, 76),
  glow("12", { r: 2, strength: 0.4 }))

// =============================================================================================
// 3. DESERT (Sunscorch Desert): dunes, cacti, broken stone pillars, a hot pale sky
// =============================================================================================
pal({
  k: "#30160d", o: "#1f3b30",
  a: "#e6b25c", A: "#c98e45", b: "#f5d38c", B: "#dba152", S: "#b07a5c",
  g: "#c28848", G: "#d59f5c", E: "#9c6636",
  T: "#6e3f30", t: "#a8694a", u: "#d39a68", U: "#eec894", Z: "#fbe4b6",
  r: "#b8573c", R: "#7c3428", p: "#dd7f55",
  N: "#2c5446", n: "#4b7f5a", j: "#77a86a", J: "#b2d08c", c: "#fff1cf",
  f: "#e84e6a", F: "#ff9bb0", y: "#ffd24a",
  q: "#f6ecd6", Q: "#cfc0a0", m: "#9b8a70",
  P: "#f3d6aa", V: "#d6ae98", Y: "#f8e2b8", z: "#c89c88",
  w: "#ecbd76", M: "#cc9264", C: "#cf9550",
  5: "#fff3cf", 6: "#ffe2a4",
  7: "#a6d8f5", 8: "#c4e6f6", 9: "#d8f0fc", 0: "#fffaf0",
})

// saguaro: write it whole (arms differ), outline does the rest
sprite("_saguaro", { outline: "k" }, `
  ....jn....
  ....jnN...
  ....jnN...
  ....jnN.nN
  jn..jnN.nN
  jn..jnN.nN
  jnN.jnN.nN
  jnnnjnNnnN
  .nnnjnNNN.
  ....jnN...
  ....jnN...
  ....jnN...
  ....jnN...
  ....jnN...
  ....jnN...`)
sprite("_cactlet", { outline: "k" }, `
  .jn.
  jjnN
  jjnN
  jjnN
  .nN.`)

// sandstone column drum, lit left
function column(c, x, w, top, bottom, broken) {
  // broken columns get a jagged top: each pixel column starts a little lower
  const steps = broken ? [0, 1, 1, 3, 4, 2, 5, 6, 6, 7] : [0]
  const d = (i) => steps[i % steps.length]
  const col = (i, k) => c.vline(x + i, top + d(i), bottom - top - d(i), k)
  for (let i = 0; i < w; i++) col(i, "u")
  col(0, "U"); col(1, "Z"); col(3, "U"); col(w - 2, "t"); col(w - 1, "T")
  if (w > 7) col(w - 4, "t")
  for (let y = top + 6; y < bottom - 2; y += 7) for (let i = 0; i < w; i++) if (y > top + d(i) + 1) { c.px(x + i, y, "t"); if (i && i < w - 1) c.px(x + i, y + 1, "U") }
  if (broken) {
    for (let i = 0; i < w; i++) c.px(x + i, top + d(i), i < 2 ? "Z" : "U")
  } else {
    // capital + abacus
    c.rect(x - 2, top - 3, w + 4, 3, "u"); c.hline(x - 2, top - 3, w + 4, "Z"); c.hline(x - 2, top - 1, w + 4, "t")
    c.vline(x - 2, top - 3, 3, "U"); c.vline(x + w + 1, top - 3, 3, "T")
  }
  // plinth
  c.rect(x - 1, bottom - 2, w + 2, 2, "t"); c.hline(x - 1, bottom - 2, w + 2, "U")
}

scene("desert", { w: W, h: H, bg: "7" },
  grad(0, 0, W, 64, "78950", "v", 0.6),
  (c) => {
    // the sun, white-hot, high on the left
    c.circ(30, 14, 7, "5"); c.circ(30, 14, 5, "0")
    // heat haze rows near the horizon
    for (let x = 0; x < W; x += 9) c.hline(x, 52 + ((x / 9) % 3), 4, "6")
    // far dunes + a pyramid
    ridge(c, "P", GY, (x) => 58 + 3 * Math.sin(x / 26 + 1) + 1.5 * Math.sin(x / 10), "Y", "V")
    c.poly([58, 60, 72, 45, 86, 60], "Y"); c.poly([72, 45, 86, 60, 72, 60], "z")
    c.poly([96, 61, 102, 55, 108, 61], "Y"); c.poly([102, 55, 108, 61, 102, 61], "z")
    ridge(c, "w", GY, (x) => 64 + 4 * Math.sin(x / 31 + 3) + Math.sin(x / 7), "b", "M")
    ridge(c, "a", GY, (x) => 71 + 2.5 * Math.sin(x / 23 + 0.5), "b", "C")
    // wind ripples on the near dunes, following the slope
    for (let x = 4; x < W; x += 11) { const y = Math.round(74 + 2.5 * Math.sin(x / 23 + 0.5)); c.hline(x, y, 4, "B") }
  },
  (c) => {
    // ruins: a standing column, a broken one, a fallen drum
    column(c, 118, 9, 40, 79, false)
    // a lintel stub still resting on the capital, snapped off on the right
    c.rect(114, 34, 11, 3, "u"); c.hline(114, 34, 11, "Z"); c.hline(114, 36, 11, "t"); c.vline(114, 34, 3, "U")
    c.px(125, 35, "u"); c.px(125, 36, "t")
    column(c, 142, 9, 60, 79, true)
    // fallen drum lying on its side
    c.rect(156, 72, 12, 7, "u"); c.hline(156, 72, 12, "Z"); c.hline(156, 73, 12, "U"); c.hline(156, 78, 12, "t")
    c.ellipse(168, 75, 2, 3, "U"); c.px(168, 75, "u"); c.vline(155, 72, 7, "T")
    // sand drifted against the bases + shadows
    c.hline(114, 79, 18, "S"); c.hline(139, 79, 15, "S"); c.hline(155, 79, 14, "S")
    c.poly([116, 79, 119, 76, 121, 79], "a"); c.poly([150, 79, 152, 76, 155, 79], "a")
  },
  stamp("_saguaro", 34, 60), stamp("_cactlet", 70, 73), stamp("_cactlet", 180, 73),
  (c) => { c.hline(36, 77, 9, "S"); c.hline(70, 79, 6, "S") },
  (c) => strip(c, { g: "a", d: "A", l: "b", p: "g", r: "E", s: "G", q: "E" }, 303),
  (c) => {
    // a bleached skull-ish bone by the path, a desert flower
    c.hline(96, 93, 3, "q"); c.px(99, 93, "Q"); c.px(60, 81, "f"); c.px(60, 82, "j")
  })

// =============================================================================================
// 4. SNOW (Snowpeak): snowy peaks, snowy pines, an icy path, cold blue sky
// =============================================================================================
pal({
  k: "#30160d",
  w: "#ffffff", s: "#f2f7fd", a: "#dfe9f6", A: "#c3d4ec", d: "#9cb2dc", D: "#7086c0", S: "#a9bde0",
  p: "#cdd9ea", P: "#afc0db", q: "#e8eff8",
  T: "#2c3248", t: "#4a5470", u: "#6c7a96", U: "#98a6be",
  N: "#173a35", n: "#245a4a", j: "#3a7c5c", J: "#62a274",
  I: "#2a4f96", i: "#3f86cc", c: "#7cccec", C: "#bdeefa",
  F: "#eaf1fb", E: "#c8d6ee", H: "#d4e1f4", L: "#94acd8",
  1: "#c8fbff",
  3: "#2f5a96", 4: "#3f74b8", 6: "#4f8fd0", 7: "#7cb0e4", 9: "#a6d0ee",
})

// snowy pine: tiers of needles, snow resting on each tier's upper-left
sprite("_pine", { outline: "k" }, `
  ......s.......
  .....sns......
  ....ssnnn.....
  ....snjnnN....
  ...sssnjnn....
  ..ssjjnnnnN...
  ....sjnnnN....
  ...ssjjnnnN...
  ..ssjjnnnnNN..
  .sssjnnnnnnNN.
  ...ssjnnnnN...
  ..ssjjnnnnnN..
  .ssjjnnnnnnNN.
  sssjjnnnnnnnNN
  ......tt......
  ......tT......`)
sprite("_pine_s", { outline: "k" }, `
  ...s....
  ..sns...
  .ssjnN..
  ..sjnN..
  .ssjnnN.
  ssjjnnNN
  ...tT...`)

scene("snow", { w: W, h: H, bg: "3" },
  grad(0, 0, W, 66, "34679", "v", 0.6),
  (c) => {
    // far peaks: lit left faces, shaded right faces, ice-blue rock showing
    // a pale far range first
    ridge(c, "H", 66, (x) => 46 + Math.abs(((x + 10) % 28) - 14) * 0.9 + 2 * Math.sin(x / 5), "F", "L")
    // main peaks: slate rock below a snow cap with a ragged snowline; lit left of the crest line
    const peaks = [[22, 22, 32], [64, 12, 40], [110, 28, 28], [150, 16, 38], [190, 28, 26]]
    for (const [px, py, hw] of peaks) {
      const B = 66, slope = (B - py) / hw
      for (let x = px - hw; x <= px + hw; x++) {
        const t = Math.round(py + Math.abs(x - px) * slope)
        const zig = [0, 1, 1, 2, 1, 0, 0, -1, 0, 1, 3, 2, 1, 0, 0, 1][(x * 5 + (x >> 2)) & 15]
        const sl = Math.round(py + (B - py) * 0.55 + zig + 3.5 * Math.sin(x / 3.1 + px) + 2 * Math.sin(x / 7 + py))
        for (let y = t; y < B; y++) {
          const shaded = x > px + (y - py) * 0.25 / slope
          c.px(x, y, y < sl ? (shaded ? "E" : "F") : (shaded ? "t" : "u"))
        }
        if (t < sl) c.px(x, t, x <= px ? "w" : "E")
      }
      // crest line + a couple of rock ribs breaking through the snow
      c.line(px, py, px + Math.round(hw * 0.25), B, "L")
      c.line(px - 5, py + 9, px - 9, py + 16, "U"); c.line(px + 7, py + 8, px + 11, py + 15, "t")
    }
    ridge(c, "H", GY, (x) => 62 + 3 * Math.sin(x / 17 + 2) + 1.5 * Math.sin(x / 6), "F", "L")
    ridge(c, "a", GY, (x) => 70 + 2 * Math.sin(x / 25 + 1), "s", "A")
    // distant pines along the middle slope
    for (let x = 6; x < W; x += 13) { const y = Math.round(62 + 3 * Math.sin(x / 17 + 2) + 1.5 * Math.sin(x / 6)); c.vline(x, y - 4, 4, "n"); c.px(x - 1, y - 1, "n"); c.px(x + 1, y - 1, "N"); c.px(x, y - 5, "s") }
  },
  stamp("_pine", 10, 58), stamp("_pine_s", 30, 67), stamp("_pine", 128, 56), stamp("_pine_s", 148, 66), stamp("_pine_s", 176, 68),
  (c) => { c.hline(10, 74, 16, "S"); c.hline(129, 72, 16, "S"); c.hline(31, 74, 9, "S"); c.hline(149, 73, 9, "S"); c.hline(177, 75, 9, "S") },
  (c) => strip(c, { g: "a", d: "A", l: "s", p: "p", r: "P", s: "q", q: "P" }, 404),
  (c) => {
    // icy patches on the path: pale ice with a glint
    for (const [x, w] of [[24, 14], [86, 10], [140, 18]]) {
      c.rect(x, 86, w, 3, "C"); c.hline(x + 1, 85, w - 2, "C"); c.hline(x + 1, 89, w - 2, "c")
      c.px(x + 2, 86, "w"); c.px(x + 3, 86, "1")
    }
    // footprints in the snow
    for (let x = 52; x < 80; x += 6) c.px(x, (x / 6) % 2 ? 87 : 89, "P")
  })

// =============================================================================================
// 5. VOLCANO (Ember Volcano): dark rock, lava glow, a smoking volcano, red sky
// =============================================================================================
pal({
  k: "#1e1214",
  n: "#2b1d1a", D: "#3a2622", b: "#4a2f27", B: "#6a4334",   // rock: deep, shadow, base, lit
  R: "#8e2a2a", r: "#c8463a", o: "#e8823a", y: "#f2b63d", l: "#ffe08a",   // lava
  g: "#5a4646", G: "#73605a", E: "#3e2e2e",               // ash path: base, light, rim
  a: "#463232", A: "#352526", e: "#5c4440",                // ash ground
  s: "#4a3a40", S: "#6a5458", m: "#8a7270",                // smoke
  1: "#2a1424", 2: "#4a1a2a", 3: "#7a2430", 4: "#a8382e", 5: "#d0582e",   // sky top -> horizon
  v: "#5a2a32", V: "#7a3a3a",                              // far ridges (red haze)
})

scene("volcano", { w: W, h: H, bg: "1" },
  grad(0, 0, W, 66, "12345", "v", 0.6),
  (c) => {
    // smoke plume billowing up and drifting left
    // a dense column of overlapping puffs: dark body, lighter top-left cap, red-lit underside
    const puffs = []
    const pr = rng(77)
    for (let i = 0; i < 16; i++) {
      const t = i / 15
      const x = Math.round(127 - 12 * t - 46 * t * t), y = Math.round(22 - 18 * Math.sqrt(t))
      const r = Math.round(3 + 4 * Math.sin(Math.PI * Math.min(1, t * 1.3)) + pr() * 2)
      puffs.push([x + Math.round(pr() * 4 - 2), y + Math.round(pr() * 4 - 2), r])
    }
    for (const [x, y, r] of puffs) c.circ(x, y + 1, r, "3")
    for (const [x, y, r] of puffs) c.circ(x, y, r, "s")
    for (const [x, y, r] of puffs) if (r > 3) c.circ(x - 1, y - 1, r - 2, "S")
    for (const [x, y, r] of puffs) if (r > 4) c.circ(x - 2, y - 2, r - 4, "m")
    // underside of the plume lit by the crater
    c.hline(120, 25, 10, "3"); c.px(125, 24, "4")
    // far ridges
    ridge(c, "v", GY, (x) => 60 + 3 * Math.sin(x / 15 + 1) + 2 * Math.sin(x / 6), "V")
    // the volcano: dark cone, lit left flank, crater lip at the top
    c.poly([70, 70, 120, 26, 134, 26, 186, 70], "b")
    c.poly([127, 26, 134, 26, 186, 70, 150, 70], "D")
    c.line(119, 27, 92, 52, "B"); c.line(118, 29, 104, 42, "B")
    c.rect(120, 26, 14, 2, "r"); c.hline(122, 25, 10, "o"); c.hline(124, 25, 5, "y")
    // lava streams down the flanks
    c.line(124, 28, 118, 40, "o"); c.line(118, 40, 120, 48, "r"); c.line(120, 48, 113, 60, "R")
    c.line(130, 28, 138, 38, "o"); c.line(138, 38, 146, 54, "r"); c.line(146, 54, 150, 64, "R")
    c.px(124, 29, "y"); c.px(130, 29, "y"); c.px(123, 30, "y")
    // embers in the air
    for (const [x, y] of [[112, 18], [140, 14], [132, 8], [146, 22], [104, 16]]) c.px(x, y, "o")
    // mid rocks + near ground
    ridge(c, "D", GY, (x) => 68 + 2.5 * Math.sin(x / 12) + 1.5 * Math.sin(x / 5 + 2), "b", "n")
    ridge(c, "a", GY, (x) => 74 + 1.5 * Math.sin(x / 21 + 1), "e", "A")
    // lava pools / cracks glowing in the rock field
    c.hline(30, 72, 7, "r"); c.hline(31, 71, 5, "o"); c.px(33, 71, "y")
    c.line(60, 77, 72, 75, "r"); c.line(72, 75, 80, 77, "R")
    c.line(160, 76, 170, 78, "r")
  },
  (c) => {
    // jagged black rock spires on the left
    c.poly([4, 80, 10, 56, 14, 62, 18, 52, 24, 80], "n"); c.line(10, 57, 6, 74, "D"); c.line(18, 53, 15, 66, "D")
    c.poly([176, 80, 182, 64, 188, 70, 192, 66, 192, 80], "n"); c.line(182, 65, 179, 76, "D")
  },
  (c) => strip(c, { g: "a", d: "A", l: "e", p: "g", r: "E", s: "G", q: "E" }, 505),
  (c) => {
    // lava cracks along the front edge, glowing
    c.line(40, 95, 48, 93, "r"); c.px(44, 94, "o"); c.line(118, 94, 130, 95, "r"); c.px(124, 94, "y")
    c.line(80, 81, 86, 82, "R"); c.px(83, 81, "o")
  },
  glow("ylo", { r: 4, strength: 0.35, bands: 3, where: [100, 22, 60, 60] }),
  glow("o", { r: 2, strength: 0.3, bands: 2, where: [0, 60, W, 36] }))

// =============================================================================================
// 6. RIFT (The Red Rift): cracked red rock, black basalt columns, a sunk ruin, glowing cracks, an
//    ash sky, and the colossal red mountain that sleeps at the end of the land (art/rift.px.js)
// =============================================================================================
pal({
  k: "#30160d",
  a: "#8a4438", A: "#733630", b: "#a35846", d: "#552628",   // red rock ground: base, shade, light, fissure
  p: "#4a3f48", P: "#3a3038", q: "#5e525a", E: "#2c242c",   // basalt path: base, joint, light, rim
  T: "#17141f", t: "#262231", u: "#3a3548", U: "#56506a",   // basalt columns
  W: "#6a5a58", v: "#94807a", V: "#bca89c", Y: "#dccdbc",   // ruin stone
  R: "#8e1f1c", r: "#d23a1e", o: "#f2701e", y: "#ffa82a", l: "#ffd95a",   // lava
  3: "#b25c4c", 4: "#944640", 8: "#783638", 9: "#5a2834", 0: "#c8805e",   // the mountain
  H: "#c07a5e", J: "#a2604e", M: "#8e4640", N: "#6c3238",   // far ridges
  c: "#5a4248", C: "#7a5a5a",                               // ash clouds
  1: "#7d5560", 2: "#a86a5c", 5: "#cc8656", 6: "#e6a45c", 7: "#f2c078",   // sky top -> horizon
  e: "#ff9c8a",                                             // the mountain's eyes
})

scene("rift", { w: W, h: H, bg: "1" },
  grad(0, 0, W, 66, "12567", "v", 0.6),
  (c) => {
    // banks of ash drifting across the top of the sky
    for (const [x, y, w] of [[6, 6, 34], [58, 12, 26], [104, 5, 40], [156, 11, 30], [30, 20, 22], [130, 22, 18]]) {
      c.hline(x + 2, y, w - 6, "C"); c.hline(x, y + 1, w, "c"); c.hline(x + 4, y + 2, w - 9, "c"); c.hline(x + w - 8, y + 3, 6, "C")
    }
    // the mountain: a broad massif, two shoulders, a head between them; lit from the left
    const g = (u) => Math.exp(-u * u)
    const mh = (x) => 26 * g((x - 104) / 62) + 17 * g((x - 74) / 20) + 15 * g((x - 136) / 22) + 23 * g((x - 106) / 17) + 1.5 * Math.sin(x * 1.3) + Math.sin(x * 0.45)
    for (let x = 30; x < 180; x++) {
      const top = Math.round(72 - mh(x))
      for (let y = top; y < 72; y++) {
        const dep = y - top
        const spur = Math.sin((x + (x < 106 ? -1 : 1) * dep * 0.7) * 0.42)
        let k = x < 104 - dep * 0.08 ? (spur > -0.2 ? "3" : "4") : (spur > 0.3 ? "4" : spur > -0.5 ? "8" : "9")
        if (y > 60 && (x + y) % 2 === 0) k = k === "3" ? "0" : k === "4" ? "3" : k === "8" ? "4" : "8"
        c.px(x, y, k)
      }
      if (mh(x + 1) > mh(x - 1)) c.px(x, top, "0")
    }
    // the hint of a face: two ledges, a hollow with a faint light under each, a crooked crack
    c.hline(95, 38, 8, "9"); c.hline(96, 39, 6, "9"); c.px(98, 39, "e"); c.px(99, 39, "e")
    c.hline(109, 39, 8, "9"); c.hline(110, 40, 6, "9"); c.px(112, 40, "e"); c.px(113, 40, "e")
    c.line(98, 49, 104, 50, "9"); c.line(105, 49, 112, 51, "9")
    // molten seams down its flanks
    c.line(82, 50, 76, 62, "r"); c.px(80, 54, "o"); c.px(77, 60, "o"); c.line(128, 48, 136, 64, "r"); c.px(131, 54, "o"); c.px(135, 62, "y")
    // far ridges, then the nearer dark range with basalt spires
    ridge(c, "J", GY, (x) => 62 + 3 * Math.sin(x / 13 + 1) + 2 * Math.sin(x / 5), "H")
    ridge(c, "N", GY, (x) => 68 + 2.5 * Math.sin(x / 11) + 1.5 * Math.sin(x / 4.5 + 2), "M", "9")
    for (const [x, hh] of [[22, 6], [25, 4], [64, 5], [150, 7], [153, 4], [176, 5]]) { c.vline(x, 68 - hh, hh + 2, "t"); c.px(x, 68 - hh, "U") }
    // magma rivers winding down from the range to the plain
    for (const [x0, ph] of [[46, 0], [122, 2], [168, 4]]) for (let y = 67; y < 78; y++) { const x = Math.round(x0 + 3 * Math.sin((y - 67) / 2.5 + ph)); c.px(x, y, y % 3 ? "o" : "y"); if (y > 72) c.px(x + 1, y, "r") }
    ridge(c, "A", GY, (x) => 75 + 1.5 * Math.sin(x / 19 + 1), "b", "d")
    for (const [x0] of [[46], [122], [168]]) { c.hline(x0 - 4, 78, 9, "o"); c.hline(x0 - 2, 78, 4, "l"); c.hline(x0 - 3, 79, 7, "r") }
  },
  (c) => {
    // black basalt columns, left and right: [x, width, top]
    const col = (x, w, top) => {
      c.rect(x, top, w, GY - top, "t"); c.vline(x, top, GY - top, "u"); c.vline(x + w - 1, top, GY - top, "T")
      c.hline(x, top, w, "U"); for (let y = top + 6; y < GY - 2; y += 7) c.hline(x, y, w, "T")
    }
    for (const [x, w, top] of [[2, 5, 50], [7, 5, 40], [12, 5, 46], [5, 5, 58], [16, 4, 62], [172, 5, 54], [177, 5, 44], [182, 5, 50], [187, 5, 60], [170, 4, 66]]) col(x, w, top)
    // a broken arch sunk to its shoulders
    for (let x = 34; x < 56; x++) for (let y = 62; y < GY; y++) {
      const dd = Math.hypot(x + 0.5 - 45, y + 0.5 - 78), ang = Math.atan2(x + 0.5 - 45, 78 - y - 0.5)
      if (dd >= 6 && dd <= 11 && !(ang > 0.45 && ang < 1.05)) c.px(x, y, dd > 9.6 ? (x < 46 ? "Y" : "V") : dd < 7.2 ? "W" : x < 47 ? "V" : "v")
    }
    c.px(38, 70, "e"); c.px(43, 68, "e")
  },
  (c) => strip(c, { g: "a", d: "A", l: "b", p: "p", r: "E", s: "q", q: "P" }, 606),
  (c) => {
    // cracks glowing in the rock, in front of and behind the path
    c.line(22, 81, 30, 82, "r"); c.px(26, 81, "y"); c.line(96, 81, 104, 82, "r"); c.px(100, 82, "l")
    c.line(56, 94, 66, 93, "r"); c.px(60, 94, "y"); c.px(63, 93, "o"); c.line(140, 93, 152, 95, "r"); c.px(146, 94, "l"); c.px(149, 94, "o")
    // embers in the air
    for (const [x, y] of [[60, 44], [88, 30], [140, 36], [160, 52], [24, 34], [118, 58]]) c.px(x, y, "o")
  },
  glow("yl", { r: 3, strength: 0.35, bands: 2, where: [0, 60, W, 36] }),
  glow("e", { r: 3, strength: 0.3, bands: 2 }))
