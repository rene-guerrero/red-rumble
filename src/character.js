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
const ATLAS = { img: null, meta: null, ready: false };
let _atlasPromise = null;
/** Resolves once the hero sprite sheet is loaded (the hero is invisible until then). */
export function loadHeroSprites() {
  if (_atlasPromise) return _atlasPromise;
  _atlasPromise = (async () => {
    const meta = await (await fetch(`${BASE}sprites/hero.json`)).json();
    const img = new Image();
    img.src = `${BASE}sprites/${meta.image}`;
    await img.decode();
    // total length and impact time of every animation, in seconds
    for (const a of Object.values(meta.anims)) {
      a.total = a.ms.reduce((s, v) => s + v, 0) / 1000;
      a.impactAt = a.impact === undefined ? -1 : a.ms.slice(0, a.impact).reduce((s, v) => s + v, 0) / 1000;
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
    this.loco = 'idle';
    this.locoT = 0;
    this.act = null;
    this._act = { kind: '', anim: '', t: 0, impactAt: 0, dur: 0, cb: null, impacted: false, startDir: 0 };
    this.slashSide = 1;
    this.charge = 0;
    this.guarding = false;
    this.sitting = false;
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
   * kind: 'slash' | 'thrust' | 'overhead' | 'spin'. onImpact fires once, on the impact frame.
   * Returns true if started (false while an earlier attack has not landed yet).
   */
  attack(kind = 'slash', target = null, onImpact = null) {
    this._clearKo();
    if (this.act && this.act.impactAt >= 0 && !this.act.impacted) return false;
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

  /** old name: a quick slash */
  punch(target = null, onImpact = null) {
    return this.attack('slash', target, onImpact);
  }

  /** 0 = none … 1 = fully wound up (trembling) */
  setCharge(k) {
    this.charge = k > 1 ? 1 : k > 0 ? k : 0;
  }

  guard(on) {
    if (on) this._clearKo(); // guard(false) is only "stop guarding": it leaves him lying there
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
    this.dodgeDir = dir < 0 ? -1 : 1;
    this.dodgeT = 0;
  }

  hurt() {
    this.hurtTimer = 0.35;
    this.flashTimer = 0.15;
    this.setExpression('hurt', 0.6);
  }

  /** Three jumps pumping the weapon arm, then the cheer pose is held until `duration` is over. */
  celebrate(duration = 1.6) {
    this._clearKo();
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
      if (act.t >= act.dur) this.act = null;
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
        const i = frameAt(a, act.t * 1000, false);
        frame = a.frames[Math.min(i, a.frames.length - 1)];
        // spin: the same pose seen from every side in turn, starting where he faces now
        if (a.turn) frameDir = TURN[(act.startDir + Math.floor((act.t * 1000) / a.ms[0])) % TURN.length];
        // the bow has one move: draw, then loose on the impact frame
        if (this.weaponId === 'bow' && act.kind !== 'parry') { frame = act.impacted ? 'thrust_1' : 'thrust_0'; frameDir = null; }
        // a little lunge towards the target on the hit frames
        if (act.kind !== 'spin' && act.kind !== 'parry' && act.impacted) offZ = 0.18 * Math.max(0, 1 - (act.t - act.impactAt) / 0.2);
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
      const a = anims && anims[loco];
      frame = a ? a.frames[frameAt(a, this.locoT * 1000, true)] : loco + '_0';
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
    const name = `${d}_${this.frame}`;
    const f = meta.frames[name] || meta.frames[`${d}_idle_0`];
    let expr = this.tempExpr || this.baseExpr;
    if (expr === 'neutral' && this.blinkT > 0) expr = 'blink';
    const face = f.face && expr !== 'neutral' ? meta.frames[`face_${fd}_${expr}`] : null;
    const flash = this.flashTimer > 0 ? Math.ceil((this.flashTimer / 0.15) * 3) : 0;
    // weapon layer: which sprite, at the hand position stored with the frame
    let wid = this.weaponId;
    if (wid === 'bow' && this.frame === 'thrust_0') wid = 'bowdrawn';
    const w = f.wp;
    // side views carry the weapon forward at 45 degrees; a bow tilted like that lies across the
    // legs, so it is held upright at arm's length instead (arrow direction = the way he faces)
    const bowUp = !!w && wid === 'bow' && w[2] === 45 && (d === 'E' || d === 'W');
    const wa = bowUp ? 0 : w && w[2];
    const wx = w ? w[0] + (bowUp ? 5 : 0) : 0;
    const wf = wid && w ? meta.frames[`weapon_${wid}_${wa}`] : null;
    // w[4]: the weapon stands in the ground; each one sinks in by its own depth
    const wy = w ? w[1] + (w[4] && meta.weapon.plant ? meta.weapon.plant[wid] || 0 : 0) : 0;
    const key = `${name}|${flip}|${face ? expr : ''}|${flash}|${wf ? wid + wa : ''}`;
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
    if (wf && w[3]) g.drawImage(ATLAS.img, wf.x, wf.y, wf.w, wf.h, wx - hand, wy - hand, wf.w, wf.h);
    g.drawImage(ATLAS.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    if (face) g.drawImage(ATLAS.img, face.x, face.y, face.w, face.h, f.face[0], f.face[1], face.w, face.h);
    if (wf && !w[3]) {
      g.drawImage(ATLAS.img, wf.x, wf.y, wf.w, wf.h, wx - hand, wy - hand, wf.w, wf.h);
      g.fillStyle = meta.weapon.skin; // the hand closes over the grip
      g.fillRect(w[0], w[1], 2, 2);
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
