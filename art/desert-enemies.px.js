// Red Rumble – Sunscorch Desert enemies as pixel-art sprites (docs/desert-plan.md):
//   Sandskipper (quick frilled lizard), Dunestinger (bone-white scorpion, glowing tail), Cactling (round
//   cactus with a flower), Shimmer (heat-mirage spirit, see-through orange and blue) and Dune Worm
//   (segmented sandworm, round toothy mouth), plus their props (venom drop, cactus needle, heat wave,
//   sand burst).
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline (the Shimmer,
// a mirage, gets a plum one and a dithered, see-through tail: the runtime uses a hard alpha cut, so the
// translucency is faked with a checkerboard of holes, never with real alpha).
// ONE view per enemy: three-quarter front, facing screen-LEFT (towards the hero); the runtime mirrors a
// frame when it has to look right.
// Everything is drawn procedurally from a pose description, so a new frame is one line.
// Build with   node art/build-desert-enemies.mjs small   (npm run desert-enemies)
//   -> public/sprites/desert-enemies.png + desert-enemies.json   (runtime: src/zones/sprite-enemy.js)

include("enemy-lib.px.js")
const { Buf, rad } = globalThis.EL

pal({
  k: "#30160d", // outline (the hero's)
  K: "#47261c", // soft inner outline
  W: "#ffffff", w: "#d8d2c6", // white, its shade
  // sand / dust: light, base, shade
  7: "#f0d8a0", 8: "#cfa466", 9: "#9a6c3c",
  // sandskipper: scales deep / shadow / base / light · belly · frill deep / base / light / red rim
  T: "#6a2e22", t: "#b0532e", u: "#dc7d3e", U: "#f5b362", y: "#f8dfa6", F: "#1b6470", f: "#2c9e98", j: "#86e2c8", r: "#e0443a",
  // dunestinger: bone shell deep / shadow / base / light · venom glow deep / mid / core · eyes
  B: "#6a5248", b: "#bba487", c: "#e8dcc0", C: "#fffaea", g: "#2f9e46", G: "#8ff04e", h: "#eaff9a", E: "#e2402e",
  // cactling: cactus deep / shadow / base / light · spines · flower deep / light / centre · cheek
  D: "#22483a", d: "#3a7646", m: "#62a454", M: "#a6d470", s: "#fff3c8", p: "#d8457e", P: "#ff9ec4", o: "#ffd447", q: "#f08a7a",
  // shimmer: orange deep / base / light / core · blue deep / base / light · plum outline
  1: "#e0602c", 2: "#ff9c3c", 3: "#ffd27a", 4: "#fff5cc", 5: "#2c50c4", 6: "#4f90f0", 0: "#a6d8ff", Z: "#4a2050",
  // dune worm: dusky-rose hide deep / shadow / base / light · mouth inside / gum
  N: "#3e1a2c", n: "#6e3448", a: "#a65a60", A: "#d88c7e", I: "#4a1020", i: "#c0404e",
})

const BG = "#d9b878" // preview background only (desert sand)
const hash = (a, b) => { let t = (a * 374761393 + b * 668265263) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
const dir = (a) => [Math.cos(rad(a)), Math.sin(rad(a))] // screen degrees: 0 right, 90 down, 180 left, 270 up
const fill = (b, fn) => { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const k = fn(x, y); if (k) b.set(x, y, k) } return b }
const spark = (b, x, y, k, big) => { b.set(x, y, k); if (big) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(x + dx, y + dy, k) }
// light from the top-left: recolour `key` pixels by their place on a disc around (cx, cy)
const tone = (b, key, cx, cy, r, light, dark, lo = -0.45, hi = 0.5) => fill(b, (x, y) => {
  if (b.get(x, y) !== key) return null
  const d = ((x - cx) * 0.6 + (y - cy) * 0.8) / r
  return d < lo ? light : d > hi ? dark : null
})
// a little sand cloud: a few clods
const dust = (b, x, y, n = 5, seed = 1) => { for (let i = 0; i < n; i++) { const dx = Math.round((hash(i, seed) - 0.5) * 8), dy = -Math.round(hash(seed, i) * 4); b.set(x + dx, y + dy, i % 2 ? "8" : "7"); if (i % 3 === 0) b.set(x + dx + 1, y + dy, "7") } }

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
const BUFS = {}
const emit = (name, b) => { BUFS[name] = b; sprite(name, { w: b.w, h: b.h }, b.str()) }
const foot = (name) => BUFS[name].bounds()[3] + 1 // the row just under the outline: where the sprite stands
const strip = (name, list, w, h, cols = list.length) => sprite(name, { w: w * cols, h: h * Math.ceil(list.length / cols) },
  rect(0, 0, w * cols, h * Math.ceil(list.length / cols), BG), ...list.map((n, i) => stamp(n, (i % cols) * w, Math.floor(i / cols) * h)))

// =============================================================================================
// SANDSKIPPER – a small quick lizard: terracotta scales, cream belly, a teal frill with a red rim.
//   by: body bob · frill: 0 (folded) .. 1 (wide open) · head: centre · tail: path (base first)
//   feet: [front near, front far, rear near, rear far] · eye: open | shut | wide · mouth: open jaw
//   front: the tail is drawn in front of the body (the whip swings it round towards the camera)
// =============================================================================================
const SKIP = { W: 48, H: 32, GY: 28 }
function skipper(s) {
  const { W, H, GY } = SKIP
  const { by = 0, frill = 0.6, head = [11, 17], body = [23, 21], tail = [[30, 21], [36, 21], [41, 18], [43, 13]], feet, eye = "open", mouth = false, front = false, smear, fx } = s
  const [hx, hy] = head, [cx, cy0] = body, cy = cy0 + by
  const ft = feet || [[15, GY - 1], [20, GY - 2], [26, GY - 1], [31, GY - 2]]
  const b = new Buf(W, H)
  const leg = (sx, sy, [fx2, fy], far) => {
    const l = new Buf(W, H)
    const kx = (sx + fx2) / 2 + (fx2 < sx ? -1 : 1), ky = Math.min(sy, fy) + (fy - sy) * 0.35
    l.path([[sx, sy], [kx, ky], [fx2, fy - 1]], [1.6, 1.2, 1], far ? "t" : "u")
    l.rect(fx2 - 2, fy, 4, 1, far ? "T" : "t"); l.set(fx2 - 2, fy - 1, far ? "T" : "t")
    if (!far) l.rim("u", "U", "t")
    return l
  }
  // tail (behind) and far legs
  const tl = new Buf(W, H)
  tl.path(tail, tail.map((_, i) => 2.8 - (2.2 * i) / (tail.length - 1)), "u")
  tl.rim("u", "U", "t")
  // bands across the tail: every few pixels along the path
  let acc = 0
  for (let i = 0; i + 1 < tail.length; i++) {
    const [ax, ay] = tail[i], [bx, by2] = tail[i + 1], L = Math.hypot(bx - ax, by2 - ay)
    for (let t = 0; t < L; t += 0.5) { acc += 0.5; if (acc % 5 < 1.2) { const x = ax + ((bx - ax) * t) / L, y = ay + ((by2 - ay) * t) / L; for (const dy of [-2, -1, 0, 1, 2]) if (tl.is(Math.round(x), Math.round(y) + dy, "uU")) tl.set(Math.round(x), Math.round(y) + dy, "t") } }
  }
  if (!front) b.over(tl)
  b.over(leg(cx - 4, cy + 1, ft[1], true)); b.over(leg(cx + 5, cy + 1, ft[3], true))
  // torso and neck
  const bd = new Buf(W, H)
  bd.ellipse(cx, cy, 8.5, 4.2, "u")
  bd.limb(cx - 6, cy - 1, hx + 3, hy + 1, 3.4, 3, "u")
  bd.rim("u", "U", "t")
  fill(bd, (x, y) => (bd.is(x, y, "ut") && y > cy + 1.5 && Math.abs(x - cx) < 7 ? "y" : null)) // belly
  for (const ox of [-5, -1, 3, 7]) { const x = cx + ox, y = Math.round(cy - 4.2 * Math.sqrt(Math.max(0, 1 - (ox / 8.5) ** 2))) + 1; if (bd.is(x, y, "uU")) { bd.set(x, y, "t"); bd.set(x + 1, y + 1, "t") } } // dorsal chevrons
  b.over(bd, "t")
  // frill: a ribbed collar round the neck, fanned out behind the head
  const fr = new Buf(W, H), fcx = hx + 5, fcy = hy + 1, R = 3 + 6.5 * frill
  fill(fr, (x, y) => {
    const dx = x - fcx, dy = y - fcy, d = Math.hypot(dx * 1.1, dy)
    if (d > R) return null
    if (d > R - 1.1 && frill > 0.2) return "r"
    const a = Math.atan2(dy, dx), rib = Math.abs(Math.sin(a * 3.5)) < 0.2
    if (rib && d > 2.5) return "F"
    return dx * 0.6 + dy * 0.8 < -R * 0.25 ? "j" : "f"
  })
  fr.outline("k")
  b.over(fr)
  // head
  const hd = new Buf(W, H)
  hd.ellipse(hx, hy, 4.4, 3.4, "u"); hd.ellipse(hx - 4, hy + 1, 3.3, 2.2, "u")
  hd.rim("u", "U", "t")
  fill(hd, (x, y) => (hd.is(x, y, "ut") && y > hy + 1.5 && x > hx - 6 && x < hx + 4 ? "y" : null)) // throat
  // jaw, eye, nostril
  if (mouth) { for (let x = hx - 7; x <= hx - 1; x++) { hd.set(x, hy + 2, "T"); if (x < hx - 2) hd.set(x, hy + 3, "r") } hd.set(hx - 7, hy + 3, "_"); hd.set(hx - 6, hy + 4, "y") }
  else for (let x = hx - 6; x <= hx - 1; x++) hd.set(x, hy + 2, "t")
  hd.set(hx - 7, hy, "T")
  if (eye === "shut") { hd.set(hx - 2, hy - 1, "k"); hd.set(hx - 1, hy, "k"); hd.set(hx - 2, hy + 1, "k") }
  else { hd.rect(hx - 2, hy - 1, 2, 2, "k"); hd.set(hx - 2, hy - 1, eye === "wide" ? "W" : "y"); hd.set(hx - 2, hy - 2, "T"); hd.set(hx - 1, hy - 2, "T") }
  b.over(hd, "t")
  // near legs
  b.over(leg(cx - 4, cy + 2, ft[0], false), "t"); b.over(leg(cx + 5, cy + 2, ft[2], false), "t")
  if (front) b.over(tl, "t")
  b.outline("k")
  if (smear) for (const [x, y] of smear) { b.set(x, y, "W"); b.set(x + 1, y, "7") }
  if (fx) fx(b)
  return b
}
const { GY: SGY } = SKIP
const SKIP_POSES = {
  idle_0: {},
  idle_1: { by: -1, frill: 0.78, head: [11, 16], tail: [[30, 20], [36, 21], [41, 19], [44, 15]] },
  // Tail Whip: crouches, tail curled high over the back ...
  whip_0: { by: 1, frill: 0.9, head: [12, 19], body: [24, 21], eye: "wide", tail: [[31, 21], [37, 17], [38, 10], [33, 6], [28, 7]] },
  // ... spins it round low in front of itself (smear on the impact frame)
  whip_1: { frill: 0.5, head: [16, 15], body: [25, 21], front: true, eye: "shut",
    tail: [[30, 23], [24, 26], [15, 26], [7, 24], [2, 21]], smear: [[3, 17], [6, 15], [10, 14], [1, 20]] },
  // Sand Kick: rears up on its hind legs ...
  kick_0: { frill: 1, head: [12, 12], body: [24, 19], by: -1, mouth: true, feet: [[15, SGY - 7], [19, SGY - 8], [27, SGY - 1], [32, SGY - 2]],
    tail: [[31, 21], [37, 23], [42, 24], [46, 23]] },
  // ... and scrapes a spray of sand at the hero
  kick_1: { frill: 0.8, head: [9, 20], body: [23, 22], by: 1, feet: [[10, SGY - 1], [16, SGY - 1], [27, SGY - 1], [32, SGY - 2]], tail: [[31, 22], [37, 19], [41, 14], [41, 9]],
    fx: (b) => { for (const [x, y, k] of [[3, 26, "8"], [1, 23, "7"], [4, 21, "7"], [2, 18, "8"], [6, 24, "7"], [0, 20, "8"], [5, 18, "7"]]) b.set(x, y, k); dust(b, 5, 27, 5, 3) } },
  hurt: { frill: 0.25, head: [13, 15], body: [24, 21], eye: "shut", mouth: true, tail: [[31, 22], [37, 24], [42, 25], [46, 25]],
    fx: (b) => { for (const [x, y] of [[4, 9], [2, 13], [6, 6]]) { b.set(x, y, "W"); b.set(x + 1, y, "w") } } },
}
for (const [n, s] of Object.entries(SKIP_POSES)) emit(`sandskipper_${n}`, skipper(s))
register("sandskipper", [SKIP.W, SKIP.H], [22, foot("sandskipper_idle_0")], [22, SKIP.GY - 7], {
  idle: A(["idle_0", "idle_1"], 200, { loop: true }), // quick, twitchy breathing
  whip: A(["whip_0", "whip_1", "idle_0"], [320, 160, 160], { impact: [1] }),
  kick: A(["kick_0", "kick_1", "idle_0"], [340, 200, 160], { impact: [1] }),
  hurt: A(["hurt"], [320]),
})
strip("de_sandskipper", Object.keys(SKIP_POSES).map((n) => `sandskipper_${n}`), SKIP.W, SKIP.H)

// =============================================================================================
// DUNESTINGER – a scorpion with a bone-white shell and a glowing green tail bulb.
//   body: carapace centre · tail: path from the rump to the bulb · clawN / clawF: [x, y, open, angle]
//   glow: 0..2 (the bulb heats up) · lean: shear · eyes: open | shut
// =============================================================================================
const STING = { W: 56, H: 42, GY: 37 }
function claw(b, x, y, open, ang, far) {
  const c = new Buf(b.w, b.h), [dx, dy] = dir(ang), [nx, ny] = [-dy, dx]
  const key = far ? "b" : "c"
  c.ellipse(x + dx * 0.5, y, 4.4, 3.4, key) // the palm
  // two curved fingers that meet at the tips when shut
  const P = (t, o) => [x + dx * t + nx * o, y + dy * t + ny * o]
  for (const sgn of [-1, 1]) {
    const big = sgn < 0
    c.path([P(2, sgn * 1.6), P(5.5, sgn * (1.9 + open * 2.8)), P(9, sgn * (0.5 + open * 1.8))], [big ? 2.3 : 1.9, big ? 1.7 : 1.4, 0.6], key)
  }
  // the gap between them
  if (open > 0.2) for (let t = 4.2; t <= 9.5; t += 0.5) for (let o = -open * 1.2; o <= open * 1.2; o += 0.5) c.set(...P(t, o), "_")
  if (!far) c.rim("c", "C", "b"); else c.rim("b", "c", null)
  return c
}
function stinger(s) {
  const { W, H, GY } = STING
  const { body = [30, 28], tail = [[39, 26], [44, 20], [45, 13], [41, 7], [35, 5]], clawN = [12, 31, 0.3, 190], clawF = [15, 24, 0.3, 200], glow = 0, eyes = "open", lean = 0, legs = 0, fx } = s
  const [bx, by] = body
  let b = new Buf(W, H)
  // legs: four a side, jointed (up, then down to the sand)
  const legsB = (far) => {
    const l = new Buf(W, H)
    for (let i = 0; i < 4; i++) {
      const sx = bx - 6 + i * 4, sy = by + 2, sp = far ? -1 : 1
      const kx = sx - 3 + i * 1.6 + (i % 2 ? legs : -legs), ky = sy - 2 + (far ? -1 : 0)
      const fxp = sx - 5 + i * 3.4 + (i % 2 ? legs : -legs) * 1.5, fy = far ? GY - 2 : GY - 1
      l.line(sx, sy, kx, ky, far ? "B" : "b"); l.line(kx, ky, fxp, fy, far ? "B" : "b")
      if (!far) l.set(kx, ky, "c")
    }
    return l
  }
  b.over(legsB(true))
  // tail: a chain of plates ending in the bulb
  const tl = new Buf(W, H)
  const segs = []
  for (let i = 0; i + 1 < tail.length; i++) {
    const [ax, ay] = tail[i], [cx2, cy2] = tail[i + 1], L = Math.hypot(cx2 - ax, cy2 - ay), n = Math.max(1, Math.round(L / 3.2))
    for (let j = 0; j < n; j++) segs.push([ax + ((cx2 - ax) * j) / n, ay + ((cy2 - ay) * j) / n, 3.2 - (1.1 * (i + j / n)) / (tail.length - 1)])
  }
  for (const [x, y, r] of segs) {
    const p = new Buf(W, H)
    p.disc(x, y, r, "c"); p.rim("c", "C", "b")
    tl.over(p, "B")
  }
  // the bulb and the barb
  const [ex, ey] = tail[tail.length - 1], [px2, py2] = tail[tail.length - 2], [ux, uy] = [(ex - px2), (ey - py2)], ul = Math.hypot(ux, uy) || 1
  const [dx, dy] = [ux / ul, uy / ul]
  const bx2 = ex + dx * 2, by2 = ey + dy * 2
  const bulb = new Buf(W, H)
  bulb.disc(bx2, by2, 3.1, "g")
  bulb.disc(bx2 - 0.6, by2 - 0.6, 2, "G"); bulb.disc(bx2 - 1, by2 - 1, glow ? 1.4 : 0.8, "h")
  // barb: hooks onward and curls down
  const [nx, ny] = [-dy, dx]
  const tip = [bx2 + dx * 5 + nx * 2, by2 + dy * 5 + ny * 2]
  bulb.limb(bx2 + dx * 2, by2 + dy * 2, tip[0], tip[1], 1.5, 0.4, "c")
  bulb.set(tip[0], tip[1], "b")
  tl.over(bulb, "B")
  // body: carapace (plates) and the head
  const bd = new Buf(W, H)
  bd.ellipse(bx, by, 10, 5.4, "c")
  bd.ellipse(bx - 9, by + 1, 5.6, 4.4, "c")
  bd.rim("c", "C", "b", 2)
  fill(bd, (x, y) => { // plate seams that follow the shell's curve
    if (!bd.is(x, y, "cCb")) return null
    for (const ox of [-3, 1, 5]) if (Math.abs(x - (bx + ox) - (y - by) * 0.35) < 0.5 && Math.abs(y - by) < 5) return "B"
    return null
  })
  // the head: a darker brow with two red eyes
  if (eyes === "shut") { bd.set(bx - 12, by - 1, "k"); bd.set(bx - 11, by - 1, "k"); bd.set(bx - 9, by - 2, "k"); bd.set(bx - 8, by - 2, "k") }
  else { bd.rect(bx - 13, by - 2, 2, 2, "k"); bd.set(bx - 13, by - 2, "E"); bd.rect(bx - 9, by - 3, 2, 2, "k"); bd.set(bx - 9, by - 3, "E") }
  bd.set(bx - 14, by + 2, "B"); bd.set(bx - 13, by + 3, "B") // mouth parts
  b.over(claw(b, ...clawF, true))
  b.over(bd, "B")
  // arms: far one behind the head, near one in front
  const arm = (cl, far) => { const a = new Buf(W, H); a.path([[bx - 10, by + (far ? -1 : 3)], [(bx - 10 + cl[0]) / 2 + 1, (by + cl[1]) / 2 + (far ? -2 : 1)], [cl[0] + 3, cl[1]]], [2.1, 1.8, 1.8], far ? "b" : "c"); if (!far) a.rim("c", "C", "b"); return a }
  b.over(arm(clawF, true), "B")
  b.over(legsB(false))
  b.over(arm(clawN, false), "B")
  b.over(claw(b, ...clawN, false), "B")
  b.over(tl, "B")
  if (lean) b = b.shear(lean, GY)
  b.outline("k")
  // the glow: a halo of light pixels around the bulb
  if (glow) for (let i = 0; i < 8; i++) { const [gx, gy] = dir(i * 45 + 20); const r = 5 + (i % 2) * (glow > 1 ? 2 : 1); if (b.get(Math.round(bx2 + gx * r), Math.round(by2 + gy * r)) === ".") b.set(bx2 + gx * r, by2 + gy * r, i % 2 ? "G" : "h") }
  if (fx) fx(b)
  // 4 px of headroom for the tail
  const o = new Buf(W, H + 4); o.over(b, null, 0, 4)
  return o
}
const STING_POSES = {
  idle_0: {},
  idle_1: { tail: [[39, 26], [44, 19], [44, 12], [40, 7], [34, 6]], clawN: [12, 31, 0.6, 192], clawF: [15, 24, 0.5, 202], legs: 0.6 },
  // Pincer Pinch: claws up and open ...
  pinch_0: { clawN: [11, 27, 1, 205], clawF: [15, 19, 1, 215], body: [31, 28], eyes: "open" },
  // ... near claw snaps forward (hit 1) ...
  pinch_1: { clawN: [6, 30, 0, 182], clawF: [15, 20, 1, 212], body: [29, 28], lean: -0.08, fx: (b) => { for (const [x, y] of [[1, 25], [0, 28], [1, 34]]) b.set(x, y, "W") } },
  // ... then the far one (hit 2)
  pinch_2: { clawN: [11, 29, 1, 200], clawF: [7, 23, 0, 185], body: [29, 28], lean: -0.08, fx: (b) => { for (const [x, y] of [[1, 19], [0, 22], [2, 17]]) b.set(x, y, "W") } },
  // Venom Sting: rears back, the bulb glows bright ...
  sting_0: { body: [32, 29], tail: [[41, 27], [47, 22], [50, 14], [48, 6], [42, 3]], clawN: [14, 31, 0.6, 200], clawF: [17, 25, 0.6, 205], glow: 2, lean: 0.12 },
  // ... and stabs down over its head at the hero
  sting_1: { body: [28, 28], tail: [[37, 25], [40, 16], [34, 8], [24, 6], [14, 9], [8, 15]], clawN: [12, 32, 0.8, 185], clawF: [16, 26, 0.8, 195], glow: 1, lean: -0.1,
    fx: (b) => { for (const [x, y, k] of [[4, 27, "h"], [5, 29, "G"], [2, 25, "G"], [7, 30, "g"]]) b.set(x, y, k) } },
  hurt: { body: [31, 27], tail: [[39, 25], [44, 22], [47, 17], [48, 12], [46, 8]], clawN: [14, 32, 0.9, 210], clawF: [17, 25, 0.9, 220], eyes: "shut", lean: 0.14,
    fx: (b) => { for (const [x, y] of [[5, 13], [3, 17], [8, 10]]) { b.set(x, y, "W"); b.set(x + 1, y, "w") } } },
}
for (const [n, s] of Object.entries(STING_POSES)) emit(`dunestinger_${n}`, stinger(s))
register("dunestinger", [STING.W, STING.H + 4], [27, foot("dunestinger_idle_0")], [27, STING.GY - 4], {
  idle: A(["idle_0", "idle_1"], 360, { loop: true }),
  pinch: A(["pinch_0", "pinch_1", "pinch_0", "pinch_2", "idle_0"], [360, 140, 160, 140, 180], { impact: [1, 3] }),
  sting_tell: A(["sting_0"], [420]),                                                       // hold before the strike
  sting: A(["sting_0", "sting_1", "idle_1", "idle_0"], [420, 200, 160, 140], { impact: [1] }), // venom on frame 1
  hurt: A(["hurt"], [320]),
})
strip("de_dunestinger", Object.keys(STING_POSES).map((n) => `dunestinger_${n}`), STING.W, STING.H + 4)

// venom drop (projectile): falls / flies left, two wobble frames and the splat
function venom(f) {
  const b = new Buf(14, 12)
  if (f === "splat") {
    b.ellipse(7, 8, 5, 1.6, "g"); b.ellipse(6, 7.6, 3, 0.8, "G"); b.set(5, 7, "h")
    for (const [x, y, k] of [[2, 4, "G"], [11, 3, "G"], [7, 2, "h"], [1, 6, "g"], [13, 6, "g"]]) b.set(x, y, k)
    b.outline("k")
    return b
  }
  // a teardrop, point to the right (trailing), round head to the left
  b.disc(5, 6, 3, "g"); b.limb(5, 6, 11 + f, 6 - f, 2.2, 0.5, "g")
  b.disc(4.5, 5.5, 1.9, "G"); b.set(4, 5, "h"); b.set(3, 5, "h"); b.set(4, 4, "W")
  b.outline("k")
  return b
}
for (const f of [0, 1, "splat"]) emit(`venom_${f}`, venom(f))
register("venom", [14, 12], [5, 6], [5, 6], { fly: A(["0", "1"], 120, { loop: true }), splat: A(["splat"], [220]) })

// =============================================================================================
// CACTLING – a round barrel cactus with stubby arms, a pink flower on its head and a cheeky face.
//   r: radius · sq: squash (1 = round, < 1 = flat) · armL / armR: [angle, length] · face: smile | grin |
//   shut | hurt | puff · bristle: spines stand out (needle spray) · lean: shear · hug: arms wrap forward
// =============================================================================================
const CACT = { W: 40, H: 40, GY: 37, CX: 20 }
function cactus(s) {
  const { W, H, GY, CX } = CACT
  const { r = 10, sq = 1, armL = [200, 6], armR = [330, 6], face = "smile", bristle = 0, lean = 0, dy = 0, petals = 1, fx, front } = s
  const ry = r * sq, cy = GY - 2 - ry + dy, cx = CX
  let b = new Buf(W, H)
  const ribbed = (bb, x0, y0, rx, ryy, key) => {
    bb.ellipse(x0, y0, rx, ryy, key)
    fill(bb, (x, y) => {
      if (bb.get(x, y) !== key) return null
      const u = (x - x0) / rx, v = (y - y0) / ryy
      if (u * u + v * v > 1.05) return null
      const w = Math.asin(Math.max(-1, Math.min(1, u / Math.sqrt(Math.max(0.05, 1 - v * v))))) / (Math.PI / 2)
      const d = u * 0.62 + v * 0.78
      for (const rib of [-0.62, -0.2, 0.22, 0.64]) if (Math.abs(w - rib) < 0.07 + 0.04 * Math.abs(rib)) return d > 0.35 ? "D" : "d"
      return d < -0.5 ? "M" : d > 0.52 ? "d" : "m"
    })
  }
  // arms: little cactus pads
  const arm = ([ang, len], far) => {
    const a = new Buf(W, H), sx = cx + Math.cos(rad(ang)) * r * 0.75, sy = cy + Math.sin(rad(ang)) * ry * 0.55 + 2
    const [dx, dy2] = dir(ang + (Math.cos(rad(ang)) < 0 ? 25 : -25))
    a.limb(sx, sy, sx + dx * len, sy + dy2 * len, 2.4, 2.2, far ? "d" : "m")
    a.disc(sx + dx * len, sy + dy2 * len, 2.4, far ? "d" : "m")
    if (!far) a.rim("m", "M", "d")
    a.set(sx + dx * (len + 2.6), sy + dy2 * (len + 2.6), "s")
    return a
  }
  // feet
  b.ellipse(cx - 4, GY - 1, 2.6, 1.6, "d"); b.ellipse(cx + 5, GY - 1, 2.6, 1.6, "D")
  b.over(arm(armR, true))
  // the left arm sits BEHIND the body too (the body and face are stamped over its root, so it never covers the eye)
  b.over(arm(armL, false))
  const bd = new Buf(W, H)
  ribbed(bd, cx, cy, r, ry, "m")
  b.over(bd, "D")
  // areoles: little cream tufts on the ribs
  for (const [u, v] of [[-0.42, -0.5], [0.02, -0.66], [0.44, -0.46], [-0.62, 0.15], [0.66, 0.1], [0.2, 0.7], [-0.25, 0.72]]) {
    const x = Math.round(cx + u * r), y = Math.round(cy + v * ry)
    if (b.is(x, y, "mMdD")) b.set(x, y, "s")
  }
  // face (a touch left: it looks at the hero)
  const fx0 = cx - 2, fy = Math.round(cy + 1)
  if (face === "smile" || face === "grin") { b.rect(fx0 - 3, fy - 1, 1, 2, "k"); b.rect(fx0 + 2, fy - 1, 1, 2, "k"); b.set(fx0 - 3, fy - 1, "K") }
  else if (face === "shut" || face === "puff") { b.set(fx0 - 4, fy - 1, "k"); b.set(fx0 - 3, fy, "k"); b.set(fx0 - 4, fy + 1, "k"); b.set(fx0 + 3, fy - 1, "k"); b.set(fx0 + 2, fy, "k"); b.set(fx0 + 3, fy + 1, "k") }
  else if (face === "hurt") { b.grid(fx0 - 4, fy - 1, ["k.k", ".k.", "k.k"]); b.grid(fx0 + 1, fy - 1, ["k.k", ".k.", "k.k"]) }
  b.set(fx0 - 5, fy + 2, "q"); b.set(fx0 - 4, fy + 2, "q"); b.set(fx0 + 3, fy + 2, "q"); b.set(fx0 + 4, fy + 2, "q")
  if (face === "smile") { b.set(fx0 - 1, fy + 2, "k"); b.set(fx0, fy + 3, "k"); b.set(fx0 + 1, fy + 2, "k") }
  else if (face === "grin") { b.rect(fx0 - 2, fy + 2, 5, 1, "k"); b.rect(fx0 - 1, fy + 3, 3, 1, "k"); b.set(fx0 - 1, fy + 2, "W"); b.set(fx0 + 1, fy + 2, "W") }
  else if (face === "puff") { b.rect(fx0 - 1, fy + 2, 2, 2, "k"); b.set(fx0 - 1, fy + 3, "i") }
  else if (face === "hurt") { b.rect(fx0 - 1, fy + 3, 3, 1, "k"); b.set(fx0 - 2, fy + 4, "k"); b.set(fx0 + 2, fy + 4, "k") }
  else b.rect(fx0 - 1, fy + 3, 2, 1, "k")
  // the flower on the crown
  const fl = new Buf(W, H), flx = cx + 1, fly = Math.round(cy - ry - 1)
  for (let i = 0; i < 5; i++) { const [dx, dy2] = dir(i * 72 - 90 + 18); fl.disc(flx + dx * 2.2 * petals, fly + dy2 * 1.8 * petals, 1.5, i < 2 || i === 4 ? "P" : "p") }
  fl.disc(flx, fly, 1, "o"); fl.set(flx - 1, fly - 1, "W")
  b.over(fl, "p")
  if (lean) b = b.shear(lean, GY)
  b.outline("k")
  // spines: short cream ticks sticking out of the outline all round (longer when bristling)
  for (let i = 0; i < 18; i++) {
    const a = i * 20 + 7, [dx, dy2] = dir(a)
    if (dy2 > 0.75) continue // none on the base
    const L = 1 + (bristle ? (i % 2 ? 2 : 3) : i % 3 === 0 ? 1 : 0)
    for (let j = 1; j <= L; j++) { const x = Math.round(cx + dx * (r + 1 + j)), y = Math.round(cy + dy2 * (ry + 1 + j)); if (b.get(x, y) === "." || b.get(x, y) === "k") b.set(x, y, j === L ? "s" : "w") }
  }
  if (fx) fx(b)
  return b
}
const CACT_POSES = {
  idle_0: {},
  idle_1: { sq: 0.92, armL: [205, 6], armR: [325, 6] },
  // Needle Spray: puffs up, spines bristle ...
  spray_0: { r: 11, sq: 1.02, face: "puff", bristle: 1, armL: [170, 5], armR: [10, 5], petals: 1.2 },
  // ... and shoots them out (flying needles towards the hero)
  spray_1: { r: 9.5, sq: 0.95, face: "shut", armL: [225, 6], armR: [315, 6], lean: -0.06,
    fx: (b) => { for (const [x, y] of [[2, 18], [4, 25], [1, 30], [6, 13]]) { b.set(x, y, "s"); b.set(x + 1, y, "s"); b.set(x + 2, y, "w") } } },
  // Prickly Hug: arms flung wide, a grin ...
  hug_0: { face: "grin", armL: [195, 8], armR: [345, 8], lean: 0.12, dy: -1 },
  // ... then throws itself forward, arms wrapping round the hero
  hug_1: { face: "grin", armL: [140, 7], armR: [40, 6], lean: -0.3, sq: 0.95, front: true,
    fx: (b) => { for (const [x, y] of [[1, 20], [2, 24], [0, 28]]) b.set(x, y, "W") } },
  hurt: { sq: 0.86, face: "hurt", armL: [235, 6], armR: [300, 6], lean: 0.14, petals: 0.8,
    fx: (b) => { for (const [x, y, k] of [[4, 9, "W"], [2, 13, "W"], [35, 8, "P"], [37, 12, "p"], [33, 5, "s"]]) b.set(x, y, k) } },
}
for (const [n, s] of Object.entries(CACT_POSES)) emit(`cactling_${n}`, cactus(s))
register("cactling", [CACT.W, CACT.H], [CACT.CX, foot("cactling_idle_0")], [CACT.CX, CACT.GY - 11], {
  idle: A(["idle_0", "idle_1"], 420, { loop: true }),
  spray: A(["idle_1", "spray_0", "spray_1", "idle_0"], [120, 440, 220, 180], { impact: [2] }), // the needles leave on frame 2
  hug: A(["hug_0", "hug_1", "idle_1", "idle_0"], [380, 200, 160, 140], { impact: [1] }),
  hurt: A(["hurt"], [320]),
})
strip("de_cactling", Object.keys(CACT_POSES).map((n) => `cactling_${n}`), CACT.W, CACT.H)
// the cactus needle (projectile): points left
emit("cneedle", (() => { const b = new Buf(13, 5); b.rect(3, 2, 7, 1, "s"); b.set(9, 2, "w"); b.set(10, 2, "m"); b.set(11, 2, "d"); b.outline("k"); b.set(2, 2, "s"); b.set(1, 2, "W"); return b })())
register("cneedle", [13, 5], [6, 2], [6, 2], {})

// =============================================================================================
// SHIMMER – a wavy heat-mirage spirit: a hot orange head that cools to blue and frays into a dithered,
//   see-through tail. Rows wobble sideways (heat haze).
//   at: head centre · r: head radius · len: body length · amp / ph: the wobble · arms: [[angle, len], ...]
//   eyes: open | angry | shut | wide · fade: extra holes (0..1) · hot: the core glows · ghost: [dx, ...]
// =============================================================================================
const SHIM = { W: 44, H: 48, GY: 46, CX: 22 }
function shimmerShape(s) {
  const { W, H } = SHIM
  const { at = [22, 16], r = 8, len = 26, amp = 1.4, ph = 0, arms = [[160, 8], [20, 7]], squash = 1 } = s
  const b = new Buf(W, H)
  const [hx, hy] = at
  const shift = (y) => Math.round(amp * Math.sin(y * 0.42 + ph))
  for (let y = 0; y < H; y++) {
    const dy = (y - hy) / squash
    let hw
    if (dy < 0) hw = dy > -r ? Math.sqrt(r * r - dy * dy) : -1
    else if (dy <= len) { const t = dy / len; hw = r * (1 - t * 0.82) * (1 + 0.12 * Math.sin(t * 9 + ph)) }
    else hw = -1
    if (hw < 0.4) continue
    const sx = shift(y) + (dy > 0 ? Math.round(Math.sin(dy * 0.18 + ph * 0.5) * dy * 0.12) : 0)
    for (let x = Math.round(hx - hw); x <= Math.round(hx + hw - 0.5); x++) b.set(x + sx, y, "2")
  }
  // wispy arms
  for (const [ang, L] of arms) {
    const sx = hx + Math.cos(rad(ang)) * r * 0.7, sy = hy + r * 0.6
    const [dx, dy] = dir(ang + (Math.cos(rad(ang)) < 0 ? 18 : -18))
    b.path([[sx, sy], [sx + dx * L * 0.55, sy + dy * L * 0.55 + 1], [sx + dx * L, sy + dy * L - 1]], [2, 1.5, 0.8], "2")
  }
  return { b, hx, hy, r, len }
}
function shimmer(s) {
  const { W, H } = SHIM
  const { eyes = "open", fade = 0, hot = 0, ghost = [], mouth = "o", fx } = s
  const { b: shape, hx, hy, r, len } = shimmerShape(s)
  const out = new Buf(W, H)
  const paint = (src, ox, faint) => {
    const p = new Buf(W, H)
    fill(p, (x, y) => {
      if (src.get(x - ox, y) === ".") return null
      const v = (y - hy) / (r + len) // 0 at the head centre, 1 at the tail tip
      const u = (x - ox - hx) / r
      const odd = (x + y) % 2
      if (faint) return v < 0.2 ? (odd ? "3" : "0") : odd ? "6" : "0"
      // hot head: core -> light -> base; then orange and blue mix on a checkerboard; blue tail
      const d = Math.hypot(u + 0.25, (y - hy + 2) / r)
      if (v < 0.05 && d < 0.35 + hot * 0.25) return "4"
      if (v < 0.12) return u < -0.35 ? "4" : u > 0.55 ? "2" : "3"
      if (v < 0.32) return u > 0.5 ? (odd ? "1" : "2") : odd ? "2" : "3"
      if (v < 0.48) return odd ? (u > 0.3 ? "6" : "2") : "3"
      if (v < 0.62) return odd ? "6" : u < -0.2 ? "0" : "2"
      return u < -0.1 ? (odd ? "0" : "6") : odd ? "5" : "6"
    })
    return p
  }
  for (const gx of ghost) out.over(paint(shape, gx, true))
  out.over(paint(shape, 0, false))
  // outline in plum, only where the spirit is still dense (the upper part)
  const ol = new Buf(W, H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (out.get(x, y) !== ".") continue
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => out.get(x + ax, y + ay) !== ".")) ol.set(x, y, "Z")
  }
  out.over(ol)
  // see-through: a checkerboard of holes that thickens towards the tail (and with `fade`)
  fill(out, (x, y) => {
    if (out.get(x, y) === ".") return null
    const v = (y - hy) / (r + len) + fade
    const odd = (x + y) % 2, quad = (x % 2) + 2 * (y % 2)
    if (v > 0.9) return quad === 0 ? null : "_"
    if (v > 0.66) return odd ? "_" : null
    if (v > 0.5 && out.get(x, y) === "Z") return odd ? "_" : null
    return null
  })
  // face
  const ex = hx - 3, ey = hy
  if (eyes === "shut") { out.rect(ex - 1, ey, 2, 1, "Z"); out.rect(ex + 4, ey, 2, 1, "Z") }
  else if (eyes === "wide") { out.rect(ex - 1, ey - 2, 2, 3, "Z"); out.rect(ex + 4, ey - 2, 2, 3, "Z"); out.set(ex - 1, ey - 2, "W"); out.set(ex + 4, ey - 2, "W") }
  else {
    out.rect(ex - 1, ey - 1, 2, 3, "Z"); out.rect(ex + 4, ey - 1, 2, 3, "Z"); out.set(ex - 1, ey - 1, "4"); out.set(ex + 4, ey - 1, "4")
    if (eyes === "angry") { out.set(ex - 2, ey - 2, "Z"); out.set(ex, ey - 2, "_"); out.set(ex + 6, ey - 2, "Z"); out.set(ex + 4, ey - 2, "_"); out.set(ex - 1, ey - 1, "Z"); out.set(ex + 5, ey - 1, "Z") }
  }
  if (mouth === "o") { out.rect(ex + 1, ey + 4, 2, 2, "Z") }
  else if (mouth === "wide") { out.rect(ex, ey + 3, 4, 3, "Z"); out.set(ex + 1, ey + 4, "1") }
  else if (mouth === "grin") { out.rect(ex, ey + 4, 4, 1, "Z"); out.set(ex - 1, ey + 3, "Z"); out.set(ex + 4, ey + 3, "Z") }
  if (fx) fx(out)
  return out
}
// a ring of heat ripples (wave cast / the heat-wave prop): arcs open towards the left
const ripple = (b, cx, cy, R, keys, spread = 50) => {
  for (let a = 180 - spread; a <= 180 + spread; a += 3) { const [dx, dy] = dir(a); const wob = Math.sin(a * 0.25) * 0.8; b.set(cx + dx * (R + wob), cy + dy * R * 1.2, keys[Math.abs(a - 180) > spread * 0.6 ? 1 : 0]) }
}
function shimmerPoof(f) {
  const { W, H } = SHIM
  const b = new Buf(W, H), cx = 22, cy = 24
  const n = f === 0 ? 10 : 14
  for (let i = 0; i < n; i++) {
    const [dx, dy] = dir(i * (360 / n) + f * 13), R = f === 0 ? 7 + (i % 3) * 2 : 12 + (i % 3) * 3
    const r = f === 0 ? 2.6 - (i % 2) * 0.8 : 1.6 - (i % 2) * 0.6
    const k = i % 2 ? "6" : "3"
    b.disc(cx + dx * R, cy + dy * R, r, k)
  }
  if (f === 0) { b.disc(cx, cy, 4.5, "4"); b.disc(cx, cy, 2.6, "W") }
  b.outline("Z")
  // dissolve: the whole poof is see-through
  fill(b, (x, y) => (b.get(x, y) !== "." && (x + y) % 2 && f > 0 ? "_" : f === 0 && (x + y) % 2 && b.get(x, y) === "Z" ? "_" : null))
  if (f === 1) for (const [x, y, k] of [[5, 6, "0"], [38, 8, "3"], [4, 40, "6"], [39, 41, "3"], [22, 3, "0"]]) b.set(x, y, k)
  return b
}
const SHIM_POSES = {
  idle_0: { ph: 0 },
  idle_1: { ph: 2.1, at: [22, 15] },
  idle_2: { ph: 4.2, amp: 1.8 },
  // Mirage / Flicker: ghost copies slide out to the sides (see-through), then the spirit itself flickers thin
  split_0: { ghost: [-6, 6], eyes: "wide", ph: 1 },
  split_1: { ghost: [-11, 11], eyes: "shut", fade: 0.25, amp: 2.6, ph: 3 },
  // Heat Wave: rises, arms up, the core goes white-hot ...
  cast_0: { at: [23, 13], r: 8.5, arms: [[215, 9], [325, 9]], hot: 1, eyes: "angry", mouth: "grin", ph: 0.5,
    fx: (b) => { spark(b, 9, 6, "3", true); spark(b, 36, 5, "3", true); b.set(13, 2, "4"); b.set(31, 1, "4") } },
  // ... and pushes a wave of heat at the hero
  cast_1: { at: [20, 16], arms: [[175, 11], [190, 9]], hot: 1, eyes: "angry", mouth: "wide", amp: 2, ph: 2,
    fx: (b) => { ripple(b, 9, 18, 6, ["3", "2"], 40); ripple(b, 9, 18, 9, ["0", "6"], 45) } },
  // Flicker Slap: winds an arm back ...
  slap_0: { at: [24, 16], arms: [[150, 6], [330, 11]], eyes: "angry", mouth: "grin", ph: 1.2 },
  // ... and lashes it across (smear)
  slap_1: { at: [20, 17], arms: [[180, 13], [40, 6]], eyes: "angry", mouth: "wide", amp: 2.2, ph: 3,
    fx: (b) => { for (const [x, y] of [[2, 18], [1, 22], [3, 26], [5, 14]]) { b.set(x, y, "4"); b.set(x + 1, y, "3") } } },
  hurt: { at: [24, 17], arms: [[200, 5], [340, 5]], eyes: "shut", mouth: "wide", fade: 0.2, amp: 3, ph: 5,
    fx: (b) => { for (const [x, y, k] of [[6, 8, "W"], [4, 12, "4"], [38, 9, "0"], [39, 14, "6"]]) b.set(x, y, k) } },
}
for (const [n, s] of Object.entries(SHIM_POSES)) emit(`shimmer_${n}`, shimmer(s))
emit("shimmer_poof_0", shimmerPoof(0)); emit("shimmer_poof_1", shimmerPoof(1))
register("shimmer", [SHIM.W, SHIM.H], [SHIM.CX, SHIM.GY], [SHIM.CX, 22], {
  idle: A(["idle_0", "idle_1", "idle_2", "idle_1"], 160, { loop: true }),
  split: A(["idle_0", "split_0", "split_1", "split_0", "idle_0"], [100, 140, 160, 120, 100], { events: { 2: "split" } }), // copies appear on 'split'
  flicker: A(["split_1", "idle_2"], [70, 90], { loop: true }),
  cast: A(["cast_0", "cast_1", "idle_1"], [440, 220, 160], { impact: [1] }), // the heat wave leaves on frame 1
  slap: A(["slap_0", "slap_1", "idle_0"], [320, 160, 160], { impact: [1] }),
  hurt: A(["hurt"], [320]),
  poof: A(["poof_0", "poof_1"], [110, 170]), // a copy is hit: hide the sprite after it
})
strip("de_shimmer", [...Object.keys(SHIM_POSES), "poof_0", "poof_1"].map((n) => `shimmer_${n}`), SHIM.W, SHIM.H)

// the heat wave (projectile): three wavy arcs rolling left, two frames
function heatwave(f) {
  const b = new Buf(24, 30), cx = 21, cy = 15
  const bands = [[6.5, 1.3, "4", "3"], [9, 1.3, "3", "2"], [12, 1.1, "0", "6"]]
  fill(b, (x, y) => {
    const dy = (y - cy) / 1.25, dx = x - cx + Math.sin(y * 0.8 + f * 2.5) * 0.9
    const d = Math.hypot(dx, dy), a = Math.abs(Math.atan2(dy, -dx))
    if (a > 1) return null
    for (const [R, w, k1, k2] of bands) if (Math.abs(d - R - f * 0.6) <= w * (1 - a * 0.55)) return a > 0.6 ? k2 : k1
    return null
  })
  b.outline("Z")
  fill(b, (x, y) => (b.get(x, y) === "Z" && (x + y) % 2 ? "_" : null))
  return b
}
for (const f of [0, 1]) emit(`heatwave_${f}`, heatwave(f))
register("heatwave", [24, 30], [12, 15], [12, 15], { fly: A(["0", "1"], 110, { loop: true }) })

// =============================================================================================
// DUNE WORM – a big segmented sandworm rising out of a sand mound; a round mouth ringed with teeth.
//   spine: path from the sand up to the head · head: [x, y] · look: mouth direction (screen deg)
//   mouth: shut | open | wide · mound: size of the sand mound · sink: rows hidden under the sand line
// =============================================================================================
const WORM = { W: 64, H: 64, GY: 59 }
function mound(b, cx, gy, rx, ry, cracked) {
  const m = new Buf(b.w, b.h)
  m.ellipse(cx, gy, rx, ry, "8")
  fill(m, (x, y) => {
    if (m.get(x, y) !== "8") return null
    const u = (x - cx) / rx, v = (y - gy) / ry
    if (y > gy) return null
    if (Math.abs(((u * 7 + v * 3 + 20) % 2) - 1) < 0.18 && v < -0.2) return "9" // ripples
    return u + v < -0.7 ? "7" : u - v > 0.9 ? "9" : null
  })
  if (cracked) for (const [x0, y0, x1, y1] of [[cx - 2, gy - ry, cx - 4, gy - ry * 0.4], [cx + 3, gy - ry + 1, cx + 6, gy - 1], [cx - 4, gy - ry * 0.4, cx - 8, gy]]) m.line(x0, y0, x1, y1, "9")
  m.outline("k")
  for (let y = gy + 2; y < b.h; y++) for (let x = 0; x < b.w; x++) m.d[y][x] = "."
  b.over(m)
}
function worm(s) {
  const { W, H, GY } = WORM
  const { spine = [[34, 58], [36, 48], [34, 38], [29, 30], [26, 24]], look = 200, mouth = "shut", mound: md = 1, sink = 0, fx, crack = false, hurt = false } = s
  const b = new Buf(W, H)
  // segments along the spine, base to head: each a disc with a dark seam at its lower edge
  const segs = []
  for (let i = 0; i + 1 < spine.length; i++) {
    const [ax, ay] = spine[i], [cx2, cy2] = spine[i + 1], L = Math.hypot(cx2 - ax, cy2 - ay), n = Math.max(1, Math.round(L / 4.2))
    for (let j = 0; j < n; j++) segs.push([ax + ((cx2 - ax) * j) / n, ay + ((cy2 - ay) * j) / n])
  }
  const hd = spine[spine.length - 1]
  segs.push(hd)
  const body = new Buf(W, H)
  segs.forEach(([x, y], i) => {
    const t = i / (segs.length - 1), r = 8.4 - 1.2 * Math.sin(t * Math.PI) + (i === segs.length - 1 ? 1.2 : 0)
    const p = new Buf(W, H)
    p.disc(x, y, r, "a")
    tone(p, "a", x, y, r, "A", "n", -0.42, 0.42)
    // the pale belly band on the hero side
    fill(p, (px, py) => (p.is(px, py, "aA") && (px - x) < -r * 0.45 && (py - y) > -r * 0.2 ? "y" : null))
    // seam (a darker ring on the lower half)
    fill(p, (px, py) => { if (p.get(px, py) === ".") return null; const d = Math.hypot(px - x, py - y); return d > r - 1 && py > y - 1 ? "N" : null })
    body.over(p)
  })
  // head: the mouth on the front, facing `look`
  const [hx, hy] = hd, rH = 9.6
  const [lx, ly] = dir(look)
  const mx = hx + lx * 4.2, my = hy + ly * 4.2
  const mr = mouth === "wide" ? 5.6 : mouth === "open" ? 4.4 : mouth === "ajar" ? 3.4 : 2.2
  const mo = new Buf(W, H)
  if (mouth === "shut") {
    mo.disc(mx, my, 2.4, "n"); mo.disc(mx, my, 1.2, "I")
    for (let i = 0; i < 6; i++) { const [dx, dy] = dir(i * 60 + 15); mo.line(mx + dx * 1.5, my + dy * 1.5, mx + dx * 4, my + dy * 4, "N") }
  } else {
    mo.ellipse(mx, my, mr * 0.9, mr, "i")             // gum ring
    mo.ellipse(mx, my, mr * 0.9 - 1.2, mr - 1.2, "I") // throat
    mo.ellipse(mx + 0.6, my + 0.6, mr * 0.35, mr * 0.4, "k")
    // teeth all round, pointing in, plus an inner row
    const nT = mouth === "wide" ? 10 : mouth === "ajar" ? 6 : 8
    for (let i = 0; i < nT; i++) {
      const [dx, dy] = dir(i * (360 / nT) + 10)
      const ox = mx + dx * (mr * 0.9 - 0.6), oy = my + dy * (mr - 0.6)
      mo.set(ox, oy, "W"); mo.set(ox - dx * 1.2, oy - dy * 1.2, dx + dy > 0 ? "w" : "W")
    }
    for (let i = 0; i < 6; i++) { const [dx, dy] = dir(i * 60 + 40); mo.set(mx + dx * (mr * 0.5), my + dy * (mr * 0.55), "w") }
  }
  body.over(mo)
  // small eyes: two dark dots above the mouth, glinting
  if (!hurt) { body.set(mx - lx * 0 + 1, my - mr - 2, "k"); body.set(mx + 4, my - mr - 1, "k"); body.set(mx + 1, my - mr - 3, "N") }
  else { body.set(mx, my - mr - 2, "k"); body.set(mx + 1, my - mr - 1, "k"); body.set(mx + 4, my - mr - 2, "k"); body.set(mx + 5, my - mr - 1, "k") }
  // sink: everything under the sand line goes
  for (let y = GY - sink; y < H; y++) for (let x = 0; x < W; x++) body.set(x, y, "_")
  b.over(body)
  b.outline("k")
  if (md) mound(b, spine[0][0], GY, 13 * md, 3.6 * md + 1, crack)
  // sand dribbling off the body
  if (fx) fx(b)
  return b
}
const W_SAND = (pts) => (b) => { for (const [x, y, k = "7"] of pts) b.set(x, y, k) }
const WORM_POSES = {
  idle_0: { mouth: "ajar", fx: W_SAND([[22, 38, "8"], [44, 44], [43, 50, "8"]]) },
  idle_1: { spine: [[34, 58], [37, 48], [36, 38], [31, 30], [27, 25]], look: 195, mouth: "ajar", fx: W_SAND([[45, 42, "8"], [21, 46], [23, 52, "8"]]) },
  // Burrow: dives head first ...
  burrow_0: { spine: [[34, 58], [38, 50], [36, 44], [30, 44], [24, 48]], look: 120, mound: 1.2, sink: 0,
    fx: (b) => { dust(b, 20, 56, 7, 2); dust(b, 48, 56, 6, 5) } },
  // ... until only the tail end is left in a heaving mound
  burrow_1: { spine: [[36, 66], [38, 60], [36, 55], [32, 56]], look: 110, mound: 1.35, sink: 2,
    fx: (b) => { dust(b, 18, 54, 8, 7); dust(b, 50, 54, 8, 9); for (const [x, y] of [[26, 44], [44, 45], [35, 41]]) b.set(x, y, "8") } },
  // Burrowed: just a sand mound (untargetable)
  burrowed: { spine: [[34, 80], [34, 75]], mound: 1.1, crack: false, fx: (b) => { b.set(28, 54, "9"); b.set(29, 54, "9"); b.set(38, 55, "9") } },
  // Erupt: the mound cracks and bulges ...
  erupt_0: { spine: [[34, 80], [34, 75]], mound: 1.45, crack: true,
    fx: (b) => { for (const [x, y, k] of [[30, 46, "7"], [37, 44, "8"], [26, 49, "8"], [42, 48, "7"], [34, 41, "7"]]) b.set(x, y, k) } },
  // ... and the worm bursts straight up, mouth wide (the hit)
  erupt_1: { spine: [[34, 58], [34, 44], [32, 30], [29, 20], [27, 12]], look: 215, mouth: "wide", mound: 1.3, crack: true,
    fx: (b) => { for (let i = 0; i < 14; i++) { const x = 34 + Math.round((hash(i, 4) - 0.5) * 50), y = 56 - Math.round(hash(4, i) * 30); if (b.get(x, y) === ".") { b.set(x, y, i % 2 ? "8" : "7"); if (i % 3 === 0) b.set(x, y + 1, "8") } } } },
  // Bite: rears back, mouth open ...
  bite_0: { spine: [[34, 58], [38, 48], [40, 38], [39, 29], [36, 22]], look: 205, mouth: "open" },
  // ... and lunges forward low, jaws snapping
  bite_1: { spine: [[34, 58], [34, 50], [28, 43], [20, 39], [13, 38]], look: 182, mouth: "open",
    fx: (b) => { for (const [x, y] of [[50, 30], [52, 35], [49, 25]]) { b.set(x, y, "W"); b.set(x + 1, y, "w") } } },
  hurt: { spine: [[34, 58], [37, 49], [38, 40], [37, 32], [36, 26]], look: 240, mouth: "open", hurt: true,
    fx: (b) => { for (const [x, y] of [[22, 16], [20, 20], [25, 13]]) { b.set(x, y, "W"); b.set(x + 1, y, "w") } } },
}
for (const [n, s] of Object.entries(WORM_POSES)) emit(`duneworm_${n}`, worm(s))
register("duneworm", [WORM.W, WORM.H], [34, foot("duneworm_idle_0")], [34, WORM.GY - 18], {
  idle: A(["idle_0", "idle_1"], 460, { loop: true }),
  burrow: A(["idle_1", "burrow_0", "burrow_1", "burrowed"], [140, 180, 200, 200], { events: { 3: "hidden" } }), // untargetable from 'hidden'
  burrowed: A(["burrowed"], [400], { loop: true }),
  erupt: A(["burrowed", "erupt_0", "erupt_1", "idle_0"], [200, 360, 260, 200], { impact: [2] }),
  bite: A(["bite_0", "bite_1", "idle_0"], [360, 180, 180], { impact: [1] }),
  hurt: A(["hurt"], [320]),
})
strip("de_duneworm", Object.keys(WORM_POSES).map((n) => `duneworm_${n}`), WORM.W, WORM.H)

// the sand burst (ground prop): a splash of sand thrown up where the worm erupts or a slam lands
function sandburst(f) {
  const b = new Buf(44, 28), cx = 22, gy = 25
  const n = f ? 7 : 5
  for (let i = 0; i < n; i++) {
    const u = -1 + (2 * i) / (n - 1), bx = cx + u * (f ? 9 : 5), [dx, dy] = dir(-90 + u * (f ? 58 : 34))
    const len = (f ? 12 : 18) * (1 - Math.abs(u) * 0.35) * (0.85 + 0.15 * hash(i, 3))
    b.limb(bx, gy, bx + dx * len, gy + dy * len, f ? 2 : 2.5, 0.7, "8")
    if (f) b.disc(bx + dx * (len + 3.5), gy + dy * (len + 3.5), 1, "7")
  }
  b.ellipse(cx, gy, f ? 17 : 11, 2.2, "8")
  b.rim("8", "7", "9")
  b.outline("k")
  for (let y = gy + 2; y < b.h; y++) for (let x = 0; x < b.w; x++) b.d[y][x] = "."
  for (let i = 0; i < 6; i++) { const x = Math.round(cx + (hash(i, 7 + f) - 0.5) * 38), y = Math.round(gy - 4 - hash(7 + f, i) * 18); if (b.get(x, y) === ".") b.set(x, y, i % 2 ? "7" : "8") }
  return b
}
for (const f of [0, 1]) emit(`sandburst_${f}`, sandburst(f))
register("sandburst", [44, 28], [22, 27], [22, 27], { burst: A(["0", "1"], [140, 220], { impact: [0] }) })

// props on one strip
sprite("de_props", { w: 212, h: 34 }, rect(0, 0, 212, 34, BG),
  stamp("venom_0", 2, 10), stamp("venom_1", 18, 10), stamp("venom_splat", 34, 12), stamp("cneedle", 52, 14),
  stamp("heatwave_0", 68, 2), stamp("heatwave_1", 94, 2), stamp("sandburst_0", 120, 4), stamp("sandburst_1", 164, 4))

// a line-up on the sand, next to a hero-sized bar (32 px)
scene("de_lineup", { w: 300, h: 72, bg: BG },
  rect(4, 30, 3, 32, "k"),
  stamp("sandskipper_idle_0", 10, 62 - SKIP.GY), stamp("dunestinger_idle_0", 58, 62 - STING.GY - 4), stamp("cactling_idle_0", 116, 62 - CACT.GY),
  stamp("shimmer_idle_0", 156, 62 - SHIM.GY), stamp("duneworm_idle_0", 200, 62 - WORM.GY - 1), stamp("duneworm_burrowed", 250, 62 - WORM.GY - 1),
  stamp("venom_0", 100, 10), stamp("cneedle", 140, 8), stamp("heatwave_0", 134, 2))

sheet("desert-enemies", ["sandskipper_*", "dunestinger_*", "venom_*", "cactling_*", "cneedle", "shimmer_*", "heatwave_*", "duneworm_*", "sandburst_*"], { pad: 2 })
console.log("@@ENEMYMETA" + JSON.stringify(META))
