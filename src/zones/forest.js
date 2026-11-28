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
import { PX, loadScenery, SpriteBatch, makeGround, makeSky, makeHills } from './scenery.js';
import { loadSpriteSheet, spriteEnemy, spriteLayer, spriteProp } from './sprite-enemy.js';
import { getDaytime } from '../daytime.js';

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

// =================================================================================================
// PUFFCAP – a grumpy mushroom, part-time medic. Kill it first.
// frames: idle_0/1, puff_0/1, bonk_0/1, soothe, hurt · prop: spore (anim drift, frame pop)
// =================================================================================================
const puffSoothe = {
  id: 'soothe', name: 'Soothing Spores', weight: 0, // only picked by chooseAttack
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

const puffcap = {
  name: 'Puffcap', hp: 11, atk: 3, radius: 0.65, height: 1.7, boss: false,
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
      id: 'sporePuff', name: 'Spore Puff', weight: 2,
      // a cloud drifts over, HOVERS for an unpredictable moment, then swells and pops.
      // Gas: step out of it. Blocking barely helps and it can never be parried.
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
        await ctx.strike({ damage: e.atk, dodge: 1.3, block: 0.5, parry: false, label: 'Spore Puff' });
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
    puffSoothe,
  ],
};

// =================================================================================================
// THORNLING – a bramble ball with one eye. Spiky: blocking it hurts, so dodge.
// frames: idle_0/1, volley_0..3, hurt · anim roll · prop: needle
// =================================================================================================
const thornling = {
  name: 'Thornling', hp: 7, atk: 2, radius: 0.55, height: 1.5, boss: false,
  build(e) { spriteEnemy(e, SHEET, 'thornling', { burst: 0x5a8a3a }).play('idle'); },
  idle(e) {
    e.sprite.play('idle');
    e.sprite.rot = 0;
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  attacks: [
    {
      id: 'spineVolley', name: 'Spine Volley', weight: 2,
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
            strike: { damage: Math.max(1, e.atk - 1), dodge: 1.1, block: 0, parry: false, label: 'Spine' },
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
  ],
};

// =================================================================================================
// NIGHTWING – a big-eyed owl. Its dive feints. At night: +1 ATK and everything a little faster.
// anim fly · frames: rise, dive, pull, rake_0/1, hurt   (anchored at the body's centre: it hovers)
// =================================================================================================
const OWL_Y = 1.9;
const nightwing = {
  name: 'Nightwing', hp: 8, atk: 3, radius: 0.75, height: 3.0, boss: false,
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
          ctx.cue(chest(ctx), winds[i]);
          sp.show('rake_0');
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
  ],
};

// =================================================================================================
// STUMPKIN – a living tree stump in bark armour (armor 2: Lunge pierces it). Slow and heavy.
// frames: idle_0/1, snare_0/1, slam_0/1/2, hurt · anim charge · prop: roots (frames glow, 0, 1)
// =================================================================================================
const stumpSnare = {
  id: 'rootSnare', name: 'Root Snare', weight: 2,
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

const stumpkin = {
  name: 'Stumpkin', hp: 16, atk: 3, radius: 1.0, height: 2.8, boss: false, armor: 2,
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
    const d = e.data;
    d.turn++;
    if (d.turn >= 2 && d.turn - d.lastCharge >= 3 && ctx.rand(0, 1) < 0.5) {
      d.lastCharge = d.turn;
      return stumpSlam;
    }
    return stumpSnare;
  },
  attacks: [stumpSnare, stumpSlam],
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
    sp.flip = side < 0;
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

const wisp = {
  name: 'Wisp', hp: 6, atk: 2, radius: 0.5, height: 2.3, boss: false, elusive: true,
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
  chooseAttack(e) {
    return e.hp <= e.maxHp * 0.5 ? wispPop : wispFlicker;
  },
  attacks: [wispFlicker, wispPop],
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
  name: 'Antlered Warden', hp: 90, atk: 4, radius: 2.0, height: 4.2, boss: true,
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
// ARENA DECORATION – all pixel art (art/forest.px.js -> public/sprites/forest*.png)
// =================================================================================================
// Nothing may stand on the fight (hero home -0.9,3.0; enemy slots; boss 0.8,-3.2) or between it and the
// two cameras (battle 1.6,8.6,15.5; title -0.7,2.2,10.5).
const STREAM_Z = -12.2, PATH_Z = -8.2;
function blocked(x, z, tall) {
  if (x > -5.2 && x < 6.2 && z > -6.2 && z < 5.6) return true; // the fight
  if (x > -3.8 && x < 2.4 && z >= 3 && z < 14) return true; // title camera -> hero
  if (Math.abs(z - PATH_Z) < 1.2) return true; // the path
  if (Math.abs(z - STREAM_Z) < 1.4) return true; // the stream
  if (!tall) return false;
  if (z > 5) return true; // nothing big next to the cameras
  if (z > -7 && Math.abs(x - 0.5) < 8.5) return true; // keeps the battle view open
  return false;
}

function buildScenery(root, s) {
  const rnd = seeded(4107);
  const snap = (v) => Math.round(v / PX) * PX;
  // the sky is painted per time of day (src/daytime.js); the canopy band closes the horizon
  root.add(makeSky(null, { bottom: -17 }), makeHills(s.tex.canopy, { repeats: 14 }), makeGround(s.tex.ground, PX * 64 * 34));

  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4 });
  const props = new SpriteBatch(s);
  // night lights: the mushrooms' spots, their halos and the pools of light under them
  const glowRed = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xfff2d6, color: 0xffc46a } });
  const glowViolet = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xe9dcff, color: 0xb9a2ff } });
  // light shafts: drawn late, they never hide what is behind them from the depth buffer
  const shafts = new SpriteBatch(s, { depthWrite: false, renderOrder: 2 });
  const flat = (name, x, z, o) => decals.add(name, snap(x), 0.01, snap(z), { mode: 'flat', ...o });
  const taken = []; // [x, z, r] of big props
  const free = (x, z, r) => !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + r);

  // ---- the stream across the back with a log bridge, a dirt path in front of it ----
  const TILE = PX * 64;
  for (let i = -9; i <= 9; i++) {
    flat('stream', i * TILE, STREAM_Z, { frames: 4, fps: 4 });
    flat('path', i * TILE, PATH_Z);
  }
  for (const x of [-13.5, -4.2, 9.8, 17]) decals.add('stream_stones', snap(x), 0.012, snap(STREAM_Z), { mode: 'flat' });
  const BRIDGE_X = 4.2;
  decals.add('log_bridge', snap(BRIDGE_X), 0.014, snap(STREAM_Z), { mode: 'flat' });
  flat('dirt_a', BRIDGE_X, -10.2); flat('dirt_b', BRIDGE_X + 0.3, -9.3); flat('dirt_b', BRIDGE_X - 0.2, -14.3); flat('dirt_a', BRIDGE_X + 0.2, -15.4);
  flat('pond', -15, -4.5); flat('pond', 16.5, -17);
  for (const [n, x, z] of [['dirt_c', -9.5, 1.5], ['dirt_b', 8.4, 2.6], ['dirt_a', 10, -3.6], ['dirt_b', -7.4, -6.9],
    ['dirt_c', 17, -6], ['dirt_a', -18, -3], ['dirt_b', 6.5, 8.5], ['dirt_a', -6.5, 9], ['dirt_c', -22, -19], ['dirt_a', 20, -19]]) flat(n, x, z);

  // ---- trees: big oaks and tall pines closing in behind the stream and along the sides ----
  const TREES = [['oak_a', 2.6, 1.7], ['oak_b', 2.1, 1.4], ['oak_c', 1.6, 1.1], ['pine_a', 1.5, 1.0], ['pine_b', 1.3, 0.9], ['pine_c', 1.0, 0.7]];
  const tree = (x, z, kind) => {
    const [name, r, sh] = TREES[kind ?? Math.floor(rnd() * TREES.length)];
    if (blocked(x, z, true) || !free(x, z, r * 0.75)) return false;
    props.add(name, x, 0, z, { sway: name.startsWith('oak') ? 1.2 : 0.8 });
    flat('shadow', x + 0.15, z + 0.1, { scale: sh });
    taken.push([x, z, r * 0.75]);
    return true;
  };
  // framing trees, placed by hand
  for (const [x, z, k] of [[-10.2, -10.2, 0], [11.2, -10.3, 3], [-12.4, -5.4, 4], [13.2, -3.2, 1], [-14, 1.4, 3],
    [11, 2.6, 5], [-5.6, -14.6, 3], [-0.6, -15.4, 1], [9.4, -14.8, 0], [-13.5, -15, 4], [16.5, -13.5, 2], [-19.5, -9.8, 0], [19.5, -8, 4]]) tree(x, z, k);
  for (let n = 0, tries = 0; n < 60 && tries < 900; tries++) if (tree(lerp(-42, 42, rnd()), lerp(-36, -14.5, rnd()))) n++;
  for (let n = 0, tries = 0; n < 26 && tries < 600; tries++) {
    const side = rnd() < 0.5 ? -1 : 1;
    if (tree(side * lerp(10.5, 38, rnd()), lerp(-10, 4.5, rnd()))) n++;
  }

  // ---- light shafts among the trees ----
  const SHAFTS = ['shaft_a', 'shaft_b', 'shaft_c'];
  for (const [x, z, k] of [[-8.2, -9.6, 0], [7.4, -10.4, 2], [-2.2, -13.6, 1], [12.4, -6.4, 1], [-12.6, -2.6, 2], [2.6, -16.5, 0],
    [-16, -12, 0], [17, -11, 2], [-6, -18, 1], [9, -19, 0]]) shafts.add(SHAFTS[k], x, 0, z);

  // ---- logs, stumps, rocks, bushes ----
  const big = (name, x, z, r, sh) => {
    if (blocked(x, z, true) || !free(x, z, r)) return false;
    props.add(name, x, 0, z, name.startsWith('bush') ? { sway: 0.8 } : {});
    flat(sh < 0.5 ? 'shadow_s' : 'shadow', x + 0.1, z + 0.05, { scale: sh < 0.5 ? 1 : sh });
    taken.push([x, z, r]);
    return true;
  };
  for (const [n, x, z] of [['log_a', -8.4, -4.6], ['log_b', 9.6, -6.2], ['stump_a', 8.2, 0.6], ['stump_b', -9.8, 3.2], ['rock_c', -7.2, -9.9],
    ['rock_a', 8.6, -9.8], ['bush_berry_red', -6.4, -6.9], ['bush_berry_blue', 9.4, 3.9], ['bush_a', 7.2, -6.9], ['log_a', 12.5, -13.6]]) big(n, x, z, 0.9, 0.9);
  const SMALL = [['log_a', 1.2, 1], ['log_b', 0.9, 0.8], ['stump_a', 0.8, 0.8], ['stump_b', 0.6, 0.4], ['rock_a', 0.7, 0.65], ['rock_b', 0.4, 0.4],
    ['rock_c', 1.0, 0.95], ['bush_a', 0.9, 0.8], ['bush_berry_red', 0.9, 0.8], ['bush_berry_blue', 0.8, 0.7]];
  for (let n = 0, tries = 0; n < 56 && tries < 900; tries++) {
    const [name, r, sh] = SMALL[Math.floor(rnd() * SMALL.length)];
    if (big(name, lerp(-34, 34, rnd()), lerp(-30, 4.8, rnd()), r, sh)) n++;
  }

  // ---- mushrooms: they glow at night (spots + halo + a pool of light on the ground) ----
  const mush = (kind, v, x, z) => {
    const name = `mush_${kind}_${v}`, g = kind === 'red' ? glowRed : glowViolet;
    props.add(name, x, 0, z);
    g.add(name + '_glow', x, 0, z + 0.03);
    if (v !== 'c') g.add('glow_pool_' + kind, snap(x), 0.02, snap(z + 0.1), { mode: 'flat' });
  };
  // a few by hand around the arena, the rest in little troops
  for (const [k, v, x, z] of [['red', 'a', -6.3, -2.2], ['violet', 'a', 7.3, -3.4], ['red', 'b', 7.6, 1.9], ['violet', 'b', -6.6, 2.6],
    ['violet', 'c', -5.9, -4.6], ['red', 'c', 6.8, -5.4], ['red', 'a', -3.4, -7], ['violet', 'a', 3.2, -6.9]]) mush(k, v, x, z);
  for (let n = 0, tries = 0; n < 34 && tries < 600; tries++) {
    const a = rnd() * PI * 2, r = 6.5 + 24 * rnd() ** 1.4;
    const cx = Math.cos(a) * r * 1.2, cz = Math.sin(a) * r - 4;
    if (cz > 5 || blocked(cx, cz, false) || !free(cx, cz, 0.3)) continue;
    const kind = rnd() < 0.5 ? 'red' : 'violet';
    const count = 1 + Math.floor(rnd() * 3);
    for (let i = 0; i < count; i++) {
      const x = cx + (rnd() - 0.5) * 1.4, z = cz + (rnd() - 0.5) * 0.9;
      if (!blocked(x, z, false)) mush(kind, 'abc'[Math.min(2, Math.floor(rnd() * 3 + i * 0.5))], x, z);
    }
    n++;
  }

  // ---- ferns, grass and leaf litter (short: allowed anywhere but the fight itself) ----
  const LOW = ['fern_a', 'fern_b', 'fern_c', 'grass_a', 'grass_b', 'grass_a', 'grass_b'];
  for (let n = 0, tries = 0; n < 260 && tries < 2000; tries++) {
    const a = rnd() * PI * 2, r = 5.5 + 34 * rnd() ** 1.6;
    const x = Math.cos(a) * r * 1.25, z = Math.sin(a) * r - 4;
    if (z > 6 || blocked(x, z, false)) continue;
    props.add(LOW[Math.floor(rnd() * LOW.length)], x, 0, z, { sway: 1 });
    n++;
  }
  for (let n = 0, tries = 0; n < 90 && tries < 900; tries++) {
    const x = lerp(-30, 30, rnd()), z = lerp(-26, 10, rnd());
    if (Math.abs(z - STREAM_Z) < 1.2) continue;
    flat(rnd() < 0.5 ? 'leaves_a' : 'leaves_b', x, z);
    n++;
  }

  root.add(decals.build(), props.build(), glowRed.build(), glowViolet.build(), shafts.build());
}

let scenery = null; // built once, re-attached on every setupZone
function decorate(group) {
  if (!scenery) {
    scenery = new THREE.Group();
    const root = scenery;
    loadScenery('forest', ['ground', 'canopy', 'path'])
      .then((s) => buildScenery(root, s))
      .catch((err) => console.error('forest scenery failed', err));
  }
  group.add(scenery);
}

// =================================================================================================
// ZONE
// =================================================================================================
// docs/forest-plan.md: one option per battle is picked at random.
const ENCOUNTERS = [
  [['thornling', 'puffcap'], ['thornling', 'thornling']],
  [['stumpkin'], ['nightwing', 'thornling']],
  [['puffcap', 'nightwing', 'thornling'], ['stumpkin', 'thornling']],
  [['stumpkin', 'puffcap'], ['nightwing', 'nightwing', 'puffcap']],
  [['stumpkin', 'nightwing', 'thornling'], ['puffcap', 'stumpkin', 'nightwing']],
  [['stumpkin', 'stumpkin', 'puffcap'], ['nightwing', 'stumpkin', 'thornling']],
];
const WISP_CHANCE = 0.7; // at night: how often one slot of a battle becomes a Wisp

export default {
  id: 'forest',
  name: 'Whisper Forest',
  // sky = the horizon colour of the day sky; src/daytime.js repaints sky and fog for the time of day
  theme: { grass: 0x3f7f52, grass2: 0x376f4a, rock: 0x7c8a8a, tree: 0x2c6660, sky: 0xd8f0fc },
  pixelScenery: true, // decorate() brings its own ground, sky and canopy
  decorate,
  battles: 6,
  encounter(n) {
    const row = ENCOUNTERS[Math.max(1, Math.min(ENCOUNTERS.length, n | 0)) - 1];
    const ids = row[Math.floor(Math.random() * row.length)].slice();
    if (isNight() && Math.random() < WISP_CHANCE) {
      // never the only Stumpkin or the healer's last patient: swap a Thornling or Nightwing if there is one
      let i = ids.findIndex((id) => id === 'thornling');
      if (i < 0) i = ids.findIndex((id) => id === 'nightwing');
      if (i < 0 && ids.length > 1) i = ids.length - 1;
      if (i >= 0) ids[i] = 'wisp';
    }
    return ids;
  },
  boss: 'warden',
  enemies: { puffcap, thornling, nightwing, stumpkin, wisp, warden },
};
