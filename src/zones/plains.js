// Zone 1 – "Plains". Follows src/CONTRACT.md §2 (Zones).
// Enemies: Dewdrop Slime, Slimelet (minion), Ragfang (wolf), Buzzlet (a wasp-like bee),
// Bale Bully (living haystack) and the zone boss King Gustmill (a crowned windmill on root arms).
// All of them are pixel-art sprites driven by ./sprite-enemy.js:
//   slime, slimelet, bee, haystack: art/plains-enemies.px.js (npm run enemies)
//   wolf, boss:                     art/wolf.px.js, art/boss-gustmill.px.js (npm run enemies-big)
// Puffcap moved out: it lives in the Forest now (./forest.js).
import * as THREE from 'three';
import {
  ease, lerp, squash, settle,
  front, chest, anim, rootTo, recoil, fire, pick, seeded,
} from './kit.js';
import { PX, loadScenery, SpriteBatch, makeGround, makeSky, makeHills, makeSilhouette } from './scenery.js';
import { DAY } from '../daytime.js';
import { loadSpriteSheet, spriteEnemy, spriteLayer, spriteProp } from './sprite-enemy.js';

// sprite sheets: public/sprites/<name>.png + .json
const SHEET = 'plains-enemies', WOLF = 'wolf', BOSS = 'gustmill';
for (const n of [SHEET, WOLF, BOSS]) loadSpriteSheet(n);

const PI = Math.PI;
const dodged = (r) => r === 'dodge' || r === 'perfectDodge';

// fx colours (fx.burst wants a THREE.Color)
const COL = {
  white: new THREE.Color(1, 1, 1),
  dust: new THREE.Color(0.85, 0.75, 0.55),
  slime: new THREE.Color(0.45, 0.9, 0.4),
  straw: new THREE.Color(1, 0.85, 0.3),
  sting: new THREE.Color(1, 0.9, 0.4),
  flour: new THREE.Color(1, 0.97, 0.9),
  gold: new THREE.Color(1, 0.8, 0.2),
};
const WARN = 0xff3040; // cue colour for unavoidable moves

// =================================================================================================
// SLIME + SLIMELET – pixel-art jelly domes with a leaf sprout and no face (sheet: plains-enemies)
// frames: idle_0..2, crouch, rise, land, lean, lunge, hurt
// =================================================================================================
function idleSlime(e) {
  e.sprite.play('idle');
  e.body.position.set(0, 0, 0);
  e.body.scale.set(1, 1, 1);
}

/** a hop with its frames: stretched in the air, flat on landing */
async function slimeHop(ctx, to, dur, height) {
  const sp = ctx.e.sprite;
  sp.show('rise');
  await ctx.hop(to, dur, height);
  sp.show('land');
}
const slimeHome = (ctx) => slimeHop(ctx, ctx.e.home, 0.5, 1.2);

const slimeBigBounce = {
  id: 'bigBounce', name: 'Big Bounce', weight: 2,
  // two warm-up hops, a deep crouch, then a long high arc. Heavy landing: step aside, don't block.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.sfx('slimeHop');
    await slimeHop(ctx, front(ctx, 4.2), 0.3, 0.5);
    ctx.sfx('slimeHop');
    await slimeHop(ctx, front(ctx, 3.1), 0.3, 0.5);
    await anim(ctx, 0.4, (k) => {
      sp.show(k < 0.25 ? 'idle_2' : 'crouch');
      squash(e, 1 - 0.15 * ease.out(k));
    });
    ctx.hint('DODGE!');
    ctx.sfx('jump');
    const land = front(ctx, 0.35);
    ctx.cue(chest(ctx), 0.75);
    anim(ctx, 0.74, (k) => sp.show(k < 0.3 || k > 0.72 ? 'rise' : 'idle_0')); // rounds off at the top of the arc
    await ctx.hop(land, 0.75, 3.2);
    const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.5, block: 0.5, label: 'Big Bounce' });
    ctx.sfx('slam');
    ctx.shake(0.3);
    ctx.fx.ring(land, 1.6, 0xffffff, 0.35);
    ctx.fx.burst(land, COL.slime, 8, 4);
    sp.show('land');
    await anim(ctx, 0.2, (k) => squash(e, 0.75 + 0.25 * ease.back(k)));
    if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
    await slimeHome(ctx);
    settle(e);
  },
};

const slimeSneakyLunge = {
  id: 'sneakyLunge', name: 'Sneaky Lunge', weight: 1.5,
  // creeps close, leans back, twitches once or twice (fake-outs), then really lunges.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.sfx('slimeHop');
    await slimeHop(ctx, front(ctx, 2.4), 0.4, 0.6);
    await anim(ctx, 0.35, (k) => {
      sp.show(k < 0.3 ? 'idle_1' : 'lean');
      e.body.position.z = -0.2 * ease.out(k);
    });
    const fakes = ctx.rand(0, 1) < 0.45 ? 2 : 1;
    for (let i = 0; i < fakes; i++) {
      await ctx.wait(ctx.rand(0.12, 0.4));
      ctx.sfx('slimeHop');
      await anim(ctx, 0.17, (k) => {
        const s = Math.sin(k * PI);
        sp.show(s > 0.5 ? 'idle_1' : 'lean');
        e.body.position.z = -0.2 + 0.4 * s;
      });
    }
    await ctx.wait(ctx.rand(0.1, 0.3));
    ctx.cue(chest(ctx), 0.42);
    ctx.sfx('bounce');
    await rootTo(ctx, front(ctx, 0.75), 0.42, ease.in, (k) => {
      sp.show(k < 0.3 ? 'lean' : 'lunge');
      e.body.position.z = lerp(-0.2, 0.2, k);
    });
    const res = await ctx.strike({ damage: e.atk, dodge: 1, block: 1.2, label: 'Sneaky Lunge' });
    if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
    else { sp.show('land'); await anim(ctx, 0.15, (k) => squash(e, 0.85 + 0.15 * k)); }
    await slimeHome(ctx);
    settle(e);
  },
};

const slimeletBump = {
  id: 'hopBump', name: 'Hop Bump', weight: 1,
  // the tutorial attack: one hop in, a wiggle, one honest hop onto the hero.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.sfx('slimeHop');
    await slimeHop(ctx, front(ctx, 2.5), 0.35, 0.6);
    await anim(ctx, 0.35, (k) => {
      sp.show(k < 0.2 ? 'idle_2' : 'crouch');
      squash(e, 1 - 0.12 * Math.sin(k * PI * 0.5));
    });
    ctx.sfx('slimeHop');
    ctx.cue(chest(ctx), 0.55);
    await slimeHop(ctx, front(ctx, 0.5), 0.55, 1.4);
    const res = await ctx.strike({ damage: e.atk, dodge: 1.25, block: 1.25, label: 'Hop Bump' });
    if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
    await slimeHome(ctx);
    settle(e);
  },
};

const slimeStickyGlob = {
  id: 'stickyGlob', name: 'Sticky Glob', weight: 1, ranged: true, minBattle: 3,
  // puffs up and spits a glob of goo in a lob. Block it or step aside; if it lands, Miro is stuck in goo: through
  // the next round he can't dodge, only block (strike { sticky }: HERO STATUS in src/battle.js).
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.sfx('slimeHop');
    await slimeHop(ctx, front(ctx, 3.6), 0.35, 0.5);
    // swells up: a crouch, then tall with a full mouth
    await anim(ctx, 0.5, (k) => {
      sp.show(k < 0.45 ? 'crouch' : 'rise');
      squash(e, k < 0.45 ? 1 - 0.15 * ease.out(k / 0.45) : 0.85 + 0.3 * ease.out((k - 0.45) / 0.55));
    });
    ctx.hint('BLOCK or DODGE!');
    ctx.sfx('squish');
    sp.show('lunge');
    squash(e, 0.9);
    const glob = spriteProp(SHEET, 'slime', { frame: 'rise', scale: 0.3 }); // a little drop of the slime itself
    const from = e.root.position.clone();
    from.y = e.height * 0.6;
    const res = await fire(ctx, glob.object, from, chest(ctx), {
      dur: 0.6, arc: 0.9, color: COL.slime,
      strike: { damage: Math.max(1, e.atk - 1), dodge: 1.1, block: 1.2, sticky: true, label: 'Sticky Glob' },
    });
    glob.dispose();
    if (res === 'hit') { ctx.sfx('slam'); ctx.fx.burst(chest(ctx, 0.3), COL.slime, 12, 3); }
    sp.show('land');
    await anim(ctx, 0.2, (k) => squash(e, 0.9 + 0.1 * ease.back(k)));
    await slimeHome(ctx);
    settle(e);
  },
};

const slime = {
  name: 'Dewdrop Slime', hp: 9, atk: 2, radius: 0.72, height: 1.35, boss: false,
  sfx: { slam: 'thud' }, // its own voice (see enemySfx in battle.js)
  splitInto: 'slimeSmall', // ENEMY PASSIVES (src/battle.js): beaten, it falls apart into two Little Dewdrops
  build(e) { spriteEnemy(e, SHEET, 'slime', { burst: 0x3cc06a }).play('idle'); },
  idle: idleSlime,
  attacks: [slimeBigBounce, slimeSneakyLunge, slimeStickyGlob],
};

// a half of a beaten Dewdrop Slime: the same slime at 60% size (the engine sets its HP to half the big one's);
// it never splits again. Not in the bestiary (it is the Dewdrop Slime).
const SMALL_SLIME = 0.6;
const slimeSmall = {
  hidden: true,
  name: 'Little Dewdrop', hp: 5, atk: 1, radius: 0.72 * SMALL_SLIME, height: 1.35 * SMALL_SLIME, boss: false,
  sfx: { slam: 'thud' }, // its own voice (see enemySfx in battle.js)
  build(e) { spriteEnemy(e, SHEET, 'slime', { burst: 0x3cc06a, scale: SMALL_SLIME }).play('idle'); },
  idle: idleSlime,
  attacks: [slimeBigBounce, slimeSneakyLunge],
};

const slimeletHide = {
  id: 'hide', name: 'Hide', weight: 0, // only picked by chooseAttack (when a bigger ally stands)
  // a scared squeak, then it hops behind the biggest ally: nothing can reach it until it comes out (after 1-2 of
  // its turns, with a Hop Bump) or that ally falls (ctx.hide: HIDE in src/battle.js). No ally to hide behind: it bumps.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.sfx('punch');
    await anim(ctx, 0.3, (k) => {
      sp.show('crouch');
      e.body.position.x = Math.sin(k * 60) * 0.04; // trembles
      squash(e, 1 - 0.15 * ease.out(k));
    });
    e.body.position.x = 0;
    sp.show('rise');
    const ally = await ctx.hide();
    sp.show('land');
    if (!ally) { settle(e); await slimeletBump.run(ctx); return; }
    await anim(ctx, 0.2, (k) => squash(e, 0.8 + 0.2 * ease.back(k)));
    settle(e);
  },
};

const slimelet = {
  entrance: 'dig',
  name: 'Slimelet', hp: 5, atk: 2, radius: 0.48, height: 0.95, boss: false,
  sfx: { slam: 'thud', punch: 'squish' }, // its own voice (see enemySfx in battle.js)
  build(e) { spriteEnemy(e, SHEET, 'slimelet', { burst: 0x7be3ad }).play('idle'); },
  idle: idleSlime,
  chooseAttack(e, ctx) {
    // from the zone's 3rd fight on it sometimes hides behind a bigger ally (never twice running)
    const d = e.data;
    const cover = ctx.enemies().some((o) => o !== e && !o.decoy && !o.burrowed && !o.high && o.def?.entrance !== 'fly' && o.height >= e.height * 1.25);
    d.hid = cover && !d.hid && !e.rageNow && ctx.battle() >= 3 && ctx.rand(0, 1) < 0.3;
    return d.hid ? slimeletHide : slimeletBump;
  },
  attacks: [slimeletBump, slimeletHide],
};

// =================================================================================================
// RAGFANG – a lean plains wolf (sprite sheet: wolf, art/wolf.px.js; it replaced Cloverhop the hare)
// frames: idle_0..2, crouch, claw_a, claw_b, bite_0, bite_1, leap, land, howl_0/1, hurt
// The art is long and looks screen-left (the muzzle is ~2.5 units in front of the feet), so he does not
// line up along the hero-enemy line like the others: he attacks from the hero's screen-right.
// =================================================================================================
const WOLF_REACH = 2.6; // feet this far to the right of the hero: claws and jaws are on him
const HOWL_CHANCE = 0.2; // per turn, while the battle's one join is still open
/** ground spot `gap` units to the screen-right of the hero, a little behind him so he draws in front */
function wolfSpot(ctx, gap) {
  const h = ctx.heroHome;
  return new THREE.Vector3(h.x + gap, 0, h.z - 0.45);
}

function wolfSettle(e) {
  const sp = e.sprite;
  sp.rot = 0;
  sp.flip = false;
  settle(e);
}

/** knocked back after a parry */
async function wolfRecoil(ctx) {
  const e = ctx.e;
  e.sprite.show('hurt');
  const from = e.root.position.clone(), to = wolfSpot(ctx, WOLF_REACH + 1.6);
  await anim(ctx, 0.32, (k) => {
    e.root.position.lerpVectors(from, to, ease.out(k));
    e.root.position.y = Math.sin(k * PI) * 0.5;
  });
  e.root.position.y = 0;
}

/** back to its place: it trots home on its run / walk anim (the battle's gait, ctx.goHome) */
async function wolfHome(ctx) {
  const e = ctx.e;
  e.body.position.set(0, 0, 0);
  e.sprite.rot = 0;
  e.sprite.play('idle');
  await ctx.goHome(0.5);
}

/** bound to a spot: stretched out in the air, crouched on landing */
async function wolfBound(ctx, to, dur, height) {
  const sp = ctx.e.sprite;
  sp.show('leap');
  await ctx.hop(to, dur, height);
  sp.show('land');
}

const wolfHowl = {
  id: 'howl', name: 'Howl', weight: 0, ranged: true, // only picked by chooseAttack
  // stops, throws its head back and howls: another Ragfang runs in from the edge of the field (ctx.join: once per
  // battle, whichever wolf howls first). No blow this turn.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('Another wolf is coming! Get ready!');
    ctx.sfx('charge');
    sp.show('howl_0');
    await anim(ctx, 0.4, (k) => squash(e, 1 - 0.06 * ease.out(k)));
    sp.show('howl_1');
    ctx.sfx('roar', { gain: 0.6 });
    await anim(ctx, 0.9, (k) => {
      squash(e, 0.94 + 0.1 * ease.out(Math.min(1, k * 4)));
      e.body.position.x = Math.sin(k * 50) * 0.015; // the howl shakes it
    });
    e.body.position.x = 0;
    sp.show('idle_0');
    settle(e);
    await ctx.join();
    sp.play('idle');
  },
};

const wolf = {
  name: 'Ragfang', hp: 8, atk: 2, radius: 0.8, height: 1.9, boss: false, fast: true, // DISTANCE (bow): dashes all the way in and attacks in the same turn
  sfx: { charge: 'growl', punch: 'bite' }, // its own voice (see enemySfx in battle.js)
  passives: ['pack'], stepUp: true, // ENEMY PASSIVES: leads the pack, covers a hurt packmate
  build(e) { spriteEnemy(e, WOLF, 'wolf', { burst: 0x7a6a5e }).play('idle'); },
  chooseAttack(e, ctx) {
    // from the zone's 2nd fight on, now and then a howl brings one more wolf (once per battle, see ctx.join)
    // (not on its LOW-HP RAGE turn: that one is a blow)
    if (ctx.battle() >= 3 && !e.rageNow && ctx.canJoin() && ctx.rand(0, 1) < HOWL_CHANCE) return wolfHowl;
    return null; // the weighted pick of the rest
  },
  idle(e) {
    e.sprite.play('idle');
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  attacks: [
    {
      id: 'clawClawBite', name: 'Claw-Claw-Bite', weight: 2,
      // rhythm: quick – quick – (rears back, jaws open…) – hard. Light swipes, built to be blocked.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.hint('BLOCK!');
        ctx.sfx('jump');
        await wolfBound(ctx, wolfSpot(ctx, WOLF_REACH + 1.5), 0.28, 0.6);
        await wolfBound(ctx, wolfSpot(ctx, WOLF_REACH), 0.28, 0.6);
        const hits = [
          { wind: 0.46, dmg: 1, pre: 'crouch', hit: 'claw_a', back: 0.25 },
          { wind: 0.4, dmg: 1, pre: 'idle_0', hit: 'claw_b', back: 0.2 },
          { wind: 0.95, dmg: e.atk, pre: 'bite_0', hit: 'bite_1', back: 0.5, big: true },
        ];
        let res;
        for (const h of hits) {
          ctx.cue(chest(ctx), h.wind);
          if (h.big) ctx.sfx('jump');
          sp.show(h.pre);
          const z0 = e.body.position.z;
          await anim(ctx, h.wind - 0.1, (k) => {
            e.body.position.z = lerp(z0, -h.back, ease.out(k));
            if (h.big) e.body.position.x = Math.sin(k * 40) * 0.025 * k; // quivers before the snap
          });
          e.body.position.x = 0;
          sp.show(h.hit);
          await anim(ctx, 0.1, (k) => { e.body.position.z = lerp(-h.back, 0.5, k); });
          res = await ctx.strike({ damage: h.dmg, dodge: 0.8, block: 1.3, label: h.big ? 'Bite' : 'Claw' });
          if (h.big) { ctx.sfx('crit'); ctx.shake(0.2); }
          if (res === 'parry') break;
          await anim(ctx, 0.12, (k) => { e.body.position.z = lerp(0.5, 0, k); });
        }
        e.body.position.set(0, 0, 0);
        if (res === 'parry') { sp.show('hurt'); await wolfRecoil(ctx); }
        await wolfHome(ctx);
        wolfSettle(e);
      },
    },
    {
      id: 'pounce', name: 'Pounce', weight: 1.2,
      // sinks low and holds it for an unpredictable moment, then one long leap. Step aside.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        await wolfBound(ctx, wolfSpot(ctx, WOLF_REACH + 2.8), 0.3, 0.5);
        sp.show('crouch');
        await anim(ctx, ctx.rand(0.5, 0.95), (k) => {
          e.body.position.z = -0.3 * ease.out(k);
          e.body.position.x = Math.sin(k * 50) * 0.02;
        });
        e.body.position.x = 0;
        ctx.hint('DODGE!');
        ctx.sfx('jump');
        ctx.cue(chest(ctx), 0.5);
        sp.show('leap');
        await rootTo(ctx, wolfSpot(ctx, WOLF_REACH - 0.6), 0.5, ease.in, (k) => {
          e.body.position.y = Math.sin(k * PI) * 1.2; // the leap frame is drawn near the ground
          e.body.position.z = lerp(-0.3, 0, k);
        });
        e.body.position.set(0, 0, 0);
        const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.2, block: 0.8, label: 'Pounce' });
        sp.show('land');
        if (res === 'parry') { sp.show('hurt'); await wolfRecoil(ctx); }
        else if (dodged(res)) {
          // lands where the hero was and skids on
          ctx.fx.burst(e.root.position, COL.dust, 6, 3);
          await rootTo(ctx, wolfSpot(ctx, WOLF_REACH - 2.6), 0.3, ease.out);
        } else {
          ctx.sfx('slam');
          ctx.shake(0.25);
          await ctx.wait(0.15);
        }
        await wolfHome(ctx);
        wolfSettle(e);
      },
    },
    {
      id: 'feint', name: 'Feint', weight: 1, minBattle: 3,
      // snaps forward with the jaws open… and stops short (the fake: no ring, and a press now is too EARLY and
      // misses), growls for an uneven moment, then the real bite with its ring. Built to be blocked.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        await wolfBound(ctx, wolfSpot(ctx, WOLF_REACH + 2.4), 0.3, 0.5);
        sp.show('crouch');
        await anim(ctx, 0.35, (k) => { e.body.position.z = -0.3 * ease.out(k); });
        // the fake
        ctx.sfx('jump');
        sp.show('bite_0');
        await rootTo(ctx, wolfSpot(ctx, WOLF_REACH + 1.1), 0.2, ease.out, (k) => { e.body.position.z = lerp(-0.3, 0.35, k); });
        ctx.fx.burst(e.root.position, COL.dust, 5, 2);
        ctx.sfx('charge'); // a growl
        ctx.hint("WAIT FOR IT… don't press early!"); // what to do, not the move's name
        sp.show('idle_0');
        await anim(ctx, ctx.rand(0.4, 0.85), (k) => {
          e.body.position.z = lerp(0.35, 0, ease.out(Math.min(1, k * 3)));
          e.body.position.x = Math.sin(k * 45) * 0.02; // trembling, ready
        });
        e.body.position.x = 0;
        // the real one: the ring closes as the jaws snap shut
        ctx.cue(chest(ctx), 0.45);
        sp.show('bite_0');
        await rootTo(ctx, wolfSpot(ctx, WOLF_REACH), 0.35, ease.in, (k) => { e.body.position.z = -0.25 * ease.out(k); });
        sp.show('bite_1');
        await anim(ctx, 0.1, (k) => { e.body.position.z = lerp(-0.25, 0.5, k); });
        const res = await ctx.strike({ damage: e.atk, dodge: 1, block: 1.25, label: 'Bite' });
        if (res === 'hit') { ctx.sfx('punch'); ctx.shake(0.2); }
        e.body.position.set(0, 0, 0);
        if (res === 'parry') { sp.show('hurt'); await wolfRecoil(ctx); }
        await wolfHome(ctx);
        wolfSettle(e);
      },
    },
    wolfHowl,
  ],
};

// =================================================================================================
// BUZZLET – a wasp-like bee that hovers (sprite; anims: fly, aim, shot · frame: hurt)
// =================================================================================================
const BEE_Y = 1.25; // hover height of the body's centre (the sprite is anchored at its centre)

const SUGAR_TURNS = 2; // Sugar Rush: how many of its attacks come faster
const COL_SUGAR = [new THREE.Color(1, 0.3, 0.35), new THREE.Color(1, 0.75, 0.85)];
const beeSugarRush = {
  id: 'sugarRush', name: 'Sugar Rush', weight: 0.7, ranged: true, minBattle: 3,
  // dips down into the clover for a sip, then shoots up buzzing and glowing red: its next SUGAR_TURNS attacks come
  // faster (e.rush: a quicker tempo and slightly tighter windows, src/battle.js). No blow this turn.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    sp.play('fly');
    sp.speed = 0.6;
    await anim(ctx, 0.45, (k) => { e.body.position.y = lerp(BEE_Y, 0.4, ease.inOut(k)); });
    // sips: a little bob on the flower
    ctx.sfx('bounce');
    await anim(ctx, 0.5, (k) => { e.body.position.y = 0.4 - 0.08 * Math.abs(Math.sin(k * PI * 3)); });
    ctx.sfx('charge');
    ctx.sfx('magic');
    ctx.hint('Faster attacks! Watch closely!');
    e.rush = SUGAR_TURNS;
    sp.speed = 2.2;
    const p = new THREE.Vector3();
    await anim(ctx, 0.5, (k) => {
      e.body.position.y = lerp(0.4, BEE_Y + 0.4, ease.out(k));
      e.body.position.x = Math.sin(k * 70) * 0.05; // jittery with sugar
      p.copy(e.root.position).setY(e.body.position.y);
      if (Math.random() < 0.5) ctx.fx.burst(p, COL_SUGAR[Math.random() < 0.5 ? 0 : 1], 1, 3);
    });
    ctx.fx.ring(e.root.position.clone().setY(0.05), 1.2, 0xff5060, 0.35);
    await anim(ctx, 0.2, (k) => { e.body.position.y = lerp(BEE_Y + 0.4, BEE_Y, k); e.body.position.x = 0; });
    sp.play('fly');
  },
};

const bee = {
  entrance: 'fly',
  name: 'Buzzlet', hp: 7, atk: 2, radius: 0.5, height: 2.1, boss: false, fast: true, // DISTANCE (bow): dashes all the way in and attacks in the same turn
  sfx: { shoot: 'sting', charge: 'buzz', bounce: 'buzz' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    spriteEnemy(e, SHEET, 'bee', { burst: 0xf0b63a }).play('fly');
    e.body.position.y = BEE_Y;
  },
  chooseAttack(e, ctx) {
    // Sugar Rush only while it isn't buzzing already, never twice running, never on its LOW-HP RAGE turn
    const d = e.data;
    const pool = bee.attacks.filter((a) => a !== beeSugarRush || (!(e.rush > 0) && !e.rushNow && !e.rageNow && d.last !== a));
    d.last = pick(ctx, pool);
    return d.last;
  },
  idle(e) {
    const sp = e.sprite;
    sp.play('fly');
    sp.speed = e.rush > 0 ? 2.2 : 1; // Sugar Rush: wings in a blur
    sp.rot = 0;
    e.body.position.set(Math.sin(e.t * 1.7) * 0.1, BEE_Y + Math.sin(e.t * 3) * 0.12, 0);
    e.body.scale.set(1, 1, 1);
  },
  attacks: [
    {
      id: 'stingerShot', name: 'Stinger Shot', weight: 2, ranged: true,
      // fast, straight projectile: easy to block, juicy to parry (it flies back). Two shots when hurt.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        const shots = e.hp <= e.maxHp * 0.5 ? 2 : 1;
        ctx.hint('BLOCK!');
        for (let i = 0; i < shots; i++) {
          // rears back, curls the abdomen under and aims
          sp.play('aim');
          await anim(ctx, i ? ctx.rand(0.25, 0.6) : 0.45, (k) => {
            e.body.position.z = -0.3 * ease.out(k);
            e.body.position.y = BEE_Y + 0.3 * ease.out(k);
          });
          ctx.sfx('shoot');
          const sting = spriteProp(SHEET, 'bee_sting');
          const from = e.root.position.clone();
          from.y = e.body.position.y - 0.55; // the stinger's tip in the aim pose
          const to = chest(ctx);
          sting.aim(from, to);
          sp.play('shot'); // the stinger is gone until it grows back
          anim(ctx, 0.15, (k) => { e.body.position.z = lerp(-0.3, 0.15, k); });
          const res = await fire(ctx, sting.object, from, to, {
            dur: 0.44, color: COL.sting,
            strike: { damage: e.atk, dodge: 0.7, block: 1.5, label: 'Stinger' },
          });
          sting.dispose();
          if (res === 'parry') break;
        }
        const y0 = e.body.position.y, z0 = e.body.position.z;
        await anim(ctx, 0.2, (k) => {
          e.body.position.z = z0 * (1 - k);
          e.body.position.y = lerp(y0, BEE_Y, k);
        });
        sp.play('fly');
      },
    },
    {
      id: 'loopDive', name: 'Loop-de-Dive', weight: 1.5,
      // climbs over the hero, flies one or two loops (count them!), then dives. Dodge, don't block.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        const top = 3.1;
        sp.play('fly');
        await rootTo(ctx, front(ctx, 2.6), 0.6, ease.inOut, (k) => {
          e.body.position.y = lerp(BEE_Y, top, ease.inOut(k));
        });
        const loops = ctx.rand(0, 1) < 0.5 ? 1 : 2;
        for (let i = 0; i < loops; i++) {
          ctx.sfx('bounce');
          await anim(ctx, 0.5, (k) => {
            const a = k * PI * 2;
            e.body.position.y = top + 0.45 * (1 - Math.cos(a)) - 0.45;
            e.body.position.z = -0.5 * Math.sin(a);
            sp.rot = -a; // a backwards loop: nose up and over
          });
        }
        sp.rot = 0;
        await ctx.wait(0.08);
        ctx.hint('DODGE!');
        ctx.sfx('charge');
        ctx.cue(chest(ctx), 0.45);
        sp.play('aim'); // stinger first
        await rootTo(ctx, front(ctx, 0.45), 0.45, ease.in, (k) => {
          e.body.position.y = lerp(top - 0.45, 0.95, ease.in(k));
          sp.rot = 0.6 * Math.min(1, k * 3);
        });
        const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.4, block: 0.6, label: 'Dive' });
        if (res === 'parry') { sp.rot = 0; sp.show('hurt'); await recoil(ctx); }
        else if (dodged(res)) {
          // overshoots and bonks the ground
          ctx.fx.burst(e.root.position, COL.dust, 6, 3);
          sp.rot = 0;
          sp.show('hurt');
          await anim(ctx, 0.25, (k) => { e.body.position.y = 0.5 + 0.3 * Math.sin(k * PI); });
        }
        sp.play('fly');
        const y0 = e.body.position.y, r0 = sp.rot;
        await anim(ctx, 0.3, (k) => {
          e.body.position.y = lerp(y0, BEE_Y, ease.out(k));
          sp.rot = r0 * (1 - k);
        });
        sp.rot = 0;
        e.body.position.z = 0;
        await rootTo(ctx, e.home, 0.55, ease.inOut);
      },
    },
    beeSugarRush,
  ],
};

// =================================================================================================
// BALE BULLY – a living haystack in a farmer's hat. Owns the zone's regular charge move.
// sprite frames: idle_0/1, lean, whipA_up/down, whipB_up/down, hurt · anims: idle, roll, whirl
// =================================================================================================
// Crow Call: the crows are their own sprite on this sheet (crow: fly, dive; drawn facing screen-RIGHT, so flip = left)
const CROWS = 3;
const COL_CROW = new THREE.Color(0.25, 0.2, 0.3);
function crowSprite() {
  const sp = spriteProp(SHEET, 'crow', { tilt: 0, scale: 0.8 });
  sp.play('fly');
  const c = sp.object;
  c.sp = sp;
  return c;
}
/** keeps its flap going (a prop has no owner clock) */
const crowFlap = (c, dt) => c.sp.update(dt);
const crowDispose = (c) => { c.parent?.remove(c); c.sp.dispose(); };

const crowCall = {
  id: 'crowCall', name: 'Crow Call', weight: 1, ranged: true, minBattle: 3,
  // flings its arms up and the crows come: they circle over its hat, then dive at the hero one after another with
  // uneven gaps. Each crow is its own blow (and a light one): block them, parry them into the straw, or dodge.
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    sp.show('whipA_up');
    ctx.sfx('flap');
    ctx.hint('Crows! BLOCK each one!');
    const crows = [];
    for (let i = 0; i < CROWS; i++) { const c = crowSprite(); c.visible = false; ctx.scene.add(c); crows.push(c); }
    const top = e.root.position.clone().setY(e.height * 0.8); // round its head (higher is off the top of a phone screen)
    let flying = true, launched = 0;
    const t0 = ctx.now();
    // the ones still waiting circle over the hat (and every crow flaps) until the last has dived
    const circle = async () => {
      while (flying) {
        let last = ctx.now();
        await anim(ctx, 0.05, () => {
          const t = ctx.now() - t0, dt = ctx.now() - last;
          last = ctx.now();
          crows.forEach((c, i) => {
            crowFlap(c, dt);
            if (i < launched) return;
            const a = t * 3.2 + (i * PI * 2) / CROWS;
            c.position.set(top.x + Math.cos(a) * 0.9, top.y + Math.sin(a * 2) * 0.15, top.z + Math.sin(a) * 0.45);
            c.sp.flip = Math.sin(a) > 0; // faces the way it flies round (moving left: mirrored)
            c.visible = true;
          });
        });
      }
    };
    const circling = circle();
    await anim(ctx, 0.75, (k) => squash(e, 1 + 0.06 * Math.sin(k * PI)));
    sp.show('whipB_up');
    for (let i = 0; i < CROWS && e.alive; i++) {
      if (i) await ctx.wait(ctx.rand(0.1, 0.5));
      const c = crows[i];
      launched = i + 1;
      const from = c.position.clone();
      c.sp.show('dive', chest(ctx).x < from.x); // wings tucked, beak first, towards Miro
      ctx.sfx('flap');
      const res = await fire(ctx, c, from, chest(ctx), {
        dur: 0.5, arc: 0.5, color: COL_CROW,
        strike: { damage: Math.max(1, e.atk - 2), dodge: 1, block: 1.3, label: 'Crow' },
      });
      if (res === 'hit') ctx.fx.burst(chest(ctx), COL_CROW, 6, 3);
    }
    flying = false;
    await circling;
    for (const c of crows) crowDispose(c);
    sp.show('idle_1');
    settle(e);
  },
};

const haystack = {
  name: 'Scarecrow', hp: 14, atk: 3, radius: 0.85, height: 4.6, boss: false,
  sfx: { charge: 'creak', slam: 'thud', bounce: 'whoosh', shoot: 'whoosh' }, // its own voice (see enemySfx in battle.js)
  passives: ['hide'], // ENEMY PASSIVES: blows sink into the straw
  build(e) {
    const d = e.data;
    spriteEnemy(e, SHEET, 'haystack', { burst: 0xecc04a }).play('idle');
    d.charging = false;
    d.turn = 0;
    d.lastCharge = 0;
  },
  idle(e) {
    const d = e.data, sp = e.sprite;
    sp.rot = 0;
    sp.flip = false;
    e.body.scale.set(1, 1, 1);
    if (d.charging) {
      // winding up: spins on the spot, trembling, arms flung out
      sp.play('whirl');
      e.body.position.set(Math.sin(e.t * 55) * 0.04, 0, 0);
    } else {
      sp.play('idle');
      e.body.position.set(0, 0, 0);
    }
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    if (d.turn >= 2 && d.turn - d.lastCharge >= 3 && ctx.rand(0, 1) < 0.4) {
      d.lastCharge = d.turn;
      return haystack.attacks[2];
    }
    return pick(ctx, haystack.attacks);
  },
  attacks: [
    {
      id: 'tumbleRoll', name: 'Tumble Roll', weight: 2,
      // rocks back twice to rev up, then tucks into a ball and barrels through. Heavy: sidestep it.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        for (let i = 0; i < 2; i++) {
          ctx.sfx('bounce');
          await anim(ctx, 0.3, (k) => {
            const s = Math.sin(k * PI);
            sp.show(s > 0.35 ? 'lean' : 'idle_1');
            e.body.position.z = -0.25 * s;
          });
        }
        e.body.position.z = 0;
        ctx.hint('DODGE!');
        ctx.sfx('charge');
        ctx.cue(chest(ctx), 0.75);
        sp.play('roll', { restart: true, speed: 0.4 });
        await rootTo(ctx, front(ctx, 0.7), 0.75, ease.in, (k) => { sp.speed = 0.4 + 1.5 * k; });
        // straw dust: caught by it (hit or blocked), Miro is blinded, no timing rings for a while (strike { blind })
        const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.5, block: 0.5, blind: true, label: 'Tumble Roll' });
        ctx.fx.burst(e.root.position.clone().setY(0.6), COL.straw, 10, 4);
        if (dodged(res)) {
          // keeps rolling past the hero and skids to a stop
          await rootTo(ctx, front(ctx, -2.2), 0.4, ease.out, (k) => { sp.speed = 1.9 - 1.5 * k; });
          sp.show('idle_1');
        } else {
          ctx.sfx('slam');
          ctx.shake(0.3);
          if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
          sp.show('idle_1');
        }
        await ctx.goHome();
        settle(e);
      },
    },
    {
      id: 'oneTwoWhip', name: 'One-Two Whip', weight: 1.5,
      // slow overhead whip with one arm (held up for a random moment first)… and the other arm follows almost at once.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.sfx('slimeHop');
        sp.show('idle_1');
        await ctx.hop(front(ctx, 2.9), 0.3, 0.5);
        await ctx.hop(front(ctx, 1.75), 0.3, 0.5);
        ctx.hint('BLOCK!');
        // DELAYED HIT: the first arm goes up and hangs there for an uneven moment before the ring starts
        sp.show('whipA_up');
        await ctx.hang(0.1, 0.55);
        const winds = [0.78, 0.3];
        let res;
        for (let i = 0; i < 2; i++) {
          const arm = i ? 'whipB' : 'whipA';
          ctx.cue(chest(ctx), winds[i]);
          sp.show(arm + '_up');
          const z0 = e.body.position.z;
          await anim(ctx, winds[i] - 0.1, (k) => { e.body.position.z = lerp(z0, -0.15, ease.out(k)); });
          sp.show(arm + '_down');
          await anim(ctx, 0.1, (k) => { e.body.position.z = lerp(-0.15, 0.45, k); });
          res = await ctx.strike({ damage: Math.max(1, e.atk - 1), dodge: 1, block: 1.2, label: i ? 'Two' : 'One' });
          ctx.sfx('punch');
          ctx.fx.burst(chest(ctx), COL.straw, 4, 3);
          if (res === 'parry') break;
        }
        if (res === 'parry') sp.show('hurt');
        const z1 = e.body.position.z;
        await anim(ctx, 0.2, (k) => { e.body.position.z = z1 * (1 - k); });
        if (res === 'parry') await recoil(ctx);
        sp.show('idle_1');
        await ctx.goHome();
        settle(e);
      },
    },
    {
      id: 'harvestWhirl', name: 'Harvest Whirl', weight: 0, charge: true,
      // turn 1: spins itself up (⚠). turn 2: a straw tornado nobody can avoid. Cleave it to stop it.
      async chargeUp(ctx) {
        const e = ctx.e, d = e.data, sp = e.sprite;
        ctx.sfx('charge');
        ctx.hint('⚠ Scarecrow is winding up!');
        sp.play('whirl', { restart: true, speed: 0.3 });
        await anim(ctx, 0.9, (k) => {
          squash(e, 1 - 0.12 * Math.sin(k * PI));
          sp.speed = 0.3 + 0.7 * k;
        });
        ctx.fx.burst(e.root.position.clone().setY(1), COL.straw, 12, 4);
        d.charging = true;
        settle(e);
      },
      async chargeCancel(ctx) {
        const e = ctx.e, d = e.data, sp = e.sprite;
        d.charging = false;
        ctx.sfx('miss');
        ctx.fx.burst(e.root.position.clone().setY(1.2), COL.straw, 14, 5);
        sp.play('whirl');
        await anim(ctx, 0.9, (k) => { // spins down, then a dizzy wobble to a stop
          if (k < 0.5) sp.speed = 1 - 1.5 * k;
          else {
            sp.show('hurt');
            e.body.position.x = Math.sin(k * PI * 8) * 0.12 * (1 - k);
          }
        });
        settle(e);
      },
      async run(ctx) {
        const e = ctx.e, d = e.data, sp = e.sprite;
        d.charging = false;
        ctx.hint('BRACE!');
        ctx.sfx('charge');
        sp.play('whirl');
        sp.speed = 1.6;
        await anim(ctx, 0.35, (k) => { e.body.position.y = 0.4 * ease.out(k); });
        ctx.cue(chest(ctx), 0.8, WARN);
        await rootTo(ctx, front(ctx, 0.6), 0.8, ease.in, (k) => {
          if (k > 0.3) ctx.fx.burst(e.root.position, COL.straw, 1, 4);
        });
        await ctx.strike({ damage: Math.round(e.atk * 2), dodge: 0, block: 0, parry: false, label: 'Harvest Whirl' });
        ctx.sfx('slam');
        ctx.shake(0.5);
        ctx.fx.ring(e.root.position, 2.4, 0xffe066, 0.4);
        ctx.fx.burst(chest(ctx), COL.straw, 18, 6);
        await rootTo(ctx, front(ctx, -1.8), 0.45, ease.out, (k) => { e.body.position.y = 0.4 * (1 - k); });
        await anim(ctx, 0.4, (k) => { sp.speed = 1.6 - 1.3 * k; });
        sp.show('idle_1');
        await ctx.goHome();
        settle(e);
      },
    },
    crowCall,
  ],
};

// =================================================================================================
// BOSS – KING GUSTMILL, a crowned windmill on root arms (sprite sheet: gustmill, art/boss-gustmill.px.js)
// Four layers on one billboard: sails (behind, riding on the tower frame's `hub`), tower (e.sprite),
// armR and armL (in front, on the tower's shoulders). Phase 2 swaps to the tower2_* frames and red sails.
// =================================================================================================
const gT = (d, anim) => (d.enraged ? anim + '_p2' : anim);               // tower anim for the phase
const gF = (d, frame) => (d.enraged ? 'tower2_' : 'tower_') + frame;     // tower frame for the phase

/** let the sails run: 'calm' | 'howl' (charging) */
function gustSails(d, mode = 'calm') {
  const s = d.sails;
  s.play(d.enraged ? 'sails_p2' : 'sails');
  s.speed = mode === 'howl' ? (d.enraged ? 2.2 : 3.6) : 0.45;
}
/** take the sails by hand: returns step(n) that turns them n frames (22.5° each, - = backwards) */
function gustGrip(d) {
  const s = d.sails;
  const set = s.def ? s.def.sets[d.enraged ? 'red' : 'normal'] : null;
  let i = set ? Math.max(0, set.indexOf(s.frame)) : 0;
  return (n) => {
    if (!set) return;
    i = (((i + n) % set.length) + set.length) % set.length;
    s.show(set[i]);
  };
}
/** turn the gripped sails `steps` frames, spread evenly over `dur` */
function gustCrank(ctx, step, dur, steps, each) {
  let done = 0;
  return anim(ctx, dur, (k) => {
    const want = Math.round(k * steps);
    while (done !== want) { const s = Math.sign(want - done); step(s); done += s; }
    if (each) each(k);
  });
}
function gustArms(d, pose) {
  d.armL.show('armL_' + pose);
  d.armR.show('armR_' + pose);
}
function gustSettle(e) {
  const d = e.data;
  settle(e);
  gustArms(d, 'rest');
  e.sprite.hurtFrame = gF(d, 'hurt');
  e.sprite.play(gT(d, 'idle'));
  gustSails(d, d.charging ? 'howl' : 'calm');
}

const gustSailSaw = {
  id: 'sailSaw', name: 'Sail Saw', weight: 2,
  // Stomps up close and saws at the hero: each chop cranks the sails backwards first, then they snap
  // round as a root arm swipes. Phase 2 adds a stutter fake-out.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    const step = gustGrip(d);
    ctx.sfx('jump');
    await rootTo(ctx, front(ctx, 2.5), 0.75, ease.inOut, (k) => { e.root.position.y = Math.sin(k * PI) * 0.7; });
    e.root.position.y = 0;
    ctx.sfx('slam');
    ctx.shake(0.2);
    const plan = d.enraged ? [0.62, 0.42, 'fake', 0.5, 0.36] : [0.72, 0.5, 0.9];
    let res;
    for (const wind of plan) {
      d.armL.show('armL_raise');
      if (wind === 'fake') {
        await gustCrank(ctx, step, 0.32, -2);
        await gustCrank(ctx, step, 0.08, 1);
        await ctx.wait(ctx.rand(0.25, 0.6));
        await gustCrank(ctx, step, 0.12, 1);
        continue;
      }
      ctx.cue(chest(ctx), wind);
      await gustCrank(ctx, step, wind - 0.1, -2, (k) => { e.body.position.z = -0.25 * ease.out(k); });
      ctx.sfx('shoot');
      d.armL.show('armL_throw'); // the swipe
      await gustCrank(ctx, step, 0.1, 4, (k) => { e.body.position.z = lerp(-0.25, 0.3, k); });
      res = await ctx.strike({ damage: Math.max(1, e.atk - 1), dodge: 1, block: 1.1, label: 'Sail Saw' });
      if (res === 'parry') {
        // the wheel is knocked backwards
        ctx.shake(0.25);
        d.armL.show('armL_raise');
        await gustCrank(ctx, step, 0.35, -4, (k) => { e.body.position.x = 0.12 * Math.sin(k * PI); });
        break;
      }
      d.armL.show('armL_slam');
      await gustCrank(ctx, step, 0.12, 2, (k) => { e.body.position.z = 0.3 * (1 - k); });
    }
    e.body.position.set(0, 0, 0);
    gustArms(d, 'rest');
    gustSails(d);
    await rootTo(ctx, e.home, 0.7, ease.inOut, (k) => { e.root.position.y = Math.sin(k * PI) * 0.7; });
    e.root.position.copy(e.home);
    gustSettle(e);
  },
};

const gustSacks = {
  id: 'flourSacks', name: 'Flour Sacks', weight: 2,
  // grabs sacks and hurls them, arm after arm: fast – slow lob – (phase 2) very fast. Block or parry them back.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('BLOCK!');
    const plan = d.enraged
      ? [{ dur: 0.5, arc: 0.3 }, { dur: 1.05, arc: 3.2 }, { dur: 0.4, arc: 0.2 }]
      : [{ dur: 0.55, arc: 0.3 }, { dur: 1.1, arc: 3.2 }];
    let side = 0;
    for (const shot of plan) {
      const key = side ? 'armR' : 'armL', arm = d[key];
      side ^= 1;
      // grab – raise – throw: the sack leaves the hand on the throw frame (700 ms in at speed 1)
      const lead = ctx.rand(0.45, 0.65);
      const sack = spriteProp(BOSS, 'sack');
      sack.object.visible = false;
      ctx.scene.add(sack.object);
      arm.play(key + '_throw', { restart: true, speed: 0.7 / lead });
      await anim(ctx, lead, (k) => {
        squash(e, 1 - 0.05 * ease.out(k));
        const held = arm.frame === key + '_grab' || arm.frame === key + '_raise';
        sack.object.visible = held;
        if (held) arm.worldPoint('hand', sack.object.position);
      });
      ctx.sfx('shoot');
      arm.speed = 1;
      const from = arm.worldPoint('hand').clone();
      sack.object.visible = true;
      const spin = shot.arc > 1 ? 7 : 3;
      anim(ctx, shot.dur, (k) => { sack.rot = k * spin; });
      anim(ctx, 0.25, (k) => squash(e, lerp(0.95, 1, ease.back(k))));
      const res = await fire(ctx, sack.object, from, chest(ctx), {
        dur: shot.dur, arc: shot.arc, color: COL.flour,
        strike: { damage: Math.max(1, e.atk - 1), dodge: 0.8, block: 1.5, label: 'Flour Sack' },
      });
      sack.dispose();
      if (res === 'hit') ctx.fx.burst(chest(ctx), COL.flour, 10, 3);
    }
    gustSettle(e);
  },
};

const gustStomp = {
  id: 'millstoneStomp', name: 'Millstone Stomp', weight: 1.5,
  // long crouch, huge slow leap with both arms up, shockwave on landing. Easy to dodge, crushing to block.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    e.sprite.play(gT(d, 'stomp'), { restart: true }); // crouch 550 ms – airborne 1050 ms – the stomp frame
    await anim(ctx, 0.55, (k) => squash(e, 1 - 0.08 * ease.out(k)));
    ctx.hint('DODGE!');
    ctx.sfx('jump');
    const land = front(ctx, 2.5);
    ctx.cue(chest(ctx), 1.05);
    gustArms(d, 'raise');
    await ctx.hop(land, 1.05, 4.6);
    gustArms(d, 'slam');
    const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.5, block: 0.4, label: 'Millstone Stomp' });
    ctx.sfx('slam');
    ctx.shake(0.6);
    ctx.fx.ring(land, 3.4, 0xffffff, 0.45);
    ctx.fx.ring(land, 2.2, 0xffe066, 0.3);
    ctx.fx.burst(land, COL.dust, 16, 6);
    await anim(ctx, 0.3, (k) => squash(e, 0.85 + 0.15 * ease.back(k)));
    gustArms(d, 'rest');
    e.sprite.play(gT(d, 'idle'));
    if (res === 'parry') { e.sprite.show(gF(d, 'hurt')); await recoil(ctx, 3.6); }
    await ctx.goHome(0.7);
    ctx.sfx('slam');
    ctx.shake(0.25);
    gustSettle(e);
  },
};

const gustWindPush = {
  id: 'windPush', name: 'Wind Push', weight: 1.2,
  // the sails spin up with a roar and a gust blows straight at the hero (it holds its breath an uneven moment
  // first). A light blow; unless he dodges or parries it, it blows him a step back (ctx.pushHero, src/battle.js):
  // sword / axe / katana walk back in on their turn, on a bow run every monster ends up a step further off.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.sfx('charge');
    gustSails(d, 'howl');
    gustArms(d, 'raise');
    e.sprite.play(gT(d, 'roar'), { restart: true, speed: 0.8 });
    await anim(ctx, 0.6, (k) => { e.body.position.z = -0.2 * ease.out(k); });
    await ctx.hang(0.1, 0.5); // DELAYED HIT
    ctx.hint('BLOCK or DODGE!');
    const from = e.sprite.worldPoint('mouth').clone(), to = chest(ctx);
    const p = new THREE.Vector3();
    ctx.cue(to, 0.6);
    ctx.sfx('shoot');
    await anim(ctx, 0.6, (k) => {
      e.body.position.z = lerp(-0.2, 0.25, ease.out(Math.min(1, k * 3)));
      for (let i = 0; i < 2; i++) { // streaks of wind rushing down the line
        p.lerpVectors(from, to, Math.min(1, k * 1.1 + Math.random() * 0.25));
        p.y += (Math.random() - 0.5) * 0.7;
        ctx.fx.burst(p, COL.white, 1, 2);
      }
    });
    const res = await ctx.strike({ damage: Math.max(1, e.atk - 2), dodge: 1, block: 1.2, label: 'Wind Push' });
    ctx.fx.ring(ctx.heroPos(), 1.6, 0xffffff, 0.3);
    if (res === 'hit' || res === 'block') { ctx.sfx('miss'); await ctx.pushHero(); }
    gustSails(d);
    gustArms(d, 'rest');
    await anim(ctx, 0.4, (k) => { e.body.position.z = 0.25 * (1 - ease.out(k)); });
    gustSettle(e);
  },
};

const DEBRIS = ['debris_a', 'debris_b', 'debris_c', 'debris_d'];
const gustHurricane = {
  id: 'harvestHurricane', name: 'Harvest Hurricane', weight: 0, charge: true,
  // turn 1: roars, the sails spin up to a howl (⚠). turn 2: a gale of rubble that cannot be dodged or blocked.
  async chargeUp(ctx) {
    const e = ctx.e, d = e.data;
    ctx.sfx('charge');
    ctx.hint('⚠ The sails are howling!');
    d.charging = true;
    gustSails(d, 'howl');
    e.sprite.play(gT(d, 'roar'), { restart: true });
    const hub = new THREE.Vector3();
    await anim(ctx, 1.0, (k) => {
      squash(e, 1 + 0.05 * Math.sin(k * PI));
      if (k > 0.4) ctx.fx.burst(e.sprite.worldPoint('hub', hub), COL.white, 1, 3);
    });
    gustSettle(e);
  },
  async chargeCancel(ctx) {
    const e = ctx.e, d = e.data;
    d.charging = false;
    ctx.sfx('miss');
    ctx.shake(0.3);
    e.sprite.show(gF(d, 'hurt'));
    gustArms(d, 'raise');
    const step = gustGrip(d);
    gustCrank(ctx, step, 0.5, -5); // the sails jolt backwards
    await anim(ctx, 1.0, (k) => {
      e.body.position.x = Math.sin(k * PI * 8) * 0.14 * (1 - k);
      if (k > 0.55) gustArms(d, 'rest');
    });
    gustSettle(e);
  },
  async run(ctx) {
    const e = ctx.e, d = e.data;
    d.charging = false;
    ctx.hint('BRACE!');
    ctx.sfx('charge');
    gustSails(d, 'howl');
    gustArms(d, 'raise');
    e.sprite.play(gT(d, 'roar'), { restart: true, speed: 0.6 }); // mouth open through the whole gale
    await anim(ctx, 0.5, (k) => { e.body.position.z = -0.25 * ease.out(k); });
    const from = e.sprite.worldPoint('mouth').clone();
    const to = chest(ctx);
    const bits = [];
    for (let i = 0; i < 8; i++) {
      const p = spriteProp(BOSS, DEBRIS[i % DEBRIS.length]);
      p.object.visible = false;
      ctx.scene.add(p.object);
      bits.push(p);
    }
    ctx.cue(to, 0.9, WARN);
    await anim(ctx, 0.9, (k) => {
      e.body.position.z = lerp(-0.25, 0.3, ease.out(Math.min(1, k * 3)));
      for (let i = 0; i < bits.length; i++) {
        const o = bits[i].object;
        const t = k * 1.9 - i * 0.12;
        o.visible = t > 0 && t < 1.25;
        if (!o.visible) continue;
        const a = t * 9 + i * 2.1, w = 0.9 * Math.sin(Math.min(1, t) * PI);
        o.position.lerpVectors(from, to, t);
        o.position.x += Math.cos(a) * w;
        o.position.y += Math.sin(a) * w;
        bits[i].rot = a * 1.5;
      }
    });
    await ctx.strike({ damage: Math.round(e.atk * 1.75), dodge: 0, block: 0, parry: false, label: 'Harvest Hurricane' });
    ctx.sfx('slam');
    ctx.shake(0.7);
    ctx.fx.burst(to, COL.white, 20, 7);
    ctx.fx.ring(ctx.heroPos(), 2.6, 0xffffff, 0.45);
    for (const p of bits) { ctx.scene.remove(p.object); p.dispose(); }
    gustSails(d);
    gustArms(d, 'rest');
    await anim(ctx, 0.5, (k) => { e.body.position.z = 0.3 * (1 - ease.out(k)); });
    gustSettle(e);
  },
};

function gustCall(ctx, ids) {
  let n = 0;
  for (const id of ids) {
    const m = ctx.summon(id);
    if (m) {
      n++;
      ctx.fx.burst(m.root.position.clone().setY(1), COL.white, 10, 4);
      ctx.fx.ring(m.root.position, 1.2, 0xffffff, 0.4);
    }
  }
  return n;
}

const gustDecree = {
  id: 'royalDecree', name: 'Royal Tantrum', weight: 0,
  // phase change at 50% hp: a roaring tantrum, then the cracked, glowing tower and red sails; two minions blow in.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('King Gustmill is furious!');
    ctx.sfx('charge');
    e.sprite.show('tower_roar');
    for (let i = 0; i < 3; i++) {
      gustArms(d, 'raise');
      await anim(ctx, 0.28, (k) => {
        e.body.position.y = 0.45 * Math.sin(k * PI);
        squash(e, 1 + 0.08 * Math.sin(k * PI));
        if (k > 0.7) gustArms(d, 'slam');
      });
      ctx.sfx('slam');
      ctx.shake(0.4);
      ctx.fx.ring(e.root.position, 2.6, 0xff7a5c, 0.3);
    }
    d.enraged = true; // from here on: tower2_* frames, red sails
    e.sprite.hurtFrame = gF(d, 'hurt');
    e.sprite.play('roar_p2', { restart: true });
    gustSails(d);
    ctx.fx.burst(e.sprite.worldPoint('eyes').clone(), COL.gold, 16, 6);
    gustCall(ctx, ['bee', 'slimelet']);
    gustArms(d, 'raise');
    await anim(ctx, 0.4);
    await ctx.wait(0.5);
    gustSettle(e);
  },
};

const gustRally = {
  id: 'rally', name: 'Call the Breeze', weight: 0,
  // phase 2 only, when he stands alone: roars with an arm up and one helper blows in.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('King Gustmill calls for help!');
    e.sprite.play(gT(d, 'roar'), { restart: true });
    d.armR.show('armR_raise');
    await anim(ctx, 0.5, (k) => squash(e, 1 + 0.06 * Math.sin(k * PI)));
    ctx.sfx('heal');
    gustCall(ctx, [ctx.rand(0, 1) < 0.5 ? 'bee' : 'slimelet']);
    await anim(ctx, 0.3);
    gustSettle(e);
  },
};

const boss = {
  entrance: 'rise', // the mill grows out of the field
  // about 76 px (5.2 units) from the ground to the crown, the sail tips reach higher. `height` is where
  // the HP bar goes: kept on the roof, or it would sit under the player's HUD in portrait.
  name: 'King Gustmill', hp: 70, atk: 4, radius: 1.8, height: 4.1, boss: true,
  sfx: { charge: 'gust', heal: 'gust', jump: 'creak', shoot: 'whoosh', miss: 'whoosh' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    const d = e.data;
    const tower = spriteEnemy(e, BOSS, 'tower', { burst: 0xecd0ad, hurtFrame: 'tower_hurt' });
    d.sails = spriteLayer(e, BOSS, 'sails', { layer: -1, attach: { to: tower, point: 'hub' } });
    d.armR = spriteLayer(e, BOSS, 'armR', { layer: 1, attach: { to: tower, point: 'shoulderR' } });
    d.armL = spriteLayer(e, BOSS, 'armL', { layer: 2, attach: { to: tower, point: 'shoulderL' } });
    d.enraged = false;
    d.charging = false;
    d.turn = 0;
    d.lastCharge = -1;
    d.lastSummon = 0;
    d.last = null;
    tower.play('idle');
    gustArms(d, 'rest');
    gustSails(d);
  },
  idle(e) {
    const d = e.data, tower = e.sprite;
    tower.hurtFrame = gF(d, 'hurt');
    tower.play(gT(d, 'idle'));
    gustSails(d, d.charging ? 'howl' : 'calm');
    if (d.armL.frame !== 'armL_rest') d.armL.show('armL_rest');
    if (d.armR.frame !== 'armR_rest') d.armR.show('armR_rest');
    e.body.scale.set(1, 1, 1);
    e.body.position.set(d.charging ? Math.sin(e.t * 60) * 0.05 : 0, 0, 0);
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    if (!d.enraged && e.hp <= e.maxHp * 0.5) { d.last = gustDecree; return gustDecree; }
    if (d.turn - d.lastCharge >= (d.enraged ? 3 : 4)) {
      d.lastCharge = d.turn;
      d.last = gustHurricane;
      return gustHurricane;
    }
    if (d.enraged && ctx.enemies().length <= 1 && d.turn - d.lastSummon >= 4 && ctx.rand(0, 1) < 0.5) {
      d.lastSummon = d.turn;
      d.last = gustRally;
      return gustRally;
    }
    const pool = [];
    for (const a of BOSS_BASIC) if (a !== d.last) pool.push(a);
    d.last = pick(ctx, pool);
    return d.last;
  },
  attacks: [gustSailSaw, gustSacks, gustStomp, gustWindPush, gustHurricane, gustDecree, gustRally],
};
const BOSS_BASIC = [gustSailSaw, gustSacks, gustStomp, gustWindPush];

// =================================================================================================
// ARENA DECORATION – all pixel art (art/plains.px.js -> public/sprites/plains*.png, npm run plains)
// =================================================================================================
// Nothing may stand on the fight (hero home -1.4,3.0; enemy slots; boss 1.1,-4.2) or between it and the
// two cameras (battle 1.6,8.6,15.5; title -0.7,2.2,10.5).
// The land is a row of strips (CHUNK deep) along the road into the distance (-z), generated from a seed: a new
// seed every run, so no two runs look alike. Between fights the hero walks FORWARD: every strip slides one
// CHUNK towards the camera, the one that passes behind it is dropped and a fresh one is made far ahead, in
// the haze (zone.travel, src/battle.js). Each strip picks a mood (meadow / farm / grove / rocky).
const CHUNK = 16;            // strip depth = how far one walk goes
const BEHIND = 2, AHEAD = 5;
const WALK = 2;               // strips walked between two fights // strips kept behind / ahead of the fight's strip
const ROAD_X = 0.5;          // the road winds around this line (the fight's middle)
// the road's x at distance u up the road: random bends every ROAD_STEP, some smooth, some sharp zig-zags,
// the same function for every strip so the road joins up from one strip to the next
const ROAD_STEP = 7;
function roadPoint(k) {
  const r = seeded((land.seed ^ Math.imul(k + 1013, 2654435761)) >>> 0);
  const swing = r() < 0.25 ? 0.4 : 1; // now and then a long straight bit
  return { x: ROAD_X + (r() - 0.5) * 7 * swing, sharp: r() < 0.4 };
}
function roadX(u) {
  const k = Math.floor(u / ROAD_STEP), t = u / ROAD_STEP - k;
  const a = roadPoint(k), b = roadPoint(k + 1);
  const e = b.sharp ? t : (1 - Math.cos(t * Math.PI)) / 2; // zig-zag or a gentle bend
  return a.x + (b.x - a.x) * e;
}
const WIDE = 70;             // strips reach this far to each side (the camera can turn a lot)
const MOODS = {
  meadow: { trees: 16, bushes: 8, rocks: 3, grass: 80, flowers: 24, hay: [1, 3], pens: [0, 1], pasture: 0.3, mill: 0.12 },
  farm:   { trees: 10, bushes: 5, rocks: 2, grass: 60, flowers: 8,  hay: [4, 8], pens: [1, 2], pasture: 0.7, mill: 0.45 },
  grove:  { trees: 30, bushes: 10, rocks: 4, grass: 60, flowers: 6, hay: [0, 2], pens: [0, 0], pasture: 0.05, mill: 0.05 },
  rocky:  { trees: 8,  bushes: 4, rocks: 16, grass: 45, flowers: 5, hay: [1, 2], pens: [0, 1], pasture: 0.15, mill: 0.08 },
};
const MOOD_KEYS = Object.keys(MOODS);

/** where nothing may stand, in strip-local coordinates (the fight happens on whichever strip is centred) */
function blockedIn(f, x, z, tall) {
  const rx = roadX(f.u - z);
  if (x > -5.6 && x < 6.6 && z > -5.8 && z < 5.6) return true; // the fight
  if (Math.abs(x - rx) < 1.6) return true; // the road
  if (!tall) return false;
  if (Math.abs(x - ROAD_X) < 7 && z > -6.6) return true; // keeps the battle view open (every strip is the fight's once)
  if (Math.abs(x - rx) < 3.2) return true; // trees keep off the road's edges
  for (const p of [...f.pens, ...f.pastures]) { // fenced fields: nothing tall on their fences or inside them
    if (x > p.x0 - 0.8 && x < p.x1 + 0.8 && z > p.z0 - 0.8 && z < p.z1 + 0.8) return true;
  }
  if (f.mill && Math.abs(x - f.mill[0]) < 3.4 && Math.abs(z - f.mill[1]) < 3) return true; // windmill
  return false;
}

/** one strip of land, centred on z = 0 of its group; `bias` = this run's taste in moods */
function buildChunk(s, seed, bias, idx) {
  const rnd = seeded(seed);
  const snap = (v) => Math.round(v / PX) * PX;
  const H = CHUNK / 2;
  const rz = () => lerp(-H, H, rnd());
  const side = () => (rnd() < 0.5 ? -1 : 1);
  let r = rnd() * bias.reduce((a, b) => a + b, 0), mi = 0;
  while (mi < bias.length - 1 && (r -= bias[mi]) > 0) mi++;
  const M = MOODS[MOOD_KEYS[mi]];
  const f = { mill: null, pens: [], pastures: [], u: idx * CHUNK }; // u: this strip's distance up the road
  if (rnd() < M.mill) f.mill = [ROAD_X + side() * lerp(13, 22, rnd()), lerp(-4, 4, rnd())];

  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4 });
  const props = new SpriteBatch(s);
  const lights = new SpriteBatch(s, { fog: false, renderOrder: 1, glow: { key: 0x3a2a3a, color: 0xffd36a } });
  const flat = (name, x, z, scale = 1, yaw = 0) => decals.add(name, snap(x), 0.01, snap(z), { mode: 'flat', scale, yaw });
  const taken = [];
  const free = (x, z, rr) => !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + rr);
  const blocked = (x, z, tall) => blockedIn(f, x, z, tall);
  // a fence line: `keep(i)` says which panel slots stay; runs shorter than 3 panels are dropped (no lonely
  // bits) and every run ends in an upright post at both ends. along = 'x' (across the land) or 'z'.
  const FW = PX * 32;
  const fenceLine = (along, fixed, from, to, keep, minRun = 3) => {
    const n = Math.floor((to - from) / FW);
    const yaw = along === 'z' ? Math.PI / 2 : 0;
    const at = (c) => (along === 'x' ? [c, fixed] : [fixed, c]);
    let run = [];
    const flush = () => {
      if (run.length >= minRun) {
        for (const c of run) { const [x, z] = at(c); props.add('fence', x, 0, z, { mode: 'panel', yaw }); }
        for (const c of [run[0] - FW / 2, run[run.length - 1] + FW / 2]) { const [x, z] = at(c); props.add('fence_post', x, 0, z + (along === 'x' ? 0.01 : 0), { mode: 'panel', yaw }); }
      }
      run = [];
    };
    for (let i = 0; i < n; i++) {
      const c = from + (i + 0.5) * FW;
      if (keep(c)) run.push(c); else flush();
    }
    flush();
  };
  // PARALLEL FENCES keep at least GAP apart wherever they run side by side (two fences a step apart look like a
  // mistake). Every fence line of a field is noted in `segs` (its whole edge, gates included); the strip before
  // this one hands over its own, moved into this strip's coordinates, so fields never crowd across the seam.
  const GAP = 2 * FW;
  const prev = land.carry && land.carry.idx === idx - 1 ? land.carry : null;
  const segs = prev ? prev.segs.slice() : [];
  const edges = (x0, x1, z0, z1) => [['x', z0, x0, x1], ['x', z1, x0, x1], ['z', x0, z0, z1], ['z', x1, z0, z1]];
  const clash = ([along, fixed, a, b]) =>
    segs.some((s) => s[0] === along && Math.abs(s[1] - fixed) < GAP && Math.min(b, s[3]) - Math.max(a, s[2]) > 0);
  const note = (lines) => { for (const l of lines) segs.push(l); };

  // the road into the distance (tiles line up from strip to strip) and bare patches
  const PW = PX * 64;
  for (let z = -H; z < H; z += PW * 0.3) {
    const x = roadX(f.u - z), slope = (roadX(f.u - z - 0.5) - roadX(f.u - z + 0.5));
    flat('path', x, z, 1, Math.PI / 2 + Math.atan2(slope, 1)); // overlapping tiles follow the bends
  }
  for (let i = 0, n = 2 + Math.floor(rnd() * 4); i < n; i++) {
    const x = lerp(-WIDE, WIDE, rnd()), z = rz();
    if (!blocked(x, z, false)) flat(['dirt_a', 'dirt_b', 'dirt_c'][Math.floor(rnd() * 3)], x, z);
  }
  // FENCES are always whole rectangles; where two meet it's a T, never an X.
  // 1) a pasture the road runs through: one big field across the strip, with a wide gate front and back
  //    where the road (and Miro, who walks at x = -1.4) goes through, and a side gate for the monsters
  let pasture = rnd() < M.pasture;
  let x0 = 0, x1 = 0, z0 = 0, z1 = 0, shared = false;
  if (pasture) {
    x0 = ROAD_X - lerp(9, 17, rnd()); x1 = ROAD_X + lerp(9, 17, rnd());
    z0 = lerp(-H + 0.2, -6.4, rnd()); z1 = lerp(5.9, H - 0.2, rnd());
    const pp = prev && prev.pasture;
    if (pp) {
      // the strip behind ends in a pasture too: this one carries on from it, through the same fence (and gate),
      // its sides either in line with the old ones or well inside them (a T)
      shared = true;
      z1 = pp.z0;
      x0 = x0 < pp.x0 + GAP ? pp.x0 : x0;
      x1 = x1 > pp.x1 - GAP ? pp.x1 : x1;
    } else {
      // a fence just over the seam: pull the front fence back from it (never into the fight), or give up
      const near = segs.filter((s) => s[0] === 'x' && s[1] - z1 < GAP && Math.min(x1, s[3]) - Math.max(x0, s[2]) > 0);
      if (near.length) z1 = Math.min(z1, ...near.map((s) => s[1] - GAP));
    }
    const lines = edges(x0, x1, z0, z1).filter((l, k) => !(shared && k === 1));
    if (z1 < 5.9 || lines.some(clash)) pasture = false;
  }
  if (pasture) {
    const gateAt = (z) => { const r = roadX(f.u - z); return [Math.min(r, -1.4) - 1.9, Math.max(r, -1.4) + 1.9]; };
    const [b0, b1] = gateAt(z0), [c0, c1] = gateAt(z1);
    note(edges(x0, x1, z0, z1));
    fenceLine('x', z0, x0, x1, (x) => x < b0 || x > b1, 1);
    if (!shared) fenceLine('x', z1, x0, x1, (x) => x < c0 || x > c1, 1);
    fenceLine('z', x0, z0, z1, () => true);
    fenceLine('z', x1, z0, z1, (z) => z < -4.8 || z > 1.8, 1); // the side gate where monsters come in
    // grazing hay inside, away from the road and the fight (placed before the field counts as taken)
    for (let h = 0, k = 1 + Math.floor(rnd() * 4), tries = 0; h < k && tries < 20; tries++) {
      const hx = lerp(x0 + 1.4, x1 - 1.4, rnd()), hz = lerp(z0 + 1.2, z1 - 1.2, rnd());
      if (blocked(hx, hz, true)) continue;
      props.add('hay', hx, 0, hz); flat('shadow', hx, hz + 0.15, 1.0);
      h++;
    }
    f.pastures.push({ x0, x1, z0, z1 });
  }
  // 2) fields beside the road: big rectangles a few steps off the verge, gate facing the road;
  //    big ones may get an inner fence that meets the outer one in a T
  const pens = M.pens[0] + Math.floor(rnd() * (M.pens[1] - M.pens[0] + 1));
  for (let i = 0, tries = 0; i < pens && tries < 40; tries++) {
    const nx = 6 + Math.floor(rnd() * 7), nz = 4 + Math.floor(rnd() * 3); // 13-26 wide, 9-13 deep
    const w = nx * FW, d = nz * FW;
    const sd = side();
    const z0 = lerp(-H + 0.2, H - 0.2 - d, rnd()), z1 = z0 + d;
    // a few steps off the road's edge at its nearest point along the field
    let edge = sd > 0 ? -1e9 : 1e9;
    for (let z = z0; z <= z1; z += 0.8) { const r = roadX(f.u - z); edge = sd > 0 ? Math.max(edge, r) : Math.min(edge, r); }
    const near = edge + sd * lerp(3.2, 5.5, rnd());
    const x0 = sd > 0 ? near : near - w, x1 = x0 + w;
    const hit = (ax0, ax1, az0, az1) => x1 > ax0 && x0 < ax1 && z1 > az0 && z0 < az1;
    if (hit(-6.6, 7.6, -6.6, 6.4)) continue; // the fight
    if (hit(-3.2, 1.4, -H, H)) continue; // Miro's own line
    if ([...f.pens, ...f.pastures].some((q) => hit(q.x0 - 1.5, q.x1 + 1.5, q.z0 - 1.5, q.z1 + 1.5))) continue; // fields keep apart
    if (f.mill && hit(f.mill[0] - 3.5, f.mill[0] + 3.5, f.mill[1] - 3.5, f.mill[1] + 3.5)) continue;
    if (edges(x0, x1, z0, z1).some(clash)) continue; // side by side with another fence: try elsewhere
    note(edges(x0, x1, z0, z1));
    f.pens.push({ x0, x1, z0, z1 });
    const gate = 1 + Math.floor(rnd() * (nz - 2)); // a panel left out of the side that faces the road
    const gx = sd > 0 ? x0 : x1;
    fenceLine('x', z0, x0, x1, () => true);
    fenceLine('x', z1, x0, x1, () => true);
    fenceLine('z', gx, z0, z1, (z) => Math.floor((z - z0) / FW) !== gate, 1);
    fenceLine('z', sd > 0 ? x1 : x0, z0, z1, () => true);
    if (nx >= 9 && rnd() < 0.5) fenceLine('z', x0 + Math.floor(nx / 2) * FW, z0, z1, () => true); // inner T fence
    if (rnd() < 0.75) {
      for (let h = 0, k = 2 + Math.floor(rnd() * 4); h < k; h++) {
        const hx = lerp(x0 + 1.2, x1 - 1.2, rnd()), hz = lerp(z0 + 1.2, z1 - 1.2, rnd());
        props.add('hay', hx, 0, hz); flat('shadow', hx, hz + 0.15, 1.0);
      }
    }
    i++;
  }
  // a windmill off to one side
  if (f.mill) {
    const [mx, mz] = f.mill;
    flat('shadow', mx + 0.2, mz + 0.2, 1.7);
    props.add('mill', mx, 0, mz);
    lights.add('mill', mx, 0, mz + 0.04);
    props.add('sails', mx, (50 - 32) * PX, mz + 0.15, { frames: 4, fps: 4 + rnd() * 3 });
    taken.push([mx, mz, 3]);
  }
  // hay, in little stacks by the road
  const hayN = M.hay[0] + Math.floor(rnd() * (M.hay[1] - M.hay[0] + 1));
  for (let i = 0, tries = 0; i < hayN && tries < 80; tries++) {
    const x = ROAD_X + side() * lerp(7.5, 28, rnd() ** 1.3), z = rz();
    if (blocked(x, z, true) || !free(x, z, 1.2)) continue;
    props.add('hay', x, 0, z);
    flat('shadow', x, z + 0.15, 1.0);
    if (rnd() < 0.3) props.add('hay', x + 0.85, 17 * PX, z + 0.2);
    taken.push([x, z, 1.2]);
    i++;
  }
  // trees: thicker near the road's edges, thinning out to the sides
  const TREES = [['tree_oak', 1.9, 1.35], ['tree_round', 1.3, 1.0], ['tree_poplar', 0.9, 0.7]];
  const tree = (x, z) => {
    const [name, rr, sh] = TREES[rnd() < 0.45 ? 0 : rnd() < 0.65 ? 1 : 2];
    if (blocked(x, z, true) || !free(x, z, rr * 0.8)) return false;
    props.add(name, x, 0, z, { sway: 1.2 });
    flat('shadow', x + 0.15, z + 0.1, sh);
    taken.push([x, z, rr * 0.8]);
    return true;
  };
  for (let n = 0, tries = 0; n < M.trees && tries < 300; tries++) if (tree(ROAD_X + side() * lerp(7, 40, rnd() ** 1.4), rz())) n++;
  // the far sides: a looser belt of woods so turning the camera never shows an empty world
  for (let n = 0, tries = 0; n < 10 + M.trees * 0.4 && tries < 200; tries++) if (tree(ROAD_X + side() * lerp(38, WIDE, rnd()), rz())) n++;
  // bushes and rocks
  const bush = (x, z, name) => {
    props.add(name, x, 0, z, { sway: 0.8 });
    flat('shadow', x + 0.1, z + 0.05, name === 'bush_a' ? 0.8 : 0.6);
    taken.push([x, z, 0.9]);
  };
  for (let n = 0, tries = 0; n < M.bushes && tries < 200; tries++) {
    const x = lerp(-WIDE, WIDE, rnd()), z = rz();
    if (blocked(x, z, true) || !free(x, z, 0.9)) continue;
    bush(x, z, rnd() < 0.6 ? 'bush_a' : 'bush_b');
    n++;
  }
  for (let n = 0, tries = 0; n < M.rocks && tries < 200; tries++) {
    const x = lerp(-WIDE, WIDE, rnd()), z = rz();
    if (blocked(x, z, true) || !free(x, z, 0.7)) continue;
    const name = rnd() < 0.25 ? 'rock_c' : rnd() < 0.55 ? 'rock_a' : 'rock_b';
    props.add(name, x, 0, z);
    flat(name === 'rock_b' ? 'shadow_s' : 'shadow', x + 0.1, z + 0.05, name === 'rock_c' ? 0.95 : name === 'rock_a' ? 0.65 : 1);
    taken.push([x, z, 0.7]);
    n++;
  }
  // grass and flowers (short: anywhere but the fight and the road), denser near the road
  const GRASS = ['grass_a', 'grass_b', 'grass_c'];
  for (let n = 0, tries = 0; n < M.grass && tries < 600; tries++) {
    const x = ROAD_X + side() * lerp(1.5, WIDE, rnd() ** 1.6), z = rz();
    if (blocked(x, z, false)) continue;
    props.add(GRASS[Math.floor(rnd() * 3)], x, 0, z, { sway: 1 });
    n++;
  }
  const FLOWERS = ['flower_white', 'flower_pink', 'flower_yellow', 'flower_purple', 'flower_red', 'flower_blue'];
  for (let n = 0, tries = 0; n < M.flowers && tries < 300; tries++) {
    const cx = ROAD_X + side() * lerp(1.6, 30, rnd() ** 1.4), cz = rz();
    if (blocked(cx, cz, false)) continue;
    const name = FLOWERS[Math.floor(rnd() * FLOWERS.length)];
    for (let i = 0, k = 1 + Math.floor(rnd() * 4); i < k; i++) {
      const x = cx + (rnd() - 0.5) * 1.3, z = cz + (rnd() - 0.5) * 0.9;
      if (!blocked(x, z, false)) props.add(name, x, 0, z, { sway: 1 });
    }
    n++;
  }

  // the road's verges: tufts, flowers and the odd bush right along both edges
  for (let z = -H; z < H; z += 0.45) {
    const rxz = roadX(f.u - z);
    for (const sd of [-1, 1]) {
      if (rnd() < 0.55) {
        const x = rxz + sd * lerp(1.7, 3.4, rnd()), zz = z + (rnd() - 0.5) * 0.4;
        if (blocked(x, zz, false)) continue;
        const k = rnd();
        if (k < 0.62) props.add(GRASS[Math.floor(rnd() * 3)], x, 0, zz, { sway: 1 });
        else if (k < 0.9) props.add(FLOWERS[Math.floor(rnd() * FLOWERS.length)], x, 0, zz, { sway: 1 });
        else if (!blocked(x + sd * 0.8, zz, true)) { props.add('bush_b', x + sd * 0.8, 0, zz, { sway: 0.8 }); flat('shadow', x + sd * 0.9, zz + 0.05, 0.6); }
      }
    }
  }

  // hand this strip's fences to the next one (built right after, CHUNK further up the road: our z is its z - CHUNK)
  const pz = f.pastures[0];
  land.carry = {
    idx,
    segs: segs.map((s) => (s[0] === 'x' ? ['x', s[1] + CHUNK, s[2], s[3]] : ['z', s[1], s[2] + CHUNK, s[3] + CHUNK]))
      .filter((s) => (s[0] === 'x' ? s[1] : s[2]) < H + GAP),
    pasture: pz ? { x0: pz.x0, x1: pz.x1, z0: pz.z0 + CHUNK } : null,
  };
  const g = new THREE.Group();
  for (const b of [decals, props, lights]) if (b.items.length) g.add(b.build());
  return g;
}

// sky, hills, ground and clouds stay; the strips come and go
const land = { s: null, root: null, ground: null, hills: null, chunks: [], seed: 1, bias: [1, 1, 1, 1], next: 0 };
function buildBackdrop(root, s) {
  const rnd = seeded(1187);
  land.ground = makeGround(s.tex.ground, PX * 64 * 56);
  land.hills = makeHills(s.tex.hills, { radius: 96, repeats: 28 });
  root.add(makeSky(null, { radius: 130, bottom: -24 }), land.hills, land.ground);
  root.add(makeSilhouette('s', { y: 1.5 })); // the Red Rumble, tiny on the horizon (docs/rift-plan.md)
}
function disposeChunk(g) {
  land.root.remove(g);
  g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
}
// strip i (0 = the first kept, behind the camera) sits at z = (BEHIND - i) * CHUNK: behind is +z, ahead is -z
const placeChunks = (d = 0) => land.chunks.forEach((g, i) => { g.position.z = (BEHIND - i) * CHUNK + d; });
/** pixel clouds made up on the spot: a few puffy shapes per run, never the same set twice */
function cloudAtlas(rnd) {
  const W = 256, Hh = 128, c = document.createElement('canvas');
  c.width = W; c.height = Hh;
  const g = c.getContext('2d');
  const frames = {};
  let cx = 1, cy = 1, rowH = 0;
  for (let n = 0; n < 9; n++) {
    const w = 22 + Math.floor(rnd() * 36), h = 8 + Math.floor(rnd() * 10);
    if (cx + w + 1 > W) { cx = 1; cy += rowH + 1; rowH = 0; }
    // a row of overlapping puffs on a flat bottom
    const puffs = [];
    for (let x = 3; x < w - 3; x += 3 + rnd() * 5) puffs.push([x, h - 2 - rnd() * (h - 4) * Math.sin((x / w) * Math.PI), 2 + rnd() * (h * 0.45)]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let inside = false;
      for (const [px, py, pr] of puffs) if ((x - px) ** 2 + (y - py) ** 2 <= pr * pr) { inside = true; break; }
      if (!inside || y > h - 2) continue;
      g.fillStyle = y > h - 4 ? '#dfe8f4' : '#ffffff'; // a soft grey belly
      g.fillRect(cx + x, cy + y, 1, 1);
    }
    frames['c' + n] = [cx, cy, w, h];
    cx += w + 1;
    rowH = Math.max(rowH, h);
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
  for (let i = 0; i < 16; i++) {
    b.add('c' + Math.floor(rnd() * 9), lerp(-90, 90, rnd()), lerp(6, 24, rnd()), lerp(-70, -95, rnd()),
      { drift: 0.2 + rnd() * 0.4, range: 92, scale: 0.7 + rnd() * 0.9 });
  }
  land.clouds = b.build();
  land.root.add(land.clouds);
}

// ---- birds: now and then a little flock crosses the sky (daytime only) -------------------------------
function birdTexture() {
  const c = document.createElement('canvas');
  c.width = 14; c.height = 5;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3044';
  // frame 0: wings up (a V), frame 1: wings level
  for (const [x, y] of [[0, 0], [1, 1], [2, 2], [3, 3], [4, 2], [5, 1], [6, 0]]) g.fillRect(x, y, 1, 1);
  for (const [x, y] of [[7, 2], [8, 2], [9, 3], [10, 3], [11, 2], [12, 2], [13, 3]]) g.fillRect(x, y, 1, 1);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function buildBirds() {
  const base = birdTexture();
  const flock = [];
  for (let i = 0; i < 6; i++) {
    const tex = base.clone();
    tex.repeat.set(0.5, 1);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, transparent: true, alphaTest: 0.5 }));
    sp.scale.set(1.4, 0.5, 1);
    sp.visible = false;
    sp.renderOrder = -7;
    land.root.add(sp);
    flock.push(sp);
  }
  let next = performance.now() / 1000 + 4, run = null;
  // ticked from the ground's draw call (hidden sprites get none)
  land.ground.onBeforeRender = () => {
    const t = performance.now() / 1000;
    if (!run && t > next && DAY.night.value < 0.5) {
      const dir = Math.random() < 0.5 ? 1 : -1, n = 3 + Math.floor(Math.random() * 4);
      run = { t0: t, dir, n, y: 12 + Math.random() * 10, z: -45 - Math.random() * 30, speed: 5 + Math.random() * 4, ph: Math.random() * 6 };
    }
    if (!run) return;
    const age = t - run.t0, x = -run.dir * 110 + run.dir * age * run.speed;
    flock.forEach((b, i) => {
      b.visible = i < run.n;
      const row = Math.ceil(i / 2), sideOff = i % 2 ? 1 : -1; // a loose V
      b.position.set(x - run.dir * row * 2.2, run.y - row * 0.6 + Math.sin(age * 2 + i) * 0.3, run.z + sideOff * row * 1.6);
      b.material.map.offset.x = Math.floor((age + i * 0.13) / 0.18) % 2 ? 0.5 : 0; // flap
      b.material.map.repeat.x = run.dir > 0 ? 0.5 : -0.5;
      if (run.dir < 0) b.material.map.offset.x += 0.5; // mirrored when flying left
    });
    if (Math.abs(x) > 115 && age > 2) { run = null; flock.forEach((b) => { b.visible = false; }); next = t + 10 + Math.random() * 25; }
  };
}

/** a fresh land for a new run */
function resetLand(seed) {
  if (!land.s) return;
  for (const g of land.chunks) disposeChunk(g);
  land.seed = seed >>> 0;
  buildClouds(seeded(land.seed ^ 0x51ed27));
  const rnd = seeded(land.seed ^ 0x9e3779b9);
  land.bias = MOOD_KEYS.map(() => 0.3 + rnd() * 1.4); // this run's taste
  land.chunks = [];
  land.carry = null;
  land.next = 0;
  for (let i = 0; i <= BEHIND + AHEAD; i++) {
    const g = buildChunk(land.s, land.seed + 7919 * land.next, land.bias, land.next++);
    land.root.add(g);
    land.chunks.push(g);
  }
  placeChunks();
}
let walkBase = 0;
/** walking on: start (adds the strip far ahead), k = 0..1 along the way, end (drops the one behind the camera) */
const travel = {
  ready: () => !!land.s,
  distance: CHUNK * WALK, // how far one walk goes (src/battle.js moves the next monsters with the land)
  start() {
    if (!land.s) return;
    for (let i = 0; i < WALK; i++) {
      const g = buildChunk(land.s, land.seed + 7919 * land.next, land.bias, land.next++);
      land.root.add(g);
      land.chunks.push(g);
    }
    placeChunks();
    walkBase = land.ground.material.map.offset.y;
  },
  step(k) {
    if (!land.s) return;
    const d = k * CHUNK * WALK;
    placeChunks(d); // everything comes towards the camera
    const tex = land.ground.material.map;
    tex.offset.y = walkBase + d / (tex.image.width * PX); // the ground slides with the props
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
    const root = scenery;
    land.root = root;
    loadScenery('plains', ['ground', 'hills']) // the sky is painted per time of day: src/daytime.js
      .then((s) => { land.s = s; buildBackdrop(root, s); buildBirds(); resetLand(Math.random() * 2 ** 32); })
      .catch((err) => console.error('plains scenery failed', err));
  }
  group.add(scenery);
}

// =================================================================================================
// ZONE
// =================================================================================================
// Hand-made groups (src/battle.js pickEncounter): tier 1 = battles 1-2, 2 = battle 3, 3 = battle 4,
// 'boss' = the boss fight. A run never meets the same group twice in a zone. The order of `ids` is the
// arena slots (3 monsters: back-left, back-middle, front-right; 2: left, front-right).
// Hooks: guard (index: while it stands, single-target moves can't reach the others; Throw / sweeps can),
// vengeful (indexes: when it falls, the rest go enraged), opener (indexes: winds up its charge move at once).
// Names: i18n 'grp.plains.<id>'.
const GROUPS = [
  { id: 'dewdrops', tier: 1, ids: ['slimelet', 'slime'] },                    // warm-up: two easy timings
  { id: 'loneWolf', tier: 1, ids: ['wolf'] },                                 // learn to BLOCK the claw-claw-bite
  { id: 'slimePile', tier: 1, ids: ['slimelet', 'slime', 'slimelet'] },       // a crowd: pop the small ones first, or Whirl
  { id: 'buzzOff', tier: 1, ids: ['bee', 'slimelet'] },                       // the bee hurts more: kill order
  { id: 'beeEscort', tier: 2, ids: ['bee', 'bee', 'wolf'], guard: 2 },        // wolf in front shields the bees: drop him or Whirl / Throw
  { id: 'wolfPack', tier: 2, ids: ['wolf', 'wolf'], vengeful: [0, 1] },       // the survivor enrages: hurt both, then finish fast
  { id: 'haystackAmbush', tier: 2, ids: ['slimelet', 'haystack'], opener: [1] }, // Harvest Whirl on turn one: Cleave it or brace
  { id: 'stingSquad', tier: 2, ids: ['bee', 'slime', 'bee'] },                // two stingers: defend well, Whirl pays
  { id: 'farmBouncer', tier: 3, ids: ['bee', 'slime', 'haystack'], guard: 2 }, // the bale shields both: chew through 14 hp or go wide
  { id: 'harvestCrew', tier: 3, ids: ['bee', 'wolf', 'haystack'], opener: [2] }, // the whirl comes early while the others pile on
  { id: 'slimeStampede', tier: 3, ids: ['slime', 'slime', 'slime'] },         // three big bouncers: sweeps and streaks
  { id: 'packLeader', tier: 3, ids: ['wolf', 'bee', 'wolf'], vengeful: [0, 2] }, // two wolves that avenge each other, a bee on top
  // ENEMY PASSIVES (src/battle.js): 4-monster crowds (never in the first 2 fights) and the new passives
  { id: 'jellyJam', tier: 2, ids: ['slimelet', 'slime', 'slimelet', 'slime'] }, // four up, and the big ones split: Whirl pays
  { id: 'strawGuard', tier: 2, ids: ['slime', 'haystack', 'wolf'] },          // thick straw, a pack leader who covers the weak
  { id: 'beeSwarm', tier: 3, ids: ['bee', 'slimelet', 'bee', 'slime'] },       // two stingers high up and a jelly that splits
  { id: 'packHunt', tier: 3, ids: ['slimelet', 'bee', 'slimelet', 'wolf'] },   // the pack leader drives three small ones: +1 on every blow while it stands
  { id: 'millKing', tier: 'boss', ids: ['gustmill'] },
  { id: 'millCrew', tier: 'boss', ids: ['bee', 'gustmill', 'slimelet'] },     // the king brings two helpers (no room to summon until they fall)
];

export default {
  id: 'plains',
  name: 'Plains',
  // sky = the horizon colour of the day sky; src/daytime.js repaints sky and fog for the time of day
  theme: { grass: 0x7cc45a, grass2: 0x72bb55, rock: 0x9c98a0, tree: 0x43984a, sky: 0xd8f0fc },
  pixelScenery: true, // decorate() brings its own ground, sky and hills
  decorate,
  fog: [40, 105], // see far down the road
  // procedural land: a new one every run, and the hero walks on between fights (src/battle.js)
  newLand: (seed) => resetLand(seed),
  travel,
  battles: 4, // + the boss (battle 5)
  groups: GROUPS,
  boss: 'gustmill',
  enemies: { slime, slimelet, wolf, bee, haystack, gustmill: boss, slimeSmall },
};
