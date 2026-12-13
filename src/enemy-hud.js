// Enemy name + HP bar, drawn IN the 3D scene (one camera-facing plane per monster at its head point).
// It depth-tests against the scene, so the hero, other monsters, props and scenery in front of a monster
// hide its bar; it is nudged a little toward the camera so the monster's own sprite never covers it.
// The plane is sized every frame so one canvas texel = one device pixel (constant on-screen size, crisp
// pixels at every zoom), and its canvas is only redrawn when what it shows changes.
import * as THREE from 'three';

const C = {
  ink: '#2b1d1a', ink2: '#3a2622', white: '#fffaf0',
  green: '#6fae4a', greenD: '#3e7a3a', greenL: '#a8d86a',
  redL: '#f08a6e', goldL: '#ffe08a',
  sky: '#8fd8ff', skyD: '#3d8fc4',
};
// cells in public/ui/icons.png (16px grid), same as src/ui-icons.css
const ICON = { warn: [3, 5], block: [5, 1], feet: [6, 3], vamp: [6, 2], fire: [1, 4], star: [6, 6], burn: [2, 4], down: [2, 6],
  // monster passives (src/battle.js ENEMY PASSIVES): pack leader, thick hide, grows, spiky, stepped-up cover
  'route-boss': [5, 8], vest: [6, 4], 'relic-acorn': [6, 10], thorns: [3, 4], guard: [6, 1],
  // hidden behind an ally, Sugar Rush (src/battle.js HIDE, Buzzlet)
  lock: [1, 5], swift: [2, 23],
  // Miro's support moves on it: Intimidate, Sand Toss (src/battle.js SUPPORT)
  skull: [4, 6], cloak: [7, 11],
  // the Forest's monsters (src/zones/forest.js): Regrow, Spore Burst, Lantern Link, Will-o'-Lure
  heal: [5, 2], poison: [4, 12], 'relic-lantern': [1, 11], 'mirage-step': [5, 11] };
const PUSH = 0.45;          // world units toward the camera from the head point
const RENDER_ORDER = 1000;  // after every opaque and transparent scene object

let fontGen = 0, iconsImg = null;
if (typeof document !== 'undefined') {
  document.fonts?.load('8px RRPixel').then(() => { fontGen++; }).catch(() => {});
  document.fonts?.ready.then(() => { fontGen++; });
  const img = new Image();
  img.onload = () => { iconsImg = img; fontGen++; };
  img.src = import.meta.env.BASE_URL + 'ui/icons.png';
}

const geo = new THREE.PlaneGeometry(1, 1);
const _a = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _f = new THREE.Vector3();
const _buf = new THREE.Vector2(), _fw = new THREE.Vector3(), _c = new THREE.Vector3(), _box = new THREE.Box3();
const scratch = document.createElement('canvas');
const scratchCtx = scratch.getContext('2d', { willReadFrequently: true });

/** crisp (thresholded) text in `color` with a 1px hard ink outline, drawn at integer (x, baseline) */
function drawText(ctx, str, x, base, font, color, ol, w, asc, desc) {
  const pad = ol + 1;
  const tw = Math.ceil(w) + pad * 2, th = Math.ceil(asc + desc) + pad * 2;
  scratch.width = tw; scratch.height = th;
  const s = scratchCtx;
  s.font = font; s.textBaseline = 'alphabetic'; s.fillStyle = C.ink;
  s.fillText(str, pad, pad + asc);
  const id = s.getImageData(0, 0, tw, th), px = id.data;
  for (let i = 3; i < px.length; i += 4) px[i] = px[i] >= 128 ? 255 : 0;
  s.putImageData(id, 0, 0);
  const ox = x - pad, oy = base - asc - pad;
  for (let dy = -ol; dy <= ol; dy += ol) for (let dx = -ol; dx <= ol; dx += ol) if (dx || dy) ctx.drawImage(scratch, ox + dx, oy + dy);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = color; s.fillRect(0, 0, tw, th);
  s.globalCompositeOperation = 'source-over';
  ctx.drawImage(scratch, ox, oy);
}

export class EnemyHud {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.map = new Map();
    this.seen = new Set();
  }

  /** drop every plane (a new battle / a new enemy list) */
  build(enemies) {
    for (const ent of this.map.values()) this.free(ent);
    this.map.clear();
    for (const e of enemies) this.entry(e);
  }

  entry(e) {
    let ent = this.map.get(e);
    if (ent) return ent;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: true, depthWrite: false, fog: false, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = RENDER_ORDER;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.name = 'enemy-hud';
    this.scene.add(mesh);
    ent = { canvas, mat, mesh, tex: null, key: '', w: 2, h: 2, bottomPad: 0 };
    this.map.set(e, ent);
    return ent;
  }

  free(ent) {
    this.scene.remove(ent.mesh);
    ent.mat.dispose();
    ent.tex?.dispose();
  }

  begin(camera) {
    camera.updateMatrixWorld();
    this.seen.clear();
  }

  /**
   * view: { hidden, name, icons: [names before the name], burn, frac (0..1), target, elite, shiny, warn,
   *         dist: null | [steps, max] (bow runs: a row of pips under the bar, one lit per step away) }
   * anchor: the world point the bottom of the HUD sits on (above the head)
   */
  place(e, anchor, view, camera, t, body = null) {
    const ent = this.entry(e);
    this.seen.add(e);
    const R = this.renderer.getPixelRatio();
    const fs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs-s')) || 8;
    const blink = view.warn && !view.hidden ? (Math.floor(t / 0.2) % 2) : 0;
    // the bar slides to a new value in 4 steps over 0.2 s (like the old CSS transition)
    if (ent.goal === undefined) { ent.goal = ent.from = view.frac; ent.t0 = -1; }
    if (view.frac !== ent.goal) { ent.from = ent.shown ?? ent.goal; ent.goal = view.frac; ent.t0 = t; }
    const p = Math.min(1, Math.floor(((t - ent.t0) / 0.2) * 4) / 4);
    ent.shown = ent.from + (ent.goal - ent.from) * p;
    view = { ...view, frac: ent.shown };
    const key = `${fontGen}|${R}|${fs}|${blink}|${view.hidden}|${view.name}|${view.icons.join(',')}|${view.burn}|${view.frac.toFixed(3)}|${view.target}|${view.elite}|${view.shiny}|${view.dist}`;
    if (key !== ent.key) { ent.key = key; this.draw(ent, view, R, fs, blink); }

    // where the plane goes: the head point pushed toward the camera (same screen spot), snapped to whole pixels
    // (at least PUSH in front of the head point, and in front of the nearest corner of the monster's own box)
    _a.copy(anchor);
    camera.getWorldDirection(_fw);
    const dA = _d.copy(_a).sub(camera.position).dot(_fw);
    let dH = dA - PUSH;
    if (body) {
      _box.setFromObject(body);
      if (!_box.isEmpty()) {
        for (let i = 0; i < 8; i++) {
          _c.set(i & 1 ? _box.max.x : _box.min.x, i & 2 ? _box.max.y : _box.min.y, i & 4 ? _box.max.z : _box.min.z);
          dH = Math.min(dH, _c.sub(camera.position).dot(_fw) - 0.15); // (sprites face the camera at render time: margin for a frame of lag)
        }
      }
    }
    dH = Math.max(dH, Math.min(dA, camera.near + 0.3));
    _p.copy(camera.position).add(_d.multiplyScalar(dH / dA)); // same screen spot, nearer
    _f.copy(_p).project(camera);
    if (_f.z < -1 || _f.z > 1) { ent.mesh.visible = false; return; }
    this.renderer.getDrawingBufferSize(_buf);
    const W = _buf.x, H = _buf.y;
    const bob = view.target ? Math.round([0, 3, 6, 3][Math.floor(t / 0.3) % 4] * R) : 0;
    const sx = (_f.x * 0.5 + 0.5) * W, sy = (0.5 - _f.y * 0.5) * H;
    const left = Math.round(sx - ent.w / 2), bottom = Math.round(sy) - bob;
    const cx = left + ent.w / 2, cy = bottom - ent.h / 2;
    const z = _f.z;
    _f.set((cx / W) * 2 - 1, 1 - (cy / H) * 2, z).unproject(camera);
    const depth = dH;
    const k = (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / (camera.zoom * H); // world per device px
    const m = ent.mesh;
    m.position.copy(_f);
    m.quaternion.copy(camera.quaternion);
    m.scale.set(ent.w * k, ent.h * k, 1);
    m.visible = true;
  }

  /** hide planes of monsters that were not placed this frame (dead, gone, not in battle) */
  end() {
    for (const [e, ent] of this.map) if (!this.seen.has(e)) ent.mesh.visible = false;
  }

  draw(ent, v, R, fs, blink) {
    const F = Math.max(1, Math.round(fs * R));       // font size, canvas px
    const font = `${F}px RRPixel, monospace`;
    const ol = Math.max(1, Math.round(R));           // 1 CSS px outline
    const I = Math.round(16 * R);                    // icon size (16 CSS px)
    const G = Math.round(4 * R);                     // gap between an icon and the name
    const g1 = Math.round(1 * R);                    // gap between two icons
    const ctx0 = scratchCtx;
    ctx0.font = font;
    const name = v.hidden ? '???' : v.name;
    const mt = ctx0.measureText(name);
    const capM = ctx0.measureText('H');
    const cap = Math.round(capM.actualBoundingBoxAscent || F * 0.875);
    const desc = Math.ceil(ctx0.measureText('gjpqy').actualBoundingBoxDescent || F * 0.25);
    const asc = Math.ceil(Math.max(mt.actualBoundingBoxAscent || cap, cap));
    const tw = Math.ceil(mt.width);

    // the name row: [icons] gap name gap [burn]
    const pre = v.hidden ? [] : v.icons;
    const post = !v.hidden && v.burn ? ['burn'] : [];
    let rowW = tw;
    if (pre.length) rowW += pre.length * I + (pre.length - 1) * g1 + G;
    if (post.length) rowW += G + I;
    const hasIcon = pre.length + post.length > 0;
    const rowH = Math.max(hasIcon ? I : 0, cap + 2 * desc + 2 * ol);
    const barW = 64 * R, barH = 8 * R, bd = 2 * R, gapBar = Math.round(3 * R);
    const arrow = v.target ? Math.round(32 * R) : 0;
    // distance pips (bow runs): [steps, max] under the bar
    const pipW = Math.round(8 * R), pipH = Math.round(5 * R), pipGap = Math.round(3 * R), pipTop = Math.round(2 * R);
    const pips = v.dist && !v.hidden ? pipTop + pipH + 2 * bd : 0;
    const w = Math.max(Math.round(96 * R), rowW + 2 * ol + 2) + 1 & ~1;
    const h = rowH + gapBar + barH + 2 * bd + pips + arrow;

    const c = ent.canvas;
    if (c.width !== w || c.height !== h || !ent.tex) {
      c.width = w; c.height = h;
      ent.tex?.dispose();
      ent.tex = new THREE.CanvasTexture(c);
      ent.tex.magFilter = ent.tex.minFilter = THREE.NearestFilter;
      ent.tex.generateMipmaps = false;
      ent.tex.colorSpace = THREE.SRGBColorSpace;
      ent.mat.map = ent.tex;
      ent.mat.needsUpdate = true;
    }
    ent.w = w; ent.h = h;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;

    // name row: icons centred on the row, the name's cap height centred on the same line
    const mid = rowH / 2;
    const iconY = Math.round(mid - I / 2);
    const base = Math.round(mid + cap / 2);
    const icon = (nm, x, alpha = 1, size = I, y = iconY) => {
      const cell = ICON[nm];
      if (!iconsImg || !cell) return;
      ctx.globalAlpha = alpha;
      ctx.drawImage(iconsImg, cell[0] * 16, cell[1] * 16, 16, 16, x, y, size, size);
      ctx.globalAlpha = 1;
    };
    let x = Math.round((w - rowW) / 2);
    pre.forEach((nm, i) => {
      icon(nm, x, nm === 'warn' && blink ? 0.25 : 1);
      x += I + (i < pre.length - 1 ? g1 : G);
    });
    const color = v.hidden ? C.white : v.shiny ? C.goldL : v.elite ? C.redL : C.white;
    drawText(ctx, name, x, base, font, color, ol, mt.width, asc, desc);
    x += tw;
    if (post.length) icon('burn', x + G);

    // HP bar (kept in place but not drawn in a whiteout)
    const by = rowH + gapBar, bx = Math.round((w - barW) / 2) - bd;
    if (!v.hidden) {
      ctx.fillStyle = C.ink; ctx.fillRect(bx, by, barW + 2 * bd, barH + 2 * bd);
      ctx.fillStyle = C.ink2; ctx.fillRect(bx + bd, by + bd, barW, barH);
      const fw = Math.round(Math.max(0, Math.min(1, v.frac)) * barW);
      if (fw > 0) {
        const s = Math.round(2 * R);
        ctx.fillStyle = C.green; ctx.fillRect(bx + bd, by + bd, fw, barH);
        ctx.fillStyle = C.greenL; ctx.fillRect(bx + bd, by + bd, fw, s);
        ctx.fillStyle = C.greenD; ctx.fillRect(bx + bd, by + bd + barH - s, fw, s);
      }
    }
    if (pips) {
      const [n, max] = v.dist;
      const rowPx = max * (pipW + 2 * bd) + (max - 1) * pipGap;
      let px = Math.round((w - rowPx) / 2);
      const py = by + barH + 2 * bd + pipTop;
      for (let i = 0; i < max; i++) {
        ctx.fillStyle = C.ink; ctx.fillRect(px, py, pipW + 2 * bd, pipH + 2 * bd);
        ctx.fillStyle = i < n ? C.sky : C.ink2; ctx.fillRect(px + bd, py + bd, pipW, pipH);
        if (i < n) { ctx.fillStyle = C.skyD; ctx.fillRect(px + bd, py + bd + pipH - Math.round(R), pipW, Math.round(R)); }
        px += pipW + 2 * bd + pipGap;
      }
    }
    if (arrow) icon('down', Math.round((w - arrow) / 2), 1, arrow, by + barH + 2 * bd + pips);
    ent.tex.needsUpdate = true;
  }
}
