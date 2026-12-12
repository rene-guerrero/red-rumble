import * as THREE from 'three';
import { contactShadow, castShadow } from './shadows.js';
import { DAY } from './daytime.js';

// ---------------------------------------------------------------------------
// Shared helpers (used by the world, the zones and the enemies)
// ---------------------------------------------------------------------------
let _gradient = null;
export function toonGradient() {
  if (_gradient) return _gradient;
  const data = new Uint8Array([70, 150, 210, 255]);
  _gradient = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  _gradient.minFilter = THREE.NearestFilter;
  _gradient.magFilter = THREE.NearestFilter;
  _gradient.needsUpdate = true;
  return _gradient;
}

export function toonMat(color, extra = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...extra });
}

/** the pixel contact shadow under the feet (src/shadows.js) */
export function blobShadow(size = 2) {
  return contactShadow(size);
}

// ---------------------------------------------------------------------------
// Expressions. The hero is a pixel sprite with two dark eyes, NO eyebrows and no drawn
// mouth: an expression is an eye patch drawn over the face that only changes the shape
// of the eyes (see eyeTable in art/hero.px.js). `eyes` describes that shape; the keys
// of this table are the valid expression names.
// ---------------------------------------------------------------------------
export const EXPRESSIONS = {
  neutral:    { eyes: 'tall' },    // | |
  happy:      { eyes: 'arc' },     // ^ ^
  angry:      { eyes: 'wedge-in' },  // wedges, low towards the nose
  determined: { eyes: 'squash' },  // shorter
  surprised:  { eyes: 'dot' },     // shrunk to dots
  sad:        { eyes: 'wedge-out' }, // wedges, drooping outwards
  hurt:       { eyes: 'squeeze' }, // > <
};

// ---------------------------------------------------------------------------
// Sprite atlas (public/sprites/hero.png + hero.json, built by art/build-hero.mjs)
// ---------------------------------------------------------------------------
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const ATLAS = { img: null, meta: null, gear: null, ready: false };
/** Gear the hero can wear, in the order the overlays are drawn (bit i of the hero's gear mask). */
export const GEAR_IDS = ['plate', 'furscarf', 'pauldrons']; // the cloak art is still in the atlas but no longer used
let _atlasPromise = null;
/** Resolves once the hero sprite sheet is loaded (the hero is invisible until then). */
export function loadHeroSprites() {
  if (_atlasPromise) return _atlasPromise;
  _atlasPromise = (async () => {
    const meta = await (await fetch(`${BASE}sprites/hero.json`)).json();
    const img = new Image();
    img.src = `${BASE}sprites/${meta.image}`;
    // the gear overlays load alongside; without them he is simply drawn bare
    const gearLoad = (async () => {
      const g = await (await fetch(`${BASE}sprites/hero-gear.json`)).json();
      g.img = new Image();
      g.img.src = `${BASE}sprites/${g.image}`;
      await g.img.decode();
      return g;
    })().catch((e) => { console.warn('hero gear sprites failed to load', e); return null; });
    await img.decode();
    ATLAS.gear = await gearLoad;
    // total length and impact time of every animation, in seconds
    for (const a of Object.values(meta.anims)) {
      a.total = a.ms.reduce((s, v) => s + v, 0) / 1000;
      a.impactAt = a.impact === undefined ? -1 : a.ms.slice(0, a.impact).reduce((s, v) => s + v, 0) / 1000;
      // bow moves: the moment the arrow leaves the string (the same moment as impactAt)
      a.releaseAt = a.release === undefined ? -1 : a.ms.slice(0, a.release).reduce((s, v) => s + v, 0) / 1000;
    }
    ATLAS.img = img;
    ATLAS.meta = meta;
    ATLAS.ready = true;
    return ATLAS;
  })().catch((e) => { console.error('hero sprites failed to load', e); });
  return _atlasPromise;
}

// timings the gameplay relies on are also kept here, so they hold before the sheet has loaded
const IMPACT = { slash: 0.09, thrust: 0.1, overhead: 0.15, spin: 0.13 };
const DURATION = { slash: 0.31, thrust: 0.35, overhead: 0.51, spin: 0.31, parry: 0.25 };
// The own moves of the two-handed weapons (art/hero.px.js, META.anims): [seconds to the impact /
// release (-1 = none), length, held]. A held move stays in its last frame (bow_aim keeps looping)
// until the next action or stopAction(). The sheet's own timings replace these once it has loaded.
export const TWO_HANDED_MOVES = {
  spear_thrust: [0.11, 0.38], spear_vault: [0.38, 0.71], spear_spin: [0.2, 0.53], spear_brace: [-1, 0.53, true], spear_skewer: [0.4, 0.81],
  bow_draw: [-1, 0.36, true], bow_aim: [-1, 0.52, true], bow_release: [0.05, 0.41], bow_quick: [0.15, 0.37], bow_volley: [0.3, 0.6],
};
// celebrate: dip, jump (only the weapon arm pumps), three times, then a held cheer
const CHEER = { dip: 0.11, air: 0.3, jumps: 3, height: 0.42 };

// K.O.: seconds until he lies on the ground (the sheet's own timings replace it once loaded), how far
// he is thrown back, and the frame sets used by the directions that have no K.O. drawing
const KO = { down: 0.6, back: 0.5 };
const KO_FALLBACK = { NE: 'E', NW: 'W' };

const CELL_W = 48, CELL_H = 40;         // one body frame
const PAD = 8;                          // room around it for long weapons
const CV_W = CELL_W + PAD * 2, CV_H = CELL_H + PAD * 2;
const ANCHOR_X = 23.5, ANCHOR_Y = 39;   // the soles, in frame pixels; nothing is drawn below this line
// the lowest drawn row of a weapon sprite (pixels from its top), read once from the atlas
const W_BOTTOM = new Map();
function weaponBottom(wf) {
  const k = `${wf.x},${wf.y}`;
  if (W_BOTTOM.has(k)) return W_BOTTOM.get(k);
  const c = document.createElement('canvas'); c.width = wf.w; c.height = wf.h;
  const cg = c.getContext('2d'); cg.drawImage(ATLAS.img, wf.x, wf.y, wf.w, wf.h, 0, 0, wf.w, wf.h);
  const d = cg.getImageData(0, 0, wf.w, wf.h).data;
  let b = 0;
  for (let y = wf.h - 1; y >= 0 && !b; y--) for (let x = 0; x < wf.w; x++) if (d[(y * wf.w + x) * 4 + 3]) { b = y + 1; break; }
  W_BOTTOM.set(k, b);
  return b;
}
const BODY_PX = 32;                     // hair tip to the soles
const HEIGHT = 2.2;                     // world units for those pixels
// facing the camera, then turning to his left.
const TURN = ['S', 'E', 'NE', 'N', 'NW', 'W'];
// [frame set, mirrored, face patches]. The weapon stays in his LEFT hand, so W and NW are not E and NE
// mirrored: they have their own frames (drawn facing right, weapon arm nearest the camera) that are mirrored here.
const DRAWN = {
  S: ['S', false, 'S'], E: ['E', false, 'E'], NE: ['NE', false, 'NE'], N: ['N', false, 'N'],
  NW: ['NW', true, 'NE'], W: ['W', true, 'E'],
};
// empty-handed (e.g. at home), the left-facing views are simply the right-facing ones mirrored
const DRAWN_BARE = { ...DRAWN, NW: ['NE', true, 'NE'], W: ['E', true, 'E'] };
// zone borders in degrees away from "facing the camera": front | side | back three-quarter | back
const ZONES = [45, 100, 158];
const DEG = Math.PI / 180;
const wrapPi = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

const _pos = new THREE.Vector3(), _scl = new THREE.Vector3(), _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

// ---------------------------------------------------------------------------
// The hero: a pixel-art sprite on a billboard. root sits on the ground and he
// faces local +Z; which drawing is shown (front / back / side) follows that
// facing relative to whatever camera renders him.
// ---------------------------------------------------------------------------
export class Hero {
  constructor() {
    this.root = new THREE.Group();
    this.body = new THREE.Group(); // hops / dodges / flinches; the sprite hangs off it
    this.root.add(this.body);
    this.height = HEIGHT;
    this.reach = 2.4;              // kept for the old prototype (unused)

    this.shadow = blobShadow(1.8);
    this.root.add(this.shadow);

    // the visible frame is composed on a small canvas: body frame + eye patch + hit flash
    this.canvas = document.createElement('canvas');
    this.canvas.width = CV_W;
    this.canvas.height = CV_H;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.magFilter = this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false,
      // drawn a hair in front of whatever shares his depth, so the floor can never bite into his feet
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
    });
    this.material.color = DAY.hero; // time-of-day tint (shared colour, kept bright enough to read at night)
    this.bodyMat = this.material;

    const px = HEIGHT / BODY_PX;
    this.pixelSize = px;
    const geo = new THREE.PlaneGeometry(CV_W * px, CV_H * px);
    // the soles sit exactly on the origin: the billboard pivots (and leans) about them
    geo.translate((CV_W / 2 - (ANCHOR_X + PAD)) * px, (ANCHOR_Y + PAD - CV_H / 2) * px, 0);
    this.sprite = new THREE.Mesh(geo, this.material);
    this.sprite.frustumCulled = false;
    this.sprite.matrixAutoUpdate = false;
    this.sprite.matrixWorldAutoUpdate = false;
    this.sprite.onBeforeRender = (renderer, scene, camera) => this._face(camera);
    this.body.add(this.sprite);
    // his silhouette on the ground, leaning away from the sun
    this.castShadow = castShadow(this.sprite, { map: { value: this.texture }, anchor: (out) => { const e = this.sprite.matrixWorld.elements; out.set(e[12], e[13] - 0.01, e[14]); }, ground: 0 });
    this.root.add(this.castShadow);

    /** 1 = normal size; the sprite is scaled around the feet */
    this.spriteScale = 1;
    /** how far the billboard leans back towards a camera that looks down (0 = upright) */
    this.tilt = 0.5;
    /** 'S' | 'E' | 'NE' | 'N' | 'NW' | 'W' to force a drawing, null = follow the facing */
    this.dirOverride = null;
    this.dir = 'S';

    // state
    this.time = 0;
    this.baseExpr = 'neutral';
    this.tempExpr = null;
    this.tempTimer = 0;
    this.blinkTimer = 2.5;
    this.blinkT = 0;
    this.talking = false;
    this.lookOverride = null;
    this.move = 0;
    this.weaponId = 'sword';
    this.gearMask = 0;       // bit i = GEAR_IDS[i] is worn
    this.loco = 'idle';
    this.locoT = 0;
    this.act = null;
    this._act = { kind: '', anim: '', t: 0, impactAt: 0, dur: 0, cb: null, impacted: false, startDir: 0, hold: false };
    this.slashSide = 1;
    this.charge = 0;
    this.guarding = false;
    this.sitting = false;
    this.wounded = false;    // low HP: the "wounded" idle (set by src/lowhp.js)
    this.dodgeT = -1;
    this.dodgeDir = 1;
    this.hurtTimer = 0;
    this.flashTimer = 0;
    this.celebrateTimer = 0;
    this.celebrateT = 0;
    this.koT = -1;           // seconds into the K.O. sequence, -1 = not knocked out
    this._ko = null;         // { promise, resolve } of the running K.O.
    this.frame = 'idle_0';   // current frame name without the direction prefix
    this.frameDir = null;    // direction forced by the animation (spin)
    this._drawn = '';

    loadHeroSprites();
  }

  // ---- public API --------------------------------------------------------
  setExpression(name, hold = 0) {
    if (!EXPRESSIONS[name]) return;
    if (hold > 0) {
      this.tempExpr = name;
      this.tempTimer = hold;
    } else {
      this.baseExpr = name;
      this.tempExpr = null;
    }
  }

  /** 'sword' | 'axe' | 'bow' | 'katana' | 'spear' | null (empty hands). The weapon is its own layer. */
  setWeapon(id) {
    this.weaponId = id || null;
  }

  /**
   * Show exactly these pieces of gear on him: any of GEAR_IDS ('plate' | 'furscarf' | 'pauldrons').
   * Unknown ids are ignored; setGear([]) or setGear() takes everything off.
   */
  setGear(ids) {
    let mask = 0;
    if (ids) for (const id of ids) { const i = GEAR_IDS.indexOf(id); if (i >= 0) mask |= 1 << i; }
    this.gearMask = mask;
  }

  /** The gear he wears now, as a new array of ids. */
  getGear() {
    return GEAR_IDS.filter((_, i) => this.gearMask & (1 << i));
  }

  /**
   * kind: 'slash' | 'thrust' | 'overhead' | 'spin', or one of the two-handed moves (TWO_HANDED_MOVES):
   * 'spear_thrust' | 'spear_vault' | 'spear_spin' | 'spear_brace' | 'spear_skewer' |
   * 'bow_draw' | 'bow_aim' | 'bow_release' | 'bow_quick' | 'bow_volley'.
   * onImpact fires once, on the impact frame (bow: when the arrow leaves the string).
   * Returns true if started (false while an earlier attack has not landed yet).
   */
  attack(kind = 'slash', target = null, onImpact = null) {
    this._clearKo();
    if (this.act && this.act.impactAt >= 0 && !this.act.impacted) return false;
    const two = TWO_HANDED_MOVES[kind];
    if (two) {
      const a = ATLAS.ready ? ATLAS.meta.anims[kind] : null;
      this._start(kind, kind, a ? a.impactAt : two[0], a ? a.total : two[1], onImpact);
      this.act.hold = a ? !!a.hold : !!two[2];
      this.charge = 0;
      if (two[0] >= 0 && (!this.tempExpr || this.tempExpr === 'determined' || this.tempExpr === 'angry')) this.setExpression('angry', 0.45);
      return true;
    }
    let anim = kind;
    if (kind !== 'thrust' && kind !== 'overhead' && kind !== 'spin') {
      kind = 'slash';
      anim = this.slashSide > 0 ? 'slashF' : 'slashB';
      this.slashSide = -this.slashSide;
    }
    this._start(kind, anim, IMPACT[kind], DURATION[kind], onImpact);
    this.charge = 0;
    if (!this.tempExpr || this.tempExpr === 'determined' || this.tempExpr === 'angry') this.setExpression('angry', 0.45);
    return true;
  }

  /** Ends a held move (spear_brace, bow_draw, bow_aim): back to idle. Other actions end by themselves. */
  stopAction() {
    if (this.act && this.act.hold) this.act = null;
  }

  /** old name: a quick slash */
  punch(target = null, onImpact = null) {
    return this.attack('slash', target, onImpact);
  }

  /** a pulsing pixel outline round him and his weapon (CSS colour), e.g. a charged signature move; null = off */
  setGlow(color) {
    this.glow = color || null;
  }

  /** 0 = none … 1 = fully wound up (trembling) */
  setCharge(k) {
    this.charge = k > 1 ? 1 : k > 0 ? k : 0;
  }

  guard(on) {
    if (on) { this._clearKo(); this.stopAction(); } // guard(false) is only "stop guarding": it leaves him lying there
    this.guarding = !!on;
  }

  /** Sits down (the title screen's house: he is lifted onto the seat by whoever places him) until sit(false) or reset(). */
  sit(on = true) {
    this.sitting = !!on;
  }

  parry() {
    this._clearKo();
    if (this.act && this.act.impactAt >= 0 && !this.act.impacted) return;
    this._start('parry', 'parry', -1, DURATION.parry, null);
  }

  /** dir: -1 = towards local -X, +1 = towards local +X. Only the body moves, the root stays. */
  dodge(dir = 1) {
    this._clearKo();
    this.stopAction();
    this.dodgeDir = dir < 0 ? -1 : 1;
    this.dodgeT = 0;
  }

  hurt() {
    this.stopAction(); // a hit breaks his aim / his brace
    this.hurtTimer = 0.35;
    this.flashTimer = 0.15;
    this.setExpression('hurt', 0.6);
  }

  /** Three jumps pumping the weapon arm, then the cheer pose is held until `duration` is over. */
  celebrate(duration = 1.6) {
    this._clearKo();
    this.stopAction();
    duration = Math.max(duration, CHEER.jumps * (CHEER.dip + CHEER.air) + CHEER.dip + 0.2);
    this.celebrateTimer = duration;
    this.celebrateT = 0;
    this.setExpression('happy', duration);
  }

  /**
   * Defeat: hit, thrown back, slam, bounce, then he stays on the ground (x eyes, stars) and the weapon
   * sticks in the ground beside him, until reset() or the next attack / guard / dodge / celebrate.
   * Returns a Promise that resolves when he is down (also if the K.O. is cleared before that).
   */
  ko() {
    if (this._ko) return this._ko.promise;
    this.act = null;
    this.guarding = false;
    this.charge = 0;
    this.dodgeT = -1;
    this.hurtTimer = 0;
    this.celebrateTimer = 0;
    this.flashTimer = 0.15;
    this.setExpression('hurt', 0.4);
    this.koT = 0;
    const ko = { promise: null, resolve: null, timer: 0 };
    ko.promise = new Promise((res) => { ko.resolve = res; });
    // update() resolves it; the timer only covers a caller that stops updating him
    ko.timer = setTimeout(() => ko.resolve(), (KO.down + 1) * 1000);
    this._ko = ko;
    return ko.promise;
  }

  /** Back on his feet: idle, weapon in hand, normal eyes. */
  reset() {
    this._clearKo();
    this.act = null;
    this.guarding = false;
    this.sitting = false;
    this.charge = 0;
    this.dodgeT = -1;
    this.hurtTimer = 0;
    this.flashTimer = 0;
    this.celebrateTimer = 0;
    this.baseExpr = 'neutral';
    this.tempExpr = null;
    this.loco = 'idle';
    this.locoT = 0;
    this.frame = 'idle_0';
    this.frameDir = null;
    this.body.position.set(0, 0, 0);
  }

  _clearKo() {
    if (this.koT < 0) return;
    this.koT = -1;
    this.hurtTimer = 0;
    if (this.tempExpr === 'hurt') this.tempExpr = null;
    const ko = this._ko;
    this._ko = null;
    if (ko) { clearTimeout(ko.timer); ko.resolve(); }
  }

  /** kept for the API; the sprite's eyes do not move */
  lookAt(dir) {
    this.lookOverride = dir ? dir.clone() : null;
  }

  _start(kind, anim, impactAt, dur, cb) {
    const a = this._act;
    a.kind = kind;
    a.anim = anim;
    a.t = 0;
    a.impactAt = impactAt;
    a.dur = dur;
    a.cb = cb;
    a.impacted = false;
    a.hold = false;
    a.startDir = Math.max(0, TURN.indexOf(this.dir));
    this.act = a;
  }

  // ---- per-frame ---------------------------------------------------------
  update(dt, move = 0) {
    this.time += dt;
    const t = this.time;
    this.move += (move - this.move) * (1 - Math.exp(-12 * dt));
    const anims = ATLAS.ready ? ATLAS.meta.anims : null;

    if (this.tempExpr) {
      this.tempTimer -= dt;
      if (this.tempTimer <= 0) this.tempExpr = null;
    }
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) { this.blinkT = 0.12; this.blinkTimer = 2 + Math.random() * 3.5; }
    if (this.blinkT > 0) this.blinkT -= dt;

    let frame = this.frame, frameDir = null;
    let offX = 0, offY = 0, offZ = 0;
    this.animFace = null; // an animation's own expression (META.anims[x].face), set below while it plays

    // ---- current action: attack / parry ----
    const act = this.act;
    if (act) {
      act.t += dt;
      if (!act.impacted && act.impactAt >= 0 && act.t >= act.impactAt) {
        act.impacted = true;
        const cb = act.cb;
        act.cb = null;
        if (cb) cb(this);
      }
      if (act.t >= act.dur && !act.hold) this.act = null;
    }

    if (this.celebrateTimer > 0) { this.celebrateTimer -= dt; this.celebrateT += dt; }
    const hurting = this.hurtTimer > 0 && this.koT < 0;
    const dodging = this.dodgeT >= 0 && this.koT < 0;

    if (this.koT >= 0) {
      // ---- K.O.: played once, then the last frames loop while he stays down ----
      this.koT += dt;
      const a = anims && anims.ko;
      let down = KO.down;
      if (a) {
        const from = a.loopFrom === undefined ? a.frames.length - 1 : a.loopFrom;
        let ms = this.koT * 1000, i = 0;
        down = 0;
        for (let j = 0; j < from; j++) down += a.ms[j] / 1000;
        while (i < from && ms >= a.ms[i]) ms -= a.ms[i++];
        if (i >= from) {
          let loop = 0;
          for (let j = from; j < a.frames.length; j++) loop += a.ms[j];
          ms = loop > 0 ? ms % loop : 0;
          while (i < a.frames.length - 1 && ms >= a.ms[i]) ms -= a.ms[i++];
        }
        frame = a.frames[i];
      } else frame = 'hurt_0';
      // thrown back while he is in the air, then he stays where he landed
      const u = Math.min(1, this.koT / (down * 0.6));
      offZ = -KO.back * (1 - (1 - u) ** 2);
      if (this._ko && this.koT >= down) { clearTimeout(this._ko.timer); this._ko.resolve(); }
    } else if (this.act) {
      const a = anims && anims[act.anim];
      if (a) {
        const i = frameAt(a, act.t * 1000, !!a.loop);
        frame = a.frames[Math.min(i, a.frames.length - 1)];
        // spin: the same pose seen from every side in turn, starting where he faces now
        // (turn: [from, to) = only those frames turn, e.g. between a wind-up and a recover frame)
        if (a.turn === true) frameDir = TURN[(act.startDir + Math.floor((act.t * 1000) / a.ms[0])) % TURN.length];
        else if (a.turn && i >= a.turn[0] && i < a.turn[1]) frameDir = TURN[(act.startDir + i - a.turn[0]) % TURN.length];
        const own = !!TWO_HANDED_MOVES[act.anim];
        // with the bow the one-handed attacks are one move: draw, then loose on the impact frame
        if (this.weaponId === 'bow' && act.kind !== 'parry' && !own) { frame = act.impacted ? 'thrust_1' : 'thrust_0'; frameDir = null; }
        // a little lunge towards the target on the hit frames
        const lunge = a.lunge === undefined ? 0.18 : a.lunge;
        if (act.kind !== 'spin' && act.kind !== 'parry' && act.impacted) offZ = lunge * Math.max(0, 1 - (act.t - act.impactAt) / 0.2);
        // air: [from, to) frames he is off the ground (the spear vault): lifted on an arc, carried forward
        if (a.air) {
          let t0 = 0, t1 = 0;
          for (let j = 0; j < a.air[1]; j++) { if (j < a.air[0]) t0 += a.ms[j]; t1 += a.ms[j]; }
          const k = (act.t * 1000 - t0) / (t1 - t0);
          if (k > 0 && k < 1) { offY = 4 * k * (1 - k) * (a.height || 0.6); offZ = lunge * k; }
        }
      }
    } else if (hurting) {
      frame = 'hurt_0';
    } else if (dodging) {
      frame = 'dodge_0';
    } else if (this.celebrateTimer > 0) {
      const h = anims && anims.happy;
      const dip = h ? h.ms[0] / 1000 : CHEER.dip, air = h ? h.ms[1] / 1000 : CHEER.air;
      const jumps = (h && h.jumps) || CHEER.jumps;
      const n = Math.floor(this.celebrateT / (dip + air));
      const u = this.celebrateT - n * (dip + air);
      if (n < jumps && u >= dip) {
        frame = 'happy_1';
        const k = (u - dip) / air;
        offY = 4 * k * (1 - k) * CHEER.height;
      } else if (n < jumps || (n === jumps && u < dip)) frame = 'happy_0'; // dip before a jump / landing
      else frame = (h && h.hold) || 'happy_2';
    } else if (this.guarding) {
      frame = 'guard_0';
    } else if (this.charge > 0.02) {
      const k = this.charge;
      if (k < 0.3) frame = 'charge_0';
      else if (k < 0.97) frame = 'charge_1';
      else {
        frame = Math.floor(t / 0.06) % 2 ? 'charge_2' : 'charge_1';
        offX = (Math.floor(t / 0.045) % 2 ? 1 : -1) * 0.02; // trembling
      }
    } else if (this.sitting) {
      const a = anims && anims.sit;
      frame = a ? a.frames[frameAt(a, t * 1000, true)] : 'idle_0';
    } else {
      const loco = this.move > 0.6 ? 'run' : this.move > 0.06 ? 'walk' : 'idle';
      if (loco !== this.loco) { this.loco = loco; this.locoT = 0; }
      this.locoT += dt * (loco === 'idle' && this.talking ? 3 : loco === 'walk' ? 0.7 + this.move : 1);
      // low HP (src/lowhp.js): standing still he shows the "wounded" idle, when the sheet has one
      const a = anims && ((loco === 'idle' && this.wounded && anims.wounded) || anims[loco]);
      frame = a ? a.frames[frameAt(a, this.locoT * 1000, true)] : loco + '_0';
      if (a && a.face) this.animFace = a.face; // wounded: the hurt face (the sheet only hints it)
    }

    // ---- body offsets: dodge, hurt ----
    if (dodging) {
      this.dodgeT += dt;
      const u = this.dodgeT / 0.4;
      if (u >= 1) this.dodgeT = -1;
      else {
        const out = u < 0.28 ? 1 - (1 - u / 0.28) ** 2 : u < 0.55 ? 1 : 1 - smooth((u - 0.55) / 0.45);
        offX += this.dodgeDir * 0.95 * out;
        offY += Math.sin(Math.min(1, u / 0.3) * Math.PI) * 0.22 + (u > 0.55 ? Math.sin(((u - 0.55) / 0.45) * Math.PI) * 0.12 : 0);
      }
    }
    if (hurting) {
      this.hurtTimer -= dt;
      const k = Math.max(0, this.hurtTimer / 0.35);
      offX += Math.sin(t * 80) * 0.05 * k;
      offZ -= 0.22 * k;
    }
    if (this.flashTimer > 0) this.flashTimer -= dt;

    this.frame = frame;
    this.frameDir = frameDir;
    this.body.position.set(offX, offY, offZ);

    // shadow follows the body
    const ss = 1 - offY * 0.6;
    this.shadow.scale.set(ss, ss, ss);
    this.shadow.position.x = offX;
    this.shadow.position.z = offZ;
    this.shadow.material.opacity = 0.9 - offY;
    this.shadow.userData.lift = offY; // it slides away from the sun with the silhouette (src/shadows.js)
  }

  // Called right before the sprite is drawn, with the camera that draws it:
  // turn the billboard to that camera, pick the drawing for his facing, repaint if needed.
  _face(camera) {
    const sp = this.sprite;
    this.body.updateWorldMatrix(true, false);
    const m = this.body.matrixWorld.elements, c = camera.matrixWorld.elements;
    _pos.set(m[12], m[13], m[14]);
    const dx = c[12] - _pos.x, dy = c[13] - _pos.y, dz = c[14] - _pos.z;
    const camYaw = Math.atan2(dx, dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    _euler.set(Math.max(0, pitch) * this.tilt, camYaw, 0);
    _quat.setFromEuler(_euler);
    const s = Math.hypot(m[0], m[1], m[2]) * this.spriteScale;
    _pos.y += 0.01;
    sp.matrixWorld.compose(_pos, _quat, _scl.set(s, s, s));

    // which way is he facing, seen from this camera? (0 = towards it)
    let dir = this.dirOverride || this.viewDir; // viewDir: picked by the battle camera's turn
    if (!dir) {
      const rel = wrapPi(Math.atan2(m[8], m[10]) - camYaw) / DEG;
      const a = Math.abs(rel);
      // a little hysteresis so he does not flicker between two drawings
      const cur = this.dir === 'S' ? 0 : this.dir === 'N' ? 3 : this.dir.length === 2 ? 2 : 1;
      let zone = 0;
      while (zone < 3 && a > ZONES[zone] + (cur <= zone ? 7 : -7)) zone++;
      dir = zone === 0 ? 'S' : zone === 3 ? 'N' : zone === 1 ? (rel > 0 ? 'E' : 'W') : rel > 0 ? 'NE' : 'NW';
      // in battle the camera never sees him from the front: the side drawing stands in for it
      if (this.noFront && dir === 'S') dir = rel > 0 ? 'E' : 'W';
    }
    // in battle he always faces the enemies' side: never a left-facing drawing
    if (this.noLeft) dir = dir === 'W' ? 'E' : dir === 'NW' ? 'NE' : dir;
    this.dir = dir;
    this._paint(this.frameDir || dir);
  }

  _paint(dir) {
    if (!ATLAS.ready) return;
    const meta = ATLAS.meta;
    const table = this.weaponId ? DRAWN : DRAWN_BARE;
    let [d, flip, fd] = table[dir] || table.S;
    // a frame that is not drawn for this direction (K.O. in the back three-quarter views) borrows the nearest one
    if (!meta.frames[`${d}_${this.frame}`] && KO_FALLBACK[dir] && meta.frames[`${DRAWN[KO_FALLBACK[dir]][0]}_${this.frame}`]) [d, flip, fd] = DRAWN[KO_FALLBACK[dir]];
    // two-handed weapons have their own drawing of most frames: both hands on the spear / the bow
    const two = meta.two && meta.two[this.weaponId];
    const fr = (two && two[this.frame]) || this.frame;
    let name = `${d}_${fr}`;
    if (!meta.frames[name] && fr !== this.frame) name = `${d}_${this.frame}`;
    if (!meta.frames[name] && two && two.idle_0) name = `${d}_${two.idle_0}`;
    if (!meta.frames[name]) name = `${d}_idle_0`;
    const f = meta.frames[name];
    let expr = this.tempExpr || this.animFace || this.baseExpr;
    if (expr === 'neutral' && this.blinkT > 0) expr = 'blink';
    const face = f.face && expr !== 'neutral' ? meta.frames[`face_${fd}_${expr}`] : null;
    const flash = this.flashTimer > 0 ? Math.ceil((this.flashTimer / 0.15) * 3) : 0;
    // weapon layer: which sprite, at the hand position stored with the frame
    let wid = this.weaponId;
    // the bow's own frames say which bow they show: arrow on the string, half drawn, drawn, loosed
    if (wid === 'bow' && f.wv) wid = f.wv;
    else if (wid === 'bow' && this.frame === 'thrust_0') wid = 'bowdrawn';
    const w = f.wp;
    // side views carry the weapon forward at 45 degrees; a bow tilted like that lies across the
    // legs, so it is held upright at arm's length instead (arrow direction = the way he faces)
    const bowUp = !!w && wid === 'bow' && !f.wv && w[2] === 45 && (d === 'E' || d === 'W');
    let wa = bowUp ? 0 : w && w[2];
    const wx = w ? w[0] + (bowUp ? 5 : 0) : 0;
    let wf = wid && w ? meta.frames[`weapon_${wid}_${wa}`] : null;
    // w[4]: the weapon stands in the ground; each one sinks in by its own depth
    let wy = w ? w[1] + (w[4] && meta.weapon.plant ? meta.weapon.plant[wid] || 0 : 0) : 0;
    // wounded idle: the weapon hangs point down; a long one (spear, axe, katana) would sink into the ground,
    // so it stays in his hand but is held level and low instead (the same side it was pointing to)
    if (wf && this.frame.startsWith('wounded') && wy - meta.weapon.hand + weaponBottom(wf) > ANCHOR_Y + 1) {
      const level = wa > 180 && wa < 270 ? 180 : 0;
      const lf = meta.frames[`weapon_${wid}_${level}`];
      if (lf) { wa = level; wf = lf; }
      // still in the ground (the axe: its head hangs under the shaft): lift it so the head rests on the ground
      wy = Math.min(wy, ANCHOR_Y + meta.weapon.hand - weaponBottom(wf));
    }
    const gear = ATLAS.gear ? this.gearMask : 0;
    // glow (setGlow): a 1px outline round him, blinking between its colour and white 4 times a second
    const glow = this.glow ? (Math.floor(this.time * 4) % 2 ? '#fffaf0' : this.glow) : '';
    const key = `${name}|${flip}|${face ? expr : ''}|${flash}|${wf ? wid + wa + ':' + wy : ''}|${gear}|${glow}`;
    if (key === this._drawn) return;
    this._drawn = key;

    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, CV_W, CV_H);
    g.save();
    // nothing is ever drawn below the soles, whatever the weapon or the pose
    g.beginPath();
    g.rect(0, 0, CV_W, ANCHOR_Y + PAD);
    g.clip();
    if (flip) g.setTransform(-1, 0, 0, 1, PAD + CELL_W - 1, PAD); // mirror around the anchor column
    else g.setTransform(1, 0, 0, 1, PAD, PAD);
    const hand = meta.weapon.hand;
    const drawW = () => g.drawImage(ATLAS.img, wf.x, wf.y, wf.w, wf.h, wx - hand, wy - hand, wf.w, wf.h);
    if (wf && w[3]) drawW();
    g.drawImage(ATLAS.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    if (face) g.drawImage(ATLAS.img, face.x, face.y, face.w, face.h, f.face[0], f.face[1], face.w, face.h);
    // gear: each piece has an overlay for this very frame (already cut where the body covers it)
    for (let i = 0; gear >> i; i++) {
      if (!(gear & (1 << i))) continue;
      const at = ATLAS.gear.frames[GEAR_IDS[i]][name];
      if (at) g.drawImage(ATLAS.gear.img, at[0], at[1], CELL_W, CELL_H, 0, 0, CELL_W, CELL_H);
    }
    if (wf && !w[3]) {
      drawW();
      g.fillStyle = meta.weapon.skin; // the hand closes over the grip
      g.fillRect(w[0], wy - (w[4] && meta.weapon.plant ? meta.weapon.plant[wid] || 0 : 0), 2, 2); // (follows a lifted weapon)
      if (f.h2) g.fillRect(f.h2[0], f.h2[1], 2, 2); // and so does the second hand of a two-handed grip
    }
    if (glow) {
      // his whole silhouette (weapon included) in the glow colour, stamped 1px out in 4 directions behind him
      const o = this._glowCv || (this._glowCv = Object.assign(document.createElement('canvas'), { width: CV_W, height: CV_H }));
      const og = o.getContext('2d');
      og.globalCompositeOperation = 'copy';
      og.drawImage(this.canvas, 0, 0);
      og.globalCompositeOperation = 'source-in';
      og.fillStyle = glow;
      og.fillRect(0, 0, CV_W, CV_H);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'destination-over';
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.drawImage(o, dx, dy);
      g.globalCompositeOperation = 'source-over';
    }
    if (flash) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = flash / 3;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, CV_W, CV_H);
    }
    g.restore();
    this.texture.needsUpdate = true;
  }
}

const smooth = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

// index of the frame shown `ms` into an animation
function frameAt(a, ms, loop) {
  const n = a.frames.length;
  let total = 0;
  for (let i = 0; i < n; i++) total += a.ms[i];
  if (total <= 0) return 0;
  if (loop) ms %= total;
  for (let i = 0; i < n; i++) {
    ms -= a.ms[i];
    if (ms < 0) return i;
  }
  return n - 1;
}

// old name, kept so existing code keeps loading
export { Hero as RedBall };
