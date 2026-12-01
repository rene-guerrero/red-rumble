// Red Rumble – Snowpeak environment: snowy pines (3 sizes), a frozen dead tree, snow-capped rocks and a boulder,
// ice crystal clusters and shards, an ice-cave mouth, a frozen waterfall (2-frame shimmer), a stone shrine with a
// hanging lantern, a stone lantern, prayer flags on a rope (2-frame flutter), a broken sled, a snowman, drifts and
// a cornice bank, ground decals, falling-snow flakes, and the repeating textures (snow ground, packed-snow path,
// the peaks band, the aurora band).
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline.
// Build with  node art/build-snow.mjs  (npm run snow)
//   -> public/sprites/snow.png + snow.json, snow-ground.png, snow-path.png, snow-peaks.png, snow-aurora.png
//
// Night glow (src/zones/scenery.js, SpriteBatch `glow: { key, color }`): the pass draws only texels of one exact
// colour. Two colours are reserved for it and used nowhere else:
//   key "1"  #c8fbff  ice glints: crystals, shards, the cave, the frozen waterfall  (glow suggestion 0x6fe8ff, cyan)
//   key "2"  #ffe0a8  lantern flames: the shrine and the stone lantern             (glow suggestion 0xffa040, warm orange)
// Add a prop to its glow batch to light just its key pixels, or its "<name>_glow" mask (key pixels + a dithered
// halo, same bottom-centre anchor, a frame m px bigger on the sides and top) for a real glow. "glow_pool_ice" and
// "glow_pool_warm" are flat light pools for the snow under a glowing prop. "waterfall" glints too (frames: 2).
// Animated strips (use { frames: n, fps }): waterfall 2, flags 2.
// Falling snow: flake_s (2x2), flake_m (3x3), flake_l (5x5), no outline, for a particle batch.

pal({
  k: "#30160d", // outline (the hero's)
  // snow
  w: "#ffffff", s: "#f2f7fd", a: "#dfe9f6", A: "#c3d4ec", d: "#9cb2dc", D: "#7086c0", // glint, light, base, shade, deep, deepest
  S: "#a9bde0", // ground shadow under props (cool blue)
  p: "#cdd9ea", P: "#afc0db", q: "#e8eff8", // packed path: base, print / rut, light streak
  // slate rock
  T: "#2c3248", t: "#4a5470", u: "#6c7a96", U: "#98a6be",
  // pine needles
  N: "#173a35", n: "#245a4a", j: "#3a7c5c", J: "#62a274",
  // wood: dark, base, light, pale; frosted dead wood
  h: "#3e2620", b: "#5e3a2a", B: "#865438", v: "#b07c52", g: "#6a5c62", G: "#9a8e96",
  // ice: deep, mid, light, pale; violet ice; cave dark
  I: "#2a4f96", i: "#3f86cc", c: "#7cccec", C: "#bdeefa", m: "#7a62c8", M: "#ad98ee", V: "#18265a",
  // warm: lantern body, lantern dark, red cloth, dark red, carrot, coal
  y: "#ffb347", Y: "#c8682a", r: "#c8463a", R: "#8a2c30", O: "#e8823a", K: "#2a2630",
  // prayer flags: yellow, green, blue (+ red r, white s)
  e: "#f2c84a", x: "#5aa860", z: "#3f7ad0",
  // peaks band: far lit, far shade, mid lit, mid shade, monastery wall
  F: "#eaf1fb", E: "#c8d6ee", H: "#d4e1f4", L: "#94acd8", W: "#efe4d2",
  // aurora: green core, green edge, violet core, violet edge
  5: "#7cffc0", 6: "#33d69a", 7: "#c79aff", 8: "#8656e0",
  1: "#c8fbff", 2: "#ffe0a8", // GLOW KEYS: ice glints, lantern flames
})

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const bay = (x, y) => (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16

// ---------------------------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------------------------
function inPoly(pts, x, y) {
  let ins = false
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins
  }
  return ins
}
// snow settles on every upward-facing surface of the given keys: `depth` rows, lit on the left of cx, shaded right
function snowCap(c, on, depth = 2, cx = c.w / 2, glint = 0) {
  const L = ["s", "a", "a", "A"], R = ["a", "A", "A", "d"], hits = []
  for (let x = 0; x < c.w; x++) for (let y = 0; y < c.h; y++) {
    if (!c.is(x, y, on) || c.is(x, y - 1, "*")) continue
    for (let i = 0; i < depth; i++) if (c.is(x, y + i, on)) hits.push([x, y + i, (x < cx ? L : R)[i]])
    if (glint && x < cx && (x * 7 + y * 3) % glint === 0) hits.push([x, y, "w"])
  }
  for (const [x, y, k] of hits) c.px(x, y, k)
}
// a drift of snow; by = the row below the mound
function mound(c, cx, by, hw, hh) {
  for (let x = -hw; x <= hw; x++) {
    const u = x / (hw + 0.5)
    const top = by - Math.max(1, Math.round(hh * Math.pow(1 - u * u, 0.7)))
    c.vline(cx + x, top, by - top, u < -0.2 ? "a" : u > 0.45 ? "A" : "a")
    c.px(cx + x, top, u < 0.35 ? "s" : "a")
    if (u > 0.55 && by - top > 2) c.px(cx + x, by - 1, "A")
  }
}
// an outline drawn by hand around the opaque pixels, keeping the canvas; `bottom: false` leaves the base open
function ink(c, k = "k", bottom = true) {
  const add = []
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (c.is(x, y, "*")) continue
    const nb = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => c.is(a, b, "*"))
    if (!nb.length) continue
    if (!bottom && y >= c.h - 1) continue
    add.push([x, y])
  }
  for (const [x, y] of add) c.px(x, y, k)
}
// icicles hanging under a row of pixels
function icicles(c, list) {
  for (const [x, y, len] of list) { c.vline(x, y, len, "C"); c.px(x, y + len - 1, "c"); if (len > 2) c.px(x, y, "1") }
}
// a hexagonal ice prism standing in the snow: lit left face, middle face, shaded right face, a glint along the lit edge
function prism(c, bx, by, ang, L, w, violet = false) {
  const dx = Math.sin(ang), dy = -Math.cos(ang), qx = Math.cos(ang), qy = Math.sin(ang)
  const hw = w / 2, sh = L - w * 0.9
  const P = (s, t) => [bx + dx * s + qx * t, by + dy * s + qy * t]
  const pts = [...P(-2, -hw), ...P(sh, -hw), ...P(L, 0), ...P(sh, hw), ...P(-2, hw)]
  const K = violet ? ["M", "M", "m", "I"] : ["C", "c", "i", "I"]
  const x0 = Math.floor(Math.min(...pts.filter((_, i) => i % 2 === 0))), x1 = Math.ceil(Math.max(...pts.filter((_, i) => i % 2 === 0)))
  const y0 = Math.floor(Math.min(...pts.filter((_, i) => i % 2))), y1 = Math.ceil(Math.max(...pts.filter((_, i) => i % 2)))
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!inPoly(pts, x + 0.5, y + 0.5)) continue
    const rx = x + 0.5 - bx, ry = y + 0.5 - by, s = rx * dx + ry * dy, t = (rx * qx + ry * qy) / hw
    let k = t < -0.38 ? K[0] : t < 0.3 ? K[1] : K[2]
    if (s > sh) k = t < 0.05 ? K[0] : K[2]
    if (t > 0.72 && s < sh) k = K[3]
    c.px(x, y, k)
  }
  // the glint: a line one pixel inside the lit edge, and the tip
  for (let s = sh * 0.35; s <= sh; s += 0.5) { const [gx, gy] = P(s, -hw + 1.1); if (c.is(Math.floor(gx), Math.floor(gy), K[0] + K[1])) c.px(Math.floor(gx), Math.floor(gy), "1") }
  const [tx, ty] = P(L - 1.2, 0); c.px(Math.floor(tx), Math.floor(ty), "1")
}
// the glow mask of a sprite: its key pixels plus a dithered halo, frame = sprite + m on the sides and top
function glowMask(name, key, bw, bh, m = 6, R = 6, dens = 0.6) {
  sprite(name + "_glow", { w: bw + m * 2, h: bh + m }, (c) => {
    c.stamp(name, m, m)
    const keys = [], solid = new Set()
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
      if (c.is(x, y, key)) keys.push([x, y])
      else if (c.is(x, y, "*")) { solid.add(x + y * 1000); c.px(x, y, "_") }
    }
    for (let y = 0; y < c.h - 1; y++) for (let x = 0; x < c.w; x++) {
      if (c.is(x, y, key)) continue
      const onSolid = solid.has(x + y * 1000), r = onSolid ? 3 : R
      let d = 99
      for (const [kx, ky] of keys) d = Math.min(d, Math.hypot(kx - x, ky - y))
      if (d <= r && (1 - d / r) * (onSolid ? 0.45 : dens) > bay(x, y)) c.px(x, y, key)
    }
  })
}

// ---------------------------------------------------------------------------------------------
// snowy pines: stacked boughs with drooping teeth, snow lying on every bough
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
    c.rect(cx - 2, foot - 2, 5, h - foot + 2, "B"); c.vline(cx - 2, foot - 2, h - foot + 2, "v"); c.rect(cx + 1, foot - 2, 2, h - foot + 2, "b")
    c.rect(cx - 2, foot, 5, 3, "h")
    for (let i = tiers - 1; i >= 0; i--) {
      const y0 = top + i * step, hw = Math.round(hw0 + i * grow)
      bough(c, cx, y0, hw, th, seed + i, false)
      // the snow load on this bough: a blanket over its upper half, wavy along its lower edge
      for (let y = 0; y <= th; y++) {
        const half = Math.max(1, Math.round(hw * Math.pow(y / th, 0.85)))
        for (let x = -half; x <= half; x++) {
          const sb = Math.round(th * 0.55 + 1.6 * Math.sin(x * 1.1 + seed + i * 2) + (Math.abs(x) > half - 2 ? 1 : 0))
          if (y > sb) continue
          let k = x < -half * 0.25 ? "s" : x < half * 0.45 ? "a" : "A"
          if (y === sb) k = x < 0 ? "A" : "d"
          if (y === 0 || (x === -half && y < sb)) k = "s"
          c.px(cx + x, y0 + y, k)
        }
      }
    }
    c.vline(cx, 0, 4, "s"); c.px(cx + 1, 3, "a")
    // snow in the shadow just under each bough's teeth
    const sh = []
    for (let y = 1; y < c.h; y++) for (let x = 0; x < c.w; x++) if (c.is(x, y, "saA") && c.is(x, y - 1, "NnjJ")) sh.push([x, y, c.is(x, y, "A") || x > cx ? "d" : "A"])
    for (const [x, y, k] of sh) c.px(x, y, k)
    // sparkles on the lit side
    for (let y = 0; y < c.h; y++) for (let x = 0; x < cx - 2; x++) if (c.is(x, y, "s") && (x * 7 + y * 5) % 23 === 0) c.px(x, y, "w")
    mound(c, cx, h, Math.round(w * 0.3), 3)
  })
}
pine("pine_a", 46, 96, 6, 5, 3, 16, 12, 1)
pine("pine_b", 38, 74, 5, 5, 2.8, 14, 10, 4)
pine("pine_c", 26, 46, 3, 4, 3, 12, 9, 2)

// ---------------------------------------------------------------------------------------------
// a frozen dead tree: bare frosted branches, snow on top, icicles under
// ---------------------------------------------------------------------------------------------
sprite("dead_tree", { w: 40, h: 58, outline: "k" }, (c) => {
  const rnd = c.rng(5)
  const branch = (x, y, ang, len, wd, depth) => {
    const x2 = x + Math.sin(ang) * len, y2 = y - Math.cos(ang) * len
    c.line(Math.round(x), Math.round(y), Math.round(x2), Math.round(y2), "g", wd)
    if (depth > 0) {
      branch(x2, y2, ang - 0.42 - rnd() * 0.3, len * 0.68, Math.max(1, wd - 1), depth - 1)
      branch(x2, y2, ang + 0.38 + rnd() * 0.3, len * 0.6, Math.max(1, wd - 1), depth - 1)
    }
  }
  c.line(20, 57, 19, 30, "g", 4)
  branch(19, 32, -0.1, 12, 3, 3)
  branch(19, 40, 0.95, 9, 2, 2)
  branch(20, 44, -1.0, 8, 2, 1)
  // light the left edges, shade the right
  const sh = []
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (!c.is(x, y, "g")) continue
    if (!c.is(x - 1, y, "*")) sh.push([x, y, "G"])
    else if (!c.is(x + 1, y, "*")) sh.push([x, y, "h"])
  }
  for (const [x, y, k] of sh) c.px(x, y, k)
  // a knot hole and bark splits on the trunk
  c.px(19, 47, "h"); c.px(20, 47, "h"); c.vline(21, 50, 4, "h"); c.vline(18, 38, 3, "h")
  snowCap(c, "gGh", 1, 30)
  // icicles under the near-horizontal limbs
  const under = []
  for (let y = 10; y < 46; y++) for (let x = 0; x < c.w; x++) {
    if (c.is(x, y, "gGh") && !c.is(x, y + 1, "*") && c.is(x - 1, y, "gGhsaA") && c.is(x + 1, y, "gGhsaA") && (x * 13 + y * 7) % 5 === 0) under.push([x, y + 1, 1 + ((x + y) % 3)])
  }
  icicles(c, under)
  // roots and the drift around them
  c.line(17, 57, 13, 57, "h"); c.line(23, 57, 27, 57, "h")
  mound(c, 20, 58, 13, 4); mound(c, 28, 58, 6, 3)
})

// ---------------------------------------------------------------------------------------------
// slate rocks under snow
// ---------------------------------------------------------------------------------------------
sprite("rock_a", { w: 22, h: 15, outline: "k" }, (c) => {
  c.poly([2, 15, 0, 9, 4, 3, 11, 1, 17, 4, 21, 10, 20, 15], "u")
  c.poly([13, 5, 17, 4, 21, 10, 20, 15, 11, 15], "t")
  c.poly([4, 3, 11, 1, 13, 5, 6, 7], "U")
  c.line(12, 6, 10, 12, "T"); c.px(7, 10, "t"); c.px(16, 11, "T")
  snowCap(c, "TtuU", 3, 13, 5)
  mound(c, 6, 15, 7, 3); mound(c, 18, 15, 5, 2)
})
sprite("rock_b", { w: 12, h: 8, outline: "k" }, (c) => {
  c.poly([1, 8, 0, 4, 3, 1, 8, 0, 12, 4, 11, 8], "u")
  c.poly([7, 2, 9, 2, 12, 4, 11, 8, 6, 8], "t")
  snowCap(c, "TtuU", 2, 7)
  mound(c, 3, 8, 4, 2)
})
sprite("boulder", { w: 40, h: 28, outline: "k" }, (c) => {
  c.poly([2, 28, 0, 18, 3, 9, 11, 3, 22, 1, 31, 5, 38, 13, 40, 28], "u")
  c.poly([24, 6, 31, 5, 38, 13, 40, 28, 22, 28, 27, 16], "t")
  c.poly([3, 9, 11, 3, 22, 1, 24, 6, 12, 10], "U")
  // a cleft and a fracture from the shaded corner, frost in the cracks
  c.line(14, 11, 17, 20, "T"); c.line(17, 20, 16, 25, "T"); c.px(15, 12, "C")
  c.line(30, 9, 34, 15, "T"); c.px(8, 19, "t"); c.px(9, 21, "t"); c.px(26, 23, "T")
  snowCap(c, "TtuU", 4, 22, 6)
  // a lip of snow sliding over the shaded side
  c.px(32, 7, "A"); c.px(33, 8, "A"); c.px(36, 11, "A")
  icicles(c, [[35, 13, 2], [37, 15, 1]])
  mound(c, 9, 28, 10, 4); mound(c, 33, 28, 8, 3); mound(c, 22, 28, 5, 2)
})

// ---------------------------------------------------------------------------------------------
// ice: crystal clusters and shards (glints = glow key "1")
// ---------------------------------------------------------------------------------------------
sprite("crystal_a", { w: 28, h: 32, outline: "k" }, (c) => {
  prism(c, 6, 30, -0.85, 9, 4, true)
  prism(c, 20, 30, 0.62, 12, 5)
  prism(c, 9, 30, -0.42, 16, 5)
  prism(c, 17, 30, 0.22, 19, 6, true)
  prism(c, 13, 31, -0.08, 27, 7)
  mound(c, 13, 32, 13, 3); mound(c, 4, 32, 4, 2)
  c.px(3, 27, "1"); c.px(24, 26, "C")
})
sprite("crystal_b", { w: 20, h: 22, outline: "k" }, (c) => {
  prism(c, 14, 20, 0.55, 10, 4)
  prism(c, 6, 20, -0.45, 12, 5, true)
  prism(c, 10, 21, 0.05, 18, 6)
  mound(c, 10, 22, 9, 2)
})
sprite("shard_a", { w: 11, h: 15, outline: "k" }, (c) => {
  prism(c, 7, 14, 0.5, 6, 3, true)
  prism(c, 4, 15, -0.2, 13, 4)
  mound(c, 5, 15, 5, 2)
})
sprite("shard_b", { w: 14, h: 8, outline: "k" }, (c) => {
  prism(c, 3, 7, -1.1, 8, 3)
  prism(c, 10, 7, 1.25, 6, 3, true)
  prism(c, 7, 8, 0.3, 5, 3)
  mound(c, 7, 8, 6, 1)
})
glowMask("crystal_a", "1", 30, 34)
glowMask("crystal_b", "1", 22, 24)
glowMask("shard_a", "1", 13, 17, 5, 5)

// ---------------------------------------------------------------------------------------------
// the ice-cave mouth: a snow-capped crag, a dark arched mouth fringed with icicles, crystals glittering inside
// ---------------------------------------------------------------------------------------------
sprite("icecave", { w: 66, h: 48, outline: "k" }, (c) => {
  const cx = 33
  // the crag
  c.poly([0, 48, 3, 30, 9, 18, 17, 9, 27, 4, 36, 2, 46, 6, 55, 14, 61, 24, 66, 48], "u")
  c.poly([44, 8, 46, 6, 55, 14, 61, 24, 66, 48, 48, 48, 50, 30], "t")
  c.poly([3, 30, 9, 18, 17, 9, 27, 4, 20, 14, 12, 26], "U")
  // ice seams in the rock
  c.line(10, 32, 16, 22, "c"); c.line(16, 22, 18, 16, "C"); c.line(54, 22, 58, 34, "i"); c.line(46, 12, 50, 20, "T"); c.line(22, 10, 25, 15, "T")
  // the mouth: rim of blue ice, then deeper and deeper blue
  const arch = (rx, ry) => (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - 48) / ry) ** 2 <= 1
  const rim = arch(18, 30), mid = arch(16, 28), deep = arch(13, 24), back = arch(9, 18)
  for (let y = 14; y < 48; y++) for (let x = 12; x < 54; x++) {
    if (back(x, y)) c.px(x, y, "V")
    else if (deep(x, y)) c.px(x, y, "I")
    else if (mid(x, y)) c.px(x, y, "i")
    else if (rim(x, y)) c.px(x, y, x < cx ? "C" : "c")
  }
  // crystals glittering deep inside
  for (const [x, y] of [[29, 38], [36, 35], [33, 42], [27, 44], [39, 41]]) { c.px(x, y, "1"); c.px(x, y + 1, "c") }
  c.px(36, 34, "1"); c.px(30, 37, "c"); c.px(26, 33, "i"); c.px(40, 32, "i")
  // icicle teeth hanging from the arch
  for (const [x, len] of [[19, 4], [22, 6], [25, 8], [28, 5], [31, 9], [34, 6], [37, 8], [40, 5], [43, 6], [46, 3]]) {
    let y0 = 0
    while (y0 < 48 && !mid(x, y0)) y0++
    for (let j = 0; j < len; j++) {
      const wdt = j < len * 0.4 ? 1 : 0
      c.px(x, y0 + j, j === len - 1 ? "c" : "C")
      if (wdt) c.px(x + 1, y0 + j, "c")
    }
    c.px(x, y0 + 1, "1")
  }
  // snow on the crag
  snowCap(c, "TtuUcCi", 4, 40, 7)
  // crystals flanking the mouth
  prism(c, 11, 47, -0.5, 13, 5)
  prism(c, 15, 47, -0.15, 9, 4, true)
  prism(c, 55, 47, 0.45, 11, 5)
  prism(c, 51, 47, 0.1, 7, 4, true)
  // drifts across the threshold
  mound(c, 9, 48, 9, 3); mound(c, 58, 48, 8, 3); mound(c, 33, 48, 8, 2)
})
glowMask("icecave", "1", 68, 50, 6, 6, 0.45)

// ---------------------------------------------------------------------------------------------
// the frozen waterfall: a slate cliff, the fall locked in ice; 2 frames, the light runs down the ice
// ---------------------------------------------------------------------------------------------
const WF_W = 42, WF_H = 60
function waterfall(c, ox, f) {
  // the cliff
  c.poly([ox + 1, 60, ox + 2, 20, ox + 6, 6, ox + 14, 2, ox + 28, 2, ox + 36, 6, ox + 40, 18, ox + 41, 60], "u")
  c.poly([ox + 30, 4, ox + 36, 6, ox + 40, 18, ox + 41, 60, ox + 33, 60, ox + 34, 24], "t")
  c.poly([ox + 2, 20, ox + 6, 6, ox + 14, 2, ox + 10, 14, ox + 7, 30], "U")
  for (const [y, x0, x1] of [[16, 3, 12], [30, 2, 12], [44, 2, 11], [22, 31, 40], [38, 31, 41]]) c.hline(ox + x0, y, x1 - x0, x0 > 20 ? "T" : "t")
  // the ice: a fall from the lip at y 6, widening toward the pool
  const left = (y) => Math.round(14 - y * 0.06 - Math.sin(y * 0.4) * 0.8), right = (y) => Math.round(27 + y * 0.07 + Math.sin(y * 0.35 + 1) * 0.8)
  for (let y = 5; y < 54; y++) {
    const l = left(y), r = right(y)
    for (let x = l; x <= r; x++) {
      const rel = (x - l) / (r - l)
      let k = rel < 0.18 ? "C" : rel < 0.6 ? "c" : rel < 0.85 ? "i" : "I"
      // frozen ribs: vertical streaks
      if ((x - l) % 4 === 2 && rel > 0.15 && rel < 0.85) k = rel < 0.5 ? "C" : "c"
      c.px(ox + x, y, k)
    }
    c.px(ox + l, y, "s"); c.px(ox + r, y, "I")
    // bulges where the flow froze in waves
    if (y % 9 === 3) for (let x = l + 1; x < r; x++) c.px(ox + x, y, (x - l) / (r - l) < 0.6 ? "C" : "c")
  }
  // the light running down: a glint band, 2 frames apart
  for (let y = 8 + f * 6; y < 52; y += 12) {
    const l = left(y)
    c.px(ox + l + 2, y, "1"); c.px(ox + l + 2, y + 1, "1"); c.px(ox + l + 3, y + 2, "w"); c.px(ox + l + 6, y + 4, "1")
  }
  // icicles off the lip, the pool of ice below
  icicles(c, [[ox + 8, 7, 4], [ox + 10, 6, 6], [ox + 29, 6, 5], [ox + 31, 7, 3], [ox + 33, 9, 2]])
  c.ellipse(ox + 21, 55, 15, 3, "c"); c.ellipse(ox + 21, 55, 12, 2, "C"); c.hline(ox + 14, 55, 6, "w"); c.px(ox + 26 - f * 4, 56, "1")
  // snow on the cliff top and ledges, drifts at the foot
  snowCap(c, "TtuU", 3, ox + 24, 6)
  for (let x = ox + 12; x < ox + 30; x++) if (c.is(x, 4, "*")) { c.px(x, 4, x < ox + 22 ? "s" : "a"); c.px(x, 3, "s") }
  mound(c, ox + 6, 60, 7, 4); mound(c, ox + 36, 60, 7, 5)
}
sprite("waterfall", { w: WF_W * 2, h: WF_H }, (c) => {
  for (let f = 0; f < 2; f++) {
    waterfall(c, f * WF_W, f)
    // outline each frame by hand (an auto outline would bleed across the frames)
  }
  const add = []
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (c.is(x, y, "*")) continue
    const fx = Math.floor(x / WF_W)
    const nb = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => Math.floor(a / WF_W) === fx && c.is(a, b, "*"))
    if (nb.length) add.push([x, y])
  }
  for (const [x, y] of add) c.px(x, y, "k")
})

// ---------------------------------------------------------------------------------------------
// the stone shrine (lantern flame = glow key "2") and a stone lantern
// ---------------------------------------------------------------------------------------------
function stoneBlock(c, x, y, w, h, top = true) {
  for (let i = 0; i < w; i++) { const r = i / Math.max(1, w - 1); c.vline(x + i, y, h, r < 0.15 ? "U" : r < 0.7 ? "u" : "t") }
  if (top) c.hline(x, y, w, "U")
  c.hline(x, y + h - 1, w, "t")
}
sprite("shrine", { w: 34, h: 46, outline: "k" }, (c) => {
  // plinth: two steps
  stoneBlock(c, 1, 41, 32, 5); stoneBlock(c, 4, 37, 26, 4)
  // body: coursed blocks with offset joints
  stoneBlock(c, 7, 17, 20, 20, false)
  for (let y = 22, n = 0; y < 37; y += 5, n++) {
    c.hline(7, y, 20, "t")
    for (const x of n % 2 ? [11, 19] : [8, 15, 23]) c.vline(x, y - 4, 4, "t")
  }
  // the niche, an arch, its sill
  c.rect(11, 22, 12, 13, "T"); c.rect(12, 21, 10, 1, "T"); c.rect(13, 20, 8, 1, "T")
  c.hline(10, 35, 14, "U"); c.hline(11, 36, 12, "t")
  // the hanging lantern: a chain, a cap, a glowing box with a warm frame
  c.vline(17, 21, 3, "Y")
  c.rect(15, 24, 5, 1, "Y"); c.rect(14, 25, 7, 6, "y"); c.rect(15, 26, 5, 4, "2"); c.vline(17, 26, 4, "y"); c.rect(15, 31, 5, 1, "Y"); c.px(17, 32, "Y")
  // offerings on the sill: two bowls, a stick of incense
  c.rect(12, 33, 3, 2, "B"); c.px(12, 33, "v"); c.rect(20, 33, 3, 2, "B"); c.px(20, 33, "v"); c.vline(21, 30, 3, "r")
  // roof: a wide slab with upturned eaves, a snow load on it, a finial on top
  c.poly([0, 17, 34, 17, 31, 13, 3, 13], "t"); c.hline(1, 16, 32, "T"); c.px(0, 15, "t"); c.px(33, 15, "t"); c.px(0, 14, "u"); c.px(33, 14, "t")
  c.rect(10, 9, 14, 4, "u"); c.vline(10, 9, 4, "U"); c.rect(21, 9, 3, 4, "t")
  c.rect(15, 4, 4, 5, "u"); c.vline(15, 4, 5, "U"); c.vline(18, 4, 5, "t")
  c.circ(17, 2, 1, "y"); c.px(16, 1, "e")
  snowCap(c, "TtuU", 3, 20, 6)
  icicles(c, [[3, 18, 2], [6, 18, 3], [26, 18, 2], [29, 18, 3], [31, 18, 1]])
  // a strip of prayer flags tied to the eave
  for (let i = 0; i < 4; i++) { const x = 1 + i * 3; c.rect(x, 19 + (i % 2), 2, 3, ["r", "e", "x", "z"][i]) }
  mound(c, 3, 46, 5, 4); mound(c, 30, 46, 6, 3)
})
glowMask("shrine", "2", 36, 48, 8, 9, 0.65)

sprite("lantern", { w: 16, h: 30, outline: "k" }, (c) => {
  // base, post, the firebox with a lit window, a hat roof, a finial
  stoneBlock(c, 2, 26, 12, 4); stoneBlock(c, 5, 17, 6, 9, false); stoneBlock(c, 3, 15, 10, 2)
  stoneBlock(c, 4, 9, 8, 6, false); c.rect(6, 10, 4, 4, "y"); c.rect(7, 11, 2, 2, "2"); c.px(6, 10, "Y")
  c.poly([0, 9, 16, 9, 12, 5, 4, 5], "t"); c.hline(0, 8, 16, "u"); c.hline(1, 9, 14, "T")
  c.rect(7, 2, 2, 3, "u"); c.px(7, 2, "U"); c.circ(8, 1, 1, "u")
  snowCap(c, "TtuU", 2, 9, 4)
  mound(c, 8, 30, 8, 3)
})
glowMask("lantern", "2", 18, 32, 7, 8, 0.65)

// ---------------------------------------------------------------------------------------------
// prayer flags on a rope between two poles; 2 frames, the flags flutter in the wind
// ---------------------------------------------------------------------------------------------
const FL_W = 66, FL_H = 36
function flags(c, ox, f) {
  // poles
  for (const x of [3, 61]) { c.rect(ox + x, 4, 2, 32, "B"); c.vline(ox + x, 4, 32, "v"); c.px(ox + x, 3, "b"); c.px(ox + x + 1, 3, "b"); c.px(ox + x, 2, "e") }
  // the rope, sagging
  const ry = (x) => Math.round(6 + 9 * 4 * ((x - 5) / 56) * (1 - (x - 5) / 56))
  for (let x = 5; x < 61; x++) c.px(ox + x, ry(x), "h")
  const COL = [["z", "I"], ["s", "A"], ["r", "R"], ["x", "N"], ["e", "Y"]]
  for (let i = 0, x = 8; x < 56; x += 7, i++) {
    const [k, kd] = COL[i % 5], y = ry(x + 2) + 1
    const sw = ((i + f) % 2) ? 1 : 0
    for (let j = 0; j < 7; j++) {
      const off = j > 3 ? sw + (f ? 1 : 0) : j > 1 ? (f ? 1 : 0) : 0
      for (let xx = 0; xx < 5; xx++) c.px(ox + x + xx + off, y + j, xx === 4 ? kd : k)
    }
    // a printed charm in the middle, a tattered notch at the tail
    c.px(ox + x + 2 + (f ? 1 : 0), y + 3, kd)
    c.px(ox + x + 2 + sw + (f ? 1 : 0), y + 6, "_")
  }
  mound(c, ox + 4, 36, 5, 3); mound(c, ox + 62, 36, 5, 3)
}
sprite("flags", { w: FL_W * 2, h: FL_H }, (c) => {
  for (let f = 0; f < 2; f++) flags(c, f * FL_W, f)
  const add = []
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (c.is(x, y, "*")) continue
    const fx = Math.floor(x / FL_W)
    if ([[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].some(([a, b]) => Math.floor(a / FL_W) === fx && c.is(a, b, "*") && !c.is(a, b, "h"))) add.push([x, y])
  }
  for (const [x, y] of add) c.px(x, y, "k")
})

// ---------------------------------------------------------------------------------------------
// a broken sled, a snowman
// ---------------------------------------------------------------------------------------------
sprite("sled", { w: 36, h: 18, outline: "k" }, (c) => {
  // a wooden sled, its back half snapped and sunk into a drift
  // runners: the near one curls up at the front; both end in splinters where the sled broke
  c.hline(5, 15, 15, "b"); c.hline(5, 14, 15, "B"); c.hline(6, 14, 4, "v")
  c.line(5, 14, 2, 11, "B"); c.line(2, 11, 2, 7, "B"); c.line(3, 6, 5, 6, "B"); c.px(5, 7, "B"); c.px(1, 9, "b"); c.px(1, 10, "b"); c.px(3, 6, "v")
  c.px(20, 14, "v"); c.px(21, 13, "B"); c.px(20, 15, "b")
  // posts and the front deck
  for (const x of [7, 12, 17]) { c.vline(x, 10, 4, "b"); c.px(x - 1, 10, "B") }
  c.rect(5, 8, 16, 3, "B"); c.hline(5, 8, 16, "v"); c.hline(5, 10, 16, "b")
  for (const x of [10, 15]) c.vline(x, 8, 3, "h")
  // the broken back half: deck tipped down into the snow, a slat torn loose
  c.poly([21, 8, 24, 8, 32, 12, 32, 15, 21, 11], "B"); c.line(21, 8, 31, 12, "v"); c.line(21, 11, 31, 15, "b"); c.line(26, 10, 26, 12, "h")
  c.px(20, 7, "v"); c.px(21, 7, "B"); c.px(22, 6, "v")
  c.line(13, 6, 18, 1, "B"); c.line(14, 6, 19, 2, "b"); c.px(19, 1, "v")
  // a frayed tow rope
  c.line(4, 7, 1, 4, "r"); c.px(0, 4, "R"); c.px(1, 3, "R")
  snowCap(c, "bBvh", 1, 36)
  mound(c, 29, 18, 8, 5); mound(c, 8, 18, 6, 2); mound(c, 19, 18, 4, 2)
})
sprite("snowman", { w: 22, h: 34, outline: "k" }, (c) => {
  const ball = (cx, cy, r) => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y)
      if (d > r + 0.3) continue
      const l = (x + y) / r
      c.px(cx + x, cy + y, l < -0.75 ? "s" : l > 0.55 ? (d > r - 1.2 ? "d" : "A") : "a")
    }
  }
  ball(11, 26, 7); ball(11, 16, 5); ball(11, 7, 4)
  // stick arms
  c.line(6, 15, 1, 10, "b"); c.px(1, 9, "b"); c.px(0, 11, "b")
  c.line(16, 15, 21, 11, "h"); c.px(21, 10, "h"); c.px(20, 9, "h")
  // face: coal eyes, carrot nose pointing left, a coal smile
  c.px(9, 6, "K"); c.px(12, 6, "K"); c.px(10, 8, "O"); c.px(9, 8, "O"); c.px(8, 8, "Y")
  c.px(9, 10, "K"); c.px(11, 10, "K"); c.px(13, 9, "K")
  // a red scarf with a tail, coal buttons
  c.hline(7, 11, 9, "r"); c.hline(8, 12, 7, "R"); c.vline(13, 12, 4, "r"); c.vline(14, 12, 3, "R"); c.px(13, 16, "R")
  c.px(11, 16, "K"); c.px(11, 19, "K"); c.px(11, 24, "K")
  // a dark knit cap with a bobble
  c.rect(8, 2, 7, 2, "z"); c.hline(7, 4, 9, "I"); c.px(9, 2, "c"); c.circ(11, 1, 1, "s")
  mound(c, 11, 34, 10, 2)
})

// ---------------------------------------------------------------------------------------------
// drifts and a cornice bank (soft blue ink instead of the dark outline, base left open so they sit in the snow)
// ---------------------------------------------------------------------------------------------
function driftShape(c, cx, by, hw, hh, cornice = 0) {
  for (let x = -hw; x <= hw; x++) {
    const u = x / (hw + 0.5)
    // wind from the left: a long gentle windward slope, a short steep lee
    const prof = u < 0.35 ? Math.pow((u + 1) / 1.35, 1.4) : Math.pow(Math.max(0, 1 - (u - 0.35) / 0.65), 0.6)
    const top = by - Math.max(1, Math.round(hh * prof))
    for (let y = top; y < by; y++) c.px(cx + x, y, u < -0.1 ? "a" : u < 0.35 ? "a" : "A")
    c.px(cx + x, top, u < 0.3 ? "s" : "a")
    if (u >= 0.35 && by - top > 2) c.px(cx + x, by - 1, "d")
  }
  if (cornice) {
    // the crest curls over the lee side: an overhang, a deep shadow under it
    const xc = cx + Math.round(hw * 0.35)
    for (let i = 0; i < cornice; i++) {
      const top = by - hh + Math.round(i * i * 0.12)
      c.hline(xc + i, top, 1, "s"); c.px(xc + i, top + 1, "a"); c.px(xc + i, top + 2, "A")
      for (let y = top + 3; y < top + 6 && y < by; y++) c.px(xc + i, y, i > cornice - 3 ? "_" : "D")
    }
  }
}
sprite("drift_a", { w: 46, h: 13 }, (c) => { driftShape(c, 23, 13, 22, 9); c.px(14, 6, "w"); c.px(20, 5, "w"); ink(c, "d", false) })
sprite("drift_b", { w: 28, h: 9 }, (c) => { driftShape(c, 14, 9, 13, 6); c.px(9, 4, "w"); ink(c, "d", false) })
sprite("bank", { w: 54, h: 24 }, (c) => {
  // a tall wind-built bank: a long windward slope, its crest curling over the lee as a cornice
  const by = 24
  for (let x = 0; x < 54; x++) {
    const u = x / 53
    const hgt = u < 0.68 ? 2 + 18 * Math.pow(u / 0.68, 1.3) : 20 - 26 * Math.pow((u - 0.68) / 0.32, 0.8)
    const top = by - Math.max(1, Math.round(hgt))
    for (let y = top; y < by; y++) c.px(x, y, u < 0.66 ? "a" : "A")
    c.px(x, top, u < 0.66 ? "s" : "a")
  }
  // the cornice: the crest reaches out over the lee, a deep blue hollow under it
  for (let i = 0; i < 7; i++) { const x = 37 + i, top = 4 + Math.round(i * i * 0.1); c.px(x, top, "s"); c.px(x, top + 1, "a"); c.px(x, top + 2, "A"); c.px(x, top + 3, "d") }
  for (let y = 8; y < 18; y++) for (let x = 37; x < 46; x++) if (c.is(x, y, "A") && x - 37 > (y - 8) * 0.5) c.px(x, y, y < 11 ? "D" : "d")
  // wind-carved layers on the windward face
  for (const [y, x0, x1] of [[16, 8, 28], [20, 3, 20], [12, 18, 32]]) for (let x = x0; x < x1; x++) if (c.is(x, y, "a")) c.px(x, y, (x + y) % 9 ? "A" : "a")
  c.px(14, 13, "w"); c.px(26, 8, "w"); c.px(31, 6, "w")
  ink(c, "d", false)
})

// ---------------------------------------------------------------------------------------------
// ground decals (seen from above, no outline)
// ---------------------------------------------------------------------------------------------
sprite("shadow", { w: 32, h: 14 }, ellipse(16, 7, 15, 6, "S"))
sprite("shadow_s", { w: 14, h: 7 }, ellipse(7, 3, 6, 3, "S"))
sprite("shadow_l", { w: 52, h: 18 }, ellipse(26, 9, 25, 8, "S"))
function pool(name, key, w, h) {
  sprite(name, { w, h }, (c) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2))
      if (d < 1 && (1 - d) * 0.55 > bay(x, y)) c.px(x, y, key)
    }
  })
}
pool("glow_pool_ice", "1", 34, 14)
pool("glow_pool_warm", "2", 40, 16)
// a trail of boot prints, bottom-left to top-right: each a dent, deep at the top edge, a lit rim below
sprite("footprints", { w: 46, h: 18 }, (c) => {
  for (let i = 0; i < 7; i++) {
    const x = 2 + i * 6, y = Math.round(13 - i * 1.6 + (i % 2 ? -2 : 1))
    c.rect(x, y, 3, 3, "A"); c.hline(x, y - 1, 3, "d"); c.px(x + 1, y + 1, "d"); c.hline(x, y + 3, 3, "s"); c.px(x + 3, y + 2, "s")
  }
})
// sparkles on the snow crust
function sparkle(c, x, y, big) {
  c.px(x, y, "w")
  if (big) { c.px(x - 1, y, "C"); c.px(x + 1, y, "C"); c.px(x, y - 1, "C"); c.px(x, y + 1, "C") }
}
sprite("sparkle_a", { w: 20, h: 10 }, (c) => { sparkle(c, 3, 4, true); sparkle(c, 9, 7, false); sparkle(c, 14, 2, false); sparkle(c, 17, 6, true) })
sprite("sparkle_b", { w: 10, h: 6 }, (c) => { sparkle(c, 2, 2, true); sparkle(c, 7, 4, false) })
// two sled-runner grooves that tile left-right
sprite("sled_tracks", { w: 64, h: 10 }, (c) => {
  for (const y0 of [2, 6]) for (let x = 0; x < 64; x++) {
    const y = y0 + Math.round(Math.sin(x * Math.PI * 2 / 64) * 0.8)
    c.px(x, y, "A"); c.px(x, y + 1, "s")
  }
})
// a strip of packed-snow path that tiles left-right: banks of soft snow along the edges, prints in the middle
sprite("path", { w: 64, h: 26 }, (c) => {
  const T = Math.PI * 2 / 64
  for (let x = 0; x < 64; x++) {
    const top = 3 + Math.round(1.5 * Math.sin(x * T * 2) + Math.sin(x * T * 5 + 1))
    const bot = 22 + Math.round(1.5 * Math.sin(x * T * 3 + 2) + Math.sin(x * T * 4))
    c.vline(x, top, bot - top + 1, "p")
    c.px(x, top, "A"); c.px(x, top - 1, "s"); c.px(x, bot, "s"); c.px(x, bot - 1, "P")
  }
  for (const y of [9, 17]) for (let x = 0; x < 64; x++) if ((x * 5 + y) % 11 < 8) c.px(x, y, "P")
  for (const y of [10, 18]) for (let x = 0; x < 64; x++) if ((x * 3 + y) % 13 < 5) c.px(x, y, "q")
  for (let i = 0; i < 8; i++) { const x = 3 + i * 8, y = i % 2 ? 11 : 14; c.rect(x, y, 3, 2, "P"); c.hline(x, y + 2, 3, "q") }
})

// ---------------------------------------------------------------------------------------------
// falling snow (particles; no outline)
// ---------------------------------------------------------------------------------------------
sprite("flake_s", "ww\nws")
sprite("flake_m", ".s.\nsws\n.s.")
sprite("flake_l", `
  ..s..
  .cwc.
  swwws
  .cwc.
  ..s..`)

// ---------------------------------------------------------------------------------------------
// repeating textures
// ---------------------------------------------------------------------------------------------
// 64x64 snow: soft wind drifts (a lit crest, a shaded lee), sparkle pixels on the crests; wraps
sprite("ground", { w: 64, h: 64 }, (c) => {
  const N = 64, T = Math.PI * 2 / N
  const P = (x, y, k) => c.px(((x % N) + N) % N, ((y % N) + N) % N, k)
  c.rect(0, 0, N, N, "a")
  // soft drifts: long low swells swept by the wind, a lit back (1-2 rows) over a shaded lee line
  for (const [bx, by, len, ph] of [[2, 9, 30, 0], [34, 20, 26, 1.3], [12, 34, 34, 2.6], [44, 47, 24, 0.8], [0, 57, 22, 2]]) {
    for (let i = 0; i < len; i++) {
      const u = i / (len - 1), x = bx + i
      const y = by + Math.round(1.5 * Math.sin(u * Math.PI * 1.6 + ph))
      const thick = u > 0.15 && u < 0.85 ? 2 : 1
      for (let j = 1; j <= thick; j++) P(x, y - j, "s")
      if (u > 0.06 && u < 0.94) P(x, y, "A")
      if (u > 0.3 && u < 0.7 && i % 3) P(x, y + 1, "A")
    }
  }
  // sparkles where the crust catches the light
  for (const [x, y, big] of [[9, 6, 1], [44, 16, 0], [21, 30, 1], [52, 43, 0], [31, 3, 0], [60, 27, 1], [5, 53, 0], [37, 56, 0], [26, 47, 0], [55, 9, 0]]) {
    P(x, y, "w"); if (big) { P(x - 1, y, "C"); P(x + 1, y, "C"); P(x, y - 1, "C"); P(x, y + 1, "C") }
  }
})

// 64x64 packed snow: trodden boot prints going both ways, a pair of sled grooves, scuffs; wraps
sprite("path_tile", { w: 64, h: 64 }, (c) => {
  const N = 64
  const P = (x, y, k) => c.px(((x % N) + N) % N, ((y % N) + N) % N, k)
  c.rect(0, 0, N, N, "p")
  // light streaks of loose snow
  for (const [x, y, l] of [[4, 3, 6], [30, 9, 5], [50, 2, 7], [12, 27, 5], [40, 33, 6], [22, 50, 6], [56, 46, 4], [2, 60, 5]]) for (let i = 0; i < l; i++) P(x + i, y, "q")
  // sled grooves
  for (const y0 of [20, 24]) for (let x = 0; x < N; x++) { const y = y0 + Math.round(Math.sin(x * Math.PI * 2 / 64) * 1.2); P(x, y, "P"); P(x, y + 1, "q") }
  // boot prints: a line walking right, a line walking left
  const print = (x, y, right) => {
    P(x, y, "P"); P(x + 1, y, "P"); P(x + 2, y, "P"); P(x, y + 1, "P"); P(x + 1, y + 1, "P"); P(x + 2, y + 1, "P")
    P(right ? x + 4 : x - 2, y, "P"); P(right ? x + 4 : x - 2, y + 1, "P") // the heel
    P(x, y + 2, "q"); P(x + 1, y + 2, "q"); P(x + 2, y + 2, "q")
  }
  for (let i = 0; i < 8; i++) print(i * 8 + 1, 8 + (i % 2) * 3, true)
  for (let i = 0; i < 8; i++) print(i * 8 + 5, 38 + (i % 2) * 3, false)
  for (let i = 0; i < 4; i++) print(i * 16 + 3, 54 + (i % 2) * 3, true)
})

// the peaks band (256 wide, so the monastery and the bridge show once per repeat): a far range of jagged peaks, a nearer range with a monastery on a shoulder and a tiny rope bridge
// over a notch, then near snow hills with little pines; tiles left-right; the lowest rows fade into the snow
sprite("peaks", { w: 256, h: 80 }, (c) => {
  const W = 256, H = 80, T = Math.PI * 2 / W
  const tri = (u) => 1 - 2 * Math.abs((((u % 1) + 1) % 1) - 0.5)
  // far range: sums of triangle waves = jagged peaks
  const far = (x) => 42 - (16 * Math.pow(tri(x / W * 6 + 0.12), 1.6) + 8 * tri(x / W * 13 + 0.4) + 3 * tri(x / W * 33 + 0.2) + 3 * tri(x / W * 2))
  for (let x = 0; x < W; x++) {
    const y0 = Math.round(far(x)), s = far(x + 1) - far(x - 1)
    for (let y = y0; y < H; y++) c.px(x, y, s < 0 ? "F" : "E")
    c.px(x, y0, s < 0 ? "w" : "F")
    // couloirs: shaded streaks running down the lit faces from the ridge
    if (s < 0 && x % 9 === 4) for (let y = y0 + 2; y < y0 + 7; y++) c.px(x + ((y - y0) >> 2), y, "E")
    // bare rock on the steep shaded faces near the summits
    if (s > 1.2 && (x * 7) % 5 === 0) { c.px(x, y0 + 2, "L"); c.px(x, y0 + 3, "L") }
  }
  // the near range, by control points (periodic): a notch for the bridge, a shoulder for the monastery
  const PTS = [[0, 54], [8, 47], [16, 35], [22, 40], [28, 60], [36, 38], [42, 43], [50, 51], [58, 46], [66, 55], [76, 44], [83, 41], [94, 41], [99, 45], [106, 46], [113, 36], [120, 48], [128, 54], [136, 46], [142, 39], [150, 44], [158, 35], [166, 47], [174, 52], [182, 44], [190, 49], [198, 40], [206, 33], [214, 45], [222, 51], [232, 42], [240, 48], [248, 51], [256, 54]]
  const mid = (x) => {
    x = ((x % W) + W) % W
    for (let i = 0; i < PTS.length - 1; i++) {
      const [x0, y0] = PTS[i], [x1, y1] = PTS[i + 1]
      if (x >= x0 && x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0) + (x > 82 && x < 95 ? 0 : tri(x / 5) * 1.2)
    }
    return 54
  }
  for (let x = 0; x < W; x++) {
    const y0 = Math.round(mid(x)), s = mid(x + 1) - mid(x - 1)
    const sh = x > 82 && x < 95, lit = s < -0.2
    for (let y = y0; y < H; y++) c.px(x, y, lit || (sh && y - y0 < 2) ? "H" : "L")
    c.px(x, y0, lit ? "F" : "H")
    // snow gullies down the shaded faces, a few rock ribs near the ridge
    if (!lit && x % 7 === 2) for (let k = 2; k < 8; k++) c.px(x + (k >> 1), y0 + k, "H")
    if (!lit && x % 7 === 5) { c.px(x, y0 + 2, "u"); c.px(x + 1, y0 + 3, "u") }
  }
  // the monastery, far off: white halls, red roofs, a gold finial, dark windows
  const mx = 85, my = 41
  c.rect(mx, my - 4, 9, 4, "W"); c.vline(mx + 8, my - 4, 4, "E")
  c.hline(mx - 1, my - 5, 11, "R"); c.hline(mx, my - 6, 9, "r")
  c.rect(mx + 2, my - 9, 5, 3, "W"); c.vline(mx + 6, my - 9, 3, "E")
  c.hline(mx + 1, my - 10, 7, "R"); c.hline(mx + 2, my - 11, 5, "r"); c.px(mx + 4, my - 12, "e")
  for (const wx of [1, 3, 6]) c.px(mx + wx, my - 3, "T")
  c.px(mx + 4, my - 8, "T"); c.px(mx + 4, my - 2, "R"); c.px(mx + 4, my - 1, "R")
  for (let i = 0; i < 5; i++) c.px(mx + 8 + i, my - 9 + (i >> 1) + i, ["r", "e", "x", "z", "r"][i])
  c.hline(mx - 2, my, 13, "s")
  // the rope bridge over the notch: a plank deck and a handrail, sagging
  const bx0 = 23, bx1 = 34
  for (let x = bx0; x <= bx1; x++) {
    const u = (x - bx0) / (bx1 - bx0), sag = Math.round(2.2 * 4 * u * (1 - u))
    c.px(x, 43 + sag, x % 2 ? "t" : "u"); if (x % 2 === 0) c.px(x, 41 + sag, "u")
  }
  c.vline(bx0, 41, 3, "t"); c.vline(bx1, 41, 3, "t")
  // near hills, and little pines on them
  const near = (x) => 64 - (3 * Math.sin(x * T * 4 + 0.7) + 2 * Math.sin(x * T * 10 + 1.9) + 1 * Math.sin(x * T * 18) + 1 * Math.sin(x * T * 3))
  for (let x = 0; x < W; x++) {
    const y0 = Math.round(near(x)), s = near(x + 1) - near(x - 1)
    for (let y = y0; y < H; y++) c.px(x, y, "a")
    if (s > 0.25) for (let y = y0; y < y0 + Math.min(5, Math.round(s * 4)); y++) c.px(x, y, "A")
    c.px(x, y0, s <= 0.25 ? "s" : "A")
  }
  for (const [x, hgt] of [[6, 7], [10, 5], [44, 6], [48, 8], [52, 5], [71, 6], [104, 7], [108, 5], [118, 6], [140, 6], [146, 8], [150, 5], [176, 7], [196, 5], [200, 7], [228, 6], [232, 8], [236, 5], [250, 6]]) {
    const yb = Math.round(near(x)) + 1
    for (let j = 0; j < hgt; j++) {
      const half = Math.floor(j * 0.45)
      for (let i = -half; i <= half; i++) c.px(((x + i) % W + W) % W, yb - hgt + j, i > 0 ? "N" : "n")
    }
    c.px(x, yb - hgt, "s"); c.px(x - 1, yb - hgt + 3, "s"); c.px(x, yb - hgt + 2, "s")
  }
  // fade into the ground snow
  for (let y = 70; y < H; y++) for (let x = 0; x < W; x++) if (c.is(x, y, "AsNn") && (y - 69) / 10 > bay(x, y)) c.px(x, y, "a")
})

// the aurora band: dithered curtains of green and violet light hanging from wavy ribbons, transparent elsewhere;
// tiles left-right (a slowly waving night overlay: scroll it, or shift its columns by a sine in the shader)
sprite("aurora", { w: 256, h: 64 }, (c) => {
  const W = 256, T = Math.PI * 2 / W
  const ribbon = (y0, amp, fr, ph, len, core, edge, envPh, dens) => {
    for (let x = 0; x < W; x++) {
      const top = y0 + amp * Math.sin(x * T * fr + ph) + 2 * Math.sin(x * T * fr * 3 + ph * 2)
      const env = Math.max(0, 0.45 + 0.55 * Math.sin(x * T * 2 + envPh)) * dens
      // rays: vertical striations of the curtain
      const ray = 0.35 + 0.65 * Math.max(0, 0.6 * Math.sin(x * T * 37) + 0.4 * Math.sin(x * T * 61 + 1.3) + 0.35)
      for (let dy = 0; dy < len; dy++) {
        const y = Math.round(top + dy)
        if (y < 0 || y >= 64) continue
        const fall = Math.pow(1 - dy / len, 1.1) * (dy < 2 ? 0.7 + dy * 0.15 : 1)
        const v = env * ray * fall
        if (v > bay(x, y)) c.px(x, y, v > 0.62 ? core : edge)
      }
    }
  }
  ribbon(32, 5, 2, 0.6, 13, "7", "8", 2.4, 0.95)
  ribbon(8, 6, 1, 0, 26, "5", "6", 0, 1.35)
  ribbon(19, 4, 3, 2.2, 15, "5", "6", 3.6, 0.85)
})

// ---------------------------------------------------------------------------------------------
// THE WALKING LAND (src/zones/snow.js): frozen water seen from above, crossings, a cabin, a cairn, a signpost,
// cliffs for the far sides, tall ice spikes, a fallen log under snow
// ---------------------------------------------------------------------------------------------
// frozen lakes are a union of overlapping blobs: every "lake_rim" (the snow lip and the bank's shadow) is drawn
// first, then every "lake_ice" on top, so the rims only show around the outside. Both share the same centre.
sprite("lake_rim", { w: 68, h: 44 }, (c) => {
  c.ellipse(34, 22, 33, 21, "a"); c.ellipse(34, 21, 32, 19, "s")
  c.ellipse(34, 22, 31, 19, "d"); c.ellipse(34, 23, 31, 18, "A")
})
sprite("lake_ice", { w: 64, h: 40 }, (c) => {
  const rnd = c.rng(17)
  c.ellipse(32, 20, 30, 18, "c")
  // pale wind-polished streaks across, a few deep clear spots, snow dust blown onto the ice
  for (const [x, y, l] of [[8, 9, 14], [26, 14, 18], [14, 22, 12], [36, 27, 16], [20, 31, 8], [44, 10, 10], [6, 17, 7]])
    for (let i = 0; i < l; i++) if (c.is(x + i, y, "c")) c.px(x + i, y, "C")
  for (const [x, y, w] of [[24, 18, 5], [44, 21, 4], [13, 13, 3]]) { c.hline(x, y, w, "i"); c.hline(x + 1, y + 1, w - 1, "i"); c.px(x + w - 1, y - 1, "1") }
  for (const [x, y] of [[10, 26], [48, 15], [33, 8]]) { c.hline(x, y, 4, "s"); c.hline(x + 1, y + 1, 2, "a") }
  // a crack running from a deep spot, branching once
  let x = 26, y = 19
  for (let i = 0; i < 12; i++) { x += rnd() < 0.6 ? 1 : 0; y += rnd() < 0.35 ? 1 : rnd() < 0.5 ? -1 : 0; if (c.is(x, y, "cC")) c.px(x, y, "i") }
  for (let i = 0, bx = 30, by = 20; i < 6; i++) { bx -= 1; by += rnd() < 0.5 ? 1 : 0; if (c.is(bx, by + 3, "cC")) c.px(bx, by + 3, "i") }
})
// a frozen stream that tiles left-right (static: it's frozen): snowy banks, the far bank's shadow on the ice
const ICE_H = 28
sprite("ice_stream", { w: 64, h: ICE_H }, (c) => {
  const T = Math.PI * 2 / 64
  for (let x = 0; x < 64; x++) {
    const top = 4 + Math.round(1.5 * Math.sin(x * T * 2 + 1) + Math.sin(x * T * 3))
    const bot = 23 + Math.round(1.5 * Math.sin(x * T * 2 + 4) + Math.sin(x * T * 5 + 2))
    c.vline(x, top, bot - top + 1, "c")
    c.px(x, top - 1, "s"); c.px(x, top, "d"); c.px(x, top + 1, "A"); if (x % 7 < 4) c.px(x, top + 2, "i")
    c.px(x, bot, "C"); c.px(x, bot + 1, "a"); if ((x + 3) % 9 < 4) c.px(x, bot + 2, "A")
  }
  for (const [x, y, l] of [[2, 12, 9], [18, 16, 12], [36, 11, 10], [50, 17, 9], [8, 19, 5], [42, 20, 6]]) for (let i = 0; i < l; i++) if (c.is((x + i) % 64, y, "c")) c.px((x + i) % 64, y, "C")
  for (const [x, y] of [[12, 14], [30, 18], [55, 12]]) { c.hline(x, y, 3, "i"); c.px(x + 1, y - 1, "1") }
  for (const [x, y] of [[24, 10], [46, 15]]) { c.hline(x, y, 4, "s"); c.px(x + 1, y + 1, "a") }
})
// the end of a frozen stream: a little round pool
sprite("ice_pond", { w: 46, h: 28 }, (c) => {
  c.ellipse(23, 14, 22, 13, "a"); c.ellipse(23, 13, 21, 11, "s"); c.ellipse(23, 14, 20, 11, "d"); c.ellipse(23, 15, 20, 10, "A")
  c.ellipse(23, 15, 19, 10, "c")
  for (const [x, y, l] of [[10, 12, 8], [22, 17, 10], [14, 20, 6]]) c.hline(x, y, l, "C")
  c.hline(28, 13, 4, "i"); c.px(31, 12, "1"); c.hline(16, 15, 3, "s")
})
// crossings, seen from above (flat decals laid across the water; the walkway runs top to bottom)
sprite("plank_bridge", { w: 30, h: 44 }, (c) => {
  // planks across, snow on the planks, rope rails at the sides
  for (let y = 1; y < 43; y += 4) {
    const j = ((y * 7) % 3) - 1
    c.rect(2 + j, y, 26, 3, "B"); c.hline(2 + j, y, 26, "v"); c.hline(2 + j, y + 2, 26, "b"); c.px(27 + j, y + 1, "h")
    for (let x = 4; x < 26; x++) if ((x * 5 + y * 3) % 11 < 6) c.px(x + j, y, x < 16 ? "s" : "a")
  }
  for (const x of [0, 29]) { c.vline(x, 0, 44, "G"); for (let y = 2; y < 44; y += 8) c.px(x, y, "h") }
})
sprite("ice_bridge", { w: 32, h: 46 }, (c) => {
  // a slab of clear ice frozen across, edged with snow, cut steps with a dusting of snow
  c.rect(3, 1, 26, 44, "c"); c.vline(3, 1, 44, "C"); c.vline(28, 1, 44, "i"); c.hline(3, 44, 26, "i")
  for (let y = 5; y < 44; y += 5) { c.hline(4, y, 24, "i"); c.hline(4, y + 1, 24, "C"); for (let x = 6; x < 26; x += 3) c.px(x + (y % 2), y - 1, "s") }
  for (const [x, y] of [[9, 12], [19, 27], [13, 37]]) c.px(x, y, "1")
  for (const x of [0, 1, 30, 31]) for (let y = 0; y < 46; y++) if ((x < 2 ? (y * 3) % 7 : (y * 5) % 7) < 6) c.px(x, y, x === 0 || x === 31 ? "a" : "s")
})
sprite("ice_stones", { w: 22, h: 44 }, (c) => {
  for (const [x, y, rx, ry] of [[11, 6, 7, 4], [9, 17, 6, 4], [12, 28, 7, 4], [10, 38, 6, 4]]) {
    c.ellipse(x, y + 1, rx, ry, "T"); c.ellipse(x, y, rx, ry, "t"); c.ellipse(x - 1, y - 1, rx - 1, ry - 1, "u")
    c.ellipse(x - 1, y - 2, rx - 2, ry - 2, "s"); c.hline(x - 2, y - ry, 3, "w"); c.px(x + rx - 2, y, "A")
  }
})
// a log cabin with a snow-loaded roof, a stone chimney and a warm window (glow key "2")
sprite("cabin", { w: 64, h: 54, outline: "k" }, (c) => {
  // log walls: rounded logs, lit tops, shaded undersides, notched ends
  for (let y = 26; y < 52; y += 3) { c.rect(6, y, 52, 3, "B"); c.hline(6, y, 52, "v"); c.hline(6, y + 2, 52, "b"); c.rect(3, y, 3, 3, "v"); c.px(5, y + 2, "b"); c.rect(58, y, 3, 3, "b"); c.px(58, y, "B") }
  // the door (right), the window (left) with a warm light, a lintel of snow
  c.rect(38, 33, 11, 19, "h"); c.rect(39, 34, 9, 18, "b"); c.vline(43, 34, 18, "h"); c.px(46, 43, "y")
  c.rect(14, 32, 14, 11, "h"); c.rect(15, 33, 12, 9, "2"); c.vline(21, 33, 9, "Y"); c.hline(15, 37, 12, "Y"); c.rect(15, 33, 3, 2, "y")
  c.hline(13, 43, 16, "v"); c.hline(13, 31, 16, "s")
  // the triangle under the roof: vertical boards
  for (let x = 8; x < 56; x++) for (let y = 8; y < 26; y++) if (y > 26 - (32 - Math.abs(x - 32)) * 0.72) c.px(x, y, x % 4 ? "B" : "b")
  // gable roof: dark eaves, a deep snow load
  c.poly([0, 27, 32, 4, 64, 27, 60, 29, 32, 9, 4, 29], "h")
  c.poly([0, 26, 32, 2, 64, 26, 64, 23, 32, 0, 0, 23], "a")
  for (let x = 0; x < 64; x++) for (let y = 0; y < 28; y++) if (c.is(x, y, "a") && x < 30) c.px(x, y, "s")
  for (let x = 0; x < 64; x++) for (let y = 0; y < 28; y++) if (c.is(x, y, "as") && !c.is(x, y + 1, "as")) c.px(x, y, x < 30 ? "a" : "A")
  // chimney
  c.rect(44, 2, 7, 10, "u"); c.vline(44, 2, 10, "U"); c.vline(50, 2, 10, "t"); c.hline(44, 5, 7, "t"); c.hline(44, 8, 7, "t"); c.rect(43, 0, 9, 2, "s")
  icicles(c, [[2, 28, 2], [7, 29, 3], [56, 29, 3], [61, 28, 2]])
  // a woodpile by the wall and drifts against it
  for (const [x, y] of [[51, 47], [54, 47], [52, 44]]) { c.rect(x, y, 3, 3, "v"); c.px(x + 1, y + 1, "b") }
  mound(c, 9, 54, 9, 3); mound(c, 58, 54, 7, 4); mound(c, 30, 54, 6, 2)
})
glowMask("cabin", "2", 66, 56, 8, 9, 0.6)
// a cairn of stacked flat stones, snow on each ledge
sprite("cairn", { w: 18, h: 26, outline: "k" }, (c) => {
  for (const [x, y, w, h] of [[1, 20, 16, 6], [3, 15, 12, 5], [4, 10, 10, 5], [6, 6, 7, 4], [7, 2, 5, 4]]) stoneBlock(c, x, y, w, h)
  snowCap(c, "TtuU", 2, 8, 5)
  mound(c, 9, 26, 9, 2)
})
// a wooden signpost with two arrows, snow on top
sprite("signpost", { w: 24, h: 32, outline: "k" }, (c) => {
  c.rect(11, 4, 3, 28, "B"); c.vline(11, 4, 28, "v"); c.vline(13, 4, 28, "b")
  c.poly([2, 8, 6, 5, 20, 5, 20, 11, 6, 11], "B"); c.hline(6, 5, 14, "v"); c.hline(6, 11, 14, "b"); c.hline(7, 8, 9, "b")
  c.poly([22, 15, 18, 12, 4, 12, 4, 18, 18, 18], "B"); c.hline(4, 12, 14, "v"); c.hline(4, 18, 14, "b"); c.hline(8, 15, 9, "b")
  snowCap(c, "Bvb", 1, 12, 4)
  icicles(c, [[8, 12, 1], [15, 19, 2], [6, 19, 1]])
  mound(c, 12, 32, 7, 3)
})
// cliffs: slate rock walls with snow on every ledge, for the far sides of the land
function cliff(c, w, h, seed) {
  const rnd = c.rng(seed)
  // a jagged crest: peaks and notches, lower at both ends
  const pts = [0, h], N = 14
  for (let i = 0; i <= N; i++) {
    const u = i / N, end = Math.pow(Math.abs(u - 0.5) * 2, 3)
    const x = Math.round(w * u + (i % N ? (rnd() - 0.5) * (w / N) * 0.6 : 0))
    pts.push(x, Math.round(h * (0.04 + (i % 2 ? 0.22 : 0.06) * (0.5 + rnd()) + end * 0.45)))
  }
  pts.push(w, h)
  c.poly(pts, "u")
  // buttresses of uneven width: a lit left edge, the body, a shaded right side; cracks between them
  let x0 = 0
  while (x0 < w) {
    const bw = 6 + Math.floor(rnd() * 12)
    for (let x = x0; x < Math.min(w, x0 + bw); x++) {
      const r = (x - x0) / bw
      for (let y = 0; y < h; y++) if (c.is(x, y, "u")) c.px(x, y, r < 0.18 ? "U" : r > 0.72 ? "t" : "u")
    }
    for (let y = 0; y < h; y++) if (c.is(x0, y, "uUt")) c.px(x0, y, "T")
    x0 += bw
  }
  // snow lying on short ledges at random heights, a little drift under each
  for (let i = 0; i < Math.round(w / 9); i++) {
    const lx = Math.floor(rnd() * w), ly = Math.floor(h * (0.3 + rnd() * 0.55)), ll = 4 + Math.floor(rnd() * 9)
    for (let x = lx; x < lx + ll; x++) if (c.is(x, ly, "uUtT")) { c.px(x, ly, x < w * 0.45 ? "s" : "a"); if (c.is(x, ly + 1, "uUtT")) c.px(x, ly + 1, x < w * 0.45 ? "a" : "A"); if (c.is(x, ly + 2, "uU")) c.px(x, ly + 2, "t") }
  }
  snowCap(c, "TtuU", 4, w * 0.45, 6)
  // snow slumped down the gullies from the crest
  for (let x = 0; x < w; x++) {
    let top = 0; while (top < h && !c.is(x, top, "*")) top++
    const run = (x * 37 + seed * 11) % 23 < 5 ? 6 + ((x * 13) % 7) : 0
    for (let y = top; y < top + run && y < h; y++) if (c.is(x, y, "uUtT")) c.px(x, y, x < w * 0.45 ? "a" : "A")
  }
  icicles(c, [[Math.floor(w * 0.3), Math.round(h * 0.5), 3], [Math.floor(w * 0.66), Math.round(h * 0.62), 2]].filter(([x, y]) => c.is(x, y - 1, "*") && !c.is(x, y, "sa")))
  mound(c, Math.floor(w * 0.25), h, Math.floor(w * 0.22), 6); mound(c, Math.floor(w * 0.72), h, Math.floor(w * 0.26), 7); mound(c, Math.floor(w * 0.5), h, Math.floor(w * 0.12), 3)
}
sprite("cliff_a", { w: 110, h: 84, outline: "k" }, (c) => cliff(c, 110, 84, 3))
sprite("cliff_b", { w: 80, h: 64, outline: "k" }, (c) => cliff(c, 80, 64, 8))
// tall ice spikes thrust up through the snow (glints = glow key "1")
sprite("ice_spike_a", { w: 22, h: 46, outline: "k" }, (c) => {
  prism(c, 6, 44, -0.28, 22, 6, true)
  prism(c, 15, 44, 0.25, 30, 7)
  prism(c, 11, 45, 0.02, 43, 8)
  mound(c, 11, 46, 10, 3)
})
sprite("ice_spike_b", { w: 16, h: 30, outline: "k" }, (c) => {
  prism(c, 10, 28, 0.3, 16, 5, true)
  prism(c, 7, 29, -0.1, 27, 6)
  mound(c, 8, 30, 7, 2)
})
glowMask("ice_spike_a", "1", 24, 48)
glowMask("ice_spike_b", "1", 18, 32, 5, 5)
// a fallen log half under the snow
sprite("log", { w: 38, h: 14, outline: "k" }, (c) => {
  c.rect(2, 5, 32, 8, "B"); c.hline(2, 5, 32, "v"); c.hline(2, 11, 32, "b"); c.hline(2, 12, 32, "h")
  for (let x = 6; x < 32; x += 7) c.hline(x, 8, 4, "b")
  c.ellipse(34, 9, 3, 4, "v"); c.ellipse(34, 9, 2, 3, "B"); c.px(34, 9, "h")
  snowCap(c, "Bvbh", 2, 18, 5)
  mound(c, 8, 14, 8, 3); mound(c, 26, 14, 6, 2)
})

sheet("snow", [
  "pine_*", "dead_tree", "rock_*", "boulder",
  "crystal_*", "shard_*", "icecave", "waterfall", "*_glow", "glow_pool_*",
  "shrine", "lantern", "flags", "sled", "snowman", "drift_*", "bank",
  "shadow", "shadow_s", "shadow_l", "footprints", "sparkle_*", "sled_tracks", "path", "flake_*",
  "lake_rim", "lake_ice", "ice_stream", "ice_pond", "plank_bridge", "ice_bridge", "ice_stones",
  "cabin", "cairn", "signpost", "cliff_*", "ice_spike_*", "log",
], { pad: 2 })

// ---------------------------------------------------------------------------------------------
// contact sheets (not shipped); the day/night diorama mock-up is composed by art/build-snow.mjs
// ---------------------------------------------------------------------------------------------
scene("snow_contact", { w: 440, h: 260, bg: "a" },
  pattern("ground", 0, 0, 440, 260),
  stamp("pine_a", 2, 2), stamp("pine_b", 52, 24), stamp("pine_c", 94, 52), stamp("dead_tree", 124, 40),
  stamp("rock_a", 168, 84), stamp("rock_b", 194, 92), stamp("boulder", 210, 74),
  stamp("crystal_a", 256, 68), stamp("crystal_b", 288, 80), stamp("shard_a", 312, 86), stamp("shard_b", 328, 94),
  stamp("icecave", 346, 52),
  stamp("waterfall", 2, 108), stamp("shrine", 92, 122), stamp("lantern", 130, 138), stamp("flags", 150, 132),
  stamp("sled", 290, 150), stamp("snowman", 326, 134), stamp("drift_a", 356, 156), stamp("drift_b", 404, 160), stamp("bank", 380, 112),
  stamp("shadow", 2, 186), stamp("shadow_s", 38, 190), stamp("shadow_l", 56, 184), stamp("footprints", 112, 184), stamp("sparkle_a", 162, 188),
  stamp("sparkle_b", 186, 190), stamp("sled_tracks", 200, 188), stamp("flake_s", 270, 190), stamp("flake_m", 276, 190), stamp("flake_l", 284, 189),
  stamp("glow_pool_ice", 296, 186), stamp("glow_pool_warm", 334, 184),
  stamp("path", 0, 206), stamp("path", 64, 206), stamp("path", 128, 206), pattern("path_tile", 200, 206, 120, 54))

scene("land_contact", { w: 440, h: 200, bg: "a" },
  pattern("ground", 0, 0, 440, 200),
  stamp("lake_rim", 4, 4), stamp("lake_rim", 40, 14), stamp("lake_ice", 6, 6), stamp("lake_ice", 42, 16),
  stamp("ice_stream", 120, 10), stamp("ice_stream", 184, 10), stamp("ice_pond", 250, 10), stamp("plank_bridge", 140, 2), stamp("ice_bridge", 200, 2), stamp("ice_stones", 300, 6),
  stamp("cabin", 4, 70), stamp("cairn", 74, 98), stamp("signpost", 96, 92), stamp("log", 124, 110), stamp("ice_spike_a", 170, 78), stamp("ice_spike_b", 196, 94),
  stamp("cliff_a", 220, 40), stamp("cliff_b", 340, 60), stamp("pine_a", 380, 30))

scene("glow_contact", { w: 330, h: 70, bg: "#2e3580" },
  ...[["crystal_a", 0, 6], ["crystal_b", 44, 6], ["shard_a", 80, 5], ["icecave", 104, 6], ["shrine", 188, 8], ["lantern", 240, 7]].flatMap(([n, x, m]) => [stamp(n, x + m, m), stamp(n + "_glow", x, 0)]),
  stamp("glow_pool_ice", 270, 50), stamp("glow_pool_warm", 286, 30))

scene("peaks_contact", { w: 512, h: 104, bg: "#b3defa" },
  pattern("peaks", 0, 4, 512, 80), pattern("ground", 0, 84, 512, 20))

scene("aurora_contact", { w: 256, h: 140, bg: "#151c4e" },
  stamp("aurora", 0, 0), pattern("peaks", 0, 40, 256, 80, { swap: {} }), pattern("ground", 0, 120, 256, 20))
