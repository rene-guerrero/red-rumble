// Red Rumble – THE RED RUMBLE, the final boss (docs/rift-plan.md, "Boss: The Red Rumble"): the far-background
// mountain of the Red Rift stands up. A colossal titan of cracked red rock with molten seams, buried to the
// chest and far too big for the arena: only the chest and shoulders, the head and two huge fists are in frame.
// ONE view: straight on, looming over the arena. Same pixel scale as the hero (32 px = 2.2 world units) and
// the hero's dark-brown outline; about 150 px from the ground to the crown, 216 px across the shoulders.
//
// Drawn in LAYERS (back to front: body, head, fistL, fistR):
//   body_*    chest, shoulders and upper arms rising out of a ring of broken ground. anchor = the ground under
//             the chest. Points: neck / fistL / fistR (where the fists stand) / chest (the molten core) /
//             shoulderL / shoulderR (the crags; rocks fall from here) / top.
//   head_*    skull, crown of crags, heavy brow, two glowing eye slits and a jaw that drops for the roar.
//             pivot = the base of the skull (the body's neck point). Points: eyeL / eyeR / mouth / crown.
//   fistL_* / fistR_*   a fist on a forearm that arcs up out of the ground (the arms tunnel under the arena),
//             so a fist is a complete object on its own: a planted fist is its own target.
//             anchor = the ground under the fist. Points: hit (centre) / top / ground (where it lands).
//   Two sets per layer: <layer>_<pose> (normal) and <layer>_rg_<pose> (phase 3 RED RAGE: bright red rock,
//   white-hot seams, blazing eyes).
//   The rock is one texture per part and the parts only shift by whole pixels, so nothing boils between frames;
//   the glow of the seams is a level per frame (0 closed .. 5 light pouring out).
//   Dormant = a mountain: the titan sunk and hunched under a crust of dull rock, eyes dark; the same picture is
//   written to public/sprites/rumble-mountain.png for the zone's far background.
//   Props: rock_l/m/s (falling rocks), shock_0..2 (the Stomp shockwave, rolling left), lava_0/1 (lava spot on
//   the floor), crack_0..2 (floor crack: hairline, ember, wide open), dust_0..2, debris_0..3.
// Build with   node art/build-rumble.mjs   (npm run rumble)   -> public/sprites/rumble.png + rumble.json

include("enemy-lib.px.js")
const { Buf } = globalThis.EL

pal({
  k: "#30160d", // outline (the hero's)
  K: "#220a18", // deepest crack, eye sockets
  L: "#dc8060", s: "#b64a3c", S: "#8c2c32", x: "#5f1d2d", X: "#3d1327",   // red rock: lit edge, light, base, shade, deep (shadows lean violet)
  E: "#ffb478", e: "#f47a44", R: "#d6402c", r: "#a02228", Q: "#681430",   // RAGE rock
  G: "#c8805e", g: "#b25c4c", H: "#944640", h: "#783638", J: "#5a2834",   // dormant crust: the colours of the zone's far mountain (art/rift.px.js)
  w: "#fff6c0", y: "#ffc640", o: "#ff7d1e", t: "#dc3c16", m: "#8e1c16",   // molten: white-hot, yellow, orange, red-orange, dull ember
  W: "#ffffff",
  i: "#fff2b0", I: "#ffa51e",                                             // eyes: core, rim
  M: "#2c0a14",                                                           // inside the mouth
  d: "#e6c9ae", D: "#bd967c", n: "#8f6a5c",                               // dust: light, base, shade
})
const BG = "#c48e72", FLOOR = "#a8452f" // preview only: the ash haze and the red ground

const hash = (a, b) => { let t = (a * 374761393 + b * 668265263) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
const emit = (name, b) => sprite(name, { w: b.w, h: b.h }, b.str())
const clampT = (t) => Math.max(0, Math.min(4, t))
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const segDist = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2))
  return Math.hypot(px - ax - dx * t, py - ay - dy * t)
}
const mask = (w, h, ...polys) => { const b = new Buf(w, h); for (const p of polys) b.poly(p, "#"); return b }
const mirrorPts = (pts, w) => pts.map(([x, y]) => [w - 1 - x, y])

// ---------------------------------------------------------------------------------------------
// The rock. rockify() turns a mask into cracked stone: angular plates (a jittered Voronoi), each one
// flat tone picked by the form's shading, a lit bevel on its top-left edge and a crack on its
// bottom-right. Cracks that run near a `seams` polyline become molten seams.
// The result is ABSTRACT: "R<tone><bucket>" rock, "C<tone><bucket>" crack, "~<bucket>" seam,
// "@0"/"@1" molten core; paint() turns it into palette keys for a look (normal / rage, how much
// crust still covers it, how hot the seams are). bucket 0..9 is a random number per plate.
// ---------------------------------------------------------------------------------------------
function rockify(m, o = {}) {
  const { seed = 1, sz = 9, jit = 0.85, shade = () => 0, seams = [], sw = sz * 0.42, bias = 0, rnd = 0.8, bucket = null, tag = "", ax = 1, bevel = 0.5 } = o
  const out = new Buf(m.w, m.h), cells = new Map()
  const cell = (gx, gy) => {
    const key = gx * 4096 + gy
    let c = cells.get(key)
    if (!c) {
      const x = (gx + 0.5 + (hash(gx * 3 + seed * 17, gy * 5 + seed) - 0.5) * jit) * sz, y = (gy + 0.5 + (hash(gy * 7 + seed * 31 + 3, gx * 11 + seed) - 0.5) * jit) * sz
      const v = shade(x / ax, y) + bias + (hash(gx + seed * 5, gy + seed * 9) - 0.5) * rnd
      c = { id: key, x, y, t: clampT(Math.round(2 + v * 2)), b: bucket ?? Math.floor(hash(gx * 13 + seed, gy * 17 + seed * 3) * 10) }
      cells.set(key, c)
    }
    return c
  }
  const own = Array.from({ length: m.h }, () => Array(m.w).fill(null))
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (m.d[y][x] === ".") continue
    const xs = x * ax, gx = Math.floor(xs / sz), gy = Math.floor(y / sz)
    let best = null, bd = Infinity
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const c = cell(gx + i, gy + j), d = (xs - c.x) ** 2 + (y - c.y) ** 2; if (d < bd) { bd = d; best = c } }
    own[y][x] = best
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= m.w || y >= m.h ? null : own[y][x])
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const c = own[y][x]
    if (!c) continue
    const r = at(x + 1, y), d = at(x, y + 1), l = at(x - 1, y), u = at(x, y - 1)
    if ((r && r !== c) || (d && d !== c)) {
      let hot = false
      for (const s of seams) for (let i = 0; i + 1 < s.length && !hot; i++) if (segDist(x, y, ...s[i], ...s[i + 1]) < sw) hot = true
      out.d[y][x] = hot ? `~${c.b}${tag}` : `C${c.t}${c.b}${tag}`
      continue
    }
    let t = c.t
    if (!u || !l) t -= 1                        // the silhouette's lit edge
    else if (!r || !d) t += 1                   // ... and its shaded edge
    else if (((l && l !== c) || (u && u !== c)) && hash(c.id, 7) < bevel) t -= 1 // bevel: the top-left edge of every plate
    out.d[y][x] = `R${clampT(t)}${c.b}${tag}`
  }
  return out
}
const sphere = (cx, cy, r, k = 1) => (x, y) => (((x - cx) * 0.55 + (y - cy) * 0.85) / r) * k

// paint(): abstract rock -> palette keys.
//   set: "normal" | "rage" · crust: 0..1 share of plates still under the dormant crust
//   lvl: 0 seams closed, 1 dull ember, 2 orange (2.5 = the bright half of the idle pulse), 3 yellow and the rock
//        round them lit up, 4 white-hot (rage), 5 light pouring out
function paint(src, { set = "normal", lvl = 2, crust = 0 } = {}) {
  const rock = set === "rage" ? "EeRrQ" : "LsSxX", cr = "GgHhJ", W = src.w, H = src.h
  const crusted = (k) => +k[k[0] === "~" ? 1 : 2] < crust * 10
  const hot = (x, y) => { const k = src.get(x, y); return k[0] === "@" || (k[0] === "~" && !crusted(k)) }
  // distance (1..3) from the nearest live seam
  const dist = Array.from({ length: H }, () => Array(W).fill(9))
  if (lvl >= 2.5) {
    let front = []
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (hot(x, y)) { dist[y][x] = 0; front.push([x, y]) }
    for (let d = 1; d <= 3; d++) {
      const next = []
      for (const [x, y] of front) for (const [ax, ay] of N4) { const X = x + ax, Y = y + ay; if (X >= 0 && Y >= 0 && X < W && Y < H && dist[Y][X] > d) { dist[Y][X] = d; next.push([X, Y]) } }
      front = next
    }
  }
  const ring = lvl >= 5 ? "yot" : lvl >= 4.5 ? "ot" : lvl >= 4 ? "o" : lvl >= 3 ? "ot" : lvl >= 2.5 ? "t" : ""
  const out = new Buf(W, H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = src.d[y][x]
    if (k === ".") continue
    const c = k[0]
    if (c === "R" || c === "C") {
      const t = c === "C" ? clampT(+k[1] + 1) : +k[1]
      if (crusted(k)) { out.d[y][x] = cr[t]; continue }
      const d = dist[y][x]
      out.d[y][x] = d >= 1 && d <= ring.length ? ring[d - 1] : rock[t]
    } else if (c === "~") {
      const b = +k[1]
      out.d[y][x] = crusted(k) || lvl < 1 ? "K" : lvl < 2 ? "m" : lvl < 2.5 ? (b < 3 ? "y" : "o") : lvl < 3 ? (b < 6 ? "y" : "o") : lvl < 4 ? (b < 3 ? "w" : "y") : lvl < 5 ? (b < 6 ? "w" : "y") : "w"
    } else if (c === "@") {
      const core = k[1] === "0"
      out.d[y][x] = crust >= 1 ? cr[core ? 4 : 3] : lvl < 1 ? (core ? "K" : "X") : lvl < 2 ? (core ? "t" : "m") : lvl < 3 ? (core ? "y" : "o") : lvl < 4 ? (core ? "w" : "y") : core ? "W" : "w"
    } else out.d[y][x] = k
  }
  return out
}
const HALO = "C45" // the crease a part leaves on the one behind it
const cropBelow = (b, y0) => { for (let y = Math.max(0, y0); y < b.h; y++) b.d[y].fill("."); return b }
// broken ground: a jagged band of shards (abstract rock), centred on the ground row gy
function rubble(w, h, gy, x0, x1, seed, tall = () => 1) {
  const m = new Buf(w, h)
  for (let x = x0; x <= x1; x++) { const top = gy - 2 - Math.round(hash(x >> 1, seed) * 2.4); for (let y = top; y <= gy + 1 + Math.round(hash(x >> 2, seed + 9) * 2.4); y++) m.set(x, y, "#") }
  for (let i = 0, x = x0 + 3; x < x1 - 3; i++) {
    const wd = 7 + hash(i, seed + 1) * 8, ht = (5 + hash(i, seed + 2) * 9) * tall(x + wd / 2), lean = (hash(i, seed + 3) - 0.5) * 8
    m.poly([[x, gy + 2], [x + wd * 0.3 + lean, gy - ht], [x + wd * 0.62 + lean, gy - ht + 2 + hash(i, seed + 4) * 3], [x + wd, gy + 2]], "#")
    x += wd * (0.7 + hash(i, seed + 5) * 0.9)
  }
  return rockify(m, { seed, sz: 6, bias: 0.3, rnd: 0.7 })
}

const META = {
  bodyPx: 32, height: 2.2, facing: "front",
  order: ["body", "head", "fistL", "fistR"], // back to front
  layers: {},
  props: {},
  anims: {},
  sequences: {},
}

// ---------------------------------------------------------------------------------------------
// body: traps, upper arms, chest (two slabs and the molten core), shoulders with crags, the dormant
// scree, and the ring of broken ground it rises through. Parts are authored standing (torso space);
// a frame places them at (sx, OY + dy) and cuts them at the ground.
// ---------------------------------------------------------------------------------------------
const BW = 216, BH = 136, GY = 124, OY = 10, BCX = 108
const B_ANCHOR = [BCX, GY + 2]
const TB = 122 // torso space: the parts run down to here
const SH_L = [[8, 64], [5, 48], [10, 34], [22, 23], [36, 15], [52, 13], [66, 17], [78, 26], [85, 38], [86, 56], [80, 72], [62, 82], [36, 84], [18, 78]]
const CRAGS_L = [[[18, 28], [15, 9], [29, 19]], [[38, 16], [43, 1], [51, 14]], [[60, 16], [68, 7], [72, 22]]]
const CRAGS_R = [[[197, 28], [203, 11], [186, 19]], [[178, 16], [169, 3], [163, 14]], [[156, 17], [151, 9], [146, 11], [144, 22]]] // the inner one is broken off
const CHEST = [[60, 46], [84, 38], [108, 43], [132, 38], [156, 46], [164, 66], [160, 90], [154, TB], [62, TB], [56, 90], [52, 66]]
const ARM_L = [[8, 60], [50, 70], [58, TB], [6, TB], [3, 92]]
const TRAPS = [[78, 42], [90, 25], [126, 25], [138, 42], [144, 54], [72, 54]]
const CORE = [BCX, 66]
const P = {}
P.traps = rockify(mask(BW, BH, TRAPS), { seed: 11, sz: 9, bias: 0.45, seams: [[[96, 30], [102, 44], [98, 54]]] })
P.armL = rockify(mask(BW, BH, ARM_L), { seed: 12, sz: 13, ax: 1.5, bias: 0.15, shade: sphere(30, 92, 34), seams: [[[26, 78], [21, 98], [28, 120]]] })
P.armR = rockify(mask(BW, BH, mirrorPts(ARM_L, BW)), { seed: 13, sz: 13, ax: 1.5, bias: 0.4, shade: sphere(186, 92, 34), seams: [[[190, 76], [196, 98], [188, 120]]] })
P.chest = (() => {
  const shade = (x, y) => (y < 82 ? ((x - (x < BCX ? 82 : 134)) * 0.5 + (y - 58) * 0.9) / 26 : 0.25 + (y - 82) / 70) + (x - BCX) / 260
  const b = rockify(mask(BW, BH, CHEST), { seed: 14, sz: 15, ax: 0.8, shade, rnd: 0.6, sw: 5.5,
    seams: [[[BCX, 44], [107, 58], CORE, [109, 82], [107, 100], [110, TB]], [[66, 78], [88, 83], CORE, [128, 83], [150, 78]], [[64, 102], [86, 100], [108, 102], [132, 100], [152, 103]], [CORE, [92, 52], [78, 48]], [CORE, [126, 54], [140, 47]]] })
  // the core: a molten wound in the middle of the chest
  b.poly([[CORE[0], CORE[1] - 7], [CORE[0] + 4, CORE[1] - 2], [CORE[0] + 6, CORE[1] + 1], [CORE[0] + 2, CORE[1] + 4], [CORE[0], CORE[1] + 8], [CORE[0] - 3, CORE[1] + 3], [CORE[0] - 6, CORE[1]], [CORE[0] - 3, CORE[1] - 3]], "@1")
  b.poly([[CORE[0], CORE[1] - 4], [CORE[0] + 3, CORE[1]], [CORE[0], CORE[1] + 5], [CORE[0] - 3, CORE[1]]], "@0")
  return b
})()
P.shL = rockify(mask(BW, BH, SH_L, ...CRAGS_L), { seed: 15, sz: 13, shade: sphere(44, 46, 40), sw: 4.6, seams: [[[26, 30], [44, 44], [40, 62], [54, 78]], [[44, 44], [66, 40], [82, 52]]] })
P.shR = rockify(mask(BW, BH, mirrorPts(SH_L, BW), ...CRAGS_R), { seed: 16, sz: 13, shade: sphere(166, 50, 40), sw: 4.6, bias: 0.1, seams: [[[188, 30], [172, 46], [178, 64], [160, 78]], [[172, 46], [150, 42], [134, 54]]] })
// dormant: scree slopes that make one mountain of it (frame space; all crust)
P.scree = rockify(mask(BW, BH, [[0, GY + 2], [9, 104], [28, 84], [50, 66], [72, 48], [92, 34], [108, 26], [124, 34], [144, 48], [166, 66], [188, 84], [207, 104], [215, GY + 2]]),
  { seed: 17, sz: 12, bucket: 0, shade: (x, y) => (x - 108) / 150 + (y - 80) / 160, rnd: 0.7 })
P.ground = rubble(BW, BH, GY, 1, BW - 2, 21, (x) => (Math.abs(x - BCX) > 76 || Math.abs(Math.abs(x - BCX) - 54) < 8 ? 1.25 : 0.8))

function body(p) {
  const { dy = 0, sx = 0, lvl = 2, crust = 0, set = "normal", hunch = 0, chest = 0, scree = null, bow = 0, fx } = p
  const b = new Buf(BW, BH)
  const put = (part, x = 0, y = 0) => b.over(part, HALO, sx + x, OY + dy + y)
  put(P.traps, 0, -Math.round(hunch * 0.5))
  put(P.armL, Math.round(hunch * 0.5)); put(P.armR, -Math.round(hunch * 0.5))
  put(P.chest, 0, chest)
  put(P.shL, hunch, -Math.round(hunch * 0.6)); put(P.shR, -hunch, -Math.round(hunch * 0.6))
  cropBelow(b, GY + 3)
  if (scree != null) { const s = new Buf(BW, BH).over(P.scree, null, 0, scree); cropBelow(s, GY + 3); s.over(b, HALO); b.d = s.d }
  b.over(P.ground, HALO)
  const out = paint(b, { set, lvl, crust }).outline("k")
  if (fx) fx(out)
  const Y = OY + dy
  return { b: out, at: {
    neck: [BCX + sx, 46 + Y + bow], chest: [CORE[0] + sx, Math.min(GY - 4, CORE[1] + Y + chest)],
    shoulderL: [44 + sx + hunch, Math.min(GY - 6, 8 + Y)], shoulderR: [171 + sx - hunch, Math.min(GY - 6, 8 + Y)],
    fistL: [24, GY + 2], fistR: [191, GY + 2], top: [BCX + sx, Math.min(GY - 6, 25 + Y)],
  } }
}
// dust kicked up along the ground (stomp, release)
const groundDust = (b) => { for (let i = 0; i < 26; i++) { const x = 4 + Math.floor(hash(i, 71) * 208), y = GY - 6 - Math.floor(hash(i, 72) * 9); if (b.get(x, y) === ".") { b.set(x, y, i % 3 ? "D" : "d"); if (i % 2) b.set(x + 1, y, "d") } } }
const SINK = 34 // how deep the dormant mountain sits
const B_FRAMES = {
  dormant: { dy: SINK, hunch: 6, lvl: 0, crust: 1, scree: 0, bow: 0 },                         // the head is the peak, the shoulders its two spurs
  wake_0: { dy: SINK - 2, hunch: 6, lvl: 1, crust: 0.8, scree: 1, bow: 0, sx: -1 },          // embers show through the crust
  wake_1: { dy: 22, hunch: 4, lvl: 2, crust: 0.5, scree: 20, bow: 0, sx: 1 },                 // heaves up, the scree slides off
  wake_2: { dy: 8, hunch: 2, lvl: 3, crust: 0.2, scree: 52, bow: 0 },                         // the seams flare
  idle_0: {},
  idle_1: { chest: -1, hunch: -1, lvl: 2.5 },                                                 // breath in: the chest swells, the glow pulses
  stomp_0: { dy: -5, hunch: -1, chest: -1 },                                                  // heaves up ...
  stomp_1: { dy: 4, hunch: 2, lvl: 2.5, fx: groundDust },                                     // ... and drops: the ground jumps
  roar: { dy: -3, hunch: -3, chest: -2, lvl: 3 },                                             // chest out, light in every crack
  glow: { hunch: 1, lvl: 3 },                                                                 // Summon: the cracks light up
  hurt: { sx: 3, dy: 2, hunch: 2, lvl: 1 },
  death_0: { dy: 8, hunch: 3, lvl: 1, bow: 6, sx: -1 },
  death_1: { dy: 38, hunch: 5, lvl: 1, crust: 0.3, bow: 8, sx: 1 },
  death_2: { dy: 68, hunch: 6, lvl: 0, crust: 0.6, bow: 8 },
  death_3: { dy: 98, hunch: 6, lvl: 0, crust: 0.9, bow: 8 },                                  // only the crags are left; the cracks have closed
}
const B_RAGE = {
  idle_0: { lvl: 4 },
  idle_1: { chest: -1, hunch: -1, lvl: 4.5 },
  stomp_0: { dy: -5, hunch: -1, chest: -1, lvl: 4 },
  stomp_1: { dy: 4, hunch: 2, lvl: 4.5, fx: groundDust },
  roar: { dy: -3, hunch: -3, chest: -2, lvl: 5 },
  glow: { hunch: 1, lvl: 5 },
  hurt: { sx: 3, dy: 2, hunch: 2, lvl: 2 },
  charge_0: { dy: -4, hunch: -2, chest: -1, lvl: 4.5 },                                       // Earthsplitter wind-up: rears, the glow builds ...
  charge_1: { dy: -6, hunch: -3, chest: -2, lvl: 5, sx: 1 },                                  // ... and shakes
  release: { dy: 6, hunch: 3, lvl: 5, fx: groundDust },                                       // the whole body comes down
}
META.layers.body = { cell: [BW, BH], anchor: B_ANCHOR, sets: { normal: [], rage: [] }, frames: {} }
const B_NAMES = []
const addBody = (name, p, set) => { const { b, at } = body({ ...p, set }); emit(name, b); META.layers.body.frames[name] = at; META.layers.body.sets[set].push(name); B_NAMES.push(name) }
for (const [n, p] of Object.entries(B_FRAMES)) addBody(`body_${n}`, p, "normal")
for (const [n, p] of Object.entries(B_RAGE)) addBody(`body_rg_${n}`, p, "rage")

// ---------------------------------------------------------------------------------------------
// head: authored upright in head space (centre x 38), placed at (dx, HOY + dy); pivot = skull base.
//   jaw: how far the jaw drops (0 shut .. 12 roar) · eyes: dark | ember | dim | on | blaze | narrow
//   mouth: glow in the throat 0..4 · clip: rows of the head still above the ground (death)
// ---------------------------------------------------------------------------------------------
const HW = 76, HH = 104, HOY = 10, HCX = 38
const HP = [HCX, 70 + HOY]
const HM = (pts) => mirrorPts(pts, HW + 1) // mirror about x = 38
const SKULL = [[19, 30], [21, 18], [28, 10], [38, 8], [48, 10], [55, 18], [57, 30], [60, 42], [59, 55], [17, 55], [16, 42]]
const SPIKES = [[[20, 24], [11, 3], [28, 13]], [[27, 13], [31, -6], [37, 10]], [[39, 10], [45, 0], [49, 12]], [[50, 14], [58, 6], [61, 9], [62, 4], [66, 8], [58, 26]]]
const EARS = [[[17, 40], [11, 37], [12, 50], [18, 55]], [[59, 40], [65, 37], [64, 50], [58, 55]]] // the hinges of the jaw
const BROW = [[16, 27], [25, 29], [34, 35], [38, 36], [42, 35], [51, 29], [60, 27], [61, 33], [53, 36], [44, 43], [38, 45], [32, 43], [23, 36], [15, 33]]
const CHEEK_L = [[16, 47], [22, 49], [29, 51], [28, 55], [17, 55]]
const SOCKET_L = [[18, 35], [25, 36], [34, 42], [35, 48], [30, 50], [22, 48], [18, 43]]
const JAW = [[15, 52], [61, 52], [63, 60], [58, 71], [48, 77], [28, 77], [18, 71], [13, 60]]
const NECK = [[24, 56], [52, 56], [57, 82], [19, 82]]
const HPART = {
  neck: rockify(mask(HW, HH, NECK), { seed: 31, sz: 9, bias: 0.55, tag: "n", seams: [[[36, 60], [40, 72], [37, 82]]] }),
  back: rockify(mask(HW, HH, ...SPIKES, ...EARS), { seed: 32, sz: 7, bias: 0.1, shade: (x) => (x - 38) / 60 }),
  skull: rockify(mask(HW, HH, SKULL), { seed: 33, sz: 10, shade: sphere(34, 28, 30), rnd: 0.6, sw: 3.6,
    seams: [[[38, 10], [36, 20], [39, 30]], [[52, 18], [56, 30]], [[21, 46], [19, 54]], [[55, 46], [57, 54]], [[24, 14], [22, 24]]] }),
  cheeks: rockify(mask(HW, HH, CHEEK_L, HM(CHEEK_L)), { seed: 34, sz: 6, bias: -0.2, shade: (x) => (x - 38) / 70 }),
  brow: rockify(mask(HW, HH, BROW), { seed: 35, sz: 12, bias: -0.3, rnd: 0.5, shade: (x, y) => (x - 38) / 90 + (y - 34) / 14 }),
  jaw: rockify(mask(HW, HH, JAW), { seed: 36, sz: 10, shade: sphere(34, 60, 26), rnd: 0.6, sw: 3.6, seams: [[[30, 60], [28, 74]], [[47, 58], [50, 70]]] }),
}
// teeth: stone tusks, [x of the base's left end, length]
const TEETH_UP = [[20, 4], [25, 8], [31, 4], [36, 3], [41, 4], [46, 8], [52, 4]]
const TEETH_DN = [[19, 7], [29, 4], [34, 3], [39, 3], [44, 4], [53, 7]]
function teeth(list, y, sgn) {
  const b = new Buf(HW, HH)
  for (const [x, len] of list) { b.poly([[x, y], [x + 4, y], [x + 2, y + sgn * len]], "R15"); b.line(x, y, x + 2, y + sgn * len, "R05"); b.line(x + 4, y, x + 3, y + sgn * (len - 2), "R25") }
  return b
}
const EYE_LINE = [[21, 40], [22, 40], [23, 41], [24, 41], [25, 42], [26, 42], [27, 42], [28, 43], [29, 43], [30, 44], [31, 44]]
function eyes(b, ox, oy, state) {
  for (const side of [0, 1]) {
    const X = (x) => ox + (side ? HW - x : x), set = (x, y, k) => b.set(X(x), oy + y, k)
    if (state === "dark") continue
    if (state === "ember") { for (const [x, y] of EYE_LINE.slice(3, 9)) set(x, y, "m"); continue }
    if (state === "dim") { for (const [x, y] of EYE_LINE.slice(1)) set(x, y, "o"); for (const [x, y] of EYE_LINE.slice(4, 8)) set(x, y, "y"); continue }
    if (state === "narrow") { for (const [x, y] of EYE_LINE.slice(3)) set(x, y, "I"); for (const [x, y] of EYE_LINE.slice(5, 9)) set(x, y, "i"); continue }
    const blaze = state === "blaze"
    for (const [x, y] of EYE_LINE) { set(x, y, blaze ? "W" : "i"); if (x >= 23 && x <= 30) set(x, y + 1, blaze ? "i" : "I") }
    for (const [x, y] of EYE_LINE.slice(0, 2)) set(x, y, "I")
    if (!blaze) { set(26, 42, "W"); set(27, 42, "W"); continue }
    for (const [x, y] of EYE_LINE.slice(2, 9)) set(x, y - 1, "I")
    // the fire trailing off the outer corner
    for (const [x, y, k] of [[20, 39, "i"], [19, 38, "I"], [18, 38, "I"], [17, 37, "o"], [16, 36, "o"], [15, 36, "t"], [19, 36, "o"], [18, 35, "t"]]) set(x, y, k)
  }
}
function head(p) {
  const { dx = 0, dy = 0, jaw = 0, eye = "on", mouth = 2, lvl = 2, crust = 0, set = "normal", clip = null, lean = 0, face = true } = p
  let b = new Buf(HW, HH)
  const ox = dx, oy = HOY + dy
  b.over(HPART.neck, null, 0, HOY) // the neck stays on the pivot
  b.over(HPART.back, HALO, ox, oy)
  b.over(HPART.skull, HALO, ox, oy)
  b.over(HPART.cheeks, HALO, ox, oy)
  if (jaw > 0) { // the throat
    const c = new Buf(HW, HH), my = 54 + jaw * 0.55, ry = Math.max(1.5, jaw * 0.42)
    c.poly([[21, 53], [55, 53], [56, 54 + jaw], [22, 54 + jaw]], "M")
    const glow = (rx, r, k) => { for (let y = 53; y <= 54 + jaw; y++) for (let x = 21; x <= 56; x++) if (c.get(x, y) === "M" || "moyw".includes(c.get(x, y))) if (((x - 38.5) / rx) ** 2 + ((y - my) / r) ** 2 <= 1) c.set(x, y, k) }
    const ramp = ["", "m", "mo", "moy", "oyw"][mouth] || ""
    ramp.split("").forEach((k, i) => glow(15 - i * 4, ry * (1 - i * 0.26), k))
    b.over(c, null, ox, oy)
  }
  if (face) b.over(teeth(TEETH_UP, 54, 1), HALO, ox, oy)
  b.over(HPART.jaw, HALO, ox, oy + jaw)
  if (face) b.over(teeth(TEETH_DN, 53, -1), HALO, ox, oy + jaw)
  if (face && jaw < 3) b.over(teeth(TEETH_UP, 54, 1), null, ox, oy)
  b.over(HPART.brow, HALO, ox, oy)
  const sk = new Buf(HW, HH); sk.poly(SOCKET_L, "K"); sk.poly(HM(SOCKET_L), "K")
  for (const [x, y] of [[36, 47], [36, 48], [35, 49], [40, 47], [40, 48], [41, 49]]) sk.set(x, y, "K") // nose slits
  if (face) b.over(sk, null, ox, oy)
  // the brow hangs over the sockets
  { const br = new Buf(HW, HH); br.over(HPART.brow, null, ox, oy); for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) if (br.d[y][x] !== ".") b.d[y][x] = br.d[y][x] }
  if (lean) b = b.shear(lean, HP[1])
  const abs = b
  let out = paint(b, { set, lvl, crust })
  eyes(out, ox + Math.round(lean * (HP[1] - oy - 42)), oy, crust >= 1 ? "dark" : eye)
  if (clip != null) { cropBelow(out, clip); out.over(paint(rubble(HW, HH, clip - 1, 8, HW - 9, 41 + clip), { set, lvl: 0, crust }), "K") }
  out.outline("k")
  // the neck runs on into the chest: no outline under the pivot
  if (clip == null) for (let y = HP[1] + 1; y < HH; y++) for (let x = 0; x < HW; x++) if (out.d[y][x] === "k" && N4.some(([ax, ay]) => abs.get(x + ax, y + ay).endsWith("n"))) out.d[y][x] = "."
  const sh = (x, y) => [ox + x + Math.round(lean * (HP[1] - oy - y)), oy + y]
  return { b: out, at: { eyeL: sh(26, 42), eyeR: sh(50, 42), mouth: sh(38, 55 + Math.round(jaw / 2)), crown: sh(38, 6) } }
}
const H_FRAMES = {
  dormant: { dy: 0, eye: "dark", lvl: 0, crust: 1, face: false },                         // a crag: no face yet
  wake_0: { dy: 0, dx: -1, eye: "dark", lvl: 1, crust: 0.8 },
  wake_1: { dy: -1, dx: 1, eye: "ember", lvl: 2, crust: 0.5, jaw: 1 },
  wake_2: { dy: -2, eye: "dim", lvl: 3, crust: 0.2, jaw: 2, mouth: 1 },                       // the eyes catch
  idle_0: {},
  idle_1: { dy: 1, lvl: 2.5 },
  roar_0: { dy: -3, jaw: 8, lvl: 2.5, mouth: 2 },
  roar_1: { dy: -6, jaw: 17, lvl: 3, mouth: 3, eye: "blaze" },
  hurt: { dx: 3, dy: -2, jaw: 4, lvl: 1, mouth: 1, eye: "narrow", lean: -0.07 },
  death_0: { dy: 3, jaw: 5, lvl: 1, mouth: 1, eye: "dim" },
  death_1: { dy: 4, jaw: 3, lvl: 1, mouth: 0, eye: "ember", crust: 0.3 },
  death_2: { dy: 4, jaw: 1, lvl: 0, eye: "dark", crust: 0.6, clip: HP[1] + GY + 2 - (46 + OY + 68 + 8) },   // cut at the body's ground row
  death_3: { dy: 4, jaw: 0, lvl: 0, eye: "dark", crust: 0.9, clip: HP[1] + GY + 2 - (46 + OY + 98 + 8) },
}
const H_RAGE = {
  idle_0: { lvl: 4, eye: "blaze", jaw: 1 },
  idle_1: { dy: 1, lvl: 4.5, eye: "blaze", jaw: 2, mouth: 2 },
  roar_0: { dy: -3, jaw: 8, lvl: 4.5, mouth: 3, eye: "blaze" },
  roar_1: { dy: -6, jaw: 17, lvl: 5, mouth: 4, eye: "blaze" },
  hurt: { dx: 3, dy: -2, jaw: 4, lvl: 2, mouth: 2, eye: "narrow", lean: -0.07 },
  charge_0: { dy: 2, jaw: 0, lvl: 4.5, eye: "blaze" },                                        // jaw set, head down
  charge_1: { dy: 3, dx: 1, jaw: 3, lvl: 5, mouth: 4, eye: "blaze" },
  release: { dy: -5, jaw: 17, lvl: 5, mouth: 4, eye: "blaze" },
}
META.layers.head = { cell: [HW, HH], pivot: HP, attach: { to: "body", point: "neck" }, sets: { normal: [], rage: [] }, frames: {} }
const H_NAMES = []
const addHead = (name, p, set) => { const { b, at } = head({ ...p, set }); emit(name, b); META.layers.head.frames[name] = at; META.layers.head.sets[set].push(name); H_NAMES.push(name) }
for (const [n, p] of Object.entries(H_FRAMES)) addHead(`head_${n}`, p, "normal")
for (const [n, p] of Object.entries(H_RAGE)) addHead(`head_rg_${n}`, p, "rage")

// ---------------------------------------------------------------------------------------------
// fists. The hand is authored for the LEFT fist (screen-left; the thumb on the inner, right side), knuckles
// down; `up` flips it (a raised fist: fingers on top, wrist below); the right fist mirrors the geometry and is
// lit again from the top-left. The forearm is a thick tube from the wrist over a hump into the ground on the
// outer side.
// ---------------------------------------------------------------------------------------------
const FW = 116, FH = 140, FGY = 128, FCX = 64 // FCX: the fist's centre in the LEFT fist's cell (the right one mirrors it)
const F_ANCHOR = { L: [FCX, FGY + 2], R: [FW - 1 - FCX, FGY + 2] }
const HS = 1.25, PW = 64, PH = 54 // the hand piece (authored 48x40, drawn at HS)
function hand(side, up) {
  const T = ([x, y]) => [2 + (side === "R" ? 47 - x : x) * HS, 2 + (up ? 39 - y : y) * HS]
  const poly = (pts) => pts.map(T)
  const b = new Buf(PW, PH)
  const lit = (cx, cy, r) => sphere(...T([cx, cy]), r)
  // the back of the hand, the thumb, then four fingers curled under and the knuckles over them
  b.over(rockify(mask(PW, PH, poly([[4, 7], [12, 1], [36, 0], [44, 5], [46, 20], [44, 28], [4, 28], [1, 18]])), { seed: side === "R" ? 52 : 51, sz: 12, shade: (x, y) => ((x - PW / 2) * 0.5 + (y - PH * (up ? 0.6 : 0.3)) * 0.9) / 26, rnd: 0.6, sw: 3.4,
    seams: [poly([[14, 4], [18, 14], [15, 24]]), poly([[32, 3], [30, 12], [34, 22]])] }))
  b.over(rockify(mask(PW, PH, poly([[39, 9], [46, 11], [47, 26], [45, 33], [40, 31], [39, 18]])), { seed: 53, sz: 6, bias: 0.25 }), HALO)
  const F = [[2, 13, 36], [13, 24, 38], [24, 35, 38], [35, 46, 35]]
  F.forEach(([x0, x1, y1], i) => {
    b.over(rockify(mask(PW, PH, poly([[x0, 24], [x1, 24], [x1 - 1, y1 - 2], [x1 - 3, y1], [x0 + 2, y1], [x0, y1 - 2]])), { seed: 54 + i, sz: 8, bias: up ? -0.15 : 0.3, shade: lit((x0 + x1) / 2, 31, 15), rnd: 0.5 }), HALO)
    b.over(rockify(mask(PW, PH, poly([[x0, 22], [x0 + 3, 19], [x1 - 3, 19], [x1, 22], [x1 - 1, 27], [x0 + 1, 27]])), { seed: 60 + i, sz: 9, bias: up ? 0.1 : -0.4, shade: lit((x0 + x1) / 2, 23, 11), rnd: 0.4 }), HALO)
  })
  // molten seams between the fingers
  for (const x of [13, 24, 35]) for (let y = 23; y <= 34; y += 0.5) b.set(...T([x, y]), `~${Math.floor(x + y) % 10}`)
  return b
}
const HANDS = { L: { dn: hand("L", false), up: hand("L", true) }, R: { dn: hand("R", false), up: hand("R", true) } }
const F_GROUND = { L: rubble(FW, FH, FGY, 2, FW - 16, 81, () => 0.7), R: rubble(FW, FH, FGY, 15, FW - 3, 82, () => 0.7) }
const F_IMPACT = { L: rubble(FW, FH, FGY, 2, FW - 8, 83, (x) => (Math.abs(x - FCX) > 30 && x > 30 ? 1.9 : 0.5)), R: rubble(FW, FH, FGY, 7, FW - 3, 84, (x) => (Math.abs(x - (FW - 1 - FCX)) > 30 && x < FW - 31 ? 1.9 : 0.5)) }
const HX = FCX - PW / 2 // the hand's x in the cell (authored for L)
// fy: y of the hand piece's top · up: raised fist · arm: path of the forearm from the wrist (L coords)
function fist(side, p) {
  const { fy, up = false, arm, lvl = 2, crust = 0, set = "normal", dx = 0, impact = false, sink = 0, smear = 0, seed = 0, fx } = p
  const X = (x) => (side === "R" ? FW - 1 - x : x)
  const b = new Buf(FW, FH)
  const wrist = [FCX + dx, fy + (up ? PH - 12 : 12)]
  const path = [wrist, ...arm].map(([x, y]) => [X(x), y])
  const am = new Buf(FW, FH)
  am.path(path, path.map((_, i) => 16 + i * 1.2), "#")
  b.over(rockify(am, { seed: 70 + seed + (side === "R" ? 5 : 0), sz: 12, ax: 1.3, bias: 0.3, shade: (x, y) => (side === "R" ? 0.15 : -0.1) + (y - 70) / 160, seams: [path.map(([x, y]) => [x + 3, y])], sw: 3.6 }))
  b.over(HANDS[side][up ? "up" : "dn"], HALO, X(HX + dx) - (side === "R" ? PW - 1 : 0), fy + sink)
  cropBelow(b, FGY + 3)
  b.over(impact ? F_IMPACT[side] : F_GROUND[side], HALO)
  const out = paint(b, { set, lvl, crust }).outline("k")
  // the smear of a fist coming down: streaks above it
  for (let i = 0; i < smear; i++) {
    const x = X(HX + dx + 6 + i * 8 + Math.round(hash(i, 91) * 3)), len = 10 + Math.round(hash(i, 92) * 16), y0 = fy - 4 - Math.round(hash(i, 93) * 5)
    for (let j = 0; j < len; j++) for (const xx of j < len * 0.6 ? [x, x + 1] : [x]) if (out.get(xx, y0 - j) === ".") out.set(xx, y0 - j, j < 3 ? (set === "rage" ? "y" : "L") : j < len * 0.6 ? (set === "rage" ? "o" : "s") : (j % 2 ? "." : set === "rage" ? "t" : "S"))
  }
  if (fx) fx(out, X)
  const cy = fy + sink + PH / 2
  return { b: out, at: { hit: [X(FCX + dx), Math.round(Math.min(cy, FGY - 10))], top: [X(FCX + dx), Math.max(0, Math.min(fy + sink, FGY - 4))], ground: [X(FCX + dx), FGY + 2] } }
}
// dust and chips thrown out by a landing fist
const impactFx = (out, X) => { for (let i = 0; i < 16; i++) { const x = X(14 + Math.floor(hash(i, 95) * 98)), y = FGY - 8 - Math.floor(hash(i, 96) * 16); if (out.get(x, y) === ".") { out.set(x, y, i % 3 ? "D" : "d"); if (i % 4 === 0) out.set(x, y - 1, "d") } } }
const DOWN = FGY - PH + 3 // fy of a fist standing on the ground
const HUMP = (h) => [[FCX - 22, DOWN - 2 - h], [23, FGY - 26 - h * 0.4], [21, FGY + 14]]
const F_FRAMES = {
  dormant: { fy: DOWN + 12, arm: [[FCX - 16, DOWN + 14], [24, FGY + 4], [22, FGY + 14]], lvl: 0, crust: 1 },        // a boulder at the mountain's foot
  wake: { fy: DOWN + 4, arm: HUMP(-4), lvl: 1, crust: 0.5, dx: 1 },
  rest_0: { fy: DOWN, arm: HUMP(0) },
  rest_1: { fy: DOWN - 1, arm: HUMP(0), lvl: 2.5 },
  lift: { fy: 50, up: true, arm: [[FCX - 6, 112], [FCX - 10, FGY + 14]], seed: 1 },                                 // tears free of the ground
  raise: { fy: 3, up: true, arm: [[FCX - 3, 86], [FCX - 8, FGY + 14]], seed: 2, lvl: 2.5 },                         // held high: the telegraph
  slam: { fy: DOWN - 12, arm: HUMP(16), smear: 7, seed: 3, lvl: 2.5 },                                              // coming down
  planted: { fy: DOWN, sink: 4, arm: HUMP(2), impact: true, seed: 4 },                                              // driven into the ground: a target
  planted_hit: { fy: DOWN, sink: 5, dx: 2, arm: HUMP(1), impact: true, seed: 4, lvl: 1 },
  death_0: { fy: DOWN + 8, arm: HUMP(-6), lvl: 1, crust: 0.3 },
  death_1: { fy: DOWN + 26, arm: [[FCX - 14, DOWN + 28], [24, FGY + 6], [22, FGY + 14]], lvl: 0, crust: 0.8 },
}
const F_RAGE = {
  rest_0: { ...F_FRAMES.rest_0, lvl: 4 },
  rest_1: { ...F_FRAMES.rest_1, lvl: 4.5 },
  lift: { ...F_FRAMES.lift, lvl: 4 },
  raise: { ...F_FRAMES.raise, lvl: 4.5 },
  slam: { ...F_FRAMES.slam, lvl: 4.5 },
  planted: { ...F_FRAMES.planted, lvl: 4 },
  planted_hit: { ...F_FRAMES.planted_hit, lvl: 2 },
  charge_0: { ...F_FRAMES.raise, fy: 6, lvl: 4.5 },                                                                 // Earthsplitter: both fists held high, shaking, brighter and brighter
  charge_1: { ...F_FRAMES.raise, fy: 4, dx: 1, lvl: 5 },
}
const F_NAMES = []
for (const side of ["L", "R"]) {
  const ln = `fist${side}`
  META.layers[ln] = { cell: [FW, FH], anchor: F_ANCHOR[side], attach: { to: "body", point: ln }, sets: { normal: [], rage: [] }, frames: {} }
  const addFist = (name, p, set) => {
    const { b, at } = fist(side, { ...p, set, fx: p.impact || p.smear ? impactFx : null })
    emit(name, b); META.layers[ln].frames[name] = at; META.layers[ln].sets[set].push(name); F_NAMES.push(name)
  }
  for (const [n, p] of Object.entries(F_FRAMES)) addFist(`${ln}_${n}`, n === "slam" ? { ...p, impact: false } : p, "normal")
  for (const [n, p] of Object.entries(F_RAGE)) addFist(`${ln}_rg_${n}`, p, "rage")
}

// ---------------------------------------------------------------------------------------------
// props
// ---------------------------------------------------------------------------------------------
const prop = (name, b, anchor) => { emit(name, b); META.props[name] = { anchor: anchor || [Math.floor(b.w / 2), Math.floor(b.h / 2)] } }
// falling rocks, three sizes (anchor = centre); the big one still has a live seam in it
function boulder(w, h, seed, seam) {
  const m = new Buf(w + 2, h + 2), cx = (w + 1) / 2, cy = (h + 1) / 2, pts = []
  for (let i = 0; i < 8; i++) { const a = (i * 45 + hash(i, seed) * 26) * Math.PI / 180, r = 0.78 + hash(seed, i) * 0.22; pts.push([cx + Math.cos(a) * (w / 2) * r, cy + Math.sin(a) * (h / 2) * r]) }
  m.poly(pts, "#")
  return paint(rockify(m, { seed, sz: Math.max(4, w / 3.2), shade: sphere(cx, cy, Math.max(w, h) / 2), rnd: 0.5, seams: seam ? [[[cx - w * 0.3, cy - h * 0.2], [cx, cy + 1], [cx + w * 0.25, cy + h * 0.3]]] : [], sw: 2.6 }), { lvl: 2 }).outline("k")
}
prop("rock_l", boulder(24, 21, 101, true)); prop("rock_m", boulder(16, 14, 102, true)); prop("rock_s", boulder(10, 9, 103, false))
// debris chunks (anchor = centre)
for (let i = 0; i < 4; i++) { const [w, h] = [[7, 6], [5, 6], [6, 4], [4, 4]][i]; prop(`debris_${i}`, boulder(w, h, 110 + i * 3, false)) }

// the Stomp shockwave: a ridge of ground thrown up, rolling LEFT, molten light under it and dust behind
// (anchor = bottom centre, on the ground). 3 frames: rising, full, breaking up.
const SKW = 56, SKH = 34
function shock(f) {
  const m = new Buf(SKW, SKH), gy = SKH - 4, amp = [0.7, 1, 0.75][f]
  for (let i = 0; i < 7; i++) {
    const x = 6 + i * 6 + Math.round(hash(i, 120 + f) * 2), ht = (8 + Math.sin(((i + 0.5) / 7) * Math.PI) * 15) * amp * (0.8 + hash(i, 121) * 0.4), lean = -3 - i * 0.8
    m.poly([[x, gy], [x + 2 + lean, gy - ht], [x + 5 + lean, gy - ht + 3], [x + 8, gy]], "#")
  }
  for (let x = 4; x < 52; x++) for (let y = gy - 1; y <= gy + 1; y++) m.set(x, y, "#")
  const b = paint(rockify(m, { seed: 125 + f, sz: 6, bias: 0.1, rnd: 0.7, seams: [[[4, gy - 2], [52, gy - 2]]], sw: 3 }), { lvl: f === 1 ? 3 : 2 })
  for (let x = 6; x < 50; x++) if (hash(x, 126 + f) < 0.7) b.set(x, gy + 1, hash(x, 127) < 0.4 ? "w" : "y") // light from underneath
  b.outline("k")
  // dust trailing on the right, flecks flying on the left
  for (let i = 0; i < 4 + f; i++) { const x = 44 + (i % 3) * 4 + f, y = gy - 3 - i * 3 - f * 2, r = 2.6 - i * 0.3; b.disc(x, y, r, "D"); b.disc(x - 0.6, y - 0.6, r - 1.2, "d") }
  for (let i = 0; i < 6; i++) { const x = 2 + Math.floor(hash(i, 128 + f) * 14), y = gy - 6 - Math.floor(hash(i, 129 + f) * 20); if (b.get(x, y) === ".") b.set(x, y, i % 2 ? "s" : "o") }
  return b
}
for (let f = 0; f < 3; f++) prop(`shock_${f}`, shock(f), [SKW / 2, SKH - 3])

// lava spot on the floor (seen at the floor's angle: a flat ellipse), 2 frames (anchor = centre)
const LVW = 52, LVH = 20
function lava(f) {
  const b = new Buf(LVW, LVH), cx = LVW / 2 - 0.5, cy = LVH / 2 - 0.5
  for (let y = 0; y < LVH; y++) for (let x = 0; x < LVW; x++) {
    const a = Math.atan2((y - cy) / 8.6, (x - cx) / 24.5), wob = 1 + 0.07 * Math.sin(a * 5 + f * 1.7) + 0.05 * Math.sin(a * 9 + 1)
    const q = Math.hypot((x - cx) / 24.5, (y - cy) / 8.6) / wob
    if (q > 1) continue
    if (q > 0.86) { b.set(x, y, hash(x >> 1, y + 130) < 0.5 ? "X" : "x"); continue }   // the broken rim
    if (q > 0.74) { b.set(x, y, "t"); continue }
    const swirl = Math.sin(x * 0.42 + Math.sin(y * 0.9 + f * 2.2) * 1.8 + f * 1.3) + Math.cos(y * 0.8 - x * 0.12)
    b.set(x, y, swirl > 1.1 ? "w" : swirl > 0.2 ? "y" : "o")
  }
  // islands of cooling crust drifting on it
  for (const [x, y, w] of [[14 + f * 2, 7, 5], [30 - f, 12, 6], [36 + f, 6, 4], [21, 13 - f, 3]]) { for (let i = 0; i < w; i++) { b.set(x + i, y, "x"); if (i > 0 && i < w - 1) b.set(x + i, y - 1, "S") } b.set(x + w, y, "t") }
  if (f) { b.set(25, 8, "W"); b.set(26, 8, "w"); b.set(25, 7, "w") } else { b.set(18, 10, "W"); b.set(19, 10, "w") } // a bubble
  return b
}
for (let f = 0; f < 2; f++) prop(`lava_${f}`, lava(f))

// floor cracks (flat on the ground, anchor = centre): hairline, ember, wide open and glowing
const CKW = 64, CKH = 18
function crackProp(n) {
  const b = new Buf(CKW, CKH)
  const main = [[1, 9], [9, 7], [15, 10], [24, 8], [31, 11], [39, 8], [47, 10], [54, 7], [62, 9]]
  const twigs = [[[15, 10], [19, 14], [24, 15]], [[39, 8], [42, 4], [47, 2]], [[24, 8], [22, 4]], [[47, 10], [51, 14]]]
  const run = (pts, k, wd) => { for (let i = 0; i + 1 < pts.length; i++) for (let w = 0; w < wd; w++) b.line(pts[i][0], pts[i][1] + w, pts[i + 1][0], pts[i + 1][1] + w, k) }
  if (n === 0) { run(main, "X", 1); for (const t of twigs.slice(0, 2)) run(t, "X", 1) }
  if (n === 1) { run(main, "X", 2); for (const t of twigs) run(t, "X", 1); run(main.slice(2, 7), "m", 1); for (const [x, y] of [[24, 8], [39, 8], [31, 11]]) b.set(x, y, "o") }
  if (n === 2) {
    run(main, "X", 4); for (const t of twigs) run(t, "X", 2)
    run(main.map(([x, y]) => [x, y + 1]), "o", 2); run(main.slice(1, 8).map(([x, y]) => [x, y + 1]), "y", 1); run(main.slice(3, 6).map(([x, y]) => [x, y + 1]), "w", 1)
    for (const t of twigs) run(t.map(([x, y]) => [x, y + 1]), "t", 1)
    b.set(0, 9, "."); b.set(63, 9, ".")
  }
  return b
}
for (let n = 0; n < 3; n++) prop(`crack_${n}`, crackProp(n))

// dust bursts (anchor = bottom centre): puff, billow, thinning out
function dust(f) {
  const w = [26, 36, 40][f], h = [16, 22, 24][f], b = new Buf(w, h)
  const blobs = [[[0.3, 0.75, 5], [0.55, 0.6, 6], [0.75, 0.78, 4.5]], [[0.2, 0.74, 6], [0.42, 0.5, 7.5], [0.66, 0.46, 7], [0.84, 0.72, 5.5]], [[0.16, 0.6, 5], [0.38, 0.34, 6], [0.64, 0.3, 6], [0.86, 0.56, 5]]][f]
  for (const [x, y, r] of blobs) b.disc(x * w, y * h, r, "D")
  for (const [x, y, r] of blobs) { b.disc(x * w - 1, y * h - 1.2, r - 1.6, "d"); b.disc(x * w + 1.4, y * h + 1.6, r * 0.45, "n") }
  if (f === 2) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x + y) % 2 === 0 && hash(x, y + 140) < 0.55) b.d[y][x] = "."   // breaking up
  if (f < 2) b.outline("n")
  return b
}
for (let f = 0; f < 3; f++) { const b = dust(f); prop(`dust_${f}`, b, [Math.floor(b.w / 2), b.h - 1]) }
const P_NAMES = Object.keys(META.props)

// ---------------------------------------------------------------------------------------------
// animations: frame lists + per-frame ms, one layer each. Anims with the same name after the layer
// prefix (wake, head_wake, fistL_wake ...) have the same step count and timings: start them together.
// `_p3` = the RED RAGE set. `impact` = indices where the hit lands; other events are named.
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
const WAKE = [700, 520, 460, 460, 360], DEATH = [520, 700, 700, 800]
AN.dormant = Aa(["body_dormant"], [1000], { loop: true })
AN.wake = Aa(["body_dormant", "body_wake_0", "body_wake_1", "body_wake_2", "body_idle_0"], WAKE, { events: { 1: "rumble", 2: "rocks", 3: "rocks" } })
AN.death = Aa(["body_death_0", "body_death_1", "body_death_2", "body_death_3"], DEATH, { events: { 0: "rumble", 3: "closed" } })
AN.head_dormant = Aa(["head_dormant"], [1000], { loop: true })
AN.head_wake = Aa(["head_dormant", "head_wake_0", "head_wake_1", "head_wake_2", "head_idle_0"], WAKE, { events: { 3: "ignite" } })
AN.head_death = Aa(["head_death_0", "head_death_1", "head_death_2", "head_death_3"], DEATH)
for (const [sfx, pre] of [["", "body_"], ["_p3", "body_rg_"]]) {
  const fast = sfx ? 0.75 : 1, ms = (list) => list.map((v) => Math.round(v * fast))
  AN["idle" + sfx] = Aa([`${pre}idle_0`, `${pre}idle_1`], sfx ? 420 : 800, { loop: true })
  AN["stomp" + sfx] = Aa([`${pre}idle_0`, `${pre}stomp_0`, `${pre}stomp_1`, `${pre}idle_1`], ms([160, 480, 260, 260]), { impact: [2] })   // the shockwave leaves on the drop
  AN["roar" + sfx] = Aa([`${pre}idle_0`, `${pre}roar`, `${pre}roar`, `${pre}idle_1`], ms([200, 520, 480, 260]))
  AN["summon" + sfx] = Aa([`${pre}idle_0`, `${pre}glow`, `${pre}idle_1`, `${pre}glow`, `${pre}idle_0`], ms([200, 360, 160, 420, 240]), { events: { 3: "summon" } })
  AN["hurt" + sfx] = Aa([`${pre}hurt`], [320])
}
AN.charge_p3 = Aa(["body_rg_charge_0", "body_rg_charge_1"], 140, { loop: true })                              // Earthsplitter wind-up: loop while the charge bar fills
AN.release_p3 = Aa(["body_rg_charge_1", "body_rg_release", "body_rg_release", "body_rg_idle_0"], [120, 200, 360, 300], { impact: [1] })
for (const [sfx, pre] of [["", "head_"], ["_p3", "head_rg_"]]) {
  const fast = sfx ? 0.75 : 1, ms = (list) => list.map((v) => Math.round(v * fast))
  AN["head_idle" + sfx] = Aa([`${pre}idle_0`, `${pre}idle_1`], sfx ? 420 : 800, { loop: true })
  AN["head_roar" + sfx] = Aa([`${pre}idle_0`, `${pre}roar_0`, `${pre}roar_1`, `${pre}roar_1`, `${pre}roar_0`, `${pre}idle_1`], ms([120, 120, 480, 480, 120, 220]), { events: { 2: "roar" } })
  AN["head_hurt" + sfx] = Aa([`${pre}hurt`], [320])
}
AN.head_charge_p3 = Aa(["head_rg_charge_0", "head_rg_charge_1"], 140, { loop: true })
AN.head_release_p3 = Aa(["head_rg_charge_1", "head_rg_release", "head_rg_release", "head_rg_idle_0"], [120, 200, 360, 300])
for (const ln of ["fistL", "fistR"]) {
  AN[`${ln}_dormant`] = Aa([`${ln}_dormant`], [1000], { loop: true })
  AN[`${ln}_wake`] = Aa([`${ln}_dormant`, `${ln}_dormant`, `${ln}_wake`, `${ln}_wake`, `${ln}_rest_0`], WAKE)
  AN[`${ln}_death`] = Aa([`${ln}_rest_0`, `${ln}_death_0`, `${ln}_death_1`, `${ln}_death_1`], DEATH)
  for (const [sfx, pre] of [["", `${ln}_`], ["_p3", `${ln}_rg_`]]) {
    const fast = sfx ? 0.75 : 1, ms = (list) => list.map((v) => Math.round(v * fast))
    AN[`${ln}_rest${sfx}`] = Aa([`${pre}rest_0`, `${pre}rest_1`], sfx ? 420 : 800, { loop: true })
    AN[`${ln}_raise${sfx}`] = Aa([`${pre}rest_0`, `${pre}lift`, `${pre}raise`], ms([140, 200, 520]), { events: { 2: "up" } })       // ends held high (the telegraph)
    AN[`${ln}_slam${sfx}`] = Aa([`${pre}raise`, `${pre}slam`, `${pre}planted`], ms([160, 90, 420]), { impact: [2] })              // ends planted
    AN[`${ln}_planted${sfx}`] = Aa([`${pre}planted`], [600], { loop: true })                                                      // the fist as a target
    AN[`${ln}_planted_hit${sfx}`] = Aa([`${pre}planted_hit`, `${pre}planted`], [220, 160])
    AN[`${ln}_lift${sfx}`] = Aa([`${pre}planted`, `${pre}lift`, `${pre}rest_0`], ms([200, 280, 240]), { events: { 1: "free" } })   // pulls free and comes back to rest
    // the whole Fist Slam in one go: raise -> hold -> slam -> planted
    AN[`${ln}_fistslam${sfx}`] = Aa([`${pre}rest_0`, `${pre}lift`, `${pre}raise`, `${pre}slam`, `${pre}planted`], ms([140, 200, 560, 90, 420]), { impact: [4], events: { 2: "up" } })
  }
  AN[`${ln}_charge_p3`] = Aa([`${ln}_rg_charge_0`, `${ln}_rg_charge_1`], 140, { loop: true })
  AN[`${ln}_release_p3`] = Aa([`${ln}_rg_charge_1`, `${ln}_rg_slam`, `${ln}_rg_planted`, `${ln}_rg_planted`], [120, 200, 360, 300], { impact: [2] })
}
AN.shock = Aa(["shock_0", "shock_1", "shock_1", "shock_2"], [80, 100, 100, 120], { loop: true })
AN.lava = Aa(["lava_0", "lava_1"], 260, { loop: true })
AN.crack_open = Aa(["crack_0", "crack_1", "crack_2"], [160, 160, 400])
AN.crack_close = Aa(["crack_2", "crack_1", "crack_0"], [300, 300, 600])
AN.dust = Aa(["dust_0", "dust_1", "dust_2"], [90, 130, 180])
// moves that use several layers: which anim on which layer, and when to start it (ms)
const both = (name, sfx = "") => [{ layer: "body", anim: name + sfx, at: 0 }, { layer: "head", anim: `head_${name}${sfx}`, at: 0 }, { layer: "fistL", anim: `fistL_${name}${sfx}`, at: 0 }, { layer: "fistR", anim: `fistR_${name}${sfx}`, at: 0 }]
META.sequences = {
  wake: both("wake"), death: both("death"),
  doubleSlam: [{ layer: "fistL", anim: "fistL_fistslam", at: 0 }, { layer: "fistR", anim: "fistR_fistslam", at: 520 }],          // block the first, dodge the second
  doubleSlam_p3: [{ layer: "fistL", anim: "fistL_fistslam_p3", at: 0 }, { layer: "fistR", anim: "fistR_fistslam_p3", at: 390 }],
  roar: [{ layer: "body", anim: "roar", at: 0 }, { layer: "head", anim: "head_roar", at: 0 }],
  roar_p3: [{ layer: "body", anim: "roar_p3", at: 0 }, { layer: "head", anim: "head_roar_p3", at: 0 }],
  earthsplitterCharge: both("charge", "_p3"), earthsplitterRelease: both("release", "_p3"),
}

// ---------------------------------------------------------------------------------------------
// previews: contact sheets and assembled mock-ups (layers attached the way the runtime does it)
// ---------------------------------------------------------------------------------------------
const contact = (name, list, w, h, cols) => sprite(name, { w: w * cols, h: h * Math.ceil(list.length / cols) },
  rect(0, 0, w * cols, h * Math.ceil(list.length / cols), BG),
  ...list.map((n, i) => stamp(n, (i % cols) * w, Math.floor(i / cols) * h)))
contact("rumble_contact_body", B_NAMES, BW, BH, 5)
contact("rumble_contact_head", H_NAMES, HW, HH, 7)
contact("rumble_contact_fists", F_NAMES, FW, FH, 10)
sprite("rumble_contact_fistL", { w: FW * 6, h: FH }, rect(0, 0, FW * 6, FH, BG), ...["rest_0", "lift", "raise", "slam", "planted", "planted_hit"].map((n, i) => stamp(`fistL_${n}`, i * FW, 0)))
sprite("rumble_contact_props", { w: 300, h: 80 }, rect(0, 0, 300, 80, FLOOR),
  stamp("rock_l", 4, 4), stamp("rock_m", 34, 8), stamp("rock_s", 56, 12), ...[0, 1, 2, 3].map((i) => stamp(`debris_${i}`, 72 + i * 11, 12)),
  ...[0, 1, 2].map((i) => stamp(`shock_${i}`, 4 + i * 60, 34)), stamp("lava_0", 122, 6), stamp("lava_1", 180, 6),
  ...[0, 1, 2].map((i) => stamp(`crack_${i}`, 190, 28 + i * 17)), stamp("dust_0", 258, 4), stamp("dust_1", 256, 24), stamp("dust_2", 256, 50))

// the titan with its body cell's top-left at (x, y); fz = how far in front of the body the fists stand
const FZ = 10
function mock(x, y, bodyF, headF, fl, fr) {
  const at = META.layers.body.frames[bodyF], out = [stamp(bodyF, x, y)]
  if (headF) out.push(stamp(headF, x + at.neck[0] - HP[0], y + at.neck[1] - HP[1]))
  if (fl) out.push(stamp(fl, x + at.fistL[0] - F_ANCHOR.L[0], y + at.fistL[1] + FZ - F_ANCHOR.L[1]))
  if (fr) out.push(stamp(fr, x + at.fistR[0] - F_ANCHOR.R[0], y + at.fistR[1] + FZ - F_ANCHOR.R[1]))
  return out
}
const TOP = 62, MH = TOP + BH + 22
const scene = (name, cols, ...items) => sprite(name, { w: cols * 250 + 10, h: MH }, rect(0, 0, cols * 250 + 10, MH, BG), rect(0, TOP + GY + 3, cols * 250 + 10, MH, FLOOR), ...items)
const hero = (x) => rect(x, TOP + GY + FZ - 30, 3, 32, "k") // the hero's height
const col = (i) => 22 + i * 250
// the five looks: dormant · idle · slam · rage · death
scene("rumble_assembled", 5, hero(6),
  ...mock(col(0), TOP, "body_dormant", "head_dormant", "fistL_dormant", "fistR_dormant"),
  ...mock(col(1), TOP, "body_idle_0", "head_idle_0", "fistL_rest_0", "fistR_rest_0"),
  ...mock(col(2), TOP, "body_idle_1", "head_idle_1", "fistL_planted", "fistR_raise"),
  ...mock(col(3), TOP, "body_rg_roar", "head_rg_roar_1", "fistL_rg_rest_1", "fistR_rg_rest_1"),
  ...mock(col(4), TOP, "body_death_2", "head_death_2", "fistL_death_1", "fistR_death_1"))
scene("rumble_wake", 5,
  ...mock(col(0), TOP, "body_dormant", "head_dormant", "fistL_dormant", "fistR_dormant"),
  ...mock(col(1), TOP, "body_wake_0", "head_wake_0", "fistL_dormant", "fistR_dormant"),
  ...mock(col(2), TOP, "body_wake_1", "head_wake_1", "fistL_wake", "fistR_wake"),
  ...mock(col(3), TOP, "body_wake_2", "head_wake_2", "fistL_wake", "fistR_wake"),
  ...mock(col(4), TOP, "body_roar", "head_roar_1", "fistL_rest_0", "fistR_rest_0"))
scene("rumble_moves", 5,
  ...mock(col(0), TOP, "body_stomp_1", "head_idle_0", "fistL_rest_0", "fistR_rest_0"), stamp("shock_1", col(0) - 20, TOP + GY + FZ - SKH + 6),
  ...mock(col(1), TOP, "body_idle_0", "head_idle_0", "fistL_slam", "fistR_lift"),
  ...mock(col(2), TOP, "body_glow", "head_roar_0", "fistL_rest_1", "fistR_rest_1"),
  ...mock(col(3), TOP, "body_hurt", "head_hurt", "fistL_planted_hit", "fistR_rest_0"),
  ...mock(col(4), TOP, "body_rg_charge_1", "head_rg_charge_1", "fistL_rg_charge_1", "fistR_rg_charge_0"))
scene("rumble_death", 5,
  ...mock(col(0), TOP, "body_rg_release", "head_rg_release", "fistL_rg_planted", "fistR_rg_planted"),
  ...mock(col(1), TOP, "body_death_0", "head_death_0", "fistL_rest_0", "fistR_rest_0"),
  ...mock(col(2), TOP, "body_death_1", "head_death_1", "fistL_death_0", "fistR_death_0"),
  ...mock(col(3), TOP, "body_death_2", "head_death_2", "fistL_death_1", "fistR_death_1"),
  ...mock(col(4), TOP, "body_death_3", "head_death_3", "fistL_death_1", "fistR_death_1"))
// the dormant mountain on its own (transparent): the zone's far background can use this very picture
sprite("rumble_mountain", { w: BW + 20, h: BH + 30 }, ...mock(10, 20, "body_dormant", "head_dormant", "fistL_dormant", "fistR_dormant"))
sprite("rumble_faces", { w: HW * 4, h: HH }, rect(0, 0, HW * 4, HH, BG), stamp("head_idle_0", 0, 0), stamp("head_roar_1", HW, 0), stamp("head_rg_idle_0", HW * 2, 0), stamp("head_rg_roar_1", HW * 3, 0))

META.sheet = [...B_NAMES, ...H_NAMES, ...F_NAMES, ...P_NAMES]
console.log("@@RUMBLEMETA" + JSON.stringify(META))
