// Zone 3 – "Sunscorch Desert". Follows src/CONTRACT.md §2 (Zones) and docs/desert-plan.md.
// The zone that teaches "pick your target and your tool": the cactus pricks Slash and Whirlwind
// (Cactling), the worm hides under the sand (Dune Worm), the shimmer splits into mirage copies (Shimmer),
// the scorpion's venom poisons (Dunestinger) and the lizard acts twice every other turn (Sandskipper).
// By day "scorched" attacks also drain 1 energy; at night the scorpions come out.
// Boss: the Sand Sphinx – the Riddle of Three, then a sandstorm.
// Art (drawn by Opus with the pixel-art skills):
//   enemies + props: art/desert-enemies.px.js -> public/sprites/desert-enemies.png/.json
//   boss (layers body / paws / head + props): art/boss-sphinx.px.js -> public/sprites/sphinx.png/.json
//   scenery: art/desert.px.js -> public/sprites/desert*.png
// Engine hooks used (src/battle.js): strike { poison, scorched, thorns }, EnemyDef prickly / quick,
// e.burrowed, ctx.decoy(), ctx.riddle() / ctx.riddleMark(), ctx.weather().
import * as THREE from 'three';
import { ease, lerp, squash, settle, front, chest, anim, rootTo, recoil, fire, pick, seeded } from './kit.js';
import { PX, loadScenery, SpriteBatch, makeGround, makeSky, makeHills, makeSilhouette } from './scenery.js';
import { loadSpriteSheet, spriteEnemy, spriteLayer, spriteProp } from './sprite-enemy.js';
import { DAY, getDaytime } from '../daytime.js';

const SHEET = 'desert-enemies', BOSS = 'sphinx';
for (const n of [SHEET, BOSS]) loadSpriteSheet(n);

const PI = Math.PI;
const dodged = (r) => r === 'dodge' || r === 'perfectDodge';
const isNight = () => getDaytime().night > 0.5;

const COL = {
  sand: new THREE.Color(0.95, 0.78, 0.45),
  venom: new THREE.Color(0.55, 1, 0.35),
  cactus: new THREE.Color(0.45, 0.7, 0.35),
  heat: new THREE.Color(1, 0.6, 0.25),
  gold: new THREE.Color(1, 0.82, 0.3),
  stone: new THREE.Color(0.85, 0.72, 0.5),
};

const prop = (ctx, name, sheet = SHEET) => spriteProp(sheet, name, { owner: ctx.e });
function drop(ctx, p) {
  ctx.scene.remove(p.object);
  p.dispose();
}
const underHero = (ctx) => ctx.heroPos().setY(0);
const basicIdle = (e) => {
  e.sprite.play('idle');
  e.body.position.set(0, 0, 0);
  e.body.scale.set(1, 1, 1);
};

// =================================================================================================
// SANDSKIPPER – a quick frilled lizard. Acts twice every other turn (EnemyDef `quick`).
// frames: idle_0/1, whip_0/1, kick_0/1, hurt
// =================================================================================================
const sandskipper = {
  name: 'Sandskipper', hp: 7, atk: 2, radius: 0.55, height: 1.3, boss: false, quick: true,
  sfx: { punch: 'bite', shoot: 'whoosh' }, // its own voice (see enemySfx in battle.js)
  build(e) { spriteEnemy(e, SHEET, 'sandskipper', { burst: 0xd9a24a }).play('idle'); },
  idle: basicIdle,
  attacks: [
    {
      id: 'tailWhip', name: 'Tail Whip', weight: 2,
      // scuttles in, spins and lashes with the tail: a quick swat, easy to BLOCK.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        for (const g of [3.2, 2.0, 1.2]) { ctx.sfx('slimeHop'); await ctx.hop(front(ctx, g), 0.16, 0.2); }
        ctx.hint('BLOCK!');
        sp.show('whip_0');
        await ctx.hang(0.05, 0.45); // DELAYED HIT: tail up, an uneven hold before the lash starts
        const wind = ctx.rand(0.4, 0.7);
        ctx.cue(chest(ctx, 0.8), wind);
        await anim(ctx, wind - 0.08, (k) => squash(e, 1 - 0.08 * ease.out(k)));
        sp.show('whip_1');
        ctx.sfx('punch');
        const res = await ctx.strike({ damage: e.atk, dodge: 0.8, block: 1.3, label: 'Tail Whip' });
        settle(e);
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.show('idle_0');
        await ctx.goHome();
        settle(e);
      },
    },
    {
      id: 'sandKick', name: 'Sand Kick', weight: 1.5, ranged: true,
      // kicks a spray of sand from afar: low and wide, DODGE it.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.sfx('slimeHop');
        await ctx.hop(front(ctx, 3.6), 0.25, 0.35);
        ctx.hint('DODGE!');
        sp.show('kick_0');
        await anim(ctx, ctx.rand(0.25, 0.55), (k) => { e.body.position.x = Math.sin(k * 30) * 0.03; });
        e.body.position.x = 0;
        sp.show('kick_1');
        ctx.sfx('shoot');
        const burst = prop(ctx, 'sandburst');
        const at = underHero(ctx);
        burst.object.position.copy(at);
        ctx.cue(chest(ctx, 0.6), 0.4);
        await anim(ctx, 0.4);
        ctx.scene.add(burst.object);
        burst.play('burst', { restart: true });
        const res = await ctx.strike({ damage: e.atk, dodge: 1.25, block: 0.6, parry: false, label: 'Sand Kick' });
        ctx.fx.burst(at.clone().setY(0.4), COL.sand, res === 'hit' ? 12 : 6, 4);
        await anim(ctx, 0.25);
        drop(ctx, burst);
        sp.show('idle_1');
        await ctx.goHome();
        settle(e);
      },
    },
  ],
};

// =================================================================================================
// DUNESTINGER – a bone-white scorpion. Armour 1, venom poisons. Stronger at night.
// frames: idle_0/1, pinch_0..2, sting_0/1, hurt · anims pinch, sting_tell, sting · prop: venom
// =================================================================================================
const dunestinger = {
  entrance: 'dig',
  name: 'Dunestinger', hp: 12, atk: 3, radius: 0.75, height: 1.4, boss: false, armor: 1,
  sfx: { shoot: 'sting', charge: 'hiss', punch: 'bite' }, // its own voice (see enemySfx in battle.js)
  stepUp: true, // ENEMY PASSIVES: the armoured scorpion covers a hurt ally
  build(e) {
    spriteEnemy(e, SHEET, 'dunestinger', { burst: 0xe8dcc0 }).play('idle');
    if (isNight()) e.atk += 1; // the cold nights belong to the scorpions
  },
  idle: basicIdle,
  attacks: [
    {
      id: 'pincerPinch', name: 'Pincer Pinch', weight: 2,
      // walks up and snaps twice: the second snap comes a beat later than you think. BLOCK both.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        await rootTo(ctx, front(ctx, 1.5), 0.55, ease.inOut, (k) => { e.body.position.y = Math.abs(Math.sin(k * PI * 4)) * 0.05; });
        e.body.position.y = 0;
        ctx.hint('BLOCK!');
        let res;
        for (const wind of [0.55, ctx.rand(0.45, 0.9)]) {
          sp.show('pinch_0');
          ctx.cue(chest(ctx), wind);
          await anim(ctx, wind - 0.06);
          sp.show(res ? 'pinch_2' : 'pinch_1');
          ctx.sfx('punch');
          res = await ctx.strike({ damage: e.atk, dodge: 0.7, block: 1.25, label: 'Pincer Pinch' });
          if (res === 'parry') break;
          await anim(ctx, 0.12);
        }
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.show('idle_0');
        await ctx.goHome();
        settle(e);
      },
    },
    {
      id: 'venomSting', name: 'Venom Sting', weight: 1.5, ranged: true,
      // the tail curls high and glows... then flicks a drop of venom. DODGE it, or you're poisoned.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.hint('DODGE!');
        sp.play('sting_tell', { restart: true });
        await anim(ctx, ctx.rand(0.5, 1.0), (k) => squash(e, 1 + 0.06 * ease.out(k)));
        settle(e);
        sp.show('sting_1');
        ctx.sfx('shoot');
        const drip = prop(ctx, 'venom');
        drip.play('fly');
        const from = e.root.position.clone();
        from.y = 1.5;
        const to = chest(ctx);
        drip.aim(from, to);
        const res = await fire(ctx, drip.object, from, to, {
          dur: 0.45, arc: 0.8, color: COL.venom,
          strike: { damage: e.atk, dodge: 1.2, block: 0.5, parry: false, poison: 3, label: 'Venom Sting' },
        });
        drip.dispose();
        if (res === 'hit') ctx.fx.burst(to, COL.venom, 10, 3);
        sp.play('idle');
        settle(e);
      },
    },
  ],
};

// =================================================================================================
// CACTLING – a round cactus with a flower. Prickly: Slash / Whirlwind prick you back (EnemyDef `prickly`).
// frames: idle_0/1, spray_0/1, hug_0/1, hurt · prop: cneedle
// =================================================================================================
const cactling = {
  entrance: 'dig',
  name: 'Cactling', hp: 10, atk: 2, radius: 0.6, height: 1.6, boss: false, prickly: 1,
  sfx: { shoot: 'sting', charge: 'creak' }, // its own voice (see enemySfx in battle.js)
  build(e) { spriteEnemy(e, SHEET, 'cactling', { burst: 0x6aa84a }).play('idle'); },
  idle: basicIdle,
  attacks: [
    {
      id: 'needleSpray', name: 'Needle Spray', weight: 2, ranged: true,
      // puffs up and fires a fan of needles. They go through any guard: DODGE.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.hint('DODGE!');
        sp.show('spray_0');
        await anim(ctx, ctx.rand(0.35, 0.7), (k) => squash(e, 1 + 0.12 * ease.out(k)));
        settle(e);
        sp.show('spray_1');
        const n = 2 + (Math.random() < 0.5 ? 1 : 0);
        let res;
        for (let i = 0; i < n; i++) {
          ctx.sfx('shoot');
          const nd = prop(ctx, 'cneedle');
          const from = e.root.position.clone();
          from.y = 1.0;
          const to = chest(ctx);
          nd.aim(from, to);
          res = await fire(ctx, nd.object, from, to, {
            dur: 0.34, color: COL.cactus,
            strike: { damage: Math.max(1, e.atk - 1), dodge: 1.1, block: 0, parry: false, label: 'Needle' },
          });
          nd.dispose();
          if (i < n - 1) await ctx.wait(ctx.rand(0.1, 0.3));
        }
        sp.play('idle');
      },
    },
    {
      id: 'pricklyHug', name: 'Prickly Hug', weight: 1.5,
      // waddles up for a hug. You can block it... but the spines still prick (thorns 1).
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        for (const g of [2.6, 1.8, 1.1]) { ctx.sfx('slimeHop'); await ctx.hop(front(ctx, g), 0.22, 0.2); }
        ctx.hint('BLOCK!');
        const wind = ctx.rand(0.5, 0.8);
        ctx.cue(chest(ctx), wind);
        sp.show('hug_0');
        await anim(ctx, wind - 0.08, (k) => squash(e, 1 + 0.06 * ease.out(k)));
        sp.show('hug_1');
        const res = await ctx.strike({ damage: e.atk, dodge: 0.9, block: 1.2, thorns: 1, label: 'Prickly Hug' });
        ctx.fx.burst(chest(ctx), COL.cactus, 6, 3);
        settle(e);
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.show('idle_0');
        await ctx.goHome();
        settle(e);
      },
    },
  ],
};

// =================================================================================================
// SHIMMER – a heat-mirage spirit. On its first turn it splits into identical copies (ctx.decoy):
// only one is real. Copies poof when hit and never act.
// anims idle, split (event 'split'), flicker, cast, slap, hurt, poof · prop: heatwave
// =================================================================================================
const shimmerSplit = {
  id: 'split', name: 'Mirage', weight: 0, ranged: true,
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('Which one is real?');
    ctx.sfx('charge');
    let made = false;
    const spawn = () => {
      if (made) return;
      made = true;
      const n = Math.random() < 0.5 ? 1 : 2;
      for (let i = 0; i < n; i++) {
        const d = ctx.decoy();
        if (d) ctx.fx.burst(d.root.position.clone().setY(1), COL.heat, 8, 3);
      }
    };
    await sp.play('split', { restart: true, onEvent: (name) => { if (name === 'split') spawn(); } });
    spawn();
    sp.play('idle');
    settle(e);
  },
};
const shimmer = {
  name: 'Shimmer', hp: 8, atk: 2, radius: 0.6, height: 1.8, boss: false,
  sfx: { charge: 'magic', shoot: 'magic' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    spriteEnemy(e, SHEET, 'shimmer', { burst: 0xffb070 }).play('idle');
    e.data.split = false;
  },
  idle: basicIdle,
  chooseAttack(e, ctx) {
    if (!e.data.split && !e.decoy) {
      e.data.split = true;
      return shimmerSplit;
    }
    return pick(ctx, shimmer.attacks.filter((a) => a.weight > 0));
  },
  attacks: [
    shimmerSplit,
    {
      id: 'heatWave', name: 'Heat Wave', weight: 2, ranged: true,
      // a ripple of searing air rolls out. No guard stops it: DODGE. Scorched: by day it drains energy.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.hint('DODGE!');
        await sp.play('cast', { restart: true });
        const wave = prop(ctx, 'heatwave');
        wave.play('fly');
        const from = e.root.position.clone();
        from.y = 1.2;
        const to = chest(ctx);
        wave.aim(from, to);
        await fire(ctx, wave.object, from, to, {
          dur: ctx.rand(0.5, 0.75), color: COL.heat,
          strike: { damage: e.atk, dodge: 1.2, block: 0, parry: false, scorched: true, label: 'Heat Wave' },
        });
        wave.dispose();
        sp.play('idle');
      },
    },
    {
      id: 'flickerSlap', name: 'Flicker Slap', weight: 1.5,
      // flickers out, reappears beside you and slaps: BLOCK.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        sp.play('flicker', { restart: true });
        await anim(ctx, 0.3, (k) => { sp.scale = 1 - 0.6 * k; });
        e.root.position.copy(front(ctx, 1.3));
        await anim(ctx, 0.2, (k) => { sp.scale = 0.4 + 0.6 * k; });
        sp.scale = 1;
        ctx.hint('BLOCK!');
        const wind = ctx.rand(0.35, 0.65);
        ctx.cue(chest(ctx), wind);
        await sp.play('slap', { restart: true, speed: 0.6 / wind });
        const res = await ctx.strike({ damage: e.atk, dodge: 0.8, block: 1.2, label: 'Flicker Slap' });
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.play('flicker', { restart: true });
        await anim(ctx, 0.25, (k) => { sp.scale = 1 - 0.6 * k; });
        e.root.position.copy(e.home);
        await anim(ctx, 0.2, (k) => { sp.scale = 0.4 + 0.6 * k; });
        sp.scale = 1;
        sp.play('idle');
        settle(e);
      },
    },
  ],
};

// =================================================================================================
// DUNE WORM – burrows (untargetable for a turn: e.burrowed), then erupts under the hero.
// anims idle, burrow (event 'hidden'), burrowed (loop), erupt (impact), bite (impact), hurt · prop: sandburst
// =================================================================================================
const wormBurrow = {
  id: 'burrow', name: 'Burrow', weight: 0, ranged: true,
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('It dives under the sand!');
    ctx.sfx('slam');
    await sp.play('burrow', { restart: true, onEvent: (n) => { if (n === 'hidden') e.burrowed = true; } });
    e.burrowed = true;
    sp.play('burrowed');
    ctx.fx.burst(e.root.position.clone().setY(0.3), COL.sand, 10, 3);
  },
};
const wormErupt = {
  id: 'erupt', name: 'Erupt', weight: 0,
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('DODGE!');
    // the mound slides under the hero, then bursts up
    sp.play('burrowed');
    const at = underHero(ctx);
    const from = e.root.position.clone();
    await anim(ctx, 0.6, (k) => { e.root.position.lerpVectors(from, front(ctx, 0.4), ease.inOut(k)); });
    const wait = ctx.rand(0.35, 0.8);
    ctx.cue(chest(ctx, 0.8), wait);
    await anim(ctx, wait - 0.1, (k) => { e.body.position.x = Math.sin(k * 50) * 0.04; });
    e.body.position.x = 0;
    e.burrowed = false;
    sp.play('erupt', { restart: true });
    ctx.sfx('slam');
    ctx.shake(0.3);
    const res = await ctx.strike({ damage: e.atk + 2, dodge: 1.15, block: 0, parry: false, label: 'Erupt' });
    ctx.fx.burst(at.clone().setY(0.6), COL.sand, res === 'hit' ? 18 : 10, 6);
    await anim(ctx, 0.45);
    sp.play('idle');
    await ctx.goHome();
    settle(e);
  },
};
const duneworm = {
  entrance: 'dig',
  name: 'Dune Worm', hp: 15, atk: 3, radius: 0.85, height: 2.6, boss: false,
  sfx: { charge: 'hiss', slam: 'rock', punch: 'bite' }, // its own voice (see enemySfx in battle.js)
  passives: ['hide'], // ENEMY PASSIVES: a thick, sandy hide
  build(e) {
    spriteEnemy(e, SHEET, 'duneworm', { burst: 0xc89a5a }).play('idle');
    e.data.lastBurrow = -3;
    e.data.turn = 0;
  },
  idle(e) {
    e.sprite.play(e.burrowed ? 'burrowed' : 'idle');
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    if (e.burrowed) return wormErupt;
    if (d.turn - d.lastBurrow >= 2 && ctx.rand(0, 1) < 0.5) { d.lastBurrow = d.turn; return wormBurrow; }
    return duneworm.attacks[0];
  },
  attacks: [
    {
      id: 'bite', name: 'Bite', weight: 1,
      // rears up, sways... and lunges with its round mouth: BLOCK.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        await rootTo(ctx, front(ctx, 1.6), 0.5, ease.inOut);
        ctx.hint('BLOCK!');
        const wind = ctx.rand(0.5, 0.85);
        ctx.cue(chest(ctx, 1.2), wind);
        sp.show('bite_0');
        await anim(ctx, wind - 0.08, (k) => { e.body.position.x = Math.sin(k * PI * 2) * 0.12; });
        e.body.position.x = 0;
        sp.show('bite_1');
        ctx.sfx('punch');
        const res = await ctx.strike({ damage: e.atk, dodge: 0.8, block: 1.2, label: 'Bite' });
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.play('idle');
        await ctx.goHome();
        settle(e);
      },
    },
    wormBurrow, wormErupt,
  ],
};

// =================================================================================================
// BOSS – THE SAND SPHINX (sheet: sphinx). Layers: body (e.sprite), paws (on `shoulder`), head (on `neck`).
// Head looks: normal, _glow (eyes lit: the riddle), _p2 (sandstorm). Riddle of Three: symbols above its
// head (block = BLOCK, wing = DODGE), then strikes in that order – the wrong button is a hit.
// =================================================================================================
const sHead = (d, k) => `head_${k}${d.storm ? '_p2' : d.glow ? '_glow' : ''}`;
function sPose(e, body, paws, head) {
  const d = e.data;
  if (body && e.sprite.anim !== body) e.sprite.play(body, { restart: true });
  if (paws && d.paws.anim !== paws) d.paws.play(paws, { restart: true });
  if (head) { const n = sHead(d, head); if (d.head.anim !== n) d.head.play(n, { restart: true }); }
}
function sSettle(e) {
  const d = e.data;
  settle(e);
  d.glow = false;
  d.head.hurtFrame = d.storm ? 'head_storm_hurt' : 'head_hurt';
  sPose(e, 'idle', 'paws_rest', 'idle');
}
/** in the sandstorm the ring shows up late: wait part of the wind-up first */
async function stormCue(ctx, at, wind) {
  const d = ctx.e.data;
  if (d.storm) {
    const late = wind * 0.35;
    await anim(ctx, late);
    ctx.cue(at, wind - late);
    await anim(ctx, wind - late - 0.06);
  } else {
    ctx.cue(at, wind);
    await anim(ctx, wind - 0.06);
  }
}

const sphinxRiddle = {
  id: 'riddle', name: 'Riddle of Three', weight: 2,
  async run(ctx) {
    const e = ctx.e, d = e.data;
    d.glow = true;
    sPose(e, 'roar', 'paws_rest', 'roar');
    ctx.sfx('charge');
    const n = d.storm ? 4 : 3;
    const list = Array.from({ length: n }, () => (Math.random() < 0.5 ? 'block' : 'dodge'));
    ctx.riddle(list);
    ctx.hint(d.storm ? 'Answer the riddle of four!' : 'Answer the riddle!');
    await anim(ctx, 1.1 + n * 0.25);
    sPose(e, 'crouch', null, 'idle');
    let res;
    for (let i = 0; i < n; i++) {
      ctx.riddleMark(i);
      const blockIt = list[i] === 'block';
      const wind = ctx.rand(0.55, 0.85);
      if (blockIt) sPose(e, 'crouch', 'paws_raise', null);
      else sPose(e, 'crouch', null, 'roar');
      await stormCue(ctx, chest(ctx), wind);
      if (blockIt) { sPose(e, 'slam', 'paws_slam', null); ctx.sfx('slam'); ctx.shake(0.25); }
      else { ctx.sfx('shoot'); }
      res = await ctx.strike(blockIt
        ? { damage: e.atk, dodge: 0, block: 1.2, label: 'Riddle' }
        : { damage: e.atk, dodge: 1.2, block: 0, parry: false, scorched: true, label: 'Riddle' });
      ctx.fx.burst(chest(ctx), blockIt ? COL.stone : COL.sand, 6, 4);
      await anim(ctx, 0.25);
    }
    ctx.riddle(null);
    sSettle(e);
  },
};

async function breath(ctx, wind) {
  const e = ctx.e, d = e.data;
  sPose(e, 'idle', 'paws_rest', 'breath');
  await stormCue(ctx, chest(ctx), wind);
  const cone = prop(ctx, 'breath_0', BOSS);
  const mouth = d.head.worldPoint('mouth', new THREE.Vector3());
  cone.object.position.copy(mouth);
  ctx.scene.add(cone.object);
  ctx.sfx('shoot');
  const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.2, block: 0, parry: false, scorched: true, label: 'Sand Breath' });
  ctx.fx.burst(chest(ctx), COL.sand, res === 'hit' ? 16 : 8, 5);
  await anim(ctx, 0.35, (k) => { cone.scale = 1 + 0.2 * k; });
  drop(ctx, cone);
}
const sphinxBreath = {
  id: 'sandBreath', name: 'Sand Breath', weight: 2,
  // a cone of scouring sand: DODGE. Scorched. In the sandstorm it breathes twice.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('DODGE!');
    await breath(ctx, ctx.rand(0.7, 1.0));
    if (d.storm) { await ctx.wait(ctx.rand(0.2, 0.45)); await breath(ctx, 0.6); }
    sSettle(e);
  },
};

const sphinxSlam = {
  id: 'pawSlam', name: 'Paw Slam', weight: 1.5,
  // raises a huge paw, holds... SLAM. Heavy, but you can BLOCK it.
  async run(ctx) {
    const e = ctx.e;
    ctx.hint('BLOCK!');
    sPose(e, 'crouch', 'paws_raise', 'idle');
    await stormCue(ctx, chest(ctx), ctx.rand(0.7, 1.1));
    sPose(e, 'slam', 'paws_slam', 'roar');
    ctx.sfx('slam');
    ctx.shake(0.45);
    const res = await ctx.strike({ damage: e.atk + 2, dodge: 0.9, block: 1.2, label: 'Paw Slam' });
    ctx.fx.burst(underHero(ctx).setY(0.3), COL.stone, 14, 5);
    if (res === 'parry') { sPose(e, 'hurt', null, null); await anim(ctx, 0.4); }
    sSettle(e);
  },
};

const sphinxCourt = {
  id: 'mirageCourt', name: 'Mirage Court', weight: 0,
  // the eyes flash and two Shimmers rise from the heat (each will split into its own mirages).
  async run(ctx) {
    const e = ctx.e, d = e.data;
    d.glow = true;
    ctx.hint('The Sphinx calls its court!');
    sPose(e, 'roar', 'paws_rest', 'roar');
    await anim(ctx, 0.5);
    ctx.sfx('heal');
    for (let i = 0; i < 2; i++) {
      const m = ctx.summon('shimmer');
      if (m) ctx.fx.burst(m.root.position.clone().setY(1), COL.heat, 10, 4);
    }
    await anim(ctx, 0.7);
    sSettle(e);
  },
};

const sphinxStorm = {
  id: 'sandstorm', name: 'Sandstorm', weight: 0,
  // phase change at 50% hp: the cracks flare, a sandstorm swallows the arena. Rings show late from here.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('A sandstorm rises!');
    d.glow = true;
    sPose(e, 'roar', 'paws_rest', 'roar');
    ctx.sfx('charge');
    await anim(ctx, 0.6, (k) => { e.body.position.x = Math.sin(k * 60) * 0.05 * k; });
    e.body.position.x = 0;
    d.storm = true;
    d.glow = false;
    ctx.weather('sandstorm');
    ctx.sfx('slam');
    ctx.shake(0.5);
    ctx.fx.ring(e.root.position, 3.2, 0xffc24a, 0.45);
    sPose(e, null, null, 'roar');
    await anim(ctx, 0.9);
    sSettle(e);
  },
};

const SPHINX_BASIC = [sphinxRiddle, sphinxBreath, sphinxSlam];
const sphinx = {
  entrance: 'rise',
  name: 'Sand Sphinx', hp: 90, atk: 4, radius: 2.2, height: 4.1, boss: true,
  sfx: { charge: 'roar', shoot: 'hiss', heal: 'magic' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    const d = e.data;
    const body = spriteEnemy(e, BOSS, 'body', { burst: 0xd8b878, hurtFrame: 'body_hurt' });
    d.paws = spriteLayer(e, BOSS, 'paws', { layer: 1, attach: { to: body, point: 'shoulder' } });
    d.head = spriteLayer(e, BOSS, 'head', { layer: 2, attach: { to: body, point: 'neck' }, autoHurt: true, hurtFrame: 'head_hurt' });
    // the raised foreleg crosses the face: on that frame the paws draw in front of the head
    Object.defineProperty(d.paws, 'layer', { get() { return this.shown === 'paws_raise' ? 3 : 1; }, set() {} });
    d.storm = false;
    d.glow = false;
    d.turn = 0;
    d.lastCourt = -2;
    sPose(e, 'idle', 'paws_rest', 'idle');
  },
  idle(e) {
    const d = e.data;
    d.head.hurtFrame = d.storm ? 'head_storm_hurt' : 'head_hurt';
    sPose(e, 'idle', 'paws_rest', 'idle');
    e.body.scale.set(1, 1, 1);
    e.body.position.set(0, 0, 0);
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    if (!d.storm && e.hp <= e.maxHp * 0.5) return sphinxStorm;
    if (d.storm) ctx.weather('sandstorm'); // keep the storm going if the overlay was reset
    if (ctx.enemies().length <= 1 && d.turn - d.lastCourt >= 4 && ctx.rand(0, 1) < 0.55) {
      d.lastCourt = d.turn;
      return sphinxCourt;
    }
    return pick(ctx, SPHINX_BASIC);
  },
  attacks: [sphinxRiddle, sphinxBreath, sphinxSlam, sphinxCourt, sphinxStorm],
};

// =================================================================================================
// ARENA DECORATION – all pixel art (art/desert.px.js -> public/sprites/desert*.png, npm run desert)
// =================================================================================================
// A desert you walk across, like the Plains and the Forest (src/zones/plains.js, forest.js): a row of strips
// (CHUNK deep) along a winding caravan trail into the distance (-z), generated from a seed, a new one every
// run. Between fights the hero walks on: every strip slides towards the camera, the ones behind are dropped
// and fresh ones are made far ahead, in the heat haze (zone.travel, src/battle.js). Each strip picks a mood
// (open dunes / rocky mesa / ruins / oasis), weighted by a per-run taste.
//   - Near dunes are billboards that sink into the ground sand, dune ridges are ground decals, the far dunes
//     band rings the horizon; red-rock mesas stand off to the sides.
//   - A dry riverbed (wadi) follows the trail at a distance on this run's side, in long stretches that join
//     up from strip to strip. An oasis (pond, palms, reeds) now and then beside the trail.
//   - A warm haze: the fog colour that src/daytime.js paints is pulled towards a pale sand by day.
//   - The Sphinx is fought on a buried plaza (flagstones, obelisks, a great arch) added to its strip.
// Nothing may stand on the fight (hero home -1.4,3.0; enemy slots x -1.7..3.2, z -4..-2; boss 1.1,-4.2), on Miro's
// line (x = -1.4), or between the fight and the battle camera, which orbits the fight (yaw up to ~70°).
const CHUNK = 16;            // strip depth
const BEHIND = 2, AHEAD = 5; // strips kept behind / ahead of the fight's strip
const WALK = 2;              // strips walked between two fights
const TRAIL_X = 0.5;         // the trail winds around this line (the fight's middle)
const WIDE = 66;             // strips reach this far to each side
const H = CHUNK / 2;
const hash = (k, salt) => seeded((land.seed ^ Math.imul(k + salt, 2654435761)) >>> 0);

// the trail's x at distance u: random bends every TRAIL_STEP, some smooth, some sharp
const TRAIL_STEP = 8;
function trailPoint(k) {
  const r = hash(k, 1013);
  const swing = r() < 0.3 ? 0.4 : 1;
  return { x: TRAIL_X + (r() - 0.5) * 6.6 * swing, sharp: r() < 0.25 };
}
function trailX(u) {
  const k = Math.floor(u / TRAIL_STEP), t = u / TRAIL_STEP - k;
  const a = trailPoint(k), b = trailPoint(k + 1);
  const e = b.sharp ? t : (1 - Math.cos(t * Math.PI)) / 2;
  return a.x + (b.x - a.x) * e;
}
// the dry riverbed: on this run's side, 12..22 units off the fight's middle, in long stretches (WADI_SEG)
const WADI_STEP = 10, WADI_SEG = 48;
function wadiX(u) {
  const k = Math.floor(u / WADI_STEP), t = u / WADI_STEP - k;
  const at = (i) => 12 + hash(i, 7331)() * 10;
  const e = (1 - Math.cos(t * Math.PI)) / 2;
  return TRAIL_X + land.wadi.side * (at(k) + (at(k + 1) - at(k)) * e);
}
const wadiOn = (u) => land.wadi.chance > 0 && hash(Math.floor(u / WADI_SEG), 4409)() < land.wadi.chance;

const MOODS = {
  //        near dunes, far dunes, ridge decals, saguaros, small cacti, rocks, boulders, mesas [min,max], ruin site, lone ruins, bushes, bones, oasis
  dunes: { dune: 10, far: 16, ridges: 12, sag: 3, small: 6, rocks: 4, boulders: 1, mesa: [0, 2], site: 0, lone: 0.2, bush: 10, bones: 4, oasis: 0.08, cracks: 0 },
  mesa:  { dune: 3, far: 8, ridges: 4, sag: 5, small: 10, rocks: 14, boulders: 3, mesa: [2, 5], site: 0, lone: 0.2, bush: 14, bones: 4, oasis: 0, cracks: 6 },
  ruins: { dune: 5, far: 10, ridges: 5, sag: 3, small: 6, rocks: 6, boulders: 1, mesa: [0, 2], site: 1, lone: 1, bush: 10, bones: 3, oasis: 0.15, cracks: 1 },
  oasis: { dune: 5, far: 10, ridges: 5, sag: 6, small: 10, rocks: 5, boulders: 1, mesa: [0, 1], site: 0.15, lone: 0.3, bush: 18, bones: 1, oasis: 1, cracks: 0 },
};
const MOOD_KEYS = Object.keys(MOODS);

/** inside what the orbiting battle camera looks across (around the fight of this strip, or of the strip
 *  ahead of it, where the camera stands while that one is fought), within radius r */
function inView(x, z, r) {
  for (const cz of [-0.8, -0.8 - CHUNK]) {
    const dx = x - 0.1, dz = z - cz;
    if (dz > -1.5 && dx * dx + dz * dz < r * r && Math.abs(dx) < 3 + Math.max(0, dz) * 2.75) return true;
  }
  return false;
}
const onWadi = (f, x, z, pad) => f.wadi && wadiOn(f.u - z) && Math.abs(x - wadiX(f.u - z)) < 1.3 + pad;
const onOasis = (f, x, z, pad) => f.oasis && Math.hypot((x - f.oasis.x) / 1.3, z - f.oasis.z) < f.oasis.r + pad;
/** where nothing may stand. kind: 'tiny' (ripples, footprints), 'low' (bushes, small cacti, rocks),
 *  'tall' (saguaros, palms, ruins), 'big' (dunes and mesas: also out of the camera's whole view) */
function blockedIn(f, x, z, kind) {
  if (f.plaza && kind !== 'tiny' && x > -21 && x < 23 && z > -19.5 && z < 5) return true; // the Sphinx's plaza (buildPlaza)
  if (x > -5.6 && x < 6.6 && z > -5.8 && z < 5.6) return true;          // the fight
  const tx = trailX(f.u - z);
  if (Math.abs(x - tx) < (kind === 'tiny' ? 1.5 : kind === 'low' ? 1.7 : 3.2)) return true; // the trail
  if (kind === 'tiny') return false;
  if (x > -2.6 && x < 0.8) return true;                                  // Miro's line
  if (x > -5 && x < 5.5 && (z > 3 || z < -5.4)) return true;           // the title camera's view of him (this strip's, the next one's)
  if (onWadi(f, x, z, kind === 'low' ? 0.1 : 0.9)) return true;
  if (onOasis(f, x, z, 0.4)) return true;
  if (kind === 'low') return inView(x, z, 11); // nothing stands right in front of the orbiting camera
  if (Math.abs(x - TRAIL_X) < 7 && z > -6.6) return true;                 // the battle view's lane
  for (const r of f.sites) if (Math.hypot(x - r.x, z - r.z) < r.r) return true;
  if (kind === 'big') return inView(x, z, 22) || Math.abs(x - TRAIL_X) < 10;
  return inView(x, z, 17) || (x > -8.5 && x < 9.5 && z > -8.5 && z < 7.5); // tall: out of the orbiting camera's way
}

/** one strip of land, centred on z = 0 of its group */
function buildChunk(s, seed, bias, idx, plaza = false) {
  const rnd = seeded(seed);
  const snap = (v) => Math.round(v / PX) * PX;
  const rz = () => lerp(-H, H, rnd());
  const side = () => (rnd() < 0.5 ? -1 : 1);
  const one = (list) => list[Math.floor(rnd() * list.length)];
  const count = ([a, b]) => a + Math.floor(rnd() * (b - a + 1));
  let r = rnd() * bias.reduce((a, b) => a + b, 0), mi = 0;
  while (mi < bias.length - 1 && (r -= bias[mi]) > 0) mi++;
  const M = MOODS[MOOD_KEYS[mi]];
  const f = { u: idx * CHUNK, wadi: land.wadi.chance > 0, oasis: null, sites: [], plaza };

  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4 });
  const water = new SpriteBatch(s, { depthWrite: false, renderOrder: -3 });
  const props = new SpriteBatch(s);
  const glowGold = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xffe7a0, color: 0xffc24a } });
  const glowWater = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xd2fff2, color: 0x7ff0dc } });
  const heat = new SpriteBatch(s, { depthWrite: false, renderOrder: 2 }); // heat shimmer: drawn late, by day
  const flat = (b, name, x, z, o = {}) => b.add(name, snap(x), o.y ?? 0.01, snap(z), { mode: 'flat', ...o });
  const taken = [];
  const free = (x, z, rr) => !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + rr);
  const blocked = (x, z, kind) => blockedIn(f, x, z, kind);
  const shadow = (x, z, w) => flat(decals, w < 0.6 ? 'shadow_s' : w > 1.4 ? 'shadow_l' : 'shadow', x + 0.15, z + 0.08, { scale: w > 1.4 ? w / 2.2 : w < 0.6 ? 1 : w });

  // ---- an oasis beside the trail (picked first: everything else keeps off it) ----
  if (rnd() < M.oasis && !plaza) {
    for (let tries = 0; tries < 12 && !f.oasis; tries++) {
      const z = lerp(-H + 3.5, H - 3.5, rnd()), x = TRAIL_X + side() * lerp(11, 22, rnd());
      if (Math.abs(x - trailX(f.u - z)) < 7 || onWadi(f, x, z, 4) || inView(x, z, 15)) continue;
      f.oasis = { x, z, r: 3.1 };
    }
  }
  // ---- a ruin site: a stretch of buried plaza with broken columns, an arch, a head, an obelisk ----
  if (rnd() < M.site && !plaza) {
    for (let tries = 0; tries < 12; tries++) {
      const x = TRAIL_X + side() * lerp(12, 30, rnd()), z = lerp(-H + 2, H - 2, rnd());
      if (Math.abs(x - trailX(f.u - z)) < 8 || onWadi(f, x, z, 5) || onOasis(f, x, z, 6) || inView(x, z, 14)) continue;
      f.site = { x, z };
      break;
    }
  }

  // ---- the caravan trail (overlapping tiles follow the bends), footprints and hoof marks on it ----
  for (let z = -H; z < H; z += PX * 64 * 0.3) {
    const x = trailX(f.u - z), slope = trailX(f.u - z - 0.5) - trailX(f.u - z + 0.5);
    flat(decals, 'path', x, z, { yaw: Math.PI / 2 + Math.atan2(slope, 1) });
  }
  for (let i = 0, n = Math.floor(rnd() * 3); i < n; i++) {
    const z = rz(), x = trailX(f.u - z) + (rnd() - 0.5) * 1.2, slope = trailX(f.u - z - 0.5) - trailX(f.u - z + 0.5);
    flat(decals, 'footprints', x, z, { yaw: Math.PI / 2 + Math.atan2(slope, 1) + 0.4, y: 0.012 });
  }

  // ---- the dry riverbed (tiles at fixed distances up the wadi, so they line up with the next strip's) ----
  const STEP = PX * 64 * 0.45;
  if (f.wadi) {
    const u0 = Math.ceil((f.u - H) / STEP) * STEP;
    for (let u = u0; u < f.u + H; u += STEP) {
      if (!wadiOn(u)) continue;
      if (plaza && f.u - u > -19.5 && f.u - u < 5 && Math.abs(wadiX(u)) < 24) continue; // the sand has buried it under the plaza
      const z = f.u - u, x = wadiX(u), slope = wadiX(u - 0.5) - wadiX(u + 0.5);
      flat(decals, 'riverbed', x, z, { yaw: Math.PI / 2 + Math.atan2(slope, 1), y: 0.008 });
      // its banks: dry bushes, stones, the odd bleached bone
      for (const sd of [-1, 1]) {
        if (rnd() > 0.45) continue;
        const bx = x + sd * lerp(1.6, 2.6, rnd()), bz = z + (rnd() - 0.5) * STEP;
        if (blocked(bx, bz, 'low') || !free(bx, bz, 0.5)) continue;
        const k = rnd();
        props.add(k < 0.45 ? one(['bush_dry_a', 'bush_dry_b']) : k < 0.8 ? one(['rock_a', 'rock_b']) : one(['bones_s', 'skull']), bx, 0, bz, k < 0.45 ? { sway: 0.6 } : {});
        if (k >= 0.45) shadow(bx, bz, 0.5);
        taken.push([bx, bz, 0.5]);
      }
      // ...and stones on the bed itself
      if (rnd() < 0.25) props.add('rock_b', x + (rnd() - 0.5) * 1.4, 0, z);
    }
  }

  // ---- the oasis: pond (glints at night), palms leaning over it, reeds ----
  if (f.oasis) {
    const { x: ox, z: oz } = f.oasis;
    flat(water, 'pond', ox, oz, { frames: 4, fps: 3, y: 0.012, scale: 1.3 });
    glowWater.add('pond', snap(ox), 0.016, snap(oz), { mode: 'flat', frames: 4, fps: 3, scale: 1.3 });
    glowWater.add('pond_glow', snap(ox), 0.018, snap(oz), { mode: 'flat', scale: 1.3 });
    flat(decals, 'ripples_b', ox + 3.6, oz + 2.2); flat(decals, 'ripples_a', ox - 4.2, oz - 2.4);
    const n = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.8, rr = lerp(3.5, 4.6, rnd());
      const x = ox + Math.cos(a) * rr * 1.3, z = oz + Math.sin(a) * rr * 0.9;
      if (blockedIn({ ...f, oasis: null }, x, z, 'tall')) continue;
      const name = one(['palm_a', 'palm_b', 'palm_a', 'palm_c']);
      props.add(name, x, 0, z, { sway: 1 });
      shadow(x + 0.3, z, 2.2);
      taken.push([x, z, 1]);
    }
    for (let i = 0; i < 10; i++) {
      const a = rnd() * Math.PI * 2, x = ox + Math.cos(a) * 2.9 * 1.3, z = oz + Math.sin(a) * 2.0;
      if (!blockedIn({ ...f, oasis: null }, x, z, 'low')) props.add(rnd() < 0.6 ? 'reeds_a' : 'reeds_b', x, 0, z, { sway: 0.8 });
    }
    for (let i = 0; i < 6; i++) {
      const a = rnd() * Math.PI * 2, rr = lerp(4.5, 7, rnd()), x = ox + Math.cos(a) * rr * 1.3, z = oz + Math.sin(a) * rr;
      if (blockedIn({ ...f, oasis: null }, x, z, 'low') || !free(x, z, 0.5)) continue;
      props.add(one(['bush_dry_a', 'barrel_a', 'barrel_b', 'saguaro_c', 'bush_dry_a']), x, 0, z);
      taken.push([x, z, 0.5]);
    }
    taken.push([ox, oz, 4.2]);
  }

  // ---- ruins: gold runes glow at night, a pool of light on the sand under each ----
  const RUIN = { pillar_a: 1, pillar_b: 1, pillar_c: 1.2, statue_head: 1.6, arch: 2, obelisk: 0.7 };
  const ruin = (name, x, z, check = true) => {
    const rr = RUIN[name];
    if (check && (blocked(x, z, 'tall') || !free(x, z, rr))) return false;
    props.add(name, x, 0, z);
    glowGold.add(name + '_glow', x, 0, z + 0.03);
    glowGold.add('glow_pool_gold', snap(x), 0.02, snap(z + 0.15), { mode: 'flat', scale: rr });
    shadow(x + 0.1, z, rr * 1.3);
    taken.push([x, z, rr]);
    return true;
  };
  if (f.site) {
    const { x: sx, z: sz } = f.site;
    // the plaza floor, half lost under the sand
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 1; j++) {
      if (rnd() < 0.35 || Math.abs(i) + Math.abs(j) > 3) continue;
      const x = sx + i * PX * 64, z = sz + j * PX * 32;
      if (!blocked(x, z, 'low')) flat(decals, 'flagstones', x, z, { y: 0.009 });
    }
    const list = ['arch', 'pillar_a', 'pillar_b', 'pillar_c', 'statue_head', 'obelisk', 'pillar_a', 'pillar_c'];
    const n = 3 + Math.floor(rnd() * 4);
    for (let i = 0, tries = 0; i < n && tries < 30; tries++) {
      const a = rnd() * Math.PI * 2, rr = lerp(2.5, 6.5, rnd());
      if (ruin(i === 0 && rnd() < 0.6 ? 'arch' : one(list), sx + Math.cos(a) * rr * 1.4, sz + Math.sin(a) * rr * 0.8)) i++;
    }
    f.sites.push({ x: sx, z: sz, r: 7.5 }); // the rest keeps off it
  }
  // lone ruins sticking out of the sand anywhere
  for (let i = 0, n = rnd() < M.lone ? 1 + Math.floor(rnd() * 3) : 0, tries = 0; i < n && tries < 40; tries++) {
    if (ruin(one(['pillar_b', 'pillar_c', 'statue_head', 'pillar_c', 'obelisk', 'pillar_a']), TRAIL_X + side() * lerp(7, 40, rnd() ** 1.2), rz())) i++;
  }

  // ---- dunes: low ones near the trail, big ones further out, a belt of them at the far sides ----
  const dune = (name, x, z, scale, kind) => {
    const w = props.size(name, scale)[0];
    if (blocked(x, z, kind) || !free(x, z, w * 0.32)) return false;
    // the far side of a dune hides what is behind it: keep the near ones low and wide
    props.add(name, x, 0, z, { scale });
    taken.push([x, z, w * 0.32]);
    return true;
  };
  for (let n = 0, tries = 0; n < M.dune && tries < M.dune * 15; tries++) {
    const x = TRAIL_X + side() * lerp(8, 34, rnd() ** 1.2), z = rz();
    const k = rnd();
    if (k < 0.5 ? dune('dune_b', x, z, 1, 'tall') : dune('dune_a', x, z, 1, 'big')) n++;
  }
  for (let n = 0, tries = 0; n < M.far && tries < M.far * 12; tries++) {
    const x = TRAIL_X + side() * lerp(28, WIDE, rnd()), z = rz();
    if (dune(rnd() < 0.55 ? 'dune_c' : 'dune_a', x, z, rnd() < 0.4 ? 2 : 1, 'big')) n++;
  }
  // ridge lines on the sand (decals)
  for (let n = 0, tries = 0; n < M.ridges && tries < M.ridges * 8; tries++) {
    const x = TRAIL_X + side() * lerp(4, 46, rnd()), z = rz();
    if (blocked(x, z, 'low')) continue;
    flat(decals, 'dune_ridge', x, z, { scale: rnd() < 0.5 ? 1 : 2, yaw: (rnd() - 0.5) * 0.5 });
    n++;
  }

  // ---- mesas: red rock buttes standing off to the sides ----
  for (let i = 0, n = count(M.mesa), tries = 0; i < n && tries < 40; tries++) {
    const big = rnd() < 0.5, name = big ? 'mesa_a' : 'mesa_b', scale = rnd() < 0.35 ? 2 : 1;
    const x = TRAIL_X + side() * lerp(14, WIDE - 4, rnd()), z = rz();
    const w = props.size(name, scale)[0];
    if (blocked(x, z, 'big') || inView(x, z, 18 + w) || !free(x, z, w * 0.45)) continue;
    props.add(name, x, 0, z, { scale });
    shadow(x + 0.4, z + 0.3, w * 0.8);
    taken.push([x, z, w * 0.45]);
    i++;
  }
  for (let n = 0, tries = 0; n < M.cracks && tries < 60; tries++) {
    const x = TRAIL_X + side() * lerp(4, 40, rnd()), z = rz();
    if (blocked(x, z, 'low')) continue;
    flat(decals, 'cracks', x, z, { scale: rnd() < 0.4 ? 2 : 1, yaw: Math.floor(rnd() * 2) * Math.PI });
    n++;
  }

  // ---- cacti, boulders, rocks, bones, dry bushes ----
  const thing = (name, x, z, rr, kind, o = {}) => {
    if (blocked(x, z, kind) || !free(x, z, rr)) return false;
    props.add(name, x, 0, z, o);
    if (!name.startsWith('bush') && name !== 'tumbleweed') shadow(x, z, rr < 0.55 ? 0.5 : rr * 1.1); // (a rolling tumbleweed can't keep a fixed shadow)
    taken.push([x, z, rr]);
    return true;
  };
  const scatter = (n, list, kind, near = 1.8, spread = 40) => {
    for (let k = 0, tries = 0; k < n && tries < n * 20; tries++) {
      const [name, rr] = one(list);
      if (thing(name, TRAIL_X + side() * lerp(near, spread, rnd() ** 1.3), rz(), rr, kind, name.startsWith('bush') ? { sway: 0.6 } : name === 'tumbleweed' ? { frames: 2, fps: 9, drift: (rnd() < 0.7 ? 1 : -1) * lerp(1.6, 3.6, rnd()), range: 52 } : {})) k++;
    }
  };
  scatter(M.sag, [['saguaro_a', 0.8], ['saguaro_b', 0.7], ['saguaro_a', 0.8]], 'tall', 7);
  scatter(M.small, [['saguaro_c', 0.4], ['barrel_a', 0.5], ['barrel_b', 0.4], ['barrel_a', 0.5]], 'low');
  scatter(M.boulders, [['boulder', 1.2]], 'tall', 7);
  scatter(M.rocks, [['rock_a', 0.6], ['rock_b', 0.4], ['rock_a', 0.6]], 'low');
  scatter(M.bones, [['ribcage', 0.8], ['skull', 0.4], ['bones_s', 0.4]], 'low');
  scatter(M.bush, [['bush_dry_a', 0.5], ['bush_dry_b', 0.4]], 'low');
  if (rnd() < 0.5) scatter(1 + Math.floor(rnd() * 2), [['tumbleweed', 0.6]], 'low', 4, 24);
  // the far sides, so turning the camera never shows an empty world
  scatter(3 + Math.floor(M.sag * 0.4), [['saguaro_a', 0.8], ['saguaro_b', 0.7], ['rock_a', 0.6], ['bush_dry_a', 0.5]], 'tall', 30, WIDE);

  // ---- wind ripples on the sand (and a few in the camera's lane, so it isn't bare) ----
  for (let n = 0, tries = 0; n < 26 && tries < 200; tries++) {
    const x = TRAIL_X + side() * lerp(1.5, 40, rnd() ** 1.4), z = rz();
    if (blocked(x, z, 'tiny') || onWadi(f, x, z, 0.4) || onOasis(f, x, z, 0)) continue;
    flat(decals, rnd() < 0.5 ? 'ripples_a' : 'ripples_b', x, z, { scale: rnd() < 0.3 ? 2 : 1 });
    n++;
  }
  // the trail's verges: small stones, tufts of dry bush, the odd little cactus or bone
  for (let z = -H; z < H; z += 0.7) {
    const tx = trailX(f.u - z);
    for (const sd of [-1, 1]) {
      if (rnd() > 0.32) continue;
      const x = tx + sd * lerp(1.8, 3.4, rnd()), zz = z + (rnd() - 0.5) * 0.5;
      if (blocked(x, zz, 'low') || !free(x, zz, 0.3)) continue;
      const k = rnd();
      props.add(k < 0.4 ? 'rock_b' : k < 0.75 ? 'bush_dry_b' : k < 0.9 ? 'saguaro_c' : 'bones_s', x, 0, zz, k >= 0.4 && k < 0.75 ? { sway: 0.6 } : {});
      taken.push([x, zz, 0.3]);
    }
  }

  // ---- heat shimmer over the far sand (by day only; never near a camera) ----
  for (let n = 0, tries = 0; n < 2 && tries < 30; tries++) {
    const x = TRAIL_X + (rnd() - 0.5) * 40, z = rz();
    if (inView(x, z, 26) || blocked(x, z, 'low')) continue;
    heat.add(rnd() < 0.5 ? 'shimmer_a' : 'shimmer_b', x, 0.2, z, { frames: 4, fps: 4 });
    n++;
  }

  const g = new THREE.Group();
  for (const b of [decals, water, props, glowGold, glowWater]) if (b.items.length) g.add(b.build());
  if (heat.items.length) { g.userData.heat = heat.build(); g.add(g.userData.heat); }
  return g;
}

// ---- the Sphinx's plaza: added to the strip the boss is fought on --------------------------------------
// A buried temple court: flagstones under the fight, obelisks flanking the Sphinx, a great broken arch behind
// it, rows of columns and colossal heads at the sides, their runes glowing at night.
function buildPlaza(s) {
  const rnd = seeded(land.seed ^ 0x5f1a2a);
  const snap = (v) => Math.round(v / PX) * PX;
  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4 });
  const props = new SpriteBatch(s);
  const glowGold = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xffe7a0, color: 0xffc24a } });
  const flat = (name, x, z, o = {}) => decals.add(name, snap(x), o.y ?? 0.011, snap(z), { mode: 'flat', ...o });
  // the court's floor: rows of flagstones, the sand taking back its edges
  const FW = PX * 64, FD = PX * 32;
  for (let j = -5; j <= 2; j++) for (let i = -4; i <= 4; i++) {
    const x = 0.8 + i * FW + (j & 1 ? FW / 2 : 0), z = -3.6 + j * FD;
    const edge = Math.hypot((x - 0.8) / 18, (z + 4) / 9);
    if (edge > 1 || rnd() < edge * 0.9) continue;
    flat('flagstones', x, z);
  }
  const piece = (name, x, z, scale = 1, sh = 1) => {
    props.add(name, x, 0, z, { scale });
    glowGold.add(name + '_glow', x, 0, z + 0.03, { scale });
    glowGold.add('glow_pool_gold', snap(x), 0.02, snap(z + 0.15), { mode: 'flat', scale: sh * scale });
    flat(sh > 1.4 ? 'shadow_l' : 'shadow', x + 0.2, z + 0.1, { scale: scale * (sh > 1.4 ? 1 : sh) });
  };
  // the great arch behind the Sphinx, obelisks flanking it
  piece('arch', 0.8, -15.5, 2, 2);
  for (const [x, z] of [[-6.4, -9.2], [8.2, -9.4], [-11.5, -13.5], [13.2, -14]]) piece('obelisk', x, z, 1, 0.8);
  // rows of columns down both sides (whole and broken), colossal heads half sunk in the sand
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = 0.8 + sd * (10.5 + i * 0.4), z = -6 - i * 3.6 + (rnd() - 0.5) * 0.6;
      piece(oneOf(rnd, ['pillar_a', 'pillar_a', 'pillar_b', 'pillar_c']), x, z);
    }
    piece('statue_head', 0.8 + sd * 17, -8 + rnd() * 2, 2, 1.6);
  }
  for (const [n, x, z] of [['pillar_c', -9, -1.5], ['pillar_c', 10.4, -0.8], ['statue_head', -14, 1.5], ['pillar_b', 15, 2]]) piece(n, x, z);
  // drifts and wind ripples over the floor
  for (const [n, x, z] of [['ripples_a', -4, -7], ['ripples_b', 6, -8.5], ['ripples_a', 9, -2], ['dune_ridge', -8, -6], ['dune_ridge', 11, -11]]) flat(n, x, z, { y: 0.013 });
  const g = new THREE.Group();
  for (const b of [decals, props, glowGold]) g.add(b.build());
  return g;
}
const oneOf = (rnd, list) => list[Math.floor(rnd() * list.length)];
function bossPlaza() {
  if (!land.s) { land.plazaPending = true; return; } // the art is still loading: as soon as it is there
  if (!land.root?.parent || land.chunks.length <= BEHIND) return;
  land.plaza ||= buildPlaza(land.s);
  plazaOn(BEHIND); // a walk moves it to the strip that comes in (travel.start)
}
// the Sphinx calls for its plaza when it is built (its behaviour is untouched)
const sphinxBuild = sphinx.build;
sphinx.build = function (e, ...rest) { try { bossPlaza(); } catch (err) { console.error(err); } return sphinxBuild.call(this, e, ...rest); };

// ---- the warm haze: fog and clear colour pulled towards a pale sand by day; heat shimmer only by day ---
const HAZE = 0xf2d29a, HAZE_K = 0.42;
let fogSet = -1;
const mixHex = (a, b, k) => {
  const ch = (sh) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
function heatHaze(renderer, scene) {
  const day = DAY.night.value < 0.5;
  const fc = scene.fog?.color;
  if (fc && fc.getHex() !== fogSet) {
    fogSet = mixHex(fc.getHex(), HAZE, HAZE_K * (1 - DAY.night.value)); // mixed as the eye sees it (sRGB)
    fc.setHex(fogSet);
    if (scene.background?.isColor) scene.background.setHex(fogSet);
  }
  for (const g of land.chunks) if (g.userData.heat) g.userData.heat.visible = day;
}

// ---- a few long wisps of cloud, made up on the spot ----------------------------------------------------
function cloudAtlas(rnd) {
  const W = 256, Hh = 64, c = document.createElement('canvas');
  c.width = W; c.height = Hh;
  const g = c.getContext('2d');
  const frames = {};
  let cx = 1, cy = 1;
  for (let n = 0; n < 6; n++) {
    const w = 40 + Math.floor(rnd() * 50), h = 4 + Math.floor(rnd() * 4);
    if (cx + w + 1 > W) { cx = 1; cy += 10; }
    // thin streaks, thicker in the middle
    for (let y = 0; y < h; y++) {
      const half = (w / 2) * Math.sin(((y + 0.5) / h) * Math.PI) * (0.6 + rnd() * 0.4), off = (rnd() - 0.5) * w * 0.3;
      g.fillStyle = y === h - 1 ? '#f4e2cc' : '#fffaf0';
      g.fillRect(cx + Math.round(w / 2 - half + off), cy + y, Math.max(2, Math.round(half * 2)), 1);
    }
    frames['c' + n] = [cx, cy, w + 20, h];
    cx += w + 22;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { atlas: tex, frames, size: [W, Hh] };
}
function buildClouds(rnd) {
  if (land.clouds) { land.root.remove(land.clouds); land.clouds.geometry.dispose(); land.clouds.material.dispose(); land.cloudAtlas?.atlas.dispose(); }
  land.cloudAtlas = cloudAtlas(rnd);
  const b = new SpriteBatch(land.cloudAtlas, { fog: false, tilt: 0, px: 0.3, renderOrder: -8, tint: 'cloud' });
  for (let i = 0, n = 4 + Math.floor(rnd() * 6); i < n; i++) {
    b.add('c' + Math.floor(rnd() * 6), lerp(-90, 90, rnd()), lerp(10, 26, rnd()), lerp(-75, -98, rnd()),
      { drift: 0.15 + rnd() * 0.3, range: 92, scale: 0.8 + rnd() * 1.2 });
  }
  land.clouds = b.build();
  land.root.add(land.clouds);
}

// sky, dunes band, ground and clouds stay; the strips come and go
const land = { s: null, root: null, ground: null, chunks: [], seed: 1, bias: [1, 1, 1, 1], next: 0, wadi: { side: 1, chance: 0 }, plaza: null };
function disposeGroup(g) {
  g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return null;
}
function disposeChunk(g) {
  land.root.remove(g);
  if (land.plaza && land.plaza.parent === g) { g.remove(land.plaza); land.plaza = disposeGroup(land.plaza); }
  disposeGroup(g);
}
// strip i (0 = the first kept, behind the camera) sits at z = (BEHIND - i) * CHUNK: behind is +z, ahead is -z
const placeChunks = (d = 0) => land.chunks.forEach((g, i) => { g.position.z = (BEHIND - i) * CHUNK + d; });
const nextChunk = () => {
  const g = buildChunk(land.s, land.seed + 7919 * land.next, land.bias, land.next);
  g.userData.idx = land.next++;
  land.root.add(g);
  land.chunks.push(g);
};
/** the plaza goes on strip i, which is made again with its middle cleared for it */
function plazaOn(i) {
  const old = land.chunks[i];
  if (!old.userData.plaza) {
    const idx = old.userData.idx;
    const g = buildChunk(land.s, land.seed + 7919 * idx, land.bias, idx, true);
    g.userData.idx = idx;
    g.userData.plaza = true;
    g.position.copy(old.position);
    if (land.plaza.parent === old) old.remove(land.plaza);
    disposeChunk(old);
    land.root.add(g);
    land.chunks[i] = g;
  }
  land.chunks[i].add(land.plaza);
}

/** a fresh land for a new run */
function resetLand(seed) {
  if (!land.s) return;
  for (const g of land.chunks) disposeChunk(g);
  if (land.plaza) land.plaza = disposeGroup(land.plaza);
  land.seed = seed >>> 0;
  buildClouds(seeded(land.seed ^ 0x51ed27));
  const rnd = seeded(land.seed ^ 0x9e3779b9);
  land.bias = MOOD_KEYS.map(() => 0.3 + rnd() * 1.4); // this run's taste
  land.wadi = { side: rnd() < 0.5 ? -1 : 1, chance: rnd() < 0.7 ? lerp(0.35, 0.8, rnd()) : 0 };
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
    // the Sphinx's plaza (built when it was) goes with the strip it will be fought on
    if (land.plaza) plazaOn(BEHIND + WALK);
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
    loadScenery('desert', ['ground', 'dunes']) // the sky is painted per time of day: src/daytime.js
      .then((s) => {
        land.s = s;
        land.ground = makeGround(s.tex.ground, PX * 64 * 56);
        land.ground.onBeforeRender = heatHaze;
        scenery.add(makeSky(null, { radius: 130, bottom: -24 }), makeHills(s.tex.dunes, { radius: 96, repeats: 20 }), land.ground);
        scenery.add(makeSilhouette('m', { y: 6 })); // the Red Rumble on the horizon (docs/rift-plan.md)
        resetLand(Math.random() * 2 ** 32);
        if (land.plazaPending) { land.plazaPending = false; bossPlaza(); }
      })
      .catch((err) => console.error('desert scenery failed', err));
  }
  group.add(scenery);
}

// =================================================================================================
// ZONE
// =================================================================================================
// Hand-made groups (src/battle.js pickEncounter; the rules are in zones/plains.js above GROUPS).
// night: true groups only come at night, when the scorpions hunt. Names: i18n 'grp.desert.<id>'.
const GROUPS = [
  { id: 'skitterRush', tier: 1, ids: ['sandskipper', 'sandskipper'] },        // quick lizards act twice: lots of defending
  { id: 'cactusPatch', tier: 1, ids: ['cactling', 'cactling'] },              // prickly: Slash / Whirl prick back, use Lunge / Cleave
  { id: 'heatHaze', tier: 1, ids: ['shimmer'] },                              // hit it hard before it splits into mirages
  { id: 'pricklyWall', tier: 2, ids: ['sandskipper', 'sandskipper', 'cactling'], guard: 2 }, // the cactus shields the lizards: Lunge it (Whirl pricks!)
  { id: 'mirageTwins', tier: 2, ids: ['shimmer', 'shimmer'] },                // which one is real? two of them split
  { id: 'wormSign', tier: 2, ids: ['cactling', 'duneworm'] },                 // the worm dives: hit the cactus while it's under
  { id: 'stingerNest', tier: 2, ids: ['dunestinger', 'sandskipper', 'dunestinger'], vengeful: [0, 2], night: true }, // poison pair that avenge each other
  { id: 'sandTrap', tier: 3, ids: ['shimmer', 'sandskipper', 'duneworm'] },   // mirages, a worm under the sand, a lizard that never stops
  { id: 'twinStingers', tier: 3, ids: ['dunestinger', 'cactling', 'dunestinger'], vengeful: [0, 2] }, // kill both stingers close together
  { id: 'oasisAmbush', tier: 3, ids: ['duneworm', 'dunestinger', 'cactling'], guard: 2 }, // a prickly bodyguard for worm and stinger
  { id: 'nightRaid', tier: 3, ids: ['dunestinger', 'shimmer', 'dunestinger'], night: true }, // armoured, poisonous, and a mirage between them
  // ENEMY PASSIVES (src/battle.js): a 4-monster crowd and the new passives
  { id: 'skitterSwarm', tier: 3, ids: ['sandskipper', 'cactling', 'sandskipper', 'cactling'] }, // lizards that act twice, cacti that prick
  { id: 'stingerWall', tier: 2, ids: ['sandskipper', 'duneworm', 'dunestinger'] }, // a thick-hided worm and a stinger that covers it
  { id: 'sphinxAlone', tier: 'boss', ids: ['sphinx'] },
  { id: 'sphinxGarden', tier: 'boss', ids: ['cactling', 'sphinx', 'cactling'] }, // two prickly gardeners: Lunge and Cleave
];

export default {
  id: 'desert',
  name: 'Sunscorch Desert',
  theme: { grass: 0xe2b56a, grass2: 0xd7a85c, rock: 0xb08a5a, tree: 0x7aa05a, sky: 0xf4e6c8 },
  pixelScenery: true, // decorate() brings its own ground, sky and dunes band
  decorate,
  fog: [30, 98], // a warm heat haze, but the trail still reads far into the distance
  // procedural land: a new one every run, and the hero walks on between fights (src/battle.js)
  newLand: (seed) => resetLand(seed),
  travel,
  battles: 4, // + the boss (battle 5)
  groups: GROUPS,
  boss: 'sphinx',
  enemies: { sandskipper, dunestinger, cactling, shimmer, duneworm, sphinx },
};
