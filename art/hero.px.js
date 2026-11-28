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
    const n = Math.max(0, 2 - lift)
    b.rect(x, 34, 3, n, far ? "P" : "p")
    const by = 34 + n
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
  passA: `
....ppppppp.....
....PPPpppp.....
...BBBPpppp.....
...BBB.bbbb.....
.......bbbbb....`,
  walkB: `
....ppppppp.....
...ppppPPPPP....
..pppp...PPPP...
.bbbb.....BBBB..
.bbbb.....BBBBB.`,
  passB: `
....ppppppp.....
....pppPPPP.....
...bbbpPPPP.....
...bbb.BBBB.....
.......BBBBB....`,
  runA: `
...pppppppp.....
.PPPPPpppppp....
BBBPP....pppbb..
BB.........bbbb.
................`,
  runB: `
...pppppppp.....
BBPPPPppppp.....
BBBP...pppp.....
.......bbbb.....
.......bbbbb....`,
  runC: `
...pppppppp.....
.pppppPPPPPP....
bbbpp....PPPBB..
bb.........BBBB.
................`,
  runD: `
...pppppppp.....
bbppppPPPPP.....
bbbp...PPPP.....
.......BBBB.....
.......BBBBB....`,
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
    ax: 6, ay: 1, h: rows(`
      ..................r.L...
      nnnnnnnnnnnnnnnnnnyLLLL.
      nnnnnnnnnnnnnnnnnnyGGGGL
      ..................r.G...`),
  },
  // the bow is held at the grip; the arrow direction is its "blade" direction
  bow: {
    ax: 4, ay: 7, h: rows(`
      Cn......
      C.n.....
      C..n....
      C...n...
      C....n..
      C....n..
      C.....n.
      C.....n.
      C.....n.
      C.....n.
      C....n..
      C....n..
      C...n...
      C..n....
      C.n.....
      Cn......`),
  },
  bowdrawn: {
    ax: 9, ay: 7, h: rows(`
      .....Cn......
      ....C..n.....
      ....C...n....
      ...C.....n...
      ..C.......n..
      ..C.......n..
      .C.........n.
      CGGGGGGGGGGnGL
      CGGGGGGGGGGnGL
      .C.........n.
      ..C.......n..
      ..C.......n..
      ...C.....n...
      ....C...n....
      ....C..n.....
      .....Cn......`),
  },
}
const WS = 44, WA = 21 // weapon sprite size and where the hand sits in it
function weaponBuf(id, a) {
  const wp = WEAPONS[id]
  const b = new Buf(WS, WS)
  a = ((Math.round(a / 45) * 45) % 360 + 360) % 360
  if (wp.d && a % 90 !== 0) {
    const g = wp.d
    for (let j = 0; j < g.length; j++) for (let i = 0; i < g[j].length; i++) {
      let dx = i - wp.dax, dy = j - wp.day      // pointing up-right
      if (a === 135 || a === 225) dx = 1 - dx
      if (a === 225 || a === 315) dy = 1 - dy
      b.set(WA + dx, WA + dy, g[j][i])
    }
  } else {
    // turn the right-pointing drawing about the centre of the hand (inverse mapping, no holes)
    const g = wp.h, c = Math.cos(rad(a)), sn = Math.sin(rad(a))
    for (let y = 0; y < WS; y++) for (let x = 0; x < WS; x++) {
      const xd = x + 0.5 - (WA + 1), yd = y + 0.5 - (WA + 1)
      const xs = Math.floor(xd * c - yd * sn + wp.ax + 1), ys = Math.floor(xd * sn + yd * c + wp.ay + 1)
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
function place(src, { rot, cx, bottom }) {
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
  const out = new Buf(), ox = Math.round(cx - (x0 + x1) / 2), oy = bottom - y1
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out.set(x + ox, y + oy, t.d[y][x])
  return out
}

function compose(dir, s) {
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
  // near: the weapon arm lies over the shirt (W), so its sleeve is one tone lighter than the shirt
  const swordArm = layer((l) => arm(l, sx + tx, sy + ty, hand[0], hand[1], false, ...(D.near ? ["w", "c"] : [])))
  const offArm = layer((l) => {
    const [ox, oy, ohx, ohy] = D.off
    const [bx, by] = s.armL || [0, 0]
    arm(l, ox + tx, oy + ty, ohx + bx + tx, ohy + by + ty, !!D.cuff)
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
  })
  const head = layer((l) => l.grid(hx, hy, s.eyes && D.xe ? xEyes(D.head, ...D.xe) : D.head))
  const scarf = layer((l) => {
    const v = s.scarf || 0, td = s.tailDx || 0
    if (D.side) l.grid(11 + tx, 25 + ty, SCARF_E[v])
    else {
      const back = dir === "N"
      l.grid(back ? 29 + tx - td : 14 + tx + td, 27 + ty, TAILS[v % 3], back)
      l.grid(18 + tx, 26 + ty, WRAP, back)
    }
  })

  const armsBehind = dir === "N" ? !s.armsFront : !!s.armsBehind
  if (D.side) {
    // the far arm goes behind the body, the near arm over it
    const swordBehind = far || armsBehind, offOver = far || !!s.offFront
    if (!offOver) b.over(offArm, null)
    if (swordBehind) b.over(swordArm, null)
    b.over(legs, null).over(torso, null)
    b.over(scarf, "K").over(head, "K")
    if (offOver) b.over(offArm, "K")
    if (!swordBehind) {
      b.over(swordArm, "K")
      // over the shirt the lighter sleeve reads by itself: no dark halo there (it would eat the tiny torso)
      if (D.near) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (b.d[y][x] === "K" && torso.d[y][x] !== "." && scarf.d[y][x] === "." && head.d[y][x] === ".") b.d[y][x] = torso.d[y][x]
      }
    }
  } else if (armsBehind) {
    if (!s.swordFront) b.over(swordArm, null)
    b.over(offArm, null)
    b.over(legs, "K").over(torso, "K").over(scarf, "K").over(head, "K")
    if (s.swordFront) b.over(swordArm, "K")
  } else {
    b.over(legs, null).over(torso, null)
    b.over(scarf, "K").over(head, null)
    b.over(offArm, "K").over(swordArm, "K")
  }
  if (s.xf) b = place(b, s.xf) // K.O.: the whole body tumbles / lies down
  b.outline("k", "o")
  if (s.fx) s.fx(b)
  if (s.smear || s.star) {
    const sm = layer((l) => { if (s.smear) smear(l, ...s.smear); if (s.star) star(l, ...s.star) })
    if (s.smearBehind) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b.d[y][x] === ".") b.d[y][x] = sm.d[y][x] }
    else b.over(sm, null)
  }
  // nothing may reach below the soles
  for (let y = GY + 2; y < H; y++) for (let x = 0; x < W; x++) b.d[y][x] = "."
  const a = s.sword === undefined || s.sword === null ? 45 : ((s.sword % 360) + 360) % 360
  // wfree: the weapon has left his hand: [x, y, angle, planted]. It is drawn behind the body, no fist over it.
  if (s.wfree) return { b, face: null, w: [s.wfree[0], s.wfree[1], s.wfree[2], 1, s.wfree[3] ? 1 : 0] }
  return { b, face: D.face && !s.xf ? [hx + D.face[0], hy + D.face[1]] : null, w: [hand[0], hand[1], a, (far || armsBehind) && !s.swordFront ? 1 : 0] }
}

function F(name, dir, s = {}) {
  const { b, face, w } = compose(dir, s)
  sprite(name, { w: W, h: H }, b.str())
  META.frames[name] = face ? { face, wp: w } : { wp: w }
  // the sword must stay above the ground line in every frame
  const low = w[1] - WA + WBUF[`sword_${w[2]}`].bottom()
  if (low > GY + 1 && !s.wfree) console.log(`!! ${name}: sword reaches y=${low}, below the ground line ${GY + 1}`)
  // review sprite with the sword layered in, like the runtime does (64x56, body at 8,8)
  const P = 8, wn = `weapon_sword_${w[2]}`
  sprite("_pv_" + name, { w: W + 2 * P, h: H + 2 * P }, clip([0, 0, W + 2 * P, GY + 2 + P],
    ...(w[3] ? [stamp(wn, w[0] - WA + P, w[1] - WA + P)] : []),
    stamp(name, P, P),
    ...(w[3] ? [] : [stamp(wn, w[0] - WA + P, w[1] - WA + P), rect(w[0] + P, w[1] + P, 2, 2, "s")])))
  return name
}

// ---------------------------------------------------------------------------------------------
// Frames. A pose: bob / lean (px), legs, armR (weapon hand offset), sword (deg), armL, scarf,
// smear [cx, cy, r, a0, a1, thick, squash], star [x, y, r].
// ---------------------------------------------------------------------------------------------
// front view; "towards the camera" is down. legs: boot lifts. The poses are WRITTEN with the weapon
// hand on screen left and mirrored when the frames are built (mirrorPose), so on screen the weapon
// is in his left hand: screen right in the front view, screen left in the back view.
const POSE_S = {
  idle_0: { sword: 135 },
  idle_1: { sword: 135, scarf: 1 },
  idle_2: { sword: 135, bob: 1 },
  idle_3: { sword: 135, bob: 1, scarf: 2 },
  walk_0: { sword: 135, legs: [0, 1], armR: [0, -1], armL: [0, 1], scarf: 1 },
  walk_1: { sword: 135, bob: 1, scarf: 2 },
  walk_2: { sword: 135, legs: [1, 0], armR: [0, 1], armL: [0, -1], scarf: 1 },
  walk_3: { sword: 135, bob: 1 },
  run_0: { sword: 135, legs: [0, 2], armR: [0, -2], armL: [0, 1], scarf: 1 },
  run_1: { sword: 135, bob: 1, armR: [0, -1], scarf: 2, tailDx: -1 },
  run_2: { sword: 135, legs: [2, 0], armR: [0, 1], armL: [0, -2], scarf: 1 },
  run_3: { sword: 135, bob: 1, armL: [0, -1], tailDx: -1 },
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
  walk_0: { sword: 45, legs: "walkA", bob: 1, armR: [-3, 0], armL: [2, 0], scarf: 1, t: { back: [-1, 0], sword: 135 } },
  walk_1: { sword: 45, legs: "passA", armR: [-2, 0], scarf: 2, t: { back: [0, 0], sword: 135 } },
  walk_2: { sword: 45, legs: "walkB", bob: 1, armR: [-1, 0], armL: [-1, 0], scarf: 1, t: { back: [1, 0], sword: 135 } },
  walk_3: { sword: 45, legs: "passB", armR: [-2, 0], t: { back: [0, 0], sword: 135 } },
  run_0: { sword: 45, legs: "runA", lean: 1, armR: [-3, 0], armL: [3, -1], scarf: 3, t: { back: [-1, 0], sword: 135 } },
  run_1: { sword: 45, legs: "runB", lean: 1, bob: 1, armR: [-2, 0], scarf: 4, t: { back: [0, 0], sword: 135 } },
  run_2: { sword: 45, legs: "runC", lean: 1, armR: [0, -1], armL: [-1, 0], scarf: 3, t: { back: [2, -1], sword: 135 } },
  run_3: { sword: 45, legs: "runD", lean: 1, bob: 1, armR: [-2, 0], scarf: 4, t: { back: [0, 0], sword: 135 } },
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

// animations: frame names (without the direction prefix), per-frame ms, impact frame index
META.anims = {
  idle: { frames: ["idle_0", "idle_1", "idle_2", "idle_3"], ms: [450, 450, 450, 450], loop: true },
  walk: { frames: ["walk_0", "walk_1", "walk_2", "walk_3"], ms: [140, 140, 140, 140], loop: true },
  run: { frames: ["run_0", "run_1", "run_2", "run_3"], ms: [95, 95, 95, 95], loop: true },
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
  // played once, then the frames from loopFrom on repeat (he is down) until the runtime resets him.
  // Only drawn for the directions in `dirs`; the others fall back (NE -> E, NW -> W).
  ko: { frames: ["ko_0", "ko_1", "ko_2", "ko_3", "ko_4", "ko_5", "ko_6"], ms: [130, 110, 90, 110, 160, 240, 240], loopFrom: 5, dirs: KO_DIRS },
}
META.faces = { S: [9, 6], E: [7, 6], NE: [3, 4], names: ["neutral", "blink", "happy", "angry", "determined", "surprised", "sad", "hurt"] }
META.dirs = DRAWN

// review strips (not part of the sheet): body + sword, as the game shows them
const strip = (name, list) => sprite(name, { w: 64 * list.length, h: 56 }, ...list.map((n, i) => stamp("_pv_" + n, i * 64, 0)))
for (const d of DRAWN) {
  strip(`zz_${d}_idle`, ["idle_0", "idle_1", "idle_2", "idle_3"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_walk`, ["walk_0", "walk_1", "walk_2", "walk_3"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_run`, ["run_0", "run_1", "run_2", "run_3"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_slash`, ["slashF_0", "slashF_1", "slashF_2"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_slashB`, ["slashB_0", "slashB_1", "slashB_2"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_thrust`, ["thrust_0", "thrust_1", "charge_0", "charge_1"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_heavy`, ["over_0", "over_1", "spin_0", "guard_0"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_misc`, ["parry_0", "parry_1", "dodge_0", "hurt_0"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_sit`, ["sit_0", "sit_1", "sit_2", "sit_3"].map((n) => `${d}_${n}`))
  strip(`zz_${d}_happy`, ["idle_0", "happy_0", "happy_1", "happy_2"].map((n) => `${d}_${n}`))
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
sprite("zz_weapons", { w: WS * 6, h: WS * 2 }, ...Object.keys(WEAPONS).flatMap((id, i) => [stamp(`weapon_${id}_0`, i * WS, 0), stamp(`weapon_${id}_45`, i * WS, WS)]))

sheet("hero", ["S_*", "E_*", "NE_*", "N_*", "NW_*", "W_*", "face_*", "weapon_*"], { cols: 12 })
console.log("@@HEROMETA" + JSON.stringify(META))
