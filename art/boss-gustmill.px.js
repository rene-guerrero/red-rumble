// Red Rumble – King Gustmill, the Plains boss: a living windmill gone feral. Cracked plaster tower with
// exposed brick, glowing furnace eyes and a door full of plank teeth, a holed red roof with a bent
// crown, four tattered sails, root feet, and two big ROOT ARMS that end in root claws.
// ONE view: three-quarter front, facing screen-LEFT. Same pixel scale as the hero (32 px = 2.2 world
// units) and the hero's dark-brown outline.
//
// Drawn in LAYERS so the runtime can animate cheaply:
//   tower_* / tower2_*   the body (phase 1 / phase 2: more cracks, hotter glow)   96x84 cells
//   sails_* / sails_red_* the sail cross, drawn at 0 / 22.5 / 45 / 67.5 degrees   88x88, hub = centre
//   armL_* / armR_*      the root arms, pivot = shoulder                         96x80 cells
//   sack, millstone, debris_*   props
// Per-frame attach points (sail hub, shoulders, mouth, hands) are printed as metadata.
// Build with   node art/build-enemies-big.mjs   (npm run enemies-big)
//   -> public/sprites/gustmill.png + gustmill.json

include("enemy-lib.px.js")
const { Buf, G, rad } = globalThis.EL

pal({
  k: "#30160d", // outline (the hero's)
  K: "#47261c", // soft inner outline, deep cracks
  M: "#f7e6cc", m: "#ecd0ad", n: "#cfa684", N: "#a98262", // plaster: light, base, shade, grime / crack
  J: "#5f2e26", B: "#8f4a34", b: "#b5694a", // brick: mortar, base, light
  R: "#6f6a72", r: "#9c98a0", q: "#c6c5cc", // stone
  D: "#6f2b25", d: "#96392f", e: "#b8523f", // roof (scarf reds)
  W: "#8a5a36", w: "#b9824e", v: "#dba86a", // wood: beams, door, spars, teeth
  H: "#3f2319", T: "#5a3324", t: "#7d4a30", u: "#a2683f", U: "#c9955c", // roots: deep, shadow, base, light, claw tip
  X: "#2a1c26", // inside the mill
  O: "#e8742a", c: "#f0b63a", z: "#f8e07a", a: "#ff4a32", // glow: rim, mid, core; phase-2 red
  Y: "#c48a2a", y: "#ecc04a", // crown
  G: "#43984a", g: "#7cc653", // leaves on the roots
  1: "#e2674a", 2: "#b8523f", 3: "#8a3229", // phase-2 sail cloth: light, base, lattice
  x: "#ffffff", // flour
  A: "#7cc45a", // preview background only (Plains grass)
})

// ---------------------------------------------------------------------------------------------
// tower
// ---------------------------------------------------------------------------------------------
const TW = 96, TH = 84, CX = 48
const BOT = 72 // last wall row (the stone ring is BOT-6 .. BOT)
const GYT = 79 // ground row (root feet); the feet anchor is just below it
const T_ANCHOR = [CX, GYT + 2]
const FX = CX - 1 // the face sits a touch left of centre (he looks left)

const EYES = {
  angry: G("eye_angry", `
    WW.......
    kWWW.....
    .XkWWW...
    .XOOkWWW.
    .XOczOkWW
    .XOczzOXk
    .XXOOOOX.
    ..XXXXX..`),
  wide: G("eye_wide", `
    kWWW.....
    XXkWWWW..
    XOOOkkWWW
    XOczzOOkk
    XOczzzcOX
    XOOczzOOX
    .XOOOOOX.
    ..XXXXX..`),
  hurt: G("eye_hurt", `
    .........
    WWW......
    kkWWWWW..
    .XXkkWWWW
    .XOOOkkkk
    .XXcccOXX
    .XXXkkXX.
    ..XXXXX..`),
}
const MOUTH = {
  shut: [
    "XMMMXMMMXMMMXMM",
    "XMMnXMMnXMMnXMn",
    "XXMXXXMXXXMXXXM",
    "OOOOOOOOOOOOOOO",
    "MXXXMXXXMXXXMXX",
    "MMXMMMXMMMXMMMX",
    "MnXMMnXMMnXMMnX"],
  open: [
    "XMMMXMMMXMMMXMM",
    "XMMnXMMnXMMnXMn",
    "XXMXXXMXXXMXXXM",
    "XXXXXXXXXXXXXXX",
    "XXXXXOOOOOXXXXX",
    "XXXOOOcccOOOXXX",
    "XXOOcczzzccOOXX",
    "XOOcczzzzzccOOX",
    "XOOczzzzzzzcOOX",
    "MOOczzzzzzzcOOX",
    "MMXMMMXMMMXMMMX",
    "MnXMMnXMMnXMMnX"],
}
const HOT = { O: "a", c: "O" } // phase 2: the glow goes red

function tower(o = {}) {
  const { phase = 1, top = 30, spread = 0, roofDy = 0, roofTilt = -1, eyes = "angry", mouth = "shut", lean = 0, bits = false } = o
  let b = new Buf(TW, TH)
  const p2 = phase === 2
  const hw = (y) => 16 + (7 + spread) * ((y - top) / (BOT - top)) // wall half-width at row y
  const P = (u, v) => { const y = top + v * (BOT - 7 - top); return [Math.round(CX + u * hw(y)), Math.round(y)] }
  const plaster = (x, y) => b.is(x, y, "Mmn")

  // wall: a tapered drum, light on the left, shade on the right
  for (let y = top; y <= BOT; y++) {
    const w = hw(y), x0 = Math.round(CX - w), x1 = Math.round(CX + w)
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / (x1 - x0)
      const stone = y > BOT - 7
      b.set(x, y, stone ? (t < 0.2 ? "q" : t > 0.72 ? "R" : "r") : t < 0.2 ? "M" : t > 0.72 ? "n" : "m")
    }
  }
  // stone ring joints
  for (let x = Math.round(CX - hw(BOT)); x <= CX + hw(BOT); x++) if (b.is(x, BOT - 3, "qr")) b.set(x, BOT - 3, "R")
  for (let i = -4; i <= 4; i++) { b.set(CX + i * 6 + 2, BOT - 5, "R"); b.set(CX + i * 6 + 2, BOT - 4, "R"); b.set(CX + i * 6 - 1, BOT - 2, "R"); b.set(CX + i * 6 - 1, BOT - 1, "R") }
  for (let x = Math.round(CX - hw(BOT - 6)); x <= CX + hw(BOT - 6); x++) if (b.is(x, BOT - 6, "qr")) b.set(x, BOT - 6, "q")
  // grime under the eave and splash-back above the stones
  for (let x = 0; x < TW; x++) { if (plaster(x, top + 1)) b.set(x, top + 1, "n"); if (b.is(x, top + 2, "m") && x % 3 === 0) b.set(x, top + 2, "n") }

  // plaster broken away: brick courses show, with the plaster's shadow on the top / left edge
  const patches = [
    [[0.25, 0.02], [0.95, 0.02], [1.0, 0.22], [0.62, 0.3], [0.45, 0.17], [0.2, 0.12]],
    [[-1.0, 0.64], [-0.55, 0.6], [-0.38, 0.72], [-0.5, 0.88], [-0.8, 1.0], [-1.0, 1.0]],
    [[0.58, 0.5], [0.9, 0.47], [1.0, 0.6], [0.72, 0.67]],
  ]
  if (p2) patches.push(
    [[-1, 0.04], [-0.5, 0.02], [-0.42, 0.14], [-0.7, 0.26], [-1, 0.2]],
    [[0.42, 0.72], [1, 0.68], [1, 1], [0.55, 1], [0.3, 0.88]])
  for (const pts of patches) {
    const m = new Buf(TW, TH)
    m.poly(pts.map(([u, v]) => P(u, v)), "B")
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
      if (m.d[y][x] === "." || !plaster(x, y)) continue
      const row = Math.floor(y / 3)
      let k = y % 3 === 0 ? "J" : (x + (row % 2) * 3) % 6 === 0 ? "J" : y % 3 === 1 ? "b" : "B"
      if (m.get(x, y - 1) === "." || m.get(x - 1, y) === ".") k = "J"
      b.set(x, y, k)
    }
    // lit lip of plaster under the hole
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) if (m.d[y][x] !== "." && m.get(x, y + 1) === "." && b.is(x, y + 1, "mn")) b.set(x, y + 1, "M")
  }

  // cracks
  const crack = (pts, k) => { for (let i = 0; i + 1 < pts.length; i++) { const A = P(...pts[i]), Bp = P(...pts[i + 1]); const t = new Buf(TW, TH); t.line(...A, ...Bp, k); for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) if (t.d[y][x] !== "." && plaster(x, y)) b.set(x, y, k) } }
  crack([[0.45, 0.17], [0.3, 0.27], [0.4, 0.36], [0.33, 0.44]], "N")
  crack([[-0.38, 0.72], [-0.2, 0.66], [-0.08, 0.72]], "N")
  crack([[-0.95, 0.3], [-0.72, 0.36], [-0.78, 0.47], [-0.62, 0.53]], "N")
  crack([[0.05, 0.0], [-0.08, 0.06], [0.04, 0.11]], "K")
  crack([[0.72, 0.67], [0.6, 0.78], [0.68, 0.9]], "N")
  if (p2) {
    crack([[0.04, 0.11], [-0.06, 0.2], [0.05, 0.28]], "a")
    crack([[-0.1, 0.44], [0.06, 0.52], [-0.04, 0.6]], "a")
    crack([[-0.7, 0.26], [-0.5, 0.34], [-0.58, 0.42]], "K")
    crack([[0.33, 0.44], [0.2, 0.5], [0.3, 0.6]], "O")
    crack([[-0.2, 0.66], [-0.3, 0.52]], "O")
  }

  // face
  const ey = top + (eyes === "wide" ? 8 : 9)
  const eye = EYES[eyes].map((r) => (p2 ? r.replace(/[Oc]/g, (k) => HOT[k]) : r))
  b.grid(FX - 12, ey, eye)
  b.grid(FX + 4, ey, eye, true)
  const mrows = MOUTH[mouth].map((r) => (p2 ? r.replace(/[Oc]/g, (k) => HOT[k]) : r))
  const my = BOT - 7 - mrows.length // the jaw rests on the stone ring
  b.rect(FX - 8, my, 17, mrows.length + 1, "W")
  b.rect(FX - 6, my - 1, 13, 1, "W")
  b.rect(FX - 8, my, 1, mrows.length + 1, "w"); b.rect(FX - 6, my - 1, 13, 1, "w")
  b.grid(FX - 7, my + 1, mrows)

  // roots: feet, creepers up the wall, shoulder sockets with a root stub
  const sy = top + 25
  const shL = [Math.round(CX - hw(sy)) + 2, sy], shR = [Math.round(CX + hw(sy)) - 2, sy]
  for (const s of [shL, shR]) { b.disc(...s, 4.4, "J"); b.disc(...s, 3.4, "X") }
  const roots = new Buf(TW, TH)
  roots.path([[CX - 17, BOT - 2], [CX - 26 - spread, BOT + 3], [CX - 35 - spread, GYT]], [3, 2.2, 0.9], "t")
  roots.path([[CX - 9, BOT], [CX - 14, BOT + 5], [CX - 22, GYT]], [2.2, 1.7, 0.7], "t")
  roots.path([[CX + 17, BOT - 2], [CX + 27 + spread, BOT + 3], [CX + 36 + spread, GYT]], [3, 2.2, 0.9], "t")
  roots.path([[CX + 8, BOT], [CX + 12, BOT + 5], [CX + 19, GYT]], [2.2, 1.7, 0.7], "t")
  roots.path([[CX + 1, BOT + 1], [CX, BOT + 4], [CX + 2, GYT]], [1.4, 1.1, 0.6], "t")
  roots.path([[CX - 19, BOT - 3], [shL[0] - 2, sy + 10], [shL[0], sy + 3]], [1.4, 1.1, 1.2], "t")
  roots.path([[CX + 19, BOT - 3], [shR[0] + 2, sy + 10], [shR[0], sy + 3]], [1.4, 1.1, 1.2], "t")
  roots.path([[CX + 12, BOT - 4], [CX + 14, BOT - 12], [CX + 11, BOT - 18]], [1.2, 0.9, 0.5], "t")
  if (p2) roots.path([[CX - 12, BOT - 4], [CX - 15, BOT - 14], [CX - 12, BOT - 22], [CX - 15, BOT - 28]], [1.2, 0.9, 0.7, 0.5], "t")
  roots.disc(...shL, 2.6, "t"); roots.disc(...shR, 2.6, "t")
  roots.rim("t", "u", "T")
  for (const [x, y] of [[CX + 15, BOT - 13], [CX + 10, BOT - 19], [shL[0] - 3, sy + 8], [shR[0] + 3, sy + 7]]) { roots.set(x, y, "g"); roots.set(x + 1, y - 1, "G") }
  b.over(roots, "K")

  // roof: holed cone, lit facet on the left, a bite out of the right eave, a crooked crown
  const ye = top + roofDy, ax = CX + roofTilt * 2, ay = top - 20 + roofDy
  if (roofDy < 0) b.rect(CX - 15, ye, 31, -roofDy, "X") // it has popped off the wall: darkness shows
  const roof = new Buf(TW, TH)
  roof.poly([[CX - 22, ye], [CX - 20, ye - 3], [ax, ay], [CX + 20, ye - 3], [CX + 22, ye]], "d")
  roof.poly([[CX - 20, ye - 3], [ax, ay], [ax + 2, ay + 5], [CX - 9, ye - 3]], "e")
  roof.poly([[ax + 5, ay + 9], [CX + 20, ye - 3], [CX + 22, ye], [CX + 11, ye]], "D")
  for (let y = ye - 6; y > ay + 4; y -= 5) for (let x = 0; x < TW; x++) if (roof.is(x, y, "d") && (x + y) % 5 !== 0) roof.set(x, y, "D"); else if (roof.is(x, y, "e") && (x + y) % 5 !== 0) roof.set(x, y, "d")
  for (let x = 0; x < TW; x++) for (const y of [ye - 1, ye]) if (roof.is(x, y, "*")) roof.set(x, y, "D")
  roof.poly([[CX - 11, ye - 10], [CX - 5, ye - 13], [CX - 2, ye - 8], [CX - 6, ye - 5], [CX - 12, ye - 6]], "X")
  roof.line(CX - 11, ye - 7, CX - 3, ye - 11, "W")
  roof.poly([[CX + 13, ye], [CX + 16, ye - 3], [CX + 22, ye]], "_")
  if (p2) {
    roof.poly([[CX + 5, ye - 7], [CX + 11, ye - 9], [CX + 13, ye - 4], [CX + 7, ye - 3]], "X"); roof.line(CX + 6, ye - 4, CX + 12, ye - 7, "W")
    roof.poly([[CX - 22, ye], [CX - 20, ye - 3], [CX - 16, ye - 3], [CX - 17, ye]], "_")
  }
  roof.grid(ax - 2 + (roofTilt ? 1 : 0), ay - 3, p2 ? ["y.y..", "yyyY.", "YyyYY"] : ["y.y.Y", "yyyyY", "YyyYY"])
  b.over(roof)

  if (bits) { b.rect(CX - 30, top + 2, 2, 2, "m"); b.rect(CX - 33, top + 13, 3, 2, "n"); b.rect(CX + 27, top - 8, 2, 2, "B"); b.set(CX - 27, top - 7, "M"); b.set(CX - 26, top - 7, "m") }

  if (lean) b = b.shear(lean, GYT)
  b.outline("k")
  const sh = ([x, y]) => [x + Math.round((GYT - y) * lean), y]
  return {
    b,
    at: { hub: sh([CX, ye - 6]), shoulderL: sh(shL), shoulderR: sh(shR), mouth: sh([FX, my + 1 + (mrows.length >> 1)]), eyes: sh([FX, ey + 5]) },
  }
}

const T_FRAMES = {
  idle_0: {},
  idle_1: { top: 29 },
  hurt: { top: 31, eyes: "hurt", mouth: "open", roofDy: -3, roofTilt: 1.5, lean: 0.07, bits: true },
  stomp: { top: 37, spread: 3, roofDy: 1 },
  roar: { top: 28, eyes: "wide", mouth: "open", roofDy: -2 },
}
const META = {
  bodyPx: 32, height: 2.2, facing: "left",
  layers: {
    tower: { cell: [TW, TH], anchor: T_ANCHOR, frames: {} },
    sails: { cell: [88, 88], pivot: [44, 44], stepDeg: 22.5, frames: { normal: [], red: [] } },
    armL: { cell: [96, 80], pivot: [60, 44], frames: {} },
    armR: { cell: [96, 80], pivot: [38, 44], frames: {} },
  },
  order: ["sails", "tower", "armR", "armL"], // back to front (sails may also be drawn in front for Sail Saw)
  props: {},
  anims: {},
}
const T_NAMES = []
for (const ph of [1, 2]) for (const [n, o] of Object.entries(T_FRAMES)) {
  const name = `tower${ph === 2 ? "2" : ""}_${n}`
  const { b, at } = tower({ ...o, phase: ph })
  sprite(name, { w: TW, h: TH }, b.str())
  META.layers.tower.frames[name] = at
  T_NAMES.push(name)
}

// ---------------------------------------------------------------------------------------------
// sails: four tattered lattice blades around a hub. They are 4-fold symmetric, so the four frames
// (0, 22.5, 45, 67.5 degrees) cover a full turn: frame = floor(angle / 22.5) % 4, or rotate sails_0 freely.
// ---------------------------------------------------------------------------------------------
const SW = 88, SC = 44
function sails(f, red) {
  const b = new Buf(SW, SW)
  const base = rad(f * 22.5)
  for (let i = 0; i < 4; i++) {
    const a = base + i * (Math.PI / 2)
    const dx = Math.sin(a), dy = -Math.cos(a), nx = Math.cos(a), ny = Math.sin(a)
    const P = (len, off) => [SC + dx * len + nx * off, SC + dy * len + ny * off]
    // cloth with a ragged far edge and a torn corner
    b.poly([P(10, 1), P(39, 1), P(38, 4), P(40, 6), P(37, 8), P(38, 11), P(30, 11), P(28, 9), P(25, 11), P(10, 11)], "M")
    for (let s = 14; s <= 38; s += 5) b.line(...P(s, 1), ...P(s, 11), "n")
    b.line(...P(10, 6), ...P(38, 6), "n")
    b.line(...P(10, 11), ...P(24, 11), "m")
    // holes
    b.disc(...P(19, 8), 1.2, "_"); b.disc(...P(32, 4), 1, "_"); b.set(...P(26, 3), "_")
    // spar
    b.limb(...P(0, 0), ...P(41, 0), 1, 0.8, "W")
    b.line(...P(3, -0.6), ...P(40, -0.6), "w")
  }
  b.disc(SC, SC, 4, "R"); b.disc(SC - 0.5, SC - 0.5, 2.6, "r"); b.set(SC - 1, SC - 1, "q"); b.set(SC, SC, "R")
  if (red) b.swap({ M: "1", m: "2", n: "3" })
  return b.outline("k")
}
for (let f = 0; f < 4; f++) {
  sprite(`sails_${f}`, { w: SW, h: SW }, sails(f, false).str()); META.layers.sails.frames.normal.push(`sails_${f}`)
  sprite(`sails_red_${f}`, { w: SW, h: SW }, sails(f, true).str()); META.layers.sails.frames.red.push(`sails_red_${f}`)
}

// ---------------------------------------------------------------------------------------------
// root arms. Angles are screen degrees (0 = right, 90 = down, 180 = left, 270 = up):
//   a1 upper arm, a2 forearm, ca the direction the claws point, spread between the three claws,
//   curl = how much the claw tips hook (positive = clockwise on screen).
// ---------------------------------------------------------------------------------------------
const AW = 96, AH = 80, UP = 15, FORE = 16
function arm(pivot, { a1, a2, ca, spread = 32, curl = 25 }) {
  const b = new Buf(AW, AH)
  const dir = (a) => [Math.cos(rad(a)), Math.sin(rad(a))]
  const add = ([x, y], [dx, dy], l) => [x + dx * l, y + dy * l]
  const S = pivot, E = add(S, dir(a1), UP), Wr = add(E, dir(a2), FORE)
  // rootlets first (they sit behind the arm)
  b.path([add(S, dir(a1), 7), add(add(S, dir(a1), 9), dir(a1 + 80), 6), add(add(S, dir(a1), 12), dir(a1 + 70), 9)], [1, 0.8, 0.4], "t")
  b.path([E, add(E, dir(a1 - 20), 6), add(E, dir(a1 - 45), 9)], [1.4, 1, 0.4], "t")
  b.path([add(E, dir(a2), 8), add(add(E, dir(a2), 10), dir(a2 - 85), 5)], [1, 0.4], "t")
  // the arm: two twisted roots with a knot at the elbow
  const bow = (A, B2, a, k) => add([(A[0] + B2[0]) / 2, (A[1] + B2[1]) / 2], dir(a + 90), k) // roots are never straight
  const side = Math.cos(rad(a1)) < 0 ? 1 : -1
  b.path([S, bow(S, E, a1, 1.6 * side), E, bow(E, Wr, a2, -1.4 * side), Wr], [3.5, 3.1, 2.7, 2.5, 2.2], "t")
  b.disc(...E, 3.3, "t")
  b.disc(...Wr, 2.6, "t")
  // claws
  const tips = []
  for (const o of [-1, 0, 1]) {
    const c0 = ca + o * spread
    const p0 = add(Wr, dir(c0), 2), p1 = add(p0, dir(c0), 7 + (o === 0 ? 1 : 0)), p2 = add(p1, dir(c0 + curl), 7)
    b.path([p0, p1, p2], [2, 1.4, 0.4], "t")
    tips.push([p1, p2])
  }
  b.rim("t", "u", "T")
  // bark grain along both bones
  for (const [A, B2, a] of [[S, E, a1], [E, Wr, a2]]) for (const off of [-1.4, 1.2]) {
    const n = dir(a + 90)
    for (let l = 3; l < 12; l += 1) { if (l % 5 === 4) continue; const [x, y] = add(add(A, dir(a), l), n, off); if (b.is(Math.round(x), Math.round(y), "t")) b.set(x, y, off < 0 ? "u" : "T") }
  }
  const kx = Math.round(E[0]), ky = Math.round(E[1])
  b.set(kx, ky, "H"); b.set(kx + 1, ky, "T"); b.set(kx, ky - 1, "T") // knot hole
  // pale, sharp tips
  for (const [p1, p2] of tips) { const t = new Buf(AW, AH); t.limb(p1[0] + (p2[0] - p1[0]) * 0.45, p1[1] + (p2[1] - p1[1]) * 0.45, ...p2, 0.9, 0.5, "U"); for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) if (t.d[y][x] !== "." && b.d[y][x] !== ".") b.d[y][x] = "U" }
  // a sprig of leaves on the shoulder
  const lf = add(S, dir(a1 - 90), 4)
  b.set(lf[0], lf[1], "g"); b.set(lf[0] + 1, lf[1] - 1, "G"); b.set(lf[0] - 1, lf[1] - 1, "g")
  b.outline("k")
  const R = ([x, y]) => [Math.round(x), Math.round(y)]
  return { b, at: { hand: R(add(Wr, dir(ca), 5)), tip: R(tips[1][1]), elbow: R(E), wrist: R(Wr) } }
}
const ARM_POSES = {
  armL: {
    rest: { a1: 158, a2: 96, ca: 165, spread: 26, curl: -25 },    // knuckles on the ground
    raise: { a1: 232, a2: 282, ca: 250, spread: 36, curl: -30 },  // high above the roof, claws open
    slam: { a1: 165, a2: 120, ca: 100, spread: 30, curl: 20 },    // claws driven into the ground in front
    grab: { a1: 150, a2: 250, ca: 275, spread: 42, curl: 55 },    // cupped upward: holds a flour sack
    throw: { a1: 200, a2: 172, ca: 180, spread: 38, curl: 20 },   // flung straight at the hero; also the swipe
  },
  armR: {
    rest: { a1: 22, a2: 84, ca: 15, spread: 26, curl: 25 },
    raise: { a1: 308, a2: 258, ca: 290, spread: 36, curl: 30 },
    slam: { a1: 15, a2: 60, ca: 80, spread: 30, curl: -20 },
    grab: { a1: 30, a2: 290, ca: 265, spread: 42, curl: -55 },
    throw: { a1: 252, a2: 200, ca: 185, spread: 38, curl: 20 },   // overhead, toward the hero
  },
}
const A_NAMES = []
for (const side of ["armL", "armR"]) for (const [n, pose] of Object.entries(ARM_POSES[side])) {
  const name = `${side}_${n}`
  const { b, at } = arm(META.layers[side].pivot, pose)
  sprite(name, { w: AW, h: AH }, b.str())
  META.layers[side].frames[name] = at
  A_NAMES.push(name)
}

// ---------------------------------------------------------------------------------------------
// props
// ---------------------------------------------------------------------------------------------
sprite("sack", { outline: "k" }, `
  ...nWMm.....
  ..mMWWMm....
  ...WWWW.....
  ..mMMMMmn...
  .mMMMMMMmn..
  mMMMMMMMMmn.
  mMMNMNMMMmnn
  mMMMNMMMMmnn
  mMMNMNMMmmnn
  mMMMMMMmmmnn
  .mMMmmmmmnn.
  ..nnnnnnnn..`)
META.props.sack = { anchor: [7, 8] }

sprite("millstone", { w: 18, h: 18 }, (() => {
  const b = new Buf(18, 18)
  b.disc(8.5, 8.5, 7.5, "r")
  b.rim("r", "q", "R", 2)
  for (let i = 0; i < 8; i++) { const a = rad(i * 45 + 10); b.line(8.5 + Math.cos(a) * 3, 8.5 + Math.sin(a) * 3, 8.5 + Math.cos(a) * 6, 8.5 + Math.sin(a) * 6, i % 2 ? "R" : "q") }
  b.rect(7, 7, 3, 3, "X"); b.set(7, 7, "R")
  b.poly([[13, 1], [16, 1], [16, 5]], "_") // a chip knocked out
  return b.outline("k").str()
})())
META.props.millstone = { anchor: [9, 9] }

sprite("debris_a", { outline: "k" }, `
  .MMm..
  MMmmn.
  Mmmnn.
  .mnnN.`)
sprite("debris_b", { outline: "k" }, `
  bbBB.
  bBBBJ
  .BJJ.`)
sprite("debris_c", { outline: "k" }, `
  .qq.
  qrrR
  rrRR
  .RR.`)
sprite("debris_d", { outline: "k" }, `
  .uu..
  utttT
  .tTT.`)
META.props.debris_a = { anchor: [4, 3] }; META.props.debris_b = { anchor: [3, 2] }
META.props.debris_c = { anchor: [3, 3] }; META.props.debris_d = { anchor: [3, 2] }
const P_NAMES = ["sack", "millstone", "debris_a", "debris_b", "debris_c", "debris_d"]

// ---------------------------------------------------------------------------------------------
// animations (frame lists + per-frame ms). Arms are poses: tween / rotate them around their pivot.
// ---------------------------------------------------------------------------------------------
for (const [ph, pre] of [["", "tower_"], ["_p2", "tower2_"]]) {
  META.anims["idle" + ph] = { frames: [pre + "idle_0", pre + "idle_1"], ms: [520, 520], loop: true }
  META.anims["hurt" + ph] = { frames: [pre + "hurt"], ms: [320] }
  META.anims["stomp" + ph] = { frames: [pre + "stomp", pre + "idle_1", pre + "stomp", pre + "idle_0"], ms: [550, 1050, 300, 200], impact: [2] } // crouch, airborne, landing squash, settle
  META.anims["roar" + ph] = { frames: [pre + "idle_1", pre + "roar", pre + "idle_0"], ms: [160, 700, 200] }
}
META.anims.sails = { frames: META.layers.sails.frames.normal, ms: [90, 90, 90, 90], loop: true }
META.anims.sails_p2 = { frames: META.layers.sails.frames.red, ms: [50, 50, 50, 50], loop: true }
META.anims.armL_slam = { frames: ["armL_rest", "armL_raise", "armL_slam", "armL_rest"], ms: [120, 420, 160, 260], impact: [2] }
META.anims.armR_slam = { frames: ["armR_rest", "armR_raise", "armR_slam", "armR_rest"], ms: [120, 420, 160, 260], impact: [2] }
META.anims.armL_swipe = { frames: ["armL_rest", "armL_raise", "armL_throw", "armL_slam", "armL_rest"], ms: [120, 380, 90, 140, 240], impact: [2] }
META.anims.armL_throw = { frames: ["armL_rest", "armL_grab", "armL_raise", "armL_throw", "armL_rest"], ms: [140, 360, 200, 160, 260], impact: [3] } // the sack leaves the hand on frame 3
META.anims.armR_throw = { frames: ["armR_rest", "armR_grab", "armR_raise", "armR_throw", "armR_rest"], ms: [140, 360, 200, 160, 260], impact: [3] }

sheet("gustmill", [...T_NAMES, "sails_*", ...A_NAMES, ...P_NAMES], { cols: 5 })

// ---------------------------------------------------------------------------------------------
// previews: contact sheets and composed mock-ups (layers attached at their pivots)
// ---------------------------------------------------------------------------------------------
const contact = (name, list, w, h, cols) => sprite(name, { w: w * cols, h: h * Math.ceil(list.length / cols) },
  rect(0, 0, w * cols, h * Math.ceil(list.length / cols), "A"),
  ...list.map((n, i) => stamp(n, (i % cols) * w, Math.floor(i / cols) * h)))
contact("gustmill_contact_tower", T_NAMES, TW, TH, 5)
contact("gustmill_contact_arms", A_NAMES, AW, AH, 5)
contact("gustmill_contact_sails", [...META.layers.sails.frames.normal, ...META.layers.sails.frames.red], SW, SW, 4)
sprite("gustmill_contact_props", { w: 96, h: 24 }, rect(0, 0, 96, 24, "A"),
  stamp("sack", 3, 4), stamp("millstone", 22, 3), stamp("debris_a", 46, 8), stamp("debris_b", 58, 9), stamp("debris_c", 70, 8), stamp("debris_d", 82, 9))

function mock(x, y, t, s, l, r, sack = false) {
  const at = META.layers.tower.frames[t], pl = META.layers.armL.pivot, pr = META.layers.armR.pivot
  const lx = x + at.shoulderL[0] - pl[0], ly = y + at.shoulderL[1] - pl[1]
  const items = [
    stamp(s, x + at.hub[0] - SC, y + at.hub[1] - SC),
    stamp(t, x, y),
    stamp(r, x + at.shoulderR[0] - pr[0], y + at.shoulderR[1] - pr[1]),
    stamp(l, lx, ly),
  ]
  if (sack) { const h = META.layers.armL.frames[l].hand; items.push(stamp("sack", lx + h[0] - 7, ly + h[1] - 12)) }
  return items
}
sprite("gustmill_mock", { w: 480, h: 124 }, rect(0, 0, 480, 124, "A"),
  ...mock(32, 34, "tower_idle_0", "sails_2", "armL_rest", "armR_rest"),
  ...mock(192, 34, "tower_stomp", "sails_1", "armL_slam", "armR_slam"),
  ...mock(352, 34, "tower2_roar", "sails_red_3", "armL_grab", "armR_raise", true))
sprite("gustmill_mock_idle", { w: 150, h: 124 }, rect(0, 0, 150, 124, "A"), ...mock(27, 34, "tower_idle_0", "sails_2", "armL_rest", "armR_rest"))

console.log("@@GUSTMETA" + JSON.stringify(META))
