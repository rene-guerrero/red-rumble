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
import { PX, loadScenery, SpriteBatch, makeGround, makeSky, makeHills } from './scenery.js';
import { loadSpriteSheet, spriteEnemy, spriteLayer, spriteProp } from './sprite-enemy.js';
import { getDaytime } from '../daytime.js';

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
        const wind = ctx.rand(0.4, 0.7);
        ctx.cue(chest(ctx, 0.8), wind);
        sp.show('whip_0');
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
      id: 'sandKick', name: 'Sand Kick', weight: 1.5,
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
      id: 'venomSting', name: 'Venom Sting', weight: 1.5,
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
  build(e) { spriteEnemy(e, SHEET, 'cactling', { burst: 0x6aa84a }).play('idle'); },
  idle: basicIdle,
  attacks: [
    {
      id: 'needleSpray', name: 'Needle Spray', weight: 2,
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
  id: 'split', name: 'Mirage', weight: 0,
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
      id: 'heatWave', name: 'Heat Wave', weight: 2,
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
  id: 'burrow', name: 'Burrow', weight: 0,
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
  build(e) {
    const d = e.data;
    const body = spriteEnemy(e, BOSS, 'body', { burst: 0xd8b878, hurtFrame: 'body_hurt' });
    d.paws = spriteLayer(e, BOSS, 'paws', { layer: 1, attach: { to: body, point: 'shoulder' } });
    d.head = spriteLayer(e, BOSS, 'head', { layer: 2, attach: { to: body, point: 'neck' }, autoHurt: true, hurtFrame: 'head_hurt' });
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
// ARENA DECORATION – all pixel art (art/desert.px.js -> public/sprites/desert*.png)
// =================================================================================================
// Nothing may stand on the fight or between it and the cameras (same rules as the forest).
const PATH_Z = -8.6, OASIS = [-15.5, -6.5];
function blocked(x, z, tall) {
  if (x > -5.2 && x < 6.2 && z > -6.2 && z < 5.6) return true; // the fight
  if (x > -3.8 && x < 2.4 && z >= 3 && z < 14) return true; // title camera -> hero
  if (Math.abs(z - PATH_Z) < 1.0) return true; // the caravan path
  if (Math.hypot(x - OASIS[0], z - OASIS[1]) < 3.2) return true; // the oasis
  if (!tall) return false;
  if (z > 5) return true;
  if (z > -7 && Math.abs(x - 0.5) < 8.5) return true;
  return false;
}

function buildScenery(root, s) {
  const rnd = seeded(7731);
  const snap = (v) => Math.round(v / PX) * PX;
  root.add(makeSky(null, { bottom: -17 }), makeHills(s.tex.dunes, { repeats: 14 }), makeGround(s.tex.ground, PX * 64 * 34));

  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4 });
  const props = new SpriteBatch(s);
  // night lights: gold runes on the ruins, glints on the oasis
  const glowGold = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xffe7a0, color: 0xffc24a } });
  const glowWater = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xd2fff2, color: 0x7ff0dc } });
  // heat shimmer: drawn late, never hides what is behind it
  const heat = new SpriteBatch(s, { depthWrite: false, renderOrder: 2 });
  const flat = (name, x, z, o) => decals.add(name, snap(x), 0.01, snap(z), { mode: 'flat', ...o });
  const taken = [];
  const free = (x, z, r) => !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + r);

  // ---- the caravan path and its footprints ----
  const TILE = PX * 64;
  for (let i = -9; i <= 9; i++) flat('path', i * TILE, PATH_Z);
  for (const x of [-11, -6.5, -2, 3.5, 8, 13]) flat('footprints', x, PATH_Z + 0.2);

  // ---- the oasis: pond, palms, reeds (water glints at night) ----
  decals.add('pond', snap(OASIS[0]), 0.012, snap(OASIS[1]), { mode: 'flat', frames: 4, fps: 3 });
  glowWater.add('pond', snap(OASIS[0]), 0.016, snap(OASIS[1]), { mode: 'flat', frames: 4, fps: 3 });
  glowWater.add('pond_glow', snap(OASIS[0]), 0.018, snap(OASIS[1]), { mode: 'flat' });
  for (const [n, dx, dz] of [['palm_a', -2.4, -1.2], ['palm_b', 2.2, -1.6], ['palm_c', 0.4, -2.6], ['reeds_a', -1.6, 1.0], ['reeds_b', 1.8, 0.8]]) {
    props.add(n, OASIS[0] + dx, 0, OASIS[1] + dz, n.startsWith('palm') ? { sway: 1 } : { sway: 0.8 });
    if (n.startsWith('palm')) flat('shadow_l', OASIS[0] + dx + 0.3, OASIS[1] + dz + 0.1);
  }

  // ---- ruins: pillars, a statue head, an arch (runes glow gold at night) ----
  const ruin = (name, x, z, r) => {
    if (blocked(x, z, true) || !free(x, z, r)) return false;
    props.add(name, x, 0, z);
    glowGold.add(name + '_glow', x, 0, z + 0.03);
    glowGold.add('glow_pool_gold', snap(x), 0.02, snap(z + 0.15), { mode: 'flat' });
    flat('shadow', x + 0.2, z + 0.1, { scale: r });
    taken.push([x, z, r]);
    return true;
  };
  for (const [n, x, z, r] of [['pillar_a', -9.6, -10.4, 1], ['pillar_b', -7.2, -11.2, 1], ['arch', 0.6, -14.2, 1.8], ['pillar_a', 6.8, -11.4, 1],
    ['pillar_c', 9.4, -10.2, 1], ['statue_head', 11.8, -6.4, 1.6], ['pillar_b', -12.2, -2.4, 1], ['pillar_c', 13.6, 1.4, 1]]) ruin(n, x, z, r);
  const RUINS = [['pillar_a', 1], ['pillar_b', 1], ['pillar_c', 1], ['statue_head', 1.6]];
  for (let n = 0, tries = 0; n < 14 && tries < 400; tries++) {
    const [name, r] = RUINS[Math.floor(rnd() * RUINS.length)];
    if (ruin(name, lerp(-36, 36, rnd()), lerp(-30, -12, rnd()), r)) n++;
  }

  // ---- cacti, rocks, bones, dry bushes ----
  const big = (name, x, z, r, sway) => {
    if (blocked(x, z, true) || !free(x, z, r)) return false;
    props.add(name, x, 0, z, sway ? { sway } : {});
    flat(r < 0.6 ? 'shadow_s' : 'shadow', x + 0.1, z + 0.05);
    taken.push([x, z, r]);
    return true;
  };
  for (const [n, x, z] of [['saguaro_a', -8.2, -4.4], ['saguaro_b', 9.6, -4.8], ['barrel_a', 7.8, 1.4], ['boulder', -9.4, 2.6],
    ['ribcage', 8.8, -8.0], ['saguaro_c', -6.6, -7.4], ['rock_a', 6.9, -6.6], ['skull', -7.6, 4.2]]) big(n, x, z, 0.8, 0);
  const SMALL = [['saguaro_a', 0.8], ['saguaro_b', 0.8], ['saguaro_c', 0.7], ['barrel_a', 0.5], ['barrel_b', 0.5], ['rock_a', 0.6],
    ['rock_b', 0.4], ['boulder', 1.0], ['ribcage', 0.8], ['skull', 0.4], ['bones_s', 0.3], ['bush_dry_a', 0.5], ['bush_dry_b', 0.5]];
  for (let n = 0, tries = 0; n < 70 && tries < 1000; tries++) {
    const [name, r] = SMALL[Math.floor(rnd() * SMALL.length)];
    if (big(name, lerp(-36, 36, rnd()), lerp(-32, 4.8, rnd()), r, name.startsWith('bush') ? 0.6 : 0)) n++;
  }
  // tumbleweeds rolling in place at the edges
  for (const [x, z] of [[-11, -1], [12, -2], [-17, -12], [18, -15]]) if (!blocked(x, z, false)) props.add('tumbleweed', x, 0, z, { frames: 2, fps: 3 });

  // ---- ripples, heat shimmer ----
  for (let n = 0, tries = 0; n < 80 && tries < 800; tries++) {
    const x = lerp(-30, 30, rnd()), z = lerp(-26, 10, rnd());
    if (blocked(x, z, false) && rnd() < 0.7) continue;
    flat(rnd() < 0.5 ? 'ripples_a' : 'ripples_b', x, z);
    n++;
  }
  for (const [x, z, k] of [[-9, -12.5, 'a'], [8.5, -13, 'b'], [-1.5, -17.5, 'a'], [14, -9, 'b'], [-15, -15, 'b'], [17, -18, 'a']]) {
    heat.add('shimmer_' + k, x, 0, z, { frames: 4, fps: 4 });
  }

  root.add(decals.build(), props.build(), glowGold.build(), glowWater.build(), heat.build());
}

let scenery = null; // built once, re-attached on every setupZone
function decorate(group) {
  if (!scenery) {
    scenery = new THREE.Group();
    const root = scenery;
    loadScenery('desert', ['ground', 'dunes', 'path'])
      .then((s) => buildScenery(root, s))
      .catch((err) => console.error('desert scenery failed', err));
  }
  group.add(scenery);
}

// =================================================================================================
// ZONE
// =================================================================================================
const ENCOUNTERS = [
  [['sandskipper', 'sandskipper'], ['cactling', 'sandskipper']],
  [['shimmer'], ['cactling', 'sandskipper']],
  [['dunestinger', 'sandskipper'], ['shimmer', 'cactling']],
  [['duneworm', 'sandskipper'], ['dunestinger', 'cactling']],
  [['duneworm', 'shimmer'], ['dunestinger', 'dunestinger', 'sandskipper']],
  [['duneworm', 'dunestinger', 'cactling'], ['shimmer', 'duneworm', 'sandskipper']],
];
const NIGHT_STINGER = 0.6; // at night: how often a Sandskipper / Cactling slot becomes a Dunestinger

export default {
  id: 'desert',
  name: 'Sunscorch Desert',
  theme: { grass: 0xe2b56a, grass2: 0xd7a85c, rock: 0xb08a5a, tree: 0x7aa05a, sky: 0xf4e6c8 },
  pixelScenery: true, // decorate() brings its own ground, sky and dunes
  decorate,
  battles: 6,
  encounter(n) {
    const row = ENCOUNTERS[Math.max(1, Math.min(ENCOUNTERS.length, n | 0)) - 1];
    const ids = row[Math.floor(Math.random() * row.length)].slice();
    if (isNight() && Math.random() < NIGHT_STINGER) {
      const i = ids.findIndex((id) => id === 'sandskipper' || id === 'cactling');
      if (i >= 0) ids[i] = 'dunestinger';
    }
    return ids;
  },
  boss: 'sphinx',
  enemies: { sandskipper, dunestinger, cactling, shimmer, duneworm, sphinx },
};
