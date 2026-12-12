// Red Rumble – Plains enemies as pixel-art sprites: Dewdrop Slime, Slimelet, Buzzlet (a wasp-like
// bee) and the Scarecrow (sprite name "haystack": burlap head, slouch hat, tattered tailcoat on one long pole).
// Same pixel scale as the hero (32 px = 2.2 world units), the hero's dark-brown outline and the
// Plains palette (art/plains.px.js). ONE view per enemy: three-quarter front, facing screen-LEFT
// (towards the hero); the runtime mirrors a frame when it has to look right.
// Everything is drawn procedurally from a pose description, so a new frame is one line.
// Build with   node art/build-plains-enemies.mjs   (npm run enemies)
//   -> public/sprites/plains-enemies.png + plains-enemies.json   (runtime: src/zones/sprite-enemy.js)

pal({
  k: "#30160d", // outline (the hero's)
  K: "#47261c", // soft inner outline
  // slime: shadow, base, light · gloss
  A: "#1f8a5c", B: "#3cc06a", C: "#86e889", W: "#ffffff", V: "#d6ffd9",
  // slimelet
  a: "#3fae8a", b: "#7be3ad", c: "#bff7d0",
  // sprout (the Plains foliage)
  F: "#2a6a48", f: "#43984a", l: "#7cc653", L: "#b6e06c",
  // hay (the Plains hay) + a deep shadow
  D: "#9a6420", Y: "#c48a2a", y: "#ecc04a", z: "#f8e07a",
  // hat, rope (trunk browns)
  T: "#5a3324", t: "#7d4a30", u: "#a2683f", v: "#dba86a",
  // hat band, patch (the hero's scarf reds)
  R: "#6f2b25", r: "#96392f", q: "#b8523f",
  // scarecrow: shirt shadow/base/light · burlap shadow/base/light
  H: "#2f4a78", I: "#4a70a8", J: "#7ba0cf", X: "#94713f", x: "#c4a066", Z: "#e6d09c",
  // scarecrow tailcoat: shadow, base, light (a faded plum-black)
  N: "#2b2038", M: "#43354f", P: "#66557a",
  // ember eyes
  e: "#ff8a3a", E: "#ffd23f",
  // bee: stripe, yellow shade/base/light, eye glow
  n: "#3a2018", p: "#c07f1e", o: "#f0b63a", O: "#f8dc6a", g: "#e2483a", G: "#ff9a6a",
  // wings, stinger
  m: "#a9cbe8", w: "#d9ecfb", S: "#f1f3f7", s: "#b4b8c4",
  // crow: feather shadow, base, sheen, sheen glint (blue-violet blacks)
  d: "#16132a", h: "#272446", i: "#3f4590", j: "#7482dc",
})

// ---------------------------------------------------------------------------------------------
// key-buffer rasteriser (the hero's): frames are composed here, pxl only gets the finished grid
// ---------------------------------------------------------------------------------------------
class Buf {
  constructor(w, h) { this.w = w; this.h = h; this.d = Array.from({ length: h }, () => Array(w).fill(".")) }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? "." : this.d[y][x] }
  set(x, y, k) { x = Math.round(x); y = Math.round(y); if (k !== "." && x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y][x] = k }
  clear(x, y) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y][x] = "." }
  rect(x, y, w, h, k) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, k) }
  grid(x, y, g) { g.forEach((row, j) => { for (let i = 0; i < row.length; i++) this.set(x + i, y + j, row[i]) }) }
  line(x0, y0, x1, y1, k) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1)
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1
    let err = dx - dy
    for (;;) {
      this.set(x0, y0, k)
      if (x0 === x1 && y0 === y1) break
      const e2 = 2 * err
      if (e2 > -dy) { err -= dy; x0 += sx }
      if (e2 < dx) { err += dx; y0 += sy }
    }
  }
  // filled disc around a (sub-pixel) centre; k may be a function (x, y) => key
  disc(cx, cy, r, k) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) this.set(x, y, typeof k === "function" ? k(x, y) : k)
    }
  }
  // filled polygon, sampled at pixel centres; pts = [[x, y], ...]
  poly(pts, k) {
    const ys = pts.map((p) => p[1]), xs = pts.map((p) => p[0])
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        let inside = false
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j]
          if ((yi > y + 0.5) !== (yj > y + 0.5) && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) inside = !inside
        }
        if (inside) this.set(x, y, k)
      }
    }
  }
  // put another buffer on top; where it covers existing pixels it gets a soft inner outline
  over(src, halo = "K") {
    const { w, h } = this
    if (halo) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (src.d[y][x] === ".") continue
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (src.get(x + ax, y + ay) === "." && this.get(x + ax, y + ay) !== ".") this.set(x + ax, y + ay, halo)
        }
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (src.d[y][x] !== ".") this.d[y][x] = src.d[y][x]
    return this
  }
  outline(k = "k") {
    const add = []
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.d[y][x] !== ".") continue
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.get(x + ax, y + ay) !== ".") { add.push([x, y]); break }
    }
    for (const [x, y] of add) this.d[y][x] = k
    return this
  }
  str() { return this.d.map((r) => r.join("")).join("\n") }
}
// tiny deterministic hash (0..1) for textures that must not change between frames
const hash = (a, b) => { let t = (a * 374761393 + b * 668265263) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
const lerp = (a, b, k) => a + (b - a) * k
const rad = (d) => (d * Math.PI) / 180

const META = { px: 2.2 / 32, sprites: {} }
function register(name, cell, anchor, pivot, anims, extra = {}) {
  META.sprites[name] = { cell, anchor, pivot, anims, ...extra }
}
const emit = (name, b) => sprite(name, { w: b.w, h: b.h }, b.str())
const strip = (name, list, w, h) => sprite(name, { w: w * list.length, h }, ...list.map((n, i) => stamp(n, i * w, 0)))

// =============================================================================================
// SLIMES – a jelly dome with a leaf sprout, no face. The pose is just width, height and a skew.
//   w, h: body size in px · skew: the top leans this many px (- = towards the hero, screen-left)
//   sway: sprout variant · drops: flying droplets [[dx, dy], ...] from the body centre
// =============================================================================================
function drawSlime(P, s) {
  const { W, H, GY, CX, small } = P
  const [kd, kb, kl] = P.keys
  const { w, h, skew = 0, sway = 0, drops = [] } = s
  const b = new Buf(W, H)
  const rowOf = (j) => {
    const t = (j + 0.5) / h
    let f = Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.4)))
    if (j === 0) f *= small ? 0.84 : 0.88 // the underside tucks in
    else if (j === 1 && !small) f *= 0.96
    const hw = Math.max(1, Math.round((w / 2) * f))
    const sh = Math.round(skew * t * t)
    return [CX - hw + sh, CX + hw - 1 + sh]
  }
  for (let j = 0; j < h; j++) {
    const [x0, x1] = rowOf(j), t = (j + 0.5) / h
    for (let x = x0; x <= x1; x++) {
      const u = x1 > x0 ? ((x - x0) / (x1 - x0)) * 2 - 1 : 0
      const d = u * 0.62 - (t - 0.5) * 1.0
      let k = d > 0.52 ? kd : d < -0.6 ? kl : kb
      if (j === 0) k = kd
      // light coming through the jelly: a bright rim low on the shadow side
      if (k === kd && x === x1 - 1 && j >= 2 && t < 0.5) k = kb
      b.set(x, GY - j, k)
    }
  }
  // gloss: a slanted white glint on the top-left, and a dot below it
  const jg = Math.round(h * 0.68)
  const [gx0, gx1] = rowOf(jg)
  const gx = Math.round(lerp(gx0, gx1, 0.24)), gy = GY - jg
  if (small) {
    b.set(gx, gy, "W"); b.set(gx + 1, gy - 1, "W")
    if (h >= 8) b.set(gx - 1, gy + 2, "V")
  } else {
    b.set(gx, gy, "W"); b.set(gx + 1, gy, "W"); b.set(gx + 1, gy - 1, "W"); b.set(gx + 2, gy - 1, "W")
    if (h >= 11) { b.set(gx - 1, gy + 2, "W"); b.set(gx - 2, gy + 4, "V") }
    // two bubbles inside
    const [bx0, bx1] = rowOf(Math.round(h * 0.3))
    b.set(Math.round(lerp(bx0, bx1, 0.62)), GY - Math.round(h * 0.3), kl)
    if (h >= 12) { const [cx0, cx1] = rowOf(Math.round(h * 0.52)); b.set(Math.round(lerp(cx0, cx1, 0.72)), GY - Math.round(h * 0.52), kl) }
  }
  // sprout
  const sx = CX + Math.round(skew), y0 = GY - h
  if (small) {
    const dl = sway ? 1 : 0
    b.set(sx, y0, "f"); b.set(sx, y0 - 1, "f")
    b.set(sx - 1, y0 - 2, "l"); b.set(sx - 2, y0 - 2, "l"); b.set(sx - 3, y0 - 1 + dl, "f")
    b.set(sx + 1, y0 - 2, "L"); b.set(sx + 2, y0 - 3 + dl, "L")
  } else {
    const dl = sway === 1 ? 1 : 0, dr = sway === 2 ? 1 : 0
    b.set(sx, y0, "f"); b.set(sx, y0 - 1, "f"); b.set(sx, y0 - 2, "f")
    // left leaf: long, arching over; right leaf: short and perky
    for (const [x, y, k] of [[-1, -3, "l"], [-2, -4, "l"], [-3, -4, "l"], [-4, -4, "l"], [-2, -3, "f"], [-3, -3, "f"]]) b.set(sx + x, y0 + y, k)
    b.set(sx - 5, y0 - 3 + dl, "l"); b.set(sx - 4, y0 - 3, dl ? "l" : "f"); if (dl) b.set(sx - 6, y0 - 2, "f")
    for (const [x, y, k] of [[1, -3, "L"], [2, -4, "L"], [3, -5, "L"], [3, -4, "l"]]) b.set(sx + x, y0 + y + (x > 1 ? dr : 0), k)
    b.set(sx + 4, y0 - 5 + dr * 2, "L")
  }
  for (const [dx, dy] of drops) {
    const x = CX + dx, y = GY - Math.round(h / 2) + dy
    b.set(x, y, kb); if (!small) { b.set(x + 1, y, kb); b.set(x, y - 1, kl) }
  }
  return b.outline("k")
}

const SLIME = { W: 44, H: 32, GY: 28, CX: 22, keys: ["A", "B", "C"], small: false }
const SLIME_POSES = {
  idle_0: { w: 24, h: 16 },
  idle_1: { w: 25, h: 15, sway: 1 },
  idle_2: { w: 26, h: 14, sway: 1 },
  crouch: { w: 30, h: 10, sway: 2 },
  rise: { w: 19, h: 21 },
  land: { w: 32, h: 8, sway: 2, drops: [[-19, -1], [19, 0], [-15, -6]] },
  lean: { w: 25, h: 15, skew: 5 },
  lunge: { w: 30, h: 13, skew: -8, sway: 2 },
  hurt: { w: 27, h: 12, skew: 5, sway: 1, drops: [[-17, -5], [-13, -10], [16, -8]] },
}
const SLIMELET = { W: 30, H: 22, GY: 18, CX: 15, keys: ["a", "b", "c"], small: true }
const SLIMELET_POSES = {
  idle_0: { w: 15, h: 10 },
  idle_1: { w: 16, h: 9, sway: 1 },
  idle_2: { w: 17, h: 8, sway: 1 },
  crouch: { w: 19, h: 6, sway: 1 },
  rise: { w: 12, h: 13 },
  land: { w: 20, h: 5, sway: 1, drops: [[-12, 0], [12, 0]] },
  lean: { w: 16, h: 9, skew: 3 },
  lunge: { w: 19, h: 8, skew: -5 },
  hurt: { w: 17, h: 8, skew: 3, sway: 1, drops: [[-11, -3], [10, -5]] },
}
const SLIME_ANIMS = {
  idle: { frames: ["idle_0", "idle_1", "idle_2", "idle_1"], ms: [320, 180, 320, 180], loop: true },
}
for (const [name, P, poses] of [["slime", SLIME, SLIME_POSES], ["slimelet", SLIMELET, SLIMELET_POSES]]) {
  for (const [n, s] of Object.entries(poses)) emit(`${name}_${n}`, drawSlime(P, s))
  register(name, [P.W, P.H], [P.W / 2, P.GY + 2], [P.W / 2, P.GY - 5], SLIME_ANIMS)
  strip(`zz_${name}`, Object.keys(poses).map((n) => `${name}_${n}`), P.W, P.H)
}

// =============================================================================================
// BUZZLET – a wasp: wedge head with a slanted visor eye, thin waist, striped abdomen, long stinger.
//   pose: 'fly' (abdomen trails behind) | 'aim' (abdomen curled under, stinger at the hero)
//   wing: 0 up · 1 mid · 2 down    sting: false = the stinger has just been shot
// =============================================================================================
const BEE = { W: 36, H: 36 }
const BEE_HEAD = [
  "...ooOo.",
  "..oOOooo",
  ".oOooonn",
  ".oonnngn",
  "onngGnpp",
  "oonnoopp",
  ".opppp..",
  "..pp....",
]
const BEE_HEAD_HURT = [
  "...ooOo.",
  "..oOOooo",
  ".oOooooo",
  ".onoonoo",
  "oonnnnpp",
  "oonoonpp",
  ".opppp..",
  "..pp....",
]
function drawBee(s) {
  const { pose = "fly", wing = 0, sting = true, hurt = false } = s
  const b = new Buf(BEE.W, BEE.H)
  const tx = 19, ty = 17 // thorax centre

  // wings: a narrow blade from the shoulder
  const blade = (buf, bx, by, deg, len, key, edge) => {
    const a = rad(deg), dx = Math.cos(a), dy = -Math.sin(a), nx = -dy, ny = dx
    const m = [bx + dx * len * 0.62, by + dy * len * 0.62], tip = [bx + dx * len, by + dy * len]
    buf.poly([[bx, by], [m[0] + nx * 2.6, m[1] + ny * 2.6], tip, [m[0] - nx * 2.6, m[1] - ny * 2.6]], key)
    buf.line(bx + dx * 2, by + dy * 2, m[0] - nx * 2 + dx * 2, m[1] - ny * 2 + dy * 2, edge)
  }
  const WING = hurt ? [100, -8] : [[74, 96], [38, 58], [4, 20]][wing]
  const far = new Buf(BEE.W, BEE.H)
  blade(far, tx + 2, ty - 3, WING[1], 12, "m", "w")
  b.over(far, null)

  // abdomen: discs along a curve; the stripes follow the curve
  const path = pose === "aim" ? [[22, 19], [29, 28], [15, 28]] : hurt ? [[22, 19], [26, 21], [26, 29]] : [[22, 18], [28, 18], [32, 24]]
  const at = (u) => {
    const [p0, p1, p2] = path, v = 1 - u
    return [v * v * p0[0] + 2 * v * u * p1[0] + u * u * p2[0], v * v * p0[1] + 2 * v * u * p1[1] + u * u * p2[1]]
  }
  const abd = new Buf(BEE.W, BEE.H)
  for (let u = 0; u <= 1.0001; u += 0.02) {
    const [cx, cy] = at(u)
    const r = u < 0.35 ? lerp(2.2, 3.9, u / 0.35) : lerp(3.9, 0.9, (u - 0.35) / 0.65)
    const dark = Math.floor(u * 5.6 + 0.35) % 2 === 1
    abd.disc(cx, cy, r, (x, y) => {
      const low = y - cy > r * 0.3, high = y - cy < -r * 0.45 && x <= cx
      return dark ? (high ? "T" : "n") : low ? "p" : high ? "O" : "o"
    })
  }
  if (sting) {
    const [ex, ey] = at(1), [qx, qy] = at(0.9)
    const l = Math.hypot(ex - qx, ey - qy) || 1, dx = (ex - qx) / l, dy = (ey - qy) / l
    abd.line(ex + dx, ey + dy, ex + dx * 5, ey + dy * 5, "S")
    abd.set(ex + dx, ey + dy, "s")
  }
  b.over(abd, null)

  // thorax: dark and fuzzy, with a yellow ruff behind the head
  const th = new Buf(BEE.W, BEE.H)
  th.disc(tx, ty + 0.5, 4.3, (x, y) => (x - tx + (y - ty) < -3 ? "t" : x - tx + (y - ty) > 4 ? "n" : "T"))
  th.rect(tx - 4, ty - 2, 1, 6, "o"); th.set(tx - 4, ty + 3, "p"); th.set(tx - 3, ty - 3, "o"); th.set(tx - 3, ty + 4, "p")
  b.over(th, "K")

  // head
  const hd = new Buf(BEE.W, BEE.H)
  hd.grid(7, 13, hurt ? BEE_HEAD_HURT : BEE_HEAD)
  b.over(hd, "K")

  // near wing
  const near = new Buf(BEE.W, BEE.H)
  blade(near, tx, ty - 3, WING[0], 13, "w", "W")
  b.over(near, "m")

  b.outline("k")
  // thin parts are outline-coloured lines, added after the outline so they stay 1 px wide
  const thin = (pts) => { for (let i = 1; i < pts.length; i++) b.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], "k") }
  // antennae: swept back and kinked
  if (hurt) { thin([[11, 12], [12, 9], [15, 8]]); thin([[13, 12], [15, 10], [18, 10]]) }
  else { thin([[10, 12], [8, 9], [5, 8]]); thin([[13, 12], [11, 8], [8, 6]]) }
  // legs
  if (pose === "aim") { thin([[16, 22], [13, 24], [11, 23]]); thin([[18, 22], [16, 25], [14, 25]]) }
  else if (hurt) { thin([[16, 22], [13, 25]]); thin([[19, 22], [18, 26]]); thin([[21, 22], [23, 25]]) }
  else { thin([[16, 22], [14, 25], [13, 25]]); thin([[19, 23], [18, 26], [17, 26]]); thin([[21, 22], [22, 25], [21, 26]]) }
  // mandibles
  b.set(8, 21, "k"); b.set(7, 22, "k"); b.set(10, 22, "k")
  return b
}
const BEE_FRAMES = { hurt: { hurt: true }, }
for (let i = 0; i < 3; i++) {
  BEE_FRAMES[`fly_${i}`] = { wing: i }
  BEE_FRAMES[`aim_${i}`] = { pose: "aim", wing: i }
  BEE_FRAMES[`shot_${i}`] = { pose: "aim", wing: i, sting: false }
}
for (const [n, s] of Object.entries(BEE_FRAMES)) emit(`bee_${n}`, drawBee(s))
// the stinger as a projectile: points left
emit("bee_sting", (() => { const b = new Buf(12, 5); b.rect(2, 2, 7, 1, "S"); b.set(8, 2, "s"); b.set(9, 2, "s"); b.outline("k"); return b })())
const buzz = (p) => ({ frames: [`${p}_0`, `${p}_1`, `${p}_2`, `${p}_1`], ms: [34, 34, 34, 34], loop: true })
register("bee", [BEE.W, BEE.H], [BEE.W / 2, BEE.H / 2], [BEE.W / 2, BEE.H / 2], { fly: buzz("fly"), aim: buzz("aim"), shot: buzz("shot") })
register("bee_sting", [12, 5], [6, 2.5], [6, 2.5], {}, { frame: "bee_sting" })
strip("zz_bee", ["fly_0", "fly_1", "fly_2", "aim_0", "aim_1", "shot_2", "hurt"].map((n) => `bee_${n}`), BEE.W, BEE.H)

// =============================================================================================
// CROW – the Scarecrow's Crow Call: side view, facing screen-RIGHT (the runtime mirrors it).
// Hand-drawn layers: the body (shared by the flap frames), a near wing per frame on top of it and
// the same wing again in shadow, a little further forward, as the far wing. The outline is added.
//   fly_0 wings up · fly_1 level, swept back · fly_2 down · dive: wings tucked, beak leading
// =============================================================================================
const CROW = { W: 24, H: 22 }
const CROW_BODY = [ // from row 6
  "...............hhh......",
  "..............hihhh.....",
  ".............hhhEhhoo...",
  ".............hhhhWhooo..",
  "........hhhhhhhhhhhpp...",
  ".dhhhhhhhhhhhhhhhhd.....",
  "ddddhhhhhhhhhhhhhd......",
  ".ddddddhhhhhhhhdd.......",
  ".......ddddddddd........",
  "..........p.p...........",
]
const CROW_WINGS = [
  { y: 1, far: [3, 0], g: [ // up
    "....h.h.h...",
    "....h.h.hi..",
    "....hhhhhi..",
    "....dhhhhhi.",
    ".....dhhhhi.",
    ".....dhhhhii",
    "......dhhhhi",
    "......dhhhhi",
    ".......dhhhi",
    ".......dhhji",
    "........ddh.",
  ] },
  { y: 6, far: null, g: [ // level: swept back over the tail
    ".hhh............",
    "hhhhhhhh........",
    ".hhhhhiiihh.....",
    "...ddhhhhiiihh..",
    "......dddhhhjh..",
    ".........dddd...",
  ] },
  { y: 11, far: [3, -1], g: [ // down
    ".........hji.",
    "........dhhi.",
    "........dhhi.",
    ".......dhhhi.",
    ".......dhhhi.",
    "......dhhhhi.",
    "......dhhhh..",
    ".....hhhhhh..",
    ".....h.h.h...",
    ".....h.h.h...",
  ] },
]
const CROW_DIVE = [ // from row 3: nose-down, the folded wings' tips trail above the tail
  ".hh.....................",
  "hhhh....hh..............",
  ".hhhhhhhhiih............",
  "...hhhhhhhiih...........",
  "......dhhhhiih..........",
  "d........dhhhih.........",
  "ddd....hhhdhhjh.........",
  ".ddddhhhhhhhhhhh.hhh....",
  "..ddddhhhhhhhhhhhhihh...",
  ".....dddhhhhhhhhhhEhh...",
  "........dddhhhhhhhhWhoo.",
  "...........dddd.hhhhooo.",
  ".................hhdppo.",
  "......................o.",
]
function drawCrow(s) {
  const b = new Buf(CROW.W, CROW.H)
  if (s.dive) { b.grid(0, 3, CROW_DIVE); return b.outline("k") }
  const wg = CROW_WINGS[s.wing]
  if (wg.far) b.grid(wg.far[0], wg.y + wg.far[1], wg.g.map((r) => r.replace(/[^.]/g, "d")))
  b.grid(0, 6, CROW_BODY)
  const near = new Buf(CROW.W, CROW.H)
  near.grid(0, wg.y, wg.g)
  b.over(near, "d")
  return b.outline("k")
}
const CROW_FRAMES = { fly_0: { wing: 0 }, fly_1: { wing: 1 }, fly_2: { wing: 2 }, dive: { dive: true } }
for (const [n, s] of Object.entries(CROW_FRAMES)) emit(`crow_${n}`, drawCrow(s))
register("crow", [CROW.W, CROW.H], [CROW.W / 2, CROW.H / 2], [CROW.W / 2, CROW.H / 2], {
  fly: { frames: ["fly_0", "fly_1", "fly_2", "fly_1"], ms: [90, 90, 90, 90], loop: true },
  dive: { frames: ["dive"], ms: [90], loop: false },
})
strip("zz_crow", Object.keys(CROW_FRAMES).map((n) => `crow_${n}`), CROW.W, CROW.H)
// the crow enlarged on grass, for a look at the frames
scene("zz_crow_preview", { w: 4 * 28 + 4, h: 30, bg: "#6fbf5a" }, ...Object.keys(CROW_FRAMES).map((n, i) => stamp(`crow_${n}`, 4 + i * 28, 4)))

// =============================================================================================
// SCARECROW (the sprite is still called "haystack") – a lanky, shabby gentleman of the fields: a stitched
// burlap-sack head under a slouched farmer's hat, a tattered dark tailcoat hung on a cross bar, stuffed
// white work gloves, straw at collar, cuffs and hem, all perched on ONE long wooden pole (he hops on it).
//   skew: the top leans (px, - = towards the hero) · drop: he sags on the pole (px)
//   near / far: arm as [[elbow dx, dy], [hand dx, dy]] from the shoulder (near = screen-left, far = screen-right)
//   his own RIGHT arm is always drawn behind the body and his LEFT arm in front, seen from the front or from behind
//   swap: built mirrored-handed, for frames that are flipped afterwards (flipX) so the rule still holds
//   face: false = seen from behind · hat: [dx, dy] offset · eyes: 'shut' · smear: [cx, cy, r, a0, a1]
//   flare: the coat tails fly out (px) · sway: the tails swing sideways (px)
//   spin: [[a0, a1, cy, rx], ...] speed streaks of the whirl (180..360 = in front)
// =============================================================================================
const HAY = { W: 64, H: 72, GY: 68, CX: 32 }
const HAY_ROWS = 24, HAY_WAIST = 9
// the torn hem: how many rows are missing at the bottom of each coat column (from the coat's centre line)
const HAY_TEAR = { "-9": 6, "-8": 3, "-7": 1, "-6": 0, "-5": 2, "-4": 0, "-3": 3, "-2": 5, "-1": 8, 0: 9, 1: 8, 2: 6, 3: 3, 4: 1, 5: 0, 6: 3, 7: 1, 8: 3, 9: 6, 10: 8 }
function scarecrow(s, o = {}) {
  const { W, H, GY, CX } = HAY
  const { drop: d = 0, face = true, hat = [0, 0], eyes = "open", flare = 0, sway = 0 } = s
  const poleEnd = o.pole ?? GY
  const b = new Buf(W, H)
  const hx = CX - 1, hy = 17 + d // head centre (he looks at the hero: a little left of the pole)
  const shY = 27 + d, y0 = 25 + d // shoulder row · coat top
  const ROWS = HAY_ROWS, WAIST = HAY_WAIST

  // the pole: three tones, grain nicks, a knot, a rope splice, wedged into the ground
  const pl = new Buf(W, H)
  for (let y = y0 - 1; y <= poleEnd; y++) {
    pl.set(CX - 1, y, y % 7 === 6 ? "t" : "u"); pl.set(CX, y, y % 7 === 3 || y % 7 === 4 ? "T" : "t"); pl.set(CX + 1, y, "T")
  }
  if (poleEnd === GY) {
    pl.set(CX, GY - 5, "K"); pl.set(CX - 1, GY - 5, "t") // knot
    pl.set(CX - 1, GY - 15, "t"); pl.set(CX - 1, GY - 14, "K"); pl.set(CX, GY - 13, "K") // a split in the wood
    for (const y of [GY - 10, GY - 9]) { pl.set(CX - 1, y, "v"); pl.set(CX, y, y === GY - 10 ? "v" : "u"); pl.set(CX + 1, y, "u") } // splice
    pl.set(CX - 2, GY - 9, "v")
    pl.set(CX - 2, GY, "t"); pl.set(CX + 2, GY, "T")
  } else { pl.set(CX, poleEnd + 1, "t"); pl.set(CX - 1, poleEnd + 1, "u") }
  b.over(pl, null)

  // arms: a coat sleeve on the cross bar with the torn cloth hanging off it, tied at the cuff,
  // a wisp of straw and a floppy stuffed glove
  const arm = (side, def, dark) => {
    const a = new Buf(W, H)
    const sx = CX + side * 6, sy = shY
    const pts = [[sx, sy], [sx + def[0][0], sy + def[0][1]], [sx + def[1][0], sy + def[1][1]]]
    const top = dark ? "M" : "P", mid = dark ? "N" : "M"
    const at = (g) => g < 0.5 ? [lerp(pts[0][0], pts[1][0], g * 2), lerp(pts[0][1], pts[1][1], g * 2)] : [lerp(pts[1][0], pts[2][0], g * 2 - 1), lerp(pts[1][1], pts[2][1], g * 2 - 1)]
    // the hanging sleeve: longest near the cuff, ragged
    for (let g = 0.3; g <= 0.76; g += 0.02) {
      const [x, y] = at(g), xi = Math.round(x)
      const len = Math.round(lerp(1, 5, (g - 0.3) / 0.46)) - (Math.abs(xi - sx) % 3 === 1 ? 2 : 0)
      for (let j = 0; j < len; j++) a.set(xi, Math.round(y) + 2 + j, j === len - 1 ? "N" : mid)
    }
    for (let g = 0; g <= 1.0001; g += 0.02) {
      const [x, y] = at(g), r = lerp(2.2, 1.5, g)
      a.disc(x, y, r, (px, py) => {
        if (g > 0.9) return py > y + 0.4 ? "Y" : "y"
        if (g > 0.8) return py > y + 0.4 ? "u" : "v"
        return py < y - 0.6 ? top : py > y + 0.6 ? "N" : mid
      })
    }
    const l = Math.hypot(pts[2][0] - pts[1][0], pts[2][1] - pts[1][1]) || 1
    const dx = (pts[2][0] - pts[1][0]) / l, dy = (pts[2][1] - pts[1][1]) / l
    const hxp = pts[2][0], hyp = pts[2][1]
    // straw sticking out of the cuff
    a.line(hxp, hyp, hxp - dy * 2.6 + dx, hyp + dx * 2.6 + dy, "Y"); a.line(hxp, hyp, hxp + dy * 2.6 + dx, hyp - dx * 2.6 + dy, "z")
    // the glove: a palm and three limp fingers
    const gx = hxp + dx * 2.6, gy = hyp + dy * 2.6
    for (const [ang, len, k] of [[-0.75, 4.2, "S"], [0, 4.8, dark ? "s" : "S"], [0.75, 4.2, "s"]]) {
      const c = Math.cos(ang), n = Math.sin(ang)
      a.line(gx, gy, gx + (dx * c - dy * n) * len, gy + (dx * n + dy * c) * len, k)
    }
    a.disc(gx, gy, 1.9, (px, py) => (py > gy + 0.5 || (dark && px > gx) ? "s" : "S"))
    return a
  }
  const nearDef = s.near || [[-6, 0], [-13, 1]], farDef = s.far || [[6, 0], [13, 1]]
  // from the front his right arm is on screen-left, from behind on screen-right
  const backSide = (face ? -1 : 1) * (s.swap ? -1 : 1)
  const backArm = arm(backSide, backSide < 0 ? nearDef : farDef, true), frontArm = arm(-backSide, backSide < 0 ? farDef : nearDef, false)
  b.over(backArm, null)

  // tailcoat: square shoulders, nipped at the rope belt, two long tails with a vent, torn at the hem
  const ct = new Buf(W, H)
  const tk = (i) => (i <= WAIST ? 0 : (i - WAIST) / (ROWS - 1 - WAIST))
  const hwAt = (i) => (i < 1 ? 5.5 : i <= 2 ? 6.5 : i <= WAIST ? lerp(6.5, 5, (i - 2) / (WAIST - 2)) : lerp(5, 8.5, Math.pow(tk(i), 0.8)) + flare * tk(i))
  const shAt = (i) => Math.round(sway * Math.pow(tk(i), 1.5))
  for (let i = 0; i < ROWS; i++) {
    const hw = hwAt(i), sft = shAt(i), vent = i > WAIST + 1 ? (i - WAIST - 1) * 0.3 - 0.4 : -1
    const x0 = Math.round(CX - hw), x1 = Math.round(CX + hw) - 1
    for (let x = x0; x <= x1; x++) {
      const c = x - CX, u = ((x - x0) / (x1 - x0)) * 2 - 1
      // the tear table is stretched with the flare so the rags stay the same rags
      const tc = Math.round((c / hw) * 8.5)
      if (i >= ROWS - (HAY_TEAR[tc] ?? 0)) continue
      if (Math.abs(c + 0.5) <= vent + 0.5) continue
      let k = u > 0.45 ? "N" : u < -0.62 ? "P" : "M"
      if (i > WAIST + 2) { // folds of the skirt
        const fc = c / hw
        if (Math.abs(fc + 0.42) < 0.07 || Math.abs(fc - 0.3) < 0.07) k = "N"
        else if (Math.abs(fc + 0.56) < 0.07 && i > WAIST + 4) k = "P"
      }
      if (vent >= 0 && Math.abs(c + 0.5) <= vent + 1.5) k = "N" // the turned-in edges of the vent
      // seen from the front the coat is cut away at the waist: below it only the two long tails hang,
      // each lit on its left half and in shadow on its right
      if (face && i > WAIST + 3) {
        const fc = c / hw
        k = i === WAIST + 4 ? "N" : fc < -0.8 ? "P" : fc < -0.45 ? "M" : fc < 0.15 ? "N" : fc < 0.55 ? "M" : "N"
      }
      ct.set(x + sft, y0 + i, k)
    }
  }
  // straw stuffing falling out under the tails
  for (const [c, n] of [[-6, 2], [-3, 1], [5, 2]]) {
    const i = ROWS - 1, hw = hwAt(i), x = CX + Math.round((c / 8.5) * hw) + shAt(i)
    const tcut = HAY_TEAR[c] ?? 0
    for (let j = 0; j < n; j++) ct.set(x, y0 + ROWS - tcut + j, j === n - 1 ? "Y" : c < 0 ? "z" : "y")
  }
  if (face) {
    // the open front: an old sacking shirt between the lapels, a straw ruff at the collar
    for (let i = 1; i <= 6; i++) {
      const vw = 3.4 - i * 0.55
      for (let x = hx - 4; x <= hx + 4; x++) {
        const dd = Math.abs(x - hx)
        if (dd <= vw) ct.set(x, y0 + i, x < hx ? "Z" : x > hx ? "X" : "x")
        else if (dd <= vw + 1) ct.set(x, y0 + i, x < hx ? "P" : "M") // lapel
      }
    }
    ct.set(hx, y0 + 3, "K"); ct.set(hx, y0 + 5, "K") // shirt stitches
    for (let x = hx - 4; x <= hx + 4; x++) ct.set(x, y0, (x - hx) & 1 ? "y" : "z")
    ct.set(hx - 3, y0 + 1, "y"); ct.set(hx + 3, y0 + 1, "Y"); ct.set(hx - 5, y0, "Y")
    ct.set(hx, y0 + 7, "y") // a brass button
    // rope belt with a knot and a dangling end
    for (let x = CX - 5; x <= CX + 4; x++) ct.set(x, y0 + WAIST, (x & 1) ? "v" : "u")
    ct.rect(CX - 3, y0 + WAIST, 2, 2, "v"); ct.set(CX - 2, y0 + WAIST + 1, "u"); ct.set(CX - 3, y0 + WAIST + 2, "u"); ct.set(CX - 3, y0 + WAIST + 3, "v")
    // patches, stitched on: a red one on his left tail, a burlap one on his right
    const s1 = shAt(15), s2 = shAt(17)
    const px = CX + 3 + s1, py = y0 + 14
    ct.rect(px, py, 3, 3, "r"); ct.rect(px, py, 3, 1, "q"); ct.rect(px + 2, py + 1, 1, 2, "R")
    ct.set(px - 1, py + 1, "P"); ct.set(px + 1, py + 3, "P"); ct.set(px + 3, py, "P")
    const bx2 = CX - 7 + s2, by2 = y0 + 16
    ct.rect(bx2, by2, 3, 3, "x"); ct.set(bx2, by2, "Z"); ct.rect(bx2, by2 + 2, 3, 1, "X")
    ct.set(bx2 + 3, by2 + 1, "P"); ct.set(bx2 + 1, by2 - 1, "P")
    // a mended rip: a row of stitches up the left tail
    for (let j = 0; j < 3; j++) ct.set(CX + 6 + shAt(21 - j * 2), y0 + 21 - j * 2, "P")
  } else {
    // from behind: yoke seam, back seam, two waist buttons, and the pole up his back lashed on with rope
    for (let x = CX - 5; x <= CX + 4; x++) ct.set(x, y0 + 3, "N")
    ct.set(CX - 3, y0 + WAIST, "y"); ct.set(CX + 2, y0 + WAIST, "y")
    for (let y = y0; y < y0 + WAIST + 2; y++) { ct.set(CX - 1, y, "u"); ct.set(CX, y, "t"); ct.set(CX + 1, y, "T") }
    for (const y of [y0 + 2, y0 + 7]) { ct.rect(CX - 3, y, 6, 1, "v"); ct.set(CX + 2, y, "u"); ct.set(CX - 2, y + 1, "u"); ct.set(CX + 1, y + 1, "u") }
    const bx2 = CX + 4 + shAt(17), by2 = y0 + 16
    ct.rect(bx2, by2, 3, 3, "x"); ct.set(bx2, by2, "Z"); ct.rect(bx2, by2 + 2, 3, 1, "X"); ct.set(bx2 - 1, by2 + 1, "P")
  }
  b.over(ct, "K")

  // head: a burlap sack tied at the neck, with a mended patch
  const hd = new Buf(W, H)
  for (let y = hy - 7; y <= hy + 7; y++) for (let x = hx - 7; x <= hx + 7; x++) {
    if (((x - hx) / 6.4) ** 2 + ((y - hy) / 6.2) ** 2 > 1) continue
    const v = (x - hx) * 0.6 + (y - hy) * 0.8
    hd.set(x, y, v > 3.4 ? "X" : v < -4.2 ? "Z" : "x")
  }
  hd.rect(hx - 3, hy + 6, 7, 1, "v"); hd.set(hx + 2, hy + 6, "u"); hd.set(hx + 3, hy + 6, "t") // the neck rope
  hd.rect(hx - 2, hy + 7, 5, 1, "X") // the gathered end of the sack
  for (const [x, y, k] of [[-7, -3, "y"], [-7, -2, "z"], [-7, -1, "Y"], [-8, -2, "y"], [7, -3, "y"], [7, -2, "Y"], [7, -1, "Y"], [8, -3, "y"], [8, -1, "Y"]]) hd.set(hx + x, hy + y, k) // straw hair
  if (face) {
    for (let y = hy - 3; y <= hy + 3; y += 2) hd.set(hx + 5, y, "K") // side seam
    hd.rect(hx + 2, hy + 2, 3, 3, "X"); hd.set(hx + 1, hy + 3, "K"); hd.set(hx + 3, hy + 1, "K"); hd.set(hx + 3, hy + 5, "K") // patch
    if (eyes === "shut") {
      hd.grid(hx - 5, hy - 3, ["k..", ".k.", "k.."]); hd.grid(hx, hy - 3, ["..k", ".k.", "..k"])
    } else {
      // two equal sewn-on buttons, an ember in each hole
      hd.grid(hx - 5, hy - 3, ["kkk", "kEk", "kkk"]); hd.grid(hx, hy - 3, ["kkk", "kEk", "kkk"])
      hd.set(hx - 6, hy - 4, "K"); hd.set(hx + 3, hy - 4, "K")
    }
    // the stitched grin, corners up
    if (eyes === "shut") hd.grid(hx - 5, hy + 2, ["..kkk..", ".k.k.k.", "k.....k"])
    else hd.grid(hx - 6, hy + 1, ["k.......k", ".k.k.k.k.", ".kkkkkkk.", "..k.k.k.."])
  } else {
    for (let y = hy - 3; y <= hy + 5; y += 2) hd.set(hx, y, "K") // back seam
    hd.rect(hx - 4, hy + 1, 3, 3, "X"); hd.set(hx - 1, hy + 2, "K"); hd.set(hx - 3, hy, "K")
  }
  b.over(hd, "K")

  // hat: a slouched farmer's hat – a wide floppy brim with a bite out of it, a crumpled crown
  // that folds over to the back, a faded red band, a stitched patch
  const hatB = new Buf(W, H)
  const bx = hx + hat[0], by = hy - 6 + hat[1]
  const brimY = (dx) => by + Math.round(-dx * 0.1) + (Math.abs(dx) > 8 ? 1 : 0) + (Math.abs(dx) > 11 ? 1 : 0)
  for (let dx = -12; dx <= 12; dx++) {
    const y = brimY(dx)
    if (dx === 7 || dx === 8) { hatB.set(bx + dx, y + 1, "T"); continue } // the bite
    hatB.set(bx + dx, y, dx < -5 ? "v" : "u"); hatB.set(bx + dx, y + 1, dx > 4 ? "T" : "t")
  }
  hatB.set(bx - 12, brimY(-12) + 2, "t"); hatB.set(bx + 11, brimY(11) + 2, "T"); hatB.set(bx - 9, brimY(-9) + 2, "t") // frayed edge
  const CROWN = [[3.5, 1], [4.5, 1], [5.5, 0], [5.5, 0], [5.5, 0], [5.5, 0]] // [half width, lean] from the top down
  CROWN.forEach(([wide, lean], j) => {
    for (let dx = -Math.ceil(wide - 0.5); dx <= Math.floor(wide); dx++) {
      const y = by - CROWN.length + j + Math.round(-dx * 0.1)
      if (j === 0 && (dx === 0 || dx === 1)) continue // the dent in the top
      const band = j >= 3 && j <= 4
      hatB.set(bx + dx + lean, y, band ? (dx < -2 ? "q" : dx > 2 ? "R" : "r") : dx < -wide + 2 ? "v" : dx > wide - 2 ? "t" : "u")
    }
  })
  hatB.set(bx + 1, by - 5, "t"); hatB.set(bx + 2, by - 5, "T"); hatB.set(bx + 4, by - 6, "T") // creases
  hatB.rect(bx - 3, by - 6, 2, 2, "x"); hatB.set(bx - 4, by - 5, "K"); hatB.set(bx - 1, by - 6, "K") // patch
  hatB.set(bx + 3, by - 1, "T") // a hole
  hatB.set(bx + 5, by - 7, "y"); hatB.set(bx + 6, by - 8, "z") // a straw through the crown
  b.over(hatB, "K"); b.over(frontArm, "K")
  return b
}
function drawHay(s) {
  const { W, H, GY, CX } = HAY
  const { skew = 0, smear = null, straws = [], spin = null } = s
  let b = scarecrow(s)
  if (skew) {
    // the whole pole leans
    const o = new Buf(W, H)
    for (let y = 0; y < H; y++) {
      const sh = Math.round(skew * Math.pow(Math.max(0, (GY - y) / (GY - 8)), 1.3))
      for (let x = 0; x < W; x++) o.set(x + sh, y, b.d[y][x])
    }
    b = o
  }
  for (const [x, y, dx, dy] of straws) b.line(x, y, x + dx, y + dy, "y")
  b.outline("k")
  if (spin) {
    // speed streaks round the cross bar and the tails
    for (const [a0, a1, cy = 28, rx = 27] of spin) for (let a = a0; a <= a1; a += 1.2) {
      const k = (a - a0) / (a1 - a0)
      const x = Math.round(CX + Math.cos(rad(a)) * rx), y = Math.round(cy - Math.sin(rad(a)) * 3.5)
      if (b.get(x, y) === ".") b.set(x, y, k > 0.25 && k < 0.8 ? "W" : "z")
    }
  }
  if (smear) {
    // the swing's trail: a crescent drawn over the finished frame
    const [cx, cy, r, a0, a1] = smear
    for (let a = a0; a <= a1; a += 1.2) {
      const k = (a - a0) / (a1 - a0), c = Math.cos(rad(a)), n = -Math.sin(rad(a))
      const wide = 2.4 * Math.sin(Math.PI * Math.min(1, k * 1.15))
      for (let d = -wide; d <= wide; d += 0.5) {
        const x = Math.round(cx + c * (r + d)), y = Math.round(cy + n * (r + d))
        if (b.get(x, y) === "." || b.get(x, y) === "k") b.set(x, y, Math.abs(d) < wide * 0.45 ? "W" : "z")
      }
    }
  }
  for (let y = GY + 2; y < H; y++) for (let x = 0; x < W; x++) b.d[y][x] = "."
  if (s.flipX) for (const row of b.d) row.reverse()
  return b
}

// the Tumble Roll: he pulls his pole out of the ground and cartwheels, tails flying.
// `deg` turns him (anticlockwise, he rolls left). The wheel's hub is the middle of hat-tip..pole-tip.
function drawHayBall(deg) {
  const { W, H, GY } = HAY
  const POLE = 52, TOP = 3
  const src = scarecrow({ near: [[-5, 0], [-10, 1]], far: [[5, 0], [10, 1]], flare: 1 }, { pole: POLE })
  const b = new Buf(W, H)
  const ca = Math.cos(rad(deg)), sa = Math.sin(rad(deg))
  const R = (POLE + 2 - TOP) / 2, scy = TOP + R, ccy = GY + 1 - R // radius · hub in the source · hub in the cell
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - 32, dy = y + 0.5 - ccy
    const rx = dx * ca - dy * sa, ry = dx * sa + dy * ca
    b.set(x, y, src.get(Math.floor(31.5 + rx), Math.floor(scy + ry)))
  }
  return b.outline("k")
}

const UP = [[-7, -7], [-9, -17]]          // an arm thrown up and back
const HAY_POSES = {
  idle_0: {},
  idle_1: { drop: 1, sway: 1, near: [[-6, 1], [-13, 3]], far: [[6, 1], [13, 3]] },
  lean: { skew: 5, sway: -2, near: [[-6, 1], [-12, 5]], far: [[6, 0], [13, -1]] },               // rocking back before the roll
  whipA_up: { skew: 3, sway: -1, near: UP, far: [[6, 1], [12, 5]] },
  whipA_down: { skew: -4, drop: 1, sway: 2, flare: 1, near: [[-7, 4], [-14, 11]], far: [[6, 0], [12, -3]], smear: [22, 26, 17, 95, 205] },
  whipB_up: { skew: 3, sway: -1, near: [[-6, 1], [-12, 5]], far: [[5, -8], [0, -18]] },
  whipB_down: { skew: -4, drop: 1, sway: 2, flare: 1, near: [[-5, 4], [-8, 10]], far: [[-10, 6], [-25, 6]], smear: [25, 26, 18, 110, 215] },
  whirl_0: { flare: 3, sway: -1, near: [[-7, -1], [-14, -3]], far: [[7, 0], [14, 0]], spin: [[195, 250], [290, 345], [215, 262, 48, 15], [300, 335, 48, 15]] },
  whirl_1: { face: false, flare: 3, sway: 1, near: [[-7, 0], [-14, 0]], far: [[7, -1], [14, -3]], spin: [[205, 262], [300, 350], [200, 245, 48, 15], [285, 325, 48, 15]] },
  whirl_2: { swap: true, flipX: true, flare: 3, sway: 1, near: [[-7, 0], [-14, 0]], far: [[7, -1], [14, -3]], spin: [[195, 250], [290, 345], [215, 262, 48, 15], [300, 335, 48, 15]] },
  whirl_3: { face: false, swap: true, flipX: true, flare: 3, sway: -1, near: [[-7, -1], [-14, -3]], far: [[7, 0], [14, 0]], spin: [[205, 262], [300, 350], [200, 245, 48, 15], [285, 325, 48, 15]] },
  hurt: { skew: 5, drop: 1, sway: -2, flare: 1, eyes: "shut", hat: [3, -2], near: [[-6, -3], [-12, -8]], far: [[6, -3], [12, -9]],
    straws: [[12, 15, -2, -2], [54, 9, 2, -2], [58, 24, 3, 0], [22, 50, -3, 1]] },
}
for (const [n, s] of Object.entries(HAY_POSES)) emit(`haystack_${n}`, drawHay(s))
const ROLL = []
for (let i = 0; i < 8; i++) { emit(`haystack_roll_${i}`, drawHayBall(i * 45)); ROLL.push(`roll_${i}`) }
register("haystack", [HAY.W, HAY.H], [HAY.W / 2, HAY.GY + 2], [HAY.W / 2, HAY.H / 2], {
  idle: { frames: ["idle_0", "idle_1"], ms: [520, 520], loop: true },
  roll: { frames: ROLL, ms: ROLL.map(() => 45), loop: true },
  // spinning on his pole: front, back, front mirrored, back mirrored (the mirrored ones are drawn, so the arm order holds)
  whirl: { frames: ["whirl_0", "whirl_1", "whirl_2", "whirl_3"], ms: [70, 70, 70, 70], loop: true },
})
strip("zz_haystack", ["idle_0", "idle_1", "lean", "whipA_up", "whipA_down", "whipB_up", "whipB_down", "whirl_0", "whirl_1", "whirl_2", "whirl_3", "hurt"].map((n) => `haystack_${n}`), HAY.W, HAY.H)
strip("zz_haystack_roll", ROLL.map((n) => `haystack_${n}`), HAY.W, HAY.H)

// a line-up on grass, next to a hero-sized bar (32 px)
scene("zz_lineup", { w: 236, h: 94, bg: "#7cc45a" },
  rect(4, 56, 3, 32, "k"),
  stamp("slimelet_idle_0", 8, 70), stamp("slime_idle_0", 30, 60), stamp("bee_fly_0", 74, 42), stamp("haystack_idle_0", 100, 18), stamp("haystack_roll_1", 166, 18))

sheet("plains-enemies", ["slime_*", "slimelet_*", "bee_*", "crow_*", "haystack_*"], { pad: 2 })
console.log("@@ENEMYMETA" + JSON.stringify(META))
