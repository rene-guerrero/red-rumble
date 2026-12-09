// Red Rumble – Plains wolf ("Ragfang"): a lean, scrappy grey-brown wolf that replaces the hare.
// ONE view: side-on, facing screen-LEFT (toward the hero). Same pixel scale as the hero
// (32 px = 2.2 world units) and the hero's dark-brown outline. Every frame is one 80x48 cell with the
// soles on the same row; the feet anchor is META.anchor.
// The body, the heads, the leg solver and the poses live in wolf-body.px.js, shared with the Whiteout Wolf
// and the Magma Hound (same skeleton and proportions); this file adds the Plains palette and the effects.
// Build with   node art/build-enemies-big.mjs   (npm run enemies-big)
//   -> public/sprites/wolf.png + wolf.json

include("enemy-lib.px.js")
include("wolf-body.px.js")
const WB = globalThis.WOLFBODY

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

const { W, H, OX, OY, POSES, ANCHOR } = WB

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

// smears, dust, stars: drawn on top of a frame, not outlined
const FX = {
  claw_a: (b) => smear(b, 12, 19, 10, 245, 150),
  claw_b: (b) => smear(b, 12, 20, 10, 110, 205),
  bite_1: (b) => {
    const x = OX - 9, y = OY + 22
    for (const [dx, dy] of [[-1, -3], [-3, 0], [-1, 3], [1, -4], [1, 4]]) { b.set(x + dx, y + dy, "x"); b.set(x + dx * 2 - Math.sign(dx), y + dy * 2 - Math.sign(dy), "s") }
  },
  land: (b) => { puff(b, 6, 38); puff(b, 53, 38); b.set(OX + 3, OY + 35, "g"); b.set(OX + 56, OY + 35, "g") },
  howl_1: (b) => { for (const [x, y] of [[6, 1], [4, -2], [8, -3]]) { b.set(OX + x, OY + y, "x"); b.set(OX + x - 1, OY + y - 1, "s") } },
  hurt: (b) => { for (const [x, y] of [[4, 5], [2, 8], [5, 2]]) b.set(OX + x, OY + y, "x") },
}

const NAMES = Object.keys(POSES)
for (const n of NAMES) { const b = WB.build(POSES[n]).b; if (FX[n]) FX[n](b); sprite(n, { w: W, h: H }, b.str()) }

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
    // locomotion, in place (the game moves the sprite): walk = entrances, closing in; run = fast dashes
    walk: { frames: ["walk_0", "walk_1", "walk_2", "walk_3", "walk_4", "walk_5"], ms: [100, 100, 100, 100, 100, 100], loop: true },
    run: { frames: ["run_0", "run_1", "run_2", "run_3"], ms: [80, 80, 80, 80], loop: true },
  },
}

sheet("wolf", NAMES, { cols: 5 })

// contact sheet on Plains grass
const COLS = 4, ROWS = Math.ceil(NAMES.length / COLS)
sprite("wolf_contact", { w: W * COLS, h: H * ROWS },
  rect(0, 0, W * COLS, H * ROWS, "M"),
  ...NAMES.map((n, i) => stamp(n, (i % COLS) * W, Math.floor(i / COLS) * H)))

// the locomotion loops on their own strips
const WALK = NAMES.filter((n) => n.startsWith("walk_")), RUN = NAMES.filter((n) => n.startsWith("run_"))
for (const [nm, list] of [["wolf_walk_strip", WALK], ["wolf_run_strip", RUN]])
  sprite(nm, { w: W * list.length, h: H }, rect(0, 0, W * list.length, H, "M"), ...list.map((n, i) => stamp(n, i * W, 0)))

console.log("@@WOLFMETA" + JSON.stringify(META))
