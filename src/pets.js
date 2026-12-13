// PETS: one companion per run, picked together with the weapon on the NEW RUN screen (src/battle.js renderZones).
// It stands on the ground just ahead of Miro and to his right, between him and the monsters (the hawk hovers over
// that spot), follows his spot around, is never targeted and can't be hurt. After every player turn it attacks
// (src/battle.js petTurn); each one also has an ability. A pet unlocks the first time a run REACHES its zone
// (src/meta.js unlockPet).
// Art: public/sprites/pets.png + .json (art/pets.px.js, `npm run pets`), drawn facing screen-RIGHT (towards the
// monsters): PixelSprite's `flip` turns them to face screen-left.
//
//   PETS                 id, zone (where it unlocks), dmg, ability icon, sounds; texts: pet.<id>.n / .a / .b (src/i18n.js)
//   PET_TUNE             every number of the abilities (and of the treats)
//   PET_TREATS, TREAT_PRICE   the shop's pet treats (only with a pet): Sharper Teeth, Frenzy, the pet's own
//   petStats(id, lv)     its working numbers with the treats bought (lv = state.petLv)
//   petName(id), petLines(id, lv)   its name / { attack, ability } lines with the numbers filled in
//   treatView(id, key, lvl, owned)  a treat's name / icon / line for the shop and the run info
//   petIcon(id, locked)  HTML for its little picture (its first idle frame; locked = a dark silhouette)
//   const rig = new PetRig(scene, camera, { tween, wait })   the pet in the world (tween / wait: the battle's clock)
//     rig.set(id | null)  rig.update(dt, heroHome, walking, visible)
//     await rig.attack(e, point, { onHit, sfx })   lunge / pounce / roll / dive at a monster and back
//     rig.act()  rig.shell()  rig.bark()          the ability shows (heal glow, digging, shell, a bark)
import * as THREE from 'three';
import { t } from './i18n.js';
import { PixelSprite, loadSpriteSheet } from './zones/sprite-enemy.js';
import { contactShadow, castShadow } from './shadows.js';

export const PET_SHEET = 'pets';

// ---- tuning ----------------------------------------------------------------------------------------------
export const PET_TUNE = {
  luckCrit: 0.05,    // Mango: + crit chance while he's the pet
  digGold: [1, 3],   // Bruno: coins dug up after every won battle (min, max)
  huntHp: 3,         // Talon: a monster under this much HP is finished off (never a boss)
  calmEvery: 2,      // Coco: heals every this many turns...
  calmHeal: 1,       // ...this much
  // PET TREATS (per level bought, see PET_TREATS)
  teethDmg: 1,       // Sharper Teeth: + damage on every attack
  frenzyChance: 0.25, // Frenzy: chance of a second attack in the same turn
  critLv: 0.05,      // Mango: + crit chance
  digLv: 1,          // Bruno: + coins on every dig (min and max)
  huntLv: 1,         // Talon: + Hunter threshold (HP)
  shellLv: 1,        // Tank: + hits blocked per battle
  calmHealUp: 2,     // Coco Lv1: heals this much instead of calmHeal; Lv2: every turn; Lv3: cleanses every cleanseEvery turns
  cleanseEvery: 3,
};

// PET TREATS: sold in the shop only when a pet came along (one ticket beside the weapon's two, src/battle.js
// treatOptions), leveled like the forge, for this run only (state.petLv = { teeth, frenzy, special });
// price(base + step * level owned). special = the pet's own (icon: its ability's, PETS.icon; texts treat.<pet id>)
export const TREAT_PRICE = { base: 6, step: 4 };
export const PET_TREATS = {
  teeth: { max: 2, rarity: 'common', icon: 'sharp' },
  frenzy: { max: 2, rarity: 'uncommon', icon: 'combo' },
  special: { max: 3, rarity: 'rare', icon: null },
};

// dmg: every attack (it pierces armour); icon: the ability's pixel icon; flies: hovers and reaches flyers;
// sfx: the sounds of its blow (src/audio.js); shadow: footprint in world units
export const PETS = [
  { id: 'cat', zone: 'plains', dmg: 1, icon: 'clover', idle: 'idle', sfx: ['bite'], shadow: 1.0, scale: 0.8 },
  { id: 'dog', zone: 'forest', dmg: 1, icon: 'coin', idle: 'idle', sfx: ['bite'], shadow: 1.2, scale: 0.75 },
  { id: 'hawk', zone: 'desert', dmg: 2, icon: 'target', idle: 'fly', sfx: ['sting'], shadow: 1.3, flies: true, scale: 0.75 },
  { id: 'tortoise', zone: 'snow', dmg: 1, icon: 'guard', idle: 'idle', sfx: ['thud'], shadow: 1.2, scale: 0.75 },
  { id: 'capybara', zone: 'rift', dmg: 1, icon: 'heal', idle: 'idle', sfx: ['squish'], shadow: 1.2, scale: 0.75 },
];
export const petDef = (id) => PETS.find((p) => p.id === id) || null;

/** a pet's working numbers with the treats bought (lv = state.petLv; missing levels count as 0) */
export function petStats(id, lv = {}) {
  const p = petDef(id), T = PET_TUNE, sp = lv?.special || 0;
  if (!p) return null;
  return {
    dmg: p.dmg + T.teethDmg * (lv?.teeth || 0),
    twice: T.frenzyChance * (lv?.frenzy || 0),                    // Frenzy: chance of a second attack
    crit: T.luckCrit + (id === 'cat' ? T.critLv * sp : 0),         // Mango
    dig: T.digGold.map((n) => n + (id === 'dog' ? T.digLv * sp : 0)), // Bruno
    hunt: T.huntHp + (id === 'hawk' ? T.huntLv * sp : 0),          // Talon
    blocks: 1 + (id === 'tortoise' ? T.shellLv * sp : 0),          // Tank
    calmHeal: id === 'capybara' && sp >= 1 ? T.calmHealUp : T.calmHeal, // Coco...
    calmEvery: id === 'capybara' && sp >= 2 ? 1 : T.calmEvery,
    cleanseEvery: id === 'capybara' && sp >= 3 ? T.cleanseEvery : 0, // 0: once per battle
  };
}
export const petName = (id) => t(`pet.${id}.n`);
/** the picker's / run info's two lines: what its attack does, and its ability (lv: the treats bought, state.petLv) */
export function petLines(id, lv = {}) {
  const S = petStats(id, lv);
  if (!S) return { attack: '', ability: '' };
  const vars = {
    crit: Math.round(S.crit * 100), min: S.dig[0], max: S.dig[1], hp: S.hunt, every: S.calmEvery, heal: S.calmHeal,
    n: S.blocks, cl: S.cleanseEvery,
  };
  // a few abilities read differently once upgraded (Tank blocks several hits; Coco heals every turn, cleanses often)
  let key = `pet.${id}.b`;
  if (id === 'tortoise' && S.blocks > 1) key += '2';
  if (id === 'capybara' && S.cleanseEvery) key += '3';
  else if (id === 'capybara' && S.calmEvery === 1) key += '2';
  const twice = S.twice ? ` ${t('pet.twice', { n: Math.round(S.twice * 100) })}` : '';
  return { attack: t(`pet.${id}.a`, { dmg: S.dmg }) + twice, ability: t(key, vars) };
}
/** a treat's name / icon / rarity / line for level lvl (1-based) of it: the shop shows the next level, the run info
 *  the levels owned (every level's line, joined) */
export function treatView(petId, key, lvl, owned = false) {
  const tr = PET_TREATS[key], p = petDef(petId);
  if (!tr || !p) return null;
  const T = PET_TUNE, name = key === 'special' ? t(`treat.${petId}`) : t(`treat.${key}`);
  const line = (l) => {
    if (key === 'teeth') return t('treat.teeth.d', { n: T.teethDmg });
    if (key === 'frenzy') return t('treat.frenzy.d', { n: Math.round(T.frenzyChance * 100) });
    if (petId === 'capybara') return t(`treat.capybara.d${l}`, { n: T.calmHealUp, cl: T.cleanseEvery });
    const S = petStats(petId, { special: l });
    return t(`treat.${petId}.d`, { n: Math.round(T.critLv * 100), d: T.digLv, hp: S.hunt, b: S.blocks });
  };
  const desc = owned && petId === 'capybara' && key === 'special' ? Array.from({ length: lvl }, (_, i) => line(i + 1)).join(' · ') : line(lvl);
  return { icon: tr.icon || p.icon, name: `${petName(petId)}: ${name}`, desc, rar: tr.rarity, lvl };
}

// ---- little pictures (menus): its first idle frame, bottom-centred in one box, as CSS backgrounds ---------
const ICON_W = 36, ICON_H = 28;
/** <i class="pet-ico pet-cat"></i>: the picture arrives with the sheet (a stylesheet rule), so it can be used at once
 *  (cls: extra classes, e.g. the shop ticket's tk-pet) */
export const petIcon = (id, locked = false, cls = '') => `<i class="pet-ico pet-${id}${locked ? ' lk' : ''}${cls ? ' ' + cls : ''}"></i>`;
loadSpriteSheet(PET_SHEET).then((s) => {
  if (!s || typeof document === 'undefined') return;
  const rules = [];
  for (const p of PETS) {
    const sp = s.meta.sprites[p.id];
    const at = sp && (sp.frames.idle_0 || sp.frames.fly_0);
    if (!at) continue;
    const [w, h] = sp.cell;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(s.texture.image, at[0], at[1], w, h, 0, 0, w, h);
    const img = g.getImageData(0, 0, w, h), px = img.data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
    if (x1 <= x0) continue;
    const out = (dark) => {
      const o = document.createElement('canvas');
      o.width = ICON_W; o.height = ICON_H;
      const og = o.getContext('2d');
      const cw = Math.min(ICON_W, x1 - x0), ch = Math.min(ICON_H, y1 - y0);
      og.drawImage(c, x0, y0, cw, ch, Math.floor((ICON_W - cw) / 2), ICON_H - ch, cw, ch);
      if (dark) { og.globalCompositeOperation = 'source-in'; og.fillStyle = '#2b1d1a'; og.fillRect(0, 0, ICON_W, ICON_H); }
      return o.toDataURL();
    };
    rules.push(`.pet-ico.pet-${p.id}{background-image:url(${out(false)})}`, `.pet-ico.pet-${p.id}.lk{background-image:url(${out(true)})}`);
  }
  const st = document.createElement('style');
  st.textContent = rules.join('\n');
  document.head.appendChild(st);
});

// ---- the pet in the world --------------------------------------------------------------------------------
const OFFSET = new THREE.Vector3(1.5, 0, 0.7); // from Miro's spot (HERO_HOME): ahead of him and to his right
const ATK_PACE = 1.8;   // the attack's timings, stretched: 1 = the quick ~0.6 s blow, 1.8 = ~1.1 s you can follow
const FLY_OFFSET = new THREE.Vector3(-0.15, 0, 0.1); // Talon: over Miro's head, a little to his left (out of the way of the monsters)
const HOVER = 2.7;      // Talon's height over that spot (above Miro's head)...
const HOVER_BOB = 0.12; // ...and his gentle bob
const FOLLOW = 7;       // how quickly it catches up with Miro's spot (1/s; a small trailing lerp)
const HOP_H = 0.16, HOP_RATE = 2.6; // its little hop while Miro walks on (it has no walk frames)
const _d = new THREE.Vector3(), _goal = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class PetRig {
  constructor(scene, camera, clock) {
    this.camera = camera;
    this.tween = clock.tween;
    this.wait = clock.wait;
    this.root = new THREE.Group(); // on the ground
    this.body = new THREE.Group(); // hops / hovers above it
    this.root.add(this.body);
    this.root.visible = false;
    scene.add(this.root);
    this.id = null;
    this.def = null;
    this.sp = null;
    this.busy = false;
    this.placed = false;
    this.t = 0;
  }

  /** this run's pet (null: none) */
  set(id) {
    if (id === this.id && this.sp) { this.placed = false; return; }
    if (this.sp) this.sp.dispose();
    for (const m of [this.shadow, this.cast]) if (m) { this.root.remove(m); m.material.dispose(); }
    this.sp = this.shadow = this.cast = null;
    this.id = id || null;
    this.def = petDef(id);
    this.busy = false;
    this.placed = false;
    if (!this.def) return;
    const sp = new PixelSprite(PET_SHEET, this.def.id, { node: this.body, tilt: 0.5, autoHurt: false, scale: this.def.scale || 1 }); // scale: cat and dog drawn smaller next to Miro
    sp.play(this.def.idle);
    this.sp = sp;
    this.shadow = contactShadow(this.def.shadow);
    this.root.add(this.shadow);
    // its silhouette on the ground, like the hero's and the monsters' (src/shadows.js); the hawk's too, thrown
    // from up high (cast.userData.lift, set in update)
    this.cast = castShadow(sp.mesh, {
      map: sp.material.uniforms.map, rect: sp.material.uniforms.uRect, ground: 0,
      anchor: (out) => { const m = this.body.matrixWorld.elements; out.set(m[12], m[13], m[14]); },
    });
    this.root.add(this.cast);
  }

  /** every frame: follow Miro's spot (heroHome), hop while he walks on, hover (the hawk) */
  update(dt, heroHome, walking, visible) {
    this.root.visible = !!(visible && this.def);
    if (!this.def) return;
    this.t += dt;
    this.sp.update(dt);
    if (!this.busy) {
      _goal.copy(heroHome).add(this.def.flies ? FLY_OFFSET : OFFSET);
      if (!this.placed) { this.root.position.copy(_goal); this.placed = true; }
      else this.root.position.lerp(_goal, 1 - Math.exp(-FOLLOW * dt));
      const moving = walking || this.root.position.distanceTo(_goal) > 0.08;
      if (this.def.flies) this.body.position.y = HOVER + Math.sin(this.t * 2.2) * HOVER_BOB;
      else if (this.sp._def?.anims?.walk) {
        // a pet with walk frames (Bruno) trots after Miro instead of hopping
        this.body.position.y = 0;
        if (moving !== !!this.trotting) { this.trotting = moving; this.sp.play(moving ? 'walk' : this.def.idle); }
      } else this.body.position.y = moving ? Math.abs(Math.sin(this.t * Math.PI * HOP_RATE)) * HOP_H : 0;
    }
    if (this.shadow) {
      // the hawk hovers all the time: its shadow shrinks and fades only a little with height, so it still reads
      const h = Math.max(0, this.body.position.y), k = this.def.flies ? 0.35 : 1;
      this.shadow.userData.lift = h * k;
      this.shadow.scale.setScalar(1 / (1 + h * 0.3 * k));
      if (this.cast) this.cast.userData.lift = h;
    }
  }

  /** look at a world point: the art faces screen-right, `flip` turns it to the left */
  face(point) {
    if (!this.sp) return;
    _a.copy(this.root.position).project(this.camera);
    _b.copy(point).project(this.camera);
    this.sp.flip = _b.x < _a.x - 0.01;
  }

  /** its blow: out to monster e (point = where to hit it), onHit() on contact, then back to its spot (~1.1 s) */
  async attack(e, point, { onHit, sfx }) {
    if (!this.def || !this.sp || this.busy) return;
    this.busy = true;
    this.trotting = false;
    const P = this.def, sp = this.sp, tween = (d, f) => this.tween(d * ATK_PACE, f), wait = (d) => this.wait(d * ATK_PACE);
    const from = this.root.position.clone(), fromY = this.body.position.y;
    _d.subVectors(from, point).setY(0);
    if (_d.lengthSq() < 1e-6) _d.set(-1, 0, 0.4);
    _d.normalize();
    const to = point.clone().setY(0).addScaledVector(_d, (e.radius ?? 0.6) + (P.flies ? 0.15 : 0.3));
    // spin: whole turns rolled on the way (the shell; anticlockwise > 0)
    const go = (dur, a, b, y0, y1, arc, ease = (k) => k, spin = 0) => tween(dur, (k) => {
      const q = ease(k);
      this.root.position.lerpVectors(a, b, q);
      this.body.position.y = y0 + (y1 - y0) * q + Math.sin(k * Math.PI) * arc;
      if (spin) sp.rot = spin * q * Math.PI * 2;
    });
    this.face(point);
    if (P.id === 'cat') {
      // crouch, then the pounce (act_1 carries the slash)
      sp.play('act', { speed: 1 / ATK_PACE });
      await wait(0.16);
      sfx('whoosh');
      await go(0.2, from, to, 0, 0, 0.45);
    } else if (P.id === 'dog') {
      // trots up on his short legs (walk), then the bite on contact
      sp.play('walk');
      await go(0.34, from, to, 0, 0, 0.02);
      sp.play('bite');
      await wait(0.1);
    } else if (P.id === 'tortoise') {
      // pulls into his shell and rolls into it
      sp.show('shell');
      await go(0.24, from, to, 0, 0, 0.05, undefined, sp.flip ? 1 : -1);
    } else if (P.id === 'capybara') {
      await go(0.22, from, to, 0, 0, 0.4);
    } else if (P.id === 'hawk') {
      sp.show('dive');
      sfx('whoosh');
      await go(0.2, from, to, fromY, point.y, 0, (k) => k * k);
    }
    for (const s of P.sfx) sfx(s);
    onHit();
    await wait(0.08);
    // back to its spot, facing the way it goes, then towards the monsters again
    sp.flip = !sp.flip;
    if (P.id === 'hawk') { sp.play('fly'); await go(0.26, to, from, point.y, fromY, 0.3); }
    else if (P.id === 'tortoise') await go(0.24, to, from, 0, 0, 0.05, undefined, sp.flip ? 1 : -1);
    else if (P.id === 'dog') { sp.play('walk'); await go(0.34, to, from, 0, 0, 0.02); }
    else { sp.play(P.idle); await go(0.22, to, from, 0, 0, 0.3); }
    sp.flip = false;
    sp.rot = 0;
    sp.play(P.idle);
    this.busy = false;
  }

  /** its ability shows: Coco's heal glow, Bruno's digging (resolves when the animation ends) */
  async act() {
    if (!this.sp || !this.def?.idle || !this.sp._def?.anims?.act) return;
    this.busy = true;
    await this.sp.play('act');
    if (this.sp) this.sp.play(this.def.idle);
    this.busy = false;
  }

  /** Tank's Shell: he ducks into his shell for a moment */
  async shell() {
    if (!this.sp || this.id !== 'tortoise') return;
    const sp = this.sp;
    sp.show('shell');
    await this.wait(0.9);
    if (this.sp === sp) sp.play(this.def.idle);
  }

  /** Bruno's warning: two quick hops on the spot */
  async bark() {
    if (!this.sp || this.busy) return;
    this.busy = true;
    await this.tween(0.36, (k) => { this.body.position.y = Math.abs(Math.sin(k * Math.PI * 2)) * 0.28; });
    this.body.position.y = 0;
    this.busy = false;
  }
}
