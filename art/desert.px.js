// Red Rumble – Sunscorch Desert environment: sandstone ruin pillars (whole, broken, a stump with a fallen
// drum), a half-buried statue head, an arch fragment, saguaro and barrel cacti (some flowering), dry bushes,
// a tumbleweed (2 frames), bones, red rocks and a boulder, the oasis (an animated pond, palms, reeds),
// heat-shimmer bands, ground decals, and the repeating textures (sand ground, packed-sand path, dunes band).
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline.
// Build with  node art/build-desert.mjs  (npm run desert)
//   -> public/sprites/desert.png + desert.json, desert-ground.png, desert-path.png, desert-dunes.png
//
// Night glow (src/zones/scenery.js, SpriteBatch `glow: { key, color }`): the pass draws only texels of one
// exact colour. Two colours are reserved for it and used nowhere else:
//   key "1"  #ffe7a0  the gold runes on the ruins          (glow suggestion 0xffc24a, warm gold)
//   key "2"  #d2fff2  the glints on the oasis pond          (glow suggestion 0x7ff0dc, cool turquoise)
// Ruins: add the ruin itself to the glow batch to light its runes, or its "<name>_glow" mask (runes + a dithered
// halo, same bottom-centre anchor, bigger frame) for a real glow. "glow_pool_gold" is a flat light pool for
// the ground under a ruin. The pond: add "pond" (frames: 4) to the key-2 batch for twinkling glints, and
// "pond_glow" (flat, same centre) for the halo on the sand around the water.
// Animated strips (use { frames: n, fps }): pond 4, tumbleweed 2, shimmer_a 4, shimmer_b 4.

pal({
  k: "#30160d", // outline (the hero's)
  o: "#1f3b30", // outline for thin greens (palm fronds, reeds)
  a: "#e6b25c", A: "#c98e45", b: "#f5d38c", B: "#dba152", // sand: base, ripple shade, light, patch
  S: "#b07a5c", // ground shadow under props (warm mauve)
  g: "#c28848", G: "#d59f5c", E: "#9c6636", // packed path sand: base, light streak, rim / cracks
  T: "#6e3f30", t: "#a8694a", u: "#d39a68", U: "#eec894", Z: "#fbe4b6", // sandstone: deep, shadow, base, light, top glint
  r: "#b8573c", R: "#7c3428", p: "#dd7f55", // terracotta (paint, pots)
  N: "#2c5446", n: "#4b7f5a", j: "#77a86a", J: "#b2d08c", c: "#fff1cf", // sage cactus / palm green, spines
  f: "#e84e6a", F: "#ff9bb0", y: "#ffd24a", // flowers
  q: "#f6ecd6", Q: "#cfc0a0", m: "#9b8a70", // bone
  O: "#5e3236", i: "#8f5446", I: "#bb7a5c", L: "#dca07a", // red rock
  W: "#1d6a86", x: "#2aa0a6", X: "#6cd8c6", // oasis water: deep, mid, shallows
  d: "#8f6b3c", D: "#5c4128", e: "#bf9a5e", // dry wood, tumbleweed, bush
  h: "#6e4a30", H: "#a57444", v: "#c99a5e", s: "#7a4a2a", // palm trunk: dark, base, light; cattail heads
  5: "#fff3cf", 6: "#ffe2a4", // heat shimmer
  P: "#f3d6aa", V: "#d6ae98", Y: "#f8e2b8", z: "#c89c88", // dunes band: far lit, far shade, pyramid lit, pyramid shade
  w: "#ecbd76", M: "#cc9264", C: "#cf9550", // dunes band: middle lit, middle shade, near shade
  1: "#ffe7a0", 2: "#d2fff2", // GLOW KEYS: ruin runes, oasis glints
  l: "#d9b487", K: "#a87c58", 3: "#8a6044", // dry riverbed clay: base, crack shade, deep crack
})

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const bay = (x, y) => (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16
const DARK = { Z: "U", U: "u", u: "t", t: "T", T: "T" }
const LIGHT = { T: "t", t: "u", u: "U", U: "Z", Z: "Z" }

// ---------------------------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------------------------
// outline drawn by hand, keeping the canvas size; thin greens get the green outline
function ink(c, sel = false) {
  const add = []
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (c.is(x, y, "*")) continue
    const nb = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => c.is(a, b, "*"))
    if (!nb.length) continue
    const green = sel && nb.every(([a, b]) => c.is(a, b, "NnjJo"))
    add.push([x, y, green ? "o" : "k"])
  }
  for (const [x, y, k] of add) c.px(x, y, k)
}
// sandstone tone for a column at relative position 0..1 (light from the left)
const toneAt = (rel) => (rel < 0.15 ? "U" : rel < 0.55 ? "u" : rel < 0.82 ? "t" : "T")
// a shaded block: lit left, shaded right, a top face and a dark bottom lip
function block(c, x, y, w, h, top = true) {
  for (let i = 0; i < w; i++) c.vline(x + i, y, h, toneAt(w === 1 ? 0.5 : i / (w - 1)))
  if (top) for (let i = 0; i < w; i++) c.px(x + i, y, i < w * 0.7 ? "Z" : "U")
  if (h > 2) for (let i = 0; i < w; i++) c.px(x + i, y + h - 1, DARK[toneAt(i / (w - 1))])
}
// a fluted column shaft with drum joints
function shaft(c, x, y, w, h, joints = 10) {
  for (let i = 0; i < w; i++) {
    const k = toneAt(i / (w - 1))
    c.vline(x + i, y, h, i % 3 === 0 && i > 1 && i < w - 2 ? DARK[k] : k)
  }
  for (let jy = y + joints - 1; jy < y + h - 3; jy += joints) {
    for (let i = 0; i < w; i++) {
      const k = toneAt(i / (w - 1))
      c.px(x + i, jy, DARK[DARK[k]] === k ? "T" : DARK[k])
      if (i < w * 0.55) c.px(x + i, jy + 1, LIGHT[k])
    }
  }
}
// a drift of sand piled against something; by = the row below the mound
function mound(c, cx, by, hw, hh) {
  for (let x = -hw; x <= hw; x++) {
    const u = x / (hw + 0.5)
    const top = by - Math.max(1, Math.round(hh * Math.pow(1 - u * u, 0.7)))
    const k = u < -0.25 ? "b" : u > 0.4 ? "A" : "a"
    c.vline(cx + x, top, by - top, k)
    c.px(cx + x, top, u < 0.3 ? "b" : "a")
  }
}
// carved glyphs inlaid with gold (key "1"): each glyph pixel casts a 1 px carved shadow down-right
const GLYPHS = {
  ankh: [".1.", "1.1", ".1.", "111", ".1."],
  eye: ["111.", "1.11", "111."],
  sun: [".1.", "1.1", ".1."],
  wave: ["1.1.", ".1.1"],
  bird: ["11.", ".11", ".1."],
  reed: ["1.", "11", "1."],
  sq: ["11", "11"],
}
function rune(c, x, y, g, shadow = "t") {
  const rows = GLYPHS[g]
  const on = (i, j) => rows[j] && rows[j][i] === "1"
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "1" && !on(i + 1, j + 1)) c.px(x + i + 1, y + j + 1, shadow) }))
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === "1") c.px(x + i, y + j, "1") }))
}
// erase above a jagged break and light the broken face
function breakTop(c, x, y, prof) {
  prof.forEach((d, i) => {
    for (let j = 0; j < d; j++) c.px(x + i, y + j, "_")
    if (c.is(x + i, y + d, "*")) c.px(x + i, y + d, i < prof.length * 0.6 ? "Z" : "U")
  })
}
// the glow mask of a sprite: its key pixels plus a dithered halo (sparser and tighter where it lies over the
// stone itself, so carved runes glow in place), frame = sprite + m on the sides and top, same bottom-centre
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
      const onStone = solid.has(x + y * 1000), r = onStone ? 3 : R
      let d = 99
      for (const [kx, ky] of keys) d = Math.min(d, Math.hypot(kx - x, ky - y))
      if (d <= r && (1 - d / r) * (onStone ? 0.45 : dens) > bay(x, y)) c.px(x, y, key)
    }
  })
}

// ---------------------------------------------------------------------------------------------
// sandstone ruins (runes = glow key "1")
// ---------------------------------------------------------------------------------------------
// a whole column: slab capital, fluted shaft with a band of gold runes, stepped base, sand drift
sprite("pillar_a", { w: 26, h: 72, outline: "k" }, (c) => {
  const x = 6, w = 14
  shaft(c, x, 10, w, 50)
  // capital: abacus slab over a flared echinus
  block(c, x - 4, 2, w + 8, 4); block(c, x - 2, 6, w + 4, 3, false); for (let i = 0; i < w + 4; i++) c.px(x - 2 + i, 8, "T")
  c.rect(x - 4, 0, w + 8, 2, "_"); c.hline(x - 3, 1, w + 6, "Z"); c.hline(x - 4, 2, 2, "U")
  // a chipped corner on the slab
  c.rect(x + w + 2, 2, 2, 2, "_"); c.px(x + w + 1, 2, "t"); c.px(x + w + 2, 4, "T")
  // base
  block(c, x - 2, 60, w + 4, 3); block(c, x - 4, 63, w + 8, 4)
  // rune band down the front
  c.vline(x + 4, 13, 44, "t"); c.vline(x + 10, 13, 44, "T")
  rune(c, x + 6, 15, "ankh"); rune(c, x + 5, 23, "eye"); rune(c, x + 6, 29, "sun"); rune(c, x + 6, 35, "bird"); rune(c, x + 5, 41, "wave"); rune(c, x + 6, 46, "reed"); rune(c, x + 6, 51, "sq")
  // weathering: a crack from the shaded corner, sand-scoured pits at the foot
  c.line(x + 12, 28, x + 10, 33, "T"); c.line(x + 10, 33, x + 11, 37, "T"); c.px(x + 2, 55, "t"); c.px(x + 1, 57, "t"); c.px(x + 3, 58, "t")
  mound(c, 13, 72, 12, 6); mound(c, 21, 72, 5, 4)
})
glowMask("pillar_a", "1", 28, 74)

// a broken column: jagged top, a fallen chunk at its foot
sprite("pillar_b", { w: 30, h: 48, outline: "k" }, (c) => {
  const x = 7, w = 14
  shaft(c, x, 4, w, 34)
  breakTop(c, x, 4, [6, 4, 2, 1, 2, 3, 5, 4, 6, 8, 7, 9, 11, 12])
  block(c, x - 2, 38, w + 4, 3); block(c, x - 4, 41, w + 8, 3)
  c.vline(x + 4, 12, 24, "t"); c.vline(x + 10, 14, 22, "T")
  rune(c, x + 5, 15, "eye"); rune(c, x + 6, 21, "ankh"); rune(c, x + 6, 29, "bird")
  c.line(x + 3, 6, x + 5, 12, "T"); c.px(x + 12, 30, "t")
  // the fallen chunk
  block(c, 22, 38, 7, 6); c.px(22, 38, "_"); c.px(28, 38, "_"); c.px(25, 41, "T")
  mound(c, 13, 48, 13, 5); mound(c, 26, 48, 4, 3)
})
glowMask("pillar_b", "1", 32, 50)

// a stump of a column, with a drum that rolled off lying on its side
sprite("pillar_c", { w: 44, h: 28, outline: "k" }, (c) => {
  const x = 5, w = 12
  shaft(c, x, 6, w, 12)
  breakTop(c, x, 6, [2, 1, 0, 1, 2, 3, 2, 4, 3, 5, 4, 6])
  block(c, x - 2, 18, w + 4, 3); block(c, x - 3, 21, w + 6, 3)
  rune(c, x + 4, 11, "sun")
  // the drum: body seen from the side, the cut face toward us
  for (let yy = 0; yy < 11; yy++) {
    const k = yy < 2 ? "U" : yy < 6 ? "u" : yy < 9 ? "t" : "T"
    c.hline(22, 13 + yy, 15, yy % 3 === 0 && yy > 0 && yy < 10 ? DARK[k] : k)
  }
  c.ellipse(37, 18, 4, 6, "u"); c.ellipse(37, 18, 4, 6, "t", true); c.px(36, 15, "U"); c.px(35, 17, "U"); c.px(37, 18, "t")
  rune(c, 26, 16, "wave"); rune(c, 31, 15, "reed")
  mound(c, 11, 28, 11, 4); mound(c, 30, 28, 12, 4)
})
glowMask("pillar_c", "1", 46, 30)

// a colossal head buried to the chin: striped headdress, a cobra crest and eyes inlaid with gold
sprite("statue_head", { w: 44, h: 38, outline: "k" }, (c) => {
  const cx = 22
  // headdress (nemes): cap and lappets falling to the sand
  c.poly([cx - 9, 3, cx + 9, 3, cx + 14, 12, cx + 17, 32, cx - 17, 32, cx - 14, 12], "u")
  c.poly([cx + 5, 3, cx + 9, 3, cx + 14, 12, cx + 17, 32, cx + 10, 32, cx + 9, 12], "t")
  c.poly([cx - 9, 3, cx - 6, 3, cx - 10, 12, cx - 12, 32, cx - 17, 32, cx - 14, 12], "U")
  for (let y = 6; y < 32; y += 3) for (let x = 0; x < c.w; x++) if (c.is(x, y, "uUt")) c.px(x, y, DARK[c.key(x, y)])
  c.hline(cx - 8, 3, 15, "Z")
  // face
  c.poly([cx - 7, 9, cx + 7, 9, cx + 7, 24, cx + 4, 29, cx - 4, 29, cx - 7, 24], "u")
  c.poly([cx + 3, 9, cx + 7, 9, cx + 7, 24, cx + 4, 29, cx + 2, 29], "t")
  c.poly([cx - 7, 9, cx - 5, 9, cx - 5, 25, cx - 7, 24], "U")
  // brow band, painted terracotta, with the cobra crest
  c.hline(cx - 8, 9, 17, "r"); c.hline(cx - 8, 10, 17, "R"); c.hline(cx - 8, 9, 4, "p")
  c.rect(cx - 1, 5, 2, 4, "1"); c.px(cx - 2, 6, "1"); c.px(cx + 1, 6, "1"); c.px(cx, 4, "1"); c.px(cx + 1, 8, "t")
  // brows, eyes (gold inlay), nose with the tip broken off, closed lips
  c.hline(cx - 6, 13, 4, "t"); c.hline(cx + 2, 13, 4, "T")
  c.rect(cx - 6, 15, 4, 2, "T"); c.rect(cx + 2, 15, 4, 2, "T"); c.px(cx - 5, 15, "1"); c.px(cx - 4, 15, "1"); c.px(cx + 3, 15, "1"); c.px(cx + 4, 15, "1")
  c.vline(cx, 16, 5, "t"); c.px(cx - 1, 20, "U"); c.px(cx + 1, 21, "T"); c.px(cx, 21, "T"); c.px(cx - 1, 21, "t")
  c.hline(cx - 2, 24, 5, "t"); c.px(cx - 3, 23, "t"); c.px(cx + 3, 23, "T"); c.hline(cx - 1, 25, 3, "U")
  // a crack from the crown across the face
  c.line(cx + 6, 4, cx + 3, 11, "T"); c.line(cx + 3, 11, cx + 5, 18, "T"); c.px(cx + 6, 19, "T")
  c.px(cx - 13, 18, "t"); c.px(cx - 12, 26, "t"); c.px(cx + 12, 22, "T")
  // the sand it sinks into
  mound(c, cx, 38, 21, 9); mound(c, cx - 14, 38, 7, 10); mound(c, cx + 17, 38, 5, 7)
})
glowMask("statue_head", "1", 46, 40)

// an arch fragment: two piers with impost slabs, the arc broken off past its crown, the far pier broken lower
sprite("arch", { w: 56, h: 52, outline: "k" }, (c) => {
  const cx = 28, cy = 24, ri = 12, ro = 21
  // piers: coursed blocks with offset joints
  const pier = (x, y, w, h) => {
    block(c, x, y, w, h, false)
    for (let yy = y + 6, n = 0; yy < y + h; yy += 6, n++) {
      for (let i = 0; i < w; i++) c.px(x + i, yy, DARK[toneAt(i / (w - 1))])
      c.vline(x + (n % 2 ? 3 : 6), yy - 5, 5, DARK[toneAt((n % 2 ? 3 : 6) / (w - 1))])
    }
  }
  pier(7, 24, 9, 24); pier(40, 30, 9, 18)
  // the arc: voussoirs with radial joints, the soffit in shadow; it breaks off at a jagged edge past the crown
  for (let y = 0; y <= cy; y++) for (let x = 0; x < c.w; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy)
    if (r < ri || r > ro) continue
    const a = Math.atan2(-dy, dx) * 180 / Math.PI
    const cut = [22, 22, 28, 28, 28, 19, 19, 25, 25, 32][Math.floor(r - ri)]
    if (a < cut) continue
    // a flat face of wedge stones: lit toward the upper left, a highlight on the extrados, the soffit below
    let k = a > 150 ? "U" : a > 50 ? "u" : "t"
    if (r > ro - 1) k = a > 70 ? "U" : "u"
    if (r < ri + 1.4) k = a > 120 ? "t" : "T"
    const seg = (a + 4) % 21
    if (seg < 1.8 && r > ri + 1.4 && r < ro - 1) k = "t"
    if (a < cut + 3 && k !== "T") k = "t"   // the rough broken face
    c.px(x, y, k)
  }
  // impost slabs where the arc springs
  block(c, 5, 22, 13, 3); block(c, 38, 28, 13, 3)
  c.rect(38, 28, 13, 3, "_")                   // (the far one fell: only its stump is left)
  breakTop(c, 40, 30, [2, 0, 1, 3, 2, 4, 6, 5, 7])
  // carved: the keystone and the near pier
  rune(c, 27, 4, "sun"); rune(c, 18, 9, "reed")
  rune(c, 10, 27, "ankh"); rune(c, 9, 35, "eye")
  // weathering streaks under the impost
  c.vline(14, 25, 5, "T"); c.px(8, 43, "t"); c.px(9, 45, "t")
  // fallen voussoirs, sand
  block(c, 26, 42, 7, 5); c.px(26, 42, "_"); c.px(32, 46, "T")
  block(c, 34, 45, 4, 3)
  mound(c, 11, 52, 10, 5); mound(c, 45, 52, 9, 4); mound(c, 29, 52, 8, 3)
})
glowMask("arch", "1", 58, 54)

// ---------------------------------------------------------------------------------------------
// cacti: saguaros (some with flowers on top) and barrel cacti
// ---------------------------------------------------------------------------------------------
// a vertical limb: ribbed, lit left, shaded right, a rounded top, spines on the edges
function limbV(c, x, y, w, h) {
  for (let i = 0; i < w; i++) {
    const rel = i / (w - 1)
    let k = rel < 0.2 ? "j" : rel > 0.75 ? "N" : "n"
    if (i > 0 && i < w - 1 && i % 2 === 0 && k === "n") k = "N"
    c.vline(x + i, y, h, k)
  }
  c.px(x, y, "_"); c.px(x + w - 1, y, "_")
  if (w > 4) { c.px(x + 1, y, "J"); c.px(x, y + 1, "j") }
  for (let yy = y + 3; yy < y + h - 1; yy += 4) { c.px(x, yy, "c"); c.px(x + w - 1, yy + 2, "c") }
}
function limbH(c, x, y, w, h) {
  for (let j = 0; j < h; j++) c.hline(x, y + j, w, j === 0 ? "j" : j === h - 1 ? "N" : "n")
}
function flower(c, x, y, big) {
  c.rect(x, y, 3, 2, "f"); c.px(x + 1, y - 1, "F"); c.px(x, y, "F"); c.px(x + 1, y, "y")
  if (big) { c.px(x - 1, y + 1, "f"); c.px(x + 3, y + 1, "f"); c.px(x + 1, y - 2, "f") }
}
sprite("saguaro_a", { w: 30, h: 58, outline: "k" }, (c) => {
  // left arm
  limbH(c, 5, 30, 8, 5); limbV(c, 3, 14, 6, 21)
  // right arm, lower
  limbH(c, 18, 36, 6, 5); limbV(c, 21, 22, 6, 19)
  // trunk
  limbV(c, 11, 4, 9, 54)
  flower(c, 13, 3, true); flower(c, 4, 13, false); flower(c, 22, 21, false)
  mound(c, 15, 58, 8, 2)
})
sprite("saguaro_b", { w: 22, h: 44, outline: "k" }, (c) => {
  limbH(c, 13, 24, 5, 5); limbV(c, 15, 10, 6, 19)
  limbV(c, 6, 2, 8, 42)
  c.px(15, 30, "N"); flower(c, 7, 1, false)
  mound(c, 10, 44, 7, 2)
})
sprite("saguaro_c", { w: 12, h: 22, outline: "k" }, (c) => {
  limbV(c, 3, 2, 7, 20); limbH(c, 0, 12, 3, 3); limbV(c, 0, 7, 3, 7)
  mound(c, 6, 22, 5, 2)
})
function barrel(name, w, h, flowers, seed) {
  sprite(name, { w, h, outline: "k" }, (c) => {
    const cx = (w - 1) / 2, rx = w / 2 - 0.5, ry = h / 2 - 1, cy = h - 1 - ry
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x - cx) / rx, v = (y - cy) / ry
      if (u * u + v * v > 1.02 || y >= h) continue
      c.px(x, y, u < -0.55 ? "j" : u > 0.45 ? "N" : "n")
    }
    // ribs that curve with the body; spines where they meet the light
    for (const k of [-0.62, -0.25, 0.12, 0.5]) {
      for (let y = Math.ceil(cy - ry) + 1; y < h - 1; y++) {
        const v = (y - cy) / ry, x = Math.round(cx + k * rx * Math.sqrt(Math.max(0, 1 - v * v)))
        if (c.is(x, y, "nj")) c.px(x, y, k < -0.4 ? "n" : "N")
        if ((y + seed) % 4 === 0 && c.is(x - 1, y, "nj")) c.px(x - 1, y, "c")
      }
    }
    c.px(Math.round(cx - rx * 0.6), Math.round(cy - ry * 0.55), "J")
    if (flowers) for (const [dx, big] of flowers) flower(c, Math.round(cx + dx), Math.round(cy - ry), big)
    else { c.px(Math.round(cx), Math.round(cy - ry), "y"); c.px(Math.round(cx) - 1, Math.round(cy - ry) + 1, "e") }
    c.hline(1, h - 1, w - 2, "a"); c.px(2, h - 2, "b"); c.px(w - 3, h - 1, "A")
  })
}
barrel("barrel_a", 16, 15, [[-4, false], [-1, true], [3, false]], 1)
barrel("barrel_b", 12, 11, null, 2)

// ---------------------------------------------------------------------------------------------
// dry bushes and the tumbleweed (2 frames, use { frames: 2, fps: 6 } and drift it sideways)
// ---------------------------------------------------------------------------------------------
function twigs(c, seed, bx, by, n, rw, rh) {
  const rnd = c.rng(seed)
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.08 + 0.84 * (i + rnd() * 0.6) / n)
    const len = 0.6 + rnd() * 0.4
    const ex = Math.round(bx - Math.cos(a) * rw * len), ey = Math.round(by - Math.sin(a) * rh * len)
    const mx = Math.round((bx + ex) / 2 + (rnd() - 0.5) * 3), my = Math.round((by + ey) / 2)
    const k = ex < bx ? "d" : "D"
    c.line(bx, by, mx, my, k); c.line(mx, my, ex, ey, k)
    // a fork near the tip
    c.line(mx, my, Math.round(ex + (ex < bx ? 3 : -3) * rnd()), Math.round(ey + 2 + rnd() * 2), "d")
    c.px(ex, ey, "e")
  }
}
sprite("bush_dry_a", { w: 30, h: 17, outline: "k" }, (c) => {
  twigs(c, 4, 15, 16, 13, 14, 15)
  for (const [x, y] of [[8, 6], [20, 4], [24, 9], [5, 11], [14, 3]]) { c.px(x, y, "e"); c.px(x + 1, y, "d") }
  c.rect(13, 14, 4, 3, "D"); c.hline(10, 16, 10, "A"); c.px(11, 16, "a")
})
sprite("bush_dry_b", { w: 20, h: 12, outline: "k" }, (c) => {
  twigs(c, 9, 10, 11, 9, 9, 10)
  c.rect(9, 10, 3, 2, "D"); c.px(6, 4, "e"); c.px(13, 3, "e")
})
// a ball of tangled stems; frame 1 is frame 0 turned 45 degrees
sprite("tumbleweed", { w: 44, h: 22 }, (c) => {
  const rnd = c.rng(21), arcs = []
  for (let i = 0; i < 10; i++) arcs.push([(rnd() - 0.5) * 8, (rnd() - 0.5) * 8, 3 + rnd() * 5, rnd() * Math.PI * 2, 1.6 + rnd() * 2.4])
  for (let f = 0; f < 2; f++) {
    const ox = f * 22 + 10.5, oy = 10.5, rot = f * Math.PI / 4
    for (let i = 0; i < 360; i += 4) {
      const a = i * Math.PI / 180, rr = 8.6 + ((i * 7) % 3 === 0 ? -1 : 0)
      const x = Math.round(ox + Math.cos(a + rot) * rr), y = Math.round(oy + Math.sin(a + rot) * rr * 0.92)
      if ((i / 4) % 5 === 3) continue
      c.px(x, y, Math.sin(a) < -0.2 ? "d" : Math.sin(a) > 0.3 ? "k" : "D")
    }
    for (const [ax, ay, r, a0, sw] of arcs) {
      for (let s = 0; s <= 24; s++) {
        const a = a0 + sw * s / 24
        let px = ax + Math.cos(a) * r, py = ay + Math.sin(a) * r
        const d = Math.hypot(px, py); if (d > 8) { px *= 8 / d; py *= 8 / d }
        const rx = px * Math.cos(rot) - py * Math.sin(rot), ry = px * Math.sin(rot) + py * Math.cos(rot)
        const X = Math.round(ox + rx), Y = Math.round(oy + ry)
        c.px(X, Y, ry < -3 ? "d" : ry > 3 ? "k" : "D")
      }
    }
  }
})

// ---------------------------------------------------------------------------------------------
// bones, rocks, a boulder
// ---------------------------------------------------------------------------------------------
sprite("ribcage", { w: 34, h: 20, outline: "k" }, (c) => {
  // ribs curving up and over from a spine half sunk in the sand, smaller toward the tail
  const ribs = [[4, 14], [9, 15], [14, 14], [19, 12], [24, 9], [28, 6]]
  for (const [x0, ry] of ribs) {
    for (let s = 0; s <= 30; s++) {
      const t = s / 30, X = Math.round(x0 + 3.2 * Math.sin(t * Math.PI * 0.85)), Y = Math.round(16 - ry * t)
      c.px(X, Y, "q"); c.px(X + 1, Y, t > 0.8 ? "q" : "Q")
    }
  }
  // the spine: knobbly vertebrae
  for (let x = 2; x < 33; x += 3) { c.rect(x, 15, 2, 2, "q"); c.px(x + 1, 16, "Q"); c.px(x + 2, 16, "m") }
  mound(c, 9, 20, 9, 3); mound(c, 26, 20, 8, 2)
})
sprite("_skull_half", { mx: "c" }, `
  q..........
  q..........
  qq.........
  .qq........
  .qqq...qqqq
  ..qqqqqqqqq
  ....qqqqqqq
  ....qTTqqqq
  ....qTTTqqq
  .....qTTqqq
  ......qqqqq
  ......qqqqq
  .......qqqq
  .......qqqq
  .......qTqq
  ........qqq`)
sprite("skull", { w: 21, h: 17, outline: "k" }, stamp("_skull_half", 0, 0), (c) => {
  // shade the right side and under the brow
  for (let y = 0; y < c.h; y++) for (let x = 12; x < c.w; x++) if (c.is(x, y, "q") && (x > 13 || y > 9)) c.px(x, y, "Q")
  c.px(19, 0, "m"); c.px(19, 1, "m"); c.hline(9, 5, 3, "Q"); c.px(10, 6, "Q"); c.px(11, 15, "Q"); c.px(12, 14, "m")
  c.px(8, 11, "Q"); c.px(9, 12, "Q"); c.px(14, 10, "m"); c.hline(5, 16, 11, "_"); c.hline(7, 16, 7, "a"); c.px(6, 16, "b")
})
sprite("bones_s", { w: 22, h: 8, outline: "k" },
  // two loose leg bones, crossed
  line(1, 6, 14, 2, "q"), line(2, 7, 14, 3, "Q"), rect(0, 5, 2, 3, "q"), rect(14, 1, 2, 3, "q"), px(15, 3, "Q"),
  line(8, 1, 20, 6, "q"), rect(7, 0, 2, 2, "q"), rect(19, 5, 2, 3, "Q"), px(19, 5, "q"))

sprite("rock_a", { w: 20, h: 13, outline: "k" },
  poly([2, 13, 0, 8, 4, 2, 11, 0, 17, 3, 20, 9, 19, 13], "I"),
  poly([13, 4, 17, 3, 20, 9, 19, 13, 11, 13], "i"),
  poly([4, 2, 11, 0, 13, 4, 6, 6], "L"),
  // strata: the layers the wind carved out
  hline(1, 8, 10, "i"), hline(11, 8, 9, "O"), hline(2, 11, 9, "i"), px(8, 5, "I"),
  hline(0, 12, 20, "A"), px(3, 12, "a"))
sprite("rock_b", { w: 11, h: 7, outline: "k" },
  poly([1, 7, 0, 4, 3, 1, 7, 0, 11, 4, 10, 7], "I"),
  poly([7, 2, 9, 2, 11, 4, 10, 7, 6, 7], "i"),
  hline(3, 1, 4, "L"), hline(1, 4, 6, "i"), hline(1, 6, 9, "A"))
sprite("boulder", { w: 38, h: 26, outline: "k" }, (c) => {
  c.poly([2, 26, 0, 17, 3, 8, 11, 2, 22, 0, 31, 4, 37, 12, 38, 26], "I")
  c.poly([24, 5, 31, 4, 37, 12, 38, 26, 22, 26, 27, 15], "i")
  c.poly([3, 8, 11, 2, 22, 0, 24, 5, 12, 9], "L")
  // strata, undercut near the sand where the wind scours
  for (const [y, k] of [[11, "i"], [15, "i"], [19, "O"]]) for (let x = 0; x < 38; x++) if (c.is(x, y, "ILi")) c.px(x, y, x > 24 ? "O" : k)
  for (let x = 1; x < 37; x++) if (c.is(x, 22, "Ii")) { c.px(x, 22, "O"); c.px(x, 23, x > 24 ? "O" : "i") }
  c.line(14, 10, 17, 18, "O"); c.px(7, 6, "Z"); c.px(8, 5, "Z"); c.px(16, 3, "Z")
  mound(c, 9, 26, 9, 3); mound(c, 31, 26, 7, 2)
})

// ---------------------------------------------------------------------------------------------
// the oasis: pond (4 frames), palms, reeds
// ---------------------------------------------------------------------------------------------
const POND_W = 64, POND_H = 30
function pondBody(c, ox, f) {
  const cx = ox + 31.5, cy = 14.5
  const inE = (x, y, rx, ry) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1
  for (let y = 0; y < POND_H; y++) for (let x = ox; x < ox + POND_W; x++) {
    if (!inE(x, y, 31, 14)) continue
    let k = "g"                                   // wet sand rim
    if (inE(x, y, 29, 12.5)) k = "x"
    if (inE(x - 1, y - 1.5, 24, 9)) k = "W"
    c.px(x, y, k)
  }
  // the far bank's shadow on the water, the lit shallows by the near bank, the wet rim's dark lip
  for (let x = ox; x < ox + POND_W; x++) for (let y = 1; y < POND_H - 1; y++) {
    if (c.is(x, y, "x") && c.is(x, y - 1, "g")) c.px(x, y, "W")
    if (c.is(x, y, "x") && c.is(x, y + 1, "g")) c.px(x, y, "X")
    if (c.is(x, y, "g") && c.is(x, y + 1, "x")) c.px(x, y, "E")
  }
  // ripples drift 2 px a frame over an 8 px period: a seamless loop
  for (const [ry, x0, x1] of [[8, 14, 30], [11, 30, 50], [15, 10, 24], [18, 36, 52], [21, 18, 34], [13, 44, 56]]) {
    for (let x = x0; x < x1; x++) if (((x + f * 2) % 8) < 3 && c.is(ox + x, ry, "Wx")) c.px(ox + x, ry, "X")
  }
  // glints (glow key "2"), twinkling from frame to frame
  const G = [[20, 10], [40, 9], [27, 17], [48, 15], [15, 13], [35, 20]]
  G.forEach(([gx, gy], i) => { if ((i + f) % 3 !== 0) { c.px(ox + gx, gy, "2"); if ((i + f) % 2) c.px(ox + gx + 1, gy, "2") } })
}
sprite("pond", { w: POND_W * 4, h: POND_H }, (c) => { for (let f = 0; f < 4; f++) pondBody(c, f * POND_W, f) })
// the oasis halo on the sand at night (flat, same centre as the pond, glow key "2")
sprite("pond_glow", { w: POND_W + 16, h: POND_H + 12 }, (c) => {
  const cx = (POND_W + 16) / 2, cy = (POND_H + 12) / 2
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const d = Math.hypot((x + 0.5 - cx) / 31, (y + 0.5 - cy) / 14)
    if (d < 0.9) continue
    const t = 1 - Math.abs(d - 1.06) / 0.3
    if (t > 0 && t * 0.45 > bay(x, y)) c.px(x, y, "2")
  }
})

// palm: a segmented trunk on a curve, coconuts, fronds with hanging leaflets
function frond(c, x0, y0, x1, y1, lift, back) {
  const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - lift
  const pts = []
  for (let s = 0; s <= 40; s++) {
    const u = s / 40
    const x = Math.round((1 - u) ** 2 * x0 + 2 * (1 - u) * u * mx + u * u * x1)
    const y = Math.round((1 - u) ** 2 * y0 + 2 * (1 - u) * u * my + u * u * y1)
    if (!pts.length || pts[pts.length - 1][0] !== x || pts[pts.length - 1][1] !== y) pts.push([x, y])
  }
  pts.forEach(([x, y], i) => {
    const t = i / (pts.length - 1)
    const len = Math.round(4 * (1 - t) + 1)
    if (i > 1) for (let j = 1; j <= len; j++) c.px(x, y + j, back ? "N" : j === len ? "N" : (i % 2 ? "n" : "N"))
    c.px(x, y, back ? "n" : t > 0.85 ? "J" : "j")
    if (!back && i > 2 && i % 3 === 0) c.px(x, y + len + 1, "N")
  })
}
function palm(name, w, h, bx, tx, ty, bend, fronds) {
  sprite(name, { w, h }, (c) => {
    const cxp = (bx + tx) / 2 + bend, cyp = (h + ty) / 2
    // back fronds first
    for (const [ex, ey, lift, back] of fronds) if (back) frond(c, tx, ty, tx + ex, ty + ey, lift, true)
    // trunk: tapering, ringed, lit left
    let lastY = 99
    for (let s = 0; s <= 120; s++) {
      const u = s / 120
      const x = (1 - u) ** 2 * bx + 2 * (1 - u) * u * cxp + u * u * tx
      const y = Math.round((1 - u) ** 2 * (h - 1) + 2 * (1 - u) * u * cyp + u * u * ty)
      if (y === lastY) continue
      lastY = y
      const wd = Math.round(5 - 2 * u), x0 = Math.round(x - wd / 2)
      const ring = (h - 1 - y) % 3 === 0
      for (let i = 0; i < wd; i++) c.px(x0 + i, y, ring ? (i === 0 ? "H" : "h") : i === 0 ? "v" : i === wd - 1 ? "h" : "H")
      if (ring) c.px(x0 - 1 >= 0 ? x0 : x0, y + 1, "v")
    }
    c.px(bx - 3, h - 1, "H"); c.px(bx + 2, h - 1, "h"); c.px(bx - 3, h - 2, "v")
    // coconuts under the crown
    for (const [dx, dy] of [[-2, 2], [1, 3], [3, 1]]) { c.circ(tx + dx, ty + dy, 1, "D"); c.px(tx + dx - 1, ty + dy - 1, "d") }
    for (const [ex, ey, lift, back] of fronds) if (!back) frond(c, tx, ty, tx + ex, ty + ey, lift, false)
    c.rect(tx - 1, ty - 1, 3, 2, "j"); c.px(tx - 1, ty - 1, "J")
    ink(c, true)
  })
}
palm("palm_a", 60, 86, 30, 33, 14, -6, [
  [-20, -8, 6, true], [18, -10, 6, true], [2, -12, 4, true],
  [-26, 8, 8], [-14, 14, 6], [24, 9, 8], [14, 16, 6], [-24, -2, 8], [25, -3, 8]])
palm("palm_b", 60, 70, 18, 38, 14, 4, [
  [-18, -9, 6, true], [16, -9, 6, true],
  [-24, 8, 8], [-12, 15, 6], [20, 10, 7], [10, 16, 5], [-22, -2, 7], [20, -4, 7]])
palm("palm_c", 44, 44, 22, 21, 12, -3, [
  [-12, -7, 4, true], [12, -7, 4, true],
  [-17, 6, 6], [-8, 11, 4], [17, 6, 6], [8, 11, 4]])

function reeds(name, w, h, blades, tails) {
  sprite(name, { w, h }, (c) => {
    for (const [x0, x1, top] of blades) {
      const n = h - 1 - top
      for (let s = 0; s <= n; s++) {
        const u = s / n, x = Math.round(x0 + (x1 - x0) * u * u), y = h - 1 - s
        c.px(x, y, u > 0.8 ? "J" : x1 < x0 ? "j" : x1 > x0 ? "N" : "n")
      }
    }
    for (const [x, top] of tails) {
      c.vline(x, top, h - top, "n")
      c.rect(x - 1, top + 2, 2, 5, "s"); c.px(x - 1, top + 2, "e"); c.px(x, top + 6, "D")
    }
    c.hline(1, h - 1, w - 2, "N")
    ink(c, true)
  })
}
reeds("reeds_a", 20, 22, [[9, 2, 6], [9, 5, 3], [10, 10, 2], [11, 15, 4], [11, 18, 9], [8, 4, 11], [12, 13, 7]], [[7, 2], [14, 4]])
reeds("reeds_b", 14, 15, [[6, 2, 4], [7, 7, 1], [7, 11, 3], [8, 12, 7]], [[5, 2]])

// ---------------------------------------------------------------------------------------------
// heat shimmer: dithered, wavy bands of pale light (no outline; draw in a late batch without depth write)
// 4 frames each, the waves travel a quarter period per frame
// ---------------------------------------------------------------------------------------------
function shimmer(name, w, h, rows, seed) {
  sprite(name, { w: w * 4, h }, (c) => {
    for (let f = 0; f < 4; f++) for (const [ry, amp, dens] of rows) {
      for (let x = 0; x < w; x++) {
        const edge = Math.min(1, x / 14, (w - 1 - x) / 14)
        const env = (0.55 + 0.45 * Math.sin(x * Math.PI * 2 / w * 2 + ry * 1.7 + seed)) * edge * dens
        const y = ry + Math.round(amp * Math.sin(x * Math.PI * 2 / 24 + f * Math.PI / 2 + ry))
        if (env > bay(x, y)) c.px(f * w + x, y, env > 0.42 ? "5" : "6")
        if (env * 0.5 > bay(x + 2, y + 1)) c.px(f * w + x, y + 1, "6")
      }
    }
  })
}
shimmer("shimmer_a", 96, 14, [[3, 1.3, 0.65], [7, 1.6, 0.8], [11, 1.2, 0.55]], 1)
shimmer("shimmer_b", 64, 10, [[3, 1.2, 0.7], [7, 1.4, 0.6]], 3)

// ---------------------------------------------------------------------------------------------
// ground decals (seen from above, no outline)
// ---------------------------------------------------------------------------------------------
sprite("shadow", { w: 32, h: 14 }, ellipse(16, 7, 15, 6, "S"))
sprite("shadow_s", { w: 14, h: 7 }, ellipse(7, 3, 6, 3, "S"))
sprite("shadow_l", { w: 52, h: 18 }, ellipse(26, 9, 25, 8, "S"))
// a light pool for the ground under a glowing ruin (glow key "1")
sprite("glow_pool_gold", { w: 34, h: 14 }, (c) => {
  for (let y = 0; y < 14; y++) for (let x = 0; x < 34; x++) {
    const d = Math.hypot((x - 16.5) / 17, (y - 6.5) / 7)
    if (d < 1 && (1 - d) * 0.5 > bay(x, y)) c.px(x, y, "1")
  }
})
// a trail of footprints crossing the sand, bottom-left to top-right
sprite("footprints", { w: 44, h: 16 }, (c) => {
  for (let i = 0; i < 7; i++) {
    const x = 2 + i * 6, y = 12 - i * 1.6 + (i % 2 ? -2 : 1), Y = Math.round(y)
    c.rect(x, Y, 3, 2, "A"); c.px(x + 1, Y - 1, "A"); c.hline(x, Y + 2, 3, "b"); c.px(x + 3, Y + 1, "b"); c.px(x, Y - 1, "B")
  }
})
// wind ripples, for breaking up the tiled ground
function ripples(name, w, h, rows, seed) {
  sprite(name, { w, h }, (c) => {
    for (const [ry, x0, x1, ph] of rows) for (let x = x0; x < x1; x++) {
      const y = ry + Math.round(1.4 * Math.sin((x + ph) * Math.PI * 2 / 18))
      c.px(x, y, "A"); c.px(x, y - 1, "b")
      if ((x + seed) % 7 === 0) c.px(x, y + 1, "B")
    }
  })
}
ripples("ripples_a", 40, 14, [[3, 4, 30, 0], [7, 0, 40, 3], [11, 8, 36, 6]], 1)
ripples("ripples_b", 26, 10, [[3, 2, 22, 2], [7, 0, 26, 5]], 4)

// a strip of packed-sand path that tiles left-right
sprite("path", { w: 64, h: 26 }, (c) => {
  const T = Math.PI * 2 / 64
  for (let x = 0; x < 64; x++) {
    const top = 3 + Math.round(1.5 * Math.sin(x * T * 2) + Math.sin(x * T * 5 + 1))
    const bot = 22 + Math.round(1.5 * Math.sin(x * T * 3 + 2) + Math.sin(x * T * 4))
    c.vline(x, top, bot - top + 1, "g")
    c.px(x, top, "E"); c.px(x, bot, "B"); c.px(x, top - 1, "B")
  }
  // two wheel ruts, a few cracks in the crust, pebbles
  for (const y of [9, 17]) for (let x = 0; x < 64; x++) if ((x * 5 + y) % 11 < 8) c.px(x, y + (x % 16 < 8 ? 0 : 1), "E")
  for (const y of [10, 18]) for (let x = 0; x < 64; x++) if ((x * 3 + y) % 13 < 5) c.px(x, y + (x % 16 < 8 ? 0 : 1), "G")
  for (const [x, y] of [[6, 13], [21, 6], [35, 20], [50, 13], [59, 6]]) { c.px(x, y, "E"); c.px(x + 1, y + 1, "E"); c.px(x + 2, y + 1, "E") }
  for (const [x, y] of [[14, 14], [44, 5], [28, 21]]) { c.px(x, y, "L"); c.px(x + 1, y, "I"); c.px(x + 1, y + 1, "E") }
  // sand blowing in over the edges
  for (const x of [4, 5, 6, 18, 19, 37, 38, 52, 53, 54]) if (c.is(x, 5, "gE")) c.px(x, 5, "B")
  for (const x of [9, 10, 25, 26, 42, 43, 60]) c.px(x, 20, "B")
})

// ---------------------------------------------------------------------------------------------
// repeating textures
// ---------------------------------------------------------------------------------------------
// 64x64 warm sand: wind ripples in broken rows, soft patches, a few pebbles and their shadows; wraps
sprite("ground", { w: 64, h: 64 }, (c) => {
  const N = 64, T = Math.PI * 2 / N, rnd = c.rng(41)
  const P = (x, y, k) => c.px(((x % N) + N) % N, ((y % N) + N) % N, k)
  c.rect(0, 0, N, N, "a")
  // soft patches of deeper sand
  for (const [bx, by, rx, ry] of [[14, 20, 10, 4], [46, 6, 9, 3], [40, 44, 12, 4], [6, 56, 7, 3]]) {
    for (let y = -ry; y <= ry; y++) {
      const half = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry + 0.5))) + ((y & 1) ? 1 : 0)
      for (let x = -half; x <= half; x++) P(bx + x, by + y, "B")
    }
  }
  // ripples: a crest (light) over its lee (shade), in broken rows that follow the wind
  for (let r = 0; r < 5; r++) {
    const ry = Math.round(r * 12.8) + 4, ph = r * 2.3
    for (let x = 0; x < N; x++) {
      const gate = Math.sin(x * T * 2 + ph) + 0.6 * Math.sin(x * T * 5 + ph * 2)
      if (gate < 0.3) continue
      const y = ry + Math.round(1.5 * Math.sin(x * T * 2 + ph) + 0.6 * Math.sin(x * T * 5 + r))
      P(x, y, "A"); P(x, y - 1, "b")
    }
  }
  // pebbles
  let n = 0, tries = 0
  const used = []
  while (n < 6 && tries++ < 400) {
    const x = Math.floor(rnd() * N), y = Math.floor(rnd() * N)
    if (used.some(([ux, uy]) => Math.min(Math.abs(ux - x), N - Math.abs(ux - x)) < 12 && Math.min(Math.abs(uy - y), N - Math.abs(uy - y)) < 10)) continue
    used.push([x, y]); n++
    if (n % 2) { P(x, y, "L"); P(x + 1, y, "I"); P(x + 1, y + 1, "S"); P(x, y + 1, "i") }
    else { P(x, y, "I"); P(x + 1, y + 1, "S") }
  }
})

// 64x64 packed sand, for the path or a trodden clearing: dried crust cracks, wind streaks, pebbles; wraps
sprite("path_tile", { w: 64, h: 64 }, (c) => {
  const N = 64, rnd = c.rng(19)
  const P = (x, y, k) => c.px(((x % N) + N) % N, ((y % N) + N) % N, k)
  c.rect(0, 0, N, N, "g")
  const used = []
  let tries = 0, n = 0
  while (n < 26 && tries++ < 600) {
    const x = Math.floor(rnd() * N), y = Math.floor(rnd() * N)
    if (used.some(([ux, uy]) => Math.min(Math.abs(ux - x), N - Math.abs(ux - x)) < 8 && Math.min(Math.abs(uy - y), N - Math.abs(uy - y)) < 6)) continue
    used.push([x, y]); n++
    const kind = n % 5
    if (kind < 2) for (let i = 0; i < 4 + kind; i++) P(x + i, y, "G")                                   // wind streaks
    else if (kind === 2) { P(x, y, "E"); P(x + 1, y + 1, "E"); P(x + 2, y + 1, "E"); P(x + 3, y + 2, "E"); P(x + 1, y + 2, "E") } // crust crack
    else if (kind === 3) { P(x, y, "L"); P(x + 1, y, "I"); P(x + 1, y + 1, "E") }                      // pebble
    else { P(x, y, "E"); P(x + 1, y, "E") }                                                            // dents
  }
})

// the dunes band: a far rank with a pyramid and ruined columns, then two nearer ranks of dunes, each with a
// lit windward face and a shaded slip face; tiles left-right. The lowest rows fade into the ground sand.
sprite("dunes", { w: 128, h: 72 }, (c) => {
  const W = 128, H = 72, T = Math.PI * 2 / W
  const wrap = (x) => ((x % W) + W) % W
  const rank = (base, amps, lit, shade, slip, crest) => {
    const f = (x) => base - amps.reduce((s, [a, fr, ph]) => s + a * Math.sin(x * T * fr + ph), 0)
    const df = (x) => -amps.reduce((s, [a, fr, ph]) => s + a * fr * T * Math.cos(x * T * fr + ph), 0) // dy/dx of the top
    for (let x = 0; x < W; x++) {
      const y0 = Math.round(f(x)), s = df(x)
      c.vline(x, y0, H - y0, lit)
      // the slip face (the top falls away to the right): shade, deeper where it is steeper
      if (s > 0.04) c.vline(x, y0, Math.max(1, Math.min(slip, Math.round(slip * s * 2.2))), shade)
      c.px(x, y0, s <= 0.04 ? crest : shade)
    }
  }
  // far rank
  rank(30, [[3, 1, 0.4], [2, 3, 2.1], [1, 7, 1]], "P", "V", 4, "Y")
  // the pyramid on the far rank: lit face left, shaded right, step lines
  const px0 = 34, pt = 6, pb = 30
  for (let y = pt; y < pb; y++) {
    const half = Math.round((y - pt) * 0.95)
    for (let dx = -half; dx <= half; dx++) c.px(wrap(px0 + dx), y, dx < 1 ? "Y" : "z")
    if ((y - pt) % 3 === 2) for (let dx = -half; dx <= half; dx++) c.px(wrap(px0 + dx), y, dx < 1 ? "P" : "V")
  }
  c.px(px0, pt, "Y")
  // a smaller, farther pyramid
  for (let y = 18; y < 31; y++) { const half = Math.round((y - 18) * 0.95); for (let dx = -half; dx <= half; dx++) c.px(wrap(px0 + 17 + dx), y, dx < 1 ? "P" : "V") }
  // ruined columns on the horizon, some broken
  for (const [x, top, w] of [[78, 18, 2], [84, 21, 2], [89, 16, 2], [95, 23, 2], [110, 20, 2], [5, 22, 2]]) {
    c.rect(x, top, w, 32 - top, "V"); c.vline(x, top, 32 - top, "P"); c.hline(x - 1, top, w + 2, "V")
  }
  c.hline(88, 15, 6, "V"); c.hline(88, 14, 5, "P")  // a lintel still resting on two columns
  c.rect(92, 15, 2, 17, "V")
  // middle rank
  rank(42, [[3, 2, 1.2], [2, 3, 0.2], [1, 5, 2.5]], "w", "M", 6, "Y")
  // near rank
  rank(54, [[3, 1, 2.6], [2, 4, 1.1], [1.5, 6, 0.5]], "a", "C", 7, "b")
  // fade into the ground sand
  for (let y = 64; y < H; y++) for (let x = 0; x < W; x++) if (c.is(x, y, "C") && (y - 63) / 9 > bay(x, y)) c.px(x, y, "a")
})

// ---------------------------------------------------------------------------------------------
// the walking land (src/zones/desert.js): near dunes (billboards that sink into the ground sand), dune
// ridges and the dry riverbed (decals), red-rock mesas, plaza flagstones and an obelisk for the Sphinx
// ---------------------------------------------------------------------------------------------
// a dune: windward face lit (left), slip face shaded (right), the crest a light line; the lowest rows are
// the ground's own sand "a" so it sinks into the tiled ground. No ink: it is sand on sand.
function dune(name, w, h, peak, seed) {
  sprite(name, { w, h }, (c) => {
    const rnd = c.rng(seed)
    const cx = Math.round(peak * (w - 1))
    const top = (x) => {
      const u = x / (w - 1)
      // a long gentle windward rise to the crest, then a short steep slip face
      const t = u < peak ? Math.pow(u / peak, 1.35) : Math.pow(1 - (u - peak) / (1 - peak), 0.75)
      return Math.round(h - 1 - (h - 3) * Math.sin(t * Math.PI / 2))
    }
    for (let x = 0; x < w; x++) {
      const y0 = top(x)
      c.vline(x, y0, h - y0, "a")
      if (x > cx) {
        // slip face: deep shade near the crest, thinning out down the slope and towards the toe
        const k = (x - cx) / (w - 1 - cx)
        for (let y = y0; y < h; y++) {
          const depth = (y - y0) / Math.max(1, h - y0)
          const v = (1 - k) * 0.9 + 0.5 - depth * 0.95
          if (v > bay(x, y)) c.px(x, y, v > 0.8 ? "C" : "A")
        }
        c.px(x, y0, "C")
      } else {
        // windward face: lit sand that fades into the ground's sand towards the foot (ordered dither)
        for (let y = y0; y < h; y++) {
          const v = 1.25 - ((y - y0) / Math.max(1, h - 1 - y0)) * 0.6 - (y / h) * 0.55
          if (v > bay(x, y)) c.px(x, y, "b")
        }
        if (x > cx * 0.3) c.px(x, y0 + 1, "Y")
        c.px(x, y0, "Y")
      }
      if (x === cx || x === cx - 1) c.px(x, y0, "Y")
    }
    // wind ripples across the windward face
    for (let r = 0; r < 3; r++) {
      const ry = Math.round(h * (0.5 + r * 0.15)), x0 = Math.floor(rnd() * cx * 0.3) + 2, x1 = Math.min(cx - 2, x0 + Math.floor(cx * (0.4 + rnd() * 0.3)))
      for (let x = x0; x < x1; x++) {
        const y = ry + Math.round(Math.sin((x + r * 5) * 0.35))
        if (c.is(x, y, "ab") && c.is(x, y - 3, "abY")) { c.px(x, y, "A"); c.px(x, y - 1, "Y") }
      }
    }
  })
}
dune("dune_a", 112, 30, 0.66, 3)
dune("dune_b", 72, 20, 0.6, 7)
dune("dune_c", 160, 40, 0.7, 11)

// a dune ridge seen from above: a curving crest, the shaded slip face falling away below it
sprite("dune_ridge", { w: 96, h: 28 }, (c) => {
  for (let x = 0; x < 96; x++) {
    const u = x / 95, env = Math.sin(u * Math.PI)
    const y0 = Math.round(8 + 5 * Math.sin(u * Math.PI * 1.3 + 0.4))
    const len = Math.round(2 + 14 * env)
    for (let j = 0; j < len; j++) {
      const v = (1 - j / len) * (0.35 + 0.75 * env)
      if (v > bay(x, y0 + j)) c.px(x, y0 + j, v > 0.7 ? "C" : "A")
    }
    if (env > 0.12) { c.px(x, y0, "b"); if (env > 0.35) c.px(x, y0 - 1, "b") }
  }
})

// a red-rock mesa: flat cap rock, cliff faces in strata (lit left, shaded right), a talus skirt, sand at its feet
function mesa(name, w, h, topW, seed) {
  sprite(name, { w, h, outline: "k" }, (c) => {
    const rnd = c.rng(seed)
    const cx = w / 2, capY = 1, skirt = h - Math.round(h * 0.28)
    const half = (y) => topW / 2 + (y - capY) * 0.1 + (y > skirt ? (y - skirt) * 1.25 : 0)
    const jag = []
    for (let y = 0; y < h; y++) jag.push(Math.round((rnd() - 0.5) * 1.6))
    for (let y = capY; y < h; y++) {
      const hw = Math.min(w / 2 - 1, half(y)), x0 = Math.round(cx - hw + jag[y]), x1 = Math.round(cx + hw + jag[(y + 7) % h]) - 1
      for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) {
        const rel = (x - x0) / Math.max(1, x1 - x0)
        let k = rel < 0.16 ? "L" : rel < 0.58 ? "I" : rel < 0.86 ? "i" : "O"
        if (y > skirt) k = rel < 0.3 ? "I" : rel < 0.75 ? "i" : "O" // talus: rubble, mostly in shade
        c.px(x, y, k)
      }
    }
    // the cap rock: a harder, paler layer
    for (let y = capY; y < capY + 4; y++) {
      const hw = half(capY)
      for (let x = Math.round(cx - hw); x < Math.round(cx + hw); x++) c.px(x, y, y === capY ? "U" : y === capY + 3 ? "t" : x < cx + hw * 0.4 ? "u" : "t")
    }
    // strata: bands that follow the cliff, darker on the shaded side
    for (let y = capY + 8; y < skirt - 2; y += 5 + Math.floor(rnd() * 3)) {
      const ph = rnd() * 6
      for (let x = 0; x < w; x++) {
        const yy = y + Math.round(Math.sin(x * 0.11 + ph) * 1.2)
        if ((x * 7 + y) % 23 < 2) continue // the band breaks here and there
        if (c.is(x, yy, "LIi")) c.px(x, yy, c.is(x, yy, "L") ? "I" : c.is(x, yy, "I") ? "i" : "O")
      }
    }
    // erosion gullies down the faces
    for (let i = 0; i < 3; i++) {
      const gx = Math.round(cx - topW / 2 + 3 + rnd() * (topW - 6)), gy = capY + 4, gl = 3 + Math.floor(rnd() * 5)
      for (let y = gy; y < gy + gl; y++) if (c.is(gx, y, "LIi")) c.px(gx, y, gx > cx ? "O" : "i")
    }
    // fallen blocks on the talus
    for (let i = 0; i < 5; i++) {
      const bx = Math.round(cx + (rnd() - 0.5) * (w - 16)), by = skirt + 2 + Math.floor(rnd() * Math.max(1, h - skirt - 6))
      if (!c.is(bx, by, "*") || !c.is(bx + 2, by, "*")) continue
      c.rect(bx, by, 3, 2, "I"); c.px(bx, by, "L"); c.hline(bx, by + 2, 3, "O")
    }
    mound(c, Math.round(cx - w * 0.26), h, Math.round(w * 0.2), 4); mound(c, Math.round(cx + w * 0.24), h, Math.round(w * 0.2), 3)
  })
}
mesa("mesa_a", 92, 58, 54, 5)
mesa("mesa_b", 60, 40, 30, 9)

// mud cracks: nearest-two-cells net (the cracks are where two plates meet)
function crackAt(cells, x, y, wrap = 0) {
  let d1 = 1e9, d2 = 1e9
  for (const [px, py] of cells) for (const ox of wrap ? [-wrap, 0, wrap] : [0]) {
    const d = Math.hypot(x - px - ox, (y - py) * 1.3)
    if (d < d1) { d2 = d1; d1 = d } else if (d < d2) d2 = d
  }
  return d2 - d1
}
// the dry riverbed: a strip of cracked clay that tiles left-right (like the path), sandy banks on both edges
sprite("riverbed", { w: 64, h: 34 }, (c) => {
  const T = Math.PI * 2 / 64
  const tops = [], bots = []
  for (let x = 0; x < 64; x++) {
    const top = 4 + Math.round(1.6 * Math.sin(x * T * 2) + Math.sin(x * T * 5 + 1))
    const bot = 29 + Math.round(1.6 * Math.sin(x * T * 3 + 2) + Math.sin(x * T * 4))
    tops.push(top); bots.push(bot)
    c.vline(x, top, bot - top + 1, "l")
    c.px(x, top, "K"); c.px(x, top + 1, "K"); c.px(x, bot, "A"); c.px(x, top - 1, "A"); c.px(x, bot + 1, "b")
  }
  const cells = [[4, 12], [13, 9], [22, 14], [31, 10], [41, 13], [50, 9], [58, 14], [8, 22], [18, 24], [27, 21], [37, 24], [46, 21], [55, 24]]
  for (let x = 0; x < 64; x++) for (let y = tops[x] + 2; y < bots[x]; y++) {
    const d = crackAt(cells, x, y, 64)
    if (d < 1.1) c.px(x, y, d < 0.5 ? "3" : "K")
  }
  // the plates curl up: a lit lip just under each crack
  for (let x = 0; x < 64; x++) for (let y = tops[x] + 3; y < bots[x]; y++) if (c.is(x, y, "l") && c.is(x, y - 1, "3K")) c.px(x, y, "U")
  for (const [x, y] of [[10, 17], [35, 7], [47, 26], [59, 18], [24, 27]]) { c.px(x, y, "L"); c.px(x + 1, y, "I"); c.px(x + 1, y + 1, "3") }
})
// a patch of cracked hardpan (no tiling)
sprite("cracks", { w: 44, h: 22 }, (c) => {
  const cells = [[6, 6], [16, 4], [27, 7], [37, 5], [10, 14], [21, 15], [32, 13], [41, 15], [15, 20], [28, 20]]
  for (let y = 0; y < 22; y++) for (let x = 0; x < 44; x++) {
    const e = Math.hypot((x - 21.5) / 22, (y - 10.5) / 11)
    if (e > 1 || (e > 0.72 && (e - 0.72) * 3.6 > bay(x, y))) continue
    c.px(x, y, crackAt(cells, x, y) < 0.6 ? "K" : "l")
  }
  for (let y = 1; y < 22; y++) for (let x = 0; x < 44; x++) if (c.is(x, y, "l") && c.is(x, y - 1, "K")) c.px(x, y, "U")
})

// sandstone flagstones of a buried plaza: slabs in rows with offset joints, a few cracks, sand drifting in
sprite("flagstones", { w: 64, h: 32 }, (c) => {
  for (const [y0, hh, off] of [[0, 10, 0], [10, 11, 7], [21, 11, 3]]) {
    for (let x0 = -off, n = 0; x0 < 64; n++) {
      const sw = 12 + ((n * 7 + y0) % 3) * 3
      for (let y = y0; y < y0 + hh; y++) for (let x = Math.max(0, x0); x < Math.min(64, x0 + sw); x++) {
        const right = x === x0 + sw - 1, bottom = y === y0 + hh - 1
        c.px(x, y, right || bottom ? "t" : y === y0 || x === x0 ? "U" : "u")
      }
      x0 += sw
    }
  }
  c.line(8, 2, 13, 8, "t"); c.line(40, 13, 44, 19, "t"); c.line(44, 19, 48, 20, "t"); c.line(22, 24, 26, 30, "t")
  for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) {
    const d = Math.min(Math.hypot(x - 2, y - 30) / 11, Math.hypot(x - 61, y - 1) / 10, Math.hypot(x - 33, y - 17) / 5)
    if (d < 1 && (1 - d) * 1.4 > bay(x, y)) c.px(x, y, d < 0.5 ? "a" : "b")
  }
})

// an obelisk with a snapped tip, gold runes down its face
sprite("obelisk", { w: 16, h: 78, outline: "k" }, (c) => {
  for (let y = 8; y < 70; y++) {
    const half = 3.5 + (y - 8) / 62 * 1.5, x0 = Math.round(8 - half), x1 = Math.round(8 + half) - 1
    for (let x = x0; x <= x1; x++) c.px(x, y, toneAt((x - x0) / Math.max(1, x1 - x0)))
  }
  c.poly([4, 8, 12, 8, 9, 3, 7, 3], "u"); c.poly([8, 3, 9, 3, 12, 8, 9, 8], "t"); c.hline(7, 3, 2, "Z")
  c.px(8, 3, "_"); c.px(8, 4, "U")
  rune(c, 6, 14, "ankh"); rune(c, 5, 22, "eye"); rune(c, 6, 28, "bird"); rune(c, 6, 35, "sun"); rune(c, 6, 41, "reed"); rune(c, 5, 47, "wave"); rune(c, 6, 52, "sq")
  c.line(10, 56, 9, 62, "T")
  block(c, 1, 70, 14, 4)
  mound(c, 5, 78, 6, 4); mound(c, 12, 78, 4, 2)
})
glowMask("obelisk", "1", 18, 80)

sheet("desert", [
  "pillar_a", "pillar_b", "pillar_c", "statue_head", "arch", "*_glow", "glow_pool_gold",
  "saguaro_*", "barrel_*", "bush_dry_*", "tumbleweed", "ribcage", "skull", "bones_s", "rock_*", "boulder",
  "pond", "palm_*", "reeds_*", "shimmer_*", "shadow", "shadow_s", "shadow_l", "footprints", "ripples_*", "path",
  "dune_*", "mesa_*", "riverbed", "cracks", "flagstones", "obelisk",
], { pad: 2 })

// ---------------------------------------------------------------------------------------------
// contact sheets (not shipped); the day/night diorama mock-up is composed by art/build-desert.mjs
// ---------------------------------------------------------------------------------------------
scene("desert_contact", { w: 420, h: 250, bg: "a" },
  pattern("ground", 0, 0, 420, 250),
  stamp("pillar_a", 4, 4), stamp("pillar_b", 34, 30), stamp("pillar_c", 66, 50), stamp("statue_head", 112, 40), stamp("arch", 160, 28),
  stamp("saguaro_a", 220, 22), stamp("saguaro_b", 254, 36), stamp("saguaro_c", 280, 58), stamp("barrel_a", 296, 66), stamp("barrel_b", 316, 70),
  stamp("palm_a", 330, 0), stamp("palm_b", 360, 86),
  stamp("bush_dry_a", 4, 92), stamp("bush_dry_b", 38, 96), stamp("tumbleweed", 62, 88), stamp("ribcage", 110, 90), stamp("skull", 148, 92), stamp("bones_s", 172, 100),
  stamp("rock_a", 200, 96), stamp("rock_b", 224, 102), stamp("boulder", 240, 84), stamp("palm_c", 284, 70), stamp("reeds_a", 284, 116), stamp("reeds_b", 306, 122),
  stamp("pond", 0, 130), stamp("pond_glow", 264, 136), stamp("shimmer_a", 0, 166), stamp("shimmer_b", 0, 182),
  stamp("footprints", 260, 182), stamp("ripples_a", 310, 182), stamp("ripples_b", 356, 184),
  stamp("shadow", 260, 202), stamp("shadow_s", 296, 206), stamp("shadow_l", 316, 200), stamp("glow_pool_gold", 372, 202),
  stamp("path", 0, 220), stamp("path", 64, 220), stamp("path", 128, 220), pattern("path_tile", 200, 222, 56, 28))

scene("glow_contact", { w: 300, h: 80, bg: "#2e3580" },
  ...["pillar_a", "pillar_b", "pillar_c", "statue_head", "arch"].flatMap((n, j) => {
    const x = [4, 40, 80, 130, 184][j]
    return [stamp(n, x + 6, 6), stamp(n + "_glow", x, 0)]
  }),
  stamp("glow_pool_gold", 250, 60))

scene("dunes_contact", { w: 256, h: 96, bg: "#b3defa" },
  pattern("dunes", 0, 4, 256, 72), pattern("ground", 0, 76, 256, 20))
