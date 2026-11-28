// Red Rumble nomad seller: a stout hooded traveller with a moustache, a mustard scarf, a huge
// backpack (bedroll, scroll, dangling pot) and a walking stick with a lantern on its crook.
// Same pixel scale, outline colour and warm browns as the hero (art/hero.px.js).
// Two drawn directions: S (front) and E (side, facing right); W is E mirrored at runtime.
// Every frame is one 47x48 cell with the soles on the same pixel (the anchor is the cell's centre
// column, so a mirrored frame needs no shift).
// Build with   node art/build-seller.mjs   -> public/sprites/seller.png + seller.json

pal({
  k: "#30160d", // outline (the hero's dark brown)
  K: "#47261c", // soft inner outline
  V: "#472a5e", v: "#6b3f8a", m: "#9263b0", // hood and cloak: shadow, base, light
  S: "#dca07c", s: "#f3bc97", N: "#e89478", // skin, cheek
  e: "#1e0d08", // eyes
  W: "#f7f1e3", w: "#d9cdb8", // moustache
  Y: "#c48a2a", y: "#ecc04a", z: "#f8e07a", // scarf / lantern glow (the Plains hay yellows)
  T: "#5a3324", t: "#7d4a30", u: "#a2683f", // pack leather, stick
  C: "#cfa684", c: "#ecd0ad", x: "#f7e6cc", // bedroll, scroll (the hero's shirt creams)
  R: "#6f2b25", r: "#96392f", q: "#b8523f", // straps, ribbon (the hero's scarf reds)
  G: "#6f6a72", g: "#b4b8c4", L: "#f1f3f7", // steel: pot, lantern frame
  P: "#54322a", p: "#673e30", // trousers
  B: "#40221a", b: "#4f2d23", // boots
})

const W = 47, H = 48, GY = 44 // GY = the sole row; nothing is drawn below GY + 1
const HEAD_Y = 15

// ---------------------------------------------------------------------------------------------
// key-buffer rasteriser (the hero's): layers are composed here, pxl only gets the finished grid
// ---------------------------------------------------------------------------------------------
class Buf {
  constructor(w = W, h = H) { this.w = w; this.h = h; this.d = Array.from({ length: h }, () => Array(w).fill(".")) }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? "." : this.d[y][x] }
  set(x, y, k) { if (k !== "." && x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y][x] = k }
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
const layer = (fn) => { const b = new Buf(); fn(b); return b }
// hand-drawn grids must be rectangular (a short row is a typo)
function G(name, str, w) {
  const rs = str.trim().split("\n").map((r) => r.trim())
  rs.forEach((r, i) => { if (r.length !== w) console.log(`!! grid ${name} row ${i}: ${r.length} wide, expected ${w}`) })
  return rs
}

// ---------------------------------------------------------------------------------------------
// Hand-drawn parts
// ---------------------------------------------------------------------------------------------
// front head: a round hood, the face in its shadow, two eyes, rosy cheeks and a big moustache
const HEAD_S = G("HEAD_S", `
......vvmvv......
....vvvmmvvvv....
...vvmmvvvvvvv...
..vvmmvvvvvvvvv..
.vvmvvvvvvvvvvVv.
.vmvvVVVVVVVvvVv.
vvmvVVsssssVVvvVv
vvvVVsssssssVVvVv
vvvVsssssssssVvVV
vvvVssesssesSVvVV
vvvVssesssesSVvVV
.vvVsNssSssNSVVV.
.vvVWWWWSWWWWVVV.
..vVVWWsssWwVVV..
...VVVsssSVVVV...
....VVVVVVVVV....`, 17)
// side head, looking right: both eyes show (like the hero's side view)
const HEAD_E = G("HEAD_E", `
....vvmvv......
..vvvmmvvvv....
.vvmmvvvvvvv...
.vmmvvvvvvvvv..
vvmvvvvvvvvvvv.
vvmvvvvvVVVVVvv
vvvvvvvVVsssssV
vvvvvvVVsssssss
vvvvvvVssessess
VvvvvvVssessess
VvvvvvVsNsssNsS
.VvvvvVVWWWSWW.
.VVvvvvVVWWsWw.
..VVvvvvVVssS..
...VVVVVVVVV...
....VVVVVV.....`, 15)
// eye edits per expression: [x, y, key] in head-grid pixels
const EYES = {
  S: {
    happy: [[6, 9, "s"], [10, 9, "s"], [6, 10, "s"], [10, 10, "s"], [5, 10, "e"], [6, 9, "e"], [7, 10, "e"], [9, 10, "e"], [10, 9, "e"], [11, 10, "e"]],
    blink: [[6, 9, "s"], [10, 9, "s"], [5, 10, "e"], [11, 10, "e"]],
  },
  E: {
    happy: [[9, 8, "s"], [12, 8, "s"], [9, 9, "s"], [12, 9, "s"], [7, 9, "e"], [8, 8, "e"], [9, 9, "e"], [12, 9, "e"], [13, 8, "e"], [14, 9, "e"]],
    blink: [[9, 8, "s"], [12, 8, "s"], [8, 9, "e"], [13, 9, "e"]],
  },
}
function head(dir, eyes) {
  const g = (dir === "S" ? HEAD_S : HEAD_E).map((r) => r.split(""))
  for (const [x, y, k] of (eyes && EYES[dir][eyes]) || []) g[y][x] = k
  return g.map((r) => r.join(""))
}

const WRAP = G("WRAP", `
.yyyyyyyyy.
yzyyyyyyyyY
.YYyyyyYYY.`, 11)
const LANTERN = G("LANTERN", `
.GgG.
GzzyG
GzyyG
GyyYG
.GGG.`, 5)
const POT = G("POT", `
GKKKG
GgLgG
GgggG
.GGG.`, 5)
const ROLL_END = G("ROLL_END", `
.xxxx.
xcCCcc
xCxcCc
xCccCC
.cCCC.`, 6)

// side legs: the hero's sets (near leg p/b, far leg P/B), drawn at x = 15, y = GY - 4
const LEGS_E = {
  stand: `
....ppppppp.....
...PPPP.pppp....
...PPP..pppp....
...BBB..bbbb....
...BBBB..bbbb...`,
  walkA: `
....ppppppp.....
...PPPPppppp....
..PPPP...pppp...
.BBBB.....bbbb..
.BBBB.....bbbbb.`,
  passA: `
....ppppppp.....
....PPPpppp.....
...BBBPpppp.....
...BBB.bbbb.....
.......bbbbb....`,
  walkB: `
....ppppppp.....
...ppppPPPPP....
..pppp...PPPP...
.bbbb.....BBBB..
.bbbb.....BBBBB.`,
  passB: `
....ppppppp.....
....pppPPPP.....
...bbbpPPPP.....
...bbb.BBBB.....
.......BBBBB....`,
}
for (const [k, v] of Object.entries(LEGS_E)) LEGS_E[k] = G("LEGS_" + k, v, 16)

function legsFront(b, liftL = 0, liftR = 0) {
  const leg = (x, lift, far) => {
    const n = Math.max(0, 2 - lift)
    b.rect(x, GY - 3, 3, n, far ? "P" : "p")
    b.rect(x - (far ? 0 : 1), GY - 3 + n, 4, 2, far ? "B" : "b")
  }
  b.rect(19, GY - 4, 7, 1, "p")
  leg(19, liftL, false)
  leg(23, liftR, true)
}

// a sleeve from the shoulder and a 3x3 fist centred on (hx, hy)
function arm(b, sx, sy, hx, hy) {
  const steep = Math.abs(hy - sy) >= Math.abs(hx - sx)
  b.line(sx, sy, hx, hy, "v")
  if (steep) b.line(sx + 1, sy, hx + 1, hy, "V")
  else b.line(sx, sy + 1, hx, hy + 1, "V")
  b.rect(hx - 1, hy - 1, 3, 3, "s")
  b.set(hx + 1, hy + 1, "S"); b.set(hx, hy + 1, "S")
}

// walking stick with a crook and a lantern on a short chain. (x, top..bottom); the crook bends
// towards +x. sway = the lantern's swing in px.
function stick(b, x, top, bottom, sway = 0) {
  for (let y = top; y <= bottom; y++) b.set(x, y, y % 7 === 3 ? "t" : "u")
  b.set(x + 1, top - 1, "u"); b.set(x + 2, top - 2, "u"); b.set(x + 3, top - 2, "u"); b.set(x + 4, top - 1, "t")
  b.set(x + 4, top, "G")
  b.grid(x + 2 + sway, top + 1, LANTERN)
}

// ---------------------------------------------------------------------------------------------
// One frame = one pose description
//   bob: body down (px) · legs · stick: [dx, dy] · sway: lantern · pot: swing of the pot
//   wave: [hx, hy] raised hand (front view) · raise: stick lifted (side view greet) · eyes · tail
// ---------------------------------------------------------------------------------------------
function composeS(s) {
  const bob = s.bob || 0
  const [sdx, sdy] = s.stick || [0, 0]
  const b = new Buf()
  const pack = layer((l) => {
    const y0 = 14 + bob
    l.rect(12, y0, 19, 25 - bob, "t")
    l.rect(12, y0, 19, 1, "u"); l.rect(12, y0, 1, 24 - bob, "u")
    l.rect(29, y0 + 1, 2, 24 - bob, "T"); l.rect(12, 38, 19, 1, "T")
    for (const [x, y] of [[12, y0], [30, y0], [12, 38], [30, 38]]) l.d[y][x] = "."
    // side pockets peeking out past the cloak
    l.rect(12, 30 + bob, 2, 1, "T")
    // bedroll strapped across the top
    l.rect(13, y0 - 4, 17, 4, "c"); l.rect(13, y0 - 4, 17, 1, "x"); l.rect(13, y0 - 1, 17, 1, "C")
    l.d[y0 - 4][13] = "."; l.d[y0 - 1][13] = "."; l.d[y0 - 4][29] = "."; l.d[y0 - 1][29] = "."
    l.rect(13, y0 - 3, 1, 2, "C"); l.rect(29, y0 - 3, 1, 2, "C")
    l.rect(17, y0 - 4, 1, 5, "r"); l.rect(25, y0 - 4, 1, 5, "r")
  })
  const extras = layer((l) => {
    const y0 = 14 + bob
    // scroll poking out of the top
    l.line(15, y0 - 3, 12, y0 - 8, "x"); l.line(16, y0 - 3, 13, y0 - 8, "c")
    l.set(14, y0 - 5, "r"); l.set(13, y0 - 5, "r")
    // pot dangling from the side
    const px = 7 + (s.pot || 0)
    l.set(11, 25 + bob, "T"); l.set(10, 26 + bob, "T"); l.set(px + 2, 27 + bob, "T")
    l.grid(px, 28 + bob, POT)
  })
  const legs = layer((l) => legsFront(l, ...(s.legs || [0, 0])))
  const cloak = layer((l) => {
    for (let y = 31; y <= 41; y++) {
      const g = Math.floor((y - 31) / 4), x0 = 17 - g, x1 = 27 + g, yy = Math.min(41, y + bob)
      l.rect(x0, yy, x1 - x0 + 1, 1, "v")
      l.set(x0, yy, "m"); l.set(x1, yy, "V"); l.set(x1 - 1, yy, "V")
    }
    l.rect(16, 41, 13, 1, "V")
    // pack straps and the cloak's seam
    l.rect(19, 33 + bob, 1, 4, "t"); l.rect(25, 33 + bob, 1, 4, "t")
    l.rect(22, 35 + bob, 1, 6 - bob, "V")
  })
  const scarf = layer((l) => {
    l.grid(17, 30 + bob, WRAP)
    const t = s.tail || 0
    l.rect(19 + t, 33 + bob, 2, 3, "y"); l.rect(20 + t, 33 + bob, 1, 3, "Y"); l.set(19 + t * 2, 36 + bob, "y")
  })
  const hd = layer((l) => l.grid(14, HEAD_Y + bob, head("S", s.eyes)))
  const freeArm = layer((l) => {
    if (s.wave) arm(l, 16, 33 + bob, s.wave[0], s.wave[1] + bob)
    else { l.rect(15, 32 + bob, 2, 5, "v"); l.rect(15, 32 + bob, 1, 5, "m"); l.rect(15, 37 + bob, 2, 2, "s"); l.set(16, 38 + bob, "S") }
  })
  const sx = 33 + sdx
  const stk = layer((l) => stick(l, sx, 14 + sdy, GY + sdy, s.sway || 0))
  const stickArm = layer((l) => arm(l, 28, 33 + bob, sx, 35 + bob + sdy))

  b.over(pack, null).over(extras, "K").over(legs, null).over(cloak, "K")
  b.over(scarf, "K").over(hd, "K").over(freeArm, "K").over(stk, "K").over(stickArm, "K")
  return finish(b)
}

function composeE(s) {
  const bob = s.bob || 0
  const [sdx, sdy] = s.stick || [0, 0]
  const b = new Buf()
  const pack = layer((l) => {
    const y0 = 14 + bob
    l.rect(8, y0, 12, 25 - bob, "t")
    l.rect(8, y0, 12, 1, "u"); l.rect(8, y0, 1, 24 - bob, "u")
    l.rect(8, 37, 12, 2, "T")
    l.d[y0][8] = "."; l.d[38][8] = "."; l.d[y0][19] = "."; l.set(9, y0 + 1, "u")
    l.rect(9, y0 + 5, 10, 1, "T")                          // flap
    l.rect(13, y0 + 6, 1, 2, "y")                          // buckle
    l.rect(10, 26 + bob, 7, 7, "u"); l.rect(10, 26 + bob, 7, 1, "T"); l.rect(10, 32 + bob, 7, 1, "T") // pocket
    l.rect(10, 27 + bob, 1, 5, "T"); l.rect(16, 27 + bob, 1, 5, "T"); l.set(13, 28 + bob, "y")
    l.grid(11, y0 - 5, ROLL_END)                           // the bedroll, seen end-on
    l.rect(10, y0 - 1, 8, 1, "r")
  })
  const extras = layer((l) => {
    const y0 = 14 + bob
    l.line(10, y0 - 2, 7, y0 - 7, "x"); l.line(11, y0 - 2, 8, y0 - 7, "c")
    l.set(9, y0 - 4, "r"); l.set(8, y0 - 4, "r")
    const px = 3 + (s.pot || 0)
    l.set(7, 26 + bob, "T"); l.set(px + 3, 27 + bob, "T")
    l.grid(px, 28 + bob, POT)
  })
  const legs = layer((l) => l.grid(15, GY - 4, LEGS_E[s.legs || "stand"]))
  const cloak = layer((l) => {
    for (let y = 31; y <= 41; y++) {
      const g = Math.floor((y - 31) / 4), x0 = 19 - (g > 1 ? 1 : 0), x1 = 26 + (g > 0 ? 1 : 0), yy = Math.min(41, y + bob)
      l.rect(x0, yy, x1 - x0 + 1, 1, "v")
      l.set(x0, yy, "V")
    }
    l.rect(18, 41, 10, 1, "V")
    l.rect(21, 33 + bob, 1, 4, "t")                        // pack strap
  })
  const scarf = layer((l) => {
    l.rect(19, 30 + bob, 9, 2, "y"); l.rect(19, 31 + bob, 9, 1, "Y"); l.set(20, 30 + bob, "z"); l.set(28, 30 + bob, "y")
    const t = s.tail || 0
    l.rect(25, 32 + bob, 2, 3, "y"); l.rect(26, 32 + bob, 1, 3, "Y"); l.set(25 + t, 35 + bob, "y"); l.set(26 + t, 35 + bob, "Y")
  })
  const hd = layer((l) => l.grid(16, HEAD_Y + bob, head("E", s.eyes)))
  const sx = 32 + sdx
  const stk = layer((l) => stick(l, sx, 14 + sdy, GY + sdy, s.sway || 0))
  const stickArm = layer((l) => arm(l, 23, 33 + bob, sx, 34 + bob + sdy))

  b.over(pack, null).over(extras, "K").over(legs, null).over(cloak, "K")
  b.over(scarf, "K").over(hd, "K").over(stk, "K").over(stickArm, "K")
  return finish(b)
}

function finish(b) {
  b.outline("k")
  for (let y = GY + 2; y < H; y++) for (let x = 0; x < W; x++) b.d[y][x] = "." // nothing below the soles
  return b
}

const POSE_S = {
  idle_0: {},
  idle_1: { sway: 1, tail: 0 },
  idle_2: { bob: 1, sway: 1 },
  idle_3: { bob: 1 },
  walk_0: { legs: [0, 1], stick: [0, -2], sway: -1, pot: 1 },
  walk_1: { bob: 1, sway: 0, pot: 0 },
  walk_2: { legs: [1, 0], stick: [0, -1], sway: 1, pot: -1 },
  walk_3: { bob: 1, sway: 0, pot: 0 },
  // greet: the free hand goes up and waves, eyes smile
  wave_0: { wave: [10, 27], bob: 1, eyes: "happy" },
  wave_1: { wave: [8, 22], eyes: "happy", sway: 1 },
  wave_2: { wave: [11, 20], eyes: "happy", sway: -1, pot: 1 },
}
const POSE_E = {
  idle_0: {},
  idle_1: { sway: 1 },
  idle_2: { bob: 1, sway: 1 },
  idle_3: { bob: 1 },
  walk_0: { legs: "walkA", bob: 1, stick: [2, -2], sway: -1, pot: -1 },
  walk_1: { legs: "passA", stick: [1, 0], sway: 0 },
  walk_2: { legs: "walkB", bob: 1, stick: [0, 0], sway: 1, pot: 1 },
  walk_3: { legs: "passB", stick: [1, -1], sway: 0 },
  // greet from the side: he hails you with the lantern staff
  wave_0: { stick: [0, -2], bob: 1, eyes: "happy" },
  wave_1: { stick: [1, -6], eyes: "happy", sway: 1 },
  wave_2: { stick: [2, -4], bob: 1, eyes: "happy", sway: -1, pot: -1 },
}

const META = { cell: [W, H], anchor: [W / 2, GY + 2], bodyPx: 32, height: 2.2, dirs: ["S", "E"], frames: {}, anims: {} }
const emit = (name, b) => sprite(name, { w: W, h: H }, b.str())
for (const [n, s] of Object.entries(POSE_S)) {
  emit("S_" + n, composeS(s))
  if (n.startsWith("idle")) emit("S_" + n + "b", composeS({ ...s, eyes: "blink" }))
}
for (const [n, s] of Object.entries(POSE_E)) {
  emit("E_" + n, composeE(s))
  if (n.startsWith("idle")) emit("E_" + n + "b", composeE({ ...s, eyes: "blink" }))
}

// animations: frame names without the direction prefix, per-frame ms.
// idle frames also exist with closed eyes as <frame>b (the runtime blinks with them).
META.anims = {
  idle: { frames: ["idle_0", "idle_1", "idle_2", "idle_3"], ms: [480, 480, 480, 480], loop: true },
  walk: { frames: ["walk_0", "walk_1", "walk_2", "walk_3"], ms: [170, 170, 170, 170], loop: true },
  wave: { frames: ["wave_0", "wave_1", "wave_2", "wave_1", "wave_2", "wave_1", "wave_0"], ms: [110, 150, 150, 150, 150, 150, 120] },
}

// review strips (not part of the sheet)
const strip = (name, list) => sprite(name, { w: W * list.length, h: H }, ...list.map((n, i) => stamp(n, i * W, 0)))
for (const d of ["S", "E"]) {
  strip(`zz_${d}_idle`, ["idle_0", "idle_1", "idle_2", "idle_3"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_walk`, ["walk_0", "walk_1", "walk_2", "walk_3"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_wave`, ["idle_0b", "wave_0", "wave_1", "wave_2"].map((n) => `${d}_${n}`))
}
strip("zz_dirs", ["S_idle_0", "E_idle_0"])

sheet("seller", ["S_*", "E_*"], { cols: 8 })
console.log("@@SELLERMETA" + JSON.stringify(META))
