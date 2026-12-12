// Zone 5 – "The Red Rift", the last one. Follows src/CONTRACT.md §2 (Zones) and docs/rift-plan.md.
// The zone that teaches "everything you learned, under pressure":
//   TREMORS – every 4th round in battles 1–2, every 3rd from battle 3 (zone.tremorEvery; a monster's or the boss's
//     def.tremorEvery makes them come faster while it lives). The screen shakes, dust and pebbles fall, a chain of
//     2–4 rocks falls on Miro (dodge only: zone.tremor below), the timing rings wobble for the round, and a
//     PERFECT in that round gives +1 EP. The engine side lives in src/battle.js (tremorRound).
//   CRACKS – monsters with entrance 'crack' climb out of a glowing fissure (zone.openCrack); the crack stays open
//     for the fight and the monster standing on it gets +1 ATK (src/battle.js crackOut).
//   NIGHT – the cracks glow brighter, hounds and worms come out more (night groups), burns last a turn longer.
// Art: scenery art/rift.px.js -> public/sprites/rift*.png (npm run rift), notes in docs/rift-scenery-notes.md.
//   monsters + props: art/rift-enemies.px.js -> public/sprites/rift-enemies.png/.json (docs/rift-enemies-notes.md)
//   boss (layers body / head / fistL / fistR + props): art/boss-rumble.px.js -> public/sprites/rumble.png/.json
//     (docs/rumble-boss-notes.md)
// Engine hooks used (src/battle.js): e.burrowed, e.armor, strike { burn, burnBlock }, def.onHeroHit, def.staggerBy,
// def.death, def.enter, def.tremorEvery, def.summonBattle, e.proxyOf / e.proxyMult (the planted fist), e.wobble (rings shake every round).
import * as THREE from 'three';
import { ease, lerp, settle, front, chest, anim, rootTo, recoil, fire, pick, seeded } from './kit.js';
import { PX, loadScenery, SpriteBatch, makeGround, makeSky, makeHills } from './scenery.js';
import { loadSpriteSheet, spriteEnemy, spriteLayer, spriteProp } from './sprite-enemy.js';
import { getDaytime, DAY } from '../daytime.js';
import { tx } from '../i18n.js';

const SHEET = 'rift-enemies', BOSS = 'rumble';
for (const n of [SHEET, BOSS]) loadSpriteSheet(n);

const PI = Math.PI;
const TAU = PI * 2;
const isNight = () => getDaytime().night > 0.5;
const dodged = (r) => r === 'dodge' || r === 'perfectDodge';
const WHITE = new THREE.Color(1, 1, 1);
const COL = {
  rock: new THREE.Color(0.42, 0.24, 0.2),
  dust: new THREE.Color(0.72, 0.5, 0.38),
  lava: new THREE.Color(1, 0.55, 0.15),
  ember: new THREE.Color(1, 0.72, 0.25),
  ruby: new THREE.Color(1, 0.3, 0.35),
};
const WARN = 0xff3040;
const ico = (name) => `<i class="pi pi-${name}"></i>`;

const prop = (ctx, name, sheet = SHEET) => spriteProp(sheet, name, { owner: ctx.e });
function drop(ctx, p) {
  ctx.scene.remove(p.object);
  p.dispose();
}
const label = (e, text, cls = 'rating perfect', dy = 1.2) => e.ctx?.fx.damageNumber(e.root.position, e.height + dy, text, cls);
/** a Rumble Totem stands: every other monster hits 25% harder */
const totemUp = (ctx) => ctx.enemies().some((o) => o !== ctx.e && o.typeId === 'rumbletotem');
const pow = (ctx, add = 0) => Math.max(1, Math.round((ctx.e.atk + add) * (totemUp(ctx) ? 1.25 : 1)));
/** play an anim at the attack's tempo (ctx.wait / ctx.cue run at e.tempo too, so cues and frames stay in step) */
const play = (ctx, sp, name, onEvent, death) => sp.play(name, { restart: true, speed: 1 / (ctx.e.tempo || 1), onEvent, death });
/** start an anim and resolve when its event `ev` fires (or when it ends without one) */
function until(ctx, sp, name, ev) {
  return new Promise((res) => {
    let hit = false;
    play(ctx, sp, name, (n) => { if (n === ev && !hit) { hit = true; res(true); } }).then(() => { if (!hit) res(false); });
  });
}
/** seconds (at tempo 1) from an anim's start to its event `ev` */
function evAt(sp, name, ev) {
  const a = sp.def?.anims[name];
  if (!a) return 0.5;
  const i = Number(Object.keys(a.events || {}).find((k) => a.events[k] === ev) ?? a.frames.length - 1);
  return a.ms.slice(0, i).reduce((s, v) => s + v, 0) / 1000;
}

// =================================================================================================
// LAVA SLIME (sprite `cindermite`) – a jelly dome of molten rock. COOLING CRUST: each of its turns its skin cools
// (+1 armour, up to 3; the `_hard` anims); a PERFECT hit cracks it all off. Ember Spit (DODGE), Body Slam (BLOCK).
// anims idle, spit (impact), bash (impact), hurt, + _hard versions, harden (event 'hard'), soften (event 'soft')
// point `mouth` on spit_1 / hard_spit_1 · prop: ember
// =================================================================================================
const CRUST_MAX = 3;
const sA = (e, k) => (e.data.crust > 0 ? k + '_hard' : k);
async function cool(ctx) {
  const e = ctx.e, d = e.data, sp = e.sprite;
  if (d.crust >= CRUST_MAX) return;
  const first = d.crust === 0;
  d.crust++;
  e.armor++;
  sp.hurtFrame = 'hard_hurt';
  if (first) { ctx.hint('Its crust cools!'); await play(ctx, sp, 'harden'); }
  label(e, `${ico('block')}+1`, 'rating good');
  ctx.fx.burst(e.root.position.clone().setY(0.6), COL.dust, 5, 2);
}
const lavaslime = {
  entrance: 'crack',
  name: 'Lava Slime', hp: 8, atk: 2, radius: 0.6, height: 1.4, boss: false,
  sfx: { shoot: 'crackle', slam: 'thud' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    spriteEnemy(e, SHEET, 'cindermite', { burst: 0xff8a2a }).play('idle');
    e.data.crust = 0;
  },
  idle(e) {
    e.sprite.play(sA(e, 'idle'));
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  // a PERFECT blow cracks the crust off (the engine takes the armour off before this hit lands)
  onHeroHit(e, { perfect }) {
    const d = e.data;
    if (!perfect || d.crust <= 0) return;
    e.armor = Math.max(0, e.armor - d.crust);
    d.crust = 0;
    e.sprite.hurtFrame = 'hurt';
    e.sprite.play('soften', { restart: true }).then((ok) => { if (ok && !e.busy && e.alive) e.sprite.play('idle'); });
    label(e, tx('Crust cracked!'), 'rating perfect', 1.6);
    e.ctx?.fx.burst(e.root.position.clone().setY(0.7), COL.rock, 10, 4);
  },
  attacks: [
    {
      id: 'emberSpit', name: 'Ember Spit', weight: 1.5, ranged: true,
      // it puffs up and spits a glob of fire: DODGE.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        await cool(ctx);
        ctx.hint('DODGE!');
        await anim(ctx, ctx.rand(0.2, 0.5));
        await until(ctx, sp, sA(e, 'spit'), 'impact');
        const from = sp.worldPoint('mouth', new THREE.Vector3());
        const ember = prop(ctx, 'ember');
        ember.play('fly');
        ember.aim(from, chest(ctx));
        ctx.sfx('shoot');
        await fire(ctx, ember.object, from, chest(ctx), {
          dur: ctx.rand(0.45, 0.65), arc: 0.6, color: COL.ember,
          strike: { damage: pow(ctx), dodge: 1.15, block: 0.5, parry: false, label: 'Ember Spit' },
        });
        ember.dispose();
        sp.play(sA(e, 'idle'));
      },
    },
    {
      id: 'bodySlam', name: 'Body Slam', weight: 1,
      // hops over and slams its heavy dome down on you: BLOCK.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        await cool(ctx);
        for (const g of [2.6, 1.3]) { ctx.sfx('slimeHop'); await ctx.hop(front(ctx, g), 0.26, 0.5); }
        ctx.hint('BLOCK!');
        await ctx.hang(0.05, 0.5); // DELAYED HIT: it sits there a moment, or not, before the slam starts
        const wind = ctx.rand(0.45, 0.75);
        ctx.cue(chest(ctx, 0.8), wind);
        await anim(ctx, wind - evAt(sp, 'bash', 'impact') * (e.tempo || 1));
        await until(ctx, sp, sA(e, 'bash'), 'impact');
        ctx.sfx('slam');
        ctx.shake(0.2);
        const res = await ctx.strike({ damage: pow(ctx, e.data.crust > 0 ? 1 : 0), dodge: 0.8, block: 1.2, label: 'Body Slam' });
        ctx.fx.burst(chest(ctx, 0.5), COL.lava, res === 'hit' ? 10 : 5, 4);
        if (res === 'parry') { sp.show(e.data.crust > 0 ? 'hard_hurt' : 'hurt'); await recoil(ctx); }
        sp.play(sA(e, 'idle'));
        await ctx.goHome();
        settle(e);
      },
    },
  ],
};

// =================================================================================================
// MAGMA HOUND – SCORCH: a blocked bite still sets Miro on fire (burn 1 for 2 turns); only a dodge or a parry
// avoids it. Flame Rush: a fast dash, DODGE only.
// anims idle, bite (impact), crouch, dash (loop), rush (go, impact), skid (impact), hurt
// =================================================================================================
const magmahound = {
  name: 'Magma Hound', hp: 10, atk: 2, radius: 0.8, height: 1.9, boss: false, fast: true, // DISTANCE (bow): dashes all the way in and attacks in the same turn
  sfx: { charge: 'growl', punch: 'bite', shoot: 'crackle' }, // its own voice (see enemySfx in battle.js)
  build(e) { spriteEnemy(e, SHEET, 'hound', { burst: 0xff6a2a }).play('idle'); },
  idle(e) {
    e.sprite.play('idle');
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  attacks: [
    {
      id: 'lavaBite', name: 'Lava Bite', weight: 1.5,
      // a burning bite: blocking it still burns you. DODGE, or PARRY it.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        await rootTo(ctx, front(ctx, 1.5), 0.45, ease.inOut);
        ctx.hint('DODGE or PARRY!');
        const wind = ctx.rand(0.45, 0.8);
        ctx.cue(chest(ctx), wind);
        sp.show('idle_1');
        await anim(ctx, wind - evAt(sp, 'bite', 'impact') * (e.tempo || 1));
        await until(ctx, sp, 'bite', 'impact');
        ctx.sfx('punch');
        const res = await ctx.strike({ damage: pow(ctx), dodge: 1, block: 1.1, burn: 2, burnBlock: true, label: 'Lava Bite' });
        ctx.fx.burst(chest(ctx), COL.lava, res === 'hit' || res === 'block' ? 10 : 4, 4);
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.play('idle');
        await ctx.goHome();
        settle(e);
      },
    },
    {
      id: 'flameRush', name: 'Flame Rush', weight: 1,
      // it crouches, flames on its back... and dashes through you. Too fast to block: DODGE.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.hint('DODGE!');
        await play(ctx, sp, 'crouch');
        const wind = ctx.rand(0.5, 0.8), dash = 0.2;
        ctx.cue(chest(ctx, 0.8), wind);
        await anim(ctx, wind - dash, (k) => { e.body.position.x = Math.sin(k * 60) * 0.03; });
        e.body.position.x = 0;
        sp.play('dash', { restart: true, speed: 1.4 });
        ctx.sfx('shoot');
        await rootTo(ctx, front(ctx, 0.3), dash, ease.in, () => { if (Math.random() < 0.5) ctx.fx.burst(e.root.position.clone().setY(0.6), COL.lava, 2, 2, true); });
        const res = await ctx.strike({ damage: pow(ctx, 1), dodge: 1.05, block: 0, parry: false, label: 'Flame Rush' });
        ctx.fx.burst(chest(ctx, 0.7), COL.lava, res === 'hit' ? 12 : 5, 4);
        // it shoots past and skids to a stop
        if (dodged(res)) await rootTo(ctx, front(ctx, -1.8), 0.25, ease.out);
        sp.play('skid', { restart: true });
        await anim(ctx, 0.3);
        sp.play('idle');
        await ctx.goHome();
        settle(e);
      },
    },
  ],
};

// =================================================================================================
// FISSURE WORM – lives in its crack (the crack is in every frame). Hidden (e.burrowed: can't be targeted) it makes
// a small tremor every turn; then Eruption under Miro (DODGE). Out, it spits a rock (BLOCK) and retreats.
// anims hidden (loop), tremor (event 'tremor'), emerge, erupt (shown, impact), idle, spit (impact), retreat
// (event 'hidden'), hurt · point `mouth` while out · prop: rock
// =================================================================================================
const wormTremor = {
  id: 'smallTremor', name: 'Small Tremor', weight: 0, ranged: true,
  // from its crack: the ground shakes and a stone drops on Miro. DODGE.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    e.data.hidden++;
    ctx.hint('DODGE!');
    await until(ctx, sp, 'tremor', 'tremor');
    ctx.sfx('slam');
    quakeDust(ctx, 0.4);
    ctx.shake(0.2);
    const rock = spriteProp(BOSS, 'rock_s');
    const to = chest(ctx, 0.9);
    await fire(ctx, rock.object, to.clone().add(new THREE.Vector3(ctx.rand(-0.8, 0.8), 6, ctx.rand(-0.6, 0.3))), to, {
      dur: ctx.rand(0.45, 0.6), spin: 5, color: COL.rock,
      strike: { damage: Math.max(1, pow(ctx) - 1), dodge: 1.2, block: 0, parry: false, label: 'Small Tremor' },
    });
    rock.dispose();
    sp.play('hidden');
  },
};
const wormErupt = {
  id: 'eruption', name: 'Eruption', weight: 0, ranged: true,
  // the crack races under Miro and the worm bursts up through it: DODGE. It stays out afterwards.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('DODGE!');
    sp.play('hidden');
    await rootTo(ctx, front(ctx, 0.5), 0.6, ease.inOut, () => ctx.shake(0.06));
    const wind = ctx.rand(0.35, 0.7);
    ctx.cue(chest(ctx, 0.8), wind);
    await anim(ctx, Math.max(0.05, wind - evAt(sp, 'erupt', 'impact') * (e.tempo || 1)), (k) => { e.body.position.x = Math.sin(k * 50) * 0.04; });
    e.body.position.x = 0;
    await until(ctx, sp, 'erupt', 'impact');
    e.burrowed = false;
    e.data.hidden = 0;
    ctx.sfx('slam');
    ctx.shake(0.35);
    const res = await ctx.strike({ damage: pow(ctx, 2), dodge: 1.15, block: 0, parry: false, label: 'Eruption' });
    ctx.fx.burst(chest(ctx, 0.6), COL.lava, res === 'hit' ? 16 : 8, 6);
    await anim(ctx, 0.4);
    sp.play('idle');
    await ctx.goHome();
    settle(e);
  },
};
const fissureworm = {
  entrance: 'crack',
  name: 'Fissure Worm', hp: 13, atk: 2, radius: 0.85, height: 3.2, boss: false, rooted: true, // DISTANCE (bow): stays put, never at a distance
  sfx: { charge: 'hiss', shoot: 'crackle', slam: 'rock' }, // its own voice (see enemySfx in battle.js)
  passives: ['grows'], // ENEMY PASSIVES: it feeds on the heat below
  build(e) {
    spriteEnemy(e, SHEET, 'worm', { burst: 0xff7a2a }).play('hidden');
    e.burrowed = true; // it starts down in its crack
    e.data.hidden = 0;
  },
  idle(e) {
    e.sprite.play(e.burrowed ? 'hidden' : 'idle');
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  chooseAttack(e, ctx) {
    if (!e.burrowed) return fissureworm.attacks[0];
    // one small tremor from hiding, then it erupts (at once when it is alone: someone has to be hittable)
    return e.data.hidden >= 1 || ctx.enemies().length <= 1 ? wormErupt : wormTremor;
  },
  attacks: [
    {
      id: 'rockSpit', name: 'Rock Spit', weight: 1, ranged: true,
      // rears up and spits a lump of hot rock: BLOCK. Then it sinks back into its crack (if it has friends).
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.hint('BLOCK!');
        await anim(ctx, ctx.rand(0.2, 0.5));
        await until(ctx, sp, 'spit', 'impact');
        const from = sp.worldPoint('mouth', new THREE.Vector3());
        const rock = spriteProp(BOSS, 'rock_m');
        ctx.sfx('shoot');
        const res = await fire(ctx, rock.object, from, chest(ctx), {
          dur: ctx.rand(0.45, 0.65), arc: 1.2, spin: 6, color: COL.rock,
          strike: { damage: pow(ctx), dodge: 0.9, block: 1.2, label: 'Rock Spit' },
        });
        rock.dispose();
        if (res === 'parry') { sp.show('hurt'); await anim(ctx, 0.35); }
        if (ctx.enemies().length > 1) {
          await play(ctx, sp, 'retreat', (n) => { if (n === 'hidden') e.burrowed = true; });
          e.burrowed = true;
          sp.play('hidden');
        } else sp.play('idle');
      },
    },
    wormTremor, wormErupt,
  ],
};

// =================================================================================================
// RUBY SENTINEL – a tall red crystal golem, the guard in its groups. A blow that isn't PERFECT chips a shard off
// that flies back at Miro (1 damage). Crystal Slam (BLOCK); Prism Beam: a charge move – the core glows (the
// stagger window), Lunge / Iaido / Skewer / Cleave / Overhead / Aimed Shot / Pin break it.
// anims idle, slam (impact), charge (event 'charge', ends held), charged (loop), beam (impact), hurt
// point `core` on every frame · props: rubyshard, prismbeam (anchor = its right end, on the core)
// =================================================================================================
const sentinelBeam = {
  id: 'prismBeam', name: 'Prism Beam', weight: 0, ranged: true, charge: true,
  async chargeUp(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.sfx('charge');
    ctx.hint('⚠ Its core is charging!');
    await play(ctx, sp, 'charge');
    e.data.charging = true;
    sp.play('charged');
  },
  async chargeCancel(ctx) {
    const e = ctx.e, sp = e.sprite;
    e.data.charging = false;
    ctx.sfx('miss');
    sp.show('hurt');
    ctx.fx.burst(sp.worldPoint('core', new THREE.Vector3()), COL.ruby, 14, 5);
    await anim(ctx, 0.8, (k) => { e.body.position.x = Math.sin(k * PI * 8) * 0.12 * (1 - k); });
    settle(e);
    sp.play('idle');
  },
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    e.data.charging = false;
    ctx.hint('DODGE!');
    sp.play('charged');
    const wind = ctx.rand(0.55, 0.85);
    ctx.cue(chest(ctx), wind, WARN);
    await anim(ctx, wind - evAt(sp, 'beam', 'impact') * (e.tempo || 1));
    await until(ctx, sp, 'beam', 'impact');
    const core = sp.worldPoint('core', new THREE.Vector3());
    const beam = prop(ctx, 'prismbeam');
    beam.object.position.copy(core);
    beam.aim(core, chest(ctx));
    ctx.scene.add(beam.object);
    beam.play('fire');
    ctx.sfx('shoot');
    const res = await ctx.strike({ damage: pow(ctx) * 2, dodge: 0.75, block: 0, parry: false, label: 'Prism Beam' });
    ctx.fx.burst(chest(ctx), COL.ruby, res === 'hit' ? 16 : 6, 5);
    beam.play('hold');
    await anim(ctx, 0.3);
    drop(ctx, beam);
    sp.play('idle');
  },
};
const rubysentinel = {
  name: 'Ruby Sentinel', hp: 20, atk: 3, radius: 1.0, height: 3.3, boss: false,
  sfx: { charge: 'creak', slam: 'rock' }, // its own voice (see enemySfx in battle.js)
  passives: ['hide'], stepUp: true, // ENEMY PASSIVES: crystal plates, and it guards the others
  staggerBy: ['lunge', 'aimed'], // on top of the engine's Cleave / Overhead / perfect Iaido / Skewer / Pin
  build(e) {
    spriteEnemy(e, SHEET, 'sentinel', { burst: 0xff4a5a }).play('idle');
    e.data.turn = 0;
    e.data.lastCharge = 0;
  },
  idle(e) {
    e.sprite.play(e.data.charging ? 'charged' : 'idle');
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  // a clumsy blow chips a shard off: it flies back at Miro
  onHeroHit(e, { perfect, hurtHero, heroPos }) {
    if (perfect) return;
    hurtHero(1);
    const ctx = e.ctx;
    if (!ctx) return;
    const shard = spriteProp(SHEET, 'rubyshard', { owner: e });
    const from = e.root.position.clone().setY(e.height * 0.55), to = heroPos.clone().setY(1.1);
    shard.play('fly');
    shard.aim(from, to);
    shard.object.position.copy(from);
    ctx.scene.add(shard.object);
    ctx.tween(0.22, (k) => { shard.object.position.lerpVectors(from, to, k); shard.object.position.y += Math.sin(k * PI) * 0.4; })
      .then(() => { ctx.fx.burst(to, COL.ruby, 6, 3); drop(ctx, shard); });
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    if (d.turn - d.lastCharge >= 3 && ctx.rand(0, 1) < 0.55) { d.lastCharge = d.turn; return sentinelBeam; }
    return rubysentinel.attacks[0];
  },
  attacks: [
    {
      id: 'crystalSlam', name: 'Crystal Slam', weight: 1,
      // strides over, raises both crystal arms... and slams: BLOCK.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        await rootTo(ctx, front(ctx, 1.8), 0.7, ease.inOut);
        ctx.hint('BLOCK!');
        const wind = ctx.rand(0.6, 0.95);
        ctx.cue(chest(ctx), wind);
        sp.show('idle_1');
        await anim(ctx, wind - evAt(sp, 'slam', 'impact') * (e.tempo || 1));
        await until(ctx, sp, 'slam', 'impact');
        ctx.sfx('slam');
        ctx.shake(0.28);
        const res = await ctx.strike({ damage: pow(ctx), dodge: 0.85, block: 1.2, label: 'Crystal Slam' });
        ctx.fx.burst(chest(ctx, 0.5), COL.ruby, res === 'hit' ? 10 : 5, 4);
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.play('idle');
        await ctx.goHome(0.6);
        settle(e);
      },
    },
    sentinelBeam,
  ],
};

// =================================================================================================
// RUMBLE TOTEM – stacked stone heads, humming. SUPPORT: while it stands tremors come every 2nd round
// (def.tremorEvery) and every other monster hits 25% harder (pow). Quake Hum: no damage of its own, it starts a
// rock fall. Kill it first. It crumbles when it falls (def.death).
// anims idle (loop), hum (events 'hum', 'quake'), hum_loop, hurt, crumble (event 'crumbled', ends on rubble)
// =================================================================================================
const rumbletotem = {
  entrance: 'crack',
  name: 'Rumble Totem', hp: 8, atk: 1, radius: 0.75, height: 3.0, boss: false, rooted: true, // DISTANCE (bow): stays put, never at a distance
  sfx: { charge: 'rumble', slam: 'rock' }, // its own voice (see enemySfx in battle.js)
  passives: ['pack'], // ENEMY PASSIVES: its hum drives the others on
  tremorEvery: 2, // while it lives, tremors come every 2nd round (src/battle.js tremorEvery)
  build(e) { spriteEnemy(e, SHEET, 'totem', { burst: 0xc85a3a }).play('idle'); },
  idle(e) {
    e.sprite.play('idle');
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  async death(e, ctx) {
    const sp = e.sprite;
    ctx.sfx('slam');
    ctx.fx.burst(e.root.position.clone().setY(1.2), COL.rock, 14, 4);
    await sp.play('crumble', { restart: true, death: true });
    await ctx.tween(0.6, (k) => { sp.dissolve = k; });
    e.root.parent?.remove(e.root);
  },
  attacks: [
    {
      id: 'quakeHum', name: 'Quake Hum', weight: 1, ranged: true,
      // the heads hum, the eyes blaze, the others grow fierce... and the ground shakes: rocks fall. DODGE.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.hint('The totem hums!');
        ctx.sfx('charge');
        await until(ctx, sp, 'hum', 'quake');
        for (const o of ctx.enemies()) if (o !== e) { label(o, `${ico('fire')}+25%`, 'rating miss', 1); ctx.fx.burst(o.root.position.clone().setY(o.height * 0.6), COL.lava, 6, 3); }
        sp.play('hum_loop');
        await rockFall(ctx, 2, Math.max(1, pow(ctx) + 1));
        sp.play('idle');
      },
    },
  ],
};

// =================================================================================================
// BOSS – THE RED RUMBLE (sheet: rumble). The zone's far mountain, standing up. Layers, facing front, drawn in the
// order body, head (on `neck`), fistL, fistR (complete forearms out of the ground, set ~10 px lower than the body's
// fist points, in front of it). It is there from the start, dormant, and wakes (def.enter: sequence 'wake').
//   Phase 1 (100-66%): Stomp (a shockwave: DODGE, jump it), Fist Slam (BLOCK or DODGE; the fist stays planted for a
//     turn as its own target: hits on it land on the boss x1.5), Rock Fall (4 rocks: DODGE).
//   Phase 2 (66-33%): the arena cracks – a lava spot beside Miro for 2 turns (dodge windows shrink), Double Slam
//     (BLOCK the first fist, DODGE the second), Summon (2 Lava Slimes or a Rumble Totem out of cracks).
//   Phase 3 (33-0%): RED RAGE – the rage frame set (`_p3` anims), faster, the rings wobble every round (e.wobble),
//     the screen shakes; Earthsplitter: a charge move – a heavy hit staggers it, or Miro takes a huge hit.
// It sinks back into the ground when it falls (def.death, sequence 'death'); then the ending (src/battle.js).
// =================================================================================================
const RS = 0.55; // the titan's scale in the arena (216 px across the shoulders at hero scale would fill the view)
const RUMBLE_BACK = 2; // and it stands this much further back than the boss slot
const FIST_OFF = { fistL: [24 - 108, 10], fistR: [191 - 108, 10] }; // body points fistL / fistR from its anchor, +10 px down
const rA = (sp, base) => (sp._rage && sp.def?.anims[base + '_p3'] ? base + '_p3' : base); // the rage version if there is one
/** the boss's layers in draw order: [sprite, anim prefix] */
const rLayers = (d) => [[d.body, ''], [d.head, 'head_'], [d.fistL, 'fistL_'], [d.fistR, 'fistR_']];
/** pose every layer (base names: 'idle' -> idle / head_idle / fistL_idle...); a layer whose anim is missing keeps going */
function rPose(e, body, head, fists) {
  const d = e.data;
  for (const [sp, pre, base] of [[d.body, '', body], [d.head, 'head_', head], [d.fistL, 'fistL_', fists], [d.fistR, 'fistR_', fists]]) {
    if (!base || !sp.def) continue;
    if (sp === d.fistL && d.planted === 'fistL') continue; // a planted fist stays where it is
    if (sp === d.fistR && d.planted === 'fistR') continue;
    const n = rA(sp, pre + base);
    if (sp.def.anims[n] && sp.anim !== n) sp.play(n, { restart: true });
  }
}
/** a multi-layer move from the sheet's `sequences` (layer anims at ms offsets), at the attack's tempo */
function rSeq(ctx, name) {
  const e = ctx.e, d = e.data;
  const seq = d.body._sheet?.meta.raw?.sequences?.[name] || [];
  const tempo = e.tempo || 1;
  const map = { body: d.body, head: d.head, fistL: d.fistL, fistR: d.fistR };
  return Promise.all(seq.map((s) => ctx.wait(s.at / 1000).then(() => play(ctx, map[s.layer], s.anim, undefined, name === 'death'))));
}
function rSettle(e) {
  settle(e);
  const d = e.data;
  d.body.hurtFrame = d.rage ? 'body_rg_hurt' : 'body_hurt';
  d.head.hurtFrame = d.rage ? 'head_rg_hurt' : 'head_hurt';
  rPose(e, d.charging ? 'charge' : 'idle', d.charging ? 'charge' : 'idle', d.charging ? 'charge' : 'rest');
}
/** the boss's per-frame bit (idle and every anim() tween): in its rage the screen never stops shaking */
function rTick(e) {
  const d = e.data;
  if (d.rage && e.alive) e.ctx?.shake(0.035);
}
const dodgeK = (d) => (d.lavaTurns > 0 ? 0.75 : 1); // on the lava's edge, dodging is harder

/** every turn starts here: a planted fist lifts free, the lava spot cools a turn (or a new one opens: lavaNext) */
async function rPrep(ctx) {
  const e = ctx.e, d = e.data;
  if (d.planted) await liftFist(ctx);
  if (d.lavaTurns > 0 && --d.lavaTurns === 0) clearLava(ctx);
  if (d.lavaNext) { d.lavaNext = false; await lavaSpot(ctx); }
}
async function liftFist(ctx) {
  const d = ctx.e.data, side = d.planted;
  if (d.proxy) { d.proxy.alive = false; d.proxy.root.parent?.remove(d.proxy.root); d.proxy = null; }
  d.planted = null;
  ctx.sfx('slimeHop');
  await play(ctx, d[side], rA(d[side], side + '_lift'));
}
/** the planted fist: a separate target for one turn (src/battle.js e.proxyOf), its blows land on the boss x1.5 */
function plantFist(ctx, side) {
  const e = ctx.e, d = e.data;
  d.planted = side;
  const f = ctx.summon('rumblefist');
  if (!f) return;
  const at = d[side].worldPoint('hit', new THREE.Vector3());
  f.home.set(at.x, 0, at.z + 0.4);
  f.root.position.copy(f.home);
  f.proxyOf = e;
  f.proxyMult = 1.5;
  f.data.owner = e;
  f.data.side = side;
  d.proxy = f;
  ctx.hint('Hit the planted fist!');
}
async function lavaSpot(ctx) {
  const e = ctx.e, d = e.data;
  clearLava(ctx);
  const at = ctx.heroHome.clone().add(new THREE.Vector3(ctx.rand(0, 1) < 0.5 ? -1.3 : 1.2, 0.02, 0.5));
  d.lava = lavaPool(at, 1.3); // the zone's own flat, bubbling lava pool art (it lies on the ground)
  if (d.lava) ctx.scene.add(d.lava);
  d.lavaTurns = 2;
  ctx.sfx('slam');
  ctx.shake(0.3);
  ctx.fx.burst(at.clone().setY(0.3), COL.lava, 16, 5);
  ctx.hint('The ground splits: lava!');
  await anim(ctx, 0.5);
}
function clearLava(ctx) {
  const d = ctx.e.data;
  if (d.lava) { ctx.scene.remove(d.lava); d.lava.userData.dispose(); }
  d.lava = null;
  d.lavaTurns = 0;
}
/** a crack opens in the arena and `id` climbs out of it */
async function crackSummon(ctx, id) {
  const e = ctx.e;
  const m = ctx.summon(id);
  if (!m) return null;
  // the crack rides on the boss (it goes when the boss goes: it sinks with it)
  const crack = openCrack(m.home, Math.max(0.6, m.radius * 0.95));
  if (crack) { e.root.add(crack); crack.position.copy(e.root.worldToLocal(m.home.clone())); crack.rotation.y = -e.root.rotation.y; crack.position.y = 0; (e.data.cracks ||= []).push(crack); }
  m.entering = true;
  const home = m.home.clone();
  ctx.fx.burst(home.clone().setY(0.2), COL.lava, 12, 5);
  await ctx.tween(0.55, (k) => { m.root.position.set(home.x, -m.height * (1 - k), home.z); });
  m.root.position.copy(home);
  m.entering = false;
  return m;
}

const rumbleStomp = {
  id: 'stomp', name: 'Stomp', weight: 2,
  // it lifts its whole weight and stamps: a shockwave rolls across the arena. Jump it: DODGE.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    await rPrep(ctx);
    ctx.hint('Shockwave! DODGE!');
    rPose(e, null, 'roar', null);
    await until(ctx, d.body, rA(d.body, 'stomp'), 'impact');
    ctx.sfx('slam');
    ctx.shake(0.45);
    const start = e.root.position.clone().add(new THREE.Vector3(-0.6, 0, 1.6)), to = ctx.heroPos().setY(0);
    const waves = ['shock_0', 'shock_1', 'shock_2'].map((n) => spriteProp(BOSS, n));
    const g = new THREE.Group();
    for (const w of waves) { w.scale = 1.2; g.add(w.object); }
    g.position.copy(start);
    ctx.scene.add(g);
    const dur = ctx.rand(0.7, 1.0);
    ctx.cue(chest(ctx, 0.5), dur);
    await anim(ctx, dur, (k) => {
      g.position.lerpVectors(start, to, k);
      const f = Math.floor(k * 9) % 3;
      waves.forEach((w, i) => { w.mesh.visible = i === f; });
      if (Math.random() < 0.3) ctx.fx.burst(g.position.clone().setY(0.2), COL.dust, 2, 2, true);
    });
    const res = await ctx.strike({ damage: pow(ctx), dodge: 1.15 * dodgeK(d), block: 0, parry: false, label: 'Stomp' });
    ctx.fx.burst(chest(ctx, 0.4), COL.dust, res === 'hit' ? 14 : 6, 5);
    await anim(ctx, 0.25, (k) => g.position.lerpVectors(to, to.clone().add(new THREE.Vector3(-3, 0, 1.4)), k));
    ctx.scene.remove(g);
    for (const w of waves) w.dispose();
    rSettle(e);
  },
};
const rumbleFist = {
  id: 'fistSlam', name: 'Fist Slam', weight: 2,
  // one fist rises high... and comes down: BLOCK or DODGE. It stays planted for a turn: hit it!
  async run(ctx) {
    const e = ctx.e, d = e.data;
    await rPrep(ctx);
    const side = ctx.rand(0, 1) < 0.6 ? 'fistL' : 'fistR';
    ctx.hint('BLOCK or DODGE!');
    await play(ctx, d[side], rA(d[side], side + '_raise'));
    const wind = ctx.rand(0.45, 0.85), fall = evAt(d[side], side + '_slam', 'impact');
    ctx.cue(chest(ctx), wind);
    await anim(ctx, Math.max(0.05, wind - fall * (e.tempo || 1)), (k) => { d[side].offset.x = FIST_OFF[side][0] + Math.sin(k * 50) * 0.6; });
    d[side].offset.x = FIST_OFF[side][0];
    await until(ctx, d[side], rA(d[side], side + '_slam'), 'impact');
    ctx.sfx('slam');
    ctx.shake(0.5);
    const res = await ctx.strike({ damage: pow(ctx, 1), dodge: 1 * dodgeK(d), block: 1, label: 'Fist Slam' });
    ctx.fx.burst(chest(ctx, 0.4), COL.dust, res === 'hit' ? 16 : 8, 6);
    ctx.fx.burst(d[side].worldPoint('ground', new THREE.Vector3()), COL.rock, 12, 5);
    d[side].play(rA(d[side], side + '_planted'));
    plantFist(ctx, side);
    await anim(ctx, 0.4);
    rSettle(e);
  },
};
/** a chain of n rocks from the sky (or from `from()`), all aimed at Miro: DODGE */
async function rockFall(ctx, n, damage, from = null) {
  for (let i = 0; i < n; i++) {
    const rock = spriteProp(BOSS, ['rock_l', 'rock_m', 'rock_s'][Math.floor(Math.random() * 3)]);
    const to = chest(ctx, 0.8);
    const start = from ? from(i) : to.clone().add(new THREE.Vector3(lerp(-1.6, 1.6, Math.random()), 7, lerp(-1.2, 0.4, Math.random())));
    ctx.shake(0.15);
    await fire(ctx, rock.object, start, to, {
      dur: ctx.rand(0.42, 0.62), arc: from ? 1.4 : 0, spin: 5, color: COL.rock,
      strike: { damage, dodge: 1.15 * dodgeK(ctx.e.data || {}), block: 0, parry: false, label: 'Rock Fall' },
    });
    rock.dispose();
    ctx.fx.burst(to.clone().setY(0.2), COL.dust, 6, 3);
    if (i < n - 1) await ctx.wait(ctx.rand(0.08, 0.45));
  }
}
const rumbleRocks = {
  id: 'rockFall', name: 'Rock Fall', weight: 1.5,
  // it roars and shakes its shoulders: boulders tumble off its crags. Every one: DODGE.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    await rPrep(ctx);
    ctx.hint('Rock fall! DODGE!');
    rSeq(ctx, d.rage ? 'roar_p3' : 'roar');
    ctx.sfx('slam');
    quakeDust(ctx, 1);
    await anim(ctx, 0.6, () => ctx.shake(0.2));
    const crag = (i) => d.body.worldPoint(i % 2 ? 'shoulderR' : 'shoulderL', new THREE.Vector3());
    await rockFall(ctx, 4, Math.max(1, pow(ctx) - 1), crag);
    rSettle(e);
  },
};
const rumbleDouble = {
  id: 'doubleSlam', name: 'Double Slam', weight: 2,
  // both fists rise: the first comes down (BLOCK), the second right after it (DODGE).
  async run(ctx) {
    const e = ctx.e, d = e.data;
    await rPrep(ctx);
    const seq = d.body._sheet?.meta.raw?.sequences?.[d.rage ? 'doubleSlam_p3' : 'doubleSlam'] || [];
    const lag = (seq.find((s) => s.layer === 'fistR')?.at || 520) / 1000;
    const aL = rA(d.fistL, 'fistL_fistslam'), aR = rA(d.fistR, 'fistR_fistslam');
    const tL = evAt(d.fistL, aL, 'impact'), tR = lag + evAt(d.fistR, aR, 'impact');
    ctx.hint('BLOCK, then DODGE!');
    const t0 = ctx.now(), tempo = e.tempo || 1;
    const hitL = until(ctx, d.fistL, aL, 'impact');
    const hitR = ctx.wait(lag).then(() => until(ctx, d.fistR, aR, 'impact'));
    ctx.cue(chest(ctx, 1.1), tL);
    await hitL;
    ctx.sfx('slam');
    ctx.shake(0.45);
    let res = await ctx.strike({ damage: pow(ctx), dodge: 0.5 * dodgeK(d), block: 1.25, label: 'Double Slam' });
    ctx.fx.burst(chest(ctx, 0.6), COL.dust, res === 'hit' ? 12 : 6, 5);
    ctx.cue(chest(ctx, 0.5), Math.max(0.1, tR - (ctx.now() - t0) / tempo));
    await hitR;
    ctx.sfx('slam');
    ctx.shake(0.45);
    res = await ctx.strike({ damage: pow(ctx), dodge: 1.2 * dodgeK(d), block: 0, parry: false, label: 'Double Slam' });
    ctx.fx.burst(chest(ctx, 0.4), COL.dust, res === 'hit' ? 12 : 6, 5);
    await anim(ctx, 0.5);
    for (const sd of ['fistL', 'fistR']) await play(ctx, d[sd], rA(d[sd], sd + '_lift'));
    rSettle(e);
  },
};
const rumbleSummon = {
  id: 'summon', name: 'Call of the Deep', weight: 0,
  // its core blazes and the cracks answer: two Lava Slimes, or a Rumble Totem, climb out.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    await rPrep(ctx);
    ctx.hint('The Rumble calls the deep!');
    ctx.sfx('charge');
    let called = false;
    const go = async () => {
      called = true;
      if (ctx.rand(0, 1) < 0.55) await Promise.all([crackSummon(ctx, 'cindermite'), ctx.wait(0.25).then(() => crackSummon(ctx, 'cindermite'))]);
      else await crackSummon(ctx, 'rumbletotem');
    };
    let job = null;
    await play(ctx, d.body, rA(d.body, 'summon'), (n) => { if (n === 'summon') job = go(); });
    if (!called) job = go();
    await job;
    await anim(ctx, 0.3);
    rSettle(e);
  },
};
const rumbleBreak = {
  id: 'breakTheWorld', name: 'Breaking the World', weight: 0,
  // phase 2 at 66%: it roars, the arena splits open – lava beside Miro.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    await rPrep(ctx);
    d.phase = 2;
    ctx.hint('The world breaks!');
    rSeq(ctx, 'roar');
    ctx.sfx('slam');
    quakeDust(ctx, 1.4);
    await anim(ctx, 1.0, () => ctx.shake(0.3));
    await lavaSpot(ctx);
    rSettle(e);
  },
};
const rumbleRage = {
  id: 'redRage', name: 'Red Rage', weight: 0,
  // phase 3 at 33%: it turns bright red, every crack blazes, the ground never stops shaking.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    await rPrep(ctx);
    ctx.hint('RED RAGE!');
    ctx.sfx('charge');
    await anim(ctx, 0.6, (k) => { e.body.position.x = Math.sin(k * 60) * 0.06 * k; });
    e.body.position.x = 0;
    d.phase = 3;
    d.rage = true;
    for (const [sp] of rLayers(d)) sp._rage = true;
    e.wobble = true; // the timing rings wobble every round now (src/battle.js cueRing)
    ctx.fx.ring(e.root.position, 4, 0xff5020, 0.5);
    rSeq(ctx, 'roar_p3');
    ctx.sfx('slam');
    ctx.shake(0.6);
    await anim(ctx, 1.1);
    rSettle(e);
  },
};
const rumbleSplit = {
  id: 'earthsplitter', name: 'Earthsplitter', weight: 0, charge: true,
  async chargeUp(ctx) {
    const e = ctx.e, d = e.data;
    await rPrep(ctx);
    ctx.sfx('charge');
    ctx.hint('⚠ Earthsplitter! Stagger it with a heavy hit!');
    d.charging = true;
    rSeq(ctx, 'earthsplitterCharge');
    await anim(ctx, 1.0, () => ctx.shake(0.12));
  },
  async chargeCancel(ctx) {
    const e = ctx.e, d = e.data;
    d.charging = false;
    ctx.sfx('miss');
    rPose(e, 'hurt', 'hurt', 'rest');
    ctx.fx.burst(d.body.worldPoint('chest', new THREE.Vector3()), COL.lava, 18, 6);
    await anim(ctx, 0.8, (k) => { e.body.position.x = Math.sin(k * PI * 8) * 0.15 * (1 - k); });
    rSettle(e);
  },
  async run(ctx) {
    const e = ctx.e, d = e.data;
    d.charging = false;
    ctx.hint('BRACE!');
    const t = evAt(d.body, 'release_p3', 'impact');
    ctx.cue(chest(ctx), t + 0.6, WARN);
    await anim(ctx, 0.6, () => ctx.shake(0.15));
    rSeq(ctx, 'earthsplitterRelease');
    await ctx.wait(t);
    ctx.sfx('slam');
    ctx.shake(0.8);
    ctx.fx.ring(ctx.heroPos().setY(0.05), 3, 0xff5020, 0.4);
    const res = await ctx.strike({ damage: Math.round(pow(ctx) * 2.2), dodge: 0, block: 0, parry: false, label: 'Earthsplitter' });
    ctx.fx.burst(chest(ctx), COL.lava, res === 'hit' ? 20 : 8, 7);
    quakeDust(ctx, 1);
    await anim(ctx, 0.6);
    rSettle(e);
  },
};

/** the dormant mountain shakes, cracks and stands up (sequence 'wake'), then roars */
async function rWake(e, ctx) {
  const d = e.data;
  mountainShown(false); // the far mountain is gone: it is standing right here
  rPose(e, 'dormant', 'dormant', 'dormant');
  ctx.fx.burst(e.root.position.clone().setY(0.5), COL.dust, 24, 6);
  await ctx.tween(0.7, (k) => { e.root.position.y = -2.5 * (1 - ease.out(k)); ctx.shake(0.2); });
  e.root.position.y = 0;
  await ctx.wait(0.6);
  ctx.hint('The mountain wakes!');
  const onEv = (n) => {
    if (n === 'rumble') { ctx.sfx('slam'); ctx.shake(0.4); quakeDust(ctx, 0.8); }
    if (n === 'rocks') for (const s of ['shoulderL', 'shoulderR']) ctx.fx.burst(d.body.worldPoint(s, new THREE.Vector3()), COL.rock, 8, 4);
    if (n === 'ignite') { ctx.sfx('charge'); ctx.fx.burst(d.head.worldPoint('eyeL', new THREE.Vector3()), COL.lava, 8, 3); ctx.fx.burst(d.head.worldPoint('eyeR', new THREE.Vector3()), COL.lava, 8, 3); }
  };
  d.head.onEvent = onEv;
  await Promise.all([d.body.play('wake', { restart: true, onEvent: onEv }), d.head.play('head_wake', { restart: true }),
    d.fistL.play('fistL_wake', { restart: true }), d.fistR.play('fistR_wake', { restart: true })]);
  d.head.onEvent = null;
  rSeq(ctx, 'roar');
  ctx.sfx('slam');
  await ctx.tween(1.1, () => ctx.shake(0.25));
  rSettle(e);
}

const RUMBLE_P1 = [rumbleStomp, rumbleFist, rumbleRocks];
const RUMBLE_P2 = [rumbleStomp, rumbleFist, rumbleDouble, rumbleRocks];
const rumble = {
  entrance: 'wake', // def.enter: it is already there, a sleeping mountain, and wakes up
  name: 'The Red Rumble', hp: 95, atk: 4, radius: 2.2, height: 4.3, boss: true,
  sfx: { charge: 'roar' }, // its own voice (see enemySfx in battle.js)
  tremorEvery: 2, // its own rhythm of tremors (src/battle.js tremorEvery)
  staggerBy: ['lunge', 'aimed'],
  summonBattle: 2, // its Lava Slimes / Totem come at the level of the zone's battle 2 (~23 HP, not ~35)
  build(e) {
    const d = e.data;
    try { bossLair(); } catch (err) { console.error(err); }
    e.home.z -= RUMBLE_BACK;
    d.body = spriteEnemy(e, BOSS, 'body', { burst: 0xff7d1e, hurtFrame: 'body_hurt', scale: RS, shadow: 7 });
    d.head = spriteLayer(e, BOSS, 'head', { layer: 1, attach: { to: d.body, point: 'neck' }, autoHurt: true, hurtFrame: 'head_hurt', scale: RS });
    d.fistL = spriteLayer(e, BOSS, 'fistL', { layer: 2, offset: FIST_OFF.fistL, scale: RS });
    d.fistR = spriteLayer(e, BOSS, 'fistR', { layer: 3, offset: FIST_OFF.fistR, scale: RS });
    d.tick = rTick;
    d.phase = 1;
    d.turn = 0;
    d.lastSummon = -2;
    d.lastSplit = 0;
    d.lavaTurns = 0;
    rPose(e, 'dormant', 'dormant', 'dormant');
  },
  /** at the start of the fight: the dormant mountain shakes, cracks and stands up (sequence 'wake'), then roars */
  async enter(e, ctx) {
    e.busy = true;
    try { await rWake(e, ctx); } finally { e.busy = false; }
  },
  idle(e) {
    rTick(e);
    if (e.data.charging) rPose(e, 'charge', 'charge', 'charge');
    else rPose(e, 'idle', 'idle', 'rest');
    e.body.scale.set(1, 1, 1);
    e.body.position.set(0, 0, 0);
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    if (d.phase < 2 && e.hp <= e.maxHp * 0.66) return rumbleBreak;
    if (d.phase < 3 && e.hp <= e.maxHp * 0.33) return rumbleRage;
    if (d.rage) e.tempo = 0.7 + ctx.rand(0, 0.1); // everything faster
    if (d.rage && d.turn - d.lastSplit >= 3) { d.lastSplit = d.turn; return rumbleSplit; }
    if (d.phase >= 2 && ctx.enemies().filter((o) => !o.proxyOf).length <= 1 && d.turn - d.lastSummon >= 4 && ctx.rand(0, 1) < 0.5) { d.lastSummon = d.turn; return rumbleSummon; }
    // a new lava spot now and then (it lasts 2 turns)
    if (d.phase >= 2 && !d.lava && ctx.rand(0, 1) < 0.35) d.lavaNext = true;
    return pick(ctx, d.phase >= 2 ? RUMBLE_P2 : RUMBLE_P1);
  },
  /** it sinks back into the ground (sequence 'death'), the cracks close, silence */
  async death(e, ctx) {
    const d = e.data;
    e.tempo = 1;
    e.wobble = false;
    clearLava(ctx);
    if (d.proxy) { d.proxy.alive = false; d.proxy.root.parent?.remove(d.proxy.root); d.proxy = null; }
    d.planted = null;
    for (const [sp] of rLayers(d)) sp._rage = false;
    ctx.sfx('slam');
    const seq = rSeq(ctx, 'death');
    await ctx.tween(1.2, () => ctx.shake(0.3));
    await ctx.tween(2.4, (k) => {
      e.root.position.y = -4.5 * k * k;
      ctx.shake(0.25 * (1 - k));
      if (Math.random() < 0.3) ctx.fx.burst(e.root.position.clone().setY(0.3).add(new THREE.Vector3(lerp(-5, 5, Math.random()), 0, 1)), COL.dust, 3, 3, true);
    });
    await seq;
    e.root.parent?.remove(e.root);
    for (const c of d.cracks || []) c.userData.dispose?.();
  },
  attacks: [rumbleStomp, rumbleFist, rumbleRocks, rumbleDouble, rumbleSummon, rumbleBreak, rumbleRage, rumbleSplit],
};

// THE PLANTED FIST – not a monster: a stand-in target on the fist the Red Rumble just slammed down (plantFist).
// Blows on it land on the boss x1.5 (src/battle.js e.proxyOf); it shows the boss's health; it never acts.
const rumblefist = {
  hidden: true, // not in the bestiary
  name: 'Planted Fist', hp: 1, atk: 1, radius: 1.2, height: 1.8, boss: false, rooted: true, // DISTANCE (bow): stays put, never at a distance
  sfx: { slam: 'rock' }, // its own voice (see enemySfx in battle.js)
  build(e) { if (e.shadow) e.shadow.visible = false; },
  idle(e) {
    const o = e.data.owner;
    if (!o) return;
    e.maxHp = o.maxHp;
    e.hp = Math.max(1, o.hp);
    // a blow on it: the fist shudders
    const fist = o.data[e.data.side];
    if (e.flash > 0.12 && fist && !fist.anim?.includes('planted_hit')) {
      fist.play(rA(fist, e.data.side + '_planted_hit'), { restart: true }).then((ok) => { if (ok && o.data.planted === e.data.side) fist.play(rA(fist, e.data.side + '_planted')); });
    }
  },
  attacks: [{ id: 'planted', name: 'Planted', weight: 1, async run() {} }],
};

// =================================================================================================
// TREMORS (called by src/battle.js tremorRound in a tremor round, after its warning)
// ctx is a battle ctx for an invisible "quake": ctx.e.atk = the rocks' damage, ctx.e.data.battle / .boss.
// =================================================================================================
/** dust and pebbles rain down over the fight */
function quakeDust(ctx, amount = 1) {
  const h = ctx.heroHome;
  for (let i = 0; i < 26 * amount; i++) {
    const x = h.x + lerp(-3, 9, Math.random()), z = h.z + lerp(-9, 1, Math.random()), y = lerp(4, 9, Math.random());
    const pebble = Math.random() < 0.45;
    const g = 18, life = Math.sqrt((2 * y) / g) + Math.random() * 0.05;
    setTimeout(() => ctx.fx.pixel(new THREE.Vector3(x, y, z), pebble ? COL.rock : COL.dust, new THREE.Vector3(0, -1, 0), life, pebble ? 2 : 1, g), Math.random() * 700);
  }
  for (let i = 0; i < 5 * amount; i++) ctx.fx.burst(new THREE.Vector3(h.x + lerp(-3, 8, Math.random()), 0.15, h.z + lerp(-8, 1, Math.random())), COL.dust, 4, 2.5, true);
}
async function tremor(ctx) {
  const e = ctx.e, d = e.data;
  ctx.sfx('slam');
  quakeDust(ctx, 1);
  await anim(ctx, 0.75, () => ctx.shake(0.22));
  // a rock fall: 2–4 rocks in an uneven rhythm, all aimed at Miro. No guard stops a rock: DODGE.
  // (the rocks hit a little softer than the monsters: there are several, and a tremor comes every few rounds)
  ctx.hint('Rock fall! DODGE!');
  const n = d.boss ? 4 : d.battle <= 2 ? 2 + (Math.random() < 0.4 ? 1 : 0) : 3 + (Math.random() < 0.4 ? 1 : 0);
  await rockFall(ctx, n, Math.max(1, Math.round(e.atk * 0.75)));
}

/** a small lava pool on the ground at `pos` (the Red Rumble's "don't stand here" spot), or null while loading */
function lavaPool(pos, size = 1) {
  if (!land.s) return null;
  const lava = new SpriteBatch(land.s, { tint: WHITE, depthWrite: false, renderOrder: -2.5 });
  const glow = new SpriteBatch(land.s, { fog: false, depthWrite: false, renderOrder: 1, glow: LAVA_GLOW });
  lava.add('lava_pool_b', 0, 0.03, 0, { mode: 'flat', frames: 4, fps: 3, scale: size });
  glow.add('lava_pool_glow', 0, 0.035, 0, { mode: 'flat', scale: size * 0.6 });
  const g = new THREE.Group();
  g.add(lava.build(), glow.build());
  g.position.set(pos.x, 0, pos.z);
  g.userData.dispose = () => disposeGroup(g);
  return g;
}

/** a glowing crack in the ground at `pos` (monsters climb out of it: src/battle.js crackOut). A group to add to
 *  the scene (its origin is the crack's middle, so it can be scaled open), or null while the art is loading. */
function openCrack(pos, size = 1) {
  if (!land.s) return null;
  const lava = new SpriteBatch(land.s, { tint: WHITE, depthWrite: false, renderOrder: -2.5 });
  const glow = new SpriteBatch(land.s, { fog: false, depthWrite: false, renderOrder: 1, glow: LAVA_GLOW });
  lava.add('fissure', 0, 0.035, 0, { mode: 'flat', frames: 3, fps: 3, scale: size });
  glow.add('glow_pool_lava', 0, 0.04, 0.1, { mode: 'flat', scale: size * 1.6 });
  glow.add('fissure', 0, 0.045, 0, { mode: 'flat', frames: 3, fps: 3, scale: size });
  const g = new THREE.Group();
  g.add(lava.build(), glow.build());
  g.position.set(pos.x, 0, pos.z);
  g.userData.dispose = () => disposeGroup(g);
  return g;
}

// =================================================================================================
// ARENA DECORATION – all pixel art (art/rift.px.js -> public/sprites/rift*.png, npm run rift)
// =================================================================================================
// A torn red land you walk through, like the other zones (src/zones/snow.js): a row of strips (CHUNK deep) along a
// winding basalt road into the distance (-z), generated from a seed, a new one every run. Each strip picks a mood
// (badlands / basalt columns / ruins / lava field / ash wood), weighted by a per-run taste.
//   - Basalt pillars in clumps, dead trees, boulders, obsidian; red rock walls (cliffs) close the far sides.
//   - Glowing cracks in the rock, lava pools, steam vents, now and then a half-sunk ruin with glowing runes.
//   - A lava stream across a strip behind the fight, a basalt bridge where the road crosses, stones on Miro's line.
//   - Far away: the ridges ring, slow magma rivers in front of it, ash cloud banks, and the colossal red mountain.
// Lava is never tinted (it lights itself); at night the glow masks light up (lava orange, runes red).
// Nothing may stand on the fight (hero home -1.4,3.0; enemy slots x -1.7..3.2, z -4..-2; boss 1.1,-4.2), on Miro's
// line, or between the fight and the battle camera, which orbits the fight.
const CHUNK = 16;            // strip depth
const BEHIND = 2, AHEAD = 5; // strips kept behind / ahead of the fight's strip
const WALK = 2;              // strips walked between two fights
const TRAIL_X = 0.5;         // the road winds around this line (the fight's middle)
const H = CHUNK / 2;
const LAVA_GLOW = { key: 0xfff0b0, color: 0xff8a2a }; // white-hot lava texels, at night
const RUNE_GLOW = { key: 0xff9c8a, color: 0xff3a2a }; // runes and the mountain's eyes, at night
const hash = (k, salt) => seeded((land.seed ^ Math.imul(k + salt, 2654435761)) >>> 0);

const TRAIL_STEP = 7;
function trailPoint(k) {
  const r = hash(k, 1013);
  const swing = r() < 0.25 ? 0.4 : 1;
  return { x: TRAIL_X + (r() - 0.5) * 6.6 * swing, sharp: r() < 0.3 };
}
function trailX(u) {
  const k = Math.floor(u / TRAIL_STEP), t = u / TRAIL_STEP - k;
  const a = trailPoint(k), b = trailPoint(k + 1);
  const e = b.sharp ? t : (1 - Math.cos(t * PI)) / 2;
  return a.x + (b.x - a.x) * e;
}

const MOODS = {
  badlands: { pillars: 10, clumps: 2, rocks: 16, boulders: 3, obsidian: 4, dead: 5, stumps: 3, ash: 8, vents: 2, pools: 1, cracks: 8, stream: 0.3, site: 0.08 },
  basalt:   { pillars: 18, clumps: 5, rocks: 8, boulders: 2, obsidian: 6, dead: 2, stumps: 1, ash: 4, vents: 1, pools: 1, cracks: 5, stream: 0.25, site: 0.05 },
  ruins:    { pillars: 8, clumps: 1, rocks: 10, boulders: 2, obsidian: 2, dead: 4, stumps: 2, ash: 6, vents: 1, pools: 1, cracks: 4, stream: 0.2, site: 1 },
  lava:     { pillars: 8, clumps: 2, rocks: 8, boulders: 3, obsidian: 3, dead: 2, stumps: 2, ash: 4, vents: 4, pools: 5, cracks: 14, stream: 0.7, site: 0.05 },
  ashwood:  { pillars: 6, clumps: 1, rocks: 8, boulders: 1, obsidian: 2, dead: 16, stumps: 8, ash: 16, vents: 2, pools: 1, cracks: 5, stream: 0.25, site: 0.1 },
};
const MOOD_KEYS = Object.keys(MOODS);

/** inside what the orbiting battle camera looks across (as in src/zones/snow.js) */
function inView(x, z, r) {
  for (const cz of [-0.8, -0.8 - CHUNK]) {
    const dx = x - 0.1, dz = z - cz;
    if (dz > -1.5 && dx * dx + dz * dz < r * r && Math.abs(dx) < 3 + Math.max(0, dz) * 2.75) return true;
  }
  return false;
}
/** on the arc the orbiting battle camera travels */
function nearLens(x, z) {
  for (const cz of [-0.8, -0.8 - CHUNK]) {
    const dx = x - 0.1, dz = z - cz, d = Math.hypot(dx, dz);
    if (dz > 0 && dz / d > 0.25 && ((d > 11 && d < 20.5) || (cz < -CHUNK / 2 && d < 11.5))) return true;
  }
  return false;
}
/** the across-stream's z at x (null where it isn't); it only meanders away from the fight */
function streamZ(f, x) {
  const st = f.stream;
  if (!st || x < st.xa || x > st.xb) return null;
  const k = THREE.MathUtils.smoothstep(Math.abs(x - TRAIL_X), 9, 17);
  return st.zc + st.amp * k * (0.5 + 0.5 * Math.sin(x * st.fq + st.ph));
}
// lava pools: ellipses of the pool art (lava_pool_a 44x26 px, lava_pool_b 26x16 px)
const POOL = { lava_pool_a: [22 * PX, 13 * PX], lava_pool_b: [13 * PX, 8 * PX] };
function onLava(f, x, z, pad) {
  const sz = streamZ(f, x);
  if (sz !== null && Math.abs(z - sz) < 1.0 + pad) return true;
  for (const p of f.pools) if (((x - p.x) / (p.rx + pad)) ** 2 + ((z - p.z) / (p.rz + pad)) ** 2 < 1) return true;
  return false;
}
/** where nothing may stand. kind: 'flat' (decals), 'tiny', 'low', 'mid', 'big', 'tall' (as in src/zones/snow.js) */
function blockedIn(f, x, z, kind) {
  if (kind === 'big') { if (Math.hypot(x - 0.5, (z + 1) * 1.15) < 10) return true; kind = 'mid'; }
  if (x > -5.6 && x < 6.6 && z > -5.9 && z < 5.6) return true;          // the fight
  if (kind !== 'flat' && x > -3.0 && x < 1.3) return true;               // Miro's line (and the intro camera's)
  const tx = trailX(f.u - z);
  if (Math.abs(x - tx) < (kind === 'tall' ? 3.0 : 1.5)) return true;      // the road
  if (onLava(f, x, z, kind === 'tall' ? 1.0 : kind === 'mid' ? 0.4 : kind === 'flat' ? 0 : 0.1)) return true;
  if (kind !== 'flat' && f.site && Math.abs(x - f.site[0]) < 4.5 && Math.abs(z - f.site[1]) < 3) return true;
  if (kind !== 'tiny' && kind !== 'flat' && x > -5.2 && x < 7.6) return true; // the low camera's lane
  if (kind !== 'flat' && (nearLens(x, z) || (x > -11 && x < 12 && z > 2.5))) return true;
  if (kind === 'tall') return inView(x, z, 17) || (x > -8 && x < 9 && z > -8.5 && z < 7.5);
  return false;
}

/** one strip of land, centred on z = 0 of its group */
function buildChunk(s, seed, bias, idx) {
  const rnd = seeded(seed);
  const snap = (v) => Math.round(v / PX) * PX;
  const rz = () => lerp(-H, H, rnd());
  const side = () => (rnd() < 0.5 ? -1 : 1);
  const one = (list) => list[Math.floor(rnd() * list.length)];
  let r = rnd() * bias.reduce((a, b) => a + b, 0), mi = 0;
  while (mi < bias.length - 1 && (r -= bias[mi]) > 0) mi++;
  const M = MOODS[MOOD_KEYS[mi]];
  const f = { u: idx * CHUNK, stream: null, pools: [], site: null };
  if (rnd() < M.stream) f.stream = { zc: -7.0, amp: lerp(1.5, 5, rnd()), fq: lerp(0.12, 0.26, rnd()), ph: rnd() * TAU, xa: -lerp(16, 46, rnd()), xb: lerp(16, 46, rnd()) };

  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4 });
  const lava = new SpriteBatch(s, { tint: WHITE, depthWrite: false, renderOrder: -3.4 });   // never tinted
  const onLavaB = new SpriteBatch(s, { depthWrite: false, renderOrder: -3.2 });            // bridges, stones
  const props = new SpriteBatch(s);
  const glowLava = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: LAVA_GLOW });
  const glowRune = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: RUNE_GLOW });
  const flat = (b, name, x, z, o = {}) => b.add(name, snap(x), o.y ?? 0.01, snap(z), { mode: 'flat', ...o });
  const pool = (b, x, z, sc) => b.add('glow_pool_lava', snap(x), 0.02, snap(z), { mode: 'flat', scale: sc || 1 });
  const taken = [];
  const free = (x, z, rr) => !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + rr);
  const blocked = (x, z, kind) => blockedIn(f, x, z, kind);

  // ---- lava pools first (they keep their ground clear) ----
  for (let i = 0, n = Math.floor(M.pools * lerp(0.5, 1.3, rnd())); i < n; i++) {
    for (let t = 0; t < 10; t++) {
      const name = rnd() < 0.55 ? 'lava_pool_a' : 'lava_pool_b', sc = lerp(1, 1.7, rnd());
      const [rx, rz2] = POOL[name].map((v) => v * sc);
      const x = TRAIL_X + side() * lerp(7, 34, rnd() ** 1.3), z = lerp(-H + 1.5, H - 1.5, rnd());
      if (blocked(x, z, 'mid') || Math.abs(x - trailX(f.u - z)) < rx + 2 || f.pools.some((p) => Math.hypot(p.x - x, p.z - z) < p.rx + rx + 1)) continue;
      if (f.stream && Math.abs(z - f.stream.zc) < rz2 + 1.4 + f.stream.amp) continue;
      f.pools.push({ x, z, rx, rz: rz2, name, sc });
      break;
    }
  }

  // ---- the road (overlapping tiles follow the bends), scorch and rubble on it ----
  for (let z = -H; z < H; z += PX * 64 * 0.3) {
    const x = trailX(f.u - z), slope = trailX(f.u - z - 0.5) - trailX(f.u - z + 0.5);
    flat(decals, 'path', x, z, { yaw: PI / 2 + Math.atan2(slope, 1) });
  }
  for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) {
    const z = rz(), x = trailX(f.u - z);
    if (f.stream && Math.abs(z - f.stream.zc) < 2) continue;
    flat(decals, rnd() < 0.6 ? 'rubble' : 'scorch', x + (rnd() - 0.5) * 0.8, z, { y: 0.011 });
  }

  // ---- placing things: kind decides where it may stand; returns false when it can't ----
  function big(name, x, z, rr, sh, kind, o = {}) {
    if (blocked(x, z, kind) || !free(x, z, rr)) return false;
    props.add(name, x, 0, z, o);
    if (sh) flat(decals, sh, x + 0.12, z + 0.06, { scale: o.shScale || 1 });
    taken.push([x, z, rr]);
    return true;
  }
  /** a prop with its glow mask (lava seams or runes), if the atlas has one */
  function lit(name, x, z, rr, sh, kind, o = {}) {
    if (!big(name, x, z, rr, sh, kind, o)) return false;
    if (s.frames[name + '_glow']) (name.startsWith('ruin') ? glowRune : glowLava).add(name + '_glow', x, 0, z + 0.03, { scale: o.scale || 1 });
    return true;
  }

  // ---- lava pools, drawn, with a light pool at night and rocks on the rim ----
  for (const p of f.pools) {
    flat(lava, p.name, p.x, p.z, { frames: 4, fps: 3, scale: p.sc, y: 0.012 });
    glowLava.add('lava_pool_glow', snap(p.x), 0.02, snap(p.z), { mode: 'flat', scale: p.sc * (p.name === 'lava_pool_a' ? 1 : 0.6) });
    for (let t = 0; t < 4; t++) {
      const a = rnd() * TAU, k = lerp(1.15, 1.5, rnd());
      const x = p.x + Math.cos(a) * p.rx * k, z = p.z + Math.sin(a) * p.rz * k;
      if (rnd() < 0.5) big(rnd() < 0.5 ? 'rock_b' : 'obsidian_b', x, z, 0.4, null, 'tiny');
      else flat(decals, 'scorch', x, z);
    }
  }

  // ---- the lava stream across, behind the fight, with its crossings ----
  const st = f.stream;
  if (st) {
    const STEP = PX * 64;
    for (let x = st.xa, i = 0; x <= st.xb; x += STEP, i++) {
      const z = streamZ(f, x), z2 = streamZ(f, Math.min(st.xb, x + 0.5)) ?? z, z1 = streamZ(f, Math.max(st.xa, x - 0.5)) ?? z;
      flat(lava, 'lava_stream', x, z, { yaw: Math.atan2(-(z2 - z1), 1), y: 0.012, frames: 4, fps: 2 });
      if (i % 3 === 0) pool(glowLava, x, z + 0.6, 1.4);
    }
    for (const x of [st.xa, st.xb]) flat(lava, 'lava_pool_b', x, streamZ(f, x), { y: 0.013, frames: 4, fps: 3, scale: 1.3 });
    // the road goes over on a basalt bridge, Miro's line on stepping stones
    const tx = trailX(f.u - st.zc);
    flat(onLavaB, 'basalt_bridge', tx, st.zc, { y: 0.016 });
    if (Math.abs(tx + 0.9) > 1.3) flat(onLavaB, 'lava_stones', -0.9, st.zc, { y: 0.016 });
    for (let x = st.xa; x <= st.xb; x += lerp(1.6, 3, rnd())) {
      const z = streamZ(f, x) + side() * lerp(1.3, 1.9, rnd());
      if (rnd() < 0.5) big(rnd() < 0.6 ? 'rock_b' : 'obsidian_b', x, z, 0.5, null, 'tiny');
      else if (rnd() < 0.4) big(rnd() < 0.5 ? 'rock_a' : 'pillar_c', x, z, 0.8, 'shadow_s', 'mid');
    }
  }

  // ---- a half-sunk ruin off the road (runes glow at night), now and then ----
  if (rnd() < M.site) {
    for (let t = 0; t < 12; t++) {
      const x = TRAIL_X + side() * lerp(10, 20, rnd()), z = lerp(-H + 3, H - 3, rnd());
      if (blocked(x, z, 'tall') || onLava(f, x, z, 3)) continue;
      const parts = [['ruin_arch', 0, 0], ['ruin_wall', -2.6, 0.8], ['ruin_head', 2.4, 1.2], ['ruin_column', 0.6, 2.2]].filter((_, i) => i === 0 || rnd() < 0.7);
      for (const [name, dx, dz] of parts) {
        props.add(name, x + dx, 0, z + dz);
        glowRune.add(name + '_glow', x + dx, 0, z + dz + 0.03);
        flat(decals, 'shadow_l', x + dx + 0.2, z + dz + 0.1);
      }
      glowRune.add('glow_pool_red', snap(x), 0.02, snap(z + 0.6), { mode: 'flat', scale: 1.6 });
      taken.push([x, z, 3.6]);
      f.site = [x, z];
      break;
    }
  }

  // ---- basalt pillars: in clumps (tall ones in the middle), and loose ones ----
  const PILLARS = [['pillar_a', 0.9, 'tall'], ['pillar_b', 0.8, 'tall'], ['pillar_c', 0.9, 'mid']];
  for (let c = 0; c < M.clumps; c++) {
    const cx = TRAIL_X + side() * lerp(9, 40, rnd()), cz = rz(), cr = lerp(1.5, 3, rnd());
    for (let i = 0, n = 4 + Math.floor(rnd() * 6); i < n; i++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * cr;
      const [name, rr, kind] = PILLARS[d < cr * 0.45 ? (rnd() < 0.7 ? 0 : 1) : rnd() < 0.5 ? 1 : 2];
      lit(name, cx + Math.cos(a) * d, cz + Math.sin(a) * d * 0.7, rr * 0.6, 'shadow', kind);
    }
  }
  for (let n = 0, tries = 0; n < M.pillars && tries < M.pillars * 8; tries++) {
    const [name, rr, kind] = one(PILLARS);
    if (lit(name, TRAIL_X + side() * lerp(7, 46, rnd() ** 1.2), rz(), rr, 'shadow', kind)) n++;
  }
  // a belt behind the fight's sides, where the camera never looks through
  for (let n = 0, tries = 0; n < 5 && tries < 60; tries++) if (lit(rnd() < 0.6 ? 'pillar_a' : 'pillar_b', side() * lerp(8.5, 16, rnd()), lerp(-3, -0.9, rnd()), 0.9, 'shadow', 'tall')) n++;

  // ---- the far sides: red rock walls (their seams glow at night) ----
  for (const sd of [-1, 1]) {
    for (let z = -H + rnd() * 2; z < H + 2; z += lerp(4.5, 7, rnd())) {
      const x = TRAIL_X + sd * lerp(50, 58, rnd()), sc = lerp(1.7, 2.4, rnd()), name = rnd() < 0.55 ? 'cliff_a' : 'cliff_b';
      props.add(name, x, 0, z, { scale: sc });
      glowLava.add(name, x, 0, z + 0.04, { scale: sc });
      flat(decals, 'shadow_l', x + 0.3, z + 0.4, { scale: sc * 1.4 });
    }
    // and pillar clumps at their feet
    for (let n = 0, tries = 0; n < 5 && tries < 40; tries++) if (lit(rnd() < 0.5 ? 'pillar_a' : 'pillar_b', TRAIL_X + sd * lerp(40, 48, rnd()), rz(), 0.8, 'shadow', 'tall')) n++;
  }

  // ---- dead trees, stumps, steam vents, boulders, rocks, obsidian, ash piles ----
  const spread = (lo, hi, p = 1.3) => TRAIL_X + side() * lerp(lo, hi, rnd() ** p);
  for (let n = 0, tries = 0; n < M.dead && tries < M.dead * 10; tries++) {
    if (rnd() < 0.55 ? lit('dead_tree_a', spread(7, 40), rz(), 0.8, 'shadow', 'tall', { sway: 0.3 }) : big('dead_tree_b', spread(6, 40), rz(), 0.6, 'shadow_s', 'tall', { sway: 0.3 })) n++;
  }
  for (let n = 0, tries = 0; n < M.stumps && tries < M.stumps * 10; tries++) if (lit('stump', spread(5, 36), rz(), 0.4, 'shadow_s', 'mid')) n++;
  for (let n = 0, tries = 0; n < M.vents && tries < M.vents * 12; tries++) {
    const x = spread(6, 30), z = rz();
    if (!lit('vent', x, z, 0.8, null, 'mid')) continue;
    props.add('steam', x, 12 * PX, z + 0.05, { frames: 4, fps: 5 });
    pool(glowLava, x, z + 0.1);
    n++;
  }
  for (let n = 0, tries = 0; n < M.boulders && tries < M.boulders * 12; tries++) if (lit('boulder', spread(6, 44), rz(), 1.1, 'shadow', 'big')) n++;
  for (let n = 0, tries = 0; n < M.obsidian && tries < M.obsidian * 12; tries++) {
    if (rnd() < 0.5 ? big('obsidian_a', spread(6, 40), rz(), 0.6, 'shadow_s', 'mid') : big('obsidian_b', spread(5, 40), rz(), 0.4, null, 'low')) n++;
  }
  for (let n = 0, tries = 0; n < M.rocks && tries < M.rocks * 12; tries++) {
    if (rnd() < 0.55 ? big('rock_a', spread(5, 44), rz(), 0.6, 'shadow_s', 'mid') : big('rock_b', spread(4, 44), rz(), 0.4, null, 'low')) n++;
  }
  for (let n = 0, tries = 0; n < M.ash && tries < M.ash * 10; tries++) if (big(rnd() < 0.5 ? 'ash_a' : 'ash_b', spread(5, 44), rz(), 0.9, null, 'low')) n++;

  // ---- glowing cracks in the rock (flat, animated; around the fight too, never on the road) ----
  for (let n = 0, tries = 0; n < M.cracks && tries < M.cracks * 10; tries++) {
    const x = spread(3, 40, 1.5), z = rz(), q = rnd();
    if (blocked(x, z, 'flat') || Math.abs(x - trailX(f.u - z)) < 2.2) continue;
    const name = q < 0.3 ? 'crack_a' : q < 0.65 ? 'crack_b' : 'crack_c';
    flat(lava, name, x, z, { frames: 3, fps: 3, yaw: (rnd() - 0.5) * 1.2, y: 0.012 });
    if (name !== 'crack_c') pool(glowLava, x, z + 0.2, name === 'crack_a' ? 1.5 : 1);
    n++;
  }

  // ---- tiny things everywhere (the only ones allowed in the camera's lane), and along the road ----
  for (let n = 0, tries = 0; n < 22 && tries < 200; tries++) {
    const x = lerp(-5.2, 7.6, rnd()), z = rz(), q = rnd();
    if (blocked(x, z, 'tiny')) continue;
    if (q < 0.35) props.add('rock_b', x, 0, z); else if (q < 0.5) props.add('obsidian_b', x, 0, z); else if (q < 0.6) props.add('ash_b', x, 0, z);
    else flat(decals, rnd() < 0.5 ? 'rubble' : 'scorch', x, z);
    n++;
  }
  for (let n = 0, tries = 0; n < 30 && tries < 200; tries++) {
    const x = spread(1.5, 44, 1.5), z = rz();
    if (blocked(x, z, 'flat')) continue;
    flat(decals, rnd() < 0.5 ? 'rubble' : 'scorch', x, z);
    n++;
  }
  for (let z = -H; z < H; z += 0.8) {
    const tx = trailX(f.u - z);
    for (const sd of [-1, 1]) {
      if (rnd() > 0.4) continue;
      const x = tx + sd * lerp(1.6, 2.8, rnd()), zz = z + (rnd() - 0.5) * 0.4;
      if (blocked(x, zz, 'tiny')) continue;
      const q = rnd();
      if (q < 0.5) props.add('rock_b', x, 0, zz);
      else if (q < 0.7) props.add('obsidian_b', x, 0, zz);
      else if (q < 0.85) flat(decals, 'rubble', x, zz);
      else if (!blocked(x + sd * 1.2, zz, 'mid') && free(x + sd * 1.2, zz, 0.6)) lit('pillar_c', x + sd * 1.2, zz, 0.6, 'shadow_s', 'mid');
    }
  }

  const g = new THREE.Group();
  for (const b of [decals, lava, onLavaB, props, glowLava, glowRune]) if (b.items.length) g.add(b.build());
  return g;
}

// ---- the far background: ridges, magma rivers, ash clouds, the sleeping mountain -----------------------
// The Rift has its own look at night (the shared night tint is blue and would turn it purple): its own tint
// colours, kept up to date every frame from the shared ones (src/daytime.js), its own sky and fog.
const NIGHT = { scene: 0x7a4a5c, hill: 0x5e3040, cloud: 0x4a2630 };
const FOG_DAY = 0xf2c078, FOG_NIGHT = 0x8c2a24; // the skies' horizon rows
const TINT = { scene: new THREE.Color(1, 1, 1), hill: new THREE.Color(1, 1, 1), cloud: new THREE.Color(1, 1, 1) };
const _c = new THREE.Color();
const mixHex = (a, b, k) => {
  const ch = (sh) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
let lastLook = 0;
/** the Rift's look (ground.onBeforeRender, every frame): tints, actor tints, fog, which sky */
function riftLook(renderer, scene) {
  const n = DAY.night.value;
  TINT.scene.copy(DAY.scene).lerp(_c.setHex(NIGHT.scene), n);
  TINT.hill.copy(DAY.hill).lerp(_c.setHex(NIGHT.hill), n);
  TINT.cloud.copy(DAY.cloud).lerp(_c.setHex(NIGHT.cloud), n);
  // the monsters and the hero follow the red night too (src/daytime.js sets them again on every zone change)
  DAY.actor.copy(TINT.scene).lerp(WHITE, 0.5);
  DAY.hero.copy(TINT.scene).lerp(WHITE, 0.62);
  const fog = mixHex(FOG_DAY, FOG_NIGHT, n);
  if (scene.fog) scene.fog.color.setHex(fog);
  if (scene.background?.isColor) scene.background.setHex(fog);
  if (land.skyDay) { land.skyDay.visible = n < 0.5; land.skyNight.visible = n >= 0.5; }
  // the magma rivers swap frames about once a second, the ash banks creep along
  const now = performance.now() / 1000, dt = Math.min(0.1, now - lastLook);
  lastLook = now;
  if (land.magma) {
    const want = Math.floor(now) % 2 ? land.s.tex.magma2 : land.s.tex.magma;
    if (land.magma.material.map !== want) land.magma.material.map = want;
  }
  if (land.ash) land.ash.material.map.offset.x += dt * 0.0025;
}

// the mountain: a single big billboard far down -z, its eyes glow at night. The camera sees only 120 units far,
// so it stands just inside the ridges ring but is drawn before it, without depth: the ridges, the magma, the ash
// banks and every prop cover it, and it reads as standing behind them all.
const MT_PX = 0.23, MT_X = 6, MT_Y = 2.5, MT_Z = -92;
function makeMountain(s) {
  const g = new THREE.Group();
  const mt = new SpriteBatch(s, { fog: false, tilt: 0, px: MT_PX, tint: TINT.hill, depthWrite: false, renderOrder: -9.7 });
  mt.add('mountain', MT_X, MT_Y, MT_Z);
  const eyes = new SpriteBatch(s, { fog: false, tilt: 0, px: MT_PX, depthWrite: false, renderOrder: -9.65, glow: RUNE_GLOW });
  eyes.add('mountain_eyes', MT_X, MT_Y, MT_Z + 0.2);
  g.add(mt.build(), eyes.build());
  return g;
}

/** rising embers (untinted, they glow) and falling ash: two cheap Points clouds on a loop around the fight */
function makeParticles() {
  const g = new THREE.Group();
  const cloud = (N, cols, size, mat, move) => {
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    const rnd = seeded(N * 7 + 3);
    for (let i = 0; i < N; i++) {
      pos.set([lerp(-26, 26, rnd()), lerp(0, 12, rnd()), lerp(-26, 14, rnd())], i * 3);
      _c.setHex(cols[i % cols.length]);
      col.set([_c.r, _c.g, _c.b], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, sizeAttenuation: true, vertexColors: true, depthWrite: false, ...mat }));
    let last = performance.now();
    pts.onBeforeRender = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const a = geo.attributes.position.array;
      for (let i = 0; i < N; i++) move(a, i, dt, now);
      geo.attributes.position.needsUpdate = true;
    };
    pts.frustumCulled = false;
    return pts;
  };
  // embers drift up with a lazy wobble and start again at the ground
  g.add(cloud(150, [0xfff0b0, 0xffb040, 0xff7a2a, 0xff5020], 0.1, { fog: false, toneMapped: false }, (a, i, dt, now) => {
    a[i * 3 + 1] += dt * (0.5 + (i % 7) * 0.09);
    a[i * 3] += dt * Math.sin(now * 0.0011 + i * 1.7) * 0.35;
    if (a[i * 3 + 1] > 12) a[i * 3 + 1] -= 12;
  }));
  // ash flakes fall slowly, sideways in the hot air (tinted with the scene)
  g.add(cloud(220, [0x9a8a86, 0x7a6a68, 0xb0a29c], 0.08, { color: TINT.scene, opacity: 0.85, transparent: true }, (a, i, dt, now) => {
    a[i * 3 + 1] -= dt * (0.35 + (i % 5) * 0.08);
    a[i * 3] += dt * Math.sin(now * 0.0006 + i) * 0.3;
    if (a[i * 3 + 1] < 0) a[i * 3 + 1] += 12;
  }));
  return g;
}

// ---- the Red Rumble's lair: added to the strip it is fought on ------------------------------------------
// Where the mountain slept: scorched rock split by glowing cracks that run out from under it, lava pools on both
// sides, a ring of tall basalt pillars and broken ruins behind it, the red rock walls closing the back.
function buildLair(s) {
  const rnd = seeded(land.seed ^ 0x7e11a5);
  const snap = (v) => Math.round(v / PX) * PX;
  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -3.9 });
  const lava = new SpriteBatch(s, { tint: WHITE, depthWrite: false, renderOrder: -3.3 });
  const props = new SpriteBatch(s);
  const glowLava = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: LAVA_GLOW });
  const glowRune = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: RUNE_GLOW });
  const flat = (b, name, x, z, o = {}) => b.add(name, snap(x), o.y ?? 0.013, snap(z), { mode: 'flat', ...o });
  const put = (name, x, z, sh = 'shadow', o = {}) => {
    props.add(name, x, 0, z, o);
    if (s.frames[name + '_glow']) (name.startsWith('ruin') ? glowRune : glowLava).add(name + '_glow', x, 0, z + 0.03, o);
    if (sh) flat(decals, sh, x + 0.15, z + 0.08, { y: 0.012, scale: o.scale || 1 });
  };
  // scorch and rubble over the floor, glowing cracks fanning out from under the titan
  for (let i = 0; i < 26; i++) flat(decals, rnd() < 0.5 ? 'scorch' : 'rubble', lerp(-9, 11, rnd()), lerp(-12, 1, rnd()), { y: 0.011 });
  for (let i = 0; i < 9; i++) {
    const a = PI * (0.08 + (0.84 * i) / 8), r = lerp(4.5, 9, rnd());
    const x = 0.8 + Math.cos(a) * r * 1.4, z = -3.6 - Math.sin(a) * r * 0.7 + 2.2;
    if (x > -3.4 && x < 1.6 && z > 0) continue; // never on Miro's spot
    const name = i % 3 === 0 ? 'crack_a' : i % 3 === 1 ? 'crack_b' : 'crack_c';
    flat(lava, name, x, z, { frames: 3, fps: 3, yaw: -a + PI / 2 + (rnd() - 0.5) * 0.5 });
    flat(glowLava, 'glow_pool_lava', x, z + 0.2, { y: 0.02, scale: 1.2 });
  }
  // lava pools on both sides, behind the fight
  for (const [x, z, sc] of [[-9.5, -7.5, 1.6], [11.5, -8.5, 1.8], [-14, -13, 1.4], [16, -14.5, 1.3]]) {
    flat(lava, 'lava_pool_a', x, z, { frames: 4, fps: 3, scale: sc, y: 0.012 });
    flat(glowLava, 'lava_pool_glow', x, z, { y: 0.02, scale: sc });
    for (let t = 0; t < 3; t++) put(rnd() < 0.5 ? 'rock_b' : 'obsidian_b', x + lerp(-2.5, 2.5, rnd()), z + (rnd() < 0.5 ? -1.6 : 1.4), null);
  }
  // a ring of tall basalt pillars behind it, broken ruins among them, vents steaming
  for (let i = 0; i < 13; i++) {
    const a = PI * (1.08 + (0.84 * i) / 12), rr = 11 + rnd() * 2.5;
    const x = 0.8 + Math.cos(a) * rr * 1.35, z = -3.2 + Math.sin(a) * rr * 0.9;
    put(i % 4 === 2 ? 'pillar_b' : 'pillar_a', x, z, 'shadow', { scale: lerp(1.1, 1.5, rnd()) });
    if (i % 3 === 1) put('pillar_c', x * 0.85 + 0.2, z * 0.85 - 0.4, 'shadow_s');
  }
  for (const [n, x, z, sc] of [['ruin_arch', -8.5, -16, 1.4], ['ruin_head', 10.5, -15.5, 1.3], ['ruin_column', -12.5, -11, 1], ['ruin_wall', 14, -10.5, 1]]) {
    put(n, x, z, 'shadow_l', { scale: sc });
    glowRune.add('glow_pool_red', snap(x), 0.02, snap(z + 0.6), { mode: 'flat', scale: 1.4 });
  }
  for (const [x, z] of [[-6.8, -11.5], [8.6, -12.5]]) { put('vent', x, z, null); props.add('steam', x, 12 * PX, z + 0.05, { frames: 4, fps: 5 }); flat(glowLava, 'glow_pool_lava', x, z + 0.1, { y: 0.02 }); }
  for (const [n, x, z, sc] of [['cliff_a', -15, -23, 2.4], ['cliff_b', -5, -25, 2.7], ['cliff_a', 7, -25.5, 2.6], ['cliff_b', 17, -23, 2.4], ['cliff_a', 25, -18, 2.2], ['cliff_b', -24, -18, 2.2]]) {
    props.add(n, x, 0, z, { scale: sc });
    glowLava.add(n, x, 0, z + 0.04, { scale: sc });
  }
  const g = new THREE.Group();
  for (const b of [decals, lava, props, glowLava, glowRune]) if (b.items.length) g.add(b.build());
  return g;
}
function bossLair() {
  if (!land.s) { land.lairPending = true; return; } // the art is still loading: as soon as it is there
  if (!land.root?.parent || land.chunks.length <= BEHIND) return;
  land.lair ||= buildLair(land.s);
  land.chunks[BEHIND].add(land.lair); // a walk moves it to the strip that comes in (travel.start)
}

// sky, ridges, magma, ash, mountain, particles and the ground stay; the strips come and go
const land = { s: null, root: null, ground: null, chunks: [], seed: 1, bias: [1, 1, 1, 1, 1], next: 0, magma: null, ash: null, skyDay: null, skyNight: null, mountain: null, lair: null };
/** the far mountain is the boss: it goes when the Red Rumble stands up in the arena, and is back in a new run */
function mountainShown(on) { if (land.mountain) land.mountain.visible = on; }
function disposeGroup(g) {
  g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return null;
}
function disposeChunk(g) {
  land.root.remove(g);
  if (land.lair && land.lair.parent === g) { g.remove(land.lair); land.lair = disposeGroup(land.lair); }
  disposeGroup(g);
}
// strip i (0 = the first kept, behind the camera) sits at z = (BEHIND - i) * CHUNK: behind is +z, ahead is -z
const placeChunks = (d = 0) => land.chunks.forEach((g, i) => { g.position.z = (BEHIND - i) * CHUNK + d; });
const nextChunk = () => {
  const g = buildChunk(land.s, land.seed + 7919 * land.next, land.bias, land.next++);
  land.root.add(g);
  land.chunks.push(g);
};

/** a fresh land for a new run */
function resetLand(seed) {
  if (!land.s) return;
  for (const g of land.chunks) disposeChunk(g);
  if (land.lair) { land.lair.parent?.remove(land.lair); land.lair = disposeGroup(land.lair); }
  mountainShown(true);
  land.seed = seed >>> 0;
  const rnd = seeded(land.seed ^ 0x9e3779b9);
  land.bias = MOOD_KEYS.map(() => 0.3 + rnd() * 1.4); // this run's taste
  land.chunks = [];
  land.next = 0;
  for (let i = 0; i <= BEHIND + AHEAD; i++) nextChunk();
  placeChunks();
}
let walkBase = 0;
/** walking on: start (adds strips far ahead), k = 0..1 along the way, end (drops the ones behind) */
const travel = {
  ready: () => !!land.s,
  distance: CHUNK * WALK,
  start() {
    if (!land.s) return;
    for (let i = 0; i < WALK; i++) nextChunk();
    placeChunks();
    // the Rumble's lair (built when it was) goes with the strip it will be fought on
    if (land.lair) land.chunks[BEHIND + WALK].add(land.lair);
    walkBase = land.ground.material.map.offset.y;
  },
  step(k) {
    if (!land.s) return;
    const d = k * CHUNK * WALK;
    placeChunks(d);
    const tex = land.ground.material.map;
    tex.offset.y = walkBase + d / (tex.image.width * PX);
  },
  end() {
    if (!land.s) return;
    for (let i = 0; i < WALK; i++) disposeChunk(land.chunks.shift());
    placeChunks();
  },
};

let scenery = null; // built once, re-attached on every setupZone
function decorate(group) {
  if (!scenery) {
    scenery = new THREE.Group();
    land.root = scenery;
    loadScenery('rift', ['ground', 'ridges', 'magma', 'magma2', 'ash', 'sky-day', 'sky-night'])
      .then((s) => {
        land.s = s;
        land.ground = makeGround(s.tex.ground, PX * 64 * 56);
        land.ground.material.color = TINT.scene;
        land.ground.onBeforeRender = riftLook;
        // its own skies (day / night bands painted by the art), swapped in riftLook
        land.skyDay = makeSky(s.tex['sky-day'], { radius: 130, bottom: -24 });
        land.skyNight = makeSky(s.tex['sky-night'], { radius: 130, bottom: -24 });
        const ridges = makeHills(s.tex.ridges, { radius: 100, repeats: 25 });
        ridges.material.color = TINT.hill;
        // the magma rivers: the same ring just in front of the ridges, never tinted, two frames
        land.magma = makeHills(s.tex.magma, { radius: 99, repeats: 25 });
        land.magma.material.color = new THREE.Color(1, 1, 1);
        s.tex.magma2.repeat.copy(s.tex.magma.repeat);
        // the ash cloud banks: a sky ring, like the snow aurora, high over the ridges
        land.ash = makeHills(s.tex.ash, { radius: 102, repeats: 7 });
        land.ash.material.color = TINT.cloud;
        land.ash.position.y += 9;
        land.ash.renderOrder = -9.5;
        land.mountain = makeMountain(s);
        scenery.add(land.skyDay, land.skyNight, land.ash, ridges, land.magma, land.mountain, land.ground, makeParticles());
        resetLand(Math.random() * 2 ** 32);
        if (land.lairPending) { land.lairPending = false; bossLair(); }
      })
      .catch((err) => console.error('rift scenery failed', err));
  }
  group.add(scenery);
}

// =================================================================================================
// ZONE
// =================================================================================================
// Hand-made groups (src/battle.js pickEncounter; the rules are in zones/plains.js above GROUPS), as designed in
// docs/rift-plan.md. night: true groups only come when the cracks glow. Names: i18n 'grp.rift.<id>'.
const GROUPS = [
  { id: 'hotSand', tier: 1, ids: ['cindermite', 'cindermite'] },                              // perfects keep their crusts off
  { id: 'loneHound', tier: 1, ids: ['magmahound'] },                                          // dodge or parry, don't block
  { id: 'crackInRoad', tier: 1, ids: ['cindermite', 'fissureworm'] },                         // hit the slime while the worm hides
  { id: 'houndPack', tier: 2, ids: ['magmahound', 'magmahound'], vengeful: [0, 1] },          // wear both down, finish fast
  { id: 'theHum', tier: 2, ids: ['cindermite', 'rumbletotem', 'cindermite'] },               // kill the totem before the tremors pile up
  { id: 'crystalWall', tier: 2, ids: ['cindermite', 'cindermite', 'rubysentinel'], guard: 2 }, // break the guard or go around it
  { id: 'ringOfFire', tier: 3, ids: ['magmahound', 'rumbletotem', 'magmahound'] },           // totem first, then survive the burns
  { id: 'deepRumble', tier: 3, ids: ['fissureworm', 'rumbletotem', 'rubysentinel'], guard: 2 }, // the hardest normal fight
  { id: 'nightFurnace', tier: 3, ids: ['magmahound', 'fissureworm', 'magmahound'], night: true }, // burns and eruptions
  // ENEMY PASSIVES (src/battle.js): a 4-monster crowd and the new passives
  { id: 'emberSwarm', tier: 2, ids: ['cindermite', 'magmahound', 'cindermite', 'cindermite'] }, // a slime crowd and one hound
  { id: 'totemGuard', tier: 3, ids: ['magmahound', 'rumbletotem', 'rubysentinel'] }, // the totem drives them, the sentinel covers it
  { id: 'rumbleAlone', tier: 'boss', ids: ['rumble'] },
];

export default {
  id: 'rift',
  name: 'The Red Rift',
  theme: { grass: 0x8a3a2a, grass2: 0x7a3224, rock: 0x3a2626, tree: 0x2a1c1c, sky: 0xe6a45c },
  pixelScenery: true, // decorate() brings its own ground, skies, ridges, magma, ash clouds and the walking land
  decorate,
  fog: [26, 96], // a dusty orange haze by day, deep red at night
  // procedural land: a new one every run, and the hero walks on between fights (src/battle.js)
  newLand: (seed) => resetLand(seed),
  travel,
  battles: 4, // + the boss (battle 5)
  groups: GROUPS,
  boss: 'rumble',
  // tremors (src/battle.js tremorRound): how often in this battle (a living monster's def.tremorEvery may make
  // it more often), what happens (the rock fall), and the cracks monsters climb out of
  tremorEvery: (battle) => (battle <= 2 ? 4 : 3),
  tremor,
  openCrack,
  enemies: { cindermite: lavaslime, magmahound, fissureworm, rubysentinel, rumbletotem, rumble, rumblefist },
};
