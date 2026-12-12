// Red Rumble hero: a chibi boy with a big curly mop of hair, a red scarf and a cream shirt, drawn
// after docs/hero-reference-sheet.webp (palette and pixel layout sampled from the sheet at about
// 5 sheet pixels per sprite pixel). Six directions: S front, E side (the sheet's view), NE back
// three-quarter, N back, and W / NW, which are drawn facing right like E / NE and mirrored at
// runtime. They are separate frames because the weapon always stays in his LEFT hand (see DIR).
// Every frame is one 48x40 cell with the feet on the same pixel.
//
// The frames are composed in code from hand-drawn parts (heads, scarf, legs) plus fists, the weapon
// layer and smears, so one pose description per frame is enough. Build with
//   node art/build-hero.mjs
// which runs pxl on this file and writes public/sprites/hero.png + hero.json.

pal({
  k: "#30160d", // outline (dark brown, not black)
  o: "#40211a", // outline around the hair
  K: "#47261c", // soft inner outline
  D: "#45251b", d: "#583328", h: "#734435", H: "#93604b", // hair: pocket, shadow, base, light
  S: "#dca07c", s: "#f3bc97", // skin
  e: "#1e0d08", // eyes
  R: "#6f2b25", r: "#96392f", q: "#b8523f", // scarf
  C: "#cfa684", c: "#ecd0ad", w: "#f7e6cc", // shirt
  P: "#54322a", p: "#673e30", // pants (far, near)
  B: "#40221a", b: "#4f2d23", // boots (far, near)
  g: "#6f6a72", G: "#b4b8c4", L: "#f1f3f7", // steel
  y: "#d9a441", n: "#7a4a2e", // gold, grip
  x: "#ffffff", // smear core
  u: "#8fd0ee", // sweat drop (wounded idle)
  // gear (the run items he wears): steel underside / mid tone, sand cloak, fur
  m: "#3d3848", M: "#8a8d9c",
  t: "#6d4526", A: "#9a6a36", a: "#cf9c4e", z: "#f0d391", // cloak: deep fold, shadow, base, light
  F: "#cbbcab", f: "#fff8ea", // fur: shadow, light
})

const W = 48, H = 40, CX = 23, GY = 37
const HEAD_Y = 8 // first row of the head grids
const rad = (a) => (a * Math.PI) / 180
const HAIR = new Set(["h", "H", "d", "D"])

// ---------------------------------------------------------------------------------------------
// A tiny key-buffer rasteriser: layers are composed here, pxl only gets the finished grid.
// ---------------------------------------------------------------------------------------------
class Buf {
  constructor(w = W, h = H) { this.w = w; this.h = h; this.d = Array.from({ length: h }, () => Array(w).fill(".")) }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? "." : this.d[y][x] }
  set(x, y, k) { if (k !== "." && x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y][x] = k }
  rect(x, y, w, h, k) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, k) }
  grid(x, y, g, flip = false) {
    const rs = Array.isArray(g) ? g : rows(g)
    const w = Math.max(...rs.map((r) => r.length))
    rs.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) this.set(flip ? x + w - 1 - i : x + i, y + j, row[i])
    })
  }
  line(x0, y0, x1, y1, k) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1)
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1
    let err = dx - dy
    for (;;) {
      this.set(x0, y0, k)
      if (x0 === x1 && y0 === y1) break
      const e2 = 2 * err
      if (e2 > -dy) { err -= dy; x0 += sx }
      if (e2 < dx) { err += dx; y0 += sy }
    }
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
  // one-pixel outline; around the hair it takes the hair's own dark brown (hairKey)
  outline(k = "k", hairKey = null) {
    const add = []
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.d[y][x] !== ".") continue
      let n = 0, hair = 0
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const v = this.get(x + ax, y + ay)
        if (v === ".") continue
        n++
        if (HAIR.has(v)) hair++
      }
      if (n) add.push([x, y, hairKey && hair === n ? hairKey : k])
    }
    for (const [x, y, c] of add) this.d[y][x] = c
    return this
  }
  // lowest opaque row
  bottom() { for (let y = this.h - 1; y >= 0; y--) if (this.d[y].some((k) => k !== ".")) return y; return -1 }
  str() { return this.d.map((r) => r.join("")).join("\n") }
}
const layer = (fn) => { const b = new Buf(); fn(b); return b }
const rows = (str) => str.trim().split("\n").map((r) => r.trim())
// hand-drawn grids must be rectangular (a short row is a typo)
function G(name, str, w) {
  const rs = rows(str)
  rs.forEach((r, i) => { if (r.length !== w) console.log(`!! grid ${name} row ${i}: ${r.length} wide, expected ${w}`) })
  return rs
}

// ---------------------------------------------------------------------------------------------
// Hand-drawn parts
// ---------------------------------------------------------------------------------------------
// Heads: a round mop made of curl clumps. Base brown, dark only in the pockets between clumps,
// one or two light pixels on top of a clump. Rows start at y = HEAD_Y.
// side head (the sheet's view): he looks right, both eyes show, hair wraps both sides of the face
const HEAD_E = G("HEAD_E", `
..........hHh.........
....hh...hhhhh...h....
....hHhdhhhhhhhdhHh...
....hhhhhhHhhhhhhhh...
...hhhhhhhhhhhhhhhh...
..hHhhhhhhhhhhhhhh....
.hhhhhhhhhhhhhhhhhh...
.hhhhhhhhhhhhhhhhhhh..
...hhhhhhhddhhddhhdd..
..hhhhhhddhhhddhdddd..
.hhhhhhhhddssddssddd..
.ddhhdddhdsssdsssdd...
.dddddDdddssesses.....
..ddddDddsssesses.....
..dddssDSsssesses.....
....dsssssssssssS.....
.....SSsssssssss......
........SSsssss.......`, 22)
// front head: a fringe of two fat curl clumps down to the eyes
const HEAD_S = G("HEAD_S", `
.........hHh.........
....hh..hhhhh..hh....
...hHhdhhhhhhhdhHh...
...hhhhhhhHhhhhhhh...
..hhhhhhhhhhhhhhhhh..
.hHhhhhhhhhhhhhhhhhh.
.hhhhhhhhhhhhhhhhhhh.
.hhhhhhhhhhhhhhhhhhh.
..ddhhhhhhhhhhhhhdd..
.hhhhhddhhhhhddhhhhh.
.hhhhddddhshddddhhhh.
.hhhDddddsssddddDhhh.
.ddddDssesssessDdddd.
..dddDssesssessDddd..
..ddDsssesssesssDdd..
...dSsssssssssssSd...
.....SsssssssssS.....
.......SsssssS.......`, 21)
// back head: all hair; the pockets between the curl clumps are small dark wedges
const HEAD_N = G("HEAD_N", `
.........hHh.........
....hh..hhhhh..hh....
...hHhdhhhhhhhdhHh...
...hhhhhhhHhhhhhhh...
..hhhhhhhhhhhhhhhhh..
.hHhhhhhhhhhhhhhhhhh.
.hhhdhhhdhhhhhhhhhhh.
.hhhhdddhhhHhhhhhhhh.
..ddhhhhhhhhhhhhhdd..
.hhhhhhhhhhdhhhhdhhh.
.hHhhhhhhhhhddddhhhh.
.hhhhhhhhhhhhhhhhhHh.
.ddddddhhhhhhhdddddd.
..ddddddddddDdddDdd..
..dddddddddddDDDddd..
...ddddddddddddddd...
....dddddd.dddddd....
......ddd...ddd......`, 21)
// back three-quarter head: he looks away and to the right; a sliver of cheek and one eye show
const HEAD_NE = G("HEAD_NE", `
..........hHh.........
....hh...hhhhh...h....
....hHhdhhhhhhhdhHh...
....hhhhhhHhhhhhhhh...
...hhhhhhhhhhhhhhhh...
..hHhhhhhhhhhhhhhhh...
.hhhhdhhhdhhhhhhhhhh..
.hhhhhdddhhHhhhhhhhh..
...ddhhhhhhhhhhhhhhh..
..hhhhhhhhhhdhhhhdhh..
.hHhhhhhhhhhhddddhhh..
.hhhhhhhhhhhhhhhhhh...
.ddddddhhhhhhhhse.....
..dddddddddhhhDse.....
..dddddddDdddDsss.....
....ddddddDDDdsS......
.....dddddddddS.......
.......ddd.ddd........`, 22)

// eye patches the runtime draws over the baked neutral face. Each patch is cut out of the
// head grid (so it always matches) and then edited: [x, y, key] relative to the patch.
function faces(dir, head, x0, y0, w, h, table) {
  for (const [name, edits] of Object.entries(table)) {
    const g = []
    for (let j = 0; j < h; j++) g.push(head[y0 + j].slice(x0, x0 + w).replace(/\./g, "s").split(""))
    for (const [x, y, k] of edits) if (g[y] && x >= 0 && x < w) g[y][x] = k
    sprite(`face_${dir}_${name}`, g.map((r) => r.join("")).join("\n"))
  }
  return [x0, y0]
}
// eyes are 3 tall (patch rows 1-3); L and R list the patch columns of the left and right eye.
// He has NO eyebrows and no mouth: an expression only changes the shape of the eyes.
function eyeTable(L, R) {
  const l = L[0], r = R[0], lo = l - 1, ro = r + 1 // the eye column and the free column on its outer side
  const clear = [1, 2, 3].flatMap((y) => [[lo, y, "s"], [l, y, "s"], [r, y, "s"], [ro, y, "s"]])
  const px = (...p) => [...clear, ...p.map(([x, y]) => [x, y, "e"])]
  const t = r - l < 4 ? 1 : 0 // eyes close together (side view): the two arcs of ^ ^ move apart
  return {
    neutral: [],
    blink: px([lo, 3], [l, 3], [r, 3], [ro, 3]),                                   // closed: _ _
    happy: px([lo - t, 2], [l - t, 1], [l + 1 - t, 2], [r - 1 + t, 2], [r + t, 1], [ro + t, 2]), // ^ ^
    angry: px([lo, 2], [lo, 3], [l, 3], [ro, 2], [ro, 3], [r, 3]),                 // wedges, low towards the nose
    determined: px([l, 2], [l, 3], [r, 2], [r, 3]),                                // squashed, 2 tall
    surprised: px([l, 2], [r, 2]),                                                 // shrunk to dots
    sad: px([l, 2], [lo, 3], [l, 3], [r, 2], [r, 3], [ro, 3]),                     // wedges, drooping outwards
    hurt: px([lo, 1], [l, 2], [lo, 3], [ro, 1], [r, 2], [ro, 3]),                  // > <
  }
}
const FACE_AT = {
  S: faces("S", HEAD_S, 6, 11, 9, 6, eyeTable([2], [6])),
  E: faces("E", HEAD_E, 10, 11, 7, 6, eyeTable([2], [5])),
  NE: faces("NE", HEAD_NE, 14, 11, 3, 4, {
    // one eye, 2 tall (patch rows 1-2): it can only shrink, close or open up
    neutral: [], blink: [[2, 1, "s"]], happy: [[2, 2, "s"]], angry: [[2, 1, "s"]], determined: [[2, 1, "s"]],
    surprised: [[2, 2, "s"]], sad: [[2, 1, "s"]], hurt: [[2, 1, "s"]],
  }),
}

// Scarf. Side view: wrapped round the neck, the tail flies out behind him (screen left).
// Grids start at x = 11, y = 25. 0-2 = idle flutter, 3-4 = streaming (run, lunges).
const SCARF_E = [`
..................
....rrrRrrrrRRRRRR
...qrrrrRrrrrrrrr.
...rrrR...Rrrrrrr.
....rR............`, `
..qrr.............
..rrrrrRrrrrRRRRRR
...rrrrrRrrrrrrrr.
....rR....Rrrrrrr.
..................`, `
..................
.....rrRrrrrRRRRRR
...rrrrrRrrrrrrrr.
..qrrrR...Rrrrrrr.
..rrR.............`, `
qrr...............
rrrrrrrRrrrrRRRRRR
.rrrrrrrRrrrrrrrr.
...rr.....Rrrrrrr.
..................`, `
..................
.rrrrrrRrrrrRRRRRR
qrrrrrrrRrrrrrrrr.
rrr.......Rrrrrrr.
..................`, `
..................
.........rrrRRRRRR
.........qrrrrrrr.
..........Rrrrrrr.
..................`].map((g, i) => G("SCARF_E" + i, g, 18))
// front / back: the wrap, and a tail that peeks out at one side
const WRAP = G("WRAP", `
.rrrrrrrrr.
rqrrrrrrrrR
.RRrrrrRRR.`, 11)
const TAILS = [`
..rr.
.rrR.
.rR..
.....`, `
.rr..
rrR..
.....
.....`, `
..rr.
..rR.
.rrR.
.rR..`].map((g, i) => G("TAIL" + i, g, 5))

// front / back legs: [left boot lift, right boot lift]
function legsFront(b, liftL = 0, liftR = 0) {
  const leg = (x, lift, far) => {
    const by = 36 - Math.min(3, lift), n = Math.max(0, by - 34) // a lifted boot comes up under the shirt
    b.rect(x, 34, 3, n, far ? "P" : "p")
    b.rect(x - (far ? 0 : 1), by, 4, 2, far ? "B" : "b")
  }
  b.rect(20, 33, 7, 1, "p")
  leg(20, liftL, false)
  leg(24, liftR, true)
}

// sitting, seen from the front: the thighs come at the camera (a wide block), the shins hang down
function sitFront(b) {
  b.rect(19, 33, 9, 2, "p"); b.rect(24, 33, 4, 2, "P")
  b.rect(20, 35, 2, 1, "p"); b.rect(25, 35, 2, 1, "P")
  b.rect(19, 36, 4, 2, "b"); b.rect(24, 36, 4, 2, "B")
}

// side legs: hand-drawn sets, x = 16, y = 33. Near leg p/b, far leg P/B.
const LEGS_E = {
  stand: `
....ppppppp.....
...PPPP.pppp....
...PPP..pppp....
...BBB..bbbb....
...BBBB..bbbb...`,
  walkA: `
....ppppppp.....
...PPPPppppp....
..PPPP...pppp...
.BBBB.....bbbb..
.BBBB.....bbbbb.`,
  walkB: `
....ppppppp.....
...ppppPPPPP....
..pppp...PPPP...
.bbbb.....BBBB..
.bbbb.....BBBBB.`,
  lunge: `
...ppppppppp....
..PPPPP.ppppp...
.PPPP.....pppp..
BBBB.......bbbb.
BBBB.......bbbbb`,
  tuck: `
....ppppppp.....
...PPPP.pppp....
...BBBB.bbbb....
................
................`,
  // sitting on a stool: thighs forward, shins hanging down (the runtime lifts him onto the seat)
  sit: `
....pppppppp....
....ppppppppp...
........PPppp...
........BBbbb...
........BBBbbbb.`,
}
for (const [k, v] of Object.entries(LEGS_E)) LEGS_E[k] = G("LEGS_" + k, v, 16)

// The walk (8 frames) and the run (6 frames): ONE leg drawn through a whole stride (rows 34-37
// under the hip row). Frame i shows the near leg at phase i over the far leg half a cycle later, so
// the two steps are the same drawing. His legs are short, so the strides are exaggerated: a wide
// split on contact, and the swinging boot comes well off the ground in front of the planted leg.
// walk: 0 contact (heel down, toe up)  1 down (flat, weight on it)  2 passing (leg upright)
//       3 heel peels off  4 toe-off  5 boot kicked up behind  6 knee forward, boot in the air  7 reach
const WALK_LEG = [`
.......pppp.....
.........pppp...
...........bbbb.
...........bbb..`, `
.......pppp.....
........pppp....
........bbbb....
........bbbbb...`, `
.....pppp.......
.....pppp.......
.....bbbb.......
.....bbbbb......`, `
....pppp........
..pppp..........
..bbb...........
...bbbb.........`, `
....ppp.........
...pppp.........
.bbb............
...bb...........`, `
.bb..pppp.......
.bbbpppp........
................
................`, `
......ppppp.....
.......pppbb....
.........bbbb...
................`, `
.......pppp.....
.........pppbbb.
...........bbbb.
................`].map((g, i) => G("WALK_LEG" + i, g, 16))
// run: 0 contact  1 support (body low)  2 push-off  3 trailing, boot up behind  4 knee drive  5 reach
const RUN_LEG = [`
.......pppp.....
........pppp....
.........bbbb...
.........bbbbb..`, `
.....pppp.......
.....pppp.......
....bbbb........
....bbbbb.......`, `
...pppp.........
..pppp..........
.bbb............
..bb............`, `
.bbppppp........
.bb.............
................
................`, `
......pppppp....
........bbbb....
................
................`, `
.......ppppp....
.........pppbb..
............bbbb
................`].map((g, i) => G("RUN_LEG" + i, g, 16))
const WALK_N = WALK_LEG.length, RUN_N = RUN_LEG.length
function strideLegs(prefix, set) {
  const n = set.length
  for (let i = 0; i < n; i++) {
    const b = new Buf(16, 5)
    b.rect(4, 0, 7, 1, "p")
    b.grid(-1, 1, set[(i + n / 2) % n].map((r) => r.replace(/p/g, "P").replace(/b/g, "B")))
    b.grid(0, 1, set[i])
    LEGS_E[prefix + i] = b.d.map((r) => r.join(""))
  }
}
strideLegs("w", WALK_LEG)
strideLegs("r", RUN_LEG)


// ---------------------------------------------------------------------------------------------
// Arms: a short cream sleeve from the shoulder and a big 3x3 fist. (hx, hy) is the top-left of
// the 2x2 block the weapon grip sits in; the fist is drawn around it.
// ---------------------------------------------------------------------------------------------
function arm(b, sx, sy, hx, hy, cuff = false, hi = "c", lo = "C") {
  const steep = Math.abs(hy - sy) >= Math.abs(hx - sx)
  b.line(sx, sy, hx, hy, hi)
  if (steep) b.line(sx + 1, sy, hx + 1, hy, lo)
  else b.line(sx, sy + 1, hx, hy + 1, lo)
  if (cuff) {
    // the arm on the far side of the weapon, as on the sheet: a fat cream sleeve, the fist under it
    b.rect(hx - 2, hy - 2, 4, 3, "c")
    b.rect(hx - 2, hy - 2, 1, 3, "C")
    b.rect(hx - 2, hy + 1, 4, 1, "s")
    b.set(hx + 1, hy + 1, "S")
    return
  }
  b.rect(hx - 1, hy - 1, 3, 3, "s")
  b.set(hx + 1, hy + 1, "S")
  b.set(hx, hy + 1, "S")
}
// ---------------------------------------------------------------------------------------------
// Weapons: a separate layer. Each weapon is drawn once pointing right (hand = the 2x2 block at
// (ax, ay)) and turned in code into eight directions; the runtime draws weapon_<id>_<angle> at
// the hand position stored with every body frame. The sword also has a hand-drawn diagonal.
// Angles: degrees, 0 = screen right, 90 = up.
// ---------------------------------------------------------------------------------------------
// The bow, pointing along angle a (the arrow's direction) with the grip in the hand block.
// u = px along the arrow, v = px across. string: only the string (it gets no outline: a one-pixel thread).
function bowArt(pull, arrow) {
  const k = pull / 6
  return (b, a, string) => {
    const f = [Math.cos(rad(a)), -Math.sin(rad(a))], p = [Math.sin(rad(a)), Math.cos(rad(a))]
    const P = (u, v) => [WA + 0.5 + u * f[0] + v * p[0], WA + 0.5 + u * f[1] + v * p[1]]
    const seg = (pts, key) => { for (let i = 1; i < pts.length; i++) b.line(...P(...pts[i - 1]), ...P(...pts[i]), key) }
    const tip = [-4.5 - 1.5 * k, 7.5 - 1.2 * k], nock = -4.5 - pull
    for (const sg of [-1, 1]) {
      if (string) { seg([[tip[0], sg * tip[1]], [nock, sg * 0.5]], "C"); continue }
      // a limb: straight at the grip, then bending back to the tip; the lit (upper) one is lighter
      seg([[0.5, sg * 0.5], [0.5, sg * 2.5], [-0.5 - 0.3 * k, sg * (4.5 - 0.2 * k)], [-2.5 - 0.9 * k, sg * (6.5 - 0.7 * k)], [tip[0], sg * tip[1]]], "n")
      b.set(...P(tip[0], sg * tip[1]).map(Math.round), "y")
    }
    if (string) { seg([[nock, -0.5], [nock, 0.5]], "C"); return }
    seg([[0.5, -1.5], [0.5, 1.5]], "r") // the grip binding (his scarf's red)
    if (arrow) {
      const v = 0.49, u0 = nock, u1 = nock + 14
      seg([[u0, v], [u1, v]], "c")
      seg([[u0, v], [u0 + 1.5, v]], "q")
      seg([[u1 - 1.5, v], [u1, v]], "L")
    }
  }
}
const WEAPONS = {
  sword: {
    ax: 1, ay: 1, h: rows(`
      ...y..........
      ynnyLLLLLLLLLL
      ynnyGGGGGGGGG.
      ...y..........`),
    dax: 1, day: 8, d: rows(`
      ..........LL
      .........LLG
      ........LLG.
      .......LLG..
      ......LLG...
      .....LLG....
      ..y.LLG.....
      ...yLG......
      ..nny.......
      .nn..y......
      yn..........`),
  },
  katana: {
    ax: 1, ay: 1, h: rows(`
      ....y..............
      BBBByLLLLLLLLLLLLL.
      BBBByGGGGGGGGGGGG..
      ....y..............`),
  },
  axe: {
    // haft along the axis with a gold butt cap; the head sits near the tip: a bearded blade on
    // ONE side (the side that leads a downward swing), its cutting edge light, and a short poll
    // on the back. Turned by rotation only (no mirrored diagonal), so the blade keeps its side.
    ax: 1, ay: 2, h: rows(`
      ............GG...
      ...........gGGg..
      yHHHHHHHHHHgGGgHH
      ynnnnnnnnnngGGgnn
      ...........GGGG..
      ..........GGGGGG.
      ........GGGGGGGGG
      .......LLLLLLLLLL
      ........LLLLLLLL.`),
  },
  spear: {
    // a leaf blade: widest just past the socket, then one long taper to a single-pixel point.
    // Lit facet on top, shadowed facet below, a dark ridge down the middle; a gold socket and a
    // red binding (his scarf colours) tie it to the shaft. Same length and grip as before.
    // lit: for the directions where the lit facet would end up underneath, the drawing is
    // mirrored about its own axis (or, on the diagonals, its two facets swap tones).
    ax: 6, ay: 2, lit: true, h: rows(`
      .................LL.....
      .............q..LLLLL...
      nnnnnnnnnnnnnqqyMMMMMMLx
      nnnnnnnnnnnnnrryGGGGG...
      .............R...GG.....`),
    // the diagonals are drawn by hand too (a turned leaf blade loses its point)
    dax: 4, day: 12, d: rows(`
      .................x
      ................x.
      ..............LM..
      ............LLMG..
      ...........LLMG...
      ...........LMGG...
      ...........MGG....
      .........yyy......
      .......qqqr.......
      .......qrrR.......
      ......nnn.........
      .....nnn..........
      ....nnn...........
      ...nnn............
      ..nnn.............
      .nnn..............
      nnn...............`),
  },
  // The bow family is drawn from its geometry (see bowArt): the limbs, the string and the arrow are
  // lines put straight into each of the eight directions, so they stay clean on the diagonals.
  // The hand holds the grip; the arrow direction is its "blade" direction. pull = how far the string
  // is drawn back (px): the limbs bend with it. The string hand sits `nock` px behind the grip.
  bow: { draw: bowArt(0, false), nock: 5 },       // strung, no arrow
  bownock: { draw: bowArt(0, true), nock: 5 },    // an arrow on the string
  bowhalf: { draw: bowArt(3, true), nock: 8 },    // half drawn
  bowdrawn: { draw: bowArt(6, true), nock: 11 },  // full draw
}
const WS = 44, WA = 21 // weapon sprite size and where the hand sits in it
function weaponBuf(id, a) {
  const wp = WEAPONS[id]
  const b = new Buf(WS, WS)
  a = ((Math.round(a / 45) * 45) % 360 + 360) % 360
  if (wp.draw) {
    wp.draw(b, a, false)
    b.outline("k")
    const st = new Buf(WS, WS)
    wp.draw(st, a, true)
    for (let y = 0; y < WS; y++) for (let x = 0; x < WS; x++) if (b.d[y][x] === ".") b.d[y][x] = st.d[y][x]
    return b
  }
  if (wp.d && a % 90 !== 0) {
    const g = wp.d
    for (let j = 0; j < g.length; j++) for (let i = 0; i < g[j].length; i++) {
      let dx = i - wp.dax, dy = j - wp.day      // pointing up-right
      if (a === 135 || a === 225) dx = 1 - dx
      if (a === 225 || a === 315) dy = 1 - dy
      // lit weapons keep their light facet on top when the drawing is turned upside down
      const k = wp.lit && a > 180 ? ({ L: "G", G: "L" }[g[j][i]] || g[j][i]) : g[j][i]
      b.set(WA + dx, WA + dy, k)
    }
  } else {
    // turn the right-pointing drawing about the centre of the hand (inverse mapping, no holes)
    const g = wp.h, c = Math.cos(rad(a)), sn = Math.sin(rad(a))
    for (let y = 0; y < WS; y++) for (let x = 0; x < WS; x++) {
      const xd = x + 0.5 - (WA + 1), yd = y + 0.5 - (WA + 1)
      const xs = Math.floor(xd * c - yd * sn + wp.ax + 1)
      let ys = Math.floor(xd * sn + yd * c + wp.ay + 1)
      if (wp.lit && (a === 180 || a === 270)) ys = 2 * wp.ay + 1 - ys
      if (ys >= 0 && ys < g.length && xs >= 0 && xs < g[ys].length) b.set(x, y, g[ys][xs])
    }
  }
  return b.outline("k")
}
const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315]
const WBUF = {}
for (const id of Object.keys(WEAPONS)) for (const a of ANGLES) {
  WBUF[`${id}_${a}`] = weaponBuf(id, a)
  sprite(`weapon_${id}_${a}`, { w: WS, h: WS }, WBUF[`${id}_${a}`].str())
}

// crescent smear: an arc of the blade's travel, thick in the middle. sq squashes it vertically
// (a horizontal swing seen from the game camera is a flat ellipse).
function smear(b, cx, cy, r, a0, a1, thick = 3, sq = 1) {
  const lo = Math.min(a0, a1), hi = Math.max(a0, a1)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - cx, dy = (cy - (y + 0.5)) / sq
    let a = (Math.atan2(dy, dx) * 180) / Math.PI
    while (a < lo) a += 360
    while (a >= lo + 360) a -= 360
    if (a > hi) continue
    const t = (a - lo) / (hi - lo)
    const lead = a1 > a0 ? t : 1 - t             // 1 at the leading end
    const d = Math.hypot(dx, dy)
    // keep the on-screen thickness even where the ellipse is squashed
    const wdt = (thick * Math.sin(Math.PI * Math.min(1, 0.08 + lead * 1.05)) ** 0.7) / Math.hypot(dx / d, (dy / d) * sq)
    if (d <= r && d > r - wdt) b.set(x, y, d > r - 1.3 || lead > 0.8 ? "x" : "L")
    else if (d <= r - wdt && d > r - wdt - 1 && lead > 0.3 && wdt > 1.4) b.set(x, y, "G")
  }
}


// ---------------------------------------------------------------------------------------------
// Gear: the run items he wears. Each piece is drawn into the same pose as the body (it follows the
// torso offset, the scarf variant and the K.O. tumble); the build then keeps, per frame and per
// piece, only the pixels that differ from the bare body: an overlay the runtime draws on top.
// Draw order of the overlays (GEAR): plate, cloak, furscarf, pauldrons.
// ---------------------------------------------------------------------------------------------
const GEAR = ["plate", "cloak", "furscarf", "pauldrons"]

// Iron Skin: a breastplate with a centre ridge and a gold emblem, a gold belt rim and a flared steel
// fauld over the thighs (so his outline changes too). Rows start at the first shirt row (y = 29);
// the chest is 1 px wider than the shirt on both sides, the fauld 2 px.
const PLATE = {
  // front: lit from the top left, the ridge catches the light, the right flank is in shadow
  S: G("PLATE_S", `
.MGLLGLgGm.
.GLLGGLgGm.
.GLGGyygGm.
.MGGGGLgmm.
.yyyyyyyyy.
MGLLG.GGGgm
mGGGg.MGgmm`, 11),
  // back: two plates either side of the spine, a strap across
  N: G("PLATE_N", `
.MGLGmGGGm.
.GLGGmGGgm.
.ggggmgggm.
.MGGGmGGgm.
.yyyyyyyyy.
MGLGG.GGGgm
mGGGg.MGgmm`, 11),
  // side: the chest bulges forward (screen right)
  E: G("PLATE_E", `
.mMGGLLG..
.mMGGGLLG.
.mMGGGyLG.
.mmMGGGg..
.yyyyyyy..
MGGLGGGGg.
mMGGGGggm.`, 10),
}
function plate(l, dir, tx, ty) {
  if (dir === "E" || dir === "W") l.grid(19 + tx, 29 + ty, PLATE.E)
  else l.grid(18 + tx, 29 + ty, dir === "S" ? PLATE.S : PLATE.N)
}

// Spiked Pauldrons: a big steel dome on each shoulder that sticks out well past the body: three
// spikes (two up, one out), a gold rivet, a bright top and a dark underside. Light from the top left.
const PAUL_L = G("PAUL_L", `
.L........
..L..L....
..GL.GL...
.MGLLLLGg.
LGLLGGGGgm
.GLGGGyGgm
..mmggmmm.`, 10)
const PAUL_R = G("PAUL_R", `
........L.
....L..L..
...LG.LG..
.MLLLGGGg.
MGLLGGGGgL
MGLyGGGggm
.mmmggmmm.`, 10)
// the far shoulder in the side view: it peeks out past the chest
const PAUL_FAR = G("PAUL_FAR", `
....L.
.L.L..
.GLG..
GLGGgL
GGGgm.
.mmm..`, 6)
function pauldrons(dir, tx, ty) {
  const front = new Buf(), back = new Buf()
  if (dir === "E" || dir === "W") {
    front.grid(15 + tx, 23 + ty, PAUL_L)
    back.grid(26 + tx, 24 + ty, PAUL_FAR)
  } else {
    front.grid(10 + tx, 23 + ty, PAUL_L)
    front.grid(27 + tx, 23 + ty, PAUL_R)
  }
  return { front, back }
}

// Sandstorm Cloak: a wide cape to the knees with a stand-up collar. Three drawings, all hanging
// straight: seen from the front (behind him: the shaded lining, the lit edges curl forward), from
// the back (the outside, covering him) and from the side (hanging behind his back). drape() sways
// or streams them from the collar. In the front and side views it also lies over his shoulders
// (MANTLE), so it reads as something he wears and not as a backdrop.
const CLOAK_S = G("CLOAK_S", `
......za...........aA......
.....zaaA.........aaAA.....
.....zaAA.........AAaA.....
....zaaAAAAAAAAAAAAAAaA....
...zaaAAtAAAAAAAAAtAAAaA...
...zaAAAtAAAAAAAAAtAAAaA...
..zaaAAtAAAAAAAAAAAtAAaaA..
..zaAAAtAAAAAAAAAAAtAAAaA..
..zaAAAtAAAAAAAAAAAtAAAaA..
.zaaAAtAAAAAtAAAAAAAtAAaaA.
.zaAAAtAAAAAtAAAAAAAtAAAaA.
.zaAAAtAAAAAtAAAAAAAtAAAaA.
..aAA.AAAAA.AAAAAAA.AAAa...`, 27)
const CLOAK_N = G("CLOAK_N", `
......zz...........za......
.....zzaa.........aaaA.....
.....zaaa.........aaaA.....
....zzaaaaaaaaaaaaaaaAA....
...zzaaaAaaaaaaaaaAaaaAA...
...zaaaaAaaaazaaaaAaaaaA...
..zzaaaAaaaazaaaaaaAaaaAA..
..zaaaaAaaaazaaaaaaAaaaaA..
..zaaaaAaaazaaaaaaaAaaaAA..
.zzaaaAaaaazaaaaaaaaAaaaAA.
.zaaaaAtaaazaaaaaaaaAtaaAA.
.zaaaaAtaaaaaaaaaaaaAtaaAA.
..aAA.AAaaa.aaaaaAA.AAAA...`, 27)
const CLOAK_E = G("CLOAK_E", `
...........za....
.........zaaaA...
........zaaaaaa..
.......zaaaaaaaa.
......zaaAaaaaaaa
.....zaaaAaaaaaaa
....zaaaAaaaAaaaa
....zaaaAaaaAaaaa
...zaaaAaaaaAaaaa
..zaaaaAaaaAaaaaa
..zaaaAtaaaAaaaaA
.zaaaaAtaaaAaaaAA
..aAA.AAAA.AAAA..`, 17)
// side view, streaming behind him (run, lunges): hand-drawn, x = 1, y = 25
const CLOAK_FLY = G("CLOAK_FLY", `
................zaa.
...........zzzzaaaaa
.......zzzaaaaaaaaaa
....zzaaaaaaaAAaaaaa
..zaaaaaaAAAAaaaaAaa
.zaaaaAAAAaaaaaAAaaa
zaaaAAAaaaaaAAAaaaaa
.aAAAaaaaAAAAtaaaaaa
..AA..aAAAtt...AAaaa
.......AA.........AA`, 20)
// the cloth over the shoulders, front view (left and right of the scarf) and side view (near shoulder)
const MANTLE_L = G("MANTLE_L", `
...zaa
..zaay
.zaaAA
zaa...`, 6)
const MANTLE_R = G("MANTLE_R", `
aaA...
yaAA..
aaaAA.
...aAA`, 6)
const MANTLE_E = G("MANTLE_E", `
.zaaaaA
zaaaaAA
zaaA...`, 7)
// k: how far a row slides sideways per row below the collar (cloth swinging / streaming),
// sy: vertical squash (a streaming cape is lifted), pivot (px, py) = the collar
function drape(l, g, x0, y0, px, py, k = 0, sy = 1) {
  const h = g.length, w = g[0].length
  for (let j = 0; j < h; j++) for (let i = -18; i < w + 18; i++) {
    const r = Math.round(py + (j - py) / sy)
    if (r < 0 || r >= h) continue
    const x = Math.round(i + k * (r - py))
    if (x >= 0 && x < w) l.set(x0 + i, y0 + j, g[r][x])
  }
}
// a cape filled with air: wider from the shoulders down
const billow = (g) => g.map((r, j) => { const m = r.length >> 1; return j < 4 ? r : r.slice(1, m + 1) + r[m] + r.slice(m, r.length - 1) })
// back: the cape itself. front: the mantle on the shoulders (front and side views only).
function cloak(dir, s, tx, ty) {
  const back = new Buf(), front = new Buf()
  const v = s.cape ?? s.scarf ?? 0
  if (dir === "S" || dir === "N") {
    const g = dir === "S" ? CLOAK_S : CLOAK_N, sg = dir === "S" ? 1 : -1
    if (v >= 3 && v < 5) drape(back, billow(g), 10 + tx, 24 + ty, 13, 2, sg * (v === 3 ? 0.07 : -0.07), 0.86)
    else drape(back, g, 10 + tx, 24 + ty, 13, 2, sg * [0, 0.12, -0.12][v % 3] - (s.lean || 0) * 0.08)
    if (dir === "S") { front.grid(14 + tx, 27 + ty, MANTLE_L); front.grid(27 + tx, 27 + ty, MANTLE_R) }
  } else if (dir === "E" || dir === "W") {
    const [k, sy] = [[0, 1], [0.14, 1], [-0.07, 1], [0.8, 0.64], [0.88, 0.58], [0, 1]][v] || [0, 1]
    if (v === 3 || v === 4) {
      // the far end of the cloth flaps: up on one frame, down on the next
      CLOAK_FLY.forEach((r, j) => { for (let i = 0; i < r.length; i++) back.set(1 + tx + i, 25 + ty + j - (v === 4 && i < 9 ? 1 : 0), r[i]) })
    } else drape(back, CLOAK_E, 7 + tx, 24 + ty, 12, 2, k + (s.lean || 0) * 0.1, sy)
    front.grid(16 + tx, 28 + ty, MANTLE_E)
  } else {
    const [k, sy] = [[0, 1], [0.1, 1], [-0.08, 1], [0.45, 0.85], [0.52, 0.8], [0, 1]][v] || [0, 1]
    drape(back, CLOAK_N, 9 + tx, 24 + ty, 13, 2, k, sy)
  }
  return { back, front }
}

// Thermal Scarf: the red scarf grown into a thick, puffy fur-lined wrap. Front / back are drawn by
// hand (6 px wider and 2 rows taller than the plain wrap: a fur roll under the chin, the red band,
// a fat scalloped fur hem; a heavy tail that ends in a fur ball); the side scarves are grown in code.
const FUR_WRAP = G("FUR_WRAP", `
..qqrrrrrrrrrrr..
.qrrrrrrrrrrrrRR.
rrrrRRrrrrrrRRRRR
fffffffffffffffff
.fFffFffFffFffFF.`, 17)
const FUR_TAIL = G("FUR_TAIL", `
....rr.
...rrR.
..rrrR.
.rrrRR.
.fffF..
ffffF..
.fFF...`, 7)
const FUR_SWING = [[0, 0], [-1, -1], [1, 0]]
// the red scarf keeps its shape; under it grows a fur hem (two rows under the wrap, one under the
// tail) and the tail, one column longer, ends in a fur ball
function furify(g) {
  const h = g.length, w = g[0].length
  const S = (x, y) => y >= 0 && y < h && x >= 0 && x < w && g[y][x] !== "."
  const col = (x, y) => S(x, y) || S(x, y - 1) || (x >= 9 && S(x, y - 2))
  const T = (x, y) => col(x, y) || col(x + 1, y)
  const out = []
  for (let y = 0; y < h + 2; y++) {
    let row = ""
    for (let x = -1; x < w; x++) {
      if (!T(x, y)) row += "."
      else if (x < 8 && (!T(x - 1, y) || !T(x - 2, y))) row += !T(x, y + 1) ? "F" : "f" // the ball on the tip
      else if (S(x, y)) row += g[y][x]
      else if (!S(x, y - 1) && !S(x, y - 2)) row += "f"                                   // the extra column
      else row += !T(x, y + 1) && x % 3 === 0 ? "F" : "f"                                   // the hem
    }
    out.push(row)
  }
  return out
}
const FUR_E = SCARF_E.map(furify)

// ---------------------------------------------------------------------------------------------
// One frame = one pose description
// ---------------------------------------------------------------------------------------------
const META = {
  cell: [W, H], anchor: [CX + 0.5, GY + 2], frames: {}, anims: {}, faces: {},
  weapon: { size: WS, hand: WA, ids: ["sword", "katana", "axe", "spear", "bow"], skin: "#f3bc97" },
}

// direction set-up: [shoulder x, y, default hand x, y] for the weapon arm and the other arm,
// and where the face patch goes (relative to the head grid)
// The weapon is ALWAYS in his LEFT hand. Which arm that is on screen depends on the view:
//   S  screen right         N  screen left
//   E  the leading arm on the far side of the body: the arm and the weapon go behind the body,
//      the blade points the way he faces (the reference stance, blade up-right)
//   NE the arm at screen left, on the far side: behind the body; at rest it hangs at his back
//   W  (drawn facing right, mirrored at runtime) the arm nearest the camera: drawn over the body,
//      the hand brought forward so the weapon points the way he faces
//   NW (drawn as NE, mirrored at runtime) the arm nearest the camera: drawn over the body
// far: the weapon arm and the weapon go behind the body. cuff: the empty arm is the fat sleeve
// hanging at his back. back: where the weapon hand rests when it hangs at his back (NE only).
const DIR = {
  S: { head: HEAD_S, sword: [26, 30, 28, 31], off: [20, 30, 18, 31], face: FACE_AT.S, xe: [7, 13, 13] },
  N: { head: HEAD_N, sword: [20, 30, 18, 31], off: [26, 30, 28, 31], face: null },
  E: { head: HEAD_E, torso: "E", sword: [25, 30, 30, 30], off: [21, 30, 19, 31], face: FACE_AT.E, side: true, far: true, cuff: true, xe: [13, null, 12] },
  W: { head: HEAD_E, torso: "E", sword: [23, 30, 30, 30], near: true, off: [26, 30, 28, 31], face: FACE_AT.E, side: true, xe: [13, null, 12] },
  NE: { head: HEAD_NE, torso: "NE", sword: [20, 30, 30, 30], back: [15, 31], off: [26, 30, 28, 31], face: FACE_AT.NE, side: true, far: true },
  NW: { head: HEAD_NE, torso: "NE", sword: [26, 30, 30, 30], off: [20, 30, 17, 31], face: FACE_AT.NE, side: true, cuff: true },
}

const STEP = { 0: [1, 0], 45: [1, -1], 90: [0, -1], 135: [-1, -1], 180: [-1, 0], 225: [-1, 1], 270: [0, 1], 315: [1, 1] }
// a four-point glint (the tip of a thrust coming at the camera, a parry spark)
function star(b, x, y, r = 2) {
  for (let i = -r; i <= r; i++) { b.set(x + i, y, "x"); b.set(x, y + i, "x") }
  b.set(x - 1, y - 1, "L"); b.set(x + 1, y - 1, "L"); b.set(x - 1, y + 1, "L"); b.set(x + 1, y + 1, "L")
}

// knocked-out eyes baked into a head grid: x x (xe = [left eye column, right eye column, first row]).
// Two x need three clear columns between them or they turn into a checkerboard: the front view has
// that one row lower and wider apart than his normal eyes, the side view has room for one x only.
function xEyes(head, cl, cr, r0) {
  const g = head.map((r) => r.replace(/e/g, "s").split(""))
  for (const c of [cl, cr]) if (c !== null) for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [-1, 2], [1, 2]]) g[r0 + dy][c + dx] = "e"
  return g.map((r) => r.join(""))
}
// turn a finished (not yet outlined) body `rot` degrees counter-clockwise and put it down so that
// its bounding box is centred on column cx and its lowest pixel is on row `bottom`
function place(src, { rot, cx, bottom }, off = null) {
  const N = 96, t = new Buf(N, N), c = Math.cos(rad(rot)), sn = Math.sin(rad(rot))
  let x0 = N, x1 = -1, y1 = -1
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2
    const k = src.get(Math.floor(dx * c - dy * sn + W / 2), Math.floor(dx * sn + dy * c + H / 2))
    if (k === ".") continue
    t.d[y][x] = k
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y > y1) y1 = y
  }
  // off: put it where the bare body went (gear changes the bounding box, the body must not move)
  const out = new Buf(), [ox, oy] = off || [Math.round(cx - (x0 + x1) / 2), bottom - y1]
  out.off = [ox, oy]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out.set(x + ox, y + oy, t.d[y][x])
  return out
}

function compose(dir, s, gear = null) {
  const D = DIR[dir]
  const bob = s.bob || 0, lean = s.lean || 0
  const hx = 13 + lean + (s.headDx || 0), hy = HEAD_Y + bob + (s.headDy || 0)
  let b = new Buf()
  const tx = lean, ty = bob // torso offset

  // limbs as separate layers so they can go in front of or behind the body
  const [sx, sy, dhx, dhy] = D.sword
  const [ax, ay] = s.armR || [0, 0]
  // back: the weapon hand hangs at his back instead (offset from the rest position there)
  const hand = s.back && D.back ? [D.back[0] + s.back[0] + tx, D.back[1] + s.back[1] + ty] : [dhx + ax + tx, dhy + ay + ty]
  const far = !!D.far
  // grip: the other hand holds the weapon too, `grip` px along its axis from the weapon hand
  // (negative = behind it). On a diagonal a step is one pixel both ways, so it takes fewer steps.
  const wa = s.sword === undefined || s.sword === null ? 45 : ((s.sword % 360) + 360) % 360
  const axis = (n, v = 0) => { const [ux, uy] = STEP[wa], [px, py] = STEP[(wa + 270) % 360]; return [hand[0] + n * ux + v * px, hand[1] + n * uy + v * py] }
  const diag = (n) => (wa % 90 ? Math.round(n * 0.7071) : n)
  const grip = s.grip === undefined ? null : axis(diag(s.grip))
  // near: the weapon arm lies over the shirt (W), so its sleeve is one tone lighter than the shirt
  const swordArm = layer((l) => arm(l, sx + tx, sy + ty, hand[0], hand[1], false, ...(D.near ? ["w", "c"] : [])))
  const offArm = layer((l) => {
    const [ox, oy, ohx, ohy] = D.off
    const [bx, by] = s.armL || [0, 0]
    if (grip) arm(l, ox + tx, oy + ty, grip[0], grip[1], false)
    else arm(l, ox + tx, oy + ty, ohx + bx + tx, ohy + by + ty, !!D.cuff)
  })
  const legs = layer((l) => {
    if (D.side) l.grid(16 + (s.legsDx || 0), 33, LEGS_E[s.legs || "stand"])
    else if (s.sit) sitFront(l)
    else legsFront(l, ...(s.legs || [0, 0]))
  })
  const torso = layer((l) => {
    if (D.torso === "E") {
      l.rect(21 + tx, 29 + ty, 6, 4, "c")
      l.rect(21 + tx, 29 + ty, 1, 4, "C")
      l.rect(21 + tx, 32 + ty, 6, 1, "C")
    } else if (D.torso === "NE") {
      l.rect(20 + tx, 29 + ty, 7, 4, "c")
      l.rect(20 + tx, 29 + ty, 2, 4, "C")
      l.rect(20 + tx, 32 + ty, 7, 1, "C")
    } else {
      l.rect(20 + tx, 29 + ty, 7, 4, "c")
      l.rect(26 + tx, 29 + ty, 1, 4, "C")
      l.rect(20 + tx, 32 + ty, 7, 1, "C")
    }
    if (gear === "plate") plate(l, dir, tx, ty)
  })
  const head = layer((l) => l.grid(hx, hy, s.eyes && D.xe ? xEyes(D.head, ...D.xe) : D.head))
  const scarf = layer((l) => {
    const v = s.scarf || 0, td = s.tailDx || 0
    const fur = gear === "furscarf"
    // the fur scarf is drawn over the plain one, so it always covers it (an overlay cannot erase)
    if (D.side) {
      l.grid(11 + tx, 25 + ty, SCARF_E[v])
      if (fur) l.grid(10 + tx, 25 + ty, FUR_E[v])
    } else {
      const back = dir === "N"
      l.grid(back ? 29 + tx - td : 14 + tx + td, 27 + ty, TAILS[v % 3], back)
      l.grid(18 + tx, 26 + ty, WRAP, back)
      if (fur) {
        const [fx, fy] = FUR_SWING[v % 3]
        l.grid(back ? 30 + tx - td - fx : 11 + tx + td + fx, 27 + ty + fy, FUR_TAIL, back)
        l.grid(15 + tx, 26 + ty, FUR_WRAP, back)
      }
    }
  })
  // the cloak covers his back: over the body in the back views, behind everything in the others
  const cape = gear === "cloak" ? cloak(dir, s, tx, ty) : null
  const capeOver = dir === "N" || dir === "NE" || dir === "NW"
  const wearCape = () => { if (cape && capeOver) b.over(cape.back, "K") }
  const under = (l, ...tops) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tops.some((o) => o.d[y][x] !== ".")) l.d[y][x] = "." }

  const armsBehind = dir === "N" ? !s.armsFront : !!s.armsBehind
  if (D.side) {
    // the far arm goes behind the body, the near arm over it
    const swordBehind = far || armsBehind, offOver = far || !!s.offFront
    if (!offOver) b.over(offArm, null)
    if (swordBehind) b.over(swordArm, null)
    b.over(legs, null).over(torso, null)
    wearCape()
    // under: the near arm comes out from under the chin (over the shirt, behind the scarf and the
    // head), so hands raised in front of him do not cross his face
    const nearArms = () => {
      if (offOver) b.over(offArm, "K")
      if (!swordBehind) b.over(swordArm, "K")
    }
    if (s.under) nearArms()
    b.over(scarf, "K").over(head, "K")
    if (!s.under) nearArms()
    // over the shirt the lighter sleeve reads by itself: no dark halo there (it would eat the tiny torso)
    if (s.under || (!swordBehind && D.near)) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (b.d[y][x] === "K" && torso.d[y][x] !== "." && scarf.d[y][x] === "." && head.d[y][x] === ".") b.d[y][x] = torso.d[y][x]
    }
  } else if (armsBehind) {
    if (!s.swordFront) b.over(swordArm, null)
    b.over(offArm, null)
    b.over(legs, "K").over(torso, "K")
    wearCape()
    b.over(scarf, "K").over(head, "K")
    if (s.swordFront) b.over(swordArm, "K")
  } else {
    b.over(legs, null).over(torso, null)
    wearCape()
    b.over(scarf, "K").over(head, null)
    b.over(offArm, "K").over(swordArm, "K")
    if (gear === "plate" && dir === "S") {
      // seen from the front the sleeves would hide the whole chest: the plate goes over them, the fists stay on top
      const chest = layer((l) => l.grid(18 + tx, 29 + ty, PLATE.S.slice(0, 5)))
      under(chest, scarf, head)
      b.over(chest, "K")
      const fists = layer((l) => { for (const a of [offArm, swordArm]) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a.d[y][x] === "s" || a.d[y][x] === "S") l.d[y][x] = a.d[y][x] })
      b.over(fists, "K")
    }
  }
  let behind = null
  if (cape && !capeOver) {
    // the mantle lies on the shoulders: over the sleeves, under the scarf and the head
    under(cape.front, head, scarf)
    b.over(cape.front, "K")
    behind = cape.back
  }
  if (gear === "pauldrons") {
    // on the shoulders: over the arms and the scarf, under the head; the far one behind the body
    const p = pauldrons(dir, tx, ty)
    under(p.front, head)
    b.over(p.front, "K")
    behind = p.back
  }
  if (behind) b = new Buf().over(behind, null).over(b, "K")
  if (s.xf) { // K.O.: the whole body tumbles / lies down
    b = place(b, s.xf, gear ? s._off : null)
    if (!gear) s._off = b.off
  }
  b.outline("k", "o")
  if (s.fx) s.fx(b)
  const sw = s.sweatI !== undefined && s.sweat !== null && WOUND_SWEAT[D.side ? "E" : "S"][s.sweatI]
  if (sw && dir !== "N" && dir !== "NE" && dir !== "NW") {
    const x = hx + (dir === "S" ? sw[0] : sw[0]), y = hy + sw[1]
    b.set(x, y, "u"); b.set(x, y + 1, "u"); b.set(x, y - 1, "k"); b.set(x - 1, y, "k"); b.set(x + 1, y, "k"); b.set(x - 1, y + 1, "k"); b.set(x + 1, y + 1, "k"); b.set(x, y + 2, "k")
  }
  if (s.smear || s.star || s.lines || s.glint) {
    const sm = layer((l) => {
      if (s.smear) smear(l, ...s.smear)
      if (s.star) star(l, ...s.star)
      // speed lines beside the weapon: [from, to, across, key] in px along / across its axis
      for (const [u0, u1, v, k] of s.lines || []) l.line(...axis(diag(u0), v), ...axis(diag(u1), v), k)
      // a glint on the point: [px along the axis, radius]
      if (s.glint) star(l, ...axis(diag(s.glint[0])).map((c, i) => Math.max(2, Math.min((i ? H : W) - 3, c))), s.glint[1])
    })
    if (s.smearBehind) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b.d[y][x] === ".") b.d[y][x] = sm.d[y][x] }
    else b.over(sm, null)
  }
  // nothing may reach below the soles
  for (let y = GY + 2; y < H; y++) for (let x = 0; x < W; x++) b.d[y][x] = "."
  const a = wa
  // wfree: the weapon has left his hand: [x, y, angle, planted]. It is drawn behind the body, no fist over it.
  if (s.wfree) return { b, face: null, w: [s.wfree[0], s.wfree[1], s.wfree[2], 1, s.wfree[3] ? 1 : 0] }
  return { b, face: D.face && !s.xf ? [hx + D.face[0], hy + D.face[1]] : null, w: [hand[0], hand[1], a, (far || armsBehind) && !s.swordFront ? 1 : 0], h2: grip }
}

// wid: the weapon the frame is drawn for (review strips and the ground check). s.wv: the weapon
// sprite this frame shows instead (the bow with an arrow, half drawn, drawn). The frame's h2 is the
// second hand on the weapon: the runtime closes it over the grip like the first one.
function F(name, dir, s = {}, wid = "sword") {
  const { b, face, w, h2 } = compose(dir, s)
  sprite(name, { w: W, h: H }, b.str())
  META.frames[name] = face ? { face, wp: w } : { wp: w }
  if (h2) META.frames[name].h2 = h2
  if (s.wv) META.frames[name].wv = s.wv
  const wsp = s.wv || wid
  // gear overlays: what each piece changes in this frame
  for (const g of GEAR) {
    const gb = compose(dir, s, g).b, d = new Buf()
    let lost = 0
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (gb.d[y][x] === b.d[y][x]) continue
      if (gb.d[y][x] === ".") lost++
      else d.d[y][x] = gb.d[y][x]
    }
    if (lost) console.log(`!! ${name}: ${g} uncovers ${lost} body pixels (an overlay cannot erase)`)
    sprite(`gear_${g}_${name}`, { w: W, h: H }, d.str())
  }
  // the sword must stay above the ground line in every frame
  // (s.low: a point driven into the ground on purpose; the runtime cuts it at the sole line)
  const low = w[1] - WA + WBUF[`${wsp}_${w[2]}`].bottom()
  if (low > GY + 1 && !s.wfree && !s.low) console.log(`!! ${name}: ${wsp} reaches y=${low}, below the ground line ${GY + 1}`)
  // review sprite with the weapon layered in, like the runtime does (64x56, body at 8,8)
  const P = 8, wn = `weapon_${wsp}_${w[2]}`
  sprite("_pv_" + name, { w: W + 2 * P, h: H + 2 * P }, clip([0, 0, W + 2 * P, GY + 2 + P],
    ...(w[3] ? [stamp(wn, w[0] - WA + P, w[1] - WA + P)] : []),
    stamp(name, P, P),
    ...(w[3] ? [] : [stamp(wn, w[0] - WA + P, w[1] - WA + P), rect(w[0] + P, w[1] + P, 2, 2, "s"), ...(h2 ? [rect(h2[0] + P, h2[1] + P, 2, 2, "s")] : [])])))
  return name
}

// ---------------------------------------------------------------------------------------------
// Frames. A pose: bob / lean (px), legs, armR (weapon hand offset), sword (deg), armL, scarf,
// smear [cx, cy, r, a0, a1, thick, squash], star [x, y, r].
// ---------------------------------------------------------------------------------------------
// The body is 1 px lower when a foot takes the weight. The arms swing against the legs; the weapon
// hand moves at most 1 px a frame and the weapon keeps its angle, so nothing jitters.
const WALK_BOB = [1, 1, 0, 0, 1, 1, 0, 0]
const WALK_SCARF = [0, 1, 0, 2, 0, 1, 0, 2] // the tail lags the body: up as he sinks, down as he rises
// front / back: the swinging foot comes right up under the shirt, the planted one stays down
const WALK_LIFT = [0, 0, 0, 0, 1, 2, 3, 2]
const WALK_SWING = [1, 1, 0, -1, -1, -1, 0, 1] // an arm: 1 = forward (lower on screen from the front)
// the weapon hand: its swing is written so that swing + body bob never moves the weapon 2 px in a frame
const WALK_HAND = [-1, -1, 0, 1, 0, 0, 0, 0]
const RUN_BOB = [0, 1, 0, 0, 1, 0]
const RUN_LIFT = [0, 0, 1, 3, 3, 2]
const RUN_SWING = [2, 1, -1, -2, -1, 1]
const RUN_HAND = [0, -1, 0, 1, 0, 0]
// wounded idle: body height per frame (px down from standing) and the scarf tail, which lags it
const WOUND_BOB = [0, 1, 2, 1], WOUND_SCARF = [0, 0, 1, 2]
// the sweat drop: [dx, dy] from the head grid's corner, per frame (null = none)
const WOUND_SWEAT = { S: [[20, 9], [20, 11], null, null], E: [[21, 8], [21, 10], null, null] }
function wounded(pose) {
  const o = {}
  WOUND_BOB.forEach((bob, i) => { o["wounded_" + i] = { bob, headDy: 1, sweatI: i, ...pose(i) } })
  return o
}
function walkS() {
  const o = {}
  for (let i = 0; i < WALK_N; i++) {
    const j = (i + WALK_N / 2) % WALK_N
    o["walk_" + i] = {
      sword: 135, bob: WALK_BOB[i], legs: [WALK_LIFT[i], WALK_LIFT[j]],
      armR: [0, WALK_HAND[i]], armL: [0, WALK_SWING[i]], scarf: WALK_SCARF[i],
    }
  }
  for (let i = 0; i < RUN_N; i++) {
    const j = (i + RUN_N / 2) % RUN_N
    o["run_" + i] = {
      sword: 135, bob: RUN_BOB[i], legs: [RUN_LIFT[i], RUN_LIFT[j]],
      armR: [0, RUN_HAND[i]], armL: [0, RUN_SWING[i]], scarf: 1 + (i % 2), tailDx: i % 2 ? -1 : 0, cape: 3 + (i % 2),
    }
  }
  return o
}
// side views. The near leg is forward on frame 0, so the near arm is back there. E / NE carry the
// weapon in the far arm, W / NW (the base pose) in the near arm.
function walkE() {
  const o = {}
  const near = [-1, -1, 0, 1, 1, 1, 0, -1], far = near.map((v) => -v)
  for (let i = 0; i < WALK_N; i++) {
    o["walk_" + i] = {
      sword: 45, legs: "w" + i, bob: WALK_BOB[i], scarf: WALK_SCARF[i],
      armR: [-2 + near[i], 0], armL: [far[i], 0],
      e: { armR: [-2 + far[i], 0], armL: [near[i], 0] },
      t: { back: [far[i], 0], sword: 135, armL: [near[i], 0] },
    }
  }
  // run: he leans in, the free arm pumps 2 px, the weapon hand 1 px
  const rn = [-1, -1, 0, 1, 1, 0], rf = rn.map((v) => -v)
  const pn = [-2, -1, 1, 2, 1, -1], pf = pn.map((v) => -v)
  const up = (v) => [v, v > 1 ? -1 : 0]
  for (let i = 0; i < RUN_N; i++) {
    o["run_" + i] = {
      sword: 45, legs: "r" + i, lean: 1, bob: RUN_BOB[i], scarf: 3 + (i % 2),
      armR: [-2 + rn[i], 0], armL: up(pf[i]),
      e: { armR: [-2 + rf[i], 0], armL: up(pn[i]) },
      t: { back: [rf[i], 0], sword: 135, armL: up(pn[i]) },
    }
  }
  return o
}

// front view; "towards the camera" is down.// front view; "towards the camera" is down. legs: boot lifts. The poses are WRITTEN with the weapon
// hand on screen left and mirrored when the frames are built (mirrorPose), so on screen the weapon
// is in his left hand: screen right in the front view, screen left in the back view.
const POSE_S = {
  idle_0: { sword: 135 },
  idle_1: { sword: 135, scarf: 1 },
  idle_2: { sword: 135, bob: 1 },
  idle_3: { sword: 135, bob: 1, scarf: 2 },
  ...walkS(),
  slashF_0: { armR: [-3, -4], sword: 135, lean: -1, bob: 1, armL: [1, -1] },
  slashF_1: { armR: [6, -3], sword: 315, lean: 1, legs: [1, 0], smear: [23.5, 30, 18, 195, 345, 3, 0.5], ground: true, scarf: 1, tailDx: -1, n: { armR: [8, -4], sword: 90, smear: [24.5, 21, 20, 10, 170, 3, 0.6] } },
  slashF_2: { armR: [11, -1], sword: 0, lean: 1, bob: 1, scarf: 2, tailDx: -1 },
  slashB_0: { armR: [10, -3], sword: 45, lean: 1, bob: 1 },
  slashB_1: { armR: [5, -3], sword: 225, lean: -1, legs: [0, 1], smear: [23.5, 30, 18, 345, 195, 3, 0.5], ground: true, scarf: 1, tailDx: 1, n: { armR: [-19, -4], sword: 90, smear: [24.5, 21, 20, 170, 10, 3, 0.6] } },
  slashB_2: { armR: [-4, -1], sword: 180, lean: -1, bob: 1, scarf: 2, tailDx: 1 },
  // thrust at the camera: wind up at the hip, then step in with the blade foreshortened and a glint
  thrust_0: { armR: [1, -3], sword: 225, lean: -1, n: { sword: 45 } },
  thrust_1: { armR: [5, -3], sword: 315, legs: [0, 1], scarf: 1, star: [33, 36, 3], n: { armR: [6, -4], sword: 45, star: [45, 14, 3] } },
  charge_0: { armR: [-3, -3], sword: 90, armL: [0, -2] },
  charge_1: { armR: [-5, -6], sword: 90, armL: [2, -5], bob: 1, n: { armsFront: true } },
  charge_2: { armR: [-5, -7], sword: 90, armL: [2, -6], bob: 1, scarf: 1, n: { armsFront: true } },
  over_0: { armR: [5, -3], sword: 315, smear: [23, 24, 16, 60, 250, 3, 1], scarf: 1, n: { armR: [7, -3], sword: 45 } },
  over_1: { armR: [5, -3], sword: 315, scarf: 2, n: { armR: [8, -2], sword: 0 } },
  spin_0: { armR: [-3, -1], sword: 180, armL: [3, -1], bob: 1, smear: [23.5, 29, 19, 170, 370, 3, 0.5], ground: true, scarf: 1, n: { smear: [24.5, 21, 20, -20, 200, 3, 0.6] } },
  guard_0: { armR: [9, -3], sword: 180, bob: 1, n: { armR: [8, -3], sword: 90 } },
  parry_0: { armR: [-3, -5], sword: 90, lean: -1, smear: [9, 20, 9, 50, 150, 2, 1], n: { armR: [8, -5] } },
  parry_1: { armR: [-4, -4], sword: 135, lean: -1, n: { armR: [8, -4] } },
  dodge_0: { sword: 135, bob: 1, legs: [0, 1], armR: [-1, -1], armL: [1, -1], scarf: 1 },
  hurt_0: { bob: 1, headDy: 1, armR: [-3, -3], sword: 180, armL: [3, -3], scarf: 2 },
  // cheer: only the weapon arm pumps, the other arm stays where it is in idle.
  // 0 = dip before / after a jump, 1 = in the air, 2 = the held pose after the last jump
  happy_0: { armR: [-3, -3], sword: 90, bob: 1, n: { swordFront: true } },
  happy_1: { armR: [-4, -7], sword: 90, legs: [1, 1], scarf: 1, n: { swordFront: true } },
  happy_2: { armR: [-4, -6], sword: 90, scarf: 2, n: { swordFront: true } },
  // wounded: the idle below 30% HP. Slumped (the body sunk onto the legs, the head hanging), the free
  // hand pressed to his belly, the weapon arm hanging with the point resting on the ground, and a
  // heavy, slow breath: the body sinks and rises 2 px (the weapon hand stays where it is). A sweat drop runs down as he sinks.
  ...wounded((i) => ({ armR: [-2, 2 - WOUND_BOB[i]], sword: 225, armL: [-6, 0], low: true, scarf: WOUND_SCARF[i], n: { sweat: null } })),
  // sitting (the title screen's house): the idle breathing, legs still
  sit_0: { sword: 135, sit: true },
  sit_1: { sword: 135, sit: true, scarf: 1 },
  sit_2: { sword: 135, sit: true, bob: 1 },
  sit_3: { sword: 135, sit: true, bob: 1, scarf: 2 },
}

// left <-> right: turns a finished front / back pose into the same pose with the other hand
function mirrorPose(s) {
  const o = { ...s }
  const mx = (v) => v && [-v[0], v[1]]
  delete o.n
  o.armR = mx(s.armR); o.armL = mx(s.armL)
  if (s.lean) o.lean = -s.lean
  if (s.headDx) o.headDx = -s.headDx
  if (s.tailDx) o.tailDx = -s.tailDx
  if (s.legs) o.legs = [s.legs[1], s.legs[0]]
  o.sword = 180 - (s.sword ?? 45)
  if (s.star) o.star = [W - 1 - s.star[0], s.star[1], s.star[2]]
  if (s.smear) {
    const [cx, cy, r, a0, a1, th, sq] = s.smear
    o.smear = [W - cx, cy, r, 180 - a0, 180 - a1, th, sq]
  }
  return o
}

// back view = the front poses seen from behind (as written: his weapon hand on screen right);
// ground-plane smears turn 180 degrees and go behind the body; the n: {...} overrides fix what a
// mirror cannot
function toBack(s) {
  const o = { ...s }
  const mx = (v) => v && [-v[0], v[1]]
  o.armR = mx(s.armR); o.armL = mx(s.armL)
  if (s.lean) o.lean = -s.lean
  if (s.headDx) o.headDx = -s.headDx
  if (s.tailDx) o.tailDx = -s.tailDx
  if (s.legs) o.legs = [s.legs[1], s.legs[0]]
  if (s.sword !== undefined) o.sword = 180 - s.sword
  if (s.star) o.star = [W - 1 - s.star[0], s.star[1], s.star[2]]
  if (s.smear) {
    const [cx, cy, r, a0, a1, th, sq] = s.smear
    o.smear = s.ground ? [W - cx, cy, r, a0 + 180, a1 + 180, th, sq] : [W - cx, cy, r, 180 - a0, 180 - a1, th, sq]
  }
  if (s.n) Object.assign(o, s.n)
  if (o.smear) o.smearBehind = true
  return o
}

// side view, facing right; legs: a LEGS_E set. ne: {...} overrides for both back three-quarter
// views. e / w / nef: {...} overrides for one frame set only (nef = NE, the far-hand one), t: {...}
// the weapon hand hanging at his back (NE).
const POSE_E = {
  idle_0: { sword: 45, armR: [-2, 0], t: { back: [0, 0], sword: 135 } },
  idle_1: { sword: 45, armR: [-2, 0], scarf: 1, t: { back: [0, 0], sword: 135 } },
  idle_2: { sword: 45, armR: [-2, 0], bob: 1, t: { back: [0, 0], sword: 135 } },
  idle_3: { sword: 45, armR: [-2, 0], bob: 1, scarf: 2, t: { back: [0, 0], sword: 135 } },
  ...walkE(),
  // the sheet's chop: blade up in front, swing it forward and down
  slashF_0: { armR: [3, -5], sword: 90, lean: -1, bob: 1 },
  slashF_1: { armR: [5, 0], sword: 0, lean: 2, legs: "lunge", smear: [24.5, 29, 22, -110, 25, 3, 0.5], scarf: 3 },
  slashF_2: { armR: [4, -3], sword: 45, lean: 1, bob: 1, legs: "lunge", scarf: 2 },
  slashB_0: { armR: [4, -4], sword: 90, bob: 1, lean: -1 },
  slashB_1: { armR: [5, -1], sword: 0, lean: 2, legs: "lunge", smear: [24.5, 29, 22, 35, -100, 3, 0.5], scarf: 3 },
  slashB_2: { armR: [-3, -3], sword: 225, lean: 1, legs: "lunge", scarf: 2, ne: { sword: 180 }, w: { armR: [4, -3], sword: 315 }, e: { armR: [4, -3], sword: 315 }, nef: { armR: [5, -3], sword: 0 } },
  thrust_0: { armR: [-4, 0], sword: 0, lean: -2, bob: 1 },
  thrust_1: { armR: [6, -1], sword: 0, lean: 2, legs: "lunge", scarf: 3, star: [45, 29, 2], ne: { star: [42, 16, 2] } },
  charge_0: { armR: [3, -4], sword: 90 },
  // wound up: both fists up in front of the face, the blade held high
  charge_1: { armR: [4, -8], sword: 90, lean: -1, bob: 1, armL: [12, -6], w: { armL: [3, -6] }, t: { armL: [3, -6] } },
  charge_2: { armR: [4, -9], sword: 90, lean: -1, bob: 1, armL: [12, -7], scarf: 1, w: { armL: [3, -7] }, t: { armL: [3, -7] } },
  over_0: { armR: [5, -2], sword: 315, lean: 2, legs: "lunge", smear: [26, 24, 19, 115, -35, 3, 1], scarf: 3, ne: { sword: 0, armR: [6, -4] } },
  over_1: { armR: [5, -2], sword: 315, lean: 2, legs: "lunge", scarf: 2, ne: { sword: 0, armR: [6, -4] } },
  spin_0: { armR: [5, -1], sword: 0, lean: 1, smear: [23.5, 29, 20, -170, 60, 3, 0.5], scarf: 1 },
  guard_0: { armR: [1, -4], sword: 90, bob: 1, lean: -1, armL: [8, -2], w: { armL: [1, -3] }, t: { armL: [1, -3] } },
  parry_0: { armR: [3, -5], sword: 45, smear: [37, 20, 8, 0, 100, 2, 1], star: [42, 15, 2] },
  parry_1: { armR: [3, -4], sword: 90 },
  dodge_0: { sword: 45, lean: -2, bob: 1, legs: "walkB", armR: [-1, 0], scarf: 1, t: { back: [1, 0], sword: 135 } },
  // the sheet's hurt: thrown back, arms flung out
  hurt_0: { lean: -2, headDx: -1, bob: 1, legs: "walkA", armR: [2, -3], sword: 45, armL: [-3, -2], scarf: 2, w: { armL: [3, -3] }, t: { back: [-1, -3], sword: 135, armL: [3, -3] } },
  happy_0: { armR: [2, -3], sword: 90, bob: 1, nef: { armR: [4, -4] } },
  happy_1: { armR: [3, -7], sword: 90, legs: "tuck", scarf: 1, e: { armR: [5, -7] }, nef: { armR: [6, -8] } },
  happy_2: { armR: [3, -6], sword: 90, scarf: 2, e: { armR: [5, -6] }, nef: { armR: [6, -7] } },
  // wounded: hunched forward, the near hand on his belly, the weapon hanging in front of him with
  // its point on the ground (at his back in the NE view)
  ...wounded((i) => ({
    lean: 1, headDx: 1, armR: [0, 3 - WOUND_BOB[i]], sword: 315, low: true, armL: [7, 1], offFront: true, scarf: WOUND_SCARF[i],
    w: { armL: [-3, 1] }, ne: { sword: 315, armL: [3, 1] }, nef: { sword: 225, armL: [-3, 1] }, t: { back: [0, 2 - WOUND_BOB[i]] },
  })),
  // sitting on a stool: the weapon hand rests on his knee, the blade leans up and forward
  sit_0: { sword: 45, legs: "sit", armR: [-1, 2], t: { back: [0, 0], sword: 135 } },
  sit_1: { sword: 45, legs: "sit", armR: [-1, 2], scarf: 1, t: { back: [0, 0], sword: 135 } },
  sit_2: { sword: 45, legs: "sit", armR: [-1, 2], bob: 1, t: { back: [0, 0], sword: 135 } },
  sit_3: { sword: 45, legs: "sit", armR: [-1, 2], bob: 1, scarf: 2, t: { back: [0, 0], sword: 135 } },
}

// back three-quarter view = the side poses turned 45 degrees away from the camera: "forward"
// becomes up-right, hands that reach forward also move up, ground smears turn with him
const NE_SWORD = { 0: 45, 45: 45, 90: 90, 135: 135, 180: 225, 225: 225, 270: 270, 315: 0 }
function toNE(s) {
  const o = { ...s }
  const tr = (v) => v && [Math.round(v[0] * 0.75), v[1] - Math.round(v[0] * 0.35)]
  o.armR = tr(s.armR); o.armL = tr(s.armL)
  if (s.sword !== undefined) o.sword = NE_SWORD[s.sword]
  if (s.smear) {
    const [cx, cy, r, a0, a1, th, sq] = s.smear
    o.smear = sq < 1 ? [cx, cy, r, a0 + 45, a1 + 45, th, sq] : [cx + 1, cy - 2, r, a0 + 15, a1 + 15, th, sq]
  }
  if (s.ne) Object.assign(o, s.ne)
  return o
}

const NAMES = Object.keys(POSE_S)
const DRAWN = ["S", "E", "NE", "N", "NW", "W"]
// every view keeps the weapon in his left hand:
//   E  = the side poses, far arm leading          W  = the same poses with the near arm (mirrored at runtime)
//   NE = the far arm; at rest the weapon hangs at his back (t: {...})   NW = the near arm (mirrored at runtime)
const trail = (s) => ({ ...s, ...(s.t || {}) })
for (const n of NAMES) {
  F("S_" + n, "S", mirrorPose(POSE_S[n]))
  F("E_" + n, "E", { ...POSE_E[n], ...(POSE_E[n].e || {}) })
  F("NE_" + n, "NE", { ...toNE(trail(POSE_E[n])), ...(POSE_E[n].nef || {}) })
  F("N_" + n, "N", mirrorPose(toBack(POSE_S[n])))
  F("NW_" + n, "NW", toNE(POSE_E[n]))
  F("W_" + n, "W", { ...POSE_E[n], ...(POSE_E[n].w || {}) })
}

// ---------------------------------------------------------------------------------------------
// K.O.: hit, thrown back through the air, slam on his back, a small bounce, then he stays down
// with x x eyes and stars circling his head. The weapon leaves his hand on the hit, spins up and
// comes down point first into the ground beyond his feet. Drawn for S, E, N and W (NE / NW use
// E / W at runtime). The lying body is the standing one laid on its back (place), so the frames
// reach the ground line exactly like the soles do.
// ---------------------------------------------------------------------------------------------
const SWX = 44                       // where the weapon comes down (hand column)
const BURY = { sword: 3, katana: 5, axe: 3, spear: 7, bow: 0 } // pixels of each weapon under the ground
const plantY = (id) => GY + 1 + BURY[id] - (WBUF[`${id}_270`].bottom() - WA)
META.weapon.plant = Object.fromEntries(Object.keys(BURY).map((id) => [id, plantY(id) - plantY("sword")]))
const FLY = [null, [38, 10, 135], [42, 5, 225], [SWX, 15, 270], [SWX, plantY("sword"), 270, 1]]
const puff = (b, x, flip) => b.grid(x, GY - 1, [".ww.", "wwCw", "CwwC"], flip)
// three stars on a flat orbit over his head; the far ones are single pixels
function dizzy(b, cx, cy, phase) {
  for (let i = 0; i < 3; i++) {
    const a = rad(phase + i * 120), x = Math.round(cx + Math.cos(a) * 8), y = Math.round(cy + Math.sin(a) * 2.6)
    const r = Math.sin(a) < -0.3 ? 1 : 2
    for (let j = 1; j <= r; j++) for (const [dx, dy] of [[j, 0], [-j, 0], [0, j], [0, -j]]) b.set(x + dx, y + dy, "y")
    b.set(x, y, r > 1 ? "x" : "y")
  }
}
function koPoses(dir) {
  const side = dir === "E" || dir === "W", sg = dir === "N" ? -1 : 1
  const down = { rot: 90, cx: 21, bottom: GY }
  // lying on his back: the body hangs from the back of the head, so both rest on the ground
  const lie = side
    ? { lean: -5, headDx: 5, legsDx: -5, scarf: 5, eyes: 1, armL: dir === "E" ? [3, 0] : [-1, 1] }
    : { eyes: 1, armR: [3 * sg, -2], armL: [-3 * sg, -2] }
  const hit = side
    ? { lean: -3, headDx: -1, bob: 1, legs: "walkA", armR: [3, -5], sword: 90, armL: dir === "E" ? [-3, -3] : [3, -3], scarf: 2, star: [32, 26, 2] }
    : { bob: 1, headDy: 1, armR: [3 * sg, -4], sword: dir === "S" ? 45 : 135, armL: [-3 * sg, -3], scarf: 2, star: [24, 31, 2], smearBehind: dir === "N" }
  const air = side
    ? { lean: -2, legs: "walkA", armR: [3, -4], armL: dir === "E" ? [-3, -2] : [3, -3], scarf: 2, eyes: 1 }
    : { legs: [1, 0], armR: [3 * sg, -4], armL: [-3 * sg, -4], scarf: 1, eyes: 1 }
  const rest = side ? { armR: [-3, 2] } : {}
  const hop = side ? { legs: "walkA", armR: [2, -1] } : { legs: [0, 2], armR: [3 * sg, -4], armL: [-3 * sg, -4] }
  const slam = side ? { armR: [1, -2] } : { armR: [3 * sg, -4], armL: [-3 * sg, -4] }
  const last = { ...lie, ...rest, xf: down, wfree: FLY[4] }
  return [
    hit,
    { ...air, xf: { rot: 40, cx: 19, bottom: GY - 5 }, wfree: FLY[1] },
    { ...lie, ...slam, xf: down, wfree: FLY[2], fx: (b) => { puff(b, 1); puff(b, 37, true) } },
    { ...lie, ...hop, xf: { ...down, bottom: GY - 3 }, wfree: FLY[3] },
    { ...last, fx: (b) => { b.set(SWX - 3, GY + 1, "w"); b.set(SWX - 4, GY, "w"); b.set(SWX + 4, GY + 1, "w"); b.set(SWX + 5, GY, "w") } },
    { ...last, fx: (b) => dizzy(b, 14, 12, 20) },
    { ...last, fx: (b) => dizzy(b, 14, 12, 80) },
  ]
}
const KO_DIRS = ["S", "E", "N", "W"]
for (const d of KO_DIRS) koPoses(d).forEach((s, i) => F(`${d}_ko_${i}`, d, s))

// ---------------------------------------------------------------------------------------------
// Two-handed weapons: the spear and the bow. Their own frames, on top of the one-handed set:
//   sp_<frame> / bw_<frame>   the same pose as <frame> with both hands on the weapon (idle, walk,
//                             run, guard, hurt, dodge, cheer); the runtime swaps them in through
//                             META.two[<weapon>] whenever he carries that weapon
//   spear_<move>_<i>, bow_<move>_<i>   their own attacks
// Spear: the weapon hand leads and the other hand grips the shaft behind it. Bow: the weapon hand
// holds the grip, the other one is on the string (grip = the nock distance of that bow sprite), an
// arrow ready. Side poses are written like POSE_E (facing right; e / w / ne / nef overrides), front
// poses in SCREEN space (his weapon hand at screen right); the back view is the front one mirrored,
// plus the n: {...} overrides (also in screen space) for what points the other way from behind.
// ---------------------------------------------------------------------------------------------
const bare = ({ armR, armL, sword, back, t, e, w, ne, nef, n, ...rest }) => rest
function flipX(s) {
  const o = { ...s }, mx = (v) => v && [-v[0], v[1]]
  delete o.n
  o.armR = mx(s.armR); o.armL = mx(s.armL)
  for (const k of ["lean", "headDx", "tailDx"]) if (s[k]) o[k] = -s[k]
  if (Array.isArray(s.legs)) o.legs = [s.legs[1], s.legs[0]]
  if (s.sword !== undefined) o.sword = 180 - s.sword
  if (s.star) o.star = [W - 1 - s.star[0], s.star[1], s.star[2]]
  if (s.smear) { const [cx, cy, r, a0, a1, th, sq] = s.smear; o.smear = [W - cx, cy, r, 180 - a0, 180 - a1, th, sq] }
  if (s.lines) o.lines = s.lines.map(([u0, u1, v, k]) => [u0, u1, -v, k])
  return o
}
const TWO_NAMES = []
function FW(name, wid, p) {
  const e = p.e
  TWO_NAMES.push(name)
  F("S_" + name, "S", p.s, wid)
  F("E_" + name, "E", { ...e, ...(e.e || {}) }, wid)
  F("NE_" + name, "NE", { ...toNE(e), ...(e.nef || {}) }, wid)
  F("N_" + name, "N", { ...flipX(p.s), ...(p.s.n || {}) }, wid)
  F("NW_" + name, "NW", toNE(e), wid)
  F("W_" + name, "W", { ...e, ...(e.w || {}) }, wid)
}
// idle, walk and run keep the body of the one-handed cycles (bob, legs, lean, scarf): only the arms change
const CYCLE = NAMES.filter((n) => /^(idle|walk|run)_/.test(n))
function cycles(prefix, wid, side, front) {
  for (const n of CYCLE) FW(prefix + n, wid, { e: { ...bare(POSE_E[n]), ...side(n) }, s: { ...bare(mirrorPose(POSE_S[n])), ...front(n) } })
}

// ---- spear ----
// carried diagonally, point up and forward; lowered to the charge when he runs
const SP_E = { sword: 45, armR: [2, -3], grip: -5 }
const SP_S = { sword: 45, armR: [3, -3], grip: -5 }
cycles("sp_", "spear", (n) => (n.startsWith("run") ? { sword: 0, armR: [2, 0], grip: -6 } : SP_E), () => SP_S)
const SPEAR = {
  // guard: the shaft held upright in front of him (side), across the chest (front / back)
  sp_guard_0: { e: { sword: 90, armR: [3, -4], grip: -5, bob: 1, lean: -1 }, s: { sword: 180, armR: [1, -2], grip: 8, bob: 1, n: { sword: 180, armR: [6, -2] } } },
  sp_hurt_0: { e: { lean: -2, headDx: -1, bob: 1, legs: "walkA", sword: 90, armR: [2, -4], grip: -4, scarf: 2 }, s: { bob: 1, headDy: 1, sword: 90, armR: [3, -4], grip: -4, scarf: 2 } },
  sp_dodge_0: { e: { ...SP_E, armR: [1, -3], lean: -2, bob: 1, legs: "walkB", scarf: 1 }, s: { ...SP_S, bob: 1, legs: [1, 0], scarf: 1 } },
  // cheer: the spear pumped straight up with both hands
  sp_happy_0: { e: { sword: 90, armR: [2, -3], grip: -4, bob: 1 }, s: { sword: 90, armR: [3, -3], grip: -4, bob: 1, n: { swordFront: true } } },
  sp_happy_1: { e: { sword: 90, armR: [3, -7], grip: -4, legs: "tuck", scarf: 1 }, s: { sword: 90, armR: [4, -7], grip: -4, legs: [1, 1], scarf: 1, n: { swordFront: true } } },
  sp_happy_2: { e: { sword: 90, armR: [3, -6], grip: -4, scarf: 2 }, s: { sword: 90, armR: [4, -6], grip: -4, scarf: 2, n: { swordFront: true } } },

  // thrust: drawn back level at the hip, a two-handed lunge, recover
  spear_thrust_0: { e: { sword: 0, armR: [-5, -1], grip: -5, lean: -2, bob: 1 }, s: { sword: 90, armR: [2, -4], grip: -5, bob: 1, n: { sword: 135, armR: [0, -1] } } },
  spear_thrust_1: {
    e: { sword: 0, armR: [5, -1], grip: -6, lean: 2, legs: "lunge", scarf: 3, lines: [[1, 11, -3, "x"], [-1, 8, 3, "L"]] },
    s: { sword: 270, armR: [1, -5], grip: 5, legs: [0, 1], scarf: 1, star: [29, 35, 2], low: true, n: { sword: 135, armR: [-5, -6], grip: -5, star: null, glint: [17, 2], legs: [1, 0], lines: [[1, 11, -3, "x"], [-1, 8, 3, "L"]] } },
  },
  spear_thrust_2: { e: { sword: 0, armR: [4, -1], grip: -5, lean: 1, legs: "lunge", scarf: 2 }, s: { sword: 270, armR: [1, -4], grip: 5, scarf: 2, low: true, n: { sword: 135, armR: [-4, -5], grip: -5 } } },

  // vault: crouch, leap with the spear overhead, turn the point down, drive it in on landing
  spear_vault_0: { e: { sword: 45, armR: [2, -2], grip: -5, bob: 2, lean: -1 }, s: { ...SP_S, armR: [3, -2], bob: 2 } },
  spear_vault_1: { e: { sword: 45, armR: [2, -6], grip: -5, legs: "tuck", scarf: 1 }, s: { sword: 45, armR: [4, -6], grip: -5, legs: [2, 2], scarf: 1 } },
  spear_vault_2: { e: { sword: 315, armR: [5, -7], grip: -4, under: true, legs: "tuck", lean: 1, scarf: 3, ne: { sword: 315, armR: [4, -8] } }, s: { sword: 270, armR: [2, -8], grip: 5, legs: [2, 2], scarf: 2, low: true, n: { sword: 135, armR: [-4, -8], grip: -5 } } },
  spear_vault_3: {
    e: { sword: 315, armR: [2, -1], grip: -4, under: true, lean: 2, bob: 1, legs: "lunge", scarf: 3, smear: [26, 24, 19, 115, -35, 3, 1], low: true, ne: { sword: 315, armR: [3, -4] } },
    s: { sword: 270, armR: [1, -4], grip: 5, bob: 1, scarf: 1, smear: [25, 24, 16, 120, -70, 3, 1], low: true, n: { sword: 135, armR: [-4, -4], grip: -5, smearBehind: true } },
  },
  spear_vault_4: {
    e: { sword: 315, armR: [2, -1], grip: -4, under: true, lean: 2, bob: 1, legs: "lunge", scarf: 2, low: true, ne: { sword: 315, armR: [3, -4] } },
    s: { sword: 270, armR: [1, -4], grip: 5, bob: 1, scarf: 2, low: true, n: { sword: 135, armR: [-4, -4], grip: -5 } },
  },

  // spin sweep: the point swung back, one wide level sweep seen from every side in turn, recover
  spear_spin_0: { e: { sword: 180, armR: [-2, -1], grip: -5, lean: -1, bob: 1, low: true }, s: { sword: 180, armR: [0, -1], grip: 5, bob: 1, lean: -1 } },
  spear_spin_1: {
    e: { sword: 0, armR: [5, -1], grip: -5, lean: 1, smear: [23.5, 29, 23, -170, 60, 3, 0.5], scarf: 1 },
    s: { sword: 0, armR: [3, -1], grip: -5, bob: 1, smear: [24.5, 29, 22, 10, -190, 3, 0.5], scarf: 1, n: { smear: [23.5, 22, 22, 200, -20, 3, 0.6], smearBehind: true } },
  },
  spear_spin_2: { e: { sword: 45, armR: [3, -2], grip: -5, lean: 1, bob: 1, scarf: 2 }, s: { ...SP_S, bob: 1, scarf: 2 } },

  // brace: low and planted on a wide stance, the point levelled at whatever comes
  spear_brace_0: { e: { sword: 45, armR: [2, -2], grip: -5, bob: 1, legs: "walkA", lean: -1 }, s: { ...SP_S, armR: [3, -2], bob: 1 } },
  spear_brace_1: { e: { sword: 0, armR: [3, 0], grip: -6, bob: 2, legs: "lunge", lean: -1, glint: [17, 2] }, s: { ...SP_S, armR: [3, -1], bob: 2, glint: [17, 2] } },
  spear_brace_2: { e: { sword: 0, armR: [3, 0], grip: -6, bob: 2, legs: "lunge", lean: -1 }, s: { ...SP_S, armR: [3, -1], bob: 2 } },

  // skewer: wound far back (two frames that tremble), one long thrust, held
  spear_skewer_0: { e: { sword: 0, armR: [-4, -2], grip: -5, lean: -3, bob: 1, scarf: 1 }, s: { sword: 90, armR: [2, -5], grip: -5, bob: 1, scarf: 1, n: { sword: 135, armR: [1, -1] } } },
  spear_skewer_1: { e: { sword: 0, armR: [-5, -2], grip: -5, lean: -3, bob: 2, scarf: 2, glint: [17, 2] }, s: { sword: 90, armR: [2, -6], grip: -5, bob: 2, scarf: 2, glint: [17, 2], n: { sword: 135, armR: [2, -1] } } },
  spear_skewer_2: {
    e: { sword: 0, armR: [5, -1], grip: -6, lean: 3, legs: "lunge", scarf: 4, lines: [[-4, 9, -3, "x"], [-6, 7, 3, "x"], [-2, 6, -5, "L"], [-3, 5, 5, "L"]] },
    s: { sword: 270, armR: [1, -5], grip: 5, legs: [0, 2], scarf: 1, star: [29, 35, 3], lines: [[-6, 6, -3, "x"], [-6, 6, 3, "x"]], low: true, n: { sword: 135, armR: [-6, -7], grip: -5, star: null, glint: [17, 3], legs: [2, 0], lines: [[-4, 9, -3, "x"], [-6, 7, 3, "x"]] } },
  },
  spear_skewer_3: { e: { sword: 0, armR: [5, -1], grip: -6, lean: 2, legs: "lunge", scarf: 2 }, s: { sword: 270, armR: [1, -4], grip: 5, legs: [0, 1], scarf: 2, low: true, n: { sword: 135, armR: [-5, -6], grip: -5, legs: [1, 0] } } },
}
for (const [n, p] of Object.entries(SPEAR)) FW(n, "spear", p)

// ---- bow ----
// carried upright in front of him with an arrow on the string; seen from the front or the back he
// holds (and shoots) it across his body, to his left
const BW_E = { sword: 0, armR: [3, -2], grip: -5, wv: "bownock" }
const BW_S = { sword: 0, armR: [4, -3], grip: -5, wv: "bownock" }
cycles("bw_", "bow", () => BW_E, () => BW_S)
// the string hand let go: flung back past his shoulder
const LOOSE = { armL: [-2, -2], w: { armL: [-6, -2] }, ne: { armL: [-2, -1] } }
const BOW = {
  bw_guard_0: { e: { ...BW_E, armR: [2, -3], bob: 1, lean: -1 }, s: { ...BW_S, armR: [3, -4], bob: 1 } },
  // draw: raise the bow with the arrow nocked, pull to half, pull to the chin (the limbs bend)
  bow_draw_0: { e: { sword: 0, armR: [5, -2], grip: -5, wv: "bownock" }, s: { sword: 0, armR: [5, -3], grip: -5, wv: "bownock" } },
  bow_draw_1: { e: { sword: 0, armR: [6, -2], grip: -8, wv: "bowhalf", lean: -1 }, s: { sword: 0, armR: [6, -3], grip: -8, wv: "bowhalf" } },
  bow_draw_2: { e: { sword: 0, armR: [6, -2], grip: -11, wv: "bowdrawn", lean: -1 }, s: { sword: 0, armR: [6, -3], grip: -11, wv: "bowdrawn" } },
  // aim: the full draw held, breathing
  bow_aim_0: { e: { sword: 0, armR: [6, -2], grip: -11, wv: "bowdrawn", lean: -1 }, s: { sword: 0, armR: [6, -3], grip: -11, wv: "bowdrawn" } },
  bow_aim_1: { e: { sword: 0, armR: [6, -2], grip: -11, wv: "bowdrawn", lean: -1, bob: 1, scarf: 1 }, s: { sword: 0, armR: [6, -3], grip: -11, wv: "bowdrawn", bob: 1, scarf: 1 } },
  // release: the string snaps forward, the arrow is gone (a streak), the string arm recoils; follow through; back to the string
  bow_release_0: {
    e: { sword: 0, armR: [7, -2], wv: "bow", lean: -1, scarf: 3, lines: [[3, 12, 0, "x"], [5, 10, -1, "L"]], ...LOOSE },
    s: { sword: 0, armR: [7, -3], wv: "bow", armL: [1, -3], scarf: 1, lines: [[3, 12, 0, "x"], [5, 10, -1, "L"]] },
  },
  bow_release_1: { e: { sword: 0, armR: [6, -2], wv: "bow", scarf: 2, ...LOOSE }, s: { sword: 0, armR: [6, -3], wv: "bow", armL: [1, -2], scarf: 2 } },
  bow_release_2: { e: { sword: 0, armR: [4, -2], grip: -5, wv: "bow" }, s: { sword: 0, armR: [4, -3], grip: -5, wv: "bow" } },
  // volley: the bow tipped up to lob the arrow, drawn down to the hip, loosed
  bow_volley_0: { e: { sword: 45, armR: [3, -4], grip: -5, wv: "bownock", lean: -1 }, s: { sword: 45, armR: [4, -4], grip: -5, wv: "bownock" } },
  bow_volley_1: { e: { sword: 45, armR: [4, -5], grip: -11, wv: "bowdrawn", lean: -1, bob: 1 }, s: { sword: 45, armR: [5, -6], grip: -8, wv: "bowhalf", bob: 1 } },
  bow_volley_2: {
    e: { sword: 45, armR: [5, -6], wv: "bow", lean: -1, scarf: 1, lines: [[3, 12, 0, "x"], [5, 10, -1, "L"]], ...LOOSE },
    s: { sword: 45, armR: [5, -6], wv: "bow", armL: [1, -1], scarf: 1, lines: [[3, 12, 0, "x"]] },
  },
  bow_volley_3: { e: { sword: 45, armR: [4, -4], grip: -5, wv: "bow", scarf: 2 }, s: { sword: 45, armR: [4, -4], grip: -5, wv: "bow", scarf: 2 } },
}
for (const [n, p] of Object.entries(BOW)) FW(n, "bow", p)

// What the runtime shows instead of a one-handed frame while he carries a two-handed weapon:
// every sp_ / bw_ frame replaces its namesake, and the one-handed attacks borrow the new moves'
// frames (same frame counts, so the old animations keep their timing).
META.two = { spear: {}, bow: {} }
for (const n of TWO_NAMES) {
  if (n.startsWith("sp_")) META.two.spear[n.slice(3)] = n
  if (n.startsWith("bw_")) META.two.bow[n.slice(3)] = n
}
Object.assign(META.two.spear, {
  slashF_0: "spear_thrust_0", slashF_1: "spear_thrust_1", slashF_2: "spear_thrust_2",
  slashB_0: "spear_thrust_0", slashB_1: "spear_thrust_1", slashB_2: "spear_thrust_2",
  thrust_0: "spear_thrust_0", thrust_1: "spear_thrust_1",
  charge_0: "spear_skewer_0", charge_1: "spear_skewer_0", charge_2: "spear_skewer_1",
  over_0: "spear_vault_3", over_1: "spear_vault_4", spin_0: "spear_spin_1",
  parry_0: "sp_guard_0", parry_1: "sp_guard_0",
})
Object.assign(META.two.bow, {
  thrust_0: "bow_aim_0", thrust_1: "bow_release_0", charge_0: "bow_draw_0", charge_1: "bow_draw_1", charge_2: "bow_draw_2",
  parry_0: "bw_guard_0", parry_1: "bw_guard_0",
})

// animations: frame names (without the direction prefix), per-frame ms, impact frame index
META.anims = {
  idle: { frames: ["idle_0", "idle_1", "idle_2", "idle_3"], ms: [450, 450, 450, 450], loop: true },
  walk: { frames: Array.from({ length: WALK_N }, (_, i) => "walk_" + i), ms: [100, 85, 85, 85, 100, 85, 85, 85], loop: true },
  run: { frames: Array.from({ length: RUN_N }, (_, i) => "run_" + i), ms: Array(RUN_N).fill(70), loop: true },
  // wind-up, smear (held a beat on impact), follow-through
  slashF: { frames: ["slashF_0", "slashF_1", "slashF_2"], ms: [90, 90, 130], impact: 1 },
  slashB: { frames: ["slashB_0", "slashB_1", "slashB_2"], ms: [90, 90, 130], impact: 1 },
  thrust: { frames: ["thrust_0", "thrust_1"], ms: [100, 250], impact: 1 },
  overhead: { frames: ["charge_1", "charge_2", "over_0", "over_1"], ms: [90, 60, 100, 260], impact: 2 },
  // spin: the same pose seen from every side in turn; the runtime starts at the current direction
  spin: { frames: ["spin_0", "spin_0", "spin_0", "spin_0", "spin_0", "spin_0"], ms: [45, 45, 45, 45, 45, 45], impact: 3, turn: true },
  charge: { frames: ["charge_0", "charge_1", "charge_2"], ms: [0, 0, 0] },
  guard: { frames: ["guard_0"], ms: [0], loop: true },
  parry: { frames: ["parry_0", "parry_1"], ms: [80, 170] },
  dodge: { frames: ["dodge_0"], ms: [400] },
  hurt: { frames: ["hurt_0"], ms: [350] },
  // celebrate: [dip, air] played `jumps` times (the runtime lifts the body during the air frame),
  // one more dip to land, then `hold` until the celebration ends
  happy: { frames: ["happy_0", "happy_1"], ms: [110, 300], jumps: 3, hold: "happy_2" },
  sit: { frames: ["sit_0", "sit_1", "sit_2", "sit_3"], ms: [700, 700, 700, 700], loop: true },
  // the idle below 30% HP (4 fps); face: the expression that goes with it
  wounded: { frames: ["wounded_0", "wounded_1", "wounded_2", "wounded_3"], ms: [250, 250, 250, 250], loop: true, face: "hurt" },
  // played once, then the frames from loopFrom on repeat (he is down) until the runtime resets him.
  // Only drawn for the directions in `dirs`; the others fall back (NE -> E, NW -> W).
  ko: { frames: ["ko_0", "ko_1", "ko_2", "ko_3", "ko_4", "ko_5", "ko_6"], ms: [130, 110, 90, 110, 160, 240, 240], loopFrom: 5, dirs: KO_DIRS },
}
// The two-handed moves. impact: the frame the hit lands on. release: the frame the arrow leaves the
// string (the runtime fires onImpact there too). hold: he stays in the last frame (or keeps looping)
// until the next action. air: [from, to) frames he is off the ground (the runtime lifts him `height`).
// turn: [from, to) frames shown from every side in turn. lunge: how far the body shoots forward on the hit.
Object.assign(META.anims, {
  spear_thrust: { frames: ["spear_thrust_0", "spear_thrust_1", "spear_thrust_2"], ms: [110, 100, 170], impact: 1, lunge: 0.3 },
  spear_vault: { frames: ["spear_vault_0", "spear_vault_1", "spear_vault_2", "spear_vault_3", "spear_vault_4"], ms: [120, 130, 130, 90, 240], impact: 3, air: [1, 3], height: 0.9, lunge: 0.25 },
  spear_spin: { frames: ["spear_spin_0", ...Array(6).fill("spear_spin_1"), "spear_spin_2"], ms: [110, 45, 45, 45, 45, 45, 45, 150], impact: 3, turn: [1, 7], lunge: 0 },
  spear_brace: { frames: ["spear_brace_0", "spear_brace_1", "spear_brace_2"], ms: [110, 120, 300], hold: true },
  spear_skewer: { frames: ["spear_skewer_0", "spear_skewer_1", "spear_skewer_0", "spear_skewer_1", "spear_skewer_2", "spear_skewer_3"], ms: [100, 100, 100, 100, 110, 300], impact: 4, lunge: 0.45 },
  bow_draw: { frames: ["bow_draw_0", "bow_draw_1", "bow_draw_2"], ms: [110, 110, 140], hold: true },
  bow_aim: { frames: ["bow_aim_0", "bow_aim_1"], ms: [260, 260], loop: true, hold: true },
  bow_release: { frames: ["bow_aim_0", "bow_release_0", "bow_release_1", "bow_release_2"], ms: [50, 70, 130, 160], release: 1, impact: 1, lunge: 0 },
  bow_quick: { frames: ["bow_draw_0", "bow_draw_2", "bow_release_0", "bow_release_1"], ms: [70, 80, 70, 150], release: 2, impact: 2, lunge: 0 },
  bow_volley: { frames: ["bow_volley_0", "bow_volley_1", "bow_volley_2", "bow_volley_3"], ms: [120, 180, 90, 210], release: 2, impact: 2, lunge: 0 },
})
META.faces = { S: [9, 6], E: [7, 6], NE: [3, 4], names: ["neutral", "blink", "happy", "angry", "determined", "surprised", "sad", "hurt"] }
META.dirs = DRAWN

// review strips (not part of the sheet): body + sword, as the game shows them
const strip = (name, list) => sprite(name, { w: 64 * list.length, h: 56 }, ...list.map((n, i) => stamp("_pv_" + n, i * 64, 0)))
for (const d of DRAWN) {
  strip(`zz_${d}_idle`, ["idle_0", "idle_1", "idle_2", "idle_3"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_walk`, ["walk_0", "walk_1", "walk_2", "walk_3"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_walk2`, ["walk_4", "walk_5", "walk_6", "walk_7"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_run`, ["run_0", "run_1", "run_2", "run_3"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_slash`, ["slashF_0", "slashF_1", "slashF_2"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_slashB`, ["slashB_0", "slashB_1", "slashB_2"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_thrust`, ["thrust_0", "thrust_1", "charge_0", "charge_1"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_heavy`, ["over_0", "over_1", "spin_0", "guard_0"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_misc`, ["parry_0", "parry_1", "dodge_0", "hurt_0"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_sit`, ["sit_0", "sit_1", "sit_2", "sit_3"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_happy`, ["idle_0", "happy_0", "happy_1", "happy_2"].map((n) => `${d}_${n}`))
}
// idle next to wounded (with the hurt face, as the game shows it)
const hurtFace = (d, n, x) => { const f = META.frames[n].face, fd = d === "W" ? "E" : d === "NW" ? "NE" : d; return f && META.faces[fd] ? [stamp(`face_${fd}_hurt`, x + 8 + f[0], 8 + f[1])] : [] }
for (const d of DRAWN) {
  sprite(`zz_wounded_${d}`, { w: 64 * 8, h: 56 },
    ...[0, 1, 2, 3].map((i) => stamp(`_pv_${d}_idle_${i}`, i * 64, 0)),
    ...[0, 1, 2, 3].flatMap((i) => [stamp(`_pv_${d}_wounded_${i}`, (4 + i) * 64, 0), ...hurtFace(d, `${d}_wounded_${i}`, (4 + i) * 64)]))
}
for (const d of KO_DIRS) {
  sprite(`zz_ko_${d}`, { w: 64 * 7, h: 56 }, ...[0, 1, 2, 3, 4, 5, 6].map((i) => stamp(`_pv_${d}_ko_${i}`, i * 64, 0, d === "W" ? { flip: "x" } : {})))
}
// every frame of one direction on one page
const PAGE = ["idle", "walk", "run", "slash", "slashB", "thrust", "heavy", "misc", "happy"]
for (const d of DRAWN) sprite(`zz_all_${d}`, { w: 256, h: 56 * PAGE.length }, ...PAGE.map((p, i) => stamp(`zz_${d}_${p}`, 0, i * 56)))
// the six directions as the game shows them: W and NW mirrored
const SHOWN = { S: "S front", E: "E side", NE: "NE back 3/4", N: "N back", NW: "NW (mirrored)", W: "W (mirrored)" }
for (const f of ["idle_0", "walk_0", "slashF_1", "guard_0", "happy_2"]) {
  sprite(f === "idle_0" ? "zz_dirs" : "zz_dirs_" + f, { w: 64 * DRAWN.length, h: 64 },
    ...DRAWN.flatMap((d, i) => [
      stamp(`_pv_${d}_${f}`, i * 64, 8, d === "W" || d === "NW" ? { flip: "x" } : {}),
      text(i * 64 + 32, 1, SHOWN[d], "k", { align: "c" }),
    ]))
}
// the bare bodies (no weapon), for comparing with the reference sheet
sprite("zz_bare", { w: W * DRAWN.length, h: H }, ...DRAWN.map((d, i) => stamp(`${d}_idle_0`, i * W, 0)))
sprite("zz_faces", { w: 10 * 8, h: 19 }, ...META.faces.names.flatMap((n, i) => [stamp(`face_S_${n}`, i * 10, 0), stamp(`face_E_${n}`, i * 10, 7), stamp(`face_NE_${n}`, i * 10, 14)]))
// the spear in all eight directions, on grass and on a dark background (review only)
sprite("zz_spear", { w: WS * 8, h: WS * 2 }, rect(0, 0, WS * 8, WS, "#6fbf5a"), rect(0, WS, WS * 8, WS, "#1d1a2b"),
  ...ANGLES.flatMap((a, i) => [stamp(`weapon_spear_${a}`, i * WS, 0), stamp(`weapon_spear_${a}`, i * WS, WS)]))
sprite("zz_weapons", { w: WS * Object.keys(WEAPONS).length, h: WS * 2 }, ...Object.keys(WEAPONS).flatMap((id, i) => [stamp(`weapon_${id}_0`, i * WS, 0), stamp(`weapon_${id}_45`, i * WS, WS)]))
// the bow family in all eight directions (review only)
sprite("zz_bows", { w: WS * 8, h: WS * 4 }, rect(0, 0, WS * 8, WS * 2, "#6fbf5a"), rect(0, WS * 2, WS * 8, WS * 2, "#e8e4d8"),
  ...["bow", "bownock", "bowhalf", "bowdrawn"].flatMap((id, j) => ANGLES.map((a, i) => stamp(`weapon_${id}_${a}`, i * WS, j * WS))))

// the two-handed weapons (review only): the carried poses in all six views, and every new move
// seen from the side and from the front (and from behind), as the game shows them
{
  const pv = (n, d, x, y) => clip([x, y, 56, 56], stamp(`_pv_${d}_${n}`, x - 4, y, d === "W" || d === "NW" ? { flip: "x" } : {}))
  const BG = "#6fbf5a"
  for (const [id, pre] of [["spear", "sp_"], ["bow", "bw_"]]) {
    const carried = [pre + "idle_0", pre + "walk_1", pre + "walk_5", pre + "run_1", pre + "guard_0", ...(id === "spear" ? ["sp_hurt_0", "sp_happy_1"] : [])]
    sprite(`zz_two_${id}_grip`, { w: 56 * carried.length + 40, h: 56 * DRAWN.length + 8 }, rect(0, 0, 56 * carried.length + 40, 56 * DRAWN.length + 8, BG),
      ...carried.map((n, i) => text(40 + i * 56 + 28, 1, n.replace(/_\d$/, "").replace("_", " "), "k", { align: "c" })),
      ...DRAWN.flatMap((d, j) => [text(2, 8 + j * 56 + 26, d, "k"), ...carried.map((n, i) => pv(n, d, 40 + i * 56, 8 + j * 56))]))
    const moves = Object.keys(META.anims).filter((a) => a.startsWith(id + "_"))
    const uniq = (a) => [...new Set(META.anims[a].frames)]
    const cols = Math.max(...moves.map((a) => uniq(a).length))
    for (const [tag, dirs] of [["", ["E", "S"]], ["_back", ["NE", "N"]]]) {
      const half = cols * 64 + 4, w = 56 + half * 2, pv = (n, d, x, y) => stamp(`_pv_${d}_${n}`, x, y)
      sprite(`zz_two_${id}_moves${tag}`, { w, h: moves.length * 56 + 8 }, rect(0, 0, w, moves.length * 56 + 8, BG),
        ...dirs.map((d, k) => text(56 + k * half + 4, 1, SHOWN[d], "k")),
        ...moves.flatMap((a, j) => [
          text(2, 8 + j * 56 + 22, a.replace(id + "_", ""), "k"),
          ...dirs.flatMap((d, k) => uniq(a).map((n, i) => pv(n, d, 56 + k * half + i * 64, 8 + j * 56))),
        ]))
    }
  }
}

sheet("hero-gear", ["gear_*"], { cols: 41 })
META.gear = GEAR

// ---------------------------------------------------------------------------------------------
// Gear contact sheet (review only): plain, each piece, all four; S E NE N; idle, walk, attack;
// on grass green and on a dark background. Composed like the runtime does: body, overlays, weapon.
// ---------------------------------------------------------------------------------------------
{
  const CW = 52, CH = 46
  const worn = (name, gear, x, y) => {
    const w = META.frames[name].wp, wn = `weapon_sword_${w[2]}`
    const sw = stamp(wn, w[0] - WA + x, w[1] - WA + y)
    return clip([x - 2, y, CW, GY + 2], ...(w[3] ? [sw] : []), stamp(name, x, y),
      ...GEAR.filter((g) => gear.includes(g)).map((g) => stamp(`gear_${g}_${name}`, x, y)),
      ...(w[3] ? [] : [sw, rect(w[0] + x, w[1] + y, 2, 2, "s")]))
  }
  const SETS = [["plain", []], ...GEAR.map((g) => [g, [g]]), ["all four", GEAR]]
  const COLS = ["S", "E", "NE", "N"].flatMap((d) => ["idle_0", "walk_1", "slashF_1"].map((f) => `${d}_${f}`))
  const LW = 44, half = COLS.length * CW + LW, Hh = SETS.length * CH + 10
  sprite("zz_gear_sheet", { w: half * 2, h: Hh },
    rect(0, 0, half, Hh, "#6fbf5a"), rect(half, 0, half, Hh, "#1d1a2b"),
    ...[0, 1].flatMap((bg) => [
      ...COLS.map((c, i) => text(bg * half + LW + i * CW + CW / 2, 2, c.replace("_", " ").replace(/_\d$/, "").replace("slashF", "slash"), bg ? "w" : "k", { align: "c" })),
      ...SETS.flatMap(([label, gear], j) => [
        text(bg * half + 2, 10 + j * CH + 20, label.replace("furscarf", "fur scarf"), bg ? "w" : "k"),
        ...COLS.map((c, i) => worn(c, gear, bg * half + LW + i * CW + 2, 10 + j * CH + 2)),
      ]),
    ]))
  // close-ups, one page per direction: columns idle / walk / attack, rows = SETS
  for (const d of ["S", "E", "NE", "N"]) sprite("zz_gear_" + d, { w: 3 * CW * 2, h: SETS.length * CH },
    rect(0, 0, 3 * CW, SETS.length * CH, "#6fbf5a"), rect(3 * CW, 0, 3 * CW, SETS.length * CH, "#1d1a2b"),
    ...SETS.flatMap(([, gear], j) => ["idle_0", "walk_1", "slashF_1", "run_1", "over_0", "hurt_0"].map((f, i) => worn(d + "_" + f, gear, i * CW + 2, j * CH + 2))))
  // one piece at a time, big: the four idles, a side run and a back run
  SETS.forEach(([label, gear]) => sprite("zz_gz_" + label.replace(" ", ""), { w: 6 * 46, h: CH - 6 }, rect(0, 0, 3 * 46, CH, "#6fbf5a"), rect(3 * 46, 0, 3 * 46, CH, "#1d1a2b"),
    ...["S_idle_0", "E_idle_0", "E_run_1", "NE_idle_0", "N_idle_0", "N_run_1"].map((f, i) => worn(f, gear, i * 46 - 1, 0))))
  // all six views with everything on (W and NW as drawn, before the runtime mirrors them)
  const D6 = ["S", "E", "NE", "N", "NW", "W"]
  sprite("zz_gear_dirs", { w: D6.length * CW * 2, h: CH * 2 }, rect(0, 0, D6.length * CW * 2, CH * 2, "#6fbf5a"),
    ...D6.flatMap((d, i) => [worn(`${d}_idle_0`, GEAR, i * CW * 2 + 2, 2), worn(`${d}_run_1`, GEAR, i * CW * 2 + CW + 2, 2),
      worn(`${d}_over_0`, GEAR, i * CW * 2 + 2, CH + 2), worn(`${d}_hurt_0`, GEAR, i * CW * 2 + CW + 2, CH + 2)]))
}

sheet("hero", ["S_*", "E_*", "NE_*", "N_*", "NW_*", "W_*", "face_*", "weapon_*"], { cols: 12 })
console.log("@@HEROMETA" + JSON.stringify(META))
// the walk and run cycles on one page (review only): tight cells, as the game shows them
const wcell = (d, a, i, x, y) => clip([x, y, 44, 46], stamp(`_pv_${d}_${a}_${i}`, x - 10, y - 10, d === "W" || d === "NW" ? { flip: "x" } : {}))
const wrow = (d, a, n, y) => Array.from({ length: n }, (_, i) => wcell(d, a, i, i * 44, y))
for (const d of DRAWN) sprite(`zz_loco_${d}`, { w: 44 * WALK_N, h: 92 }, ...wrow(d, "walk", WALK_N, 0), ...wrow(d, "run", RUN_N, 46))
sprite("zz_walk2", { w: 44 * WALK_N, h: 138 }, ...wrow("E", "walk", WALK_N, 0), ...wrow("S", "walk", WALK_N, 46), ...wrow("E", "run", RUN_N, 92))
// zz_vault: the vault in all six views (review only)
sprite("zz_vault", { w: 64 * 5, h: 56 * DRAWN.length }, rect(0, 0, 64 * 5, 56 * DRAWN.length, "#6fbf5a"),
  ...DRAWN.flatMap((d, j) => [0, 1, 2, 3, 4].map((i) => stamp(`_pv_${d}_spear_vault_${i}`, i * 64, j * 56, d === "W" || d === "NW" ? { flip: "x" } : {}))))
