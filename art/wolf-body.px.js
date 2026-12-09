// Red Rumble – THE wolf body, shared by every wolf in the game so they cannot drift apart:
//   the Plains wolf (wolf.px.js), the Whiteout Wolf (snow-enemies.px.js) and the Magma Hound (rift-enemies.px.js).
// One side view facing screen-LEFT, an 80x48 cell, soles on one row. A pose lists the chest, hip, head,
// shoulders / hips and paws; elbows, knees and hocks are solved (elbows point back, knees forward, hocks
// back), the parts are tapered tubes with a lit back / shadowed belly, the head is a hand-drawn grid.
// Proportions follow a real wolf in side view: body ~1.45x the shoulder height, deep chest, tucked waist,
// legs about half the shoulder height below the brisket, head + neck ~1/3 of the body length.
// Everything is drawn in the PLAINS wolf's palette keys:
//   k outline · K soft inner outline · D F f l fur (far side, shadow, base, light) · C c cream (shade, base)
//   y eye · E pupil + nose · w teeth, claws · R r mouth, tongue
// A variant calls build(pose) and then paint(result, maps) to move those keys to its own palette (per part),
// and draws its overlays (frost, lava cracks, a flame over the tail ...) on top. Never change a shape here
// for one variant only.
// Needs enemy-lib.px.js included first. Everything hangs off globalThis.WOLFBODY.

globalThis.WOLFBODY = (() => {
const { Buf, G } = globalThis.EL

const W = 80, H = 48
const OX = 10, OY = 4 // poses are written in a local space; this moves them into the cell
const GY = 39 // local sole row
const ANCHOR = [OX + 33, OY + GY + 2] // feet: x under the body's middle, y just below the sole outline


// ---------------------------------------------------------------------------------------------
// heads (facing left). k outline is added later; F is also the brow / lip line.
// Long muzzle (~40% of the head), flat forehead with a small stop, ears set back on the skull.
// ---------------------------------------------------------------------------------------------
const HEADS = {
  // closed jaws, teeth bared
  snarl: G("snarl", `
    ..........F...l..
    .........FFF.lfF.
    .........FFfllfF.
    ........llllfffF.
    ......lllffffffFF
    .....llyEFfffffff
    EllllllFfffffffF.
    EElllllllfffffF..
    .cwcwcwcccffFF...
    ..FFFFFFFccFF....
    ...cccccCCC......`),
  // jaws wide open
  open: G("open", `
    ..........F...l..
    .........FFF.lfF.
    .........FFfllfF.
    ........llllfffF.
    ......lllffffffFF
    .....llyEFfffffff
    EllllllFfffffffF.
    EElllllllfffffF..
    .cwcwcwccfffFF...
    ..wRRRRRRcfFF....
    ...RRrrrRRcF.....
    ...wRrrrrRcF.....
    ..cwcwcwccC......
    ...ccccccC.......`),
  // muzzle pointing at the sky, ears laid back
  howl: G("howl", `
    ..E...........
    .Ell..........
    .cllf.........
    .wcllf........
    ..Rclff.......
    ..wRcllf......
    ...cRllff.....
    ...cclFFff....
    ....cllfffff..
    ....clllffffF.
    .....llfffFlfF
    .....clfffffFF
    ......cffffFF.
    ......ccfff...`),
}
HEADS.hurt = HEADS.open.map((r) => r.replace("yE", "FF")) // eye squeezed shut
// where the neck meets the skull, in grid pixels
const NECK_AT = { snarl: [13, 7], open: [13, 7], hurt: [13, 7], howl: [9, 11] }

const L = ([x, y]) => [x + OX, y + OY]
const layer = (fn) => { const b = new Buf(W, H); fn(b); return b }

// two-bone joint between a and b (bone lengths la, lb); side = which way it bends
function joint(a, b, la, lb, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dist = Math.hypot(dx, dy) || 0.01
  const d = Math.min(Math.max(dist, Math.abs(la - lb) + 0.01), la + lb - 0.01)
  const x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x))
  const k = dist > la + lb ? dist / (la + lb) : 1 // overstretched: keep the proportions
  return [a[0] + (dx / dist) * x * k + (-dy / dist) * h * side, a[1] + (dy / dist) * x * k + (dx / dist) * h * side]
}

// paw: flat on the ground (toes forward = left) or a fist in the air with optional claws
function paw(b, [x, y], k, flat, claws) {
  if (flat) { b.rect(x - 2, y - 1, 4, 2, k); b.set(x - 3, y, k) }
  else b.disc(x, y, 1.6, k)
  if (claws) {
    const [dx, dy] = claws
    for (const o of [-1, 0, 1]) b.set(x + dx * 2 - dy * o * 1.4 + dx * (o === 0 ? 1 : 0), y + dy * 2 + dx * o * 1.4 + dy * (o === 0 ? 1 : 0), "w")
  }
}
// front leg: [shoulder, paw, wrist?]. Upper arm slopes back to the elbow, long straight forearm,
// short pastern. The elbow always points back.
function frontLeg(b, [s, p, w], far, flat, claws) {
  const k = far ? "F" : "f"
  w = w || [p[0] + 0.5, p[1] - 4]
  const e = joint(s, w, 5.5, 8, -1)
  b.path([L(s), L(e), L(w), L(p)], [2.9, 2, 1.3, 1.1], k)
  far ? b.rim("F", null, "D") : b.rim("f", "l", "F")
  paw(b, L(p), far ? "C" : "c", flat, claws)
}
// hind leg: [hip, paw, hock?]. Heavy thigh forward to the knee (stifle), shin back to the hock,
// thin near-vertical cannon to the paw: the hock always points back.
function hindLeg(b, [t, p, hk], far, flat) {
  const k = far ? "F" : "f"
  hk = hk || [p[0] + 3.5, p[1] - 7]
  const kn = joint(t, hk, 7.5, 7.5, 1)
  b.disc(...L(t), 3.8, k)
  b.path([L(t), L(kn), L(hk), L(p)], [3.5, 2.2, 1.3, 1.1], k)
  far ? b.rim("F", null, "D") : b.rim("f", "l", "F")
  paw(b, L(p), far ? "C" : "c", flat)
}
// ---------------------------------------------------------------------------------------------
// one frame from a pose
// ---------------------------------------------------------------------------------------------
function build(p) {
  const b = new Buf(W, H)
  const flat = (pt) => pt[1] >= GY - 1
  const [hx, hy, hv] = p.head
  const ch = L(p.ch), hp = L(p.hp)

  const tail = layer((t) => {
    const pts = p.tail.map(L)
    t.path(pts, [1.7, 2.9, 1.5], "f")
    t.rim("f", "l", "F")
    t.disc(...pts[2], 1.4, "F")
  })
  const farLegs = layer((t) => { hindLeg(t, p.hf, true, flat(p.hf[1])) })
  const farFront = layer((t) => { frontLeg(t, p.ff, true, flat(p.ff[1]), p.ffClaws) })
  const torso = layer((t) => {
    const na = NECK_AT[hv], nk = [hx + na[0] + OX, hy + na[1] + OY]
    // deep ribcage, belly tucked up to a narrow waist, rounded croup
    const bx = hp[0] - ch[0], by = hp[1] - ch[1], bl = Math.hypot(bx, by) || 1
    const ws = [ch[0] + bx * 0.66 + (by / bl) * 1.2, ch[1] + by * 0.66 - (bx / bl) * 1.2]
    t.disc(ch[0], ch[1], 5.9, "f")
    t.disc(ch[0] + (bx / bl) * 5, ch[1] + (by / bl) * 5, 5.5, "f")
    t.limb(ch[0] + (bx / bl) * 5, ch[1] + (by / bl) * 5, ...ws, 5.3, 3.4, "f")
    t.limb(...ws, hp[0], hp[1] - 0.5, 3.4, 4.4, "f")
    // neck: thick at the shoulders, with a ruff under the throat
    t.limb(ch[0] - 1, ch[1] - 1.5, ...nk, 5.2, 3.6, "f")
    const dx = nk[0] - ch[0], dy = nk[1] - ch[1], dl = Math.hypot(dx, dy) || 1
    t.disc(ch[0] + dx * 0.45 + (dy / dl) * 2.5, ch[1] + dy * 0.45 - (dx / dl) * 2.5 + 1, 3.2, "f")
    // withers: a small hump of longer fur over the shoulder blades
    t.set(ch[0] + 1, ch[1] - 6, "f"); t.set(ch[0] + 2, ch[1] - 6, "f"); t.set(ch[0] + 3, ch[1] - 6, "f")
    // planes: lit along the back, shadow under the belly (per column, light from the top-left)
    for (let x = 0; x < W; x++) {
      let y0 = 0, y1 = H - 1
      while (y0 < H && t.d[y0][x] === ".") y0++
      if (y0 === H) continue
      while (t.d[y1][x] === ".") y1--
      const h = y1 - y0 + 1, lit = h > 9 ? 2 : 1, dark = Math.max(1, Math.round(h * 0.3))
      for (let y = y0; y <= y1; y++) if (t.d[y][x] === "f") t.d[y][x] = y < y0 + lit ? "l" : y > y1 - dark ? "F" : "f"
    }
    // cream throat and chest front
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (t.d[y][x] === ".") continue
      const inChest = (x - (ch[0] - 5)) ** 2 + (y - (ch[1] + 2)) ** 2 <= 17
      const inThroat = (x - (nk[0] + 1)) ** 2 + (y - (nk[1] + 4)) ** 2 <= 8
      if (!inChest && !inThroat) continue
      if (t.d[y][x] === "f") t.d[y][x] = "c"; else if (t.d[y][x] === "F") t.d[y][x] = "C"
    }
    // fur ticks: behind the ribs and on the flank
    t.set(ch[0] + 9, ch[1] + 1, "F"); t.set(ch[0] + 10, ch[1] + 2, "F")
  })
  const nearHind = layer((t) => hindLeg(t, p.hn, false, flat(p.hn[1])))
  const nearFront = layer((t) => frontLeg(t, p.fn, false, flat(p.fn[1]), p.fnClaws))
  const head = layer((t) => t.grid(hx + OX, hy + OY, HEADS[hv]))

  // a near leg over the body: its inner outline is kept below the joint (the leg's front and back
  // edges) and dropped above it, so the shoulder and the thigh melt into the body instead of boxing it
  const overLeg = (leg, yCut) => {
    const before = b.d.map((r) => r.slice())
    b.over(leg, "K")
    for (let y = 0; y < Math.min(H, yCut + OY); y++) for (let x = 0; x < W; x++)
      if (b.d[y][x] === "K" && leg.d[y][x] === "." && torso.d[y][x] !== ".") b.d[y][x] = before[y][x] === "l" ? "f" : before[y][x]
  }
  b.over(tail).over(farLegs).over(farFront).over(torso, "K")
  overLeg(nearHind, p.hn[0][1] + 1)
  if (p.pawFront) { b.over(head); b.over(nearFront, "K") }
  else { overLeg(nearFront, p.fn[0][1] + 2); b.over(head) }
  b.outline("k")
  // which part shows at each pixel (null = the outline), and which head pixels are special
  const stack = p.pawFront ? [["nearFront", nearFront], ["head", head]] : [["head", head], ["nearFront", nearFront]]
  stack.push(["nearHind", nearHind], ["torso", torso], ["farFront", farFront], ["farHind", farLegs], ["tail", tail])
  const own = b.d.map((r, y) => r.map((_, x) => { for (const [n, l] of stack) if (l.d[y][x] !== ".") return n; return null }))
  const tag = b.d.map((r) => r.map(() => null))
  const hg = HEADS[hv]
  hg.forEach((row, j) => { for (let i = 0; i < row.length; i++) {
    const x = hx + OX + i, y = hy + OY + j, k = row[i]
    if (k === "." || x < 0 || y < 0 || x >= W || y >= H || own[y][x] !== "head") continue
    if (k === "y") tag[y][x] = "eye"
    else if (k === "E") tag[y][x] = row[i - 1] === "y" ? "pupil" : "nose"
    else if (k === "c" && (row[i - 1] === "w" || row[i + 1] === "w")) tag[y][x] = "gap"
    else if (hv !== "howl" && j <= 2) tag[y][x] = "ear"
  } })
  const na = NECK_AT[hv]
  return {
    b, own, tag, pose: p,
    layers: { tail, farHind: farLegs, farFront, torso, nearHind, nearFront, head },
    // everything in cell pixels
    geom: { ch, hp, neck: [hx + na[0] + OX, hy + na[1] + OY], head: [hx + OX, hy + OY], hv, tail: p.tail.map(L),
      paws: { fn: L(p.fn[1]), ff: L(p.ff[1]), hn: L(p.hn[1]), hf: L(p.hf[1]) } },
  }
}

// recolour a built frame for a variant. maps: { <part>: { key: key, "@eye" | "@pupil" | "@nose" | "@gap" | "@ear": key }, any: {...} }
// (a part's entry wins over `any`; "@ear" maps may be an object keyed by the Plains key). Returns a new Buf.
function paint(res, maps) {
  const o = new Buf(W, H), any = maps.any || {}
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = res.b.d[y][x]
    if (k === ".") continue
    const m = maps[res.own[y][x]] || {}, t = res.tag[y][x] && "@" + res.tag[y][x]
    let v = t ? m[t] ?? any[t] : undefined
    if (v && typeof v === "object") v = v[k]
    o.d[y][x] = v ?? m[k] ?? any[k] ?? k
  }
  return o
}
// a pose moved by (dx, dy)
function shift(p, dx, dy) {
  const mv = ([x, y]) => [x + dx, y + dy], q = { ...p, ch: mv(p.ch), hp: mv(p.hp), head: [p.head[0] + dx, p.head[1] + dy, p.head[2]], tail: p.tail.map(mv) }
  for (const k of ["fn", "ff", "hn", "hf"]) q[k] = p[k].map(mv)
  return q
}

// ---------------------------------------------------------------------------------------------
// poses (local coordinates; the wolf faces left, ground row = 39)
//   ch, hp       ribcage and hip centres
//   head         [x, y, grid]  top-left of the head grid
//   fn, ff       near / far front leg: shoulder, paw, wrist (optional; solved when the paw is planted)
//   hn, hf       near / far hind leg: hip, paw, hock (optional)
//   tail         base, middle, tip
// ---------------------------------------------------------------------------------------------
const STAND = {
  ch: [22, 21], hp: [44, 21], head: [1, 7, "snarl"],
  fn: [[22, 22], [20, 39]], ff: [[25, 21], [27, 38]],
  hn: [[45, 22], [48, 39]], hf: [[47, 21], [42, 38]],
  tail: [[49, 19], [54, 24], [57, 31]],
}
const POSES = {
  idle_0: STAND,
  idle_1: { ...STAND, ch: [22, 22], head: [1, 8, "snarl"], tail: [[49, 19], [54, 25], [56, 32]] },
  idle_2: { ...STAND, tail: [[49, 19], [55, 23], [59, 29]] },
  // stalking crouch, chest almost on the ground, haunches bunched: the tell before the combo and the pounce
  crouch: {
    ch: [22, 28], hp: [43, 24], head: [-1, 17, "snarl"],
    fn: [[22, 29], [13, 39], [17, 37]], ff: [[25, 28], [19, 38], [22, 36]],
    hn: [[44, 25], [45, 39]], hf: [[46, 24], [41, 38]],
    tail: [[48, 21], [54, 19], [59, 21]],
  },
  // claw 1: reared up on the hind legs, the near paw rakes downward
  claw_a: {
    ch: [22, 18], hp: [42, 25], head: [3, 2, "open"], pawFront: true,
    fn: [[20, 20], [6, 27], [10, 23]], fnClaws: [-1, 1], ff: [[25, 19], [15, 31], [17, 27]],
    hn: [[43, 26], [45, 39]], hf: [[45, 25], [50, 38]],
    tail: [[47, 24], [53, 23], [58, 26]],
  },
  // claw 2: the same paw rips back upward
  claw_b: {
    ch: [21, 20], hp: [42, 24], head: [8, 3, "snarl"], pawFront: true,
    fn: [[19, 22], [2, 12], [7, 17]], fnClaws: [-1, -1], ff: [[24, 20], [21, 38]],
    hn: [[43, 25], [45, 39]], hf: [[45, 24], [50, 38]],
    tail: [[47, 22], [53, 24], [57, 29]],
  },
  // bite: weight rocks back onto the haunches, head high with the jaws open ...
  bite_0: {
    ch: [25, 19], hp: [45, 24], head: [8, 2, "open"],
    fn: [[25, 20], [20, 39]], ff: [[28, 19], [26, 38]],
    hn: [[46, 25], [47, 39]], hf: [[48, 24], [43, 38]],
    tail: [[50, 22], [55, 19], [58, 14]],
  },
  // ... and snaps shut at the end of a long low lunge
  bite_1: {
    ch: [15, 25], hp: [37, 24], head: [-8, 13, "snarl"],
    fn: [[15, 26], [7, 39], [9, 35]], ff: [[18, 25], [14, 38]],
    hn: [[38, 25], [49, 39], [50, 33]], hf: [[40, 24], [54, 38], [55, 32]],
    tail: [[42, 22], [49, 23], [56, 26]],
  },
  // pounce, airborne: stretched out, front claws leading, hind legs trailing
  leap: {
    ch: [20, 18], hp: [41, 24], head: [-3, 5, "open"],
    fn: [[19, 20], [4, 25], [8, 22]], fnClaws: [-1, 1], ff: [[22, 19], [6, 17], [10, 17]], ffClaws: [-1, 0],
    hn: [[42, 25], [58, 35], [53, 31]], hf: [[44, 24], [62, 30], [57, 27]],
    tail: [[46, 22], [53, 21], [60, 23]],
  },
  // pounce, landing: front slams down, rear still up
  land: {
    ch: [21, 28], hp: [41, 21], head: [-1, 17, "snarl"],
    fn: [[21, 29], [12, 39], [15, 36]], ff: [[24, 28], [18, 38], [20, 35]],
    hn: [[42, 22], [46, 39]], hf: [[44, 21], [51, 38]],
    tail: [[45, 18], [51, 15], [57, 14]],
  },
  howl_0: {
    ...STAND, ch: [23, 20], head: [10, -1, "howl"], tail: [[49, 19], [54, 24], [56, 31]],
  },
  howl_1: {
    ...STAND, ch: [23, 19], head: [10, -2, "howl"], tail: [[49, 19], [54, 24], [55, 31]],
  },
  // knocked back: head thrown up, a front paw off the ground, tail tucked
  hurt: {
    ch: [26, 20], hp: [46, 24], head: [8, 3, "hurt"],
    fn: [[25, 21], [16, 31], [19, 27]], ff: [[29, 20], [28, 38]],
    hn: [[47, 25], [49, 39]], hf: [[49, 24], [46, 38]],
    tail: [[51, 23], [54, 30], [51, 36]],
  },
}

// ---------------------------------------------------------------------------------------------
// locomotion (in place; the game moves the sprite)
// ---------------------------------------------------------------------------------------------
// walk: a 6-frame loop, the legs working in diagonal pairs (near front + far hind, then far front + near
// hind). A paw is planted for half the cycle, sliding back under the body, then lifts and swings forward
// with the wrist / hock folded. The body dips 1 px as each pair takes the weight, the head stays level,
// the tail sways. Frame i + 3 is frame i with the near and far legs swapped.
const WALK_N = 6
function walkPose(i) {
  const ph = i / WALK_N
  // [paw dx from its home, lift] at a phase: 0 .. 0.5 planted (front to back), 0.5 .. 1 in the air (back to front)
  const step = (q, S, up) => {
    q = ((q % 1) + 1) % 1
    if (q < 0.5) return [-S + 4 * S * q, 0]
    const u = (q - 0.5) * 2
    return [S - 2 * S * u - 1.4 * Math.sin(Math.PI * u), Math.sin(Math.PI * u) * up] // reaches ahead while it is up
  }
  const dip = i % 3 === 0 ? 1 : 0 // both pairs on the ground, legs spread: the body sits lowest
  const front = (sh, home, gy, q) => {
    const [dx, up] = step(q, 4.5, 4.4), p = [Math.round(home + dx), Math.round(gy - up)]
    // in the air the wrist leads and the paw hangs behind it; planted, the pastern leans with the leg
    const w = up > 0.5 ? [p[0] - 1.5 + dx * 0.15, p[1] - 3.8] : [p[0] + 0.5 + dx * 0.2, p[1] - 4]
    return [[sh[0], sh[1] + dip], p, w]
  }
  const hind = (hip, home, gy, q) => {
    const [dx, up] = step(q, 4.5, 3.8), p = [Math.round(home + dx), Math.round(gy - up)]
    const hk = up > 0.5 ? [p[0] + 4.5, p[1] - 5.5] : [p[0] + 3.5 + dx * 0.25, p[1] - 7]
    return [[hip[0], hip[1] + dip], p, hk]
  }
  const sw = Math.sin(2 * Math.PI * ph)
  return {
    ch: [22, 21 + dip], hp: [44, 21 + dip], head: [1, 7, "snarl"],
    fn: front([22, 22], 21, 39, ph), ff: front([25, 21], 25, 38, ph + 0.5),
    hn: hind([45, 22], 47, 39, ph + 0.5), hf: hind([47, 21], 45, 38, ph),
    tail: [[49, 19 + dip], [54 + Math.round(sw * 0.6), 24 + dip], [57 + Math.round(sw * 1.6), 31 - Math.round(Math.abs(sw))]],
  }
}
for (let i = 0; i < WALK_N; i++) POSES["walk_" + i] = walkPose(i)

// run: a 4-frame gallop. Stretched out in the air -> the forelegs reach down and take the weight ->
// gathered, all four paws swept under the belly -> the hind legs drive off. Head low and level.
Object.assign(POSES, {
  run_0: {
    ch: [20, 22], hp: [42, 23], head: [-3, 9, "snarl"],
    fn: [[19, 23], [5, 31], [9, 28]], ff: [[22, 22], [8, 26], [12, 24]],
    hn: [[43, 24], [59, 35], [54, 31]], hf: [[45, 23], [62, 31], [57, 28]],
    tail: [[47, 21], [54, 20], [61, 21]],
  },
  run_1: {
    ch: [21, 24], hp: [42, 21], head: [-2, 12, "snarl"],
    fn: [[21, 25], [15, 39], [16, 35]], ff: [[24, 24], [10, 36], [13, 33]],
    hn: [[43, 22], [56, 33], [52, 28]], hf: [[45, 21], [59, 29], [55, 25]],
    tail: [[47, 18], [54, 16], [61, 16]],
  },
  run_2: {
    ch: [22, 23], hp: [42, 21], head: [-1, 10, "snarl"],
    fn: [[22, 24], [31, 37], [27, 34]], ff: [[25, 23], [35, 35], [31, 32]],
    hn: [[43, 22], [30, 38], [36, 33]], hf: [[45, 21], [26, 36], [32, 31]],
    tail: [[47, 19], [54, 18], [61, 20]],
  },
  run_3: {
    ch: [21, 21], hp: [42, 24], head: [-2, 8, "snarl"],
    fn: [[20, 22], [12, 33], [15, 29]], ff: [[23, 21], [9, 29], [13, 26]],
    hn: [[43, 25], [50, 39], [52, 33]], hf: [[45, 24], [45, 38], [48, 32]],
    tail: [[47, 22], [54, 22], [60, 25]],
  },
})

return { W, H, OX, OY, GY, ANCHOR, HEADS, NECK_AT, STAND, POSES, build, paint, shift, joint, L }
})()
