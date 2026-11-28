// Red Rumble – Snowpeak enemies as pixel-art sprites (docs/snow-plan.md):
//   Snowpuff (round fluffy snow hare), Icicle Bat (pale blue bat hanging from an ice shard), Yeti Cub
//   (small white yeti, blue face, violet mittens), Frost Golem (stone golem in a cracked ice shell) and
//   Whiteout Wolf (white-grey wolf, frosty fur, glowing ice-blue eyes), plus their props (snowballs,
//   icicle, ice-shatter burst, frost puff).
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline.
// ONE view per enemy: three-quarter front, facing screen-LEFT (towards the hero); the runtime mirrors a
// frame when it has to look right.
// Everything is drawn procedurally from a pose description, so a new frame is one line.
// Build with   node art/build-snow-enemies.mjs small   (npm run snow-enemies)
//   -> public/sprites/snow-enemies.png + snow-enemies.json   (runtime: src/zones/sprite-enemy.js)

include("enemy-lib.px.js")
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
  b.over(wingB(1))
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
  b.over(wingB(-1), "P")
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
  const { by = 0, armN = [[13, 24], [9, 28], [8, 31]], armF = [[27, 23], [31, 27], [31, 30]], ball = null, mouth = "shut", eyes = "open", lean = 0, flop = false, fx, smear } = s
  let b = new Buf(W, H)
  if (flop) {
    // Belly Flop: flat on its belly, arms flung out, face turned to the hero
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
    mitten(b, 2, GY - 2, false); mitten(b, 31, GY - 2, true)
    b.outline("k")
    if (fx) fx(b)
    return b
  }
  const tx = 20, ty = 26 + by, hx = 17, hy = 15 + by
  // far arm (behind)
  const af = new Buf(W, H)
  af.path(armF.map((p) => [p[0], p[1] + by]), [3, 2.6, 2.4], "v")
  b.over(af)
  mitten(b, armF[2][0], armF[2][1] + by, true)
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
  // near arm (in front)
  const an = new Buf(W, H)
  an.path(armN.map((p) => [p[0], p[1] + by]), [3.2, 2.8, 2.5], "w")
  tone(an, "w", armN[0][0], armN[0][1] + by, 5, "W", "v", -0.6, 0.5)
  b.over(an, "v")
  if (ball) b.over(snowball(2.6, 0), null, ball[0] - 4, ball[1] + by - 4)
  mitten(b, armN[2][0], armN[2][1] + by, false)
  if (lean) b = b.shear(lean, GY)
  b.outline("k")
  if (smear) for (const [x, y] of smear) { b.set(x, y, "W"); b.set(x + 1, y, "i") }
  if (fx) fx(b)
  return b
}
const YETI_POSES = {
  idle_0: {},
  idle_1: { by: 1, armN: [[13, 24], [9, 28], [8, 30]], armF: [[27, 23], [31, 27], [32, 29]] },
  // Snowball Barrage: winds up, snowball high behind its head ...
  throw_0: { lean: -0.12, mouth: "grin", eyes: "angry", armN: [[22, 21], [28, 15], [30, 8]], ball: [31, 5], armF: [[13, 23], [8, 26], [6, 28]] },
  // ... and hurls it (the snowball prop leaves on this frame)
  throw_1: { lean: 0.12, mouth: "open", armN: [[14, 22], [8, 21], [3, 20]], armF: [[27, 22], [32, 25], [34, 28]],
    smear: [[4, 12], [3, 15], [6, 10], [9, 9]] },
  // Belly Flop: leaps up, arms high ...
  flop_0: { by: -4, mouth: "open", eyes: "angry", armN: [[13, 22], [9, 16], [8, 10]], armF: [[27, 21], [31, 15], [32, 10]] },
  // ... and lands flat (the hit)
  flop_1: { flop: true, fx: (b) => { kick(b, 4, 30, 6, 3); kick(b, 34, 30, 6, 7) } },
  hurt: { lean: -0.16, eyes: "shut", mouth: "open", armN: [[14, 23], [9, 19], [7, 15]], armF: [[27, 22], [32, 19], [34, 16]],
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
function plate(b, pts, dx = 0, dy = 0, grow = 0) {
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
  p.outline("C")
  b.over(p)
}
function golem(s) {
  const { W, H, GY } = GOL
  const { by = 0, jx = 0, lean = 0, eyes = "glow", shell = "on", iceFist = false, fx, smear } = s
  const armN = s.armN || { sh: [18, 27], el: [13, 36], fi: [12, 46] }
  const armF = s.armF || { sh: [46, 24], el: [51, 34], fi: [52, 44] }
  const legN = s.legN || { hip: [28, 42], kn: [27, 47], ft: [26, GY - 3] }
  const legF = s.legF || { hip: [40, 42], kn: [41, 47], ft: [42, GY - 3] }
  const Y = (p) => [p[0] + jx, p[1] + by]
  const LY = (p) => [p[0] + jx, p[1] + (p[1] > GY - 6 ? 0 : by)] // feet stay on the ground
  let b = new Buf(W, H)
  // stone parts: base S, lit top-left s, shaded bottom-right x (far parts one step darker)
  const stone = (fn, far) => { const t = new Buf(W, H); fn(t); t.rim("S", far ? "S" : "s", "x", 2); if (far) t.swap({ S: "x", s: "S", x: "X" }); return t }
  const legB = (L, far) => stone((t) => { const f2 = LY(L.ft); t.path([LY(L.hip), LY(L.kn), [f2[0], f2[1] - 2]], [5.2, 4.6, 4.2], "S"); t.rect(f2[0] - 6, f2[1] - 1, 11, 4, "S"); for (let y = f2[1] + 3; y < t.h; y++) for (let x = 0; x < t.w; x++) t.d[y][x] = "." }, far)
  const armB = (A, far) => stone((t) => {
    t.disc(...Y(A.sh), far ? 6 : 6.6, "S"); t.limb(...Y(A.sh), ...Y(A.el), 4.6, 4, "S"); t.limb(...Y(A.el), ...Y(A.fi), 4, 5, "S")
    const [fx2, fy] = Y(A.fi); t.rect(fx2 - 5, fy - 4, 10, 9, "S"); t.set(fx2 - 5, fy - 4, "."); t.set(fx2 + 4, fy - 4, "."); t.set(fx2 - 5, fy + 4, "."); t.set(fx2 + 4, fy + 4, ".")
  }, far)
  // far leg and far arm
  b.over(legB(legF, true))
  b.over(armB(armF, true))
  // torso: broad shoulders, a hunched hump, narrow hips
  const bd = stone((t) => {
    t.poly([Y([19, 22]), Y([28, 13]), Y([42, 11]), Y([50, 18]), Y([50, 30]), Y([45, 42]), Y([26, 44]), Y([20, 35])], "S")
    t.ellipse(...Y([35, 30]), 13, 12, "S")
  })
  // stone courses: seams across the body (offset joints), a crack from the shoulder
  for (const [a, c] of [[[22, 27], [48, 25]], [[23, 36], [47, 35]], [[33, 13], [32, 27]], [[41, 25], [40, 35]], [[29, 35], [30, 43]]]) bd.line(...Y(a), ...Y(c), "x")
  for (const [a, c] of [[[23, 28], [47, 26]], [[24, 37], [46, 36]]]) bd.line(...Y(a), ...Y(c), "s")
  b.over(bd, "X")
  // the head: a heavy block set low and forward between the shoulders, a dark face with glowing eyes
  const hd = stone((t) => { t.rect(...Y([17, 8]), 13, 12, "S"); t.set(...Y([17, 8]), "."); t.set(...Y([29, 8]), ".") })
  const [hx, hy] = Y([17, 8])
  hd.rect(hx + 1, hy + 4, 8, 6, "x")     // the face, in the shadow of the brow
  hd.line(hx, hy + 3, hx + 10, hy + 3, "X") // brow ridge
  hd.rect(hx + 2, hy + 8, 6, 1, "X")     // jaw line
  b.over(hd, "X")
  if (eyes === "glow") { b.rect(hx + 2, hy + 5, 2, 2, "E"); b.set(hx + 2, hy + 5, "e"); b.rect(hx + 6, hy + 5, 2, 2, "E"); b.set(hx + 6, hy + 5, "e") }
  else if (eyes === "dim") { b.rect(hx + 2, hy + 6, 2, 1, "C"); b.rect(hx + 6, hy + 6, 2, 1, "C") }
  // near leg and near arm
  b.over(legB(legN, false), "X")
  const an = armB(armN, false)
  { const [fx2, fy] = Y(armN.fi); an.line(fx2 - 4, fy - 1, fx2 + 3, fy - 1, "x"); an.set(fx2 - 2, fy - 3, "x"); an.set(fx2 + 1, fy - 3, "x") } // knuckles
  b.over(an, "X")
  // the ice shell: faceted plates (helmet, pauldrons, back, chest, bracer) and crystal spikes
  const plates = () => {
    const sN = Y(armN.sh), sF = Y(armF.sh), e = Y(armN.el), f = Y(armN.fi)
    const mx = e[0] * 0.45 + f[0] * 0.55, my = e[1] * 0.45 + f[1] * 0.55
    const L = Math.hypot(mx - e[0], my - e[1]) || 1, nx = -(my - e[1]) / L, ny = (mx - e[0]) / L
    return [
      [Y([16, 9]), Y([19, 4]), Y([27, 3]), Y([31, 7]), Y([30, 10]), Y([16, 10])],                                         // helmet
      [Y([30, 13]), Y([37, 8]), Y([46, 9]), Y([52, 16]), Y([49, 23]), Y([36, 21])],                                          // back
      [Y([25, 30]), Y([32, 27]), Y([40, 29]), Y([40, 37]), Y([33, 41]), Y([26, 38])],                                         // chest
      [[sN[0] - 7, sN[1] - 1], [sN[0] - 4, sN[1] - 6], [sN[0] + 3, sN[1] - 6], [sN[0] + 6, sN[1] - 1], [sN[0] + 3, sN[1] + 4], [sN[0] - 5, sN[1] + 3]], // near pauldron
      [[e[0] + nx * 5, e[1] + ny * 5], [mx + nx * 5.5, my + ny * 5.5], [mx - nx * 5.5, my - ny * 5.5], [e[0] - nx * 5, e[1] - ny * 5]], // bracer
    ]
  }
  const spikes = () => [[Y([35, 11]), Y([36, 3]), Y([39, 9])], [Y([41, 10]), Y([45, 3]), Y([46, 11])], [Y([22, 4]), Y([24, 0]), Y([26, 4])]]
  const crackLines = [[[37, 10], [39, 14], [37, 17], [40, 20]], [[30, 29], [33, 33], [31, 37]], [[21, 4], [23, 7], [22, 10]], [[46, 12], [48, 17]]]
  if (shell === "on" || shell === "crack" || shell === "grow") {
    const ps = plates(), cen = Y([33, 26])
    ps.forEach((pts, i) => {
      let dx = 0, dy = 0
      if (shell === "crack") { const px = pts.reduce((a, q) => a + q[0], 0) / pts.length - cen[0], py = pts.reduce((a, q) => a + q[1], 0) / pts.length - cen[1], L = Math.hypot(px, py) || 1; dx = Math.round((px / L) * 2); dy = Math.round((py / L) * 2) }
      plate(b, pts, dx, dy, shell === "grow" ? 0.5 : 0)
    })
    if (shell !== "grow") for (const sp of spikes()) { const t = new Buf(W, H); t.poly(sp, "I"); t.line(...sp[0], ...sp[1], "i"); t.outline("C"); b.over(t) }
    else for (const sp of spikes()) { const [x, y] = sp[0]; b.set(x + 1, y - 1, "I"); b.set(x + 1, y - 2, "i") }
    if (shell !== "grow") for (const cr of crackLines) for (let i = 0; i + 1 < cr.length; i++) {
      const [ax, ay] = Y(cr[i]), [cx2, cy2] = Y(cr[i + 1])
      b.line(ax, ay, cx2, cy2, shell === "crack" ? "W" : "C"); if (shell !== "crack") b.line(ax + 1, ay, cx2 + 1, cy2, "i")
    }
    if (shell === "crack") for (const cr of [[[25, 32], [28, 35], [27, 39]], [[42, 14], [44, 18]], [[16, 22], [19, 25]], [[26, 4], [28, 8]]]) for (let i = 0; i + 1 < cr.length; i++) b.line(...Y(cr[i]), ...Y(cr[i + 1]), "W")
  } else {
    // shell gone: a few ice remnants stuck in the stone seams
    for (const p of [[40, 12], [15, 23], [48, 19], [30, 28]]) { const [x, y] = Y(p); b.set(x, y, "I"); b.set(x + 1, y, "c"); b.set(x, y - 1, "i") }
  }
  if (iceFist) {
    const [fx2, fy] = Y(armN.fi), t = new Buf(W, H)
    plate(t, [[fx2 - 8, fy - 2], [fx2 - 5, fy - 8], [fx2 + 2, fy - 8], [fx2 + 7, fy - 4], [fx2 + 6, fy + 5], [fx2 - 1, fy + 8], [fx2 - 7, fy + 5]])
    for (const sp of [[[fx2 - 7, fy - 4], [fx2 - 12, fy - 6], [fx2 - 8, fy]], [[fx2 - 6, fy + 3], [fx2 - 11, fy + 6], [fx2 - 4, fy + 6]], [[fx2 - 2, fy - 7], [fx2 - 1, fy - 12], [fx2 + 2, fy - 7]]]) { const q = new Buf(W, H); q.poly(sp, "I"); q.line(...sp[0], ...sp[1], "i"); q.outline("C"); t.over(q) }
    t.line(fx2 - 3, fy - 5, fx2 + 1, fy - 1, "C"); t.line(fx2 - 2, fy - 5, fx2 + 2, fy - 1, "W")
    b.over(t)
  }
  if (lean) b = b.shear(lean, GY)
  b.outline("k")
  if (smear) for (const [x, y] of smear) { b.set(x, y, "W"); b.set(x + 1, y, "i") }
  if (fx) fx(b)
  return b
}
const rumble = (seed) => (b) => { for (let i = 0; i < 8; i++) { const x = 6 + Math.round(hash(i, seed) * 52), y = GOL.GY - 1 - Math.round(hash(seed, i) * 4); if (b.get(x, y) === ".") b.set(x, y, i % 3 ? "S" : "w") } spark(b, 10 + seed, 8, "i", true); spark(b, 54 - seed, 12, "W", false) }
const shards = (b, seed, n, r0, r1) => { for (let i = 0; i < n; i++) { const [dx, dy] = dir(i * (360 / n) + hash(i, seed) * 20), r = r0 + hash(seed, i) * (r1 - r0), x = 32 + dx * r, y = 28 + dy * r * 0.85; b.line(x, y, x + dx * 2, y + dy * 2, "I"); b.set(x + dx * 2, y + dy * 2, "i"); if (i % 2) b.set(x - dx, y - dy, "c") } }
const GG = GOL.GY
const G_POSES = {
  idle_0: {},
  idle_1: { by: 1, armN: { sh: [18, 27], el: [13, 36], fi: [12, 47] }, armF: { sh: [46, 24], el: [51, 34], fi: [53, 45] } },
  // Glacier Fist: rears the near fist up behind its head, ice growing round it ...
  fist_0: { lean: -0.1, armN: { sh: [19, 25], el: [29, 17], fi: [37, 10] }, iceFist: true },
  // ... and smashes it forward (the hit)
  fist_1: { lean: 0.12, by: 1, armN: { sh: [18, 27], el: [12, 31], fi: [9, 34] }, iceFist: true, smear: [[1, 21], [0, 25], [3, 18], [6, 16]] },
  // Permafrost Stomp: the charge (rumble): knee up, fists raised, the ground shaking
  stomp_0: { by: -1, legN: { hip: [28, 41], kn: [21, 40], ft: [22, GG - 10] }, armN: { sh: [18, 26], el: [9, 25], fi: [9, 15] }, armF: { sh: [46, 23], el: [55, 23], fi: [55, 12] }, fx: rumble(1) },
  stomp_1: { by: -1, jx: 1, legN: { hip: [28, 41], kn: [21, 40], ft: [22, GG - 10] }, armN: { sh: [18, 26], el: [9, 25], fi: [9, 15] }, armF: { sh: [46, 23], el: [55, 23], fi: [55, 12] }, fx: rumble(4) },
  // ... and the slam: foot and fists down, snow bursting up (the hit)
  stomp_2: { by: 4, legN: { hip: [27, 44], kn: [23, 48], ft: [22, GG - 3] }, armN: { sh: [18, 29], el: [12, 39], fi: [9, 48] }, armF: { sh: [46, 28], el: [52, 38], fi: [54, 48] },
    fx: (b) => { kick(b, 5, GG - 2, 7, 2); kick(b, 59, GG - 2, 7, 5); kick(b, 32, GG - 1, 5, 9) } },
  hurt: { lean: -0.14, eyes: "dim", armN: { sh: [18, 26], el: [14, 33], fi: [16, 41] }, armF: { sh: [46, 23], el: [52, 31], fi: [56, 37] },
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
// WHITEOUT WOLF – a white-grey wolf, a grey saddle along the back tipped with frost, glowing
// ice-blue eyes. It can sink into a snow mound until only its eyes show.
//   by: body height · body / chest / head: centres · snout: tip · legs: 4 paws [front near, front far,
//   rear near, rear far] · tail: path · mouth: open jaw · eyes: glow | shut · sink: rows hidden
// =============================================================================================
const WOLF = { W: 56, H: 40, GY: 37 }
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
function wolf(s) {
  const { W, H, GY } = WOLF
  const { by = 0, body = [32, 22], chest = [20, 21], head = [12, 14], snout = null, legs = null, tail = [[43, 20], [49, 17], [53, 11]], mouth = false, eyes = "glow", ears = "up", sink = 0, mnd = 0, lean = 0, fx, smear } = s
  const [bx, by0] = body, byy = by0 + by, [cx, cy0] = chest, cyy = cy0 + by, [hx, hy0] = head, hy = hy0 + by
  const sn = snout || [hx - 8, hy + 2]
  const ft = legs || [[14, GY - 1], [19, GY - 1], [38, GY - 1], [43, GY - 1]]
  let b = new Buf(W, H)
  const leg = (sx, sy, [px, py], far, rear) => {
    const l = new Buf(W, H), kx = rear ? (sx + px) / 2 + 2 : (sx + px) / 2 - 0.5, ky = (sy + py) / 2 + (rear ? -1 : 0)
    l.path([[sx, sy], [kx, ky], [px, py - 1]], [rear ? 3 : 2.4, 1.6, 1.3], far ? "v" : "w")
    l.ellipse(px - 1, py - 0.5, 2, 1, far ? "v" : "w")
    if (!far) l.rim("w", "W", "v")
    else l.rim("v", null, "V")
    return l
  }
  // tail and far legs
  const tl = new Buf(W, H)
  tl.path(tail.map(([x, y]) => [x, y + by]), [3, 3.2, 2], "w")
  tone(tl, "w", tail[1][0], tail[1][1] + by, 4, "W", "v", -0.4, 0.4)
  for (const [x, y] of tail.slice(1)) { tl.set(x, y + by - 1, "s"); tl.set(x + 1, y + by - 2, "s") }
  const [ex2, ey2] = tail[tail.length - 1]; tl.set(ex2, ey2 + by, "i"); tl.set(ex2 - 1, ey2 + by - 1, "W")
  b.over(tl)
  b.over(leg(cx + 1, cyy + 3, ft[1], true, false)); b.over(leg(bx + 8, byy + 2, ft[3], true, true))
  // torso
  const bd = new Buf(W, H)
  bd.ellipse(bx, byy, 12, 5.8, "w")
  bd.ellipse(cx, cyy, 7, 6.8, "w")
  bd.limb(cx - 2, cyy - 2, hx + 2, hy + 1, 4.6, 3.6, "w") // neck
  // a fluffy ruff on the chest
  for (const [dx, dy] of [[-6, 2], [-5, 5], [-3, 7]]) bd.disc(cx + dx, cyy + dy, 1.4, "w")
  snowTone(bd, cx, cyy - 2, 10)
  // the grey saddle along the back, frost on its ridge
  fill(bd, (x, y) => (bd.is(x, y, "wWv") && y < byy - 2 + (x - bx) * 0.05 && x > cx - 2 ? (y < byy - 4.5 ? "S" : "s") : null))
  for (let x = cx; x < bx + 11; x += 3) { let top = -1; for (let y = 0; y < H; y++) if (bd.get(x, y) !== ".") { top = y; break } if (top >= 0) { bd.set(x, top, "i"); if (x % 2) bd.set(x + 1, top, "W") } }
  b.over(bd, "v")
  // head: skull, snout, ears
  const hd = new Buf(W, H)
  if (ears !== "back") { hd.poly([[hx + 1, hy - 3], [hx + 3, hy - 9], [hx + 5, hy - 2]], "s"); hd.poly([[hx - 3, hy - 2], [hx - 2, hy - 8], [hx + 1, hy - 3]], "w") }
  else { hd.poly([[hx + 1, hy - 2], [hx + 8, hy - 6], [hx + 5, hy]], "s"); hd.poly([[hx - 2, hy - 3], [hx + 4, hy - 7], [hx + 2, hy - 1]], "w") }
  hd.ellipse(hx, hy, 5.5, 4.5, "w")
  hd.limb(hx - 2, hy + 1, sn[0] + 1, sn[1] - (mouth ? 1 : 0), 3.2, 2, "w") // upper snout
  if (mouth) hd.limb(hx - 2, hy + 3, sn[0] + 2, sn[1] + 3, 2, 1.3, "v") // lower jaw, dropped
  tone(hd, "w", hx - 1, hy - 1, 6, "W", "v", -0.55, 0.45)
  if (ears !== "back") { hd.set(hx - 2, hy - 6, "q"); hd.set(hx + 3, hy - 6, "Q") } // inner ears
  b.over(hd, "v")
  if (mouth) {
    // the open mouth between the jaws, fangs
    b.line(sn[0] + 2, sn[1] + 1, hx - 2, hy + 2, "M"); b.line(sn[0] + 3, sn[1] + 2, hx - 3, hy + 3, "M")
    b.set(sn[0] + 2, sn[1] + 2, "W"); b.set(sn[0] + 5, sn[1] + 1, "W"); b.set(sn[0] + 3, sn[1] + 2, "t")
  } else b.line(sn[0] + 1, sn[1] + 1, hx - 3, hy + 2, "v")
  b.set(sn[0] - 1, sn[1] - 1, "k"); b.set(sn[0], sn[1] - 1, "k"); b.set(sn[0] - 1, sn[1], "K") // nose
  // eyes
  const exn = hx - 2, eyy = hy - 1
  if (eyes === "shut") { b.line(exn - 3, eyy, exn - 2, eyy, "k"); b.line(exn, eyy, exn + 2, eyy - 1, "k") }
  else {
    b.set(exn - 3, eyy, "E"); b.rect(exn, eyy, 2, 1, "E"); b.set(exn, eyy, "e"); b.set(exn, eyy - 1, "K"); b.set(exn + 1, eyy - 1, "K"); b.set(exn - 3, eyy - 1, "K")
  }
  // near legs
  b.over(leg(cx - 2, cyy + 3, ft[0], false, false), "v"); b.over(leg(bx + 5, byy + 2, ft[2], false, true), "v")
  if (lean) b = b.shear(lean, GY)
  if (sink) for (let y = GY - sink; y < H; y++) for (let x = 0; x < W; x++) b.set(x, y, "_")
  b.outline("k")
  if (mnd) mound(b, 28, GY, 18 * mnd, 4.5 * mnd + 1)
  if (smear) for (const [x, y] of smear) { b.set(x, y, "W"); b.set(x + 1, y, "i") }
  if (fx) fx(b)
  return b
}
// lurking: just a snow mound, two eyes glinting in the gap under the drift
function lurk(flash) {
  const { W, H, GY } = WOLF
  const b = new Buf(W, H)
  mound(b, 27, GY, 17, 6)
  // the gap: a dark slit near the top of the mound, eyes in it
  const ex = 20, ey = GY - 5
  b.rect(ex - 2, ey, 9, 2, "n"); b.set(ex - 3, ey + 1, "n"); b.set(ex + 7, ey + 1, "n")
  for (let x = ex - 2; x < ex + 7; x++) b.set(x, ey - 1, "V")
  if (flash) {
    b.rect(ex - 1, ey, 2, 2, "e"); b.rect(ex + 4, ey, 2, 2, "e"); b.set(ex - 1, ey, "W"); b.set(ex + 4, ey, "W")
    for (const [x, y] of [[ex - 3, ey - 3], [ex + 7, ey - 3], [ex + 2, ey - 4], [ex - 5, ey], [ex + 9, ey]]) spark(b, x, y, "E", false)
    b.set(ex - 4, ey - 4, "e"); b.set(ex + 8, ey - 4, "e")
  } else { b.set(ex - 1, ey + 1, "E"); b.set(ex, ey + 1, "E"); b.set(ex + 4, ey + 1, "E"); b.set(ex + 5, ey + 1, "E") }
  // snow blowing off the top
  b.set(36, GY - 9, "W"); b.set(40, GY - 10, "w"); b.set(43, GY - 8, "W")
  return b
}
const W_POSES = {
  idle_0: {},
  idle_1: { by: 1, head: [12, 15], tail: [[43, 20], [49, 18], [54, 13]] },
  // Blizzard Pounce: crouch low ...
  crouch: { by: 4, head: [11, 21], chest: [20, 23], ears: "back", tail: [[43, 21], [49, 22], [54, 20]],
    legs: [[13, 36], [18, 36], [36, 36], [41, 36]] },
  // ... leap (stretched out, off the ground) ...
  leap: { by: -7, body: [33, 22], chest: [21, 21], head: [10, 15], mouth: true, ears: "back", tail: [[44, 20], [50, 18], [55, 17]],
    legs: [[7, 24], [11, 26], [48, 26], [52, 24]], fx: (b) => kick(b, 44, 35, 6, 4) },
  // ... and land, claws first, snow spraying (the hit)
  land: { by: 2, head: [9, 19], snout: [1, 22], chest: [18, 22], mouth: true, tail: [[43, 19], [48, 14], [50, 8]],
    legs: [[8, 36], [13, 36], [38, 36], [44, 36]], fx: (b) => { kick(b, 6, 35, 7, 2); kick(b, 20, 35, 5, 6) } },
  // Frost Fang: pulls back, jaws wide ...
  bite_0: { by: 0, head: [16, 12], chest: [22, 21], body: [34, 22], mouth: true, tail: [[45, 20], [50, 16], [54, 10]] },
  // ... and snaps forward, a cold puff off the fangs (the hit)
  bite_1: { by: 1, head: [8, 16], snout: [0, 19], chest: [17, 21], body: [30, 22], mouth: true, legs: [[10, 36], [15, 36], [36, 36], [41, 36]],
    tail: [[41, 20], [47, 16], [51, 10]], smear: [[1, 12], [3, 10], [0, 26], [3, 28]] },
  hurt: { lean: -0.1, head: [14, 13], eyes: "shut", ears: "back", mouth: true, tail: [[43, 20], [49, 22], [53, 26]],
    fx: (b) => ouch(b, [[3, 6], [6, 3], [1, 10]]) },
  // sinking into the drift
  sink: { by: 3, head: [12, 19], chest: [20, 23], ears: "back", sink: 5, mnd: 1.15, tail: [[43, 22], [49, 24], [53, 24]] },
}
for (const [n, s] of Object.entries(W_POSES)) emit(`wolf_${n}`, wolf(s))
emit("wolf_hidden_0", lurk(false))
emit("wolf_hidden_1", lurk(true))
register("wolf", [WOLF.W, WOLF.H], [28, foot("wolf_idle_0")], [28, WOLF.GY - 14], {
  idle: A(["idle_0", "idle_1"], 420, { loop: true }),
  hide: A(["idle_0", "sink", "hidden_0"], [160, 220, 200], { events: { 2: "hidden" } }),   // health bar hides from 'hidden'
  lurk: A(["hidden_0"], [400], { loop: true }),                                             // whiteout: only the mound and dim eyes
  eyes: A(["hidden_0", "hidden_1"], [120, 360], { events: { 1: "eyes" } }),                 // the tell: the eyes flash before a strike
  emerge: A(["hidden_1", "sink", "idle_0"], [160, 160, 200], { events: { 2: "shown" } }),
  pounce: A(["crouch", "leap", "land", "idle_0"], [380, 180, 240, 200], { impact: [2] }),   // Blizzard Pounce
  pounce_hidden: A(["hidden_1", "leap", "land", "idle_0"], [300, 180, 240, 200], { impact: [2], events: { 1: "shown" } }), // straight out of the drift
  bite: A(["bite_0", "bite_1", "idle_0"], [360, 180, 200], { impact: [1] }),                 // Frost Fang (frostpuff on the impact)
  hurt: A(["hurt"], [320]),
})
strip("se_wolf", [...Object.keys(W_POSES), "hidden_0", "hidden_1"].map((n) => `wolf_${n}`), WOLF.W, WOLF.H, 5)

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
scene("se_lineup", { w: 400, h: 80, bg: BG },
  rect(0, LY0, 400, 10, "#c8d6ea"),
  rect(4, LY0 - 32, 3, 32, "k"),
  stamp("snowpuff_idle_0", 10, LY0 - PUFF.GY), stamp("snowpuff_roll_0", 38, LY0 - PUFF.GY),
  stamp("icebat_hang_0", 68, 2), stamp("icebat_fly_0", 100, 12), stamp("icicle", 90, 46),
  stamp("yeticub_idle_0", 134, LY0 - YETI.GY), stamp("snowball", 152, 30),
  stamp("golem_idle_0", 170, LY0 - GOL.GY), stamp("golem_bare_idle_0", 226, LY0 - GOL.GY),
  stamp("wolf_idle_0", 286, LY0 - WOLF.GY), stamp("wolf_hidden_1", 340, LY0 - WOLF.GY))

sheet("snow-enemies", ["snowpuff_*", "snowball", "snowball_big", "icebat_*", "icicle", "yeticub_*", "golem_*", "iceburst_*", "wolf_*", "frostpuff_*"], { pad: 2 })
console.log("@@ENEMYMETA" + JSON.stringify(META))
