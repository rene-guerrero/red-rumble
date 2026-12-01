// Red Rumble – Whisper Forest enemies as pixel-art sprites (docs/forest-plan.md):
//   Puffcap (grumpy healer mushroom), Thornling (one-eyed bramble ball), Nightwing (dusk owl),
//   Stumpkin (armoured tree stump) and Wisp (blue flame), plus their props (spore cloud, needle,
//   root burst).
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline (the Wisp, a
// light source, gets a deep-navy one). ONE view per enemy: three-quarter front, facing screen-LEFT
// (towards the hero); the runtime mirrors a frame when it has to look right.
// Everything is drawn procedurally from a pose description, so a new frame is one line.
// Build with   node art/build-forest-enemies.mjs small   (npm run forest-enemies)
//   -> public/sprites/forest-enemies.png + forest-enemies.json   (runtime: src/zones/sprite-enemy.js)

include("enemy-lib.px.js")
const { Buf, rad } = globalThis.EL

pal({
  k: "#30160d", // outline (the hero's)
  K: "#47261c", // soft inner outline
  W: "#ffffff", w: "#cfd6e6", // white, its shade
  // puffcap: cap shadow / base / light · cream light / base / shade · gills · cheek
  A: "#1b7f86", B: "#2fbfb3", C: "#7fe8cf", S: "#fff7dc", s: "#f6dfb4", x: "#d6ae84", X: "#b3835f", p: "#f08a7a",
  // spores: light, base, deep · heal / root-magic green: light, base
  V: "#e3c2ff", v: "#b784e8", 1: "#7a4fb5", h: "#c9ffb0", H: "#5fe07a",
  // thornling: bramble deep / base / light · thorn shade / base / tip · eye amber, iris rim
  D: "#22362f", d: "#3b6646", b: "#679a52", m: "#8a5236", n: "#c98a5a", N: "#f6dfae", e: "#ffb62e", E: "#e2562e",
  // leaves (the Plains foliage lights) · berry / toadstool red
  l: "#7cc653", L: "#b6e06c", r: "#b0304a", q: "#f0607a",
  // nightwing: feather shadow / base / light · wing plum, dusk-pink tip · belly base / light / tick
  F: "#2f2a63", f: "#4b4391", j: "#7468c4", M: "#7a3f86", P: "#d06a94", y: "#f3b58c", Y: "#ffe0b8", z: "#c9826f",
  // face disc, its light · eye rim, eye · beak / talon, its shade
  a: "#b9a8e6", g: "#ddd0f7", O: "#ff9d2e", 2: "#ffe45c", o: "#f08a2a", Q: "#b85a1e",
  // stumpkin: bark deep / shadow / base / light / edge · cut wood, ring · moss shadow / base · hollow
  I: "#3f2319", T: "#5a3324", t: "#7d4a30", u: "#a2683f", U: "#c9955c", 3: "#e6c38a", 4: "#c99a62", 5: "#2a6a48", 6: "#43984a", Z: "#24141a",
  // dust: light, shade
  7: "#cdb88f", 8: "#a8916c",
  // wisp: outline navy · deep / mid blue · cyan · core
  0: "#16215c", 9: "#2b49c8", i: "#3f8cf5", c: "#8fe3ff", R: "#e9fcff",
})

const BG = "#3d7a52" // preview background only (forest floor)
const hash = (a, b) => { let t = (a * 374761393 + b * 668265263) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
const lerp = (a, b, k) => a + (b - a) * k
const dir = (a) => [Math.cos(rad(a)), Math.sin(rad(a))] // screen degrees: 0 right, 90 down, 180 left, 270 up
// paint every pixel fn(x, y) returns a key for
const fill = (b, fn) => { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const k = fn(x, y); if (k) b.set(x, y, k) } return b }
const layer = (W, H, fn) => { const b = new Buf(W, H); fn(b); return b }
const spark = (b, x, y, k, big) => { b.set(x, y, k); if (big) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(x + dx, y + dy, k) }

const META = { px: 2.2 / 32, sprites: {} }
function register(name, cell, anchor, pivot, anims, extra = {}) { META.sprites[name] = { cell, anchor, pivot, anims, ...extra } }
// an animation; `impact` = indices into frames where the hit lands (also written as events for the runtime)
function A(frames, ms, o = {}) {
  const a = { frames, ms: typeof ms === "number" ? frames.map(() => ms) : ms }
  if (o.loop) a.loop = true
  const ev = { ...(o.events || {}) }
  if (o.impact) { a.impact = o.impact; for (const i of o.impact) ev[i] = "impact" }
  if (Object.keys(ev).length) a.events = ev
  return a
}
const emit = (name, b) => sprite(name, { w: b.w, h: b.h }, b.str())
const strip = (name, list, w, h, cols = list.length) => sprite(name, { w: w * cols, h: h * Math.ceil(list.length / cols) },
  rect(0, 0, w * cols, h * Math.ceil(list.length / cols), BG), ...list.map((n, i) => stamp(n, (i % cols) * w, Math.floor(i / cols) * h)))

// =============================================================================================
// PUFFCAP – a squat mushroom: teal cap with cream spots, a grumpy face on the stem.
//   cw, ch: cap half-width and height · sh: stem height · puff: the cheeks (stem) swell
//   lift: the cap rises off the stem · lean: shear (px per row; + = away from the hero)
//   face: grump | shut | blow | happy | hurt · glow: the spots light up green (Soothing Spores)
// =============================================================================================
const PUFF = { W: 40, H: 40, GY: 33, CX: 20 }
const PUFF_SPOTS = [[-0.42, 0.56, 2.3], [0.5, 0.42, 1.9], [0.04, 0.2, 1.3], [-0.86, 0.16, 1.4], [0.2, 0.86, 1.1], [0.9, 0.1, 1.2]]
function puffcap(s) {
  const { W, H, GY, CX } = PUFF
  const { cw = 12, ch = 11, sh = 10, puff = 0, lift = 0, lean = 0, face = "grump", glow = false, cap: capAt = [0, 0], fx } = s
  let b = new Buf(W, H)
  const yS = GY - sh
  // feet
  b.rect(CX - 6, GY - 1, 4, 2, "x"); b.rect(CX + 2, GY - 1, 5, 2, "x")
  b.rect(CX - 6, GY - 1, 3, 1, "s"); b.rect(CX + 2, GY - 1, 3, 1, "s")
  // stem: a pear, lit from the left
  const stem = new Buf(W, H)
  for (let y = yS; y <= GY - 1; y++) {
    const t = (y - yS) / (GY - 1 - yS)
    let hw = 5.2 + 1.6 * t + puff * Math.sin(Math.min(1, t * 1.4) * Math.PI)
    if (y === GY - 1) hw -= 1
    const x0 = Math.round(CX - hw), x1 = Math.round(CX + hw)
    for (let x = x0; x <= x1; x++) { const u = (x - x0) / (x1 - x0); stem.set(x, y, u < 0.22 ? "S" : u > 0.74 ? "x" : "s") }
  }
  b.over(stem, "X")
  // face (a touch left of centre: it looks at the hero)
  const fx0 = CX - 1, fy = yS + 3
  const eyeL = [fx0 - 3, fy], eyeR = [fx0 + 1, fy]
  if (face === "grump" || face === "blow") { b.grid(...eyeL, ["k.", "kk"]); b.grid(...eyeR, [".k", "kk"]) }
  else if (face === "shut") { b.rect(eyeL[0], fy + 1, 2, 1, "k"); b.rect(eyeR[0], fy + 1, 2, 1, "k"); b.set(eyeL[0] - 1, fy, "k"); b.set(eyeR[0] + 2, fy, "k") }
  else if (face === "happy") { b.grid(eyeL[0] - 1, fy, [".k.", "k.k"]); b.grid(eyeR[0], fy, [".k.", "k.k"]) }
  else if (face === "hurt") { b.grid(eyeL[0], fy - 1, ["k.", ".k", "k."]); b.grid(eyeR[0], fy - 1, [".k", "k.", ".k"]) }
  b.rect(fx0 - 5, fy + 2, 2 + (puff ? 1 : 0), 1, "p"); b.rect(fx0 + 3, fy + 2, 2 + (puff ? 1 : 0), 1, "p")
  if (puff) { b.set(fx0 - 5, fy + 3, "p"); b.set(fx0 + 4, fy + 3, "p") }
  if (face === "blow" || face === "hurt") { b.rect(fx0 - 1, fy + 3, 2, 2, "k"); b.set(fx0 - 1, fy + 4, "r") }
  else if (face === "shut") b.set(fx0 - 1, fy + 4, "K")
  else if (face === "happy") { b.set(fx0 - 1, fy + 4, "K"); b.set(fx0, fy + 4, "K"); b.set(fx0 - 2, fy + 3, "K"); b.set(fx0 + 1, fy + 3, "K") }
  else { b.set(fx0 - 1, fy + 3, "K"); b.set(fx0, fy + 3, "K"); b.set(fx0 - 2, fy + 4, "K"); b.set(fx0 + 1, fy + 4, "K") }

  // cap: gills underneath, a dome on top
  const cap = new Buf(W, H)
  const yb = yS + 1 - lift
  for (let x = Math.round(CX - cw + 3); x <= Math.round(CX + cw - 3); x++) { cap.set(x, yb, (x + CX) % 2 ? "X" : "x"); cap.set(x, yb - 1, "x") }
  const rowHw = (j) => cw * Math.sqrt(Math.max(0, 1 - Math.pow(j / ch, 2.3)))
  for (let j = 0; j < ch; j++) {
    const hw = rowHw(j), y = yb - 1 - j
    const x0 = Math.round(CX - hw), x1 = Math.round(CX + hw) - 1
    for (let x = x0; x <= x1; x++) {
      const u = (x + 0.5 - CX) / cw, v = j / ch
      const d = u * 0.75 - v * 0.9 + 0.3
      let k = d < -0.42 ? "C" : d > 0.62 ? "A" : "B"
      if (j === 0 && u > -0.55) k = "A" // the rim curls under
      cap.set(x, y, k)
    }
  }
  // spots (clipped to the dome)
  for (const [u, v, r] of PUFF_SPOTS) {
    const sx = CX + u * cw, sy = yb - 1 - v * ch
    for (let y = Math.floor(sy - r); y <= Math.ceil(sy + r); y++) for (let x = Math.floor(sx - r); x <= Math.ceil(sx + r); x++) {
      if ((x - sx) ** 2 + ((y - sy) * 1.15) ** 2 > r * r || !cap.is(x, y, "ABC")) continue
      const low = x - sx + (y - sy) > r * 0.7
      cap.set(x, y, glow ? (low ? "H" : "h") : low ? "s" : "S")
    }
  }
  // glint
  const gy = yb - 1 - Math.round(ch * 0.72), gx = Math.round(CX - rowHw(Math.round(ch * 0.72)) * 0.62)
  if (cap.is(gx, gy, "C")) { cap.set(gx, gy, "W"); if (cap.is(gx + 1, gy - 1, "C")) cap.set(gx + 1, gy - 1, "W") }
  b.over(cap, "X", capAt[0], capAt[1])
  if (lean) b = b.shear(lean, GY)
  b.outline("k")
  if (fx) fx(b)
  return b
}
const PUFF_POSES = {
  idle_0: {},
  idle_1: { cw: 13, ch: 10, sh: 9 },
  // Spore Puff: breathes in (cap and cheeks swell) ...
  puff_0: { cw: 13, ch: 13, sh: 11, puff: 1.4, lean: 0.1, face: "shut" },
  // ... and blows the cloud out
  puff_1: { cw: 14, ch: 8, sh: 8, lean: -0.14, face: "blow", fx: (b) => { for (const [x, y, k] of [[6, 24, "V"], [3, 21, "v"], [4, 27, "v"], [8, 20, "V"], [1, 25, "1"]]) b.set(x, y, k); spark(b, 5, 23, "V", true) } },
  // Cap Bonk: rocks back, then headbutts
  bonk_0: { lean: 0.3, ch: 12, sh: 10, cap: [2, -1] },
  bonk_1: { lean: -0.45, cw: 12, ch: 10, sh: 11, cap: [-3, 2], fx: (b) => { for (const [x, y] of [[3, 12], [2, 16], [4, 20]]) { b.set(x, y, "W"); b.set(x + 1, y, "w") } } },
  // Soothing Spores: cap raised, spots glow, sparkles
  soothe: { lift: 2, ch: 12, face: "happy", glow: true, fx: (b) => { spark(b, 5, 10, "h", true); spark(b, 34, 7, "h", true); b.set(8, 4, "H"); b.set(31, 14, "H"); b.set(3, 17, "h"); b.set(36, 19, "H"); spark(b, 20, 2, "h", false) } },
  hurt: { lean: 0.2, cw: 13, ch: 9, sh: 9, lift: 1, face: "hurt", fx: (b) => { for (const [x, y, k] of [[4, 12, "W"], [2, 15, "W"], [5, 9, "w"], [33, 6, "V"], [36, 10, "v"]]) b.set(x, y, k) } },
}
for (const [n, s] of Object.entries(PUFF_POSES)) emit(`puffcap_${n}`, puffcap(s))
register("puffcap", [PUFF.W, PUFF.H], [PUFF.CX, PUFF.GY + 2], [PUFF.CX, PUFF.GY - 10], {
  idle: A(["idle_0", "idle_1"], 420, { loop: true }),
  puff: A(["idle_1", "puff_0", "puff_1", "idle_0"], [120, 480, 220, 200], { impact: [2] }), // the cloud leaves on frame 2
  bonk: A(["bonk_0", "bonk_1", "idle_1", "idle_0"], [380, 140, 160, 140], { impact: [1] }),
  soothe: A(["idle_1", "soothe", "idle_0"], [150, 620, 200], { impact: [1] }),
  hurt: A(["hurt"], [320]),
})
strip("fe_puffcap", Object.keys(PUFF_POSES).map((n) => `puffcap_${n}`), PUFF.W, PUFF.H)

// the spore cloud (a projectile): two drifting frames and the pop
function spore(f) {
  const b = new Buf(26, 24)
  if (f === "pop") {
    for (let i = 0; i < 8; i++) { const [dx, dy] = dir(i * 45 + 10); b.disc(13 + dx * 8, 12 + dy * 7, i % 2 ? 1.6 : 1.1, i % 2 ? "v" : "V") }
    for (let i = 0; i < 8; i++) { const [dx, dy] = dir(i * 45 + 32); b.set(13 + dx * 11, 12 + dy * 10, "V") }
    b.disc(13, 12, 2.2, "V"); b.set(13, 12, "W")
    return b
  }
  const o = f ? 1 : 0
  const blobs = [[13, 13, 5.2], [8 - o, 14, 3.6], [18 + o, 12 + o, 4], [12 + o, 8 - o, 3.6], [16, 16 + o, 3.2]]
  for (const [x, y, r] of blobs) b.disc(x, y, r, "v")
  fill(b, (x, y) => {
    if (b.get(x, y) !== "v") return null
    for (const [cx, cy, r] of blobs) { const d = (x - cx) * 0.6 + (y - cy) * 0.8; if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && d < -r * 0.45) return "V" }
    return b.get(x + 1, y) === "." || b.get(x, y + 1) === "." ? "1" : null
  })
  for (const [x, y] of f ? [[10, 11], [17, 15], [14, 9]] : [[9, 13], [16, 10], [15, 16]]) b.set(x, y, "W")
  b.outline("1")
  for (const [x, y] of f ? [[2, 9], [23, 19], [21, 5]] : [[3, 18], [22, 6], [6, 6]]) b.set(x, y, "V")
  return b
}
for (const f of [0, 1, "pop"]) emit(`spore_${f}`, spore(f))
register("spore", [26, 24], [13, 12], [13, 12], { drift: A(["0", "1"], 260, { loop: true }), pop: A(["pop"], [160]) })

// =============================================================================================
// THORNLING – a ball of bramble with one eye glaring out of the thorns.
//   R: core radius · len: thorn length · rot: the whole ball turned (deg, + = clockwise on screen)
//   eye: open | wide | squint | shut · aim: the three hero-side thorns grow into needles
//   shot: 0..3 of those needles are gone · sy: vertical squash (1 = round)
// =============================================================================================
const THORN = { W: 36, H: 34, CX: 18, CY: 16, GY: 28 }
const THORN_AT = [8, 40, 66, 96, 124, 152, 182, 208, 238, 268, 298, 334] // 5, 6, 7 point at the hero
const THORN_LEN = [0, 1, 0, 0.5, 0, 1, 0.5, 1, 0, 1, 0, 0.5]
const NEEDLES = [6, 7, 5] // fired in this order
function thornling(s) {
  const { W, H, CX, CY } = THORN
  const { R = 7.5, len = 4, rot = 0, eye = "open", aim = false, shot = 0, sy = 1, dy = 0, droop = false, fx } = s
  const b = new Buf(W, H)
  const cx = CX, cy = CY + dy
  const rt = ([x, y]) => { const [c, n] = dir(rot); return [x * c - y * n, x * n + y * c] }
  // thorns
  const th = new Buf(W, H)
  THORN_AT.forEach((a0, i) => {
    let l = len + THORN_LEN[i]
    const ni = NEEDLES.indexOf(i)
    if (aim && ni >= 0) l = ni < shot ? 1 : len + 4
    let a = a0 + rot
    if (droop) a += Math.sin(rad(a)) > 0 ? 0 : Math.cos(rad(a)) * 22 // the upper thorns sag outward
    const [dx, dy2] = dir(a), nx = -dy2, ny = dx
    const base = [cx + dx * (R - 2), cy + dy2 * (R - 2) * sy], tip = [cx + dx * (R + l), cy + dy2 * (R + l) * sy]
    const lit = dx + dy2 < -0.3, key = aim && ni >= 0 && ni >= shot ? "N" : lit ? "n" : "m"
    th.poly([[base[0] + nx * 1.5, base[1] + ny * 1.5], tip, [base[0] - nx * 1.5, base[1] - ny * 1.5]], key)
    th.set(tip[0], tip[1], "N")
    if (l > 3) th.set(tip[0] - dx, tip[1] - dy2 * sy, lit || key === "N" ? "N" : "n")
  })
  b.over(th)
  // core: woven canes. Dark gaps follow a few big arcs, light on the top-left
  const core = new Buf(W, H)
  const arcs = [[-4, 6, 9], [7, -3, 8], [2, 9, 10.5], [-8, -5, 9.5], [9, 6, 7]].map(([x, y, r]) => [...rt([x, y]), r])
  fill(core, (x, y) => {
    const px = x - cx, py = (y - cy) / sy
    if (px * px + py * py > R * R + 0.3) return null
    for (const [ax, ay, r] of arcs) if (Math.abs(Math.hypot(px - ax, py - ay) - r) < 0.55) return "D"
    const d = px * 0.6 + py * 0.8
    return d < -R * 0.38 ? "b" : d > R * 0.5 ? "D" : "d"
  })
  // a leaf and a berry caught in the tangle
  const [lx, ly] = rt([4, -5]), [bx, by] = rt([4.5, 3.5])
  core.set(cx + lx, cy + ly * sy, "l"); core.set(cx + lx + 1, cy + ly * sy - 1, "L"); core.set(cx + lx + 1, cy + ly * sy, "l")
  core.set(cx + bx, cy + by * sy, "r"); core.set(cx + bx + 1, cy + by * sy, "r"); core.set(cx + bx, cy + by * sy - 1, "q"); core.set(cx + bx + 1, cy + by * sy + 1, "r")
  // two short thorns pointing at the viewer
  for (const p of [[-5, 4], [1, -6]]) { const [tx, ty] = rt(p); core.set(cx + tx, cy + ty * sy, "N"); core.set(cx + tx + 1, cy + ty * sy + 1, "m") }
  b.over(core, "D")
  // the eye
  const [ex, ey] = rt([-1.5, -0.5]), ecx = cx + ex, ecy = cy + ey * sy
  const [lookx, looky] = rt([-1, 0.2])
  const er = eye === "wide" ? 3.6 : 3.2
  const eyeB = new Buf(W, H)
  fill(eyeB, (x, y) => {
    const px = x - ecx, py = y - ecy, d2 = px * px + py * py
    if (d2 > (er + 1) ** 2) return null
    if (d2 > er * er) return "k"
    const [ux, uy] = rt([px, py]).length ? (() => { const [c, n] = dir(-rot); return [px * c - py * n, px * n + py * c] })() : [px, py] // un-rotated: lids turn with the ball
    if (eye === "shut") return Math.abs(Math.abs(uy) - (ux + 2.4) * 0.55) < 0.55 && ux > -2.6 ? "k" : "d" // ">"
    if (eye === "open" && uy < -1.2 + ux * 0.38) return "D" // a glaring lid, low on the hero side
    if (eye === "squint" && (uy < -0.9 || uy > 1.6)) return "D"
    const ix = px - lookx * 0.8, iy = py - looky * 0.8, i2 = ix * ix + iy * iy
    if (i2 <= (eye === "wide" ? 0.6 : 1.3)) return "k"
    if (i2 <= (eye === "wide" ? 2.6 : 3.4)) return ix + iy > 1 ? "E" : "e"
    return px + py > er * 0.75 ? "w" : "W"
  })
  if (eye !== "shut" && eye !== "squint") eyeB.set(Math.round(ecx + lookx * 0.8 - 1), Math.round(ecy + looky * 0.8 - 1), "W")
  b.over(eyeB)
  b.outline("k")
  if (fx) fx(b)
  return b
}
const THORN_POSES = {
  idle_0: {},
  idle_1: { len: 5, sy: 0.94, dy: 1 },
  // Spine Volley: swells, three needles stand out ... and go, one by one
  volley_0: { R: 8.2, len: 4.5, eye: "squint", aim: true, dy: -1 },
  volley_1: { R: 7, len: 3.5, eye: "wide", aim: true, shot: 1, fx: (b) => { b.set(2, 15, "W"); b.set(3, 13, "w"); b.set(3, 18, "w") } },
  volley_2: { R: 7, len: 3.5, eye: "wide", aim: true, shot: 2, fx: (b) => { b.set(3, 20, "W"); b.set(4, 22, "w"); b.set(2, 18, "w") } },
  volley_3: { R: 7, len: 3.5, eye: "wide", aim: true, shot: 3, fx: (b) => { b.set(3, 11, "W"); b.set(2, 13, "w"); b.set(5, 9, "w") } },
  hurt: { len: 3, sy: 0.86, dy: 1, eye: "shut", droop: true, fx: (b) => { for (const [x, y, k] of [[3, 6, "n"], [4, 7, "N"], [31, 5, "n"], [32, 4, "N"], [33, 13, "m"], [2, 22, "W"]]) b.set(x, y, k) } },
}
for (let i = 0; i < 4; i++) THORN_POSES[`roll_${i}`] = { rot: -90 * i - 20, eye: "squint", len: 4.5 }
for (const [n, s] of Object.entries(THORN_POSES)) emit(`thornling_${n}`, thornling(s))
register("thornling", [THORN.W, THORN.H], [THORN.CX, THORN.GY + 2], [THORN.CX, THORN.CY], {
  idle: A(["idle_0", "idle_1"], 380, { loop: true }),
  tell: A(["volley_0"], [400]),
  // three needles: each leaves on its impact frame
  volley: A(["volley_0", "volley_1", "volley_0", "volley_2", "volley_0", "volley_3", "idle_1", "idle_0"], [380, 100, 120, 100, 120, 100, 180, 120], { impact: [1, 3, 5] }),
  roll: A(["roll_0", "roll_1", "roll_2", "roll_3"], 60, { loop: true }), // rolling towards the hero (anticlockwise)
  hurt: A(["hurt"], [320]),
})
strip("fe_thornling", Object.keys(THORN_POSES).map((n) => `thornling_${n}`), THORN.W, THORN.H)
// the needle as a projectile: points left
emit("needle", (() => { const b = new Buf(13, 5); b.rect(2, 2, 8, 1, "N"); b.set(8, 2, "n"); b.set(9, 2, "n"); b.set(10, 2, "m"); b.outline("k"); b.set(1, 2, "N"); return b })())
register("needle", [13, 5], [6, 2.5], [6, 2.5], {}, { frame: "needle" })

// =============================================================================================
// NIGHTWING – a big-eyed owl in dusk colours: indigo feathers, plum wings with pink tips, peach belly.
//   body, head: centres · wL / wR: [angle of the leading edge above the horizon, fan spread, length]
//   feet: [[x, y, big]] · tail: direction (screen deg) · eyes: open | wide | angry | sly | shut
// =============================================================================================
const OWL = { W: 64, H: 52, CX: 32, CY: 26 }
function owlWing(sx, sy, side, [lead, spread, len]) {
  const w = new Buf(OWL.W, OWL.H)
  const N = 5, K = [1, 0.97, 0.88, 0.74, 0.58]
  for (let i = N - 1; i >= 0; i--) {
    const a = lead - spread * (i / (N - 1)), L = len * K[i]
    const dx = Math.cos(rad(a)) * side, dy = -Math.sin(rad(a))
    const f = new Buf(OWL.W, OWL.H)
    f.limb(sx + dx * 2, sy + dy * 2, sx + dx * L, sy + dy * L, 2.3, 1.5, "f")
    // plum outer half, dusk-pink tip
    fill(f, (x, y) => {
      if (f.get(x, y) !== "f") return null
      const t = ((x - sx) * dx + (y - sy) * dy) / L
      return t > 0.86 ? "P" : t > 0.5 ? "M" : null
    })
    f.rim("f", "j", "F"); f.rim("M", null, "F")
    w.over(f, "F")
  }
  // the arm along the leading edge
  const a = new Buf(OWL.W, OWL.H)
  const dx = Math.cos(rad(lead)) * side, dy = -Math.sin(rad(lead))
  a.limb(sx, sy, sx + dx * len * 0.55, sy + dy * len * 0.55, 3, 1.8, "f")
  a.rim("f", "j", null)
  w.over(a)
  return w
}
function nightwing(p) {
  const { W, H } = OWL
  const { body: [bx, by], head: [hx, hy], wL, wR, feet = [], tail = 80, eyes = "open", stretch = 0, front = false, fx } = p
  const b = new Buf(W, H)
  // tail fan
  const tl = new Buf(W, H)
  for (const o of [-22, 22, 0]) { const [dx, dy] = dir(tail + o); tl.limb(bx + 2, by + 6, bx + 2 + dx * 9, by + 6 + dy * 9, 2, 1.4, o ? "M" : "f") }
  tl.rim("f", "j", "F"); tl.rim("M", "P", "F")
  b.over(tl)
  const wings = new Buf(W, H)
  wings.over(owlWing(bx - 5, by - 4, -1, [wL[0], wL[1], wL[2] * 0.92]))
  wings.over(owlWing(bx + 6, by - 4, 1, wR))
  if (!front) b.over(wings)
  // body: an egg, peach belly with feather ticks
  const bd = new Buf(W, H)
  bd.ellipse(bx, by, 7.6, 9 + stretch, "f")
  bd.rim("f", "j", "F", 2)
  fill(bd, (x, y) => {
    const u = (x - (bx - 1.5)) / 5.2, v = (y - (by + 2.5)) / (6.2 + stretch)
    if (u * u + v * v > 1 || bd.get(x, y) === ".") return null
    if ((y - by) % 3 === 0 && (x - bx + ((y - by) / 3) * 2) % 4 === 0) return "z"
    return u * 0.7 + v * 0.7 > 0.55 ? "z" : u + v < -0.5 ? "Y" : "y"
  })
  b.over(bd, "F")
  // feet: orange toes with dark claws
  const claws = []
  for (const [x, y, big] of feet) {
    if (big) b.limb(bx - 2 + (x - bx) * 0.25, by + 6, x + 1, y, 1.2, 0.8, "Q")
    if (big) { b.rect(x - 1, y - 1, 4, 3, "o"); b.rect(x - 1, y + 1, 4, 1, "Q"); for (const [cx, cy] of [[-3, 1], [-2, 3], [0, 4], [2, 3]]) claws.push([x, y + 1, x + cx, y + 1 + cy]) }
    else { b.rect(x, y, 3, 2, "o"); b.set(x + 2, y + 1, "Q"); claws.push([x, y + 2, x - 1, y + 3], [x + 1, y + 2, x + 1, y + 3], [x + 2, y + 2, x + 3, y + 3]) }
  }
  // head: wide, ear tufts, pale face disc
  const hd = new Buf(W, H)
  hd.ellipse(hx, hy, 9.2, 7.2, "f")
  hd.poly([[hx - 9, hy - 2], [hx - 10, hy - 10], [hx - 3, hy - 6]], "f")
  hd.poly([[hx + 9, hy - 2], [hx + 11, hy - 10], [hx + 3, hy - 6]], "f")
  hd.rim("f", "j", "F")
  const eL = [hx - 5.5, hy + 0.5, 3], eR = [hx + 3.5, hy + 0.5, 3] // both eyes the same size
  fill(hd, (x, y) => {
    if (hd.get(x, y) === ".") return null
    for (const [ex, ey, r] of [eL, eR]) {
      const d = Math.hypot(x - ex, y - ey)
      if (d <= r + 1.9) return d > r + 1 && x - ex + (y - ey) < -1 ? "g" : "a"
    }
    return null
  })
  // brow: a dark V that meets over the beak
  hd.line(hx - 9, hy - 5, hx - 2, hy - 2, "F"); hd.line(hx + 9, hy - 5, hx - 1, hy - 2, "F")
  for (const [ex, ey, r] of [eL, eR]) {
    fill(hd, (x, y) => {
      const px = x - ex, py = y - ey, d = Math.hypot(px, py)
      if (d > r + 0.05) return null
      const inner = (ex < hx - 1 ? 1 : -1) // which way the lid slants: low on the beak side
      if (eyes === "shut") return "a"
      if (eyes === "angry" && py < -r * 0.35 + inner * px * 0.5) return "F"
      if (eyes === "sly" && py < -0.4) return "f"
      const pr = eyes === "wide" ? 0.75 : r * 0.5
      const qx = px + 0.6, qy = py - 0.1
      if (qx * qx + qy * qy <= pr * pr + 0.05) return "k"
      return d > r - 1 ? "O" : "2"
    })
    if (eyes === "shut") { const sd = ex < hx - 1 ? 1 : -1; hd.line(ex - sd * 2, ey - 2, ex + sd * 1, ey, "F"); hd.line(ex + sd * 1, ey, ex - sd * 2, ey + 2, "F") } // > <
    else if (eyes !== "wide") hd.set(Math.round(ex - 1.4), Math.round(ey - 1.2), "W")
  }
  hd.grid(hx - 2, hy + 2, ["oo.", "oQ.", ".Q."]) // centred between the eyes
  b.over(hd, "F")
  if (front) b.over(wings, "F")
  b.outline("k")
  for (const [x0, y0, x1, y1] of claws) b.line(x0, y0, x1, y1, "k")
  if (fx) fx(b)
  return b
}
function clawSmear(b, cx, cy, r, a0, a1) {
  for (let i = 0; i < 3; i++) {
    const rr = r + i * 2.5, trim = i === 1 ? 0 : 10 * Math.sign(a1 - a0)
    for (const [from, k] of [[a0 + trim, "w"], [a0 + trim + (a1 - a0) * 0.35, "W"]]) {
      const n = Math.ceil((Math.abs(a1 - from) * rr) / 40) + 2
      for (let j = 0; j <= n; j++) { const [dx, dy] = dir(from + (a1 - from) * (j / n)); if (b.get(Math.round(cx + dx * rr), Math.round(cy + dy * rr)) === ".") b.set(cx + dx * rr, cy + dy * rr, k) }
    }
  }
}
const OWL_REST = { body: [32, 28], head: [31, 20], feet: [[26, 37], [32, 37]], tail: 80 }
const OWL_POSES = {
  fly_0: { ...OWL_REST, wL: [58, 62, 19], wR: [58, 62, 19] },
  fly_1: { ...OWL_REST, body: [32, 27], head: [31, 19], feet: [[26, 36], [32, 36]], wL: [22, 60, 20], wR: [22, 60, 20] },
  fly_2: { ...OWL_REST, body: [32, 26], head: [31, 18], feet: [[26, 35], [32, 35]], wL: [-14, 56, 19], wR: [-14, 56, 19] },
  // Feint Dive: climbs with the wings straight up (the tell) ...
  rise: { body: [32, 30], head: [31, 21], stretch: 1.5, feet: [[26, 40], [32, 41]], tail: 90, wL: [84, 42, 21], wR: [84, 42, 21], eyes: "wide" },
  // ... folds them and drops, talons first ...
  dive: { body: [35, 23], head: [27, 27], feet: [[19, 35, 1], [26, 39, 1]], tail: 320, wL: [112, 30, 17], wR: [70, 34, 21], eyes: "angry",
    fx: (b) => { for (const [x, y] of [[50, 8], [54, 13], [45, 5]]) { b.set(x, y, "w"); b.set(x + 1, y - 1, "w"); b.set(x + 2, y - 2, "W") } } },
  // ... or throws them wide and pulls up: the fake
  pull: { body: [33, 28], head: [34, 19], feet: [[25, 35], [30, 37]], tail: 110, wL: [24, 78, 22], wR: [30, 78, 22], eyes: "sly" },
  // Talon Rake: talons up, then ripped down
  rake_0: { body: [34, 27], head: [34, 18], feet: [[21, 27, 1], [26, 31, 1]], tail: 100, wL: [70, 50, 20], wR: [66, 50, 20], eyes: "angry" },
  rake_1: { body: [32, 26], head: [29, 19], feet: [[19, 38, 1], [25, 40, 1]], tail: 60, wL: [-6, 52, 19], wR: [4, 52, 19], eyes: "angry", fx: (b) => clawSmear(b, 22, 30, 12, 235, 150) },
  hurt: { body: [34, 27], head: [35, 19], feet: [[27, 37], [34, 36]], tail: 110, wL: [74, 40, 18], wR: [-4, 60, 19], eyes: "shut",
    fx: (b) => { for (const [x, y] of [[9, 30], [52, 9]]) { b.set(x, y, "M"); b.set(x + 1, y + 1, "M"); b.set(x + 2, y + 2, "P") } b.set(16, 12, "W"); b.set(13, 15, "W"); b.set(18, 9, "w") } },
}
for (const [n, s] of Object.entries(OWL_POSES)) emit(`nightwing_${n}`, nightwing(s))
register("nightwing", [OWL.W, OWL.H], [OWL.CX, OWL.CY], [OWL.CX, OWL.CY], {
  fly: A(["fly_0", "fly_1", "fly_2", "fly_1"], [110, 80, 110, 80], { loop: true }),
  tell: A(["rise"], [420]),
  dive: A(["rise", "dive"], [420, 240], { impact: [1] }),                                    // the honest dive
  feint: A(["rise", "dive", "pull", "fly_0", "dive"], [420, 200, 340, 140, 240], { impact: [4], events: { 1: "dive", 2: "feint" } }), // fake, then real
  rake: A(["rake_0", "rake_1", "rake_0", "rake_1", "fly_1"], [280, 110, 190, 110, 160], { impact: [1, 3] }),
  hurt: A(["hurt"], [320]),
})
strip("fe_nightwing", Object.keys(OWL_POSES).map((n) => `nightwing_${n}`), OWL.W, OWL.H)

// =============================================================================================
// STUMPKIN – a living tree stump: bark plates for a brow and cheeks, ember eyes in the hollow, a moss
// cap, twig arms and root feet. Heavy.
//   drop: the stump sinks (px) · lean: shear · L / R: arm as [[elbow dx, dy], [hand dx, dy]] from the shoulder
//   eyes: open | shut · glow: eyes and fingertips go root-magic green · lift: the hero-side root paws
// =============================================================================================
const STUMP = { W: 68, H: 54, GY: 45, CX: 34, TALL: 29 }
function stumpkin(s) {
  const { W, H, GY, CX, TALL } = STUMP
  const { drop = 0, lean = 0, eyes = "open", glow = false, lift = 0, fx } = s
  let b = new Buf(W, H)
  const yT = GY - TALL + drop
  const hwAt = (y) => { const t = (y - yT) / (GY - yT); return 10.5 + 2.6 * t + (t > 0.8 ? ((t - 0.8) / 0.2) * 2.5 : 0) }
  const FX = CX - 2

  // twig arms
  const arm = (side, def, dark) => {
    const a = new Buf(W, H)
    const sy = yT + 18, sx = CX + side * (hwAt(sy) + 1)
    const E = [sx + def[0][0], sy + def[0][1]], Hd = [sx + def[1][0], sy + def[1][1]]
    a.path([[sx, sy], E, Hd], [1.5, 1.2, 0.9], dark ? "t" : "u")
    dark ? a.rim("t", null, "T") : a.rim("u", "U", "t")
    const l = Math.hypot(Hd[0] - E[0], Hd[1] - E[1]) || 1, ux = (Hd[0] - E[0]) / l, uy = (Hd[1] - E[1]) / l
    for (const ang of [-0.65, 0, 0.65]) {
      const c = Math.cos(ang), n = Math.sin(ang), L = ang ? 3.4 : 4.2
      a.line(Hd[0], Hd[1], Hd[0] + (ux * c - uy * n) * L, Hd[1] + (ux * n + uy * c) * L, glow ? "H" : dark ? "T" : "u")
      if (glow) a.set(Hd[0] + (ux * c - uy * n) * L, Hd[1] + (ux * n + uy * c) * L, "h")
    }
    a.set(E[0] - side, E[1] - 2, "l"); a.set(E[0] - side * 2, E[1] - 3, "L"); a.set(E[0], E[1] - 2, "6")
    return a
  }
  const armL = arm(-1, s.L || [[-5, 3], [-7, 9]], false), armR = arm(1, s.R || [[5, 3], [8, 9]], true)
  b.over(armR)

  // root feet
  const roots = new Buf(W, H)
  roots.path([[CX - 10, GY - 5], [CX - 15, GY - 3 - lift], [CX - 20, GY - 1 - lift * 2.2]], [2.6, 2, 0.9], "t")
  roots.path([[CX - 3, GY - 3], [CX - 5, GY - 1], [CX - 8, GY]], [2, 1.6, 0.8], "t")
  roots.path([[CX + 10, GY - 5], [CX + 16, GY - 3], [CX + 21, GY - 1]], [2.6, 2, 0.9], "t")
  roots.path([[CX + 5, GY - 3], [CX + 7, GY - 1], [CX + 10, GY]], [1.8, 1.4, 0.8], "t")
  roots.rim("t", "u", "T")
  b.over(roots)

  // trunk: furrowed bark, light on the left
  const body = new Buf(W, H)
  for (let y = yT + 2; y <= GY - 1; y++) {
    const hw = hwAt(y), x0 = Math.round(CX - hw), x1 = Math.round(CX + hw)
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / (x1 - x0)
      let k = u < 0.2 ? "u" : u > 0.76 ? "T" : "t"
      const col = x - CX
      if (y > yT + 15 && [-9, -5, 3, 7, 11].includes(col) && hash(col, Math.floor((y - drop + (col & 3)) / 6)) > 0.25) k = k === "u" ? "t" : k === "t" ? "T" : "I" // furrows
      if (y === GY - 1 && (col + 40) % 4 === 0) continue
      body.set(x, y, k)
    }
  }
  // the cut top, seen a little from above: pale wood with a ring, bark lip in front
  const topEl = (x, y) => { const u = (x - CX) / 11, v = (y - (yT + 2)) / 3.4; return [u, v, u * u + v * v] }
  fill(body, (x, y) => {
    const [u, v, d] = topEl(x, y)
    if (d > 1) return null
    if (d > 0.7) return v > 0 ? "U" : "t"
    const d2 = ((u - 0.05) / 0.5) ** 2 + (v / 0.45) ** 2
    return Math.abs(d2 - 1) < 0.34 || d2 < 0.05 ? "4" : "3"
  })
  // a splinter left standing at the back
  body.poly([[CX + 4, yT + 1], [CX + 6, yT - 5], [CX + 8, yT - 2], [CX + 10, yT - 6], [CX + 11, yT + 1]], "t")
  body.line(CX + 10, yT - 5, CX + 11, yT + 1, "T"); body.line(CX + 6, yT - 4, CX + 5, yT, "u")
  b.over(body, "I")

  // the hollow face: ember eyes, a jagged mouth with two wooden teeth
  if (eyes === "shut") { b.grid(FX - 8, yT + 12, ["ZZ...", ".ZZZZ"]); b.grid(FX + 2, yT + 12, ["....ZZ", "ZZZZZ."]) }
  else {
    const e1 = glow ? "H" : "e", e2 = glow ? "h" : "2"
    b.grid(FX - 8, yT + 10, ["ZZ...", "ZZZZ.", "Z" + e2 + e2 + e1 + "Z", ".ZZZ."])
    b.grid(FX + 2, yT + 10, ["....ZZ", "..ZZZZ", "Z" + e2 + e2 + e1 + e1 + "Z", ".ZZZZ."])
  }
  const mouth = eyes === "shut" ? ["Z.Z.Z.Z.Z.Z", ".Z.Z.Z.Z.Z."] : ["Z....Z....Z", "ZZ3ZZZZ3ZZZ", ".ZZZZZZZZZ."]
  b.grid(FX - 5, yT + 17, mouth)

  b.over(armL, "I")
  // bark armour (weathered, paler than the trunk): a helmet band under the cut, a round plate on each shoulder
  const plates = new Buf(W, H)
  for (let y = yT + 5; y <= yT + 8; y++) {
    const hw = hwAt(y) + 1
    for (let x = Math.round(CX - hw); x <= Math.round(CX + hw); x++) {
      const dip = Math.max(0, 2 - Math.abs(x - FX) * 0.4) // the band dips between the eyes: a scowl
      if (y - (yT + 5) < 4 - 1 + dip - (Math.abs(x - FX) > 9 ? 1 : 0)) plates.set(x, y + Math.round(dip), "u")
    }
  }
  for (let x = FX - 2; x <= FX + 2; x++) plates.set(x, yT + 5, "u"), plates.set(x, yT + 6, "u")
  const shY = yT + 18
  const pl = [Math.round(CX - hwAt(shY)), shY], pr = [Math.round(CX + hwAt(shY)), shY]
  plates.ellipse(pl[0], pl[1], 3.8, 4.4, "u"); plates.ellipse(pr[0], pr[1], 3.8, 4.4, "u")
  plates.rim("u", "U", "t")
  // a split in the helmet, a knot on each shoulder plate
  plates.set(FX - 7, yT + 6, "T"); plates.set(FX - 7, yT + 7, "T"); plates.set(FX + 7, yT + 6, "T"); plates.set(FX + 8, yT + 7, "T")
  plates.set(pl[0], pl[1], "T"); plates.set(pl[0] + 1, pl[1] + 1, "t"); plates.set(pr[0], pr[1], "T"); plates.set(pr[0] + 1, pr[1] + 1, "t")
  b.over(plates, "I")

  // moss: a cap over the hero-side half of the top, hanging over the edge in a ragged fringe; a tuft on a root
  const moss = new Buf(W, H)
  const FRINGE = [1, 2, 4, 2, 1, 3, 2, 1, 1, 0, 0, 0, 0]
  fill(moss, (x, y) => {
    const [u, v, d] = topEl(x, y)
    if (u > -0.2 + v * 0.25) return null
    if (d <= 1.15) return "6"
    const edge = (yT + 2) + 3.4 * Math.sqrt(Math.max(0, 1 - u * u)) // the lip's row at this column
    const i = x - (CX - 12)
    return u >= -1.1 && v > 0 && y <= edge + (FRINGE[i] ?? 0) ? "6" : null
  })
  moss.ellipse(CX + 13, GY - 5, 3.4, 1.8, "6")
  moss.rim("6", "l", "5")
  moss.set(CX - 7, yT + 1, "L"); moss.set(CX - 3, yT, "L"); moss.set(CX - 9, yT + 3, "l")
  b.over(moss, "I")
  // a sprout and a tiny toadstool on top
  b.set(CX - 4, yT - 1, "5"); b.set(CX - 4, yT - 2, "6"); b.set(CX - 5, yT - 3, "l"); b.set(CX - 6, yT - 4, "L"); b.set(CX - 6, yT - 3, "l"); b.set(CX - 3, yT - 3, "L")
  b.set(CX + 2, yT + 1, "S"); b.rect(CX + 1, yT, 3, 1, "r"); b.set(CX + 2, yT - 1, "q")

  if (lean) b = b.shear(lean, GY)
  b.outline("k")
  if (fx) fx(b, yT)
  for (let y = GY + 2; y < H; y++) for (let x = 0; x < W; x++) b.d[y][x] = "."
  return b
}
const dust = (b, x, y, flip) => { b.disc(x, y, 1.7, "7"); b.set(x + (flip ? 3 : -3), y - 1, "7"); b.set(x + (flip ? -2 : 2), y - 3, "8"); b.set(x + (flip ? 1 : -1), y + 1, "8") }
const STUMP_POSES = {
  idle_0: {},
  idle_1: { drop: 1, L: [[-5, 2], [-8, 8]], R: [[5, 2], [9, 8]] },
  // Root Snare: twigs up, the eyes turn green ...
  snare_0: { drop: -1, glow: true, L: [[-6, -4], [-8, -12]], R: [[6, -4], [9, -12]], fx: (b) => { spark(b, 15, 13, "h", true); spark(b, 55, 12, "h", true); b.set(12, 18, "H"); b.set(58, 17, "H") } },
  // ... and both hands go into the ground (the glow under the hero is the roots prop)
  snare_1: { drop: 2, glow: true, L: [[-7, 4], [-12, 12]], R: [[7, 4], [13, 12]],
    fx: (b) => { for (const [x, y, k] of [[9, 40, "h"], [7, 37, "H"], [13, 36, "h"], [5, 43, "H"], [60, 40, "h"], [62, 37, "H"], [56, 36, "h"], [64, 43, "H"], [11, 33, "H"], [58, 33, "H"]]) b.set(x, y, k) } },
  // Bark Slam: rocks back and paws the ground (loop slam_0 / slam_1 while it charges) ...
  slam_0: { lean: 0.14, lift: 2, L: [[-6, -1], [-10, -6]], R: [[6, 1], [10, -2]] },
  slam_1: { lean: 0.14, drop: 1, L: [[-6, 0], [-10, -4]], R: [[6, 2], [10, 0]], fx: (b) => { dust(b, 9, 44, false); b.set(5, 41, "7") } },
  // ... then throws its whole weight forward
  slam_2: { lean: -0.3, drop: 2, L: [[-7, 1], [-13, 3]], R: [[4, -5], [-2, -11]],
    fx: (b) => { dust(b, 8, 44, false); dust(b, 60, 44, true); for (const [x, y] of [[3, 20], [2, 25], [4, 30]]) { b.set(x, y, "W"); b.set(x + 1, y, "w") } } },
  hurt: { lean: 0.16, drop: 1, eyes: "shut", L: [[-6, -2], [-10, -7]], R: [[6, -2], [11, -6]],
    fx: (b) => { for (const [x, y, k] of [[12, 12, "u"], [13, 12, "t"], [12, 13, "T"], [8, 22, "U"], [9, 23, "t"], [58, 10, "t"], [59, 11, "T"], [17, 7, "W"], [14, 10, "W"]]) b.set(x, y, k) } },
}
for (const [n, s] of Object.entries(STUMP_POSES)) emit(`stumpkin_${n}`, stumpkin(s))
register("stumpkin", [STUMP.W, STUMP.H], [STUMP.CX, STUMP.GY + 2], [STUMP.CX, STUMP.GY - 13], {
  idle: A(["idle_0", "idle_1"], 560, { loop: true }),
  snare: A(["snare_0", "snare_1", "idle_1", "idle_0"], [480, 620, 160, 140], { impact: [1] }), // the roots burst while the hands are down
  charge: A(["slam_0", "slam_1"], 170, { loop: true }),                                         // pawing, rumbling
  slam: A(["slam_0", "slam_2", "idle_1", "idle_0"], [260, 200, 220, 160], { impact: [1] }),
  hurt: A(["hurt"], [320]),
})
strip("fe_stumpkin", Object.keys(STUMP_POSES).map((n) => `stumpkin_${n}`), STUMP.W, STUMP.H)

// Root Snare under the hero: the warning glow, the tips breaking through, the full burst
const ROOTS = { W: 40, H: 40, GY: 34 }
function roots(f) {
  const { W, H, GY } = ROOTS
  const b = new Buf(W, H)
  const glowRing = (strong) => fill(b, (x, y) => {
    const u = (x - 19.5) / 15, v = (y - GY) / 3.2, d = u * u + v * v
    if (d > 1) return null
    if (d > 0.62) return (x + y) % 2 || strong ? "H" : null
    return strong && d < 0.3 && (x + y * 2) % 3 === 0 ? "h" : null
  })
  if (f === "glow") { glowRing(false); for (const [x, y] of [[11, 28], [27, 26], [20, 30]]) b.set(x, y, "h"); b.set(27, 25, "H"); return b }
  const r = new Buf(W, H)
  const big = f === 1
  const shoots = big
    ? [[[19, GY + 1], [17, GY - 10], [22, GY - 20], [19, GY - 29]], [[10, GY + 1], [8, GY - 7], [12, GY - 15], [9, GY - 20]], [[29, GY + 1], [31, GY - 8], [28, GY - 14], [31, GY - 18]], [[24, GY + 1], [26, GY - 5], [25, GY - 9]]]
    : [[[19, GY + 1], [18, GY - 4], [20, GY - 9]], [[10, GY + 1], [9, GY - 3], [11, GY - 6]], [[29, GY + 1], [30, GY - 3], [29, GY - 5]]]
  for (const pts of shoots) r.path(pts, pts.length === 4 ? [3, 2.4, 1.6, 0.5] : [2.2, 1.5, 0.5], "t")
  r.rim("t", "u", "T")
  if (big) for (const [x, y, sx] of [[15, GY - 12, -1], [24, GY - 19, 1], [7, GY - 9, -1], [33, GY - 10, 1], [20, GY - 24, -1]]) { r.set(x, y, "n"); r.set(x + sx, y - 1, "N") } // thorns
  r.outline("k")
  glowRing(true)
  b.over(r)
  // clods
  for (const [x, y] of big ? [[5, GY - 4], [34, GY - 6], [14, GY - 2], [26, GY - 3], [3, GY - 11], [36, GY - 13]] : [[6, GY - 2], [33, GY - 3], [15, GY - 3], [24, GY - 2]]) { b.set(x, y, "8"); b.set(x + 1, y, "7") }
  if (big) { b.set(19, GY - 31, "h"); b.set(9, GY - 22, "h"); b.set(31, GY - 20, "h") }
  for (let y = GY + 3; y < H; y++) for (let x = 0; x < W; x++) b.d[y][x] = "."
  return b
}
for (const f of ["glow", 0, 1]) emit(`roots_${f}`, roots(f))
register("roots", [ROOTS.W, ROOTS.H], [20, ROOTS.GY + 1], [20, ROOTS.GY + 1], {
  glow: A(["glow"], [400]),
  burst: A(["glow", "0", "1", "1", "0"], [120, 70, 260, 120, 100], { impact: [2] }),
})

// =============================================================================================
// WISP – a floating blue flame with tiny eyes.
//   r: bulb radius · tall: length of the tongue · aim: where the tongue points (screen deg, 270 = up)
//   sway: the tip bends (px) · thin: squeeze (teleport) · hot: the core grows (about to pop)
//   eyes: open | angry | wide | shut | none · at: bulb centre
// =============================================================================================
const WISP = { W: 44, H: 44, C: 22 }
function wisp(s) {
  const { W, H } = WISP
  const { r = 7, tall = 15, aim = 270, sway = 0, thin = 1, hot = 0, eyes = "open", at = [22, 26], ph = 0, embers = [], fx } = s
  const b = new Buf(W, H)
  const [ax, ay] = dir(aim)
  const shell = (kr, kt, key, low) => fill(b, (x, y) => {
    const R = r * kr, T = tall * kt
    // inner layers sit low in the flame (away from the tip)
    const cx = at[0] - ax * low, cy = at[1] - ay * low
    const px = x - cx, py = y - cy
    const u = px * ax + py * ay, v = (px * -ay + py * ax) / thin
    if (u <= 0) return u * u + v * v <= R * R ? key : null
    if (u > T) return null
    const t = u / T
    const hw = R * Math.pow(1 - t, 1.25) * (1 + 0.14 * Math.sin(t * 7 + ph))
    const bend = sway * t * t + Math.sin(t * 5 + ph) * 0.8 * t
    return Math.abs(v - bend) <= hw ? key : null
  })
  shell(1, 1, "9", 0)
  shell(0.76 + hot * 0.1, 0.62, "i", r * 0.2)
  shell(0.52 + hot * 0.2, 0.36, "c", r * 0.36)
  shell(0.26 + hot * 0.3, 0.14, "R", r * 0.46)
  for (const [x, y, k = "i"] of embers) b.set(x, y, k)
  // eyes, a touch towards the hero
  const ex = Math.round(at[0] - 1.5 - ax * r * 0.3), ey = Math.round(at[1] - ay * r * 0.3)
  if (eyes === "open") { b.rect(ex - 2, ey - 1, 1, 2, "0"); b.rect(ex + 2, ey - 1, 1, 2, "0") }
  else if (eyes === "angry") { b.rect(ex - 2, ey - 1, 1, 2, "0"); b.rect(ex + 2, ey - 1, 1, 2, "0"); b.set(ex - 3, ey - 2, "0"); b.set(ex + 3, ey - 2, "0"); b.set(ex - 1, ey - 1, "0"); b.set(ex + 1, ey - 1, "0") }
  else if (eyes === "wide") { b.rect(ex - 3, ey - 1, 2, 2, "0"); b.rect(ex + 2, ey - 1, 2, 2, "0") }
  else if (eyes === "shut") { b.grid(ex - 3, ey - 1, ["0.", ".0", "0."]); b.grid(ex + 2, ey - 1, [".0", "0.", ".0"]) }
  b.outline("0")
  if (fx) fx(b)
  return b
}
function wispPop(f) {
  const { W, H, C } = WISP
  const b = new Buf(W, H)
  if (f === 1) {
    // the burst: eight tongues around a white core
    for (let i = 0; i < 8; i++) { const [dx, dy] = dir(i * 45 + 12), L = i % 2 ? 15 : 19; b.limb(C, C, C + dx * L, C + dy * L, 4.4, 0.6, "9") }
    for (let i = 0; i < 8; i++) { const [dx, dy] = dir(i * 45 + 12), L = i % 2 ? 10 : 14; b.limb(C, C, C + dx * L, C + dy * L, 3.4, 0.5, "i") }
    for (let i = 0; i < 8; i++) { const [dx, dy] = dir(i * 45 + 12), L = i % 2 ? 6 : 9; b.limb(C, C, C + dx * L, C + dy * L, 3, 0.5, "c") }
    b.disc(C, C, 4.6, "R"); b.disc(C, C, 2.4, "W")
    return b.outline("0")
  }
  // what is left: a broken ring of embers drifting out
  for (let i = 0; i < 12; i++) {
    const [dx, dy] = dir(i * 30 + 5), R = i % 3 === 0 ? 19 : i % 3 === 1 ? 16 : 13
    if (i % 3 === 0) { b.disc(C + dx * R, C + dy * R, 1.5, "i"); b.set(C + dx * R, C + dy * R, "c") }
    else if (i % 3 === 1) { b.set(C + dx * R, C + dy * R, "c"); b.set(C + dx * (R + 1), C + dy * (R + 1), "i") }
    else b.set(C + dx * R, C + dy * R, "9")
  }
  b.outline("0")
  for (let i = 0; i < 6; i++) { const [dx, dy] = dir(i * 60 + 40); b.set(C + dx * 8, C + dy * 8, "9") }
  return b
}
const WISP_POSES = {
  idle_0: { sway: -2, embers: [[21, 7], [25, 10, "9"]] },
  idle_1: { tall: 15, sway: 0.5, ph: 2, at: [22, 27], embers: [[23, 6, "c"], [19, 9, "9"]] },
  idle_2: { tall: 13, sway: 2.5, ph: 4, embers: [[26, 8], [22, 5, "9"]] },
  // Flicker: thins out and is gone (play it backwards to come back)
  out_0: { r: 4.6, tall: 19, thin: 0.6, ph: 1, at: [22, 28], eyes: "none", fx: (b) => { b.set(13, 20, "c"); b.set(31, 24, "c"); b.set(15, 30, "i"); b.set(30, 15, "i") } },
  out_1: { r: 1.6, tall: 16, thin: 0.5, at: [22, 29], eyes: "none", fx: (b) => { spark(b, 12, 17, "c", true); spark(b, 32, 23, "c", true); b.set(16, 31, "i"); b.set(29, 11, "i"); b.set(10, 26, "9"); b.set(34, 15, "9"); b.set(22, 8, "c") } },
  // the strike: a comet, the tongue streaming behind
  strike: { r: 6.6, tall: 22, aim: 352, sway: -3, at: [13, 23], eyes: "angry", embers: [[38, 17, "c"], [40, 22], [35, 27, "9"], [41, 14, "9"]],
    fx: (b) => { for (const [x, y] of [[3, 17], [2, 23], [4, 29]]) { b.set(x, y, "R"); b.set(x + 1, y, "c") } } },
  hurt: { r: 6, tall: 11, aim: 318, sway: 3, thin: 1.1, eyes: "shut", at: [22, 26], embers: [[35, 12, "c"], [37, 17], [32, 9, "9"], [10, 20, "9"], [9, 30]] },
  // Pop: swells white-hot ...
  pop_0: { r: 9.4, tall: 8, hot: 1, sway: 0, eyes: "wide", at: [22, 24], fx: (b) => { for (const [x, y] of [[7, 13], [36, 12], [6, 33], [37, 34]]) spark(b, x, y, "c", false); for (const [x, y] of [[9, 15], [34, 14], [8, 31], [35, 32]]) b.set(x, y, "i") } },
}
for (const [n, s] of Object.entries(WISP_POSES)) emit(`wisp_${n}`, wisp(s))
// ... and bursts
emit("wisp_pop_1", wispPop(1)); emit("wisp_pop_2", wispPop(2))
register("wisp", [WISP.W, WISP.H], [WISP.C, WISP.C], [WISP.C, WISP.C + 3], {
  idle: A(["idle_0", "idle_1", "idle_2", "idle_1"], 130, { loop: true }),
  out: A(["out_0", "out_1"], [80, 100]),                        // teleport away (hide the sprite after it)
  in: A(["out_1", "out_0", "idle_1"], [100, 80, 80]),           // teleport in
  strike: A(["idle_2", "strike", "idle_0"], [90, 180, 140], { impact: [1] }),
  pop: A(["pop_0", "pop_1", "pop_2"], [380, 130, 200], { impact: [1] }),
  hurt: A(["hurt"], [320]),
})
strip("fe_wisp", [...Object.keys(WISP_POSES), "pop_1", "pop_2"].map((n) => `wisp_${n}`), WISP.W, WISP.H)

// props on one strip
sprite("fe_props", { w: 190, h: 44 }, rect(0, 0, 190, 44, BG),
  stamp("spore_0", 2, 10), stamp("spore_1", 30, 10), stamp("spore_pop", 58, 10), stamp("needle", 88, 20),
  stamp("roots_glow", 104, 2), stamp("roots_0", 104 + 40 - 12, 2), stamp("roots_1", 150, 2))

// a line-up on the forest floor, next to a hero-sized bar (32 px)
scene("fe_lineup", { w: 300, h: 70, bg: BG },
  rect(4, 26, 3, 32, "k"),
  stamp("puffcap_idle_0", 8, 23), stamp("thornling_idle_0", 48, 28), stamp("nightwing_fly_0", 80, 2),
  stamp("stumpkin_idle_0", 140, 11), stamp("wisp_idle_0", 204, 12), stamp("roots_1", 246, 22), stamp("spore_0", 54, 4), stamp("needle", 86, 50))

sheet("forest-enemies", ["puffcap_*", "spore_*", "thornling_*", "needle", "nightwing_*", "stumpkin_*", "roots_*", "wisp_*"], { pad: 2 })
console.log("@@ENEMYMETA" + JSON.stringify(META))
