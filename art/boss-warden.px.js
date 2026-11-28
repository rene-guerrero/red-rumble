// Red Rumble – The Antlered Warden, the Whisper Forest boss: a huge forest-spirit stag. Moss, ferns and
// toadstools grow on its back, its branching antlers carry carved runes, hanging moss and two birds'
// nests. Phase 1 is moonlit (cyan runes); in phase 2 (Wildfire) the antlers char, grow and burn.
// ONE view: three-quarter front, facing screen-LEFT. Same pixel scale as the hero (32 px = 2.2 world
// units) and the hero's dark-brown outline.
//
// Drawn in LAYERS so the runtime can animate cheaply (back to front: legs, body, head):
//   legs_*   the two FRONT legs, pivot = shoulder; drawn BEHIND the body so they come out from under the chest
//   body_*   torso, mossy back, hind legs, tail. Each frame carries the attach points neck / shoulder / back
//   head_*   neck, head and antlers in one piece, pivot = base of the neck. Three sets:
//            head_<pose> (normal) · head_glow_<pose> (runes lit) · head_burn_<pose>_<0|1> (phase 2, flickering)
//   moonbeam_*, moonsplash_*, moonmark, flame_*, ember, leaf_*, debris_*   props
// Build with   node art/build-forest-enemies.mjs warden   (npm run forest-enemies)
//   -> public/sprites/warden.png + warden.json

include("enemy-lib.px.js")
const { Buf, rad } = globalThis.EL

pal({
  k: "#30160d", // outline (the hero's)
  K: "#47261c", // soft inner outline
  D: "#3b2a2e", F: "#5c4034", f: "#86603f", l: "#b08a58", // fur: far side, shadow, base, light
  C: "#cdb78f", c: "#efe2c0", // cream (chest, throat, chin): shade, base
  5: "#1f5a45", 6: "#2f8050", g: "#58a84e", G: "#9ad25e", // moss: deep, shadow, base, light
  p: "#f7f1e3", r: "#b0304a", q: "#f0607a", // flowers, toadstool caps
  A: "#5a4638", a: "#9a8468", b: "#d2c09a", // antler: shadow, base, light
  n: "#4f8f96", u: "#2fb7c9", U: "#8ff0ee", W: "#ffffff", // runes: asleep, glow rim, glow · white
  X: "#2a1c26", x: "#4a2e2a", // charred antler: deep, base
  R: "#d8382a", O: "#e8742a", o: "#f0b63a", z: "#f8e07a", // fire: rim, mid, light, core
  H: "#2a1f22", h: "#6a5a58", // hooves, nose
  T: "#7d4a30", t: "#a2683f", y: "#ecc04a", E: "#d9ecfb", 1: "#e2674a", B: "#5a7fb0", // nests: twigs, straw, eggs, the robin
  M: "#f4fbff", m: "#c7e8ff", 2: "#9fd0f5", 3: "#6fa8e8", // moonlight: core edge, light, mid, rim
  7: "#cdb88f", 8: "#a8916c", // dust
  4: "#e39a3a", 9: "#b8642a", // autumn leaf
  I: "#7a1c20", i: "#e0707a", // mouth, tongue
})
const BG = "#3d7a52" // preview background only (forest floor)

const hash = (a, b) => { let t = (a * 374761393 + b * 668265263) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
const dir = (a) => [Math.cos(rad(a)), Math.sin(rad(a))] // screen degrees: 0 right, 90 down, 180 left, 270 up
const rot = ([x, y], deg) => { const [c, s] = dir(deg); return [x * c - y * s, x * s + y * c] } // + = clockwise on screen
const add = ([x, y], [dx, dy]) => [x + dx, y + dy]
const R2 = ([x, y]) => [Math.round(x), Math.round(y)]
const fill = (b, fn) => { for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const k = fn(x, y); if (k) b.set(x, y, k) } return b }
const crop = (b, x0, y0, w, h) => { const o = new Buf(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.d[y][x] = b.get(x + x0, y + y0); return o }
const emit = (name, b) => sprite(name, { w: b.w, h: b.h }, b.str())
const dust = (b, x, y, flip) => { b.disc(x, y, 2, "7"); b.disc(x + (flip ? 4 : -4), y - 1, 1.2, "7"); b.set(x + (flip ? -2 : 2), y - 4, "8"); b.set(x + (flip ? 6 : -6), y - 3, "8"); b.set(x + (flip ? 1 : -1), y + 1, "8") }

// a cloven hoof standing on (x, y): toes point left
function hoof(b, x, y, far) {
  b.rect(x - 2, y - 2, 5, 3, "H"); b.set(x - 3, y, "H"); b.set(x - 3, y - 1, "H")
  if (!far) { b.set(x - 2, y - 2, "h"); b.set(x - 1, y - 2, "h"); b.set(x - 3, y - 1, "h") }
}
// a leg from joints [top, ..., fetlock]; the hoof goes under the last joint. Below `sockFrom` (joint index) it is darker.
function leg(b, pts, radii, far, sockFrom, hoofAt) {
  const t = new Buf(b.w, b.h)
  t.path(pts, radii, far ? "F" : "f")
  far ? t.rim("F", null, "D") : t.rim("f", "l", "F")
  const [sx, sy] = pts[sockFrom], [ex, ey] = pts[pts.length - 1]
  fill(t, (x, y) => {
    if (t.get(x, y) === ".") return null
    // past the sock joint, measured along the cannon bone
    const d = ((x - sx) * (ex - sx) + (y - sy) * (ey - sy)) / ((ex - sx) ** 2 + (ey - sy) ** 2 || 1)
    if (d < 0.25) return null
    const k = t.get(x, y)
    return far ? "D" : k === "l" ? "f" : k === "f" ? "F" : "D"
  })
  hoof(t, ...hoofAt, far)
  b.over(t)
}

// ---------------------------------------------------------------------------------------------
// body: torso, mossy back, hind legs, tail
//   C, Hp: chest and hip centres · hn / hf: near / far hind leg [thigh, stifle, hock, fetlock, [hoof x, y]]
//   tail: [base, middle, tip]
// ---------------------------------------------------------------------------------------------
const BW = 136, BH = 92, GY = 84
const B_ANCHOR = [66, GY + 2]
function body(p) {
  const { C, Hp, hn, hf, tail, fx } = p
  const b = new Buf(BW, BH)
  const L = (fn) => { const t = new Buf(BW, BH); fn(t); return t }

  const farHind = L((t) => leg(t, hf.slice(0, 4), [6, 3.5, 2.4, 2], true, 2, hf[4]))
  const tl = L((t) => {
    t.path(tail, [2, 2.6, 1.2], "f"); t.rim("f", "l", "F")
    fill(t, (x, y) => (t.get(x, y) === "F" ? "c" : null)) // the white underside flashes
  })
  const torso = L((t) => {
    t.disc(C[0], C[1], 15, "f")
    t.limb(C[0], C[1], Hp[0], Hp[1], 14, 11.5, "f")
    t.disc(Hp[0], Hp[1], 12.5, "f")
    // withers: a hump over the shoulders
    t.disc(C[0] + 5, C[1] - 9, 7, "f")
    const ang = Math.atan2(Hp[1] - C[1], Hp[0] - C[0]) // the spine's slope (rearing turns everything)
    const up = [Math.sin(ang), -Math.cos(ang)]          // away from the belly
    const edgeDown = (x, y, n) => { for (let i = 1; i <= n; i++) if (t.get(Math.round(x - up[0] * i), Math.round(y - up[1] * i)) === ".") return true; return false }
    fill(t, (x, y) => {
      if (t.get(x, y) !== "f") return null
      if (edgeDown(x, y, 1)) return "D"
      if (edgeDown(x, y, 5)) return "F"
      // the two big masses turn away from the light
      for (const [cx, cy, r] of [[C[0], C[1], 15], [Hp[0], Hp[1], 12.5]]) {
        const dx = x - cx, dy = y - cy
        if (dx * dx + dy * dy <= r * r && dx * 0.5 + dy * 0.85 > r * 0.56) return "F"
      }
      if (t.get(x - 1, y) === "." || t.get(x - 2, y) === ".") return "l"
      return null
    })
    // shoulder blade and haunch: two arcs of shadow
    const arc = (cx, cy, r, a0, a1) => { for (let a = a0; a <= a1; a += 4) { const [dx, dy] = dir(a + (ang * 180) / Math.PI); const x = Math.round(cx + dx * r), y = Math.round(cy + dy * r); if (t.is(x, y, "f")) t.set(x, y, "F") } }
    arc(C[0] + 3, C[1] + 1, 10, -50, 60)
    // fawn dapples on the flank
    for (const [u, v] of [[0.3, -0.1], [0.42, 0.12], [0.55, -0.16], [0.66, 0.06], [0.8, -0.2], [0.36, 0.3], [0.9, 0.1], [0.72, 0.3]]) {
      const x = Math.round(C[0] + (Hp[0] - C[0]) * u + up[0] * -v * 12), y = Math.round(C[1] + (Hp[1] - C[1]) * u + up[1] * -v * 12)
      if (t.is(x, y, "f")) t.set(x, y, "l")
    }
    // cream bib on the chest, ragged where it meets the brown
    const bc = add(C, rot([-8, 4], (ang * 180) / Math.PI))
    fill(t, (x, y) => {
      if (!t.is(x, y, "flFD")) return null
      const u = (x - bc[0]) / 6.5, v = (y - bc[1]) / 10, d = u * u + v * v
      if (d > 1 + (hash(x - C[0], y - C[1]) > 0.6 ? 0.25 : 0)) return null
      const k = t.get(x, y)
      return k === "D" || k === "F" ? "C" : "c"
    })
  })
  // moss along the back: a ragged blanket with drips, three mounds, things growing on it
  const moss = L((m) => {
    const x0 = C[0] - 2, x1 = Hp[0] + 9
    const top = (x) => { for (let y = 0; y < BH; y++) if (torso.get(x, y) !== ".") return y; return -1 }
    for (let x = x0; x <= x1; x++) {
      const y0 = top(x); if (y0 < 0) continue
      const xi = x - C[0]
      let th = Math.round(3.4 + 1.5 * Math.sin(xi * 0.5) + 1.4 * hash(xi, 7))
      th = Math.max(1, Math.min(th, x - x0 + 1, x1 - x + 1, 7))
      for (let j = -1; j <= th; j++) m.set(x, y0 + j, "g")
      if (hash(xi, 3) > 0.72 && th > 2) { m.set(x, y0 + th + 1, "g"); m.set(x, y0 + th + 2, "g"); if (hash(xi, 5) > 0.5) m.set(x, y0 + th + 3, "g") }
    }
    const mounds = [[C[0] + 6, 4], [Math.round((C[0] + Hp[0]) / 2) + 2, 3], [Hp[0] + 1, 3.4]]
    for (const [x, r] of mounds) m.ellipse(x, top(x) - 1, r + 1.5, r * 0.75, "g")
    m.rim("g", "G", "6", 1)
    fill(m, (x, y) => (m.get(x, y) === "6" && m.get(x, y + 1) === "." && hash(x - C[0], 11) > 0.55 ? "5" : null))
    // hanging strands down the flank
    for (const dx of [14, 23, 31]) { const x = C[0] + dx, y0 = top(x); if (y0 < 0) continue; for (let j = 5; j < 9 + (dx % 3) * 2; j++) m.set(x, y0 + j, j % 4 === 1 ? "g" : "6") }
    const [m1, m2, m3] = mounds.map(([x, r]) => [x, top(x) - 1 - Math.round(r * 0.75)])
    // two toadstools on the withers
    m.set(m1[0] - 2, m1[1], "c"); m.rect(m1[0] - 3, m1[1] - 1, 3, 1, "r"); m.set(m1[0] - 2, m1[1] - 2, "q")
    m.set(m1[0] + 2, m1[1] - 1, "c"); m.set(m1[0] + 2, m1[1], "c"); m.rect(m1[0], m1[1] - 3, 5, 2, "r"); m.set(m1[0] + 1, m1[1] - 3, "p"); m.set(m1[0] + 3, m1[1] - 2, "p"); m.rect(m1[0] + 1, m1[1] - 4, 3, 1, "q")
    // a fern
    for (const [dx, dy, k] of [[0, -1, "6"], [0, -2, "g"], [-1, -3, "g"], [-2, -4, "G"], [-3, -4, "G"], [1, -3, "g"], [2, -4, "G"], [3, -5, "G"], [0, -4, "G"], [0, -5, "G"], [4, -4, "g"], [-4, -3, "g"]]) m.set(m2[0] + dx, m2[1] + dy, k)
    // a seedling on the rump, flowers
    for (const [dx, dy, k] of [[0, -1, "T"], [0, -2, "T"], [0, -3, "t"], [-1, -4, "G"], [-2, -5, "G"], [-2, -4, "g"], [1, -4, "G"], [2, -5, "G"], [2, -4, "g"]]) m.set(m3[0] + dx, m3[1] + dy, k)
    for (const dx of [11, 19, 27, 34]) { const x = C[0] + dx, y0 = top(x); if (y0 >= 0 && m.get(x, y0 + 1) !== ".") m.set(x, y0 + 1, dx % 2 ? "p" : "y") }
  })
  torso.over(moss, "6")
  const nearHind = L((t) => { leg(t, hn.slice(0, 4), [7, 4, 2.7, 2.3], false, 2, hn[4]) })

  b.over(farHind).over(tl).over(torso, "K").over(nearHind, "K")
  b.outline("k")
  if (fx) fx(b)
  const mid = Math.round((C[0] + Hp[0]) / 2)
  let backY = 0; while (backY < BH && b.get(mid, backY) === ".") backY++
  return { b, at: { neck: R2([C[0] - 8, C[1] - 9]), shoulder: p.shoulder || R2([C[0] - 2, C[1] + 9]), back: [mid, backY], tail: R2(tail[2]) } }
}
const STAND_HN = [[88, 47], [92, 58], [97, 68], [92, 79], [91, GY]]
const STAND_HF = [[79, 47], [82, 58], [87, 67], [83, 78], [82, GY - 1]]
const B_FRAMES = {
  idle_0: { C: [46, 44], Hp: [86, 42], shoulder: [44, 53], hn: STAND_HN, hf: STAND_HF, tail: [[96, 36], [101, 33], [104, 37]] },
  idle_1: { C: [46, 45], Hp: [86, 42], shoulder: [44, 53], hn: STAND_HN, hf: STAND_HF, tail: [[96, 36], [101, 34], [103, 39]] },
  // knocked back on its haunches
  hurt: { C: [51, 41], Hp: [88, 45], hn: [[90, 50], [93, 60], [99, 69], [95, 80], [94, GY]], hf: [[81, 50], [83, 60], [89, 68], [86, 79], [85, GY - 1]], tail: [[98, 39], [103, 40], [105, 46]],
    fx: (b) => { for (const [x, y, k] of [[70, 20, "g"], [71, 19, "G"], [80, 17, "6"], [58, 15, "g"], [59, 14, "G"]]) b.set(x, y, k) } },
  // Stampede, charging up: chest low, rump high, hind legs braced
  paw: { C: [43, 49], Hp: [86, 40], hn: [[88, 45], [93, 56], [98, 67], [94, 79], [93, GY]], hf: [[79, 45], [83, 56], [88, 66], [85, 78], [84, GY - 1]], tail: [[96, 33], [101, 28], [106, 27]] },
  // rearing (roar; then the front hooves come down: the stomp)
  rear: { C: [57, 27], Hp: [87, 49], hn: [[89, 54], [86, 65], [95, 73], [92, 80], [91, GY]], hf: [[80, 54], [77, 64], [86, 72], [83, 79], [82, GY - 1]], tail: [[98, 46], [104, 47], [107, 53]] },
}

// ---------------------------------------------------------------------------------------------
// front legs (pivot = shoulder). near / far: [top, knee, fetlock, [hoof x, y]] relative to the pivot;
// the standing hooves are 31 px under the shoulder.
// ---------------------------------------------------------------------------------------------
const LW = 84, LH = 60, L_PIVOT = [44, 22]
function legs(p) {
  const b = new Buf(LW, LH)
  const P = ([x, y]) => [L_PIVOT[0] + x, L_PIVOT[1] + y]
  const one = (def, far) => leg(b, def.slice(0, 3).map(P), [far ? 4.2 : 5, far ? 2.7 : 3.1, far ? 2 : 2.3], far, 1, P(def[3]))
  one(p.far, true); one(p.near, false)
  b.outline("k")
  if (p.fx) p.fx(b, P)
  return { b, at: { hoofN: R2(P(p.near[3])), hoofF: R2(P(p.far[3])) } }
}
const L_FRAMES = {
  stand: { near: [[5, 0], [6, 15], [5, 27], [4, 31]], far: [[-8, -1], [-8, 14], [-9, 26], [-10, 30]] },
  // Stampede: the hero-side leg lifts ... (the shoulder is 5 px lower in body_paw)
  paw_0: { near: [[6, 0], [9, 12], [6, 22], [5, 26]], far: [[-7, -1], [-17, 6], [-19, 17], [-21, 21]] },
  // ... and rakes the ground back
  paw_1: { near: [[6, 0], [9, 12], [6, 22], [5, 26]], far: [[-7, -1], [-13, 10], [-10, 21], [-10, 25]],
    fx: (b, P) => { dust(b, ...P([-20, 24]), false); b.set(...P([-27, 18]), "7"); b.set(...P([-30, 21]), "8") } },
  // rearing: both tucked
  rear: { near: [[4, 0], [-7, 7], [-5, 18], [-4, 22]], far: [[-8, -2], [-20, 1], [-21, 12], [-21, 16]] },
  // the stomp: both hooves hit the ground together
  stomp: { near: [[5, 0], [7, 15], [5, 27], [4, 31]], far: [[-8, -1], [-10, 14], [-13, 26], [-14, 30]],
    fx: (b, P) => { dust(b, ...P([13, 30]), true); dust(b, ...P([-23, 29]), false); for (const [x, y] of [[-30, 22], [20, 23], [-34, 27]]) { b.set(...P([x, y]), "W") } } },
}

// ---------------------------------------------------------------------------------------------
// head: neck + head + antlers, composed around the pivot (the base of the neck).
//   hc: head centre from the pivot · ht: head tilt (deg, - = bowed towards the hero) · mouth: open
//   eye: open | shut · set: normal | glow | burn · flick: flame frame
// ---------------------------------------------------------------------------------------------
const HB = 240, HP = [130, 140] // working canvas and the pivot in it; the frames are cropped to their common bounds
// antlers, relative to the crown, for an upright head. beam = the main stem, tines branch off it.
const ANTLERS = [
  { far: true, beam: [[-4, 1], [-10, -8], [-17, -19], [-22, -32], [-20, -43]],
    tines: [[[-13, -13], [-22, -17], [-27, -25]], [[-18, -22], [-27, -28], [-31, -37]], [[-22, -32], [-28, -39], [-30, -47]], [[-15, -17], [-9, -25], [-9, -32]]],
    runes: [[-12, -11], [-19, -25], [-21, -38]], nest: [-23, -29, "eggs"], strands: [[-25, -21, 5], [-8, -24, 3]] },
  { far: false, beam: [[3, 0], [9, -10], [16, -22], [20, -36], [17, -48]],
    tines: [[[12, -15], [22, -20], [27, -29]], [[17, -25], [27, -32], [31, -42]], [[20, -36], [27, -44], [28, -53]], [[15, -20], [9, -28], [8, -36]]],
    runes: [[11, -13], [18, -29], [19, -42]], nest: [23, -33, "bird"], strands: [[25, -25, 6], [13, -11, 4], [28, -40, 3]] },
]
const NESTS = {
  bird: ["..BB...", ".oB1...", "tyy1yyt", "TtTtTtT", ".TTTTT."],
  eggs: ["..E.E..", "tyEyEyt", "TtTtTtT", ".TTTTT."],
  burnt: ["x.....x", "XxOxOxX", ".XXXXX."],
}
function flame(b, x, y, h, ph) {
  const w0 = Math.max(1.3, h * 0.3)
  for (let j = 0; j <= h; j++) {
    const t = j / h
    const hw = w0 * (t < 0.3 ? 0.65 + (t / 0.3) * 0.35 : Math.pow(1 - (t - 0.3) / 0.7, 0.85))
    const sx = Math.sin(t * 3 + ph) * t * 1.6
    for (let d = -Math.ceil(hw); d <= Math.ceil(hw); d++) {
      const ad = Math.abs(d)
      if (ad > hw) continue
      const k = ad <= hw - 3 && t < 0.4 ? "z" : ad <= hw - 2 && t < 0.6 ? "o" : ad <= hw - 1 && t < 0.82 ? "O" : "R"
      b.set(x + d + sx, y - j, k)
    }
  }
}
function head(pose, set, flick = 0) {
  const { hc, ht, mouth = false, eye = "open" } = pose
  const burn = set === "burn", glow = set === "glow"
  const grow = burn ? 1.1 : 1
  const b = new Buf(HB, HB)
  const Hc = add(HP, hc)
  const T = (q) => add(Hc, rot(q, ht)) // head space -> canvas
  const L = (fn) => { const t = new Buf(HB, HB); fn(t); return t }
  const crown = T([1, -7])
  const AT = (q) => add(crown, rot([q[0] * grow, q[1] * grow], ht))
  const tips = []

  // antlers
  const antler = (def) => L((t) => {
    t.path(def.beam.map(AT), [2.7, 2.4, 2.1, 1.7, 0.7], "a")
    for (const tn of def.tines) t.path(tn.map(AT), [1.7, 1.3, 0.5], "a")
    if (burn) for (const [u, v] of [[0.35, 2], [0.7, 3]]) { const tn = def.tines[v % 4]; const A0 = tn[1], A1 = add(tn[1], [def.far ? -5 : 5, -7 * u - 3]); t.path([A0, A1].map(AT), [1.2, 0.5], "a"); tips.push(AT(A1)) } // phase 2: new growth
    t.rim("a", "b", "A")
    if (def.far) fill(t, (x, y) => (t.get(x, y) === "b" && hash(x, y) > 0.4 ? "a" : null))
    tips.push(AT(def.beam[4]), ...def.tines.map((tn) => AT(tn[2])))
    // runes: three notches carved into the beam
    for (const rn of def.runes) {
      const [x, y] = R2(AT(rn))
      const marks = [[0, 0], [0, -1], [0, 1], [def.far ? 1 : -1, 0]]
      for (const [dx, dy] of marks) if (t.get(x + dx, y + dy) !== ".") t.set(x + dx, y + dy, burn ? (dx || dy ? "o" : "z") : glow ? (dx || dy ? "U" : "W") : "n")
      if (glow || burn) for (const [dx, dy] of [[1, 1], [-1, -1], [1, -1], [-1, 1], [0, 2], [0, -2], [2, 0], [-2, 0]]) if (t.is(x + dx, y + dy, "abA")) t.set(x + dx, y + dy, burn ? "O" : "u")
    }
    if (burn) {
      t.swap({ a: "x", b: "x", A: "X" })
      // embers along the top edge
      fill(t, (x, y) => (t.get(x, y) === "x" && t.get(x, y - 1) === "." && hash(x, y + 3) > 0.62 ? "O" : null))
    }
    // nest in a fork, moss hanging from the tines (they stay upright whatever the head does)
    const [nx, ny, kind] = def.nest, np = R2(AT([nx, ny]))
    const grid = NESTS[burn ? "burnt" : kind]
    t.grid(np[0] - 3, np[1] - grid.length + 2, grid)
    if (!burn) for (const [sx, sy, len] of def.strands) { const [x, y] = R2(AT([sx, sy])); for (let j = 0; j < len; j++) t.set(x, y + 1 + j, j === len - 1 ? "5" : j % 2 ? "6" : "g"); t.set(x - 1, y + 1, "g"); t.set(x + 1, y + 1, "6") }
  })
  b.over(antler(ANTLERS[0]))
  // far ear
  const farEar = L((t) => { t.poly([[-5, -5], [-10, -10], [-16, -12], [-13, -6], [-8, -2]].map(T), "F"); t.rim("F", null, "D") })
  b.over(farEar, "K")
  b.over(antler(ANTLERS[1]), "K")

  // neck: thick at the chest, cream down the throat, moss down the nape
  const neck = L((t) => {
    t.limb(HP[0], HP[1], Hc[0] + 2, Hc[1] + 3, 9.5, 6.4, "f")
    const ax = Hc[0] + 2 - HP[0], ay = Hc[1] + 3 - HP[1], len = Math.hypot(ax, ay) || 1
    const nx = -ay / len, ny = ax / len // points to the throat (hero) side
    fill(t, (x, y) => {
      if (t.get(x, y) !== "f") return null
      const side = (x - HP[0]) * nx + (y - HP[1]) * ny, along = ((x - HP[0]) * ax + (y - HP[1]) * ay) / len
      if (side < -4.5 + (hash(x, y) > 0.5 ? 1 : 0)) return hash(x + 9, y) > 0.8 ? "C" : "c"
      if (side > 4.6 && along > 3) return hash(x, y + 5) > 0.45 ? "g" : "6"
      if (side > 1.5) return "F"
      return side < -3 ? "l" : null
    })
    // the ruff where the neck meets the chest: shaggy cream tufts
    for (let i = 0; i < 7; i++) {
      const a = 95 + i * 22, [dx, dy] = dir(a)
      const base = [HP[0] + dx * 6, HP[1] + dy * 6], tip = [HP[0] + dx * (12.5 + (i % 2) * 2), HP[1] + dy * (11 + (i % 2) * 2) + 1]
      t.poly([[base[0] - dy * 3.4, base[1] + dx * 3.4], tip, [base[0] + dy * 3.4, base[1] - dx * 3.4]], i < 2 ? "f" : i % 2 ? "c" : "C")
    }
    t.disc(HP[0] - 1, HP[1] + 1, 6, "c")
  })
  b.over(neck, "K")

  // head
  const hd = L((t) => {
    if (mouth) {
      // the lower jaw drops; dark mouth, tongue
      t.poly([[-5, 5], [-15, 9], [-13, 17], [-4, 11]].map(T), "I")
      t.limb(...T([-4, 9]), ...T([-12, 17]), 2.6, 1.7, "c")
      t.limb(...T([-6, 9]), ...T([-11, 14]), 1, 0.8, "i")
    }
    t.disc(...T([0, 0]), 7.6, "f")
    t.disc(...T([-3, 1]), 6.2, "f")
    t.limb(...T([-4, 3]), ...T([-16, 9.5]), 5.2, 3.1, "f")
    // cheek ruff
    t.poly([[2, 4], [8, 9], [4, 9], [5, 13], [-1, 8]].map(T), "f")
    t.rim("f", "l", "F")
    // chin and lips: cream along the underside of the muzzle
    const m0 = T([-4, 3]), m1 = T([-16, 9.5]), mx = m1[0] - m0[0], my = m1[1] - m0[1], ml = Math.hypot(mx, my)
    fill(t, (x, y) => {
      if (!t.is(x, y, "flF")) return null
      const al = ((x - m0[0]) * mx + (y - m0[1]) * my) / ml, sd = ((x - m0[0]) * -my + (y - m0[1]) * mx) / ml
      if (al > 3 && sd < -1.6) return t.get(x, y) === "F" ? "C" : "c" // the underside is on the -normal side when facing left
      if (al > 9.5 && sd < 1) return "c"
      return null
    })
    // nose
    t.disc(...T([-18, 10.2]), 1.8, "H"); t.set(...R2(T([-18.6, 9.4])), "h")
    // near ear, pale inside
    { const ear = new Buf(HB, HB); ear.poly([[5, -4], [11, -10], [19, -12], [15, -5], [9, 1]].map(T), "f"); ear.rim("f", "l", "F")
      ear.line(...R2(T([9, -3])), ...R2(T([15, -9])), "C"); ear.line(...R2(T([10, -2])), ...R2(T([14, -6])), "c"); t.over(ear, "F") }
    // bridge of the nose: a pale blaze from the forehead rune down to the nose
    t.line(...R2(T([-5, -2])), ...R2(T([-13, 5])), "l")
    // eyes: the near one large, the far one just past the bridge
    const e1 = R2(T([-2, 0])), e2 = R2(T([-10, 0.5]))
    const ek = burn ? ["o", "z"] : ["U", "W"]
    if (eye === "shut") { t.line(e1[0] - 2, e1[1], e1[0] + 1, e1[1] + 1, "k"); t.line(e2[0] - 1, e2[1] + 1, e2[0] + 1, e2[1], "k") }
    else {
      t.rect(e1[0] - 2, e1[1] - 1, 4, 3, "k"); t.rect(e1[0] - 1, e1[1], 2, 2, ek[0]); t.set(e1[0] - 1, e1[1], ek[1]); t.set(e1[0] + 2, e1[1] - 2, "k"); t.set(e1[0] + 1, e1[1] - 2, "k") // heavy brow
      t.rect(e2[0] - 1, e2[1] - 1, 2, 3, "k"); t.set(e2[0] - 1, e2[1], ek[0]); t.set(e2[0] - 1, e2[1] + 1, ek[0])
      if (glow || burn) { t.set(e1[0] - 2, e1[1] + 1, ek[0]); t.set(e1[0] + 2, e1[1], ek[0]) }
    }
    // forehead rune: a diamond
    const fr = R2(T([-3, -5]))
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) t.set(fr[0] + dx, fr[1] + dy, burn ? "o" : glow ? "U" : "n")
    t.set(fr[0], fr[1], burn ? "z" : glow ? "W" : "F")
  })
  b.over(hd, "K")
  b.outline("k")

  // fire and sparks are light: on top, no outline
  if (burn) {
    tips.forEach(([x, y], i) => flame(b, Math.round(x), Math.round(y) + 1, 6 + ((i * 7 + flick * 3) % 4), i * 1.7 + flick * 2.4))
    for (const def of ANTLERS) { const [x, y] = R2(AT([def.nest[0], def.nest[1]])); flame(b, x, y - 1, 7 + flick * 2, flick * 2 + 1) }
    tips.forEach(([x, y], i) => { if ((i + flick) % 3 === 0) b.set(Math.round(x) + (i % 2 ? 2 : -2), Math.round(y) - 12 - (i % 3), "o") })
  }
  if (glow) for (const def of ANTLERS) def.runes.forEach((rn, i) => { const [x, y] = R2(AT(rn)); b.set(x + (i % 2 ? 3 : -3), y - 3 - i, "U"); if (i === 1) { b.set(x, y - 5, "W") } })
  if (pose.fx) pose.fx(b, T)

  const at = { muzzle: R2(T([-19, 10])), eye: R2(T([-2, 0])), crown: R2(crown) }
  tips.slice(-10).forEach((p, i) => { at["tip" + i] = R2(p) })
  return { b, at }
}
const H_POSES = {
  idle: { hc: [-9, -19], ht: 0 },
  low: { hc: [-21, -6], ht: -48 },                       // bowed: antlers levelled at the hero (sweep, stampede)
  roar: { hc: [-6, -21], ht: 16, mouth: true },          // head thrown back, bellowing (roar, Call of the Grove, Moonbeam)
  hurt: { hc: [-4, -20], ht: 22, eye: "shut", mouth: true, fx: (b, T) => { for (const q of [[-24, 2], [-27, 6], [-22, -3]]) b.set(...R2(T(q)), "W") } },
}
const H_LIST = [
  ["head_idle", "idle", "normal"], ["head_low", "low", "normal"], ["head_roar", "roar", "normal"], ["head_hurt", "hurt", "normal"],
  ["head_glow_idle", "idle", "glow"], ["head_glow_low", "low", "glow"], ["head_glow_roar", "roar", "glow"],
  ["head_burn_idle_0", "idle", "burn", 0], ["head_burn_idle_1", "idle", "burn", 1], ["head_burn_low_0", "low", "burn", 0], ["head_burn_low_1", "low", "burn", 1],
  ["head_burn_roar_0", "roar", "burn", 0], ["head_burn_roar_1", "roar", "burn", 1], ["head_burn_hurt", "hurt", "burn", 0],
]

// ---------------------------------------------------------------------------------------------
// emit the layers + metadata
// ---------------------------------------------------------------------------------------------
const META = {
  bodyPx: 32, height: 2.2, facing: "left",
  order: ["legs", "body", "head"], // back to front
  layers: {
    legs: { cell: [LW, LH], pivot: L_PIVOT, attach: { to: "body", point: "shoulder" }, frames: {} },
    body: { cell: [BW, BH], anchor: B_ANCHOR, frames: {} },
    head: { cell: null, pivot: null, attach: { to: "body", point: "neck" }, sets: { normal: [], glow: [], burn: [] }, frames: {} },
  },
  props: {},
  anims: {},
}
const B_NAMES = [], L_NAMES = [], H_NAMES = []
for (const [n, p] of Object.entries(B_FRAMES)) { const { b, at } = body(p); emit(`body_${n}`, b); META.layers.body.frames[`body_${n}`] = at; B_NAMES.push(`body_${n}`) }
for (const [n, p] of Object.entries(L_FRAMES)) { const { b, at } = legs(p); emit(`legs_${n}`, b); META.layers.legs.frames[`legs_${n}`] = at; L_NAMES.push(`legs_${n}`) }
{
  const drawn = H_LIST.map(([name, pose, set, flick]) => [name, set, head(H_POSES[pose], set, flick)])
  let x0 = HB, y0 = HB, x1 = 0, y1 = 0
  for (const [, , { b }] of drawn) { const [a, c, d, e] = b.bounds(); x0 = Math.min(x0, a); y0 = Math.min(y0, c); x1 = Math.max(x1, d); y1 = Math.max(y1, e) }
  x0 -= 1; y0 -= 1
  const w = x1 - x0 + 2, h = y1 - y0 + 2
  META.layers.head.cell = [w, h]; META.layers.head.pivot = [HP[0] - x0, HP[1] - y0]
  for (const [name, set, { b, at }] of drawn) {
    emit(name, crop(b, x0, y0, w, h))
    const pts = {}; for (const [k, [x, y]] of Object.entries(at)) pts[k] = [x - x0, y - y0]
    META.layers.head.frames[name] = pts; META.layers.head.sets[set].push(name); H_NAMES.push(name)
  }
}
const HWc = META.layers.head.cell[0], HHc = META.layers.head.cell[1], H_PIVOT = META.layers.head.pivot

// ---------------------------------------------------------------------------------------------
// props
// ---------------------------------------------------------------------------------------------
// Moonbeam: a 32x32 column that tiles vertically (stack it up to the sky; two frames shimmer),
// the splash where it lands, and the mark on the ground that warns of it.
function moonbeam(f) {
  const b = new Buf(32, 32)
  fill(b, (x, y) => {
    const wob = Math.sin(((y + f * 16) / 32) * Math.PI * 2) * 1.2 + Math.sin(((y * 3 + f * 8) / 32) * Math.PI * 2) * 0.6
    const d = Math.abs(x - 15.5)
    if (d < 4 + wob * 0.4) return "W"
    if (d < 6.2 + wob * 0.6) return "M"
    if (d < 8.6 + wob) return "m"
    if (d < 10.6 + wob) return (x + y + f) % 2 ? "2" : "m"
    if (d < 12.4 + wob) return (x + y + f) % 2 ? "2" : null
    if (d < 13.6 + wob && (x * 3 + y + f * 2) % 4 === 0) return "3"
    return null
  })
  // motes rising in the light
  for (const [x, y] of [[9, 5], [21, 12], [12, 19], [23, 26], [17, 30]]) { const yy = (y + f * 13) % 32; b.set(x, yy, "2"); b.set(x, (yy + 31) % 32, "m") }
  for (const [x, y] of [[1, 9], [30, 22], [2, 27], [29, 3]]) b.set(x, (y + f * 11) % 32, "M")
  return b
}
function moonsplash(f) {
  const b = new Buf(72, 30), cx = 35.5, gy = 23
  const rx = f ? 32 : 25, ry = f ? 5.6 : 4.6
  fill(b, (x, y) => {
    const u = (x - cx) / rx, v = (y - gy) / ry, d = u * u + v * v
    if (d > 1) return null
    if (d > 0.72) return (x + y) % 2 ? "2" : "3"
    if (d > 0.4) return "m"
    return f ? ((x + y) % 2 ? "M" : "m") : "W"
  })
  // light thrown up off the ground: tall spikes around the rim
  for (let i = 0; i < 9; i++) {
    const u = -0.92 + i * 0.23, x = Math.round(cx + u * rx), hgt = Math.round((f ? 9 : 14) * (0.45 + 0.55 * hash(i, 3 + f)) * (1 - Math.abs(u) * 0.45))
    for (let j = 0; j < hgt; j++) { b.set(x, gy - 2 - j, j > hgt * 0.6 ? "2" : j > hgt * 0.3 ? "m" : "W"); if (j < hgt * 0.5) b.set(x + (i % 2 ? 1 : -1), gy - 2 - j, "m") }
  }
  for (const [x, y] of f ? [[6, 8], [64, 6], [30, 2], [48, 10], [14, 14]] : [[12, 6], [58, 9], [36, 3]]) { b.set(x, y, "W"); b.set(x, y - 1, "m"); b.set(x, y + 1, "m"); b.set(x - 1, y, "m"); b.set(x + 1, y, "m") }
  return b
}
function moonmark() {
  const b = new Buf(56, 16), cx = 27.5, cy = 8
  fill(b, (x, y) => {
    const u = (x - cx) / 26, v = (y - cy) / 6.4, d = u * u + v * v
    if (d > 1) return null
    if (d > 0.74) return "m"
    if (d > 0.6) return (x + y) % 2 ? "2" : null
    // a crescent in the middle
    const a = ((x - cx) / 6) ** 2 + ((y - cy) / 3.2) ** 2, c2 = ((x - cx - 2.5) / 5) ** 2 + ((y - cy) / 2.8) ** 2
    return a <= 1 && c2 > 1 ? "M" : null
  })
  return b
}
for (const f of [0, 1]) { emit(`moonbeam_${f}`, moonbeam(f)); emit(`moonsplash_${f}`, moonsplash(f)) }
emit("moonmark", moonmark())
META.props.moonbeam_0 = { anchor: [16, 32], tileY: 32 }; META.props.moonbeam_1 = { anchor: [16, 32], tileY: 32 } // anchor = bottom centre; repeat every 32 px upward
META.props.moonsplash_0 = { anchor: [36, 24] }; META.props.moonsplash_1 = { anchor: [36, 24] }                    // anchor = where the beam meets the ground
META.props.moonmark = { anchor: [28, 8] }

// burn flames (antler sparks, the burn on the hero), an ember
for (let f = 0; f < 3; f++) { const b = new Buf(11, 15); flame(b, 5, 13, [10, 12, 8][f], f * 2.1); if (f === 1) b.set(8, 2, "o"); if (f === 2) { b.set(2, 3, "O"); b.set(7, 1, "o") } emit(`flame_${f}`, b); META.props[`flame_${f}`] = { anchor: [5, 14] } }
sprite("ember", `
  .o.
  ozO
  .O.`)
META.props.ember = { anchor: [1, 1] }
// leaves and chunks knocked loose
sprite("leaf_a", { outline: "k" }, `
  ..GG
  .Ggg
  Ggg6
  g66.`)
sprite("leaf_b", { outline: "k" }, `
  44..
  4449
  .499
  ..9T`)
sprite("debris_moss", { outline: "k" }, `
  .GGg.
  Gggg6
  gg665
  .TtT.`)
sprite("debris_bark", { outline: "k" }, `
  .tt..
  tTtT.
  tTTtT
  .TTT.`)
sprite("debris_antler", { outline: "k" }, `
  b....a
  ab..a.
  .aaaA.
  ..aA..`)
sprite("debris_twig", { outline: "k" }, `
  T..G
  .Tg.
  .tT.
  t...`)
META.props.leaf_a = { anchor: [3, 3] }; META.props.leaf_b = { anchor: [3, 3] }
META.props.debris_moss = { anchor: [3, 3] }; META.props.debris_bark = { anchor: [3, 3] }
META.props.debris_antler = { anchor: [4, 3] }; META.props.debris_twig = { anchor: [3, 3] }
const P_NAMES = Object.keys(META.props)

// ---------------------------------------------------------------------------------------------
// animations: frame lists + per-frame ms, one layer each (play the same-named ones together).
// `impact` = indices into frames where the hit lands. Head poses can also be tweened / rotated about the pivot.
// ---------------------------------------------------------------------------------------------
const AN = META.anims
AN.idle = { frames: ["body_idle_0", "body_idle_1"], ms: [620, 620], loop: true }
AN.hurt = { frames: ["body_hurt"], ms: [320] }
AN.charge = { frames: ["body_paw"], ms: [400] }                                                          // Stampede wind-up: hold while legs_paw loops
AN.rear = { frames: ["body_paw", "body_rear", "body_idle_1", "body_idle_0"], ms: [220, 720, 180, 200], impact: [2] } // crouch, rear up, the hooves land, settle
AN.legs_idle = { frames: ["legs_stand"], ms: [400] }
AN.legs_paw = { frames: ["legs_paw_0", "legs_paw_1"], ms: [280, 220], loop: true, events: { 1: "scrape" } }
AN.legs_rear = { frames: ["legs_paw_1", "legs_rear", "legs_stomp", "legs_stand"], ms: [220, 720, 180, 200], impact: [2] }
for (const [sfx, pre, two] of [["", "head_", false], ["_glow", "head_glow_", false], ["_p2", "head_burn_", true]]) {
  const fr = (n, i = 0) => pre + n + (two ? "_" + i : "")
  AN["head_idle" + sfx] = two ? { frames: [fr("idle", 0), fr("idle", 1)], ms: [130, 130], loop: true } : { frames: [fr("idle")], ms: [400] }
  AN["head_low" + sfx] = two ? { frames: [fr("low", 0), fr("low", 1)], ms: [130, 130], loop: true } : { frames: [fr("low")], ms: [400] }
  AN["head_roar" + sfx] = { frames: [fr("idle"), fr("roar"), fr("roar", 1), fr("idle", 1)], ms: [160, 380, 380, 200] }
  // Antler Sweep: bow, hook up (hit 1), bow again, hook up (hit 2)
  AN["head_sweep" + sfx] = { frames: [fr("low"), fr("roar"), fr("low", 1), fr("roar", 1), fr("idle")], ms: [420, 150, 300, 150, 220], impact: [1, 3] }
}
AN.head_hurt = { frames: ["head_hurt"], ms: [320] }
AN.head_hurt_p2 = { frames: ["head_burn_hurt"], ms: [320] }
AN.moonbeam = { frames: ["moonbeam_0", "moonbeam_1"], ms: [90, 90], loop: true }
AN.moonsplash = { frames: ["moonsplash_0", "moonsplash_1"], ms: [110, 160], impact: [0] }
AN.flame = { frames: ["flame_0", "flame_1", "flame_2"], ms: [90, 90, 90], loop: true }

sheet("warden", [...L_NAMES, ...B_NAMES, ...H_NAMES, ...P_NAMES], { cols: 5 })

// ---------------------------------------------------------------------------------------------
// previews: contact sheets and composed mock-ups (layers attached at their pivots)
// ---------------------------------------------------------------------------------------------
const contact = (name, list, w, h, cols) => sprite(name, { w: w * cols, h: h * Math.ceil(list.length / cols) },
  rect(0, 0, w * cols, h * Math.ceil(list.length / cols), BG),
  ...list.map((n, i) => stamp(n, (i % cols) * w, Math.floor(i / cols) * h)))
contact("warden_contact_body", B_NAMES, BW, BH, 5)
contact("warden_contact_legs", L_NAMES, LW, LH, 5)
contact("warden_contact_head", H_NAMES, HWc, HHc, 4)
sprite("warden_contact_props", { w: 250, h: 70 }, rect(0, 0, 250, 70, BG),
  stamp("moonbeam_0", 4, 3), stamp("moonbeam_0", 4, 35), stamp("moonbeam_1", 40, 3), stamp("moonbeam_1", 40, 35),
  stamp("moonsplash_0", 76, 4), stamp("moonsplash_1", 76, 36), stamp("moonmark", 152, 6),
  stamp("flame_0", 152, 30), stamp("flame_1", 166, 30), stamp("flame_2", 180, 30), stamp("ember", 196, 40),
  stamp("leaf_a", 152, 54), stamp("leaf_b", 162, 54), stamp("debris_moss", 172, 54), stamp("debris_bark", 183, 54), stamp("debris_antler", 194, 54), stamp("debris_twig", 206, 54))

// the Warden at (x, y) = top-left of the body cell
function mock(x, y, bodyF, legsF, headF) {
  const at = META.layers.body.frames[bodyF]
  return [
    stamp(legsF, x + at.shoulder[0] - L_PIVOT[0], y + at.shoulder[1] - L_PIVOT[1]),
    stamp(bodyF, x, y),
    stamp(headF, x + at.neck[0] - H_PIVOT[0], y + at.neck[1] - H_PIVOT[1]),
  ]
}
const MH = 190, GROUND = 96 // y of the body cell in the mock-ups
const bar = (x) => rect(x, GROUND + GY - 31, 3, 32, "k") // the hero's height
const beam = (x) => [0, 1, 2, 3, 4].flatMap((i) => [stamp(i % 2 ? "moonbeam_1" : "moonbeam_0", x - 16, GROUND + GY - 2 - 32 * (i + 1))]).concat([stamp("moonsplash_0", x - 36, GROUND + GY - 24)])
sprite("warden_mock_p1", { w: 520, h: MH }, rect(0, 0, 520, MH, BG), bar(6),
  ...mock(40, GROUND, "body_idle_0", "legs_stand", "head_idle"),
  ...beam(214), stamp("moonmark", 150, GROUND + GY - 6),
  ...mock(250, GROUND, "body_idle_1", "legs_stand", "head_glow_roar"),
  ...mock(390, GROUND, "body_paw", "legs_paw_0", "head_low"))
sprite("warden_mock_p2", { w: 520, h: MH }, rect(0, 0, 520, MH, BG), bar(6),
  ...mock(40, GROUND, "body_idle_0", "legs_stand", "head_burn_idle_0"),
  ...mock(200, GROUND, "body_rear", "legs_rear", "head_burn_roar_1"),
  ...mock(370, GROUND, "body_paw", "legs_paw_1", "head_burn_low_0"),
  stamp("flame_0", 20, GROUND + GY - 14), stamp("flame_1", 348, GROUND + GY - 14), stamp("ember", 180, 60), stamp("ember", 344, 90), stamp("leaf_b", 190, 120))
sprite("warden_mock_idle", { w: 190, h: MH }, rect(0, 0, 190, MH, BG), bar(6), ...mock(34, GROUND, "body_idle_0", "legs_stand", "head_idle"))

console.log("@@WARDENMETA" + JSON.stringify(META))
