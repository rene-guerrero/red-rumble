// Red Rumble – Snowpeak enemies as pixel-art sprites (docs/snow-plan.md):
//   Snowpuff (round fluffy snow hare), Icicle Bat (pale blue bat hanging from an ice shard), Yeti Cub
//   (small white yeti, blue face, violet mittens), Frost Golem (stone golem in a cracked ice shell) and
//   Whiteout Wolf (the Plains wolf's body from wolf-body.px.js in a white winter coat, glowing ice-blue eye), plus their props (snowballs,
//   icicle, ice-shatter burst, frost puff).
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline.
// ONE view per enemy: three-quarter front, facing screen-LEFT (towards the hero); the runtime mirrors a
// frame when it has to look right.
// Everything is drawn procedurally from a pose description, so a new frame is one line.
// Build with   node art/build-snow-enemies.mjs small   (npm run snow-enemies)
//   -> public/sprites/snow-enemies.png + snow-enemies.json   (runtime: src/zones/sprite-enemy.js)

include("enemy-lib.px.js")
include("wolf-body.px.js")
const { Buf, rad } = globalThis.EL
// sample with rounded coordinates (poses use fractional centres)
const _get = Buf.prototype.get
Buf.prototype.get = function (x, y) { return _get.call(this, Math.round(x), Math.round(y)) }

pal({
  k: "#30160d", // outline (the hero's)
  K: "#47261c", // soft inner outline
  // snow / white fur: highlight, base, shade, deep shade, deepest (hue-shifted to blue-violet)
  W: "#ffffff", w: "#e6eef8", v: "#b4c4e2", V: "#7a86bc", n: "#4c4f8a",
  // ice: light, base, shade, deep, deepest
  i: "#e4fbff", I: "#9ee6f4", c: "#52b6dc", C: "#2c74b0", j: "#1d3f7a",
  // stone (golem): light, base, shadow, deep
  s: "#b4b2c4", S: "#8584a0", x: "#5c5a78", X: "#3c3a54",
  // stone: the lit top edge, the deepest crevice
  L: "#d8d8e8", z: "#27243e",
  // wolf: the pale-blue mantle over its back
  m: "#93b2e4", g: "#6384c8",
  // icicle bat: light, base, shade, deep
  b: "#d4ecfc", B: "#9cc6ec", p: "#6690c8", P: "#3f5598",
  // yeti face, its shade · mittens, their shade
  y: "#7cc4f4", Y: "#3f7cc8", u: "#a08ce4", U: "#6450b0",
  // glowing eyes: core, glow
  e: "#f0ffff", E: "#6fe0ff",
  // pink (ears, nose, cheeks) · mouth, tongue
  q: "#f4aac0", Q: "#c86a8c", M: "#4a1630", t: "#c04a6a",
})

const BG = "#a3b6d0" // preview background only (shaded snow)
const hash = (a, b) => { let t = (a * 374761393 + b * 668265263) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
const dir = (a) => [Math.cos(rad(a)), Math.sin(rad(a))] // screen degrees: 0 right, 90 down, 180 left, 270 up
const fill = (b, fn) => { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const k = fn(x, y); if (k) b.set(x, y, k) } return b }
// light from the top-left: recolour `key` pixels by their place on a disc around (cx, cy)
const tone = (b, key, cx, cy, r, light, dark, lo = -0.45, hi = 0.5) => fill(b, (x, y) => {
  if (b.get(x, y) !== key) return null
  const d = ((x - cx) * 0.6 + (y - cy) * 0.8) / r
  return d < lo ? light : d > hi ? dark : null
})
const vflip = (b) => { const o = new Buf(b.w, b.h); for (let y = 0; y < b.h; y++) o.d[b.h - 1 - y] = [...b.d[y]]; return o }
const cut = (b, gy) => { for (let y = Math.max(0, gy); y < b.h; y++) for (let x = 0; x < b.w; x++) b.d[y][x] = "."; return b }
// sparkle: a dot, or a little plus
const spark = (b, x, y, k, big) => { b.set(x, y, k); if (big) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(x + dx, y + dy, k === "W" ? "i" : k) }
// a few snow clods kicked up
const kick = (b, x, y, n = 5, seed = 1) => { for (let i = 0; i < n; i++) { const dx = Math.round((hash(i, seed) - 0.5) * 10), dy = -Math.round(hash(seed, i) * 5); if (b.get(x + dx, y + dy) === ".") { b.set(x + dx, y + dy, i % 2 ? "v" : "W"); if (i % 3 === 0) b.set(x + dx + 1, y + dy, "w") } } }
// a stars-and-sweat hurt splash
const ouch = (b, pts) => { for (const [x, y] of pts) { b.set(x, y, "W"); b.set(x + 1, y, "i") } }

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
// snow body: base w, light W top-left, shade v and deep V bottom-right
const snowTone = (b, cx, cy, r, key = "w") => { tone(b, key, cx, cy, r, "W", "v", -0.5, 0.42); tone(b, "v", cx, cy, r, null, "V", -9, 0.9); return b }

// =============================================================================================
// SNOWPUFF – a round fluffy snow hare, ears tucked flat along its back; a pink nose, a tail puff.
//   sq: squash (1 round, < 1 flat) · ears: tuck | up | smack | back · eyes: open | shut | angry
// =============================================================================================
const PUFF = { W: 32, H: 28, GY: 25 }
function earLimb(b, x0, y0, x1, y1, far) {
  const e = new Buf(b.w, b.h)
  e.limb(x0, y0, x1, y1, 2.2, 1.6, far ? "v" : "w")
  if (!far) {
    tone(e, "w", (x0 + x1) / 2, (y0 + y1) / 2, 4, "W", "v", -0.6, 0.6)
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0))
    for (let i = 1; i < n - 1; i++) e.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n + 0.4, "q")
  }
  return e
}
function puff(s) {
  const { W, H, GY } = PUFF
  const { sq = 1, ears = "tuck", eyes = "open", by = 0, fx, smear } = s
  const b = new Buf(W, H)
  const ry = 8 * sq, rx = 9.5 / Math.sqrt(sq), cx = 17, cy = GY - 1 - ry + by
  const top = cy - ry
  // far ear (behind the body)
  if (ears === "tuck") b.over(earLimb(b, cx + 1, top + 2, cx + 9, top + 4, true))
  if (ears === "up") b.over(earLimb(b, cx + 1, top + 2, cx + 4, top - 8, true))
  if (ears === "back") b.over(earLimb(b, cx + 1, top + 2, cx + 10, top - 4, true))
  if (ears === "smack") b.over(earLimb(b, cx - 1, top + 2, cx - 11, top + 6, true))
  // the fluffy ball: a body plus a ring of tufts on the upper half, a tail puff behind
  const bd = new Buf(W, H)
  bd.ellipse(cx, cy, rx, ry, "w")
  for (let a = -170; a <= -10; a += 32) { const [dx, dy] = dir(a); bd.disc(cx + dx * rx * 0.92, cy + dy * ry * 0.92, 1.5, "w") }
  bd.disc(cx + rx - 0.5, cy + 1, 2.6, "w")
  // feet peeking out at the front
  bd.rect(cx - 7, GY - 2, 4, 2, "w"); bd.rect(cx - 1, GY - 2, 4, 2, "w")
  snowTone(bd, cx, cy, ry)
  // fur flicks: short shade strokes following the round
  for (const [x, y] of [[cx + 4, cy + 3], [cx + 6, cy - 1], [cx + 1, cy + 5]]) { if (bd.is(x, y, "wv")) bd.set(x, y, "v"); if (bd.is(x + 1, y + 1, "wv")) bd.set(x + 1, y + 1, "V") }
  b.over(bd, "v")
  // face, on the hero side
  const ex = cx - 5, ey = Math.round(cy - 1)
  if (eyes === "shut") { b.set(ex, ey, "k"); b.set(ex + 1, ey + 1, "k"); b.set(ex, ey + 2, "k"); b.set(ex - 4, ey, "k"); b.set(ex - 4, ey + 1, "k") }
  else {
    b.rect(ex, ey, 2, 2, "k"); b.set(ex, ey, "W")
    b.set(ex - 4, ey, "k"); b.set(ex - 4, ey + 1, "k")
    if (eyes === "angry") { b.set(ex - 1, ey - 1, "K"); b.set(ex, ey - 2, "K"); b.set(ex + 1, ey - 2, "K"); b.set(ex - 4, ey - 1, "K") }
  }
  b.set(ex - 3, ey + 2, "Q"); b.set(ex - 2, ey + 2, "q") // nose
  b.set(ex - 2, ey + 3, "V") // mouth
  b.set(ex + 1, ey + 3, "q"); b.set(ex + 2, ey + 3, "q") // cheek
  // near ear (over the body)
  if (ears === "tuck") b.over(earLimb(b, cx - 1, top + 2, cx + 7, top + 1, false), "v")
  if (ears === "up") b.over(earLimb(b, cx - 2, top + 2, cx - 4, top - 9, false))
  if (ears === "back") b.over(earLimb(b, cx - 1, top + 2, cx + 7, top - 6, false))
  if (ears === "smack") b.over(earLimb(b, cx - 2, top + 3, cx - 13, top + 9, false), "v")
  b.outline("k")
  if (smear) for (const [x, y] of smear) { b.set(x, y, "W"); b.set(x, y + 1, "i") }
  if (fx) fx(b)
  return b
}
// the roll: curled up tight into a snowball, turning anticlockwise (rolling left) a quarter per frame
function puffBall(f) {
  const { W, H, GY } = PUFF
  const b = new Buf(W, H), cx = 16, cy = GY - 9, r = 8.5, a = 200 - f * 90
  const P = (ang, rr) => { const [dx, dy] = dir(ang); return [cx + dx * rr, cy + dy * rr] }
  b.disc(cx, cy, r, "w")
  b.disc(...P(a + 180, r - 0.5), 2.4, "w") // the tail puff bumps the outline
  b.disc(...P(a + 70, r - 0.5), 1.6, "w")  // a foot
  snowTone(b, cx, cy, r)
  // the tucked ear: a band wrapping round the ball, pink inside
  for (let t = 0; t <= 70; t += 6) { const [x, y] = P(a + t, 5.6); b.set(x, y, "v"); const [x2, y2] = P(a + t, 4.6); b.set(x2, y2, t > 10 && t < 60 ? "q" : "v") }
  // a fur swirl
  for (let t = 0; t <= 60; t += 10) { const [x, y] = P(a + 120 + t, 2.2 + t / 30); b.set(x, y, "v") }
  b.outline("k")
  // snow kicked up behind
  if (f % 2 === 0) { b.set(27, GY - 2, "W"); b.set(29, GY - 4, "w"); b.set(28, GY - 1, "v") } else { b.set(28, GY - 3, "W"); b.set(30, GY - 2, "v"); b.set(26, GY - 5, "w") }
  return b
}
const PUFF_POSES = {
  idle_0: {},
  idle_1: { sq: 0.93, ears: "tuck" },
  // Ear Smack: ears shoot up ...
  smack_0: { sq: 1.07, ears: "up", eyes: "angry", by: -1 },
  // ... and slap down in front (smear on the impact frame)
  smack_1: { sq: 0.9, ears: "smack", eyes: "shut", smear: [[2, 9], [1, 11], [3, 7], [5, 6]] },
  hurt: { sq: 0.86, ears: "back", eyes: "shut", fx: (b) => ouch(b, [[3, 6], [6, 3], [1, 10]]) },
}
for (const [n, s] of Object.entries(PUFF_POSES)) emit(`snowpuff_${n}`, puff(s))
for (let f = 0; f < 4; f++) emit(`snowpuff_roll_${f}`, puffBall(f))
register("snowpuff", [PUFF.W, PUFF.H], [17, foot("snowpuff_idle_0")], [16, PUFF.GY - 9], {
  idle: A(["idle_0", "idle_1"], 380, { loop: true }),
  roll: A(["roll_0", "roll_1", "roll_2", "roll_3"], 70, { loop: true }), // Snowball Roll: loop while it travels (pivot = ball centre)
  curl: A(["idle_1", "roll_0"], [120, 120]),                            // into the ball
  smack: A(["smack_0", "smack_1", "idle_0"], [340, 180, 180], { impact: [1] }),
  hurt: A(["hurt"], [320]),
})
strip("se_snowpuff", [...Object.keys(PUFF_POSES), "roll_0", "roll_1", "roll_2", "roll_3"].map((n) => `snowpuff_${n}`), PUFF.W, PUFF.H)

// snowballs (props): small and big, anchor = centre
function snowball(r, lumps) {
  const n = Math.ceil(r * 2 + 3), c = (n - 1) / 2, b = new Buf(n, n)
  b.disc(c, c, r, "w")
  for (let i = 0; i < lumps; i++) { const [dx, dy] = dir(i * (360 / lumps) + 20); b.disc(c + dx * (r - 0.6), c + dy * (r - 0.6), 1.2, "w") }
  snowTone(b, c, c, r)
  if (r > 4) { b.set(c - 1, c + 2, "v"); b.set(c + 2, c - 1, "v"); b.set(c + 1, c + 3, "V") }
  b.outline("k")
  return b
}
emit("snowball", snowball(2.6, 0))
emit("snowball_big", snowball(6.2, 7))
register("snowball", [BUFS.snowball.w, BUFS.snowball.h], [4, 4], [4, 4], {})
register("snowball_big", [BUFS.snowball_big.w, BUFS.snowball_big.h], [8, 8], [8, 8], {})

// =============================================================================================
// ICICLE BAT – a pale blue bat that hangs upside down from a little ice shard (the shard is part of
// the hanging frames). ANCHOR = the top of the shard (the ceiling point), so it sits "out of reach".
// Drawn upright, then flipped for the hanging poses.
//   wing: fold | half | up | down | flare · mouth: shut | open | screech · eyes: open | shut | angry
// =============================================================================================
const BAT = { W: 34, H: 36 }
function batUpright(s) {
  const { wing = "fold", mouth = "shut", eyes = "open", by = 0 } = s
  const b = new Buf(BAT.W, 30)
  const cx = 17, cy = 17 + by, hx = 16, hy = 10 + by
  // wings: membrane polygons from the shoulder, finger bones in the light colour
  const wingB = (side) => {
    const w = new Buf(b.w, b.h), sx = cx + side * 2, sy = cy - 3
    let tip, pts
    if (wing === "fold") { tip = [cx + side * 6, cy - 4]; pts = [[cx + side * 7, cy + 3], [cx + side * 5, cy + 7], [cx + side * 2, cy + 8]] }
    if (wing === "half") { tip = [cx + side * 10, cy - 7]; pts = [[cx + side * 11, cy + 1], [cx + side * 8, cy + 3], [cx + side * 5, cy + 6]] }
    if (wing === "up") { tip = [cx + side * 13, cy - 13]; pts = [[cx + side * 15, cy - 5], [cx + side * 11, cy - 3], [cx + side * 7, cy - 1], [cx + side * 4, cy + 2]] }
    if (wing === "down") { tip = [cx + side * 14, cy + 6]; pts = [[cx + side * 11, cy + 9], [cx + side * 8, cy + 6], [cx + side * 5, cy + 7]] }
    if (wing === "flare") { tip = [cx + side * 15, cy - 9]; pts = [[cx + side * 16, cy - 1], [cx + side * 12, cy + 1], [cx + side * 8, cy + 0], [cx + side * 4, cy + 4]] }
    w.poly([[sx, sy], tip, ...pts, [cx + side, cy + 2]], "p")
    // the scalloped edge: cut little bites between the finger tips
    for (let i = 0; i + 1 < pts.length; i++) { const [ax, ay] = pts[i], [bx, by2] = pts[i + 1]; w.set((ax + bx) / 2, (ay + by2) / 2, "_") }
    for (const pt of [tip, ...pts.slice(0, -1)]) w.line(sx, sy, ...pt, "B")
    w.line(sx, sy, ...tip, "b")
    if (side > 0) w.swap({ p: "P", B: "p", b: "B" }) // the far wing is in shadow
    return w
  }
  // both wings sit BEHIND the torso and head (the body is stamped over their roots)
  b.over(wingB(1))
  b.over(wingB(-1))
  // body and head
  const bd = new Buf(b.w, b.h)
  bd.ellipse(cx, cy, 4.3, 5.2, "B")
  bd.disc(hx, hy, 4.2, "B")
  // ears: tall points
  bd.poly([[hx - 4, hy - 1], [hx - 4, hy - 8], [hx - 1, hy - 3]], "B")
  bd.poly([[hx + 1, hy - 3], [hx + 4, hy - 8], [hx + 4, hy - 1]], "B")
  bd.rim("B", "b", "p")
  bd.set(hx - 3, hy - 5, "q"); bd.set(hx - 3, hy - 4, "q"); bd.set(hx + 3, hy - 5, "Q"); bd.set(hx + 3, hy - 4, "Q") // inner ears
  // a pale fluffy chest
  fill(bd, (x, y) => (bd.is(x, y, "Bb") && Math.abs(x - cx + 1) < 2.5 && y > cy - 3 && y < cy + 3 ? "b" : null))
  bd.set(cx - 1, cy + 1, "B"); bd.set(cx + 1, cy - 1, "B")
  // feet
  bd.rect(cx - 2, cy + 5, 1, 2, "p"); bd.rect(cx + 1, cy + 5, 1, 2, "p")
  b.over(bd, "p")
  // face (3/4, facing left): eyes, a tiny snout and fangs
  const ey = hy - 1
  if (eyes === "shut") { b.set(hx - 3, ey + 1, "k"); b.set(hx - 2, ey, "k"); b.set(hx + 1, ey + 1, "k"); b.set(hx + 2, ey, "k") }
  else {
    b.rect(hx - 3, ey, 1, 2, "k"); b.rect(hx, ey, 2, 2, "k"); b.set(hx, ey, "E")
    if (eyes === "angry") { b.set(hx - 3, ey - 1, "P"); b.set(hx - 1, ey - 1, "P"); b.set(hx + 2, ey - 1, "P") }
  }
  b.set(hx - 2, ey + 2, "P") // nose
  if (mouth === "shut") { b.set(hx - 2, ey + 3, "W"); b.set(hx, ey + 3, "W") }
  else { const h = mouth === "screech" ? 3 : 2; b.rect(hx - 2, ey + 3, 3, h, "M"); b.set(hx - 2, ey + 3, "W"); b.set(hx, ey + 3, "W"); if (h > 2) b.set(hx - 1, ey + 5, "t") }
  b.outline("k")
  return b
}
// the little ice shard the bat hangs from (pointing down, its tip under the feet)
function shard(b, cx, broken) {
  const s = new Buf(b.w, b.h)
  s.poly([[cx - 4, 0], [cx + 4, 0], [cx + 2, 5], [cx + 1, broken ? 6 : 9], [cx - 1, broken ? 6 : 8], [cx - 2, 4]], "I")
  tone(s, "I", cx, 3, 4, "i", "c", -0.3, 0.3)
  s.line(cx - 1, 1, cx, 5, "W")
  s.outline("k")
  return s
}
function bat(s) {
  const { hang = true, sway = 0, broken = false, fx } = s
  const b = new Buf(BAT.W, BAT.H)
  if (hang) {
    b.over(shard(b, 17, broken))
    let u = vflip(batUpright(s)) // feet at the top now
    if (sway) u = u.shear(sway, 3)
    b.over(u, null, 0, 6)
  } else b.over(batUpright(s), null, 0, 2)
  if (fx) fx(b)
  return b
}
// sound rings for the Screech
const rings = (b, x, y, n) => { for (let r = 3; r <= 3 + n * 3; r += 3) for (let a = 120; a <= 240; a += 12) { const [dx, dy] = dir(a), X = Math.round(x + dx * r), Y = Math.round(y + dy * r); if (b.get(X, Y) === ".") b.set(X, Y, r % 2 ? "W" : "i") } }
const BAT_POSES = {
  hang_0: {},
  hang_1: { sway: 0.08, wing: "fold" },
  // Icicle Drop: shakes the shard, wings half open ...
  drop_0: { wing: "half", eyes: "angry", fx: (b) => { b.set(11, 3, "W"); b.set(23, 2, "W"); b.set(24, 5, "i") } },
  // ... flares and snaps the tip off (the icicles fall on this frame)
  drop_1: { wing: "flare", mouth: "open", eyes: "angry", broken: true, fx: (b) => { b.set(17, 9, "i"); b.set(15, 11, "W"); b.set(19, 12, "i") } },
  // Screech: draws in ...
  screech_0: { wing: "fold", mouth: "open", eyes: "angry", sway: -0.06 },
  // ... and shrieks (rings fly at the hero: freezes the guard)
  screech_1: { wing: "flare", mouth: "screech", eyes: "angry", fx: (b) => rings(b, 15, 30, 3) },
  hurt: { wing: "half", eyes: "shut", mouth: "open", sway: 0.14, fx: (b) => ouch(b, [[4, 26], [7, 31], [28, 28]]) },
  // flying (let go of the shard): wing beats
  fly_0: { hang: false, wing: "up" },
  fly_1: { hang: false, wing: "down", by: -1 },
}
for (const [n, s] of Object.entries(BAT_POSES)) emit(`icebat_${n}`, bat(s))
register("icebat", [BAT.W, BAT.H], [17, 0], [17, 18], {
  hang: A(["hang_0", "hang_1"], 520, { loop: true }),
  drop: A(["hang_0", "drop_0", "drop_1", "hang_0"], [120, 380, 220, 200], { impact: [2] }),  // the icicle prop leaves on frame 2
  screech: A(["screech_0", "screech_1", "screech_1", "hang_0"], [380, 160, 220, 180], { impact: [1] }),
  fly: A(["fly_0", "fly_1"], 110, { loop: true }),
  hurt: A(["hurt"], [320]),
})
strip("se_icebat", Object.keys(BAT_POSES).map((n) => `icebat_${n}`), BAT.W, BAT.H)

// the icicle (projectile): points DOWN, anchor = centre
function icicle() {
  const b = new Buf(9, 18)
  b.poly([[1, 0], [7, 0], [6, 5], [5, 11], [4, 16], [3, 11], [2, 5]], "I")
  tone(b, "I", 4, 6, 5, "i", "c", -0.25, 0.3)
  b.line(3, 1, 3, 9, "W"); b.set(6, 2, "C"); b.set(5, 8, "c")
  b.outline("k")
  return b
}
emit("icicle", icicle())
register("icicle", [9, 18], [4, 8], [4, 8], {})

// =============================================================================================
// YETI CUB – a small round white yeti, a blue face, violet mittens.
//   by: bob · armN / armF: [shoulder, elbow, hand] · ball: snowball held at the near hand
//   mouth: shut | open | grin · eyes: open | shut | angry · lean: shear · flop: lying on its belly
// =============================================================================================
const YETI = { W: 40, H: 40, GY: 37 }
function mitten(b, x, y, far) {
  const m = new Buf(b.w, b.h)
  m.disc(x, y, 2.8, far ? "U" : "u")
  m.disc(x - 2, y - 1.5, 1.2, far ? "U" : "u") // the thumb
  if (!far) tone(m, "u", x, y, 3, null, "U", -9, 0.35)
  b.over(m, "U")
}
function yeti(s) {
  const { W, H, GY } = YETI
  const { by = 0, armN = [[13, 24], [8, 27], [6, 30]], armF = [[26, 23], [30, 27], [30, 31]], ball = null, mouth = "shut", eyes = "open", lean = 0, flop = false, fx, smear } = s
  let b = new Buf(W, H)
  if (flop) {
    // Belly Flop: flat on its belly, arms flung out, face turned to the hero
    mitten(b, 2, GY - 2, true) // the screen-left hand: BEHIND the body
    const bd = new Buf(W, H)
    bd.ellipse(21, GY - 5, 14, 5.2, "w")
    bd.ellipse(9, GY - 7, 7, 6, "w")
    bd.limb(30, GY - 7, 36, GY - 13, 2.6, 2.2, "w") // a leg kicked up
    snowTone(bd, 18, GY - 9, 9)
    for (const [x, y] of [[20, GY - 7], [25, GY - 6], [29, GY - 8]]) { bd.set(x, y, "v"); bd.set(x + 1, y - 1, "v") }
    b.over(bd, "v")
    b.ellipse(36, GY - 14, 2, 1.5, "Y") // sole
    const f = new Buf(W, H)
    f.ellipse(7, GY - 6, 4.2, 3.6, "y"); tone(f, "y", 7, GY - 6, 4, null, "Y", -9, 0.4)
    b.over(f, "Y")
    b.rect(5, GY - 8, 2, 2, "k"); b.set(9, GY - 8, "k"); b.set(9, GY - 7, "k"); b.set(5, GY - 8, "W")
    b.rect(5, GY - 5, 3, 2, "M"); b.set(5, GY - 5, "W")
    mitten(b, 31, GY - 2, false) // the screen-right hand: in FRONT
    b.outline("k")
    if (fx) fx(b)
    return b
  }
  const tx = 20, ty = 26 + by, hx = 17, hy = 15 + by
  // LAYERING (fixed, every frame): armN, the arm on SCREEN-LEFT (the hero side), is drawn BEHIND the legs,
  // torso and head; armF, the arm on SCREEN-RIGHT, is the only one drawn IN FRONT of the body.
  const af = new Buf(W, H)
  af.path(armN.map((p) => [p[0], p[1] + by]), [3, 2.6, 2.4], "v")
  b.over(af)
  mitten(b, armN[2][0], armN[2][1] + by, true)
  // legs
  const lg = new Buf(W, H)
  const ly = GY - 2 + Math.min(0, by) // legs leave the ground when it jumps
  lg.ellipse(25, ly, 3.6, 2.6, "v")
  lg.ellipse(15, ly, 3.8, 2.6, "w")
  b.over(lg)
  // torso and head: one fur mass
  const bd = new Buf(W, H)
  bd.ellipse(tx, ty, 9.5, 9, "w")
  bd.ellipse(hx, hy, 8, 7, "w")
  for (const [x, y] of [[hx - 3, hy - 7], [hx, hy - 8], [hx + 3, hy - 7]]) { bd.set(x, y, "w"); bd.set(x + 1, y, "w"); bd.set(x, y - 1, "w") } // tufts
  bd.disc(tx + 9, ty + 3, 1.6, "w") // shaggy back
  snowTone(bd, 18, 20 + by, 11)
  for (const [x, y] of [[tx + 3, ty + 1], [tx - 1, ty + 4], [tx + 6, ty - 3], [tx + 2, ty + 6]]) { if (bd.is(x, y, "wvW")) bd.set(x, y, "v"); if (bd.is(x + 1, y - 1, "wvW")) bd.set(x + 1, y - 1, "v") } // fur strokes
  b.over(bd, "v")
  b.ellipse(15, ly + 1, 2.6, 0.8, "Y"); b.set(13, ly + 1, "Y") // near sole
  // the blue face
  const fc = new Buf(W, H), fx0 = 13, fy0 = 16 + by
  fc.ellipse(fx0, fy0, 5, 4.2, "y")
  tone(fc, "y", fx0, fy0, 4.5, null, "Y", -9, 0.42)
  b.over(fc, "Y")
  // brow fur over the face
  for (let x = fx0 - 4; x <= fx0 + 4; x++) if (b.get(x, fy0 - 4) === "y" || b.get(x, fy0 - 4) === "Y") b.set(x, fy0 - 4, "w")
  b.set(fx0 - 1, fy0 - 3, "w"); b.set(fx0 + 3, fy0 - 3, "w")
  const ey = fy0 - 2
  if (eyes === "shut") { b.set(fx0 - 3, ey + 1, "k"); b.set(fx0 - 2, ey + 1, "k"); b.set(fx0 + 1, ey + 1, "k"); b.set(fx0 + 2, ey + 1, "k") }
  else {
    b.set(fx0 - 3, ey, "k"); b.set(fx0 - 3, ey + 1, "k"); b.rect(fx0 + 1, ey, 2, 2, "k"); b.set(fx0 + 1, ey, "W")
    if (eyes === "angry") { b.set(fx0 - 3, ey - 1, "Y"); b.set(fx0, ey - 1, "Y"); b.set(fx0 + 3, ey - 1, "Y") }
  }
  b.set(fx0 - 1, ey + 2, "Y") // nose
  if (mouth === "shut") { b.set(fx0 - 2, ey + 4, "M"); b.set(fx0 - 1, ey + 4, "M"); b.set(fx0, ey + 4, "M") }
  if (mouth === "open") { b.rect(fx0 - 2, ey + 4, 3, 2, "M"); b.set(fx0 - 2, ey + 4, "W"); b.set(fx0, ey + 4, "W"); b.set(fx0 - 1, ey + 5, "t") }
  if (mouth === "grin") { b.rect(fx0 - 3, ey + 4, 5, 1, "M"); b.set(fx0 - 2, ey + 4, "W"); b.set(fx0, ey + 4, "W") }
  // the screen-right arm (in front of the body)
  const an = new Buf(W, H)
  an.path(armF.map((p) => [p[0], p[1] + by]), [3.2, 2.8, 2.5], "w")
  tone(an, "w", armF[0][0], armF[0][1] + by, 5, "W", "v", -0.6, 0.5)
  b.over(an, "v")
  mitten(b, armF[2][0], armF[2][1] + by, false)
  if (ball) b.over(snowball(2.6, 0), null, ball[0] - 4, ball[1] + by - 4)
  if (lean) b = b.shear(lean, GY)
  b.outline("k")
  if (smear) for (const [x, y] of smear) { b.set(x, y, "W"); b.set(x + 1, y, "i") }
  if (fx) fx(b)
  return b
}
const YETI_POSES = {
  idle_0: {},
  idle_1: { by: 1, armN: [[13, 24], [8, 27], [6, 29]], armF: [[26, 23], [30, 27], [31, 30]] },
  // Snowball Barrage: winds up, snowball high behind its head in the front (screen-right) hand, the other arm aiming ...
  throw_0: { lean: -0.12, mouth: "grin", eyes: "angry", armF: [[24, 22], [29, 15], [31, 9]], ball: [32, 5], armN: [[13, 23], [7, 24], [4, 26]] },
  // ... and hurls it: the front arm swings across the belly (the snowball prop leaves on this frame)
  throw_1: { lean: 0.12, mouth: "open", armF: [[23, 24], [13, 26], [5, 24]], armN: [[13, 24], [8, 28], [6, 31]],
    smear: [[4, 14], [3, 17], [6, 12], [9, 11]] },
  // Belly Flop: leaps up, arms high ...
  flop_0: { by: -4, mouth: "open", eyes: "angry", armN: [[12, 22], [7, 16], [6, 10]], armF: [[26, 21], [30, 15], [31, 10]] },
  // ... and lands flat (the hit)
  flop_1: { flop: true, fx: (b) => { kick(b, 4, 30, 6, 3); kick(b, 34, 30, 6, 7) } },
  hurt: { lean: -0.16, eyes: "shut", mouth: "open", armN: [[13, 23], [7, 20], [4, 16]], armF: [[26, 22], [31, 19], [33, 16]],
    fx: (b) => ouch(b, [[3, 6], [6, 3], [1, 10]]) },
}
for (const [n, s] of Object.entries(YETI_POSES)) emit(`yeticub_${n}`, yeti(s))
register("yeticub", [YETI.W, YETI.H], [20, foot("yeticub_idle_0")], [20, YETI.GY - 12], {
  idle: A(["idle_0", "idle_1"], 360, { loop: true }),
  throw: A(["throw_0", "throw_1", "idle_0"], [360, 160, 160], { impact: [1] }),     // one throw of the barrage
  throw_fast: A(["throw_0", "throw_1"], [170, 140], { impact: [1] }),              // a quick follow-up throw (uneven gaps)
  flop: A(["flop_0", "flop_1", "flop_1", "idle_1"], [380, 160, 260, 200], { impact: [1] }),
  hurt: A(["hurt"], [320]),
})
strip("se_yeticub", Object.keys(YETI_POSES).map((n) => `yeticub_${n}`), YETI.W, YETI.H)

// =============================================================================================
// FROST GOLEM – a hulking slate-stone golem in a cracked ice shell (helmet, pauldrons, back and
// chest plates, bracer). Every pose exists armoured (golem_<pose>) and shell-shattered
// (golem_bare_<pose>).
//   by: crouch · jx: rumble jitter · armN / armF: { sh, el, fi } · legN / legF: { hip, ft }
//   shell: on | off | crack | grow · iceFist: the near fist encased in a big ice block
// =============================================================================================
const GOL = { W: 64, H: 58, GY: 55 }
// an ice plate: a polygon cut into gem facets around its centre (lit top-left, dark underneath)
function plate(b, pts, dx = 0, dy = 0, grow = 0, far = false) {
  const p = new Buf(b.w, b.h), P = pts.map(([x, y]) => [x + dx, y + dy])
  p.poly(P, "I")
  const cx = P.reduce((a, q) => a + q[0], 0) / P.length, cy = P.reduce((a, q) => a + q[1], 0) / P.length
  const ys = P.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys)
  fill(p, (x, y) => {
    if (p.get(x, y) !== "I") return null
    if (grow && (y - y0) / (y1 - y0 + 1) < 1 - grow) return "_" // ice creeping up from the bottom
    const a = (Math.atan2(y - cy, x - cx) * 180) / Math.PI
    return a < -75 && a > -170 ? "i" : a > 40 && a < 150 ? "c" : null
  })
  // a facet ridge from the centre, a glint on the lit facet
  if (!grow) { p.line(cx, cy, ...P[0], "i"); if (p.is(cx - 2, cy - 2, "i")) { p.set(cx - 2, cy - 2, "W"); p.set(cx - 1, cy - 3, "W") } }
  if (far) p.swap({ W: "I", i: "I", I: "c", c: "C" })
  p.outline(far ? "j" : "C")
  b.over(p)
}
// an ice crystal: a pointed prism growing from (mx, my) along `ang`, lit on the facet that looks up-left
function crystal(b, mx, my, w, len, ang, far = false) {
  const p = new Buf(b.w, b.h), [ux, uy] = dir(ang), nx = -uy, ny = ux, s = len * 0.62
  p.poly([[mx - nx * w, my - ny * w], [mx - nx * w + ux * s, my - ny * w + uy * s], [mx + ux * len, my + uy * len], [mx + nx * w + ux * s, my + ny * w + uy * s], [mx + nx * w, my + ny * w]], "I")
  const lit = nx * 0.6 + ny * 0.8 < 0 ? 1 : -1
  fill(p, (x, y) => {
    if (p.get(x, y) !== "I") return null
    const d = ((x - mx) * nx + (y - my) * ny) * lit, t = ((x - mx) * ux + (y - my) * uy) / len
    if (t < 0.2) return d > 0 ? null : "c" // the root sits in shadow
    return d > 0.6 ? "i" : d < -0.6 ? "c" : null
  })
  const o = lit * (w - 0.6)
  p.line(mx + nx * o + ux * len * 0.25, my + ny * o + uy * len * 0.25, mx + nx * o + ux * s, my + ny * o + uy * s, "W")
  if (far) p.swap({ W: "I", i: "I", I: "c", c: "C" })
  p.outline(far ? "j" : "C")
  b.over(p)
}
// an oriented block from a to b (half-widths wa, wb), stretched by ext at both ends
const quad = (a, b, wa, wb, ext = 0) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, nx = -uy, ny = ux
  const A = [a[0] - ux * ext, a[1] - uy * ext], B = [b[0] + ux * ext, b[1] + uy * ext]
  return [[A[0] + nx * wa, A[1] + ny * wa], [B[0] + nx * wb, B[1] + ny * wb], [B[0] - nx * wb, B[1] - ny * wb], [A[0] - nx * wa, A[1] - ny * wa]]
}
// a chiselled boulder: an irregular 8-gon (the same shape every frame for one seed)
const boulder = (cx, cy, rx, ry, seed) => Array.from({ length: 8 }, (_, i) => { const [dx, dy] = dir(i * 45 + 22 + (hash(i, seed) - 0.5) * 16), r = 0.92 + hash(seed, i) * 0.14; return [cx + dx * rx * r, cy + dy * ry * r] })
// one stone block: a top plane catching the light (L edge, s below), the base tone, a dark underside and right side
function rock(W, H, pts, o = {}) {
  const t = new Buf(W, H)
  t.poly(pts, "S")
  const free = (x, y) => t.get(x, y) === ".", put = []
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (t.d[y][x] !== "S") continue
    if (free(x + 1, y) || free(x, y + 1) || free(x + 2, y) || free(x, y + 2)) put.push([x, y, "x"])
    else if (free(x, y - 1)) put.push([x, y, "L"])
    else if (free(x, y - 2) || free(x - 1, y) || free(x, y - 3)) put.push([x, y, "s"])
  }
  for (const [x, y, k] of put) t.d[y][x] = k
  // a snow cap lying on the top plane, dripping a little
  if (o.snow) {
    const top = []
    for (let x = 0; x < W; x++) { top[x] = -1; for (let y = 0; y < H; y++) if (t.d[y][x] !== ".") { top[x] = y; break } }
    const y0 = Math.min(...top.filter((v) => v >= 0))
    for (let x = 0; x < W; x++) {
      if (top[x] < 0 || top[x] > y0 + o.snow) continue
      t.d[top[x]][x] = "W"
      if (hash(x, 7) < 0.75 && t.get(x, top[x] + 1) !== ".") t.d[top[x] + 1][x] = "w"
      if (hash(x, 3) < 0.3 && t.get(x, top[x] + 2) !== ".") t.d[top[x] + 2][x] = "v"
    }
  }
  if (o.far) t.swap({ L: "S", s: "S", S: "x", x: "X", W: "v", w: "v", v: "V" })
  return t
}
// a crack: a dark polyline cut into the stone (deeper where the stone is already in shadow)
const crack = (b, pts) => {
  for (let i = 0; i + 1 < pts.length; i++) {
    const t = new Buf(b.w, b.h)
    t.line(...pts[i], ...pts[i + 1], "x")
    fill(b, (x, y) => (t.d[y][x] === "x" ? (b.is(x, y, "Ls") ? "x" : b.is(x, y, "Sx") ? "X" : null) : null))
  }
}
function golem(s) {
  const { W, H, GY } = GOL
  const { by = 0, jx = 0, lean = 0, eyes = "glow", shell = "on", iceFist = false, fx, smear } = s
  const armN = s.armN || { sh: [16, 28], el: [12, 37], fi: [11, 47] }
  const armF = s.armF || { sh: [47, 24], el: [52, 34], fi: [53, 44] }
  const legN = s.legN || { hip: [27, 43], kn: [26, 47], ft: [25, GY - 3] }
  const legF = s.legF || { hip: [41, 43], kn: [42, 47], ft: [43, GY - 3] }
  const Y = (p) => [p[0] + jx, p[1] + by]
  const LY = (p) => [p[0] + jx, p[1] + (p[1] > GY - 6 ? 0 : by)] // feet stay on the ground
  let b = new Buf(W, H)
  const R = (pts, o) => rock(W, H, pts, o)
  const iced = shell === "on" || shell === "crack" || shell === "grow"
  // ice pieces fly 2 px outwards when the shell cracks, and are only half grown when it reforms
  const cen = Y([33, 26])
  const push = (x, y) => { if (shell !== "crack") return [0, 0]; const L = Math.hypot(x - cen[0], y - cen[1]) || 1; return [Math.round(((x - cen[0]) / L) * 2), Math.round(((y - cen[1]) / L) * 2)] }
  const icePlate = (t, pts, far) => { const [dx, dy] = push(pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length); plate(t, pts, dx, dy, shell === "grow" ? 0.5 : 0, far) }
  const iceCry = (t, x, y, w, len, ang, far) => { const [dx, dy] = push(x, y); crystal(t, x + dx, y + dy, shell === "grow" ? w * 0.7 : w, shell === "grow" ? len * 0.35 : len, ang, far) }
  // a leg: thigh block, shin block, a big flat foot
  const leg = (L, far) => {
    const hip = LY(L.hip), kn = LY(L.kn), f = LY(L.ft), t = new Buf(W, H)
    t.over(R(quad(hip, kn, 5.6, 5, 2), { far }))
    t.over(R(quad(kn, [f[0], f[1] - 2], 4.6, 4.8, 1), { far }), "z")
    t.over(R([[f[0] - 7, f[1] + 2], [f[0] - 7, f[1] - 1], [f[0] - 5, f[1] - 3], [f[0] + 4, f[1] - 3], [f[0] + 5, f[1] - 1], [f[0] + 5, f[1] + 2]], { far }), "z")
    for (const x of [f[0] - 4, f[0] - 1]) { t.set(x, f[1] + 1, far ? "z" : "X"); t.set(x, f[1] + 2, far ? "z" : "X") } // toes
    return t
  }
  // an arm: upper arm, a boulder shoulder, a heavy forearm, a block fist
  const arm = (A, far) => {
    const sh = Y(A.sh), el = Y(A.el), fi = Y(A.fi), t = new Buf(W, H), [fx2, fy] = fi
    t.over(R(quad(sh, el, 4.4, 4.2, 1), { far }))
    t.over(R(boulder(sh[0], sh[1], far ? 6.4 : 7.6, far ? 6 : 7, far ? 5 : 2), { far, snow: 3 }), "z")
    t.over(R(quad(el, fi, 4.6, 5.6, 1.5), { far }), "z")
    t.over(R([[fx2 - 6, fy - 3], [fx2 - 4, fy - 5], [fx2 + 4, fy - 5], [fx2 + 6, fy - 3], [fx2 + 6, fy + 3], [fx2 + 4, fy + 5], [fx2 - 5, fy + 5], [fx2 - 6, fy + 3]], { far }), "z")
    // knuckles: finger seams on the fist, a crack in the shoulder
    const dk = far ? "z" : "X"
    for (const x of [fx2 - 3, fx2, fx2 + 3]) { t.set(x, fy + 2, dk); t.set(x, fy + 3, dk); t.set(x, fy + 4, dk) }
    t.line(fx2 - 4, fy, fx2 + 4, fy, far ? "X" : "x")
    if (!far) crack(t, [[sh[0] - 3, sh[1] - 1], [sh[0], sh[1] + 2], [sh[0] - 1, sh[1] + 5]])
    return t
  }
  // LAYERING (fixed, every frame): armN, the arm on SCREEN-LEFT (the hero side), is drawn BEHIND the torso and
  // head; armF, the arm on SCREEN-RIGHT, is the only one drawn IN FRONT of the body.
  // ---- behind the body: the far leg, the screen-left arm, dim crystals on its shoulder, the Glacier Fist ice
  b.over(leg(legF, true))
  b.over(arm(armN, true))
  if (iced) { const sB = Y(armN.sh); iceCry(b, sB[0] - 5, sB[1] - 3, 2.2, 6, 205, true); iceCry(b, sB[0] - 2, sB[1] - 6, 2, 5, 245, true) }
  if (iceFist) {
    const [fx2, fy] = Y(armN.fi), t = new Buf(W, H)
    plate(t, [[fx2 - 8, fy - 2], [fx2 - 5, fy - 8], [fx2 + 2, fy - 8], [fx2 + 7, fy - 4], [fx2 + 6, fy + 5], [fx2 - 1, fy + 8], [fx2 - 7, fy + 5]])
    crystal(t, fx2 - 6, fy - 3, 2.2, 6, 200); crystal(t, fx2 - 5, fy + 4, 2.2, 6, 150); crystal(t, fx2, fy - 6, 2, 5, 265)
    t.line(fx2 - 3, fy - 5, fx2 + 1, fy - 1, "C"); t.line(fx2 - 2, fy - 5, fx2 + 2, fy - 1, "W")
    b.over(t)
  }
  // ---- torso: four stacked blocks (pelvis, belly, the back hump, the chest), dark seams between them
  const body = new Buf(W, H)
  body.over(R([[24, 38], [45, 37], [47, 44], [41, 47], [29, 47], [23, 44]].map(Y)))
  body.over(R([[22, 30], [47, 29], [49, 37], [45, 41], [25, 41], [21, 37]].map(Y)), "z")
  body.over(R([[31, 12], [43, 9], [50, 14], [52, 26], [48, 31], [34, 31]].map(Y), { snow: 4 }), "z")
  body.over(R([[19, 19], [24, 14], [33, 12], [36, 17], [36, 30], [22, 32], [18, 27]].map(Y)), "z")
  // cracks from the corners, a few chips
  for (const cr of [[[23, 17], [26, 21], [25, 25]], [[45, 13], [46, 18], [49, 21]], [[39, 21], [42, 25]], [[41, 31], [43, 35], [42, 39]], [[33, 40], [34, 45]], [[27, 33], [29, 37]]]) crack(body, cr.map(Y))
  for (const p of [[29, 16], [44, 27], [38, 39]]) { const [x, y] = Y(p); if (body.is(x, y, "sS")) { body.set(x, y, "x"); if (body.is(x, y + 1, "sS")) body.set(x, y + 1, "L") } }
  // the core: the seams where the blocks meet glow from inside
  const [cx0, cy0] = Y([35, 30]), coreR = eyes === "dim" ? 4.5 : 7.5
  fill(body, (x, y) => { if (body.d[y][x] !== "z") return null; const d = Math.hypot(x - cx0, y - cy0); return d < coreR * 0.5 ? "E" : d < coreR ? "c" : d < coreR + 3 ? "C" : null })
  body.rect(cx0 - 1, cy0 - 1, 3, 3, "E"); body.set(cx0, cy0, "e"); body.set(cx0 - 1, cy0 - 1, "e")
  if (eyes !== "dim") for (const [dx, dy] of [[-2, -2], [2, 1], [-1, 2], [0, -3]]) if (body.is(cx0 + dx, cy0 + dy, "sSxLX")) body.set(cx0 + dx, cy0 + dy, "c")
  b.over(body, "z")
  if (iced) {
    icePlate(b, [[33, 13], [40, 9], [48, 11], [52, 17], [50, 21], [38, 18]].map(Y))                // back plate
    for (const [x, y, w, len, a] of [[37, 13, 2.4, 8, 262], [43, 12, 3.2, 10, 283], [48, 15, 2.8, 10, 305], [51, 21, 2.2, 7, 332]]) iceCry(b, ...Y([x, y]), w, len, a)
    icePlate(b, [[26, 24], [31, 21], [37, 24], [37, 31], [32, 35], [27, 32]].map(Y))                // chest plate over the core
    if (shell !== "grow") { const [x, y] = push(...Y([32, 28])); b.set(cx0 - 3 + x, cy0 - 2 + y, "W"); b.set(cx0 - 2 + x, cy0 - 1 + y, "e") } // the core shining through
  }
  // ---- near leg
  b.over(leg(legN, false), "z")
  // ---- the head: a heavy block set low and forward, a deep-set face with glowing eyes, an underbite jaw
  const h0 = Y([15, 7]), HP = (x, y) => [h0[0] + x, h0[1] + y]
  b.over(R([HP(0, 3), HP(3, 0), HP(12, 0), HP(15, 3), HP(15, 12), HP(1, 12)], { snow: 2 }), "z")
  b.rect(...HP(2, 5), 9, 5, "X"); b.rect(...HP(2, 5), 9, 1, "z")      // the face, in the shadow of the brow
  b.line(...HP(1, 4), ...HP(11, 4), "s"); b.set(...HP(1, 4), "L"); b.set(...HP(2, 4), "L") // brow ridge
  b.over(R([HP(-1, 10), HP(11, 10), HP(12, 15), HP(1, 16), HP(-1, 14)]), "z")                     // jaw
  b.set(...HP(3, 9), "L"); b.set(...HP(7, 9), "L"); b.set(...HP(3, 12), "x"); b.set(...HP(8, 13), "x") // teeth, chips
  if (eyes === "glow") {
    for (const ex of [3, 8]) { b.rect(...HP(ex, 6), 2, 2, "E"); b.set(...HP(ex, 6), "e"); b.set(...HP(ex, 8), "C"); b.set(...HP(ex + 1, 8), "C") }
    b.set(...HP(5, 7), "C"); b.set(...HP(10, 7), "C")
  } else if (eyes === "dim") { b.rect(...HP(3, 7), 2, 1, "C"); b.rect(...HP(8, 7), 2, 1, "C") }
  if (iced) {
    icePlate(b, [HP(0, 2), HP(3, -2), HP(12, -2), HP(15, 2), HP(14, 3), HP(1, 3)])           // helmet
    iceCry(b, ...HP(4, 0), 1.6, 4, 245); iceCry(b, ...HP(11, 0), 2, 5, 290)
  }
  // ---- the screen-right arm: ALWAYS in front of the torso and head
  b.over(arm(armF, false), "z")
  if (iced) {
    const sN = Y(armF.sh), e = Y(armF.el), f = Y(armF.fi)
    icePlate(b, [[sN[0] - 7, sN[1] - 2], [sN[0] - 5, sN[1] - 7], [sN[0] + 3, sN[1] - 8], [sN[0] + 7, sN[1] - 4], [sN[0] + 4, sN[1] - 1], [sN[0] - 5, sN[1]]]) // pauldron
    iceCry(b, sN[0] + 5, sN[1] - 4, 2, 6, 335); iceCry(b, sN[0] + 1, sN[1] - 7, 2.2, 5, 290)
    const mx = e[0] * 0.45 + f[0] * 0.55, my = e[1] * 0.45 + f[1] * 0.55
    const L = Math.hypot(mx - e[0], my - e[1]) || 1, nx = -(my - e[1]) / L, ny = (mx - e[0]) / L
    icePlate(b, [[e[0] + nx * 6, e[1] + ny * 6], [mx + nx * 6.5, my + ny * 6.5], [mx - nx * 6.5, my - ny * 6.5], [e[0] - nx * 6, e[1] - ny * 6]]) // bracer
    // hairline cracks in the ice (white and wide open when it is breaking)
    const lines = [[[38, 13], [40, 16], [38, 19], [41, 22]], [[29, 24], [32, 28], [30, 33]], [[20, 6], [22, 9]], [[47, 14], [49, 19]]]
    if (shell === "crack") lines.push([[34, 22], [36, 27], [34, 31]], [[43, 12], [45, 17]], [[14, 24], [17, 27]], [[26, 5], [28, 9]])
    if (shell !== "grow") for (const cr of lines) {
      const t = new Buf(W, H)
      for (let i = 0; i + 1 < cr.length; i++) t.line(...Y(cr[i]), ...Y(cr[i + 1]), shell === "crack" ? "W" : "C")
      fill(b, (x, y) => (t.d[y][x] !== "." && b.is(x, y, "iIcW") ? t.d[y][x] : null))
    }
  } else {
    // shell gone: a few ice remnants stuck in the stone seams
    for (const p of [[41, 13], [14, 24], [49, 20], [29, 22]]) { const [x, y] = Y(p); b.set(x, y, "I"); b.set(x + 1, y, "c"); b.set(x, y - 1, "i") }
  }
  if (lean) b = b.shear(lean, GY)
  b.outline("k")
  if (smear) for (const [x, y] of smear) { b.set(x, y, "W"); b.set(x + 1, y, "i") }
  if (fx) fx(b)
  return b
}
const rumble = (seed) => (b) => { for (let i = 0; i < 8; i++) { const x = 6 + Math.round(hash(i, seed) * 52), y = GOL.GY - 1 - Math.round(hash(seed, i) * 4); if (b.get(x, y) === ".") b.set(x, y, i % 3 ? "S" : "w") } spark(b, 22 + seed, 3, "i", true); spark(b, 60 - seed, 32, "W", false) }
const shards = (b, seed, n, r0, r1) => { for (let i = 0; i < n; i++) { const [dx, dy] = dir(i * (360 / n) + hash(i, seed) * 20), r = r0 + hash(seed, i) * (r1 - r0), x = 32 + dx * r, y = 28 + dy * r * 0.85; b.line(x, y, x + dx * 2, y + dy * 2, "I"); b.set(x + dx * 2, y + dy * 2, "i"); if (i % 2) b.set(x - dx, y - dy, "c") } }
const GG = GOL.GY
const G_POSES = {
  idle_0: {},
  idle_1: { by: 1, armN: { sh: [16, 28], el: [12, 37], fi: [11, 46] }, armF: { sh: [47, 24], el: [52, 34], fi: [54, 44] } },
  // Glacier Fist: rears the screen-left fist up beside its head, ice growing round it ...
  fist_0: { lean: 0.06, armN: { sh: [16, 27], el: [9, 21], fi: [9, 11] }, iceFist: true },
  // ... and smashes it forward (the hit)
  fist_1: { lean: 0.12, by: 1, armN: { sh: [16, 28], el: [11, 31], fi: [10, 35] }, iceFist: true, smear: [[1, 21], [0, 25], [3, 18], [6, 16]] },
  // Permafrost Stomp: the charge (rumble): knee up, fists raised, the ground shaking
  stomp_0: { by: -1, legN: { hip: [27, 42], kn: [21, 42], ft: [21, GG - 10] }, armN: { sh: [16, 27], el: [8, 25], fi: [8, 15] }, armF: { sh: [47, 23], el: [55, 23], fi: [55, 13] }, fx: rumble(1) },
  stomp_1: { by: -1, jx: 1, legN: { hip: [27, 42], kn: [21, 42], ft: [21, GG - 10] }, armN: { sh: [16, 27], el: [8, 25], fi: [8, 15] }, armF: { sh: [47, 23], el: [55, 23], fi: [55, 13] }, fx: rumble(4) },
  // ... and the slam: foot and fists down, snow bursting up (the hit)
  stomp_2: { by: 4, legN: { hip: [27, 43], kn: [23, 45], ft: [22, GG - 3] }, legF: { hip: [41, 43], kn: [43, 45], ft: [44, GG - 3] }, armN: { sh: [16, 29], el: [11, 38], fi: [9, 45] }, armF: { sh: [47, 26], el: [53, 37], fi: [55, 45] },
    fx: (b) => { kick(b, 5, GG - 2, 7, 2); kick(b, 59, GG - 2, 7, 5); kick(b, 32, GG - 1, 5, 9) } },
  hurt: { lean: -0.14, eyes: "dim", armN: { sh: [16, 27], el: [12, 34], fi: [15, 42] }, armF: { sh: [47, 23], el: [53, 31], fi: [57, 37] },
    fx: (b) => ouch(b, [[4, 8], [7, 4], [2, 13]]) },
}
for (const [n, s] of Object.entries(G_POSES)) {
  emit(`golem_${n}`, golem({ ...s, shell: "on" }))
  emit(`golem_bare_${n}`, golem({ ...s, shell: "off" }))
}
// the shell shatters (2 frames) and reforms (1 frame: crystals growing back)
emit("golem_shatter_0", golem({ shell: "crack", eyes: "dim", fx: (b) => { spark(b, 12, 10, "W", true); spark(b, 52, 14, "W", true); spark(b, 30, 4, "i", true) } }))
emit("golem_shatter_1", golem({ shell: "off", lean: -0.06, eyes: "dim", fx: (b) => shards(b, 3, 12, 22, 29) }))
emit("golem_reform", golem({ shell: "grow", fx: (b) => { spark(b, 14, 12, "i", true); spark(b, 50, 9, "W", true); spark(b, 40, 4, "i", false); spark(b, 22, 6, "W", false) } }))
const GA = (sfx) => {
  const p = sfx ? "bare_" : ""
  return {
    [`idle${sfx}`]: A([`${p}idle_0`, `${p}idle_1`], 560, { loop: true }),
    [`fist${sfx}`]: A([`${p}fist_0`, `${p}fist_1`, `${p}idle_0`], [420, 200, 220], { impact: [1] }),             // Glacier Fist
    [`rumble${sfx}`]: A([`${p}stomp_0`, `${p}stomp_1`], 70, { loop: true }),                                     // Permafrost Stomp charge: loop until the slam
    [`slam${sfx}`]: A([`${p}stomp_0`, `${p}stomp_2`, `${p}stomp_2`, `${p}idle_0`], [160, 160, 260, 240], { impact: [1] }),
    [`hurt${sfx}`]: A([`${p}hurt`], [320]),
  }
}
register("golem", [GOL.W, GOL.H], [33, foot("golem_idle_0")], [33, GOL.GY - 24], {
  ...GA(""), ...GA("_bare"),
  shatter: A(["shatter_0", "shatter_1", "bare_idle_0"], [160, 260, 200], { events: { 1: "shatter" } }), // the iceburst prop on 'shatter'
  reform: A(["bare_idle_0", "reform", "idle_0"], [200, 420, 200], { events: { 2: "reform" } }),
})
strip("se_golem", [...Object.keys(G_POSES).map((n) => `golem_${n}`), "golem_shatter_0", "golem_shatter_1", "golem_reform", ...Object.keys(G_POSES).map((n) => `golem_bare_${n}`)], GOL.W, GOL.H, 8)

// the ice-shatter burst (prop): shards flying out from the centre, 2 frames, anchor = centre
function iceburst(f) {
  const b = new Buf(40, 34), cx = 20, cy = 17
  const n = 9
  for (let i = 0; i < n; i++) {
    const [dx, dy] = dir(i * (360 / n) + 12 + hash(i, 5) * 14), r = (f ? 11 : 5) + hash(i, 6) * 4
    const x = cx + dx * r, y = cy + dy * r, L = f ? 3 : 4
    const s = new Buf(40, 34)
    s.poly([[x - dy * 1.2, y + dx * 1.2], [x + dx * L, y + dy * L], [x + dy * 1.2, y - dx * 1.2], [x - dx * 1.5, y - dy * 1.5]], "I")
    s.set(x, y, "i"); s.set(x + dx * (L - 1), y + dy * (L - 1), i % 2 ? "c" : "i")
    b.over(s)
  }
  if (!f) { b.disc(cx, cy, 3, "W"); b.disc(cx, cy, 1.5, "i") }
  b.outline("C")
  for (let i = 0; i < 6; i++) { const [dx, dy] = dir(i * 60 + 30), r = f ? 16 : 9; spark(b, cx + dx * r, cy + dy * r * 0.9, "W", i % 2 === 0) }
  return b
}
for (const f of [0, 1]) emit(`iceburst_${f}`, iceburst(f))
register("iceburst", [40, 34], [20, 17], [20, 17], { burst: A(["0", "1"], [110, 200], { impact: [0] }) })

// =============================================================================================
// WHITEOUT WOLF – the Plains wolf in its winter coat: the SAME body, skeleton, heads and poses
// (wolf-body.px.js), white fur, a blue-grey mantle from the nape to the croup and down the tail, frost
// on the spine, icicle tips under the chest, ice claws, a glowing ice-blue eye.
// It can sink into a snow mound until only its eyes show.
// =============================================================================================
const WB = globalThis.WOLFBODY
const WOLF = { W: WB.W, H: WB.H, GY: WB.OY + WB.GY + 1 } // GY: the row under the soles (where the outline runs)
// Plains wolf keys -> this palette (see wolf-body.px.js)
const WOLF_MAP = {
  any: { K: "V", l: "W", f: "w", F: "v", D: "V", c: "W", C: "v", w: "W", R: "M", r: "t",
    "@eye": "e", "@pupil": "E", "@nose": "k", "@gap": "v", "@ear": { l: "W", f: "m", F: "g" } },
  tail: { l: "W", f: "m", F: "g" },
  nearFront: { w: "I" }, farFront: { w: "I" }, // ice claws
}
function mound(b, cx, gy, rx, ry) {
  const m = new Buf(b.w, b.h)
  m.ellipse(cx, gy, rx, ry, "w")
  for (const [dx, r] of [[-rx * 0.45, ry * 0.7], [rx * 0.35, ry * 0.8]]) m.disc(cx + dx, gy - ry * 0.55, r, "w")
  snowTone(m, cx - rx * 0.2, gy - ry, ry + 2)
  m.outline("k")
  cut(m, gy + 2)
  b.over(m)
  return m
}
//   pose: a wolf-body pose · breath · sink: rows hidden in the snow · mnd: mound size · fx(b, geom)
function wolf(s) {
  const { W, H, GY } = WOLF
  const res = WB.build(s.pose), g = res.geom, T = res.layers.torso, own = res.own
  const b = WB.paint(res, WOLF_MAP)
  // the mantle: a blue-grey saddle over the back, its lower edge cut into fur clumps, darker over the croup;
  // the spine stays frosted white
  const [cx, cy] = g.ch, [qx] = g.hp, nx = g.neck[0]
  const top = []
  for (let x = 0; x < W; x++) {
    top[x] = -1; let bot = -1
    for (let y = 0; y < H; y++) if (T.d[y][x] !== ".") { if (top[x] < 0) top[x] = y; bot = y }
    if (top[x] < 0 || x <= nx) continue
    const h = bot - top[x] + 1, d = Math.min(Math.round(h * 0.5) + [0, 1, 0, -1][x & 3], (x - nx) * 2, (qx + 6 - x) * 2)
    for (let y = top[x] + 1; y <= top[x] + d; y++) if (own[y][x] === "torso" && "wWv".includes(b.d[y][x])) b.d[y][x] = x > qx + 1 ? "g" : "m"
  }
  // frost glittering along the spine, icicle tips hanging under the chest
  for (const x of [cx + 6, qx - 3]) if (top[x] > 1 && own[top[x] + 1][x] === "torso") { b.d[top[x] + 1][x] = "i"; if (own[top[x] + 1][x + 1] === "torso") b.d[top[x] + 1][x + 1] = "W" }
  for (const [dx, dy] of [[-4, 4], [-2, 5], [1, 5]]) if (own[cy + dy]?.[cx + dx] === "torso") b.d[cy + dy][cx + dx] = "I"
  // a frosted tail tip
  { const [ex, ey] = g.tail[2]; fill(b, (x, y) => (own[y][x] === "tail" && Math.hypot(x - ex, y - ey) < 2.6 ? (Math.hypot(x - ex, y - ey) < 1.5 ? "W" : "i") : null)) }
  // the eye's glow on the cheek
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) if (res.tag[y][x] === "eye" && own[y + 1][x] === "head") b.d[y + 1][x] = "I"
  if (s.sink) for (let y = GY - s.sink; y < H; y++) for (let x = 0; x < W; x++) b.d[y][x] = "."
  // cold breath curling up from the nostrils
  if (s.breath) { const [hx, hy] = g.head; for (const [x, y, k] of [[-1, 2, "W"], [0, 1, "w"], [1, 1, "W"], [-1, -1, "W"], [0, -1, "w"], [1, -3, "W"]]) if (b.get(hx + x, hy + y) === ".") b.set(hx + x, hy + y, k) }
  if (s.mnd) mound(b, WB.ANCHOR[0] - 2, GY, s.mrx || 19 * s.mnd, 4.5 * s.mnd + 1)
  if (s.fx) s.fx(b, g)
  return b
}
// lurking: just a snow mound, two eyes glinting in the gap under the drift
function lurk(flash) {
  const { W, H, GY } = WOLF
  const b = new Buf(W, H), mx = WB.ANCHOR[0]
  mound(b, mx - 1, GY, 17, 6)
  // the gap: a dark slit near the top of the mound, eyes in it
  const ex = mx - 8, ey = GY - 5
  b.rect(ex - 2, ey, 9, 2, "n"); b.set(ex - 3, ey + 1, "n"); b.set(ex + 7, ey + 1, "n")
  for (let x = ex - 2; x < ex + 7; x++) b.set(x, ey - 1, "V")
  if (flash) {
    b.rect(ex - 1, ey, 2, 2, "e"); b.rect(ex + 4, ey, 2, 2, "e"); b.set(ex - 1, ey, "W"); b.set(ex + 4, ey, "W")
    for (const [x, y] of [[ex - 3, ey - 3], [ex + 7, ey - 3], [ex + 2, ey - 4], [ex - 5, ey], [ex + 9, ey]]) spark(b, x, y, "E", false)
    b.set(ex - 4, ey - 4, "e"); b.set(ex + 8, ey - 4, "e")
  } else { b.set(ex - 1, ey + 1, "E"); b.set(ex, ey + 1, "E"); b.set(ex + 4, ey + 1, "E"); b.set(ex + 5, ey + 1, "E") }
  // snow blowing off the top
  b.set(mx + 8, GY - 9, "W"); b.set(mx + 12, GY - 10, "w"); b.set(mx + 15, GY - 8, "W")
  return b
}
// every frame is a Plains-wolf pose (same name unless noted)
const WP = WB.POSES
const W_POSES = {
  idle_0: { pose: WP.idle_0 },
  idle_1: { pose: WP.idle_1, breath: true },
  // Blizzard Pounce: crouch low, haunches bunched ...
  crouch: { pose: WP.crouch },
  // ... leap (stretched out, off the ground) ...
  leap: { pose: WP.leap, fx: (b, g) => kick(b, g.paws.hn[0] - 6, WOLF.GY - 2, 6, 4) },
  // ... and land, front first, snow spraying (the hit)
  land: { pose: WP.land, fx: (b, g) => { kick(b, g.paws.fn[0] - 6, WOLF.GY - 2, 7, 2); kick(b, g.paws.hn[0] + 7, WOLF.GY - 2, 5, 6) } },
  // Frost Fang: rocks back, head high, jaws wide ...
  bite_0: { pose: WP.bite_0 },
  // ... and snaps shut at the end of a long low lunge, a cold glint off the fangs (the hit)
  bite_1: { pose: WP.bite_1, fx: (b, g) => { const [x, y] = [g.head[0] + 1, g.head[1] + 8]; for (const [dx, dy] of [[0, -5], [2, -7], [-1, 5], [2, 7]]) { b.set(x + dx, y + dy, "W"); b.set(x + dx + 1, y + dy, "i") } } },
  hurt: { pose: WP.hurt, fx: (b, g) => ouch(b, [[g.head[0] - 4, g.head[1] + 2], [g.head[0] - 1, g.head[1] - 2], [g.head[0] - 6, g.head[1] + 6]]) },
  // sinking into the drift: the crouch, the legs already under the snow
  sink: { pose: WP.crouch, sink: 6, mnd: 1.15, mrx: 30 },
}
// locomotion, in place (the game moves the sprite): the shared 6-frame walk and 4-frame gallop;
// a puff of breath once per walk cycle, snow off the hind paws as they drive the gallop
const W_WALK = [0, 1, 2, 3, 4, 5].map((i) => `walk_${i}`), W_RUN = [0, 1, 2, 3].map((i) => `run_${i}`)
W_WALK.forEach((n, i) => { W_POSES[n] = { pose: WP[n], breath: i === 3 } })
W_RUN.forEach((n, i) => { W_POSES[n] = { pose: WP[n], fx: i === 3 ? (b, g) => kick(b, g.paws.hn[0] + 6, WOLF.GY - 2, 4, 5) : null } })
for (const [n, s] of Object.entries(W_POSES)) emit(`wolf_${n}`, wolf(s))
emit("wolf_hidden_0", lurk(false))
emit("wolf_hidden_1", lurk(true))
register("wolf", [WOLF.W, WOLF.H], [...WB.ANCHOR], [WB.ANCHOR[0], WOLF.GY - 17], {
  idle: A(["idle_0", "idle_1"], 420, { loop: true }),
  hide: A(["idle_0", "sink", "hidden_0"], [160, 220, 200], { events: { 2: "hidden" } }),   // health bar hides from 'hidden'
  lurk: A(["hidden_0"], [400], { loop: true }),                                             // whiteout: only the mound and dim eyes
  eyes: A(["hidden_0", "hidden_1"], [120, 360], { events: { 1: "eyes" } }),                 // the tell: the eyes flash before a strike
  emerge: A(["hidden_1", "sink", "idle_0"], [160, 160, 200], { events: { 2: "shown" } }),
  pounce: A(["crouch", "leap", "land", "idle_0"], [380, 180, 240, 200], { impact: [2] }),   // Blizzard Pounce
  pounce_hidden: A(["hidden_1", "leap", "land", "idle_0"], [300, 180, 240, 200], { impact: [2], events: { 1: "shown" } }), // straight out of the drift
  bite: A(["bite_0", "bite_1", "idle_0"], [360, 180, 200], { impact: [1] }),                 // Frost Fang (frostpuff on the impact)
  hurt: A(["hurt"], [320]),
  walk: A(W_WALK, 100, { loop: true }),                                                     // entrances, closing in
  run: A(W_RUN, 80, { loop: true }),                                                        // fast dashes
})
strip("se_wolf_walk", W_WALK.map((n) => `wolf_${n}`), WOLF.W, WOLF.H, 6)
strip("se_wolf_run", W_RUN.map((n) => `wolf_${n}`), WOLF.W, WOLF.H, 4)
strip("se_wolf", [...Object.keys(W_POSES), "hidden_0", "hidden_1"].map((n) => `wolf_${n}`), WOLF.W, WOLF.H, 4)

// the frost puff (prop): a little cloud of cold breath, 2 frames, anchor = centre
function frostpuff(f) {
  const b = new Buf(16, 12), cx = 8, cy = 6
  const blobs = f ? [[5, 6, 2.6], [9, 5, 3], [12, 7, 2], [7, 8, 2]] : [[6, 6, 2.2], [9, 6, 2.6], [8, 4, 1.8]]
  for (const [x, y, r] of blobs) b.disc(x, y, r, "w")
  tone(b, "w", cx, cy, 4, "W", "v", -0.4, 0.45)
  b.outline("v")
  fill(b, (x, y) => (b.get(x, y) === "v" && (x + y) % 2 && (f || hash(x, y) < 0.5) ? "_" : null))
  spark(b, f ? 2 : 3, f ? 2 : 3, "i", false); spark(b, f ? 14 : 12, f ? 3 : 2, "W", false)
  return b
}
for (const f of [0, 1]) emit(`frostpuff_${f}`, frostpuff(f))
register("frostpuff", [16, 12], [8, 6], [8, 6], { puff: A(["0", "1"], [120, 180]) })

// props on one strip
sprite("se_props", { w: 170, h: 40 }, rect(0, 0, 170, 40, BG),
  stamp("snowball", 4, 16), stamp("snowball_big", 16, 12), stamp("icicle", 38, 10),
  stamp("iceburst_0", 52, 3), stamp("iceburst_1", 94, 3), stamp("frostpuff_0", 136, 8), stamp("frostpuff_1", 152, 8))

// a line-up on the snow, next to a hero-sized bar (32 px)
const LY0 = 70
scene("se_lineup", { w: 440, h: 80, bg: BG },
  rect(0, LY0, 440, 10, "#c8d6ea"),
  rect(4, LY0 - 32, 3, 32, "k"),
  stamp("snowpuff_idle_0", 10, LY0 - PUFF.GY), stamp("snowpuff_roll_0", 38, LY0 - PUFF.GY),
  stamp("icebat_hang_0", 68, 2), stamp("icebat_fly_0", 100, 12), stamp("icicle", 90, 46),
  stamp("yeticub_idle_0", 134, LY0 - YETI.GY), stamp("snowball", 152, 30),
  stamp("golem_idle_0", 170, LY0 - GOL.GY), stamp("golem_bare_idle_0", 226, LY0 - GOL.GY),
  stamp("wolf_idle_0", 276, LY0 - WOLF.GY), stamp("wolf_hidden_1", 350, LY0 - WOLF.GY))

sheet("snow-enemies", ["snowpuff_*", "snowball", "snowball_big", "icebat_*", "icicle", "yeticub_*", "golem_*", "iceburst_*", "wolf_*", "frostpuff_*"], { pad: 2 })
console.log("@@ENEMYMETA" + JSON.stringify(META))
