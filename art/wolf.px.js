// Red Rumble – Plains wolf ("Ragfang"): a lean, scrappy grey-brown wolf that replaces the hare.
// ONE view: three-quarter front, facing screen-LEFT (toward the hero). Same pixel scale as the hero
// (32 px = 2.2 world units) and the hero's dark-brown outline. Every frame is one 80x48 cell with the
// soles on the same row; the feet anchor is META.anchor.
// The wolf is posed in code: a pose lists the chest, hip, head and leg joints, the parts are drawn as
// tapered tubes, rim-lit from the top-left, and the head is a hand-drawn grid.
// Build with   node art/build-enemies-big.mjs   (npm run enemies-big)
//   -> public/sprites/wolf.png + wolf.json

include("enemy-lib.px.js")
const { Buf, G } = globalThis.EL

pal({
  k: "#30160d", // outline (the hero's dark brown)
  K: "#47261c", // soft inner outline
  D: "#3a2b30", F: "#574442", f: "#8a7461", l: "#b39c7e", // fur: far side, shadow, base, light
  C: "#b8a184", c: "#dccaa8", // muzzle / chest cream: shade, base
  y: "#f2c230", E: "#1e0d08", // eye, pupil + nose
  w: "#f7f1e3", // teeth, claws
  R: "#6f2b25", r: "#b8523f", // mouth, tongue (the scarf reds)
  x: "#ffffff", s: "#e6dcc6", // claw smear: core, edge
  g: "#d4aa72", // dust (the Plains dirt)
  M: "#7cc45a", // preview background only (the Plains grass)
})

const W = 80, H = 48
const OX = 10, OY = 4 // poses are written in a local space; this moves them into the cell
const GY = 39 // local sole row
const ANCHOR = [OX + 33, OY + GY + 2] // feet: x under the body's middle, y just below the sole outline

// ---------------------------------------------------------------------------------------------
// heads (facing left). k outline is added later; F is also the brow / lip line
// ---------------------------------------------------------------------------------------------
const HEADS = {
  // closed jaws, teeth bared
  snarl: G("snarl", `
    ..........f.....f.
    .........Ff....ffF
    .........Fff..fflF
    .........FffffflfF
    .......ffflfffffFF
    .....fflllfffffffF
    ...ffllFFFlffffffF
    .lllllyEFFlfffffFF
    Ellllllllllffffff.
    EElllccccllfffFf..
    .cwcwcwcccclfFF...
    ..FFFFFFFFccFf....
    ...ccccccCC.......`),
  // jaws wide open
  open: G("open", `
    ..........f.....f.
    .........Ff....ffF
    .........Fff..fflF
    .........FffffflfF
    ......fffflfffffFF
    ....fflllllffffffF
    .EllllFFFFlffffffF
    EEllllyEFllfffffFF
    .cwcwcccllfffffff.
    ..wRRRRRcclfffFf..
    ...RRRrrRRccfFF...
    ...wRrrrrRRcFf....
    ..cwcwcwcccCF.....
    ..cccccccCC.......`),
  // muzzle pointing at the sky, ears laid back
  howl: G("howl", `
    ..E...........
    .Ell..........
    .cllf.........
    .wcllf........
    ..Rclff.......
    ..wRcllf......
    ...cRllff.....
    ...ccllffff...
    ....cllFFfffF.
    ....clllfffffF
    .....llfffffFF
    .....clffffFFF
    ......cffffFF.
    ......ccfff...`),
}
HEADS.hurt = HEADS.open.map((r) => r.replace("yE", "FF")) // eye squeezed shut
// where the neck meets the skull, in grid pixels
const NECK_AT = { snarl: [13, 8], open: [13, 8], hurt: [13, 8], howl: [9, 11] }

// ---------------------------------------------------------------------------------------------
// parts
// ---------------------------------------------------------------------------------------------
const L = ([x, y]) => [x + OX, y + OY]
const layer = (fn) => { const b = new Buf(W, H); fn(b); return b }

// paw: flat on the ground (toes forward = left) or a fist in the air with optional claws
function paw(b, [x, y], k, flat, claws) {
  if (flat) { b.rect(x - 2, y - 1, 4, 2, k); b.set(x - 3, y, k) }
  else b.disc(x, y, 1.6, k)
  if (claws) {
    const [dx, dy] = claws
    for (const o of [-1, 0, 1]) b.set(x + dx * 2 - dy * o * 1.4 + dx * (o === 0 ? 1 : 0), y + dy * 2 + dx * o * 1.4 + dy * (o === 0 ? 1 : 0), "w")
  }
}
function frontLeg(b, [s, e, p], far, flat, claws) {
  const k = far ? "F" : "f"
  b.path([L(s), L(e), L(p)], [2, 1.3, 1], k)
  far ? b.rim("F", null, "D") : b.rim("f", "l", "F")
  paw(b, L(p), far ? "C" : "c", flat, claws)
}
function hindLeg(b, [t, kn, hk, p], far, flat) {
  const k = far ? "F" : "f"
  b.disc(...L(t), 3.4, k)
  b.path([L(t), L(kn), L(hk), L(p)], [2.6, 1.6, 1.1, 1], k)
  far ? b.rim("F", null, "D") : b.rim("f", "l", "F")
  paw(b, L(p), far ? "C" : "c", flat)
}
function arc(b, cx, cy, r, a0, a1, k) {
  const n = Math.ceil(Math.abs(a1 - a0) * r / 40) + 2
  for (let i = 0; i <= n; i++) { const a = ((a0 + (a1 - a0) * (i / n)) * Math.PI) / 180; b.set(cx + Math.cos(a) * r, cy + Math.sin(a) * r, k) }
}
// three claw trails: arcs around (cx, cy) from angle a0 to a1 (screen degrees, 0 = right, 90 = down)
function smear(b, cx, cy, r, a0, a1) {
  for (let i = 0; i < 3; i++) {
    const rr = r + i * 2.5, trim = i === 1 ? 0 : 8 * Math.sign(a1 - a0)
    arc(b, cx + OX, cy + OY, rr, a0 + trim, a1, "s")
    arc(b, cx + OX, cy + OY, rr, a0 + trim + (a1 - a0) * 0.35, a1, "x")
  }
}
function puff(b, x, y) { b.disc(x + OX, y + OY, 1.6, "g"); b.set(x + OX - 3, y + OY - 1, "g"); b.set(x + OX + 2, y + OY - 3, "g") }

// ---------------------------------------------------------------------------------------------
// one frame from a pose
// ---------------------------------------------------------------------------------------------
function wolf(p) {
  const b = new Buf(W, H)
  const flat = (pt) => pt[1] >= GY - 1
  const [hx, hy, hv] = p.head
  const ch = L(p.ch), hp = L(p.hp)

  const tail = layer((t) => {
    const pts = p.tail.map(L)
    t.path(pts, [1.8, 3, 1.4], "f")
    t.rim("f", "l", "F")
    t.disc(...pts[2], 1.3, "F")
  })
  const farLegs = layer((t) => { hindLeg(t, p.hf, true, flat(p.hf[3])) })
  const farFront = layer((t) => { frontLeg(t, p.ff, true, flat(p.ff[2]), p.ffClaws) })
  const torso = layer((t) => {
    const na = NECK_AT[hv], nk = [hx + na[0] + OX, hy + na[1] + OY]
    t.disc(ch[0], ch[1], 6.2, "f")
    t.limb(...ch, ...hp, 5.4, 3.8, "f")
    t.disc(hp[0], hp[1], 4.6, "f")
    t.limb(ch[0] - 1, ch[1] - 2, ...nk, 5, 4, "f")
    // scruffy mane along the neck and withers
    const dx = nk[0] - ch[0], dy = nk[1] - ch[1]
    for (const q of [0.15, 0.5, 0.85]) t.set(ch[0] + dx * q + 3, ch[1] + dy * q - 6, "f")
    t.set(ch[0] + 4, ch[1] - 6, "f"); t.set(ch[0] + 8, ch[1] - 6, "f"); t.set(hp[0] + 1, hp[1] - 5, "f")
    t.rim("f", "l", "F", 1)
    // dark saddle along the back, under the lit edge
    for (let x = ch[0] - 3; x < W; x++) {
      let y = 0
      while (y < H && t.d[y][x] === ".") y++
      for (let i = 1; i <= 2; i++) if (y + i < H && t.d[y + i][x] === "f" && t.get(x, y + i + 2) !== ".") t.d[y + i][x] = "F"
    }
    // cream chest
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if ((x - (ch[0] - 4)) ** 2 + (y - (ch[1] + 3)) ** 2 > 16) continue
      if (t.d[y][x] === "f") t.d[y][x] = "c"; else if (t.d[y][x] === "F") t.d[y][x] = "C"
    }
    // a couple of fur ticks on the flank
    t.set(ch[0] + 6, ch[1] + 1, "F"); t.set(ch[0] + 7, ch[1] + 2, "F"); t.set(hp[0] - 2, hp[1], "l")
  })
  const nearHind = layer((t) => hindLeg(t, p.hn, false, flat(p.hn[3])))
  const nearFront = layer((t) => frontLeg(t, p.fn, false, flat(p.fn[2]), p.fnClaws))
  const head = layer((t) => t.grid(hx + OX, hy + OY, HEADS[hv]))

  b.over(tail).over(farLegs).over(farFront).over(torso, "K").over(nearHind, "K")
  if (p.pawFront) b.over(head, "K").over(nearFront, "K")
  else b.over(nearFront, "K").over(head, "K")
  b.outline("k")
  if (p.fx) p.fx(b) // smears, dust: on top, not outlined
  return b
}

// ---------------------------------------------------------------------------------------------
// poses (local coordinates; the wolf faces left, ground row = 39)
//   ch, hp       chest and hip centres
//   head         [x, y, grid]  top-left of the head grid
//   fn, ff       near / far front leg: shoulder, elbow, paw
//   hn, hf       near / far hind leg: thigh, knee, hock, paw
//   tail         base, middle, tip
// ---------------------------------------------------------------------------------------------
const STAND = {
  ch: [25, 26], hp: [41, 27], head: [4, 9, "snarl"],
  fn: [[24, 29], [24, 34], [23, 39]], ff: [[28, 28], [28, 33], [27, 38]],
  hn: [[42, 29], [40, 33], [44, 36], [42, 39]], hf: [[45, 28], [44, 32], [47, 35], [46, 38]],
  tail: [[45, 25], [50, 27], [53, 33]],
}
const POSES = {
  idle_0: STAND,
  idle_1: { ...STAND, ch: [25, 27], hp: [41, 28], head: [4, 10, "snarl"], tail: [[45, 26], [50, 29], [52, 35]] },
  idle_2: { ...STAND, tail: [[45, 25], [51, 26], [55, 31]] },
  // low front, rear up: the tell before the combo and before the pounce
  crouch: {
    ch: [24, 30], hp: [41, 26], head: [3, 15, "snarl"],
    fn: [[23, 33], [25, 36], [18, 39]], ff: [[27, 32], [29, 35], [23, 38]],
    hn: [[42, 29], [39, 34], [44, 37], [42, 39]], hf: [[45, 28], [43, 33], [47, 36], [46, 38]],
    tail: [[45, 23], [50, 19], [52, 13]],
  },
  // claw 1: the near paw rakes downward
  claw_a: {
    ch: [22, 24], hp: [38, 28], head: [7, 6, "open"], pawFront: true,
    fn: [[20, 26], [14, 29], [8, 33]], fnClaws: [-1, 1], ff: [[25, 27], [24, 33], [22, 38]],
    hn: [[39, 30], [38, 34], [43, 36], [42, 39]], hf: [[42, 29], [43, 33], [47, 35], [47, 38]],
    tail: [[42, 25], [48, 22], [53, 23]],
    fx: (b) => smear(b, 14, 25, 10, 245, 150),
  },
  // claw 2: the same paw rips back upward
  claw_b: {
    ch: [20, 25], hp: [36, 28], head: [5, 11, "snarl"], pawFront: true,
    fn: [[19, 26], [12, 23], [6, 17]], fnClaws: [-1, -1], ff: [[23, 28], [21, 33], [18, 38]],
    hn: [[37, 30], [37, 34], [42, 36], [42, 39]], hf: [[40, 29], [42, 33], [46, 35], [47, 38]],
    tail: [[40, 25], [46, 24], [51, 28]],
    fx: (b) => smear(b, 16, 22, 10, 110, 205),
  },
  // bite: rears back with the jaws open ...
  bite_0: {
    ch: [25, 24], hp: [40, 28], head: [7, 5, "open"],
    fn: [[24, 28], [23, 34], [21, 39]], ff: [[28, 27], [28, 33], [26, 38]],
    hn: [[41, 30], [39, 34], [43, 36], [42, 39]], hf: [[44, 29], [44, 33], [47, 35], [46, 38]],
    tail: [[44, 25], [49, 21], [51, 16]],
  },
  // ... and snaps shut at the end of a long low lunge
  bite_1: {
    ch: [17, 27], hp: [34, 28], head: [-6, 13, "snarl"],
    fn: [[16, 30], [13, 35], [9, 39]], ff: [[20, 29], [18, 34], [14, 38]],
    hn: [[35, 30], [38, 34], [43, 36], [44, 39]], hf: [[38, 29], [42, 33], [47, 35], [49, 38]],
    tail: [[38, 26], [45, 25], [51, 27]],
    fx: (b) => {
      const x = OX - 7, y = OY + 23
      for (const [dx, dy] of [[-1, -3], [-3, 0], [-1, 3], [1, -4], [1, 4]]) { b.set(x + dx, y + dy, "x"); b.set(x + dx * 2 - Math.sign(dx), y + dy * 2 - Math.sign(dy), "s") }
    },
  },
  // pounce, airborne: stretched out, front claws leading
  leap: {
    ch: [21, 21], hp: [40, 29], head: [0, 5, "open"],
    fn: [[20, 24], [13, 25], [7, 29]], fnClaws: [-1, 1], ff: [[23, 21], [16, 19], [9, 20]], ffClaws: [-1, 0],
    hn: [[41, 31], [46, 35], [51, 34], [56, 38]], hf: [[44, 29], [50, 31], [55, 29], [60, 32]],
    tail: [[44, 27], [51, 23], [58, 23]],
  },
  // pounce, landing: front slams down, rear still up
  land: {
    ch: [22, 30], hp: [39, 25], head: [1, 17, "snarl"],
    fn: [[21, 33], [20, 36], [14, 39]], ff: [[25, 32], [24, 35], [19, 38]],
    hn: [[40, 28], [39, 33], [45, 36], [43, 39]], hf: [[43, 27], [44, 32], [48, 35], [47, 38]],
    tail: [[43, 22], [48, 17], [53, 15]],
    fx: (b) => { puff(b, 8, 38); puff(b, 50, 38); b.set(OX + 5, OY + 35, "g"); b.set(OX + 53, OY + 35, "g") },
  },
  howl_0: {
    ...STAND, ch: [26, 25], head: [14, 1, "howl"], tail: [[45, 26], [49, 30], [51, 35]],
  },
  howl_1: {
    ...STAND, ch: [26, 24], head: [14, 0, "howl"], tail: [[45, 26], [49, 30], [50, 35]],
    fx: (b) => { for (const [x, y] of [[10, 3], [8, 0], [12, -1]]) { b.set(OX + x, OY + y, "x"); b.set(OX + x - 1, OY + y - 1, "s") } },
  },
  // knocked back: head thrown up, a front paw off the ground, tail tucked
  hurt: {
    ch: [28, 24], hp: [43, 28], head: [9, 5, "hurt"],
    fn: [[27, 27], [23, 31], [20, 34]], ff: [[31, 27], [31, 33], [30, 38]],
    hn: [[44, 30], [42, 34], [46, 36], [45, 39]], hf: [[47, 29], [46, 33], [49, 35], [49, 38]],
    tail: [[47, 27], [51, 31], [50, 36]],
    fx: (b) => { for (const [x, y] of [[4, 6], [2, 9], [5, 3]]) b.set(OX + x, OY + y, "x") },
  },
}

const NAMES = Object.keys(POSES)
for (const n of NAMES) sprite(n, { w: W, h: H }, wolf(POSES[n]).str())

// per-frame ms; `impact` = indices (into frames) where gameplay should land the hit
const META = {
  cell: [W, H], anchor: ANCHOR, bodyPx: 32, height: 2.2, facing: "left",
  anims: {
    idle: { frames: ["idle_0", "idle_1", "idle_0", "idle_2"], ms: [340, 340, 340, 340], loop: true },
    tell: { frames: ["crouch"], ms: [400] },
    combo: { frames: ["crouch", "claw_a", "idle_0", "claw_b", "bite_0", "bite_1", "idle_0"], ms: [260, 120, 160, 120, 300, 140, 160], impact: [1, 3, 5] },
    claw_a: { frames: ["crouch", "claw_a"], ms: [200, 120], impact: [1] },
    claw_b: { frames: ["idle_0", "claw_b"], ms: [140, 120], impact: [1] },
    bite: { frames: ["bite_0", "bite_1"], ms: [300, 140], impact: [1] },
    pounce: { frames: ["crouch", "leap", "land", "idle_0"], ms: [420, 380, 200, 160], impact: [2] },
    howl: { frames: ["crouch", "howl_0", "howl_1", "howl_0", "howl_1", "howl_0"], ms: [180, 160, 260, 160, 260, 160] },
    hurt: { frames: ["hurt"], ms: [320] },
  },
}

sheet("wolf", NAMES, { cols: 5 })

// contact sheet on Plains grass
const COLS = 4, ROWS = Math.ceil(NAMES.length / COLS)
sprite("wolf_contact", { w: W * COLS, h: H * ROWS },
  rect(0, 0, W * COLS, H * ROWS, "M"),
  ...NAMES.map((n, i) => stamp(n, (i % COLS) * W, Math.floor(i / COLS) * H)))

console.log("@@WOLFMETA" + JSON.stringify(META))
