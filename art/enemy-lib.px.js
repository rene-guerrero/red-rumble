// Shared key-buffer rasteriser for the enemy sheets (wolf.px.js, boss-gustmill.px.js).
// Sprites are composed here from procedural parts and hand-drawn grids; pxl only gets finished grids.
// Included with include("enemy-lib.px.js"); everything hangs off globalThis.EL.
// Pixel coordinates are pixel centres: disc(10, 10, 1.5) is a 3x3 block around pixel (10,10).

globalThis.EL = (() => {
  const rows = (str) => str.trim().split("\n").map((r) => r.trim())
  // hand-drawn grids must be rectangular (a short row is a typo)
  function G(name, str) {
    const rs = rows(str), w = rs[0].length
    rs.forEach((r, i) => { if (r.length !== w) console.log(`!! grid ${name} row ${i}: ${r.length} wide, expected ${w}`) })
    return rs
  }

  class Buf {
    constructor(w, h) { this.w = w; this.h = h; this.d = Array.from({ length: h }, () => Array(w).fill(".")) }
    get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? "." : this.d[y][x] }
    // "." skips, "_" erases
    set(x, y, k) {
      x = Math.round(x); y = Math.round(y)
      if (k === "." || x < 0 || y < 0 || x >= this.w || y >= this.h) return
      this.d[y][x] = k === "_" ? "." : k
    }
    is(x, y, keys) { const k = this.get(x, y); return keys === "*" ? k !== "." : keys.includes(k) }
    rect(x, y, w, h, k) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, k) }
    disc(cx, cy, r, k) {
      const r2 = r * r + 0.01
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
          if ((x - cx) ** 2 + (y - cy) ** 2 <= r2) this.set(x, y, k)
    }
    ellipse(cx, cy, rx, ry, k) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
          if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.02) this.set(x, y, k)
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
    // a tapered tube: discs from radius r0 to r1
    limb(x0, y0, x1, y1, r0, r1, k) {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2))
      for (let i = 0; i <= n; i++) { const t = i / n; this.disc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r0 + (r1 - r0) * t, k) }
    }
    // a tapered tube through several points; radii[i] belongs to pts[i]
    path(pts, radii, k) { for (let i = 0; i + 1 < pts.length; i++) this.limb(...pts[i], ...pts[i + 1], radii[i], radii[i + 1], k) }
    // filled polygon, vertices are pixel centres
    poly(pts, k) {
      let y0 = Infinity, y1 = -Infinity
      for (const [, y] of pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      for (let y = Math.ceil(y0); y <= Math.floor(y1); y++) {
        const xs = []
        for (let i = 0; i < pts.length; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]
          if (ay === by) continue
          if ((y >= ay && y < by) || (y >= by && y < ay)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax))
        }
        xs.sort((a, b) => a - b)
        for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i] - 0.001); x <= Math.floor(xs[i + 1] + 0.001); x++) this.set(x, y, k)
      }
      for (let i = 0; i < pts.length; i++) this.line(...pts[i], ...pts[(i + 1) % pts.length], k)
    }
    grid(x, y, rs, flip = false) {
      const w = Math.max(...rs.map((r) => r.length))
      rs.forEach((row, j) => { for (let i = 0; i < row.length; i++) this.set(flip ? x + w - 1 - i : x + i, y + j, row[i]) })
    }
    // put another buffer on top; where it covers existing pixels it gets a soft inner outline
    over(src, halo = null, dx = 0, dy = 0) {
      const put = []
      for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
        if (src.d[y][x] === ".") continue
        if (halo) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (src.get(x + ax, y + ay) === "." && this.get(x + ax + dx, y + ay + dy) !== ".") this.set(x + ax + dx, y + ay + dy, halo)
        }
        put.push([x + dx, y + dy, src.d[y][x]])
      }
      for (const [x, y, k] of put) this.set(x, y, k)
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
    // light from the top-left: pixels of `base` on the top/left edge of the shape turn `light`,
    // those on the bottom/right edge turn `dark`. depth = how many pixels deep the dark edge goes.
    rim(base, light, dark, depth = 1) {
      const L = [], D = []
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        if (this.d[y][x] !== base) continue
        let dk = false
        for (let i = 1; i <= depth && !dk; i++) if (this.get(x + i, y) === "." || this.get(x, y + i) === ".") dk = true
        if (dk) { if (dark) D.push([x, y]) }
        else if (light && (this.get(x - 1, y) === "." || this.get(x, y - 1) === ".")) L.push([x, y])
      }
      for (const [x, y] of L) this.d[y][x] = light
      for (const [x, y] of D) this.d[y][x] = dark
      return this
    }
    swap(map) {
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (map[this.d[y][x]]) this.d[y][x] = map[this.d[y][x]]
      return this
    }
    // horizontal shear around the row y0: rows above shift by k px per row (used for leaning poses)
    shear(k, y0) {
      const out = new Buf(this.w, this.h)
      for (let y = 0; y < this.h; y++) { const s = Math.round((y0 - y) * k); for (let x = 0; x < this.w; x++) out.set(x + s, y, this.d[y][x]) }
      return out
    }
    mirror() {
      const out = new Buf(this.w, this.h)
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) out.d[y][this.w - 1 - x] = this.d[y][x]
      return out
    }
    bounds() {
      let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.d[y][x] !== ".") { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
      return [x0, y0, x1, y1]
    }
    str() { return this.d.map((r) => r.join("")).join("\n") }
  }
  return { Buf, G, rows, rad: (a) => (a * Math.PI) / 180 }
})()
