// Zone 2 – "Whisper Forest". Follows src/CONTRACT.md §2 (Zones) and docs/forest-plan.md.
// The zone that teaches "read the tell": spikes punish blocking (Thornling), the owl feints (Nightwing),
// the stump is armoured and winds up (Stumpkin), the flame wants perfect presses (Wisp, mostly at night).
// Enemies: Puffcap (healer), Thornling, Nightwing, Stumpkin, Wisp and the boss, the Antlered Warden.
// All of them are pixel-art sprites driven by ./sprite-enemy.js:
//   enemies + their props: art/forest-enemies.px.js -> public/sprites/forest-enemies.png/.json
//   boss (layers legs / body / head + props): art/boss-warden.px.js -> public/sprites/warden.png/.json
//   scenery: art/forest.px.js -> public/sprites/forest*.png
import * as THREE from 'three';
import { ease, lerp, squash, settle, front, chest, anim, rootTo, recoil, fire, pick, seeded } from './kit.js';
import { PX, loadScenery, SpriteBatch, makeGround, makeSilhouette } from './scenery.js';
import { loadSpriteSheet, spriteEnemy, spriteLayer, spriteProp } from './sprite-enemy.js';
import { getDaytime, DAY, tickDaytime } from '../daytime.js';
import { t } from '../i18n.js';

const SHEET = 'forest-enemies', BOSS = 'warden';
for (const n of [SHEET, BOSS]) loadSpriteSheet(n);

const PI = Math.PI;
const dodged = (r) => r === 'dodge' || r === 'perfectDodge';
const isNight = () => getDaytime().night > 0.5;

const COL = {
  white: new THREE.Color(1, 1, 1),
  dust: new THREE.Color(0.7, 0.62, 0.45),
  spore: new THREE.Color(0.8, 0.6, 1),
  heal: new THREE.Color(0.5, 1, 0.6),
  thorn: new THREE.Color(0.55, 0.75, 0.35),
  bark: new THREE.Color(0.6, 0.42, 0.28),
  root: new THREE.Color(0.5, 1, 0.55),
  feather: new THREE.Color(0.55, 0.45, 0.85),
  wisp: new THREE.Color(0.45, 0.75, 1),
  moon: new THREE.Color(0.8, 0.92, 1),
  fire: new THREE.Color(1, 0.55, 0.15),
  poison: new THREE.Color(0.55, 0.95, 0.35),
  dirt: new THREE.Color(0.36, 0.25, 0.16),
};
const WARN = 0xff3040; // cue colour for unavoidable moves

/** a free sprite from the enemy sheet that runs on this enemy's clock (so its animation plays) */
const prop = (ctx, name, sheet = SHEET) => spriteProp(sheet, name, { owner: ctx.e });
function drop(ctx, p) {
  ctx.scene.remove(p.object);
  p.dispose();
}
/** the ground under the hero */
const underHero = (ctx) => ctx.heroPos().setY(0);
/** a fresh roll in 0..1 */
const roll = (ctx) => ctx.rand(0, 1);

// SUMMONS (ctx.callIn in src/battle.js): like the Plains' Howl and slime split, some Forest monsters bring more into
// the fight. Never in the zone's first fight, never past the field cap (FIELD_MAX; 4 in a boss fight), and each one
// is rationed per battle (ctx.fight(): this fight's notes) or per monster (e.data):
//   Nightwing  Call of the Night  from battle 3, once a battle: another Nightwing flies in
//   Stumpkin   Sprout             a Thornling digs up beside it, once per Stumpkin
//   Puffcap    Spore Seedling     hit hard or beaten, sometimes a Little Puffcap pops out: 2 a battle at most
//   Wisp       Kindle             at night, once a battle: a spark flares up into a new Wisp
const SUMMON_FROM = 2; // the zone's first fight with summons

// =================================================================================================
// PUFFCAP – a grumpy mushroom, part-time medic. Kill it first.
// frames: idle_0/1, puff_0/1, bonk_0/1, soothe, hurt · prop: spore (anim drift, frame pop)
// =================================================================================================
const puffSoothe = {
  id: 'soothe', name: 'Soothing Spores', weight: 0, ranged: true, // only picked by chooseAttack
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    let target = e, worst = e.hp / e.maxHp;
    for (const o of ctx.enemies()) {
      const r = o.hp / o.maxHp;
      if (r < worst) { worst = r; target = o; }
    }
    sp.show('idle_1');
    await anim(ctx, 0.15);
    sp.show('soothe');
    await anim(ctx, 0.3, (k) => squash(e, 1 + 0.08 * ease.out(k)));
    ctx.sfx('heal');
    const p = target.root.position.clone();
    p.y = target.height * 0.6;
    ctx.fx.burst(p, COL.heal, 12, 3);
    ctx.fx.ring(target.root.position, target.radius * 1.8, 0x7dffa0, 0.5);
    ctx.healEnemy(target, 3);
    await anim(ctx, 0.3, (k) => squash(e, 1.08 - 0.08 * ease.back(k)));
    settle(e);
  },
};

const puffCloud = {
  id: 'sporeCloud', name: 'Spore Cloud', weight: 1.2, ranged: true, minBattle: 2,
  // shakes its cap and lobs a fat ball of spores in a high arc. BLOCK it or step aside: caught in it, Miro is poisoned
  // for 2 turns (strike { poison }: 1 damage at the start of each of his turns). A guard keeps the poison out.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    sp.show('puff_0');
    await anim(ctx, 0.5, (k) => {
      squash(e, 1 + 0.06 * Math.sin(k * PI));
      e.body.position.x = Math.sin(k * 45) * 0.04 * k; // the cap shakes
    });
    e.body.position.x = 0;
    ctx.sfx('spore');
    ctx.hint('Poison spores! BLOCK or DODGE!');
    sp.show('puff_1');
    const ball = prop(ctx, 'spore');
    ball.play('drift');
    ball.scale = 0.75;
    const from = e.root.position.clone();
    from.y = e.height * 0.85;
    anim(ctx, 0.3, (k) => squash(e, lerp(1.08, 1, ease.back(k)))).then(() => sp.play('idle'));
    const res = await fire(ctx, ball.object, from, chest(ctx), {
      dur: 0.75, arc: 1.6, color: COL.poison,
      strike: { damage: Math.max(1, e.atk - 1), dodge: 1.2, block: 1.2, poison: 2, label: 'Spore Cloud' },
    });
    drop(ctx, ball);
    if (res === 'hit') {
      // a green cloud settles over him
      ctx.fx.ring(underHero(ctx), 1.3, 0x8ce860, 0.5);
      ctx.fx.burst(chest(ctx, 1.2), COL.poison, 16, 2.5);
    }
    settle(e);
  },
};

// SPORE BURST (def.onDeath, a passive: 'spores'): beaten, it pops in a cloud of spores. Miro right up close (a melee
// weapon's blow, or a bow / spear run's distance 0) breathes it in: poisoned for 2 turns. Finish it from afar.
// SPORE SEEDLING (SUMMONS): beaten, or hit hard (one blow of HARD_HIT of its max HP), sometimes a Little Puffcap
// pops out of it.
const SEEDLINGS = 2;                         // a battle, at most
const SEED_DEATH = 0.5, SEED_HURT = 0.35;    // chances
const HARD_HIT = 0.35;
function sporeBurst(e, ctx) {
  const at = e.root.position.clone().setY(e.height * 0.5);
  const cloud = prop(ctx, 'spore');
  cloud.show('pop');
  cloud.object.position.copy(at);
  ctx.scene.add(cloud.object);
  ctx.tween(0.8, (k) => {
    cloud.scale = 1.3 + 1.4 * ease.out(k);
    cloud.object.position.y = at.y + 0.6 * k;
  }).then(() => drop(ctx, cloud));
  ctx.sfx('burst');
  ctx.fx.ring(e.root.position.clone().setY(0.05), 2.4, 0xb080ff, 0.55);
  ctx.fx.burst(at, COL.spore, 24, 4.5);
  ctx.fx.burst(at, COL.poison, 10, 3);
  ctx.fx.damageNumber(e.root.position, e.height + 1.5, t('spore.burst'), 'rating miss');
  const d = ctx.dist();
  const near = d != null ? d === 0 : ctx.heroPos().setY(0).distanceTo(e.root.position.clone().setY(0)) < e.radius + 2.2;
  if (near && ctx.poisonHero(2)) ctx.fx.burst(chest(ctx, 1.3), COL.spore, 12, 2.5);
}
function sporeSeedling(e, ctx, chance) {
  const f = ctx.fight();
  if (ctx.battle() < SUMMON_FROM || (f.seedlings || 0) >= SEEDLINGS || roll(ctx) >= chance || !ctx.canCall('puffcapSmall')) return;
  f.seedlings = (f.seedlings || 0) + 1;
  ctx.hint('A little Puffcap pops up!');
  ctx.sfx('seed');
  const from = e.root.position.clone().setY(e.height * 0.6);
  ctx.fx.burst(from, COL.spore, 10, 3);
  ctx.callIn('puffcapSmall', { from, hp: e.maxHp * 0.4 });
}

const puffcap = {
  entrance: 'dig',
  name: 'Puffcap', hp: 11, atk: 3, radius: 0.65, height: 1.7, boss: false,
  sfx: { heal: 'poof', charge: 'poof', shoot: 'poof', spore: 'hiss', burst: 'poof', seed: 'grow' }, // its own voice (see enemySfx in battle.js)
  passives: ['grows', 'spores'], // ENEMY PASSIVES: a mushroom that keeps on growing, and pops when beaten (Spore Burst)
  onDeath(e, ctx) {
    sporeBurst(e, ctx);
    sporeSeedling(e, ctx, SEED_DEATH);
  },
  onHurt(e, n, ctx) {
    if (n >= e.maxHp * HARD_HIT) sporeSeedling(e, ctx, SEED_HURT);
  },
  build(e) {
    spriteEnemy(e, SHEET, 'puffcap', { burst: 0x58c8c0 }).play('idle');
    e.data.lastHeal = -9;
    e.data.turn = 0;
  },
  idle(e) {
    e.sprite.play('idle');
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    let hurt = false;
    for (const o of ctx.enemies()) if (o.hp <= o.maxHp * 0.6) hurt = true;
    if (hurt && d.turn - d.lastHeal >= 3 && ctx.rand(0, 1) < 0.6) {
      d.lastHeal = d.turn;
      return puffSoothe;
    }
    return pick(ctx, puffcap.attacks);
  },
  attacks: [
    {
      id: 'sporePuff', name: 'Spore Puff', weight: 2, ranged: true,
      // a cloud drifts over, HOVERS for an unpredictable moment, then swells and pops.
      // Gas: step out of it. Blocking barely helps and it can never be parried. Caught in it, Miro is blinded
      // (strike { blind }: no timing rings for a while, src/battle.js HERO STATUS).
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        sp.show('puff_0');
        await anim(ctx, 0.5, (k) => squash(e, 1 + 0.08 * ease.out(k)));
        ctx.sfx('bounce');
        ctx.hint('DODGE!');
        sp.show('puff_1');
        const cloud = prop(ctx, 'spore');
        cloud.play('drift');
        const from = e.root.position.clone();
        from.y = 1.6;
        const hover = front(ctx, 1.3);
        hover.y = 1.7;
        const target = chest(ctx);
        cloud.object.position.copy(from);
        ctx.scene.add(cloud.object);
        anim(ctx, 0.3, (k) => squash(e, lerp(1.08, 1, ease.back(k)))).then(() => sp.play('idle'));
        await anim(ctx, 0.95, (k) => {
          cloud.object.position.lerpVectors(from, hover, ease.out(k));
          cloud.object.position.y += Math.sin(k * PI * 3) * 0.12;
          cloud.scale = 0.6 + 0.4 * k;
        });
        const stall = ctx.rand(0.25, 0.95);
        await anim(ctx, stall, (k) => { cloud.object.position.y = hover.y + Math.sin(k * stall * 9) * 0.08; });
        ctx.cue(target, 0.45);
        const h0 = cloud.object.position.clone();
        await anim(ctx, 0.45, (k) => {
          cloud.object.position.lerpVectors(h0, target, ease.in(k));
          cloud.scale = 1 + 0.5 * ease.in(k);
        });
        cloud.show('pop');
        await ctx.strike({ damage: e.atk, dodge: 1.3, block: 0.5, parry: false, blind: true, label: 'Spore Puff' }); // spores in the eyes: no rings for a while
        ctx.fx.burst(target, COL.spore, 14, 3.5);
        drop(ctx, cloud);
        settle(e);
      },
    },
    {
      id: 'capBonk', name: 'Cap Bonk', weight: 1.5,
      // waddles over, a long lean back, then a snappy headbutt. Slow tell, quick hit: block it.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        sp.show('idle_1');
        for (const g of [3.0, 2.2, 1.5]) {
          ctx.sfx('slimeHop');
          await ctx.hop(front(ctx, g), 0.24, 0.25);
        }
        ctx.hint('BLOCK!');
        ctx.cue(chest(ctx), 0.75);
        sp.show('bonk_0');
        await anim(ctx, 0.63, (k) => { e.body.position.z = -0.2 * ease.out(k); });
        sp.show('bonk_1');
        await anim(ctx, 0.12, (k) => { e.body.position.z = lerp(-0.2, 0.55, k); });
        const res = await ctx.strike({ damage: e.atk + 1, dodge: 0.8, block: 1.3, label: 'Cap Bonk' });
        ctx.sfx('punch');
        if (res === 'parry') { e.body.position.z = 0; sp.show('hurt'); await recoil(ctx); }
        else await anim(ctx, 0.25, (k) => { e.body.position.z = 0.55 * (1 - k); });
        sp.show('idle_0');
        await ctx.goHome();
        settle(e);
      },
    },
    puffCloud,
    puffSoothe,
  ],
};

// SPORE SEEDLING: a Little Puffcap, the same mushroom at 60% (ctx.callIn sets its HP to 40% of the big one's). It
// bonks and spits spores but never heals, seeds or bursts. Not in the bestiary (it is the Puffcap).
const SMALL_CAP = 0.6;
const puffcapSmall = {
  hidden: true,
  entrance: 'dig',
  name: 'Little Puffcap', hp: 5, atk: 2, radius: 0.65 * SMALL_CAP, height: 1.7 * SMALL_CAP, boss: false,
  sfx: { charge: 'poof', shoot: 'poof', spore: 'hiss' }, // its own voice (see enemySfx in battle.js)
  build(e) { spriteEnemy(e, SHEET, 'puffcap', { burst: 0x58c8c0, scale: SMALL_CAP }).play('idle'); },
  idle: puffcap.idle,
  attacks: [puffcap.attacks[1], puffCloud], // Cap Bonk, Spore Cloud
};

// =================================================================================================
// THORNLING – a bramble ball with one eye. Spiky: blocking it hurts, so dodge.
// frames: idle_0/1, volley_0..3, hurt · anim roll · prop: needle
// =================================================================================================
// BURROW: like the Dune Worm (src/zones/desert.js), it digs in for a turn (e.burrowed: no move can pick it; a dark
// hole marks where it is), then tunnels over and bursts up under Miro (Burst Up).
const DIG_EVERY = 3;   // its turns between two burrows, at least
const DIG_CHANCE = 0.3;
const HOLE = new THREE.CircleGeometry(1, 12);
/** the hole it sits in while it is under (a child of its root: it goes wherever it goes, and with it) */
function thornHole(e, on) {
  let h = e.data.hole;
  if (on && !h) {
    h = new THREE.Mesh(HOLE, new THREE.MeshBasicMaterial({ color: 0x1e140c, transparent: true, opacity: 0.85, depthWrite: false }));
    h.rotation.x = -PI / 2;
    h.position.y = 0.03;
    h.scale.set(0.55, 0.45, 1);
    h.renderOrder = -1;
    e.root.add(h);
    e.data.hole = h;
  }
  if (h) h.visible = !!on;
}
/** out of sight (under the ground) or back */
function thornShow(e, on) {
  e.sprite.mesh.visible = on && e.sprite.ready;
  if (e.shadow) e.shadow.visible = on;
}

const thornBurrow = {
  id: 'burrow', name: 'Burrow', weight: 0, ranged: true, // only picked by chooseAttack
  // curls up, spins and screws itself into the ground. No blow this turn.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('It digs underground!');
    ctx.sfx('dig');
    sp.play('roll', { restart: true, speed: 0.6 });
    const at = e.root.position.clone().setY(0.2);
    await anim(ctx, 0.6, (k) => {
      sp.speed = 0.6 + 1.6 * k;
      squash(e, 1 - 0.85 * ease.in(k));
      if (roll(ctx) < 0.35) ctx.fx.burst(at, COL.dirt, 2, 3, true);
    });
    ctx.fx.burst(at, COL.dirt, 12, 4);
    ctx.shake(0.12);
    e.burrowed = true;
    thornShow(e, false);
    thornHole(e, true);
    settle(e);
  },
};

const thornErupt = {
  id: 'burstUp', name: 'Burst Up', weight: 0, ranged: true, // only picked by chooseAttack (always, while it is under)
  // the hole closes, the ground cracks under Miro for an uneven moment, then it bursts up under him. Block or dodge.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    const spot = front(ctx, 0.1);
    const at = underHero(ctx).lerp(spot, 0.6); // the cracks: at his feet, on the side it comes up
    thornHole(e, false);
    ctx.hint('The ground cracks under you!');
    ctx.sfx('rumble');
    // it tunnels over (unseen: only its bar slides along), a trail of dirt behind
    const from = e.root.position.clone();
    await anim(ctx, 0.5, (k) => {
      e.root.position.lerpVectors(from, spot, ease.inOut(k));
      if (roll(ctx) < 0.4) ctx.fx.burst(e.root.position.clone().setY(0.1), COL.dirt, 1, 2.5, true);
    });
    // the ground cracks: a dark patch opens at his feet, rings and grit, more and more
    const crack = new THREE.Mesh(HOLE, new THREE.MeshBasicMaterial({ color: 0x2a1a0e, transparent: true, opacity: 0, depthWrite: false }));
    crack.rotation.x = -PI / 2;
    crack.position.copy(at).setY(0.03);
    crack.renderOrder = -1;
    ctx.scene.add(crack);
    const tell = ctx.rand(0.55, 0.95);
    let next = 0;
    await anim(ctx, tell, (k) => {
      const s = 0.4 + 0.8 * ease.out(k) + 0.04 * Math.sin(k * 60);
      crack.scale.set(s, s * 0.75, 1);
      crack.material.opacity = 0.8 * Math.min(1, k * 3);
      if (k >= next) {
        next = k + 0.18;
        ctx.fx.ring(at.clone().setY(0.04), 0.6 + 0.7 * k, 0xa07848, 0.3);
        ctx.fx.burst(at.clone().setY(0.15), COL.dirt, 4 + Math.round(5 * k), 3);
        ctx.sfx('rumble');
      }
      ctx.shake(0.04 + 0.05 * k);
    });
    ctx.hint('BLOCK or DODGE!');
    ctx.cue(chest(ctx), 0.4);
    await anim(ctx, 0.3, () => { if (roll(ctx) < 0.6) ctx.fx.burst(at.clone().setY(0.15), COL.dirt, 3, 3.5); });
    ctx.scene.remove(crack);
    crack.material.dispose();
    // up!
    e.burrowed = false;
    sp.show('volley_3');
    thornShow(e, true);
    await anim(ctx, 0.1, (k) => { e.body.position.y = lerp(-1.2, 0.6, k); squash(e, 1.2); });
    const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.2, block: 1.1, label: 'Burst Up' });
    ctx.sfx('erupt');
    ctx.shake(0.3);
    ctx.fx.ring(at.clone().setY(0.05), 1.4, 0xd8b890, 0.35);
    ctx.fx.burst(at.clone().setY(0.4), res === 'hit' ? COL.thorn : COL.dirt, 14, 5);
    sp.show('idle_1');
    await anim(ctx, 0.25, (k) => { e.body.position.y = 0.6 * (1 - ease.in(k)); squash(e, lerp(1.2, 1, k)); });
    settle(e);
    if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
    sp.show('idle_1');
    await ctx.goHome();
    settle(e);
  },
};

const thornling = {
  entrance: 'dig',
  name: 'Thornling', hp: 7, atk: 2, radius: 0.55, height: 1.5, boss: false,
  sfx: { shoot: 'sting', charge: 'creak', dig: 'rock', rumble: 'crackle', erupt: 'thud' }, // its own voice (see enemySfx in battle.js)
  passives: ['spiky'], // ENEMY PASSIVES: a sprout covered in thorns
  build(e) {
    spriteEnemy(e, SHEET, 'thornling', { burst: 0x5a8a3a }).play('idle');
    e.data.turn = 0;
    e.data.lastDig = -DIG_EVERY;
  },
  idle(e) {
    e.sprite.play('idle');
    e.sprite.rot = 0;
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
    // under the ground: unseen, its hole puffs a little dirt now and then
    thornShow(e, !e.burrowed);
    thornHole(e, e.burrowed);
    if (e.burrowed && Math.random() < 0.04) e.ctx.fx.burst(e.root.position.clone().setY(0.1), COL.dirt, 1, 2, true);
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    if (e.burrowed) return thornErupt;
    if (ctx.battle() >= 2 && !e.rageNow && d.turn - d.lastDig >= DIG_EVERY && roll(ctx) < DIG_CHANCE) {
      d.lastDig = d.turn;
      return thornBurrow;
    }
    return null; // the weighted pick of the rest
  },
  attacks: [
    {
      id: 'spineVolley', name: 'Spine Volley', weight: 2, ranged: true,
      // puffs up, then three quick needles with uneven gaps. They go through a guard: dodge only.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.sfx('slimeHop');
        await ctx.hop(front(ctx, 4.2), 0.3, 0.5);
        ctx.hint('DODGE!');
        sp.show('volley_0');
        await anim(ctx, 0.4, (k) => squash(e, 1 + 0.1 * ease.out(k)));
        settle(e);
        for (let i = 1; i <= 3; i++) {
          sp.show('volley_' + i);
          ctx.sfx('shoot');
          const needle = prop(ctx, 'needle');
          const from = e.root.position.clone();
          from.y = 0.9;
          const to = chest(ctx);
          needle.aim(from, to);
          anim(ctx, 0.1).then(() => sp.show('volley_0'));
          await fire(ctx, needle.object, from, to, {
            dur: 0.36, color: COL.thorn,
            strike: { damage: Math.max(1, e.atk - 1), dodge: 1.1, block: 0, parry: false, poison: 2, label: 'Spine' }, // a needle that lands poisons (2 turns)
          });
          needle.dispose();
          if (i < 3) await ctx.wait(ctx.rand(0.08, 0.34));
        }
        sp.show('idle_1');
        await ctx.goHome();
        settle(e);
      },
    },
    {
      id: 'rollPrick', name: 'Roll Prick', weight: 1.5,
      // revs on the spot, then rolls in. You can block it, but the thorns still prick (1 damage).
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.sfx('slimeHop');
        await ctx.hop(front(ctx, 3.4), 0.3, 0.5);
        sp.play('roll', { restart: true, speed: 0.35 });
        await anim(ctx, ctx.rand(0.35, 0.7), (k) => {
          sp.speed = 0.35 + 0.9 * k;
          e.body.position.x = Math.sin(k * 40) * 0.03;
        });
        e.body.position.x = 0;
        ctx.sfx('charge');
        ctx.cue(chest(ctx), 0.5);
        await rootTo(ctx, front(ctx, 0.6), 0.5, ease.in, (k) => { sp.speed = 1.2 + 0.8 * k; });
        const res = await ctx.strike({ damage: e.atk, dodge: 1.2, block: 1, thorns: 1, label: 'Roll Prick' });
        ctx.fx.burst(e.root.position.clone().setY(0.5), COL.thorn, 6, 3);
        if (dodged(res)) await rootTo(ctx, front(ctx, -1.6), 0.3, ease.out, (k) => { sp.speed = 2 - 1.4 * k; });
        else if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.show('idle_1');
        await ctx.goHome();
        settle(e);
      },
    },
    thornBurrow,
    thornErupt,
  ],
};

// =================================================================================================
// NIGHTWING – a big-eyed owl. Its dive feints. At night: +1 ATK and everything a little faster.
// anim fly · frames: rise, dive, pull, rake_0/1, hurt   (anchored at the body's centre: it hovers)
// =================================================================================================
const OWL_Y = 1.9;
const SCREECH_CHANCE = 0.22, CALL_CHANCE = 0.2;

const owlScreech = {
  id: 'screech', name: 'Screech', weight: 0, ranged: true, // only picked by chooseAttack
  // climbs, fluffs up and SCREECHES: rings of sound roll over the ground to Miro. Dodge them; a guard takes the blow
  // but not the noise: caught (hit or blocked), he is blinded for 2 turns (strike { blind }: no timing rings, src/battle.js
  // HERO STATUS; once per monster a battle).
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    sp.show('rise');
    await anim(ctx, 0.5, (k) => {
      e.body.position.y = lerp(OWL_Y, OWL_Y + 0.6, ease.out(k));
      squash(e, 1 + 0.1 * ease.out(k));
    });
    ctx.hint('A screech! It blinds!');
    sp.show('pull');
    await ctx.hang(0.1, 0.4);
    ctx.sfx('screech');
    const from = e.root.position.clone().setY(0.05), to = underHero(ctx).setY(0.05);
    const dur = 0.55;
    ctx.cue(chest(ctx), dur);
    let next = 0;
    await anim(ctx, dur, (k) => {
      e.body.position.x = Math.sin(k * 80) * 0.04; // shaking with it
      if (k >= next) {
        next = k + 0.16;
        ctx.fx.ring(from.clone().lerp(to, k), 0.5 + 0.9 * k, 0xd8c8ff, 0.3);
      }
    });
    e.body.position.x = 0;
    const res = await ctx.strike({ damage: Math.max(1, e.atk - 2), dodge: 1.2, block: 1, blind: true, label: 'Screech' });
    ctx.fx.burst(chest(ctx, 1.4), res === 'hit' || res === 'block' ? COL.feather : COL.dust, 8, 3);
    sp.play('fly');
    const y0 = e.body.position.y;
    await anim(ctx, 0.35, (k) => { e.body.position.y = lerp(y0, OWL_Y, ease.out(k)); squash(e, lerp(1.1, 1, k)); });
    settle(e);
    e.body.position.y = OWL_Y;
  },
};

const owlLeech = {
  id: 'leechBite', name: 'Leech Bite', weight: 1.2, minBattle: 2,
  // glides in low, hangs with its beak open for an uneven beat, then bites: BLOCK it. What it takes from Miro it drinks
  // (strike { leech }: it heals that much, a green +N).
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    const f = e.data.night ? 0.82 : 1;
    ctx.hint('BLOCK!');
    sp.play('fly');
    await rootTo(ctx, front(ctx, 1.2), 0.55 * f, ease.inOut, (k) => { e.body.position.y = lerp(OWL_Y, 1.4, ease.inOut(k)); });
    sp.show('rake_0');
    await ctx.hang(0.1, 0.45);
    const wind = 0.5 * f;
    ctx.cue(chest(ctx), wind);
    await anim(ctx, wind - 0.1, (k) => { e.body.position.z = -0.3 * ease.out(k); });
    sp.show('rake_1');
    await anim(ctx, 0.1, (k) => { e.body.position.z = lerp(-0.3, 0.5, k); });
    const res = await ctx.strike({ damage: e.atk, dodge: 0.9, block: 1.2, leech: true, label: 'Leech Bite' });
    ctx.sfx('bite');
    if (res === 'hit') ctx.hint('It drinks your strength!');
    if (res === 'parry') { e.body.position.z = 0; sp.show('hurt'); await recoil(ctx); }
    sp.play('fly');
    const y0 = e.body.position.y, z0 = e.body.position.z;
    await anim(ctx, 0.25, (k) => { e.body.position.y = lerp(y0, OWL_Y, k); e.body.position.z = z0 * (1 - k); });
    await rootTo(ctx, e.home, 0.55 * f, ease.inOut);
  },
};

const owlCall = {
  id: 'callOfTheNight', name: 'Call of the Night', weight: 0, ranged: true, // only picked by chooseAttack
  // rises and hoots into the dark: another Nightwing flies in (SUMMONS; from battle 3, once a battle). No blow this turn.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('Another Nightwing is coming! Get ready!');
    sp.show('rise');
    ctx.sfx('call');
    await anim(ctx, 0.5, (k) => { e.body.position.y = lerp(OWL_Y, OWL_Y + 0.5, ease.out(k)); });
    ctx.sfx('screech', { gain: 0.5 });
    sp.show('pull');
    await anim(ctx, 0.7, (k) => {
      squash(e, 1 + 0.12 * Math.sin(k * PI));
      e.body.position.x = Math.sin(k * 50) * 0.02;
    });
    settle(e);
    e.body.position.y = OWL_Y + 0.5;
    sp.play('fly');
    const p = ctx.callIn('nightwing');
    await anim(ctx, 0.35, (k) => { e.body.position.y = lerp(OWL_Y + 0.5, OWL_Y, ease.out(k)); });
    await p;
  },
};

const nightwing = {
  entrance: 'fly',
  name: 'Nightwing', hp: 8, atk: 3, radius: 0.75, height: 3.0, boss: false, fast: true, // DISTANCE (bow): dashes all the way in and attacks in the same turn
  sfx: { charge: 'flap', bounce: 'flap', shoot: 'whoosh', screech: 'alert', bite: 'bite', call: 'flap' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    spriteEnemy(e, SHEET, 'nightwing', { burst: 0x6a58b0 }).play('fly');
    e.body.position.y = OWL_Y;
    e.data.night = isNight();
    if (e.data.night) e.atk += 1;
  },
  idle(e) {
    const sp = e.sprite;
    sp.play('fly');
    sp.rot = 0;
    e.body.position.set(0, OWL_Y + Math.sin(e.t * 2.4) * 0.14, 0);
    e.body.scale.set(1, 1, 1);
  },
  chooseAttack(e, ctx) {
    // Call of the Night (once a battle, from the 3rd fight), Screech (once it has blinded him it stops), never on its
    // LOW-HP RAGE turn (that one is a blow) and never two screeches running
    const d = e.data, f = ctx.fight(), b = ctx.battle();
    if (b >= 3 && !e.rageNow && !f.owlCalled && !e.summoned && ctx.canCall('nightwing') && roll(ctx) < CALL_CHANCE) {
      f.owlCalled = true;
      return owlCall;
    }
    if (b >= 2 && !e.rageNow && !e.blinded && d.last !== owlScreech && roll(ctx) < SCREECH_CHANCE) d.last = owlScreech;
    else d.last = pick(ctx, nightwing.attacks);
    return d.last;
  },
  attacks: [
    {
      id: 'feintDive', name: 'Feint Dive', weight: 2,
      // climbs, tucks in and dives… and more often than not pulls up short and comes in a beat later.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        const f = e.data.night ? 0.82 : 1;
        const top = 3.6;
        sp.play('fly');
        await rootTo(ctx, front(ctx, 3.4), 0.6 * f, ease.inOut, (k) => { e.body.position.y = lerp(OWL_Y, top, ease.inOut(k)); });
        sp.show('rise');
        await anim(ctx, 0.42 * f, (k) => { e.body.position.y = top + 0.3 * ease.out(k); });
        ctx.hint('DODGE!');
        ctx.sfx('charge');
        let y = top + 0.3;
        if (ctx.rand(0, 1) < 0.65) {
          // the fake: half a dive, a hard pull-up, a short hang
          sp.show('dive');
          await rootTo(ctx, front(ctx, 2.2), 0.2 * f, ease.in, (k) => { e.body.position.y = lerp(y, 2.3, k); });
          sp.show('pull');
          ctx.sfx('bounce');
          await anim(ctx, 0.34 * f, (k) => { e.body.position.y = 2.3 + 0.9 * ease.out(k); });
          sp.play('fly');
          await ctx.wait(ctx.rand(0.1, 0.32) * f);
          y = 3.2;
        }
        const dur = 0.38 * f;
        ctx.cue(chest(ctx), dur);
        sp.show('dive');
        await rootTo(ctx, front(ctx, 0.5), dur, ease.in, (k) => { e.body.position.y = lerp(y, 1.0, ease.in(k)); });
        const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.2, block: 0.7, label: 'Feint Dive' });
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        else if (dodged(res)) {
          ctx.fx.burst(e.root.position, COL.dust, 6, 3);
          sp.show('hurt');
          await anim(ctx, 0.25, (k) => { e.body.position.y = 0.7 + 0.3 * Math.sin(k * PI); });
        } else ctx.fx.burst(chest(ctx), COL.feather, 6, 3);
        sp.play('fly');
        const y0 = e.body.position.y;
        await anim(ctx, 0.3, (k) => { e.body.position.y = lerp(y0, OWL_Y, ease.out(k)); });
        await rootTo(ctx, e.home, 0.55 * f, ease.inOut);
      },
    },
    {
      id: 'talonRake', name: 'Talon Rake', weight: 1.5,
      // swoops in low and rakes twice: slow – quick. Built to be blocked.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        const f = e.data.night ? 0.82 : 1;
        ctx.hint('BLOCK!');
        sp.play('fly');
        await rootTo(ctx, front(ctx, 1.5), 0.55 * f, ease.inOut, (k) => { e.body.position.y = lerp(OWL_Y, 1.5, ease.inOut(k)); });
        const winds = [0.5 * f, 0.3 * f];
        let res;
        for (let i = 0; i < 2; i++) {
          sp.show('rake_0');
          if (i) await ctx.hang(0.05, 0.45); // DELAYED HIT: the quick second rake hangs back for an uneven moment
          ctx.cue(chest(ctx), winds[i]);
          await anim(ctx, winds[i] - 0.1, (k) => { e.body.position.z = -0.3 * ease.out(k); });
          sp.show('rake_1');
          ctx.sfx('shoot');
          await anim(ctx, 0.1, (k) => { e.body.position.z = lerp(-0.3, 0.5, k); });
          res = await ctx.strike({ damage: Math.max(1, e.atk - 1), dodge: 0.9, block: 1.2, label: 'Talon' });
          ctx.sfx('punch');
          if (res === 'parry') break;
        }
        if (res === 'parry') { e.body.position.z = 0; sp.show('hurt'); await recoil(ctx); }
        sp.play('fly');
        const y0 = e.body.position.y, z0 = e.body.position.z;
        await anim(ctx, 0.25, (k) => { e.body.position.y = lerp(y0, OWL_Y, k); e.body.position.z = z0 * (1 - k); });
        await rootTo(ctx, e.home, 0.55 * f, ease.inOut);
      },
    },
    owlLeech,
    owlScreech,
    owlCall,
  ],
};

// =================================================================================================
// STUMPKIN – a living tree stump in bark armour (armor 2: Lunge pierces it). Slow and heavy.
// frames: idle_0/1, snare_0/1, slam_0/1/2, hurt · anim charge · prop: roots (frames glow, 0, 1)
// =================================================================================================
const stumpSnare = {
  id: 'rootSnare', name: 'Root Snare', weight: 2, ranged: true,
  // its eyes and fingers glow, a ring lights up under the hero, then roots burst through. Dodge only.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    sp.show('snare_0');
    ctx.sfx('charge');
    const roots = prop(ctx, 'roots');
    roots.show('glow');
    roots.object.position.copy(underHero(ctx));
    ctx.scene.add(roots.object);
    ctx.hint('DODGE!');
    const tell = ctx.rand(0.45, 0.8);
    await anim(ctx, tell, (k) => { roots.scale = 0.8 + 0.2 * Math.abs(Math.sin(k * 14)); });
    roots.scale = 1;
    ctx.cue(chest(ctx), 0.4);
    sp.show('snare_1'); // both hands go into the ground
    ctx.shake(0.1);
    await anim(ctx, 0.33);
    roots.show('0');
    await anim(ctx, 0.07);
    roots.show('1');
    const res = await ctx.strike({ damage: e.atk, dodge: 1.3, block: 0, parry: false, label: 'Root Snare' });
    ctx.sfx('slam');
    ctx.fx.burst(roots.object.position.clone().setY(0.4), res === 'hit' ? COL.root : COL.dust, 8, 4);
    await anim(ctx, 0.3);
    roots.show('0');
    sp.show('idle_1');
    await anim(ctx, 0.12);
    drop(ctx, roots);
    settle(e);
  },
};

const stumpSlam = {
  id: 'barkSlam', name: 'Bark Slam', weight: 0, charge: true,
  // turn 1: rocks and creaks, winding up (⚠). turn 2: lumbers over and slams. Cleave staggers it.
  async chargeUp(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.sfx('charge');
    ctx.hint('⚠ Stumpkin is winding up!');
    sp.play('charge', { restart: true, speed: 0.5 });
    await anim(ctx, 0.9, (k) => {
      sp.speed = 0.5 + 0.8 * k;
      squash(e, 1 - 0.06 * Math.sin(k * PI));
    });
    ctx.fx.burst(e.root.position.clone().setY(1), COL.bark, 10, 4);
    e.data.charging = true;
    settle(e);
  },
  async chargeCancel(ctx) {
    const e = ctx.e, sp = e.sprite;
    e.data.charging = false;
    ctx.sfx('miss');
    ctx.fx.burst(e.root.position.clone().setY(1.2), COL.bark, 12, 5);
    sp.show('hurt');
    await anim(ctx, 0.9, (k) => { e.body.position.x = Math.sin(k * PI * 8) * 0.12 * (1 - k); });
    settle(e);
  },
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    e.data.charging = false;
    ctx.hint('BRACE!');
    sp.show('slam_0');
    for (const g of [3.2, 1.9]) {
      ctx.sfx('slam');
      await ctx.hop(front(ctx, g), 0.4, 0.5);
      ctx.shake(0.15);
    }
    ctx.sfx('charge');
    ctx.cue(chest(ctx), 0.7, WARN);
    sp.show('slam_1');
    await anim(ctx, 0.6, (k) => {
      e.body.position.z = -0.25 * ease.out(k);
      e.body.position.x = Math.sin(k * 50) * 0.03 * k;
    });
    e.body.position.x = 0;
    sp.show('slam_2');
    await anim(ctx, 0.1, (k) => { e.body.position.z = lerp(-0.25, 0.5, k); });
    await ctx.strike({ damage: Math.round(e.atk * 2), dodge: 0, block: 0, parry: false, label: 'Bark Slam' });
    ctx.sfx('slam');
    ctx.shake(0.5);
    ctx.fx.ring(chest(ctx).setY(0), 2.2, 0xd8b890, 0.4);
    ctx.fx.burst(chest(ctx), COL.bark, 16, 6);
    await anim(ctx, 0.35, (k) => { e.body.position.z = 0.5 * (1 - k); });
    sp.show('idle_1');
    await ctx.goHome(0.6);
    ctx.shake(0.15);
    settle(e);
  },
};

// ACORN TOSS: it lobs an acorn to an ally, who wears it as a little shell: +1 armour for the rest of the fight (once
// per monster; e.acorn shows it in the monster's close-up, the armour line counts it).
// The acorn is the Acorn relic's own pixel icon (public/ui/icons.png, cell 6,10), as a billboard.
const ACORN_CHANCE = 0.25, SPROUT_CHANCE = 0.25;
let acornTex = null;
function acornSprite() {
  if (!acornTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    acornTex = new THREE.CanvasTexture(c);
    acornTex.magFilter = acornTex.minFilter = THREE.NearestFilter;
    acornTex.colorSpace = THREE.SRGBColorSpace;
    const img = new Image();
    img.onload = () => { c.getContext('2d').drawImage(img, 6 * 16, 10 * 16, 16, 16, 0, 0, 16, 16); acornTex.needsUpdate = true; };
    img.src = import.meta.env.BASE_URL + 'ui/icons.png';
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: acornTex, transparent: true, alphaTest: 0.5 }));
  s.scale.setScalar(0.7);
  return s;
}
if (typeof document !== 'undefined') acornSprite().material.dispose(); // load the icon early
/** who gets the acorn: the most hurt ally without one (never a boss, nor another bark-armoured Stumpkin) */
const acornFor = (ctx) => ctx.enemies().filter((o) => o !== ctx.e && o.typeId !== 'stumpkin' && !o.decoy && !o.boss && !o.burrowed && !o.acorn)
  .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] || null;

const stumpAcorn = {
  id: 'acornToss', name: 'Acorn Toss', weight: 0, ranged: true, // only picked by chooseAttack
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    const ally = acornFor(ctx);
    if (!ally) { await stumpSnare.run(ctx); return; }
    sp.show('snare_0');
    await anim(ctx, 0.45, (k) => squash(e, 1 - 0.08 * Math.sin(k * PI)));
    ctx.sfx('acorn');
    sp.show('idle_1');
    const nut = acornSprite();
    const from = e.root.position.clone().setY(e.height * 0.85);
    const to = ally.root.position.clone().setY(Math.max(ally.height * 0.45, ally.body.position.y));
    ctx.scene.add(nut);
    await anim(ctx, 0.65, (k) => {
      nut.position.lerpVectors(from, to, k);
      nut.position.y += Math.sin(k * PI) * 1.8;
      nut.material.rotation = k * 9;
    });
    ctx.scene.remove(nut);
    nut.material.dispose();
    if (ally.alive) {
      ally.armor += 1;
      ally.acorn = true;
      ally.jolt = 0.15;
      ctx.sfx('shell');
      ctx.hint('An acorn shell!');
      ctx.fx.ring(ally.root.position, ally.radius * 1.6, 0xd8a050, 0.45);
      ctx.fx.burst(to, COL.bark, 12, 3);
      ctx.fx.damageNumber(ally.root.position, ally.height + 0.9, t('acorn.up'), 'shiny');
    }
    await anim(ctx, 0.3);
    settle(e);
  },
};

const stumpSprout = {
  id: 'sprout', name: 'Sprout', weight: 0, ranged: true, // only picked by chooseAttack
  // both hands go into the ground, its eyes glow, and a Thornling digs its way up beside it (SUMMONS: once per
  // Stumpkin a battle, from the zone's 2nd fight). No blow this turn.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('A Thornling sprouts!');
    sp.show('snare_0');
    ctx.sfx('charge');
    await anim(ctx, 0.5, (k) => squash(e, 1 + 0.05 * Math.sin(k * PI * 2)));
    sp.show('snare_1');
    ctx.shake(0.12);
    ctx.sfx('sprout');
    ctx.fx.burst(e.root.position.clone().setY(0.3), COL.root, 10, 3);
    await ctx.callIn('thornling');
    sp.show('idle_1');
    await anim(ctx, 0.2);
    settle(e);
  },
};

// REGROW (def.afterTurn, a passive: 'regrow'): after each of its turns in which nothing hit it (e.hitSince, set by
// damageEnemy in src/battle.js), it heals REGROW HP. Leaving it alone lets it grow back.
const REGROW = 2;

const stumpkin = {
  entrance: 'dig',
  name: 'Stumpkin', hp: 16, atk: 3, radius: 1.0, height: 2.8, boss: false, armor: 2,
  sfx: { charge: 'creak', slam: 'thud', regrow: 'grow', acorn: 'whoosh', shell: 'rock', sprout: 'crackle' }, // its own voice (see enemySfx in battle.js)
  stepUp: true, // ENEMY PASSIVES: the armoured stump covers a hurt friend
  passives: ['regrow'], // ENEMY PASSIVES: and grows back when left alone
  async afterTurn(e, ctx) {
    const fresh = !e.hitSince;
    e.hitSince = false;
    if (!fresh || e.hp >= e.maxHp) return;
    ctx.sfx('regrow');
    ctx.fx.ring(e.root.position, e.radius * 1.5, 0x7dffa0, 0.45);
    ctx.fx.burst(e.root.position.clone().setY(e.height * 0.5), COL.root, 12, 2.5);
    ctx.healEnemy(e, Math.min(REGROW, e.maxHp - e.hp));
    await ctx.wait(0.4);
  },
  build(e) {
    const d = e.data;
    spriteEnemy(e, SHEET, 'stumpkin', { burst: 0x8a5a3a }).play('idle');
    d.charging = false;
    d.turn = 0;
    d.lastCharge = 0;
  },
  idle(e) {
    const d = e.data, sp = e.sprite;
    e.body.scale.set(1, 1, 1);
    if (d.charging) {
      sp.play('charge');
      e.body.position.set(Math.sin(e.t * 50) * 0.03, 0, 0);
    } else {
      sp.play('idle');
      e.body.position.set(0, 0, 0);
    }
  },
  chooseAttack(e, ctx) {
    const d = e.data, b = ctx.battle();
    d.turn++;
    if (d.turn >= 2 && d.turn - d.lastCharge >= 3 && ctx.rand(0, 1) < 0.5) {
      d.lastCharge = d.turn;
      return stumpSlam;
    }
    // Sprout (once per Stumpkin a battle) and Acorn Toss (never twice running) mix in from the 2nd fight
    if (b >= SUMMON_FROM && d.turn >= 2 && !d.sprouted && !e.rageNow && ctx.canCall('thornling') && roll(ctx) < SPROUT_CHANCE) {
      d.sprouted = true;
      return stumpSprout;
    }
    d.last = b >= 2 && !e.rageNow && d.last !== stumpAcorn && acornFor(ctx) && roll(ctx) < ACORN_CHANCE ? stumpAcorn : stumpSnare;
    return d.last;
  },
  attacks: [stumpSnare, stumpSlam, stumpAcorn, stumpSprout],
};

// =================================================================================================
// WISP – a floating blue flame. Elusive: only PERFECT presses hurt it fully (the engine's `elusive`).
// anims: idle, out, in · frames: strike, pop_0..2, hurt   (anchored at its centre: it hovers)
// =================================================================================================
const WISP_Y = 1.4;
/** the Wisp is gone without being killed (it burst): same exit as the engine's vanish() */
function wispGone(ctx) {
  const e = ctx.e;
  e.alive = false;
  e.hp = 0;
  e.charging = null;
  const s0 = e.root.scale.x;
  ctx.tween(0.2, (k) => e.root.scale.setScalar(s0 * Math.max(0.001, 1 - k))).then(() => ctx.scene.remove(e.root));
}

const wispFlicker = {
  id: 'flicker', name: 'Flicker', weight: 1,
  // winks out, waits somewhere you cannot see, comes back on the hero's OTHER side and strikes at once.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    const h = ctx.heroHome;
    ctx.sfx('miss');
    await sp.play('out', { restart: true });
    sp.mesh.visible = false;
    if (e.shadow) e.shadow.visible = false;
    await ctx.wait(ctx.rand(0.25, 0.8));
    const side = ctx.rand(0, 1) < 0.7 ? -1 : 1; // mostly from behind (screen-left)
    e.root.position.set(h.x + side * 1.5, 0, h.z - 0.3);
    sp.flip = false; // the battle's facing (sprite faceFlip) turns it towards the hero on either side
    sp.mesh.visible = true;
    if (e.shadow) e.shadow.visible = true;
    ctx.sfx('bounce');
    ctx.cue(chest(ctx), 0.5);
    await sp.play('in', { restart: true }); // 260 ms
    sp.show('idle_2');
    await anim(ctx, 0.14, (k) => { e.body.position.x = side * 0.25 * ease.out(k); });
    sp.show('strike');
    await anim(ctx, 0.1, (k) => { e.body.position.x = side * lerp(0.25, -0.7, k); });
    const res = await ctx.strike({ damage: e.atk, dodge: 1, block: 1, label: 'Flicker' });
    ctx.fx.burst(chest(ctx), COL.wisp, 6, 3);
    if (res === 'parry') sp.show('hurt');
    await anim(ctx, 0.18, (k) => { e.body.position.x *= 1 - k; });
    e.body.position.x = 0;
    await sp.play('out', { restart: true });
    sp.mesh.visible = false;
    e.root.position.copy(e.home);
    sp.flip = false;
    await ctx.wait(0.15);
    sp.mesh.visible = true;
    await sp.play('in', { restart: true });
    sp.play('idle');
  },
};

const wispPop = {
  id: 'pop', name: 'Pop', weight: 0,
  // badly hurt, it drifts over, swells and bursts: a blast you can only dodge. Then it is gone.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('DODGE!');
    sp.play('idle');
    await rootTo(ctx, front(ctx, 1.2), 0.5, ease.inOut);
    ctx.sfx('charge');
    const wait = ctx.rand(0.3, 0.6);
    sp.show('pop_0');
    await anim(ctx, wait, (k) => { sp.scale = 1 + 0.15 * Math.sin(k * 20) * k; });
    ctx.cue(chest(ctx), 0.4);
    await anim(ctx, 0.4, (k) => { sp.scale = 1 + 0.35 * ease.in(k); });
    sp.scale = 1.3;
    sp.show('pop_1');
    await ctx.strike({ damage: e.atk + 2, dodge: 1.2, block: 0, parry: false, label: 'Pop' });
    ctx.sfx('slam');
    ctx.shake(0.3);
    ctx.fx.ring(e.root.position, 2.0, 0x9fd8ff, 0.35);
    ctx.fx.burst(e.root.position.clone().setY(WISP_Y), COL.wisp, 18, 6);
    sp.show('pop_2');
    wispGone(ctx);
    await ctx.wait(0.25);
  },
};

// LANTERN LINK (ctx.link): two Wisps tie themselves together with a thread of light; every blow on either is split
// between the two (damageEnemy in src/battle.js) until one of them goes out.
// WILL-O'-LURE (ctx.swap + ctx.lure): it trades places with an ally (not another Wisp); Miro's next single blow aimed
// at it lands on that ally instead (once, until its next turn).
// KINDLE (SUMMONS): at night, once a battle, it splits off a spark that flares up into a new Wisp.
const LINK_CHANCE = 0.5, LURE_CHANCE = 0.3, KINDLE_CHANCE = 0.3;
/** a Wisp it could link with: another one, neither linked yet */
const linkMate = (ctx) => (ctx.e.linkedTo?.alive ? null
  : ctx.enemies().find((o) => o !== ctx.e && o.typeId === 'wisp' && !o.decoy && !o.linkedTo?.alive) || null);
/** an ally it could swap with: anyone but a Wisp or a boss, standing in plain sight */
function lureAlly(ctx) {
  const list = ctx.enemies().filter((o) => o !== ctx.e && o.typeId !== 'wisp' && !o.decoy && !o.boss && !o.burrowed && !o.hiding && !o.entering);
  return list.length ? list[Math.floor(ctx.rand(0, list.length - 0.001))] : null;
}

const wispLink = {
  id: 'lanternLink', name: 'Lantern Link', weight: 0, ranged: true, // only picked by chooseAttack
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    const mate = linkMate(ctx);
    if (!mate) { await wispFlicker.run(ctx); return; }
    ctx.hint('The wisps link up! Hits are shared');
    ctx.sfx('link');
    sp.show('idle_2');
    await anim(ctx, 0.5, (k) => { sp.scale = 1 + 0.25 * Math.sin(k * PI); });
    sp.scale = 1;
    const p = new THREE.Vector3();
    for (const o of [e, mate]) {
      o.body.getWorldPosition(p);
      ctx.fx.burst(p.clone(), COL.wisp, 12, 3);
      ctx.fx.ring(o.root.position, 1.0, 0x9fe0ff, 0.45);
    }
    ctx.link(mate);
    await anim(ctx, 0.45);
    sp.play('idle');
  },
};

const wispLure = {
  id: 'lure', name: "Will-o'-Lure", weight: 0, ranged: true, // only picked by chooseAttack
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    const ally = lureAlly(ctx);
    if (!ally) { await wispFlicker.run(ctx); return; }
    ctx.sfx('lure');
    sp.show('idle_2');
    await anim(ctx, 0.35, (k) => { sp.scale = 1 + 0.15 * Math.sin(k * PI * 3); });
    sp.scale = 1;
    const p = new THREE.Vector3();
    e.body.getWorldPosition(p);
    ctx.fx.burst(p.clone(), COL.wisp, 10, 3);
    const swapped = await ctx.swap(ally);
    if (swapped) {
      ctx.lure(ally);
      ctx.hint('The wisp swapped places!');
      e.body.getWorldPosition(p);
      ctx.fx.burst(p.clone(), COL.wisp, 10, 3);
      ctx.fx.ring(ally.root.position, ally.radius * 1.5, 0x9fe0ff, 0.4);
    }
    await anim(ctx, 0.3);
    sp.play('idle');
  },
};

const wispKindle = {
  id: 'kindle', name: 'Kindle', weight: 0, ranged: true, // only picked by chooseAttack (at night)
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('The wisp lights a new wisp!');
    ctx.sfx('charge');
    sp.show('idle_2');
    await anim(ctx, 0.6, (k) => { sp.scale = 1 + 0.35 * ease.in(k) + 0.06 * Math.sin(k * 40); });
    ctx.sfx('kindle');
    const from = new THREE.Vector3();
    e.body.getWorldPosition(from);
    ctx.fx.burst(from.clone(), COL.wisp, 16, 4);
    const born = ctx.callIn('wisp', { from });
    await anim(ctx, 0.3, (k) => { sp.scale = lerp(1.35, 1, ease.out(k)); });
    sp.scale = 1;
    sp.play('idle');
    await born;
  },
};

const wisp = {
  entrance: 'fly',
  name: 'Wisp', hp: 6, atk: 2, radius: 0.5, height: 2.3, boss: false, elusive: true,
  sfx: { charge: 'magic', bounce: 'magic', miss: 'poof', link: 'chill', lure: 'magic', kindle: 'crackle' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    spriteEnemy(e, SHEET, 'wisp', { burst: 0x6ab8ff }).play('idle');
    e.body.position.y = WISP_Y;
  },
  idle(e) {
    const sp = e.sprite;
    sp.play('idle');
    sp.scale = 1;
    sp.flip = false;
    sp.mesh.visible = sp.ready;
    e.body.position.set(Math.sin(e.t * 1.3) * 0.12, WISP_Y + Math.sin(e.t * 2.6) * 0.12, 0);
    e.body.scale.set(1, 1, 1);
  },
  chooseAttack(e, ctx) {
    e.lureTo = null; // last turn's lure is over
    if (e.hp <= e.maxHp * 0.5) return wispPop;
    const d = e.data, f = ctx.fight(), b = ctx.battle();
    if (b >= SUMMON_FROM && isNight() && !f.kindled && !e.rageNow && ctx.canCall('wisp') && roll(ctx) < KINDLE_CHANCE) {
      f.kindled = true;
      return wispKindle;
    }
    if (b >= 2 && !e.rageNow && linkMate(ctx) && roll(ctx) < LINK_CHANCE) return wispLink;
    d.last = b >= 2 && !e.rageNow && d.last !== wispLure && lureAlly(ctx) && roll(ctx) < LURE_CHANCE ? wispLure : wispFlicker;
    return d.last;
  },
  attacks: [wispFlicker, wispPop, wispLink, wispLure, wispKindle],
};

// =================================================================================================
// BOSS – THE ANTLERED WARDEN, a moss-backed forest stag (sheet: warden).
// Three layers on one billboard: legs (behind, on the body frame's `shoulder`), body (e.sprite),
// head with the antlers (in front, on the body's `neck`). The head has three looks: normal, glow
// (runes lit: Moonbeam) and burn (phase 2, Wildfire: his hits set the hero on fire).
// =================================================================================================
// The art is ~150 px from hooves to antler tips (10 units at the hero's pixel size): too tall for the
// portrait battle view, so he is drawn at 2/3 (about as tall as King Gustmill with his sails).
const W_SCALE = 2 / 3;
const W_ROAR = (d) => (d.wild ? 'head_burn_roar_0' : d.glow ? 'head_glow_roar' : 'head_roar'); // head thrown up, as one frame
const hA = (d, k) => `head_${k}${d.wild ? '_p2' : d.glow ? '_glow' : ''}`; // head anim for the look
const wBurn = (d) => (d.wild ? 2 : 0);
function wPose(e, body, legs, head) {
  const d = e.data;
  if (body && e.sprite.anim !== body) e.sprite.play(body, { restart: true });
  if (legs && d.legs.anim !== legs) d.legs.play(legs, { restart: true });
  if (head) { const n = hA(d, head); if (d.head.anim !== n) d.head.play(n, { restart: true }); }
}
function wSettle(e) {
  const d = e.data;
  settle(e);
  d.glow = false;
  d.head.hurtFrame = d.wild ? 'head_burn_hurt' : 'head_hurt';
  if (d.charging) wPose(e, 'charge', 'legs_paw', 'low');
  else wPose(e, 'idle', 'legs_idle', 'idle');
}
/** a point of the head frame on screen, in the world (antler tips, muzzle, eye) */
const wPoint = (e, name, v) => e.data.head.worldPoint(name, v);

const wardenSweep = {
  id: 'antlerSweep', name: 'Antler Sweep', weight: 2,
  // lowers the antlers and swings twice: the first is a shove to BLOCK, the backswing comes low and
  // wide – DODGE it. In phase 2 both burn.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.sfx('jump');
    wPose(e, 'idle', 'legs_idle', 'low');
    await rootTo(ctx, front(ctx, 3.6), 0.7, ease.inOut, (k) => { e.root.position.y = Math.abs(Math.sin(k * PI * 2)) * 0.25; });
    e.root.position.y = 0;
    ctx.shake(0.15);
    const hits = [
      { wind: 0.62, hint: 'BLOCK!', o: { dodge: 0.5, block: 1.25 } },
      { wind: ctx.rand(0.4, 0.7), hint: 'DODGE!', o: { dodge: 1.25, block: 0, parry: false } },
    ];
    let res;
    for (const h of hits) {
      ctx.hint(h.hint);
      ctx.cue(chest(ctx), h.wind);
      wPose(e, null, null, 'low');
      await anim(ctx, h.wind - 0.1, (k) => { e.body.position.z = -0.3 * ease.out(k); });
      d.head.show(W_ROAR(d)); // the swing: head thrown up
      ctx.sfx('shoot');
      await anim(ctx, 0.1, (k) => { e.body.position.z = lerp(-0.3, 0.45, k); });
      res = await ctx.strike({ damage: e.atk, burn: wBurn(d), label: 'Antler Sweep', ...h.o });
      ctx.sfx('punch');
      ctx.fx.burst(chest(ctx), d.wild ? COL.fire : COL.bark, 6, 4);
      if (res === 'parry') { ctx.shake(0.25); break; }
      await anim(ctx, 0.14, (k) => { e.body.position.z = 0.45 * (1 - k); });
    }
    e.body.position.set(0, 0, 0);
    if (res === 'parry') {
      wPose(e, 'hurt', null, null);
      await anim(ctx, 0.4, (k) => { e.body.position.x = 0.15 * Math.sin(k * PI * 3) * (1 - k); });
    }
    wPose(e, 'idle', 'legs_idle', 'idle');
    await rootTo(ctx, e.home, 0.7, ease.inOut, (k) => { e.root.position.y = Math.abs(Math.sin(k * PI * 2)) * 0.25; });
    e.root.position.copy(e.home);
    wSettle(e);
  },
};

/** one pillar of moonlight on `at`: mark on the ground, a beat, the beam. Resolves to the strike result. */
async function moonbeam(ctx, at, wait) {
  const e = ctx.e, d = e.data;
  const mark = prop(ctx, 'moonmark', BOSS);
  mark.object.position.copy(at).setY(0.02);
  ctx.scene.add(mark.object);
  ctx.cue(at.clone().setY(1), wait);
  await anim(ctx, wait - 0.08, (k) => { mark.scale = 0.7 + 0.3 * k + 0.06 * Math.sin(k * 30); });
  // the beam: a stack of 32 px tiles, two looks that alternate
  const tiles = [];
  for (let i = 0; i < 7; i++) {
    for (const n of ['moonbeam_0', 'moonbeam_1']) {
      const t = prop(ctx, n, BOSS);
      t.offset.set(0, -32 * i);
      t.object.position.copy(at).setY(0.03);
      ctx.scene.add(t.object);
      tiles.push(t);
    }
  }
  const flick = (k) => { const a = Math.floor(k * 9) % 2; tiles.forEach((t, i) => { t.object.visible = i % 2 === a; }); };
  flick(0);
  ctx.sfx('reflect');
  await anim(ctx, 0.08, flick);
  const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.2, block: 0, parry: false, burn: wBurn(d), label: 'Moonbeam' });
  ctx.shake(0.35);
  const splash = [prop(ctx, 'moonsplash_0', BOSS), prop(ctx, 'moonsplash_1', BOSS)];
  for (const s of splash) { s.object.position.copy(at).setY(0.04); s.object.visible = false; ctx.scene.add(s.object); }
  ctx.fx.burst(at.clone().setY(0.6), d.wild ? COL.fire : COL.moon, res === 'hit' ? 16 : 8, 5);
  await anim(ctx, 0.3, (k) => {
    flick(k * 3);
    splash[0].object.visible = k < 0.4;
    splash[1].object.visible = k >= 0.4;
    for (const t of tiles) t.scale = 1 - 0.5 * ease.in(k);
  });
  for (const p of [mark, ...tiles, ...splash]) drop(ctx, p);
  return res;
}

const wardenMoonbeam = {
  id: 'moonbeam', name: 'Moonbeam', weight: 2,
  // the runes light up, a mark appears under the hero, light falls from the sky. No guard stops it:
  // dodge. Phase 2: a second beam right after the first.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('DODGE!');
    ctx.sfx('charge');
    d.glow = true;
    wPose(e, 'idle', 'legs_idle', 'roar');
    await anim(ctx, 0.45, (k) => { e.body.position.z = -0.15 * ease.out(k); });
    const beams = d.wild ? 2 : 1;
    for (let i = 0; i < beams; i++) {
      if (i) { wPose(e, null, null, 'roar'); await ctx.wait(ctx.rand(0.15, 0.4)); }
      await moonbeam(ctx, underHero(ctx), i ? 0.6 : ctx.rand(0.75, 1.05));
    }
    await anim(ctx, 0.3, (k) => { e.body.position.z = -0.15 * (1 - k); });
    wSettle(e);
  },
};

const wardenStampede = {
  id: 'stampede', name: 'Stampede', weight: 0, charge: true,
  // turn 1: lowers his head and paws the ground (⚠). turn 2: rears and runs the hero down. Cleave staggers him.
  async chargeUp(ctx) {
    const e = ctx.e, d = e.data;
    ctx.sfx('charge');
    ctx.hint('⚠ The Warden paws the ground!');
    d.charging = true;
    wPose(e, 'charge', 'legs_paw', 'low');
    await anim(ctx, 1.0, (k) => {
      if (k > 0.3 && Math.sin(k * 40) > 0.9) ctx.fx.burst(d.legs.worldPoint('hoofF').setY(0.1), COL.dust, 1, 2.5);
    });
    wSettle(e);
  },
  async chargeCancel(ctx) {
    const e = ctx.e, d = e.data;
    d.charging = false;
    ctx.sfx('miss');
    ctx.shake(0.3);
    wPose(e, 'hurt', 'legs_idle', 'idle');
    d.head.show(d.head.hurtFrame);
    await anim(ctx, 1.0, (k) => { e.body.position.x = Math.sin(k * PI * 8) * 0.16 * (1 - k); });
    wSettle(e);
  },
  async run(ctx) {
    const e = ctx.e, d = e.data;
    d.charging = false;
    ctx.hint('BRACE!');
    ctx.sfx('charge');
    wPose(e, 'rear', 'legs_rear', 'roar'); // paw 220 ms – reared 720 ms – down
    await anim(ctx, 0.9);
    wPose(e, 'charge', 'legs_paw', 'low');
    d.legs.speed = 2.4;
    ctx.cue(chest(ctx), 0.7, WARN);
    await rootTo(ctx, front(ctx, 1.4), 0.7, ease.in, (k) => {
      e.root.position.y = Math.abs(Math.sin(k * PI * 4)) * 0.2;
      if (k > 0.2) ctx.fx.burst(e.root.position, COL.dust, 1, 3);
    });
    await ctx.strike({ damage: Math.round(e.atk * 1.75), dodge: 0, block: 0, parry: false, burn: wBurn(d), label: 'Stampede' });
    ctx.sfx('slam');
    ctx.shake(0.7);
    ctx.fx.ring(ctx.heroPos(), 2.6, 0xffffff, 0.45);
    ctx.fx.burst(chest(ctx), d.wild ? COL.fire : COL.dust, 20, 7);
    await rootTo(ctx, front(ctx, -2.4), 0.4, ease.out, (k) => { e.root.position.y = Math.abs(Math.sin(k * PI * 2)) * 0.2 * (1 - k); });
    e.root.position.y = 0;
    wPose(e, 'idle', 'legs_idle', 'idle');
    await ctx.wait(0.2);
    await rootTo(ctx, e.home, 0.8, ease.inOut, (k) => { e.root.position.y = Math.abs(Math.sin(k * PI * 3)) * 0.2; });
    e.root.position.copy(e.home);
    wSettle(e);
  },
};

function wardenSummon(ctx, ids) {
  for (const id of ids) {
    const m = ctx.summon(id);
    if (!m) continue;
    ctx.fx.burst(m.root.position.clone().setY(1), COL.heal, 10, 4);
    ctx.fx.ring(m.root.position, 1.2, 0x9dffb0, 0.4);
  }
}

const wardenCall = {
  id: 'callOfTheGrove', name: 'Call of the Grove', weight: 0,
  // rears and bells: two of the forest's own answer (Wisps once the antlers burn).
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('The Warden calls the grove!');
    wPose(e, 'rear', 'legs_rear', 'roar');
    await anim(ctx, 0.5);
    ctx.sfx('heal');
    ctx.shake(0.2);
    const kind = () => (d.wild ? 'wisp' : ctx.rand(0, 1) < 0.5 ? 'puffcap' : 'thornling');
    wardenSummon(ctx, [kind(), kind()]);
    await anim(ctx, 0.75);
    wSettle(e);
  },
};

const FLAMES = ['flame_0', 'flame_1', 'flame_2'];
const wardenWildfire = {
  id: 'wildfire', name: 'Wildfire', weight: 0,
  // phase change at 50% hp: the runes flare, the antlers catch fire. From here his hits burn.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('The antlers catch fire!');
    ctx.sfx('charge');
    d.glow = true;
    wPose(e, 'rear', 'legs_rear', 'roar');
    await anim(ctx, 0.3);
    const v = new THREE.Vector3();
    const fl = [];
    for (let i = 0; i < 10; i++) {
      const p = prop(ctx, FLAMES[i % 3], BOSS);
      p.object.position.copy(wPoint(e, 'tip' + i, v));
      p.scale = 0.01;
      ctx.scene.add(p.object);
      fl.push(p);
    }
    await anim(ctx, 0.65, (k) => {
      fl.forEach((p, i) => {
        p.object.position.copy(wPoint(e, 'tip' + i, v));
        p.scale = Math.max(0.01, Math.min(1, k * 3 - i * 0.15)) * (1 + 0.2 * Math.sin(k * 40 + i));
      });
    });
    for (const p of fl) drop(ctx, p);
    d.wild = true; // head_burn_* frames from here on
    d.glow = false;
    d.head.hurtFrame = 'head_burn_hurt';
    wPose(e, null, null, 'roar');
    ctx.sfx('slam');
    ctx.shake(0.5);
    ctx.fx.ring(e.root.position, 3, 0xff8a3c, 0.4);
    ctx.fx.burst(wPoint(e, 'crown', v).clone(), COL.fire, 20, 7);
    await anim(ctx, 0.9);
    wSettle(e);
  },
};

const WARDEN_BASIC = [wardenSweep, wardenMoonbeam];
const warden = {
  // at 2/3 scale the back is ~2.9 units up and the antler tips reach ~6. `height` is where the HP bar goes.
  entrance: 'rise',
  name: 'Antlered Warden', hp: 90, atk: 4, radius: 2.0, height: 4.2, boss: true,
  sfx: { charge: 'roar', heal: 'magic', shoot: 'whoosh' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    const d = e.data;
    const body = spriteEnemy(e, BOSS, 'body', { burst: 0x8a6a48, hurtFrame: 'body_hurt', scale: W_SCALE });
    d.legs = spriteLayer(e, BOSS, 'legs', { layer: -1, scale: W_SCALE, attach: { to: body, point: 'shoulder' } });
    d.head = spriteLayer(e, BOSS, 'head', { layer: 1, scale: W_SCALE, attach: { to: body, point: 'neck' }, autoHurt: true, hurtFrame: 'head_hurt' });
    d.wild = false;
    d.glow = false;
    d.charging = false;
    d.turn = 0;
    d.lastCharge = 0;
    d.lastSummon = -2;
    wPose(e, 'idle', 'legs_idle', 'idle');
  },
  idle(e) {
    const d = e.data;
    d.glow = false;
    d.head.hurtFrame = d.wild ? 'head_burn_hurt' : 'head_hurt';
    if (d.charging) wPose(e, 'charge', 'legs_paw', 'low');
    else wPose(e, 'idle', 'legs_idle', 'idle');
    e.body.scale.set(1, 1, 1);
    e.body.position.set(d.charging ? Math.sin(e.t * 60) * 0.04 : 0, 0, 0);
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    if (!d.wild && e.hp <= e.maxHp * 0.5) return wardenWildfire;
    if (d.turn - d.lastCharge >= (d.wild ? 3 : 4)) {
      d.lastCharge = d.turn;
      return wardenStampede;
    }
    if (ctx.enemies().length <= 1 && d.turn - d.lastSummon >= 4 && ctx.rand(0, 1) < 0.6) {
      d.lastSummon = d.turn;
      return wardenCall;
    }
    return pick(ctx, WARDEN_BASIC);
  },
  attacks: [wardenSweep, wardenMoonbeam, wardenStampede, wardenCall, wardenWildfire],
};

// =================================================================================================
// ARENA DECORATION – all pixel art (art/forest.px.js -> public/sprites/forest*.png, npm run forest)
// =================================================================================================
// A deep wood you walk through, like the Plains (src/zones/plains.js): a row of strips (CHUNK deep) along a
// winding path into the distance (-z), generated from a seed, a new one every run. Between fights the hero
// walks on: every strip slides towards the camera, the ones behind are dropped and fresh ones are made far
// ahead, in the haze (zone.travel, src/battle.js). Each strip picks a mood (old wood / glade / mossy /
// riverside), weighted by a per-run taste.
//   - The canopy is closed: giant trunks and pines with hanging leaf masses at the sides, and a ceiling of
//     leaves (flat decals seen from below) overhead, high enough that the orbiting camera never gets above
//     it. No sky cylinder: what shows through the gaps is the forest haze (the fog colour, pulled towards a
//     deep green every frame from whatever src/daytime.js painted), and everything is a little darker.
//   - A side river that follows the path at a distance and joins up from strip to strip (it comes and goes
//     in long stretches, ending in ponds), and streams across a strip, behind the fight, with a log bridge
//     where the path crosses and stepping stones on Miro's line (x = -1.4).
// Nothing may stand on the fight (hero home -1.4,3.0; enemy slots x -1.7..3.2, z -4..-2; boss 1.1,-4.2), on Miro's
// line, or between the fight and the battle camera, which orbits the fight (src/battle.js: yaw up to ~70°,
// up to ~16 units away at the normal zoom, ~23 zoomed out, at most ~14 units up).
const CHUNK = 16;            // strip depth
const BEHIND = 2, AHEAD = 4; // strips kept behind / ahead of the fight's strip
const WALK = 2;              // strips walked between two fights
const PATH_X = 0.5;          // the path winds around this line (the fight's middle)
const WIDE = 52;             // strips reach this far to each side
const CEIL = 14.7;           // lowest leaves overhead: the camera never climbs above ~13.8
const H = CHUNK / 2;
const TAU = Math.PI * 2;
const hash = (k, salt) => seeded((land.seed ^ Math.imul(k + salt, 2654435761)) >>> 0);

// the path's x at distance u: random bends every PATH_STEP, some smooth, some sharp
const PATH_STEP = 7;
function pathPoint(k) {
  const r = hash(k, 1013);
  const swing = r() < 0.3 ? 0.4 : 1;
  return { x: PATH_X + (r() - 0.5) * 6.4 * swing, sharp: r() < 0.3 };
}
function pathX(u) {
  const k = Math.floor(u / PATH_STEP), t = u / PATH_STEP - k;
  const a = pathPoint(k), b = pathPoint(k + 1);
  const e = b.sharp ? t : (1 - Math.cos(t * Math.PI)) / 2;
  return a.x + (b.x - a.x) * e;
}
// the side river: always on this run's side, 11..20 units off the fight's middle, smooth bends; it runs in
// long stretches (RIVER_SEG) that are there or not, so it joins up across strips and ends in ponds
const RIVER_STEP = 9, RIVER_SEG = 40;
function riverX(u) {
  const k = Math.floor(u / RIVER_STEP), t = u / RIVER_STEP - k;
  const at = (i) => 11 + hash(i, 7331)() * 9;
  const e = (1 - Math.cos(t * Math.PI)) / 2;
  return PATH_X + land.river.side * (at(k) + (at(k + 1) - at(k)) * e);
}
const riverOn = (u) => land.river.chance > 0 && hash(Math.floor(u / RIVER_SEG), 4409)() < land.river.chance;

const MOODS = {
  old:       { tall: 72, giant: 0.75, mid: 16, rocks: 4, logs: 6, ferns: 150, flowers: 6, mush: 6, shafts: 1, stream: 0.25, leaves: 30 },
  glade:     { tall: 40, giant: 0.55, mid: 10, rocks: 3, logs: 3, ferns: 90, flowers: 26, mush: 18, shafts: 5, stream: 0.3, leaves: 20 },
  mossy:     { tall: 56, giant: 0.6, mid: 12, rocks: 16, logs: 9, ferns: 130, flowers: 8, mush: 10, shafts: 2, stream: 0.35, leaves: 24 },
  riverside: { tall: 50, giant: 0.6, mid: 14, rocks: 7, logs: 4, ferns: 110, flowers: 14, mush: 8, shafts: 2, stream: 0.95, leaves: 18 },
};
const MOOD_KEYS = Object.keys(MOODS);

/** inside what the orbiting battle camera looks across (around the fight of this strip, or of the strip
 *  ahead of it, which is where the camera stands while that one is fought), within radius r */
function inView(x, z, r) {
  for (const cz of [-0.8, -0.8 - CHUNK]) {
    const dx = x - 0.1, dz = z - cz;
    if (dz > -1.5 && dx * dx + dz * dz < r * r && Math.abs(dx) < 3 + Math.max(0, dz) * 2.75) return true;
  }
  return false;
}
/** the across-stream's z at x (null where it isn't) */
function streamZ(f, x) {
  const st = f.stream;
  if (!st || x < st.xa || x > st.xb) return null;
  const far = Math.abs(x - PATH_X);
  const k = THREE.MathUtils.smoothstep(far, 9, 17);
  return st.zc + st.amp * k * (0.5 + 0.5 * Math.sin(x * st.fq + st.ph)); // meanders only away from the fight
}
function onWater(f, x, z, pad) {
  if (f.river && riverOn(f.u - z) && Math.abs(x - riverX(f.u - z)) < 1.05 + pad) return true;
  const sz = streamZ(f, x);
  return sz !== null && Math.abs(z - sz) < 1.0 + pad;
}
/** where nothing may stand. kind: 'tiny' (grass, flowers), 'low' (ferns, reeds, mushrooms), 'mid' (bushes,
 *  rocks, logs), 'tall' (trees) */
function blockedIn(f, x, z, kind) {
  if (x > -5.6 && x < 6.6 && z > -5.9 && z < 5.6) return true;      // the fight
  if (x > -3.0 && x < 1.3) return true;                              // Miro's line (and the intro camera's)
  const px = pathX(f.u - z);
  if (Math.abs(x - px) < (kind === 'tall' ? 2.8 : 1.45)) return true; // the path
  if (onWater(f, x, z, kind === 'tall' ? 1.2 : kind === 'mid' ? 0.4 : 0.05)) return true;
  // the low camera's lane: right in front of the battle camera (this strip's own front, and the strip behind
  // it, where the camera stands) only grass and flowers, so a low look never stares into a fern
  if (kind !== 'tiny' && x > -5.2 && x < 7.6) return true;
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
  const f = { u: idx * CHUNK, river: land.river.chance > 0, stream: null };
  if (rnd() < M.stream) {
    const st = { zc: -6.9, amp: lerp(2, 5.8, rnd()), fq: lerp(0.12, 0.26, rnd()), ph: rnd() * TAU, xa: -lerp(20, 44, rnd()), xb: lerp(20, 44, rnd()), ends: [true, true] };
    // on the river's side the stream runs into the river (no pond there)
    if (f.river && riverOn(f.u - st.zc)) {
      const rx = riverX(f.u - st.zc);
      if (land.river.side > 0) { st.xb = rx; st.ends[1] = false; } else { st.xa = rx; st.ends[0] = false; }
    }
    f.stream = st;
  }

  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4, tint: TINT });
  const water = new SpriteBatch(s, { depthWrite: false, renderOrder: -3, tint: TINT });
  const props = new SpriteBatch(s, { tint: TINT });
  const over = new SpriteBatch(s, { tint: DEEP }); // the canopy
  const glowRed = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xfff2d6, color: 0xffc46a } });
  const glowViolet = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xe9dcff, color: 0xb9a2ff } });
  const shafts = new SpriteBatch(s, { depthWrite: false, renderOrder: 2 });
  const flat = (b, name, x, z, o = {}) => b.add(name, snap(x), o.y ?? 0.01, snap(z), { mode: 'flat', ...o });
  const taken = [];
  const free = (x, z, rr) => !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + rr);
  const blocked = (x, z, kind) => blockedIn(f, x, z, kind);

  // ---- the path (overlapping tiles follow the bends), bare patches, leaf litter ----
  for (let z = -H; z < H; z += PX * 64 * 0.3) {
    const x = pathX(f.u - z), slope = pathX(f.u - z - 0.5) - pathX(f.u - z + 0.5);
    flat(decals, 'path', x, z, { yaw: Math.PI / 2 + Math.atan2(slope, 1) });
  }
  for (let i = 0, n = 2 + Math.floor(rnd() * 4); i < n; i++) {
    const x = lerp(-30, 30, rnd()), z = rz();
    if (!blocked(x, z, 'low')) flat(decals, one(['dirt_a', 'dirt_b', 'dirt_c']), x, z);
  }
  for (let n = 0, tries = 0; n < M.leaves && tries < 200; tries++) {
    const x = lerp(-34, 34, rnd()), z = rz();
    if (onWater(f, x, z, 0.1)) continue;
    flat(decals, rnd() < 0.5 ? 'leaves_a' : 'leaves_b', x, z);
    n++;
  }

  // ---- water: the side river (tiles every 32 px: the ripples line up), the stream across, crossings ----
  const STEP = PX * 32;
  const FLOWERS = ['bluebells', 'anemones', 'bluebells'];
  const bank = (x, z) => { // reeds and ferns on a bank (grass and flowers in the camera's lane)
    if (blocked(x, z, 'tiny')) return;
    const k = rnd();
    if (blocked(x, z, 'low')) { if (k < 0.5) props.add(k < 0.3 ? 'grass_a' : one(FLOWERS), x, 0, z, { sway: 1 }); return; }
    if (k < 0.45) props.add(rnd() < 0.6 ? 'reeds_a' : 'reeds_b', x, 0, z, { sway: 1 });
    else if (k < 0.75) props.add(one(['fern_a', 'fern_b', 'fern_c']), x, 0, z, { sway: 1 });
    else if (k < 0.85) props.add('grass_a', x, 0, z, { sway: 1 });
  };
  if (f.river) {
    // tiles at fixed distances up the river (u), so they line up with the next strip's
    const u0 = Math.ceil((f.u - H) / STEP) * STEP;
    for (let u = u0; u < f.u + H; u += STEP) {
      if (!riverOn(u)) continue;
      const z = f.u - u, x = riverX(u), slope = riverX(u - 0.5) - riverX(u + 0.5);
      flat(water, rnd() < 0.08 ? 'stream_stones' : 'stream', x, z, { yaw: Math.PI / 2 + Math.atan2(slope, 1), frames: 4, fps: 4, y: 0.012 });
      for (const sd of [-1, 1]) if (rnd() < 0.7) bank(x + sd * lerp(1.15, 1.8, rnd()), z + (rnd() - 0.5) * STEP);
      // a pond where a stretch begins or ends
      if (riverOn(u) !== riverOn(u - STEP) || riverOn(u) !== riverOn(u + STEP)) flat(water, 'pond', x, z, { scale: 1.6, y: 0.014 });
    }
  }
  const st = f.stream;
  if (st) {
    for (let x = st.xa; x <= st.xb; x += STEP) {
      const z = streamZ(f, x), z2 = streamZ(f, Math.min(st.xb, x + 0.5)) ?? z, z1 = streamZ(f, Math.max(st.xa, x - 0.5)) ?? z;
      flat(water, rnd() < 0.08 ? 'stream_stones' : 'stream', x, z, { yaw: Math.atan2(-(z2 - z1), 1), frames: 4, fps: 4, y: 0.012 });
      for (const sd of [-1, 1]) if (rnd() < 0.55) bank(x + (rnd() - 0.5) * STEP, z + sd * lerp(1.1, 1.6, rnd()));
    }
    if (st.ends[0]) flat(water, 'pond', st.xa, streamZ(f, st.xa), { scale: 1.4, y: 0.014 });
    if (st.ends[1]) flat(water, 'pond', st.xb, streamZ(f, st.xb), { scale: 1.4, y: 0.014 });
    // crossings: stepping stones on Miro's line, a log bridge where the path goes over
    const px = pathX(f.u - st.zc);
    if (Math.abs(px + 0.9) > 1.0) flat(water, 'stepping_stones', -0.9, st.zc, { y: 0.016 });
    flat(water, 'log_bridge', px, st.zc, { y: 0.018 });
    flat(decals, 'dirt_b', px + 0.2, st.zc + 1.9); flat(decals, 'dirt_a', px - 0.1, st.zc - 2.0);
  }

  // ---- trees: giant trunks under hanging leaves, giant pines, a few smaller ones ----
  const TALL = {
    trunk_giant: { h: 200, r: 0.9, sh: 0.9, hang: true }, trunk_tall: { h: 150, r: 0.7, sh: 0.7, hang: true },
    pine_giant: { h: 196, r: 1.6, sh: 1.4 }, pine_a: { h: 124, r: 1.3, sh: 1.0 }, oak_a: { h: 100, r: 2.4, sh: 1.6 }, oak_b: { h: 84, r: 2.0, sh: 1.3 },
  };
  const HANGS = ['canopy_hang_a', 'canopy_hang_b', 'canopy_hang_c'];
  const tree = (x, z, name) => {
    const t = TALL[name];
    if (blocked(x, z, 'tall') || !free(x, z, t.r)) return false;
    props.add(name, x, 0, z, { sway: t.hang ? 0 : 0.8 });
    flat(decals, 'shadow', x + 0.15, z + 0.1, { scale: t.sh });
    taken.push([x, z, t.r]);
    if (t.hang) {
      // leaves on top; near the camera's ground they stay above the highest camera, the trunk goes up to them
      const near = inView(x, z, 23);
      if (near && name !== 'trunk_giant') return true;
      const top = (t.h - 6) * PX;
      over.add(one(HANGS), x + (rnd() - 0.5) * 1.5, near ? CEIL - 0.6 : top - lerp(2.2, 3.2, rnd()), z + 0.3, { sway: 1 });
    }
    return true;
  };
  const pickTall = () => {
    const k = rnd();
    if (k < M.giant) return rnd() < 0.62 ? 'trunk_giant' : rnd() < 0.5 ? 'pine_giant' : 'trunk_tall';
    return one(['pine_a', 'oak_a', 'oak_b', 'pine_giant', 'trunk_tall']);
  };
  // thick along the clearing's edges, thinning out into the haze
  for (let n = 0, tries = 0; n < M.tall && tries < 700; tries++) {
    if (tree(PATH_X + side() * lerp(10, WIDE, rnd() ** 1.5), rz(), pickTall())) n++;
  }
  // ...and a belt across behind the fight's sides, where the camera never looks through
  for (let n = 0, tries = 0; n < 6 && tries < 60; tries++) if (tree(side() * lerp(8, 16, rnd()), lerp(-3, -0.9, rnd()), pickTall())) n++;

  // ---- the canopy overhead: a ceiling of leaves (seen from below) and hanging masses over the clearing ----
  for (let z = -H + 1; z < H + 1; z += lerp(6, 8, rnd())) {
    for (let x = -WIDE; x < WIDE; x += lerp(9, 12, rnd())) {
      over.add(one(['canopy_under_a', 'canopy_under_b', 'canopy_under_c']), snap(x + (rnd() - 0.5) * 3), CEIL + 0.3 + rnd() * 2.4, snap(z + (rnd() - 0.5) * 2),
        { mode: 'flat', scale: 2.2, yaw: Math.floor(rnd() * 4) * Math.PI / 2 });
    }
  }
  // leaves hanging over the clearing: the closer to a fight (where the camera looks), the higher, so they
  // stay above every line from the camera to the monsters' heads (≈ 6 + 0.4·r) and frame the top of the view
  for (let i = 0, n = 12 + Math.floor(rnd() * 6); i < n; i++) {
    const x = PATH_X + (rnd() - 0.5) * 30, z = rz();
    const r = Math.min(Math.hypot(x - 0.1, z + 0.8), Math.hypot(x - 0.1, z + 0.8 + CHUNK));
    over.add(one(HANGS), x, Math.min(CEIL, 6.6 + 0.42 * r) + rnd() * 1.2, z, { sway: 1, scale: lerp(1, 1.35, rnd()) });
  }

  // ---- logs, stumps, rocks, bushes (anywhere but the fight, the path, Miro's line and the water) ----
  const big = (name, x, z, rr, sh) => {
    if (blocked(x, z, 'mid') || !free(x, z, rr)) return false;
    props.add(name, x, 0, z, name.startsWith('bush') ? { sway: 0.8 } : {});
    flat(decals, sh < 0.5 ? 'shadow_s' : 'shadow', x + 0.1, z + 0.05, { scale: sh < 0.5 ? 1 : sh });
    taken.push([x, z, rr]);
    return true;
  };
  const place = (n, list, spread = 34) => {
    for (let k = 0, tries = 0; k < n && tries < n * 20; tries++) {
      const [name, rr, sh] = one(list);
      if (big(name, PATH_X + side() * lerp(1.5, spread, rnd() ** 1.3), rz(), rr, sh)) k++;
    }
  };
  place(M.mid, [['bush_a', 0.9, 0.8], ['bush_berry_red', 0.9, 0.8], ['bush_berry_blue', 0.8, 0.7], ['bush_a', 0.9, 0.8]]);
  place(M.rocks, [['rock_a', 0.7, 0.65], ['rock_b', 0.4, 0.4], ['rock_c', 1.0, 0.95]]);
  place(M.logs, [['log_a', 1.3, 1], ['log_b', 1.0, 0.8], ['stump_a', 0.8, 0.8], ['stump_b', 0.6, 0.4]]);

  // ---- mushrooms: they glow at night (spots + halo + a pool of light on the ground) ----
  const mush = (kind, v, x, z) => {
    const name = `mush_${kind}_${v}`, g = kind === 'red' ? glowRed : glowViolet;
    props.add(name, x, 0, z);
    g.add(name + '_glow', x, 0, z + 0.03);
    if (v !== 'c') g.add('glow_pool_' + kind, snap(x), 0.02, snap(z + 0.1), { mode: 'flat' });
  };
  for (let n = 0, tries = 0; n < M.mush && tries < 200; tries++) {
    const cx = PATH_X + side() * lerp(1.8, 26, rnd() ** 1.3), cz = rz();
    if (blocked(cx, cz, 'low') || !free(cx, cz, 0.3)) continue;
    const kind = rnd() < 0.5 ? 'red' : 'violet';
    for (let i = 0, k = 1 + Math.floor(rnd() * 3); i < k; i++) {
      const x = cx + (rnd() - 0.5) * 1.4, z = cz + (rnd() - 0.5) * 0.9;
      if (!blocked(x, z, 'low')) mush(kind, 'abc'[Math.min(2, Math.floor(rnd() * 3 + i * 0.5))], x, z);
    }
    n++;
  }

  // ---- undergrowth: ferns and grass everywhere, flowers in little patches, thick along the path ----
  const LOW = ['fern_a', 'fern_b', 'fern_c', 'fern_a', 'fern_c', 'grass_a', 'grass_b'];
  for (let n = 0, tries = 0; n < M.ferns && tries < M.ferns * 5; tries++) {
    const x = PATH_X + side() * lerp(1.5, 40, rnd() ** 1.5), z = rz();
    const name = one(LOW);
    if (blocked(x, z, name.startsWith('grass') ? 'tiny' : 'low')) continue;
    props.add(name, x, 0, z, { sway: 1 });
    n++;
  }
  for (let n = 0, tries = 0; n < M.flowers && tries < 200; tries++) {
    const cx = PATH_X + side() * lerp(1.6, 24, rnd() ** 1.4), cz = rz();
    if (blocked(cx, cz, 'tiny')) continue;
    const name = one(FLOWERS);
    for (let i = 0, k = 1 + Math.floor(rnd() * 4); i < k; i++) {
      const x = cx + (rnd() - 0.5) * 1.4, z = cz + (rnd() - 0.5) * 0.9;
      if (!blocked(x, z, 'tiny')) props.add(name, x, 0, z, { sway: 1 });
    }
    n++;
  }
  // grass tufts and leaf litter in the camera's lane, so it isn't bare
  for (let n = 0, tries = 0; n < 40 && tries < 300; tries++) {
    const x = lerp(-5.2, 7.6, rnd()), z = rz();
    if (blocked(x, z, 'tiny')) continue;
    if (rnd() < 0.7) props.add(rnd() < 0.5 ? 'grass_a' : 'grass_b', x, 0, z, { sway: 1 });
    else flat(decals, rnd() < 0.5 ? 'leaves_a' : 'leaves_b', x, z);
    n++;
  }
  for (let z = -H; z < H; z += 0.5) {
    const px = pathX(f.u - z);
    for (const sd of [-1, 1]) {
      if (rnd() > 0.6) continue;
      const x = px + sd * lerp(1.5, 3.2, rnd()), zz = z + (rnd() - 0.5) * 0.4;
      if (blocked(x, zz, 'tiny')) continue;
      const k = rnd(), lane = blocked(x, zz, 'low');
      if (k < 0.3 || (lane && k < 0.55)) props.add(rnd() < 0.5 ? 'grass_a' : 'grass_b', x, 0, zz, { sway: 1 });
      else if (k < 0.55) props.add(one(LOW), x, 0, zz, { sway: 1 });
      else if (k < 0.8 || lane) props.add(one(FLOWERS), x, 0, zz, { sway: 1 });
      else if (!blocked(x + sd * 0.8, zz, 'mid') && free(x + sd * 0.8, zz, 0.8)) big(rnd() < 0.7 ? 'bush_a' : 'bush_berry_blue', x + sd * 0.8, zz, 0.8, 0.7);
    }
  }

  // ---- light shafts where the canopy opens a little (daytime only, see the frame hook) ----
  const SHAFTS = ['shaft_a', 'shaft_b', 'shaft_c'];
  for (let n = 0, tries = 0; n < M.shafts && tries < 60; tries++) {
    const x = PATH_X + side() * lerp(8, 24, rnd()), z = rz();
    if (inView(x, z, 26) || blocked(x, z, 'mid')) continue; // drawn late: never near a camera
    shafts.add(one(SHAFTS), x, 0, z);
    n++;
  }

  const g = new THREE.Group();
  for (const b of [decals, water, props, over, glowRed, glowViolet]) if (b.items.length) g.add(b.build());
  if (shafts.items.length) { g.userData.shafts = shafts.build(); g.add(g.userData.shafts); }
  return g;
}

// ---- the boss's glade: added to the strip the Antlered Warden is fought on --------------------------
// A ring of old giants behind him, standing stones, a ring of glowing mushrooms and light falling in.
function buildGlade(s) {
  const rnd = seeded(land.seed ^ 0x6a1ade);
  const snap = (v) => Math.round(v / PX) * PX;
  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4, tint: TINT });
  const props = new SpriteBatch(s, { tint: TINT });
  const over = new SpriteBatch(s, { tint: DEEP });
  const glowRed = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xfff2d6, color: 0xffc46a } });
  const glowViolet = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xe9dcff, color: 0xb9a2ff } });
  const shafts = new SpriteBatch(s, { depthWrite: false, renderOrder: 2 });
  const flat = (b, name, x, z, o = {}) => b.add(name, snap(x), o.y ?? 0.011, snap(z), { mode: 'flat', ...o });
  // the trodden floor of the glade
  for (const [n, x, z, sc] of [['dirt_c', 0.8, -3.2, 2.2], ['dirt_c', -2.4, -1.2, 1.6], ['dirt_a', 4, -1.4, 1.8], ['dirt_b', 2.2, -5.4, 1.6], ['dirt_a', -1, 1.6, 1.4]]) flat(decals, n, x, z, { scale: sc });
  // the old giants, in an arc behind the boss
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.08 + (0.84 * i) / 8), rr = 11 + rnd() * 2.5;
    const x = 0.8 + Math.cos(a) * rr * 1.25, z = -3.2 + Math.sin(a) * rr;
    props.add('trunk_giant', x, 0, z);
    flat(decals, 'shadow', x + 0.15, z + 0.1, { scale: 1 });
    over.add(i % 2 ? 'canopy_hang_a' : 'canopy_hang_c', x, CEIL - 0.6, z + 0.3, { sway: 1 });
  }
  // standing stones and a ring of mushrooms around the fight
  for (const [n, x, z] of [['rock_c', -7.2, -6.6], ['rock_a', -8.4, -2.2], ['rock_c', 8.6, -7.2], ['rock_a', 9.4, -3.4], ['rock_b', -6.6, -8.2], ['rock_b', 7.4, -8.6]]) {
    props.add(n, x, 0, z);
    flat(decals, 'shadow', x + 0.1, z + 0.05, { scale: 0.8 });
  }
  for (let i = 0; i < 22; i++) {
    const a = Math.PI * (0.95 + (1.1 * i) / 21), rr = 7.2 + rnd() * 0.8;
    const x = 0.8 + Math.cos(a) * rr * 1.1, z = -2.2 + Math.sin(a) * rr * 0.85;
    if (x > -3.0 && x < 1.3) continue; // Miro's line
    const kind = i % 3 ? 'violet' : 'red', v = 'abc'[i % 3];
    const name = `mush_${kind}_${v}`, g = kind === 'red' ? glowRed : glowViolet;
    props.add(name, x, 0, z);
    g.add(name + '_glow', x, 0, z + 0.03);
    if (v !== 'c') g.add('glow_pool_' + kind, snap(x), 0.02, snap(z + 0.1), { mode: 'flat' });
  }
  for (const [n, x, z] of [['shaft_a', -9, -11], ['shaft_c', 10, -12], ['shaft_b', -14, -9]]) shafts.add(n, x, 0, z);
  const g = new THREE.Group();
  for (const b of [decals, props, over, glowRed, glowViolet]) g.add(b.build());
  g.userData.shafts = shafts.build();
  g.add(g.userData.shafts);
  return g;
}
function bossGlade() {
  if (!land.s) { land.gladePending = true; return; } // the art is still loading: as soon as it is there
  if (!land.root?.parent || land.chunks.length <= BEHIND) return;
  land.glade ||= buildGlade(land.s);
  land.chunks[BEHIND].add(land.glade); // a walk moves it to the strip that comes in (travel.start)
}
// the warden calls for his glade when he is built (his behaviour is untouched)
const wardenBuild = warden.build;
warden.build = function (e, ...rest) { try { bossGlade(); } catch (err) { console.error(err); } return wardenBuild.call(this, e, ...rest); };

// ---- under the canopy: darker sprites and a green haze -------------------------------------------------
const TINT = new THREE.Color(1, 1, 1); // DAY.scene, a little darker and greener
const DEEP = new THREE.Color(1, 1, 1); // the canopy, darker still
const SHADE = new THREE.Color(0xb2c6bc), SHADE_DEEP = new THREE.Color(0x8aa098); // multiply, as sRGB hex
const WHITE = new THREE.Color(1, 1, 1);
const HAZE = 0x24483a, HAZE_K = 0.66;
let fogSet = -1;
const mixHex = (a, b, k) => {
  const ch = (sh) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
function underCanopy(renderer, scene) {
  tickDaytime(); // the star clock (no sky here, but fireflies and others may read it)
  // at night the moonlight is already dim: shade less, so the path and the fight still read
  const lift = DAY.night.value * 0.55;
  TINT.copy(SHADE).lerp(WHITE, lift).multiply(DAY.scene);
  DEEP.copy(SHADE_DEEP).lerp(WHITE, lift).multiply(DAY.scene);
  // fog and clear colour: whatever src/daytime.js painted (the sky's horizon), pulled into a forest haze
  const fc = scene.fog?.color;
  if (fc && fc.getHex() !== fogSet) {
    fogSet = mixHex(fc.getHex(), HAZE, HAZE_K); // mixed as the eye sees it (sRGB), not in linear light
    fc.setHex(fogSet);
    if (scene.background?.isColor) scene.background.setHex(fogSet);
  }
  const day = DAY.night.value < 0.5;
  for (const g of land.chunks) if (g.userData.shafts) g.userData.shafts.visible = day;
  if (land.glade) land.glade.userData.shafts.visible = day;
}

// the ground stays; the strips come and go
const land = { s: null, root: null, ground: null, chunks: [], seed: 1, bias: [1, 1, 1, 1], next: 0, river: { side: 1, chance: 0 }, glade: null };
function disposeChunk(g) {
  land.root.remove(g);
  if (land.glade && land.glade.parent === g) { g.remove(land.glade); land.glade = disposeGroup(land.glade); }
  disposeGroup(g);
}
function disposeGroup(g) {
  g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return null;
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
  if (land.glade) land.glade = disposeGroup(land.glade);
  land.seed = seed >>> 0;
  const rnd = seeded(land.seed ^ 0x9e3779b9);
  land.bias = MOOD_KEYS.map(() => 0.3 + rnd() * 1.4); // this run's taste
  land.river = { side: rnd() < 0.5 ? -1 : 1, chance: rnd() < 0.8 ? lerp(0.35, 0.85, rnd()) : 0 };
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
    // the boss's glade (built when he was) goes with the strip he will be fought on
    if (land.glade) land.chunks[BEHIND + WALK].add(land.glade);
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
    loadScenery('forest', ['ground'])
      .then((s) => {
        land.s = s;
        land.ground = makeGround(s.tex.ground, PX * 64 * 40);
        land.ground.material.color = TINT;
        land.ground.onBeforeRender = underCanopy;
        scenery.add(land.ground);
        // the Red Rumble, far off down the path: past the last strips, a faint red shape in the haze between the
        // trunks, its foot under the far ground (docs/rift-plan.md). Drawn see-through, so the haze tints it.
        scenery.add(makeSilhouette('m', { x: 3, y: -2.5, z: -90, texel: 0.66, opacity: 0.35 }));
        resetLand(Math.random() * 2 ** 32);
        if (land.gladePending) { land.gladePending = false; bossGlade(); }
      })
      .catch((err) => console.error('forest scenery failed', err));
  }
  group.add(scenery);
}

// =================================================================================================
// ZONE
// =================================================================================================
// Hand-made groups (src/battle.js pickEncounter; the rules are in zones/plains.js above GROUPS).
// Wisps only come out at night (night: true); by day those groups are skipped. Names: i18n 'grp.forest.<id>'.
const GROUPS = [
  { id: 'thornPatch', tier: 1, ids: ['thornling', 'thornling'] },             // spine volleys go through a guard: DODGE practice
  { id: 'mushroomMedic', tier: 1, ids: ['thornling', 'puffcap'] },            // a healer: kill it first
  { id: 'nightFlight', tier: 1, ids: ['nightwing', 'thornling'] },            // feint dives: wait for the real swoop
  { id: 'willOWisp', tier: 1, ids: ['thornling', 'wisp'], night: true },      // elusive: only perfect presses hurt it
  { id: 'stumpWall', tier: 2, ids: ['puffcap', 'thornling', 'stumpkin'], guard: 2 }, // the armoured stump shields the healer: Lunge through it
  { id: 'barkAmbush', tier: 2, ids: ['nightwing', 'stumpkin'], opener: [1] }, // Bark Slam on turn one: Cleave to stagger
  { id: 'talonFlock', tier: 2, ids: ['nightwing', 'puffcap', 'nightwing'] },  // two divers kept topped up: medic first, then defend
  { id: 'wispDance', tier: 2, ids: ['wisp', 'wisp'], night: true },           // two elusive flames: patience and perfect presses
  { id: 'groveKeepers', tier: 3, ids: ['stumpkin', 'puffcap', 'stumpkin'] },  // two armoured stumps and their medic: kill order matters
  { id: 'thornHedge', tier: 3, ids: ['thornling', 'thornling', 'stumpkin'], guard: 2 }, // a wall of bark, needles behind: break it or go wide
  { id: 'rootAmbush', tier: 3, ids: ['puffcap', 'nightwing', 'stumpkin'], opener: [2] }, // a slam to stagger while the medic heals
  { id: 'midnightCourt', tier: 3, ids: ['wisp', 'puffcap', 'stumpkin'], guard: 2, night: true }, // the stump guards the flame and the healer
  // ENEMY PASSIVES (src/battle.js): a 4-monster crowd and the new passives
  { id: 'sproutSwarm', tier: 2, ids: ['thornling', 'wisp', 'thornling', 'thornling'] }, // spiky sprouts everywhere: go wide, or hit once and hard
  { id: 'overgrowth', tier: 3, ids: ['puffcap', 'stumpkin', 'thornling'] },  // the mushroom keeps growing behind a stump that covers it
  { id: 'wardenAlone', tier: 'boss', ids: ['warden'] },
  { id: 'wardenHerd', tier: 'boss', ids: ['puffcap', 'warden', 'thornling'] }, // he comes with a medic and a thornling
];

export default {
  id: 'forest',
  name: 'Whisper Forest',
  // sky = the horizon colour of the day sky; src/daytime.js repaints sky and fog for the time of day
  theme: { grass: 0x3f7f52, grass2: 0x376f4a, rock: 0x7c8a8a, tree: 0x2c6660, sky: 0xd8f0fc },
  pixelScenery: true, // decorate() brings its own ground and canopy (no sky: the haze shows through)
  decorate,
  fog: [12, 58], // a green haze under the canopy; the path still reads well into the distance
  // procedural land: a new one every run, and the hero walks on between fights (src/battle.js)
  newLand: (seed) => resetLand(seed),
  travel,
  battles: 4, // + the boss (battle 5)
  groups: GROUPS,
  boss: 'warden',
  enemies: { puffcap, puffcapSmall, thornling, nightwing, stumpkin, wisp, warden },
};
