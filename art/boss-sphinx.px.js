// Red Rumble – The Sand Sphinx, the Sunscorch Desert boss: an ancient guardian statue come alive.
// A heavy lion's body carved from weathered sandstone (sculpted with a height field, lit by a low sun),
// a folded broken wing, gold-and-lapis collar, girdle, pauldron and bracers, hieroglyphs on the flank,
// bone claws. A stern pharaoh's face under a striped nemes with the cobra on the brow, a plaited beard,
// and narrow eyes that burn. Phase 2 (Sandstorm): the face cracks open and sand whirls round the head.
// ONE view: three-quarter front, facing screen-LEFT. Same pixel scale as the hero (32 px = 2.2 world
// units) and the hero's dark-brown outline. Designed to read at 1:1: about 72 px from the sand to the
// top of the headdress, so the runtime does not need to scale it.
//
// Drawn in LAYERS (back to front: body, paws, head):
//   body_*   torso, haunch, tucked hind paw, tail. Points: neck / shoulder / back / tail.
//            The shoulder stays at the same place in every body frame, so the paws stay on the ground.
//   paws_*   the two FRONT legs, pivot = shoulder; drawn in front of the body. Points: pawN / pawF.
//   head_*   head and headdress, pivot = base of the neck. Points: mouth / eyeN / eyeF / crown / riddle.
//            Three sets: head_<pose> (normal) · head_glow_<pose> (eyes lit) · head_storm_<pose>[_0|_1]
//            (phase 2: cracked, sand whirling; idle flickers between _0 and _1)
//   riddle_shield_16/24, riddle_wing_16/24   the Riddle symbols (white and gold on a dark tablet)
//   breath_0..2   the Sand Breath cone (anchor = the mouth, cone to the left)
//   sandstorm     a 32x32 tileable dithered overlay · debris_*   chunks knocked loose
// Build with   node art/build-desert-enemies.mjs sphinx   (npm run desert-enemies)
//   -> public/sprites/sphinx.png + sphinx.json

include("enemy-lib.px.js")
const { Buf, rad } = globalThis.EL

pal({
  k: "#27120d", // outline
  K: "#47261c", // soft inner outline (breath rim)
  d: "#38202a", x: "#5e3b2d", X: "#8e6641", s: "#bb9159", S: "#e6c789", c: "#fff2c4", // weathered sandstone: deepest (cool), deep, shadow, base, light, sun-hot
  O: "#c8701a", o: "#ffb02a", z: "#fff07a", W: "#ffffff", w: "#c9c6d6", // gold glow: rim, mid, core · white, its shade
  n: "#0f1638", B: "#1b2a6c", b: "#3152b0", u: "#6790e6", // lapis: deepest, deep, base, light
  D: "#74431a", Y: "#b9801f", y: "#efc23c", g: "#fff2a2", // gold: deep, shade, base, glint
  I: "#3a0f16", i: "#a83232", r: "#ff4530", // blood: deep, mid, burning (the cobra's eyes, the flaring eyes)
  7: "#f0d8a0", 8: "#cfa466", 9: "#9a6c3c", // sand
  V: "#221830", v: "#3e2c4e", // riddle tablet: backing, inner bevel
})
const BG = "#d9b878" // preview background only (desert sand)

const hash = (a, b) => { let t = (a * 374761393 + b * 668265263) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
const dir = (a) => [Math.cos(rad(a)), Math.sin(rad(a))] // screen degrees: 0 right, 90 down, 180 left, 270 up
const fill = (b, fn) => { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const k = fn(x, y); if (k) b.set(x, y, k) } return b }
const emit = (name, b) => sprite(name, { w: b.w, h: b.h }, b.str())
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

// material ramps, dark -> light (index = the sculpted tone 0..4)
const STONE = "dxXsS", GOLD = "DDYyg", LAPIS = "nBBbu"
const remat = (b, x, y, to, from = STONE) => { const i = from.indexOf(b.get(x, y)); if (i >= 0) b.set(x, y, to[i]) }
const darken = (b, x, y, n = 1, ramp = STONE) => { const i = ramp.lastIndexOf(b.get(x, y)); if (i >= 0) b.set(x, y, ramp[Math.max(0, i - n)]) }
const lighten = (b, x, y, n = 1, ramp = STONE) => { const i = ramp.lastIndexOf(b.get(x, y)); if (i >= 0) b.set(x, y, ramp[Math.min(4, i + n)]) }

// Clay: a height field built from balls and tubes, lit from the top-left and cut into 5 tones.
// This is what gives the statue its carved muscles: deep shadow under every bulge, a hot rim on top.
class Clay {
  constructor(w, h) { this.w = w; this.h = h; this.z = new Float32Array(w * h).fill(-99) }
  put(x, y, z) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = y * this.w + x; if (z > this.z[i]) this.z[i] = z }
  at(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? -99 : this.z[y * this.w + x] }
  ball(cx, cy, rx, ry, rz = Math.min(rx, ry), z0 = 0) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
        if (q <= 1.02) this.put(x, y, z0 + rz * Math.sqrt(Math.max(0, 1 - q)))
      }
    return this
  }
  tube(pts, radii, z0 = 0, k = 1) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2))
      for (let j = 0; j <= n; j++) { const t = j / n, r = radii[i] + (radii[i + 1] - radii[i]) * t; this.ball(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, r * k, z0) }
    }
    return this
  }
  clip(fn) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (fn(x, y)) this.z[y * this.w + x] = -99; return this }
  tone(x, y) {
    const z = this.at(x, y); if (z < -50) return -1
    const g = (ax, ay) => { const v = this.at(x + ax, y + ay); return v < -50 ? z - 1.6 : v }
    const nx = (g(-1, 0) - g(1, 0)) / 2, ny = (g(0, -1) - g(0, 1)) / 2
    const v = (nx * -0.53 + ny * -0.72 + 0.45) / Math.hypot(nx, ny, 1) // a low, raking sun
    return v >= 0.9 ? 4 : v >= 0.56 ? 3 : v >= 0.26 ? 2 : v >= -0.06 ? 1 : 0
  }
  paint(b, ramp = STONE, shift = 0) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const t = this.tone(x, y); if (t >= 0) b.set(x, y, ramp[Math.max(0, Math.min(4, t + shift))]) }
    return b
  }
}
// a crack along a polyline. Cold: a dark fissure with a lit lower lip. Hot: molten gold with a rim.
function crack(b, pts, on, hot = false) {
  const c = new Buf(b.w, b.h)
  for (let i = 0; i + 1 < pts.length; i++) c.line(...pts[i], ...pts[i + 1], "z")
  const core = [], rim = []
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    if (c.get(x, y) !== ".") { if (b.is(x, y, on)) core.push([x, y]) }
    else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => c.get(x + ax, y + ay) !== ".") && b.is(x, y, on)) rim.push([x, y, c.get(x - 1, y) !== "." || c.get(x, y - 1) !== "."])
  }
  if (hot) { for (const [x, y] of rim) b.set(x, y, "O"); for (const [x, y] of core) b.set(x, y, "z"); core.forEach(([x, y], i) => { if (i % 3 === 2) b.set(x, y, "o") }) }
  else { for (const [x, y, lit] of rim) if (lit) lighten(b, x, y); for (const [x, y] of core) b.set(x, y, "d") }
}
// hieroglyphs, 3x5 each
const GLYPHS = [
  [".#.", "#.#", ".#.", "###", ".#."], // ankh
  ["##.", ".##", ".##", ".#.", "##."], // ibis
  ["###", "#.#", "###", "..#", ".##"], // eye
  ["#.#", ".#.", "...", "#.#", ".#."], // water
  [".#.", ".##", ".#.", ".#.", "###"], // reed
  ["#.#", "###", ".#.", ".#.", ".#."], // sceptre
]
// carve a glyph two tones deep
function glyph(b, i, gx, gy) {
  const g = GLYPHS[i % GLYPHS.length]
  for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if (g[y][x] === "#" && b.is(gx + x, gy + y, STONE)) b.set(gx + x, gy + y, b.is(gx + x, gy + y, "dx") ? "d" : "x")
}

const META = {
  bodyPx: 32, height: 2.2, facing: "left",
  order: ["body", "paws", "head"], // back to front
  layers: {},
  props: {},
  anims: {},
}

// ---------------------------------------------------------------------------------------------
// body: a lying lion carved from sandstone, heavy shoulders and haunch, a folded and broken wing,
// a gold-and-lapis broad collar on the chest, a gold girdle, a register of hieroglyphs on the flank
//   chest: centre of the chest mass · ch: its half-height · back: top line [shoulder, mid, hip]
//   haunch: centre · tail: path from the rump to the blade · wing: lift in degrees (- = raised)
//   hot: the cracks flare gold (hurt)
// ---------------------------------------------------------------------------------------------
const TP = 8 // head-room above the old 56 px cell: the lifted wing (roar, crouch) needs it
const BW = 140, BH = 56 + TP, GY = 52 + TP
const SHOULDER = [46, 33 + TP] // fixed: the paws hang here
const dn = (pt) => [pt[0], pt[1] + TP] // the pose tables below are written without the head-room
const B_ANCHOR = [64, GY + 2]
function body(p) {
  const { ch = 20, hr = [16, 14], wing = 0, hot = false, fx } = p
  const chest = dn(p.chest || [38, 34]), back = (p.back || [[50, 19], [74, 22], [96, 24]]).map(dn), haunch = dn(p.haunch || [104, 39])
  const tail = (p.tail || [[118, 46], [127, 49], [134, 45], [133, 37]]).map(dn)
  const b = new Buf(BW, BH)
  const [cx, cy] = chest, [hx, hy] = haunch
  // --- the tail: stone, ending in a gold blade
  {
    const c = new Clay(BW, BH).tube(tail, tail.map((_, i) => 3 - (1.3 * i) / (tail.length - 1)))
    const t = c.paint(new Buf(BW, BH), STONE, -1)
    const [tx, ty] = tail[tail.length - 1]
    const bl = new Buf(BW, BH)
    bl.poly([[tx, ty - 7], [tx + 3, ty - 2], [tx, ty + 1], [tx - 3, ty - 2]], "y")
    bl.rim("y", "g", "Y"); bl.set(tx, ty - 2, "b")
    t.over(bl, "D")
    b.over(t)
  }
  // --- the wing, folded along the back: a gold arm, long stone primaries, two of them snapped
  {
    const R = [back[0][0] + 9, back[0][1] + 5], [wc, ws] = dir(wing)
    const P = (dx, dy) => [R[0] + dx * wc - dy * ws, Math.max(2.5, R[1] + dx * ws + dy * wc)]
    const arm = [P(0, 0), P(6, -13), P(20, -19)]
    const tips = [[59, -13, 1], [57, -7, 1], [51, -2, 0.6], [44, 1, 1], [35, 3, 0.7], [25, 4, 1]]
    const w = new Buf(BW, BH)
    tips.forEach(([dx, dy, cut], i) => {
      const base = i < 3 ? lerp(arm[2], arm[1], i / 3) : lerp(arm[1], arm[0], (i - 3) / 3)
      const tip = lerp(base, P(dx, dy), cut)
      const f = new Clay(BW, BH).tube([base, lerp(base, tip, 0.55), tip], cut < 1 ? [2.6, 3.1, 2.6] : [2.6, 3.2, 0.8], 0, 0.45).paint(new Buf(BW, BH), STONE, i > 3 ? -1 : 0)
      // the quill: a dark line along the feather
      const q = new Buf(BW, BH); q.line(...lerp(base, tip, 0.25), ...lerp(base, tip, cut < 1 ? 0.8 : 0.9), "x")
      fill(f, (x, y) => (q.get(x, y) !== "." && f.is(x, y, "sSX") ? "x" : null))
      if (cut < 1) { const [ex, ey] = tip.map(Math.round); f.set(ex + 1, ey - 1, "_"); f.set(ex + 2, ey, "_"); f.set(ex + 1, ey + 2, "_") } // the snapped end
      w.over(f, "d")
    })
    // coverts: a row of short scales under the arm, then the gold arm itself
    for (let i = 0; i < 7; i++) { const c0 = i < 3 ? lerp(arm[2], arm[1], (i + 0.5) / 3) : lerp(arm[1], arm[0], (i - 2.5) / 3); w.over(new Clay(BW, BH).ball(c0[0] + 3, c0[1] + 2.5, 3.2, 2.6, 2).paint(new Buf(BW, BH), STONE), "x") }
    const a = new Clay(BW, BH).tube(arm, [2.8, 2.3, 1.7]).paint(new Buf(BW, BH), GOLD)
    w.over(a, "d")
    b.over(w)
  }
  // --- torso: barrel, chest, shoulder blade, haunch, the hind foot tucked forward
  const top = [[cx + 2, cy - ch + 2], ...back, [hx, hy - hr[1]]]
  const topAt = (x) => { for (let i = 0; i + 1 < top.length; i++) if (x <= top[i + 1][0]) return top[i][1] + ((top[i + 1][1] - top[i][1]) * (x - top[i][0])) / (top[i + 1][0] - top[i][0]); return top[top.length - 1][1] }
  const C = new Clay(BW, BH)
  for (let x = cx + 2; x <= hx; x++) { const ty = topAt(x), r = (GY + 4 - ty) / 2; C.ball(x, ty + r, 2.5, r, 12, -4) }
  C.ball(cx, cy, 14, ch, 11, 1)                                   // chest
  C.ball(cx - 4, cy + 6, 9, 11, 10, 3)                            // the pectoral, pushed forward
  C.ball(back[0][0] + 8, back[0][1] + 8, 11, 8, 8, 2.5)           // shoulder blade
  C.ball(back[0][0] + 24, GY - 12, 9, 12, 8, 1.2)                 // ribcage
  C.ball(hx, hy, hr[0], hr[1], 12, 3)                             // haunch
  C.ball(hx - 7, GY - 8, 11, 9, 11, 5.5)                          // thigh and knee
  C.tube([[hx + 10, GY - 3], [hx - 13, GY - 2.5]], [3.8, 3.4], 12) // hind foot
  C.ball(hx - 17, GY - 2.6, 6, 3.7, 4, 13)
  for (const ox of [-22, -19, -16]) C.ball(hx + ox, GY - 1.4, 1.8, 1.9, 2, 15.5)
  C.clip((x, y) => y > GY)
  const t = C.paint(new Buf(BW, BH))
  // the belly and everything close to the ground sits in shadow
  fill(t, (x, y) => { if (y >= GY - 1 && x > cx - 6 && x < hx - 24) darken(t, x, y, y >= GY ? 2 : 1); return null })
  // --- the broad collar: rings of gold and lapis round the base of the neck, a row of drops
  const N = [cx - 5, cy - ch + 4]
  fill(t, (x, y) => {
    if (!t.is(x, y, STONE) || x > cx + 12) return null
    const r = Math.hypot(x - N[0], (y - N[1]) * 0.92), a = Math.atan2(y - N[1], x - N[0])
    if (r < 6.5) return null
    if (r < 8.5) remat(t, x, y, GOLD)
    else if (r < 9.6) remat(t, x, y, LAPIS)
    else if (r < 12) remat(t, x, y, GOLD)
    else if (r < 13) remat(t, x, y, LAPIS)
    else if (r < 14.2) remat(t, x, y, GOLD)
    else if (r < 16.2 && Math.floor(a * 6.2 + 20) % 2 === 0) remat(t, x, y, GOLD) // drops
    else if (r < 15.2) darken(t, x, y)                                            // their shadow on the chest
    return null
  })
  // --- the girdle: a gold band round the barrel, lapis studs
  const gx0 = back[0][0] + 12
  for (let y = 0; y <= GY; y++) {
    const ty = topAt(gx0 + 2), u = (y - ty) / (GY - ty), bow = Math.round(2.2 * Math.sin(Math.PI * Math.min(1, Math.max(0, u))))
    for (let i = -1; i < 5; i++) {
      const x = gx0 + bow + i
      if (!t.is(x, y, STONE)) continue
      if (i === -1 || i === 4) { darken(t, x, y, i === 4 ? 2 : 1); continue } // the groove it sits in
      remat(t, x, y, GOLD)
      if (i === 3) darken(t, x, y, 1, GOLD)
      if (i === 0) lighten(t, x, y, 1, GOLD)
      if ((i === 1 || i === 2) && (y - TP + 6) % 6 < 2) t.set(x, y, i === 1 && (y - TP + 6) % 6 === 0 ? "u" : "b")
    }
  }
  // --- the register: two ruled lines and a row of glyphs between girdle and haunch
  {
    const x0 = gx0 + 8, x1 = hx - hr[0] - 1, gy = Math.round((topAt((x0 + x1) / 2) + GY) / 2) - 5
    for (let x = x0; x <= x1; x++) { darken(t, x, gy - 2); darken(t, x, gy + 6) }
    for (let i = 0, x = x0 + 1; x + 2 <= x1; i++, x += 5) glyph(t, i + 1, x, gy)
    // and a cartouche on the haunch
    const kx = hx + 2, ky = hy - 6
    for (let y = 0; y < 13; y++) for (let x = 0; x < 7; x++) {
      const edge = x === 0 || x === 6 || y === 0 || y === 12, corner = (x === 0 || x === 6) && (y === 0 || y === 12)
      if (edge && !corner) darken(t, kx + x, ky + y)
    }
    glyph(t, 0, kx + 2, ky + 1); glyph(t, 2, kx + 2, ky + 7)
  }
  // --- weathering: fissures, and chips knocked out of the top line
  crack(t, [[hx - 10, hy - 11], [hx - 7, hy - 6], [hx - 9, hy - 2], [hx - 5, hy + 3]], STONE, hot)
  crack(t, [[hx + 11, hy - 7], [hx + 9, hy - 1], [hx + 12, hy + 4], [hx + 11, hy + 8]], STONE, hot)
  crack(t, [[back[1][0] - 4, back[1][1] + 1], [back[1][0] - 2, back[1][1] + 5], [back[1][0] - 5, back[1][1] + 8]], STONE, hot)
  crack(t, [[cx - 9, cy + 6], [cx - 7, cy + 10], [cx - 9, cy + 13], [cx - 6, cy + 16]], STONE, hot)
  for (const [x, n] of [[back[1][0] + 6, 1], [back[1][0] + 7, 2], [back[1][0] + 8, 1], [hx + 6, 1], [hx + 7, 1], [back[0][0] + 18, 1]]) {
    for (let y = 0, k = 0; y < BH && k < n; y++) if (t.get(x, y) !== ".") { t.set(x, y, "_"); k++ }
    for (let y = 0; y < BH; y++) if (t.get(x, y) !== ".") { lighten(t, x, y, 2); break }
  }
  // claws of the hind foot
  for (const ox of [-23, -20, -17]) { t.set(hx + ox, GY, "c"); t.set(hx + ox - 1, GY, "c") }
  b.over(t, "d")
  b.outline("k")
  if (fx) fx(b)
  const [tx, ty] = tail[tail.length - 1]
  const at = { neck: [cx - 2, cy - ch + 2], shoulder: SHOULDER, back: back[1], tail: [tx, ty] }
  return { b, at }
}
const B_FRAMES = {
  idle_0: {},
  idle_1: { chest: [38, 33], back: [[50, 18], [74, 21], [96, 24]], wing: -2 },
  // hit: rocks back, the cracks flare
  hurt: { chest: [40, 35], ch: 19, back: [[52, 21], [75, 23], [97, 25]], wing: 5, hot: true },
  // Paw Slam wind-up: chest low, haunch up, the wing lifts
  crouch: { chest: [37, 37], ch: 17, back: [[50, 24], [76, 21], [98, 21]], haunch: [104, 37], wing: -10 },
  // Roar / Sand Breath: chest thrown up
  roar: { chest: [37, 31], ch: 23, back: [[50, 15], [74, 20], [96, 24]], wing: -6 },
}
META.layers.body = { cell: [BW, BH], anchor: B_ANCHOR, frames: {} }
const B_NAMES = []
for (const [n, p] of Object.entries(B_FRAMES)) { const { b, at } = body(p); emit(`body_${n}`, b); META.layers.body.frames[`body_${n}`] = at; B_NAMES.push(`body_${n}`) }

// ---------------------------------------------------------------------------------------------
// paws: the two FRONT legs lying forward on the sand: a heavy shoulder under a gold pauldron,
// a gold-and-lapis bracer on each forearm, long bone claws
//   n / f: near / far leg as [shoulder, elbow, wrist, paw centre] · up: the near paw is raised
//   (claws are always out; `claws` is kept in the frame table for reference)
// ---------------------------------------------------------------------------------------------
const LP = 16 // room in front (left) of the old 72 px cell for the raised foreleg
const PW = 72 + LP, PH = 60, PP = [50 + LP, 30] // pivot = the body's shoulder
const fw = (pts) => pts.map(([x, y]) => [x + LP, y]) // the leg tables below are written without that room
const PGY = PP[1] + (GY - SHOULDER[1]) // the ground line in paw coordinates
function foreleg(b, [s, e, w, pw], far, { up = false } = {}) {
  const C = new Clay(PW, PH), sh = far ? -1 : 0
  if (far) C.tube([e, w], [4.6, 4]) // the far upper arm is hidden behind the chest
  else { C.tube([s, e, w], up ? [7.6, 7, 5.8] : [7.6, 6.2, 4.4]); C.ball(s[0], s[1] - 1, 8.6, 8.2, 8, 2); C.ball(e[0] + 1.5, e[1] - 0.5, 5.6, 5.4, 6, 1.5) }
  const toes = []
  // the raised paw hangs off a bent wrist: a broad mitt turned down and forward, the toes along its
  // lower edge. (pu = the way the paw points, pv = across it)
  const pl = Math.hypot(pw[0] - w[0], pw[1] - w[1]) || 1, pu = [(pw[0] - w[0]) / pl, (pw[1] - w[1]) / pl], pv = [-pu[1], pu[0]]
  if (up) {
    C.ball(w[0], w[1], 6, 6, 5.5, 0.5)                                  // the wrist knuckle, the highest point
    C.tube([w, pw], [5.8, 7], 0.5)
    C.ball(pw[0], pw[1], 7.8, 7.2, 6, 1)
    for (const k of [-5.6, -1.8, 2, 5.6]) { const t0 = [pw[0] + pu[0] * 6 + pv[0] * k, pw[1] + pu[1] * 6 + pv[1] * k - Math.abs(k) * 0.25]; C.ball(t0[0], t0[1], 2.6, 2.6, 2.6, 4); toes.push(t0) }
  } else {
    C.ball(pw[0], pw[1] - 0.8, 8.4, 4.8, 5, 1)
    for (const ox of [-7, -3.2, 0.6]) { C.ball(pw[0] + ox, pw[1] + 1.3, 2.6, 2.7, 2.6, 4); toes.push([pw[0] + ox, pw[1] + 1.3]) }
  }
  const t = C.paint(new Buf(PW, PH), STONE, sh)
  // the bracer: a gold cuff on the forearm, a lapis band through the middle
  const [ex, ey] = e, [wx, wy] = w, L = Math.hypot(wx - ex, wy - ey), ux = (wx - ex) / L, uy = (wy - ey) / L
  fill(t, (x, y) => {
    const along = (x - ex) * ux + (y - ey) * uy, off = Math.abs((x - ex) * -uy + (y - ey) * ux)
    if (off > 7 || along < L * 0.4 || along > L * 0.86 || !t.is(x, y, STONE)) return null
    const q = (along - L * 0.4) / (L * 0.46)
    remat(t, x, y, q > 0.4 && q < 0.6 ? LAPIS : GOLD)
    if (q < 0.1 || q > 0.9) darken(t, x, y, 1, GOLD)
    return null
  })
  // the pauldron: a gold cap over the top of the shoulder, studded
  if (!far) {
    const cap = (x, y) => Math.hypot(x - s[0], y - s[1] + 1) < 9.5 && y - s[1] < -3 - Math.abs(x - s[0]) * 0.3
    fill(t, (x, y) => { if (cap(x, y) && t.is(x, y, STONE)) remat(t, x, y, GOLD); return null })
    fill(t, (x, y) => (cap(x, y) && !cap(x, y + 1) && t.get(x, y) !== "." ? "D" : null)) // its lower lip
    t.rect(s[0] - 1, s[1] - 7, 2, 2, "b"); t.set(s[0] - 1, s[1] - 7, "u")
    // carved muscle: the triceps line down the upper arm
    const m = new Buf(PW, PH); m.line(s[0] + 3, s[1] + 3, e[0] + 3, e[1] - 4, "x")
    fill(t, (x, y) => { if (m.get(x, y) !== "." && t.is(x, y, "sSX")) darken(t, x, y); return null })
  }
  // toe splits
  for (let i = 0; i + 1 < toes.length; i++) { const [mx, my] = lerp(toes[i], toes[i + 1], 0.5); darken(t, Math.round(mx), Math.round(my), 2); if (!up) darken(t, Math.round(mx), Math.round(my) - 1, 1) }
  b.over(t, "d")
  // claws: bone hooks, a shaded underside
  for (const [tx, ty] of toes) {
    const x = Math.round(tx), y = Math.round(ty), c1 = far ? "S" : "c", c2 = far ? "X" : "S"
    if (up) {
      // a long hook: leaves the toe the way the paw points, then curls straight down
      let px = tx + pu[0] * 2.6, py = ty + pu[1] * 2.6
      for (let i = 0; i < 7; i++) {
        const q = i / 6, ux = pu[0] * (1 - q) - 0.3 * q, uy = pu[1] * (1 - q) + q, ul = Math.hypot(ux, uy)
        const cx = Math.round(px), cy = Math.round(py)
        b.set(cx, cy, c1); if (i < 4) b.set(cx + 1, cy, i < 2 ? c1 : c2)
        px += ux / ul; py += uy / ul
      }
    }
    else { for (const [ax, ay, k] of [[-2, 1, c1], [-3, 1, c1], [-3, 2, c2], [-4, 2, c1], [-5, 3, c1], [-4, 3, c2]]) b.set(x + ax, y + ay, k) }
  }
}
function paws(p) {
  const { n, f, up = false, fx } = p
  const b = new Buf(PW, PH)
  foreleg(b, f, true)
  const nb = new Buf(PW, PH)
  foreleg(nb, n, false, { up })
  b.over(nb, "d")
  b.outline("k")
  // where the legs lie over the body the outline is a soft carved line, not a hard black one
  fill(b, (x, y) => (b.get(x, y) === "k" && y > 19 && y < PGY - 1 && ((x - 42 - LP) / 11) ** 2 + ((y - 32) / 16) ** 2 < 1 ? "d" : null))
  fill(b, (x, y) => (b.get(x, y) === "k" && y > 22 && y < PGY - 2 && x > 46 + LP && x < PW - 1 ? "d" : null))
  // nothing below the sand
  for (let y = PGY + 2; y < PH; y++) for (let x = 0; x < PW; x++) b.d[y][x] = "."
  if (fx) fx(b)
  return { b, at: { pawN: n[3].map(Math.round), pawF: f[3].map(Math.round) } }
}
const FAR_REST = fw([[54, 27], [48, 43], [34, PGY - 5], [25, PGY - 5]])
const L_FRAMES = {
  rest: { n: fw([[50, 30], [45, 44], [27, PGY - 4], [16, PGY - 4]]), f: FAR_REST },
  // the near paw lifts high, claws out
  raise: { n: fw([[50, 30], [31, 35], [6, 7], [0, 15]]), f: FAR_REST, claws: true, up: true },
  // ... and slams down: claws in the sand, the ground splits, dust in front
  slam: { n: fw([[50, 30], [43, 44], [23, PGY - 4], [12, PGY - 4]]), f: FAR_REST, claws: true,
    fx: (b) => {
      for (const [x, y, k] of [[2, PGY - 1, "8"], [1, PGY - 3, "7"], [3, PGY - 7, "7"], [5, PGY - 10, "8"], [0, PGY - 8, "8"], [2, PGY - 12, "7"], [8, PGY - 12, "9"], [0, PGY - 14, "9"]]) b.set(x + LP, y, k)
    } },
}
META.layers.paws = { cell: [PW, PH], pivot: PP, attach: { to: "body", point: "shoulder" }, frames: {} }
const L_NAMES = []
for (const [n, p] of Object.entries(L_FRAMES)) { const { b, at } = paws(p); emit(`paws_${n}`, b); META.layers.paws.frames[`paws_${n}`] = at; L_NAMES.push(`paws_${n}`) }

// ---------------------------------------------------------------------------------------------
// head: a stern pharaoh's face in stone under a striped nemes headdress, the cobra on the brow,
// a plaited false beard. The eyes are narrow slits that burn.
//   tilt: shear (+ = leans back) · dy: face drops (bow) · eyes: open | flare | shut
//   The mouth never opens: the roar and the breath are told by the eyes, which flare white-hot in a
//   blood-red blaze (flare).
//   set: normal | glow | storm (phase 2) · flick: 0 | 1 (storm sand flicker)
// ---------------------------------------------------------------------------------------------
const HW = 56, HH = 56, HP = [30, 45] // pivot = base of the neck (neck, lappets and beard overlap the chest)
const FX = 11, FY = 18 // where the face grid sits
const DROP = 5 // the whole head sits this low on the shoulders: a hunched, heavy carriage
// E / e = near / far eye · the brows are cut deep and slant down to the nose
const FACE = EL.G("face", `
  ..sSSSSSSSSSSSSsX.
  ..sSSSSSSSSSSsssXX
  .xxsSSSSssssxxxsXX
  .xdddsSSdddddxxxXX
  .ddeexSSddEEEEdxsX
  ..XddXSSXxddddxssX
  ..sXXsSSXsXXXXsssX
  ..sssSSSXXSSSSssXX
  .ssSSSSSXXsSSssXXx
  sSSSSSSsxXXsssXXXx
  sXdxXdxxXXXsXXXXx.
  .xXsssXXXsssXXxxx.
  .dddddddddXXXXxxx.
  .dXsSSSsXXdXXxxx..
  ..xXsssXXXXXxxx...
  ..sSSSSSssXXxx....
  ..sSSSSssXXxx.....
  ...sSssXXXxx......
  ....XXXXxx........`)
function head(p, set, flick = 0) {
  const { tilt = 0, dy = 0, eyes = "open", fx } = p
  const flare = eyes === "flare", glow = set !== "normal" && eyes !== "shut" && !flare, storm = set === "storm"
  let b = new Buf(HW, HH)
  // nemes stripes: 2 px lapis / 2 px gold, bowed round the head; mode: 0 lit · 1 in shade
  const stripes = (bb, mode) => fill(bb, (x, y) => {
    if (bb.get(x, y) !== "q") return null
    const band = Math.floor((y + 0.011 * (x - 26) ** 2) / 2) & 1
    let t = mode ? 1 : 3
    if (!mode) {
      if ((x - 26) * 0.55 + (y - 14) * 0.8 < -5.2) t = 4                   // the crown of the dome catches the sun
      if (x - 41 - (y - 14) * 0.34 > 0) t = 2                              // the back of the hood turns away
      if (x - 46 - (y - 14) * 0.34 > 0) t = 1
    }
    if (bb.get(x + 1, y) === "." || bb.get(x, y + 1) === ".") t = Math.max(0, t - 1)
    return (band ? LAPIS : GOLD)[mode ? Math.min(t, 2) : t]
  })
  // far side: the hood's far wing and lappet, in shade behind the face
  const far = new Buf(HW, HH)
  far.poly([[13, 11], [9, 19], [5, 31], [6, 35], [13, 34], [15, 20]], "q")
  far.poly([[8, 33], [13, 33], [14, 44], [9, 44]], "q")
  stripes(far, 1)
  b.over(far)
  // hood: the dome and the near wing, flaring out to a hard point over the shoulder
  const hood = new Buf(HW, HH)
  hood.ellipse(25, 14, 13, 9, "q")
  hood.poly([[29, 5], [37, 8], [43, 15], [48, 25], [52, 38], [49, 41], [37, 40], [34, 28], [31, 16]], "q")
  stripes(hood, 0)
  // inside the hood, behind the neck: deep shade
  fill(hood, (x, y) => { if (x < 39 - (y - 28) * 0.1 && y > 27 && x > 30) { const k = hood.get(x, y); if (GOLD.includes(k)) hood.set(x, y, "D"); else if (LAPIS.includes(k)) hood.set(x, y, "n") } return null })
  b.over(hood, "n")
  // neck: a thick stone column, in the shadow of the jaw
  const neck = new Clay(HW, HH).tube([[25, 33], [26.5, 51]], [6, 6.6]).paint(new Buf(HW, HH), STONE, -1)
  fill(neck, (x, y) => { if (y < 40 - (x - 20) * 0.25) darken(neck, x, y, 2); else if (y < 42 - (x - 20) * 0.25) darken(neck, x, y, 1); return null })
  b.over(neck, "d")
  // the face
  const face = new Buf(HW, HH)
  const rowsF = FACE
  face.grid(FX, FY, rowsF)
  // ear, set against the hood
  face.grid(28, 21, ["sS.", "SsX", "sxX", "SxX", "sXx", ".Xx"])
  b.over(face, "d")
  // the false beard: a gold plait bound in lapis, curling forward at the tip
  {
    const by = FY + rowsF.length - 1, bd = new Buf(HW, HH)
    for (let i = 0; i < 10; i++) {
      const y = by + i, wdt = i < 2 ? 3 : i < 8 ? 4 : 5, x0 = 15 - (i >= 8 ? 1 : 0)
      for (let j = 0; j < wdt; j++) bd.set(x0 + j, y, i % 3 === 2 ? (j === 0 ? "u" : j === wdt - 1 ? "n" : "b") : j === 0 ? "g" : j === wdt - 1 ? "D" : (i + j) % 2 ? "y" : "Y")
    }
    bd.set(13, by + 9, "y"); bd.set(13, by + 8, "Y")
    b.over(bd, "d")
  }
  // near lappet, falling in front of the shoulder
  const nearL = new Buf(HW, HH)
  nearL.poly([[31, 30], [38, 30], [40, 47], [32, 47]], "q")
  stripes(nearL, 0)
  fill(nearL, (x, y) => (nearL.get(x, y) !== "." && y >= 45 ? (x < 34 ? "y" : "Y") : null)) // its gold hem
  b.over(nearL, "n")
  // the brow band, and the cobra rearing off it
  for (let x = 12; x <= 30; x++) { const y = Math.round(17.2 - (x - 12) * 0.13); b.set(x, y, x < 15 ? "Y" : "y"); b.set(x, y - 1, x < 22 ? "g" : "y"); b.set(x, y + 1, "D") }
  {
    const cb = new Buf(HW, HH)
    cb.grid(14, 4, [
      "..ggy..",
      ".gyyyD.",
      ".yIyID.",
      "..yyD..",
      ".gyyyD.",
      "gyubyyD",
      "gybbyYD",
      "gyybyYD",
      ".gybYD.",
      ".gyyYD.",
      "..yyD..",
      "..yYD.."])
    b.over(cb, "n")
  }
  // eyes: narrow slits. normal = banked embers · glow / storm = white-hot · shut = a carved line
  const eyeN = [FX + 11, FY + 4], eyeF = [FX + 3, FY + 4]
  fill(b, (x, y) => {
    const k = b.get(x, y); if (k !== "E" && k !== "e") return null
    if (eyes === "shut") return "x"
    if (flare) return k === "E" ? (x === FX + 10 || x === FX + 13 ? "z" : "W") : "W"
    if (glow) return k === "E" ? (x === FX + 10 || x === FX + 13 ? "z" : "W") : x === FX + 3 ? "z" : "W"
    return k === "E" ? (x === FX + 11 ? "z" : x === FX + 12 ? "o" : "O") : x === FX + 3 ? "O" : "o"
  })
  if (glow) {
    // the fire spills into the sockets and onto the cheek
    for (const [x, y] of [[FX + 9, FY + 4], [FX + 14, FY + 4], [FX + 10, FY + 5], [FX + 11, FY + 5], [FX + 12, FY + 5], [FX + 13, FY + 5], [FX + 11, FY + 3], [FX + 12, FY + 3], [FX + 2, FY + 4], [FX + 3, FY + 5], [FX + 4, FY + 5]]) b.set(x, y, "o")
    for (const [x, y] of [[FX + 13, FY + 3], [FX + 10, FY + 3], [FX + 3, FY + 3]]) b.set(x, y, "O")
  }
  if (flare) {
    // the blaze: burning red fills the sockets, a darker red halo stains the brow and the cheek
    const hot = [[FX + 9, FY + 4], [FX + 14, FY + 4], [FX + 10, FY + 5], [FX + 11, FY + 5], [FX + 12, FY + 5], [FX + 13, FY + 5], [FX + 10, FY + 3], [FX + 11, FY + 3], [FX + 12, FY + 3], [FX + 13, FY + 3], [FX + 2, FY + 4], [FX + 5, FY + 4], [FX + 3, FY + 5], [FX + 4, FY + 5], [FX + 3, FY + 3], [FX + 4, FY + 3]]
    const halo = [[FX + 8, FY + 4], [FX + 15, FY + 4], [FX + 9, FY + 5], [FX + 14, FY + 5], [FX + 11, FY + 6], [FX + 12, FY + 6], [FX + 9, FY + 3], [FX + 14, FY + 3], [FX + 11, FY + 2], [FX + 12, FY + 2], [FX + 1, FY + 4], [FX + 2, FY + 5], [FX + 5, FY + 5], [FX + 3, FY + 6], [FX + 2, FY + 3], [FX + 5, FY + 3], [FX + 3, FY + 2]]
    for (const [x, y] of halo) if (b.is(x, y, STONE)) b.set(x, y, "i")
    for (const [x, y] of hot) b.set(x, y, "r")
  }
  // weathering: a chipped hood and one old fissure in phase 1; in phase 2 the face splits open
  const C1 = [[FX + 15, FY - 1], [FX + 14, FY + 2], [FX + 15, FY + 6], [FX + 13, FY + 9], [FX + 14, FY + 12]]
  if (!storm) {
    crack(b, C1.slice(2), STONE, false)
    b.set(44, 16, "_"); b.set(45, 17, "_"); b.set(45, 18, "_")
  } else {
    crack(b, C1, STONE + GOLD, true)
    crack(b, [[FX + 7, FY], [FX + 8, FY + 2], [FX + 7, FY + 3]], STONE, true)
    crack(b, [[38, 10], [41, 16], [39, 21], [43, 27], [42, 32]], GOLD + LAPIS, true)
    // a chunk of the headdress broken off at the top, and the hood's point snapped
    for (const [x, y] of [[33, 5], [34, 5], [35, 6], [36, 6], [34, 6], [35, 7], [36, 7], [37, 7], [37, 8], [38, 8], [36, 8], [44, 16], [45, 17], [45, 18], [46, 19], [51, 38], [52, 38], [51, 39], [50, 40]]) b.set(x, y, "_")
  }
  b = new Buf(HW, HH).over(b, null, 0, dy + DROP)
  if (tilt) b = b.shear(tilt, HP[1])
  b.outline("k")
  // the neck, beard and lappets lie over the chest: a soft carved line there instead of the black outline
  fill(b, (x, y) => (b.get(x, y) === "k" && y >= 44 && x > 12 && x < 44 ? "d" : null))
  const sh = (pt) => [Math.round(pt[0] + (HP[1] - pt[1] - dy - DROP) * tilt), pt[1] + dy + DROP]
  // glow: short rays off the lit eyes
  if (glow) {
    const [nx, ny] = sh(eyeN), [fx2, fy] = sh(eyeF)
    for (const [x, y, k] of [[nx + 5, ny - 2, "z"], [nx + 6, ny - 3, "o"], [nx + 4, ny - 1, "z"], [fx2 - 3, fy - 1, "z"], [fx2 - 4, fy - 2, "o"]]) b.set(x, y, k)
  }
  // phase 2: sand whirling round the head
  if (storm) for (let i = 0; i < 18; i++) {
    const a = i * 20 + flick * 10, [dx, dy2] = dir(a), R = 24 + (i % 3) * 2
    const x = Math.round(27 + dx * R), y = Math.round(24 + DROP + dy + dy2 * R * 0.72)
    if (b.get(x, y) === ".") { b.set(x, y, i % 2 ? "7" : "8"); if (i % 3 === flick && b.get(x + (dy2 > 0 ? -1 : 1), y) === ".") b.set(x + (dy2 > 0 ? -1 : 1), y, "7") }
  }
  // flare: the blaze licks up off both eyes
  if (flare) {
    const [nx, ny] = sh(eyeN), [fx2, fy] = sh(eyeF)
    for (const [x, y, k] of [[nx + 4, ny - 1, "z"], [nx + 5, ny - 2, "r"], [nx + 6, ny - 3, "r"], [nx + 7, ny - 4, "i"], [nx + 1, ny - 3, "r"], [nx + 1, ny - 4, "i"], [fx2 - 3, fy - 1, "z"], [fx2 - 4, fy - 2, "r"], [fx2 - 5, fy - 3, "i"], [fx2, fy - 3, "r"]]) b.set(x, y, k)
  }
  if (fx) fx(b)
  return { b, at: { mouth: sh([FX + 4, FY + 12]), eyeN: sh(eyeN), eyeF: sh(eyeF), crown: sh([27, 5]), riddle: sh([27, 2]) } }
}
const H_POSES = {
  idle: {},
  roar: { tilt: 0.1, dy: -1, eyes: "flare" },
  hurt: { tilt: 0.18, dy: 1, eyes: "shut" },
}
const H_LIST = [
  ["head_idle", "idle", "normal"], ["head_roar", "roar", "normal"], ["head_hurt", "hurt", "normal"],
  ["head_glow_idle", "idle", "glow"], ["head_glow_roar", "roar", "glow"],
  ["head_storm_idle_0", "idle", "storm", 0], ["head_storm_idle_1", "idle", "storm", 1], ["head_storm_roar", "roar", "storm", 0], ["head_storm_hurt", "hurt", "storm", 1],
]
META.layers.head = { cell: [HW, HH], pivot: HP, attach: { to: "body", point: "neck" }, sets: { normal: [], glow: [], storm: [] }, frames: {} }
const H_NAMES = []
for (const [name, pose, set, flick] of H_LIST) {
  const { b, at } = head(H_POSES[pose], set, flick)
  emit(name, b); META.layers.head.frames[name] = at; META.layers.head.sets[set].push(name); H_NAMES.push(name)
}


// ---------------------------------------------------------------------------------------------
// props
// ---------------------------------------------------------------------------------------------
// Riddle symbols: a white shield (BLOCK) and a white-and-gold wing (DODGE) on a dark tablet with a gold rim
function tablet(n) {
  const b = new Buf(n, n)
  b.rect(1, 0, n - 2, n, "y"); b.rect(0, 1, n, n - 2, "y")
  b.rect(1, 1, n - 2, n - 2, "V")
  b.rect(1, 1, n - 2, 1, "v"); b.rect(1, 1, 1, n - 2, "v")
  b.set(1, 1, "y"); b.set(n - 2, 1, "y"); b.set(1, n - 2, "y"); b.set(n - 2, n - 2, "y")
  for (let i = 1; i < n - 1; i++) { b.set(i, n - 1, "Y"); b.set(n - 1, i, "Y") } // the rim's shaded side
  return b
}
const RIDDLE = {
  shield_16: `
    ................
    ................
    ................
    ....yyyyyyyy....
    ....yWWWWWWy....
    ....yWWWWWwy....
    ....yWWyyWwy....
    ....yWyYYyWy....
    ....yWWyyWwy....
    ....yWWWWWwy....
    .....yWWWwy.....
    .....yWWWwy.....
    ......yWwy......
    .......yy.......
    ................
    ................`,
  wing_16: `
    ................
    ................
    ..........yyyy..
    ........yyyyyy..
    ......yyyyyyyW..
    .....yyyyyyWW...
    ....WWWWWWWWW...
    ...WWWWWWWWW....
    ...WWWwWWWW.....
    ..WWWwWWWw......
    ..WWwWWwWW......
    ..WwWWwWW.......
    ..W.WW.W........
    ....W...........
    ................
    ................`,
  shield_24: `
    ........................
    ........................
    ........................
    .....yyyyyyyyyyyyyy.....
    .....yWWWWWWWWWWWWy.....
    .....yWWWWWWWWWWWwy.....
    .....yWWWWWWWWWWWwy.....
    .....yWWWWWyyWWWWwy.....
    .....yWWWWyYYyWWWwy.....
    .....yWWWyYyyYyWWwy.....
    .....yWWWyYyyYyWWwy.....
    .....yWWWWyYYyWWWwy.....
    .....yWWWWWyyWWWWwy.....
    ......yWWWWWWWWWwy......
    ......yWWWWWWWWWwy......
    .......yWWWWWWWwy.......
    ........yWWWWWwy........
    .........yWWWwy.........
    ..........yWwy..........
    ...........yy...........
    ........................
    ........................
    ........................
    ........................`,
  wing_24: `
    ........................
    ........................
    ........................
    .............yyyyyyy....
    ...........yyyyyyyyy....
    .........yyyyyyyyyyy....
    ........yyyyyyyyyyyW....
    .......yyyyyyyyyyWW.....
    ......yyyyyyyyyWWWW.....
    .....WWWWWWWWWWWWWW.....
    ....WWWWWWWWWWWWWWW.....
    ....WWWWWWWWWWWWWW......
    ...WWWWWwWWWWWwWW.......
    ...WWWWwWWWWWwWW........
    ..WWWWwWWWWwWWW.........
    ..WWWwWWWWwWWW..........
    ..WWwWWWWwWWW...........
    ..WWwWWWwWWW............
    ..WwWWWwWWW.............
    ..W.WWW.WW..............
    ....WW..W...............
    ....W...................
    ........................
    ........................`,
}
for (const [name, grid] of Object.entries(RIDDLE)) {
  const n = +name.split("_")[1], t = tablet(n)
  const rows = grid.trim().split("\n").map((r) => r.trim())
  const sym = new Buf(n, n)
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] !== ".") sym.set(x, y, r[x]) })
  // a dark drop shadow under the symbol so it pops off the tablet
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (sym.get(x, y) !== "." && sym.get(x + 1, y + 1) === "." && t.get(x + 1, y + 1) === "V") t.set(x + 1, y + 1, "k")
  t.over(sym)
  emit(`riddle_${name}`, t)
  META.props[`riddle_${name}`] = { anchor: [n / 2, n] } // anchor = bottom centre (sits on the riddle point)
}

// Sand Breath: a cone of sand blasting left from the mouth (anchor = the right end, at the mouth)
const BRW = 72, BRH = 36
function breath(f) {
  const b = new Buf(BRW, BRH), mx = BRW - 2, my = BRH / 2
  fill(b, (x, y) => {
    const dx = mx - x, dy = y - my
    if (dx < 0) return null
    const hw = 1.5 + dx * 0.24 + Math.sin(dx * 0.5 + f * 2) * 1.2
    if (Math.abs(dy) > hw) return null
    const u = Math.abs(dy) / hw, odd = (x + y) % 2
    // streaks along the blast
    const streak = Math.sin(dy * 1.7 + dx * 0.08 + f * 1.9) > 0.55
    if (u > 0.82) return odd ? "9" : null     // ragged, see-through edge
    if (dx > BRW - 16 && u > 0.55) return odd ? "8" : null
    if (u > 0.62) return streak ? "8" : "9"
    return streak ? (dx < 30 ? "S" : "7") : u < 0.3 && dx < 26 ? "7" : "8"
  })
  // clumps tumbling in the cone
  for (let i = 0; i < 10; i++) {
    const dx = 8 + ((i * 13 + f * 9) % 58), dy = (hash(i, f + 3) - 0.5) * dx * 0.36
    b.disc(mx - dx, my + dy, i % 3 ? 1 : 1.5, i % 2 ? "x" : "9")
  }
  // the far end puffs out
  for (let i = 0; i < 7; i++) { const y = my - 14 + i * 7 + (f % 2), x = 3 + (i % 2) * 2 + f; b.disc(x, y, 2.4, "8"); b.disc(x - 0.5, y - 0.5, 1.3, "7") }
  // a dark, broken rim so the cone reads on sand
  const rim = []
  for (let y = 0; y < BRH; y++) for (let x = 0; x < BRW; x++) if (b.get(x, y) === "." && (x + y) % 2 === 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => b.get(x + ax, y + ay) !== ".")) rim.push([x, y])
  for (const [x, y] of rim) b.set(x, y, "K")
  return b
}
for (let f = 0; f < 3; f++) { emit(`breath_${f}`, breath(f)); META.props[`breath_${f}`] = { anchor: [BRW - 2, BRH / 2] } }

// the sandstorm overlay: a 32x32 tile that repeats in both directions (streaks blowing left)
function storm() {
  const b = new Buf(32, 32)
  const put = (x, y, k) => b.set(((x % 32) + 32) % 32, ((y % 32) + 32) % 32, k)
  for (let i = 0; i < 12; i++) {
    const x0 = Math.floor(hash(i, 21) * 32), y0 = Math.floor(hash(21, i) * 32), len = 6 + Math.floor(hash(i, 22) * 8)
    for (let j = 0; j < len; j += 1) if ((j + i) % 2 === 0 || j < 3) put(x0 + j, y0 + Math.floor(j / 4), j < 2 ? "7" : j < len - 3 ? "8" : "9")
  }
  for (let i = 0; i < 20; i++) put(Math.floor(hash(i, 31) * 32), Math.floor(hash(31, i) * 32), i % 3 ? "8" : "7")
  return b
}
emit("sandstorm", storm())
META.props.sandstorm = { anchor: [16, 16], tile: [32, 32] } // repeat in both directions; draw see-through holes as is

// debris: sandstone chunks, a gold shard, a headdress chip
sprite("debris_block", { outline: "k" }, `
  .SSs.
  SSssX
  sssXX
  .sXX.`)
sprite("debris_chip", { outline: "k" }, `
  .Ss
  SsX
  sX.`)
sprite("debris_shard", { outline: "k" }, `
  .z.
  zoo
  .oO
  ..O`)
sprite("debris_stripe", { outline: "k" }, `
  yyb
  ybb
  bby`)
for (const n of ["debris_block", "debris_chip", "debris_shard", "debris_stripe"]) META.props[n] = { anchor: [2, 2] }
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
AN.idle = Aa(["body_idle_0", "body_idle_1"], 700, { loop: true })
AN.hurt = Aa(["body_hurt"], [320])
AN.crouch = Aa(["body_crouch"], [400])
AN.roar = Aa(["body_idle_0", "body_roar", "body_roar", "body_idle_1"], [160, 420, 380, 220])
AN.slam = Aa(["body_crouch", "body_roar", "body_crouch", "body_idle_0"], [380, 260, 200, 240], { impact: [2] })  // with paws_slam
AN.paws_rest = Aa(["paws_rest"], [400])
AN.paws_raise = Aa(["paws_raise"], [400])
AN.paws_slam = Aa(["paws_rest", "paws_raise", "paws_slam", "paws_rest"], [380, 260, 200, 240], { impact: [2] })   // Paw Slam
for (const [sfx, pre] of [["", "head_"], ["_glow", "head_glow_"], ["_p2", "head_storm_"]]) {
  const idle = sfx === "_p2" ? [`${pre}idle_0`, `${pre}idle_1`] : [`${pre}idle`]
  AN["head_idle" + sfx] = sfx === "_p2" ? Aa(idle, 140, { loop: true }) : Aa(idle, [400])
  AN["head_roar" + sfx] = Aa([idle[0], `${pre}roar`, `${pre}roar`, idle[idle.length - 1]], [160, 420, 380, 220])
  // Sand Breath: rear up, the breath leaves on frame 1 (phase 2: twice, frames 1 and 3)
  AN["head_breath" + sfx] = sfx === "_p2"
    ? Aa([idle[0], `${pre}roar`, idle[1], `${pre}roar`, idle[0]], [360, 420, 200, 420, 200], { impact: [1, 3] })
    : Aa([idle[0], `${pre}roar`, idle[0]], [360, 520, 220], { impact: [1] })
}
AN.head_hurt = Aa(["head_hurt"], [320])
AN.head_hurt_p2 = Aa(["head_storm_hurt"], [320])
AN.breath = Aa(["breath_0", "breath_1", "breath_2"], [80, 80, 80], { loop: true })

sheet("sphinx", [...B_NAMES, ...L_NAMES, ...H_NAMES, ...P_NAMES], { cols: 5 })

// ---------------------------------------------------------------------------------------------
// previews: contact sheets and composed mock-ups (layers attached at their pivots)
// ---------------------------------------------------------------------------------------------
const contact = (name, list, w, h, cols) => sprite(name, { w: w * cols, h: h * Math.ceil(list.length / cols) },
  rect(0, 0, w * cols, h * Math.ceil(list.length / cols), BG),
  ...list.map((n, i) => stamp(n, (i % cols) * w, Math.floor(i / cols) * h)))
contact("sphinx_contact_body", B_NAMES, BW, BH, 3)
contact("sphinx_contact_paws", L_NAMES, PW, PH, 3)
contact("sphinx_contact_head", H_NAMES, HW, HH, 5)
sprite("sphinx_contact_props", { w: 260, h: 80 }, rect(0, 0, 260, 80, BG),
  stamp("riddle_shield_16", 4, 4), stamp("riddle_wing_16", 24, 4), stamp("riddle_shield_24", 44, 4), stamp("riddle_wing_24", 72, 4),
  stamp("breath_0", 100, 2), stamp("breath_1", 180, 2), stamp("breath_2", 100, 40),
  stamp("sandstorm", 180, 42), stamp("sandstorm", 212, 42), stamp("debris_block", 4, 40), stamp("debris_chip", 14, 40), stamp("debris_shard", 22, 40), stamp("debris_stripe", 30, 40))

// the Sphinx at (x, y) = top-left of the body cell
function mock(x, y, bodyF, pawsF, headF) {
  const at = META.layers.body.frames[bodyF]
  const paw = stamp(pawsF, x + at.shoulder[0] - PP[0], y + at.shoulder[1] - PP[1]), hd = stamp(headF, x + at.neck[0] - HP[0], y + at.neck[1] - HP[1])
  // the raised foreleg crosses the face: the runtime draws paws_raise in front of the head
  return pawsF === "paws_raise" ? [stamp(bodyF, x, y), hd, paw] : [stamp(bodyF, x, y), paw, hd]
}
const riddleAt = (x, y, bodyF, headF) => {
  const at = META.layers.body.frames[bodyF], r = META.layers.head.frames[headF].riddle
  return [x + at.neck[0] - HP[0] + r[0], y + at.neck[1] - HP[1] + r[1]]
}
const MH = 120, TOP = 52 - TP // y of the body cell in the mock-ups
const bar = (x) => rect(x, TOP + GY - 31, 3, 32, "k") // the hero's height
const ground = rect(0, TOP + GY + 1, 600, MH - TOP - GY - 1, "#cfa466")
{
  const [rx, ry] = riddleAt(20, TOP, "body_idle_0", "head_glow_idle")
  sprite("sphinx_mock_p1", { w: 480, h: MH }, rect(0, 0, 480, MH, BG), ground, bar(6),
    ...mock(20, TOP, "body_idle_0", "paws_rest", "head_glow_idle"),
    stamp("riddle_shield_16", rx - 28, ry - 16), stamp("riddle_wing_16", rx - 8, ry - 16), stamp("riddle_shield_16", rx + 12, ry - 16),
    ...mock(170, TOP, "body_crouch", "paws_raise", "head_idle"),
    ...mock(320, TOP, "body_roar", "paws_slam", "head_roar"))
}
{
  const at = META.layers.body.frames.body_roar, m = META.layers.head.frames.head_storm_roar.mouth
  const mx = 170 + at.neck[0] - HP[0] + m[0], my = TOP + at.neck[1] - HP[1] + m[1]
  const tiles = []
  for (let ty = 0; ty < MH; ty += 32) for (let tx = 0; tx < 480; tx += 32) tiles.push(stamp("sandstorm", tx, ty))
  const [rx, ry] = riddleAt(20, TOP, "body_idle_1", "head_storm_idle_0")
  sprite("sphinx_mock_p2", { w: 480, h: MH }, rect(0, 0, 480, MH, BG), ground, bar(6),
    ...mock(20, TOP, "body_idle_1", "paws_rest", "head_storm_idle_0"),
    stamp("riddle_wing_16", rx - 38, ry - 16), stamp("riddle_shield_16", rx - 18, ry - 16), stamp("riddle_wing_16", rx + 2, ry - 16), stamp("riddle_shield_16", rx + 22, ry - 16),
    ...mock(170, TOP, "body_roar", "paws_rest", "head_storm_roar"), stamp("breath_1", mx - BRW + 2, my - BRH / 2),
    ...mock(320, TOP, "body_hurt", "paws_rest", "head_storm_hurt"), stamp("debris_block", 330, 60), stamp("debris_shard", 360, 50), stamp("debris_stripe", 450, 64),
    ...tiles)
}
sprite("sphinx_mock_idle", { w: 170, h: MH }, rect(0, 0, 170, MH, BG), ground, bar(6), ...mock(20, TOP, "body_idle_0", "paws_rest", "head_idle"))

console.log("@@SPHINXMETA" + JSON.stringify(META))
