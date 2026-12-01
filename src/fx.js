import * as THREE from 'three';
import { spriteMaterial } from './zones/sprite-enemy.js';

const ART_PX = 0.06875; // world size of one sprite pixel (hero and monsters share it)
const SHARD_MAX = 48;   // pieces per shattered sprite
const SHARD_GRAVITY = 560, SHARD_SPIN = 0.09, BLINK = 0.035; // art px / s^2; s per quarter turn; s per blink
const RING = new THREE.RingGeometry(0.85, 1, 48);
const NUM_LIFE = 1.3; // seconds a floating label stays

// a tiny 4-point pixel sparkle (shiny monsters), drawn once into a 7x7 texture
let SPARKLE_TEX = null;
function sparkleTex() {
  if (SPARKLE_TEX) return SPARKLE_TEX;
  const rows = ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...'];
  const c = document.createElement('canvas');
  c.width = c.height = 7;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') g.fillRect(x, y, 1, 1); }));
  SPARKLE_TEX = new THREE.CanvasTexture(c);
  SPARKLE_TEX.magFilter = SPARKLE_TEX.minFilter = THREE.NearestFilter;
  SPARKLE_TEX.generateMipmaps = false;
  return SPARKLE_TEX;
}

// a spinning pixel coin (same pixel size as the sprites): 4 frames, full face -> edge-on -> full face
const COIN_ROWS = [
  ['.oooo.', 'ollgdo', 'olggdo', 'olggdo', 'oggddo', '.oooo.'],
  ['.oo.', 'olgo', 'olgo', 'olgo', 'ogdo', '.oo.'],
  ['oo', 'lo', 'go', 'go', 'do', 'oo'],
];
const COIN_PAL = { o: '#5a3412', l: '#fff1a0', g: '#f4bf3a', d: '#c47d1a' };
let COIN_TEX = null;
function coinTex() {
  if (COIN_TEX) return COIN_TEX;
  COIN_TEX = COIN_ROWS.map((rows) => {
    const c = document.createElement('canvas');
    c.width = c.height = 6;
    const g = c.getContext('2d'), x0 = (6 - rows[0].length) >> 1;
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (COIN_PAL[ch]) { g.fillStyle = COIN_PAL[ch]; g.fillRect(x0 + x, y, 1, 1); } }));
    const tx = new THREE.CanvasTexture(c);
    tx.magFilter = tx.minFilter = THREE.NearestFilter;
    tx.generateMipmaps = false;
    tx.colorSpace = THREE.SRGBColorSpace;
    return tx;
  });
  return COIN_TEX;
}
const COIN_SPIN = [0, 1, 2, 1]; // frame order of one turn

const WHITE = new THREE.Color(1, 1, 1);

export class FX {
  constructor(scene, camera, container) {
    this.scene = scene;
    this.camera = camera;
    this.container = container;
    this.particles = [];
    this.rings = [];
    this.numbers = [];
    this.pool = [];
    this.sparkles = [];
    this.sparklePool = [];
    this.sparkleMats = null;
    this.shards = [];
    this.shardPool = [];
    this._v = new THREE.Vector3();
    this.coinList = [];
    this.coinPool = [];
  }

  /**
   * count coins pop out of pos, bounce on the ground, then fly to target() (a function giving a world point,
   * e.g. the hero) one after the other; onPick(i) runs as each one is picked up (the coin sound).
   */
  coins(pos, count, target, onPick) {
    const tex = coinTex();
    for (let i = 0; i < count; i++) {
      const c = this.coinPool.pop() || new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[0], transparent: true, alphaTest: 0.5, fog: true }));
      c.position.copy(pos);
      c.scale.setScalar(6 * ART_PX);
      c.visible = true;
      if (!c.parent) this.scene.add(c);
      const a = Math.random() * Math.PI * 2, sp = 1.6 + Math.random() * 1.8;
      c.userData = { vel: new THREE.Vector3(Math.cos(a) * sp, 5 + Math.random() * 3, Math.sin(a) * sp * 0.6), t: 0,
        home: 0.75 + i * 0.07 + Math.random() * 0.12, spin: Math.random() * 4, target, onPick, i, from: null };
      this.coinList.push(c);
    }
  }
  _updateCoins(dt) {
    const tex = COIN_TEX;
    for (let i = this.coinList.length - 1; i >= 0; i--) {
      const c = this.coinList[i], d = c.userData;
      d.t += dt;
      d.spin += dt * 10;
      c.material.map = tex[COIN_SPIN[Math.floor(d.spin) % 4]];
      if (d.t < d.home) {
        // tossed out: gravity and a couple of bounces
        d.vel.y -= 22 * dt;
        c.position.addScaledVector(d.vel, dt);
        if (c.position.y < 0.2) { c.position.y = 0.2; d.vel.y = Math.abs(d.vel.y) * 0.45; d.vel.x *= 0.6; d.vel.z *= 0.6; }
      } else {
        // picked up: it speeds toward the target
        if (!d.from) { d.from = c.position.clone(); d.k = 0; }
        d.k = Math.min(1, d.k + dt * (2.2 + d.k * 6));
        const to = d.target();
        c.position.lerpVectors(d.from, to, d.k * d.k);
        c.position.y += Math.sin(d.k * Math.PI) * 0.8;
        if (d.k >= 1) {
          c.visible = false;
          this.coinList.splice(i, 1);
          this.coinPool.push(c);
          d.onPick?.(d.i);
          this.burst(to, new THREE.Color(1, 0.9, 0.4), 2, 2, true);
        }
      }
    }
  }

  /** count pixel squares thrown from pos; small = 1-2 px ones instead of 2-3 px */
  burst(pos, color, count = 10, speed = 5, small = false) {
    for (let i = 0; i < count; i++) {
      let p = this.pool.pop();
      if (!p) p = this._square();
      p.material.color.copy(color);
      p.position.copy(pos);
      const a = Math.random() * Math.PI * 2, u = Math.random() * 0.9 + 0.1;
      const d = p.userData;
      (d.vel || (d.vel = new THREE.Vector3())).set(Math.cos(a) * speed * (0.4 + Math.random() * 0.6), speed * u, Math.sin(a) * speed * (0.4 + Math.random() * 0.6));
      d.life = d.max = 0.4 + Math.random() * 0.4;
      d.px = (Math.random() < 0.45 ? 2 : 3) - (small ? 1 : 0); // side in art pixels
      d.gravity = 18;
      this._start(p);
    }
  }

  /** one drifting pixel square (no bounce): the bits that float up while a monster dissolves */
  pixel(pos, color, vel, life = 0.3, px = 2, gravity = 0) {
    const p = this.pool.pop() || this._square();
    p.material.color.copy(color);
    p.position.copy(pos);
    const d = p.userData;
    (d.vel || (d.vel = new THREE.Vector3())).copy(vel);
    d.life = d.max = life;
    d.px = px;
    d.gravity = gravity;
    this._start(p);
  }

  // particles are camera-facing squares in whole art pixels: they step down a size and blink out (no smooth shrinking)
  _square() {
    return new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffffff, transparent: false, fog: true }));
  }
  _start(p) {
    if (!p.parent) this.scene.add(p);
    p.visible = true;
    p.scale.setScalar(p.userData.px * ART_PX);
    this.particles.push(p);
  }

  /**
   * A sprite breaks into chunks of its own picture. `snap` = PixelSprite.snapshot() (the frame on screen).
   * The chunks sit 1 px apart for `hold` seconds (the crack), then fly: gravity, a bounce or two on the ground,
   * quarter turns only, positions in whole art pixels, and they blink out. One mesh (one draw call) per call.
   * opts: hold = 0.05, push = 1 (which way along the picture's x the hit throws them: +1 right, -1 left),
   *       power = 1 (bosses: 1.35), life = 0 (extra seconds), ground = 0 (world y of the floor),
   *       color (a few small sparks in this colour and white when the chunks let go)
   */
  shatter(snap, opts = {}) {
    if (!snap) return;
    const [W, H] = snap.size;
    // the opaque box of the picture
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (snap.pixel(i, j)) { if (i < x0) x0 = i; if (i >= x1) x1 = i + 1; if (j < y0) y0 = j; if (j >= y1) y1 = j + 1; }
    if (x1 <= x0 || y1 <= y0) return;
    const power = opts.power ?? 1, push = opts.push ?? 1;
    let size = Math.max(6, Math.round(Math.max(x1 - x0, y1 - y0) / 5));
    while (Math.ceil((x1 - x0) / size + 1) * Math.ceil((y1 - y0) / size) > SHARD_MAX) size++;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const chunks = [];
    let row = 0, maxLife = 0;
    for (let y = y0; y < y1; y += size, row++) {
      const off = row % 2 ? -Math.floor(size / 2) : 0; // brick pattern, so it does not read as a grid
      for (let x = x0 + off; x < x1; x += size) {
        const xa = Math.max(x0, x), xb = Math.min(x1, x + size), yb = Math.min(y1, y + size);
        let n = 0;
        for (let j = y; j < yb; j++) for (let i = xa; i < xb; i++) if (snap.pixel(i, j)) n++;
        if (n < size * size * 0.18 || chunks.length >= SHARD_MAX) continue; // slivers are not pieces
        const w = xb - xa, h = yb - y;
        let ox = xa + w / 2 - cx, oy = y + h / 2 - cy;
        const len = Math.hypot(ox, oy) || 1; ox /= len; oy /= len;
        const sp = (45 + Math.random() * 70) * power;
        const life = 0.42 + Math.random() * 0.3 + (opts.life || 0);
        maxLife = Math.max(maxLife, life);
        chunks.push({
          sx: xa, sy: y, w, h, x: xa + Math.round(ox * 1.4), y: y + Math.round(oy * 1.4), // cracked: 1 px apart
          vx: ox * sp + (28 + (Math.random() - 0.5) * 30) * push, vy: oy * sp * 0.6 - (100 + Math.random() * 100) * power,
          spin: Math.random() < 0.55 ? (Math.random() < 0.5 ? 1 : -1) : 0, life, bounced: 0,
        });
      }
    }
    if (!chunks.length) return;

    let S = this.shardPool.pop();
    if (!S) {
      const geo = new THREE.BufferGeometry();
      const pos = new THREE.BufferAttribute(new Float32Array(SHARD_MAX * 12), 3);
      const uv = new THREE.BufferAttribute(new Float32Array(SHARD_MAX * 8), 2);
      pos.setUsage(THREE.DynamicDrawUsage); uv.setUsage(THREE.DynamicDrawUsage);
      const idx = new Uint16Array(SHARD_MAX * 6);
      for (let i = 0; i < SHARD_MAX; i++) idx.set([i * 4, i * 4 + 3, i * 4 + 1, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
      geo.setAttribute('position', pos); geo.setAttribute('uv', uv); geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const mesh = new THREE.Mesh(geo, spriteMaterial());
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      S = { mesh, O: new THREE.Vector3(), ex: new THREE.Vector3(), ey: new THREE.Vector3(), n: new THREE.Vector3() };
    }
    // the picture's plane as it was drawn: top-left corner, one pixel to the right, one pixel down, towards the camera
    const m = snap.matrix.elements;
    S.ex.set(m[0], m[1], m[2]); S.ey.set(m[4], m[5], m[6]);
    S.O.set(m[12], m[13], m[14]).addScaledVector(S.ex, -0.5).addScaledVector(S.ey, 0.5);
    S.ex.divideScalar(W); S.ey.divideScalar(-H);
    S.n.set(m[8], m[9], m[10]).normalize();
    // the floor, in picture rows (a flyer's pieces fall further)
    S.floor = Math.abs(S.ey.y) > 1e-5 ? ((opts.ground ?? 0) + 0.03 - S.O.y) / S.ey.y : y1;
    if (!(S.floor > y0)) S.floor = y1;
    S.chunks = chunks; S.t = 0; S.hold = opts.hold ?? 0.05; S.end = maxLife;
    S.W = W; S.H = H; S.rect = snap.rect;
    S.color = opts.color || null; S.sparked = false;
    const u = S.mesh.material.uniforms;
    u.map.value = snap.texture;
    u.uTint.value.copy(snap.tint);
    u.uHue.value = snap.hue || 0;
    u.uFlash.value.setRGB(0, 0, 0);
    S.mesh.geometry.setDrawRange(0, chunks.length * 6);
    if (!S.mesh.parent) this.scene.add(S.mesh);
    S.mesh.visible = true;
    this._writeShards(S, -1);
    this.shards.push(S);
  }

  _writeShards(S, t) {
    const pos = S.mesh.geometry.attributes.position, uv = S.mesh.geometry.attributes.uv;
    const P = pos.array, U = uv.array, r = S.rect, { O, ex, ey, n } = S;
    const du = (r.z - r.x) / S.W, dv = (r.w - r.y) / S.H;
    for (let i = 0; i < S.chunks.length; i++) {
      const c = S.chunks[i], o = i * 12, q = i * 8;
      const gone = t > c.life || (t > c.life - 0.14 && Math.floor(t / BLINK) % 2 === 1);
      if (gone) { P.fill(0, o, o + 12); continue; }
      const k = t > 0 && c.spin ? ((Math.floor(t / SHARD_SPIN) * c.spin) % 4 + 4) % 4 : 0;
      const rw = k % 2 ? c.h : c.w, rh = k % 2 ? c.w : c.h;
      // whole art pixels; a turned piece keeps its centre
      const X = Math.round(c.x + (c.w - rw) / 2), Y = Math.round(Math.min(c.y + (c.h - rh) / 2, S.floor - rh));
      const z = 0.012 + i * 0.002; // pieces overlap: each on its own thin layer, nearest last
      for (let v = 0; v < 4; v++) {
        const px = X + (v === 1 || v === 2 ? rw : 0), py = Y + (v >= 2 ? rh : 0);
        P[o + v * 3] = O.x + ex.x * px + ey.x * py + n.x * z;
        P[o + v * 3 + 1] = O.y + ex.y * px + ey.y * py + n.y * z;
        P[o + v * 3 + 2] = O.z + ex.z * px + ey.z * py + n.z * z;
        // corner v of the turned piece shows corner (v - k) of the picture's piece
        const s = (v - k + 4) % 4;
        U[q + v * 2] = r.x + du * (c.sx + (s === 1 || s === 2 ? c.w : 0));
        U[q + v * 2 + 1] = r.w - dv * (c.sy + (s >= 2 ? c.h : 0));
      }
    }
    pos.needsUpdate = true; uv.needsUpdate = true;
  }

  _updateShards(dt) {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const S = this.shards[i];
      S.t += dt;
      const t = S.t - S.hold;
      if (t > S.end) { this._freeShards(i); continue; }
      if (t <= 0) continue;
      const step = Math.min(dt, t);
      for (const c of S.chunks) {
        if (t > c.life) continue;
        c.vy += SHARD_GRAVITY * step;
        c.x += c.vx * step; c.y += c.vy * step;
        const floor = S.floor - c.h;
        if (c.y > floor) {
          c.y = floor;
          if (c.bounced < 2 && c.vy > 40) { c.vy *= -0.42; c.vx *= 0.6; c.bounced++; } else { c.vy = 0; c.vx *= Math.max(0, 1 - 6 * step); }
        }
      }
      const f = t < 0.05 ? 1 : 0; // the pieces leave white
      S.mesh.material.uniforms.uFlash.value.setRGB(f, f, f);
      if (!S.sparked) {
        S.sparked = true;
        if (S.color) {
          const at = this._v.copy(S.O).addScaledVector(S.ex, S.W / 2).addScaledVector(S.ey, S.H / 2).addScaledVector(S.n, 0.1);
          this.burst(at, S.color, 4, 4, true);
          this.burst(at, WHITE, 3, 4, true);
        }
      }
      this._writeShards(S, t);
    }
  }
  _freeShards(i) {
    const S = this.shards[i];
    S.mesh.visible = false;
    S.mesh.material.uniforms.map.value = null;
    S.chunks = null;
    this.shards.splice(i, 1);
    this.shardPool.push(S);
  }

  /** one twinkling pixel star at pos (drifts up a little, grows and shrinks); gold or white */
  sparkle(pos, size = 0.22, white = false) {
    if (!this.sparkleMats) {
      const mk = (color) => new THREE.SpriteMaterial({ map: sparkleTex(), color, transparent: true, depthWrite: false, fog: false });
      this.sparkleMats = [mk(0xffe066), mk(0xffffff)];
    }
    let s = this.sparklePool.pop();
    if (!s) {
      s = new THREE.Sprite(this.sparkleMats[0]);
      s.renderOrder = 6;
    }
    if (!s.parent) this.scene.add(s); // (leaving a run clears the scene)
    s.material = this.sparkleMats[white ? 1 : 0];
    s.visible = true;
    s.position.copy(pos);
    s.userData.life = s.userData.max = 0.55 + Math.random() * 0.35;
    s.userData.size = size;
    s.scale.setScalar(0.001);
    this.sparkles.push(s);
  }

  ring(pos, radius, color = 0xffffff, life = 0.35, opacity = 0.9) {
    const m = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.06, pos.z);
    this.scene.add(m);
    this.rings.push({ m, life, max: life, radius, kind: 'expand', opacity });
  }

  warningRing(pos, radius, life) {
    const g = new THREE.Group();
    const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0xff3040, transparent: true, opacity: 0.25, depthWrite: false }));
    const edge = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: 0xff3040, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    g.add(fill, edge);
    fill.rotation.x = edge.rotation.x = -Math.PI / 2;
    g.position.set(pos.x, 0.05, pos.z);
    g.scale.setScalar(radius);
    this.scene.add(g);
    this.rings.push({ m: g, fill, life, max: life, radius, kind: 'warn' });
  }

  spawnMarker(pos, life) {
    this.warningRing(pos, 0.9, life);
  }

  damageNumber(pos, height, value, cls = '') {
    const el = document.createElement('div');
    el.className = 'dmg ' + cls;
    if (typeof value === 'number') el.textContent = Math.round(value);
    else el.innerHTML = value; // labels may carry pixel-icon markup
    this.container.appendChild(el);
    // labels live longer (readable) and drift less; update() keeps them apart and on screen
    this.numbers.push({ el, pos: pos.clone().setY(height), life: NUM_LIFE, dx: (Math.random() - 0.5) * 16, shift: 0 });
  }

  update(dt) {
    if (this.coinList.length) this._updateCoins(dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      const d = p.userData;
      d.life -= dt;
      if (d.life <= 0) {
        p.visible = false;
        this.pool.push(p);
        this.particles.splice(i, 1);
        continue;
      }
      if (d.gravity) {
        d.vel.y -= d.gravity * dt;
        p.position.addScaledVector(d.vel, dt);
        if (p.position.y < 0.05) {
          p.position.y = 0.05;
          d.vel.y *= -0.4;
        }
      } else p.position.addScaledVector(d.vel, dt);
      // whole pixels: one size smaller near the end, then it blinks out
      p.scale.setScalar(Math.max(1, d.life < d.max * 0.35 ? d.px - 1 : d.px) * ART_PX);
      p.visible = !(d.life < 0.1 && Math.floor(d.life / BLINK) % 2 === 1);
    }
    this._updateShards(dt);
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      const d = s.userData;
      d.life -= dt;
      if (d.life <= 0) {
        s.visible = false;
        this.sparklePool.push(s);
        this.sparkles.splice(i, 1);
        continue;
      }
      s.position.y += dt * 0.35;
      s.scale.setScalar(Math.max(0.001, d.size * Math.sin((1 - d.life / d.max) * Math.PI)));
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const k = 1 - r.life / r.max;
      if (r.kind === 'expand') {
        r.m.scale.setScalar(Math.max(0.01, r.radius * (0.2 + 0.8 * k)));
        r.m.material.opacity = r.opacity * (1 - k);
      } else {
        r.fill.material.opacity = 0.15 + 0.25 * k;
        r.fill.scale.setScalar(k);
      }
      if (r.life <= 0) {
        this.scene.remove(r.m);
        r.m.traverse((o) => o.material && o.material.dispose());
        this.rings.splice(i, 1);
      }
    }
    // the labels' container may have no size of its own: measure the first ancestor that has one (the game area)
    let host = this.container;
    while (host && !host.clientHeight) host = host.parentElement;
    const w = host ? host.clientWidth : innerWidth, h = host ? host.clientHeight : innerHeight;
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.life -= dt;
      if (n.life <= 0) {
        n.el.remove();
        this.numbers.splice(i, 1);
      }
    }
    // place oldest first; every newer label that would overlap an older one is pushed below it,
    // so two labels never cover each other (PERFECT DODGE / +1 EP / damage numbers...)
    const top = Math.min(170, h * 0.24); // below the HUD bars and the room label
    const placed = [];
    for (const n of this.numbers) {
      this._v.copy(n.pos).project(this.camera);
      const k = 1 - n.life / NUM_LIFE;
      const bw = n.el.offsetWidth || 80, bh = n.el.offsetHeight || 20;
      const half = bw / 2;
      const x = Math.min(w - half - 6, Math.max(half + 6, (this._v.x * 0.5 + 0.5) * w + n.dx * k));
      let y = Math.max(top + bh / 2, (-this._v.y * 0.5 + 0.5) * h - k * 28);
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (const o of placed) {
          if (Math.abs(x - o.x) < (bw + o.w) / 2 + 4 && Math.abs(y - o.y) < (bh + o.h) / 2 + 2) {
            y = o.y + (bh + o.h) / 2 + 3;
            moved = true;
          }
        }
        if (!moved) break;
      }
      // ease towards the resolved spot so a label doesn't jump when an older one fades
      n.shift = n.shift ? n.shift + (y - n.shift) * Math.min(1, dt * 14) : y;
      y = n.shift;
      placed.push({ x, y, w: bw, h: bh });
      n.el.style.left = x + 'px';
      n.el.style.top = y + 'px';
      n.el.style.opacity = Math.min(1, n.life * 3);
      n.el.style.transform = `translate(-50%,-50%) scale(${1 + (k < 0.1 ? (0.1 - k) * 5 : 0)})`;
    }
  }

  clear() {
    for (const n of this.numbers) n.el.remove();
    this.numbers = [];
    for (const r of this.rings) this.scene.remove(r.m);
    this.rings = [];
    for (let i = this.shards.length - 1; i >= 0; i--) this._freeShards(i);
  }
}
