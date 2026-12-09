// Red Rumble – Plains environment: trees, bushes, rocks, flowers, grass tufts, fence, hay, a windmill,
// clouds, ground decals, and the three repeating textures (grass tile, sky gradient, far hills).
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline.
// Build with  node art/build-plains.mjs  (npm run plains)
//   -> public/sprites/plains.png + plains.json, plains-ground.png, plains-sky.png, plains-hills.png

pal({
  k: "#30160d", // outline (the hero's)
  o: "#1f4030", // outline for thin greens (grass blades, stems)
  F: "#2a6a48", f: "#43984a", l: "#7cc653", L: "#b6e06c", // foliage: shadow, base, light, glint
  a: "#7cc45a", A: "#66b050", b: "#98d568", B: "#72bb55", // ground grass: base, dark, light, patch
  S: "#58a04a", // ground shadow under props
  C: "#88cc5e", N: "#9ccf60", V: "#b3c964", // ground: soft light patch, dry grass, drier
  U: "#9a8a54", X: "#b3a166", // ground: soil specks
  J: "#5aa658", j: "#6cba62", // ground: clover
  T: "#5a3324", t: "#7d4a30", u: "#a2683f", // trunk
  R: "#6f6a72", r: "#9c98a0", q: "#c6c5cc", Q: "#ebeaf0", // rock
  W: "#8a5a36", w: "#b9824e", v: "#dba86a", // fence wood
  Y: "#c48a2a", y: "#ecc04a", z: "#f8e07a", // hay
  p: "#f7f1e3", P: "#d9cdb8", c: "#f0b63a", // flower petals, petal shade, centre
  M: "#f7e6cc", m: "#ecd0ad", n: "#cfa684", // mill plaster
  D: "#6f2b25", d: "#96392f", e: "#b8523f", // mill roof (scarf reds)
  x: "#3a2a3a", // dark window
  E: "#a57a4a", g: "#bd9058", G: "#d4aa72", // dirt: rim, base, light
  1: "#ffffff", 2: "#d9ecfb", 3: "#b4d6f2", // cloud
  4: "#4f9fe0", 5: "#69b3ea", 6: "#8cc9f2", 7: "#b3defa", 8: "#d8f0fc", // sky, top -> horizon
  h: "#a8d7c4", H: "#8ccb92", i: "#74b77a", // far hills
})

// ---------------------------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------------------------
// leafy lobes, drawn back (top) to front (bottom): shadow rim, base, light cap on the top-left
function crown(c, lobes) {
  const order = [...lobes].sort((p, q) => p[1] - q[1])
  for (const [x, y, r] of order) {
    c.circ(x, y, r, "F")
    c.circ(x - 1, y - 1, r - 2, "f")
    if (r >= 6) c.circ(x - 2, y - 3, r - 4, "l")
    if (r >= 8) { c.px(x - 4, y - 5, "L"); c.px(x - 3, y - 6, "L"); c.px(x - 5, y - 4, "L") }
  }
}
// a few leaf ticks so the lobes do not look like balloons
function leaves(c, seed, n, x0, y0, w, h) {
  const rnd = c.rng(seed)
  for (let i = 0; i < n; i++) {
    const x = x0 + Math.floor(rnd() * w), y = y0 + Math.floor(rnd() * h)
    if (c.is(x, y, "f") && c.is(x + 1, y + 1, "f")) { c.px(x, y, "F"); c.px(x + 1, y + 1, "F") }
    else if (c.is(x, y, "l") && c.is(x + 1, y, "l")) { c.px(x, y, "f") }
  }
}
function trunk(c, x, y, w, h) {
  c.rect(x, y, w, h, "t")
  c.rect(x, y, Math.max(1, Math.round(w * 0.25)), h, "u")
  c.rect(x + w - Math.max(1, Math.round(w * 0.38)), y, Math.max(1, Math.round(w * 0.38)), h, "T")
  // root flare
  c.rect(x - 1, y + h - 3, 1, 3, "t"); c.rect(x - 2, y + h - 1, 1, 1, "t")
  c.rect(x + w, y + h - 3, 1, 3, "T"); c.rect(x + w + 1, y + h - 1, 1, 1, "T")
}
// outline drawn by hand (used where the automatic one would grow the canvas)
function ink(c, k = "k") {
  const add = []
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (c.is(x, y, "*")) continue
    if (c.is(x + 1, y, "*") || c.is(x - 1, y, "*") || c.is(x, y + 1, "*") || c.is(x, y - 1, "*")) add.push([x, y])
  }
  for (const [x, y] of add) c.px(x, y, k)
}

// ---------------------------------------------------------------------------------------------
// trees
// ---------------------------------------------------------------------------------------------
sprite("tree_oak", { w: 54, h: 68, outline: "k" }, (c) => {
  trunk(c, 23, 38, 8, 30)
  c.line(26, 44, 18, 36, "t", 2); c.line(28, 44, 36, 36, "T", 2)
  c.rect(23, 38, 8, 10, "T")
  crown(c, [[27, 11, 10], [15, 17, 10], [39, 17, 10], [10, 28, 9], [44, 28, 9], [27, 23, 12], [19, 33, 10], [35, 33, 10], [27, 37, 8]])
  leaves(c, 7, 60, 2, 2, 50, 42)
})

sprite("tree_round", { w: 36, h: 46, outline: "k" }, (c) => {
  trunk(c, 15, 26, 6, 20)
  c.rect(15, 26, 6, 7, "T")
  crown(c, [[18, 9, 8], [10, 16, 8], [26, 16, 8], [18, 19, 9], [12, 25, 7], [24, 25, 7]])
  leaves(c, 3, 30, 2, 2, 32, 28)
})

sprite("tree_poplar", { w: 22, h: 62, outline: "k" }, (c) => {
  trunk(c, 9, 44, 4, 18)
  c.ellipse(11, 25, 9, 24, "F")
  c.ellipse(10, 24, 7, 22, "f")
  c.ellipse(8, 20, 4, 16, "l")
  c.vline(6, 10, 8, "L"); c.px(7, 8, "L")
  leaves(c, 11, 40, 2, 2, 18, 46)
  // a few notches so the silhouette is leafy, not an egg
  for (const [x, y] of [[2, 16], [1, 30], [3, 42], [20, 20], [19, 36], [18, 44]]) c.px(x, y, "_")
})

// ---------------------------------------------------------------------------------------------
// bushes, rocks
// ---------------------------------------------------------------------------------------------
sprite("bush_a", { w: 28, h: 15, outline: "k" }, (c) => {
  crown(c, [[14, 8, 8], [7, 11, 6], [21, 11, 6]])
  leaves(c, 5, 14, 1, 1, 26, 13)
})
sprite("bush_b", { w: 20, h: 12, outline: "k" }, (c) => {
  crown(c, [[7, 8, 6], [14, 8, 5]])
  for (const [x, y] of [[5, 6], [10, 9], [14, 5], [16, 9]]) { c.px(x, y, "e"); c.px(x, y - 1, "d") }
})

sprite("rock_a", { w: 20, h: 13, outline: "k" },
  poly([2, 13, 0, 8, 4, 2, 11, 0, 17, 3, 20, 9, 19, 13], "r"),
  poly([13, 4, 17, 3, 20, 9, 19, 13, 11, 13], "R"),
  poly([4, 2, 11, 0, 13, 4, 6, 6], "q"),
  px(6, 2, "Q"), px(7, 2, "Q"), px(5, 3, "Q"), px(3, 9, "R"), px(4, 10, "R"), px(8, 9, "q"))
sprite("rock_b", { w: 11, h: 7, outline: "k" },
  poly([1, 7, 0, 4, 3, 1, 7, 0, 11, 4, 10, 7], "r"),
  poly([7, 2, 9, 2, 11, 4, 10, 7, 6, 7], "R"),
  hline(3, 1, 3, "q"), px(3, 2, "Q"))
sprite("rock_c", { w: 30, h: 20, outline: "k" },
  poly([2, 20, 0, 13, 3, 6, 10, 1, 19, 0, 26, 4, 30, 12, 29, 20], "r"),
  poly([19, 5, 26, 4, 30, 12, 29, 20, 16, 20, 20, 12], "R"),
  poly([3, 6, 10, 1, 19, 0, 19, 5, 9, 8], "q"),
  hline(9, 2, 6, "Q"), px(7, 4, "Q"), line(9, 9, 13, 14, "R"), line(13, 14, 12, 18, "R"),
  // moss cap
  poly([8, 2, 18, 0, 24, 3, 20, 4, 15, 3, 11, 5], "f"), hline(11, 2, 7, "l"), px(20, 5, "f"), px(12, 6, "f"))

// ---------------------------------------------------------------------------------------------
// grass tufts and flowers (thin shapes: dark-green outline)
// ---------------------------------------------------------------------------------------------
sprite("grass_a", { outline: "o" }, `
  ....l....
  .l..f..l.
  .f.lf..f.
  .ff.f.ff.
  ..fffff..`)
sprite("grass_b", { outline: "o" }, `
  .l.....
  .f..l..
  .fl.f.l
  ..f.fff
  ..ffff.`)
sprite("grass_c", { outline: "o" }, `
  ..l...l....
  ..f.l.f..l.
  l.f.f.fl.f.
  f.ffl.ff.f.
  .ffffffff..`)

sprite("flower_white", { outline: "o" }, `
  .pp..
  pccp.
  pccP.
  .PP..
  ..f..
  ..fl.
  .lf..
  ..f..`)
for (const [name, swap] of [
  ["pink", { p: "#f6a6ba", P: "#d97a96" }],
  ["yellow", { p: "#f9dc5c", P: "#e0a93a", c: "#c8742c" }],
  ["purple", { p: "#bea0ee", P: "#9272cf" }],
]) sprite("flower_" + name, { base: "flower_white", swap })
sprite("flower_red", { outline: "o" }, `
  e.e.
  eee.
  ded.
  .f..
  .fl.
  lf..
  .f..`)
sprite("flower_blue", { base: "flower_red", swap: { e: "#7fb4f0", d: "#4f86d0" } })

// ---------------------------------------------------------------------------------------------
// fence (tiles every 32 px, so the outline is drawn by hand), sign, hay
// ---------------------------------------------------------------------------------------------
sprite("fence", { w: 32, h: 17 }, (c) => {
  for (const y of [5, 10]) {
    c.rect(0, y, 32, 4, "k"); c.rect(0, y + 1, 32, 2, "w"); c.rect(0, y + 1, 32, 1, "v")
    c.px(9, y + 2, "W"); c.px(10, y + 2, "W"); c.px(25, y + 1, "w"); c.px(26, y + 1, "w")
  }
  for (const x of [3, 19]) {
    c.rect(x, 2, 6, 15, "k"); c.rect(x + 1, 1, 4, 1, "k"); c.rect(x + 2, 0, 2, 1, "k")
    c.rect(x + 1, 2, 4, 14, "w"); c.rect(x + 2, 1, 2, 1, "v")
    c.rect(x + 1, 2, 1, 14, "v"); c.rect(x + 4, 2, 1, 14, "W")
    c.px(x + 2, 7, "W"); c.px(x + 3, 12, "W")
  }
})
sprite("fence_post", { w: 6, h: 17 }, (c) => {
  const x = 0
  c.rect(x, 2, 6, 15, "k"); c.rect(x + 1, 1, 4, 1, "k"); c.rect(x + 2, 0, 2, 1, "k")
  c.rect(x + 1, 2, 4, 14, "w"); c.rect(x + 2, 1, 2, 1, "v")
  c.rect(x + 1, 2, 1, 14, "v"); c.rect(x + 4, 2, 1, 14, "W")
})

sprite("sign", { w: 16, h: 20, outline: "k" },
  rect(7, 8, 2, 12, "t"), rect(8, 8, 1, 12, "T"),
  poly([0, 0, 13, 0, 16, 4, 13, 8, 0, 8], "w"), hline(0, 0, 13, "v"), hline(0, 7, 13, "W"),
  hline(3, 3, 7, "T"), hline(3, 5, 5, "T"))

sprite("hay", { w: 26, h: 19, outline: "k" }, (c) => {
  c.rect(1, 0, 24, 19, "y"); c.rect(0, 2, 26, 15, "y")
  c.rect(1, 0, 24, 3, "z"); c.rect(0, 14, 26, 3, "Y"); c.rect(1, 17, 24, 2, "Y")
  for (const x of [8, 18]) { c.vline(x, 0, 19, "Y"); c.vline(x + 1, 0, 19, "T") }
  const rnd = c.rng(4)
  for (let i = 0; i < 22; i++) {
    const x = 1 + Math.floor(rnd() * 22), y = 3 + Math.floor(rnd() * 11)
    if (c.is(x, y, "y") && c.is(x + 1, y, "y")) c.hline(x, y, 2, rnd() < 0.5 ? "z" : "Y")
  }
})

// ---------------------------------------------------------------------------------------------
// the background windmill: tower + a 4-frame strip of sails (a quarter turn, they are 4-fold)
// ---------------------------------------------------------------------------------------------
sprite("mill", { w: 46, h: 70, outline: "k" }, (c) => {
  // tower
  c.poly([11, 22, 35, 22, 41, 70, 5, 70], "m")
  c.poly([11, 22, 17, 22, 13, 70, 5, 70], "M")
  c.poly([29, 22, 35, 22, 41, 70, 33, 70], "n")
  c.rect(5, 64, 36, 6, "r"); c.rect(5, 64, 8, 6, "q"); c.rect(33, 64, 8, 6, "R")
  for (const x of [12, 20, 28, 36]) c.vline(x, 65, 5, "R")
  c.hline(5, 66, 36, "R")
  // door and window
  c.rect(19, 52, 9, 12, "k"); c.rect(20, 53, 7, 11, "W"); c.rect(20, 53, 2, 11, "w"); c.px(25, 58, "c")
  c.rect(20, 34, 7, 8, "k"); c.rect(21, 35, 5, 6, "x"); c.px(21, 35, "3"); c.px(22, 35, "3"); c.px(21, 36, "3")
  for (const [x, y] of [[14, 30], [30, 44], [12, 50], [32, 58], [17, 46]]) c.hline(x, y, 3, "n")
  // roof
  c.poly([23, 0, 38, 20, 40, 23, 6, 23, 8, 20], "d")
  c.poly([23, 0, 26, 4, 14, 20, 8, 20], "e")
  c.poly([29, 8, 38, 20, 40, 23, 30, 23], "D")
  c.hline(6, 23, 34, "D")
})
sprite("sails", { w: 256, h: 64 }, (c) => {
  for (let f = 0; f < 4; f++) {
    const cx = f * 64 + 32, cy = 32, base = (f / 4) * (Math.PI / 2) + 0.2
    for (let i = 0; i < 4; i++) {
      const a = base + i * (Math.PI / 2)
      const dx = Math.sin(a), dy = -Math.cos(a), nx = Math.cos(a), ny = Math.sin(a)
      const P = (len, off) => [Math.round(cx + dx * len + nx * off), Math.round(cy + dy * len + ny * off)]
      // canvas with a lattice
      c.poly([...P(9, 1), ...P(28, 1), ...P(28, 8), ...P(9, 8)], "M")
      for (let s = 12; s <= 26; s += 5) c.line(...P(s, 1), ...P(s, 8), "n")
      c.line(...P(9, 8), ...P(28, 8), "m")
      c.line(...P(0, 0), ...P(29, 0), "W", 2)
    }
    c.circ(cx, cy, 3, "w"); c.px(cx - 1, cy - 1, "v")
  }
  ink(c)
})

// ---------------------------------------------------------------------------------------------
// clouds (no outline: they sit in the sky), flat bottoms
// ---------------------------------------------------------------------------------------------
function cloud(name, w, h, lobes) {
  sprite(name, { w, h }, (c) => {
    for (const [x, y, r] of lobes) c.circ(x, y, r, "1")
    c.rect(lobes[0][0], h - 5, lobes[lobes.length - 1][0] - lobes[0][0], 5, "1")
    // soft underside
    for (let x = 0; x < w; x++) {
      if (c.is(x, h - 1, "1")) c.px(x, h - 1, "3")
      for (const y of [h - 2, h - 3]) if (c.is(x, y, "1")) c.px(x, y, "2")
    }
    for (const [x, y, r] of lobes) if (r >= 7) {
      for (let i = -r + 3; i <= r - 3; i++) if (c.is(x + i + 2, y + r - 2, "1") && y + r - 2 < h - 3) c.px(x + i + 2, y + r - 2, "2")
    }
  })
}
cloud("cloud_a", 64, 20, [[9, 15, 6], [21, 12, 9], [35, 11, 11], [48, 13, 8], [57, 16, 5]])
cloud("cloud_b", 40, 14, [[6, 10, 5], [16, 8, 8], [27, 9, 6], [34, 11, 4]])
cloud("cloud_c", 88, 26, [[10, 20, 7], [24, 16, 11], [41, 13, 13], [58, 15, 11], [72, 18, 8], [81, 21, 5]])
cloud("cloud_d", 24, 9, [[5, 6, 4], [12, 5, 5], [19, 6, 3]])

// ---------------------------------------------------------------------------------------------
// ground decals (seen from above, no outline)
// ---------------------------------------------------------------------------------------------
sprite("shadow", { w: 32, h: 14 }, ellipse(16, 7, 15, 6, "S"))
sprite("shadow_s", { w: 14, h: 7 }, ellipse(7, 3, 6, 3, "S"))

function dirt(name, w, h, seed) {
  sprite(name, { w, h }, (c) => {
    const rnd = c.rng(seed), cx = w / 2, cy = h / 2
    c.ellipse(cx, cy, cx - 2, cy - 2, "E")
    for (let i = 0; i < 9; i++) {
      const a = rnd() * Math.PI * 2
      c.circ(Math.round(cx + Math.cos(a) * (cx - 5)), Math.round(cy + Math.sin(a) * (cy - 4)), 2 + Math.floor(rnd() * 2), "E")
    }
    // base one pixel inside the rim
    const inner = []
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (c.is(x, y, "E") && c.is(x - 1, y, "E") && c.is(x + 1, y, "E") && c.is(x, y - 1, "E") && c.is(x, y + 1, "E")) inner.push([x, y])
    }
    for (const [x, y] of inner) c.px(x, y, "g")
    for (let i = 0; i < w / 3; i++) {
      const x = 3 + Math.floor(rnd() * (w - 8)), y = 3 + Math.floor(rnd() * (h - 6))
      if (c.is(x, y, "g") && c.is(x + 2, y, "g")) c.hline(x, y, 2 + Math.floor(rnd() * 2), rnd() < 0.7 ? "G" : "E")
    }
    for (let i = 0; i < 2; i++) {
      const x = 5 + Math.floor(rnd() * (w - 12)), y = 4 + Math.floor(rnd() * (h - 9))
      if (c.is(x, y, "g") && c.is(x + 1, y + 1, "g")) { c.px(x, y, "q"); c.px(x + 1, y, "r"); c.px(x, y + 1, "r") }
    }
  })
}
dirt("dirt_a", 40, 24, 2)
dirt("dirt_b", 24, 15, 9)
dirt("dirt_c", 56, 30, 5)

// a strip of path that tiles left-right
sprite("path", { w: 64, h: 26 }, (c) => {
  const T = Math.PI * 2 / 64
  for (let x = 0; x < 64; x++) {
    const top = 3 + Math.round(1.5 * Math.sin(x * T * 2) + Math.sin(x * T * 5 + 1))
    const bot = 22 + Math.round(1.5 * Math.sin(x * T * 3 + 2) + Math.sin(x * T * 4))
    c.vline(x, top, bot - top + 1, "g")
    c.px(x, top, "E"); c.px(x, bot, "E"); c.px(x, bot - 1, "E")
  }
  const rnd = c.rng(8)
  for (const y of [9, 16]) for (let x = 0; x < 64; x += 8) {
    const len = 3 + Math.floor(rnd() * 4)
    c.hline(x + Math.floor(rnd() * 3), y + Math.floor(rnd() * 2), len, "G")
  }
  for (const [x, y] of [[6, 12], [21, 6], [35, 19], [50, 13], [59, 7]]) { c.px(x, y, "E"); c.px(x + 1, y, "E") }
  for (const [x, y] of [[14, 18], [44, 8]]) { c.px(x, y, "q"); c.px(x + 1, y, "r"); c.px(x, y + 1, "r") }
})

// ---------------------------------------------------------------------------------------------
// repeating textures
// ---------------------------------------------------------------------------------------------
// 128x128 grass seen from above: soft tone patches, wind streaks, flat blade tufts, clover, a few dry
// spots with soil specks and tiny flowers. Everything wraps; the mean colour stays close to "a".
sprite("ground", { w: 128, h: 128 }, (c) => {
  const N = 128, rnd = c.rng(21)
  const W = (v) => ((v % N) + N) % N
  const P = (x, y, k) => c.px(W(x), W(y), k)
  const at = (x, y) => c.key(W(x), W(y))
  const ri = (n) => Math.floor(rnd() * n)
  // periodic value noise (cols x rows lattice, smooth), so patches cross the edges
  const lattice = (cols, rows) => {
    const g = Array.from({ length: cols * rows }, () => rnd())
    const s = (t) => t * t * (3 - 2 * t)
    return (x, y) => {
      const fx = (x / N) * cols, fy = (y / N) * rows
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = s(fx - x0), ty = s(fy - y0)
      const G = (i, j) => g[(j % rows) * cols + (i % cols)]
      return (G(x0, y0) * (1 - tx) + G(x0 + 1, y0) * tx) * (1 - ty) + (G(x0, y0 + 1) * (1 - tx) + G(x0 + 1, y0 + 1) * tx) * ty
    }
  }
  const field = (parts) => {
    const v = new Float32Array(N * N)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const sx = x + ((y & 1) ? 1 : 0) // toothed, grassy patch edges
      let t = 0
      for (const [fn, wgt] of parts) t += fn(sx % N, y) * wgt
      v[y * N + x] = t
    }
    const sorted = Float32Array.from(v).sort()
    return { v, q: (p) => sorted[Math.min(N * N - 1, Math.floor(p * N * N))] }
  }
  // patches are wider than tall (the camera looks down at an angle)
  const tone = field([[lattice(4, 6), 1], [lattice(8, 13), 0.4]])
  const dry = field([[lattice(5, 11), 1], [lattice(9, 19), 0.35]])
  const tA = tone.q(0.04), tB = tone.q(0.21), tC = tone.q(0.8)
  const dN = dry.q(0.972), dV = dry.q(0.992)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = tone.v[y * N + x], d = dry.v[y * N + x]
    let k = t < tA ? "A" : t < tB ? "B" : t > tC ? "C" : "a"
    if (d > dV) k = "V"; else if (d > dN) k = "N"
    c.px(x, y, k)
  }
  const lighter = { A: "B", B: "a", a: "C", C: "b", N: "b", V: "V", b: "b" }
  const darker = { A: "S", B: "A", a: "B", C: "B", N: "B", V: "U", b: "a" }
  // soil showing through the driest spots
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (at(x, y) === "V" && at(x + 1, y) === "V" && rnd() < 0.1) { P(x, y, "U"); if (rnd() < 0.5) P(x + 1, y, "X") }
  }
  // wind-swept streaks: loose groups of short strokes, one tone lighter than the grass under them
  for (let g = 0; g < 22; g++) {
    let x = ri(N), y = ri(N)
    const n = 2 + ri(3)
    for (let i = 0; i < n; i++) {
      const len = 4 + ri(6)
      for (let j = 0; j < len; j++) { const k = at(x + j, y); if (lighter[k]) P(x + j, y, lighter[k]) }
      x += 3 + ri(5); y += 2 + ri(2)
    }
  }
  // spaced-out placement (wrapped distance), so nothing lines up in a grid
  const taken = []
  const spot = (rx, ry, ok) => {
    for (let tries = 0; tries < 300; tries++) {
      const x = ri(N), y = ri(N)
      if (ok && !ok(x, y)) continue
      if (taken.some(([ux, uy, ur, uv]) => {
        const dx = Math.min(Math.abs(ux - x), N - Math.abs(ux - x)), dy = Math.min(Math.abs(uy - y), N - Math.abs(uy - y))
        return dx < rx + ur && dy < ry + uv
      })) continue
      taken.push([x, y, rx, ry])
      return [x, y]
    }
    return null
  }
  const notDry = (x, y) => at(x, y) !== "V" && at(x, y) !== "U"
  // clover: three or four round leaves, a touch bluer than the grass
  for (let i = 0; i < 13; i++) {
    const s = spot(5, 4, notDry); if (!s) continue
    const [x, y] = s, leaves = [[0, 0], [3, 1], [1, 3], [-2, 2], [4, 4]].slice(0, 3 + ri(3))
    for (const [lx, ly] of leaves) {
      P(x + lx, y + ly, "j"); P(x + lx + 1, y + ly, "j"); P(x + lx, y + ly + 1, "J"); P(x + lx + 1, y + ly + 1, "J")
    }
  }
  // tiny flowers: a petal speck (some with a second one) and a dark leaf under it
  const flowers = ["p", "p", "z", "p", "z", "p", "z", "p", "p", "z", "p"]
  for (const k of flowers) {
    const s = spot(5, 4, notDry); if (!s) continue
    const [x, y] = s
    P(x, y, k); P(x, y + 1, darker[at(x, y + 1)] || "B")
    if (rnd() < 0.45) { P(x + 3, y + 2, k); P(x + 3, y + 3, darker[at(x + 3, y + 3)] || "B") }
    if (k === "p" && rnd() < 0.4) P(x + 1, y, "z")
  }
  // blade tufts lying flat: light tips ("l") over dark roots ("d"), tones relative to the grass below
  const tufts = [
    ["l..l.", "l.l..", ".dd.."],
    ["..l..", "l.l.l", ".ddd."],
    ["l....", "ll.l.", ".dd.."],
    [".l.", ".l.", "d.d"],
    ["l.l", ".d."],
    ["d.d", ".d."],
    ["..l.l..", "l.l.l.l", ".dd.dd."],
    ["l..", "l.l", ".d."],
  ]
  const tip = { A: "C", B: "b", a: "b", C: "b", N: "L", j: "b", J: "b" }
  const root = { A: "S", B: "S", a: "A", C: "A", N: "A", b: "A" }
  for (let i = 0; i < 95; i++) {
    const s = spot(3, 3, notDry); if (!s) continue
    const [x, y] = s, t = tufts[ri(tufts.length)], flip = rnd() < 0.5
    t.forEach((row, ry) => [...row].forEach((ch, rx) => {
      if (ch === ".") return
      const px = x + (flip ? row.length - 1 - rx : rx), py = y + ry, k = at(px, py)
      const to = ch === "l" ? tip[k] : root[k]
      if (to) P(px, py, to)
    }))
  }
})

// sky: 16 px wide (one Bayer tile), bands with dithered seams, deep blue at the top
sprite("sky", { w: 16, h: 160 }, (c) => {
  // [first row, colour]; below the last row everything is horizon colour
  const bands = [[0, "4"], [34, "5"], [66, "6"], [92, "7"], [112, "8"]]
  c.rect(0, 0, 16, 160, "8")
  for (let i = 0; i < bands.length; i++) {
    const y0 = bands[i][0], y1 = i + 1 < bands.length ? bands[i + 1][0] : 160
    c.rect(0, y0, 16, y1 - y0, bands[i][1])
  }
  for (let i = 1; i < bands.length; i++) {
    const y = bands[i][0], above = bands[i - 1][1], below = bands[i][1]
    c.dither(0, y - 9, 16, 3, above, below, 0.125)
    c.dither(0, y - 6, 16, 3, above, below, 0.25)
    c.dither(0, y - 3, 16, 3, above, below, 0.5)
    c.dither(0, y, 16, 3, above, below, 0.75)
    c.dither(0, y + 3, 16, 3, above, below, 0.875)
  }
})

// far hills: two rolling layers that tile left-right, hazy so they sit behind everything
sprite("hills", { w: 128, h: 24 }, (c) => {
  const T = Math.PI * 2 / 128
  for (let x = 0; x < 128; x++) {
    const far = Math.round(9 + 5 * Math.sin(x * T) + 2.5 * Math.sin(x * T * 3 + 1))
    const near = Math.round(15 + 3 * Math.sin(x * T * 2 + 2) + 2 * Math.sin(x * T * 5))
    c.vline(x, far, 24 - far, "h")
    c.vline(x, near, 24 - near, "H")
    c.px(x, near, "i")
  }
  // tiny tree clumps on the near ridge
  for (const x of [9, 13, 31, 52, 57, 61, 88, 104, 108, 121]) {
    const near = Math.round(15 + 3 * Math.sin(x * T * 2 + 2) + 2 * Math.sin(x * T * 5))
    c.rect(x, near - 2, 3, 3, "i"); c.px(x + 1, near - 3, "i")
  }
  c.dither(0, 20, 128, 2, "H", "8", 0.25)
  c.dither(0, 22, 128, 2, "H", "8", 0.5)
})

sheet("plains", [
  "tree_*", "bush_*", "rock_*", "grass_*", "flower_*", "fence", "fence_post", "sign", "hay", "mill", "sails",
  "cloud_*", "shadow", "shadow_s", "dirt_*", "path",
], { pad: 2 })

// contact sheet for a quick look at everything on grass
scene("plains_contact", { w: 300, h: 150, bg: "a" },
  pattern("ground", 0, 0, 300, 150),
  stamp("path", 0, 112), stamp("path", 64, 112), stamp("path", 128, 112), stamp("dirt_a", 210, 118), stamp("dirt_b", 262, 100),
  stamp("shadow", 20, 68), stamp("tree_oak", 8, 6), stamp("shadow", 76, 68), stamp("tree_round", 74, 28),
  stamp("tree_poplar", 116, 12), stamp("mill", 150, 2), stamp("bush_a", 206, 60), stamp("bush_b", 240, 62),
  stamp("rock_a", 206, 84), stamp("rock_b", 232, 90), stamp("rock_c", 252, 78),
  stamp("fence", 4, 86), stamp("fence", 36, 86), stamp("fence_post", 68, 86), stamp("sign", 84, 84), stamp("hay", 108, 84),
  stamp("grass_a", 140, 96), stamp("grass_b", 154, 96), stamp("grass_c", 166, 96),
  stamp("flower_white", 184, 94), stamp("flower_pink", 192, 94), stamp("flower_yellow", 200, 94),
  stamp("flower_purple", 208, 104), stamp("flower_red", 216, 104), stamp("flower_blue", 224, 104),
  stamp("cloud_a", 206, 6), stamp("cloud_b", 250, 34), stamp("cloud_d", 214, 36))
