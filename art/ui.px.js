// Red Rumble UI art: 16x16 icon set + 9-slice frames. Build with `node art/build-ui.mjs`.
pal({
  k: "#2b1d1a", n: "#3a2622", D: "#4a2f27", b: "#7a4a32", B: "#b0764a", t: "#d9a066",
  c: "#f4e3c1", C: "#d2b48c", w: "#fffaf0",
  r: "#c8463a", R: "#8e2a2a", p: "#f08a6e",
  y: "#f2b63d", Y: "#b8791f", l: "#ffe08a", o: "#e8823a",
  g: "#6fae4a", G: "#3e7a3a", h: "#a8d86a",
  u: "#4f8fd0", U: "#2f5a96", i: "#a6d8f5",
  s: "#9aa7b2", S: "#5a6672", e: "#dfe6ea",
  v: "#8a5fc8", V: "#5a3a8e", m: "#b79af0",
  q: "#a8978a", Q: "#74655c", x: "#c4b5a8",
  // Sunscorch Desert
  a: "#e6b25c", A: "#c98e45", z: "#f5d38c",            // sand
  N: "#2c5446", J: "#4b7f5a", j: "#77a86a",            // sage cactus
  T: "#2aa0a6", W: "#1d6a86", X: "#6cd8c6",            // turquoise
  P: "#a6e05a", O: "#4f9a2e", M: "#2f5e22",            // poison green
  // Snowpeak
  F: "#f4f8ff", E: "#c8d8ee", H: "#8ea6d0",            // snow: light, shade, deep shade
  I: "#4fb8e0", Z: "#d4f8ff",                          // ice: cyan, pale
  K: "#245a4a", L: "#173a35",                          // pine
})
ramps("kDbBtcw", "kRrp", "kYyl", "kGgh", "kUui", "kSse", "kVvm")

const ICONS = []
const O = (o) => ({ ...o, __opts: true })
/** 14x14 drawing + 1px outline = 16x16 icon. Pass O({...}) last for sprite options. */
function ic(name, ...items) {
  let opts = {}
  items = items.filter((it) => {
    if (it && it.__opts) { opts = { ...opts, ...it }; return false }
    return true
  })
  delete opts.__opts
  ICONS.push(name)
  sprite(name, { w: 14, h: 14, outline: "k", ...opts }, ...items)
}

// ---------------------------------------------------------------- weapons
const SWORD = `
  ...........ee.
  ..........eee.
  .........eees.
  ........eees..
  .......eees...
  ......eees....
  .y...eees.....
  .yy.eees......
  ..yyees.......
  ...yys........
  ..byyy........
  .bb..yy.......
  bb............
  y.............`
ic("sword", SWORD)
ic("sharp", SWORD, grid(0, 0, `
  ..l...
  ..l...
  llwll.
  ..l...
  ..l...`), px(11, 8, "l"), px(10, 9, "l"), px(11, 9, "w"), px(12, 9, "l"), px(11, 10, "l"))
ic("attack", O({ mx: true }), `
  ee.....
  eee....
  .eee...
  ..ees..
  ...ees.
  ....ees
  .....ee
  ....ees
  y..ees.
  yyees..
  .yys...
  .byy...
  bb.yy..
  b......`)
ic("slash", `
  .yllll........
  ....lwwwl.....
  .......lwwl...
  .........lwl..
  ......ee..lwl.
  .....ees..lwwl
  ....ees...lwwl
  ...ees....lwwl
  y.ees.....lwl.
  .yes.....lwl..
  .byy...llwl...
  bb.y.yyll.....
  b.............`)
ic("combo", (c) => {
  for (const x of [0, 4, 8]) {
    c.line(x + 5, 1, x, 11, "l")
    c.line(x + 5, 2, x + 1, 11, "w")
    c.px(x, 12, "y")
  }
})
ic("lunge", `
  ..............
  .wwwww........
  ..............
  .......y......
  .......y.eee..
  ww..bbbyeeeeee
  ....bbbysssss.
  .......y.sss..
  .......y......
  ..............
  .wwwww........`)
ic("cleave", O({ mx: true }), `
  ......e
  .....ee
  l....ee
  .l...se
  .....se
  ll...se
  .....se
  .l...se
  l....se
  ...yyyy
  ....YYY
  .....bb
  .....bb
  .....yy`)
function swirl(c, cx, cy, r, a0, sweep, cols) {
  const n = 40
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = a0 + sweep * t
    const wd = t < 0.75 ? 0.4 + t * 1.6 : 1.6
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (dx * dx + dy * dy <= wd * wd) c.px(Math.round(x + dx), Math.round(y + dy), t > 0.7 ? cols[1] : cols[0])
    }
  }
}
// whirlwind: a leaning funnel of wind bands under an open mouth, sword blade caught in the spin
ic("whirl", `
  ...wwwwwwww...
  .wwiUUUUUUiiw.
  wiiiiUUUUiiiiu
  .uiiiiiiiiiuu.
  ...uuuuuuuu...
  ........iu....
  .wwiiiiiiu....
  ..iiiuuuu.....
  ..wi........e.
  ..wiiiiu...ee.
  ...iuuu.y.es..
  .....iu..y....
  ..wiu...b.y...
  ...u...b......`)
ic("cyclone", `
  .iiiiiiiiiiii.
  iwwwwwwwwwwuui
  .iuuuuuuuuuui.
  ..iwwwwwwwui..
  ..iuuuuuuuui..
  ...iwwwwwui...
  ....iuuuui....
  ....iwwwui....
  .....iuui.....
  .....iwui.....
  ......iui.....
  .......iu.....
  ........i.....`)
// 45-degree axe: haft lower-left to upper-right with a gold butt cap, small poll, bearded blade
// hanging down-right off the top with a light cutting edge (matches the hero's axe)
const AXE_D = `
  .........SSb..
  ........SSBbs.
  .........Bbsss
  ........Bbssss
  .......Bb.ssse
  ......Bb.sssew
  .....Bb..ssew.
  ....Bb...sew..
  ...Bb....ew...
  ..Bb..........
  .Bb...........
  yb............
  y.............`
sprite("_axed", { w: 14, h: 14 }, AXE_D)
ic("axe", stamp("_axed", 0, 0))
ic("bow", `
  ...wbbbb......
  ...w...bbb....
  ...w.....bb...
  ...w......bb..
  ...w.......b..
  .r.w.......bb.
  rrtttttttttbee
  .r.w.......bb.
  ...w.......b..
  ...w......bb..
  ...w.....bb...
  ...w...bbb....
  ...wbbbb......`)
ic("katana", `
  ...........e..
  ..........ee..
  .........ees..
  ........ees...
  .......ees....
  ......ees.....
  .....ees......
  ....ees.......
  ...ees........
  .yyes.........
  ..yyy.........
  .RD.y.........
  RD............
  D.............`)
ic("spear", `
  ...........ee.
  .........eeee.
  .........eees.
  ........eess..
  .......ttss...
  ......ttr.....
  .....tt.rr....
  ....tt...r....
  ...tt.........
  ..tt..........
  .tt...........
  tt............
  t.............`)

// ---------------------------------------------------------------- shields
sprite("_shield", { mx: true }, `
  SSSSSSS
  Sssssss
  Sssssss
  Sssssss
  Sssssyy
  SssssyY
  Sssssss
  Sssssss
  .Ssssss
  .Ssssss
  ..Sssss
  ..SSsss
  ...SSss
  .....SS`)
const SHINE = grid(1, 1, `
  eeee
  e...
  e...
  e...`)
ic("block", stamp("_shield", 0, 0), SHINE)
ic("guard", stamp("_shield", 0, 0), SHINE, px(3, 3, "w"), px(10, 3, "w"), px(4, 9, "w"), px(9, 9, "w"),
  O({ swap: { s: "S", e: "s", S: "n", y: "s", Y: "S" } }))
ic("gel", stamp("_shield", 0, 0), SHINE, px(2, 2, "w"), px(3, 2, "w"), px(2, 3, "w"),
  O({ swap: { s: "u", e: "i", S: "U", y: "i", Y: "u" } }))
ic("stance", stamp("_shield", 0, 0, { swap: { s: "r", S: "R" } }), grid(1, 1, "pppp\np\np"), grid(3, 0, `
  .........ee
  ........ees
  .......ees.
  ......ees..
  .....ees...
  ....ees....
  ...ees.....
  y.ees......
  .yes.......
  .byy.......
  bb.y.......`))
ic("wall", rect(0, 1, 14, 11, "r"), hline(0, 4, 14, "c"), hline(0, 8, 14, "c"),
  hline(0, 3, 14, "R"), hline(0, 7, 14, "R"), hline(0, 11, 14, "R"),
  vline(4, 1, 3, "c"), vline(10, 1, 3, "c"), vline(1, 5, 3, "c"), vline(7, 5, 3, "c"), vline(12, 5, 3, "c"),
  vline(4, 9, 3, "c"), vline(10, 9, 3, "c"))

// ---------------------------------------------------------------- hearts & stats
const HEART = `
  ..............
  ..rrr....rrr..
  .rpprr..rrrrr.
  rpwprrrrrrrrrR
  rpprrrrrrrrrrR
  rrrrrrrrrrrrrR
  rrrrrrrrrrrrRR
  .rrrrrrrrrrRR.
  ..rrrrrrrrRR..
  ...rrrrrrRR...
  ....rrrrRR....
  .....rrRR.....
  ......RR......`
ic("heart", HEART)
ic("hp", HEART, grid(5, 3, `
  .ww.
  .ww.
  wwww
  wwww
  .ww.
  .ww.`))
ic("battery", HEART, grid(5, 2, `
  ..lll
  .lll.
  lllll
  ..ll.
  .ll..
  .l...`))
ic("heal", HEART, px(10, 3, "w"), px(11, 2, "w"), px(11, 4, "w"), px(12, 3, "w"), px(11, 3, "w"),
  O({ swap: { r: "g", R: "G", p: "h" } }))
ic("vamp", `
  ......rr......
  ......rr......
  .....rrrr.....
  .....rprr.....
  ....rrprrr....
  ....rpprrr....
  ...rrpprrrr...
  ..rrpprrrrrR..
  ..rpwrrrrrrR..
  ..rprrrrrrRR..
  ..rrrrrrrrRR..
  ...rrrrrrRR...
  ....RRRRRR....`)
const BOLT = `
  .......yyyy...
  ......lyyy....
  .....lyyy.....
  ....lyyy......
  ...lyyyyyyy...
  ..llyyyyyyY...
  ......yyyY....
  .....yyyY.....
  ....yyyY......
  ...yyYY.......
  ..yyY.........
  ..yY..........`
ic("ep", BOLT, O({ swap: { y: "u", Y: "U", l: "i" } }))
ic("ep-off", BOLT, O({ swap: { y: "q", l: "x", Y: "Q" } }))
ic("adrenaline", BOLT, hline(0, 1, 4, "w"), hline(0, 8, 3, "w"), hline(9, 11, 4, "w"), hline(11, 8, 3, "w"),
  O({ swap: { y: "i", l: "w", Y: "u" } }))
ic("energy", `
  .....bbbb.....
  .....bBBb.....
  ......ii......
  .....iiii.....
  .....iwii.....
  ....iiwiii....
  ...iiwiiiii...
  ..iyyyyyyyyi..
  ..iylyyyyyYi..
  ..iyllyyyyYi..
  ..iyyyyyyYYi..
  ...iyyyyYYi...
  ....iiiiii....`)
ic("reflex", `
  ..........l...
  .........lwl..
  ....wwwwwwl...
  ..wwwuuuuwww..
  .wwwuuUUuuwww.
  wwwwuUkkUuwwww
  wwwwuUkiUuwwww
  .wwwuuUUuuwww.
  ..wwwuuuuwww..
  ....wwwwww....`)
ic("target", circ(6, 6, 6, "r"), circ(6, 6, 4, "w"), circ(6, 6, 2, "r"), px(6, 6, "R"))
ic("crit", circ(6, 7, 6, "r"), circ(6, 7, 4, "w"), circ(6, 7, 2, "r"),
  line(7, 6, 11, 2, "t"), px(6, 7, "e"), grid(10, 0, `
  .yyy
  ..yy
  y..y
  yy..`))
ic("feet", `
  ..............
  ......bbbb....
  ww....bBBb....
  www...bBBb....
  wwww..bBBb....
  .wwww.bBBb....
  ..wwwwbBBbb...
  .wwwwbBBBBbbb.
  ..wwwbBBBBBBBb
  .....bBBBBBBBb
  .....bbbbbbbbb
  .....DDDDDDDDD`)
ic("feather", `
  ..........ww..
  ........wwwww.
  .......wwwCww.
  ......wwwCwww.
  .....wwwCwww..
  ....wwwCwwww..
  ...wwwCwwww...
  ...wwCwwww....
  ..wwCwwww.....
  ..wCwww.......
  .wCww.........
  .C............
  C.............`)
ic("riposte", `
  ..........y...
  ....yyyyyyyy..
  ..yyyyyyyyyyy.
  .yyy......yy..
  .yy.......y...
  .yy...........
  ...........YY.
  ...Y.......YY.
  ..YY......YYY.
  .YYYYYYYYYYY..
  ..YYYYYYYY....
  ...Y..........`)
ic("fire", `
  ......o.......
  .....oo.......
  .....ooo...o..
  ....oooo..oo..
  ...oooyoo.oo..
  ...ooyyooooo..
  ..oooyyyooooo.
  ..ooyylyyoooo.
  .oooyyllyyooo.
  .ooyylllyyooo.
  .ooyyllllyoo..
  ..ooyylllyoo..
  ...ooyyyyoo...
  ....oooooo....`, O({ swap: { o: "r", y: "o", l: "y" } }))
ic("burn", `
  ..............
  ......o.......
  .....oo.......
  .....ooo......
  ....oooo..o...
  ...ooyoo.oo...
  ...oyyooooo...
  ..ooyylyooo...
  ..oyyllyyoo...
  ..oyylllyoo...
  ..ooyyllyoo...
  ...ooyyyoo....
  ....ooooo.....`, O({ swap: { o: "r", y: "o", l: "y" } }))
ic("thorns", `
  ......e.......
  ..e...e...e...
  ..ee.ese.es...
  ...esssssss...
  ..essssssssS..
  .eesssssssSS..
  .esssssssssS..
  .esswsswsssS..
  .SsssssssssS..
  ..SSSSSSSSS...
  ...bbbbbbb....
  ....bBBBb.....`)
ic("heavy", `
  ..............
  ..ssssssssss..
  .seesesesess..
  .sessssssssS..
  .sessssssssS..
  .sSsSsSsSssS..
  .sessssssssS..
  .sssssssssSS..
  ..SSSSSSSSS...
  ...sssssss....
  ...seesssS....
  ...sssssSS....
  ...yyyyyyy....`)

// ---------------------------------------------------------------- armor & charms
ic("tunic", `
  ..............
  ...ccc..ccc...
  .cccccrrccccc.
  cccccccrcccccc
  cccccccccccccc
  cccCccccccCccc
  .cc.cccccc.cc.
  ....cccccc....
  ....cccccc....
  ....cccccc....
  ....cccccC....
  ....ccccCC....
  ....CCCCCC....`)
ic("vest", `
  ..............
  ...bb....bb...
  ..bBBb..bBBb..
  ..bBBBbbBBBb..
  ..bBBBBDBBBb..
  ..bBBBBDBByb..
  ..bBBBBDBBBb..
  ..bBBBBDBByb..
  ..bBBBBDBBBb..
  ..bBBBBDBByb..
  ..bBBBBDBBBb..
  ..bbbbbDbbbb..`)
ICONS.push("nocharm")
sprite("nocharm", { w: 16, h: 16 }, (c) => {
  for (let i = 3; i < 13; i++) if ((i - 3) % 4 < 2) {
    c.px(i, 2, "B"); c.px(i, 13, "B"); c.px(2, i, "B"); c.px(13, i, "B")
  }
  c.line(5, 10, 10, 5, "B")
})
ic("clover", circ(3, 3, 3, "g"), circ(10, 3, 3, "g"), circ(3, 9, 3, "g"), circ(10, 9, 3, "g"),
  rect(5, 5, 4, 3, "g"), px(2, 2, "h"), px(3, 1, "h"), px(9, 2, "h"), px(10, 1, "h"), px(2, 8, "h"), px(9, 8, "h"),
  line(3, 3, 6, 6, "G"), line(10, 3, 7, 6, "G"), line(3, 9, 6, 6, "G"), line(10, 9, 7, 6, "G"),
  line(7, 7, 8, 13, "G"))

// ---------------------------------------------------------------- HUD
ic("lock", `
  ..............
  ....ssssss....
  ...ssSSSSss...
  ...ss....ss...
  ...ss....ss...
  ..yyyyyyyyyy..
  ..ylyyyyyyyY..
  ..yyyykkyyyY..
  ..yyyykkyyyY..
  ..yyyyykyyyY..
  ..yyyyyyyyyY..
  ..yYYYYYYYYY..`)
ic("back", `
  ..............
  ..............
  ......c.......
  .....cc.......
  ....ccc.......
  ...cccccccccc.
  ..ccccccccccc.
  ...ccccccccCC.
  ....ccC.......
  .....cC.......
  ......C.......`)
ic("warn", `
  ......yy......
  ......yy......
  .....yyyy.....
  .....ykky.....
  ....yykkyy....
  ....yykkyy....
  ...yyykkyyy...
  ...yyykkyyy...
  ..yyyyyyyyyy..
  ..yyyykkyyyy..
  .yyyyykkyyyyy.
  .yYYYYYYYYYYy.`)
const SPEAKER = `
  ..............
  ......c.......
  .....cc.......
  ....ccc.......
  cccccccc......
  cccccccc......
  cccccccc......
  cCCCcccc......
  ....ccc.......
  .....cC.......
  ......C.......`
ic("sound-on", SPEAKER, grid(10, 2, `
  ..c.
  ...c
  c..c
  c..c
  c..c
  c..c
  ...c
  ..c.`))
ic("sound-off", SPEAKER, grid(9, 3, `
  r...r
  rr.rr
  .rrr.
  .rrr.
  rr.rr
  r...r`))
ic("gear", `
  .....cccc.....
  .cc..cccc..cc.
  .cccccccccccc.
  ..cccccccccc..
  ..cccC..cccc..
  ccccC....ccccc
  cccC......cccC
  cccc......cccC
  ccccc....cccCC
  ..cccc..cccC..
  ..ccccccccCC..
  .cccccccccCCC.
  .cC..ccCC..CC.
  .....CCCC.....`)
ic("pause", rect(1, 1, 12, 2, "c"), rect(1, 6, 12, 2, "c"), rect(1, 11, 12, 2, "c"),
  hline(1, 2, 12, "C"), hline(1, 7, 12, "C"), hline(1, 12, 12, "C"))
ic("dodge", `
  .......ww.....
  ......w..w....
  .........w....
  .wwwwwwww.....
  ..............
  ..............
  wwwwwwwwwww...
  ...........w..
  ...........w..
  ..wwwww..ww...
  .......w......
  .......w......
  .....ww.......`)
ic("check", `
  ..............
  ..............
  ...........gg.
  ..........ggg.
  .........ggg..
  ........ggg...
  .gg....ggg....
  .ggg..ggg.....
  ..ggggGg......
  ...gggG.......
  ....gG........`)
ic("down", `
  ..............
  ..............
  ..............
  .yyyyyyyyyyyy.
  .ylllllllllYy.
  ..yyyyyyyyYY..
  ...yyyyyyYY...
  ....yyyyYY....
  .....yyYY.....
  ......YY......`)
ic("bag", `
  ....bbbbbb....
  ...bb....bb...
  ..bBBBBBBBBb..
  .bBBBBBBBBBBb.
  .bttttttttttb.
  .bBBBByyBBBBb.
  .bBBBByyBBBBb.
  .bBBBBBBBBBBb.
  .bBDDDDDDDDBb.
  .bBDBBBBBBDBb.
  .bBDBBBBBBDBb.
  .bbbbbbbbbbbb.`)
ic("skull", `
  ...wwwwwwww...
  ..wwwwwwwwww..
  .wwwwwwwwwwww.
  .wwkkwwwwkkww.
  .wwkkwwwwkkww.
  .wwkkwwwwkkwC.
  .wwwwwkkwwwwC.
  ..wwwwwwwwCC..
  ...wkwkwkwC...
  ...wwwwwwCC...`)
ic("trophy", `
  ..yyyyyyyyyy..
  y.ylyyyyyyyy.y
  y.ylyyyyyyYy.y
  .yyyyyyyyyYyy.
  ...yyyyyyYy...
  ....yyyyYy....
  .....yyYy.....
  ......yY......
  ......yY......
  ....yyyyYY....
  ...DDDDDDDD...
  ...DDDDDDDD...`)
ic("star", `
  ......yy......
  ......yy......
  .....yyyy.....
  .....ylyy.....
  yyyyyyllyyyyyy
  .yyyylllyyyyY.
  ..yyyllyyyYY..
  ...yyyyyyYY...
  ...yyyyyyyY...
  ..yyyyYyyyyY..
  ..yyyY..YyYY..
  .yyY......YY..`)

// ---------------------------------------------------------------- zones (little framed vistas)
ic("zone-plains", rect(0, 0, 14, 14, "i"), rect(9, 1, 3, 3, "l"), px(10, 2, "w"),
  ellipse(3, 10, 6, 3, "h"), ellipse(11, 11, 6, 3, "g"), rect(0, 11, 14, 3, "g"), rect(0, 13, 14, 1, "G"),
  vline(2, 8, 4, "y"), vline(4, 7, 5, "y"), vline(6, 9, 3, "y"), px(2, 7, "l"), px(4, 6, "l"), px(6, 8, "l"),
  px(3, 9, "Y"), px(5, 8, "Y"), rect(1, 2, 3, 1, "w"), rect(2, 1, 3, 1, "w"))
sprite("_pine", { mx: "c" }, `
  ...g
  ..gg
  ..hg
  .ggg
  .hgg
  gggg
  hggg
  ...b
  ...b`)
// Whisper Forest: deep under the canopy, trunks, a shaft of amber light and a red mushroom
ic("zone-forest", rect(0, 0, 14, 14, "#1d5a4b"),
  vline(4, 0, 11, "#17463f"), vline(7, 0, 11, "#17463f"), vline(13, 0, 11, "#17463f"),
  poly([5, 0, 9, 0, 6, 11, 2, 11], "#3f8a55"), line(7, 1, 4, 10, "l"), px(6, 2, "l"), px(5, 6, "l"), px(8, 1, "#7cc45a"), px(3, 10, "#7cc45a"),
  rect(0, 0, 2, 12, "D"), px(1, 3, "b"), px(1, 7, "b"),
  rect(9, 0, 3, 12, "b"), vline(9, 0, 12, "B"), vline(11, 0, 12, "D"), px(10, 4, "D"), px(10, 8, "D"),
  rect(0, 0, 14, 2, "G"), px(2, 2, "G"), px(3, 2, "G"), px(6, 2, "G"), px(12, 2, "G"), px(13, 2, "G"), px(4, 1, "g"), px(5, 0, "g"), px(10, 0, "g"),
  rect(0, 11, 14, 3, "G"), hline(2, 11, 5, "g"), px(12, 11, "g"), rect(0, 13, 14, 1, "#1f4030"),
  px(5, 12, "c"), hline(4, 11, 3, "r"), px(5, 10, "r"), px(5, 11, "w"), px(8, 12, "h"), px(1, 12, "h"))
// Sunscorch Desert: hot pale sky, a far pyramid, golden dunes and a saguaro
ic("zone-desert", rect(0, 0, 14, 14, "i"), rect(0, 5, 14, 3, "#d8f0fc"), circ(11, 2, 1, "l"), px(11, 2, "w"), px(9, 2, "l"), px(13, 2, "l"), px(11, 0, "l"), px(11, 4, "l"),
  poly([0, 10, 5, 3, 10, 10], "z"), poly([5, 3, 10, 10, 5, 10], "A"), hline(2, 7, 2, "a"), hline(1, 8, 3, "a"),
  ellipse(10, 11, 8, 3, "t"), ellipse(2, 12, 6, 3, "a"), rect(0, 12, 14, 2, "a"), poly([6, 10, 9, 12, 14, 12, 14, 14, 6, 14], "A"), hline(0, 10, 4, "z"),
  rect(10, 4, 2, 9, "J"), vline(10, 4, 9, "j"), rect(8, 6, 1, 3, "J"), px(9, 8, "J"), rect(13, 5, 1, 3, "J"), px(12, 7, "J"), px(10, 3, "r"), px(11, 3, "p"),
  rect(0, 13, 14, 1, "A"))
// Snowpeak: a cold blue sky, a jagged peak lit from the left, a snowy pine, snow underfoot
ic("zone-snow", `
  UUUUUUUUUUUUUU
  UUUwUUUUUUUUwU
  uuuuuuuFuuuuuu
  uuuuuuFwHuuuuu
  uuKuuFFFHHuuwu
  uKFKuFFEHHHuFu
  uKKKFFFEHHHFwH
  KFFKKFEEEHHFFH
  KKKKKEEHHHHHHH
  FFbFFFFFFFFFFF
  FFbFFFFFFwFFFF
  FFFFFFEEEFFFFF
  FwFFFEEEEEFFFF
  EEEEEEEEEEEEEE`)
ic("zone-volcano", rect(0, 0, 14, 14, "V"), poly([0, 14, 5, 4, 9, 4, 14, 14], "D"), poly([8, 4, 9, 4, 14, 14, 11, 14], "n"),
  rect(5, 4, 4, 1, "o"), rect(6, 5, 2, 3, "o"), px(7, 8, "o"), px(6, 5, "y"), px(7, 6, "y"),
  rect(6, 1, 2, 2, "y"), px(4, 2, "o"), px(10, 1, "o"), px(8, 0, "r"), px(5, 0, "r"), rect(0, 13, 14, 1, "R"), px(3, 12, "o"))
// The Red Rift: ash sky, the red titan on the horizon with two faint eyes, basalt pillars, torn red rock and glowing cracks
ic("zone-rift", (c) => {
  const K = { a: "#3a2a32", A: "#54404a", s: "#8a4440", h: "#b85a38", T: "#4e141c", e: "l",
    r: "#b8463a", R: "R", d: "#5e1c22", o: "o", y: "y", P: "#241a20", p: "#4a3c48" }
  const rows = [
    "aaaaaaaaaaaaaa",
    "aAAaaaaaaaAAaa",
    "AAAAaaTTTaaAAA",
    "sppssTTTTTssss",
    "spPssTeTeTssss",
    "spPsTTTTTTTsss",
    "hpPTTTTTTTTpPh",
    "rpPrrrrorrrpPr",
    "rpPrrroyrrrpPR",
    "rpPRroyorrrpPR",
    "rRRrryorrrrRRr",
    "rroooyrroorrrr",
    "royRrrrRryoorr",
    "dddddddddddddd"]
  rows.forEach((row, y) => [...row].forEach((ch, x) => c.px(x, y, K[ch])))
})

// ---------------------------------------------------------------- shop (the nomad seller)
ic("coin", `
  ..............
  .....llll.....
  ...llyyyyyy...
  ..lyyyyyyyyy..
  ..lyyyyyyyyY..
  .lyyyYYYYyyyY.
  .lyyYyyyylyyY.
  .lyyYyyyylyyY.
  .yyyYllllyyyY.
  ..yyyyyyyyyY..
  ..yyyyyyyyYY..
  ...yyyyyYYY...
  .....YYYY.....
  ..............`, px(4, 3, "w"), px(3, 4, "w"))
ic("potion", `
  .....bbbb.....
  .....bBBb.....
  ......ii......
  .....iiii.....
  .....iwii.....
  ....iiwiii....
  ...iiwiiiii...
  ..irrrrrrrri..
  ..irprrrrrRi..
  ..irpprrrrRi..
  ..irrrrrrRRi..
  ...irrrrRRi...
  ....iiiiii....
  ..............`)
ic("seller", `
  ....vvmvvv....
  ..vvvmmvvvvv..
  .vvmmvvvvvvvv.
  .vmvvVVVVVvvV.
  vvmvVttttttVvV
  vvvVttttttttVV
  vvvVtkttttktVV
  vvvVtkttttktVV
  vvvVpttttttpVV
  .vvVwwwttwwwVV
  .vvVVwwttwwVV.
  ..vVVVttttVVV.
  ..yyVVVVVVyy..
  ...yyyyyyyy...`)

// ---------------------------------------------------------------- paths (run map cards + route strip)
ic("path-elite", `
  ..............
  c............c
  cC..........Cc
  cCC.wwwwww.CCc
  .cCwwwwwwwwCC.
  ..CwwwwwwwwwC.
  ..wkkwwwwkkwC.
  ..wrkwwwwrkwC.
  ..wkkwwwwkkwC.
  ..wwwwkkwwwwC.
  ...wwwwwwwCC..
  ...wkwkwkwC...
  ...wwwwwwCC...`)
ic("path-camp", `
  ......r.......
  .....rr.......
  .....rrr..r...
  ....rror.rr...
  ....rooorrr...
  ...rroyoorr...
  ...rooyyoor...
  ...roylyoor...
  ...rooyyorr...
  .tb.roooor.bt.
  .bBBbbrrbbBBb.
  ...bBBBBBBb...
  .bBBbbDDbbBBb.
  .tb........bt.`)
ic("path-mystery", `
  ...mmmmmm.....
  ..mmmmmmmv..l.
  .mmmv..mmmv...
  .mmv....mmv...
  .vv.....mmv...
  .......mmmv...
  ......mmmv....
  .....mmmv.....
  .....mmv......
  .....vvv...l..
  .l............
  .....mmv......
  .....mmv......
  .....vvv......`)
ic("path-shop", `
  .rrwwrrwwrrww.
  rrrwwrrwwrrwww
  rrrwwrrwwrrwww
  RRRCCRRRCCRRCC
  .bnnnnnnnnnnb.
  .bnnnyynnnnnb.
  .bnnyylynrrnb.
  .bnnyyyynrpnb.
  tttttttttttttt
  bBBBBBBBBBBBBb
  .bDDDDyyDDDDb.
  .bDDDyllyDDDb.
  .bDDDDyyDDDDb.
  .bbbbbbbbbbbb.`)
ic("route-battle", O({ mx: true }), `
  .......
  .......
  .ee....
  .eee...
  ..ees..
  ...ees.
  ....ees
  .....ee
  ....ees
  .y.ees.
  .yyes..
  ..yy...
  .byyy..
  .......`)
ic("route-boss", `
  ..............
  ..............
  .y....yy....y.
  .yy..yyyy..yy.
  .yly.ylyy.yyY.
  .ylyyylyyyyyY.
  .yyyyyyyyyyyY.
  .yryyyrryyyrY.
  .yyyyyyyyyyYY.
  .YYYYYYYYYYYY.
  ..............`)
ic("route-here", `
  ....rrrrrr....
  ...rpprrrrR...
  ..rpprrrrrrR..
  ..rprwwwwrrR..
  ..rrrwwwwrrR..
  ..rrrwwwwrrR..
  ..rrrrrrrrRR..
  ...rrrrrrRR...
  ....rrrrRR....
  ....rrrrRR....
  .....rrRR.....
  .....rrRR.....
  ......RR......`)

// ---------------------------------------------------------------- relics
ic("relic-opening", `
  ..yyyyyyy..l..
  ..ylyyyyY.lwl.
  ..wwwwwwC..l..
  ..wwwwwwC.....
  ..cwwwwwC.....
  ...wwwwwC.....
  ...cwwwwC.....
  ....wwwwC.....
  ....cwwwC.....
  .....wwwC.....
  .....cwwC.....
  ......cwC.....
  .......wC.....
  .......cC.....`)
ic("relic-leech", `
  ....y....y....
  .....y..y.....
  ......yy......
  ....yyyyyy....
  ...yynrrnyy...
  ..yynnrrnnyY..
  ..ynnrprrnnY..
  ..ynrrprrRnY..
  ..ynrpwrrRnY..
  ..yynrrrRnYY..
  ...yynRRnYY...
  ....yYYYYY....`)
ic("relic-ember", `
  ..........y...
  ...l..........
  .....oooo.....
  ....ooyyoor...
  ...ooyllyorr..
  ..ooyylwyyorR.
  ..oyylllyyorR.
  ..ooyyllyoorR.
  ..roooyyoorRR.
  ...rroooorRR..
  ....rRRRRRR...
  ..............`)
ic("relic-purse", `
  .....l.yy.....
  ....yyylyy....
  ...tBBttBBt...
  ....BBBBBB....
  ....rrrrrr....
  ...tBBBBBBb...
  ..tBBBBBBBBb..
  .tBBBByyBBBBb.
  .tBBByllyBBBb.
  .tBBByyyYBBBb.
  .tBBBBYYBBBBb.
  ..BBBBBBBBbb..
  ...bbbbbbbb...`)
ic("relic-phoenix", `
  ..........yl..
  ........yyyly.
  .......oyylyy.
  ......ooylyyo.
  .....rooyooo..
  ....rrolooor..
  ...rroloorr...
  ...rrlorrr....
  ..rRlrrrr.....
  ..Rlrrr.......
  .RlRR.........
  .l............
  l.............`)
ic("relic-hourglass", `
  .bbbbbbbbbbbb.
  .bttttttttttb.
  ..iwwwwwwwwi..
  ..iwyyyyyywi..
  ...iyyyyyyi...
  ....iyyyyi....
  .....iyyi.....
  .....iyyi.....
  ....iwywwi....
  ...iwwywwwi...
  ..iwwyyyywwi..
  ..iwyyyyyYwi..
  .bttttttttttb.
  .bbbbbbbbbbbb.`)
ic("relic-keeper", `
  ..uuu....uuu..
  ..uiu....uiu..
  ...uiu..uiu...
  ....uiuuiu....
  .....yyyy.....
  ...yyyyyyyy...
  ..yylyryyyyY..
  ..ylyrryyryY..
  ..yyrrorrryY..
  ..yyroyorryY..
  ..yyrooorryY..
  ...yyrrryyY...
  .....YYYY.....`)
ic("relic-heart", `
  ...y..yy..y...
  ...yyyyyyyy...
  .rrylyyyyyYrr.
  .rpprrrrrrrrr.
  rpwprrrrrrrrrR
  rpprrrrrrrrrrR
  rrrrrrrrrrrrrR
  rrrrrrrrrrrrRR
  .rrrrrrrrrrRR.
  ..rrrrrrrrRR..
  ...rrrrrrRR...
  ....rrrrRR....
  .....rrRR.....
  ......RR......`)

// ---------------------------------------------------------------- Whisper Forest: power-ups
ic("snack", `
  ....rrrrr.....
  ..rrrwwrrr....
  .rrprwwrr.....
  .rpprrrrr..r..
  rrrrwrrrrr.rR.
  rrrwwrrrwwrrR.
  rRRRRRRRRRRRR.
  ....cccC......
  ....ccCC......
  ....cccC......
  ...ccccCC.....
  ...cccCCC.....`, px(11, 1, "r"), px(13, 2, "p"))
ic("forager", `
  ....bbbbbb....
  ...bb....bb...
  ..bb......bb..
  ..b..ll.rr.b..
  ..b.lyyyrpr.b.
  .tttttttttttt.
  .BtBtBtBtBtBb.
  .tBtBtBtBtBtb.
  .BtBtBtBtBtBb.
  ..BtBtBtBtBb..
  ..tBtBtBtBtb..
  ...bbbbbbbb...`, px(4, 3, "g"), px(3, 4, "g"), px(3, 3, "h"))
ic("sap", `
  ......l.......
  .....ly.......
  .....lyy......
  ....lyyyy.....
  ....lyyyyo....
  ...llyyyyyo...
  ..lwlyyyyyoo..
  ..lwyyyyyyoo..
  ..lyyyyyyyoY..
  ..yyyyyyyooY..
  ...yyyyyooY...
  ....oooYYY....`, px(7, 7, "Y"), px(8, 8, "Y"), px(6, 8, "Y"), px(7, 9, "o"), px(12, 2, "l"), px(1, 11, "l"))
ic("owl-eyes", rect(1, 2, 12, 11, "B"), rect(0, 4, 14, 7, "B"), rect(2, 13, 10, 1, "b"),
  poly([0, 0, 4, 3, 0, 5], "b"), poly([14, 0, 10, 3, 14, 5], "b"), line(1, 2, 6, 4, "D"), line(12, 2, 7, 4, "D"),
  circ(3, 7, 3, "y"), circ(10, 7, 3, "y"), rect(2, 6, 3, 3, "k"), rect(9, 6, 3, 3, "k"), px(2, 6, "w"), px(9, 6, "w"),
  px(0, 7, "l"), px(13, 7, "Y"), px(6, 7, "Y"), px(7, 7, "l"),
  rect(6, 9, 2, 2, "o"), px(6, 11, "Y"), px(7, 11, "Y"), px(3, 12, "t"), px(5, 12, "t"), px(8, 12, "t"), px(10, 12, "t"))
ic("bramble", `
  ....c....c....
  .....gggg.....
  .c.ggGGGGgg.c.
  ..ghG....Ggg..
  ..gG......Gg..
  .ghG..rr..Ggg.
  cgG..rprr..Ggc
  .gG..rrrR..Gg.
  .ggG..RR..Ggg.
  ..gG......Gg..
  ..ggG....Ggg..
  .c.ggGGGGgg.c.
  .....gggg.....
  ....c....c....`)
ic("wild-heart", `
  .c..c....c..c.
  .c.cc....cc.C.
  ..ccc....ccC..
  ...cC....cC...
  ..rrrc..crrr..
  .rpprrrrrrrrr.
  rpwprrrrrrrrrR
  rpprrrrrrrrrrR
  rrrrrrrrrrrrRR
  .rrrrrrrrrrRR.
  ..rrrrrrrrRR..
  ...rrrrrrRR...
  ....rrrrRR....
  .....rrRR.....`, px(4, 9, "h"), px(5, 10, "g"), px(3, 8, "g"), px(4, 8, "g"))
// the streak-cap upgrade: a hot flame with a "+"
ic("hotstreak", `
  ..............
  ....o.........
  ...oo.........
  ...ooo........
  ..oooo..o.....
  ..ooyoo.oo....
  .oooyyooooo...
  .ooyylyyooo...
  oooyyllyyoooo.
  ooyylllyyoooo.
  ooyyllllyooo..
  .ooyylllyooo..
  ..ooyyyyyoo...
  ...oooooooo...`, vline(11, 0, 5, "w"), hline(9, 2, 5, "w"), px(11, 2, "l"),
  O({ swap: { o: "r" } }))

// ---------------------------------------------------------------- Whisper Forest: relics
ic("relic-acorn", `
  .......bb.....
  ......bb......
  ...bbbbbbbb...
  ..bBbBbBbBbb..
  .bBbBbBbBbBbD.
  .bbBbBbBbBbDD.
  ..tttttttttB..
  ..tcttttttBB..
  ..tccttttBBB..
  ..ttctttttBB..
  ...ttttttBB...
  ....ttttBB....
  .....ttBB.....
  ......tB......`)
ic("relic-moth", O({ mx: true }), `
  ..t....
  ...t...
  .ii.t..
  iiwi.tt
  iwwwiit
  iwvwwit
  iwwwwit
  .iwwiiB
  ..iiiiB
  .iiwiiB
  iwwwi.B
  iwwi...
  .ii....
  .i.....`)
ic("relic-bark", `
  ..bbbbbbbbbb..
  .bBtBBbBBtBBb.
  .bBtBBbBBtBBD.
  .bBtBbbBBtBBD.
  .bBBBbBBBtBBD.
  .bBtBbBBBBBBD.
  .bBtBbBgGtBBD.
  .bBtBBhggGBBD.
  ..bBtBbggtBD..
  ..bBtBbBBtBD..
  ...bBBbBBBD...
  ....bBbBBD....
  .....bbDD.....`, px(2, 1, "t"), px(3, 0, "t"), px(4, 0, "t"))
ic("relic-lantern", `
  .....yyyy.....
  ....y....y....
  ....yyyyyy....
  ...yYYYYYYy...
  ...sUUuuUUS...
  ...sUuiiuUS...
  ...sUiwwiUS...
  ...suiwwiuS...
  ...sUiwwiUS...
  ...sUuiiuUS...
  ...yYYYYYYy...
  ..yyyyyyyyyY..`, px(6, 4, "i"), px(7, 3, "y"), px(6, 7, "U"), px(8, 7, "U"), px(1, 5, "i"), px(12, 8, "i"), px(11, 3, "w"))

// ---------------------------------------------------------------- Sunscorch Desert: power-ups
// cactus juice: a flask of green juice with a cactus on the label and a flower on the cork
ic("juice", `
  ......rp......
  .....bBtb.....
  .....bBBb.....
  ......ii......
  ......ii......
  ....iiiiii....
  ...iwjjjjji...
  ..iwjjjjjjJi..
  ..ijjjjjjjJi..
  ..ijjjjjjjNi..
  ..iJJJJJJJNi..
  ..iJJJJJJNNi..
  ...iJJJNNNi...
  ....iiiiii....`, vline(7, 7, 5, "N"), px(6, 8, "N"), px(5, 8, "N"), px(5, 7, "N"), px(8, 9, "N"), px(9, 9, "N"), px(9, 8, "N"), px(6, 7, "j"))
// treasure hunter: stacked gold coins, a ruby, a glint
ic("treasure", `
  ...........l..
  ..yyy.....lwl.
  .ylllY.....l..
  .yyyyY........
  .YYYYY........
  .yyyyY..yyy...
  .YYYYY.ylllY..
  .yyyyY.yyyyY..
  .YYYYY.YYYYY..
  .yyyyrryyyyY..
  .YYYrpwrYYYY..
  .yyyrprRyyyY..
  .YYYYrRYYYYY..
  yyyyyyyyyyyyy.`)
// sunblade: a golden scimitar with a sun-disk guard
ic("sunblade", `
  ............w.
  ...........wl.
  ..........wly.
  .........wlyY.
  ........wlyY..
  .......wlyY...
  ..o.o.wlyY....
  ...lyylyY.....
  .olwlyY.......
  ..lyyl........
  .o.bl.o.......
  ..bb..........
  .bb...........
  bb............`)
// mirage step: a boot, its two heat-ghosts behind it, and the shimmer under it
ic("mirage-step", (c) => {
  const boot = (ox, k1, k2, k3, ghost) => {
    const B = ["...ccc.", "...cCc.", "...cCc.", "...cCcc", "..cCCCc", "cccCCCC", "CCCCCCC"]
    B.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === ".") return
      if (ghost && (x + y) % 2) return
      c.px(ox + x, 3 + y, ch === "c" ? k1 : k2)
    }))
    for (let x = 0; x < 7; x++) if (!ghost || x % 2 === 0) c.px(ox + x, 10, k3)
  }
  boot(0, "i", "u", "U", true); boot(3, "m", "v", "V", true); boot(7, "t", "B", "b", false)
  for (let x = 0; x < 14; x++) { c.px(x, 12 + ((x >> 1) % 2), x % 3 ? "l" : "_") }
})
// antidote: a teal tonic with a white cross on a red label
ic("antidote", `
  .....bbbb.....
  .....BttB.....
  ......ee......
  ......ee......
  ....eeeeee....
  ...eXTTTTTe...
  ..eXTTTTTTWe..
  ..eXrrrrrrWe..
  ..eTrrwwrrWe..
  ..eTrwwwwrWe..
  ..eTrrwwrrWe..
  ..eTTTTTTWWe..
  ...eWWWWWWe...
  ....eeeeee....`, px(4, 6, "w"))
// sandstorm cloak: a hooded sand-coloured cloak with a terracotta hem, sand blowing past
ic("cloak", `
  ....aaaa......
  ...azzaaA.....
  ..azannnaA....
  ..aznnnnnA....
  ..aznynynA..z.
  ..aznnnnnAA...
  .azzannnaaAAz.
  .azaaaaaaaAAAz
  azzaaAaaaaAAAA
  azaaaAaaaaaAAA
  azaaaAaaaaaaAA
  aazaaAaaaaaaaA
  rRrrRrrRrrRrrR
  .r..r..r..r...`)
// ---------------------------------------------------------------- Sunscorch Desert: relics
ic("relic-scarab", O({ mx: true }), `
  ....y..
  .....yy
  y...yly
  .y.yyyy
  ..yYlyy
  ...YYYY
  y.TXXTW
  .yTXTTW
  ..TXTTW
  .yTTTTW
  y.TTTTW
  ..WTTTW
  ...WWTW
  ....WW.`)
ic("relic-sundisk", (c) => {
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) {
    const dx = x - 6.5, dy = y - 6.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx)
    if (d < 1.8) c.px(x, y, dx + dy < 0 ? "p" : "r")
    else if (d < 2.6) c.px(x, y, "R")
    else if (d < 4.7) c.px(x, y, dx + dy < -2.5 ? "l" : dx + dy > 2.5 ? "Y" : "y")
    else if (d < 7.2) {
      const ray = Math.abs(((a / (Math.PI / 4)) % 1 + 1) % 1 - 0.5)
      if (ray > 0.38 && d < 6.6) c.px(x, y, dx + dy < 0 ? "l" : "y")
    }
  }
  c.px(4, 4, "w")
})
// desert rose: a sand-pink bloom, its petals spiralling in, on a sage stem
ic("relic-rose", `
  ....pppp......
  ..ppcrrrpp....
  .pcrpppprRp...
  .prppRRpprRp..
  pcprRccRprRp..
  prprcrrRpRrp..
  prpRrppRpRrp..
  prRpRRRrpRrR..
  .prRppppRrR...
  .pprRRRRRrR...
  ...pRRRRRR....
  .....N.jj.....
  ..jjjN.jJj....
  ...jJNN.......`)
// djinn lamp: a gold oil lamp, a violet wisp curling from the spout
ic("relic-lamp", `
  ..m...........
  .mvm..m.......
  ..mvvmvm......
  ....vm........
  ...m....l.....
  ........y.....
  ......yyyyY...
  y....ylllyyY.Y
  .yy.yllyyyyYYY
  ..yyyllyyyyY.Y
  ...yyyyyyyYYY.
  .....YYYYYY...
  ......YyyY....
  .....yyyyyY...`, px(7, 8, "w"))

// ---------------------------------------------------------------- Sunscorch Desert: status
// poison: a green drop with a little skull
ic("poison", `
  ......P.......
  ......P.......
  .....PPO......
  .....PPO......
  ....PPOOO.....
  ...PPOOOOO....
  ..PPOwwwOOO...
  ..POwwwwwOO...
  .PPOwkwkwOOM..
  .POOwwwwwOOM..
  .POOOwkwOOOM..
  ..POOOOOOOM...
  ...OOOOOMM....
  ....MMMMM.....`)
// scorched: a white-hot sun over wavy heat lines
ic("scorched", (c) => {
  for (let y = 0; y < 10; y++) for (let x = 0; x < 14; x++) {
    const dx = x - 6.5, dy = y - 4.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx)
    if (d < 3.4) c.px(x, y, d < 1.6 ? "w" : dx + dy < -1 ? "l" : dx + dy > 2 ? "o" : "y")
    else if (d >= 4.4 && d < 6) {
      const ray = Math.abs(((a / (Math.PI / 4)) % 1 + 1) % 1 - 0.5)
      if (ray > 0.36) c.px(x, y, "o")
    }
  }
  for (const [y0, k] of [[10, "r"], [12, "o"]]) for (let x = 1; x < 13; x++) c.px(x, y0 + ((x >> 1) % 2), k)
})

// ---------------------------------------------------------------- Snowpeak: power-ups
// hot cocoa: a red mug with a white band, a marshmallow afloat, steam curling up
ic("cocoa", `
  .....w...w....
  ....w...w.....
  ....w....w....
  .....w..w.....
  ..............
  .cccccccccc...
  .cbwwbbbbDc...
  .prrrrrrrrRRR.
  .prrrrrrrrR..R
  .pwwwwwwwwe..R
  .prrrrrrrrRRR.
  .prrrrrrrrR...
  ..rrrrrrrR....
  ...RRRRRR.....`, px(4, 9, "r"), px(6, 9, "r"))
// ice pick: an ice axe, steel head with a hooked pick and a flat adze, a strap on the shaft, chips of ice
ic("icepick", (c) => {
  c.line(1, 13, 9, 5, "b"); c.line(2, 13, 10, 5, "B"); c.px(1, 12, "B")
  c.px(0, 13, "s"); c.px(1, 13, "e")
  // head, across the top of the shaft
  c.line(6, 1, 13, 8, "s"); c.line(7, 1, 13, 7, "e"); c.line(5, 1, 6, 1, "e"); c.px(4, 2, "s"); c.px(3, 3, "S")
  c.rect(12, 7, 2, 3, "S"); c.px(12, 7, "e"); c.px(9, 4, "S"); c.px(10, 5, "S")
  // strap
  c.px(4, 9, "r"); c.px(5, 9, "r"); c.px(4, 10, "R"); c.px(3, 11, "r")
  // ice chips flying off the pick
  c.px(1, 1, "i"); c.px(2, 0, "Z"); c.px(1, 4, "i"); c.px(0, 5, "Z")
})
// thermal scarf: a knitted orange-and-red scarf in a loop, its fringed tails hanging, warmth shimmering off it
ic("scarf", (c) => {
  // the loop: the back half darker, the front half lit, knitted stripes
  for (let y = 0; y < 9; y++) for (let x = 0; x < 14; x++) {
    const d = ((x + 0.5 - 7) / 6.6) ** 2 + ((y + 0.5 - 4) / 3.8) ** 2, di = ((x + 0.5 - 7) / 4.2) ** 2 + ((y + 0.5 - 3.4) / 1.7) ** 2
    if (d > 1 || di < 1) continue
    const front = y >= 4, stripe = Math.floor(x / 2) % 2
    c.px(x, y, front ? (stripe ? "o" : "r") : (stripe ? "r" : "R"))
  }
  // two tails hanging from the knot, striped, fringed
  for (let j = 0; j < 7; j++) {
    const x0 = 5 - Math.round(j * 0.35), k = j % 2 ? "o" : "r"
    c.px(x0, 6 + j, "p"); c.px(x0 + 1, 6 + j, k); c.px(x0 + 2, 6 + j, "R")
  }
  for (let j = 0; j < 5; j++) {
    const x0 = 8 + Math.round(j * 0.5), k = j % 2 ? "o" : "r"
    c.px(x0, 7 + j, k); c.px(x0 + 1, 7 + j, k); c.px(x0 + 2, 7 + j, "R")
  }
  c.px(3, 13, "y"); c.px(5, 13, "y"); c.px(8, 12, "y"); c.px(10, 12, "y")
  c.rect(6, 5, 3, 2, "r"); c.px(6, 5, "p"); c.px(8, 6, "R")
  c.px(1, 4, "p"); c.px(2, 6, "p")
})
// frozen edge: a sword whose blade is crusted in ice crystals, frost sparkling off it
ic("frozen-edge", (c) => {
  for (let i = 0; i <= 8; i++) { c.px(4 + i, 9 - i, "w"); c.px(5 + i, 9 - i, "i"); c.px(5 + i, 10 - i, "u") }
  c.px(13, 0, "w"); c.px(13, 1, "i")
  // guard, grip, pommel
  c.line(1, 8, 5, 12, "U"); c.line(2, 8, 5, 11, "u"); c.px(2, 11, "b"); c.px(1, 12, "b"); c.px(0, 13, "I")
  // the ice crust: crystals growing off the blade
  for (const [x, y, k1, k2] of [[6, 6, "Z", "I"], [8, 3, "Z", "I"], [10, 7, "I", "U"], [7, 9, "I", "U"], [12, 4, "Z", "I"]]) { c.px(x, y, k1); c.px(x, y - 1, k1); c.px(x + 1, y, k2); c.px(x, y + 1, k2) }
  c.px(3, 4, "w"); c.px(11, 10, "w"); c.px(9, 0, "Z")
})
// avalanche: a curling wave of snow, boulders tumbling in it
ic("avalanche", (c) => {
  // billows of snow pouring down a slope, boulders tumbling in them
  c.poly([5, 0, 14, 0, 14, 9], "S"); c.line(5, 0, 13, 8, "s"); c.px(12, 2, "e")
  const puff = (cx, cy, r) => {
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      if (x * x + y * y > r * r) continue
      c.px(cx + x, cy + y, x + y > r * 0.5 ? "E" : x + y < -r * 0.9 ? "w" : "F")
    }
  }
  puff(3, 3, 2.3); puff(6, 6, 2.9); puff(3, 9, 2.2); puff(9, 9, 3.3); puff(12, 12, 1.8)
  const rock = (cx, cy, r) => { for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y <= r * r + 0.4) c.px(cx + x, cy + y, x + y < 0 ? "s" : "S") }
  rock(8, 11, 1.4); rock(5, 8, 1); rock(11, 6, 1)
  c.px(7, 10, "e")
  // speed lines
  c.hline(9, 1, 3, "i"); c.hline(11, 3, 3, "i"); c.px(0, 12, "i"); c.px(1, 13, "i")
})
// glacier heart: a heart cut from blue ice, its facets catching the light
ic("glacier-heart", HEART, line(7, 3, 3, 7, "Z"), line(7, 3, 11, 7, "u"), line(3, 7, 7, 11, "i"), line(11, 7, 8, 10, "U"), px(7, 3, "w"), px(4, 5, "w"),
  O({ swap: { r: "I", R: "U", p: "Z" } }))

// ---------------------------------------------------------------- Snowpeak: relics
// ember locket: a gold heart locket on its chain, an ember glowing inside
ic("relic-locket", `
  ..y........y..
  ...y......y...
  ....y....y....
  .....y..y.....
  ......yy......
  ....yyyyyY....
  ...yllllyyY...
  ..ylyyyyyyyY..
  ..ylyoorryyY..
  ..yyyolrRyYY..
  ...yyyrRyyY...
  ....yyyyyY....
  .....YYYY.....
  ......YY......`)
// aurora shard: a violet crystal with a ribbon of green light running through it
ic("relic-aurora", (c) => {
  const pts = [[6, 0], [9, 3], [10, 10], [7, 13], [4, 11], [3, 4]]
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) {
    let ins = false
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j]
      if ((yi > y + 0.5) !== (yj > y + 0.5) && x + 0.5 < ((xj - xi) * (y + 0.5 - yi)) / (yj - yi) + xi) ins = !ins
    }
    if (!ins) continue
    const band = y - x * 1.2
    c.px(x, y, Math.abs(band - 1) < 1.3 ? (band < 1 ? "h" : "X") : x > 7 ? "V" : x < 5 ? "m" : "v")
  }
  c.px(5, 2, "w"); c.px(5, 3, "m"); c.px(4, 6, "w")
  c.px(12, 2, "h"); c.px(13, 5, "X"); c.px(1, 9, "m"); c.px(11, 12, "w")
})
// yeti fur: a shaggy white tuft tied with a blue cord
ic("relic-yeti", `
  ....w...w.....
  ...wFw.wFw.w..
  ..wFFwFFFwFw..
  ..FFFFFFFFFFw.
  .wFFEFFEFFFFE.
  .FFEFFEFFEFFE.
  .FFFFFFFFFEFE.
  ..UuuuuuuuuU..
  ..FFEFFFEFFE..
  ..FEFFEFFEFE..
  ..EFFEFFEFFE..
  ..E.FE.EF.EH..
  ....E...E.H...
  ..............`)
// snow globe: a glass dome with a little pine and falling snow, on a wooden base with a gold band
ic("relic-globe", `
  ....iiiiii....
  ...iwZZZZZi...
  ..iwZZwZZZZi..
  ..iZZZKZZwZi..
  .iZZwKKKZZZZi.
  .iZZZFKFZZZZi.
  .iZZKKKKKZwZi.
  .iZZFKKKFZZZi.
  ..iZZZbZZZZi..
  ..iFFFFFFFEi..
  ...bbbbbbbb...
  ..yyyyyyyyyY..
  ..BBBBBBBBBb..
  ..bbbbbbbbbb..`)

// ---------------------------------------------------------------- build relics (drum, mirror, glove, pyre, glass, midas)
// war drum: a red drum laced in gold, two sticks crossed over the skin
ic("relic-drum", `
  ..............
  .w..........w.
  ..tt......tt..
  ....tt..tt....
  ......tt......
  ...yctcctcy...
  .yyccccccccyy.
  .ylyyyyyyyyyY.
  .rprYrrrYrrrR.
  .rpYrYrYrYrRR.
  .rYrrrYrrrYRR.
  .yyyyyyyyyyyY.
  ..YYYYYYYYYY..`)
// mirror shield: a round polished disc in a gold rim, a band of light across it and a star glint
ic("relic-mirror", (c) => {
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) {
    const dx = x - 6.5, dy = y - 6.5, d = Math.hypot(dx, dy), s = dx + dy
    if (d >= 7.2) continue
    if (d >= 5.3) c.px(x, y, s < -2.5 ? "l" : s > 3 ? "Y" : "y")
    else c.px(x, y, s === -2 || s === -1 ? "w" : s === 2 ? "e" : s > 4 ? "u" : s < -5 ? "e" : "i")
  }
  c.px(4, 2, "w"); c.px(4, 3, "w"); c.px(4, 4, "w"); c.px(3, 3, "w"); c.px(5, 3, "w")
})
// duelist's glove: a tan leather gauntlet, fingers up, with a gold wrist band and a flared cuff
ic("relic-glove", `
  .....tB.tB....
  ..tB.tB.tB....
  ..tB.tB.tB.tB.
  ..tB.tB.tB.tB.
  ..tBbtBbtBbtb.
  tt.tBBBBBBBBb.
  tB.tBBBBBBBBb.
  tBBtBBBBBBBBb.
  .tBBBBBBBBBb..
  ..tBBBBBBBb...
  ..lyyyyyyyY...
  .tBBBBBBBBBb..
  tBBBBBBBBBBBb.
  bbbbbbbbbbbbb.`)
// pyre ash: a grey heap with live coals in it, embers drifting up
ic("relic-pyre", `
  .......l......
  .......y...o..
  ...o..........
  ...y.....y....
  .........o....
  ......y.......
  .....xxqq.....
  ....xqyqqQ....
  ...xqqoyqqQ...
  ..xqylqqoyqQ..
  .xqqoyqqqoqqQ.
  .qqoqqqyoqqQQ.
  .QQQQQQQQQQQQ.`)
// glass fang: a pale see-through fang, a crack running down it and a chip fallen off
ic("relic-glass", `
  ...IiiiiiiI...
  ...iZwwZZiIu..
  ...iZwZZUiIu..
  ...iZZZUZiIu..
  ....iZZiUiIu..
  ....iZZUZiIu..
  ....iZUZiIu...
  ...iZZZUIu....
  ...iZZiIu.....
  ..iZZiIu...i..
  ..iZiIu...iZ..
  .iZiu.........
  .iu...........`)
// midas knuckles: gold knuckle-dusters, four finger rings over a palm bar
ic("relic-midas", `
  ..............
  ...........w..
  ..........wlw.
  ..ll.yy.yy.w..
  .llllyyyyyyyy.
  .ly..y..y..yY.
  .ly..y..y..yY.
  .yyyyyyyyyyyY.
  .yy........yY.
  .yY........yY.
  ..yyyyyyyyyYY.
  ...YYYYYYYYY..`)

// ---------------------------------------------------------------- Snowpeak: status
// cold: a snowflake
ic("cold", (c) => {
  const cx = 6, cy = 6
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    for (let i = 1; i <= 6; i++) c.px(cx + dx * i, cy + dy * i, i === 6 ? "w" : "I")
    // a V of side branches on each arm
    for (const s of [-1, 1]) { const bx = cx + dx * 4, by = cy + dy * 4; c.px(bx + (dy ? s : 0) - dx, by + (dx ? s : 0) - dy, "i"); c.px(bx + (dy ? s * 2 : 0) - dx * 2, by + (dx ? s * 2 : 0) - dy * 2, "Z") }
  }
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 1; i <= 3; i++) c.px(cx + dx * i, cy + dy * i, i === 3 ? "Z" : "u")
  c.px(cx, cy, "w")
})
// frozen: a block of ice, lit top, a crack in its face
ic("frozen", (c) => {
  c.poly([0, 4, 4, 0, 14, 0, 10, 4], "Z"); c.poly([10, 4, 14, 0, 14, 10, 10, 14], "u"); c.rect(0, 4, 10, 10, "I")
  c.hline(0, 4, 10, "i"); c.vline(10, 4, 10, "U"); c.hline(1, 1, 3, "w"); c.px(4, 1, "w")
  c.line(1, 12, 5, 6, "Z"); c.line(2, 12, 4, 9, "i"); c.px(6, 5, "Z")
  c.line(7, 6, 8, 9, "U"); c.line(8, 9, 6, 12, "U"); c.px(9, 10, "U")
  c.px(12, 3, "i"); c.px(12, 8, "U")
})
// music: two beamed notes, same cream as the speaker (appended last so no other icon moves)
ic("music", `
  ....cccccccc..
  ....cccccccc..
  ....cCCCCCcc..
  ....c.....cc..
  ....c......c..
  ....c......c..
  ....c......c..
  ....c......c..
  ..ccc....ccc..
  .cccc...cccc..
  ccccc..ccccc..
  cccCC..cccCC..
  .cCC....cCC...
  ..............`)

// ---------------------------------------------------------------- axe moves + axe power-ups
// small 45-degree axe (10x9), same shape as "_axed"
sprite("_hax", { w: 10, h: 9 }, `
  .....SSBb.
  ......Bbs.
  .....Bbsss
  ....Bb.sss
  ...Bb..sew
  ..Bb...eew
  .Bb.....w.
  yb........
  y.........`)
// swoosh band: arc of radius R around (cx, cy) between angles a0..a1 (radians, y up), thin at a0, thick at a1
function band(c, cx, cy, R, a0, a1, t0, t1) {
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) {
    const dx = x + 0.5 - cx, dy = cy - (y + 0.5), d = Math.hypot(dx, dy), a = Math.atan2(dy, dx)
    const u = (a - a0) / (a1 - a0)
    if (u < 0 || u > 1) continue
    const t = t0 + (t1 - t0) * u
    if (d <= R && d >= R - t) c.px(x, y, d > R - 0.9 ? "l" : "w")
  }
}
// impact lines radiate from the cutting edge (down-right)
ic("chop", stamp("_axed", -1, 0), (c) => {
  for (const [x, y] of [[11, 9], [12, 10], [8, 12], [9, 13], [13, 7]]) c.px(x, y, "l")
  c.px(12, 10, "y"); c.px(9, 13, "y")
})
// axe upright, head at the bottom: speed lines above the blade, spark under the edge
ic("overhead", `
  ....yy........
  ....Bb..l...l.
  ....Bb..w...w.
  ....Bb..l...l.
  ....Bb........
  ....Bb....ew..
  ....Bb...seew.
  ....Bb..sseew.
  ....Bb.ssseeew
  ...SBbSsssseew
  ..SSBbSssssee.
  ...SBbsssse...
  .....b.......l
  ...........l..`, px(12, 13, "y"), px(13, 11, "y"))
ic("throw", stamp("_hax", 4, 0), grid(0, 1, `
  www.
  ....
  .ww.
  ....
  www.`), grid(0, 8, `
  ............l.
  .............l
  .l...........l
  llwwwwwwwwwwl.
  .l............`))
// wide spin: a thin arc behind the axe, thickening towards the head (never over it)
ic("sweep", (c) => band(c, 7.5, 7.5, 7.5, 2.95, 1.25, 0.8, 2), stamp("_axed", 0, 0))
ic("warcry", O({ mx: true }), `
  ...r...
  ...rr..r
  r..rpr.r
  .rrrppr.
  .rppppw
  ..rppww
  rrppppw
  .Rrrppw
  ..Rrppp
  ..rRrpw
  .rRRrpw
  .R..Rrr
  R....RR
  ......R`)
// big upright axe head with a down arrow (heavier blow)
ic("heavyhead", `
  ....Bb........
  ...SBbsssssee.
  ..SSBbssssseew
  ..SSBbssssseew
  ..SSBbsssssew.
  ...SBb.sssseew
  ....Bb..ssseew
  ....Bb...sseew
  ....Bb....seew
  ....Bb.....ew.
  ....Bb...yy...
  ....Bb...yy...
  ....yy..yyyy..
  .........yy...`)
ic("boomerang", stamp("_hax", 0, 5), (c) => {
  // curve up to a first hit, then bounce down to a second one
  c.px(3, 3, "l"); c.px(4, 2, "l"); c.px(5, 1, "l"); c.px(6, 1, "l"); c.px(7, 1, "l")
  for (const [cx, cy] of [[10, 1], [10, 12]]) { c.px(cx, cy - 1, "y"); c.px(cx - 1, cy, "y"); c.px(cx + 1, cy, "y"); c.px(cx, cy + 1, "y"); c.px(cx, cy, "w") }
  for (const [x, y] of [[12, 2], [13, 3], [13, 4], [13, 5], [13, 6], [13, 7], [12, 8], [11, 9]]) c.px(x, y, "w")
})
ic("widearc", (c) => {
  band(c, 0.5, 13.5, 13, 1.45, 0.05, 0.7, 2.6)
  band(c, 0.5, 13.5, 7.5, 1.45, 0.05, 0.7, 2.4)
})

// ---------------------------------------------------------------- shop
// closed treasure chest: barrel lid, wood planks, brass corner bands, lock plate with keyhole
ic("chest", O({ mx: true }), `
  ..yBBBB
  .yYtttt
  yYyBBBB
  yYybbbb
  yYyDDDD
  yYybbbb
  nnnnnnn
  yYyBBYy
  yYybbyl
  yYybbyk
  yYyDDyk
  yYybbYy
  yYybbbb
  YYYDDDD`)

// ---------------------------------------------------------------- merchandise (shop goods; "m-" prefix)
// Families: potions = glass flasks/bottles/vials, books = lying book with a cover emblem,
// trinkets = charms on a cord. Liquids are drawn in r/R/p (base, shade, light) and recoloured with swap.

// round flask: cork, wide lip, round belly with a light surface line and a glass shine
sprite("_mflask", { w: 14, h: 14 }, `
  .....bbbb.....
  .....bBtb.....
  ....iiiiii....
  .....iiii.....
  .....iwii.....
  ...iiwiiiii...
  ..iwiiiiiiii..
  .iwpppppppppi.
  .iprrrrrrrrRi.
  .iprrrrrrrrRi.
  .irrrrrrrrRRi.
  ..irrrrrrRRi..
  ...iRRRRRRi...
  ....iiiiii....`)
// tall bottle with a paper label band (rows 7-10, x4-8)
sprite("_mbottle", { w: 14, h: 14 }, `
  .....bbbb.....
  .....bBtb.....
  ....iiiiii....
  .....ipri.....
  .....irri.....
  ....iprrRi....
  ...iprrrrRi...
  ...iwwwwwRi...
  ...iwwwwwRi...
  ...iwwwwwRi...
  ...iwwwwwRi...
  ...iprrrrRi...
  ...irrrrRRi...
  ....iiiiii....`)
// slim vial (test tube) with a cork
sprite("_mvial", { w: 14, h: 14 }, `
  ....bbbbbb....
  ....bBBBtb....
  ....iiiiii....
  .....iwii.....
  .....iwii.....
  .....iprRi....
  .....iprRi....
  .....iprRi....
  .....iprRi....
  .....iprRi....
  .....irrRi....
  .....irRRi....
  ......iRi.....
  .......i......`)

ic("m-potion", stamp("_mflask", 0, 0), px(3, 9, "w"))
ic("m-reflex", stamp("_mflask", 0, 0, { swap: { r: "u", R: "U", p: "i" } }),
  hline(5, 8, 4, "w"), hline(4, 9, 6, "w"), hline(5, 10, 4, "w"), rect(6, 9, 2, 1, "k"), px(6, 9, "U"),
  px(10, 0, "y"), px(11, 0, "l"), px(10, 1, "y"), px(9, 2, "Y"))
ic("m-hp", stamp("_mbottle", 0, 0, { swap: { r: "y", R: "Y", p: "l" } }),
  px(5, 8, "r"), px(7, 8, "r"), hline(5, 9, 3, "r"), px(6, 10, "r"), px(5, 8, "p"),
  px(12, 1, "l"), px(11, 2, "l"), px(13, 2, "l"), px(12, 3, "l"), px(12, 2, "w"))
// square tonic bottle with a lightning mark
ic("m-energy", `
  .....bbbb.....
  .....bBtb.....
  .....iiii.....
  ....iilli.....
  ..iiiiiiiiii..
  ..iwlllllllyi.
  ..iwyyyyywyYi.
  ..ilyyyywwyYi.
  ..ilyyywwwwYi.
  ..ilyyyywwyYi.
  ..ilyyywwyyYi.
  ..ilyyywyyyYi.
  ..iyyyyyyyYYi.
  ...iiiiiiiii..`)
ic("m-adrenaline", stamp("_mvial", 0, 0), px(7, 6, "w"), px(6, 7, "w"), px(7, 7, "w"), px(7, 8, "w"), px(6, 9, "w"),
  px(10, 3, "l"), px(11, 2, "l"), px(3, 5, "l"), px(2, 6, "l"))
ic("m-antidote", stamp("_mvial", 0, 0, { swap: { r: "O", R: "M", p: "P" } }),
  vline(7, 6, 3, "w"), hline(6, 7, 3, "w"), px(10, 9, "g"), px(11, 8, "g"), px(11, 9, "G"), px(12, 7, "h"))
// slim decanter of dark red with a white fang charm on a thread
ic("m-vamp", `
  ......bb......
  .....bBtb.....
  .....iiii.....
  ......ii......
  ......ii......
  .....iRRi.....
  ....iRrrRi....
  ...iRrprrRi...
  ...iRrprrRi...
  ...iRrrrrRi...
  ...iRrrrRRi...
  ....iRRRRi....
  .....iiii.....
  ..............`, line(8, 3, 11, 6, "b"), px(11, 7, "w"), px(12, 7, "w"), px(11, 8, "w"), px(12, 8, "e"), px(12, 9, "e"),
  px(5, 7, "w"))
// conical flask of fire oil with a flame inside
ic("m-fire", `
  .....bbbb.....
  .....bBtb.....
  ....iiiiii....
  .....iiii.....
  .....iwii.....
  ....iwiiii....
  ....iwoooi....
  ...iwooyooi...
  ...ioooyooi...
  ..iooylyyooi..
  ..ioylllyyoi..
  .ioryllllyroi.
  .irrryyyyrrRi.
  .iiiiiiiiiiii.`)
ic("m-juice", stamp("_mbottle", 0, 0, { swap: { r: "j", R: "J", p: "h" } }),
  vline(6, 7, 4, "G"), px(8, 7, "G"), hline(6, 8, 3, "G"), px(4, 8, "G"), hline(4, 9, 3, "G"),
  px(6, 0, "p"), px(7, 0, "p"), px(7, 1, "r"))
// jar of amber sap: cloth lid tied with string, drip down the side
ic("m-sap", `
  ..rrrrrrrrrr..
  .rprrprrprrrR.
  ..RbbbbbbbbR..
  ...iiiiiiii...
  .iiiiiiiiiiii.
  .iwlyyyyyyyoi.
  .iwlyyyyyyooi.
  .ilyyyyyyyooi.
  .ilyyyyyyoooi.
  .iyyyyyyyooYi.
  .iyyyyyyoooYi.
  .iyoooooooYYi.
  .iooooooYYYYi.
  ..iiiiiiiiii..`, px(10, 3, "y"), px(10, 4, "y"), px(10, 5, "o"), px(8, 9, "l"), px(7, 10, "l"))
// mug of hot cocoa with steam and a snowflake
ic("m-cocoa", `
  ....w...w.....
  ...w...w......
  ....w...w.....
  .iiiiiiiiii...
  .ibbwwbBBBi...
  .uiiiiiiiiU...
  .iuuuuuuuuUUU.
  .iwwwwwwwwU.U.
  .iuwuuwuuwU.U.
  .iuuuuuuuuUUU.
  .iuuuuuuuuU...
  .iuuuuuuuuU...
  ..UUUUUUUU....
  ..............`)

// ---- books: lying book, cover x2-12 / y0-10, emblem area x3-12 / y1-9
sprite("_mbook", { w: 14, h: 14 }, `
  .Rppppppppppr.
  RRprrrrrrrrrrR
  yRprrrrrrrrrrR
  RRprrrrrrrrrrR
  RRprrrrrrrrrrR
  RRprrrrrrrrrrR
  RRprrrrrrrrrrR
  RRprrrrrrrrrrR
  yRprrrrrrrrrrR
  RRrrrrrrrrrrrR
  RRRRRRRRRRRRRR
  RwwwwwwwwwwwwC
  RCCCCCCCCCCCCC
  .RRRRRRRRRRRRR`)
const book = (cover, ...emblem) => [stamp("_mbook", 0, 0, { swap: cover }), ...emblem]
ic("m-combo", ...book({}, (c) => {
  for (const x of [3, 6, 9]) { c.line(x + 3, 2, x, 8, "l"); c.px(x + 3, 2, "w") }
}))
ic("m-heavy", ...book({ r: "u", R: "U", p: "i" }, grid(3, 1, `
  ....bb....
  ..yyyyyy..
  ...wees...
  ...wess...
  ...wess...
  ...wess...
  ....es....
  .l..s...l.
  ..l....l..`)))
ic("m-heavyhead", ...book({ r: "g", R: "G", p: "h" }, grid(3, 1, `
  .bb.......
  .bb.......
  SSSSsseew.
  SbbSssseew
  SbbSsssssw
  SSSSssssew
  .bb..Ssew.
  .bb...Sw..
  .bb.......`)))
ic("m-boomerang", ...book({ r: "o", R: "Y", p: "y" }, grid(3, 1, `
  ...wwwww..
  ..w.....w.
  .w.......w
  www......w
  .w....eS.w
  .....eeSw.
  ....bss...
  ...b......
  ..b.......`)))
ic("m-widearc", ...book({ r: "T", R: "W", p: "X" }, grid(3, 1, `
  ..llllll..
  .lwwwwwwl.
  lw......wl
  lw..ee..wl
  l..esse..l
  ....bb....
  ....bb....
  ....yy....
  ..........`)))
ic("m-whirl", ...book({ r: "v", R: "V", p: "m" }, grid(3, 1, `
  wwwwwwwwww
  .iiiiiiii.
  ..wwwwww..
  ...iiiii..
  ....wwww..
  .....ii...
  .....w....
  ....w.....
  ..........`)))
ic("m-avalanche", ...book({ r: "K", R: "L", p: "J" }, grid(3, 1, `
  ..........
  .....w....
  ....www...
  ...wwEww..
  ..wwEEEww.
  .wwEEEEEw.
  wwEEEEEEEw
  .w.w..w.w.
  ..........`)))
ic("m-riposte", ...book({ r: "B", R: "b", p: "t" }, grid(3, 1, `
  ..........
  .e......e.
  ..e....e..
  ...e..e...
  ....ee....
  ...e..e...
  .yyy..yyy.
  ..b....b..
  .b......b.`)))

// ---- trinkets: a pendant hanging from a small ring bail
ic("m-sunblade", (c) => {
  for (let i = 1; i < 8; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 4
    for (const r of [4.2, 5.4]) c.px(Math.round(7 + Math.cos(a) * r), Math.round(8 + Math.sin(a) * r), r > 5 ? "y" : "Y")
  }
}, circ(7, 8, 3, "y"), ring(7, 8, 3, "Y"), px(5, 6, "l"), px(6, 5, "l"), px(4, 7, "l"),
  circ(7, 8, 1, "r"), px(6, 7, "p"), ring(7, 1, 1, "y"), px(7, 3, "Y"), px(7, 4, "Y"))
// iron amulet: riveted diamond plate with a raised boss
ic("m-guard", (c) => {
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) {
    const d = Math.abs(x - 7) + Math.abs(y - 8)
    if (d > 5.5) continue
    c.px(x, y, d > 4.5 ? (x + y < 15 ? "s" : "S") : d > 3.5 ? "S" : (x + y < 15 ? "e" : "s"))
  }
}, px(7, 5, "w"), circ(7, 8, 1, "S"), px(7, 8, "e"), px(6, 7, "w"),
  px(7, 4, "e"), px(3, 8, "e"), px(11, 8, "S"), px(7, 12, "S"),
  ring(7, 1, 1, "s"), px(6, 0, "e"), px(7, 3, "S"))
ic("m-wall", ring(7, 1, 1, "s"), vline(7, 3, 1, "S"), grid(2, 4, `
  yyyyyyyyyy
  yrrrrwwwwy
  yrrrrwwwwy
  yrrrrwwwwy
  ywwwwrrrry
  ywwwwrrrry
  .ywwwrrry.
  ..ywwrry..
  ...yyyy...`))
ic("m-wildheart", grid(0, 1, HEART), O({ swap: { r: "B", R: "b", p: "t", w: "t" } }),
  line(3, 5, 6, 8, "b"), line(6, 8, 9, 5, "b"), vline(6, 8, 3, "b"), px(4, 4, "t"), px(5, 5, "t"),
  px(10, 4, "g"), px(11, 3, "h"), px(9, 3, "g"), ring(7, 1, 1, "b"))
// barred owl feather: leaf shape along an axis, light/dark bars, pale quill
const feather = (x0, y0, x1, y1, hw) => (c) => {
  const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) {
    const dx = x + 0.5 - x0, dy = y + 0.5 - y0, u = (dx * ux + dy * uy) / L, d = dx * -uy + dy * ux
    if (u < 0 || u > 1) continue
    const w = hw * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.25)), 0.6)
    if (Math.abs(d) > w) continue
    c.px(x, y, Math.abs(d) < 0.5 ? "c" : Math.floor(u * L / 2) % 2 ? "t" : (d > 0 ? "b" : "B"))
  }
}
ic("m-owleyes", feather(3.5, 3, 12.5, 13.8, 3.6), line(2, 2, 4, 4, "c"),
  ring(2, 1, 1, "y"), px(4, 3, "o"), px(3, 3, "y"), px(4, 2, "y"))
ic("m-hotstreak", line(2, 0, 6, 5, "r", 2), line(11, 0, 7, 5, "u", 2), circ(7, 9, 4, "y"), ring(7, 9, 4, "Y"),
  grid(5, 6, `
  ..o.
  .oo.
  .oyo
  oyyo
  oyyo
  .oo.`), px(4, 7, "l"))
// thorny bracelet: a twisted brown vine ring with pale thorns, two leaves and a red berry bead
ic("m-bramble", (c) => {
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) {
    const dx = x + 0.5 - 7, dy = y + 0.5 - 7, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx)
    if (d > 5.2 || d < 3.3) continue
    const tw = Math.floor((a / Math.PI) * 6 + d * 0.7 + 12) % 2
    c.px(x, y, tw ? (dx + dy < 0 ? "t" : "B") : "b")
  }
  for (const a of [0.3, 1.1, 1.9, 2.7, 3.5, 4.3, 5.1, 5.9]) c.px(Math.floor(7 + Math.cos(a) * 6.3), Math.floor(7 + Math.sin(a) * 6.3), "w")
}, px(2, 3, "g"), px(3, 2, "h"), px(2, 2, "g"), px(11, 9, "g"), px(12, 9, "G"), circ(7, 11, 1, "r"), px(6, 11, "p"), px(8, 12, "R"))
// frost rune stone: rounded standing stone, snow cap, glowing ice rune, frost sparkles
ic("m-frozenedge", `
  ...FFFFFF.....
  ..FFFFFFFF....
  .FFEsssEFFE...
  .Fsseesssssk..
  .sseesssssSS..
  .sesssssssSS..
  .sesssssssSS..
  .sssssssssSS..
  .sssssssssSS..
  .sssssssssSS..
  .ssssssssSSS..
  ..SSsssSSSS...
  ...SSSSSSS....
  ..............`, px(11, 3, "S"), vline(6, 4, 7, "I"), line(6, 7, 3, 4, "I"), line(6, 7, 9, 4, "I"), vline(6, 6, 3, "Z"),
  px(6, 7, "w"), px(12, 1, "Z"), px(13, 2, "w"), px(12, 3, "Z"), px(11, 2, "w"), px(12, 2, "Z"), px(13, 9, "Z"))
const heartGem = (c) => {
  const H = HEART.trim().split("\n").map((r) => r.trim())
  H.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return
    let k
    if (y <= 3) k = "p"
    else { const a = (x - 6.5) / Math.max(1, 12.5 - y); k = a < -0.55 ? "r" : a < 0 ? "p" : a < 0.55 ? "r" : "R" }
    c.px(x, y + 1, k)
  }))
  c.px(3, 2, "w"); c.px(2, 3, "w"); c.px(3, 3, "w"); c.px(10, 2, "w")
  c.hline(1, 4, 12, "R")
}
ic("m-battery", heartGem, px(12, 0, "l"), px(13, 1, "l"), px(11, 1, "l"), px(12, 1, "w"))
ic("m-glacier", heartGem, O({ swap: { p: "Z", r: "I", R: "u", l: "w" } }))
// faceted amethyst gem with a glowing rune
ic("m-rune", `
  ..............
  ....mmmmmm....
  ...mwmmmmvm...
  ..mwmmmmmvvv..
  .mmmmmmmmvvvV.
  .vvvvvvvvVVVV.
  ..mvvvvvVVVV..
  ...mvvvvVVV...
  ....mvvvVV....
  .....mvVV.....
  ......VV......
  ..............
  ..............
  ..............`, vline(7, 5, 4, "w"), px(6, 6, "w"), px(8, 7, "w"),
  px(1, 0, "m"), px(0, 1, "m"), px(2, 1, "m"), px(1, 1, "w"), px(12, 10, "m"), px(12, 12, "m"), px(11, 11, "m"), px(13, 11, "m"), px(12, 11, "w"))

// ---- smith's goods & tools
ic("m-whetstone", `
  ...........w..
  ..........wlw.
  ...........w..
  .....esssssss.
  ....esewwsssS.
  ...essseewssS.
  ...SSSSSSSSQQ.
  ...SSSSSSSSQ..
  .tttttttttttt.
  .BBBBBBBBBBBb.
  .BBBBBBBBBBBb.
  .bbbbbbbbbbbb.
  ..............
  ..............`)
ic("m-scroll", `
  .bccttttttttb.
  bBtttttttttBBb
  .bBBBBBBBBBBb.
  ..wwwwwwwwwC..
  ..wwwwwwwwwC..
  ..wwwwwwwwwC..
  ..wwwwwwwwwC..
  ..wwwwwwwwwC..
  ..wwwwwwwwwC..
  ..wwwwwwwwwC..
  .bccttttttttb.
  bBtttttttttBBb
  .bBBBBBBBBBBb.
  ..............`, circ(11, 11, 2, "r"), px(10, 10, "p"), px(12, 12, "R"), px(10, 13, "r"), px(12, 13, "R"))
// a shiny red apple with a stem and a leaf
ic("m-heal", `
  ......bb.gg...
  .......bghhg..
  .......bgGGG..
  ..rrrr.b.rrr..
  .rpprrrrrrrrr.
  rpwprrrrrrrrrR
  rpwrrrrrrrrrrR
  rprrrrrrrrrrrR
  rrrrrrrrrrrrRR
  rrrrrrrrrrrrRR
  .rrrrrrrrrrRR.
  .rrrrrrrrrRRR.
  ..RRRrrrRRRR..
  ...RRR.RRR....`)
// a pair of winged boots
ic("m-feet", `
  .....w..yyyy..
  .....ww.DbbD..
  ......wwDbbD..
  .......wDbbD..
  w.tttt..DbbD..
  wwbBBb..DbbDD.
  .wbBBb..DbbbbD
  wwbBBb..DDDDDD
  .wbBBb..nnnnnn
  ..bBBBbb......
  ..bBBBBBb.....
  ..bBBBBBBb....
  ..bbbbbbbb....
  ..DDDDDDDD....`)
ic("m-thorns", `
  ...e.....e....
  ...es...es..e.
  ..ess..ess.es.
  ..sssssssssss.
  .seeesssssssS.
  seessssssssssS
  SSSSSSSSSSSSSS
  .seesssssssssS
  .sessssssssSS.
  ..SSSSSSSSSS..
  ..bbbbbyybb...
  ..bBBBBYYBb...
  ..............
  ..............`)
ic("m-icepick", line(2, 13, 9, 4, "b", 2), line(2, 13, 9, 4, "B"), rect(2, 10, 3, 2, "r"), px(3, 11, "R"),
  line(7, 1, 13, 7, "s", 2), line(7, 1, 12, 6, "e"), px(13, 8, "S"), px(13, 9, "S"), px(6, 1, "S"), px(6, 2, "S"),
  px(10, 12, "Z"), px(11, 11, "I"), px(12, 12, "Z"), px(11, 13, "I"))
// wool scarf tied in a loop, two striped tails with fringe
ic("m-scarf", `
  ...rrrrrrrr...
  ..rppRRRRprr..
  .rpR......rrR.
  .rp........rR.
  .rp........rR.
  ..rpr....rrR..
  ...rprrrrrR...
  ...rpRrrprR...
  ..rprR.rprR...
  ..wwwe.rprR...
  ..rprR.wwwe...
  ..wwwe.rprR...
  ..rprR.wwwe...
  ..w.w..w.w....`)
ic("m-treasure", rect(0, 1, 4, 11, "z"), rect(4, 2, 3, 11, "a"), rect(7, 1, 4, 11, "z"), rect(11, 2, 3, 11, "a"),
  px(1, 10, "b"), px(2, 9, "b"), px(4, 9, "b"), px(5, 7, "b"), px(7, 6, "b"), px(8, 5, "b"),
  px(9, 3, "r"), px(11, 3, "r"), px(10, 4, "r"), px(9, 5, "r"), px(11, 5, "r"),
  px(2, 4, "J"), px(1, 5, "J"), px(2, 5, "J"), px(3, 5, "J"), px(2, 6, "b"))
ic("m-miragestep", `
  .tttttttttttt.
  .bbbbbbbbbbbb.
  ..BiwiiiiiiB..
  ..BiwzaaaaiB..
  ..B.izaaAi.B..
  ..B..iaAi..B..
  ..B...ai...B..
  ..B..iaii..B..
  ..B.iiaiii.B..
  ..BiiiaiiiiB..
  ..BiizaaAiiB..
  ..BizaaaaAiB..
  .tttttttttttt.
  .bbbbbbbbbbbb.`)
// hooded sand cloak with a turquoise clasp
ic("m-cloak", `
  .....AaaA.....
  ....AazzaA....
  ...AzzDDzaA...
  ...AzDnnDaA...
  ...AaDnnDaA...
  ....Aa..aA....
  ...AzaaaaaA...
  ..AzzaaaaaaA..
  ..AzaaAaaaaA..
  .AzzaaAaaAaaA.
  .AzaaAaaaAaaA.
  AzzaaAaaaAaaaA
  AzaaAaaaaaAaaA
  AAAAAAAAAAAAAA`, rect(6, 5, 2, 2, "T"), px(6, 5, "X"), px(5, 5, "y"), px(8, 5, "y"))
ic("m-snack", line(1, 13, 13, 1, "t"), px(0, 13, "b"), px(1, 12, "b"),
  grid(2, 7, `
  .rrr.
  rrwrr
  rrrrR
  .cc..`), grid(5, 4, `
  .BBB.
  BtBBB
  BBBBb
  .cc..`), grid(8, 1, `
  .rrr.
  rwrrr
  rrrwR
  .cc..`))
ic("m-forager", `
  ....bbbbbb....
  ...bb....bb...
  ..bb.rr...bb..
  ..b.rpr.ww.b..
  ..b.Grr.wB.b..
  .tttttttttttt.
  .BtBtBtBtBtBb.
  .tBtBtBtBtBtb.
  .BtBtBtBtBtBb.
  ..BtBtBtBtBb..
  ..tBtBtBtBtb..
  ...bbbbbbbb...
  ..............
  ..............`, px(8, 4, "c"), px(9, 3, "r"), px(10, 3, "r"), px(9, 2, "r"), px(10, 2, "r"), px(10, 4, "c"))

// ---------------------------------------------------------------- jewellery ("j-" prefix)
// Permanent power-ups that used to be bottles (the bottles are now the temporary potions):
// charms, rings, pendants and earrings, colour-coded like the potion they replace.
// j-hp: red heart gem on a fine gold chain
ic("j-hp", `
  .y..........y.
  ..Y........Y..
  ...y......y...
  ....Y....Y....
  .....y..y.....
  ......yY......
  ...prryYrrR...
  ..pwprrrrrrR..
  ..pwrrrrrrrR..
  ..prrrrrrrRR..
  ...rrrrrrRR...
  ....rrrrRR....
  .....rrRR.....
  ......RR......`)
// j-reflex: watchful blue eye talisman on a leather cord
ic("j-reflex", `
  .....tttt.....
  ....t....b....
  .....t..b.....
  ......yY......
  ....iuuuuU....
  ...iuuuuuuU...
  ..iuwwwwwwuU..
  ..uwwuuuuwwU..
  ..uwuukkuuwU..
  ..uwuukkuuwU..
  ..uwwuuuuwwU..
  ..uuwwwwwwUU..
  ...UuuuuuUU...
  ....UUUUUU....`, px(6, 8, "w"))
// j-energy: silver ring with a bright topaz and a spark
ic("j-energy", `
  .....llll.....
  ....lwlyyY....
  ...lwlyyyyY...
  ...lyyyyyyY...
  ....yyyyYY....
  ...eSyyYYSs...
  ..es.SSSS.sS..
  .es........sS.
  .es........sS.
  .es........sS.
  .es........sS.
  ..ss......sS..
  ...ssssssSS...
  ....SSSSSS....`, px(12, 0, "l"), px(11, 1, "l"), px(13, 1, "l"), px(12, 2, "l"), px(12, 1, "w"))
// j-vamp: fang pendant in a blood-red cap, one drop falling
ic("j-vamp", `
  .....bbbb.....
  ....b....b....
  .....b..b.....
  ....yyyyyY....
  ....RrprrR....
  ....wwwwee....
  ....wwwwee....
  .....wwwee....
  .....wwwee....
  ......wwee....
  ......wwe.....
  .......we.....
  .......e...r..
  ..........prR.`)
// j-fire: gold ring with a living flame for a stone
ic("j-fire", `
  .......o......
  ......oo......
  .....oyo..o...
  ....ooyyo.o...
  ....oylyoo....
  ...roylwyor...
  ...rryllyrr...
  ...yYrrrrYy...
  ..yl.YYYY.yY..
  .yl........yY.
  .yl........yY.
  .yy........yY.
  ..yyy....yYY..
  ...YYYYYYYY...`)
// j-adrenaline: red lightning-bolt earring on a gold hook
ic("j-adrenaline", `
  ......yy......
  .....y..y.....
  .....Y..y.....
  ........Y.....
  ......prrrR...
  .....prrrR....
  ....pwrrR.....
  ...prrrrrrrR..
  ......rrrrR...
  .....rrrR.....
  ....rrrR......
  ...rrR........
  ..rR..........
  ..............`)
// j-juice: little jade cactus charm with a pink bloom on a gold jump ring
ic("j-juice", `
  ......yy......
  .....y..y.....
  ......yY......
  .....hjjJ.....
  .....hjjJ.....
  .jj..hjjJ..pr.
  .hj..hjjJ..jJ.
  .hj..hjjJ..jJ.
  .hjjjjjjJ..jJ.
  ..JJJhjjjjjjJ.
  .....hjjJJJJ..
  .....hjjJ.....
  .....hjjJ.....
  .....JJJJ.....`)
// j-antidote: gold-rimmed green enamel cross with a herb leaf
ic("j-antidote", `
  ......ss......
  .....s..s.....
  ......sS......
  .....yyyy.....
  .....yPOY.....
  .....yPOY.....
  ..yyyyPOyyyY..
  ..yPPPwOOOOY..
  ..yOOOOOOOMY..
  ..YYYYOMYYYY..
  .....yOMY.....
  .....yOMY.....
  .....YYYY.....
  ..............`, px(10, 4, "g"), px(11, 3, "h"), px(11, 4, "G"))
// j-sap: amber teardrop with a leaf caught inside, bronze cap, cord
ic("j-sap", `
  ......bb......
  .....b..b.....
  .....b..b.....
  ......yY......
  ....tBBBBb....
  ...lwyyyyyo...
  ..lwyyyyyyoo..
  ..lyyyGyyyoY..
  ..lyyyGGyyoY..
  ..yyyyyyyooY..
  ...yyyyoooY...
  ....yyoooY....
  .....yooY.....
  ......oY......`)

// ---------------------------------------------------------------- weapon badges (shop items)
// each weapon lying flat: handle on the left, tip / head pointing right
ic("w-sword", `
  ..............
  ..............
  ..............
  ..............
  ....y.........
  ....y.........
  .bbbyeeeeeee..
  ybbbyeeeeeeeee
  .bbbysssssss..
  ....y.........
  ....y.........`)
ic("w-axe", `
  ..............
  ..............
  ..............
  ..........SS..
  .........sSSs.
  yBBBBBBBBsSSsB
  ybbbbbbbbsSSsb
  .........ssss.
  ........ssssss
  ......ssssssss
  .....eeeeeeeee
  ......wwwwwww.`)
ic("w-bow", `
  ....wBBb......
  ....w.BBbb....
  ....w...BBb...
  ....w....BBb..
  ....w.....Bb..
  r...w.....Bbe.
  rrttttttttBbee
  rrttttttttBbee
  r...w.....Bbe.
  ....w.....Bb..
  ....w....BBb..
  ....w...BBb...
  ....w.BBbb....
  ....wBBb......`)
ic("w-katana", `
  ..............
  ..............
  ..............
  ..............
  ..............
  ...y.....eeee.
  RDRyeeeeesss..
  DRDysssss.....
  ...y..........`)
ic("w-spear", `
  ..............
  ..............
  ..............
  ..............
  .........e....
  .......r.eee..
  tttttttyeeeeee
  BBBBBBBysssss.
  .......r.sss..
  .........s....`)

// ---------------------------------------------------------------- katana / spear / bow: moves + move upgrades
// (icon name = the move id in src/battle.js MOVES / the upgrade id in src/battle-upgrades.js)
/** a slash streak: light line, white-hot and 2px thick through the middle */
const streak = (x0, y0, x1, y1) => (c) => {
  const lx = (t) => Math.round(x0 + (x1 - x0) * t), ly = (t) => Math.round(y0 + (y1 - y0) * t)
  c.line(x0, y0, x1, y1, "l")
  c.line(lx(0.2), ly(0.2), lx(0.8), ly(0.8), "w")
  c.line(lx(0.3) + 1, ly(0.3), lx(0.7) + 1, ly(0.7), "w")
}
/** a crescent: the disc (cx, cy, R) minus the disc shifted `ox` to the left with radius r2 */
const crescent = (cx, cy, R, ox, r2, hi = "w", lo = "i") => (c) => {
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) {
    const d1 = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), d2 = Math.hypot(x + 0.5 - (cx - ox), y + 0.5 - cy)
    if (d1 <= R && d2 > r2) c.px(x, y, d1 > R - 1.1 ? hi : lo)
  }
}
/** band() with its own colours */
function band2(c, cx, cy, R, a0, a1, t0, t1, hi, lo) {
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) {
    const dx = x + 0.5 - cx, dy = cy - (y + 0.5), d = Math.hypot(dx, dy), a = Math.atan2(dy, dx)
    const u = (a - a0) / (a1 - a0)
    if (u < 0 || u > 1) continue
    const t = t0 + (t1 - t0) * u
    if (d <= R && d >= R - t) c.px(x, y, d > R - 0.9 ? hi : lo)
  }
}
const KATANA = `
  ...........e..
  ..........ee..
  .........ees..
  ........ees...
  .......ees....
  ......ees.....
  .....ees......
  ....ees.......
  ...ees........
  .yyes.........
  ..yyy.........
  .RD.y.........
  RD............
  D.............`

// ---- katana
ic("swift", streak(12, 0, 1, 13), streak(1, 2, 11, 11))
// half-drawn: lacquered sheath with a gold mouth, a hand of bare steel, the wrapped grip, and the glint of the draw
ic("iaido", `
  ..............
  ....l......RD.
  ....l.....RDR.
  ..llwll..yRD..
  ....l...yyy...
  ....l..eey....
  ......ees.....
  .....ees......
  ....yys.......
  ...DRy........
  ..DRD.........
  .DRD..........
  DRD...........
  RD............`)
ic("thousand", (c) => {
  for (const deg of [4, 24, 45, 66, 86]) {
    const a = deg * Math.PI / 180, X = (r) => Math.round(0.5 + Math.cos(a) * r), Y = (r) => Math.round(12.5 - Math.sin(a) * r)
    c.line(X(5), Y(5), X(13), Y(13), "l")
    c.line(X(8), Y(8), X(13), Y(13), "w")
  }
  c.px(1, 12, "y"); c.px(0, 13, "y"); c.px(2, 11, "y")
})
ic("wind", crescent(7.5, 7, 6.6, 3.2, 6), hline(0, 4, 5, "w"), hline(2, 7, 6, "i"), hline(0, 10, 5, "w"))
ic("kstance", grid(0, 0, `
  ...y.....eeee.
  RDRyeeeeesss..
  DRDysssss.....
  ...y..........`), grid(0, 5, `
  .l.SSSSSSSS.l.
  l..SeessssS..l
  ...SessyysS...
  l..SsssyYsS..l
  .l.SssssssS.l.
  ....SssssS....
  .....SssS.....
  ......SS......`))
ic("flowing", (c) => {
  // the blade's path hangs in the air behind it: two trails that swell towards the edge
  band2(c, 1.5, 13, 12.6, 1.66, 1.02, 0.6, 2.6, "w", "i")
  band2(c, 1.5, 13, 8, 1.66, 1.1, 0.6, 2, "w", "i")
}, KATANA)
ic("honed", KATANA, grid(0, 0, `
  ..l...
  ..l...
  llwll.
  ..l...
  ..l...`), px(10, 8, "l"), px(9, 9, "l"), px(10, 9, "w"), px(11, 9, "l"), px(10, 10, "l"))
ic("gale", crescent(5.5, 4.5, 4.5, 2.4, 4), crescent(9, 9.5, 4.5, 2.4, 4), hline(0, 9, 3, "w"), hline(1, 11, 3, "i"))

// ---- spear (leaf blade, gold socket, red binding: the hero's spear)
sprite("_sph", { w: 14, h: 4 }, `
  .........ee...
  ttttttrryeeeew
  BBBBBBRRysss..
  .........s....`)
sprite("_spd", { w: 14, h: 14 }, `
  ............ew
  ..........ees.
  .........eees.
  ........eeess.
  ........eess..
  .......yy.....
  ......rr......
  .....tt.......
  ....tt........
  ...tt.........
  ..tt..........
  .tt...........
  tt............
  t.............`)
// the point goes through a first hit and reaches a second one behind it
ic("thrust", stamp("_sph", -3, 5), hline(0, 3, 4, "w"), hline(0, 10, 4, "w"),
  px(7, 2, "l"), px(8, 3, "l"), px(8, 10, "l"), px(7, 11, "l"),
  px(12, 3, "y"), px(13, 4, "y"), px(13, 5, "y"), px(13, 8, "y"), px(13, 9, "y"), px(12, 10, "y"))
// Miro goes over the planted spear, point down
ic("vault", (c) => band(c, 7, 10.5, 6.9, 3.1, 0.3, 0.8, 1.8), `
  ......DDD.....
  ......Dcc.....
  ...rrrrcc.....
  ....rr.bb.....
  ......tB......
  ......tB......
  ......tB......
  ......tB......
  ......rr......
  ......yy......
  .....eess.....
  .....eess.....
  ......es......
  ......w.......`)
ic("spinsweep", (c) => {
  band(c, 7, 7, 6.8, 2.55, 0.65, 0.8, 2)
  band(c, 7, 7, 6.8, -0.6, -2.5, 0.8, 2)
}, grid(3, 3, `
  ......ew
  ....ees.
  ....es..
  ...yy...
  ..rr....
  .tt.....
  tt......
  t.......`), px(0, 7, "y"), px(1, 6, "y"), px(1, 8, "y"), px(13, 7, "y"), px(12, 6, "y"), px(12, 8, "y"))
// planted at an angle, point forward: whatever runs into it meets a burst of light
ic("brace", (c) => band2(c, 7.5, 6.5, 6.5, 1.75, -0.35, 1, 2.2, "w", "i"), stamp("_spd", -4, 4), hline(0, 13, 5, "D"), px(4, 12, "b"), px(3, 13, "b"),
  px(12, 0, "l"), px(13, 7, "l"))
ic("skewer", `
  ..............
  ..............
  ..............
  ..vv...vv.....
  .vmvv.vmvv....
  .vvvV.vvvV.e..
  tvvvVtvvvVyeew
  BvvVVBvvVVyss.
  .vVVV.vVVV.s..
  .VVVV.VVVV....
  ..VV...VV.....`)
ic("longshaft", stamp("_sph", 0, 2), `
  ..............
  ..............
  ..............
  ..............
  ..............
  ..............
  ..............
  ..............
  l.l........l.l
  llwwwwwwwwwwll
  l.l........l.l`)
ic("ironroot", `
  ......ew......
  .....eess.....
  ......yy......
  ......rr......
  ......tB......
  ......tB......
  ......tB......
  .....sSSs.....
  DDDDsSDDSsDDDD
  bbbsSbsSbSsbbb
  bbsSbbsSbbSsbb
  bsSbbbsSbbbSsb
  bSbbbbbSbbbbSb`)
ic("impale", `
  ......ew......
  .....eews.....
  .....eess.....
  ....eeesss....
  ....eeesss....
  ...eeeessss...
  ..eeeeesssss..
  .ee.eeesss.ss.
  .e...yyyy...s.
  ......rr......
  ......tB......
  ......tB......
  ......tB......
  ......tB......`, grid(9, 0, `
  ..r..
  .rpr.
  rpwpr
  .rpr.
  ..r..`))

// ---- bow
sprite("_arw", { w: 10, h: 3 }, `
  rr.....e..
  .rtttttees
  rr.....e..`)
sprite("_arwd", { w: 7, h: 7 }, `
  r......
  rt.....
  ..t....
  ...t...
  ....t..
  .....ee
  .....ew`)
ic("quickshot", stamp("_arw", 4, 1), stamp("_arw", 1, 9), hline(0, 2, 3, "w"), hline(2, 6, 5, "w"), hline(8, 6, 2, "w"), hline(11, 10, 3, "w"))
ic("aimed", `
  .....wbbb.....
  ....w...bb....
  ...w.....bb...
  ..w.......b...
  ..w.......b.l.
  .w........b.l.
  wttttttttttlwl
  .w........b.l.
  ..w.......b.l.
  ..w.......b...
  ...w.....bb...
  ....w...bb....
  .....wbbb.....`, px(11, 5, "y"), px(13, 5, "y"), px(11, 7, "y"), px(13, 7, "y"))
ic("volley", stamp("_arwd", 0, 7), stamp("_arwd", 3, 3), stamp("_arwd", 7, 0))
ic("pin", `
  .........r.r..
  .........rtr..
  ..........t...
  .........t....
  .........t....
  ........t.....
  ........t.....
  .......t......
  ..ii...t.ii...
  .iuuiutuuuui..
  .uuuuseuuuUu..
  ..UUuesuUU....
  DDbDDDeDDbDDDD
  .DD..DDD..DD..`)
ic("focus", `
  rr....rr....rr
  r.....rr.....r
  ..............
  ....wwwwww....
  ..wwwyyyywww..
  .wwwyyYYyywww.
  wwwwyYkkYywwww
  wwwwyYklYywwww
  .wwwyyYYyywww.
  ..wwwyyyywww..
  ....wwwwww....
  ..............
  r.....rr.....r
  rr....rr....rr`)
ic("splitarrow", `
  ..........eee.
  ..........tee.
  .........t..e.
  ........t.....
  rr.....t......
  .rr...l.......
  rrtttlwl......
  .rr...l.......
  rr.....t......
  ........t.....
  .........t..e.
  ..........tee.
  ..........eee.`)
ic("longdraw", `
  ........wbb...
  ......ww..bb..
  .....w.....b..
  ...ww..l..lbb.
  ..w...l..l..b.
  .w.....l..l.b.
  wtttttttttttbe
  .w..........b.
  ..w.........b.
  ...ww......bb.
  .....w.....b..
  ......ww..bb..
  ........wbb...`)
ic("arrowstorm", `
  ....SSSS......
  ..SSsssSSSSS..
  .SsessssssssS.
  SsssssssssssSS
  SSSsSSSSsSSSSS
  .nnnnnnnnnnnn.
  ..t....t......
  ..t....t...t..
  ..t....t...t..
  .eee...t...t..
  ..e...eee..t..
  .......e..eee.
  ...........e..`)
ic("barbed", `
  ..............
  .....e........
  ....ee........
  ....eee.......
  .e...eeee.....
  ..e..eeeeee...
  tttttyeeeeeeew
  BBBBBysssssss.
  ..s..ssssss...
  .s...ssss.....
  ....sss.......
  ....ss........
  .....s........`)
// status: an enemy marked by Hunter's Focus
ic("marked", (c) => {
  for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) {
    const d = Math.hypot(x - 6, y - 6)
    if (d >= 3.5 && d < 4.6) c.px(x, y, x + y > 14 ? "R" : "r")
  }
  for (const i of [0, 1, 2, 10, 11, 12]) { c.px(6, i, "r"); c.px(i, 6, "r") }
  c.px(6, 6, "r"); c.px(5, 2, "p"); c.px(2, 5, "p")
})
// the arrow in flight (world sprite, 16x5, points right): public/ui/arrow.png
sprite("arrow", { w: 14, h: 3, outline: "k" }, `
  rr.........e..
  .rttttttttteew
  rr.........e..`)
// ---------------------------------------------------------------- SIGNATURE (src/signature.js): one bold shape each
// the five signatures, in their weapon's colour
// Blade Storm: an upright sword with a gold whirl around the blade
ic("sig-sword", `
  ......we......
  ......ws......
  ...yyywsyy....
  .yy...ws..yy..
  y.....ws....y.
  .ll...ws..yY..
  ...lllwsyY....
  ......ws......
  ......ws......
  ...ylyyyyyY...
  ......bb......
  ......bb......
  ......yY......
  ..............`)
// Earthsplitter: an axe driven down into the ground, the crack running out of it
ic("sig-axe", `
  ......tb......
  ......tb......
  ....eetbss....
  ...eeetbsss...
  ..eesstbssss..
  ..es..tb..ss..
  ......tb......
  ......tb......
  ...p..tb..p...
  .p..p.yY.p..p.
  BBBBBkBBkBBBBB
  BtBBBBkkBBBtBB
  bbbbbkbbkbbbbb
  bbbbkbbbbkbbbb`)
// Sky Rain: a dark cloud and three arrows dropping out of it
ic("sig-bow", `
  ....qqqq......
  ..qqxxxxqq.q..
  .qxxeexxxxqxq.
  qxeexxxxxxxxxq
  qQQQQQQQQQQQQq
  ..h...h...h...
  ..t...t...t...
  ..t...t...t...
  .gtg.gtg.gtg..
  ..t...t...t...
  ..s...s...s...
  .sss.sss.sss..
  ..s...s...s...
  ..............`)
// Dragon Lance: a spear thrown flat, a blue dragon-flame trailing behind the head
ic("sig-spear", `
  ..............
  ..............
  .ii...........
  iuui..........
  .iuuii.....e..
  ..iuuuii..ees.
  ttttttttteeess
  ..UUuuUU..ees.
  .UUuUU.....e..
  UUuU..........
  .UU...........
  ..............
  ..............
  ..............`)
// Iaido Flash: one bright crescent cut
ic("sig-katana", `
  ......wwww....
  ....wwmmmmv...
  ...wmmvvv.....
  ..wmmv........
  .wmmv.........
  .wmv..........
  wmmv..........
  wmmv..........
  wmmv..........
  .wmv..........
  .wmmv.........
  ..wmmv........
  ...wmmvvv.....
  ....wwmmmmv...`)
// Focus Charm: a round amulet on a cord, a blue eye-gem in the middle
ic("focuscharm", `
  ...b......b...
  ....b....b....
  .....b..b.....
  ......yy......
  ....yyyyyy....
  ...ylyyyyyY...
  ..ylyuuuuyyY..
  ..yyuiwuuuyY..
  ..yyuuuuUuyY..
  ..yyyuuUUyyY..
  ...yyyyyyyY...
  ....yYYYYY....
  ..............
  ..............`)
// Battle Hymn: a war horn, a note rising from its bell
ic("battlehymn", `
  ..........l...
  ..........ly..
  ..........l.y.
  ........yyl...
  ........yy....
  ..............
  ..........yy..
  ........yylly.
  ......ttyyllY.
  .ctttttBByyY..
  ctBBBBBBbYY...
  .bbbbbbbb.....
  ..............
  ..............`)
// Storm Edge: a blade wrapped in fire
ic("stormedge", `
  ........o..w..
  ......o.o.we..
  .....oroowes..
  ....orrowes...
  ...orooyes....
  ...royyes.....
  ...ryyes......
  ..y.yes.......
  ..yyes........
  ...yy.........
  ..byyy........
  .bb..yy.......
  bb............
  y.............`)
// Aftershock: a stun star over a cracked rock
ic("aftershock", `
  ......y.......
  ......yy......
  ..yyyylyyyy...
  ...yyyllyyY...
  ....yyyyyY....
  ...yyY.yyY....
  ...yY...YY....
  ..............
  ...qqqqqqq....
  ..qxxxkxxxqQ..
  .qxxxxkkxxxqQ.
  .qqqxkxxxkqqQ.
  .QqqqkqqqkqQQ.
  ..QQQQQQQQQQ..`)
// Barbed Rain: a poison drop with an arrowhead diving into it
ic("barbedrain", `
  ......t.......
  ......t.......
  ...s..t..s....
  ...ss.t.ss....
  ....sesss.....
  .....ses......
  ......s.......
  .....PPP......
  ....PhPPP.....
  ...PhPPPPO....
  ...PPPPPPO....
  ...PPPPPOO....
  ....POOOM.....
  .....MMM......`)
// Impaler: a spearhead over a heart
ic("impaler", `
  ......ee......
  .....eess.....
  ....eesss.....
  ....eesss.....
  .....tbb......
  ......tb......
  ..rr..tb.rr...
  .rprrrtbrrrR..
  .rprrrrrrrrR..
  .rrrrrrrrrRR..
  ..rrrrrrrRR...
  ...rrrrrRR....
  ....rrrRR.....
  .....rR.......`)
// Second Draw: a violet arrow turning back on itself
ic("seconddraw", `
  .....vvvvv....
  ...vvmmmmvv...
  ..vmmvvvvmmv..
  .vmv......vm..
  .vmv......vmv.
  vmv.......vvm.
  vmv......vmmmv
  vmv.......vmv.
  .vmv.......v..
  .vmv..........
  ..vmmv....v...
  ...vvmmmmvv...
  .....vvvvv....
  ..............`)
// relics
// Echo Stone: a grey pebble with sound rings coming off it
ic("relic-echo", `
  ..............
  ..........i...
  ......i....i..
  .......i...i..
  ..xxxx.i....i.
  .xeexxq.i...i.
  xeexxxqq.i..i.
  xexxxxqqQi..i.
  xxxxxqqqQ.i.i.
  .xxqqqqQQi..i.
  ..QQQQQQ..i...
  .......i...i..
  ..............
  ..............`)
// Overflow Crown: a gold crown, a gem spilling over the brim
ic("relic-crown", `
  ..............
  ..i...........
  .iui..y..y..y.
  ..u..yly.yly.y
  .....yyyyyyyyY
  ....yylyyyyyYY
  ...yyrrylyyuyY
  ...ylrpyyyuiyY
  ...yyyyyyyyyYY
  ...yllllllllYY
  ...YYYYYYYYYY.
  ..............
  ..............
  ..............`)
// Hunger Gem: a deep red gem with a bite out of it
ic("relic-hunger", `
  ..............
  ....rrrrrr....
  ...rpprrrrR...
  ..rpwprrr.....
  .rppprrr...R..
  .rrrrrr...rRR.
  ..rrrrrr.rRR..
  ...rrrrrrRR...
  ....rrrrRR....
  .....rrRR.....
  ......RR......
  ..............
  ..............
  ..............`)
// Gold Edge: a golden blade with a coin by its point
ic("relic-goldedge", `
  ..........yy..
  .........yly..
  ........yly...
  .......yly....
  ......yly.....
  .....yly......
  .b..yly...yy..
  .bbyly...ylyY.
  ..bbY....yyyY.
  ..ybb.....YY..
  .yy.bb........
  yy............
  y.............
  ..............`)
// Burning Sigil: a round seal with a rune, flames on top
ic("relic-sigil", `
  .....o..o.....
  ....oyooyo....
  ....rrrrrr....
  ..rrooooooRr..
  .rooyyyyyyoRr.
  .royylllyyyoR.
  rooyyyRyyyyoRr
  royyyRRRyyyyoR
  rooyyyRyyyyoRr
  .royyRyRyyyoR.
  .rooyyyyyyoRr.
  ..rRooooooRr..
  ....RRRRRR....
  ..............`)
const SIG_ICONS = ["sig-sword", "sig-axe", "sig-bow", "sig-spear", "sig-katana", "focuscharm", "battlehymn", "stormedge",
  "aftershock", "barbedrain", "impaler", "seconddraw", "relic-echo", "relic-crown", "relic-hunger", "relic-goldedge", "relic-sigil"]
scene("contact-sig", { w: 9 * 18 + 2, h: 4 * 18 + 2, bg: "c" },
  rect(0, 18 * 2 + 1, 9 * 18 + 2, 36, "D"),
  ...[0, 2].flatMap((r) => SIG_ICONS.map((n, j) => stamp(n, 2 + (j % 9) * 18, 2 + (r + Math.floor(j / 9)) * 18))))
const NEW_MOVES = ["swift","iaido", "thousand", "wind", "kstance", "flowing", "honed", "gale",
  "thrust", "vault", "spinsweep", "brace", "skewer", "longshaft", "ironroot", "impale",
  "quickshot", "aimed", "volley", "pin", "focus", "splitarrow", "longdraw", "arrowstorm", "barbed", "marked"]
scene("contact-weapons", { w: 8 * 18 + 2, h: 8 * 18 + 2, bg: "c" },
  rect(0, 18 * 4 + 1, 8 * 18 + 2, 18 * 4 + 1, "D"),
  ...[0, 4].flatMap((r) => NEW_MOVES.map((n, j) => stamp(n, 2 + (j % 8) * 18, 2 + (r + Math.floor(j / 8)) * 18))),
  stamp("arrow", 2 + 3 * 18, 2 + 3 * 18 + 5), stamp("arrow", 2 + 3 * 18, 2 + 7 * 18 + 5))

sheet("icons", ICONS, { cols: 8, pad: 0 })

// contact sheets for eyeballing (not shipped)
for (let part = 0; part * 24 < ICONS.length; part++) {
  const names = ICONS.slice(part * 24, part * 24 + 24)
  scene("contact" + part, { w: 8 * 18 + 2, h: 3 * 18 + 2, bg: "c" },
    rect(0, 18 * 1 + 1, 8 * 18 + 2, 18, "D"), rect(0, 18 * 2 + 1, 8 * 18 + 2, 18, "u"),
    ...names.map((n, j) => stamp(n, 2 + (j % 8) * 18, 2 + Math.floor(j / 8) * 18)))
}

// jewellery (top) next to the bottle each one replaces (bottom), on paper / dark / blue
{
  const ids = ["hp", "reflex", "energy", "vamp", "fire", "adrenaline", "juice", "antidote", "sap"]
  scene("contact-jewels", { w: ids.length * 18 + 2, h: 6 * 18 + 2, bg: "c" },
    rect(0, 18 * 2 + 1, ids.length * 18 + 2, 36, "D"), rect(0, 18 * 4 + 1, ids.length * 18 + 2, 36, "u"),
    ...ids.flatMap((id, j) => [0, 2, 4].flatMap((r) => [stamp("j-" + id, 2 + j * 18, 2 + r * 18), stamp("m-" + id, 2 + j * 18, 2 + (r + 1) * 18)])))
}

// ---------------------------------------------------------------- event illustrations (46x46 + outline = 48x48)
const EVENTS = ["shrine", "traveller", "chest", "camp", "fairy-ring", "hermit", "deer", "mushrooms", "oasis", "ruins", "caravan", "chests", "hotspring", "frozen", "monastery", "icecave"]
const GROUND = [
  ellipse(23, 40, 22, 5, "G"), ellipse(23, 39, 22, 4, "g"),
  ...[[4, 38], [9, 41], [15, 42], [30, 42], [36, 41], [41, 38], [22, 43]].flatMap(([x, y]) => [px(x, y, "h"), px(x + 1, y - 1, "h")]),
]
function ev(name, ...items) { sprite("ev-" + name, { w: 46, h: 46, outline: "k" }, ...GROUND, ...items) }

ev("shrine",
  // steps
  rect(7, 36, 32, 4, "S"), hline(7, 36, 32, "s"),
  rect(10, 32, 26, 4, "s"), hline(10, 32, 26, "e"), hline(10, 35, 26, "S"), rect(33, 32, 3, 4, "S"),
  // body
  rect(14, 13, 18, 19, "s"), vline(14, 13, 19, "e"), rect(29, 13, 3, 19, "S"),
  px(16, 15, "S"), px(17, 16, "S"), px(17, 17, "S"), px(30, 24, "Q"), px(30, 25, "Q"),
  // arched niche with a glowing orb over an offering bowl
  rect(18, 18, 10, 12, "n"), rect(19, 17, 8, 1, "n"), rect(20, 16, 6, 1, "n"), hline(18, 30, 10, "S"),
  circ(23, 23, 2, "l"), px(23, 23, "w"), px(22, 22, "w"), px(23, 19, "y"), px(20, 21, "y"), px(26, 20, "y"),
  rect(21, 27, 5, 2, "Y"), hline(20, 27, 7, "y"),
  // roof slabs
  rect(10, 9, 26, 4, "s"), hline(10, 9, 26, "e"), hline(10, 12, 26, "S"), rect(33, 9, 3, 4, "S"),
  rect(13, 6, 20, 3, "s"), hline(13, 6, 20, "e"), rect(30, 6, 3, 3, "S"),
  rect(19, 3, 8, 3, "s"), hline(19, 3, 8, "e"), rect(25, 3, 2, 3, "S"),
  // moss
  hline(10, 9, 10, "g"), hline(10, 10, 6, "g"), px(11, 11, "g"), px(12, 11, "G"), px(15, 10, "G"), hline(11, 9, 3, "h"),
  hline(13, 6, 5, "g"), px(13, 7, "g"), px(14, 6, "h"), vline(14, 13, 4, "g"), px(15, 13, "g"), px(14, 17, "G"),
  hline(28, 9, 6, "g"), px(33, 10, "G"), px(29, 9, "h"),
  hline(7, 36, 7, "g"), hline(7, 37, 3, "G"), px(8, 36, "h"), hline(30, 36, 6, "g"), px(35, 37, "G"),
  hline(10, 32, 4, "g"), px(10, 33, "G"), hline(31, 32, 5, "g"), px(32, 32, "h"),
  glow("l", { r: 7, ramp: 1 }),
  // drifting motes
  px(6, 20, "l"), px(40, 15, "l"), px(38, 26, "l"), px(4, 8, "l"))

ev("traveller",
  // rock
  ellipse(24, 33, 15, 7, "S"), ellipse(22, 32, 13, 5, "s"), hline(14, 28, 9, "e"), hline(12, 30, 3, "e"),
  px(30, 34, "Q"), px(31, 35, "Q"), hline(13, 38, 6, "g"), px(14, 37, "h"), hline(32, 39, 5, "g"),
  // walking stick with a little lantern
  line(37, 9, 39, 39, "b"), line(38, 9, 40, 39, "D"), hline(34, 11, 4, "b"), vline(34, 12, 2, "D"),
  rect(33, 14, 3, 4, "y"), px(34, 15, "l"), hline(33, 18, 3, "Y"),
  // legs dangling over the rock
  rect(17, 30, 4, 6, "D"), rect(24, 30, 4, 6, "D"), rect(16, 36, 5, 2, "b"), rect(23, 36, 5, 2, "b"),
  hline(16, 36, 5, "B"), hline(23, 36, 5, "B"),
  // cloak
  poly([17, 18, 29, 18, 33, 31, 13, 31], "u"), poly([27, 18, 29, 18, 33, 31, 29, 31], "U"),
  hline(13, 30, 20, "U"), vline(18, 20, 9, "i"),
  // hood
  circ(23, 13, 6, "u"), rect(21, 6, 4, 2, "u"), px(24, 5, "u"), px(25, 5, "U"),
  rect(27, 9, 3, 9, "U"), px(26, 8, "U"), hline(19, 8, 4, "i"), px(18, 10, "i"), px(18, 11, "i"),
  // face in the hood's shadow
  rect(20, 11, 7, 6, "t"), hline(20, 11, 7, "n"), px(20, 12, "B"), px(26, 12, "B"),
  rect(21, 13, 1, 2, "k"), rect(25, 13, 1, 2, "k"), px(23, 16, "B"), hline(20, 17, 7, "U"),
  // a map held in both hands
  rect(17, 22, 12, 7, "c"), hline(17, 22, 12, "w"), hline(17, 28, 12, "C"), vline(23, 22, 7, "C"),
  line(19, 26, 21, 24, "B"), px(25, 24, "r"), px(26, 25, "r"), px(27, 24, "r"), px(25, 26, "B"),
  rect(15, 23, 2, 3, "t"), rect(29, 23, 2, 3, "t"),
  // lost
  text(5, 6, "?", "w", { scale: 2 }))

ev("chest",
  // lid
  rect(10, 9, 26, 2, "B"), rect(8, 11, 30, 9, "B"), hline(10, 9, 26, "t"), hline(8, 11, 2, "t"), hline(36, 11, 2, "t"),
  hline(8, 14, 30, "b"), hline(8, 17, 30, "b"), rect(36, 12, 2, 8, "b"),
  // body
  rect(8, 24, 30, 14, "B"), hline(8, 24, 30, "t"), hline(8, 28, 30, "b"), hline(8, 32, 30, "b"), rect(8, 35, 30, 3, "b"),
  rect(36, 25, 2, 13, "b"),
  // gold bands
  rect(12, 9, 3, 11, "y"), rect(31, 9, 3, 11, "y"), rect(12, 24, 3, 14, "y"), rect(31, 24, 3, 14, "y"),
  vline(12, 9, 11, "l"), vline(31, 9, 11, "l"), vline(14, 24, 14, "Y"), vline(33, 24, 14, "Y"),
  hline(8, 19, 30, "Y"), hline(8, 37, 30, "D"),
  // the gap: something is looking out
  rect(8, 20, 30, 4, "k"),
  rect(16, 21, 2, 2, "l"), px(17, 22, "r"), rect(27, 21, 2, 2, "l"), px(28, 22, "r"),
  px(20, 20, "w"), px(24, 20, "w"), px(10, 20, "w"), px(35, 20, "w"),
  px(22, 23, "w"), px(26, 23, "w"), px(11, 23, "w"), px(34, 23, "w"),
  hline(29, 23, 4, "r"), px(32, 24, "r"), px(33, 24, "p"),
  // lock
  rect(21, 17, 4, 3, "y"), hline(21, 17, 4, "l"), px(22, 18, "k"), px(23, 18, "k"),
  // bait
  rect(3, 37, 3, 2, "y"), px(3, 37, "l"), rect(40, 38, 3, 2, "y"), px(40, 38, "l"), px(6, 40, "y"), px(38, 41, "Y"),
  hline(8, 38, 5, "g"), px(9, 37, "h"), hline(33, 38, 6, "g"), px(36, 37, "h"))

ev("camp",
  // tent
  poly([2, 38, 14, 13, 16, 13, 28, 38], "c"), poly([15, 13, 16, 13, 28, 38, 15, 38], "C"),
  poly([10, 38, 15, 24, 20, 38], "n"), line(15, 24, 12, 38, "B"), line(15, 24, 18, 38, "D"),
  vline(15, 9, 5, "b"), px(16, 10, "r"), px(17, 10, "r"), px(16, 11, "r"), hline(4, 37, 6, "g"), px(5, 36, "h"),
  // warm light on the tent
  line(17, 17, 27, 37, "t"), line(18, 21, 26, 37, "t"), px(19, 37, "B"),
  // flame
  poly([27, 38, 29, 28, 31, 31, 33, 19, 36, 29, 38, 25, 40, 38], "r"),
  poly([29, 38, 30, 31, 32, 32, 33, 24, 35, 31, 37, 30, 38, 38], "o"),
  poly([31, 38, 31, 33, 33, 29, 35, 33, 36, 38], "y"),
  rect(32, 34, 2, 4, "l"), px(33, 33, "l"),
  px(30, 22, "o"), px(37, 20, "y"), px(34, 14, "o"), px(29, 16, "y"),
  // logs + stones in front
  line(25, 41, 41, 38, "b", 2), line(25, 38, 41, 41, "B", 2), px(25, 37, "t"), px(41, 37, "t"), px(25, 40, "D"), px(41, 40, "D"),
  rect(22, 40, 3, 2, "s"), px(22, 40, "e"), rect(42, 40, 3, 2, "s"), px(42, 40, "e"), rect(32, 42, 3, 1, "S"),
  // lit grass
  hline(27, 43, 4, "h"), hline(36, 43, 4, "h"), px(21, 42, "h"))

// ---- Whisper Forest events
// a little mushroom: cap (colour a, light b) with a white spot on a short stem; big = the front of the ring
const shroom = (x, y, a, b, big) => big
  ? [rect(x, y + 1, 7, 2, a), rect(x + 1, y, 5, 1, a), px(x + 1, y + 1, b), px(x + 2, y, b), px(x + 4, y + 1, "w"), px(x + 2, y + 2, "w"),
    rect(x + 3, y + 3, 2, 3, "c"), px(x + 4, y + 4, "C"), px(x + 4, y + 5, "C")]
  : [rect(x, y + 1, 5, 1, a), rect(x + 1, y, 3, 1, a), px(x + 1, y, b), px(x + 3, y + 1, "w"), rect(x + 2, y + 2, 1, 2, "c")]

ev("fairy-ring",
  // the lit grass inside the ring
  ellipse(23, 36, 13, 4, "h"), ellipse(23, 36, 8, 2, "l"),
  // light welling up from the middle
  poly([21, 22, 25, 22, 28, 35, 18, 35], "l"), poly([22, 26, 24, 26, 25, 35, 21, 35], "w"), px(22, 21, "l"), px(23, 20, "l"),
  // back of the ring (small), then the sides, then the front (big)
  ...shroom(13, 28, "v", "m"), ...shroom(21, 27, "r", "p"), ...shroom(29, 28, "v", "m"),
  ...shroom(5, 31, "r", "p"), ...shroom(36, 31, "r", "p"),
  ...shroom(2, 35, "v", "m", true), ...shroom(37, 35, "v", "m", true),
  ...shroom(10, 38, "r", "p", true), ...shroom(29, 38, "r", "p", true), ...shroom(20, 39, "v", "m", true),
  // the fairy: a bright mote with wings
  rect(22, 13, 2, 4, "w"), rect(22, 12, 2, 1, "l"), rect(18, 12, 4, 3, "i"), rect(24, 12, 4, 3, "i"), px(18, 12, "_"), px(27, 12, "_"),
  px(20, 15, "i"), px(25, 15, "i"), px(19, 13, "w"), px(26, 13, "w"), px(22, 17, "l"), px(23, 18, "l"),
  // sparkles
  ...[[9, 12], [36, 9], [33, 20], [12, 22], [39, 24], [6, 20]].flatMap(([x, y]) => [px(x, y, "w"), px(x - 1, y, "l"), px(x + 1, y, "l"), px(x, y - 1, "l"), px(x, y + 1, "l")]),
  px(16, 6, "l"), px(30, 4, "l"), px(27, 10, "m"), px(17, 17, "m"), px(4, 27, "l"), px(42, 29, "l"))

ev("hermit",
  // hut: plank walls
  rect(5, 22, 22, 17, "B"), vline(5, 22, 17, "t"), rect(24, 22, 3, 17, "b"),
  vline(10, 23, 16, "b"), vline(21, 23, 16, "b"), hline(5, 38, 22, "D"),
  // round-topped door
  rect(12, 28, 8, 11, "D"), rect(13, 27, 6, 1, "D"), rect(13, 29, 6, 10, "b"), rect(14, 28, 4, 1, "b"), vline(16, 28, 11, "D"), px(18, 34, "y"),
  // lit window
  rect(22, 27, 4, 5, "D"), rect(23, 28, 2, 3, "l"), px(23, 28, "w"),
  // mossy thatch roof
  poly([1, 24, 16, 8, 31, 24], "g"), poly([16, 8, 31, 24, 20, 24], "G"), line(1, 23, 16, 8, "h"), hline(1, 23, 30, "G"),
  px(7, 20, "h"), px(8, 19, "h"), px(11, 17, "h"), px(13, 20, "h"), px(10, 22, "G"), px(15, 14, "h"), px(22, 19, "g"), px(25, 21, "g"),
  hline(3, 24, 3, "G"), px(8, 24, "G"), px(14, 24, "G"), px(15, 25, "G"), px(26, 24, "G"), px(27, 25, "G"),
  // chimney and smoke
  rect(21, 9, 4, 7, "s"), vline(21, 9, 7, "e"), vline(24, 9, 7, "S"), hline(20, 8, 6, "S"), hline(20, 8, 3, "s"),
  circ(25, 4, 2, "e"), circ(29, 2, 1, "e"), px(24, 3, "w"), px(32, 0, "e"),
  // the hermit: green hood, long white beard, a crooked staff
  line(42, 14, 42, 39, "b"), px(41, 13, "b"), px(40, 13, "b"), px(39, 14, "b"), px(43, 20, "D"), px(43, 30, "D"),
  poly([31, 24, 39, 24, 41, 39, 29, 39], "G"), vline(31, 26, 13, "g"), poly([37, 24, 39, 24, 41, 39, 38, 39], "#2f5a34"), hline(29, 39, 12, "#2f5a34"),
  circ(35, 19, 5, "G"), rect(33, 13, 4, 2, "G"), px(36, 12, "G"), hline(31, 15, 4, "g"), px(30, 17, "g"), px(30, 18, "g"),
  rect(32, 17, 6, 4, "t"), hline(32, 17, 6, "n"), rect(33, 18, 1, 2, "k"), rect(36, 18, 1, 2, "k"), px(34, 20, "B"), px(35, 20, "B"),
  poly([32, 21, 38, 21, 37, 30, 35, 33, 33, 30], "w"), vline(37, 22, 7, "e"), px(36, 30, "e"), px(35, 32, "e"), hline(33, 21, 4, "e"),
  rect(39, 26, 3, 3, "t"), px(39, 26, "c"),
  // his wares: a sack tied with red cord
  rect(26, 34, 6, 5, "t"), rect(27, 33, 4, 1, "t"), hline(27, 34, 4, "r"), vline(31, 35, 4, "B"), px(27, 36, "c"),
  hline(33, 40, 5, "h"), px(3, 39, "h"), px(4, 38, "h"))

ev("deer",
  // a soft bed of leaves
  ellipse(25, 37, 17, 4, "G"), px(10, 37, "y"), px(11, 37, "Y"), px(39, 36, "y"), px(40, 37, "o"), px(22, 40, "y"), px(31, 40, "Y"),
  // tail and haunch
  rect(39, 26, 3, 4, "c"), px(41, 25, "c"), px(41, 29, "C"),
  ellipse(27, 31, 13, 7, "t"), ellipse(33, 30, 7, 6, "t"), ellipse(27, 35, 12, 3, "B"), ellipse(26, 35, 8, 2, "c"),
  // dappled back
  px(24, 26, "c"), px(28, 27, "c"), px(32, 26, "c"), px(36, 28, "c"), px(30, 29, "c"), px(21, 28, "c"), hline(22, 25, 12, "l"),
  // folded legs
  rect(13, 36, 9, 3, "B"), hline(13, 36, 9, "t"), rect(11, 37, 3, 2, "D"), rect(30, 37, 9, 2, "B"), rect(38, 37, 3, 2, "D"),
  // neck and head, turned to look at you
  poly([14, 30, 22, 30, 19, 17, 13, 18], "t"), poly([18, 18, 19, 17, 22, 30, 20, 30], "B"), vline(14, 20, 9, "l"), rect(15, 26, 4, 5, "c"),
  ellipse(14, 15, 5, 4, "t"), rect(7, 15, 6, 4, "t"), hline(8, 18, 6, "c"), rect(6, 15, 2, 2, "n"), px(8, 19, "B"), hline(10, 12, 6, "l"),
  // ears (one drooping) and antler buds
  poly([17, 12, 22, 8, 21, 13], "t"), px(20, 11, "p"), px(19, 12, "p"), poly([10, 12, 7, 9, 12, 10], "B"), px(13, 9, "C"), px(13, 8, "C"), px(16, 9, "C"), px(16, 8, "c"),
  // a big dark eye with a tear
  rect(12, 14, 2, 3, "k"), px(12, 14, "w"), px(11, 18, "i"), px(11, 19, "i"),
  // the hurt: a small scratch on the flank, nothing more
  line(31, 30, 35, 32, "R"), line(31, 31, 34, 33, "r"), px(36, 33, "p"),
  // a flower by its nose, motes
  px(5, 36, "w"), px(4, 37, "w"), px(6, 37, "w"), px(5, 37, "y"), px(5, 38, "G"),
  px(26, 12, "l"), px(36, 16, "l"), px(4, 24, "l"), px(41, 10, "l"))

ev("mushrooms",
  // tall violet bell on a curling stem
  rect(8, 21, 3, 18, "c"), vline(10, 21, 18, "C"), px(7, 38, "c"), px(11, 38, "C"),
  poly([5, 20, 8, 11, 12, 7, 16, 11, 19, 20], "v"), poly([12, 7, 16, 11, 19, 20, 15, 20], "V"), hline(5, 20, 15, "V"),
  px(8, 13, "m"), px(9, 11, "m"), px(10, 9, "m"), px(7, 16, "m"), px(10, 15, "w"), px(13, 12, "w"), px(9, 18, "w"), px(15, 17, "m"),
  // the fat red one in the middle, with a skirt
  rect(20, 24, 7, 15, "c"), vline(26, 24, 15, "C"), vline(25, 30, 9, "C"), rect(18, 28, 11, 2, "w"), hline(19, 30, 9, "C"),
  ellipse(23, 18, 12, 7, "r"), rect(11, 23, 25, 3, "_"), rect(12, 22, 23, 1, "R"), rect(14, 23, 19, 1, "C"), rect(20, 24, 7, 2, "c"), vline(26, 24, 2, "C"),
  ellipse(19, 15, 4, 2, "p"), px(15, 17, "p"),
  rect(22, 12, 3, 2, "w"), rect(28, 15, 3, 2, "w"), rect(16, 18, 2, 2, "w"), rect(24, 18, 2, 1, "w"), px(31, 19, "w"), px(13, 19, "w"), px(20, 14, "w"),
  rect(31, 17, 4, 4, "R"), px(33, 16, "R"), px(34, 21, "R"),
  // a squat blue one with a glowing rim
  rect(35, 32, 4, 7, "c"), vline(38, 32, 7, "C"),
  poly([30, 32, 33, 25, 38, 23, 42, 26, 44, 32], "u"), poly([38, 23, 42, 26, 44, 32, 40, 32], "U"), hline(30, 32, 14, "i"),
  px(34, 26, "i"), px(35, 25, "i"), px(33, 28, "i"), px(37, 28, "l"), px(40, 29, "l"), px(35, 30, "l"),
  // yellow buttons in front
  rect(14, 37, 4, 2, "y"), px(15, 36, "y"), px(16, 36, "l"), px(15, 39, "c"), px(16, 39, "c"),
  rect(28, 38, 3, 2, "y"), px(29, 37, "l"), px(29, 40, "c"),
  rect(4, 36, 3, 2, "o"), px(5, 35, "y"), px(5, 38, "c"),
  // drifting spores
  px(3, 8, "l"), px(22, 4, "l"), px(38, 12, "l"), px(41, 19, "m"), px(30, 7, "m"), px(2, 24, "m"), px(18, 2, "w"), px(36, 5, "w"))

// ---- Sunscorch Desert events: they stand on a sand mound instead of grass
const SAND = [
  ellipse(23, 40, 22, 5, "A"), ellipse(23, 39, 22, 4, "a"),
  ...[[4, 38], [10, 41], [17, 42], [29, 42], [36, 41], [41, 38]].flatMap(([x, y]) => [px(x, y, "z"), px(x + 1, y, "z"), px(x + 2, y + 1, "A")]),
]
function evd(name, ...items) { sprite("ev-" + name, { w: 46, h: 46, outline: "k" }, ...SAND, ...items) }
// a palm: segmented trunk from (x0, y0) leaning to (x1, y1), fronds hanging from the crown
function palmTree(x0, y0, x1, y1, span) {
  const it = []
  const n = y0 - y1
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = Math.round(x0 + (x1 - x0) * u * u), y = y0 - i
    it.push(hline(x, y, 3, i % 3 === 0 ? "b" : "B"), px(x, y, "t"))
  }
  const fr = (ex, ey, lift) => {
    const pts = []
    for (let s = 0; s <= 20; s++) {
      const u = s / 20, mx = (x1 + 1 + ex) / 2, my = Math.min(y1, ey) - lift
      pts.push([Math.round((1 - u) ** 2 * (x1 + 1) + 2 * (1 - u) * u * mx + u * u * ex), Math.round((1 - u) ** 2 * y1 + 2 * (1 - u) * u * my + u * u * ey)])
    }
    pts.forEach(([x, y], i) => { it.push(px(x, y, "j")); if (i > 1 && i < 18) it.push(px(x, y + 1, i % 2 ? "J" : "N"), px(x, y + 2, "N")) })
  }
  fr(x1 + 1 - span, y1 + 6, 4); fr(x1 + 1 + span, y1 + 6, 4); fr(x1 + 1 - span + 2, y1 - 3, 4); fr(x1 + 1 + span - 2, y1 - 3, 4); fr(x1 + 1, y1 + 8, 2)
  it.push(rect(x1, y1 + 1, 2, 2, "b"), px(x1 + 2, y1 + 2, "D"), rect(x1, y1 - 1, 3, 2, "j"))
  return it
}
evd("oasis",
  // the pool, deep in the middle, a lit rim on the near side
  ellipse(23, 36, 16, 5, "A"), ellipse(23, 36, 15, 4, "T"), ellipse(22, 35, 11, 2, "W"), hline(11, 39, 24, "X"), hline(14, 40, 18, "z"),
  hline(15, 34, 4, "X"), hline(26, 37, 5, "X"), px(19, 36, "w"), px(30, 35, "w"), px(24, 38, "w"),
  // palms
  ...palmTree(10, 37, 14, 9, 11), ...palmTree(33, 36, 30, 16, 9),
  // reeds with cattails
  vline(37, 31, 7, "J"), vline(39, 29, 9, "j"), vline(41, 32, 6, "N"), rect(39, 29, 1, 3, "b"), px(39, 28, "D"),
  vline(6, 33, 5, "j"), vline(8, 31, 7, "J"), rect(8, 31, 1, 3, "b"),
  // the sun, white-hot
  circ(39, 6, 3, "l"), px(38, 5, "w"), px(39, 5, "w"), px(38, 6, "w"))
evd("ruins",
  // a standing column with gold runes
  rect(8, 13, 9, 26, "t"), vline(8, 13, 26, "c"), rect(14, 13, 3, 26, "B"), vline(11, 14, 24, "B"),
  rect(6, 10, 13, 3, "t"), hline(6, 10, 13, "c"), rect(16, 10, 3, 3, "B"), hline(6, 12, 13, "b"),
  rect(6, 37, 13, 3, "t"), hline(6, 37, 13, "c"), rect(16, 37, 3, 3, "B"),
  px(13, 18, "b"), px(14, 19, "b"), px(13, 20, "b"), rect(13, 24, 2, 2, "b"), px(14, 29, "b"), px(13, 30, "b"), px(14, 31, "b"),
  px(12, 17, "l"), px(13, 18, "l"), px(12, 19, "l"), rect(12, 23, 2, 2, "l"), px(13, 28, "l"), px(12, 29, "l"), px(13, 30, "l"),
  // a broken column, its top lying in the sand
  rect(26, 22, 8, 16, "t"), vline(26, 22, 16, "c"), rect(32, 22, 2, 16, "B"), poly([26, 22, 28, 19, 30, 21, 32, 18, 34, 22], "t"), px(28, 20, "c"), px(32, 19, "B"),
  px(30, 28, "b"), px(31, 29, "b"), px(30, 30, "b"), px(29, 27, "l"), px(30, 28, "l"), px(29, 29, "l"),
  rect(34, 34, 9, 5, "t"), hline(34, 34, 9, "c"), rect(41, 35, 2, 4, "B"), ellipse(42, 36, 2, 2, "C"),
  // a shovel stuck in the dune, a glint of gold dug up
  line(21, 21, 23, 33, "b"), hline(20, 20, 3, "B"), poly([21, 33, 26, 33, 25, 38, 22, 38], "s"), hline(21, 33, 5, "e"),
  rect(16, 40, 3, 2, "y"), px(16, 40, "l"), px(29, 41, "y"), px(30, 40, "l"),
  // the sand piled against the stones
  ellipse(12, 39, 9, 2, "a"), ellipse(30, 38, 8, 2, "a"), hline(5, 38, 6, "z"), hline(24, 37, 5, "z"))
evd("caravan",
  // the camel, facing left: legs, body with its hump, long neck, head
  rect(15, 27, 2, 12, "B"), rect(19, 27, 2, 11, "b"), rect(29, 27, 2, 12, "B"), rect(33, 27, 2, 11, "b"),
  hline(14, 38, 4, "b"), hline(28, 38, 4, "b"),
  ellipse(25, 23, 11, 6, "t"), ellipse(25, 26, 10, 3, "B"), ellipse(36, 22, 1, 4, "B"),
  poly([12, 21, 17, 20, 11, 9, 7, 10], "t"), line(8, 10, 12, 20, "c"),
  rect(3, 8, 8, 4, "t"), rect(2, 9, 2, 3, "t"), hline(3, 7, 6, "c"), px(6, 9, "k"), hline(2, 11, 3, "B"), px(9, 6, "B"), px(10, 6, "B"),
  // the packs: a striped blanket over the hump, a crate and a rug roll on its flank
  poly([17, 15, 21, 11, 29, 11, 33, 15, 34, 22, 16, 22], "r"), hline(18, 14, 15, "y"), hline(17, 18, 16, "y"), hline(16, 21, 18, "R"), hline(21, 11, 8, "p"), px(19, 13, "p"), px(20, 12, "p"),
  rect(26, 19, 8, 7, "B"), hline(26, 19, 8, "t"), vline(30, 19, 7, "b"), rect(26, 25, 8, 1, "b"),
  rect(15, 20, 10, 4, "u"), hline(15, 20, 10, "i"), vline(17, 20, 4, "U"), vline(21, 20, 4, "U"), ellipse(15, 22, 1, 2, "U"),
  // a lantern swinging from the neck
  line(13, 16, 13, 19, "n"), rect(12, 19, 3, 4, "y"), px(13, 20, "l"), hline(12, 23, 3, "Y"),
  // tracks in the sand behind
  px(39, 40, "A"), px(42, 39, "A"), px(36, 41, "A"))
evd("chests",
  // a mirage pool of false water under them
  ellipse(23, 36, 21, 4, "i"), ellipse(23, 37, 19, 2, "u"), hline(6, 34, 8, "w"), hline(29, 35, 6, "w"),
  // three identical chests, wavering: their bases slide sideways, each mirrored in the false water
  ...[1, 17, 33].flatMap((x, i) => {
    const d = i % 2 ? 1 : -1
    return [
      rect(x + 1, 37, 10, 2, "U"), px(x + 3, 37, "Y"), px(x + 8, 37, "Y"),
      // domed lid, gold rim, body
      hline(x + 2, 17, 8, "t"), hline(x + 1, 18, 10, "t"), rect(x, 19, 12, 3, "B"), hline(x + 1, 18, 3, "c"), hline(x, 22, 12, "b"),
      hline(x, 23, 12, "Y"), rect(x, 24, 12, 6, "B"), hline(x, 29, 12, "b"), vline(x + 11, 19, 11, "b"),
      vline(x + 2, 17, 13, "y"), vline(x + 9, 17, 13, "y"), px(x + 2, 17, "l"), px(x + 9, 17, "l"),
      rect(x + 5, 22, 2, 3, "l"), px(x + 5, 23, "k"), px(x + 6, 24, "Y"),
      // the shimmer slides one band of it sideways
      hline(x + d, 26, 12, "B"), hline(x + d, 27, 12, "b"), px(x + 2 + d, 26, "y"), px(x + 9 + d, 26, "y"), px(x + 2 + d, 27, "Y"), px(x + 9 + d, 27, "Y"),
    ]
  }),
  // sparkles: which one is real?
  ...[[7, 12], [23, 10], [39, 12]].flatMap(([x, y]) => [px(x, y, "w"), px(x - 1, y, "l"), px(x + 1, y, "l"), px(x, y - 1, "l"), px(x, y + 1, "l")]),
  text(22, 1, "?", "w"))

// ---- Snowpeak events: they stand on a snow mound
const SNOWG = [
  ellipse(23, 40, 22, 5, "E"), ellipse(23, 39, 22, 4, "F"),
  ...[[4, 38], [10, 41], [17, 42], [29, 42], [36, 41], [41, 38]].flatMap(([x, y]) => [px(x, y, "Z"), px(x + 1, y, "E"), px(x + 2, y + 1, "E")]),
]
function evs(name, ...items) { sprite("ev-" + name, { w: 46, h: 46, outline: "k" }, ...SNOWG, ...items) }
// a round stone with a snow cap
const stone = (x, y, r) => [circ(x, y, r, "s"), circ(x + 1, y + 1, r - 1, "S"), circ(x - 1, y - 1, Math.max(1, r - 2), "s"), px(x - 1, y - 1, "e"),
  hline(x - r + 1, y - r, r * 2 - 1, "F"), hline(x - r + 2, y - r + 1, r * 2 - 3, "F")]
// a little snowy pine: tiers of green with snow on each
const snowPine = (x, y, tiers) => {
  const it = [rect(x - 1, y, 3, 3, "b")]
  for (let t = tiers - 1; t >= 0; t--) {
    const ty = y - 4 - t * 4, hw = 2 + (tiers - 1 - t) * 1.5
    it.push(poly([x - hw - 0.5, ty + 4, x + 0.5, ty - 1, x + hw + 1.5, ty + 4], "K"), poly([x + 0.5, ty - 1, x + hw + 1.5, ty + 4, x + 1, ty + 4], "L"))
    it.push(line(x - Math.round(hw), ty + 3, x, ty, "F"), px(x + 1, ty + 1, "E"))
  }
  return it
}
// an ice prism standing in the snow
function crystal(c, bx, by, ang, L, w, violet) {
  const dx = Math.sin(ang), dy = -Math.cos(ang), qx = Math.cos(ang), qy = Math.sin(ang), hw = w / 2, sh = L - w * 0.9
  const K = violet ? ["m", "v", "V"] : ["Z", "I", "U"]
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const rx = x + 0.5 - bx, ry = y + 0.5 - by, s = rx * dx + ry * dy, t = (rx * qx + ry * qy) / hw
    if (s < -1 || s > L || Math.abs(t) > 1 || (s > sh && Math.abs(t) > (L - s) / (L - sh))) continue
    c.px(x, y, t < -0.3 ? K[0] : t < 0.35 ? K[1] : K[2])
  }
  c.px(Math.round(bx + dx * (L - 2)), Math.round(by + dy * (L - 2)), "w")
}

// Hot Spring: a steaming pool ringed by snow-capped stones, a pine, a wooden bucket left on a rock
evs("hotspring",
  ...snowPine(39, 26, 4),
  // back stones, the pool, the near stones
  ...stone(14, 29, 3), ...stone(23, 28, 3), ...stone(31, 29, 3),
  ellipse(23, 35, 15, 5, "S"), ellipse(23, 35, 14, 4, "T"), ellipse(22, 34, 10, 2, "W"), hline(13, 37, 20, "X"), hline(16, 34, 4, "X"), hline(27, 36, 4, "X"), px(25, 33, "w"),
  ...stone(8, 34, 4), ...stone(37, 34, 4), ...stone(13, 39, 3), ...stone(33, 39, 3), ...stone(23, 41, 2),
  // the bucket on its stone
  rect(5, 24, 5, 5, "B"), hline(5, 24, 5, "t"), vline(9, 24, 5, "b"), hline(5, 26, 5, "b"), line(5, 23, 7, 21, "n"), line(9, 23, 7, 21, "n"),
  // steam: puffs rising and drifting
  circ(19, 24, 3, "F"), circ(23, 21, 4, "F"), circ(27, 24, 2, "F"), circ(26, 15, 3, "F"), circ(21, 11, 2, "F"), circ(24, 7, 2, "F"),
  circ(24, 22, 2, "E"), px(22, 18, "w"), px(25, 13, "w"), px(20, 10, "w"), px(17, 23, "w"), hline(20, 25, 6, "E"), px(28, 16, "E"), px(25, 8, "E"),
  px(4, 6, "Z"), px(12, 3, "Z"), px(36, 4, "Z"), px(42, 12, "Z"))

// Frozen Adventurer: someone caught mid-shout in a block of ice, sword raised
evs("frozen", (c) => {
  // the block: front face, lit top, shaded side
  c.poly([10, 11, 15, 6, 38, 6, 33, 11], "Z"); c.poly([33, 11, 38, 6, 38, 36, 33, 41], "u"); c.rect(10, 11, 23, 30, "i")
  c.hline(10, 11, 23, "Z"); c.vline(33, 11, 30, "U"); c.vline(10, 11, 30, "Z")
  // the adventurer inside, seen through the blue: red hood and cloak, arms up, a sword overhead
  c.line(14, 15, 18, 22, "s"); c.line(15, 14, 13, 13, "s"); c.px(14, 14, "e")
  c.rect(18, 22, 2, 3, "c"); c.rect(26, 21, 2, 3, "c")
  c.line(19, 25, 21, 28, "R"); c.line(27, 24, 25, 28, "R")
  c.circ(23, 23, 4, "r"); c.circ(23, 24, 3, "c"); c.rect(20, 20, 7, 2, "r"); c.px(19, 22, "r"); c.px(27, 22, "r")
  c.px(21, 24, "k"); c.px(25, 24, "k"); c.rect(22, 26, 3, 2, "n")
  c.poly([18, 39, 28, 39, 26, 29, 20, 29], "r"); c.poly([23, 29, 26, 29, 28, 39, 23, 39], "R"); c.hline(20, 30, 6, "y")
  c.rect(19, 39, 3, 2, "b"); c.rect(24, 39, 3, 2, "b")
  // the ice over it: a blue wash on the lower half, light streaks, a crack
  for (let y = 12; y < 41; y++) for (let x = 11; x < 33; x++) if ((x + y) % 2 === 0 && y > 31 && !c.is(x, y, "i")) c.px(x, y, "u")
  c.line(12, 20, 16, 13, "w"); c.line(12, 23, 18, 13, "Z"); c.line(27, 38, 31, 31, "Z"); c.px(31, 30, "w")
  c.line(29, 12, 30, 17, "U"); c.line(30, 17, 28, 21, "U")
  // icicles off the top edge, snow drifted against the block
  for (const [x, l] of [[13, 3], [17, 2], [29, 3], [35, 2]]) { c.vline(x, x > 33 ? 9 : 12, l, "Z"); c.px(x, (x > 33 ? 9 : 12) + l - 1, "I") }
  c.ellipse(11, 40, 6, 3, "F"); c.ellipse(35, 39, 5, 3, "F"); c.hline(7, 38, 6, "w")
  for (const [x, y] of [[4, 8], [42, 14], [6, 22], [41, 28]]) c.px(x, y, "Z")
})

// Monastery: tiered red roofs under snow, a gold finial, prayer flags, a monk meditating at the door
evs("monastery",
  // plinth, walls, the upper hall
  rect(9, 36, 26, 3, "s"), hline(9, 36, 26, "e"), rect(31, 36, 4, 3, "S"),
  rect(12, 24, 20, 12, "c"), vline(12, 24, 12, "w"), rect(28, 24, 4, 12, "C"),
  rect(16, 13, 12, 6, "c"), vline(16, 13, 6, "w"), rect(25, 13, 3, 6, "C"),
  // roofs: red with a dark underside, snow on top, upturned eaves
  poly([7, 24, 37, 24, 33, 19, 11, 19], "r"), hline(7, 23, 30, "R"), px(6, 22, "r"), px(37, 22, "R"), hline(11, 19, 22, "F"), hline(10, 20, 24, "F"), px(10, 21, "F"), px(33, 21, "E"),
  poly([12, 13, 32, 13, 28, 8, 16, 8], "r"), hline(12, 12, 20, "R"), px(11, 11, "r"), px(32, 11, "R"), hline(16, 8, 12, "F"), hline(15, 9, 14, "F"), px(27, 10, "E"),
  rect(21, 3, 2, 5, "y"), px(21, 3, "l"), px(21, 2, "l"), px(22, 7, "Y"),
  // door, windows, a red trim
  rect(20, 29, 4, 7, "R"), rect(21, 30, 2, 6, "n"), hline(12, 26, 20, "r"),
  rect(14, 29, 3, 3, "n"), rect(27, 29, 3, 3, "n"), hline(14, 29, 3, "R"), hline(27, 29, 3, "R"), rect(19, 15, 2, 2, "n"), rect(23, 15, 2, 2, "n"),
  // prayer flags from the upper eave to a pole
  vline(41, 14, 24, "b"), px(41, 13, "y"),
  line(32, 12, 41, 15, "n"), ...[["r", 33], ["y", 35], ["g", 37], ["u", 39]].map(([k, x]) => rect(x, 13 + Math.round((x - 32) / 3), 2, 3, k)),
  // the monk: a bald head, an orange robe, sitting cross-legged
  circ(7, 31, 2, "t"), px(6, 30, "c"), poly([2, 40, 12, 40, 10, 34, 4, 34], "o"), poly([7, 34, 10, 34, 12, 40, 7, 40], "Y"), hline(3, 39, 9, "R"), px(7, 36, "t"),
  px(3, 6, "Z"), px(38, 4, "Z"), px(30, 2, "Z"))

// Ice Cave: a glittering cave mouth in a snowy crag, icicles, crystals, a glint of gold deep inside
evs("icecave", (c) => {
  c.poly([2, 41, 5, 26, 11, 15, 19, 8, 28, 7, 36, 12, 41, 22, 44, 41], "s")
  c.poly([30, 9, 36, 12, 41, 22, 44, 41, 33, 41, 35, 24], "S"); c.poly([5, 26, 11, 15, 19, 8, 15, 18, 9, 28], "e")
  // snow on the crag
  for (let x = 0; x < 46; x++) for (let y = 0; y < 30; y++) if (c.is(x, y, "sSe")) { c.px(x, y, "F"); c.px(x, y + 1, x < 30 ? "F" : "E"); if (x < 26) c.px(x, y + 2, "E"); break }
  // the mouth: rings of blue going dark
  for (let y = 16; y < 41; y++) for (let x = 8; x < 40; x++) {
    const d = (rx, ry) => ((x + 0.5 - 23.5) / rx) ** 2 + ((y + 0.5 - 41) / ry) ** 2 <= 1
    if (d(8, 15)) c.px(x, y, "V"); else if (d(11, 19)) c.px(x, y, "U"); else if (d(13, 22)) c.px(x, y, "I"); else if (d(14, 23)) c.px(x, y, "Z")
  }
  // icicles hanging into the mouth
  for (const [x, l] of [[14, 4], [17, 6], [20, 4], [23, 7], [26, 4], [29, 6], [32, 3]]) {
    let y0 = 0
    while (y0 < 41 && !c.is(x, y0, "IUV")) y0++
    c.vline(x, y0, l, "Z"); c.px(x, y0 + l - 1, "i")
  }
  // glitter and a hint of gold in the dark
  c.rect(22, 37, 3, 2, "y"); c.px(22, 37, "l"); c.px(26, 38, "Y")
  for (const [x, y] of [[19, 31], [28, 29], [24, 27]]) { c.px(x, y, "w"); c.px(x - 1, y, "i"); c.px(x + 1, y, "i"); c.px(x, y - 1, "i"); c.px(x, y + 1, "i") }
  // crystals flanking the mouth
  crystal(c, 8, 41, -0.45, 12, 4); crystal(c, 12, 41, -0.1, 8, 3, true); crystal(c, 38, 41, 0.4, 11, 4); crystal(c, 34, 41, 0.05, 7, 3, true)
  c.ellipse(23, 41, 9, 2, "F")
  for (const [x, y] of [[4, 8], [41, 6], [44, 16]]) c.px(x, y, "Z")
})

scene("contact-events", { w: EVENTS.length * 50 + 2, h: 52, bg: "c" },
  rect(EVENTS.length * 25 + 2, 0, EVENTS.length * 25, 52, "D"), ...EVENTS.map((n, j) => stamp("ev-" + n, 2 + j * 50, 2)))

scene("contact-forest", { w: 6 * 18 + 2, h: 2 * 18 + 2, bg: "c" }, rect(0, 19, 6 * 18 + 2, 19, "D"),
  ...["zone-forest", "snack", "forager", "sap", "owl-eyes", "bramble", "wild-heart", "hotstreak", "relic-acorn", "relic-moth", "relic-bark", "relic-lantern"]
    .map((n, j) => stamp(n, 2 + (j % 6) * 18, 2 + Math.floor(j / 6) * 18)))

scene("contact-desert", { w: 7 * 18 + 2, h: 2 * 18 + 2, bg: "c" }, rect(0, 19, 7 * 18 + 2, 19, "D"),
  ...["zone-desert", "juice", "treasure", "sunblade", "mirage-step", "antidote", "cloak", "relic-scarab", "relic-sundisk", "relic-rose", "relic-lamp", "poison", "scorched"]
    .map((n, j) => stamp(n, 2 + (j % 7) * 18, 2 + Math.floor(j / 7) * 18)))

scene("contact-snow", { w: 7 * 18 + 2, h: 2 * 18 + 2, bg: "c" }, rect(0, 19, 7 * 18 + 2, 19, "D"),
  ...["zone-snow", "cocoa", "icepick", "scarf", "frozen-edge", "avalanche", "glacier-heart", "relic-locket", "relic-aurora", "relic-yeti", "relic-globe", "cold", "frozen"]
    .map((n, j) => stamp(n, 2 + (j % 7) * 18, 2 + Math.floor(j / 7) * 18)))
scene("contact-build-relics", { w: 6 * 18 + 2, h: 2 * 18 + 2, bg: "c" }, rect(0, 19, 6 * 18 + 2, 19, "D"),
  ...[0, 1].flatMap((row) => ["relic-drum", "relic-mirror", "relic-glove", "relic-pyre", "relic-glass", "relic-midas"]
    .map((n, j) => stamp(n, 2 + j * 18, 2 + row * 18))))
scene("contact-snow-events", { w: 4 * 50 + 2, h: 52, bg: "c" }, rect(102, 0, 100, 52, "D"),
  ...["hotspring", "frozen", "monastery", "icecave"].map((n, j) => stamp("ev-" + n, 2 + j * 50, 2)))
scene("contact-zones", { w: 6 * 18 + 2, h: 20, bg: "c" },
  ...["zone-plains", "zone-forest", "zone-desert", "zone-snow", "zone-rift", "zone-volcano"].map((n, j) => stamp(n, 2 + j * 18, 2)))

// ---------------------------------------------------------------- 9-slice frames (12x12; slice 3 3 5 3)
function frame9(name, f, hi, sh, bev, ol = "k") {
  sprite("frame-" + name, { w: 12, h: 12 },
    rect(1, 0, 10, 12, ol), rect(0, 1, 12, 10, ol),
    rect(1, 1, 10, 7, f), hline(1, 1, 10, hi), vline(1, 1, 7, hi), vline(10, 2, 6, sh), hline(2, 7, 9, sh),
    rect(1, 8, 10, 3, bev))
}
frame9("paper", "c", "w", "C", "B")
frame9("rare", "c", "w", "i", "u", "U")
frame9("epic", "#f3e6ff", "w", "m", "v", "V")
frame9("gold", "y", "l", "y", "Y")
frame9("red", "r", "p", "r", "R")
frame9("blue", "u", "i", "u", "U")
frame9("purple", "v", "m", "v", "V")
frame9("dark", "D", "b", "D", "n")
frame9("gray", "q", "x", "q", "Q")
frame9("green", "g", "h", "g", "G")
// sunken well (bars, chips)
sprite("frame-well", { w: 12, h: 12 },
  rect(1, 0, 10, 12, "k"), rect(0, 1, 12, 10, "k"), rect(1, 1, 10, 10, "n"), hline(1, 1, 10, "k"), hline(1, 10, 10, "D"))
// 2x2 dither used as a scrim
sprite("dither", { w: 2, h: 2 }, px(0, 0, "k"), px(1, 1, "k"))
// 32x32 seamless card-stock grain for the shop cards (tiled behind the icons at the icons' pixel scale).
// Two tones a hair off the cream: short paper fibres (darker, lying mostly flat) and a few pale flecks.
// Everything wraps at the edges, and marks keep their distance from each other so no clump or grid shows.
sprite("paper", { w: 32, h: 32 }, (c) => {
  const N = 32, DK = "#ecd9b3", LT = "#faedd1"
  c.rect(0, 0, N, N, "c")
  let s = 20261130
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  const taken = []
  const far = (x, y, d) => taken.every(([tx, ty]) => {
    const dx = Math.min(Math.abs(x - tx), N - Math.abs(x - tx)), dy = Math.min(Math.abs(y - ty), N - Math.abs(y - ty))
    return dx * dx + dy * dy >= d * d
  })
  const put = (x, y, col) => c.px(((x % N) + N) % N, ((y % N) + N) % N, col)
  const spot = (d) => {
    for (let t = 0; t < 200; t++) {
      const x = Math.floor(rnd() * N), y = Math.floor(rnd() * N)
      if (far(x, y, d)) { taken.push([x, y]); return [x, y] }
    }
    return null
  }
  // fibres: 2-4 px, flat or with one 1px step
  for (let i = 0; i < 14; i++) {
    const p = spot(6); if (!p) break
    const len = 2 + Math.floor(rnd() * 3), step = rnd() < 0.5 ? 0 : rnd() < 0.5 ? 1 : -1, at = 1 + Math.floor(rnd() * (len - 1))
    for (let k = 0; k < len; k++) put(p[0] + k, p[1] + (k >= at ? step : 0), DK)
  }
  // single specks: darker grain and pale flecks
  for (let i = 0; i < 16; i++) { const p = spot(4); if (!p) break; put(p[0], p[1], i % 2 ? LT : DK) }
  for (let i = 0; i < 6; i++) { const p = spot(4); if (!p) break; put(p[0], p[1], LT); put(p[0] + 1, p[1], LT) }
})
