// Red Rumble – the hero's pets: Mango the ginger house cat (the one asleep on the seat in the house),
// Bruno the dachshund, Talon the red-tailed hawk, Tank the tortoise and Coco the capybara.
// Same pixel scale as the hero (32 px = 2.2 world units) and the hero's dark-brown outline.
// ONE view per pet: three-quarter front, facing screen-RIGHT (towards the monsters, like Miro's E view);
// they stand on the ground in front of Miro, between him and the monsters.
// Every frame is composed from hand-drawn parts (body, head, legs, tail, wings) placed per pose, then
// outlined, so a new frame is one line of offsets.
// Build with   node art/build-pets.mjs   (npm run pets)
//   -> public/sprites/pets.png + pets.json   (same layout as plains-enemies.json; runtime: spriteProp('pets', <name>))

pal({
  k: "#30160d", // outline (the hero's)
  K: "#47261c", // soft inner outline
  e: "#1e0d08", // eyes (the hero's)
  x: "#ffffff", // eye glint, smear core
  // Mango (the house cat's colours): ginger base, stripes/shadow, light · cream, cream shadow · nose · gold eyes · deep shadow
  p: "#c0703f", P: "#8f4a2c", v: "#dba86a", M: "#f7e6cc", m: "#ecd0ad", D: "#6f2b25", Y: "#f8e07a", Q: "#6e3622",
  // Bruno: red smooth coat dark, base, light, shine · tongue · bandana (the hero's scarf reds) · tag · dirt
  a: "#6a2a1a", b: "#a2482a", c: "#c46a3a", d: "#e0955a", i: "#e8707a",
  r: "#96392f", R: "#6f2b25", q: "#b8523f", y: "#d9a441", u: "#6e5034", U: "#a07a50",
  // Talon: back dark, base, light, sheen · chest cream, shadow, deep shadow, streaks · rusty tail dark, base, light · cere/feet, shadow · beak dark, light
  h: "#3f2318", H: "#74452a", j: "#a66f40", J: "#d09c60", w: "#fbeed2", W: "#dcc19a", f: "#a98a78", s: "#b58a5e", o: "#8a3220", O: "#c8552e", z: "#ee8a4e",
  g: "#f6c63c", G: "#c98a20", B: "#2e2838", n: "#6a6278",
  // Tank: shell seam, shadow, base, light, shine · skin dark, base, light, highlight · rim honey, rim shadow
  1: "#243a1c", T: "#3c5c2a", 2: "#5a8030", 3: "#88aa3e", 4: "#c2d460", 5: "#5c5a2c", 6: "#9a9448", 7: "#cdc470", X: "#ece4a0", 8: "#dcae58", I: "#a8742e",
  // Coco: fur deep shadow, shadow, base, light, sun-lit · belly shade (plum) · muzzle · nose · orange light, base, shade · leaf · heal sparkles
  A: "#5b3122", C: "#8a5434", E: "#b27a48", F: "#d09e66", "+": "#ecc88e", "&": "#633540", "$": "#74482f", N: "#38201a",
  0: "#ffc86a", 9: "#f08a26", "^": "#c2581e", L: "#a6dc5e", l: "#3f9648", V: "#f0fff0", S: "#9af2a6", Z: "#4ec872",
})

// ---------------------------------------------------------------------------------------------
// key-buffer rasteriser (the hero's / the plains enemies'): frames are composed here, pxl only gets the finished grid
// ---------------------------------------------------------------------------------------------
class Buf {
  constructor(w, h) { this.w = w; this.h = h; this.d = Array.from({ length: h }, () => Array(w).fill(".")) }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? "." : this.d[y][x] }
  set(x, y, k) { x = Math.round(x); y = Math.round(y); if (k !== "." && x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y][x] = k }
  rect(x, y, w, h, k) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, k) }
  grid(x, y, g, swap = null) {
    g.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = row[i]; this.set(x + i, y + j, swap && c !== "." ? swap[c] ?? c : c) } })
    return this
  }
  // put another buffer on top; where it covers existing pixels it gets a soft inner outline
  over(src, halo = "K") {
    const { w, h } = this
    if (halo) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (src.d[y][x] === ".") continue
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (src.get(x + ax, y + ay) === "." && this.get(x + ax, y + ay) !== ".") this.set(x + ax, y + ay, halo)
        }
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (src.d[y][x] !== ".") this.d[y][x] = src.d[y][x]
    return this
  }
  outline(k = "k") {
    const add = []
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.d[y][x] !== ".") continue
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.get(x + ax, y + ay) !== ".") { add.push([x, y]); break }
    }
    for (const [x, y] of add) this.d[y][x] = k
    return this
  }
  str() { return this.d.map((r) => r.join("")).join("\n") }
}
const rows = (s) => s.trim().split("\n").map((r) => r.trim())
// hand-drawn grids must be rectangular (a short row is a typo)
function G(name, s) {
  const rs = rows(s), w = rs[0].length
  rs.forEach((r, i) => { if (r.length !== w) console.log(`!! grid ${name} row ${i}: ${r.length} wide, expected ${w}`) })
  return rs
}
// a part on its own layer: [grid, x, y, swap?]
const part = (W, H, list) => { const b = new Buf(W, H); for (const [g, x, y, sw] of list) if (g) b.grid(x, y, g, sw); return b }

const META = { px: 2.2 / 32, sprites: {} }
function register(name, cell, anchor, pivot, anims, extra = {}) {
  META.sprites[name] = { cell, anchor, pivot, anims, ...extra }
}
const emit = (name, b) => sprite(name, { w: b.w, h: b.h }, b.str())
const FRAMES = {} // pet -> [frame names], for the previews
const add = (pet, n, b) => { emit(`${pet}_${n}`, b); (FRAMES[pet] ||= []).push(n) }

// =============================================================================================
// MANGO – the ginger cat from the house: ginger with darker tabby stripes, a striped forehead, cream
// muzzle, bib and paws, cream tail tip, gold eyes, pink ears and nose. Big head, small body.
// (own keys are Greek letters so they never clash with the other pets' palette)
// =============================================================================================
pal({
  "φ": "#f6cd8c", // ginger highlight (warm, towards yellow)
  "π": "#ea8d80", // pink: ears, nose
  "σ": "#d4a987", // cream deep shadow (towards rose)
  "ω": "#f2852c", // claw-slash edge (reads on snow)
  "τ": "#ffe9a0", // claw-slash glow
})
const CAT = { W: 42, H: 24, GY: 21 }
const CAT_HEAD = G("CAT_HEAD", `
..p.....p.
.pπp...pπP
.pvpPpPppP
pvφppPpppP
vppxeppxeP
PppYeMMYeP
PPpMMMπMMP
.PσmMMmMσ.`)
// hunting: ears swung back and low, pupils blown wide
const CAT_HEAD_WIDE = G("CAT_HEAD_WIDE", `
..........
pp.....pP.
pπppPpPpπP
pvφppPpppP
vpYxepYxeP
PpYeeMYeeP
PPpMMMπMMP
.PσmMMmMσ.`)
const CAT_BODY = G("CAT_BODY", `
..vvvvvvvv......
.vφvPvvPvvPpp...
vvpPppPppPppMM..
pppPppPppPpMMMM.
PpppppppppmMMMm.
PPppPQQQQpmMMσ..
.pppPQ....ppPQ..
..ppPQ....ppPQ..
..ppPQ....ppPQ..
..MMmσ....MMmσ..`)
// the wind-up, drawn as ONE piece (tail, haunch, body, forelegs): low on the ground, rump up, forelegs
// flat out under the chin. The legs are separated from the body by shading only, never by an outline.
const CAT_CROUCH = G("CAT_CROUCH", `
......vvvvv....................
.....vφvPvvvv..................
....vvpPppPvvPv................
....vpPppPppPvvvv..............
....ppPppPpPppPpp..............
....PppPpppPppPpP..............
....PpPppppPpPppP..............
....PppppppPppppP..............
....PppppppPppppP..............
.M..PpppppPPpppppm.............
.MpPPpppppQQQQPpppppppppppMMM..
....MMMmσ.....QQPPPPPPPPPPPmmm.`)
// the pounce, ONE piece too: stretched out in the air and climbing to the right, tail streaming, hind
// legs trailing back, near foreleg reaching past the nose with its claws out, far foreleg in shadow below
const CAT_POUNCE = G("CAT_POUNCE", `
.................vvv...............
.MM...........vvφvPp...............
.Mpp.......vvvPvpPpP...........MMx.
..pPpp..vvvPppPppPpP..........pMMMx
....ppvvPppPppPppPppP........pppm..
.....PppPppPppPpppppPpppppppppp....
....pppppPPPQQQPppmMMmQPP..........
...ppppppP......QPmmσQQPPPP........
..pppppPQQQ..............QPmm......
.MMpP...QQQ........................
.......QQQ.........................
......mmQ..........................`)
const CAT_TAILS = {
  up: G("CAT_TAIL_UP", `
.MM..
MMp..
pp...
Pp...
pv...
Pp...
.pp..
.Ppp.
..ppp`),
  flick: G("CAT_TAIL_FLICK", `
..MM.
..pM.
.pp..
Pp...
pv...
Pp...
.pp..
.Ppp.
..ppp`),
}
// the swipe: one crescent smear ahead of the paw, white core, hot edge (so it reads on snow too)
const CAT_CLAW = G("CAT_CLAW", `
ωω.......
.ωωω.....
..ωxωω...
...ωxxω..
....xxxω.
....τxxωω
.....xxxω
.....xxxω
.....xxxω
....τxxωω
....xxxω.
...ωxxω..
..ωxωω...
.ωωω.....
ωω.......`)
// the trot: the body without its legs (the top of CAT_BODY, belly shadow closed), and the legs as gait parts
const CAT_TORSO = G("CAT_TORSO", `
..vvvvvvvv......
.vφvPvvPvvPpp...
vvpPppPppPppMM..
pppPppPppPpMMMM.
PpppppppppmMMMm.
PPppPQQQQpmMMσ..`)
// gait legs: [grid, y relative to the ground line]; the far ones are the same in shadow, 1 px thinner
const CAT_GAIT = {
  st: [G("CAT_LEG", `
ppPQ
ppPQ
ppPQ
MMmσ`), -3],
  long: [G("CAT_LEG_LONG", `
ppPQ
ppPQ
ppPQ
ppPQ
MMmσ`), -4],
  fwd: [G("CAT_LEG_FWD", `
ppPQ..
.ppPQ.
..ppPQ
..MMmσ`), -3],
  back: [G("CAT_LEG_BACK", `
..ppPQ
.ppPQ.
ppPQ..
MMmσ..`), -3],
  up: [G("CAT_LEG_UP", `
ppPQ.
.ppPQ
.MMmσ`), -4],
}
const CAT_FAR = { p: "P", P: "Q", Q: ".", M: "m", m: "σ", "σ": "." }
function drawCat(s) {
  const { W, H } = CAT
  const { body = CAT_BODY, bx = 5, by = 12, head = CAT_HEAD, hx = 14, hy = 6, tail = "up", tx = 2, ty = 6, halo = "K", claws } = s
  // halo: the soft inner line where one part overlaps another (null on the one-piece attack frames)
  const b = new Buf(W, H)
  b.over(part(W, H, [[CAT_TAILS[tail], tx, ty]]), null)
  b.over(part(W, H, [[body, bx, by]]), halo)
  if (s.legs) {
    // legs = [near hind, near fore, far hind, far fore], each [gait key, dx]; no halo: shading alone separates them
    const leg = ([k, dx = 0], x, far) => [CAT_GAIT[k][0], x + dx, CAT.GY + CAT_GAIT[k][1], far ? CAT_FAR : null]
    const [nh, nf, fh, ff] = s.legs
    b.over(part(W, H, [leg(fh, bx + 4, 1), leg(ff, bx + 11, 1)]), null)
    b.over(part(W, H, [leg(nh, bx + 2), leg(nf, bx + 10)]), null)
  }
  b.over(part(W, H, [[head, hx, hy]]), halo)
  b.outline("k")
  // the claw marks are light: drawn after the outline so they stay clean
  if (claws) for (const [x, y] of claws) b.grid(x, y, CAT_CLAW)
  return b
}
const CAT_POSES = {
  idle_0: {},
  idle_1: { hy: 7, tail: "flick" },
  // wind-up: down on its haunches, rump up, ears back, eyes wide, the tail low and twitching
  act_0: { body: CAT_CROUCH, bx: 0, by: 10, head: CAT_HEAD_WIDE, hx: 17, hy: 12, tail: null, halo: null },
  // the pounce: airborne and stretched, near paw slashing forward, the claw-slash arc ahead of it
  act_1: { body: CAT_POUNCE, bx: 0, by: 8, head: CAT_HEAD_WIDE, hx: 20, hy: 5, tail: null, halo: null, claws: [[32, 1]] },
  // the trot: diagonal pairs swing together; on the passing frames the body comes up 1 px, the swinging
  // paws are off the ground and the tail tip sways
  walk_0: { body: CAT_TORSO, legs: [["back", -2], ["fwd"], ["fwd"], ["back", -2]] },
  walk_1: { body: CAT_TORSO, legs: [["up"], ["long"], ["long"], ["up"]], by: 11, hy: 5, ty: 5, tail: "flick" },
  walk_2: { body: CAT_TORSO, legs: [["fwd"], ["back", -2], ["back", -2], ["fwd"]] },
  walk_3: { body: CAT_TORSO, legs: [["long"], ["up"], ["up"], ["long"]], by: 11, hy: 5, ty: 5, tail: "flick" },
}
for (const [n, s] of Object.entries(CAT_POSES)) add("cat", n, drawCat(s))
// anchor under the standing cat (the cell is wider on the right for the pounce and its claw marks)
register("cat", [CAT.W, CAT.H], [14, CAT.GY + 2], [14, CAT.H / 2], {
  walk: { frames: ["walk_0", "walk_1", "walk_2", "walk_3"], ms: [110, 110, 110, 110], loop: true },
  idle: { frames: ["idle_0", "idle_1"], ms: [600, 600], loop: true },
  act: { frames: ["act_0", "act_1"], ms: [220, 260], loop: false },
})

// =============================================================================================
// BRUNO – a red smooth-coat dachshund: long low body, short legs, deep chest, long snout, big
// floppy ear, a bright eye, the hero's red scarf as a bandana with a little gold tag.
// =============================================================================================
pal({
  "α": "#5e2028", // coat deep shadow (towards plum)
  "β": "#8c3622", // coat shadow
  "γ": "#b5552a", // coat base (chestnut red)
  "δ": "#d37c3c", // coat light
  "ε": "#f0aa62", // coat shine
  "ι": "#f08a94", // tongue
  "η": "#fbe9a6", // tag shine
  "μ": "#4a3424", // dirt dark
  "ρ": "#7cc8f4", // bandana: light sky blue, clear against the red coat
  "ς": "#3f8fd0", // bandana shadow
})
const DOG = { W: 46, H: 24, GY: 21, AX: 18 } // W: room on the right for the bite lunge; AX: the anchor stays under the standing dog
const DOG_HEAD = G("DOG_HEAD", `
....δεεδδ......
...δεεεδδδ.....
..βδεδδδδδδ....
.ββγδδxeδδδδ...
βββαδδeeγδεεδee
βγββαγγγγδδδδδe
βγγβαγγγαγγγγγ.
βγγβαγγγγαααα..
ββγβα.βγγγγ....
.βββα..........
..αα...........`)
// panting: mouth open, tongue out
const DOG_HEAD_PANT = G("DOG_HEAD_PANT", `
....δεεδδ......
...δεεεδδδ.....
..βδεδδδδδδ....
.ββγδδxeδδδδ...
βββαδδeeγδεεδee
βγββαγγγγδδδδδe
βγγβαγγγαγγγγγ.
βγγβαγγγγαααα..
ββγβα.βγαιιγ...
.βββα..βγιι....
..αα...........`)
// nose to the ground, ear flopping forward
const DOG_HEAD_DOWN = G("DOG_HEAD_DOWN", `
...δεεδδ......
..δεεεδδδ.....
.βδεδδδδδδ....
ββγδδxeδδδδ...
βββαδeeγδεδδ..
βγββαγγγγδδδδ.
βγγβαγγγγγδδee
βγγβα.αγγγγγee
ββγβα...αααα..
.βββ..........`)
// the play-bow: rump in the air, chest on the ground
const DOG_BODY_DIG = G("DOG_BODY_DIG", `
..δδδδδ...............
.δεεεεδδδ.............
δεεδδγγδδδδ...........
δδγγγγγγγγδδδ.........
γγγγγγγγγγγγγδδδ......
γγγγγγγγγγγγγγγγδδδ...
γγγγγγγγγγγγγγγγγγγδδ.
βγγγγγγγγγγγγγγγγγγγγδ
.βββγγγγγγγγγγγγγγγγγγ
....ββββββγγγγγγγγγγγβ
..........ααβββγγγγββ.`)
const DOG_LEG_LONG = G("DOG_LEG_LONG", `
γγ.
γγ.
γγ.
γδδ`)
const DOG_LEG_LONG_FAR = G("DOG_LEG_LONG_FAR", `
ββ.
ββ.
ββ.
ββα`)
const DOG_PAW = G("DOG_PAW", `
γγδεε
.βγδδ`)
const DOG_PAW_FAR = G("DOG_PAW_FAR", `
ββββγ`)
const DOG_CLOD = G("DOG_CLOD", `
Uu
uμ`)
const DOG_CLOD_BIG = G("DOG_CLOD_BIG", `
.Uu
Uuμ
.μ.`)
const DOG_MOUND = G("DOG_MOUND", `
..Uu.
.Uuuμ`)
const DOG_BODY = G("DOG_BODY", `
................δδδδ..
..δδδδδδδδδδδδδδδδδδδ.
.δεεεεδδδδδδδδδεεδδδγγ
δεεδδγγγγγγγγγδδδγγγγγ
δδγγγγγγγγγγγγγγγγγγγγ
γγγγγγγγγγγγγγγγγγγγγβ
γγγγγγγββββββγγγγγγγββ
.ββββββααααααβγγγγββα.`)
const DOG_LEG = G("DOG_LEG", `
γγ.
γγ.
γδδ`)
const DOG_LEG_FAR = G("DOG_LEG_FAR", `
ββ.
ββ.
ββα`)
const DOG_BANDANA = G("DOG_BANDANA", `
ςρρρρ.
ςςρρρρ
.ςρρς.
..ςρ..
..yη..`)
const DOG_TAILS = {
  up: G("DOG_TAIL_UP", `
δ...
γδ..
.γδ.
..γγ`),
  wag: G("DOG_TAIL_WAG", `
..δ.
..γ.
..γδ
..γγ`),
}
// trotting: the ear tip swings forward as the body comes up
const DOG_HEAD_FLAP = G("DOG_HEAD_FLAP", `
....δεεδδ......
...δεεεδδδ.....
..βδεδδδδδδ....
.ββγδδxeδδδδ...
βββαδδeeγδεεδee
βγββαγγγγδδδδδe
βγγβαγγγαγγγγγ.
βγγβαγγγγαααα..
ββγβα.βγγγγ....
..βββα.........
...αα..........`)
// the bite, jaws wide: ear streaming back, nose up, upper and lower teeth, tongue (2 px wider on the left for the ear)
const DOG_HEAD_BITE = G("DOG_HEAD_BITE", `
......δεεδδ.......
.....δεεεδδδ......
....βδεδδδδδδ.....
..ββγγδδxeδδδδ.ee.
ββγγβαδδeeγδεεδδe.
.βββααγγγγγγγγγγ..
...αα.αγγγααxαx...
......βγγαιιιαα...
......βγγγαιιιxα..
.......βγγγγγγγγ..
........ββββγγβ...`)
// the bite, jaws snapped shut: ear still back, teeth clenched along the mouth line
const DOG_HEAD_SNAP = G("DOG_HEAD_SNAP", `
......δεεδδ......
.....δεεεδδδ.....
....βδεδδδδδδ....
..ββγγδδxeδδδδ...
ββγγβαδδeeγδεεδee
.βββααγγγγγδδδδδe
...αα.γγγαγγγγγγ.
......γγγγxαxαx..
......βγγγγγγγ...
.......βββγγ.....`)
// gait legs: [grid, y relative to the ground line]; the far ones are the same in shadow
const DOG_GAIT = {
  st: [DOG_LEG, -2],
  long: [DOG_LEG_LONG, -3],
  fwd: [G("DOG_LEG_FWD", `
γγ..
.γγ.
.γδδ`), -2],
  back: [G("DOG_LEG_BACK", `
.γγ
γγ.
γδδ`), -2],
  up: [G("DOG_LEG_UP", `
γγ.
.γδ`), -3],
}
const DOG_FAR = { "γ": "β", "δ": "α" }
function drawDog(s) {
  const { W, H, GY } = DOG
  const { bx = 4, by = 11, head = DOG_HEAD, hx = 19, hy = 3, tail = "up" } = s
  const b = new Buf(W, H)
  if (s.dig) {
    const [np, fp] = s.dig // x of the near / far forepaw
    b.over(part(W, H, [[DOG_LEG_LONG_FAR, bx + 4, GY - 3]]), null)
    b.over(part(W, H, [[DOG_TAILS[tail], bx - 2, by - 3]]), null)
    b.over(part(W, H, [[DOG_BODY_DIG, bx, by]]), "K")
    b.over(part(W, H, [[DOG_LEG_LONG, bx + 1, GY - 3]]), "K")
    b.over(part(W, H, [[DOG_BANDANA, hx + 2, hy + 5]]), "K")
    b.over(part(W, H, [[head, hx, hy]]), "K")
    b.over(part(W, H, [[DOG_PAW_FAR, fp, GY - 1]]), "K")
    b.over(part(W, H, [[DOG_PAW, np, GY - 1]]), "K")
    b.over(part(W, H, [[DOG_MOUND, 30, GY - 1]]), "K")
    b.outline("k")
    // the dirt is not outlined: loose clods and crumbs
    for (const [x, y, big] of s.clods || []) b.grid(x, y, big ? DOG_CLOD_BIG : DOG_CLOD)
    for (const [x, y, k] of s.specks || []) b.set(x, y, k || "u")
    return b
  }
  if (s.legs) {
    // walk / bite: legs = [near hind, near fore, far hind, far fore], each [gait key, dx]
    const leg = ([k, dx = 0], x, far) => [DOG_GAIT[k][0], x + dx, GY + DOG_GAIT[k][1], far ? DOG_FAR : null]
    const [nh, nf, fh, ff] = s.legs, [bnx, bny] = s.bn || [3, 9]
    b.over(part(W, H, [leg(fh, bx + 4, 1), leg(ff, bx + 18, 1)]), null)
    b.over(part(W, H, [[DOG_TAILS[tail], bx - 3, by - 2]]), null)
    b.over(part(W, H, [[DOG_BODY, bx, by]]), "K")
    b.over(part(W, H, [leg(nh, bx + 1), leg(nf, bx + 15)]), "K")
    b.over(part(W, H, [[DOG_BANDANA, hx + bnx, hy + bny]]), "K")
    b.over(part(W, H, [[head, hx, hy]]), "K")
    b.outline("k")
    for (const [x, y, k] of s.marks || []) b.set(x, y, k || "x") // the snap flash: light, not outlined
    return b
  }
  b.over(part(W, H, [[DOG_LEG_FAR, bx + 4, GY - 2], [DOG_LEG_FAR, bx + 18, GY - 2]]), null)
  b.over(part(W, H, [[DOG_TAILS[tail], bx - 3, by - 2]]), null)
  b.over(part(W, H, [[DOG_BODY, bx, by]]), "K")
  b.over(part(W, H, [[DOG_LEG, bx + 1, GY - 2], [DOG_LEG, bx + 15, GY - 2]]), "K")
  b.over(part(W, H, [[DOG_BANDANA, hx + 3, hy + 9]]), "K")
  b.over(part(W, H, [[head, hx, hy]]), "K")
  return b.outline("k")
}
const DOG_POSES = {
  idle_0: {},
  idle_1: { tail: "wag", head: DOG_HEAD_PANT },
  // digging in a play-bow: rump up, tail going, nose in the hole, the forepaws scraping in turn and the dirt flying back
  act_0: {
    dig: [26, 23], bx: 3, by: 9, head: DOG_HEAD_DOWN, hx: 20, hy: 11, tail: "up",
    clods: [[23, 6, 1], [18, 3], [27, 8]], specks: [[21, 4, "U"], [15, 5], [14, 2, "μ"], [25, 4, "μ"], [30, 9, "U"]],
  },
  act_1: {
    dig: [23, 27], bx: 3, by: 9, head: DOG_HEAD_DOWN, hx: 20, hy: 12, tail: "wag",
    clods: [[18, 3, 1], [12, 1], [8, 4], [24, 7]], specks: [[22, 4], [16, 1, "U"], [10, 3, "μ"], [5, 7, "μ"], [6, 3, "U"], [27, 9, "U"], [14, 5]],
  },
  // the trot: diagonal pairs swing together, so the fore pair closes while the hind pair opens and back again;
  // on the passing frames the body comes up 1 px, the swinging feet are off the ground, ear tip and tail swing
  walk_0: { legs: [["back", -2], ["fwd", 2], ["fwd", 3], ["back", -1]] },
  walk_1: { legs: [["up", 2], ["long"], ["long"], ["up", 2]], by: 10, hy: 2, head: DOG_HEAD_FLAP, tail: "wag" },
  walk_2: { legs: [["fwd", 2], ["back", -2], ["back", -1], ["fwd", 3]] },
  walk_3: { legs: [["long"], ["up", 2], ["up", 2], ["long"]], by: 10, hy: 2, head: DOG_HEAD_FLAP, tail: "wag" },
  // the bite: a low lunge with the jaws wide open, then the snap (a little flash in front of the teeth)
  bite_0: { legs: [["back", -2], ["fwd", 2], ["back", -2], ["fwd", 2]], bx: 6, by: 12, head: DOG_HEAD_BITE, hx: 22, hy: 6, bn: [4, 8] },
  bite_1: {
    legs: [["back", -1], ["st", 1], ["back", -1], ["st", 1]], bx: 6, by: 11, head: DOG_HEAD_SNAP, hx: 23, hy: 4, bn: [5, 9], tail: "wag",
    marks: [[41, 9], [42, 8, "ω"], [42, 11], [43, 11, "ω"], [41, 13], [42, 14, "ω"]],
  },
}
for (const [n, s] of Object.entries(DOG_POSES)) add("dog", n, drawDog(s))
register("dog", [DOG.W, DOG.H], [DOG.AX, DOG.GY + 2], [DOG.AX, DOG.H / 2], {
  walk: { frames: ["walk_0", "walk_1", "walk_2", "walk_3"], ms: [110, 110, 110, 110], loop: true },
  bite: { frames: ["bite_0", "bite_1"], ms: [120, 220], loop: false },
  idle: { frames: ["idle_0", "idle_1", "idle_0", "idle_1"], ms: [300, 160, 160, 300], loop: true },
  act: { frames: ["act_0", "act_1", "act_0", "act_1"], ms: [110, 110, 110, 110], loop: false },
})

// =============================================================================================
// TALON – a red-tailed hawk hovering above the pets' spot: brown head and back, pale chest with a
// streaked belly band, a rusty tail fanned out behind and below it, yellow cere and feet, a dark
// hooked beak under a heavy brow. Three-quarter front, head turned screen-right; the wings beat on
// both sides (the far one in shadow), showing their pale lining on the upstroke.
// =============================================================================================
const HAWK = { W: 36, H: 30 }
const HAWK_BODY = G("HAWK_BODY", `
.....JjjH....
....JjjHHHh..
....jHHhhhhh.
....jHHHxegnn
....HHHjeegBB
....HHjwwwW.B
...hHwwwwwW..
..hHHwwwwwwW.
..hHjwwwwwwW.
..hHwwwswwsW.
..hHwswwswWW.
..hhWwswwWWf.
...hhWWWWWf..
....hfWWff...`)
// the tail fan, seen from below-behind: rusty feathers, a dark band near the end, a lighter tip
function hawkTail(b, ax, ay, R = 10.2, A0 = 24, A1 = 86) {
  const N = 4
  for (let y = 0; y <= R + 1; y++) for (let x = -R - 1; x <= 0; x++) {
    const d = Math.hypot(x, y), a = Math.atan2(y, -x) * 180 / Math.PI
    if (d > R || (d > 1.5 && (a < A0 || a > A1))) continue
    const t = (a - A0) / (A1 - A0) * N, i = Math.floor(t), fr = t - i
    let k = i < 1 ? "z" : i < 3 ? "O" : (fr > 0.55 ? "o" : "O")
    if (fr < 0.2 && d > 4 && i > 0) k = "o"
    if (d > R - 2.3) k = "o"
    if (d > R - 1.3) k = fr < 0.2 && i > 0 ? "o" : i < 3 ? "J" : "j"
    b.set(ax + x, ay + y, k)
  }
  return b
}
const HAWK_FEET = G("HAWK_FEET", `
.g..g.
gGg.gG
B.B.B.`)
// the near wing (screen-left); the far wing is the same one mirrored, in shadow
const HAWK_WINGS = [
  { x: -9, y: -4, fx: 11, fy: -4, g: G("HAWK_WING_UP", `
.h.h.h......
hHhHhHh.....
hHHHHHHh....
hjHHHHHHh...
.jjHhHhHH...
.hjjWWHhHh..
..hjWWWHHH..
...jjWWWHHh.
...hjjWWWHH.
....hjjWWWH.
.....hjjjWHH
.......hjjHH`) },
  { x: -10, y: 6, fx: 9, fy: 6, g: G("HAWK_WING_MID", `
...hjjjJJJjjH
.hjjjjjjjjjHH
hjjHHHHHHHHHH
hHHHHhHHhHHhH
hHhHhhHhhHhh.
h.h.h.hh.hh..`) },
  { x: -9, y: 7, fx: 9, fy: 7, g: G("HAWK_WING_DOWN", `
.......jJJjH
.....jjJjjHH
....jjjjHHHH
...jjjHHHHHh
..jjHHHHhHh.
.jjHHHhHHh..
.jHHhHHhh...
hHHhHhh.....
hHhhHh......
h.h.h.......`) },
]
const HAWK_FAR = { J: "j", j: "H", W: "f", w: "W" }
// the stoop: head down and forward, both wings swept up and back, the tail streaming behind, the
// legs thrust out ahead of the beak with the talons open
const HAWK_DIVE = G("HAWK_DIVE", `
..h.h.h.......h.h...............
.hHhHhHh.....hhHhh..............
.hHHHHHHh....hhHhhh.............
..hjHHHHHh....hhHhh.............
...hjjHHHHh...hhhHhh............
....hjJjHHHh...hhHhh............
.....hjJjHHHh..hhhHhh...........
.oo...hjJjjHHh..hhHhh..JjjH.....
oOOoo..hjJJjHHHhhhHhh.JjjHHHh...
oOzOOoo.hjjJjjHHHHHHHhjHHhhhhh..
hOzzOOOohHjjjjjHHHHHHHjHHHxegnn.
.hOOzzOOHHHHHHHHHHHHHHHHHjeegBB.
..hhOOzOhHHHHHHHHHwwwwHHjwwwW.B.
....hhoohhhHHHwwwwwwwwwwwwwW....
........hhhWwwwwswwswwwwwwW.....
...........fWWwwwswwswwwWW......
.............ffWWWWWWWWjj.......
.................ffffWjjgg......
......................jgGgg.gg..
........................gGgggB..
.......................gGggGB...
.......................B.gB.B...
.........................B......`)
function drawHawk(s) {
  const { W, H } = HAWK
  const b = new Buf(W, H)
  if (s.dive) { b.grid(2, 4, HAWK_DIVE); return b.outline("k") }
  const bx = 12, by = 6 + (s.bob || 0)
  const wg = HAWK_WINGS[s.wing]
  const far = wg.g.map((r) => [...r].reverse().join(""))
  b.over(part(W, H, [[far, bx + wg.fx, by + wg.fy, HAWK_FAR]]), null)
  hawkTail(b, bx + 5, by + 10)
  b.over(part(W, H, [[HAWK_BODY, bx, by]]), "h")
  b.over(part(W, H, [[HAWK_FEET, bx + 6, by + 13]]), null)
  b.over(part(W, H, [[wg.g, bx + wg.x, by + wg.y]]), "h")
  return b.outline("k")
}
const HAWK_POSES = { fly_0: { wing: 0 }, fly_1: { wing: 1, bob: 1 }, fly_2: { wing: 2, bob: 1 }, dive: { dive: true } }
for (const [n, s] of Object.entries(HAWK_POSES)) add("hawk", n, drawHawk(s))
register("hawk", [HAWK.W, HAWK.H], [HAWK.W / 2, HAWK.H / 2], [HAWK.W / 2, HAWK.H / 2], {
  fly: { frames: ["fly_0", "fly_1", "fly_2", "fly_1"], ms: [110, 90, 110, 90], loop: true },
  dive: { frames: ["dive"], ms: [200], loop: false },
})

// =============================================================================================
// TANK – a tortoise: a high domed green shell with a hand-drawn scute pattern (vertebral row on
// top, big costals round the side, a honey rim of marginals), wrinkly stub legs with pale nails,
// a round friendly head with a big eye and a little smile.
// =============================================================================================
const TORT = { W: 32, H: 22, GY: 19 } // W: room on the right for the head-up idle frame's outline
const TORT_SHELL = G("TORT_SHELL", `
......333322......
....3314433122....
...3331333212TT...
..3111111111111T..
.33134433133221TT.
.33134332132221TT.
3321333221222T1TTT
32213222T122TT1TTT
22T1222TT12TTT1TTT
111111111111111111
8818818818818I1III
.II1II1II1II1II1I.`)
const TORT_HEAD = G("TORT_HEAD", `
....7777..
...7X7777.
..7777xe77
..7777ee77
..77577776
..7665555.
..666666..
.6656.....
6665......`)
const TORT_LEG = G("TORT_LEG", `
.666
6776
6557
7X7X`)
const TORT_LEG_FAR = G("TORT_LEG_FAR", `
555
565
656`)
// the outline on the lit (top-left) edges takes the colour of what it wraps
function tortLit(b) {
  const soft = { 3: "1", 4: "1", 7: "1", X: "1" }
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    if (b.d[y][x] !== "k") continue
    const k = soft[b.get(x, y + 1)] || soft[b.get(x + 1, y)]
    if (k) b.d[y][x] = k
  }
  return b
}
function drawTort(s) {
  const { W, H, GY } = TORT
  const b = new Buf(W, H)
  if (s.shell) {
    // hidden: the shell sits on the ground, dark openings where the head and legs went in, and a
    // hard sheen running across the dome: it is braced like a shield
    const x0 = 6, y0 = GY - 11
    b.grid(x0, y0, TORT_SHELL)
    const up = { T: "2", 2: "3", 3: "4", 4: "x" }
    for (let y = 0; y < 9; y++) for (const c of [10, 11]) { const x = x0 + c - y, k = up[b.get(x, y0 + y)]; if (k) b.set(x, y0 + y, k) }
    for (const [x, y] of [[15, 8], [16, 8], [14, 9], [15, 9], [16, 9], [17, 9], [15, 10], [16, 10], [17, 10], [3, 11], [4, 11], [11, 11], [12, 11]]) b.set(x0 + x, y0 + y, "k")
    b.outline("k")
    // the glint: a four-point sparkle on the shoulder of the dome
    for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) b.set(x0 + 2 + x, y0 + 1 + y, "x")
    return b
  }
  const up = s.headUp ? 1 : 0
  // the plod: legs = [near hind, near fore, far hind, far fore], each [dx, lifted]; a lifted leg is 1 px shorter
  const [nh, nf, fh, ff] = s.legs || [[0], [0], [0], [0]]
  const near = ([dx, lift], x) => [lift ? TORT_LEG_LIFT : TORT_LEG, x + dx, GY - 3]
  // (a far leg reaching forward is 1 px taller, so it comes out from beside the neck instead of floating under the chin)
  const far = ([dx, lift], x) => dx > 0 ? [TORT_LEG_FAR_REACH, x + dx, GY - 3] : [lift ? TORT_LEG_FAR_LIFT : TORT_LEG_FAR, x + dx, GY - 2]
  b.over(part(W, H, [far(fh, 9), far(ff, 21)]), null)
  b.over(part(W, H, [[TORT_HEAD, 19 + up + (s.hx || 0), GY - 12 - up]]), null)
  b.set(2, GY - 3, "6"); b.set(2, GY - 2, "5"); b.set(3, GY - 3, "6")
  b.over(part(W, H, [[TORT_SHELL, 3, GY - 14]]), "5")
  b.over(part(W, H, [near(nh, 5), near(nf, 17)]), "K")
  return tortLit(b.outline("k"))
}
const TORT_LEG_LIFT = G("TORT_LEG_LIFT", `
6776
7X7X`)
const TORT_LEG_FAR_REACH = G("TORT_LEG_FAR_REACH", `
555
555
565
656`)
const TORT_LEG_FAR_LIFT = G("TORT_LEG_FAR_LIFT", `
555
656`)
const TORT_POSES = {
  idle_0: {}, idle_1: { headUp: true }, shell: { shell: true },
  // the plod: one leg in the air at a time (near hind, near fore, far hind, far fore), each one swinging
  // forward while the other three push back; the head nods forward as each fore leg comes down
  walk_0: { legs: [[0, 1], [-2], [0], [2]], hx: 1 },
  walk_1: { legs: [[2], [0, 1], [-2], [0]] },
  walk_2: { legs: [[0], [2], [0, 1], [-2]], hx: 1 },
  walk_3: { legs: [[-2], [0], [2], [0, 1]] },
}
for (const [n, s] of Object.entries(TORT_POSES)) add("tortoise", n, drawTort(s))
register("tortoise", [TORT.W, TORT.H], [15, TORT.GY + 2], [TORT.W / 2, TORT.H / 2], {
  walk: { frames: ["walk_0", "walk_1", "walk_2", "walk_3"], ms: [170, 170, 170, 170], loop: true },
  idle: { frames: ["idle_0", "idle_1"], ms: [700, 500], loop: true },
  shell: { frames: ["shell"], ms: [300], loop: false },
})

// =============================================================================================
// COCO – a capybara: a chunky barrel with a big blocky head, little round ears, the chill
// half-closed eye, and a small orange balanced on its head.
// =============================================================================================
const CAPY = { W: 32, H: 26, GY: 23 }
// a soft low loaf, wider than tall: sun on the rump and the back (top-left), plum shade under the belly, smooth fur
const CAPY_BODY = G("CAPY_BODY", `
....FFFFFFFFFF....
..FF+++++FFFFFFF..
.FF++FFFFFFFFFEEE.
FF+FFFFFFFFEEEEEEE
FFFFFFFEEEEEEEEEEE
FFEEEEEEEEEEEEEEEE
EEEEEEEEEEEEEEEECC
CEEEEEEEEEEEECCCCC
CCCEEEEEECCCCCCCC.
.&CCCCCCCC&&&&&...`)
// the head flows out of the body: a rounded flat-topped box, a tiny ear at the top-back, the sleepy eye high up
// under its lid, a small dark nose at the front
const CAPY_HEAD = G("CAPY_HEAD", `
.CC........
.F$FFFF....
F++++FFFFF.
F+AAeFFFFFN
FFFFFFFFENN
EFFFFFFEEEE
EEEEEEEECAE
.CEEEEECCC.
..CCCCCC...`)
// eye patches (2 rows, put over the brow + eye rows): the slow blink, and the happy closed eye of the heal
const CAPY_EYES = {
  shut: G("CAPY_EYE_SHUT", `
+++
eee`),
  calm: G("CAPY_EYE_CALM", `
+e+
eFe`),
}
const CAPY_ORANGE = G("CAPY_ORANGE", `
..lLL
.99l.
9009^
9099^
.9^^.`)
const CAPY_ORANGE_TILT = G("CAPY_ORANGE_TILT", `
.LL..
.l99.
9009^
9099^
.9^^.`)
const CAPY_LEG = G("CAPY_LEG", `
CEE
$$A`)
const CAPY_LEG_FAR = G("CAPY_LEG_FAR", `
&&
AA`)
// gait legs: [near grid, far grid, y relative to the ground line]
const CAPY_GAIT = {
  st: [CAPY_LEG, CAPY_LEG_FAR, -1],
  long: [G("CAPY_LEG_LONG", `
CEE
CEE
$$A`), G("CAPY_LEG_LONG_FAR", `
&&
&&
AA`), -2],
  fwd: [G("CAPY_LEG_FWD", `
CEE.
.$$A`), G("CAPY_LEG_FWD_FAR", `
&&.
.AA`), -1],
  back: [G("CAPY_LEG_BACK", `
.CEE
$$A.`), G("CAPY_LEG_BACK_FAR", `
.&&
AA.`), -1],
  up: [CAPY_LEG, CAPY_LEG_FAR, -2],
}
function drawCapy(s) {
  const { W, H, GY } = CAPY
  const b = new Buf(W, H)
  const bx = 4, by = GY - 11 - (s.rise || 0), hx = 16, hy = GY - 14 + (s.dip || 0)
  // the waddle: legs = [near hind, near fore, far hind, far fore], each [gait key, dx]
  const leg = ([k, dx = 0], x, far) => [CAPY_GAIT[k][far], x + dx, GY + CAPY_GAIT[k][2]]
  const [nh, nf, fh, ff] = s.legs || [["st"], ["st"], ["st"], ["st"]]
  b.over(part(W, H, [leg(fh, bx + 5, 1), leg(ff, bx + 14, 1)]), null)
  // breathing in: the back rises 1 px (the body is drawn twice, 1 px apart)
  b.over(part(W, H, [s.breathe && [CAPY_BODY, bx, by - 1], [CAPY_BODY, bx, by]].filter(Boolean)), null)
  b.over(part(W, H, [leg(nh, bx + 2, 0), leg(nf, bx + 11, 0)]), "C")
  const hd = part(W, H, [[CAPY_HEAD, hx, hy]])
  if (s.eye) hd.grid(hx + 2, hy + 2, CAPY_EYES[s.eye])
  b.over(hd, "C")
  b.over(part(W, H, [[s.tilt ? CAPY_ORANGE_TILT : CAPY_ORANGE, hx + 5, hy - 4]]), "A")
  const fill = b.d.map((r) => r.slice())
  b.outline("k")
  // selective outline: softer where the sun hits the top edge of the fur
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) if (fill[y][x] === "." && "+F".includes(fill[y + 1][x])) b.d[y][x] = "K"
  if (s.glow) {
    // the heal: a soft green rim of light around Coco, plus-shaped sparkles and motes rising off its back
    b.outline("S")
    const plus = (x, y) => { b.set(x, y, "V"); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(x + dx, y + dy, "S") }
    plus(3, 8); plus(12, 6); plus(29, 6)
    for (const [x, y, k] of [[1, 14, "Z"], [7, 9, "S"], [8, 4, "Z"], [17, 5, "Z"], [30, 19, "S"], [28, 2, "Z"], [16, 8, "S"]]) b.set(x, y, k)
  }
  return b
}
const CAPY_POSES = {
  idle_0: {}, idle_1: { eye: "shut", breathe: true, tilt: true }, act_0: { eye: "calm", breathe: true, glow: true },
  // the waddle: diagonal pairs step together; on the passing frames the loaf rocks up 1 px on the two
  // planted legs and the other two feet are off the ground. Head and orange stay where they are.
  walk_0: { legs: [["back", -2], ["fwd", 1], ["fwd", 1], ["back", -2]] },
  walk_1: { legs: [["up"], ["long"], ["long"], ["up"]], rise: 1 },
  walk_2: { legs: [["fwd", 1], ["back", -2], ["back", -2], ["fwd"]] },
  walk_3: { legs: [["long"], ["up"], ["up"], ["long"]], rise: 1 },
}
for (const [n, s] of Object.entries(CAPY_POSES)) add("capybara", n, drawCapy(s))
register("capybara", [CAPY.W, CAPY.H], [CAPY.W / 2, CAPY.GY + 2], [CAPY.W / 2, CAPY.H / 2], {
  walk: { frames: ["walk_0", "walk_1", "walk_2", "walk_3"], ms: [140, 140, 140, 140], loop: true },
  idle: { frames: ["idle_0", "idle_0", "idle_1"], ms: [900, 700, 500], loop: true },
  act: { frames: ["act_0"], ms: [600], loop: false },
})

// ---------------------------------------------------------------------------------------------
// labels for the preview sheets (art/build-pets.mjs puts them under the pets)
// ---------------------------------------------------------------------------------------------
const LABELS = ["MANGO", "BRUNO", "TALON", "TANK", "COCO", "MIRO", ...new Set(Object.values(FRAMES).flat().map((f) => f.toUpperCase()))]
for (const t of LABELS) sprite(`zz_txt_${t.toLowerCase()}`, { w: t.length * 4, h: 5 }, text(0, 0, t, "k"))

sheet("pets", ["cat_*", "dog_*", "hawk_*", "tortoise_*", "capybara_*"], { pad: 2 })
console.log("@@PETMETA" + JSON.stringify({ ...META, order: FRAMES }))
// every frame on a light ground, for a quick look while drawing
{
  const cells = { cat: CAT, dog: DOG, hawk: HAWK, tortoise: TORT, capybara: CAPY }
  const items = []; let y = 2
  for (const [pet, list] of Object.entries(FRAMES)) {
    const c = cells[pet]
    list.forEach((f, i) => items.push(stamp(`${pet}_${f}`, 2 + i * (c.W + 2), y)))
    scene(`zz_row_${pet}`, { w: list.length * (c.W + 2) + 2, h: c.H + 4, bg: "#e8f1dc" }, ...list.map((f, i) => stamp(`${pet}_${f}`, 2 + i * (c.W + 2), 2)))
    y += c.H + 2
  }
  scene("zz_all", { w: Math.max(...Object.entries(FRAMES).map(([pet, list]) => list.length * (cells[pet].W + 2))) + 2, h: y, bg: "#e8f1dc" }, ...items)
}
