// Zone 4 – "Snowpeak". Follows src/CONTRACT.md §2 (Zones) and docs/snow-plan.md.
// The zone that teaches "keep moving": Cold builds every round and narrows the timing windows (perfects melt
// it), the golem wears ice armour (Cleave or a x3 streak shatters it), the bat hangs out of a sword's reach
// (Lunge / Whirlwind), the wolf hides its health bar in the snow, screeches and breath freeze your guard.
// Boss: the Frost Wyrm – Ice Breath, Tail Lash, Avalanche, Frost Call, then a Blizzard (all bars hidden).
// Art (drawn by Opus with the pixel-art skills):
//   enemies + props: art/snow-enemies.px.js -> public/sprites/snow-enemies.png/.json
//   boss (layers body / tail / head + props): art/boss-wyrm.px.js -> public/sprites/wyrm.png/.json
//   scenery: art/snow.px.js -> public/sprites/snow*.png
// Engine hooks used (src/battle.js): strike { freezeGuard, cold }, e.iced + def.onShatter, e.high,
// e.hideBar, ctx.weather('blizzard'), state.cold (frostbite, handled by the engine for zone id 'snow').
import * as THREE from 'three';
import { ease, lerp, squash, settle, front, chest, anim, rootTo, recoil, fire, pick, seeded } from './kit.js';
import { PX, loadScenery, SpriteBatch, makeGround, makeSky, makeHills, makeSilhouette } from './scenery.js';
import { loadSpriteSheet, spriteEnemy, spriteLayer, spriteProp } from './sprite-enemy.js';
import { getDaytime, DAY } from '../daytime.js';

const SHEET = 'snow-enemies', BOSS = 'wyrm';
for (const n of [SHEET, BOSS]) loadSpriteSheet(n);

const PI = Math.PI;
const dodged = (r) => r === 'dodge' || r === 'perfectDodge';
const isNight = () => getDaytime().night > 0.5;

const COL = {
  snow: new THREE.Color(0.92, 0.96, 1),
  ice: new THREE.Color(0.6, 0.9, 1),
  frost: new THREE.Color(0.75, 0.88, 1),
  rock: new THREE.Color(0.55, 0.58, 0.65),
};
const WARN = 0xff3040;

const prop = (ctx, name, sheet = SHEET) => spriteProp(sheet, name, { owner: ctx.e });
function drop(ctx, p) {
  ctx.scene.remove(p.object);
  p.dispose();
}
const underHero = (ctx) => ctx.heroPos().setY(0);

// =================================================================================================
// SNOWPUFF – a fluffy snow hare. Its snowball grows if you let it hit you.
// anims idle, roll (loop, anticlockwise), curl, smack, hurt · props: snowball, snowball_big
// =================================================================================================
const snowpuff = {
  entrance: 'dig',
  name: 'Snowpuff', hp: 8, atk: 2, radius: 0.55, height: 1.3, boss: false,
  sfx: { shoot: 'chill', punch: 'thud' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    spriteEnemy(e, SHEET, 'snowpuff', { burst: 0xeaf4ff }).play('idle');
    e.data.grown = false;
  },
  idle(e) {
    e.sprite.play('idle');
    e.sprite.rot = 0;
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  attacks: [
    {
      id: 'snowballRoll', name: 'Snowball Roll', weight: 2,
      // curls into a ball and rolls in. DODGE it – every hit makes the next roll bigger.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite, d = e.data;
        ctx.hint('DODGE!');
        await sp.play('curl', { restart: true });
        sp.play('roll', { restart: true, speed: 0.5 });
        if (d.grown) sp.scale = 1.35;
        await anim(ctx, ctx.rand(0.3, 0.7), (k) => { sp.speed = 0.5 + k; });
        ctx.cue(chest(ctx, 0.6), 0.5);
        await rootTo(ctx, front(ctx, 0.5), 0.5, ease.in, (k) => { sp.speed = 1.5 + k; });
        const res = await ctx.strike({ damage: e.atk + (d.grown ? 2 : 0), dodge: 1.25, block: 0.6, label: 'Snowball Roll' });
        ctx.fx.burst(chest(ctx, 0.5), COL.snow, res === 'hit' ? 14 : 6, 4);
        d.grown = res === 'hit'; // it picked up snow on you
        if (dodged(res)) await rootTo(ctx, front(ctx, -1.6), 0.3, ease.out);
        else if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.scale = 1;
        sp.play('idle');
        await ctx.goHome();
        settle(e);
      },
    },
    {
      id: 'earSmack', name: 'Ear Smack', weight: 1.5,
      // hops over and swats with its ears: BLOCK.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        for (const g of [2.8, 1.8, 1.1]) { ctx.sfx('slimeHop'); await ctx.hop(front(ctx, g), 0.22, 0.35); }
        ctx.hint('BLOCK!');
        sp.show('idle_1');
        await ctx.hang(0.05, 0.5); // DELAYED HIT: ears up, it waits an uneven moment before the swat starts
        const wind = ctx.rand(0.45, 0.75);
        ctx.cue(chest(ctx, 0.8), wind);
        await anim(ctx, wind - 0.08, (k) => squash(e, 1 - 0.1 * ease.out(k)));
        settle(e);
        await sp.play('smack', { restart: true, speed: 2 });
        ctx.sfx('punch');
        const res = await ctx.strike({ damage: e.atk, dodge: 0.8, block: 1.25, label: 'Ear Smack' });
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.play('idle');
        await ctx.goHome();
        settle(e);
      },
    },
  ],
};

// =================================================================================================
// ICICLE BAT – hangs high above the fight (e.high: Slash and Cleave can't reach, Lunge / Whirlwind can).
// anims hang (loop), drop (impact), screech (impact), fly, hurt · prop: icicle (points down)
// The sheet anchor is the top of the ice shard, so the bat hangs from BAT_Y.
// =================================================================================================
const BAT_Y = 3.4;
const icebat = {
  entrance: 'fly',
  name: 'Icicle Bat', hp: 7, atk: 3, radius: 0.5, height: 3.6, boss: false, fast: true, // DISTANCE (bow): dashes all the way in and attacks in the same turn
  sfx: { shoot: 'chill', charge: 'flap', bounce: 'flap' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    spriteEnemy(e, SHEET, 'icebat', { burst: 0xa8dcff, shadow: 0.9 }).play('fly');
    e.high = true;
    e.body.position.y = BAT_Y;
  },
  idle(e) {
    e.sprite.play('fly');
    e.body.position.set(0, BAT_Y + Math.sin(e.t * 3) * 0.15, 0); // hovering, wings beating
    e.body.scale.set(1, 1, 1);
  },
  attacks: [
    {
      id: 'icicleDrop', name: 'Icicle Drop', weight: 2, ranged: true,
      // the shard over your head cracks... 1 to 3 icicles fall. No guard stops ice: DODGE.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.hint('DODGE!');
        const n = 1 + Math.floor(ctx.rand(0, 3));
        for (let i = 0; i < n; i++) {
          await anim(ctx, 0.25, (k) => { e.body.position.y = BAT_Y + 0.3 * Math.sin(k * PI); }); // a flap up, then the icicle falls
          const ice = prop(ctx, 'icicle');
          const to = chest(ctx, 1.1);
          const from = to.clone().setY(5.5);
          ctx.sfx('shoot');
          await fire(ctx, ice.object, from, to, {
            dur: ctx.rand(0.42, 0.6), color: COL.ice,
            strike: { damage: e.atk, dodge: 1.15, block: 0, parry: false, label: 'Icicle' },
          });
          ice.dispose();
          ctx.fx.burst(to, COL.ice, 6, 3);
          if (i < n - 1) await ctx.wait(ctx.rand(0.1, 0.4));
        }
        sp.play('fly');
      },
    },
    {
      id: 'screech', name: 'Screech', weight: 1, ranged: true,
      // a piercing shriek that frosts your shield. DODGE it – if it hits, you can't block until your turn.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.hint('DODGE!');
        const wind = ctx.rand(0.5, 0.85);
        ctx.cue(chest(ctx), wind);
        sp.show('screech_0');
        await anim(ctx, wind - 0.06, (k) => { e.body.position.x = Math.sin(k * 40) * 0.03; });
        e.body.position.x = 0;
        sp.show('screech_1');
        ctx.sfx('reflect');
        ctx.fx.ring(e.root.position.clone().setY(0), 2.5, 0xbfe8ff, 0.4);
        await ctx.strike({ damage: Math.max(1, e.atk - 1), dodge: 1.2, block: 0.6, parry: false, freezeGuard: true, label: 'Screech' });
        await anim(ctx, 0.25);
        sp.play('fly');
      },
    },
  ],
};

// =================================================================================================
// YETI CUB – throws snowballs in a broken rhythm, then belly-flops.
// anims idle, throw (impact), throw_fast (impact), flop (impact), hurt · props: snowball
// =================================================================================================
const yeticub = {
  entrance: 'dig',
  name: 'Yeti Cub', hp: 13, atk: 3, radius: 0.65, height: 1.8, boss: false,
  sfx: { charge: 'roar', slam: 'thud' }, // its own voice (see enemySfx in battle.js)
  passives: ['grows'], // ENEMY PASSIVES: a cub grows up fast
  build(e) { spriteEnemy(e, SHEET, 'yeticub', { burst: 0xf2f6ff }).play('idle'); },
  idle(e) {
    e.sprite.play('idle');
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  attacks: [
    {
      id: 'snowballBarrage', name: 'Snowball Barrage', weight: 2, ranged: true,
      // 3–4 snowballs with uneven gaps. Block or dodge each – just don't count the rhythm.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.sfx('slimeHop');
        await ctx.hop(front(ctx, 4.0), 0.3, 0.4);
        const n = 3 + (Math.random() < 0.5 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const fast = Math.random() < 0.45;
          await sp.play(fast ? 'throw_fast' : 'throw', { restart: true, speed: fast ? 1.6 : 1.1 });
          ctx.sfx('shoot');
          const ball = prop(ctx, 'snowball');
          const from = e.root.position.clone();
          from.y = 1.4;
          const to = chest(ctx);
          await fire(ctx, ball.object, from, to, {
            dur: fast ? 0.32 : 0.48, arc: fast ? 0.2 : 0.7, color: COL.snow,
            strike: { damage: Math.max(1, e.atk - 1), dodge: 1, block: 1, label: 'Snowball' },
          });
          ball.dispose();
          if (i < n - 1) await ctx.wait(ctx.rand(0.05, 0.45));
        }
        sp.play('idle');
        await ctx.goHome();
        settle(e);
      },
    },
    {
      id: 'bellyFlop', name: 'Belly Flop', weight: 1.2,
      // a big jump and a belly flop on top of you: BLOCK.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        ctx.hint('BLOCK!');
        sp.show('flop_0');
        const wind = ctx.rand(0.55, 0.85);
        ctx.cue(chest(ctx), wind);
        await ctx.hop(front(ctx, 0.9), wind, 2.2);
        sp.show('flop_1');
        ctx.sfx('slam');
        ctx.shake(0.3);
        const res = await ctx.strike({ damage: e.atk + 1, dodge: 0.9, block: 1.2, slow: true, label: 'Belly Flop' }); // buried in snow: slowed
        ctx.fx.burst(underHero(ctx).setY(0.3), COL.snow, 14, 5);
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.play('idle');
        await ctx.goHome();
        settle(e);
      },
    },
  ],
};

// =================================================================================================
// FROST GOLEM – ice armour (e.iced): every hit deals 1 until Cleave or a x3 streak shatters it; the shell
// reforms 3 rounds later. Permafrost Stomp is a charge move (Cleave staggers it).
// anims idle/fist/rumble/slam/hurt (+ _bare when shattered), shatter (event 'shatter'), reform (event 'reform')
// =================================================================================================
const gA = (e, k) => (e.iced ? k : k + '_bare');
const golemReform = {
  id: 'reform', name: 'Reform', weight: 0, ranged: true,
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.hint('Its ice armour grows back!');
    ctx.sfx('charge');
    await sp.play('reform', { restart: true, onEvent: (n) => { if (n === 'reform') e.iced = true; } });
    e.iced = true;
    sp.hurtFrame = 'hurt';
    ctx.fx.burst(e.root.position.clone().setY(1.6), COL.ice, 12, 4);
    sp.play('idle');
  },
};
const golemStomp = {
  id: 'permafrostStomp', name: 'Permafrost Stomp', weight: 0, charge: true,
  async chargeUp(ctx) {
    const e = ctx.e, sp = e.sprite;
    ctx.sfx('charge');
    ctx.hint('⚠ The golem is winding up!');
    sp.play(gA(e, 'rumble'), { restart: true });
    await anim(ctx, 0.9, (k) => { e.body.position.x = Math.sin(k * 60) * 0.04; });
    e.body.position.x = 0;
    e.data.charging = true;
  },
  async chargeCancel(ctx) {
    const e = ctx.e, sp = e.sprite;
    e.data.charging = false;
    ctx.sfx('miss');
    sp.show(e.iced ? 'hurt' : 'bare_hurt');
    await anim(ctx, 0.8, (k) => { e.body.position.x = Math.sin(k * PI * 8) * 0.12 * (1 - k); });
    settle(e);
    sp.play(gA(e, 'idle'));
  },
  async run(ctx) {
    const e = ctx.e, sp = e.sprite;
    e.data.charging = false;
    ctx.hint('BRACE!');
    for (const g of [3.0, 1.8]) {
      ctx.sfx('slam');
      await ctx.hop(front(ctx, g), 0.45, 0.4);
      ctx.shake(0.18);
    }
    ctx.cue(chest(ctx), 0.7, WARN);
    await anim(ctx, 0.6);
    await sp.play(gA(e, 'slam'), { restart: true, speed: 2 });
    await ctx.strike({ damage: Math.round(e.atk * 2), dodge: 0, block: 0, parry: false, cold: 2, label: 'Permafrost Stomp' });
    ctx.sfx('slam');
    ctx.shake(0.55);
    ctx.fx.ring(underHero(ctx), 2.4, 0xbfe8ff, 0.4);
    ctx.fx.burst(chest(ctx), COL.ice, 16, 6);
    sp.play(gA(e, 'idle'));
    await ctx.goHome(0.7);
    settle(e);
  },
};
const golem = {
  name: 'Frost Golem', hp: 20, atk: 4, radius: 0.95, height: 2.6, boss: false,
  sfx: { charge: 'creak', slam: 'rock' }, // its own voice (see enemySfx in battle.js)
  passives: ['hide'], stepUp: true, // ENEMY PASSIVES: a wall of packed snow that covers the others
  opener: golemStomp, // a group's opener starts with this (src/battle.js pickAttack)
  build(e) {
    spriteEnemy(e, SHEET, 'golem', { burst: 0xbfe8ff }).play('idle');
    e.iced = true;
    e.data.shatteredAt = -9;
    e.data.turn = 0;
    e.data.lastCharge = 0;
  },
  // called by the engine when Cleave / a x3 streak breaks the shell
  onShatter(e) {
    e.data.shatteredAt = e.data.turn;
    e.sprite.hurtFrame = 'bare_hurt';
    e.sprite.play('shatter', { restart: true }).then(() => { if (!e.busy) e.sprite.play('idle_bare'); });
  },
  idle(e) {
    e.sprite.play(gA(e, e.data.charging ? 'rumble' : 'idle'));
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    if (!e.iced && d.turn - d.shatteredAt >= 3) return golemReform;
    if (d.turn - d.lastCharge >= 3 && ctx.rand(0, 1) < 0.5) { d.lastCharge = d.turn; return golemStomp; }
    return golem.attacks[0];
  },
  attacks: [
    {
      id: 'glacierFist', name: 'Glacier Fist', weight: 1,
      // lumbers over, rears a fist of ice... and pounds: BLOCK.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        await rootTo(ctx, front(ctx, 1.7), 0.7, ease.inOut);
        ctx.hint('BLOCK!');
        const wind = ctx.rand(0.6, 0.95);
        ctx.cue(chest(ctx), wind);
        sp.show(e.iced ? 'idle_1' : 'bare_idle_1');
        await anim(ctx, wind - 0.08, (k) => { e.body.position.z = -0.2 * ease.out(k); });
        e.body.position.z = 0;
        await sp.play(gA(e, 'fist'), { restart: true, speed: 2.5 });
        ctx.sfx('punch');
        ctx.shake(0.25);
        const res = await ctx.strike({ damage: e.atk, dodge: 0.85, block: 1.2, label: 'Glacier Fist' });
        if (res === 'parry') { sp.show(e.iced ? 'hurt' : 'bare_hurt'); await recoil(ctx); }
        sp.play(gA(e, 'idle'));
        await ctx.goHome(0.6);
        settle(e);
      },
    },
    golemStomp, golemReform,
  ],
};

// =================================================================================================
// WHITEOUT WOLF – hides in the snow (e.hideBar: no name, no health bar). Only its eyes flash before it strikes.
// anims idle, hide (event 'hidden'), lurk, eyes (event 'eyes'), emerge (event 'shown'), pounce, pounce_hidden,
// bite, hurt · prop: frostpuff
// =================================================================================================
const wolf = {
  name: 'Whiteout Wolf', hp: 11, atk: 3, radius: 0.8, height: 1.9, boss: false, fast: true, // DISTANCE (bow): dashes all the way in and attacks in the same turn
  sfx: { charge: 'growl', punch: 'bite', shoot: 'chill' }, // its own voice (see enemySfx in battle.js)
  passives: ['pack'], // ENEMY PASSIVES: leads the pack
  build(e) {
    spriteEnemy(e, SHEET, 'wolf', { burst: 0xdfe9f6 }).play('idle');
    e.data.turn = 0;
  },
  idle(e) {
    e.sprite.play(e.hideBar ? 'lurk' : 'idle');
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  chooseAttack(e, ctx) {
    e.data.turn++;
    // it slips back into the snow after striking
    return e.hideBar ? wolf.attacks[0] : pick(ctx, wolf.attacks);
  },
  attacks: [
    {
      id: 'blizzardPounce', name: 'Blizzard Pounce', weight: 1.5,
      // from the snow: two eyes flash... it leaps. DODGE. Afterwards it melts back into the snow.
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        if (!e.hideBar) {
          await sp.play('hide', { restart: true, onEvent: (n) => { if (n === 'hidden') e.hideBar = true; } });
          e.hideBar = true;
          sp.play('lurk');
          await anim(ctx, ctx.rand(0.3, 0.7));
        }
        ctx.hint('Watch the eyes!');
        await anim(ctx, ctx.rand(0.2, 0.8));
        await sp.play('eyes', { restart: true });
        const wind = ctx.rand(0.4, 0.65);
        ctx.cue(chest(ctx, 0.8), wind);
        const from = e.root.position.clone();
        sp.play('pounce_hidden', { restart: true, onEvent: (n) => { if (n === 'shown') e.hideBar = false; } });
        await anim(ctx, wind, (k) => {
          e.root.position.lerpVectors(from, front(ctx, 0.6), ease.in(k));
          e.root.position.y = Math.sin(k * PI) * 0.9;
        });
        e.root.position.y = 0;
        e.hideBar = false;
        const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.15, block: 0.6, parry: false, label: 'Blizzard Pounce' });
        const puff = prop(ctx, 'frostpuff');
        puff.object.position.copy(chest(ctx, 0.5));
        ctx.scene.add(puff.object);
        puff.play('puff', { restart: true });
        ctx.fx.burst(chest(ctx, 0.5), COL.frost, res === 'hit' ? 12 : 6, 4);
        await anim(ctx, 0.3);
        drop(ctx, puff);
        sp.play('idle');
        await ctx.goHome();
        // back under the snow
        await sp.play('hide', { restart: true });
        e.hideBar = true;
        sp.play('lurk');
        settle(e);
      },
    },
    {
      id: 'frostFang', name: 'Frost Fang', weight: 1,
      // a cold bite: BLOCK. If it lands, the chill sinks in (+1 Cold).
      async run(ctx) {
        const e = ctx.e, sp = e.sprite;
        if (e.hideBar) { await sp.play('emerge', { restart: true }); e.hideBar = false; }
        await rootTo(ctx, front(ctx, 1.4), 0.5, ease.inOut);
        ctx.hint('BLOCK!');
        const wind = ctx.rand(0.45, 0.8);
        ctx.cue(chest(ctx), wind);
        sp.show('idle_1');
        await anim(ctx, wind - 0.06);
        await sp.play('bite', { restart: true, speed: 2 });
        ctx.sfx('punch');
        const res = await ctx.strike({ damage: e.atk, dodge: 0.8, block: 1.2, cold: 1, label: 'Frost Fang' });
        if (res === 'parry') { sp.show('hurt'); await recoil(ctx); }
        sp.play('idle');
        await ctx.goHome();
        settle(e);
      },
    },
  ],
};

// =================================================================================================
// BOSS – THE FROST WYRM (sheet: wyrm). Layers: body (e.sprite, the coil on its crag), tail (on `tail`, in
// front), head + neck (on `neck`). Head looks: normal, _p2 (blizzard). Phase 2 at 50%: Blizzard – all
// health bars vanish (weather 'blizzard'), Cold builds 2 per round, Ice Breath becomes a long sweep.
// =================================================================================================
const yHead = (d, k) => `head_${k}${d.blizzard ? '_p2' : ''}`;
function yPose(e, body, tail, head) {
  const d = e.data;
  if (body && e.sprite.anim !== body) e.sprite.play(body, { restart: true });
  if (tail && d.tail.anim !== tail) d.tail.play(tail, { restart: true });
  if (head) { const n = yHead(d, head); if (d.head.anim !== n) d.head.play(n, { restart: true }); }
}
function ySettle(e) {
  const d = e.data;
  settle(e);
  d.head.hurtFrame = d.blizzard ? 'head_bz_hurt' : 'head_hurt';
  yPose(e, 'idle', 'tail_rest', 'idle');
}

async function iceBreath(ctx, wind, sweep) {
  const e = ctx.e, d = e.data;
  yPose(e, 'idle', null, 'breath');
  ctx.cue(chest(ctx), wind);
  await anim(ctx, wind - 0.06);
  const cone = prop(ctx, 'breath_0', BOSS);
  cone.play('breath');
  cone.object.position.copy(d.head.worldPoint('mouth', new THREE.Vector3()));
  ctx.scene.add(cone.object);
  ctx.sfx('shoot');
  const res = await ctx.strike({ damage: e.atk + 1, dodge: 1.2, block: 0, parry: false, freezeGuard: true, label: 'Ice Breath' });
  ctx.fx.burst(chest(ctx), COL.ice, res === 'hit' ? 16 : 8, 5);
  await anim(ctx, sweep ? 0.7 : 0.35, (k) => { cone.scale = 1 + 0.25 * k; });
  drop(ctx, cone);
}
const wyrmBreath = {
  id: 'iceBreath', name: 'Ice Breath', weight: 2,
  // a freezing cone: DODGE – if it hits, your guard freezes. In the blizzard it sweeps twice.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('DODGE!');
    await iceBreath(ctx, ctx.rand(0.7, 1.05), false);
    if (d.blizzard) { await ctx.wait(ctx.rand(0.15, 0.4)); await iceBreath(ctx, 0.55, true); }
    ySettle(e);
  },
};

const wyrmLash = {
  id: 'tailLash', name: 'Tail Lash', weight: 2,
  // the tail rises and sweeps twice: BLOCK the first, DODGE the low second sweep.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    const hits = [
      { wind: ctx.rand(0.55, 0.8), hint: 'BLOCK!', frame: 'tail_lash_0', o: { dodge: 0.5, block: 1.25 } },
      { wind: ctx.rand(0.35, 0.7), hint: 'DODGE!', frame: 'tail_lash_1', o: { dodge: 1.25, block: 0, parry: false } },
    ];
    let res;
    for (const h of hits) {
      ctx.hint(h.hint);
      d.tail.show('tail_rest');
      ctx.cue(chest(ctx, h === hits[1] ? 0.5 : 1.1), h.wind);
      await anim(ctx, h.wind - 0.08);
      d.tail.show(h.frame);
      ctx.sfx('shoot');
      res = await ctx.strike({ damage: e.atk, label: 'Tail Lash', ...h.o });
      ctx.fx.burst(chest(ctx), COL.snow, 6, 4);
      if (res === 'parry') { ctx.shake(0.25); break; }
      await anim(ctx, 0.15);
    }
    if (res === 'parry') { yPose(e, 'hurt', null, null); await anim(ctx, 0.4); }
    ySettle(e);
  },
};

const wyrmAvalanche = {
  id: 'avalanche', name: 'Avalanche', weight: 1.5,
  // it rears and roars: rocks tumble down the crag in an uneven rhythm. All of them: DODGE.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('Avalanche! DODGE!');
    yPose(e, 'rear', null, 'roar');
    ctx.sfx('slam');
    ctx.shake(0.35);
    await anim(ctx, 0.6);
    const n = 4 + Math.floor(ctx.rand(0, 3));
    const peak = e.sprite.worldPoint('peak', new THREE.Vector3());
    for (let i = 0; i < n; i++) {
      const rock = prop(ctx, i % 2 ? 'avrock_1' : 'avrock_0', BOSS);
      const to = chest(ctx, 0.8);
      await fire(ctx, rock.object, peak.clone(), to, {
        dur: ctx.rand(0.45, 0.7), arc: 1.6, spin: 6, color: COL.rock,
        strike: { damage: Math.max(1, e.atk - 1), dodge: 1.15, block: 0, parry: false, label: 'Avalanche' },
      });
      rock.dispose();
      if (i < n - 1) await ctx.wait(ctx.rand(0.05, 0.4));
    }
    ySettle(e);
  },
};

const wyrmCall = {
  id: 'frostCall', name: 'Frost Call', weight: 0,
  // a long call over the peaks: two Snowpuffs or Icicle Bats answer.
  async run(ctx) {
    const e = ctx.e;
    ctx.hint('The Wyrm calls the mountain!');
    yPose(e, 'rear', null, 'roar');
    await anim(ctx, 0.5);
    ctx.sfx('heal');
    for (let i = 0; i < 2; i++) {
      const m = ctx.summon(ctx.rand(0, 1) < 0.5 ? 'snowpuff' : 'icebat');
      if (m) ctx.fx.burst(m.root.position.clone().setY(1), COL.snow, 10, 4);
    }
    await anim(ctx, 0.7);
    ySettle(e);
  },
};

const wyrmBlizzard = {
  id: 'blizzard', name: 'Blizzard', weight: 0,
  // phase change at 50% hp: the eyes go white-hot and a blizzard swallows the pass. No more health bars.
  async run(ctx) {
    const e = ctx.e, d = e.data;
    ctx.hint('A blizzard howls!');
    yPose(e, 'rear', null, 'roar');
    ctx.sfx('charge');
    await anim(ctx, 0.6, (k) => { e.body.position.x = Math.sin(k * 60) * 0.05 * k; });
    e.body.position.x = 0;
    d.blizzard = true;
    ctx.weather('blizzard');
    ctx.sfx('slam');
    ctx.shake(0.5);
    ctx.fx.ring(e.root.position, 3.2, 0xbfe8ff, 0.45);
    yPose(e, null, null, 'roar');
    await anim(ctx, 0.9);
    ySettle(e);
  },
};

const WYRM_BASIC = [wyrmBreath, wyrmLash, wyrmAvalanche];
const wyrm = {
  entrance: 'fly',
  name: 'Frost Wyrm', hp: 85, atk: 4, radius: 2.2, height: 4.1, boss: true,
  sfx: { charge: 'roar', shoot: 'chill', heal: 'chill' }, // its own voice (see enemySfx in battle.js)
  build(e) {
    const d = e.data;
    const body = spriteEnemy(e, BOSS, 'body', { burst: 0xdff2ff, hurtFrame: 'body_hurt' });
    d.tail = spriteLayer(e, BOSS, 'tail', { layer: 1, attach: { to: body, point: 'tail' } });
    d.head = spriteLayer(e, BOSS, 'head', { layer: 2, attach: { to: body, point: 'neck' }, autoHurt: true, hurtFrame: 'head_hurt' });
    d.blizzard = false;
    d.turn = 0;
    d.lastCall = -2;
    yPose(e, 'idle', 'tail_rest', 'idle');
  },
  idle(e) {
    const d = e.data;
    d.head.hurtFrame = d.blizzard ? 'head_bz_hurt' : 'head_hurt';
    yPose(e, 'idle', 'tail_rest', 'idle');
    e.body.scale.set(1, 1, 1);
    e.body.position.set(0, 0, 0);
  },
  chooseAttack(e, ctx) {
    const d = e.data;
    d.turn++;
    if (!d.blizzard && e.hp <= e.maxHp * 0.5) return wyrmBlizzard;
    if (d.blizzard) ctx.weather('blizzard'); // keep the storm up if the overlay was reset
    if (ctx.enemies().length <= 1 && d.turn - d.lastCall >= 4 && ctx.rand(0, 1) < 0.55) {
      d.lastCall = d.turn;
      return wyrmCall;
    }
    return pick(ctx, WYRM_BASIC);
  },
  attacks: [wyrmBreath, wyrmLash, wyrmAvalanche, wyrmCall, wyrmBlizzard],
};

// =================================================================================================
// ARENA DECORATION – all pixel art (art/snow.px.js -> public/sprites/snow*.png, npm run snow)
// =================================================================================================
// A mountain trail you walk up, like the Plains and the Forest (src/zones/plains.js, forest.js): a row of strips
// (CHUNK deep) along a winding, footprint-packed snow trail into the distance (-z), generated from a seed, a new
// one every run. Between fights the hero walks on: every strip slides towards the camera, the ones behind are
// dropped and fresh ones are made far ahead, in the cold haze (zone.travel, src/battle.js). Each strip picks a
// mood (pine forest / open tundra / frozen lake / crystal field), weighted by a per-run taste.
//   - Snow-laden pines thick on both sides, rock walls (cliffs) closing the far sides, the peaks ring beyond.
//   - Water is frozen: lakes beside the trail (a union of ice blobs, see art "lake_rim" / "lake_ice"), and an icy
//     stream across a strip behind the fight, with an ice bridge or planks where the trail crosses and
//     snow-capped stepping stones on Miro's line (x = -0.9).
//   - The aurora (night) and the snowfall stay with the camera; the fog is pulled towards a cold blue.
// Nothing may stand on the fight (hero home -1.4,3.0; enemy slots x -1.7..3.2, z -4..-2; boss 1.1,-4.2), on Miro's
// line, or between the fight and the battle camera, which orbits the fight (yaw up to ~70°, up to ~16 units
// away at the normal zoom, ~23 zoomed out).
const CHUNK = 16;            // strip depth
const BEHIND = 2, AHEAD = 5; // strips kept behind / ahead of the fight's strip
const WALK = 2;              // strips walked between two fights
const TRAIL_X = 0.5;         // the trail winds around this line (the fight's middle)
const WIDE = 60;             // strips reach this far to each side (the cliffs stand at the edge)
const H = CHUNK / 2;
const TAU = PI * 2;
const hash = (k, salt) => seeded((land.seed ^ Math.imul(k + salt, 2654435761)) >>> 0);

// the trail's x at distance u: random bends every TRAIL_STEP, some smooth, some sharp switchbacks
const TRAIL_STEP = 7;
function trailPoint(k) {
  const r = hash(k, 1013);
  const swing = r() < 0.25 ? 0.4 : 1;
  return { x: TRAIL_X + (r() - 0.5) * 6.6 * swing, sharp: r() < 0.3 };
}
function trailX(u) {
  const k = Math.floor(u / TRAIL_STEP), t = u / TRAIL_STEP - k;
  const a = trailPoint(k), b = trailPoint(k + 1);
  const e = b.sharp ? t : (1 - Math.cos(t * Math.PI)) / 2;
  return a.x + (b.x - a.x) * e;
}

const MOODS = {
  pines:   { pines: 78, dead: 3, rocks: 6, drifts: 12, crystals: 3, spikes: 0, lake: 0.12, stream: 0.35, cabin: 0.22, logs: 5 },
  tundra:  { pines: 24, dead: 7, rocks: 16, drifts: 26, crystals: 4, spikes: 2, lake: 0.3, stream: 0.3, cabin: 0.1, logs: 2 },
  lake:    { pines: 40, dead: 4, rocks: 7, drifts: 12, crystals: 5, spikes: 2, lake: 1, stream: 0.2, cabin: 0.15, logs: 2 },
  crystal: { pines: 30, dead: 4, rocks: 9, drifts: 12, crystals: 26, spikes: 10, lake: 0.25, stream: 0.25, cabin: 0.03, logs: 1 },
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
/** on the arc the orbiting battle camera travels (around this strip's fight or the one ahead): rocks and drifts
 *  there would sit right in front of the lens */
function nearLens(x, z) {
  for (const cz of [-0.8, -0.8 - CHUNK]) {
    const dx = x - 0.1, dz = z - cz, d = Math.hypot(dx, dz);
    // (around the fight ahead also the ground right under the lens, which is just behind this strip's front)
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
// a lake blob's half size (the ice ellipse of "lake_ice", 30 x 18 px)
const BLOB_X = 30 * PX, BLOB_Z = 18 * PX;
function onWater(f, x, z, pad) {
  const sz = streamZ(f, x);
  if (sz !== null && Math.abs(z - sz) < 1.0 + pad) return true;
  for (const lake of f.lakes) for (const b of lake) if (((x - b.x) / (BLOB_X + pad)) ** 2 + ((z - b.z) / (BLOB_Z + pad)) ** 2 < 1) return true;
  return false;
}
/** where nothing may stand. kind: 'flat' (decals), 'tiny' (small drifts, pebbles), 'low' (drifts, shards),
 *  'mid' (rocks, small crystals, logs), 'big' (see below), 'tall' (trees, spikes, the cabin) */
function blockedIn(f, x, z, kind) {
  // 'big' (crystal clusters, boulders, markers): like 'mid', but they keep a ring around the fight clear, where
  // the orbiting camera passes close by
  if (kind === 'big') { if (Math.hypot(x - 0.5, (z + 1) * 1.15) < 10) return true; kind = 'mid'; }
  if (x > -5.6 && x < 6.6 && z > -5.9 && z < 5.6) return true;          // the fight
  if (kind !== 'flat' && x > -3.0 && x < 1.3) return true;               // Miro's line (and the intro camera's)
  const tx = trailX(f.u - z);
  if (Math.abs(x - tx) < (kind === 'tall' ? 3.0 : 1.5)) return true;      // the trail
  if (onWater(f, x, z, kind === 'tall' ? 1.0 : kind === 'mid' ? 0.4 : kind === 'flat' ? 0 : 0.1)) return true;
  if (kind !== 'flat' && f.cabin && Math.abs(x - f.cabin[0]) < 3.4 && Math.abs(z - f.cabin[1]) < 2.4) return true;
  // the low camera's lane: right in front of the battle camera only tiny things, so a low look never stares
  // into a drift or a rock
  if (kind !== 'tiny' && kind !== 'flat' && x > -5.2 && x < 7.6) return true;
  if (kind !== 'flat' && (nearLens(x, z) || (x > -11 && x < 12 && z > 2.5))) return true; // and the apron in front of the fight
  if (kind === 'tall') return inView(x, z, 17) || (x > -8 && x < 9 && z > -8.5 && z < 7.5);
  return false;
}

/** a frozen lake on side `sd`: overlapping blobs, a random walk from a start that is free */
function makeLake(f, rnd, sd, big) {
  const st = f.stream;
  const ok = (x, z) => !(x > -5.6 - BLOB_X - 0.3 && x < 6.6 + BLOB_X + 0.3 && z > -5.9 - BLOB_Z - 0.3 && z < 5.6 + BLOB_Z + 0.3) // the fight
    && !(x > -3.0 - BLOB_X && x < 1.3 + BLOB_X)                                                     // Miro's line
    && Math.abs(x - trailX(f.u - z)) > BLOB_X + 2.0                                                 // the trail
    && Math.abs(z) < H - 1.1                                                                        // its own strip
    && !(st && Math.abs(z - st.zc) < BLOB_Z + 1.4 + st.amp)                                         // the stream
    && !f.lakes.some((l) => l.some((b) => Math.abs(b.x - x) < BLOB_X * 3 && Math.abs(b.z - z) < BLOB_Z * 3));
  let cx = 0, cz = 0, found = false;
  for (let t = 0; t < 14 && !found; t++) {
    cx = TRAIL_X + sd * lerp(big ? 9.5 : 12, big ? 24 : 34, rnd()); cz = lerp(-H + 2, H - 2, rnd());
    found = ok(cx, cz);
  }
  if (!found) return;
  const blobs = [{ x: cx, z: cz }];
  const n = big ? 7 + Math.floor(rnd() * 9) : 2 + Math.floor(rnd() * 4);
  for (let t = 0; t < n * 8 && blobs.length < n; t++) {
    const b = blobs[Math.floor(rnd() * blobs.length)];
    const x = b.x + (rnd() - 0.5) * BLOB_X * 2.6, z = b.z + (rnd() - 0.5) * BLOB_Z * 2.6;
    if (!ok(x, z) || blobs.some((o) => Math.hypot((o.x - x) / BLOB_X, (o.z - z) / BLOB_Z) < 0.75)) continue;
    blobs.push({ x, z });
  }
  f.lakes.push(blobs);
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
  const f = { u: idx * CHUNK, stream: null, lakes: [], cabin: null };
  if (rnd() < M.stream) f.stream = { zc: -7.0, amp: lerp(1.5, 5, rnd()), fq: lerp(0.12, 0.26, rnd()), ph: rnd() * TAU, xa: -lerp(16, 46, rnd()), xb: lerp(16, 46, rnd()) };
  if (rnd() < M.lake) {
    const sd = side();
    makeLake(f, rnd, sd, M === MOODS.lake);
    if (M === MOODS.lake && rnd() < 0.55) makeLake(f, rnd, -sd, rnd() < 0.5);
  }
  if (rnd() < 0.18) makeLake(f, rnd, side(), false); // a small pond somewhere

  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4 });
  const rims = new SpriteBatch(s, { depthWrite: false, renderOrder: -3.6 });
  const ice = new SpriteBatch(s, { depthWrite: false, renderOrder: -3.4 });
  const onIce = new SpriteBatch(s, { depthWrite: false, renderOrder: -3.2 }); // crossings, sparkles on the ice
  const props = new SpriteBatch(s);
  const glowIce = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xc8fbff, color: 0x6fe8ff } });
  const glowWarm = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xffe0a8, color: 0xffa040 } });
  const flat = (b, name, x, z, o = {}) => b.add(name, snap(x), o.y ?? 0.01, snap(z), { mode: 'flat', ...o });
  const taken = [];
  const free = (x, z, rr) => !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + rr);
  const blocked = (x, z, kind) => blockedIn(f, x, z, kind);

  // ---- the trail (overlapping tiles follow the bends), prints and sled tracks on it ----
  for (let z = -H; z < H; z += PX * 64 * 0.3) {
    const x = trailX(f.u - z), slope = trailX(f.u - z - 0.5) - trailX(f.u - z + 0.5);
    flat(decals, 'path', x, z, { yaw: Math.PI / 2 + Math.atan2(slope, 1) });
  }
  for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) {
    const z = rz(), x = trailX(f.u - z), slope = trailX(f.u - z - 0.5) - trailX(f.u - z + 0.5);
    if (f.stream && Math.abs(z - f.stream.zc) < 2) continue;
    flat(decals, rnd() < 0.6 ? 'footprints' : 'sled_tracks', x + (rnd() - 0.5) * 0.6, z, { yaw: Math.PI / 2 + Math.atan2(slope, 1), y: 0.011 });
  }

  // ---- frozen lakes: all the rims first, the ice over them (one batch each), sparkles and a shore ----
  for (const lake of f.lakes) {
    for (const b of lake) { flat(rims, 'lake_rim', b.x, b.z + PX); flat(ice, 'lake_ice', b.x, b.z, { y: 0.012 }); flat(glowIce, 'lake_ice', b.x, b.z, { y: 0.013 }); } // glints at night
    for (const b of lake) if (rnd() < 0.5) flat(onIce, rnd() < 0.5 ? 'sparkle_a' : 'sparkle_b', b.x + (rnd() - 0.5) * 2, b.z + (rnd() - 0.5) * 1.2, { y: 0.014 });
    // the shore: drifts, rocks, the odd ice spike or reedy dead pine just off the ice
    for (let t = 0; t < lake.length * 3; t++) {
      const b = one(lake), a = rnd() * TAU, k = lerp(1.15, 1.6, rnd());
      const x = b.x + Math.cos(a) * BLOB_X * k, z = b.z + Math.sin(a) * BLOB_Z * k;
      if (onWater(f, x, z, 0.25)) continue;
      const q = rnd();
      if (q < 0.35) big('drift_a', x, z, 1.2, null, 'low');
      else if (q < 0.6) big(one(['rock_a', 'rock_b']), x, z, 0.6, 'shadow_s', 'mid');
      else if (q < 0.72) spike('ice_spike_b', x, z);
      else if (q < 0.85) big('pine_c', x, z, 0.9, 'shadow', 'tall', { sway: 0.5 });
      else big('drift_b', x, z, 0.7, null, 'tiny');
    }
  }

  // ---- the icy stream across, behind the fight, with its crossings ----
  const st = f.stream;
  if (st) {
    const STEP = PX * 48;
    for (let x = st.xa; x <= st.xb; x += STEP) {
      const z = streamZ(f, x), z2 = streamZ(f, Math.min(st.xb, x + 0.5)) ?? z, z1 = streamZ(f, Math.max(st.xa, x - 0.5)) ?? z;
      flat(ice, 'ice_stream', x, z, { yaw: Math.atan2(-(z2 - z1), 1), y: 0.012 });
      flat(glowIce, 'ice_stream', x, z, { yaw: Math.atan2(-(z2 - z1), 1), y: 0.013 });
    }
    for (const x of [st.xa, st.xb]) { const z = streamZ(f, x); flat(rims, 'ice_pond', x, z, { y: 0.013 }); flat(ice, 'ice_pond', x, z, { y: 0.0135 }); }
    // the trail goes over on an ice bridge or planks, Miro's line on snow-capped stepping stones
    const tx = trailX(f.u - st.zc);
    flat(onIce, rnd() < 0.5 ? 'ice_bridge' : 'plank_bridge', tx, st.zc, { y: 0.016 });
    if (Math.abs(tx + 0.9) > 1.3) flat(onIce, 'ice_stones', -0.9, st.zc, { y: 0.016 });
    // the banks: drifts and rocks, where nothing else stands
    for (let x = st.xa; x <= st.xb; x += lerp(1.6, 3, rnd())) {
      const z = streamZ(f, x) + side() * lerp(1.3, 1.9, rnd());
      if (rnd() < 0.5) big(rnd() < 0.6 ? 'drift_b' : 'rock_b', x, z, 0.6, null, 'tiny');
      else if (rnd() < 0.4) big(rnd() < 0.5 ? 'drift_a' : 'rock_a', x, z, 0.9, rnd() < 0.5 ? null : 'shadow_s', 'mid');
    }
  }

  // ---- placing things: kind decides where it may stand; returns false when it can't ----
  function big(name, x, z, rr, sh, kind, o = {}) {
    if (blocked(x, z, kind) || !free(x, z, rr)) return false;
    props.add(name, x, 0, z, o);
    if (sh) flat(decals, sh, x + 0.12, z + 0.06, { scale: o.shScale || 1 });
    taken.push([x, z, rr]);
    return true;
  }
  function crystal(name, x, z, kind = 'mid') {
    if (!big(name, x, z, 0.5, null, kind)) return false;
    glowIce.add(s.frames[name + '_glow'] ? name + '_glow' : name, x, 0, z + 0.03); // (shard_b has no halo mask: just its glints)
    if (name.startsWith('crystal')) glowIce.add('glow_pool_ice', snap(x), 0.02, snap(z + 0.1), { mode: 'flat' });
    return true;
  }
  function spike(name, x, z) {
    const tall = name === 'ice_spike_a';
    if (!big(name, x, z, tall ? 0.8 : 0.5, 'shadow_s', tall ? 'tall' : 'mid')) return false;
    glowIce.add(name + '_glow', x, 0, z + 0.03);
    if (tall) glowIce.add('glow_pool_ice', snap(x), 0.02, snap(z + 0.12), { mode: 'flat' });
    return true;
  }

  // ---- a cabin off the trail (warm window at night), now and then ----
  if (rnd() < M.cabin) {
    for (let t = 0; t < 12; t++) {
      const x = TRAIL_X + side() * lerp(11, 22, rnd()), z = lerp(-H + 3, H - 3, rnd());
      if (blocked(x, z, 'tall') || onWater(f, x, z, 3)) continue;
      props.add('cabin', x, 0, z);
      flat(decals, 'shadow_l', x + 0.2, z + 0.1, { scale: 1.5 });
      glowWarm.add('cabin_glow', x, 0, z + 0.03);
      glowWarm.add('glow_pool_warm', snap(x - 0.6), 0.02, snap(z + 0.5), { mode: 'flat' });
      taken.push([x, z, 2.8]);
      f.cabin = [x, z];
      // a lantern by the door, a sled, prints to the trail
      const ld = x + 1.9, lz = z + 1.4;
      if (!blocked(ld, lz, 'mid')) { props.add('lantern', ld, 0, lz); glowWarm.add('lantern_glow', ld, 0, lz + 0.03); glowWarm.add('glow_pool_warm', snap(ld), 0.02, snap(lz + 0.15), { mode: 'flat' }); }
      if (rnd() < 0.5 && !blocked(x - 2.6, z + 1.2, 'mid')) props.add('sled', x - 2.6, 0, z + 1.2);
      flat(decals, 'footprints', (x + trailX(f.u - z)) / 2, z + 1.6, { yaw: 0.1 });
      break;
    }
  }

  // ---- pines: in stands, thick along the sides, thinning into the haze; dead trees between ----
  const PINES = [['pine_a', 1.4, 1.2], ['pine_b', 1.15, 1.0], ['pine_c', 0.85, 0.8]];
  const pine = (x, z, k) => {
    const [name, rr, sh] = PINES[k ?? (rnd() < 0.45 ? 0 : rnd() < 0.6 ? 1 : 2)];
    return big(name, x, z, rr, 'shadow', 'tall', { sway: 0.5, shScale: sh });
  };
  const stands = [];
  for (let i = 0, n = 3 + Math.floor(rnd() * 3); i < n; i++) stands.push([TRAIL_X + side() * lerp(10, 44, rnd()), rz(), lerp(3, 7, rnd())]);
  for (let n = 0, tries = 0; n < M.pines && tries < M.pines * 8; tries++) {
    let x, z;
    if (rnd() < 0.55) { const [sx, sz, sr] = one(stands); const a = rnd() * TAU, d = Math.sqrt(rnd()) * sr; x = sx + Math.cos(a) * d; z = sz + Math.sin(a) * d * 0.8; }
    else { x = TRAIL_X + side() * lerp(8.5, 50, rnd() ** 1.25); z = rz(); }
    if (pine(x, z)) n++;
  }
  // ...a belt behind the fight's sides, where the camera never looks through, and a far belt before the cliffs
  for (let n = 0, tries = 0; n < 6 && tries < 60; tries++) if (pine(side() * lerp(8.5, 16, rnd()), lerp(-3, -0.9, rnd()))) n++;
  for (let n = 0, tries = 0; n < 16 && tries < 120; tries++) if (pine(TRAIL_X + side() * lerp(38, 50, rnd()), rz(), rnd() < 0.6 ? 0 : 1)) n++;
  for (let n = 0, tries = 0; n < M.dead && tries < 60; tries++) if (big('dead_tree', TRAIL_X + side() * lerp(8, 36, rnd()), rz(), 0.8, 'shadow', 'tall', { sway: 0.3 })) n++;

  // ---- the far sides: rock walls with pines at their feet; a frozen waterfall or an ice cave in one ----
  for (const sd of [-1, 1]) {
    for (let z = -H + rnd() * 2; z < H + 2; z += lerp(4.5, 7, rnd())) {
      const x = TRAIL_X + sd * lerp(52, 59, rnd()), sc = lerp(1.7, 2.4, rnd());
      props.add(rnd() < 0.55 ? 'cliff_a' : 'cliff_b', x, 0, z, { scale: sc });
      flat(decals, 'shadow_l', x + 0.3, z + 0.4, { scale: sc * 1.4 });
    }
    if (rnd() < 0.16) {
      const x = TRAIL_X + sd * lerp(47, 50, rnd()), z = rz();
      if (rnd() < 0.5) { props.add('waterfall', x, 0, z, { frames: 2, fps: 2, scale: 1.4 }); glowIce.add('waterfall', x, 0, z + 0.04, { frames: 2, fps: 2, scale: 1.4 }); }
      else { props.add('icecave', x, 0, z, { scale: 1.4 }); glowIce.add('icecave_glow', x, 0, z + 0.04, { scale: 1.4 }); }
    }
  }

  // ---- crystals and ice spikes (glow at night), rocks, boulders, logs, drifts ----
  const spread = (lo, hi, p = 1.3) => TRAIL_X + side() * lerp(lo, hi, rnd() ** p);
  for (let n = 0, tries = 0; n < M.crystals && tries < M.crystals * 12; tries++) {
    const x = spread(6, 34), z = rz(), q = rnd();
    if (q < 0.3 ? crystal('crystal_a', x, z, 'big') : q < 0.6 ? crystal('crystal_b', x, z) : q < 0.85 ? crystal('shard_a', x, z, 'low') : crystal('shard_b', x, z, 'tiny')) n++;
  }
  for (let n = 0, tries = 0; n < M.spikes && tries < M.spikes * 12; tries++) if (spike(rnd() < 0.5 ? 'ice_spike_a' : 'ice_spike_b', spread(8, 34), rz())) n++;
  const ROCKS = [['rock_a', 0.6, 'shadow_s'], ['rock_b', 0.4, null], ['boulder', 1.1, 'shadow', 'big'], ['rock_a', 0.6, 'shadow_s']];
  for (let n = 0, tries = 0; n < M.rocks && tries < M.rocks * 12; tries++) {
    const [name, rr, sh, kind] = one(ROCKS);
    if (big(name, spread(5, 44), rz(), rr, sh, kind || 'mid')) n++;
  }
  for (let n = 0, tries = 0; n < M.logs && tries < M.logs * 12; tries++) if (big('log', spread(7, 36), rz(), 1.2, 'shadow', 'mid')) n++;
  for (let n = 0, tries = 0; n < M.drifts && tries < M.drifts * 10; tries++) {
    const q = rnd();
    if (big(q < 0.5 ? 'drift_a' : q < 0.75 ? 'bank' : 'drift_b', spread(5, 46), rz(), q < 0.75 ? 1.4 : 0.7, null, 'low')) n++;
  }

  // ---- by the trail: a cairn or a signpost, now and then flags, a snowman, a little shrine ----
  if (rnd() < 0.45) {
    for (let t = 0; t < 16; t++) {
      const z = rz(), sd = side(), x = trailX(f.u - z) + sd * lerp(2.2, 4.5, rnd());
      if (big(rnd() < 0.55 ? 'cairn' : 'signpost', x, z, 0.6, 'shadow_s', 'big')) break;
    }
  }
  if (rnd() < 0.12) for (let t = 0; t < 10; t++) if (big('flags', spread(9, 22), rz(), 2.4, null, 'tall', { frames: 2, fps: 3 })) break;
  if (rnd() < 0.06) for (let t = 0; t < 10; t++) if (big('snowman', spread(8, 20), rz(), 0.6, 'shadow_s', 'mid')) break;
  if (rnd() < 0.06) {
    for (let t = 0; t < 10; t++) {
      const x = spread(11, 24), z = rz();
      if (!big('shrine', x, z, 1.6, 'shadow', 'tall')) continue;
      glowWarm.add('shrine_glow', x, 0, z + 0.03); glowWarm.add('glow_pool_warm', snap(x), 0.02, snap(z + 0.2), { mode: 'flat' });
      break;
    }
  }

  // ---- tiny things everywhere (the only ones allowed in the camera's lane), and along the trail ----
  for (let n = 0, tries = 0; n < 22 && tries < 200; tries++) {
    const x = lerp(-5.2, 7.6, rnd()), z = rz(), q = rnd();
    if (blocked(x, z, 'tiny')) continue;
    if (q < 0.4) props.add('drift_b', x, 0, z); else if (q < 0.6) props.add('rock_b', x, 0, z); else if (q < 0.75) props.add('shard_b', x, 0, z);
    else flat(decals, rnd() < 0.5 ? 'sparkle_a' : 'sparkle_b', x, z);
    n++;
  }
  for (let n = 0, tries = 0; n < 40 && tries < 200; tries++) {
    const x = spread(1.5, 44, 1.5), z = rz();
    if (blocked(x, z, 'flat')) continue;
    flat(decals, rnd() < 0.5 ? 'sparkle_a' : 'sparkle_b', x, z);
    n++;
  }
  for (let z = -H; z < H; z += 0.7) {
    const tx = trailX(f.u - z);
    for (const sd of [-1, 1]) {
      if (rnd() > 0.45) continue;
      const x = tx + sd * lerp(1.6, 2.8, rnd()), zz = z + (rnd() - 0.5) * 0.4;
      if (blocked(x, zz, 'tiny')) continue;
      const q = rnd();
      if (q < 0.5) props.add('drift_b', x, 0, zz);
      else if (q < 0.7) props.add('rock_b', x, 0, zz);
      else if (q < 0.8) props.add('shard_b', x, 0, zz);
      else if (!blocked(x + sd * 1.2, zz, 'tall') && free(x + sd * 1.2, zz, 0.8)) pine(x + sd * 1.2, zz, 2);
    }
  }

  const g = new THREE.Group();
  for (const b of [decals, rims, ice, onIce, props, glowIce, glowWarm]) if (b.items.length) g.add(b.build());
  return g;
}

// ---- the Frost Wyrm's lair: added to the strip it is fought on ------------------------------------------
// A frozen lake under the wyrm (Miro stands on its snowy shore), an arc of tall ice spikes and crystals behind,
// rock walls and a frozen waterfall closing the back.
function buildLair(s) {
  const rnd = seeded(land.seed ^ 0x3a7e1a);
  const snap = (v) => Math.round(v / PX) * PX;
  const rims = new SpriteBatch(s, { depthWrite: false, renderOrder: -2.8 }); // over whatever water the strip has
  const ice = new SpriteBatch(s, { depthWrite: false, renderOrder: -2.7 });
  const onIce = new SpriteBatch(s, { depthWrite: false, renderOrder: -2.6 });
  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4 });
  const props = new SpriteBatch(s);
  const glowIce = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xc8fbff, color: 0x6fe8ff } });
  const flat = (b, name, x, z, o = {}) => b.add(name, snap(x), o.y ?? 0.02, snap(z), { mode: 'flat', ...o });
  // the lake: a rough ellipse of blobs from just behind the front monsters to well behind the wyrm
  const blobs = [];
  for (let gx = -5; gx <= 7; gx += 2.6) for (let gz = -9.5; gz <= -1.5; gz += 1.7) {
    const u = (gx - 0.8) / 7.2, v = (gz + 5.4) / 4.6;
    if (u * u + v * v > 1) continue;
    blobs.push([gx + (rnd() - 0.5) * 0.8, gz + (rnd() - 0.5) * 0.5]);
  }
  for (const [x, z] of blobs) flat(rims, 'lake_rim', x, z + PX);
  for (const [x, z] of blobs) { flat(ice, 'lake_ice', x, z, { y: 0.022 }); flat(glowIce, 'lake_ice', x, z, { y: 0.023 }); }
  for (let i = 0; i < 6; i++) flat(onIce, rnd() < 0.5 ? 'sparkle_a' : 'sparkle_b', lerp(-4, 6, rnd()), lerp(-8.5, -2.5, rnd()), { y: 0.024 });
  // tall ice spikes in an arc behind the wyrm, crystals in front of them
  const put = (name, x, z, sh = 'shadow_s', o = {}) => { props.add(name, x, 0, z, o); if (sh) flat(decals, sh, x + 0.12, z + 0.06, { y: 0.015 }); };
  for (let i = 0; i < 15; i++) {
    const a = PI * (1.06 + (0.88 * i) / 14), rr = 10.5 + rnd() * 2.5;
    const x = 0.8 + Math.cos(a) * rr * 1.3, z = -3.2 + Math.sin(a) * rr * 0.95;
    const name = i % 3 === 1 ? 'ice_spike_b' : 'ice_spike_a';
    put(name, x, z);
    glowIce.add(name + '_glow', x, 0, z + 0.03);
    if (i % 2 === 0) { const cx = x * 0.82 + 0.15, cz = z * 0.8 - 0.6; put('crystal_a', cx, cz, null); glowIce.add('crystal_a_glow', cx, 0, cz + 0.03); glowIce.add('glow_pool_ice', snap(cx), 0.02, snap(cz + 0.1), { mode: 'flat' }); }
  }
  // the back wall: cliffs, a frozen waterfall in the middle, an ice cave to one side
  for (const [n, x, z, sc] of [['cliff_a', -14, -21, 2.4], ['cliff_b', -5, -23, 2.6], ['cliff_a', 7, -23.5, 2.5], ['cliff_b', 16, -21, 2.3], ['cliff_a', 24, -17, 2.2], ['cliff_b', -23, -17, 2.2]]) put(n, x, z, 'shadow_l', { scale: sc });
  put('waterfall', 1.4, -19.5, null, { frames: 2, fps: 2, scale: 1.6 }); glowIce.add('waterfall', 1.4, 0, -19.46, { frames: 2, fps: 2, scale: 1.6 });
  put('icecave', -10.5, -18, null, { scale: 1.3 }); glowIce.add('icecave_glow', -10.5, 0, -17.96, { scale: 1.3 });
  for (const [n, x, z] of [['boulder', -7.4, -10.2], ['rock_a', 9.6, -9.4], ['drift_a', -7.8, -6.4], ['drift_a', 9.4, -6.8], ['bank', 12.4, -11.6], ['bank', -11.6, -12.4]]) put(n, x, z, n === 'boulder' ? 'shadow' : null);
  const g = new THREE.Group();
  for (const b of [decals, rims, ice, onIce, props, glowIce]) g.add(b.build());
  return g;
}
function bossLair() {
  if (!land.s) { land.lairPending = true; return; } // the art is still loading: as soon as it is there
  if (!land.root?.parent || land.chunks.length <= BEHIND) return;
  land.lair ||= buildLair(land.s);
  land.chunks[BEHIND].add(land.lair); // a walk moves it to the strip that comes in (travel.start)
}
// the wyrm calls for its lair when it is built (its behaviour is untouched)
const wyrmBuild = wyrm.build;
wyrm.build = function (e, ...rest) { try { bossLair(); } catch (err) { console.error(err); } return wyrmBuild.call(this, e, ...rest); };

/** aurora ribbons: a second band just behind the peaks ring, as big in the view as it was in the old fixed arena
 *  (radius 46, 7 repeats), that only shows at night */
function makeAurora(tex) {
  const m = makeHills(tex, { radius: 104, repeats: 7 });
  m.position.y -= 1;
  m.material.color = new THREE.Color(1, 1, 1);
  m.onBeforeRender = () => { m.visible = isNight(); };
  return m;
}

/** light snowfall: a few hundred flakes drifting down on a loop around the fight (cheap: one Points cloud) */
function makeSnowfall() {
  const N = 340;
  const pos = new Float32Array(N * 3);
  const rnd = seeded(91);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = lerp(-26, 26, rnd());
    pos[i * 3 + 1] = lerp(0, 12, rnd());
    pos[i * 3 + 2] = lerp(-26, 14, rnd());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false }));
  let last = performance.now();
  pts.onBeforeRender = () => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const a = g.attributes.position.array;
    for (let i = 0; i < N; i++) {
      a[i * 3 + 1] -= dt * (0.8 + (i % 5) * 0.12);
      a[i * 3] += dt * Math.sin(now * 0.0007 + i) * 0.25;
      if (a[i * 3 + 1] < 0) a[i * 3 + 1] += 12;
    }
    g.attributes.position.needsUpdate = true;
  };
  pts.frustumCulled = false;
  return pts;
}

// ---- a cold blue haze: the fog (whatever src/daytime.js painted) pulled towards an icy blue ----------
const HAZE = 0xc4d8f2, HAZE_K = 0.32;
let fogSet = -1;
const mixHex = (a, b, k) => {
  const ch = (sh) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
function coldHaze(renderer, scene) {
  const fc = scene.fog?.color;
  if (!fc || fc.getHex() === fogSet) return;
  const k = HAZE_K * (1 - DAY.night.value * 0.75); // at night only a hint: the dark stays dark
  fogSet = mixHex(fc.getHex(), HAZE, k);
  fc.setHex(fogSet);
  if (scene.background?.isColor) scene.background.setHex(fogSet);
}

// sky, peaks, aurora, snowfall and the ground stay; the strips come and go
const land = { s: null, root: null, ground: null, chunks: [], seed: 1, bias: [1, 1, 1, 1], next: 0, lair: null };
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
    // the wyrm's lair (built when it was) goes with the strip it will be fought on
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
    loadScenery('snow', ['ground', 'peaks', 'aurora'])
      .then((s) => {
        land.s = s;
        land.ground = makeGround(s.tex.ground, PX * 64 * 56);
        land.ground.onBeforeRender = coldHaze;
        scenery.add(makeSky(null, { radius: 130, bottom: -24 }), makeHills(s.tex.peaks, { radius: 100, repeats: 25 }), land.ground);
        scenery.add(makeSilhouette('l', { y: 5 })); // the Red Rumble, huge on the horizon (docs/rift-plan.md)
        if (s.tex.aurora) scenery.add(makeAurora(s.tex.aurora));
        scenery.add(makeSnowfall());
        resetLand(Math.random() * 2 ** 32);
        if (land.lairPending) { land.lairPending = false; bossLair(); }
      })
      .catch((err) => console.error('snow scenery failed', err));
  }
  group.add(scenery);
}

// =================================================================================================
// ZONE
// =================================================================================================
// Hand-made groups (src/battle.js pickEncounter; the rules are in zones/plains.js above GROUPS).
// night: true groups only come under the aurora, when the wolves hunt. Names: i18n 'grp.snow.<id>'.
const GROUPS = [
  { id: 'snowballFight', tier: 1, ids: ['snowpuff', 'snowpuff'] },            // warm-up
  { id: 'batRoost', tier: 1, ids: ['icebat', 'icebat'] },                     // high up: Slash can't reach, Lunge / Throw / Whirl can
  { id: 'cubPlay', tier: 1, ids: ['snowpuff', 'yeticub'] },                   // a barrage to read
  { id: 'golemWakes', tier: 2, ids: ['golem'], opener: [0] },                 // iced and stomping at once: Cleave staggers and shatters
  { id: 'yetiTwins', tier: 2, ids: ['yeticub', 'yeticub'], vengeful: [0, 1] }, // the twin left behind goes wild
  { id: 'puffPatrol', tier: 2, ids: ['snowpuff', 'icebat', 'snowpuff'] },     // a crowd with one up high
  { id: 'whiteout', tier: 2, ids: ['icebat', 'wolf'], night: true },          // no health bar to read: watch the eyes
  { id: 'frozenFortress', tier: 3, ids: ['icebat', 'snowpuff', 'golem'], guard: 2 }, // the golem shields them: shatter it, or Throw / Whirl past
  { id: 'avalancheCrew', tier: 3, ids: ['yeticub', 'wolf', 'golem'], opener: [2] }, // the stomp comes early while the others hit
  { id: 'batCloud', tier: 3, ids: ['icebat', 'yeticub', 'icebat'] },          // two bats out of reach: Throw / Whirl, or brace a lot
  { id: 'whiteoutPack', tier: 3, ids: ['wolf', 'icebat', 'wolf'], vengeful: [0, 2], night: true }, // hidden wolves that avenge each other
  // ENEMY PASSIVES (src/battle.js): a 4-monster crowd and the new passives
  { id: 'puffSwarm', tier: 2, ids: ['snowpuff', 'icebat', 'snowpuff', 'snowpuff'] }, // a snowball crowd with a bat above
  { id: 'golemNursery', tier: 3, ids: ['yeticub', 'golem', 'yeticub'] },      // the cubs grow while the golem covers them
  { id: 'wyrmAlone', tier: 'boss', ids: ['wyrm'] },
  { id: 'wyrmRoost', tier: 'boss', ids: ['icebat', 'wyrm', 'icebat'] },       // two bats circle the wyrm
];

export default {
  id: 'snow',
  name: 'Snowpeak',
  theme: { grass: 0xdfe9f6, grass2: 0xd2deee, rock: 0x7a8494, tree: 0x2f5a4a, sky: 0xe4f0fb },
  pixelScenery: true, // decorate() brings its own ground, sky, peaks, aurora and the walking land
  decorate,
  fog: [28, 100], // a cold blue haze; the trail still reads far into the distance
  // procedural land: a new one every run, and the hero walks on between fights (src/battle.js)
  newLand: (seed) => resetLand(seed),
  travel,
  battles: 4, // + the boss (battle 5)
  groups: GROUPS,
  boss: 'wyrm',
  enemies: { snowpuff, icebat, yeticub, golem, wolf, wyrm },
};
