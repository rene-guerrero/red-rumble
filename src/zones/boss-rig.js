// Layered bosses put together on a 2D canvas, the way the game assembles them: for the monster gallery
// (src/monsters.js) and the collection's bestiary portraits (src/collection.js). No three.js.
//
// RIGS mirrors each boss's build() (spriteEnemy + spriteLayer calls) in src/zones/*.js: the same layers, draw
// order (`layer`: main sprite 0, negative = behind, higher = nearer), attach points (the layer's anchor rides on
// a named point of the parent's frame on screen, plus the parent's offset) and fixed offsets. The placement maths
// mirror PixelSprite._beforeRender / point() in src/zones/sprite-enemy.js. All layers of a boss share one scale
// (W_SCALE / RS in the zone files), so it doesn't change how they line up and is left out here.
// Keep this in step with the zone files when a boss's build() changes.
//
//   const pup = bossPuppet(sheet, 'sphinx')   // sheet = await loadSpriteSheet('sphinx'); null if not a layered boss
//   pup.poses                                 // [{ label, set: { layer: anim | { frame } }, seq? }] idle first
//   pup.pose(p); pup.update(ms); pup.done     // a non-looping pose is done once every layer has finished
//   pup.bounds                                // [x0, y0, x1, y1] art px around the main sprite's anchor (0, 0)
//   pup.draw(g, x, y, k)                      // at k canvas px per art px, the anchor at canvas (x, y)

/** rest = the layer's resting anim base (anim name = pre + base + phase suffix); frame = a still when there is no anim */
export const RIGS = {
  // src/zones/plains.js boss.build: sails behind the tower on 'hub', arms on 'shoulderR' / 'shoulderL';
  // the sails turn at 0.45x when calm (gustSails), the arms hold their 'rest' frames (gustArms)
  gustmill: {
    root: 'tower',
    layers: [
      { name: 'sails', layer: -1, attach: ['tower', 'hub'], pre: 'sails', rest: '', speed: 0.45 },
      { name: 'tower', layer: 0, pre: '', rest: 'idle' },
      { name: 'armR', layer: 1, attach: ['tower', 'shoulderR'], pre: 'armR_', rest: 'rest', frame: 'armR_rest' },
      { name: 'armL', layer: 2, attach: ['tower', 'shoulderL'], pre: 'armL_', rest: 'rest', frame: 'armL_rest' },
    ],
  },
  // src/zones/forest.js warden.build (wPose)
  warden: {
    root: 'body',
    layers: [
      { name: 'legs', layer: -1, attach: ['body', 'shoulder'], pre: 'legs_', rest: 'idle' },
      { name: 'body', layer: 0, pre: '', rest: 'idle' },
      { name: 'head', layer: 1, attach: ['body', 'neck'], pre: 'head_', rest: 'idle' },
    ],
    poses: { charge: { legs: 'legs_paw', head: 'head_low' }, rear: { legs: 'legs_rear', head: 'head_roar' } },
  },
  // src/zones/desert.js sphinx.build (sPose): the raised foreleg crosses the face, so on 'paws_raise' the paws
  // draw in front of the head
  sphinx: {
    root: 'body',
    layers: [
      { name: 'body', layer: 0, pre: '', rest: 'idle' },
      { name: 'paws', layer: (shown) => (shown === 'paws_raise' ? 3 : 1), attach: ['body', 'shoulder'], pre: 'paws_', rest: 'rest' },
      { name: 'head', layer: 2, attach: ['body', 'neck'], pre: 'head_', rest: 'idle' },
    ],
    poses: { roar: { paws: 'paws_rest', head: 'head_roar' }, crouch: { paws: 'paws_raise' }, slam: { paws: 'paws_slam', head: 'head_roar' } },
  },
  // src/zones/snow.js wyrm.build (yPose)
  wyrm: {
    root: 'body',
    layers: [
      { name: 'body', layer: 0, pre: '', rest: 'idle' },
      { name: 'tail', layer: 1, attach: ['body', 'tail'], pre: 'tail_', rest: 'rest' },
      { name: 'head', layer: 2, attach: ['body', 'neck'], pre: 'head_', rest: 'idle' },
    ],
    poses: { rear: { head: 'head_roar' } },
  },
  // src/zones/rift.js rumble.build (rPose / rSeq): the fists sit at FIST_OFF, the body's fistL / fistR points
  // from its anchor, 10 px lower
  rumble: {
    root: 'body',
    layers: [
      { name: 'body', layer: 0, pre: '', rest: 'idle' },
      { name: 'head', layer: 1, attach: ['body', 'neck'], pre: 'head_', rest: 'idle' },
      { name: 'fistL', layer: 2, offset: [24 - 108, 10], pre: 'fistL_', rest: 'rest' },
      { name: 'fistR', layer: 3, offset: [191 - 108, 10], pre: 'fistR_', rest: 'rest' },
    ],
  },
};

const PHASE = /(_p2|_p3|_glow)$/;
const split = (name) => { const m = name.match(PHASE); return m ? [name.slice(0, -m[1].length), m[1]] : [name, '']; };

/** the anim a layer plays for a move (base + phase suffix): its own version, else its rest (of that phase), else a still */
function resolve(sp, L, base, sfx) {
  const A = sp.anims || {};
  for (const n of [L.pre + base + sfx, L.pre + base, L.pre + L.rest + sfx, L.pre + L.rest]) if (A[n]) return n;
  if (L.frame && sp.frames[L.frame]) return { frame: L.frame };
  return { frame: Object.keys(sp.frames)[0] };
}

/** every pose worth showing: idle, each main-sprite anim with its matching layer anims (and the game's own pairings),
 *  each multi-layer `sequences` move, then every layer anim not seen yet with the rest at their idle */
function buildPoses(meta, rig) {
  const S = meta.sprites, root = S[rig.root], seqs = meta.raw?.sequences || {};
  const used = new Set();
  const pose = (label, base, sfx, over = {}) => {
    const set = {};
    for (const L of rig.layers) {
      set[L.name] = over[L.name] || resolve(S[L.name], L, base, sfx);
      if (typeof set[L.name] === 'string') used.add(set[L.name]);
    }
    return { label, set };
  };
  const out = [];
  const rootAnims = Object.keys(root.anims || {}).filter((n) => !seqs[n]);
  rootAnims.sort((a, b) => (a === 'idle' ? -1 : b === 'idle' ? 1 : 0));
  for (const n of rootAnims) { const [b, s] = split(n); out.push(pose(n, b, s, rig.poses?.[n])); }
  for (const [name, seq] of Object.entries(seqs)) {
    const p = pose(name, 'idle', split(name)[1]);
    for (const st of seq) used.add(st.anim);
    p.seq = seq;
    out.push(p);
  }
  for (const L of rig.layers) {
    for (const n of Object.keys(S[L.name].anims || {})) {
      if (used.has(n)) continue;
      const [, s] = split(n);
      out.push(pose(n, 'idle', s, { [L.name]: n }));
    }
  }
  return out;
}

/** a layered boss, assembled; null if `name` isn't one (or its sheet lacks a layer) */
export function bossPuppet(sheet, name) {
  const rig = RIGS[name];
  if (!rig || !sheet) return null;
  const S = sheet.meta.sprites;
  if (!rig.layers.every((L) => S[L.name])) return null;
  const img = sheet.texture.image;
  const layers = rig.layers.map((L) => ({ L, sp: S[L.name], a: null, i: 0, t: 0, frame: null, flip: false, done: true, off: [0, 0], delay: 0 }));
  const by = Object.fromEntries(layers.map((s) => [s.L.name, s]));
  const ms = (a, i) => (Array.isArray(a.ms) ? a.ms[i] : a.ms) || 150;
  const enter = (s, i) => { s.i = i; s.frame = s.a.frames[i]; s.flip = !!(s.a.flip && s.a.flip[i]); };
  const play = (s, what) => {
    s.delay = 0;
    if (typeof what === 'string' && s.sp.anims[what]) { s.a = s.sp.anims[what]; s.t = 0; s.done = !!s.a.loop; enter(s, 0); return; }
    s.a = null; s.done = true; s.flip = false;
    s.frame = what?.frame && s.sp.frames[what.frame] ? what.frame : s.frame || Object.keys(s.sp.frames)[0];
  };
  // the layer's anchor in art px from the main sprite's anchor (PixelSprite._beforeRender: attach -> offset)
  const place = (s) => {
    const L = s.L;
    if (L.offset) { s.off[0] = L.offset[0]; s.off[1] = L.offset[1]; return; }
    if (!L.attach) return;
    const par = by[L.attach[0]], d = par.sp, p = d.points && d.points[par.frame] && d.points[par.frame][L.attach[1]];
    if (p) { s.off[0] = p[0] - d.anchor[0] + par.off[0]; s.off[1] = p[1] - d.anchor[1] + par.off[1]; } // else keep the last one, like the game
  };
  const order = () => layers.map((s) => [typeof s.L.layer === 'function' ? s.L.layer(s.frame) : s.L.layer, s]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

  // a fixed box around every place any frame of any layer can be (so a canvas never needs to resize)
  const offsets = {};
  const offsetsOf = (L) => {
    if (offsets[L.name]) return offsets[L.name];
    let list = [[0, 0]];
    if (L.offset) list = [L.offset];
    else if (L.attach) {
      const parL = rig.layers.find((x) => x.name === L.attach[0]), d = S[parL.name];
      list = [];
      for (const po of offsetsOf(parL)) for (const fn of Object.keys(d.frames)) {
        const p = d.points && d.points[fn] && d.points[fn][L.attach[1]];
        if (p) list.push([p[0] - d.anchor[0] + po[0], p[1] - d.anchor[1] + po[1]]);
      }
      if (!list.length) list = [[0, 0]];
    }
    return (offsets[L.name] = list);
  };
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const L of rig.layers) {
    const d = S[L.name], [cw, ch] = d.cell;
    for (const [ox, oy] of offsetsOf(L)) {
      bounds[0] = Math.min(bounds[0], ox - d.anchor[0]); bounds[1] = Math.min(bounds[1], oy - d.anchor[1]);
      bounds[2] = Math.max(bounds[2], ox - d.anchor[0] + cw); bounds[3] = Math.max(bounds[3], oy - d.anchor[1] + ch);
    }
  }

  const pup = {
    rig, layers: by, bounds, poses: buildPoses(sheet.meta, rig),
    /** start a pose: every layer on its anim; a sequence starts its steps at their `at` ms */
    pose(p) {
      for (const s of layers) play(s, p.set[s.L.name]);
      for (const st of p.seq || []) {
        const s = by[st.layer];
        if (!s || !s.sp.anims[st.anim]) continue;
        if (st.at > 0) { s.pending = st.anim; s.delay = st.at; s.done = false; } else play(s, st.anim);
      }
      this.update(0);
      return this;
    },
    /** advance by ms (PixelSprite.update: a looping anim wraps, a one-shot holds its last frame) */
    update(dt) {
      for (const s of layers) {
        let step = dt;
        if (s.delay > 0) {
          s.delay -= dt;
          if (s.delay > 0) continue;
          step = -s.delay;
          play(s, s.pending);
          s.pending = null;
        }
        const a = s.a;
        if (!a || (s.done && !a.loop)) continue;
        s.t += step * (s.L.speed || 1);
        let guard = a.frames.length * 4;
        while (s.t >= ms(a, s.i) && guard-- > 0) {
          s.t -= ms(a, s.i);
          if (s.i + 1 < a.frames.length) enter(s, s.i + 1);
          else if (a.loop) enter(s, 0);
          else { s.t = 0; s.done = true; break; }
        }
      }
      for (const s of layers) place(s);
    },
    /** every non-looping layer has finished (an all-looping pose never is) */
    get done() { return layers.every((s) => s.done) && layers.some((s) => s.a && !s.a.loop); },
    get looping() { return layers.every((s) => !s.a || s.a.loop) && !layers.some((s) => s.delay > 0); },
    /** draw the assembled boss, back to front, the main sprite's anchor at canvas (x, y), k canvas px per art px */
    draw(g, x, y, k) {
      for (const s of order()) {
        const d = s.sp, at = d.frames[s.frame];
        if (!at) continue;
        const [cw, ch] = d.cell;
        const ax = s.flip ? cw - d.anchor[0] : d.anchor[0], ox = s.flip ? -s.off[0] : s.off[0];
        const left = x + (ox - ax) * k, top = y + (s.off[1] - d.anchor[1]) * k;
        if (s.flip) {
          g.save(); g.translate(left + cw * k, top); g.scale(-1, 1);
          g.drawImage(img, at[0], at[1], cw, ch, 0, 0, cw * k, ch * k);
          g.restore();
        } else g.drawImage(img, at[0], at[1], cw, ch, left, top, cw * k, ch * k);
      }
    },
  };
  return pup.pose(pup.poses[0]);
}
