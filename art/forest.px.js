// Red Rumble – Whisper Forest environment: tall pines, big round oaks, ferns, mossy logs, stumps, berry
// bushes, mossy rocks, red and violet mushrooms (with night-glow masks), a stream with a log bridge, light
// shafts, ground decals, and the repeating textures (mossy ground, dirt path, far canopy band).
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline.
// Build with  node art/build-forest.mjs  (npm run forest)
//   -> public/sprites/forest.png + forest.json, forest-ground.png, forest-path.png, forest-canopy.png
//
// Night glow (src/zones/scenery.js, SpriteBatch `glow: { key, color }`): the pass draws only texels of one
// exact colour. Two colours are reserved for it and used nowhere else:
//   key "1"  #fff2d6  the spots of the red mushrooms    (glow suggestion 0xffc46a, warm amber)
//   key "2"  #e9dcff  the spots of the violet mushrooms (glow suggestion 0xb9a2ff, soft violet)
// Add the mushroom itself to the glow batch to light its spots, or its "<name>_glow" mask (spots + a dithered
// halo, same bottom-centre anchor, bigger frame) for a real glow. "glow_pool_red/violet" are flat light pools.

pal({
  k: "#30160d", // outline (the hero's)
  o: "#143a32", // outline for thin greens (fern fronds, grass blades, stems)
  F: "#1d5a4b", f: "#2f8048", l: "#5aab4c", L: "#b4d85e", // oak foliage: teal shadow, base, light, warm glint
  N: "#17463f", n: "#235f4a", j: "#3a8852", J: "#84c264", // pine needles: shadow, base, light, glint
  a: "#468b50", A: "#3a7549", b: "#5ca156", B: "#40814c", // mossy ground: base, dark, light, patch
  S: "#2f6655", // ground shadow under props (teal)
  T: "#4a2a22", t: "#6b3f2c", u: "#8f5a3a", U: "#b9844e", // trunk and wood, U = cut wood
  R: "#56606a", r: "#7f8a90", q: "#a9b4b6", Q: "#d6dedb", // rock (cool teal-grey)
  m: "#4f9a48", M: "#8fc957", // moss
  E: "#6a4c36", g: "#876544", G: "#a5835a", // forest dirt: rim, base, light
  y: "#c98a34", Y: "#a8602a", z: "#e3b550", // leaf litter: amber, rust, yellow
  D: "#8e2a2a", d: "#c8463a", e: "#ea7a5e", // red mushroom cap, red berries
  V: "#4e3484", v: "#7d55c0", w: "#a98be8", // violet mushroom cap
  p: "#f4e3c1", P: "#cdb592", // mushroom stems
  c: "#3f6fc0", C: "#8ab8f2", // blue berries
  W: "#2c6688", x: "#3d8aa2", X: "#72c0c6", 3: "#cdf2ec", // water: deep, mid, light, glint
  4: "#ffe08c", 5: "#fff0b4", // light shafts (warm amber)
  1: "#fff2d6", 2: "#e9dcff", // GLOW KEYS: red-mushroom spots, violet-mushroom spots
  I: "#3d7d6c", 6: "#5c9c7e", h: "#2c6660", H: "#22524f", i: "#183c3c", // far canopy: haze, rim, mid, near, interior
  K: "#10302c", O: "#1a4639", s: "#2a6a4c", // deep canopy (overhead leaves): shadow, base, lit lobe
  7: "#e4f4f0", 8: "#8fc4a8",               // sky peeking through the canopy, its leafy rim
  9: "#a8823e", 0: "#5a6ad8",               // reed heads, bluebells
})

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const bay = (x, y) => (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16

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
    if (r >= 11) { c.px(x - 6, y - 5, "L"); c.px(x - 2, y - 7, "L"); c.px(x - 4, y - 7, "L") }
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
// a thick forest trunk: lit left, shaded right, bark grooves, root flare, a moss sock on the lit side
function trunk(c, x, y, w, h, moss = true) {
  const lw = Math.max(1, Math.round(w * 0.25)), sw = Math.max(1, Math.round(w * 0.36))
  c.rect(x, y, w, h, "t")
  c.rect(x, y, lw, h, "u")
  c.rect(x + w - sw, y, sw, h, "T")
  for (let gx = x + lw + 1, n = 0; gx < x + w - sw; gx += 3, n++) {
    for (let gy = y + 2 + (n % 2) * 4; gy < y + h - 5; gy += 9) c.vline(gx, gy, 5, "T")
  }
  for (let gy = y + 5; gy < y + h - 6; gy += 11) c.vline(x + 1, gy, 3, "U")
  // root flare
  const f = Math.max(2, Math.round(w * 0.35))
  c.poly([x, y + h - f * 2, x, y + h, x - f, y + h], "u")
  c.poly([x + w, y + h - f * 2, x + w + f, y + h, x + w, y + h], "T")
  if (w >= 8) c.poly([x + Math.round(w / 2) - 1, y + h - 3, x + Math.round(w / 2) + 2, y + h, x + Math.round(w / 2) - 3, y + h], "t")
  if (moss) {
    c.rect(x - f + 1, y + h - 2, f + 2, 2, "m"); c.rect(x - 1, y + h - 4, 3, 2, "m")
    c.px(x - f + 2, y + h - 2, "M"); c.px(x, y + h - 4, "M"); c.px(x + 1, y + h - 6, "m"); c.px(x, y + h - 7, "m")
  }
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
// big round oaks
// ---------------------------------------------------------------------------------------------
sprite("oak_a", { w: 88, h: 100, outline: "k" }, (c) => {
  trunk(c, 37, 54, 14, 46)
  c.line(40, 60, 24, 46, "t", 4); c.line(48, 60, 64, 46, "T", 4); c.line(44, 58, 44, 44, "t", 5)
  c.rect(37, 54, 14, 12, "T")
  // a knot hole
  c.rect(42, 76, 4, 5, "T"); c.rect(43, 77, 2, 3, "k"); c.px(41, 77, "u"); c.px(41, 78, "u")
  crown(c, [[44, 15, 14], [26, 19, 13], [62, 19, 13], [13, 32, 12], [75, 32, 12], [44, 30, 16], [28, 42, 14], [60, 42, 14],
    [11, 46, 10], [77, 46, 10], [44, 50, 13], [22, 55, 9], [66, 55, 9]])
  leaves(c, 7, 150, 2, 2, 84, 62)
})

sprite("oak_b", { w: 70, h: 84, outline: "k" }, (c) => {
  trunk(c, 30, 46, 11, 38)
  c.line(32, 52, 20, 40, "t", 3); c.line(38, 52, 50, 40, "T", 3)
  c.rect(30, 46, 11, 10, "T")
  // a broken branch stub on the shaded side
  c.rect(41, 60, 4, 3, "T"); c.px(44, 60, "U"); c.px(44, 61, "u")
  crown(c, [[34, 13, 12], [20, 18, 11], [50, 16, 11], [11, 30, 10], [59, 28, 10], [34, 26, 14], [22, 38, 11], [47, 37, 12],
    [34, 43, 10], [58, 41, 8], [12, 42, 7]])
  leaves(c, 12, 100, 2, 2, 66, 52)
})

sprite("oak_c", { w: 54, h: 68, outline: "k" }, (c) => {
  trunk(c, 23, 38, 8, 30)
  c.line(25, 44, 17, 36, "t", 2); c.line(29, 44, 37, 36, "T", 2)
  c.rect(23, 38, 8, 9, "T")
  crown(c, [[27, 11, 10], [15, 16, 10], [39, 17, 10], [10, 28, 9], [44, 28, 9], [27, 23, 12], [19, 33, 10], [35, 33, 10], [27, 37, 8]])
  leaves(c, 5, 60, 2, 2, 50, 42)
})

// ---------------------------------------------------------------------------------------------
// tall pines: stacked boughs with drooping teeth, each one shading the bough below
// ---------------------------------------------------------------------------------------------
function bough(c, cx, y0, hw, th, seed, shadow) {
  for (let y = 0; y <= th; y++) {
    const half = Math.max(1, Math.round(hw * Math.pow(y / th, 0.85)))
    const jit = ((y * 5 + seed) % 3) - 1
    for (let x = -half; x <= half; x++) {
      let k = "n"
      if (x + jit <= -half * 0.3) k = "j"
      if (x + jit >= half * 0.4) k = "N"
      if (y === th && k === "j") k = "n"
      c.px(cx + x, y0 + y, shadow ? "N" : k)
    }
    if (!shadow && y > 1 && y < th - 1 && (y + seed) % 3 !== 0) c.px(cx - half, y0 + y, "J")
  }
  for (let x = -hw; x <= hw; x++) {
    const d = [1, 2, 3, 2, 1, 0][(((x + hw + seed * 2) % 6) + 6) % 6]
    for (let i = 1; i <= d; i++) c.px(cx + x, y0 + th + i, shadow || x > -hw * 0.25 ? "N" : "n")
  }
}
function pine(name, w, h, tiers, hw0, grow, th, step, seed) {
  sprite(name, { w, h, outline: "k" }, (c) => {
    const cx = Math.floor(w / 2), top = 3
    const foot = top + (tiers - 1) * step + th
    // trunk
    c.rect(cx - 2, foot - 2, 5, h - foot + 2, "t"); c.vline(cx - 2, foot - 2, h - foot + 2, "u"); c.rect(cx + 1, foot - 2, 2, h - foot + 2, "T")
    c.rect(cx - 2, foot, 5, 4, "T")
    c.px(cx - 3, h - 1, "u"); c.px(cx - 3, h - 2, "u"); c.px(cx - 4, h - 1, "t"); c.px(cx + 3, h - 1, "T"); c.px(cx + 3, h - 2, "T"); c.px(cx + 4, h - 1, "T")
    c.px(cx - 3, h - 1, "m"); c.px(cx - 4, h - 1, "m"); c.px(cx - 2, h - 2, "m")
    // a dead twig or two on the bare trunk
    if (h - foot > 12) { c.hline(cx + 3, foot + 7, 3, "T"); c.px(cx + 5, foot + 6, "T") }
    for (let i = tiers - 1; i >= 0; i--) {
      const y0 = top + i * step, hw = Math.round(hw0 + i * grow)
      if (i < tiers - 1) bough(c, cx, y0 + 2, hw, th, seed + i, true)
      bough(c, cx, y0, hw, th, seed + i, false)
    }
    // the spire
    c.vline(cx, 0, 4, "n"); c.px(cx, 0, "J"); c.px(cx - 1, 2, "j")
  })
}
pine("pine_a", 48, 124, 7, 6, 2.6, 18, 13, 1)
pine("pine_b", 40, 98, 5, 6, 2.9, 18, 13, 4)
pine("pine_c", 30, 66, 4, 5, 2.5, 14, 10, 2)

// ---------------------------------------------------------------------------------------------
// bushes (plain and with berries), mossy rocks
// ---------------------------------------------------------------------------------------------
sprite("bush_a", { w: 28, h: 15, outline: "k" }, (c) => {
  crown(c, [[14, 8, 8], [7, 11, 6], [21, 11, 6]])
  leaves(c, 5, 14, 1, 1, 26, 13)
})
function berries(c, spots, a, b) {
  for (const [x, y] of spots) { c.rect(x, y, 2, 2, a); c.px(x, y, b) }
}
sprite("bush_berry_red", { w: 30, h: 17, outline: "k" }, (c) => {
  crown(c, [[15, 8, 8], [7, 12, 6], [23, 12, 6], [15, 12, 6]])
  leaves(c, 9, 10, 1, 1, 28, 15)
  berries(c, [[6, 9], [11, 5], [13, 12], [18, 9], [22, 13], [24, 9], [9, 14], [17, 3]], "d", "e")
})
sprite("bush_berry_blue", { w: 24, h: 14, outline: "k" }, (c) => {
  crown(c, [[8, 8, 7], [16, 9, 6], [12, 10, 5]])
  berries(c, [[4, 8], [8, 4], [11, 9], [15, 6], [18, 10], [7, 11]], "c", "C")
})

sprite("rock_a", { w: 20, h: 13, outline: "k" },
  poly([2, 13, 0, 8, 4, 2, 11, 0, 17, 3, 20, 9, 19, 13], "r"),
  poly([13, 4, 17, 3, 20, 9, 19, 13, 11, 13], "R"),
  poly([4, 2, 11, 0, 13, 4, 6, 6], "q"),
  px(3, 9, "R"), px(4, 10, "R"), px(8, 9, "q"),
  // moss cap, creeping down the lit side
  poly([4, 2, 11, 0, 15, 2, 12, 3, 8, 3, 5, 5], "m"), hline(6, 1, 6, "M"), px(4, 4, "m"), px(3, 5, "m"), px(13, 4, "m"), px(1, 12, "m"), px(2, 12, "M"))
sprite("rock_b", { w: 11, h: 7, outline: "k" },
  poly([1, 7, 0, 4, 3, 1, 7, 0, 11, 4, 10, 7], "r"),
  poly([7, 2, 9, 2, 11, 4, 10, 7, 6, 7], "R"),
  hline(3, 1, 4, "m"), hline(3, 0, 3, "M"), px(2, 2, "m"), px(4, 2, "q"))
sprite("rock_c", { w: 30, h: 20, outline: "k" },
  poly([2, 20, 0, 13, 3, 6, 10, 1, 19, 0, 26, 4, 30, 12, 29, 20], "r"),
  poly([19, 5, 26, 4, 30, 12, 29, 20, 16, 20, 20, 12], "R"),
  poly([3, 6, 10, 1, 19, 0, 19, 5, 9, 8], "q"),
  px(7, 6, "Q"), px(6, 7, "Q"), line(9, 9, 13, 14, "R"), line(13, 14, 12, 18, "R"),
  // a thick moss blanket with drips
  poly([5, 4, 10, 1, 19, 0, 26, 4, 27, 6, 22, 6, 17, 4, 12, 6, 8, 5], "m"), hline(10, 1, 9, "M"), hline(8, 2, 3, "M"), px(20, 1, "M"), px(21, 2, "M"),
  vline(23, 6, 3, "m"), vline(13, 6, 2, "m"), px(9, 6, "m"), px(27, 7, "m"), px(18, 5, "f"), px(24, 5, "f"),
  hline(1, 18, 4, "m"), px(2, 17, "M"), hline(25, 19, 4, "f"))

// ---------------------------------------------------------------------------------------------
// ferns (thin shapes: dark teal outline), grass tufts
// ---------------------------------------------------------------------------------------------
function fern(name, w, h, fronds) {
  sprite(name, { w, h, outline: "o" }, (c) => {
    const bx = Math.floor(w / 2), by = h - 1
    for (const [tx, ty, lift] of fronds) {
      const mx = bx + (tx - bx) * 0.45, my = ty - lift
      const pts = []
      for (let s = 0; s <= 40; s++) {
        const u = s / 40
        const x = Math.round((1 - u) * (1 - u) * bx + 2 * (1 - u) * u * mx + u * u * tx)
        const y = Math.round((1 - u) * (1 - u) * by + 2 * (1 - u) * u * my + u * u * ty)
        if (!pts.length || pts[pts.length - 1][0] !== x || pts[pts.length - 1][1] !== y) pts.push([x, y])
      }
      // a blade three pixels thick: lit upper side, shaded underside, tapering to the tip
      pts.forEach(([x, y], i) => {
        const [px0, py0] = pts[Math.max(0, i - 2)], [px1, py1] = pts[Math.min(pts.length - 1, i + 2)]
        const flat = Math.abs(px1 - px0) >= Math.abs(py1 - py0), side = tx < bx ? -1 : 1
        const tip = i >= pts.length - 2, root = i < 2
        if (!tip && !root) {
          if (flat) { c.px(x, y + 1, "F"); c.px(x, y - 1, "l") } else { c.px(x + side, y, "F"); c.px(x - side, y, "l") }
          // leaflet notches along the underside
          if (i % 3 === 0) { if (flat) c.px(x, y + 2, "F"); else c.px(x + side * 2, y, "F") }
        }
        c.px(x, y, tip ? "l" : "f")
      })
    }
    c.rect(bx - 1, by - 1, 3, 2, "F"); c.px(bx, by - 2, "f")
  })
}
fern("fern_a", 23, 12, [[4, 2, 4], [18, 2, 4], [11, 0, 1], [0, 7, 7], [22, 7, 7]])
fern("fern_b", 17, 10, [[4, 1, 3], [13, 2, 3], [0, 6, 6], [16, 6, 6]])
fern("fern_c", 29, 17, [[7, 2, 5], [21, 2, 5], [14, 0, 2], [1, 7, 9], [27, 7, 9], [0, 13, 11], [28, 13, 11]])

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

// ---------------------------------------------------------------------------------------------
// fallen mossy logs and stumps
// ---------------------------------------------------------------------------------------------
sprite("log_a", { w: 46, h: 16, outline: "k" }, (c) => {
  c.rect(5, 4, 39, 11, "t"); c.rect(5, 4, 39, 2, "u"); c.rect(5, 12, 39, 3, "T")
  c.rect(44, 6, 2, 7, "t"); c.px(44, 6, "u"); c.rect(44, 11, 2, 2, "T"); c.px(45, 8, "T")
  for (const [x, y, n] of [[12, 8, 5], [22, 10, 6], [31, 7, 4], [38, 10, 4], [17, 6, 3], [27, 13, 5]]) c.hline(x, y, n, y > 11 ? "k" : "T")
  // a short branch stub
  c.rect(34, 1, 3, 4, "t"); c.px(34, 1, "u"); c.px(34, 2, "u"); c.px(36, 2, "T"); c.px(36, 3, "T"); c.hline(34, 0, 3, "U")
  // the cut end with rings
  c.ellipse(5, 9, 5, 6, "U"); c.ellipse(5, 9, 3, 4, "u", true); c.px(5, 9, "t"); c.px(4, 9, "t"); c.vline(9, 6, 7, "u")
  // moss blanket with drips
  c.poly([11, 3, 15, 2, 28, 2, 32, 3, 32, 6, 27, 5, 22, 7, 16, 5, 11, 6], "m"); c.hline(15, 2, 12, "M"); c.hline(12, 3, 3, "M"); c.px(28, 3, "M")
  c.vline(13, 6, 2, "m"); c.vline(20, 6, 3, "m"); c.vline(25, 5, 2, "m"); c.px(30, 6, "m"); c.px(18, 4, "f"); c.px(24, 4, "f")
  c.rect(39, 3, 4, 2, "m"); c.px(40, 3, "M"); c.px(42, 5, "m")
})
sprite("log_b", { w: 30, h: 14, outline: "k" }, (c) => {
  c.rect(4, 3, 20, 10, "t"); c.rect(4, 3, 20, 2, "u"); c.rect(4, 10, 20, 3, "T")
  // a splintered left end
  c.rect(1, 5, 3, 7, "t"); c.px(0, 7, "t"); c.px(0, 10, "T"); c.px(2, 4, "u"); c.rect(1, 10, 3, 2, "T"); c.px(1, 5, "U"); c.px(0, 7, "U")
  for (const [x, y, n] of [[7, 7, 4], [14, 9, 5], [10, 11, 4], [16, 6, 3]]) c.hline(x, y, n, y > 9 ? "k" : "T")
  // the hollow end, facing right
  c.ellipse(24, 8, 5, 6, "U"); c.ellipse(24, 8, 3, 4, "T"); c.ellipse(25, 8, 2, 3, "k"); c.px(22, 5, "u"); c.vline(19, 5, 7, "T")
  c.poly([6, 2, 10, 1, 17, 1, 20, 3, 18, 4, 13, 5, 8, 4], "m"); c.hline(10, 1, 6, "M"); c.px(7, 2, "M"); c.vline(9, 4, 2, "m"); c.vline(15, 4, 3, "m")
})

sprite("stump_a", { w: 24, h: 19, outline: "k" }, (c) => {
  c.rect(4, 6, 16, 12, "t"); c.rect(4, 6, 4, 12, "u"); c.rect(15, 6, 5, 12, "T")
  for (const [x, y] of [[9, 11], [12, 13], [10, 15], [13, 10]]) c.vline(x, y, 3, "T")
  c.poly([4, 12, 4, 19, 0, 19], "u"); c.poly([20, 12, 24, 19, 20, 19], "T"); c.poly([10, 16, 13, 19, 8, 19], "t")
  c.rect(4, 18, 16, 1, "T")
  // the cut top with rings
  c.ellipse(12, 5, 8, 4, "U"); c.ellipse(12, 5, 5, 2, "u", true); c.px(12, 5, "t"); c.px(11, 5, "t"); c.hline(8, 8, 9, "u")
  c.px(18, 3, "t"); c.px(19, 4, "t")
  // moss
  c.rect(0, 17, 5, 2, "m"); c.px(1, 17, "M"); c.px(2, 16, "m"); c.rect(4, 6, 3, 2, "m"); c.px(4, 8, "m"); c.px(5, 6, "M"); c.px(4, 5, "m"); c.px(5, 4, "M")
})
sprite("stump_b", { w: 15, h: 15, outline: "k" }, (c) => {
  c.rect(3, 7, 9, 7, "t"); c.rect(3, 7, 2, 7, "u"); c.rect(9, 7, 3, 7, "T")
  c.poly([3, 10, 3, 15, 0, 15], "u"); c.poly([12, 10, 15, 15, 12, 15], "T"); c.rect(3, 14, 9, 1, "T")
  c.ellipse(7, 7, 5, 2, "U"); c.px(7, 7, "u"); c.px(6, 7, "u"); c.px(8, 9, "T")
  // a sprout: the forest grows back
  c.vline(9, 2, 5, "f"); c.px(10, 1, "l"); c.px(11, 0, "l"); c.px(11, 1, "f"); c.px(8, 3, "l"); c.px(7, 2, "l"); c.px(7, 3, "f")
  c.rect(0, 13, 3, 2, "m"); c.px(1, 13, "M")
})

// ---------------------------------------------------------------------------------------------
// mushrooms: red toadstools (cream spots = glow key "1") and slender violet bells (spots = key "2"),
// each with a "<name>_glow" night mask: the spots plus a dithered halo, in the key colour only
// ---------------------------------------------------------------------------------------------
function mush(name, key, grid) {
  const rows = grid.trim().split("\n").map((r) => r.trim())
  const bw = rows[0].length + 2, bh = rows.length + 2 // with the outline
  sprite(name, { outline: "k" }, grid)
  const m = 6, R = 6.5
  sprite(name + "_glow", { w: bw + m * 2, h: bh + m }, (c) => {
    c.stamp(name, m, m)
    const keys = [], solid = new Set()
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
      if (c.is(x, y, key)) keys.push([x, y])
      else if (c.is(x, y, "*")) { solid.add(x + y * 1000); c.px(x, y, "_") }
    }
    for (let y = 0; y < c.h - 1; y++) for (let x = 0; x < c.w; x++) {
      if (solid.has(x + y * 1000) || c.is(x, y, key)) continue
      let d = 99
      for (const [kx, ky] of keys) d = Math.min(d, Math.hypot(kx - x, ky - y))
      if (d <= R && (1 - d / R) * 0.62 > bay(x, y)) c.px(x, y, key)
    }
  })
}
mush("mush_red_a", "1", `
  .....ddddd.....
  ...dd1ddddde...
  ..ded11ddd1dd..
  .deeddddd11ddD.
  .ded1dddddddDD.
  ded11ddd1ddddDD
  dddddddd11ddDDD
  .DDDDDDDDDDDDD.
  .....ppppP.....
  .....pppPP.....
  .....pppPP.....
  ....ppppPPP....`)
mush("mush_red_b", "1", `
  ....dddd.........
  ..dd1ddde........
  .ded1dd1dD.......
  .dedddd11D.......
  ded1ddddDDD..ddd.
  .DDDDDDDDD..d1ddD
  ....ppP....ded1dD
  ....ppP.....DDDD.
  ....ppP..dd..pP..
  ...pppPPd1dD.pP..
  ...pppPPDDDD.pP..
  ...pppPP.pP.ppPP.`)
mush("mush_red_c", "1", `
  .ddd.....
  d1ddD.dd.
  dd1DDd1dD
  .pP..DDD.
  .pP...pP.`)
mush("mush_violet_a", "2", `
  ....vvv....
  ...wvvvv...
  ..wv2vvvV..
  ..wvvvv2V..
  .wv2vvvvVV.
  .wvvvv2vVV.
  wvv2vvvvvVV
  vVVVVVVVVVV
  ....ppP....
  ....ppP....
  ....pP.....
  ....pP.....
  ...ppP.....
  ...ppPP....`)
mush("mush_violet_b", "2", `
  ...vv........
  ..wvvV.......
  .wv2vVV...vv.
  .wvvv2V..wvvV
  wv2vvvVVwv2vV
  vVVVVVVVvVVVV
  ...pP.....pP.
  ...pP.....pP.
  ...pP.vv..pP.
  ..ppP.w2V.pP.
  ..pP.vVVVVpP.
  ..pP...pP.pPP`)
mush("mush_violet_c", "2", `
  .vv....
  wv2V.v.
  vVVVw2V
  .pP.VVV
  .pP..p.`)
// light pools on the ground under glowing mushrooms (flat decals for the glow batches)
for (const [name, key] of [["glow_pool_red", "1"], ["glow_pool_violet", "2"]]) {
  sprite(name, { w: 26, h: 12 }, (c) => {
    for (let y = 0; y < 12; y++) for (let x = 0; x < 26; x++) {
      const d = Math.hypot((x - 12.5) / 13, (y - 5.5) / 6)
      if (d < 1 && (1 - d) * 0.55 > bay(x, y)) c.px(x, y, key)
    }
  })
}

// ---------------------------------------------------------------------------------------------
// light shafts: dithered diagonal bands of warm light (no outline; draw them late, without depth write)
// ---------------------------------------------------------------------------------------------
function shaft(name, w, h, bands) {
  sprite(name, { w, h }, (c) => {
    const slope = h * 0.36
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const xs = x - slope * (y / h)
      let dens = 0, core = false
      for (const [x0, bw, s] of bands) {
        const u = (xs - x0) / bw
        if (u < 0 || u > 1) continue
        const p = Math.sin(u * Math.PI)
        if (s * (0.4 + 0.6 * p) > dens) { dens = s * (0.4 + 0.6 * p); core = p > 0.86 }
      }
      const d = dens * (1 - 0.72 * (y / h)) * Math.min(1, (y + 1) / 5)
      if (d > bay(x, y)) c.px(x, y, core && d > 0.36 ? "5" : "4")
    }
  })
}
shaft("shaft_a", 72, 112, [[1, 15, 0.62], [21, 9, 0.44]])
shaft("shaft_b", 44, 80, [[1, 13, 0.56]])
shaft("shaft_c", 68, 96, [[1, 7, 0.4], [11, 12, 0.6], [25, 6, 0.36]])

// ---------------------------------------------------------------------------------------------
// ground decals (seen from above, no outline)
// ---------------------------------------------------------------------------------------------
sprite("shadow", { w: 32, h: 14 }, ellipse(16, 7, 15, 6, "S"))
sprite("shadow_s", { w: 14, h: 7 }, ellipse(7, 3, 6, 3, "S"))

// fallen leaves in a little drift
function leafPile(name, w, h, seed, n) {
  sprite(name, { w, h }, (c) => {
    const rnd = c.rng(seed)
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd())
      const x = Math.round(w / 2 - 1 + Math.cos(a) * r * (w / 2 - 2)), y = Math.round(h / 2 - 1 + Math.sin(a) * r * (h / 2 - 1.5))
      const k = "yYz"[Math.floor(rnd() * 3)]
      c.px(x, y, k); c.px(x + 1, y + (i % 3 === 0 ? 1 : 0), k === "z" ? "y" : k === "y" ? "Y" : "y")
    }
  })
}
leafPile("leaves_a", 18, 9, 3, 11)
leafPile("leaves_b", 11, 6, 8, 5)

function dirt(name, w, h, seed) {
  sprite(name, { w, h }, (c) => {
    const rnd = c.rng(seed), cx = w / 2, cy = h / 2
    c.ellipse(cx, cy, cx - 2, cy - 2, "E")
    for (let i = 0; i < 9; i++) {
      const a = rnd() * Math.PI * 2
      c.circ(Math.round(cx + Math.cos(a) * (cx - 5)), Math.round(cy + Math.sin(a) * (cy - 4)), 2 + Math.floor(rnd() * 2), "E")
    }
    const inner = []
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      if (c.is(x, y, "E") && c.is(x - 1, y, "E") && c.is(x + 1, y, "E") && c.is(x, y - 1, "E") && c.is(x, y + 1, "E")) inner.push([x, y])
    }
    for (const [x, y] of inner) c.px(x, y, "g")
    for (let i = 0; i < w / 3; i++) {
      const x = 3 + Math.floor(rnd() * (w - 8)), y = 3 + Math.floor(rnd() * (h - 6))
      if (c.is(x, y, "g") && c.is(x + 2, y, "g")) c.hline(x, y, 2 + Math.floor(rnd() * 2), rnd() < 0.7 ? "G" : "E")
    }
    for (let i = 0; i < 3; i++) {
      const x = 5 + Math.floor(rnd() * (w - 12)), y = 4 + Math.floor(rnd() * (h - 9))
      if (c.is(x, y, "g") && c.is(x + 1, y + 1, "g")) { c.px(x, y, i ? "y" : "z"); c.px(x + 1, y, "Y") }
    }
  })
}
dirt("dirt_a", 40, 24, 2)
dirt("dirt_b", 24, 15, 9)
dirt("dirt_c", 56, 30, 5)

// a strip of forest path that tiles left-right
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
  // fallen leaves and a root across the track
  for (const [x, y, k] of [[10, 7, "y"], [28, 14, "z"], [40, 20, "Y"], [54, 18, "y"], [3, 19, "Y"], [47, 5, "z"]]) { c.px(x, y, k); c.px(x + 1, y, k === "Y" ? "y" : "Y") }
  c.hline(29, 9, 4, "E"); c.px(33, 10, "E"); c.px(34, 10, "E"); c.px(28, 8, "E")
  // moss creeping in from both edges
  for (const x of [4, 5, 18, 19, 20, 37, 52, 53]) if (c.is(x, 4, "gE")) c.px(x, 4 + (x % 2), "m")
  for (const x of [9, 10, 25, 42, 43, 44, 60]) c.px(x, 21, "m")
})

// the stream, seen from above: a strip that tiles left-right; 4 frames (use { frames: 4, fps: 4 }),
// the ripples travel 8 px a frame over a 32 px period, so the loop is seamless
const STREAM_H = 28
function streamEdge(x) {
  const T = Math.PI * 2 / 64
  return [3 + Math.round(1.5 * Math.sin(x * T * 2 + 1) + Math.sin(x * T * 3)), 24 + Math.round(1.5 * Math.sin(x * T * 2 + 4) + Math.sin(x * T * 5 + 2))]
}
function streamBody(c, ox, f) {
  for (let x = 0; x < 64; x++) {
    const [top, bot] = streamEdge(x)
    c.vline(ox + x, top, bot - top + 1, "x")
    c.vline(ox + x, top + 4, bot - top - 7, "W")
    c.px(ox + x, top, "E"); c.px(ox + x, top + 1, "W")         // the far bank and its shadow on the water
    c.px(ox + x, bot - 1, "X"); c.px(ox + x, bot, "E")           // the lit shallows by the near bank
    if (x % 9 < 3) c.px(ox + x, top - 1, "m")                    // moss on the lip
    if ((x + 4) % 11 < 4) c.px(ox + x, bot + 1, "A")
  }
  const RIP = [[2, 9, 5, "X"], [14, 14, 6, "X"], [24, 10, 4, "X"], [8, 18, 5, "X"], [21, 19, 6, "X"], [30, 15, 3, "3"], [5, 12, 2, "3"], [17, 7, 3, "X"], [27, 17, 2, "3"]]
  for (let rep = 0; rep < 2; rep++) for (const [rx, ry, len, k] of RIP) {
    for (let i = 0; i < len; i++) {
      const x = (rx + rep * 32 + f * 8 + i) % 64
      if (c.is(ox + x, ry, "Wx")) c.px(ox + x, ry, k)
    }
  }
}
sprite("stream", { w: 256, h: STREAM_H }, (c) => { for (let f = 0; f < 4; f++) streamBody(c, f * 64, f) })
// a still frame with pebbles and a lily pad, to break the repeat (static: do not animate)
sprite("stream_stones", { w: 64, h: STREAM_H }, (c) => {
  streamBody(c, 0, 0)
  for (const [x, y] of [[12, 16], [41, 11]]) {
    c.rect(x, y, 5, 3, "r"); c.hline(x + 1, y - 1, 3, "q"); c.hline(x, y + 2, 5, "R"); c.px(x + 1, y, "Q"); c.hline(x + 1, y - 1, 2, "m"); c.hline(x - 1, y + 3, 7, "W")
  }
  c.rect(27, 19, 3, 2, "r"); c.px(27, 19, "q"); c.hline(27, 21, 3, "W")
  c.rect(52, 15, 4, 3, "m"); c.px(52, 15, "M"); c.px(53, 15, "M"); c.px(55, 16, "x"); c.px(54, 18, "W")
})
// a pool where the stream starts or ends
sprite("pond", { w: 44, h: 26 }, (c) => {
  c.ellipse(22, 13, 20, 11, "E"); c.ellipse(22, 13, 19, 10, "x"); c.ellipse(22, 14, 15, 7, "W")
  for (let x = 4; x < 40; x++) for (let y = 14; y < 25; y++) if (c.is(x, y, "x") && c.is(x, y + 1, "E")) c.px(x, y, "X")
  for (const [x, y, n, k] of [[12, 11, 5, "X"], [24, 15, 6, "X"], [18, 18, 4, "X"], [29, 10, 2, "3"], [15, 14, 2, "3"]]) c.hline(x, y, n, k)
  c.rect(30, 17, 4, 3, "m"); c.px(30, 17, "M"); c.px(31, 17, "M"); c.px(33, 18, "W")
  for (const x of [6, 7, 8, 20, 21, 34, 35]) c.px(x, c.is(x, 3, "E") ? 2 : c.is(x, 4, "E") ? 3 : 5, "m")
})
// the log bridge, seen from above: five lashed logs laid across the stream (flat decal, 26 x 40)
sprite("log_bridge", { w: 28, h: 42 }, (c) => {
  const tops = [3, 1, 2, 1, 3], bots = [39, 41, 40, 41, 38]
  for (let i = 0; i < 5; i++) {
    const x = 2 + i * 5, y0 = tops[i], y1 = bots[i]
    c.rect(x, y0, 4, y1 - y0, "t"); c.vline(x, y0, y1 - y0, "u"); c.vline(x + 3, y0, y1 - y0, "T")
    c.hline(x, y0, 4, "U"); c.px(x + 3, y0, "u"); c.hline(x, y1 - 1, 4, "T")
    for (let y = y0 + 5 + i * 2; y < y1 - 4; y += 9) c.vline(x + 1 + (i % 2), y, 3, "T")
    c.vline(x + 4, Math.max(y0, tops[i + 1] ?? y0), Math.min(y1, bots[i + 1] ?? y1) - Math.max(y0, tops[i + 1] ?? y0), "k")
  }
  c.vline(26, 3, 35, "_")
  // rope lashings and a little moss
  for (const y of [8, 32]) { c.hline(2, y, 24, "G"); c.hline(2, y + 1, 24, "E"); for (let x = 4; x < 26; x += 5) c.px(x, y, "p") }
  c.rect(2, 17, 3, 4, "m"); c.px(2, 18, "M"); c.px(3, 17, "M"); c.rect(19, 24, 4, 2, "m"); c.px(20, 24, "M"); c.px(13, 13, "m"); c.px(14, 13, "m")
  ink(c)
})


// ---------------------------------------------------------------------------------------------
// deep wood (the walking forest, src/zones/forest.js): giant trunks and a giant pine whose tops vanish
// into a closed canopy, hanging leaf masses, the canopy seen from below (flat decals overhead), stepping
// stones, reeds and woodland flowers
// ---------------------------------------------------------------------------------------------
// a giant trunk, 200 px (~14 units): the top fades into the canopy's shade, branch stubs, moss and ivy
sprite("trunk_giant", { w: 30, h: 200, outline: "k" }, (c) => {
  trunk(c, 8, 0, 14, 200)
  c.rect(8, 0, 14, 26, "T"); c.rect(16, 0, 6, 26, "K"); c.dither(8, 26, 14, 16, "T", "t", 0.5)
  c.line(8, 30, 1, 20, "t", 3); c.line(21, 44, 28, 34, "T", 3); c.line(8, 70, 3, 64, "t", 2)
  c.px(1, 19, "U"); c.px(28, 33, "u")
  const rnd = c.rng(21)
  for (let y = 120; y < 190; y += 3) { const x = 8 + Math.floor(rnd() * 4); c.px(x, y, rnd() < 0.5 ? "m" : "f"); if (rnd() < 0.5) c.px(x + 1, y + 1, "M") }
  c.rect(10, 150, 3, 2, "m"); c.px(10, 150, "M"); c.rect(9, 168, 4, 2, "f"); c.px(11, 168, "l")
})
sprite("trunk_tall", { w: 22, h: 150, outline: "k" }, (c) => {
  trunk(c, 6, 0, 10, 150)
  c.rect(6, 0, 10, 20, "T"); c.rect(12, 0, 4, 20, "K"); c.dither(6, 20, 10, 10, "T", "t", 0.5)
  c.line(6, 26, 1, 18, "t", 2); c.line(15, 40, 20, 33, "T", 2)
  c.rect(7, 120, 3, 2, "m"); c.px(7, 120, "M")
})
pine("pine_giant", 64, 196, 12, 6, 2.4, 20, 14, 3)

// deep-canopy leaf lobes: shadow K, base O, lit s, glint F
function darkCrown(c, lobes) {
  const order = [...lobes].sort((p, q) => p[1] - q[1])
  for (const [x, y, r] of order) {
    c.circ(x, y, r, "K")
    c.circ(x - 1, y - 1, r - 2, "O")
    if (r >= 6) c.circ(x - 2, y - 3, r - 4, "s")
    if (r >= 9) { c.px(x - 4, y - 5, "F"); c.px(x - 3, y - 6, "F"); c.px(x - 5, y - 4, "F") }
  }
}
function darkTicks(c, seed, n) {
  const rnd = c.rng(seed)
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd() * c.w), y = Math.floor(rnd() * c.h)
    if (c.is(x, y, "O") && c.is(x + 1, y + 1, "O")) { c.px(x, y, "K"); c.px(x + 1, y + 1, "K") }
    else if (c.is(x, y, "s") && c.is(x + 1, y, "s")) c.px(x, y, "O")
  }
}
// a hanging mass of leaves (billboard, placed high on the trunks and along the sides)
for (const [name, w, h, seed] of [["canopy_hang_a", 120, 58, 3], ["canopy_hang_b", 92, 50, 8], ["canopy_hang_c", 140, 46, 13]]) {
  sprite(name, { w, h, outline: "k" }, (c) => {
    const rnd = c.rng(seed), lobes = []
    for (let x = 10; x < w - 8; x += 9 + Math.floor(rnd() * 5)) lobes.push([x, 13 + Math.floor(rnd() * 5), 10 + Math.floor(rnd() * 4)])
    for (let x = 14; x < w - 12; x += 11 + Math.floor(rnd() * 8)) lobes.push([x, h - 14 - Math.floor(rnd() * 8), 7 + Math.floor(rnd() * 5)])
    for (let x = 8; x < w - 8; x += 16 + Math.floor(rnd() * 10)) lobes.push([x, h - 7, 4 + Math.floor(rnd() * 2)])
    darkCrown(c, lobes)
    darkTicks(c, seed, w * 2)
  })
}
// the canopy seen from below: a big leaf mass, some with gaps where the sky peeks through (flat decal)
for (const [name, n, seed, gaps] of [["canopy_under_a", 96, 5, 3], ["canopy_under_b", 80, 11, 2], ["canopy_under_c", 96, 17, 0]]) {
  sprite(name, { w: n, h: n }, (c) => {
    const rnd = c.rng(seed), m = n / 2
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (m - 14)
      c.circ(Math.round(m + Math.cos(a) * r), Math.round(m + Math.sin(a) * r), 8 + Math.floor(rnd() * 7), "K")
    }
    for (let i = 0; i < 34; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (m - 16)
      const x = Math.round(m + Math.cos(a) * r), y = Math.round(m + Math.sin(a) * r), rr = 3 + Math.floor(rnd() * 5)
      c.circ(x, y, rr, "O"); if (rr > 5) c.circ(x - 1, y - 1, rr - 3, "s")
    }
    for (let i = 0; i < gaps; i++) {
      const x = Math.round(m + (rnd() - 0.5) * m), y = Math.round(m + (rnd() - 0.5) * m), rr = 2 + Math.floor(rnd() * 2)
      c.circ(x, y, rr + 1, "8"); c.circ(x, y, rr, "7"); c.px(x - rr, y, "8"); c.px(x + rr, y - 1, "8")
    }
  })
}
// stepping stones across the stream, seen from above (flat decal, laid along the way across)
sprite("stepping_stones", { w: 22, h: 44 }, (c) => {
  for (const [x, y, rx, ry] of [[11, 6, 7, 4], [9, 17, 6, 4], [12, 28, 7, 4], [10, 38, 6, 4]]) {
    c.ellipse(x, y + 1, rx, ry, "W"); c.ellipse(x, y, rx, ry, "R"); c.ellipse(x - 1, y - 1, rx - 1, ry - 1, "r")
    c.ellipse(x - 2, y - 1, rx - 3, ry - 2, "q"); c.px(x - 3, y - 2, "Q"); c.hline(x - 2, y - ry, 3, "m")
  }
})
// reeds with cattails for the banks, and woodland flowers
sprite("reeds_a", { w: 15, h: 22, outline: "o" }, (c) => {
  for (const [x, top, lean] of [[2, 9, -1], [5, 3, 0], [7, 6, 1], [10, 2, 0], [12, 8, 1]]) { c.line(x, 21, x + lean, top, "f"); c.px(x + lean, top, "l") }
  for (const [x, y] of [[5, 4], [10, 3]]) { c.rect(x, y, 2, 5, "t"); c.vline(x, y, 5, "u"); c.px(x, y - 1, "9") }
  c.line(4, 21, 4, 12, "l"); c.line(9, 21, 9, 10, "F")
})
sprite("reeds_b", { w: 11, h: 16, outline: "o" }, (c) => {
  for (const [x, top, lean] of [[1, 6, -1], [4, 2, 0], [6, 4, 1], [9, 7, 1]]) { c.line(x, 15, x + lean, top, "f"); c.px(x + lean, top, "l") }
  c.rect(4, 3, 2, 4, "t"); c.vline(4, 3, 4, "u"); c.px(4, 2, "9"); c.line(3, 15, 3, 8, "F")
})
sprite("bluebells", { w: 13, h: 10, outline: "o" }, (c) => {
  for (const [x, top] of [[2, 3], [6, 1], [10, 2]]) { c.vline(x, top, 10 - top, "f"); c.px(x + 1, top, "f") }
  for (const [x, y] of [[3, 4], [3, 6], [7, 2], [7, 4], [8, 6], [11, 3], [11, 5], [1, 7]]) { c.px(x, y, "0"); c.px(x, y + 1, "V") }
  c.px(5, 8, "l"); c.px(9, 8, "l")
})
sprite("anemones", { w: 13, h: 8, outline: "o" }, (c) => {
  for (const [x, top] of [[2, 3], [6, 2], [10, 4]]) c.vline(x, top, 8 - top, "f")
  for (const [x, y] of [[2, 2], [6, 1], [10, 3]]) { c.px(x - 1, y, "p"); c.px(x + 1, y, "p"); c.px(x, y - 1, "p"); c.px(x, y + 1, "P"); c.px(x, y, "z") }
  c.px(4, 6, "l"); c.px(8, 6, "l")
})

// ---------------------------------------------------------------------------------------------
// repeating textures
// ---------------------------------------------------------------------------------------------
// 64x64 mossy ground: dark base, tone-on-tone moss patches, blade marks, sparse leaf litter and twigs; wraps
sprite("ground", { w: 64, h: 64 }, (c) => {
  const N = 64, rnd = c.rng(33)
  const P = (x, y, k) => c.px(((x % N) + N) % N, ((y % N) + N) % N, k)
  c.rect(0, 0, N, N, "a")
  for (const [bx, by, rx, ry, k] of [[14, 12, 9, 5, "B"], [44, 22, 11, 6, "B"], [26, 46, 12, 6, "B"], [58, 52, 8, 5, "B"], [4, 34, 6, 4, "B"],
    [34, 8, 4, 2, "b"], [10, 54, 5, 2, "b"], [52, 38, 4, 2, "b"]]) {
    for (let y = -ry; y <= ry; y++) {
      const half = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry + 0.5))) + ((y & 1) ? 1 : 0)
      for (let x = -half; x <= half; x++) P(bx + x, by + y, k)
    }
  }
  const used = []
  const far = (x, y, dx0, dy0) => !used.some(([ux, uy]) => {
    const dx = Math.min(Math.abs(ux - x), N - Math.abs(ux - x)), dy = Math.min(Math.abs(uy - y), N - Math.abs(uy - y))
    return dx < dx0 && dy < dy0
  })
  let tries = 0, n = 0
  while (n < 22 && tries++ < 400) {
    const x = Math.floor(rnd() * N), y = Math.floor(rnd() * N)
    if (!far(x, y, 7, 6)) continue
    used.push([x, y]); n++
    const kind = n % 3
    if (kind === 0) { P(x, y, "b"); P(x, y + 1, "b"); P(x + 1, y + 2, "A"); P(x + 2, y + 1, "b") }
    else if (kind === 1) { P(x, y, "A"); P(x + 1, y + 1, "A"); P(x + 2, y, "A") }
    else { P(x, y, "b"); P(x + 1, y + 1, "A"); P(x - 1, y + 1, "A") }
  }
  // leaf litter: two-pixel leaves in amber, rust and yellow, each with a dark pixel of shade under it
  n = 0; tries = 0
  while (n < 8 && tries++ < 400) {
    const x = Math.floor(rnd() * N), y = Math.floor(rnd() * N)
    if (!far(x, y, 6, 5)) continue
    used.push([x, y]); n++
    const k = "yYzyY"[n % 5], k2 = k === "z" ? "y" : k === "y" ? "Y" : "y"
    if (n % 2) { P(x, y, k); P(x + 1, y, k2); P(x + 1, y + 1, "A") } else { P(x, y, k); P(x + 1, y + 1, k2); P(x, y + 1, "A") }
  }
  // a few twigs
  n = 0; tries = 0
  while (n < 3 && tries++ < 400) {
    const x = Math.floor(rnd() * N), y = Math.floor(rnd() * N)
    if (!far(x, y, 8, 6)) continue
    used.push([x, y]); n++
    P(x, y, "E"); P(x + 1, y, "E"); P(x + 2, y + 1, "E"); P(x + 3, y + 1, "E"); if (n % 2) P(x + 2, y - 1, "E")
  }
})

// 64x64 trodden dirt, for a wider path or a clearing floor; wraps
sprite("path_tile", { w: 64, h: 64 }, (c) => {
  const N = 64, rnd = c.rng(17)
  const P = (x, y, k) => c.px(((x % N) + N) % N, ((y % N) + N) % N, k)
  c.rect(0, 0, N, N, "g")
  const used = []
  let tries = 0, n = 0
  while (n < 34 && tries++ < 600) {
    const x = Math.floor(rnd() * N), y = Math.floor(rnd() * N)
    if (used.some(([ux, uy]) => Math.min(Math.abs(ux - x), N - Math.abs(ux - x)) < 7 && Math.min(Math.abs(uy - y), N - Math.abs(uy - y)) < 5)) continue
    used.push([x, y]); n++
    const kind = n % 6
    if (kind < 3) for (let i = 0; i < 3 + kind; i++) P(x + i, y, "G")           // dry streaks
    else if (kind === 3) { P(x, y, "E"); P(x + 1, y, "E") }                        // dents
    else if (kind === 4) { P(x, y, "q"); P(x + 1, y, "r"); P(x, y + 1, "r") }      // pebbles
    else { const k = n % 4 < 2 ? "y" : "z"; P(x, y, k); P(x + 1, y, "Y"); P(x + 1, y + 1, "E") } // leaves
  }
})

// the far canopy band: three ranks of trees, hazy teal so it sits behind everything; tiles left-right.
// Sky shows above the ragged top and through a few gaps. The lowest rows fade into the ground shadow colour.
sprite("canopy", { w: 128, h: 72 }, (c) => {
  const W = 128, H = 72, T = Math.PI * 2 / W
  const wrap = (x) => ((x % W) + W) % W
  const blob = (cx, cy, r, k) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + r * 0.6) continue
      if (cy + dy >= 0 && cy + dy < H) c.px(wrap(cx + dx), cy + dy, k)
    }
  }
  const spire = (x, top, hw, bottom, k) => {
    for (let y = top; y < bottom; y++) {
      const half = Math.min(hw, Math.floor((y - top) * 0.45) + ((y - top) % 5 === 4 ? 1 : 0))
      for (let dx = -half; dx <= half; dx++) c.px(wrap(x + dx), y, k)
    }
  }
  // light catches the top-left of every crown
  const rim = (k, hi) => {
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
      if (!c.is(x, y, k)) continue
      if (!c.is(wrap(x + 1), y - 1, k)) c.px(x, y, hi)
      break
    }
  }
  const rnd = c.rng(5)
  // far rank: round crowns and pine spires
  for (let x = 0; x < W; x += 6) blob(x, 19 + Math.round(4 * Math.sin(x * T * 2) + 3 * Math.sin(x * T * 5 + 1)), 6 + Math.floor(rnd() * 4), "I")
  for (const [x, top, hw] of [[19, 2, 6], [29, 6, 5], [70, 1, 7], [82, 7, 5], [112, 4, 6]]) spire(x, top, hw, 26, "I")
  c.rect(0, 24, W, H - 24, "I")
  for (let x = 0; x < W; x++) { let y = 0; while (y < 24 && !c.is(x, y, "I")) y++; c.vline(x, y, 24 - y, "I") } // no pinholes
  rim("I", "6")
  // middle rank
  for (let x = 3; x < W; x += 8) blob(x, 34 + Math.round(3 * Math.sin(x * T * 3 + 2) + 2 * Math.sin(x * T * 7)), 7 + Math.floor(rnd() * 4), "h")
  for (const [x, top, hw] of [[45, 20, 6], [54, 24, 5], [98, 19, 7], [125, 23, 5]]) spire(x, top, hw, 40, "h")
  c.rect(0, 38, W, H - 38, "h")
  rim("h", "I")
  // near rank: a dark interior with trunks, heavy boughs hanging over it
  c.rect(0, 46, W, H - 46, "i")
  for (const [x, w] of [[14, 2], [41, 2], [66, 2], [84, 2], [108, 2], [124, 2]]) c.rect(x, 46, w, H - 46, "H") // far trunks
  for (const [x, w] of [[5, 5], [22, 4], [32, 6], [50, 4], [58, 5], [74, 6], [91, 4], [99, 5], [115, 6]]) {
    c.rect(x, 44, w, H - 44, "h"); c.vline(x, 44, H - 44, "I"); c.rect(x + w - 2, 44, 2, H - 44, "H")
    c.px(x - 1, H - 6, "h"); c.px(x - 1, H - 5, "h"); c.px(x + w, H - 5, "H")
  }
  for (let x = 0; x < W; x += 9) blob(x + 2, 44 + Math.round(3 * Math.sin(x * T * 2 + 4) + 2 * Math.sin(x * T * 6 + 1)), 7 + Math.floor(rnd() * 3), "H")
  rim("H", "h")
  // undergrowth: ferny bumps along the foot, then the fade into the ground shadow
  for (let x = 0; x < W; x++) {
    const u = 66 + Math.round(1.5 * Math.sin(x * T * 4) + Math.sin(x * T * 9 + 2) + ((x * 5) % 7 === 0 ? -1 : 0))
    c.vline(x, u, H - u, "H"); c.px(x, u, "h")
  }
  c.dither(0, 68, W, 2, "H", "S", 0.25)
  c.dither(0, 70, W, 2, "H", "S", 0.5)
})

sheet("forest", [
  "oak_*", "pine_*", "bush_*", "rock_*", "fern_*", "grass_*", "log_a", "log_b", "stump_*", "mush_*", "glow_pool_*",
  "shaft_*", "shadow", "shadow_s", "leaves_*", "dirt_*", "path", "stream", "stream_stones", "pond", "log_bridge",
  "trunk_giant", "trunk_tall", "canopy_hang_*", "canopy_under_*", "stepping_stones", "reeds_*", "bluebells", "anemones",
], { pad: 2 })

// ---------------------------------------------------------------------------------------------
// contact sheets (not shipped); the day/night diorama mock-up is composed by art/build-forest.mjs
// ---------------------------------------------------------------------------------------------
scene("forest_contact", { w: 420, h: 250, bg: "a" },
  pattern("ground", 0, 0, 420, 250),
  stamp("shadow", 30, 96, {}), stamp("oak_a", 2, 2), stamp("shadow", 108, 82), stamp("oak_b", 90, 4), stamp("shadow", 172, 66), stamp("oak_c", 160, 4),
  stamp("pine_a", 222, 2), stamp("pine_b", 276, 28), stamp("pine_c", 322, 60),
  stamp("shaft_a", 356, 6), stamp("shaft_b", 384, 50),
  stamp("bush_a", 6, 116), stamp("bush_berry_red", 40, 114), stamp("bush_berry_blue", 78, 117),
  stamp("rock_a", 110, 118), stamp("rock_b", 136, 124), stamp("rock_c", 152, 111),
  stamp("fern_a", 190, 120), stamp("fern_b", 216, 122), stamp("fern_c", 238, 116), stamp("grass_a", 272, 126), stamp("grass_b", 286, 126),
  stamp("log_a", 6, 142), stamp("log_b", 60, 144), stamp("stump_a", 98, 139), stamp("stump_b", 130, 143),
  stamp("mush_red_a", 156, 144), stamp("mush_red_b", 178, 144), stamp("mush_red_c", 202, 151),
  stamp("mush_violet_a", 220, 142), stamp("mush_violet_b", 238, 144), stamp("mush_violet_c", 258, 151),
  stamp("leaves_a", 276, 148), stamp("leaves_b", 300, 150),
  stamp("stream", 0, 172), stamp("stream_stones", 256, 172), stamp("log_bridge", 100, 165),
  stamp("pond", 330, 172), stamp("dirt_a", 300, 204), stamp("dirt_b", 348, 210), stamp("dirt_c", 300, 120),
  stamp("path", 0, 216), stamp("path", 64, 216), stamp("path", 128, 216), pattern("path_tile", 200, 206, 96, 40),
  stamp("shadow", 380, 206), stamp("shadow_s", 390, 226))

// the glow masks on a dark ground, in their key colours
scene("glow_contact", { w: 200, h: 44, bg: "i" },
  stamp("mush_red_a", 8, 12), stamp("mush_red_a_glow", 2, 6), stamp("mush_red_b", 36, 12), stamp("mush_red_b_glow", 30, 6),
  stamp("mush_red_c", 66, 19), stamp("mush_red_c_glow", 60, 13),
  stamp("mush_violet_a", 90, 10), stamp("mush_violet_a_glow", 84, 4), stamp("mush_violet_b", 114, 12), stamp("mush_violet_b_glow", 108, 6),
  stamp("mush_violet_c", 140, 19), stamp("mush_violet_c_glow", 134, 13),
  stamp("glow_pool_red", 160, 6), stamp("glow_pool_violet", 160, 24))

scene("canopy_contact", { w: 256, h: 96, bg: "#b3defa" },
  pattern("canopy", 0, 4, 256, 72), pattern("ground", 0, 76, 256, 20))

scene("deep_contact", { w: 420, h: 220, bg: "i" },
  stamp("trunk_giant", 4, 10), stamp("trunk_tall", 40, 60), stamp("pine_giant", 66, 14), stamp("canopy_hang_a", 130, 4), stamp("canopy_hang_b", 130, 70),
  stamp("canopy_hang_c", 230, 70), stamp("canopy_under_a", 260, 0), stamp("canopy_under_b", 330, 110), stamp("canopy_under_c", 130, 124),
  stamp("stepping_stones", 240, 130), stamp("reeds_a", 270, 140), stamp("reeds_b", 290, 146), stamp("bluebells", 310, 150), stamp("anemones", 310, 170))

scene("small_contact", { w: 150, h: 64, bg: "a" },
  stamp("fern_a", 2, 4), stamp("fern_b", 28, 6), stamp("fern_c", 50, 2), stamp("grass_a", 84, 10), stamp("grass_b", 98, 10),
  stamp("stump_a", 112, 2), stamp("stump_b", 134, 22),
  stamp("log_a", 2, 24), stamp("log_b", 52, 26), stamp("rock_a", 86, 24), stamp("rock_b", 110, 30),
  stamp("mush_red_a", 2, 46), stamp("mush_red_b", 22, 46), stamp("mush_red_c", 44, 53),
  stamp("mush_violet_a", 58, 44), stamp("mush_violet_b", 74, 46), stamp("mush_violet_c", 92, 53), stamp("leaves_a", 104, 50), stamp("leaves_b", 126, 52))
