// Red Rumble – Red Rift enemies as pixel-art sprites (docs/rift-plan.md, "Enemies"):
//   Lava Slime (sprite `cindermite`: the Plains slime made of molten rock; a cooled-crust set), Magma Hound
//   (the Plains wolf's body from wolf-body.px.js, black hide, lava cracks, a fire tail), Fissure Worm (basalt-plated worm living in a glowing crack),
//   Ruby Sentinel (tall red-crystal golem, a cracked glowing core) and Rumble Totem (stacked stone heads,
//   glowing red eyes), plus their props (ember, rock, ruby shard, prism beam).
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline.
// ONE view per enemy: three-quarter front, facing screen-LEFT (towards the hero); the runtime mirrors a
// frame when it has to look right. Far limbs are always drawn BEHIND the body, near limbs in front.
// Everything is drawn procedurally from a pose description, so a new frame is one line.
// Build with   node art/build-rift-enemies.mjs   (npm run rift-enemies)
//   -> public/sprites/rift-enemies.png + rift-enemies.json   (runtime: src/zones/sprite-enemy.js)

include("enemy-lib.px.js")
include("wolf-body.px.js")
const { Buf, rad } = globalThis.EL
// sample with rounded coordinates (poses use fractional centres)
const _get = Buf.prototype.get
Buf.prototype.get = function (x, y) { return _get.call(this, Math.round(x), Math.round(y)) }

pal({
  k: "#30160d", // outline (the hero's)
  K: "#47261c", // soft inner outline
  // basalt / cooled lava / black hide: lit edge, light, base, shade, deep, deepest (hue-shifted to violet)
  L: "#ad98a2", s: "#7d6672", S: "#5d4856", x: "#43323f", X: "#2c2030", z: "#1a1220",
  // molten glow: white-hot core, yellow, orange, red-orange, dull red (the cold end of a seam)
  e: "#fff6c0", E: "#ffc640", o: "#ff7d1e", O: "#dc3c16", r: "#8e1c16",
  // ruby crystal: sparkle, highlight, light facet, base, shade, deep, deepest
  W: "#ffffff", i: "#ffc4cc", I: "#f25670", c: "#c81e3e", C: "#8e102e", j: "#560a26", J: "#30061c",
  // totem stone (pale ash, so it stands off the red ground): lit, base, shade, deep, deepest
  g: "#cdbdb0", G: "#a08d88", h: "#72606a", H: "#4c3c4c", q: "#30243a",
  // worm belly: light, base, shade · bone (teeth, mandibles), its shade · maw
  b: "#e8a070", B: "#b85c44", p: "#7a2c34", w: "#f6e8c8", v: "#bfa088", M: "#2c0a14",
  // prism beam: core, light, body
  y: "#fff0f4", Y: "#ff9ab0", u: "#f04a6c",
})

const BG = "#a8452f" // preview background only (the red ground)
const hash = (a, b) => { let t = (a * 374761393 + b * 668265263) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
const dir = (a) => [Math.cos(rad(a)), Math.sin(rad(a))] // screen degrees: 0 right, 90 down, 180 left, 270 up
const fill = (b, fn) => { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const k = fn(x, y); if (k) b.set(x, y, k) } return b }
// light from the top-left: recolour `key` pixels by their place on a disc around (cx, cy)
const tone = (b, key, cx, cy, r, light, dark, lo = -0.45, hi = 0.5) => fill(b, (x, y) => {
  if (b.d[y][x] !== key) return null
  const d = ((x - cx) * 0.6 + (y - cy) * 0.8) / r
  return d < lo ? light : d > hi ? dark : null
})
// rotate a buffer about (cx, cy); positive = clockwise on screen
const rot = (b, cx, cy, deg) => {
  if (!deg) return b
  const o = new Buf(b.w, b.h), c = Math.cos(rad(deg)), s = Math.sin(rad(deg))
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const k = _get.call(b, Math.round(cx + (x - cx) * c + (y - cy) * s), Math.round(cy - (x - cx) * s + (y - cy) * c))
    if (k !== ".") o.d[y][x] = k
  }
  return o
}
const rotP = (x, y, cx, cy, deg) => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c] }
const cut = (b, gy) => { for (let y = Math.max(0, gy); y < b.h; y++) for (let x = 0; x < b.w; x++) b.d[y][x] = "."; return b }
// a jagged polyline as a list of pixels
const trace = (pts) => {
  const t = new Buf(96, 96), out = []
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i].map(Math.round), [x1, y1] = pts[i + 1].map(Math.round)
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
    for (let j = i ? 1 : 0; j <= n; j++) out.push([Math.round(x0 + ((x1 - x0) * j) / n), Math.round(y0 + ((y1 - y0) * j) / n)])
  }
  return out
}
// the molten ramp: heat 0 (dull red) .. 4 (white-hot)
const HOT = ["r", "O", "o", "E", "e"]
const hot = (h) => HOT[Math.max(0, Math.min(4, Math.round(h)))]
// sparks: single hot pixels flying off
const sparks = (b, pts, k = "E") => { for (const [x, y, kk] of pts) if (b.get(x, y) === ".") b.set(x, y, kk || k) }
// a hurt splash: little white-hot stars
const ouch = (b, pts) => { for (const [x, y] of pts) { b.set(x, y, "e"); b.set(x + 1, y, "E") } }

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
// poses are written in a creature's own coordinates; its cell adds a margin (ox, oy) round them. `view` lets
// a pose's fx keep drawing in pose coordinates
const view = (b, ox, oy) => ({ w: b.w, h: b.h, set: (x, y, k) => b.set(x + ox, y + oy, k), get: (x, y) => b.get(x + ox, y + oy) })
const BUFS = {}
const emit = (name, b) => {
  BUFS[name] = b
  // art cut off by its cell is a bug: only outline pixels may sit on the cell's edge (the beam is open-ended on purpose)
  const cutOff = []
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if ((x === 0 || y === 0 || x === b.w - 1 || y === b.h - 1) && !".kr".includes(b.d[y][x])) cutOff.push(x + "," + y)
  if (cutOff.length && !name.startsWith("prismbeam")) console.log(`!! ${name} is cut off by its cell at ${cutOff.slice(0, 6).join(" ")}`)
  sprite(name, { w: b.w, h: b.h }, b.str())
}
const foot = (name) => BUFS[name].bounds()[3] + 1 // the row just under the outline: where the sprite stands
const strip = (name, list, w, h, cols = list.length) => sprite(name, { w: w * cols, h: h * Math.ceil(list.length / cols) },
  rect(0, 0, w * cols, h * Math.ceil(list.length / cols), BG), ...list.map((n, i) => stamp(n, (i % cols) * w, Math.floor(i / cols) * h)))

// =============================================================================================
// LAVA SLIME (sprite name: cindermite) – the Plains slime made of molten rock: the same jelly dome, no
// face, the same squash and stretch and idle wobble (plains-enemies.px.js, drawSlime). An orange body with
// a dark-red rim, yellow and white-hot spots, a wisp of smoke with an ember where the slime has its leaf
// sprout, lava dripping into a little puddle.
// The HARD set (frames hard_*) is its armour gimmick: the COOLED CRUST, a dark grey-black skin over the
// slime with glowing cracks and lava showing under its edge.
//   w, h: body size in px · skew: the top leans this many px (- = towards the hero, screen-left) · dx
//   sway: smoke variant · drops: flying droplets [[dx, dy], ...] from the body centre · glow: 1 | 2 (hotter)
//   hard: crusted · seam: crack width (1 thin, 2 wide: still cooling) · bud: a blob swelling on top ·
//   vent: the top burst open · shards: crust bits flying [[dx, dy], ...] · patch: bits of crust still on
// =============================================================================================
const LSL = { W: 44, H: 34, GY: 30, CX: 22 }
const lerp = (a, b, t) => a + (b - a) * t
// the cracks of the crust, in body coordinates: u -1 (left) .. 1 (right), t 0 (ground) .. 1 (top)
const LSL_CRACKS = [
  [[-0.1, 0.97], [0.12, 0.74], [-0.02, 0.56], [0.2, 0.4], [0.05, 0.2], [0.22, 0.04]],
  [[-0.02, 0.56], [-0.34, 0.5], [-0.52, 0.3], [-0.74, 0.22]],
  [[0.2, 0.4], [0.5, 0.46], [0.7, 0.3]],
  [[-0.62, 0.74], [-0.42, 0.66]],
]
function lslime(s) {
  const { W, H, GY } = LSL
  const { w, h, skew = 0, dx = 0, sway = 0, drops = [], glow = 1, hard = false, seam = 1, bud = 0, vent = false, shards = [], patch = false, drip = 0, fx } = s
  const CX = LSL.CX + dx
  const b = new Buf(W, H)
  const [kd, kb, kl] = hard ? ["z", "X", "x"] : ["O", "o", "E"]
  const rowOf = (j) => {
    const t = (j + 0.5) / h
    let f = Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.4)))
    if (j === 0) f *= 0.88 // the underside tucks in
    else if (j === 1) f *= 0.96
    const hw = Math.max(1, Math.round((w / 2) * f))
    const sh = Math.round(skew * t * t)
    return [CX - hw + sh, CX + hw - 1 + sh]
  }
  const at = (u, t) => { const j = Math.max(0, Math.min(h - 1, Math.round(t * h - 0.5))), [x0, x1] = rowOf(j); return [Math.round(lerp(x0, x1, (u + 1) / 2)), GY - j] }
  for (let j = 0; j < h; j++) {
    const [x0, x1] = rowOf(j), t = (j + 0.5) / h
    for (let x = x0; x <= x1; x++) {
      const u = x1 > x0 ? ((x - x0) / (x1 - x0)) * 2 - 1 : 0
      const d = u * 0.62 - (t - 0.5) * 1.0
      let k = d > 0.52 ? kd : d < (glow > 1 && !hard ? -0.3 : -0.6) ? kl : kb
      if (j === 0) k = hard ? "O" : "r"                       // crust: the lava shows under its edge · slime: the dark-red rim
      else if (!hard && x === x1 && k === kd) k = "r"
      // light coming through the jelly: a bright rim low on the shadow side
      if (!hard && k === kd && x === x1 - 1 && j >= 2 && t < 0.5) k = kb
      b.set(x, GY - j, k)
    }
  }
  const jg = Math.round(h * 0.68)
  const [gx0, gx1] = rowOf(jg)
  const gx = Math.round(lerp(gx0, gx1, 0.24)), gy = GY - jg
  if (hard) {
    // a matte sheen on the crust, a lit top-left edge
    b.set(gx, gy, "S"); b.set(gx + 1, gy, "S"); b.set(gx + 1, gy - 1, "s")
    for (let j = Math.round(h * 0.55); j < h; j++) { const [x0] = rowOf(j); if (b.get(x0, GY - j) === "x") b.set(x0, GY - j, "S") }
    // the cracks: white-hot where they are wide, dull red at their ends
    for (const line of LSL_CRACKS) {
      const px = trace(line.map(([u, t]) => at(u, t)))
      px.forEach(([x, y], i) => {
        if (b.get(x, y) === ".") return
        const end = Math.min(i, px.length - 1 - i)
        b.set(x, y, hot(glow + (seam > 1 ? 2 : 1) - (end < 1 ? 2 : end < 2 ? 1 : 0)))
        if (seam > 1) for (const ax of [-1, 1]) if ("zXx".includes(b.get(x + ax, y)) && y < GY) b.set(x + ax, y, end < 1 ? "O" : "o")
      })
    }
  } else {
    // gloss: a slanted white-hot glint on the top-left, and a dot below it
    b.set(gx, gy, "e"); b.set(gx + 1, gy, "e"); b.set(gx + 1, gy - 1, "e"); b.set(gx + 2, gy - 1, "e")
    if (h >= 11) { b.set(gx - 1, gy + 2, "e"); b.set(gx - 2, gy + 4, "E") }
    // two hot spots inside (the slime's bubbles)
    const hs = (u, t) => { const [x, y] = at(u, t); b.set(x, y, "e"); if (b.get(x + 1, y) === "o") b.set(x + 1, y, "E") }
    hs(0.24, 0.3)
    if (h >= 12) hs(0.44, 0.52)
    // a drip running down the flank
    if (h >= 12) { const [x, y] = at(-0.5, 0.42 - drip * 0.14); if (b.get(x, y) === "o") { b.set(x, y, "E"); if (b.get(x, y + 1) === "o") b.set(x, y + 1, "E") } }
    // bits of crust that have not fallen off yet
    if (patch) for (const [u, t] of [[0.5, 0.3], [0.62, 0.36], [0.56, 0.2], [-0.5, 0.16], [-0.38, 0.1], [0.05, 0.84]]) { const [x, y] = at(u, t); b.set(x, y, "X"); b.set(x + 1, y, "x") }
  }
  // the puddle it drips into, at the foot of the dome
  if (!hard) { const [x0, x1] = rowOf(0); if (drip) { b.set(x1 + 1, GY, "O"); b.set(x1 + 2, GY, "r") } else { b.set(x0 - 1, GY, "O"); b.set(x0 - 2, GY, "O"); b.set(x0 - 3, GY, "r") } }
  // top of the dome: a blob of lava swelling (the spit charging), or burst open (the spit leaving)
  const sx = CX + Math.round(skew), y0 = GY - h
  if (bud) { b.disc(sx, y0 + 1 - bud * 0.5, bud, "E"); b.set(sx - 1, y0 + 1 - bud, "e"); b.set(sx, y0 + 1 - bud, "e"); b.set(sx + Math.round(bud), y0 + 1, "o") }
  if (vent) { for (const x of [-2, -1, 0, 1]) b.set(sx + x, y0 + 1, "e"); b.set(sx - 1, y0 + 2, "E"); b.set(sx, y0 + 2, "E"); b.set(sx - 3, y0 + 1, "E"); b.set(sx + 2, y0 + 1, "E") }
  for (const [ddx, ddy] of drops) {
    const x = CX + ddx, y = GY - Math.round(h / 2) + ddy
    b.set(x, y, "o"); b.set(x + 1, y, "O"); b.set(x, y - 1, "E")
  }
  for (const [ddx, ddy] of shards) { const x = CX + ddx, y = GY - Math.round(h / 2) + ddy; b.set(x, y, "x"); b.set(x + 1, y, "X"); b.set(x, y + 1, "X"); b.set(x + 1, y + 1, "z"); if ((ddx + ddy) & 1) b.set(x - 1, y, "S") }
  b.outline("k")
  // smoke: a thin wisp curling up from the top with an ember riding it (where the Plains slime has its sprout)
  if (!bud && !vent) {
    const wisp = [
      [[0, -1, "S"], [0, -2, "s"], [1, -3, "s"], [1, -4, "L"], [0, -5, "L"], [2, -6, "E"]],
      [[0, -1, "S"], [-1, -2, "s"], [-1, -3, "s"], [0, -4, "L"], [1, -5, "L"], [-2, -5, "E"]],
      [[0, -1, "S"], [1, -2, "s"], [0, -3, "s"], [-1, -4, "L"], [-1, -5, "L"], [1, -6, "o"]],
    ][sway]
    for (const [x, y, k] of hard ? wisp.slice(0, 4) : wisp) if (b.get(sx + x, y0 + y) === ".") b.set(sx + x, y0 + y, k)
  }
  if (fx) fx(b, sx, y0)
  return b
}
const LSL_POSES = {
  idle_0: { w: 24, h: 16 },
  idle_1: { w: 25, h: 15, sway: 1, drip: 1 },
  idle_2: { w: 26, h: 14, sway: 1, drip: 1 },
  // Ember Spit: squashes down, a blob of lava swelling on top ...
  spit_0: { w: 30, h: 10, bud: 2.6, glow: 2, fx: (b, sx, y0) => sparks(b, [[sx - 5, y0 - 3], [sx + 5, y0 - 4, "o"]]) },
  // ... and springs up tall, flinging it from the top (the ember leaves here, point 'mouth')
  spit_1: { w: 19, h: 21, skew: -3, vent: true, fx: (b, sx, y0) => sparks(b, [[sx - 4, y0 - 1, "e"], [sx - 6, y0 + 1, "E"], [sx + 3, y0 - 1, "o"], [sx - 2, y0 - 3, "o"], [sx + 1, y0 - 3, "E"]]) },
  // Body Slam: leans back, bunched up ...
  bash_0: { w: 26, h: 15, skew: 6, dx: 2, sway: 2, glow: 2 },
  // ... and throws itself forward, flat out, lava splashing (the hit)
  bash_1: { w: 30, h: 13, skew: -8, dx: -3, sway: 2, glow: 2, drops: [[-15, 2], [-14, -6], [18, 3]] },
  hurt: { w: 27, h: 12, skew: 5, sway: 1, drops: [[-17, -5], [-13, -10], [16, -8]], fx: (b) => ouch(b, [[5, 12], [9, 8]]) },
}
for (const [n, s] of Object.entries(LSL_POSES)) { emit(`cindermite_${n}`, lslime(s)); emit(`cindermite_hard_${n}`, lslime({ ...s, hard: true, drops: n === "hurt" ? [] : s.drops })) }
// hardening: the skin cools and crusts over, the cracks still wide and bright · softening (a PERFECT hit):
// the crust cracks off in shards
emit("cindermite_harden", lslime({ w: 25, h: 15, hard: true, seam: 2, glow: 2, sway: 2 }))
emit("cindermite_crack", lslime({ w: 27, h: 14, skew: 3, glow: 2, patch: true, sway: 1,
  shards: [[-18, -8], [-13, -14], [-4, -15], [8, -15], [16, -10], [19, -2], [-20, 1]], fx: (b, sx, y0) => sparks(b, [[sx - 8, y0 - 2, "e"], [sx + 10, y0 + 1, "E"], [sx + 2, y0 - 6, "o"]]) }))
{
  const set = (p) => ({
    [`idle${p && "_hard"}`]: A([`${p}idle_0`, `${p}idle_1`, `${p}idle_2`, `${p}idle_1`], [320, 180, 320, 180], { loop: true }),     // the Plains slime's wobble
    [`spit${p && "_hard"}`]: A([`${p}spit_0`, `${p}spit_1`, `${p}idle_0`], [340, 160, 180], { impact: [1] }), // Ember Spit: the ember prop leaves on the impact (point 'mouth')
    [`bash${p && "_hard"}`]: A([`${p}bash_0`, `${p}bash_1`, `${p}idle_0`], [320, 170, 200], { impact: [1] }),                      // Body Slam
    [`hurt${p && "_hard"}`]: A([`${p}hurt`], [320]),
  })
  const mouth = [LSL.CX + LSL_POSES.spit_1.skew - 1, LSL.GY - LSL_POSES.spit_1.h - 1] // the top of the stretched dome
  register("cindermite", [LSL.W, LSL.H], [LSL.CX, foot("cindermite_idle_0")], [LSL.CX, LSL.GY - 5], {
    ...set(""), ...set("hard_"),
    harden: A(["idle_1", "harden", "hard_idle_0"], [120, 160, 200], { events: { 2: "hard" } }), // +armour: the skin crusts over
    soften: A(["hard_hurt", "crack", "hurt"], [140, 180, 220], { events: { 1: "soft" } }),      // PERFECT hit: the crust cracks off
  }, { points: Object.fromEntries(["spit_1", "hard_spit_1"].map((f) => [f, { mouth }])) })
}
strip("re_cindermite", [...Object.keys(LSL_POSES).map((n) => `cindermite_${n}`), "cindermite_harden", "cindermite_crack", ...Object.keys(LSL_POSES).map((n) => `cindermite_hard_${n}`)], LSL.W, LSL.H, 6)

// the ember (prop): a spat gobbet of fire flying LEFT, its flame trailing right. 2 frames, anchor = the core
function ember(f) {
  const b = new Buf(16, 9), cx = 4, cy = 4
  b.poly([[cx, cy - 3], [cx + (f ? 9 : 7), cy + (f ? -1 : 1)], [cx, cy + 3]], "O")
  b.disc(cx, cy, 3, "O")
  b.poly([[cx, cy - 2], [cx + (f ? 5 : 6), cy + (f ? 1 : -1)], [cx, cy + 2]], "o")
  b.disc(cx, cy, 2.2, "o")
  b.disc(cx - 0.3, cy, 1.4, "E"); b.set(cx, cy, "e"); b.set(cx - 1, cy, "e"); b.set(cx + 2, cy, "E")
  b.outline("r")
  b.set(cx + (f ? 8 : 9), cy + (f ? 3 : -3), "o"); b.set(cx + (f ? 10 : 9), cy + (f ? -3 : 2), "O")
  return b
}
for (const f of [0, 1]) emit(`ember_${f}`, ember(f))
register("ember", [16, 9], [4, 4], [4, 4], { fly: A(["0", "1"], 80, { loop: true }) })

// =============================================================================================
// MAGMA HOUND – the Plains wolf turned to cooled lava: the SAME body, skeleton, heads and poses
// (wolf-body.px.js), a black hide, lava showing through cracks along the spine and down the shoulder,
// flank and haunch, a furnace of a mouth, embers between the toes. The tail is the wolf's tail (same
// place, same size) burning as a living flame.
//   pose: a wolf-body pose · glow: 0 dim .. 2 blazing · tf: flame flicker frame · trail: speed lines
//   [x, y, length] · fx(b, geom)   (all in cell pixels)
// =============================================================================================
const WB = globalThis.WOLFBODY
const HND = { W: WB.W, H: WB.H, GY: WB.OY + WB.GY + 1 } // GY: the row under the soles (where the outline runs)
// Plains wolf keys -> this palette (see wolf-body.px.js)
const HND_MAP = {
  any: { K: "z", l: "S", f: "x", F: "X", D: "z", c: "x", C: "X", w: "w", R: "O", r: "E",
    "@eye": "e", "@pupil": "E", "@nose": "z", "@gap": "O" },
  farHind: { F: "X", D: "z", C: "X" }, farFront: { F: "X", D: "z", C: "X" },
  head: { c: "X", C: "z" },
}
function hound(s) {
  const { W, H } = HND
  const { glow = 1, tf = 0 } = s
  const res = WB.build(s.pose), g = res.geom, own = res.own, T = res.layers.torso, TL = res.layers.tail
  const b = WB.paint(res, HND_MAP)
  const tor = (x, y) => own[y]?.[x] === "torso"
  // ---- lava cracks: one jagged seam all along the spine, branches down the shoulder, flank and haunch
  const [cx] = g.ch, [qx] = g.hp, nx = g.neck[0]
  const top = []
  for (let x = 0; x < W; x++) { top[x] = -1; for (let y = 0; y < H; y++) if (T.d[y][x] !== ".") { top[x] = y; break } }
  for (let x = cx - 1; x <= qx + 3; x++) if (top[x] >= 0) { const y = top[x] + 1 + (hash(x - cx, 3) < 0.35 ? 1 : 0); if (tor(x, y)) b.d[y][x] = hot(glow + 1 + ((x - cx) % 3 === 0 ? 1 : 0)) }
  for (const [x0, len, sl] of [[cx + 2, 6, -1], [cx + 9, 4, 1], [qx - 7, 4, -1], [qx + 1, 6, 1]]) {
    let x = x0, y = top[x] + 2
    for (let i = 0; i < len; i++) { if (tor(x, y)) b.d[y][x] = hot(glow + 1 - Math.floor((i * 2.4) / len)); y++; if (i % 2 === 0) x += sl }
  }
  // a crack down the nape
  for (let i = 0; i < 4; i++) { const x = Math.round(nx + 2 + i * 1.6), y = top[x] + 1; if (x < cx - 1 && tor(x, y)) b.d[y][x] = hot(glow + (i % 2)) }
  // ---- the eye's glow on the cheek, embers between the toes of the near paws
  for (let y = 0; y < H - 1; y++) for (let x = 1; x < W; x++) if (res.tag[y][x] === "eye") { if (own[y + 1][x] === "head") b.d[y + 1][x] = "O"; if (own[y][x - 1] === "head") b.d[y][x - 1] = "o" }
  for (const [k, part] of [["fn", "nearFront"], ["hn", "nearHind"]]) { const [x, y] = g.paws[k]; if (own[y]?.[x - 2] === part) b.d[y][x - 2] = glow > 1 ? "E" : "o" }
  // ---- the fire tail: the wolf's tail, burning. Dark-red skin, orange body, yellow heart
  const depth = (x, y) => { for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.abs(dx) + Math.abs(dy) <= r && TL.get(x + dx, y + dy) === ".") return r; return 4 }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (own[y][x] === "tail") { const d = depth(x, y); b.d[y][x] = d === 1 ? "O" : d === 2 ? "o" : "E" }
    else if (b.d[y][x] === "k" && !own[y][x]) { // the outline round the flame is dull red, not brown
      let t = 0, o = 0
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = own[y + ay]?.[x + ax]; if (n === "tail") t++; else if (n) o++ }
      if (t && !o) b.d[y][x] = "r"
    }
  }
  if (glow > 1) { const [x, y] = g.tail[1]; if (own[y][x] === "tail") { b.d[y][x] = "e"; if (own[y][x - 1] === "tail") b.d[y][x - 1] = "e" } }
  // tongues licking off the upper side, loose sparks off the tip (they flicker with tf)
  for (let i = 0; i < 2; i++) {
    const [ax, ay] = g.tail[i], [bx, by] = g.tail[i + 1], t = (i + tf) % 2 ? 0.3 : 0.7, mx = Math.round(ax + (bx - ax) * t)
    let y = 0; while (y < H && TL.d[y][mx] === ".") y++
    if (y < H && b.d[y - 1]?.[mx] === "r") { b.d[y - 1][mx] = "O"; if (b.get(mx, y - 2) === ".") b.set(mx, y - 2, "O"); if (b.get(mx + 1, y - 2) === ".") b.set(mx + 1, y - 2, "r"); if (b.get(mx + 1, y - 3) === ".") b.set(mx + 1, y - 3, "o") }
  }
  { const [tx, ty] = g.tail[2]; for (const [dx, dy, k] of tf ? [[3, -4, "o"], [0, -6, "E"]] : [[2, -3, "o"], [4, -6, "E"]]) if (b.get(tx + dx, ty + dy) === ".") b.set(tx + dx, ty + dy, k) }
  if (s.trail) for (const [x, y, n] of s.trail) for (let i = 0; i < n; i++) if (b.get(x + i, y) === ".") b.set(x + i, y, i < n * 0.3 ? "E" : i < n * 0.7 ? "o" : "O")
  if (s.fx) s.fx(b, g)
  return b
}
// every frame is a Plains-wolf pose; the gallop frames are made with the same solver
const HP = WB.POSES
const HGY = WB.GY // the sole row, in pose coordinates
const H_POSES = {
  idle_0: { pose: HP.idle_0 },
  idle_1: { pose: HP.idle_1, tf: 1 },
  // Lava Bite: rocks back, head high, the furnace of its mouth wide open ...
  bite_0: { pose: HP.bite_0, glow: 2 },
  // ... and snaps shut at the end of a long low lunge (the hit)
  bite_1: { pose: HP.bite_1, glow: 2, tf: 1,
    fx: (b, g) => { const [x, y] = [g.head[0] + 1, g.head[1] + 8]; for (const [dx, dy] of [[0, -5], [2, -7], [-1, 5], [2, 7]]) { b.set(x + dx, y + dy, "e"); b.set(x + dx + 1, y + dy, "E"); b.set(x + dx + 2, y + dy, "o") } } },
  // Flame Rush: drops into the stalking crouch, every crack blazing ...
  crouch: { pose: HP.crouch, glow: 2, fx: (b, g) => sparks(b, [[g.ch[0] + 8, g.ch[1] - 11], [g.hp[0] - 4, g.hp[1] - 10, "o"], [g.ch[0] + 2, g.ch[1] - 10, "o"]]) },
  // ... the dash, flat out: the wolf's leap, low over the ground (loop dash_0 / dash_1 while it travels) ...
  dash_0: { pose: WB.shift(HP.leap, 0, 4), glow: 2, tf: 0, trail: [[66, 24, 11], [69, 33, 9], [62, 19, 9]] },
  // ... and gathered: the back bunched, the paws swept together under the belly
  dash_1: { pose: {
      ch: [22, 23], hp: [42, 21], head: [-1, 10, "open"],
      fn: [[22, 24], [31, 37], [27, 34]], ff: [[25, 23], [35, 35], [31, 32]],
      hn: [[43, 22], [30, 38], [36, 33]], hf: [[45, 21], [26, 36], [32, 31]],
      tail: [[47, 19], [54, 18], [61, 20]],
    }, glow: 2, tf: 1, trail: [[66, 21, 11], [68, 30, 9], [60, 16, 9]] },
  // the skid at the end of the rush: the wolf's landing, braced on the forelegs, sparks off the ground (the hit)
  skid: { pose: HP.land, glow: 2, tf: 1,
    fx: (b, g) => { const [fx, fy] = g.paws.fn, [hx] = g.paws.hn; sparks(b, [[fx - 6, fy - 1, "e"], [fx - 4, fy - 3, "E"], [fx - 8, fy - 4, "o"], [fx - 9, fy, "o"], [hx + 7, fy - 1, "o"], [hx + 9, fy - 3, "E"]]) } },
  hurt: { pose: HP.hurt, glow: 0, fx: (b, g) => ouch(b, [[g.head[0] - 4, g.head[1] + 2], [g.head[0] - 1, g.head[1] - 2], [g.head[0] - 6, g.head[1] + 6]]) },
}
// locomotion, in place (the game moves the sprite): the shared 6-frame walk and 4-frame gallop, the
// tail flame flickering every frame. (dash_* stays the blazing Flame Rush; run is the plain gallop.)
const H_WALK = [0, 1, 2, 3, 4, 5].map((i) => `walk_${i}`), H_RUN = [0, 1, 2, 3].map((i) => `run_${i}`)
H_WALK.forEach((n, i) => { H_POSES[n] = { pose: HP[n], tf: i % 2 } })
H_RUN.forEach((n, i) => { H_POSES[n] = { pose: HP[n], glow: 2, tf: i % 2 } })
for (const [n, s] of Object.entries(H_POSES)) emit(`hound_${n}`, hound(s))
register("hound", [HND.W, HND.H], [...WB.ANCHOR], [WB.ANCHOR[0], HND.GY - 17], {
  idle: A(["idle_0", "idle_1"], 300, { loop: true }),
  bite: A(["bite_0", "bite_1", "idle_0"], [340, 170, 200], { impact: [1] }),                               // Lava Bite
  crouch: A(["idle_1", "crouch"], [120, 300]),                                                            // Flame Rush wind-up (holds the crouch)
  dash: A(["dash_0", "dash_1"], 70, { loop: true }),                                                      // loop while it crosses the arena
  rush: A(["crouch", "dash_0", "dash_1", "dash_0", "skid", "idle_0"], [300, 60, 60, 60, 220, 180], { impact: [4], events: { 1: "go" } }), // the whole rush in place
  skid: A(["skid", "idle_0"], [220, 180], { impact: [0] }),                                               // the end of a travelled dash
  hurt: A(["hurt"], [320]),
  walk: A(H_WALK, 100, { loop: true }),                                                                   // entrances, closing in
  run: A(H_RUN, 80, { loop: true }),                                                                      // fast moves without the Flame Rush trails
})
strip("re_hound_walk", H_WALK.map((n) => `hound_${n}`), HND.W, HND.H, 6)
strip("re_hound_run", H_RUN.map((n) => `hound_${n}`), HND.W, HND.H, 4)
strip("re_hound", Object.keys(H_POSES).map((n) => `hound_${n}`), HND.W, HND.H, 3)

// loose rock chunks thrown up (drawn before the outline so each gets its own)
const chunk = (b, x, y, r) => { const c = new Buf(b.w, b.h); c.disc(x, y, r, "x"); if (r > 1.4) c.set(x + r, y - 1, "x"); tone(c, "x", x, y, r, "S", "X", -0.3, 0.3); b.over(c) }

// =============================================================================================
// FISSURE WORM – a huge worm armoured in overlapping basalt plates, a soft ringed belly on the hero's
// side, a round maw full of bone teeth over a molten throat. It lives in a glowing crack in the ground:
// the crack is part of every frame (ANCHOR = the middle of the crack), the worm rises out of it.
//   spine: control points from the crack up to the head (null = hidden) · face: the way the maw points
//   (screen degrees) · mouth: 0 shut .. 1 wide · heat: crack / throat glow 0..4 · open: crack width
// =============================================================================================
const WRM = { W: 68, H: 80, GY: 72, CX: 34 }
function fissure(cx, gy, w, open, heat) {
  const { W, H } = WRM, c = new Buf(W, H)
  const shape = (sw, so) => [[-1, 0], [-0.62, -0.55], [-0.3, -1], [0.08, -0.6], [0.45, -1], [0.8, -0.4], [1, 0.1], [0.55, 0.75], [0.15, 1], [-0.35, 0.65], [-0.7, 0.8]].map(([x, y]) => [cx + x * w * sw, gy + y * open * so])
  c.poly(shape(1, 1), "M")
  if (open >= 2) { const g = new Buf(W, H); g.poly(shape(0.8, 0.62), hot(heat - 1)); if (open >= 3) g.poly(shape(0.5, 0.3), hot(heat)); if (open >= 4.5) g.poly(shape(0.25, 0.12), hot(heat + 1)); c.over(g) }
  else for (let x = -w * 0.6; x < w * 0.6; x += 3) c.set(cx + x, gy, hot(heat - 1))
  // hairline cracks running on from both ends, heat glinting in them
  for (const [pts, n] of [[[[cx - w, gy], [cx - w - 3, gy - 1], [cx - w - 6, gy + 1]], 0], [[[cx + w, gy], [cx + w + 4, gy - 1], [cx + w + 6, gy - 2]], 1], [[[cx + w * 0.45, gy - open], [cx + w * 0.55, gy - open - 2]], 2]])
    trace(pts).forEach(([x, y], i) => c.set(x, y, i % 3 === 1 + (n & 1) ? hot(heat - 2) : "M"))
  c.outline("k")
  return c
}
function worm(s) {
  const { W, H, GY, CX } = WRM
  const { spine = null, face = 200, mouth = 0, heat = 1, open = 3, cw = 15, rocks = [], rays = 0, fx } = s
  const b = new Buf(W, H), gy = GY - 3
  const cr = fissure(CX, gy, cw, open, heat)
  b.over(cr)
  let mouthAt = null
  if (spine) {
    // smooth the control points (Chaikin), then walk the curve placing a segment every few pixels
    let pts = spine.map(([x, y]) => [x, gy + y])
    for (let it = 0; it < 3; it++) { const o = [pts[0]]; for (let i = 0; i + 1 < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; o.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]) } o.push(pts[pts.length - 1]); pts = o }
    const segs = []; let total = 0
    for (let i = 0; i + 1 < pts.length; i++) total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
    const step = 4.4; let next = 0, walked = 0
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay)
      while (next <= walked + L) { const t = (next - walked) / (L || 1); segs.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, tx: (bx - ax) / (L || 1), ty: (by - ay) / (L || 1), u: next / total }); next += step }
      walked += L
    }
    const wb = new Buf(W, H), HR = 9.6
    const [fxd, fyd] = dir(face)
    segs.forEach((sg, n) => {
      const last = n === segs.length - 1
      // thick at the root, a slimmer neck, a heavy head
      const r = last ? HR : 10.4 - 2.2 * Math.sin(Math.min(1, sg.u * 1.15) * Math.PI * 0.5) + (n === segs.length - 2 ? 0.6 : 0)
      // the belly faces the hero: the side normal that points left
      let nx = -sg.ty, ny = sg.tx; if (nx > 0 || (nx === 0 && ny < 0)) { nx = -nx; ny = -ny }
      const g = new Buf(W, H)
      g.disc(sg.x, sg.y, r, "x")
      // a horn plate on the back of every other segment
      if (n % 2 === 1 && !last) g.poly([[sg.x - nx * (r - 1) - sg.tx * 2, sg.y - ny * (r - 1) - sg.ty * 2], [sg.x - nx * (r + 3.2) - sg.tx * 2.5, sg.y - ny * (r + 3.2) - sg.ty * 2.5], [sg.x - nx * (r - 1) + sg.tx * 2, sg.y - ny * (r - 1) + sg.ty * 2]], "x")
      fill(g, (x, y) => {
        if (g.d[y][x] === ".") return null
        const px = x - sg.x, py = y - sg.y, d = (px * nx + py * ny) / r, t = (px * sg.tx + py * sg.ty) / r, lit = (px * 0.6 + py * 0.8) / r
        if (Math.hypot(px, py) > r + 0.6) return lit < 0 ? "S" : "X" // the horn
        if (d > 0.12) { // belly rings: a dark groove at the tail end of each, heat showing in the groove
          if (t < -0.55) return d > 0.5 && (x + y) % 3 === 0 ? hot(heat) : "p"
          return d > 0.78 || lit < -0.5 ? "w" : lit > 0.45 ? "B" : "v"
        }
        if (d > -0.02) return "z" // where plate meets belly
        if (t < -0.62) return d < -0.35 && d > -0.6 ? hot(heat - 1) : "z" // the plate's lower edge overlaps the one below
        if (t > 0.5 && lit < 0.2) return "s"
        return lit < -0.35 ? "S" : lit > 0.5 || d < -0.8 ? "X" : "x"
      })
      wb.over(g)
    })
    // ---- the head: armoured, ember pits for eyes, the maw at the front
    const hd = segs[segs.length - 1], r = HR, mx = hd.x + fxd * 5, my = hd.y + fyd * 5
    const px = -fyd, py = fxd
    if (mouth > 0) {
      const ru = r * (0.72 + 0.2 * mouth), rv = r * (0.42 + 0.3 * mouth)
      for (let y = Math.floor(my - r - 2); y <= my + r + 2; y++) for (let x = Math.floor(mx - r - 2); x <= mx + r + 2; x++) {
        const qx = x - mx, qy = y - my, u = (qx * px + qy * py) / ru, v = (qx * fxd + qy * fyd) / rv, rho = Math.hypot(u, v)
        if (rho > 1.08) continue
        const ang = Math.atan2(v, u), tooth = Math.cos(ang * 5 + 0.6) > 0.25
        let k
        if (rho > 0.84) k = "p"                                          // the lip
        else if (rho > 0.52) k = tooth ? (rho > 0.68 ? "w" : "v") : "M"  // a ring of teeth
        else if (rho > 0.32) k = hot(heat - 1)
        else k = hot(heat + 1)
        wb.set(x, y, k)
      }
      // bone mandibles hooking forward round the maw
      for (const sd of [-1, 1]) { const bx0 = mx + px * sd * ru * 0.95, by0 = my + py * sd * ru * 0.95; wb.line(bx0, by0, bx0 + fxd * 3, by0 + fyd * 3, "w"); wb.set(bx0 + fxd * 4 - px * sd, by0 + fyd * 4 - py * sd, "v") }
    } else {
      // shut: the jaw plates meet in a beak, a hot seam where they close
      const bk = new Buf(W, H)
      bk.poly([[hd.x + px * 6, hd.y + py * 6], [hd.x + fxd * 11, hd.y + fyd * 11], [hd.x - px * 6, hd.y - py * 6]], "x")
      fill(bk, (x, y) => { if (bk.d[y][x] === ".") return null; const l = ((x - hd.x) * 0.6 + (y - hd.y) * 0.8) / r; return l < -0.3 ? "S" : l > 0.45 ? "X" : "x" })
      wb.over(bk)
      trace([[hd.x + fxd * 11, hd.y + fyd * 11], [hd.x + fxd * 6 + px, hd.y + fyd * 6 + py], [hd.x + fxd * 2 - px, hd.y + fyd * 2 - py]]).forEach(([x, y], i) => wb.set(x, y, hot(heat + (i % 2))))
      wb.line(hd.x + fxd * 9 + px * 3, hd.y + fyd * 9 + py * 3, hd.x + fxd * 12 + px * 2, hd.y + fyd * 12 + py * 2, "w")
      wb.line(hd.x + fxd * 9 - px * 3, hd.y + fyd * 9 - py * 3, hd.x + fxd * 12 - px * 2, hd.y + fyd * 12 - py * 2, "v")
    }
    // ember pits on the crown of the head (the nearest thing it has to eyes)
    const sd = px * -0.6 + py * -0.8 > 0 ? 1 : -1
    for (const [a, d] of [[1.5, 2.4], [3.2, 4.4], [-0.4, 4.2]]) { const ex = hd.x - fxd * a + px * sd * d, ey = hd.y - fyd * a + py * sd * d; if (wb.is(ex, ey, "xSXs")) { wb.set(ex, ey, heat > 2 ? "e" : "E"); wb.set(ex + 1, ey, "o"); wb.set(ex, ey + 1, "O") } }
    mouthAt = [Math.round(mx + fxd * 3), Math.round(my + fyd * 3)]
    // it comes up out of the crack: nothing below the near lip
    cut(wb, gy + 2)
    b.over(wb)
  }
  for (const [x, y, r] of rocks) chunk(b, x, gy + y, r)
  b.outline("k")
  // the near lip of the crack and its glow lie in front of the worm
  if (spine) for (let y = gy + 1; y < H; y++) for (let x = 0; x < W; x++) if (cr.d[y][x] !== ".") b.d[y][x] = cr.d[y][x]
  // light pouring up out of the crack
  for (let i = 0; i < rays; i++) { const x = Math.round(CX - cw * 0.7 + ((cw * 1.4) / Math.max(1, rays - 1)) * i), h = 3 + Math.round(hash(i, 7) * (4 + rays)); for (let j = 0; j < h; j++) if (b.get(x, gy - open - 1 - j) === ".") b.set(x, gy - open - 1 - j, j < h * 0.4 ? "E" : j < h * 0.75 ? "o" : "O") }
  if (fx) fx(b, gy)
  b.mouthAt = mouthAt
  return b
}
const WORM_POSES = {
  // hidden: only the crack, its glow breathing
  hidden_0: { open: 2.4, heat: 1 },
  hidden_1: { open: 3, heat: 2, fx: (b, gy) => sparks(b, [[30, gy - 6, "o"], [39, gy - 9, "E"]]) },
  // the small tremor it makes while hidden: the crack flares, pebbles hop
  tremor_0: { open: 3.6, heat: 3, rays: 4, rocks: [[18, -5, 1.2], [47, -7, 1.4]] },
  tremor_1: { open: 3, heat: 3, rays: 3, rocks: [[16, -8, 1.2], [49, -4, 1.4], [38, -10, 1]] },
  // Eruption / coming out: the crack tears open, light and rock pour up ...
  emerge_0: { open: 5.2, cw: 17, heat: 4, rays: 7, rocks: [[14, -8, 1.6], [52, -10, 1.8], [26, -15, 1.2], [44, -17, 1.2]] },
  // ... the head punches through ...
  emerge_1: { open: 5.2, cw: 17, heat: 4, spine: [[34, 3], [34, -8], [33, -18]], face: 265, mouth: 1, rays: 2, rocks: [[10, -16, 1.8], [56, -19, 2], [20, -28, 1.4], [49, -30, 1.4], [58, -6, 1.2]] },
  // ... and it towers straight up, maw gaping (the hit)
  burst: { open: 5, cw: 17, heat: 4, spine: [[34, 3], [38, -14], [37, -30], [32, -45], [30, -56]], face: 245, mouth: 1, rocks: [[8, -30, 2], [58, -34, 2.2], [14, -48, 1.4], [54, -52, 1.4], [6, -10, 1.4], [61, -12, 1.2]] },
  // out: an S-curve, the head hanging over the hero
  idle_0: { open: 4, spine: [[34, 3], [38, -12], [40, -27], [36, -41], [27, -47], [19, -43]], face: 158, mouth: 0.45 },
  idle_1: { open: 4, heat: 2, spine: [[34, 3], [39, -12], [41, -27], [37, -42], [28, -48], [19, -45]], face: 162, mouth: 0.6 },
  // Rock Spit: rears back, throat swelling with heat ...
  spit_0: { open: 4, heat: 3, spine: [[34, 3], [38, -12], [43, -27], [43, -42], [38, -52], [32, -55]], face: 205 },
  // ... and whips forward, maw wide (the rock leaves here)
  spit_1: { open: 4, heat: 3, spine: [[34, 3], [36, -12], [34, -26], [27, -36], [19, -38]], face: 172, mouth: 1 },
  // going back down
  retreat: { open: 4.6, heat: 2, spine: [[34, 3], [35, -9], [33, -19], [28, -25]], face: 215, rocks: [[15, -4, 1.2], [53, -5, 1.2]] },
  hurt: { open: 4, heat: 0, spine: [[34, 3], [37, -12], [43, -26], [47, -40], [45, -50]], face: 290, mouth: 0.7, fx: (b) => ouch(b, [[30, 14], [36, 9], [56, 16]]) },
}
const WPTS = {}
for (const [n, s] of Object.entries(WORM_POSES)) { const b = worm(s); emit(`worm_${n}`, b); if (b.mouthAt) WPTS[n] = { mouth: b.mouthAt } }
register("worm", [WRM.W, WRM.H], [WRM.CX, WRM.GY - 3], [WRM.CX, WRM.GY - 28], {
  hidden: A(["hidden_0", "hidden_1"], 520, { loop: true }),                                                   // can't be targeted: only the crack
  tremor: A(["hidden_1", "tremor_0", "tremor_1", "tremor_0", "hidden_0"], [120, 110, 110, 110, 200], { events: { 1: "tremor" } }), // its small tremor while hidden
  emerge: A(["hidden_1", "emerge_0", "emerge_1", "idle_0"], [140, 160, 140, 220], { events: { 2: "shown" } }), // comes out to stay
  erupt: A(["emerge_0", "emerge_1", "burst", "idle_0"], [260, 90, 280, 220], { impact: [2], events: { 1: "shown" } }), // Eruption: bursts up under the hero (emerge_0 is the warning)
  idle: A(["idle_0", "idle_1"], 460, { loop: true }),
  spit: A(["spit_0", "spit_1", "idle_0"], [380, 180, 220], { impact: [1] }),          // Rock Spit: the rock prop leaves on the impact (point 'mouth')
  retreat: A(["idle_0", "retreat", "emerge_0", "hidden_1"], [140, 170, 130, 200], { events: { 3: "hidden" } }),
  hurt: A(["hurt"], [340]),
}, { points: WPTS })
strip("re_worm", Object.keys(WORM_POSES).map((n) => `worm_${n}`), WRM.W, WRM.H, 7)

// the rock (prop): a spat lump of basalt, still glowing along one crack. Anchor = centre (spin it with sp.rot)
{
  const b = new Buf(13, 12)
  b.poly([[2, 5], [4, 2], [8, 1], [10, 4], [10, 7], [7, 9], [3, 8]], "x")
  tone(b, "x", 6, 5, 4.5, "S", "X", -0.35, 0.3)
  b.set(4, 3, "s"); b.set(5, 2, "s")
  trace([[8, 2], [7, 4], [8, 6], [6, 8]]).forEach(([x, y], i) => b.set(x, y, i % 3 === 1 ? "E" : "o"))
  b.outline("k")
  emit("rock", b)
  register("rock", [13, 12], [6, 6], [6, 6], {})
}

// =============================================================================================
// RUBY SENTINEL – a tall golem grown out of red crystal: faceted pillars for legs, a great hexagonal
// chest split by a cracked, glowing core, shard clusters on the shoulders, a small gem head with one
// burning eye slit. Its screen-RIGHT arm is always IN FRONT of the body, its screen-left arm BEHIND.
//   by · lean (shear, + = back) · armN / armF: [elbow, fist] of the near (screen-right) and far arm ·
//   head: [dx, dy] · core: 0 dull .. 4 white-hot · eye: open | shut | blaze
// =============================================================================================
const SEN = { W: 80, H: 84, GY: 80, CX: 40, OX: 7, OY: 4 } // arm poses use a 66x80 box (centre 33, ground 76); the cell adds a margin
const RUBY = ["W", "i", "I", "c", "C", "j", "J"]
const ruby = (n) => RUBY[Math.max(0, Math.min(6, n))]
// a faceted block: lit left of the ridge, a dark strip down the right edge, a pale bevel above `top`,
// a deeper tone below `bot`
function gem(W, H, pts, { ridge, top = -1, bot = 999, far = false, edge = 2 }) {
  const g = new Buf(W, H)
  g.poly(pts, "c")
  const right = []
  for (let y = 0; y < H; y++) { right[y] = -1; for (let x = 0; x < W; x++) if (g.d[y][x] !== ".") right[y] = x }
  fill(g, (x, y) => {
    if (g.d[y][x] === ".") return null
    let lv = x < ridge ? 2 : 3
    if (right[y] - x < edge) lv = 4
    if (y < top) lv -= 1
    if (y > bot) lv += 1
    if (Math.round(ridge) === x && y >= top && y <= bot) lv = 1
    return ruby(lv + (far ? 1 : 0))
  })
  return g
}
// a crystal shard: a kite from its root (x0, y0) to its tip (x1, y1), split along the ridge into a lit
// and a shaded facet
function shard(W, H, x0, y0, x1, y1, w, { far = false, f = 0.35, wb = 0 } = {}) {
  const g = new Buf(W, H), L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L, nx = -uy, ny = ux
  const mx = x0 + ux * L * f, my = y0 + uy * L * f
  g.poly([[x0 + nx * wb, y0 + ny * wb], [mx + nx * w, my + ny * w], [x1, y1], [mx - nx * w, my - ny * w], [x0 - nx * wb, y0 - ny * wb]], "c")
  const ls = nx * -0.6 + ny * -0.8 > 0 ? 1 : -1
  fill(g, (x, y) => {
    if (g.d[y][x] === ".") return null
    const sd = ((x - x0) * nx + (y - y0) * ny) * ls, t = ((x - x0) * ux + (y - y0) * uy) / L
    let lv = Math.abs(sd) < 0.5 ? 1 : sd > 0 ? 2 : 4
    if (t < 0.14) lv += 1
    return ruby(lv + (far ? 1 : 0))
  })
  return g
}
function sentinel(s) {
  const { W, H, GY, CX: cx, OX, OY } = SEN
  const { by = 0, lean = 0, head = [0, 0], core = 1, eye = "open", fx } = s
  const [armN, armF] = [s.armN || [[48, 43], [49, 56]], s.armF || [[17, 43], [15, 56]]].map((a) => a.map(([x, y]) => [x + OX, y + OY]))
  const T = GY - 50 + by, HIP = GY - 26
  let b = new Buf(W, H)
  const put = (g, halo = "j") => b.over(g, halo)
  // an arm: a blunt upper shard, a heavy forearm widening to the fist, a hexagonal fist with knuckle spikes
  const arm = (sh, [el, fi], far) => {
    const a = new Buf(W, H), o = { far }
    a.over(shard(W, H, sh[0], sh[1], el[0], el[1], 3.4, { far, f: 0.4, wb: 2.6 }))
    a.over(shard(W, H, fi[0], fi[1], el[0], el[1], 4.4, { far, f: 0.3, wb: 3.4 }), "j")
    a.disc(el[0], el[1], 1.8, far ? "J" : "j")
    const L = Math.hypot(fi[0] - el[0], fi[1] - el[1]) || 1, dx = (fi[0] - el[0]) / L, dy = (fi[1] - el[1]) / L
    for (const sd of [-1, 1]) a.over(shard(W, H, fi[0] + dx * 2 - dy * sd * 2.4, fi[1] + dy * 2 + dx * sd * 2.4, fi[0] + dx * 8.5 - dy * sd * 3.6, fi[1] + dy * 8.5 + dx * sd * 3.6, 1.8, o))
    a.over(shard(W, H, fi[0] + dx * 2, fi[1] + dy * 2, fi[0] + dx * 9.5, fi[1] + dy * 9.5, 2, o))
    a.over(gem(W, H, [0, 60, 120, 180, 240, 300].map((an) => { const [ax, ay] = dir(an + 30); return [fi[0] + ax * 5.6, fi[1] + ay * 5.2] }), { ridge: fi[0] - 1, top: fi[1] - 3, bot: fi[1] + 2, far }), "j")
    if (!far) { a.set(fi[0] - 3, fi[1] - 4, "W"); a.set(sh[0] + 1, sh[1] + 1, "i") }
    return a
  }
  const leg = (xc, far) => {
    const l = gem(W, H, [[xc - 3, HIP], [xc + 3, HIP], [xc + 4, GY - 11], [xc + 5, GY - 5], [xc + 5, GY - 1], [xc - 7, GY - 1], [xc - 7, GY - 4], [xc - 4, GY - 11]], { ridge: xc - 1, top: HIP + 2, bot: GY - 5, far })
    for (let x = xc - 4; x <= xc + 4; x++) if (l.get(x, GY - 11) !== ".") l.set(x, GY - 11, far ? "J" : "j") // the knee joint
    l.over(shard(W, H, xc - 2, GY - 11, xc - 7, GY - 17, 1.8, { far }))                                     // a knee spike
    for (let x = xc - 7; x <= xc + 5; x++) if (l.get(x, GY - 4) !== "." && x < xc) l.set(x, GY - 4, far ? "I" : "i") // the lit top of the foot
    return l
  }
  // ---- behind the body: the far (screen-left) arm and shoulder cluster, the far leg
  put(arm([cx - 12, T + 4], armF.map(([x, y]) => [x, y + by]), true), null)
  for (const [tx, ty, w] of [[-18, -6, 2.4], [-12, -9, 2.2], [-20, 1, 2]]) put(shard(W, H, cx - 11, T + 3, cx + tx, T + ty, w, { far: true, f: 0.3, wb: 1.5 }), null)
  put(leg(cx - 7, true), null)
  // ---- near leg, pelvis, neck
  put(leg(cx + 6, false))
  put(gem(W, H, [[cx - 8, HIP - 4 + by], [cx + 8, HIP - 4 + by], [cx + 5, HIP + 3], [cx - 5, HIP + 3]], { ridge: cx - 2, far: true }))
  b.rect(cx - 5, T - 3, 7, 4, "j")
  // ---- the chest: a hexagonal crystal, bevelled along the top, tapering to the waist
  const ch = gem(W, H, [[cx - 11, T], [cx + 10, T], [cx + 14, T + 8], [cx + 6, T + 24], [cx - 6, T + 24], [cx - 14, T + 8]], { ridge: cx - 4, top: T + 4, bot: T + 17, edge: 3 })
  for (const [x, y] of trace([[cx - 13, T + 8], [cx - 4, T + 4], [cx + 13, T + 8]])) if (ch.get(x, y) !== ".") ch.set(x, y, x < cx - 4 ? "i" : "I")
  ch.set(cx - 9, T + 2, "W"); ch.set(cx - 8, T + 2, "W"); ch.set(cx - 9, T + 3, "W"); ch.set(cx - 11, T + 11, "i"); ch.set(cx - 10, T + 13, "i")
  // the core: a jagged cavity, light inside; cracks spreading from it through the crystal
  const kx = cx - 3, ky = T + 13
  const cav = new Buf(W, H)
  cav.poly([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => { const [ax, ay] = dir(i * 36 + 10); const r = i % 2 ? 3 : 5.6 + (i % 4 ? 0 : 0.8); return [kx + ax * r, ky + ay * r] }), "J")
  for (const [pts, n] of [[[[kx - 4, ky - 3], [kx - 7, ky - 5], [kx - 8, ky - 8]], 0], [[[kx + 4, ky - 3], [kx + 7, ky - 4], [kx + 9, ky - 8], [kx + 12, ky - 9]], 1], [[[kx + 5, ky + 2], [kx + 8, ky + 4], [kx + 8, ky + 7]], 2], [[[kx - 2, ky + 5], [kx - 3, ky + 8], [kx - 1, ky + 11]], 3], [[[kx - 5, ky + 1], [kx - 9, ky + 3]], 4]])
    trace(pts).forEach(([x, y], i) => { if (ch.get(x, y) !== ".") cav.set(x, y, core >= 3 ? (i % 2 ? "o" : "E") : core === 2 ? (i % 3 === 1 ? "o" : "O") : i % 3 === 1 && core ? "O" : "J") })
  if (core >= 3) fill(cav, (x, y) => (cav.d[y][x] === "J" ? (core > 3 ? "E" : "O") : null))
  cav.disc(kx, ky, 1.7 + core * 0.45, hot(core + 1))
  cav.disc(kx, ky, 0.8 + core * 0.4, hot(core + 2))
  if (core >= 3) { cav.set(kx, ky, "W"); cav.set(kx - 1, ky, "W"); if (core > 3) { cav.set(kx, ky - 1, "W"); cav.set(kx, ky + 1, "W"); cav.set(kx + 1, ky, "W") } }
  ch.over(cav)
  put(ch)
  // ---- the near shoulder cluster
  for (const [tx, ty, w] of [[21, -2, 2.2], [19, -9, 2.6], [13, -11, 2.4]]) put(shard(W, H, cx + 11, T + 3, cx + tx, T + ty, w, { f: 0.3, wb: 1.6 }))
  // ---- the head: a small faceted gem under a crown of shards, one eye slit
  const hx = cx - 3 + head[0], hy = T - 9 + head[1]
  put(shard(W, H, hx + 4, hy - 3, hx + 9, hy - 10, 1.8, { far: true }), null)
  put(shard(W, H, hx - 2, hy - 4, hx - 5, hy - 12, 2, {}), null)
  put(shard(W, H, hx + 1, hy - 4, hx + 2, hy - 15, 2.2, {}), null)
  const hd = gem(W, H, [[hx - 4, hy - 6], [hx + 3, hy - 6], [hx + 6, hy - 1], [hx + 4, hy + 6], [hx - 4, hy + 6], [hx - 6, hy - 1]], { ridge: hx - 1, top: hy - 3, bot: hy + 3 })
  for (let x = hx - 5; x <= hx + 1; x++) hd.set(x, hy, "J")
  if (eye === "shut") hd.set(hx - 3, hy, "O")
  else { hd.set(hx - 4, hy, "e"); hd.set(hx - 3, hy, "E"); hd.set(hx - 2, hy, "o"); if (eye === "blaze") { hd.set(hx - 3, hy, "e"); hd.set(hx - 2, hy, "E"); hd.set(hx - 4, hy - 1, "E"); hd.set(hx - 4, hy + 1, "o"); hd.set(hx - 1, hy, "o") } }
  hd.set(hx - 3, hy - 5, "W")
  put(hd)
  // ---- in front of everything: the near (screen-right) arm
  put(arm([cx + 12, T + 4], armN.map(([x, y]) => [x, y + by]), false))
  if (lean) b = b.shear(lean, GY)
  b.outline("k")
  const pt = (x, y) => [Math.round(x + (GY - y) * lean), Math.round(y)]
  b.corePt = pt(kx, ky)
  if (fx) fx(view(b, OX, OY), b.corePt[0] - OX, b.corePt[1] - OY)
  return b
}
// little ruby chips flying (drawn after the outline: loose bright bits)
const chips = (b, pts) => { for (const [x, y] of pts) if (b.get(x, y) === ".") { b.set(x, y, "I"); if (b.get(x + 1, y + 1) === ".") b.set(x + 1, y + 1, "C"); if (b.get(x + 1, y) === ".") b.set(x + 1, y, "i") } }
// light gathering into the core: motes on a ring, closer each frame
const motes = (b, kx, ky, r, n, ph) => { for (let i = 0; i < n; i++) { const [ax, ay] = dir(ph + (i * 360) / n); const x = Math.round(kx + ax * r), y = Math.round(ky + ay * r * 0.8); if (b.get(x, y) === ".") { b.set(x, y, i % 2 ? "e" : "E"); const x2 = Math.round(kx + ax * (r + 2)), y2 = Math.round(ky + ay * (r + 2) * 0.8); if (b.get(x2, y2) === ".") b.set(x2, y2, "o") } } }
const SG = 76 // the ground, in pose coordinates
const SEN_POSES = {
  idle_0: {},
  idle_1: { by: 1, core: 2 },
  // Crystal Slam: both fists go up over its head ...
  slam_0: { lean: 0.05, by: -1, core: 2, eye: "blaze", armN: [[53, 24], [47, 11]], armF: [[11, 24], [15, 12]] },
  // ... and come down on the ground in front of it (the hit); splinters fly
  slam_1: { lean: -0.1, by: 1, core: 2, armN: [[41, 52], [30, SG - 8]], armF: [[15, 50], [14, SG - 8]], head: [-1, 1],
    fx: (b) => { chips(b, [[3, SG - 14], [8, SG - 22], [1, SG - 5], [20, SG - 20]]); for (const [x, y] of [[2, SG - 2], [5, SG - 1], [9, SG - 2], [14, SG - 1], [19, SG - 2]]) if (b.get(x, y) === ".") { b.set(x, y, "W"); b.set(x + 1, y, "i") } } },
  // Prism Beam, the charge: arms spread, light gathers into the core, brighter each frame ...
  charge_0: { core: 2, armN: [[54, 38], [58, 47]], armF: [[11, 38], [7, 47]], fx: (b, x, y) => motes(b, x, y, 21, 6, 20) },
  charge_1: { core: 3, by: -1, armN: [[55, 35], [59, 43]], armF: [[10, 35], [6, 43]], eye: "blaze", fx: (b, x, y) => motes(b, x, y, 16, 7, 50) },
  charge_2: { core: 4, by: -1, armN: [[55, 33], [60, 40]], armF: [[10, 33], [5, 40]], eye: "blaze", fx: (b, x, y) => { motes(b, x, y, 11, 8, 10); for (const [ax, ay] of [[-9, 0], [9, 0], [0, -8], [0, 8]]) if (b.get(x + ax, y + ay) === ".") b.set(x + ax, y + ay, "e") } },
  // ... and fires: braced, arms thrown back, the core a white blaze (the prismbeam prop starts at point 'core')
  beam: { core: 4, lean: -0.07, eye: "blaze", armN: [[53, 42], [60, 50]], armF: [[13, 44], [10, 54]],
    fx: (b, x, y) => { for (let i = 3; i < 14; i++) { const h = i < 6 ? 2 : 1; for (let j = -h; j <= h; j++) b.set(x - i, y + j, j === 0 ? "W" : Math.abs(j) === 1 ? "e" : "E") } } },
  hurt: { lean: 0.09, head: [2, -1], eye: "shut", core: 3, armN: [[52, 40], [57, 50]], armF: [[14, 42], [9, 50]],
    fx: (b) => { chips(b, [[8, 20], [4, 30], [12, 12], [2, 42]]); ouch(b, [[14, 26], [9, 36]]) } },
}
const SPTS = {}
for (const [n, s] of Object.entries(SEN_POSES)) { const b = sentinel(s); emit(`sentinel_${n}`, b); SPTS[n] = { core: b.corePt } }
register("sentinel", [SEN.W, SEN.H], [SEN.CX, foot("sentinel_idle_0")], [SEN.CX, SEN.GY - 36], {
  idle: A(["idle_0", "idle_1"], 520, { loop: true }),
  slam: A(["slam_0", "slam_1", "idle_0"], [420, 220, 240], { impact: [1] }),                                  // Crystal Slam
  charge: A(["idle_1", "charge_0", "charge_1", "charge_2"], [140, 260, 260, 260], { events: { 1: "charge" } }), // Prism Beam wind-up (ends holding charge_2)
  charged: A(["charge_1", "charge_2"], 130, { loop: true }),                                                  // holding the charge (the stagger window)
  beam: A(["charge_2", "beam", "beam", "idle_1"], [100, 180, 260, 260], { impact: [1] }), // fires: play the prismbeam prop from point 'core' on the impact
  hurt: A(["hurt"], [340]),                                                                                    // also the frame for chipped shards / a staggered charge
}, { points: SPTS })
strip("re_sentinel", Object.keys(SEN_POSES).map((n) => `sentinel_${n}`), SEN.W, SEN.H, 5)

// the ruby shard (prop): a splinter chipped off the Sentinel, flying LEFT at the hero. Anchor = centre
for (const f of [0, 1]) {
  const b = new Buf(17, 9)
  b.over(shard(17, 9, 13, 5, 2, 3, 2.6, { f: 0.3, wb: 1.2 }))
  b.outline("k")
  if (f) { b.set(2, 3, "W"); b.set(1, 3, "i"); b.set(2, 2, "i"); b.set(2, 4, "i"); b.set(15, 3, "I") } else { b.set(6, 3, "W"); b.set(15, 6, "I"); b.set(15, 3, "C") }
  emit(`rubyshard_${f}`, b)
}
register("rubyshard", [17, 9], [8, 4], [8, 4], { fly: A(["0", "1"], 90, { loop: true }) })

// the prism beam (prop): a hard bar of red-white light going LEFT from the core. ANCHOR = its right end
// (put it on the sentinel's point 'core'); the left end is cut square so a second one can continue it.
for (const f of [0, 1, 2]) {
  const BW = 96, b = new Buf(BW, 17), cy = 8
  for (let x = 0; x < BW - 2; x++) {
    const th = f === 0 ? 1.2 : (f === 1 ? 5 : 4) + ((x + f * 5) % 12 < 3 ? 1 : 0) - (x > BW - 10 ? (x - BW + 10) * 0.4 : 0)
    for (let y = 0; y < 17; y++) {
      const d = Math.abs(y - cy)
      if (d > th) continue
      b.set(x, y, d <= th * 0.3 ? "W" : d <= th * 0.55 ? "y" : d <= th * 0.8 ? "Y" : "u")
    }
    // facets of light sliding along the bar
    if (f && (x + f * 7) % 16 === 0) for (let j = -2; j <= 2; j++) b.set(x + j, cy + j, "W")
  }
  if (f) { b.disc(BW - 7, cy, f === 1 ? 6 : 5, "Y"); b.disc(BW - 7, cy, f === 1 ? 4.2 : 3.4, "y"); b.disc(BW - 7, cy, 2.4, "W") }
  b.outline("C")
  for (let y = 0; y < 17; y++) if (b.d[y][0] === "C" && b.d[y][1] !== "C") b.d[y][0] = "." // no cap on the open end
  emit(`prismbeam_${f}`, b)
}
register("prismbeam", [96, 17], [89, 8], [89, 8], {
  fire: A(["0", "1", "2", "1", "2", "0"], [60, 90, 80, 80, 80, 70], { impact: [1] }),
  hold: A(["1", "2"], 80, { loop: true }),
})

// =============================================================================================
// RUMBLE TOTEM – three carved stone heads stacked on each other, pale ash-grey against the red ground:
// a heavy tusked jaw at the bottom, a winged head in the middle, a horned one on top. Their eyes burn
// red; when it hums the mouths open and the whole stack shakes.
//   heads: [{ dx, dy, rot }] bottom to top · eyes: -1 dead, 0 dim .. 4 blazing (one value or one per head) ·
//   open: mouths open (humming) · arcs: hum rings
// =============================================================================================
const TOT = { W: 62, H: 68, GY: 64, CX: 30 }
const T_HEADS = [{ w: 26, h: 17, kind: "jaw" }, { w: 22, h: 15, kind: "wing" }, { w: 20, h: 15, kind: "horn" }]
function totemHead({ w, h, kind }, eyes, open) {
  const { W, H } = TOT, g = new Buf(W, H), x0 = Math.round(W / 2 - w / 2), y0 = Math.round(H / 2 - h / 2), fw = w - 4
  const x1 = x0 + w - 1, y1 = y0 + h - 1, sx = x0 + fw // the side face starts at sx
  // extras behind the block
  if (kind === "wing") {
    g.rect(x0 - 4, y0 + 3, 4, 7, "G"); g.rect(x0 - 4, y0 + 3, 4, 1, "g"); g.rect(x0 - 4, y0 + 9, 4, 1, "H"); g.set(x0 - 4, y0 + 3, "_"); g.set(x0 - 4, y0 + 9, "_")
    g.rect(x0 - 3, y0 + 5, 2, 1, "H"); g.rect(x0 - 3, y0 + 7, 2, 1, "H")
    g.rect(x1 + 1, y0 + 3, 3, 7, "h"); g.rect(x1 + 1, y0 + 9, 3, 1, "H"); g.set(x1 + 3, y0 + 3, "_"); g.set(x1 + 3, y0 + 9, "_"); g.set(x1 + 2, y0 + 6, "H")
  }
  if (kind === "horn") { // bull horns curving out and up from the temples, a low crest between them
    g.path([[x0 + 1, y0 + 4], [x0 - 4, y0 + 1], [x0 - 4, y0 - 6]], [2.2, 1.7, 0.6], "G"); g.line(x0 - 5, y0 + 1, x0 - 5, y0 - 4, "g"); g.set(x0 - 3, y0 - 1, "h"); g.set(x0 - 3, y0 + 2, "h")
    g.path([[x1 - 1, y0 + 4], [x1 + 4, y0 + 1], [x1 + 4, y0 - 6]], [2.2, 1.7, 0.6], "h"); g.line(x1 + 5, y0 + 2, x1 + 5, y0 - 3, "H")
    g.poly([[x0 + 5, y0], [x0 + 8, y0 - 3], [x0 + 11, y0]], "G"); g.line(x0 + 5, y0, x0 + 8, y0 - 3, "g")
  }
  // the block: a lit front, the right side face in shade
  g.rect(x0, y0, w, h, "G")
  g.rect(sx, y0, 4, h, "h")
  g.rect(x0, y0, fw, 1, "g"); g.rect(x0, y0, 1, h - 2, "g")
  g.rect(x0, y1 - 1, fw, 2, "h"); g.rect(x0, y1, w, 1, "H"); g.rect(x1, y0 + 1, 1, h - 1, "H")
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) g.set(x, y, "_")
  if (kind === "jaw") { // a heavy lower jaw jutting out past the block
    g.rect(x0 - 1, y1 - 4, fw + 1, 4, "G"); g.rect(x0 - 1, y1 - 4, fw + 1, 1, "g"); g.rect(x0 - 1, y1 - 1, fw + 1, 1, "h"); g.rect(sx, y1 - 4, 5, 4, "h"); g.rect(sx, y1 - 1, 5, 1, "H"); g.set(x0 - 1, y1 - 4, "_"); g.set(x1 + 1, y1 - 4, "_")
  }
  // a heavy brow ridge; under it the sockets slant down towards the nose (a scowl), deep in shadow
  const ew = Math.floor((fw - 6) / 2), ex0 = x0 + 2, nx = ex0 + ew, ex1 = nx + 2, ey = y0 + 5
  g.rect(x0, y0 + 2, fw, 1, "g"); g.rect(x0 + 1, y0 + 3, fw - 1, 1, "G"); g.rect(x0 + 1, y0 + 4, fw - 1, 1, "H")
  g.rect(sx, y0 + 2, 4, 2, "h"); g.rect(sx, y0 + 4, 3, 1, "q")
  for (const [ex, inner] of [[ex0, 1], [ex1, -1]]) {
    const open0 = []
    for (let i = 0; i < ew; i++) {
      const x = ex + i, t = (inner > 0 ? ew - 1 - i : i) / (ew - 1) // 0 at the nose, 1 at the outer end
      const topCut = t < 0.3 ? 2 : t < 0.62 ? 1 : 0, botCut = t > 0.85 ? 1 : 0
      for (let j = topCut; j < 4 - botCut; j++) g.set(x, ey + j, "q")
      if (topCut) g.set(x, ey + topCut - 1, "H")
      open0[i] = topCut
    }
    if (eyes >= 0) {
      // the fire in it: a slit low in the socket on the nose side, wider and whiter as it rises
      const n = eyes === 0 ? 2 : Math.min(ew - 2, 2 + Math.floor(eyes / 2))
      for (let i = 0; i < n; i++) {
        const x = inner > 0 ? ex + ew - 2 - i : ex + 1 + i
        g.set(x, ey + 2, hot(eyes === 0 ? 0 : eyes + (i === 0 ? 1 : 0)))
        if (eyes >= 2) g.set(x, ey + 3, hot(eyes - 1))
        if (eyes >= 4 && open0[x - ex] <= 1) g.set(x, ey + 1, "o")
      }
      if (eyes >= 4) { const x = inner > 0 ? ex + ew - 3 : ex + 2; g.set(x, ey + 4, "O"); g.set(x, ey + 5, "r") } // the glow spilling down the cheek
    }
  }
  g.rect(nx, y0 + 5, 1, 5, "g"); g.rect(nx + 1, y0 + 5, 1, 5, "H"); g.set(nx - 1, y0 + 9, "G"); g.set(nx + 2, y0 + 9, "H"); g.rect(nx - 1, y0 + 10, 4, 1, "H")
  // cheek grooves
  g.set(ex0, ey + 5, "h"); g.set(ex0 + 1, ey + 6, "h"); g.set(ex1 + ew - 1, ey + 5, "H"); g.set(ex1 + ew - 2, ey + 6, "H")
  // mouths
  const glowK = eyes >= 0 ? hot(Math.max(1, eyes)) : "q"
  if (kind === "jaw") {
    // a wide maw of stone fangs, two tusks rising from the jaw
    const mx0 = x0 + 3, mw = fw - 6, my = y1 - 6 - (open ? 1 : 0), mh = open ? 5 : 3
    g.rect(mx0, my, mw, mh, "q")
    if (open) g.rect(mx0 + 1, my + 2, mw - 2, 1, glowK)
    for (let x = mx0 + 1; x + 1 < mx0 + mw; x += 4) { g.set(x, my, "w"); g.set(x + 1, my, "w"); g.set(x, my + 1, "v") }
    for (let x = mx0 + 3; x + 1 < mx0 + mw; x += 4) { g.set(x, my + mh - 1, "w"); g.set(x + 1, my + mh - 1, "v") }
    for (const [tx, sd] of [[mx0 - 2, 1], [mx0 + mw, -1]]) { g.rect(tx, my - 3, 2, mh + 2, "w"); g.rect(tx + 1, my - 2, 1, mh + 1, "v"); g.set(tx + (sd > 0 ? 1 : 0), my - 3, "_"); g.set(tx + (sd > 0 ? 1 : 0), my - 3, "H") }
  } else if (kind === "wing") {
    // gritted teeth
    const my = y1 - 4, mx0 = nx - 5, mw = 12
    g.rect(mx0, my, mw, open ? 4 : 2, "q")
    for (let x = mx0 + 1; x < mx0 + mw - 1; x++) { g.set(x, my, (x - mx0) % 3 === 0 ? "q" : (x - mx0) % 3 === 1 ? "w" : "v"); if (open) g.set(x, my + 3, (x - mx0) % 3 === 0 ? "q" : "v") }
    if (open) g.rect(mx0 + 1, my + 1, mw - 2, 2, glowK), g.rect(mx0 + 2, my + 2, mw - 4, 1, hot(eyes - 1))
    g.set(mx0, my + (open ? 3 : 1), "h"); g.set(mx0 + mw - 1, my + (open ? 3 : 1), "h")
    // a rune on the brow, lit by the same fire
    for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.set(nx + ax, y0 + ay, eyes > 0 ? hot(eyes - ax - ay + 1) : "H")
    g.set(nx - 2, y0 + 1, "H"); g.set(nx + 3, y0 + 1, "H")
  } else {
    // a howling slot of a mouth, two fangs
    const my = y1 - 4 - (open ? 1 : 0), mh = open ? 5 : 3
    g.rect(nx - 2, my, 6, mh, "q"); g.set(nx - 2, my, "H"); g.set(nx + 3, my, "H")
    g.set(nx - 1, my, "w"); g.set(nx - 1, my + 1, "v"); g.set(nx + 2, my, "w"); g.set(nx + 2, my + 1, "v")
    if (open) { g.rect(nx - 1, my + 2, 4, 2, glowK); g.rect(nx, my + 3, 2, 1, hot(eyes + 1)) }
  }
  // weathering: one crack running in from an edge, a chipped corner
  const crack = kind === "jaw" ? [[x0 + 1, y0 + 9], [x0 + 3, y0 + 11], [x0 + 2, y0 + 13]] : kind === "wing" ? [[sx + 2, y0], [sx + 1, y0 + 2], [sx + 2, y0 + 4]] : [[x0 + 4, y1], [x0 + 5, y1 - 2], [x0 + 4, y1 - 3]]
  for (const [x, y] of trace(crack)) if (g.get(x, y) !== ".") g.set(x, y, "q")
  return g
}
function totem(s) {
  const { W, H, GY, CX } = TOT
  const { heads = [{}, {}, {}], eyes = 1, open = false, arcs = 0, fx } = s
  const b = new Buf(W, H)
  let yb = GY - 1
  const order = s.order || [0, 1, 2]
  const place = T_HEADS.map((hd, i) => { const cyy = yb - hd.h / 2; yb -= hd.h; return cyy })
  for (const i of order) {
    const hd = T_HEADS[i], { dx = 0, dy = 0, rot: rt = 0 } = heads[i] || {}
    let g = totemHead(hd, Array.isArray(eyes) ? eyes[i] : eyes, open)
    g = rot(g, W / 2, H / 2, rt)
    g.outline("k")
    b.over(g, null, Math.round(CX - W / 2 + dx), Math.round(place[i] - H / 2 + dy + 0.5))
  }
  cut(b, GY + 1)
  // the hum: rings of sound pushing out on both sides
  for (let a = 0; a < arcs; a++) for (const sd of [-1, 1]) for (let t = -28; t <= 28; t += 4) {
    const r = 20 + a * 4, [ax, ay] = dir(t), x = Math.round(CX + sd * ax * r), y = Math.round(GY - 24 + ay * r * 1.2)
    if (b.get(x, y) === ".") b.set(x, y, a ? "O" : Math.abs(t) < 14 ? "E" : "o")
  }
  if (fx) fx(b)
  return b
}
const dust = (b, pts) => { for (const [x, y, r] of pts) { const d = new Buf(b.w, b.h); d.disc(x, y, r, "G"); fill(d, (px, py) => (d.d[py][px] !== "." && py < y ? "g" : null)); fill(d, (px, py) => (d.d[py][px] !== "." && (b.get(px, py) !== "." ) ? "_" : null)); b.over(d) } }
const TOT_POSES = {
  idle_0: { eyes: 1 },
  idle_1: { eyes: 2 },
  idle_2: { eyes: 3 },
  // Quake Hum: mouths open, eyes blazing, the heads grind against each other
  hum_0: { eyes: 4, open: true, arcs: 1, heads: [{ dx: -1 }, { dx: 1 }, { dx: -1, dy: -1 }] },
  hum_1: { eyes: 4, open: true, arcs: 2, heads: [{ dx: 1 }, { dx: -1, dy: -1 }, { dx: 1 }] },
  hurt: { eyes: 0, heads: [{ dx: 1 }, { dx: 3, rot: 5 }, { dx: 6, dy: -1, rot: 11 }], fx: (b) => { ouch(b, [[8, 12], [12, 6]]); for (const [x, y] of [[9, 22], [6, 30], [13, 16]]) { b.set(x, y, "G"); b.set(x + 1, y, "h") } } },
  // crumble: the top head slides off, the middle one follows, the stack ends as dead rubble
  crumble_0: { eyes: [0, 0, 0], heads: [{}, { dx: 2, rot: 6 }, { dx: 9, dy: 3, rot: 30 }] },
  crumble_1: { eyes: [0, 0, -1], order: [2, 0, 1], heads: [{ dx: -1 }, { dx: -6, dy: 4, rot: -24 }, { dx: 12, dy: 22, rot: 70 }], fx: (b) => dust(b, [[55, 60, 2]]) },
  crumble_2: { eyes: [0, -1, -1], order: [2, 1, 0], heads: [{ dy: 1, rot: 3 }, { dx: -13, dy: 15, rot: -70 }, { dx: 15, dy: 30, rot: 90 }], fx: (b) => dust(b, [[3, 60, 2.6], [57, 60, 2.6], [44, 58, 2]]) },
  crumble_3: { eyes: -1, order: [2, 1, 0], heads: [{ dy: 2, rot: 4 }, { dx: -15, dy: 18, rot: -90 }, { dx: 15, dy: 31, rot: 96 }], fx: (b) => dust(b, [[2, 61, 1.6], [58, 61, 1.8]]) },
}
for (const [n, s] of Object.entries(TOT_POSES)) emit(`totem_${n}`, totem(s))
register("totem", [TOT.W, TOT.H], [TOT.CX, foot("totem_idle_0")], [TOT.CX, TOT.GY - 22], {
  idle: A(["idle_0", "idle_1", "idle_2", "idle_1"], 260, { loop: true }),                                       // the idle hum: the eyes pulse
  hum: A(["idle_2", "hum_0", "hum_1", "hum_0", "hum_1", "hum_0", "hum_1", "idle_2"], [160, 90, 90, 90, 90, 90, 90, 200], { events: { 1: "hum", 5: "quake" } }), // Quake Hum (the tremor starts on 'quake')
  hum_loop: A(["hum_0", "hum_1"], 90, { loop: true }),
  hurt: A(["hurt"], [320]),
  crumble: A(["hurt", "crumble_0", "crumble_1", "crumble_2", "crumble_3"], [120, 140, 150, 170, 500], { events: { 3: "crumbled" } }), // death: ends on the rubble
})
strip("re_totem", Object.keys(TOT_POSES).map((n) => `totem_${n}`), TOT.W, TOT.H, 5)

// props on one strip
sprite("re_props", { w: 240, h: 22 }, rect(0, 0, 240, 22, BG),
  stamp("ember_0", 2, 6), stamp("ember_1", 20, 6), stamp("rock", 38, 5), stamp("rubyshard_0", 54, 6), stamp("rubyshard_1", 74, 6),
  stamp("prismbeam_0", 94, 2), stamp("prismbeam_1", 142, 2))
sprite("re_beam", { w: 100, h: 60 }, rect(0, 0, 100, 60, BG), stamp("prismbeam_0", 2, 2), stamp("prismbeam_1", 2, 21), stamp("prismbeam_2", 2, 40))

// a line-up on the red ground, next to a hero-sized bar (32 px)
const LY0 = 84
scene("re_lineup", { w: 470, h: 94, bg: BG },
  rect(0, LY0, 470, 10, "#8f3524"),
  rect(4, LY0 - 32, 3, 32, "k"),
  stamp("cindermite_idle_0", 4, LY0 - LSL.GY - 1), stamp("cindermite_hard_idle_0", 34, LY0 - LSL.GY - 1), stamp("ember_0", 30, LY0 - 34),
  stamp("hound_idle_0", 72, LY0 - HND.GY),
  stamp("worm_hidden_1", 140, LY0 - WRM.GY + 2), stamp("worm_idle_0", 204, LY0 - WRM.GY + 2), stamp("rock", 196, LY0 - 40),
  stamp("sentinel_idle_0", 276, LY0 - SEN.GY), stamp("sentinel_charge_2", 342, LY0 - SEN.GY), stamp("rubyshard_0", 270, LY0 - 50),
  stamp("totem_idle_1", 412, LY0 - TOT.GY))

//@@NEXT

// ---------------------------------------------------------------------------------------------
sheet("rift-enemies", ["cindermite_*", "ember_*", "hound_*", "worm_*", "rock", "sentinel_*", "rubyshard_*", "prismbeam_*", "totem_*"], { pad: 2 })
console.log("@@ENEMYMETA" + JSON.stringify(META))
