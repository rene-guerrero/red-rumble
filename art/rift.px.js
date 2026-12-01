// Red Rumble – The Red Rift environment (the last zone): black basalt columns (3 clusters) and basalt walls for the
// far sides, half-sunk ancient ruins (an arch, a wall, a colossal head, a fallen column), scorched dead trees and a
// charred stump, red rocks and a boulder, obsidian shards, steam vents with a rising puff (4 frames), lava pools
// (4 frames), glowing cracks and an open fissure (3-frame glow pulse), a slow lava stream (4 frames) and its
// crossings, ash heaps, ground decals, ember / ash particles, the far MOUNTAIN (the sleeping boss), the red
// silhouettes for the other zones' horizons, and the repeating textures (red rock ground, basalt path, the ridges
// band, the far magma rivers, the ash clouds, the two skies).
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline.
// Build with  node art/build-rift.mjs  (npm run rift)
//   -> public/sprites/rift.png + rift.json, rift-ground.png, rift-path.png, rift-ridges.png, rift-magma.png,
//      rift-magma2.png, rift-ash.png, rift-mountain.png, rift-sky-day.png, rift-sky-night.png, rift-silhouette-{s,m,l}.png
//
// Night glow (src/zones/scenery.js, SpriteBatch `glow: { key, color }`): the pass draws only texels of one exact
// colour. Two colours are reserved for it and used nowhere else:
//   key "1"  #fff0b0  white-hot lava: crack cores, pools, the stream, vent throats, seams   (glow suggestion 0xff8a2a, orange)
//   key "2"  #ff9c8a  the runes on the ruins and the mountain's eyes                        (glow suggestion 0xff3a2a, red)
// Add a prop to its glow batch to light just its key pixels, or its "<name>_glow" mask (key pixels + a dithered
// halo, same bottom-centre anchor, a frame m px bigger on the sides and top) for a real glow. "glow_pool_lava" and
// "glow_pool_red" are flat light pools for the ground under a glowing prop.
// Lava decals (lava_pool_*, lava_stream, crack_*, fissure) are meant for a batch that the time of day does NOT tint
// (SpriteBatch tint: a white THREE.Color), so they stay bright at night while the rock around them goes dark.
// Animated strips (use { frames: n, fps }): steam 4, lava_pool_a 4, lava_pool_b 4, lava_stream 4, crack_a 3,
// crack_b 3, crack_c 3, fissure 3.

pal({
  k: "#30160d", // outline (the hero's)
  // red rock ground: base, shade, light, pale, deep fissure
  a: "#8a4438", A: "#733630", b: "#a35846", B: "#bd6f52", d: "#552628",
  S: "#5a2a2e", // ground shadow under props
  p: "#4a3f48", P: "#3a3038", q: "#5e525a", E: "#2c242c", // basalt path: base, joint, light, rim
  // black basalt: deepest, dark, base, lit, glint
  T: "#17141f", t: "#262231", u: "#3a3548", U: "#56506a", Z: "#7a7490",
  // red rock props: deep, shade, base, light
  O: "#4a2024", i: "#7a3430", I: "#a8503c", L: "#cc7850",
  // ruin stone (pale, ash-stained): deep, shade, mid, base, light
  W: "#3e3438", w: "#6a5a58", v: "#94807a", V: "#bca89c", Y: "#dccdbc",
  // lava: crust red, red, orange, yellow, pale
  R: "#8e1f1c", r: "#d23a1e", o: "#f2701e", y: "#ffa82a", l: "#ffd95a",
  // charred wood: dark, base, lit
  h: "#1e1618", g: "#3a2a2a", G: "#5a4644",
  // ash: dark, base, light
  n: "#6e5c5c", e: "#8a7672", f: "#a8948c",
  // steam: light, mid, dark
  5: "#f0e6e0", 6: "#cdbfbe", 7: "#a8989c",
  // the mountain (hazy): lit, base, shade, deep, haze
  3: "#b25c4c", 4: "#944640", 8: "#783638", 9: "#5a2834", 0: "#c8805e",
  // ridges band: far lit, far shade, mid lit, mid shade
  H: "#c07a5e", J: "#a2604e", M: "#8e4640", N: "#6c3238",
  // ash clouds: dark, light
  c: "#5a4248", C: "#7a5a5a",
  // the red silhouette for the other zones: lit, shade, eye
  x: "#c4665c", X: "#a8504e", z: "#ffc8a0",
  1: "#fff0b0", 2: "#ff9c8a", // GLOW KEYS: white-hot lava, runes / the mountain's eyes
})

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const bay = (x, y) => (BAY[(y & 3) * 4 + (x & 3)] + 0.5) / 16
const TAU = Math.PI * 2
const tri = (u) => 1 - 2 * Math.abs((((u % 1) + 1) % 1) - 0.5)
const gauss = (u) => Math.exp(-u * u)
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
// an outline drawn by hand around the opaque pixels, keeping the canvas; fw = frame width of a strip (the outline
// never bleeds from one frame into the next); `bottom: false` leaves the base open
function ink(c, k = "k", bottom = true, fw = 0) {
  const add = [], F = fw || c.w
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (c.is(x, y, "*")) continue
    const fx = Math.floor(x / F)
    if (![[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].some(([p, q]) => Math.floor(p / F) === fx && c.is(p, q, "*"))) continue
    if (!bottom && y >= c.h - 1) continue
    add.push([x, y])
  }
  for (const [x, y] of add) c.px(x, y, k)
}
// a heap of rubble or ash at a prop's foot (what "half-sunk" is made of); by = the row below the heap
function heap(c, cx, by, hw, hh, K = "baA") {
  for (let x = -hw; x <= hw; x++) {
    const u = x / (hw + 0.5)
    const top = by - Math.max(1, Math.round(hh * Math.pow(1 - u * u, 0.7)))
    c.vline(cx + x, top, by - top, u > 0.4 ? K[2] : K[1])
    c.px(cx + x, top, u < 0.35 ? K[0] : K[1])
  }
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
      let dd = 99
      for (const [kx, ky] of keys) dd = Math.min(dd, Math.hypot(kx - x, ky - y))
      if (dd <= r && (1 - dd / r) * (onSolid ? 0.45 : dens) > bay(x, y)) c.px(x, y, key)
    }
  })
}
// a flat dithered light pool
function pool(name, key, w, h) {
  sprite(name, { w, h }, (c) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dd = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2))
      if (dd < 1 && (1 - dd) * 0.55 > bay(x, y)) c.px(x, y, key)
    }
  })
}

// ---------------------------------------------------------------------------------------------
// black basalt: six-sided columns, lit on the left face, a pale cap on top, cross joints
// ---------------------------------------------------------------------------------------------
// one column: x, width, top row, base row; `lava` = a glowing seam up from its foot
function column(c, x, w, top, base, seed, lava = 0) {
  const r = rng(seed * 97 + x * 13 + top)
  const a = Math.max(1, Math.round(w * 0.3)), b2 = Math.round(w * 0.72)
  for (let i = 0; i < w; i++) c.vline(x + i, top + 1, base - top - 1, i < a ? "u" : i < b2 ? "t" : "T")
  c.vline(x + a, top + 3, base - top - 3, "T") // the edge between the lit face and the front one
  // cross joints: where the column snapped as it cooled
  for (let y = top + 5 + Math.floor(r() * 6); y < base - 3; y += 6 + Math.floor(r() * 9)) {
    c.hline(x, y, w, "T"); c.hline(x, y + 1, a, "U")
    if (r() < 0.4) c.px(x + a + 1 + Math.floor(r() * Math.max(1, b2 - a - 1)), y + 1, "u")
  }
  // the cap: a squashed hexagon seen from a little above
  c.hline(x + 1, top, w - 2, "U"); c.hline(x, top + 1, w, "U"); c.hline(x + 1, top + 2, w - 2, "u")
  c.hline(x + 1, top, Math.max(1, a), "Z"); c.px(x, top + 1, "Z")
  if (lava) {
    let lx = x + a + 1
    for (let y = base - 1, j = 0; j < lava; j++, y--) {
      c.px(lx, y, j < 2 ? "1" : j < lava - 2 ? "y" : "o"); c.px(lx + 1, y, "R")
      if (r() < 0.4 && lx < x + w - 2) lx++
    }
  }
}
// a row of columns as [x, w, top, lava?], drawn back to front
function columns(c, base, seed, list) { for (const [x, w, top, lava] of list) column(c, x, w, top, base, seed, lava || 0) }

sprite("pillar_a", { w: 32, h: 82, outline: "k" }, (c) => {
  columns(c, 82, 1, [[2, 7, 34], [9, 8, 6], [17, 8, 16], [24, 7, 42], [5, 8, 52, 9], [13, 8, 30], [20, 7, 58]])
  heap(c, 5, 82, 5, 4); heap(c, 26, 82, 6, 3); heap(c, 16, 82, 4, 2)
})
sprite("pillar_b", { w: 28, h: 54, outline: "k" }, (c) => {
  columns(c, 54, 2, [[2, 7, 18], [9, 8, 4], [17, 8, 14], [5, 7, 30], [13, 8, 24, 7], [20, 6, 36]])
  heap(c, 4, 54, 4, 3); heap(c, 23, 54, 5, 3)
})
// broken stumps, one drum fallen beside them
sprite("pillar_c", { w: 40, h: 24, outline: "k" }, (c) => {
  columns(c, 24, 3, [[4, 8, 6], [12, 8, 2], [20, 7, 10], [8, 8, 13, 6], [16, 7, 15]])
  // the fallen drum, lying on its side: the round end faces us
  c.rect(27, 15, 9, 8, "t"); c.hline(27, 15, 9, "U"); c.hline(27, 16, 9, "u"); c.hline(27, 22, 9, "T")
  c.rect(34, 15, 4, 8, "u"); c.px(34, 15, "U"); c.px(37, 15, "t"); c.px(37, 22, "T"); c.px(34, 22, "t"); c.px(35, 18, "T"); c.px(36, 19, "T")
  heap(c, 5, 24, 5, 3); heap(c, 31, 24, 7, 2); heap(c, 20, 24, 4, 2)
})
glowMask("pillar_a", "1", 34, 84)
glowMask("pillar_b", "1", 30, 56)
glowMask("pillar_c", "1", 42, 26, 5, 5)

// basalt walls for the far sides of the land: ranks of columns, the back rank tall, molten seams between them
function basaltWall(c, w, h, seed) {
  const r = rng(seed)
  for (const [k0, k1, wmin] of [[0.04, 0.3, 7], [0.38, 0.62, 6], [0.66, 0.84, 6]]) {
    let x = Math.floor(r() * 3)
    while (x < w - 4) {
      const cw = Math.min(w - x, wmin + Math.floor(r() * 5))
      const end = Math.pow(Math.abs((x + cw / 2) / w - 0.5) * 2, 3)
      const top = Math.round(h * (k0 + (k1 - k0) * r() + end * (1 - k1) * 0.8))
      if (top < h - 4) column(c, x, cw, top, h, seed + x, k0 > 0.3 && r() < 0.22 ? 5 + Math.floor(r() * 8) : 0)
      x += cw + (k0 > 0.3 && r() < 0.3 ? 2 + Math.floor(r() * 6) : 0)
    }
  }
  heap(c, Math.floor(w * 0.2), h, Math.floor(w * 0.18), 5); heap(c, Math.floor(w * 0.7), h, Math.floor(w * 0.24), 6); heap(c, Math.floor(w * 0.45), h, Math.floor(w * 0.1), 3)
}
sprite("cliff_a", { w: 110, h: 84, outline: "k" }, (c) => basaltWall(c, 110, 84, 3))
sprite("cliff_b", { w: 80, h: 64, outline: "k" }, (c) => basaltWall(c, 80, 64, 8))

// ---------------------------------------------------------------------------------------------
// ancient ruins, half sunk and leaning; the runes are glow key "2"
// ---------------------------------------------------------------------------------------------
const GLYPHS = [["2.2", ".2.", "2.2", ".2."], ["222", "2..", "222", "..2"], [".2.", "222", ".2.", "2.2"], ["2.2", "222", "..2", "222"]]
function rune(c, x, y, g, shadow = "w") {
  GLYPHS[g % GLYPHS.length].forEach((row, j) => [...row].forEach((ch, i2) => { if (ch === "2") { c.px(x + i2 + 1, y + j + 1, shadow); c.px(x + i2, y + j, "2") } }))
}
// soot and ash settled on every upward-facing ruin surface
function soot(c, on = "YVv") {
  const hits = []
  for (let x = 0; x < c.w; x++) for (let y = 0; y < c.h; y++) {
    if (!c.is(x, y, on) || c.is(x, y - 1, "*")) continue
    if ((x * 5 + y * 3) % 7 < 3) hits.push([x, y, "f"])
    if ((x * 11 + y) % 9 === 0 && c.is(x, y + 1, on)) hits.push([x, y + 1, "v"], [x, y + 2, "v"])
  }
  for (const [x, y, k] of hits) if (c.is(x, y, on)) c.px(x, y, k)
}

// a broken arch leaning a little: the left pier and the ring up past the keystone, a gap where it snapped, the
// right pier's stump with the spring of the ring still on it
sprite("ruin_arch", { w: 62, h: 46, outline: "k" }, (c) => {
  const H = 46, cx = 28, cy = 40, R1 = 25, R0 = 14, SH = 0.06
  for (let y = 0; y < H; y++) for (let x = 0; x < 62; x++) {
    const ux = x + 0.5 - (H - y) * SH, uy = y + 0.5
    const dx = ux - cx, dy = uy - cy, dd = Math.hypot(dx, dy)
    const ang = Math.atan2(dx, -dy) // 0 = up, + to the right
    let inside = false
    if (uy <= cy) inside = dd >= R0 && dd <= R1 && !(ang > 0.42 + 0.1 * Math.sin(dd * 1.3) && ang < 1.12 - 0.08 * Math.sin(dd * 1.7))
    else inside = Math.abs(dx) >= R0 && Math.abs(dx) <= R1
    if (!inside) continue
    const rr = uy <= cy ? (dd - R0) / (R1 - R0) : (Math.abs(dx) - R0) / (R1 - R0)
    let k = dx < 8 ? "V" : "v"
    if (uy <= cy) {
      if (rr > 0.84) k = dx < 6 ? "Y" : "V"
      if (rr < 0.2) k = dx < -6 ? "v" : "w"
      const seg = (((ang + 3) / 0.35) % 1 + 1) % 1
      if (seg < 0.09 && rr > 0.12) k = dx < 8 ? "v" : "w"
    } else {
      if (dx < 0) k = rr > 0.8 ? "Y" : rr < 0.2 ? "v" : "V"
      else k = rr < 0.2 ? "w" : rr > 0.85 ? "w" : "v"
      if (Math.round(uy) % 5 === 0) k = "w"
    }
    c.px(x, y, k)
  }
  // runes round the ring
  for (const [ang, g] of [[-1.05, 1], [-0.52, 2], [0.02, 0]]) rune(c, Math.round(cx + Math.sin(ang) * 19.5 + (H - (cy - Math.cos(ang) * 19.5)) * SH - 1), Math.round(cy - Math.cos(ang) * 19.5 - 2), g)
  c.line(38, 19, 41, 24, "W"); c.px(12, 24, "W"); c.px(13, 25, "W")
  // a fallen voussoir, and the heaps that swallowed the rest
  c.poly([49, 39, 57, 37, 60, 44, 51, 46], "V"); c.line(49, 39, 57, 37, "Y"); c.line(58, 39, 60, 44, "w"); c.px(53, 41, "w")
  soot(c)
  heap(c, 8, 46, 9, 6); heap(c, 46, 46, 9, 5); heap(c, 27, 46, 8, 2); heap(c, 58, 46, 4, 2)
})
glowMask("ruin_arch", "2", 64, 48)

// a stretch of wall sliding into the ground: coursed blocks, a stepped broken top, a slit window, a band of runes
sprite("ruin_wall", { w: 52, h: 38, outline: "k" }, (c) => {
  const prof = [20, 20, 14, 14, 8, 8, 8, 4, 4, 4, 10, 10, 16, 16, 16, 24, 24, 30]
  for (let y = 0; y < 38; y++) for (let x = 0; x < 52; x++) {
    const uy = y + (x - 10) * 0.16 // the whole wall tips down to the left... and sinks to the right
    const top = prof[Math.min(prof.length - 1, Math.floor(x / 3))]
    if (uy < top || y >= 38) continue
    const row = Math.floor(uy / 6), jy = ((uy % 6) + 6) % 6 < 1
    const jx = ((x + (row % 2) * 5) % 10) === 0
    let k = x < 4 ? "Y" : x > 46 ? "v" : "V"
    if (jy || jx) k = "v"
    if (uy - top < 1) k = "Y"
    if (((uy % 6) + 6) % 6 >= 5 && !jx) k = x > 40 ? "w" : "v"
    c.px(x, y, k)
  }
  // a slit window, two courses tall
  c.rect(31, 17, 3, 8, "W"); c.vline(34, 17, 8, "Y"); c.hline(31, 16, 4, "w")
  rune(c, 8, 20, 3); rune(c, 14, 21, 0); rune(c, 20, 22, 1)
  c.line(40, 14, 43, 22, "W"); c.line(43, 22, 42, 27, "W")
  soot(c)
  heap(c, 6, 38, 7, 4); heap(c, 44, 38, 9, 9); heap(c, 26, 38, 8, 3); heap(c, 36, 38, 5, 5)
})
glowMask("ruin_wall", "2", 54, 40)

// the head of a colossal statue, buried to the nose and tipped back: a banded helm, a brow, two eye slots (one
// still lit), the bridge of the nose
sprite("ruin_head", { w: 46, h: 34, outline: "k" }, (c) => {
  for (let y = 0; y < 34; y++) for (let x = 0; x < 46; x++) {
    const ux = x + 0.5 + (y - 20) * 0.14 - 23, uy = y + 0.5 - 30
    if ((ux / 19) ** 2 + (uy / 27) ** 2 > 1) continue
    const s = ux / 19
    let k = s < -0.45 ? "Y" : s < 0.3 ? "V" : s < 0.72 ? "v" : "w"
    const hy = y + 0.5
    if (hy > 11 && hy < 15) k = s < 0 ? "Y" : "V"          // the helm's band
    if (Math.floor(hy) === 15) k = "w"
    if (Math.floor(hy) === 21 && Math.abs(ux) < 15) k = "w" // the brow
    c.px(x, y, k)
  }
  // helm: a crest ridge and rivets on the band
  c.line(23, 3, 21, 11, "Y"); c.line(24, 4, 22, 11, "v")
  for (const x of [9, 15, 27, 33]) c.px(x, 13, "w")
  // eyes: deep slots under the brow; the left one still holds a light
  c.rect(10, 23, 8, 3, "W"); c.rect(25, 23, 8, 3, "W"); c.hline(10, 26, 8, "Y"); c.hline(25, 26, 8, "V")
  c.px(13, 24, "2"); c.px(14, 24, "2")
  // nose bridge, a crack down from the helm
  c.rect(19, 23, 4, 11, "V"); c.vline(19, 23, 11, "Y"); c.vline(23, 24, 10, "w")
  c.line(34, 8, 36, 15, "W"); c.line(36, 15, 35, 21, "W"); c.px(6, 18, "w"); c.px(7, 19, "w")
  soot(c)
  heap(c, 6, 34, 8, 5); heap(c, 38, 34, 8, 7); heap(c, 22, 34, 6, 2)
})
glowMask("ruin_head", "2", 48, 36, 6, 6, 0.5)

// a fluted column fallen and half swallowed: its capital in the air, the shaft sinking away to the left
sprite("ruin_column", { w: 50, h: 24, outline: "k" }, (c) => {
  const K = ["Y", "V", "V", "v", "V", "v", "v", "w", "w"]
  for (let x = 2; x < 40; x++) {
    const top = Math.round(15 - (x - 2) * 0.24)
    for (let j = 0; j < 9; j++) c.px(x, top + j, (x - 3) % 10 === 0 && j > 0 ? "w" : K[j])
  }
  // the capital: an echinus ring and a square slab, tipped with the shaft
  c.poly([40, 4, 43, 3, 44, 17, 41, 18], "V"); c.line(40, 4, 43, 3, "Y"); c.vline(43, 5, 12, "v")
  c.poly([44, 1, 49, 0, 49, 20, 45, 21], "V"); c.line(44, 1, 49, 0, "Y"); c.vline(48, 2, 18, "v"); c.vline(49, 1, 19, "w"); c.line(45, 21, 49, 20, "w")
  rune(c, 22, 10, 2)
  c.line(13, 13, 15, 19, "W")
  soot(c)
  heap(c, 6, 24, 8, 8); heap(c, 22, 24, 7, 3); heap(c, 38, 24, 6, 2)
})
glowMask("ruin_column", "2", 52, 26, 5, 5)

// ---------------------------------------------------------------------------------------------
// scorched dead trees: charcoal limbs, embers still alive at a few tips
// ---------------------------------------------------------------------------------------------
function charTree(c, w, h, seed, trunk, limbs, embers) {
  const rnd = rng(seed), tips = []
  const branch = (x, y, ang, len, wd, depth) => {
    const x2 = x + Math.sin(ang) * len, y2 = y - Math.cos(ang) * len
    c.line(Math.round(x), Math.round(y), Math.round(x2), Math.round(y2), "g", wd)
    if (depth > 0) {
      branch(x2, y2, ang - 0.42 - rnd() * 0.3, len * 0.68, Math.max(1, wd - 1), depth - 1)
      branch(x2, y2, ang + 0.38 + rnd() * 0.3, len * 0.6, Math.max(1, wd - 1), depth - 1)
    } else tips.push([Math.round(x2), Math.round(y2)])
  }
  const cx = Math.floor(w / 2)
  c.line(cx, h - 1, cx - 1, h - trunk, "g", w > 30 ? 4 : 3)
  for (const [dy, ang, len, wd, dep] of limbs) branch(cx - 1, h - dy, ang, len, wd, dep)
  // light the left edges, shade the right
  const sh = []
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    if (!c.is(x, y, "g")) continue
    if (!c.is(x - 1, y, "*")) sh.push([x, y, "G"])
    else if (!c.is(x + 1, y, "*")) sh.push([x, y, "h"])
  }
  for (const [x, y, k] of sh) c.px(x, y, k)
  // checked charcoal on the trunk, a hollow
  for (let y = h - trunk + 3; y < h - 4; y += 4) c.px(cx + (y % 3) - 1, y, "h")
  c.px(cx - 1, h - Math.round(trunk * 0.55), "h"); c.px(cx, h - Math.round(trunk * 0.55), "h")
  // embers: a tip still burning
  for (const i of embers) { const t = tips[i % tips.length]; c.px(t[0], t[1], "1"); c.px(t[0], t[1] + 1, "o") }
  c.line(cx - 3, h - 1, cx - 6, h - 1, "h"); c.line(cx + 2, h - 1, cx + 6, h - 1, "h")
  heap(c, cx, h, Math.round(w * 0.3), 3, "fen")
}
sprite("dead_tree_a", { w: 42, h: 60, outline: "k" }, (c) => charTree(c, 42, 60, 5, 30, [[28, -0.12, 13, 3, 3], [20, 0.95, 9, 2, 2], [15, -1.0, 8, 2, 1]], [1, 6]))
sprite("dead_tree_b", { w: 28, h: 40, outline: "k" }, (c) => charTree(c, 28, 40, 11, 20, [[18, 0.1, 9, 2, 2], [12, -0.9, 6, 1, 1], [14, 1.0, 5, 1, 0]], [2]))
// a charred stump, its heart still glowing
sprite("stump", { w: 16, h: 12, outline: "k" }, (c) => {
  c.rect(4, 3, 8, 9, "g"); c.vline(4, 3, 9, "G"); c.vline(11, 3, 9, "h"); c.vline(7, 6, 5, "h")
  c.poly([4, 3, 6, 0, 8, 2, 10, 1, 12, 3], "g"); c.px(6, 0, "G"); c.px(5, 2, "G")
  c.hline(6, 3, 4, "o"); c.hline(7, 3, 2, "1"); c.px(6, 4, "R"); c.px(9, 4, "R")
  c.line(3, 11, 1, 11, "h"); c.line(12, 11, 14, 11, "h")
  heap(c, 8, 12, 7, 2, "fen")
})
glowMask("dead_tree_a", "1", 44, 62, 5, 5)
glowMask("stump", "1", 18, 14, 5, 5)

// ---------------------------------------------------------------------------------------------
// red rocks, a boulder split by a molten seam, obsidian shards
// ---------------------------------------------------------------------------------------------
sprite("rock_a", { w: 22, h: 15, outline: "k" }, (c) => {
  c.poly([2, 15, 0, 9, 4, 3, 11, 1, 17, 4, 21, 10, 20, 15], "I")
  c.poly([13, 5, 17, 4, 21, 10, 20, 15, 11, 15], "i")
  c.poly([4, 3, 11, 1, 13, 5, 6, 7], "L")
  c.line(12, 6, 10, 12, "O"); c.px(7, 10, "i"); c.px(16, 11, "O"); c.hline(3, 13, 5, "i")
})
sprite("rock_b", { w: 12, h: 8, outline: "k" }, (c) => {
  c.poly([1, 8, 0, 4, 3, 1, 8, 0, 12, 4, 11, 8], "I")
  c.poly([7, 2, 9, 2, 12, 4, 11, 8, 6, 8], "i")
  c.hline(3, 1, 4, "L"); c.px(2, 2, "L")
})
sprite("boulder", { w: 40, h: 28, outline: "k" }, (c) => {
  c.poly([2, 28, 0, 18, 3, 9, 11, 3, 22, 1, 31, 5, 38, 13, 40, 28], "I")
  c.poly([24, 6, 31, 5, 38, 13, 40, 28, 22, 28, 27, 16], "i")
  c.poly([3, 9, 11, 3, 22, 1, 24, 6, 12, 10], "L")
  // strata, then the seam: the rock is splitting and the heat shows through
  c.line(2, 16, 12, 14, "i"); c.line(4, 22, 14, 21, "i"); c.line(29, 12, 37, 17, "O"); c.line(27, 21, 38, 23, "O")
  c.line(15, 10, 18, 19, "O"); c.line(18, 19, 17, 27, "O")
  c.line(16, 12, 18, 18, "o"); c.line(18, 19, 18, 25, "y"); c.px(18, 22, "1"); c.px(18, 23, "1"); c.px(17, 15, "1"); c.px(18, 26, "o")
  heap(c, 8, 28, 8, 3); heap(c, 33, 28, 7, 2)
})
glowMask("boulder", "1", 42, 30, 5, 5)

// a shard of volcanic glass: lit left face, middle face, dark right face, a glint down the lit edge
function shard(c, bx, by, ang, L, w) {
  const dx = Math.sin(ang), dy = -Math.cos(ang), qx = Math.cos(ang), qy = Math.sin(ang)
  const hw = w / 2, sh = L - w * 0.9
  const P = (s, t2) => [bx + dx * s + qx * t2, by + dy * s + qy * t2]
  const pts = [...P(-2, -hw), ...P(sh, -hw), ...P(L, 0), ...P(sh, hw), ...P(-2, hw)]
  const xs = pts.filter((_, n2) => n2 % 2 === 0), ys = pts.filter((_, n2) => n2 % 2)
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
    if (!inPoly(pts, x + 0.5, y + 0.5)) continue
    const rx = x + 0.5 - bx, ry = y + 0.5 - by, s = rx * dx + ry * dy, t2 = (rx * qx + ry * qy) / hw
    let k = t2 < -0.38 ? "U" : t2 < 0.3 ? "t" : "T"
    if (s > sh) k = t2 < 0.05 ? "U" : "T"
    c.px(x, y, k)
  }
  for (let s = sh * 0.3; s <= sh; s += 0.5) { const [gx, gy] = P(s, -hw + 1.1); if (c.is(Math.floor(gx), Math.floor(gy), "U")) c.px(Math.floor(gx), Math.floor(gy), "Z") }
}
sprite("obsidian_a", { w: 26, h: 30, outline: "k" }, (c) => {
  shard(c, 6, 28, -0.8, 9, 4); shard(c, 19, 28, 0.6, 12, 5); shard(c, 9, 28, -0.38, 16, 5); shard(c, 16, 28, 0.2, 19, 6); shard(c, 12, 29, -0.06, 26, 7)
  heap(c, 13, 30, 12, 2); heap(c, 4, 30, 3, 2)
})
sprite("obsidian_b", { w: 14, h: 16, outline: "k" }, (c) => {
  shard(c, 9, 14, 0.5, 7, 3); shard(c, 5, 15, -0.2, 14, 5)
  heap(c, 7, 16, 6, 2)
})

// ---------------------------------------------------------------------------------------------
// steam vents: a cracked cone with a glowing throat; "steam" is the puff that rises from it (4 frames, loops)
// ---------------------------------------------------------------------------------------------
sprite("vent", { w: 30, h: 15, outline: "k" }, (c) => {
  c.poly([0, 15, 3, 9, 9, 4, 13, 2, 18, 2, 22, 5, 27, 10, 30, 15], "I")
  c.poly([18, 2, 22, 5, 27, 10, 30, 15, 17, 15, 19, 7], "i")
  c.poly([3, 9, 9, 4, 13, 2, 14, 5, 8, 9], "L")
  // the throat, and the sulphur-pale crust the steam leaves around it
  c.hline(11, 2, 8, "f"); c.px(10, 3, "f"); c.px(19, 3, "e")
  c.hline(12, 3, 6, "T"); c.hline(13, 4, 4, "R"); c.hline(13, 3, 4, "o"); c.px(14, 3, "1"); c.px(15, 3, "1")
  c.line(15, 5, 13, 12, "O"); c.line(20, 7, 23, 13, "O"); c.px(14, 8, "o"); c.px(13, 10, "R")
  c.px(6, 11, "i"); c.px(7, 12, "i")
})
glowMask("vent", "1", 32, 17, 6, 6)
const ST_W = 30, ST_H = 46
sprite("steam", { w: ST_W * 4, h: ST_H }, (c) => {
  for (let f = 0; f < 4; f++) {
    const ox = f * ST_W, cell = new Map()
    const put = (x, y, k, age) => { if (x >= 0 && x < ST_W && y >= 0 && y < ST_H) cell.set(x + y * 100, [k, age]) }
    for (let j = 0; j < 4; j++) {
      const age = (j + f / 4) / 4
      const cy = 43 - age * 36, r = 2.5 + age * 6.5, cx = 15 + Math.sin(age * 5 + 1) * 5 * age
      for (const [ddx, ddy, rr, k] of [[1, 1, r, "7"], [0, 0, r, "6"], [-r * 0.3, -r * 0.3, r * 0.55, "5"]]) {
        for (let y = Math.floor(cy + ddy - rr); y <= cy + ddy + rr; y++) for (let x = Math.floor(cx + ddx - rr); x <= cx + ddx + rr; x++) {
          if (Math.hypot(x + 0.5 - cx - ddx, y + 0.5 - cy - ddy) <= rr) put(x, y, k, age)
        }
      }
    }
    // the puff thins as it rises
    for (const [key, [k, age]] of cell) {
      const x = key % 100, y = Math.floor(key / 100)
      if (age < 0.7 || (1 - age) * 3.4 > bay(x, y)) c.px(ox + x, y, k)
    }
  }
})

// ---------------------------------------------------------------------------------------------
// lava pools, seen from above (flat decals, 4 frames: the bright currents turn slowly)
// ---------------------------------------------------------------------------------------------
function lavaBody(c, ox, w, h, f, seed) {
  const ph = f * TAU / 4
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / (w / 2), ny = (y + 0.5 - h / 2) / (h / 2)
    const wob = 1 + 0.07 * Math.sin(Math.atan2(ny, nx) * 5 + seed) + 0.05 * Math.sin(Math.atan2(ny, nx) * 9 + seed * 2)
    const dd = Math.hypot(nx, ny) / wob
    if (dd > 1) continue
    let k
    if (dd > 0.88) k = ny < -0.2 ? "T" : ny > 0.45 ? "u" : "t"       // the crust lip: its far wall in shadow, the near edge lit
    else if (dd > 0.76) k = ny < 0 ? "R" : "r"
    else {
      const v = Math.sin(x * 0.55 + Math.sin(y * 0.7 + ph) * 1.6 + seed) + Math.sin(y * 0.9 - x * 0.22 + ph)
      const plate = Math.sin(x * 0.4 + seed * 3) + Math.sin(y * 0.8 + x * 0.15 + seed) + 0.25 * Math.sin(ph + x * 0.3)
      k = v > 1.55 ? "1" : v > 1.0 ? "l" : v > 0.2 ? "y" : "o"
      if (plate > 1.72 && dd > 0.25) k = "R"   // rafts of cooled crust
      if (dd > 0.68 && k !== "R" && k !== "t") k = "o"
    }
    c.px(ox + x, y, k)
  }
}
sprite("lava_pool_a", { w: 44 * 4, h: 26 }, (c) => { for (let f = 0; f < 4; f++) lavaBody(c, f * 44, 44, 26, f, 1) })
sprite("lava_pool_b", { w: 26 * 4, h: 16 }, (c) => { for (let f = 0; f < 4; f++) lavaBody(c, f * 26, 26, 16, f, 4) })

// ---------------------------------------------------------------------------------------------
// glowing cracks (flat decals, 3 frames: the heat pulses along the crack) and an open fissure
// ---------------------------------------------------------------------------------------------
function walk(seed, x0, y0, n, h, sx = 1) {
  const r = rng(seed), pts = []
  let x = x0, y = y0, dy = 0
  for (let n2 = 0; n2 < n; n2++) {
    pts.push([x, y])
    x += sx
    const q = r()
    if (q < 0.4) dy = r() < 0.5 ? 1 : -1; else if (q < 0.7) dy = 0
    if (y + dy < 3) dy = 1
    if (y + dy > h - 4) dy = -1
    y += dy
  }
  return pts
}
function crackStrip(name, fw, fh, branches, fat = 0) {
  sprite(name, { w: fw * 3, h: fh }, (c) => {
    const core = new Map()
    branches.forEach((pts, bi) => pts.forEach(([x, y], n2) => {
      const taper = Math.min(n2, pts.length - 1 - n2)
      core.set(x + y * 1000, { x, y, n: n2 + bi * 7, taper })
      if (fat && bi === 0 && taper > pts.length * 0.3) core.set(x + (y + 1) * 1000, { x, y: y + 1, n: n2, taper })
    }))
    for (let f = 0; f < 3; f++) {
      const ox = f * fw
      for (const p of core.values()) {
        if (p.taper < 3) continue
        if (!core.has(p.x + (p.y - 1) * 1000)) c.px(ox + p.x, p.y - 1, "d")   // the far lip, in shadow
        for (const dx of [-1, 1]) if (!core.has(p.x + dx + p.y * 1000) && !c.is(ox + p.x + dx, p.y, "d")) c.px(ox + p.x + dx, p.y, "R")
      }
      for (const p of core.values()) if (p.taper >= 3 && !core.has(p.x + (p.y + 1) * 1000)) c.px(ox + p.x, p.y + 1, "r") // the near wall, lit from below
      for (const p of core.values()) {
        const wv = Math.sin(p.n * 0.42 - f * TAU / 3)
        c.px(ox + p.x, p.y, p.taper < 2 ? "R" : p.taper < 4 ? "o" : wv > 0.25 ? "1" : wv > -0.5 ? "y" : "o")
      }
    }
  })
}
const CA = walk(21, 3, 10, 58, 20)
crackStrip("crack_a", 64, 20, [CA, walk(22, CA[22][0], CA[22][1], 16, 20).map(([x, y], n2) => [x, Math.min(17, y + Math.round(n2 * 0.55))])], 1)
const CB = walk(31, 3, 12, 38, 26)
crackStrip("crack_b", 44, 26, [CB, walk(32, CB[12][0], CB[12][1], 14, 26).map(([x, y], n2) => [x, Math.max(2, y - Math.round(n2 * 0.7))]), walk(33, CB[24][0], CB[24][1], 12, 26).map(([x, y], n2) => [x, Math.min(23, y + Math.round(n2 * 0.6))])])
crackStrip("crack_c", 22, 12, [walk(41, 2, 6, 18, 12)])
// the open fissure monsters climb out of: a lens-shaped rift, its far wall dark, molten at the bottom
sprite("fissure", { w: 60 * 3, h: 24 }, (c) => {
  for (let f = 0; f < 3; f++) for (let x = 2; x < 58; x++) {
    const u = (x - 2) / 55
    const mid = 12 + Math.round(1.6 * Math.sin(u * 7) + Math.sin(u * 17 + 1))
    const hh = Math.round(8 * Math.pow(Math.sin(Math.PI * u), 0.65) + 0.8 * Math.sin(x * 1.9))
    if (hh < 1) { c.px(f * 60 + x, mid, "d"); continue }
    const top = mid - hh, bot = mid + hh
    for (let y = top; y <= bot; y++) {
      const v = (y - top) / (bot - top + 1e-6)
      const wv = Math.sin(x * 0.5 - f * TAU / 3)
      let k = v < 0.3 ? "T" : v < 0.48 ? "O" : v < 0.6 ? "R" : v < 0.72 ? "r" : v < 0.86 ? "o" : wv > 0.2 ? "1" : "y"
      if (hh < 3) k = v < 0.5 ? "T" : "r"
      c.px(f * 60 + x, y, k)
    }
    c.px(f * 60 + x, top - 1, "d"); c.px(f * 60 + x, bot + 1, "A")
  }
})

// ---------------------------------------------------------------------------------------------
// the slow lava stream: tiles left-right, 4 frames (the crust rafts drift a quarter tile per frame), its crossings
// ---------------------------------------------------------------------------------------------
const LV_H = 28
sprite("lava_stream", { w: 64 * 4, h: LV_H }, (c) => {
  const T = TAU / 64
  for (let f = 0; f < 4; f++) for (let x = 0; x < 64; x++) {
    const top = 4 + Math.round(1.5 * Math.sin(x * T * 2 + 1) + Math.sin(x * T * 3))
    const bot = 23 + Math.round(1.5 * Math.sin(x * T * 2 + 4) + Math.sin(x * T * 5 + 2))
    const X = x - f * 16
    for (let y = top; y <= bot; y++) {
      const v = Math.sin(X * T * 2 + Math.sin(y * 0.8) * 1.2) + Math.sin(X * T * 3 + y * 0.5)
      const plate = Math.sin(X * T * 2 + y * 1.1) + Math.sin(X * T * 5 - y * 0.6)
      let k = v > 1.5 ? "1" : v > 0.9 ? "l" : v > 0 ? "y" : "o"
      if (plate > 1.55) k = plate > 1.85 ? "t" : "R"
      if (y - top < 2) k = y === top ? "T" : "R"
      if (bot - y < 2) k = y === bot ? "u" : "r"
      c.px(f * 64 + x, y, k)
    }
    c.px(f * 64 + x, top - 1, "d"); c.px(f * 64 + x, bot + 1, "A")
  }
})
// crossings, seen from above (flat decals laid across the stream; the walkway runs top to bottom)
sprite("basalt_bridge", { w: 30, h: 44 }, (c) => {
  // a causeway of column tops: rows of six-sided caps, offset like a honeycomb
  c.rect(1, 0, 28, 44, "T")
  for (let row = 0, y = 0; y < 44; y += 6, row++) for (let x = row % 2 ? -3 : 1; x < 29; x += 7) {
    for (let j = 0; j < 5; j++) {
      const ins = j === 0 || j === 4 ? 1 : 0
      for (let n2 = ins; n2 < 6 - ins; n2++) if (x + n2 >= 1 && x + n2 < 29 && y + j < 44) c.px(x + n2, y + j, j === 0 ? "U" : n2 === ins ? "U" : j === 4 || n2 === 5 - ins ? "t" : "u")
    }
  }
  for (const x of [0, 29]) for (let y = 0; y < 44; y++) c.px(x, y, (y * 5 + x) % 7 < 5 ? "R" : "o")
})
sprite("lava_stones", { w: 22, h: 44 }, (c) => {
  for (const [x, y, rx, ry] of [[11, 6, 7, 4], [9, 17, 6, 4], [12, 28, 7, 4], [10, 38, 6, 4]]) {
    c.ellipse(x, y + 1, rx, ry, "R"); c.ellipse(x, y, rx, ry, "T"); c.ellipse(x - 1, y - 1, rx - 1, ry - 1, "t")
    c.ellipse(x - 1, y - 2, rx - 2, ry - 2, "u"); c.hline(x - 2, y - ry, 3, "U"); c.px(x + rx - 2, y, "T")
  }
})

// ---------------------------------------------------------------------------------------------
// ash heaps (soft, no dark outline; the base is open so they sit in the ground)
// ---------------------------------------------------------------------------------------------
function ashHeap(c, cx, by, hw, hh) {
  for (let x = -hw; x <= hw; x++) {
    const u = x / (hw + 0.5)
    const prof = Math.pow(Math.max(0, 1 - ((u - 0.15) / (u < 0.15 ? 1.15 : 0.85)) ** 2), 0.8)
    const top = by - Math.max(1, Math.round(hh * prof))
    for (let y = top; y < by; y++) c.px(cx + x, y, u < 0.3 ? "e" : "n")
    c.px(cx + x, top, u < 0.3 ? "f" : "e")
  }
}
sprite("ash_a", { w: 44, h: 11 }, (c) => { ashHeap(c, 22, 11, 21, 8); c.hline(10, 7, 6, "f"); c.hline(18, 9, 5, "n"); ink(c, "W", false) })
sprite("ash_b", { w: 26, h: 8 }, (c) => { ashHeap(c, 13, 8, 12, 5); c.hline(7, 5, 4, "f"); ink(c, "W", false) })

// ---------------------------------------------------------------------------------------------
// ground decals (seen from above, no outline)
// ---------------------------------------------------------------------------------------------
sprite("shadow", { w: 32, h: 14 }, ellipse(16, 7, 15, 6, "S"))
sprite("shadow_s", { w: 14, h: 7 }, ellipse(7, 3, 6, 3, "S"))
sprite("shadow_l", { w: 52, h: 18 }, ellipse(26, 9, 25, 8, "S"))
pool("glow_pool_lava", "1", 40, 16)
pool("glow_pool_red", "2", 34, 14)
pool("lava_pool_glow", "1", 64, 38) // the halo on the rock around a lava pool (flat, same centre)
// a patch of soot where something burned
sprite("scorch", { w: 34, h: 18 }, (c) => {
  for (let y = 0; y < 18; y++) for (let x = 0; x < 34; x++) {
    const dd = Math.hypot((x + 0.5 - 17) / 17, (y + 0.5 - 9) / 9)
    if (dd < 0.55 || (dd < 1 && (1 - dd) * 1.6 > bay(x, y))) c.px(x, y, dd < 0.35 ? "d" : "A")
  }
  c.px(14, 8, "W"); c.px(19, 10, "W"); c.px(17, 7, "W")
})
// rubble: chips of basalt and red rock
sprite("rubble", { w: 24, h: 12 }, (c) => {
  for (const [x, y, w, k, k2] of [[2, 6, 4, "u", "T"], [9, 2, 3, "I", "O"], [14, 7, 5, "t", "T"], [20, 3, 3, "u", "T"], [7, 9, 2, "I", "O"], [17, 1, 2, "t", "T"]]) {
    c.rect(x, y, w, 2, k); c.hline(x, y, w - 1, k === "I" ? "L" : "U"); c.hline(x + 1, y + 2, w, k2)
  }
})
// a strip of basalt-gravel path that tiles left-right: scorched rims, worn slabs down the middle
sprite("path", { w: 64, h: 26 }, (c) => {
  const T = TAU / 64
  for (let x = 0; x < 64; x++) {
    const top = 3 + Math.round(1.5 * Math.sin(x * T * 2) + Math.sin(x * T * 5 + 1))
    const bot = 22 + Math.round(1.5 * Math.sin(x * T * 3 + 2) + Math.sin(x * T * 4))
    c.vline(x, top, bot - top + 1, "p")
    c.px(x, top, "E"); c.px(x, top - 1, "A"); c.px(x, bot, "q"); c.px(x, bot + 1, "A"); c.px(x, bot - 1, "P")
  }
  // slab joints: two rows of flat stones, their joints offset
  for (const [y, off] of [[9, 0], [16, 5]]) for (let x = 0; x < 64; x++) {
    if ((x * 5 + y) % 11 < 8) c.px(x, y, "P")
    if ((x + off) % 11 === 0) for (let j = 1; j < 6; j++) if (c.is(x, y + j - (y === 9 ? 6 : 0), "p")) c.px(x, y + j - (y === 9 ? 6 : 0), "P")
  }
  for (const [x, y, l] of [[4, 6, 5], [22, 12, 6], [40, 7, 4], [52, 13, 6], [12, 19, 5], [34, 19, 6]]) c.hline(x, y, l, "q")
  c.px(29, 13, "R"); c.px(30, 14, "r"); c.px(31, 14, "R") // an ember-red hairline
})

// ---------------------------------------------------------------------------------------------
// particles (no outline): embers rise, ash falls
// ---------------------------------------------------------------------------------------------
sprite("ember_s", "y\no")
sprite("ember_m", "ly\nyo")
sprite("ember_l", ".o.\no1y\n.r.")
sprite("ash_s", "f\ne")
sprite("ash_m", "fe\nen")
// a pebble and a puff of dust for the tremors (dust falls from above, pebbles bounce)
sprite("pebble", "LI\nIO")
sprite("dust", { w: 7, h: 5 }, ".ff.e..\nfeefee.\n.enee.e")

// ---------------------------------------------------------------------------------------------
// repeating textures
// ---------------------------------------------------------------------------------------------
// 64x64 red rock: broad cracked plates (a dark groove, its near edge catching the light), worn patches, pebbles,
// two hairline cracks still glowing; wraps
sprite("ground", { w: 64, h: 64 }, (c) => {
  const N = 64, r = rng(7)
  const P = (x, y, k) => c.px(((x % N) + N) % N, ((y % N) + N) % N, k)
  c.rect(0, 0, N, N, "a")
  // worn, darker patches (flat, irregular)
  for (const [bx, by, bw, bh] of [[6, 10, 13, 5], [38, 4, 10, 4], [22, 36, 15, 6], [50, 44, 11, 5], [2, 52, 9, 4]]) {
    for (let y = 0; y < bh; y++) { const ins = Math.round(Math.abs(y - (bh - 1) / 2) * 1.4 + r() * 2); for (let x = ins; x < bw - ins; x++) P(bx + x, by + y, "A") }
  }
  // plate grooves: long walks across, shorter ones down
  for (const [x0, y0, len] of [[0, 8, 30], [34, 14, 26], [10, 30, 34], [46, 34, 22], [0, 47, 26], [28, 58, 32]]) {
    let y = y0
    for (let n2 = 0; n2 < len; n2++) {
      const x = x0 + n2
      if (r() < 0.3) y += r() < 0.5 ? 1 : -1
      P(x, y, "d"); if (n2 > 1 && n2 < len - 2 && n2 % 4 !== 3) P(x, y + 1, "b")
    }
  }
  for (const [x0, y0, len] of [[14, 9, 20], [44, 16, 18], [30, 31, 14], [8, 48, 12], [56, 35, 22], [22, 59, 10]]) {
    let x = x0
    for (let n2 = 0; n2 < len; n2++) {
      const y = y0 + n2
      if (r() < 0.35) x += r() < 0.5 ? 1 : -1
      P(x, y, "d"); if (n2 > 1 && n2 < len - 2 && n2 % 3 === 0) P(x + 1, y, "b")
    }
  }
  // pebbles: a lit top, a shadow to the lower right
  for (const [x, y] of [[5, 22], [27, 6], [41, 25], [58, 10], [19, 44], [35, 50], [52, 56], [61, 28], [9, 37]]) { P(x, y, "B"); P(x + 1, y, "b"); P(x + 1, y + 1, "d") }
  // hairline cracks that still glow
  for (const [x0, y0, len] of [[24, 20, 9], [44, 52, 7]]) for (let n2 = 0; n2 < len; n2++) {
    const x = x0 + n2, y = y0 + Math.round(Math.sin(n2 * 0.9) * 1.2)
    P(x, y, n2 === 0 || n2 === len - 1 ? "R" : n2 % 3 === 1 ? "o" : "r"); P(x, y - 1, "d")
  }
})

// 64x64 basalt paving: the tops of six-sided columns worn level (a honeycomb, 16 px pitch), dark joints, the upper
// left edge of each cap catching the light, some caps darker, a few chipped; wraps
sprite("path_tile", { w: 64, h: 64 }, (c) => {
  const N = 64
  const cellOf = (x, y) => {
    let best = 1e9, id = 0
    for (let row = -1; row <= 8; row++) for (let col = -1; col <= 4; col++) {
      const cx = col * 16 + (row & 1 ? 8 : 0) + 4, cy = row * 8 + 4
      const dx = Math.abs(x + 0.5 - cx), dy = Math.abs(y + 0.5 - cy)
      const dd = Math.max(dy * 1.25, dx * 0.62 + dy * 0.62) // a flat-topped hexagon
      if (dd < best) { best = dd; id = (((row % 8) + 8) % 8) * 4 + (((col % 4) + 4) % 4) }
    }
    return id
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const id = cellOf(x, y), up = cellOf(x, y - 1), lf = cellOf(x - 1, y), dn = cellOf(x, y + 1), rt = cellOf(x + 1, y)
    let k = (id * 7) % 5 === 0 ? "P" : "p"
    if (dn !== id || rt !== id) k = "E"
    else if (up !== id || lf !== id) k = (id * 3) % 4 === 0 ? "p" : "q"
    c.px(x, y, k)
  }
  // chips and scuffs
  for (const [x, y] of [[6, 5], [27, 12], [44, 30], [13, 37], [52, 51], [33, 58]]) { c.px(x, y, "E"); c.px(x + 1, y, "E"); c.px(x + 1, y + 1, "q") }
  for (const [x, y] of [[20, 20], [50, 13], [38, 44], [8, 53]]) c.hline(x, y, 3, "q")
})

// ---- the far land: three ranges, shared by "ridges" (the rock) and "magma" (the rivers on it) ----
const RW = 256, RH = 80
const farY = (x) => 40 - (14 * Math.pow(tri(x / RW * 4 + 0.6), 1.5) + 6 * tri(x / RW * 9 + 0.25) + 2 * tri(x / RW * 31 + 0.2))
const midY = (x) => 54 - (13 * Math.pow(tri(x / RW * 5 + 0.3), 1.4) + 6 * tri(x / RW * 11 + 0.1) + 2 * tri(x / RW * 29))
const nearY = (x) => 66 - (3 * Math.sin(x * TAU / RW * 4 + 0.7) + 2 * Math.sin(x * TAU / RW * 10 + 1.9) + Math.sin(x * TAU / RW * 18) + Math.sin(x * TAU / RW * 3))
// rivers: each starts in a notch of the middle range, winds down its flank, crosses the near hills and pools
const RIVERS = [[30, 5, 0.6, 0.25], [88, 4, 2.1, -0.3], [143, 6, 4.0, 0.2], [201, 4, 1.2, -0.15], [236, 5, 3.3, 0.3]].map(([x0, amp, ph, drift]) => {
  // slide to the nearest notch of the middle range
  let bx = x0
  for (let x = x0 - 8; x <= x0 + 8; x++) if (midY(x) > midY(bx)) bx = x
  const pts = [], y0 = Math.round(midY(bx)) + 1
  for (let y = y0; y <= 76; y++) {
    const t2 = y - y0
    pts.push([Math.round(bx + amp * Math.sin(t2 / 5 + ph) * Math.min(1, t2 / 6) + drift * t2), y, y < 60 ? 1 : y < 70 ? 2 : 3])
  }
  return pts
})
// the ridges band (256 wide: the ruined colonnade shows once per repeat); tiles left-right; the lowest rows fade
// into the ground
sprite("ridges", { w: RW, h: RH }, (c) => {
  const W = RW, H = RH
  const P = (x, y, k) => { if (y >= 0 && y < H) c.px(((x % W) + W) % W, y, k) }
  // far range: jagged, hazy
  for (let x = 0; x < W; x++) {
    const y0 = Math.round(farY(x))
    for (let y = y0; y < H; y++) { const xs = x - (y - y0) * 0.5; c.px(x, y, farY(xs + 1) - farY(xs - 1) < 0 && y - y0 < 16 ? "H" : "J") }
  }
  // middle range: lit left flanks, shaded right, gullies; basalt spires on its shoulders
  for (let x = 0; x < W; x++) {
    const y0 = Math.round(midY(x)), s = midY(x + 1) - midY(x - 1), lit = s < -0.2
    for (let y = y0; y < H; y++) { const xs = x - (y - y0) * 0.55; c.px(x, y, midY(xs + 1) - midY(xs - 1) < -0.2 ? "M" : "N") }
    c.px(x, y0, lit ? "I" : "M")
    if (!lit && x % 9 === 2) for (let k = 2; k < 7; k++) P(x + (k >> 1), y0 + k, "O")
  }
  for (const [x, hgt] of [[20, 9], [23, 6], [70, 7], [112, 10], [115, 7], [118, 5], [170, 8], [173, 11], [222, 7]]) {
    const yb = Math.round(midY(x)) + 2
    c.vline(x, yb - hgt, hgt, "t"); c.vline(x + 1, yb - hgt + 1, hgt - 1, "T"); c.px(x, yb - hgt, "U")
  }
  // a ruined colonnade on a shoulder, far off: five columns, a stretch of lintel still up
  const cx0 = 54, cyb = Math.round(midY(58)) + 1
  for (let n2 = 0; n2 < 5; n2++) { const hh = [7, 7, 4, 7, 2][n2]; c.vline(cx0 + n2 * 3, cyb - hh, hh + 2, "V"); c.px(cx0 + n2 * 3, cyb - hh, "Y") }
  c.hline(cx0 - 1, cyb - 8, 6, "Y"); c.hline(cx0 - 1, cyb - 7, 6, "v")
  // the rivers' beds on the middle range (the magma itself is the "magma" overlay)
  for (const pts of RIVERS) for (const [x, y, w] of pts) if (y < Math.round(nearY(x)) + 2) for (let n2 = -1; n2 <= w; n2++) P(x + n2, y, "O")
  // near hills: dark red rock, plates catching the light, little basalt stacks
  for (let x = 0; x < W; x++) {
    const y0 = Math.round(nearY(x)), s = nearY(x + 1) - nearY(x - 1)
    for (let y = y0; y < H; y++) c.px(x, y, "A")
    if (s > 0.25) for (let y = y0; y < y0 + Math.min(5, Math.round(s * 4)); y++) c.px(x, y, "d")
    c.px(x, y0, s <= 0.25 ? "b" : "A")
    if (x % 11 === 5) c.hline(x, y0 + 4, 4, "d")
  }
  for (const [x, hgt] of [[8, 6], [11, 4], [46, 7], [49, 5], [98, 6], [128, 5], [131, 8], [134, 4], [182, 6], [212, 7], [215, 4], [248, 6]]) {
    const yb = Math.round(nearY(x)) + 1
    c.rect(x, yb - hgt, 2, hgt, "t"); c.vline(x, yb - hgt, hgt, "u"); c.px(x, yb - hgt, "U")
  }
  // a vent on the near hills, its steam leaning with the wind
  for (const [x] of [[72], [160]]) {
    const yb = Math.round(nearY(x))
    c.rect(x - 1, yb - 1, 4, 2, "O"); c.px(x, yb - 1, "o")
    for (const [dx, dy, r2] of [[0, -3, 1], [2, -6, 1], [4, -9, 2]]) { c.circ(x + dx, yb + dy, r2, "7"); c.circ(x + dx - 1, yb + dy - 1, Math.max(0, r2 - 1), "6") }
  }
  for (const pts of RIVERS) for (const [x, y, w] of pts) if (y >= Math.round(nearY(x)) + 2) for (let n2 = -1; n2 <= w; n2++) P(x + n2, y, "d")
  // fade into the ground rock
  for (let y = 70; y < H; y++) for (let x = 0; x < W; x++) if (c.is(x, y, "Abd") && (y - 69) / 10 > bay(x, y)) c.px(x, y, "a")
})
// the magma rivers on the ridges band, transparent elsewhere: same size, laid over it untinted so they stay bright
// in the dark. Two frames ("magma", "magma2"): the bright pulses creep down the rivers.
function magma(name, f) {
  sprite(name, { w: RW, h: RH }, (c) => {
    const P = (x, y, k) => { if (y >= 0 && y < RH) c.px(((x % RW) + RW) % RW, y, k) }
    RIVERS.forEach((pts, ri) => {
      pts.forEach(([x, y, w], n2) => {
        const hot = ((n2 + ri * 3 - f * 3) % 6 + 6) % 6 < 2
        for (let j = 0; j < w; j++) P(x + j, y, w >= 3 && (j === 0 || j === w - 1) ? "r" : hot ? (w > 1 && j === 1 ? "l" : "y") : "o")
      })
      // the pool at its foot
      const [ex, ey] = pts[pts.length - 1]
      for (let n2 = -7; n2 <= 9; n2++) { P(ex + n2, ey + 1, Math.abs(n2 - 1) > 6 ? "r" : ((n2 + f * 2) % 5 + 5) % 5 === 0 ? "l" : "o"); if (Math.abs(n2 - 1) < 6) P(ex + n2, ey + 2, ((n2 + f * 2) % 4 + 4) % 4 === 1 ? "y" : "r") }
    })
    // a glow in the craters of the middle range, embers of far fires on the near hills
    for (const x of [70, 112, 173]) { const yb = Math.round(midY(x)); P(x + 3, yb - 1, f ? "y" : "o"); P(x + 4, yb - 1, "o") }
    for (const [x, dy] of [[18, 3], [120, 5], [190, 4], [226, 6]]) P(x + f, Math.round(nearY(x)) + dy, "o")
  })
}
magma("magma", 0)
magma("magma2", 1)

// the ash clouds: long dithered banks of drifting ash, transparent elsewhere; tiles left-right (scroll it slowly)
sprite("ash", { w: 256, h: 64 }, (c) => {
  const T = TAU / 256
  for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) {
    const v = 0.5 + 0.28 * Math.sin(x * T * 2 + y * 0.22) + 0.2 * Math.sin(x * T * 5 + 1 - y * 0.35) + 0.12 * Math.sin(x * T * 11 + 2 + y * 0.5)
    const env = gauss((y - 14 - 5 * Math.sin(x * T * 3)) / 9) + 0.75 * gauss((y - 40 - 4 * Math.sin(x * T * 2 + 2)) / 6) + 0.4 * gauss((y - 56) / 4) * (0.5 + 0.5 * Math.sin(x * T * 4 + 1))
    const d2 = v * env
    if (d2 > 0.3 + 0.3 * bay(x, y)) c.px(x, y, d2 > 0.62 ? "c" : "C")
  }
})

// the two skies (16x160, the layout of src/daytime.js: 5 bands, dithered seams): day = a dusty orange haze,
// night = deep red
const SKY_BANDS = [0, 34, 66, 92, 112], SKY_STEPS = [[-9, 2], [-6, 4], [-3, 8], [0, 12], [3, 14]]
function sky(name, cols) {
  sprite(name, { w: 16, h: 160 }, (c) => {
    for (let y = 0; y < 160; y++) {
      let band = 0
      while (band < 4 && y >= SKY_BANDS[band + 1]) band++
      let lo = band, hi = band, level = 0
      for (let b2 = 1; b2 < 5; b2++) for (const [dy, lv] of SKY_STEPS) { const ys = SKY_BANDS[b2] + dy; if (y >= ys && y < ys + 3) { lo = b2 - 1; hi = b2; level = lv } }
      for (let x = 0; x < 16; x++) c.px(x, y, cols[level && BAY[(y & 3) * 4 + (x & 3)] < level ? hi : level ? lo : band])
    }
  })
}
const SKY_DAY = ["#7d5560", "#a86a5c", "#cc8656", "#e6a45c", "#f2c078"]
const SKY_NIGHT = ["#160812", "#2a0c1a", "#481220", "#6a1a22", "#8c2a24"]
sky("sky_day", SKY_DAY)
sky("sky_night", SKY_NIGHT)

// ---------------------------------------------------------------------------------------------
// THE MOUNTAIN: the colossal red peak at the end of the land. It is the Red Rumble, asleep: a mountain first, and
// only then a brow, two hollows with a faint light in them (glow key "2"), a cleft for a nose, a crack for a mouth.
// ---------------------------------------------------------------------------------------------
const MW = 288, MH = 136
// height of the skyline over the base at x (0..MW): a broad massif, two shoulders, the head between them
const mtnH = (x, W = MW) => {
  const u = x / W * 288
  const edge = Math.min(1, Math.min(u, 288 - u) / 36)
  return (40 * gauss((u - 140) / 120) + 34 * gauss((u - 84) / 40) + 30 * gauss((u - 206) / 44) + 46 * gauss((u - 148) / 34)
    - 8 * gauss((u - 113) / 8) - 9 * gauss((u - 183) / 9)
    + 4 * tri(u / 11 + 0.2) + 3 * tri(u / 27) + 2 * tri(u / 5.3)) * Math.pow(edge, 0.6)
}
// spurs running down from the skyline: [x at the skyline, drift per row, width, strength]
const SPURS = [[148, 0.04, 22, 11], [84, -0.5, 16, 9], [206, 0.55, 18, 9], [100, -0.15, 9, 5], [60, -0.95, 12, 6], [174, 0.75, 10, 6], [238, 1.0, 12, 6],
  [128, -0.35, 7, 4], [163, 0.3, 7, 4], [36, -1.3, 10, 5], [222, 0.2, 8, 4], [118, -1.1, 8, 4], [192, 1.3, 9, 4]]
sprite("mountain", { w: MW, h: MH }, (c) => {
  const sky = SPURS.map(([x0]) => MH - mtnH(x0))
  for (let x = 0; x < MW; x++) {
    const top = Math.round(MH - mtnH(x))
    for (let y = top; y < MH; y++) {
      // the slope of the rock here, seen from the left-hand light: the massif's own dome, plus every spur above
      let g = -2 * ((x - 146) / 120) * gauss((x - 146) / 120) * 0.5
      SPURS.forEach(([x0, drift, w, amp], n2) => {
        const dep = y - sky[n2]
        if (dep < 0) return
        const u = (x - x0 - drift * dep) / (w * (1 + dep / 110))
        g += amp * (-2 * u / w) * gauss(u)
      })
      let k = g > 0.3 ? "3" : g > 0.02 ? "4" : g > -0.32 ? "8" : "9"
      // the haze thickens towards the foot
      const hz = (y - 92) / 46
      if (hz > 0 && hz > bay(x, y)) k = k === "3" ? "0" : k === "4" ? "3" : k === "8" ? "4" : "8"
      c.px(x, y, k)
    }
    // the skyline catches the light on left-facing slopes
    const s = mtnH(x + 1) - mtnH(x - 1)
    if (s > 0) c.px(x, top, "0")
  }
  // strata: a few long broken ledges across the massif
  for (const [y, x0, x1] of [[96, 40, 118], [106, 152, 250], [88, 180, 226], [116, 24, 96]]) for (let x = x0; x < x1; x++) {
    const yy = y + Math.round(2 * Math.sin(x / 13))
    if (c.is(x, yy, "348") && (x * 7) % 11 < 6) c.px(x, yy, c.is(x, yy, "3") ? "4" : c.is(x, yy, "4") ? "8" : "9")
  }
  // ---- the face, high on the head: only a hint. Two overhanging ledges that do not quite line up, a hollow under
  // each with a faint light deep inside, and a crooked crack lower down
  for (const [x0, x1, y0, tilt] of [[125, 141, 60, -0.12], [153, 170, 61, 0.16]]) for (let x = x0; x <= x1; x++) {
    const y = Math.round(y0 + (x - x0) * tilt + ((x * 5) % 7 === 0 ? 1 : 0))
    c.px(x, y - 1, x < 146 ? "0" : "3"); c.px(x, y, "9"); if (x > x0 + 1 && x < x1 - 1) c.px(x, y + 1, "9")
  }
  for (const [ex, ey, w] of [[133, 63, 7], [161, 65, 6]]) {
    c.hline(ex - (w >> 1), ey, w, "9"); c.hline(ex - (w >> 1) + 1, ey + 1, w - 1, "9"); c.hline(ex - (w >> 1) + 2, ey + 2, w - 4, "8")
    c.px(ex - 1, ey + 1, "R"); c.px(ex, ey + 1, "2"); c.px(ex + 1, ey + 1, "2")
  }
  let my = 84
  for (let x = 131; x <= 163; x++) {
    my += (x * 7) % 5 === 0 ? 1 : (x * 3) % 4 === 0 ? -1 : 0
    my = Math.max(82, Math.min(87, my))
    if (x % 11 === 7) continue
    c.px(x, my, "9"); if (x > 138 && x < 157) c.px(x, my + 1, x % 5 === 0 ? "R" : "9")
  }
  // molten seams down the flanks: thin, broken, brighter at a few knots
  for (const [x0, y0, len, dx, seed] of [[92, 84, 40, -0.5, 1], [200, 80, 46, 0.45, 2], [120, 102, 28, -0.25, 3], [178, 104, 26, 0.3, 4], [58, 108, 22, -0.6, 5], [236, 110, 20, 0.5, 6]]) {
    const r = rng(seed * 31)
    let x = x0
    for (let n2 = 0; n2 < len; n2++) {
      x += dx + (r() - 0.5) * 1.2
      const y = y0 + n2
      if (y >= MH || !c.is(Math.round(x), y, "*")) continue
      if (n2 % 7 === 6) continue // a break where the crust closed over
      c.px(Math.round(x), y, n2 % 9 === 4 ? "1" : n2 % 3 === 0 ? "o" : "r")
    }
  }
})
// the mountain's eyes with a soft halo, for the night glow batch of key "2" (same frame as "mountain")
sprite("mountain_eyes", { w: MW, h: MH }, (c) => {
  for (const [ex, ey] of [[133.5, 64.5], [161.5, 66.5]]) for (let y = 54; y < 78; y++) for (let x = Math.floor(ex) - 12; x <= ex + 12; x++) {
    const dd = Math.hypot((x + 0.5 - ex) / 10, (y + 0.5 - ey) / 6)
    if ((Math.abs(x + 0.5 - ex) <= 1.5 && y === Math.floor(ey)) || (dd < 1 && (1 - dd) * 0.38 > bay(x, y))) c.px(x, y, "2")
  }
})

// the red silhouette on the other zones' horizons: the same peak, far away (small / medium / large)
function silhouette(name, w, h) {
  sprite(name, { w, h }, (c) => {
    const k0 = h / 104
    for (let x = 0; x < w; x++) {
      const top = Math.min(h - 1, Math.round(h - mtnH((x + 0.5) / w * MW) * k0))
      for (let y = top; y < h; y++) c.px(x, y, x < w * 0.5 - (y - top) * 0.2 ? "x" : "X")
    }
    if (w >= 30) {
      const ex = Math.round(w * 133 / 288), ex2 = Math.round(w * 161 / 288), ey = Math.round(h - 71 * k0)
      c.px(ex, ey, "z"); c.px(ex2, ey, "z")
      if (w >= 60) { c.hline(ex - 1, ey - 1, 4, "X"); c.hline(ex2 - 1, ey - 1, 4, "X") }
    }
  })
}
silhouette("silhouette_s", 20, 9)
silhouette("silhouette_m", 40, 18)
silhouette("silhouette_l", 80, 36)

sheet("rift", [
  "pillar_a", "pillar_b", "pillar_c", "cliff_*", "ruin_arch", "ruin_wall", "ruin_head", "ruin_column",
  "dead_tree_a", "dead_tree_b", "stump", "rock_*", "boulder", "obsidian_*", "vent", "steam", "*_glow", "glow_pool_*",
  "lava_pool_a", "lava_pool_b", "crack_*", "fissure", "lava_stream", "basalt_bridge", "lava_stones", "ash_a", "ash_b",
  "shadow", "shadow_s", "shadow_l", "scorch", "rubble", "path", "ember_*", "ash_s", "ash_m", "pebble", "dust",
  "mountain", "mountain_eyes", "silhouette_*",
], { pad: 2 })

// ---------------------------------------------------------------------------------------------
// contact sheets (not shipped); the day/night diorama mock-up is composed by art/build-rift.mjs
// ---------------------------------------------------------------------------------------------
scene("rift_contact", { w: 460, h: 300, bg: "a" },
  pattern("ground", 0, 0, 460, 300),
  stamp("pillar_a", 2, 2), stamp("pillar_b", 40, 30), stamp("pillar_c", 74, 60), stamp("ruin_arch", 120, 38), stamp("ruin_wall", 190, 46),
  stamp("ruin_head", 250, 50), stamp("ruin_column", 302, 60), stamp("dead_tree_a", 358, 24), stamp("dead_tree_b", 406, 44), stamp("stump", 438, 72),
  stamp("rock_a", 2, 100), stamp("rock_b", 30, 106), stamp("boulder", 48, 90), stamp("obsidian_a", 96, 90), stamp("obsidian_b", 128, 102),
  stamp("vent", 150, 104), stamp("steam", 186, 92), stamp("ash_a", 312, 108), stamp("ash_b", 362, 110), stamp("rubble", 396, 108), stamp("scorch", 424, 104),
  stamp("lava_pool_a", 2, 144), stamp("lava_pool_b", 184, 150), stamp("lava_stream", 2, 176),
  stamp("crack_a", 2, 210), stamp("crack_b", 200, 206), stamp("crack_c", 340, 214), stamp("fissure", 2, 236),
  stamp("basalt_bridge", 300, 140), stamp("lava_stones", 336, 140), stamp("shadow", 364, 150), stamp("shadow_s", 400, 154), stamp("shadow_l", 366, 170),
  stamp("glow_pool_lava", 190, 240), stamp("glow_pool_red", 236, 240), stamp("ember_s", 280, 240), stamp("ember_m", 284, 240), stamp("ember_l", 290, 240),
  stamp("ash_s", 298, 240), stamp("ash_m", 302, 240), stamp("pebble", 308, 240), stamp("dust", 314, 240),
  stamp("silhouette_s", 330, 244), stamp("silhouette_m", 354, 236), stamp("silhouette_l", 376, 220),
  stamp("path", 0, 270), stamp("path", 64, 270), stamp("path", 128, 270), pattern("path_tile", 200, 262, 120, 38))

scene("land_contact", { w: 300, h: 100, bg: "a" },
  pattern("ground", 0, 0, 300, 100), stamp("cliff_a", 2, 10), stamp("cliff_b", 120, 30), stamp("pillar_a", 210, 12), stamp("ruin_arch", 236, 50))

scene("glow_contact", { w: 420, h: 100, bg: "#2a0c1a" },
  ...[["pillar_a", 0, 6], ["pillar_b", 48, 6], ["ruin_arch", 92, 6], ["ruin_wall", 172, 6], ["ruin_head", 240, 6], ["boulder", 302, 5], ["vent", 356, 6]].flatMap(([n, x, m]) => [stamp(n, x + m, m), stamp(n + "_glow", x, 0)]),
  stamp("glow_pool_lava", 300, 60), stamp("glow_pool_red", 350, 60), stamp("lava_pool_glow", 220, 58))

scene("far_contact", { w: 512, h: 210, bg: SKY_DAY[4] },
  pattern("sky_day", 0, -50, 512, 160), pattern("ash", 0, 0, 512, 64), stamp("mountain", 112, 22),
  pattern("ridges", 0, 110, 512, 80), pattern("magma", 0, 110, 512, 80), pattern("ground", 0, 190, 512, 20))

scene("far_contact_night", { w: 512, h: 210, bg: SKY_NIGHT[4] },
  pattern("sky_night", 0, -50, 512, 160), pattern("ash", 0, 0, 512, 64), stamp("mountain", 112, 22), stamp("mountain_eyes", 112, 22),
  pattern("ridges", 0, 110, 512, 80), pattern("magma2", 0, 110, 512, 80), pattern("ground", 0, 190, 512, 20))
