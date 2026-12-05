// Red Rumble – The Frost Wyrm, the Snowpeak boss: a long white-and-blue serpent dragon coiled round a
// frozen crag. White scales on the back, blue belly plates, crystal spines along the ridge, a frosted
// white mane, crystal horns and pale glowing eyes. Phase 2 (Blizzard): the eyes flare white, frost
// crystals grow on the mane and horns, and snow whirls round the head.
// ONE view: three-quarter front, facing screen-LEFT. Same pixel scale as the hero (32 px = 2.2 world
// units) and the hero's dark-brown outline. Designed to read at 1:1: about 70 px from the ground to the
// top of the head, so the runtime does not need to scale it.
//
// Drawn in LAYERS (back to front: body, tail, head):
//   body_*   the frozen crag and the coils wrapped round it (ground coil, a climb across the crag, a loop
//            behind it, draped over the peak). Points: neck / tail / peak.
//   tail_*   the tail tip (from the tail root at the right end of the ground coil), pivot = tail root.
//            Drawn in front of the body: the lash sweeps it low across the front. Points: tip.
//   head_*   head + neck, pivot = base of the neck (the body's neck point). Points: mouth / eye.
//            Two sets: head_<pose> (normal) · head_bz_<pose>[_0|_1] (phase 2 Blizzard: flared eyes,
//            frosted mane, snow whirling; idle flickers between _0 and _1)
//   breath_0..2   the Ice Breath cone (anchor = the mouth end, cone to the left)
//   avrock_0/1    falling rocks for Avalanche · iceshard_0..2 ice shards · blizzard: a 32x32 tileable
//                 dithered overlay
// Build with   node art/build-snow-enemies.mjs wyrm   (npm run snow-enemies)
//   -> public/sprites/wyrm.png + wyrm.json

include("enemy-lib.px.js")
const { Buf, rad } = globalThis.EL
const _get = Buf.prototype.get
Buf.prototype.get = function (x, y) { return _get.call(this, Math.round(x), Math.round(y)) }

pal({
  k: "#30160d", // outline (the hero's)
  K: "#47261c", // soft inner outline
  W: "#ffffff", w: "#e6eef8", v: "#b4c4e2", V: "#7a86bc", n: "#4c4f8a",   // white scales / snow: light, base, shade, deep, deepest
  b: "#8cc0f0", B: "#5288d4", P: "#3a58a8",                               // belly plates: light, base, seam
  i: "#e4fbff", I: "#9ee6f4", c: "#52b6dc", C: "#2c74b0",                 // ice crystal: light, base, shade, deep
  s: "#a8a6bc", S: "#7c7a96", x: "#55536f", X: "#38364e",                 // crag rock: lit face, base, shade, deep
  e: "#f0ffff", E: "#7ae6ff",                                             // glowing eyes: core, glow
  M: "#3a1438", t: "#b84a72",                                             // mouth, tongue
})
const BG = "#a3b6d0" // preview background only (shaded snow)

const hash = (a, b) => { let t = (a * 374761393 + b * 668265263) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
const dir = (a) => [Math.cos(rad(a)), Math.sin(rad(a))] // screen degrees: 0 right, 90 down, 180 left, 270 up
const fill = (b, fn) => { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const k = fn(x, y); if (k) b.set(x, y, k) } return b }
const emit = (name, b) => sprite(name, { w: b.w, h: b.h }, b.str())
const add = (p, q, k = 1) => [p[0] + q[0] * k, p[1] + q[1] * k]
const spark = (b, x, y, k, big) => { b.set(x, y, k); if (big) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(x + dx, y + dy, k === "W" ? "i" : k) }
const tone = (b, key, cx, cy, r, light, dark, lo = -0.45, hi = 0.5) => fill(b, (x, y) => {
  if (b.get(x, y) !== key) return null
  const d = ((x - cx) * 0.6 + (y - cy) * 0.8) / r
  return d < lo ? light : d > hi ? dark : null
})

// ---------------------------------------------------------------------------------------------
// the serpent tube: white scales on the back, blue belly plates on the side `pref` points to,
// crystal spines (or frosted mane tufts) along the back. pts: path, radii: one per point.
// ---------------------------------------------------------------------------------------------
function serpent(W, H, pts, radii, o = {}) {
  const { pref = [0, 1], spines = true, every = 7, len = 4, mane = false, s0 = 0, skip = 3, smap = null, range = null } = o
  const S = []
  let acc = 0
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay) || 1, n = Math.max(1, Math.ceil(L * 2))
    for (let j = 0; j < n; j++) { const t = j / n; S.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, tx: (bx - ax) / L, ty: (by - ay) / L, r: radii[i] + (radii[i + 1] - radii[i]) * t, s: acc + L * t }) }
    acc += L
  }
  { const l = S[S.length - 1], [x, y] = pts[pts.length - 1]; S.push({ ...l, x, y, r: radii[radii.length - 1], s: acc }) }
  for (const p of S) { p.a = p.s; p.s = smap ? smap(p.a) : s0 + p.a }
  for (const p of S) { let nx = -p.ty, ny = p.tx; if (nx * pref[0] + ny * pref[1] < 0) { nx = -nx; ny = -ny } p.nx = nx; p.ny = ny }
  const b = new Buf(W, H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let best = null, bq = 1.0001
    for (const p of S) { const q = ((x - p.x) ** 2 + (y - p.y) ** 2) / (p.r * p.r + 0.3); if (q < bq) { bq = q; best = p } }
    if (!best) continue
    const u = ((x - best.x) * best.nx + (y - best.y) * best.ny) / best.r, s = best.s
    let k = "w"
    if (u > 0.42) k = Math.floor(s) % 4 === 0 || u > 0.86 ? "B" : "b"
    else if (u > 0.12) k = "v"
    else if (u < -0.5) k = "W"
    else if (Math.floor(s + u * 3) % 6 === 0) k = "v" // scale rows
    b.set(x, y, k)
  }
  if (spines) {
    const sp = new Buf(W, H)
    for (const p of S) {
      if (range ? p.a < range[0] || p.a > range[1] : p.a < skip || acc - p.a < 3) continue
      if (Math.abs((p.a % every)) > 0.26) continue
      const base = [p.x - p.nx * (p.r - 0.8), p.y - p.ny * (p.r - 0.8)], L = len * (p.r / 6)
      const tip = [base[0] - p.nx * L - p.tx * 1.5, base[1] - p.ny * L - p.ty * 1.5]
      const w = mane ? 1.8 : 1.5
      sp.poly([[base[0] + p.tx * w, base[1] + p.ty * w], tip, [base[0] - p.tx * w, base[1] - p.ty * w]], mane ? "w" : "I")
      sp.line(base[0] - p.tx * w, base[1] - p.ty * w, ...tip, mane ? "W" : "i")
      sp.set(...tip, mane ? "i" : "c")
    }
    b.over(sp)
  }
  return b
}

const plen = (pts) => pts.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0)
// a layer that continues another one (neck out of the body, tail out of the ground coil): its outline is
// dropped where it lies inside the tube it grows out of (axis from `at` along `d`), so there is no cut
function melt(b, at, d, r, L) {
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    if (b.d[y][x] !== "k") continue
    const t = Math.max(0, Math.min(L, (x - at[0]) * d[0] + (y - at[1]) * d[1]))
    if (Math.hypot(x - at[0] - d[0] * t, y - at[1] - d[1] * t) < r) b.d[y][x] = "."
  }
  return b
}

const META = {
  bodyPx: 32, height: 2.2, facing: "left",
  order: ["body", "tail", "head"], // back to front
  layers: {},
  props: {},
  anims: {},
}

// ---------------------------------------------------------------------------------------------
// body: the frozen crag with the coils round it
//   ground: front ground coil · climb: across the crag front · back: the loop behind the crag
//   drape: over the peak down to the neck · rg: radius bonus (breathing) · fx
// ---------------------------------------------------------------------------------------------
const BW = 124, BH = 72, GY = 69
const B_ANCHOR = [70, GY + 1]
const TAILPT = [113, 60] // fixed: the tail root
const HIDE_Y = 50 // below this line the tube (the ground coil) is behind the crag
// the crag's silhouette: a steep icy tooth; the right side is a sheer face the ground coil comes out from behind
const CRAG = [[44, GY], [47, 62], [50, 55], [55, 46], [58, 44], [61, 37], [66, 31], [70, 26], [75, 19], [80, 12], [84, 8], [88, 3], [91, 6], [93, 11], [96, 14], [98, 22], [100, 28], [102, 38], [101, 50], [102, 60], [101, GY]]
const LEDGES = [[51, 57, 66, 55], [80, 56, 97, 58]] // snowy shelves
function crag(b) {
  const c = new Buf(BW, BH)
  const peak = [88, 3]
  c.poly(CRAG, "S")
  // three planes: the lit left face, a narrow facet right of the ridge, the shaded right face
  fill(c, (x, y) => { if (c.get(x, y) !== "S") return null; const rx = peak[0] - (y - peak[1]) * 0.2; return x < rx ? "s" : x > rx + 6 + (y - peak[1]) * 0.12 ? "x" : null })
  // rock strata: broken bands, each plane with its own dip
  fill(c, (x, y) => {
    const i = "sSx".indexOf(c.get(x, y)); if (i < 0) return null
    const t = i === 0 ? y - x * 0.18 : i === 1 ? y + x * 0.12 : y + x * 0.5
    if ((((t % 6) + 6) % 6) >= 1) return null
    return hash(Math.floor(x / 7), Math.floor(t / 6) + i * 7) > 0.25 ? "SxX"[i] : null
  })
  // cracks running down from the shelves
  for (const pts of [[[76, 50], [78, 55], [77, 60], [79, 66]], [[59, 56], [61, 61], [60, 66]], [[93, 49], [95, 54], [94, 58]], [[87, 8], [88, 14], [87, 20]], [[70, 30], [72, 36]]]) for (let i = 0; i + 1 < pts.length; i++) c.line(...pts[i], ...pts[i + 1], "X")
  // snow caps: on every rock pixel with open sky right above it (2 deep), heavier on the lit face
  const snow = []
  for (let y = 1; y < BH; y++) for (let x = 0; x < BW; x++) {
    if (c.get(x, y) === ".") continue
    if (c.get(x, y - 1) === ".") snow.push([x, y, "W"])
    else if (c.get(x, y - 2) === "." && c.get(x, y) !== "x") snow.push([x, y, "w"])
  }
  for (const [x, y, k] of snow) c.set(x, y, k)
  // shelves: an overhang shadow, a drift of snow lying on it, icicles hanging off its edge
  for (const [x0, y0, x1, y1] of LEDGES) {
    const ly = (x) => Math.round(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0))
    for (let x = x0; x <= x1; x++) {
      const y = ly(x), end = Math.min(x - x0, x1 - x)
      c.set(x, y + 1, "X"); if (end > 1) c.set(x, y + 2, "X"); if (end > 3 && c.get(x, y + 3) !== "X") c.set(x, y + 3, c.get(x, y + 3) === "s" ? "S" : "x")
      c.set(x, y, end < 1 ? "v" : "w"); if (end > 0) c.set(x, y - 1, "W"); if (end > 3) c.set(x, y - 2, "W")
    }
    for (const [dx, h] of [[2, 3], [7, 2], [x1 - x0 - 3, 4]]) for (let j = 0; j < h; j++) c.set(x0 + dx, ly(x0 + dx) + 1 + j, j === 0 ? "i" : j === h - 1 ? "c" : "I")
  }
  // a snow cap on the peak, dripping down the lit face
  c.poly([[80, 13], [88, 3], [92, 7], [93, 12], [91, 11], [89, 14], [86, 12], [84, 15], [82, 13]], "w")
  c.line(80, 13, 88, 3, "W"); c.line(81, 13, 87, 5, "W"); c.line(83, 12, 87, 7, "W"); c.set(93, 10, "v"); c.set(92, 11, "v"); c.set(89, 13, "v"); c.set(84, 14, "v")
  for (const [x, y, h] of [[82, 14, 3], [85, 13, 2], [90, 12, 4]]) for (let j = 0; j < h; j++) c.set(x, y + j, j === h - 1 ? "c" : "I")
  // a snow drift banked against the foot of the crag
  fill(c, (x, y) => {
    if (c.get(x, y) === ".") return null
    const h = 3 + 1.6 * Math.sin(x * 0.33) + (x < 54 ? (54 - x) * 0.35 : 0) + (x > 94 ? (x - 94) * 0.3 : 0), d = GY - y
    return d >= h ? null : d >= h - 1 ? "W" : d < 1 ? "v" : "w"
  })
  c.outline("k")
  // boulders fallen at its foot, and ice crystals growing between them
  c.over(rock(10, 7, 3), null, 52, 62); c.over(rock(6, 5, 8), null, 87, 64); c.over(rock(5, 4, 11), null, 76, 65)
  const ic = new Buf(BW, BH)
  for (const [x, y, h, wd] of [[67, GY, 12, 2.5], [71, GY, 7, 2], [96, GY, 9, 2]]) { ic.poly([[x - wd, y], [x - wd * 0.6, y - h * 0.7], [x, y - h], [x + wd * 0.6, y - h * 0.7], [x + wd, y]], "I"); ic.line(x - wd * 0.6, y - h * 0.7, x - 1, y - 1, "i"); ic.line(x, y - h, x + 1, y - 1, "c") }
  ic.outline("k")
  c.over(ic)
  b.over(c)
  return c
}
function body(p) {
  const { rg = 0, ground, climb, back, fx } = p
  const b = new Buf(BW, BH)
  // one continuous tube: ground coil -> climb across the crag -> round its right edge into the loop behind.
  // The front part is drawn over the crag, the loop behind it; they share radii and the scale pattern.
  const front = [...ground, ...climb.slice(1), back[1]], nf = front.length - 2, s1 = plen(front) - plen([back[0], back[1]])
  const fr = front.map((_, i) => (i === 0 ? 5.6 : i === 1 ? 6.2 + rg : i > nf ? 5.7 : 6.6 + rg - ((1 + rg) * (i - 2)) / (nf - 2)))
  const bk = serpent(BW, BH, back, back.map((_, i) => 5.6 + i * 0.1), { pref: [0, 1], every: 8, s0: s1, skip: 9 })
  b.over(bk)
  b.outline("k")
  const rock = crag(b)
  const gl = plen(ground)
  const f = serpent(BW, BH, front, fr, { pref: [0.3, 1], every: 9, range: [gl + 5, s1 - 4] })
  // the ground coil passes BEHIND the crag: it comes down in front on the left, is hidden by the rock and
  // comes out again at the foot of the sheer right face, where the tail grows out of it
  for (let y = HIDE_Y; y < BH; y++) for (let x = 0; x < BW; x++) if (rock.d[y][x] !== ".") f.d[y][x] = "."
  // inner outline where the tube passes over the rock, none where it runs on into the loop behind
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    if (f.d[y][x] === ".") continue
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + ax, Y = y + ay
      if (f.get(X, Y) !== "." || b.get(X, Y) === ".") continue
      if (bk.get(X, Y) !== "." && rock.get(X, Y) === ".") continue
      b.set(X, Y, "k")
    }
  }
  b.over(f)
  b.outline("k")
  if (fx) fx(b)
  return { b, at: { neck: back[back.length - 1].map(Math.round), tail: TAILPT, peak: [88, 2] } }
}
const B_BASE = {
  ground: [TAILPT, [100, 64], [80, 64], [58, 64], [40, 61], [31, 54], [32, 46], [40, 41]],
  climb: [[40, 41], [54, 38], [70, 35], [88, 31], [101, 30]],
  back: [[101, 30], [108, 22], [101, 13], [87, 9], [71, 13], [58, 21]],
}
const B_FRAMES = {
  idle_0: { ...B_BASE },
  idle_1: { ...B_BASE, rg: 0.4, back: [[101, 30], [108, 21], [101, 12], [87, 8], [71, 12], [58, 20]], ground: [TAILPT, [100, 64], [80, 64], [58, 64], [40, 61], [31, 53], [32, 45], [40, 40]] },
  // hurt: the coils flinch back and the neck recoils
  hurt: { ...B_BASE, back: [[101, 30], [108, 22], [101, 14], [88, 11], [74, 16], [64, 23]], ground: [TAILPT, [100, 64], [80, 64], [58, 64], [41, 61], [33, 55], [34, 47], [41, 42]],
    fx: (b) => { for (const [x, y] of [[24, 30], [20, 36], [27, 25], [116, 14]]) { b.set(x, y, "W"); b.set(x + 1, y, "i") } } },
  // rear: the front of the body lifts off the crag, the neck rises
  rear: { ...B_BASE, rg: 0.3, back: [[101, 30], [108, 20], [101, 10], [87, 6], [70, 8], [57, 13]], climb: [[40, 38], [54, 36], [70, 34], [88, 30], [101, 30]],
    ground: [TAILPT, [100, 64], [80, 64], [58, 63], [40, 59], [30, 51], [31, 42], [40, 38]] },
}
META.layers.body = { cell: [BW, BH], anchor: B_ANCHOR, frames: {} }
const B_NAMES = []
for (const [n, p] of Object.entries(B_FRAMES)) { const { b, at } = body(p); emit(`body_${n}`, b); META.layers.body.frames[`body_${n}`] = at; B_NAMES.push(`body_${n}`) }

// ---------------------------------------------------------------------------------------------
// tail tip: from the tail root (pivot) — rest curls up on the right; the lash rears it high over the
// crag, then sweeps it low across the front with a smear. A crystal fin on the tip.
// ---------------------------------------------------------------------------------------------
const TW = 104, TH = 64, TP = [92, 52] // pivot = the body's tail point
const T_IN = (() => { const [a, c] = B_BASE.ground, L = Math.hypot(c[0] - a[0], c[1] - a[1]); return [(c[0] - a[0]) / L, (c[1] - a[1]) / L] })(), T_STUB = 7
function tail(p) {
  const { path, smear = false } = p
  const b = new Buf(TW, TH)
  // a stub runs back into the ground coil, so the tail grows out of the body (same radius, same scales)
  const full = [add(TP, T_IN, T_STUB), ...path]
  const r = full.map((_, i) => (i === 0 ? 5.7 : 5.6 - (4.2 * (i - 1)) / (path.length - 1)))
  b.over(serpent(TW, TH, full, r, { pref: p.pref || [0, 1], every: 6, len: 3.5, smap: (a) => T_STUB - a, skip: T_STUB + 5 }))
  // the crystal fin on the tip
  const tip = path[path.length - 1], pre = path[path.length - 2], L = Math.hypot(tip[0] - pre[0], tip[1] - pre[1]), d = [(tip[0] - pre[0]) / L, (tip[1] - pre[1]) / L], nn = [-d[1], d[0]]
  const f = new Buf(TW, TH)
  f.poly([add(tip, d, -1), add(add(tip, d, 3), nn, 4), add(tip, d, 7), add(add(tip, d, 3), nn, -4)], "I")
  f.line(...add(tip, d, -1), ...add(tip, d, 7), "i"); f.line(...add(add(tip, d, 3), nn, 4), ...add(tip, d, 7), "c")
  b.over(f)
  b.outline("k")
  melt(b, TP, T_IN, 5.2, 12)
  if (smear) for (const [x, y] of smear) if (b.get(x, y) === ".") { b.set(x, y, "W"); b.set(x + 1, y, "i") }
  return { b, at: { tip: add(tip, d, 7).map(Math.round) } }
}
const T_FRAMES = {
  rest: { path: [TP, [98, 51], [103, 46], [103, 39], [98, 35]], pref: [1, 0.6] },
  lash_0: { path: [TP, [98, 44], [94, 31], [85, 20], [74, 13]], pref: [1, 0.3] },  // rears high over the crag
  lash_1: { path: [TP, [80, 56], [62, 57], [44, 54], [26, 50]], pref: [0, 1],         // sweeps low across the front (the hit)
    smear: Array.from({ length: 30 }, (_, i) => [22 + i * 2, Math.round(44 - 7 * Math.sin((Math.PI * i) / 29))]) },
}
META.layers.tail = { cell: [TW, TH], pivot: TP, attach: { to: "body", point: "tail" }, frames: {} }
const T_NAMES = []
for (const [n, p] of Object.entries(T_FRAMES)) { const { b, at } = tail(p); emit(`tail_${n}`, b); META.layers.tail.frames[`tail_${n}`] = at; T_NAMES.push(`tail_${n}`) }

// ---------------------------------------------------------------------------------------------
// head + neck, pivot = the base of the neck
//   neck: path from the pivot to the back of the skull · H: where the back of the skull sits
//   open: jaws open · tilt: snout up (+) / down (-) · eyes: open | shut · bz: phase 2 · flick
// The skull is hand-drawn (closed and open jaws); horns, mane and neck are procedural.
// ---------------------------------------------------------------------------------------------
const HW = 100, HH = 72, HP = [84, 50]
// The skull: a long angular wedge. A low, narrow muzzle (3 px upper jaw, 2 px lower jaw, a hooked tip with
// one fang) rises in a straight slope to a heavy brow ridge that overhangs a small slanted eye; behind it a
// plated cranium and a hard jaw angle. Rows are [first column, pixels]; x = 0 is the snout tip.
const SKULL_TOP = [
  [22, "wwWWWWwww"],
  [20, "wWWWwwwwwwwwww"],
  [19, "wWWwwwwwwwwwvwwww"],
  [17, "wwWWWWWWWwwwwwwwwwwv"],
  [15, "wwWWwnKKKKKnvvvvwwwwwvv"],
  [14, "wWWwwwKnEeEnVwwwwwwwvvvvVV"],
  [11, "wwWWwwwwKEEnnVvwVwwwwvvvVVVV"],
  [7, "wwWWwwvwwwwwwnnVvwwwwVwwwvvvVVVV"],
  [2, "wwwwwWWwwvwwwwvwwwwwvvvwwwwVwvvvvvVVV"],
  [1, "wnWwwwwwwvwwwwwwwwvwwwwwvwwwVvvvvVVVVn"],
  [0, "wwwvvvwwwwwwwvvvvvvvvvvvvvvVvvvvVVVVVnn"],
]
const SKULL_JAW_SHUT = [
  [1, "nnnnnnnnnnnnnnnnnnnnnnnnnnnvVVVVVVnn"],
  [2, "WvvvWvvvWvvvWvvvvvvvvvvvvvnVVVVVn"],
  [4, "bbbbbbbbbbbbbbbbbbbbvvvvvVVVVn"],
  [8, "BBPBBPBBPBBPBbbvvvvVVVVn"],
  [21, "PBBvvVVVn"],
  [26, "VVn"],
]
const PW = 56, PH = 38, GO = [2, 13], PA = [38, 22] // head piece size, skull grid offset, the neck joint (piece coords)
const EYE = [22, 5], JAW_TOP = (x) => Math.round(16 - ((x - 2) * 4) / 24) // (skull grid coords)
function headPiece(open, eyes, bz) {
  const p = new Buf(PW, PH)
  const G = (x, y) => [GO[0] + x, GO[1] + y]
  // far horn (behind the skull), darker and more upright
  const fh = new Buf(PW, PH)
  fh.limb(...G(25, 1), ...G(32, -6), 1.7, 1.1, "c"); fh.limb(...G(32, -6), ...G(40, -11), 1.1, 0.4, "c")
  fh.line(...G(24, 0), ...G(31, -7), "I"); fh.line(...G(31, -7), ...G(40, -11), "I")
  p.over(fh)
  // two ice spikes sweeping back from the cheek
  const fr = new Buf(PW, PH)
  for (const [x0, y0, x1, y1] of [[34, 7, 45, 4], [34, 11, 46, 12]]) {
    fr.poly([G(x0, y0 - 1), G(x1, y1), G(x0, y0 + 2)], "I"); fr.line(...G(x0, y0 - 1), ...G(x1, y1), "i"); fr.line(...G(x0, y0 + 2), ...G(x1, y1), "C"); fr.line(...G(x0, y0 + 1), ...G(x1 - 2, y1), "c"); fr.set(...G(x1, y1), bz ? "W" : "i")
  }
  p.over(fr)
  // the skull
  const sk = new Buf(PW, PH)
  const S = (x, y, k) => sk.set(GO[0] + x, GO[1] + y, k)
  const rows = (list, y0) => list.forEach(([x0, row], j) => { for (let i = 0; i < row.length; i++) if (row[i] !== ".") S(x0 + i, y0 + j, row[i]) })
  rows(SKULL_TOP, 0)
  if (!open) rows(SKULL_JAW_SHUT, 11)
  else {
    // the thin lower jaw swings down from the hinge: a narrow wedge of mouth, small teeth
    rows([[27, "vVVVVVVnn"], [27, "vvVVVVVn"], [27, "vvVVVVn"], [27, "vvVVVn"], [27, "VVVVn"], [27, "VVn"]], 11)
    for (let x = 1; x <= 26; x++) {
      const jt = JAW_TOP(Math.max(2, x))
      for (let y = 11; y < jt; y++) S(x, y, "M")
      if (x >= 9 && x <= 23) S(x, jt - 1, "t")
      if (x >= 3) { const th = x < 9 ? 2 : 3; for (let j = 0; j < th; j++) S(x, jt + j, j === 0 ? (x % 4 === 0 ? "w" : "v") : j === th - 1 ? (x % 3 === 2 ? "P" : "B") : "b") }
    }
    S(7, 11, "M"); for (const x of [2, 5, 9, 13, 17, 21]) S(x, 11, "W")
    S(2, 12, "W"); S(1, 11, "n")
    for (const x of [4, 8, 12, 16]) S(x, JAW_TOP(x) - 1, "W")
    S(4, JAW_TOP(4) - 2, "W")
  }
  // nose horn, brow spikes, chin spike, cheek fin: ice
  S(3, 7, "I"); S(4, 6, "I"); S(4, 7, "c"); S(5, 5, "i"); S(9, 6, "I"); S(13, 5, "I")
  for (const [x, y] of [[24, -1], [28, -1]]) { S(x, y, "I"); S(x + 1, y, "c"); S(x + 1, y - 1, "I"); S(x + 2, y - 2, "i") }
  { const jy = open ? JAW_TOP(7) + 2 : 14; S(6, jy, "I"); S(7, jy, "c"); S(7, jy + 1, "I") }
  { const a = open ? [28, 16] : [27, 15]; sk.poly([G(...a), G(a[0] + 8, a[1] + 4), G(a[0] + 3, a[1] - 2)], "I"); sk.line(...G(...a), ...G(a[0] + 8, a[1] + 4), "c"); sk.line(...G(a[0] + 3, a[1] - 2), ...G(a[0] + 8, a[1] + 4), "i") }
  if (eyes === "shut") { for (const [x, y] of [[22, 5], [23, 5], [24, 5], [20, 6], [21, 6]]) S(x, y, "n"); S(22, 5, "V") }
  if (bz) { // eye flares white; frost crystals on the brow and snout
    if (eyes !== "shut") { S(22, 5, "W"); S(23, 5, "W"); S(24, 5, "e"); S(20, 6, "e"); S(21, 6, "W") }
    for (const [x, y] of [[8, 7], [12, 6], [16, 4], [19, 2], [31, 2]]) S(x, y, "i")
  }
  p.over(sk, "v")
  // near horn: sweeps back in a long curve
  const h = new Buf(PW, PH)
  h.limb(...G(33, 1), ...G(42, -3), 1.9, 1.4, "I"); h.limb(...G(42, -3), ...G(52, -4), 1.4, 0.4, "I")
  h.line(...G(32, 0), ...G(41, -4), "i"); h.line(...G(41, -4), ...G(52, -5), "i")
  h.line(...G(35, 2), ...G(43, -2), "c"); h.line(...G(43, -2), ...G(51, -3), "c")
  for (const [x, y] of [[35, 0], [38, -2], [42, -3]]) h.set(...G(x, y), "c") // growth rings
  if (bz) { h.set(...G(51, -5), "W"); h.set(...G(45, -4), "W"); h.set(...G(38, -3), "W") }
  p.over(h, "V")
  return p
}
// tilt: shift columns vertically around the neck joint (snout up for tilt > 0)
// the direction the body's loop arrives at the neck point, and the pattern coordinate there
const N_IN = (() => { const k = B_BASE.back, a = k[k.length - 2], c = k[k.length - 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]); return [(c[0] - a[0]) / L, (c[1] - a[1]) / L] })()
const N_STUB = 7, N_S0 = plen([...B_BASE.ground, ...B_BASE.climb.slice(1)]) + plen(B_BASE.back)
const tiltY = (x, k) => Math.round((x - PA[0]) * k)
function head(p, bz = false, flick = 0) {
  const { neck, H, open = false, tilt = 0, eyes = "open" } = p
  const b = new Buf(HW, HH)
  // the neck: belly plates to the front, frosted mane tufts along the back
  // a stub runs back into the body's loop (same radius, same scale pattern), then the neck tapers into the skull
  const full = [add(HP, N_IN, -N_STUB), ...neck, H], nn = full.length - 1
  b.over(serpent(HW, HH, full, full.map((_, i) => (i < 2 ? 6.1 : 6.1 - (1.7 * (i - 1)) / (nn - 1))), { pref: [-1, 0.8], mane: true, every: 4, len: 5, skip: N_STUB + 3, s0: N_S0 - N_STUB }))
  // the head piece, tilted, placed with its neck joint on H
  const pc = headPiece(open, eyes, bz), ox = H[0] - PA[0], oy = H[1] - PA[1]
  const t = new Buf(HW, HH)
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const k = pc.d[y][x]; if (k !== ".") t.set(ox + x, oy + y + tiltY(x, tilt), k) }
  b.over(t, "V")
  // close pin-holes between horn, mane and neck first, so the outline does not leave dark specks inside
  for (let y = 1; y < HH - 1; y++) for (let x = 1; x < HW - 1; x++) if (b.d[y][x] === "." && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([ax, ay]) => b.d[y + ay][x + ax] !== ".").length >= 3) b.d[y][x] = "v"
  b.outline("k")
  for (let y = 1; y < HH - 1; y++) for (let x = 1; x < HW - 1; x++) if (b.d[y][x] === "k" && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([ax, ay]) => b.d[y + ay][x + ax] !== ".")) b.d[y][x] = "v"
  melt(b, add(HP, N_IN, -14), N_IN, 5.4, 14)
  const P = (x, y) => [ox + x, oy + y + tiltY(x, tilt)]
  const eye = P(GO[0] + EYE[0], GO[1] + EYE[1])
  if (bz && eyes !== "shut") for (const [dx, dy, k] of [[-3, -1, "e"], [-5, -1, "E"], [4, -2, "e"], [6, -3, "E"], [-1, -3, "E"], [2, -3, "e"]]) if (b.get(eye[0] + dx, eye[1] + dy) === ".") b.set(eye[0] + dx, eye[1] + dy, k)
  if (bz) for (let i = 0; i < 18; i++) {
    const a = i * 20 + flick * 10, [dx, dy] = dir(a), R = 20 + (i % 3) * 3, [cx, cy] = P(20, 20)
    const x = Math.round(cx + dx * R), y = Math.round(cy + dy * R * 0.7)
    if (b.get(x, y) === ".") { b.set(x, y, i % 2 ? "W" : "i"); if (i % 3 === flick) b.set(x + 1, y, "W") }
  }
  const mouth = open ? P(GO[0] + 1, GO[1] + 13) : P(GO[0], GO[1] + 10)
  return { b, at: { mouth, eye } }
}
const H_POSES = {
  idle: { neck: [HP, [78, 53], [71, 52]], H: [64, 47] },
  // Strike: the neck shoots forward and down, jaws open
  strike: { neck: [HP, [74, 54], [61, 57], [50, 58]], H: [43, 57], open: true, tilt: -0.1 },
  // Ice Breath: head forward, jaws wide, aimed at the hero
  breath: { neck: [HP, [78, 53], [72, 54]], H: [65, 51], open: true, tilt: -0.06 },
  // Roar: head thrown up, jaws open
  roar: { neck: [HP, [79, 50], [77, 43]], H: [77, 36], open: true, tilt: 0.42 },
  hurt: { neck: [HP, [81, 48], [79, 42]], H: [77, 38], open: true, tilt: 0.22, eyes: "shut" },
}
const H_LIST = [
  ["head_idle", "idle", "normal"], ["head_strike", "strike", "normal"], ["head_breath", "breath", "normal"], ["head_roar", "roar", "normal"], ["head_hurt", "hurt", "normal"],
  ["head_bz_idle_0", "idle", "blizzard", 0], ["head_bz_idle_1", "idle", "blizzard", 1], ["head_bz_strike", "strike", "blizzard", 0], ["head_bz_breath", "breath", "blizzard", 1],
  ["head_bz_roar", "roar", "blizzard", 0], ["head_bz_hurt", "hurt", "blizzard", 1],
]
META.layers.head = { cell: [HW, HH], pivot: HP, attach: { to: "body", point: "neck" }, sets: { normal: [], blizzard: [] }, frames: {} }
const H_NAMES = []
for (const [name, pose, set, flick] of H_LIST) {
  const { b, at } = head(H_POSES[pose], set === "blizzard", flick || 0)
  emit(name, b); META.layers.head.frames[name] = at; META.layers.head.sets[set].push(name); H_NAMES.push(name)
}

// ---------------------------------------------------------------------------------------------
// props
// ---------------------------------------------------------------------------------------------
// Ice Breath: a freezing cone blasting left from the mouth (anchor = the right end, at the mouth)
const BRW = 80, BRH = 38
function breath(f) {
  const b = new Buf(BRW, BRH), mx = BRW - 2, my = BRH / 2
  fill(b, (x, y) => {
    const dx = mx - x, dy = y - my
    if (dx < 0) return null
    const hw = 1.5 + dx * 0.23 + Math.sin(dx * 0.45 + f * 2.1) * 1.2
    if (Math.abs(dy) > hw) return null
    const u = Math.abs(dy) / hw, odd = (x + y) % 2
    const streak = Math.sin(dy * 1.6 + dx * 0.09 + f * 1.9) > 0.5
    if (u > 0.82) return odd ? "c" : null            // ragged, see-through edge
    if (dx > BRW - 18 && u > 0.55) return odd ? "I" : null
    if (u > 0.6) return streak ? "I" : "c"
    return streak ? (dx < 34 ? "W" : "i") : u < 0.3 && dx < 28 ? "i" : "I"
  })
  // ice crystals tumbling in the cone
  for (let i = 0; i < 10; i++) {
    const dx = 8 + ((i * 13 + f * 9) % 62), dy = (hash(i, f + 3) - 0.5) * dx * 0.34, x = Math.round(mx - dx), y = Math.round(my + dy)
    b.set(x, y - 1, "W"); b.set(x - 1, y, "W"); b.set(x, y, "i"); b.set(x + 1, y, "W"); b.set(x, y + 1, "c")
  }
  // the far end puffs out into frost clouds
  for (let i = 0; i < 5; i++) { const y = my - 14 + i * 7 + (f % 2), x = 3 + (i % 2) * 2 + f; b.disc(x, y, 2.4, "w"); b.disc(x - 0.5, y - 0.5, 1.3, "W") }
  // a dark, broken rim so the cone reads on snow
  const rim = []
  for (let y = 0; y < BRH; y++) for (let x = 0; x < BRW; x++) if (b.get(x, y) === "." && (x + y) % 2 === 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => b.get(x + ax, y + ay) !== ".")) rim.push([x, y])
  for (const [x, y] of rim) b.set(x, y, "C")
  return b
}
for (let f = 0; f < 3; f++) { emit(`breath_${f}`, breath(f)); META.props[`breath_${f}`] = { anchor: [BRW - 2, BRH / 2] } }

// Avalanche rocks: slate boulders with a snow cap (anchor = centre)
function rock(w, h, seed) {
  const b = new Buf(w + 2, h + 2), cx = (w + 1) / 2, cy = (h + 1) / 2
  const pts = []
  for (let i = 0; i < 7; i++) { const a = i * (360 / 7) + hash(i, seed) * 20, [dx, dy] = dir(a), r = 0.8 + hash(seed, i) * 0.2; pts.push([cx + dx * (w / 2) * r, cy + dy * (h / 2) * r]) }
  b.poly(pts, "S")
  tone(b, "S", cx, cy, Math.max(w, h) / 2, "s", "x", -0.35, 0.35)
  fill(b, (x, y) => (b.get(x, y) !== "." && b.get(x, y - 1) === "." ? "W" : b.get(x, y) !== "." && b.get(x, y - 2) === "." && x < cx + 1 ? "w" : null))
  b.line(cx - 1, cy, cx + 2, cy + 2, "X")
  b.outline("k")
  return b
}
emit("avrock_0", rock(13, 11, 2)); emit("avrock_1", rock(9, 8, 5))
META.props.avrock_0 = { anchor: [7, 6] }; META.props.avrock_1 = { anchor: [5, 5] }

// ice shards: little crystal splinters (anchor = centre)
function iceshard(n) {
  const sizes = [[5, 11], [4, 8], [6, 6]], [w, h] = sizes[n], b = new Buf(w + 2, h + 2)
  if (n < 2) { b.poly([[1 + w / 2, 1], [w, h * 0.45 + 1], [1 + w / 2, h], [1, h * 0.55 + 1]], "I"); b.line(1 + w / 2, 1, 1, h * 0.55 + 1, "i"); b.line(1 + w / 2, h, w, h * 0.45 + 1, "c") }
  else { b.poly([[1, 3], [4, 1], [6, 4], [3, 6]], "I"); b.line(1, 3, 4, 1, "i"); b.set(5, 5, "c") }
  b.outline("k")
  return b
}
for (let n = 0; n < 3; n++) { const sh = iceshard(n); emit(`iceshard_${n}`, sh); META.props[`iceshard_${n}`] = { anchor: [Math.floor(sh.w / 2), Math.floor(sh.h / 2)] } }

// the blizzard overlay: a 32x32 tile that repeats in both directions (dithered snow driving left-down)
function blizzard() {
  const b = new Buf(32, 32)
  const put = (x, y, k) => b.set(((x % 32) + 32) % 32, ((y % 32) + 32) % 32, k)
  for (let i = 0; i < 9; i++) {
    const x0 = Math.floor(hash(i, 41) * 32), y0 = Math.floor(hash(41, i) * 32), len = 5 + Math.floor(hash(i, 42) * 7)
    for (let j = 0; j < len; j++) if ((j + i) % 2 === 0) put(x0 - j * 2, y0 + j, j < 2 ? "W" : j < len - 2 ? "w" : "v") // dashed streaks
  }
  for (let i = 0; i < 22; i++) { const x = Math.floor(hash(i, 51) * 32), y = Math.floor(hash(51, i) * 32); put(x, y, i % 4 ? "w" : "W"); if (i % 5 === 0) { put(x + 1, y, "W"); put(x, y + 1, "v") } } // flakes
  return b
}
emit("blizzard", blizzard())
META.props.blizzard = { anchor: [16, 16], tile: [32, 32] } // repeat in both directions; the holes stay see-through
const P_NAMES = Object.keys(META.props)

// ---------------------------------------------------------------------------------------------
// animations: frame lists + per-frame ms, one layer each (play the same-named ones together).
// `impact` = indices into frames where the hit lands (also written as events).
// ---------------------------------------------------------------------------------------------
const AN = META.anims
const Aa = (frames, ms, o = {}) => {
  const a = { frames, ms: typeof ms === "number" ? frames.map(() => ms) : ms }
  if (o.loop) a.loop = true
  const ev = { ...(o.events || {}) }
  if (o.impact) { a.impact = o.impact; for (const i of o.impact) ev[i] = "impact" }
  if (Object.keys(ev).length) a.events = ev
  return a
}
// body
AN.idle = Aa(["body_idle_0", "body_idle_1"], 700, { loop: true })
AN.hurt = Aa(["body_hurt"], [320])
AN.rear = Aa(["body_idle_0", "body_rear", "body_rear", "body_idle_1"], [160, 480, 400, 220])                 // with head_roar / Frost Call / Avalanche
AN.avalanche = Aa(["body_rear", "body_idle_0"], [360, 260], { impact: [1], events: { 1: "impact" } })        // slams down: the rocks start falling
// tail
AN.tail_rest = Aa(["tail_rest"], [400], { loop: true })
AN.tail_lash = Aa(["tail_rest", "tail_lash_0", "tail_lash_1", "tail_lash_0", "tail_lash_1", "tail_rest"], [260, 360, 160, 300, 160, 260], { impact: [2, 4] }) // Tail Lash: block 1st, dodge 2nd
// head, both sets
for (const [sfx, pre] of [["", "head_"], ["_p2", "head_bz_"]]) {
  const idle = sfx ? [`${pre}idle_0`, `${pre}idle_1`] : [`${pre}idle`]
  AN["head_idle" + sfx] = sfx ? Aa(idle, 140, { loop: true }) : Aa(idle, [400], { loop: true })
  AN["head_strike" + sfx] = Aa([idle[0], `${pre}strike`, idle[idle.length - 1]], [380, 240, 260], { impact: [1] })
  AN["head_roar" + sfx] = Aa([idle[0], `${pre}roar`, `${pre}roar`, idle[idle.length - 1]], [160, 420, 380, 220])
  // Ice Breath: the cone leaves on frame 1 (phase 2: a long sweep, held until 'end')
  AN["head_breath" + sfx] = sfx
    ? Aa([idle[0], `${pre}breath`, `${pre}breath`, `${pre}breath`, idle[1]], [360, 420, 420, 420, 220], { impact: [1], events: { 4: "end" } })
    : Aa([idle[0], `${pre}breath`, `${pre}breath`, idle[0]], [360, 420, 300, 220], { impact: [1] })
  AN["head_hurt" + sfx] = Aa([`${pre}hurt`], [320])
}
AN.breath = Aa(["breath_0", "breath_1", "breath_2"], [80, 80, 80], { loop: true })

sheet("wyrm", [...B_NAMES, ...T_NAMES, ...H_NAMES, ...P_NAMES], { cols: 4 })

// ---------------------------------------------------------------------------------------------
// previews: contact sheets and composed mock-ups (layers attached at their pivots)
// ---------------------------------------------------------------------------------------------
const contact = (name, list, w, h, cols) => sprite(name, { w: w * cols, h: h * Math.ceil(list.length / cols) },
  rect(0, 0, w * cols, h * Math.ceil(list.length / cols), BG),
  ...list.map((n, i) => stamp(n, (i % cols) * w, Math.floor(i / cols) * h)))
contact("wyrm_contact_body", B_NAMES, BW, BH, 2)
contact("wyrm_contact_tail", T_NAMES, TW, TH, 3)
contact("wyrm_contact_head", H_NAMES, HW, HH, 5)
sprite("wyrm_contact_props", { w: 220, h: 84 }, rect(0, 0, 220, 84, BG),
  stamp("breath_0", 2, 2), stamp("breath_1", 2, 42), stamp("breath_2", 86, 2),
  stamp("avrock_0", 90, 48), stamp("avrock_1", 108, 50), stamp("iceshard_0", 124, 48), stamp("iceshard_1", 134, 50), stamp("iceshard_2", 144, 52),
  stamp("blizzard", 170, 2), stamp("blizzard", 170, 34), stamp("blizzard", 186, 50))

// the Wyrm with its body cell's top-left at (x, y)
function mock(x, y, bodyF, tailF, headF) {
  const at = META.layers.body.frames[bodyF]
  return [
    stamp(bodyF, x, y),
    stamp(tailF, x + at.tail[0] - TP[0], y + at.tail[1] - TP[1]),
    stamp(headF, x + at.neck[0] - HP[0], y + at.neck[1] - HP[1]),
  ]
}
const mouthAt = (x, y, bodyF, headF) => { const at = META.layers.body.frames[bodyF], m = META.layers.head.frames[headF].mouth; return [x + at.neck[0] - HP[0] + m[0], y + at.neck[1] - HP[1] + m[1]] }
const MW = 580, MH = 128, TOP = 44 // y of the body cell in the mock-ups
const bar = (x) => rect(x, TOP + GY - 31, 3, 32, "k") // the hero's height
const ground = rect(0, TOP + GY + 1, MW, MH - TOP - GY - 1, "#c8d6ea")
{
  const [mx, my] = mouthAt(440, TOP, "body_idle_0", "head_breath")
  sprite("wyrm_mock_p1", { w: MW, h: MH }, rect(0, 0, MW, MH, BG), ground, bar(6),
    ...mock(50, TOP, "body_idle_0", "tail_rest", "head_idle"),
    ...mock(240, TOP, "body_idle_1", "tail_lash_1", "head_strike"),
    stamp("breath_1", mx - BRW + 2, my - BRH / 2), ...mock(440, TOP, "body_idle_0", "tail_rest", "head_breath"))
}
{
  const [mx, my] = mouthAt(440, TOP, "body_idle_1", "head_bz_breath")
  const tiles = []
  for (let ty = 0; ty < MH; ty += 32) for (let tx = 0; tx < MW; tx += 32) tiles.push(stamp("blizzard", tx, ty))
  sprite("wyrm_mock_p2", { w: MW, h: MH }, rect(0, 0, MW, MH, "#b8c8de"), ground, bar(6),
    ...mock(50, TOP, "body_rear", "tail_lash_0", "head_bz_roar"),
    stamp("avrock_0", 20, 12), stamp("avrock_1", 200, 30), stamp("avrock_0", 176, 60), stamp("iceshard_0", 30, 64), stamp("iceshard_2", 210, 84),
    ...mock(240, TOP, "body_hurt", "tail_rest", "head_bz_hurt"),
    stamp("breath_2", mx - BRW + 2, my - BRH / 2), ...mock(440, TOP, "body_idle_1", "tail_rest", "head_bz_breath"),
    ...tiles)
}
// one assembled Wyrm, close up (idle), and the three mouths
sprite("wyrm_assembled", { w: 176, h: 100 }, rect(0, 0, 176, 100, BG), rect(0, 20 + GY + 1, 176, 100, "#c8d6ea"), ...mock(46, 20, "body_idle_0", "tail_rest", "head_idle"))
contact("wyrm_heads", ["head_idle", "head_breath", "head_roar", "head_hurt", "head_strike", "head_bz_idle_0"], HW, HH, 3)

console.log("@@WYRMMETA" + JSON.stringify(META))
