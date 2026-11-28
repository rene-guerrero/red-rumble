// Red Rumble – The Sand Sphinx, the Sunscorch Desert boss: a colossal sphinx lying on the sand, half
// lioness and half statue. Its front (chest, forelegs) is tawny lioness fur; towards the back the fur
// turns into carved sandstone blocks, split by cracks that glow gold. A striped lapis-and-gold
// headdress, a braided beard, and eyes that light up. Phase 2 (Sandstorm): the face cracks open and
// sand whirls round the head.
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
  k: "#30160d", // outline (the hero's)
  K: "#47261c", // soft inner outline, nose
  F: "#6b3420", f: "#a8622e", l: "#d89a4a", L: "#f2c674", c: "#f8e2a8", // lioness fur: deep, shadow, base, light, chest cream
  x: "#6a4c3c", X: "#a2865f", s: "#d4bb8a", S: "#f0e0b2", // sandstone: deep, shadow, base, light
  O: "#c8701a", o: "#ffb02a", z: "#fff07a", W: "#ffffff", w: "#c9c6d6", // gold glow: rim, mid, core · white, its shade
  B: "#1a2860", b: "#2f4ea8", Y: "#c8902a", y: "#f2c84a", // headdress: lapis deep, lapis, gold shade, gold
  I: "#5a1a1a", i: "#b84040", // mouth, tongue
  7: "#f0d8a0", 8: "#cfa466", 9: "#9a6c3c", // sand
  V: "#221830", v: "#3e2c4e", // riddle tablet: backing, inner bevel
})
const BG = "#d9b878" // preview background only (desert sand)

const hash = (a, b) => { let t = (a * 374761393 + b * 668265263) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
const dir = (a) => [Math.cos(rad(a)), Math.sin(rad(a))] // screen degrees: 0 right, 90 down, 180 left, 270 up
const fill = (b, fn) => { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const k = fn(x, y); if (k) b.set(x, y, k) } return b }
const emit = (name, b) => sprite(name, { w: b.w, h: b.h }, b.str())
const tone = (b, key, cx, cy, r, light, dark, lo = -0.45, hi = 0.5) => fill(b, (x, y) => {
  if (b.get(x, y) !== key) return null
  const d = ((x - cx) * 0.6 + (y - cy) * 0.8) / r
  return d < lo ? light : d > hi ? dark : null
})
// a glowing crack along a polyline: gold core, a darker rim on the stone/fur around it
function crack(b, pts, on, hot = false) {
  const c = new Buf(b.w, b.h)
  for (let i = 0; i + 1 < pts.length; i++) c.line(...pts[i], ...pts[i + 1], hot ? "z" : "o")
  const rim = []
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    if (c.get(x, y) !== ".") continue
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => c.get(x + ax, y + ay) !== ".")) rim.push([x, y])
  }
  for (const [x, y] of rim) if (b.is(x, y, on)) b.set(x, y, hot ? "o" : "O")
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (c.get(x, y) !== "." && b.is(x, y, on + "oOz")) b.set(x, y, c.get(x, y))
}

const META = {
  bodyPx: 32, height: 2.2, facing: "left",
  order: ["body", "paws", "head"], // back to front
  layers: {},
  props: {},
  anims: {},
}

// ---------------------------------------------------------------------------------------------
// body: lying lioness, front in fur, back in sandstone blocks
//   chest: centre of the chest mass · ch: its half-height · back: top line [shoulder, mid, hip]
//   haunch: centre · tail: path from the rump to the tuft · hurt: a gold flash in the cracks
// ---------------------------------------------------------------------------------------------
const BW = 140, BH = 56, GY = 52
const SHOULDER = [46, 33] // fixed: the paws hang here
const B_ANCHOR = [64, GY + 2]
function body(p) {
  const { chest = [38, 34], ch = 20, back = [[50, 19], [74, 22], [96, 24]], haunch = [104, 39], hr = [16, 14], tail = [[118, 46], [127, 49], [134, 45], [133, 37]], hot = false, fx } = p
  const b = new Buf(BW, BH)
  const [cx, cy] = chest, [hx, hy] = haunch
  // the tail: stone, with a fur tuft
  const tl = new Buf(BW, BH)
  tl.path(tail, tail.map((_, i) => 2.4 - (1.1 * i) / (tail.length - 1)), "s")
  tl.rim("s", "S", "X")
  const [tx, ty] = tail[tail.length - 1]
  tl.disc(tx, ty - 1, 2.6, "f"); tl.disc(tx - 0.6, ty - 1.6, 1.4, "l")
  b.over(tl)
  // torso silhouette
  const t = new Buf(BW, BH)
  t.ellipse(cx, cy, 14, ch, "l")
  t.poly([[cx + 2, cy - ch + 2], ...back, [hx, hy - hr[1]], [hx + hr[0] - 2, GY], [cx - 8, GY]], "l")
  t.ellipse(hx, hy, hr[0], hr[1], "l")
  t.ellipse(back[0][0] + 6, back[0][1] + 4, 9, 5, "l") // shoulder blades
  for (let y = GY + 1; y < BH; y++) for (let x = 0; x < BW; x++) t.set(x, y, "_")
  // statue half: right of a slanted, jagged line the body is sandstone
  const split = (y) => 72 + (y - 30) * 0.45 + Math.round(hash(y >> 1, 9) * 2)
  fill(t, (x, y) => (t.get(x, y) === "l" && x > split(y) ? "s" : null))
  // fur shading + chest cream + shoulder muscle
  t.rim("l", "L", null)
  fill(t, (x, y) => (t.is(x, y, "l") && y >= GY - 3 && x > cx - 6 ? "f" : null)) // the belly in shadow
  fill(t, (x, y) => (t.is(x, y, "lL") && x < cx - 3 && y > cy - ch * 0.55 && Math.hypot((x - cx + 7) / 5, (y - cy + 1) / (ch * 0.55)) < 1 ? "c" : null)) // cream chest
  // ribcage and the line of the flank, in shadow
  const flank = [[back[0][0] + 12, back[0][1] + 4], [back[0][0] + 16, back[0][1] + 12], [back[0][0] + 17, GY - 9], [back[0][0] + 14, GY - 4]]
  for (let i = 0; i + 1 < flank.length; i++) { const tt = new Buf(BW, BH); tt.line(...flank[i], ...flank[i + 1], "f"); for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) if (tt.get(x, y) !== "." && t.is(x, y, "lL")) t.set(x, y, "f") }
  for (const [x, y] of [[back[0][0] + 2, back[0][1] + 1], [back[0][0] + 3, back[0][1] + 2], [back[0][0] + 9, back[0][1] + 1]]) if (t.is(x, y, "lL")) t.set(x, y, "f") // shoulder blade dimples
  // the stone creeping into the fur: loose patches just left of the seam
  for (const [ox, y] of [[-6, 26], [-9, 34], [-5, 41], [-11, 45]]) { const x = split(y) + ox; if (t.is(x, y, "lLf") && t.is(x + 3, y + 1, "lLf")) { t.rect(x, y, 3, 2, "s"); t.set(x, y, "S"); t.rect(x, y + 2, 3, 1, "X") } }
  // stone shading
  tone(t, "s", hx - 6, hy - 6, 18, "S", "X", -0.55, 0.45)
  // block courses and offset joints, only on the stone
  fill(t, (x, y) => {
    if (!t.is(x, y, "sSX")) return null
    const row = Math.floor((y - 20) / 7)
    if ((y - 20) % 7 === 0 && x > split(y) + 2) return "X"
    if ((x + (row % 2) * 6) % 12 === 0 && (y - 20) % 7 !== 0 && x > split(y) + 3) return "X"
    return null
  })
  // the tucked hind paw, in front of the haunch
  const hp = new Buf(BW, BH)
  hp.ellipse(hx - 13, GY - 2, 8, 3.4, "s"); hp.rim("s", "S", "X")
  for (const ox of [-6, -3]) hp.set(hx - 13 + ox, GY - 1, "X")
  b.over(t, "x")
  b.over(hp, "x")
  // the split seam glows, and cracks run through the stone
  const seam = []
  for (let y = 0; y < BH; y++) { const x = split(y); if (b.is(x, y, "lLfsSX")) seam.push([x, y]) }
  const seamPts = seam.filter((_, i) => i % 3 === 0)
  if (seamPts.length > 1) crack(b, seamPts, "lLfcsSX", hot)
  crack(b, [[88, 24], [91, 29], [89, 33], [94, 38], [93, 43]], "sSX", hot)
  crack(b, [[108, 27], [105, 32], [109, 36]], "sSX", hot)
  crack(b, [[118, 37], [114, 42], [116, 47]], "sSX", hot)
  b.outline("k")
  if (fx) fx(b)
  const at = { neck: [cx - 2, cy - ch + 2], shoulder: SHOULDER, back: back[1], tail: [tx, ty] }
  return { b, at }
}
const B_FRAMES = {
  idle_0: {},
  idle_1: { chest: [38, 33], back: [[50, 18], [74, 21], [96, 24]] },
  // hit: rocks back, the cracks flare
  hurt: { chest: [40, 35], ch: 19, back: [[52, 21], [75, 23], [97, 25]], hot: true },
  // Paw Slam wind-up: chest low, haunch up
  crouch: { chest: [37, 37], ch: 17, back: [[50, 24], [76, 21], [98, 21]], haunch: [104, 37] },
  // Roar / Sand Breath: chest thrown up
  roar: { chest: [37, 31], ch: 23, back: [[50, 15], [74, 20], [96, 24]] },
}
META.layers.body = { cell: [BW, BH], anchor: B_ANCHOR, frames: {} }
const B_NAMES = []
for (const [n, p] of Object.entries(B_FRAMES)) { const { b, at } = body(p); emit(`body_${n}`, b); META.layers.body.frames[`body_${n}`] = at; B_NAMES.push(`body_${n}`) }

// ---------------------------------------------------------------------------------------------
// paws: the two front legs lying forward on the sand (gold bracelets on the wrists)
//   n / f: near / far leg as [shoulder, elbow, wrist, paw centre] · claws: show claws on the near paw
//   up: the near paw is raised (pads to the front)
// ---------------------------------------------------------------------------------------------
const PW = 72, PH = 60, PP = [50, 30] // pivot = the body's shoulder
const PGY = PP[1] + (GY - SHOULDER[1]) // the ground line in paw coordinates
function foreleg(b, [s, e, w, pw], far, { claws = false, up = false } = {}) {
  const t = new Buf(PW, PH), key = far ? "f" : "l"
  if (far) t.path([e, w], [4.4, 3.4], key) // the far upper arm is hidden behind the chest
  else t.path([s, e, w], [6, 4.4, 3.4], key)
  if (up) {
    t.ellipse(pw[0], pw[1], 4, 5, key)
    for (const oy of [-3, 0, 3]) t.disc(pw[0] - 3, pw[1] + oy, 1.7, key) // toes, pads to the front
  } else {
    t.ellipse(pw[0], pw[1], 6.4, 3.6, key)
    for (const ox of [-5, -2, 1]) t.disc(pw[0] + ox, pw[1] + 0.6, 1.8, key)
  }
  far ? t.rim("f", "l", "F") : t.rim("l", "L", "f")
  // toe splits
  if (up) for (const oy of [-1.5, 1.5]) { t.set(pw[0] - 4, pw[1] + oy, "f"); t.set(pw[0] - 3, pw[1] + oy, "f") }
  else for (const ox of [-3.5, -0.5]) { t.set(pw[0] + ox, pw[1] + 2, far ? "F" : "f"); t.set(pw[0] + ox, pw[1] + 1, far ? "F" : "f") }
  // bracelet: a gold band across the forearm near the wrist
  const [ex, ey] = e, [wx, wy] = w, L = Math.hypot(wx - ex, wy - ey), ux = (wx - ex) / L, uy = (wy - ey) / L
  const bx = ex + ux * L * 0.62, by = ey + uy * L * 0.62
  for (let o = -4.5; o <= 4.5; o += 0.5) for (const d of [0, 1]) { const x = Math.round(bx + -uy * o + ux * d), y = Math.round(by + ux * o + uy * d); if (t.is(x, y, "lLfF")) t.set(x, y, d ? "Y" : far ? "Y" : "y") }
  b.over(t, far ? "F" : "f")
  if (claws) {
    if (up) for (const oy of [-3, 0, 3]) { b.set(pw[0] - 6, pw[1] + oy, "W"); b.set(pw[0] - 7, pw[1] + oy + 1, "W") }
    else for (const ox of [-6, -3, 0]) { b.set(pw[0] + ox - 1, pw[1] + 3, "W") }
  }
}
function paws(p) {
  const { n, f, claws = false, up = false, fx } = p
  const b = new Buf(PW, PH)
  foreleg(b, f, true)
  foreleg(b, n, false, { claws, up })
  b.outline("k")
  // nothing below the sand
  for (let y = PGY + 2; y < PH; y++) for (let x = 0; x < PW; x++) b.d[y][x] = "."
  if (fx) fx(b)
  return { b, at: { pawN: n[3].map(Math.round), pawF: f[3].map(Math.round) } }
}
const FAR_REST = [[54, 27], [48, 42], [32, PGY - 4], [24, PGY - 4]]
const L_FRAMES = {
  rest: { n: [PP, [44, 45], [26, PGY - 3], [16, PGY - 3]], f: FAR_REST },
  // the near paw lifts high, claws out
  raise: { n: [PP, [40, 30], [30, 16], [24, 10]], f: FAR_REST, claws: true, up: true },
  // ... and slams down: claws in the sand, cracks and dust in front
  slam: { n: [PP, [42, 45], [22, PGY - 3], [12, PGY - 3]], f: FAR_REST, claws: true,
    fx: (b) => {
      for (const [x, y, k] of [[2, PGY - 1, "8"], [1, PGY - 3, "7"], [4, PGY - 6, "7"], [6, PGY - 9, "8"], [22, PGY - 5, "7"], [25, PGY - 8, "8"], [0, PGY - 7, "8"], [3, PGY - 11, "7"]]) b.set(x, y, k)
      for (const [x, y] of [[8, 42], [5, 41], [10, 39], [20, 40]]) b.set(x, y - 30 + PGY - 18, "W")
    } },
}
META.layers.paws = { cell: [PW, PH], pivot: PP, attach: { to: "body", point: "shoulder" }, frames: {} }
const L_NAMES = []
for (const [n, p] of Object.entries(L_FRAMES)) { const { b, at } = paws(p); emit(`paws_${n}`, b); META.layers.paws.frames[`paws_${n}`] = at; L_NAMES.push(`paws_${n}`) }

// ---------------------------------------------------------------------------------------------
// head: lioness face carved in sandstone, a striped nemes headdress, a braided beard
//   tilt: shear (+ = leans back) · dy: face drops (bow) · mouth: shut | roar · eyes: open | glow | shut
//   set: normal | glow | storm (phase 2) · flick: 0 | 1 (storm sand flicker)
// ---------------------------------------------------------------------------------------------
const HW = 56, HH = 56, HP = [30, 45] // pivot = base of the neck (the lappets overlap the chest a little)
function head(p, set, flick = 0) {
  const { tilt = 0, dy = 0, mouth = "shut", eyes = "open", fx } = p
  const glow = set !== "normal" && eyes !== "shut", storm = set === "storm"
  const hx = 24, hy = 28 + dy
  let b = new Buf(HW, HH)
  // nemes stripes: 2 px lapis / 2 px gold, bowed round the head; the bottom-right edge is shaded
  const stripes = (bb, dark) => {
    fill(bb, (x, y) => {
      if (bb.get(x, y) !== "q") return null
      const band = Math.floor((y - hy + 0.03 * (x - hx - 2) ** 2) / 2) & 1
      return band ? (dark ? "B" : "b") : dark ? "Y" : "y"
    })
    const D = []
    for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) {
      if (!bb.is(x, y, "by")) continue
      if (bb.get(x + 1, y) === "." || bb.get(x + 2, y) === "." || bb.get(x, y + 1) === ".") D.push([x, y])
    }
    for (const [x, y] of D) bb.d[y][x] = bb.d[y][x] === "b" ? "B" : "Y"
    return bb
  }
  // hood: a wide cap and the wing that falls behind the head
  const hood = new Buf(HW, HH)
  hood.ellipse(hx + 3, hy - 5, 13, 9.5, "q")
  hood.poly([[hx + 7, hy - 9], [hx + 15, hy - 5], [hx + 18, hy + 4], [hx + 20, hy + 17], [hx + 9, hy + 17], [hx + 8, hy + 5]], "q")
  hood.poly([[hx - 9, hy - 6], [hx - 11, hy + 3], [hx - 4, hy + 3]], "q")
  stripes(hood)
  // the far lappet peeks out beside the chin
  const farL = new Buf(HW, HH)
  farL.poly([[hx - 11, hy + 2], [hx - 7, hy + 2], [hx - 7, hy + 15], [hx - 12, hy + 15]], "q")
  stripes(farL, true)
  b.over(farL); b.over(hood, "B")
  // face: stone, with a short lion muzzle
  const face = new Buf(HW, HH)
  face.ellipse(hx - 2, hy + 1, 8, 8.5, "s")
  face.ellipse(hx - 8, hy + 4, 4.8, 3.8, "s")
  face.rim("s", "S", "X")
  for (const [x, y] of [[hx + 2, hy + 4], [hx + 3, hy + 3], [hx + 4, hy + 2], [hx + 1, hy + 5], [hx - 3, hy + 8], [hx - 2, hy + 8]]) face.set(x, y, "X") // cheek, chin shadow
  b.over(face, "x")
  // the beard: a braided gold-and-lapis plait under the chin
  const beard = new Buf(HW, HH)
  beard.rect(hx - 9, hy + 9, 3, 6, "q"); beard.rect(hx - 10, hy + 14, 5, 2, "q")
  fill(beard, (x, y) => (beard.get(x, y) === "q" ? ((y - hy) % 2 ? "y" : "b") : null))
  b.over(beard, "x")
  // near lappet, in front of the neck
  const nearL = new Buf(HW, HH)
  nearL.poly([[hx + 3, hy + 2], [hx + 9, hy], [hx + 11, hy + 17], [hx + 3, hy + 17]], "q")
  stripes(nearL)
  b.over(nearL, "x")
  // headband: the hood's gold front edge over the brow, and the cobra (uraeus)
  for (let x = hx - 10; x <= hx + 7; x++) { const y = Math.round(hy - 6 - (x - hx + 10) * 0.16); b.set(x, y, "y"); b.set(x, y - 1, "Y") }
  b.rect(hx - 9, hy - 11, 2, 4, "y"); b.set(hx - 10, hy - 11, "y"); b.set(hx - 9, hy - 12, "b"); b.set(hx - 8, hy - 12, "b"); b.set(hx - 8, hy - 9, "Y")
  // nose and mouth
  b.rect(hx - 13, hy + 2, 2, 2, "K"); b.set(hx - 12, hy + 2, "x")
  if (mouth === "roar") {
    b.poly([[hx - 13, hy + 5], [hx - 5, hy + 5], [hx - 6, hy + 9], [hx - 12, hy + 10]], "I")
    for (let x = hx - 12; x <= hx - 6; x += 2) b.set(x, hy + 5, "W")
    b.set(hx - 11, hy + 9, "W"); b.set(hx - 8, hy + 9, "W"); b.rect(hx - 10, hy + 8, 3, 1, "i")
  } else { b.set(hx - 12, hy + 4, "K"); for (let x = hx - 11; x <= hx - 6; x++) b.set(x, hy + 5, "X"); b.set(hx - 5, hy + 4, "X") }
  // eyes: near (bigger) and far, kohl-lined; lit = white-hot gold
  const eyeN = [hx - 2, hy - 2], eyeF = [hx - 9, hy - 2]
  b.rect(eyeN[0] - 1, eyeN[1] - 2, 5, 1, "X") // brow
  if (eyes === "shut") {
    b.rect(eyeN[0] - 1, eyeN[1] + 1, 4, 1, "x"); b.set(eyeN[0] + 3, eyeN[1], "x")
    b.rect(eyeF[0], eyeF[1] + 1, 2, 1, "x")
  } else if (glow) {
    b.rect(eyeN[0] - 1, eyeN[1], 4, 2, "z"); b.set(eyeN[0], eyeN[1], "W"); b.set(eyeN[0] + 1, eyeN[1], "W"); b.set(eyeN[0] + 3, eyeN[1] + 1, "o"); b.set(eyeN[0] + 4, eyeN[1] - 1, "o")
    b.rect(eyeF[0], eyeF[1], 2, 2, "z"); b.set(eyeF[0], eyeF[1], "W")
  } else {
    b.rect(eyeN[0] - 1, eyeN[1], 4, 2, "k"); b.set(eyeN[0], eyeN[1], "W"); b.set(eyeN[0] + 4, eyeN[1] - 1, "k")
    b.rect(eyeF[0], eyeF[1], 2, 2, "k")
  }
  // cracks in the face: a dormant one in phase 1, a glowing web in phase 2
  const C1 = [[hx + 1, hy - 7], [hx, hy - 5], [hx + 3, hy - 1], [hx + 2, hy + 3]]
  if (!storm) for (let i = 0; i + 1 < C1.length; i++) { const t = new Buf(HW, HH); t.line(...C1[i], ...C1[i + 1], "x"); for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) if (t.get(x, y) !== "." && b.is(x, y, "sSX")) b.set(x, y, "X") }
  else {
    crack(b, C1, "sSX", true)
    crack(b, [[hx - 6, hy + 1], [hx - 4, hy + 4], [hx - 5, hy + 7]], "sSX", true)
    crack(b, [[hx + 7, hy - 7], [hx + 10, hy - 2], [hx + 9, hy + 2]], "ybYB", true)
    // a chunk of the headdress broken off at the top
    for (const [x, y] of [[hx + 8, hy - 15], [hx + 9, hy - 15], [hx + 10, hy - 14], [hx + 11, hy - 14], [hx + 10, hy - 13], [hx + 11, hy - 13], [hx + 12, hy - 13], [hx + 12, hy - 12]]) b.set(x, y, "_")
  }
  if (tilt) b = b.shear(tilt, HP[1])
  b.outline("k")
  const sh = (pt) => [Math.round(pt[0] + (HP[1] - pt[1]) * tilt), pt[1]]
  // glow: short rays off the lit eyes
  if (glow) {
    const [nx, ny] = sh(eyeN), [fx2, fy] = sh(eyeF)
    for (const [x, y, k] of [[nx + 5, ny - 2, "z"], [nx + 6, ny - 2, "o"], [nx - 2, ny - 1, "o"], [fx2 - 1, fy - 1, "z"], [fx2 - 2, fy - 2, "o"]]) b.set(x, y, k)
  }
  // phase 2: sand whirling round the head
  if (storm) for (let i = 0; i < 16; i++) {
    const a = i * 22.5 + flick * 11, [dx, dy2] = dir(a), R = 21 + (i % 3) * 2
    const x = Math.round(hx + 3 + dx * R), y = Math.round(hy - 2 + dy2 * R * 0.62)
    if (b.get(x, y) === ".") { b.set(x, y, i % 2 ? "7" : "8"); if (i % 3 === flick) b.set(x + (dy2 > 0 ? -1 : 1), y, "7") }
  }
  if (fx) fx(b)
  return { b, at: { mouth: sh([hx - 10, hy + 6]), eyeN: sh(eyeN), eyeF: sh(eyeF), crown: sh([hx + 3, hy - 15]), riddle: sh([hx + 2, hy - 22]) } }
}
const H_POSES = {
  idle: {},
  roar: { tilt: 0.12, dy: -1, mouth: "roar" },
  hurt: { tilt: 0.2, dy: 1, eyes: "shut", mouth: "roar" },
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
  for (let i = 0; i < 5; i++) { const y = my - 14 + i * 7 + (f % 2), x = 3 + (i % 2) * 2 + f; b.disc(x, y, 2.4, "8"); b.disc(x - 0.5, y - 0.5, 1.3, "7") }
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
  return [
    stamp(bodyF, x, y),
    stamp(pawsF, x + at.shoulder[0] - PP[0], y + at.shoulder[1] - PP[1]),
    stamp(headF, x + at.neck[0] - HP[0], y + at.neck[1] - HP[1]),
  ]
}
const riddleAt = (x, y, bodyF, headF) => {
  const at = META.layers.body.frames[bodyF], r = META.layers.head.frames[headF].riddle
  return [x + at.neck[0] - HP[0] + r[0], y + at.neck[1] - HP[1] + r[1]]
}
const MH = 120, TOP = 52 // y of the body cell in the mock-ups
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
