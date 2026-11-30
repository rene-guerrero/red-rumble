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
import { PX, loadScenery, SpriteBatch, makeGround, makeSky, makeHills } from './scenery.js';
import { loadSpriteSheet, spriteEnemy, spriteLayer, spriteProp } from './sprite-enemy.js';
import { getDaytime } from '../daytime.js';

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
        const wind = ctx.rand(0.45, 0.75);
        ctx.cue(chest(ctx, 0.8), wind);
        sp.show('idle_1');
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
  name: 'Icicle Bat', hp: 7, atk: 3, radius: 0.5, height: 3.6, boss: false,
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
      id: 'icicleDrop', name: 'Icicle Drop', weight: 2,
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
      id: 'screech', name: 'Screech', weight: 1,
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
  build(e) { spriteEnemy(e, SHEET, 'yeticub', { burst: 0xf2f6ff }).play('idle'); },
  idle(e) {
    e.sprite.play('idle');
    e.body.position.set(0, 0, 0);
    e.body.scale.set(1, 1, 1);
  },
  attacks: [
    {
      id: 'snowballBarrage', name: 'Snowball Barrage', weight: 2,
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
        const res = await ctx.strike({ damage: e.atk + 1, dodge: 0.9, block: 1.2, label: 'Belly Flop' });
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
  id: 'reform', name: 'Reform', weight: 0,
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
  name: 'Whiteout Wolf', hp: 11, atk: 3, radius: 0.8, height: 1.7, boss: false,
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
// ARENA DECORATION – all pixel art (art/snow.px.js -> public/sprites/snow*.png)
// =================================================================================================
const PATH_Z = -8.4;
function blocked(x, z, tall) {
  if (x > -5.2 && x < 6.2 && z > -6.2 && z < 5.6) return true; // the fight
  if (x > -3.8 && x < 2.4 && z >= 3 && z < 14) return true; // title camera -> hero
  if (Math.abs(z - PATH_Z) < 1.0) return true; // the path
  if (!tall) return false;
  if (z > 5) return true;
  if (z > -7 && Math.abs(x - 0.5) < 8.5) return true;
  return false;
}

/** aurora ribbons: a second, higher band that only shows at night */
function makeAurora(tex) {
  const m = makeHills(tex, { radius: 46, repeats: 7 });
  m.position.y += 7.5;
  m.material.color = new THREE.Color(1, 1, 1);
  m.onBeforeRender = () => { m.visible = isNight(); };
  m.userData.tick = true;
  return m;
}

/** light snowfall: a few hundred flakes drifting down on a loop (cheap: one Points cloud) */
function makeSnowfall(s) {
  const N = 260;
  const pos = new Float32Array(N * 3);
  const rnd = seeded(91);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = lerp(-22, 22, rnd());
    pos[i * 3 + 1] = lerp(0, 12, rnd());
    pos[i * 3 + 2] = lerp(-20, 12, rnd());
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

function buildScenery(root, s) {
  const rnd = seeded(5527);
  const snap = (v) => Math.round(v / PX) * PX;
  root.add(makeSky(null, { bottom: -17 }), makeHills(s.tex.peaks, { repeats: 12 }), makeGround(s.tex.ground, PX * 64 * 34));
  if (s.tex.aurora) root.add(makeAurora(s.tex.aurora));
  root.add(makeSnowfall(s));

  const decals = new SpriteBatch(s, { depthWrite: false, renderOrder: -4 });
  const props = new SpriteBatch(s);
  const glowIce = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xc8fbff, color: 0x6fe8ff } });
  const glowWarm = new SpriteBatch(s, { fog: false, depthWrite: false, renderOrder: 1, glow: { key: 0xffe0a8, color: 0xffa040 } });
  const flat = (name, x, z, o) => decals.add(name, snap(x), 0.01, snap(z), { mode: 'flat', ...o });
  const taken = [];
  const free = (x, z, r) => !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + r);

  // ---- the path with sled tracks ----
  const TILE = PX * 64;
  for (let i = -9; i <= 9; i++) flat('path', i * TILE, PATH_Z);
  for (const x of [-10, -3, 5, 12]) flat('sled_tracks', x, PATH_Z + 0.3);

  // ---- landmarks: shrine with lanterns, ice cave, frozen waterfall, prayer flags ----
  const big = (name, x, z, r, o = {}) => {
    if (blocked(x, z, true) || !free(x, z, r)) return false;
    props.add(name, x, 0, z, o);
    flat(r > 1.2 ? 'shadow_l' : r < 0.6 ? 'shadow_s' : 'shadow', x + 0.15, z + 0.08);
    taken.push([x, z, r]);
    return true;
  };
  if (big('shrine', 9.6, -10.6, 1.4)) { glowWarm.add('shrine_glow', 9.6, 0, -10.57); glowWarm.add('glow_pool_warm', snap(9.6), 0.02, snap(-10.4), { mode: 'flat' }); }
  for (const [x, z] of [[7.4, -9.6], [12, -9.4]]) if (big('lantern', x, z, 0.5)) { glowWarm.add('lantern_glow', x, 0, z + 0.03); glowWarm.add('glow_pool_warm', snap(x), 0.02, snap(z + 0.15), { mode: 'flat' }); }
  if (big('icecave', -10.8, -12.6, 2)) glowIce.add('icecave_glow', -10.8, 0, -12.57);
  if (big('waterfall', -3.6, -16.2, 1.6, { frames: 2, fps: 2 })) glowIce.add('waterfall', -3.6, 0, -16.17, { frames: 2, fps: 2 });
  big('flags', 2.4, -13.6, 1.2, { frames: 2, fps: 3 });
  big('snowman', -8.6, 3.4, 0.6);
  big('sled', 8.4, 2.8, 0.7);

  // ---- ice crystals (glow cyan at night) ----
  const crystal = (name, x, z) => {
    if (blocked(x, z, false) || !free(x, z, 0.4)) return;
    props.add(name, x, 0, z);
    glowIce.add(name + '_glow', x, 0, z + 0.03);
    if (name.startsWith('crystal')) glowIce.add('glow_pool_ice', snap(x), 0.02, snap(z + 0.1), { mode: 'flat' });
    taken.push([x, z, 0.4]);
  };
  for (const [n, x, z] of [['crystal_a', -6.6, -3.2], ['crystal_b', 7.2, -4.2], ['shard_a', -6.8, 1.8], ['crystal_a', 6.9, 0.8]]) crystal(n, x, z);
  for (let n = 0, tries = 0; n < 22 && tries < 500; tries++) {
    const a = rnd() * PI * 2, r = 7 + 24 * rnd() ** 1.3;
    crystal(['crystal_a', 'crystal_b', 'shard_a', 'shard_b'][Math.floor(rnd() * 4)], Math.cos(a) * r * 1.2, Math.sin(a) * r - 5);
  }

  // ---- pines, dead trees, rocks, drifts ----
  const TREES = [['pine_a', 1.6], ['pine_b', 1.3], ['pine_c', 1.0], ['dead_tree', 1.0]];
  const tree = (x, z, kind) => {
    const [name, r] = TREES[kind ?? Math.floor(rnd() * TREES.length)];
    return big(name, x, z, r * 0.8, { sway: 0.5 });
  };
  for (const [x, z, k] of [[-10.4, -9.8, 0], [12.6, -6.4, 1], [-13.2, -4.2, 0], [14, 1.6, 2], [-14.6, 1.8, 1], [-6, -15, 0], [7, -15.4, 3]]) tree(x, z, k);
  for (let n = 0, tries = 0; n < 60 && tries < 900; tries++) if (tree(lerp(-42, 42, rnd()), lerp(-36, -12, rnd()))) n++;
  for (let n = 0, tries = 0; n < 24 && tries < 600; tries++) {
    const side = rnd() < 0.5 ? -1 : 1;
    if (tree(side * lerp(10.5, 38, rnd()), lerp(-10, 4.5, rnd()))) n++;
  }
  const SMALL = [['rock_a', 0.6], ['rock_b', 0.4], ['boulder', 1.0], ['drift_a', 0.8], ['drift_b', 0.8], ['bank', 1.1]];
  for (let n = 0, tries = 0; n < 60 && tries < 900; tries++) {
    const [name, r] = SMALL[Math.floor(rnd() * SMALL.length)];
    if (big(name, lerp(-34, 34, rnd()), lerp(-30, 4.8, rnd()), r)) n++;
  }

  // ---- sparkles and footprints in the snow ----
  for (let n = 0, tries = 0; n < 90 && tries < 900; tries++) {
    const x = lerp(-30, 30, rnd()), z = lerp(-26, 10, rnd());
    if (blocked(x, z, false) && rnd() < 0.6) continue;
    flat(rnd() < 0.5 ? 'sparkle_a' : 'sparkle_b', x, z);
    n++;
  }
  for (const [x, z] of [[-7.5, -1], [8, -2.5], [-6.5, 4.6]]) flat('footprints', x, z);

  root.add(decals.build(), props.build(), glowIce.build(), glowWarm.build());
}

let scenery = null; // built once, re-attached on every setupZone
function decorate(group) {
  if (!scenery) {
    scenery = new THREE.Group();
    const root = scenery;
    loadScenery('snow', ['ground', 'peaks', 'path', 'aurora'])
      .then((s) => buildScenery(root, s))
      .catch((err) => console.error('snow scenery failed', err));
  }
  group.add(scenery);
}

// =================================================================================================
// ZONE
// =================================================================================================
const ENCOUNTERS = [
  [['snowpuff', 'snowpuff'], ['snowpuff', 'icebat']],
  [['yeticub'], ['icebat', 'icebat']],
  [['golem'], ['yeticub', 'snowpuff']],
  [['wolf', 'icebat'], ['golem', 'snowpuff']],
  [['wolf', 'yeticub'], ['golem', 'icebat', 'snowpuff']],
  [['golem', 'wolf', 'icebat'], ['yeticub', 'yeticub', 'wolf']],
];

export default {
  id: 'snow',
  name: 'Snowpeak',
  theme: { grass: 0xdfe9f6, grass2: 0xd2deee, rock: 0x7a8494, tree: 0x2f5a4a, sky: 0xe4f0fb },
  pixelScenery: true, // decorate() brings its own ground, sky, peaks and aurora
  decorate,
  battles: 6,
  encounter(n) {
    const row = ENCOUNTERS[Math.max(1, Math.min(ENCOUNTERS.length, n | 0)) - 1];
    const ids = row[Math.floor(Math.random() * row.length)].slice();
    // under the aurora the wolves hunt: a Snowpuff slot may become a Whiteout Wolf
    if (isNight() && n >= 2 && Math.random() < 0.5) {
      const i = ids.findIndex((id) => id === 'snowpuff');
      if (i >= 0) ids[i] = 'wolf';
    }
    return ids;
  },
  boss: 'wyrm',
  enemies: { snowpuff, icebat, yeticub, golem, wolf, wyrm },
};
