# Red Rumble – shared contracts

The battle engine (`src/battle.js`) is written against these two contracts, as are
the hero (`src/character.js`) and the zone files (`src/zones/*.js`). Change them only together.

World layout (battle): hero home `(-0.9, 0, 3.0)`; enemy slots near `z ≈ -1 … -3.2`,
`x ≈ -2 … 3`; boss slot `(0.8, 0, -3.2)`. Camera sits at about `(1.6, 8.6, 15.5)` looking at
`(0.1, -1.6, -0.6)`, in portrait. The bottom ~35% of the screen is covered by UI. Units: the hero is
about 2.1 tall and about 0.6 in footprint radius.

---------------------------------------------------------------------------------------------------
## 1. Hero (`src/character.js`)

```js
import { Hero, toonMat, toonGradient, blobShadow, EXPRESSIONS } from './character.js';
const hero = new Hero();
scene.add(hero.root);           // root sits on the ground, the hero faces local +Z
hero.update(dt, move01);        // 0 = idle, 0..1 = walk→run cycle
hero.setExpression(name, hold?) // neutral, happy, angry, determined, surprised, sad, hurt
hero.setWeapon(id)              // 'sword' | 'axe' | 'bow' | 'katana' | 'spear' | null
hero.attack(kind, localTarget, onImpact) // returns true if started
    // kind: 'slash'    – quick slash, alternating forehand/backhand on each call (~0.3 s total)
    //       'thrust'   – forward stab
    //       'overhead' – heavy two-handed cleave (use after setCharge)
    //       'spin'     – 360° whirl that hits all around
    // onImpact() fires once, at blade contact. localTarget is a point in root-local space (may be null).
hero.setCharge(k01)             // charge-up pose for heavy attacks (0 = none … 1 = fully wound up, trembling)
hero.guard(on)                  // hold a block pose (weapon raised across the body) until guard(false)
hero.parry()                    // quick deflect flick (~0.25 s), then back to the previous pose
hero.dodge(dir)                 // quick sidestep/hop, dir = -1 left / +1 right (local); body offset only, root does not move (~0.4 s)
hero.hurt()                     // flinch + flash
hero.celebrate(seconds)
hero.lookAt(vec2 | null)
hero.talking = bool
hero.height                     // number, approx top of head
```
`RedBall` stays exported as an alias of `Hero`, and `punch()` stays as an alias of a slash, so the old
real-time prototype keeps loading.

---------------------------------------------------------------------------------------------------
## 2. Zones (`src/zones/<id>.js`)

```js
export default {
  id: 'plains',
  name: 'Plains',
  theme: { grass: 0x7bd36a, grass2: 0x6cc45c, rock: 0xb8b0a6, tree: 0x3d9b4a, sky: 0x7ec8f0 },
  decorate(group, kit),        // optional: add cheap decorative props to the arena (outside r≈5 around the fight area)
  battles: 6,                  // normal battles before the zone boss
  groups: [{ id, tier, ids, guard?, vengeful?, opener?, night? }], // hand-made fights (see zones/plains.js GROUPS):
                               // tier 1 = battles 1-2, 2 = 3-4, 3 = 5-6, 'boss' (ids include the boss); name: i18n 'grp.<zone>.<id>'
  encounter(n),                // fallback when there are no groups: n = 1..battles → array of enemy type ids (1–3)
  boss: 'typeId',
  enemies: { [typeId]: EnemyDef },
};
```

### EnemyDef
```js
{
  name: 'Slime',
  hp: 10, atk: 3,             // base values; the engine scales them by battle depth
  radius: 0.75, height: 1.3,  // collision/HUD sizing (height = top of the head, for the HP bar)
  boss: false,
  armor: 0,                   // optional flat damage reduction
  build(e, kit),              // add meshes to e.body (a THREE.Group). Push every toon material you want
                              // to flash on hit into e.mats (the engine sets emissive on them).
  idle(e, dt),                // idle animation, called every frame while !e.busy (e.t = running time)
  attacks: [AttackDef, ...],
  chooseAttack(e, ctx),       // optional: return an AttackDef (default: weighted random)
  fast: false,                // DISTANCE (bow runs): true = from afar it dashes all the way in and attacks the same turn
  rooted: false,              // DISTANCE (bow: 0-2, spear: 0-1): true = never at a distance (totems, crack-bound worms, stand-ins)
}
```
Distance (only on bow runs, src/battle.js "DISTANCE"): every normal monster has `e.dist` 0..2 (bosses and
rooted ones `null`); `e.slot` is its arena place, `e.home` that place pushed back per step. A far monster
spends its turn walking one step closer instead of attacking, unless the picked attack is `ranged`.
`kit` = `{ THREE, toonMat, blobShadow, addFace(group, opts) }`.

Shiny monsters (engine-only, nothing to do in a zone file): about 1 in 40 normal monsters spawns shiny.
The engine recolours it through its sprites (`sp.hue` + `sp.tint` on `e.sprite` and every `e.layers` sprite,
see sprite-enemy.js), so build() must create its sprites synchronously. Fields: `e.shiny` (ability:
'gilded' | 'mirror' | 'swift' | 'lucky'), `e.shinyRounds`, `e.shinyLook`. It flees after 3 rounds.

### AttackDef
```js
{
  id: 'bodySlam', name: 'Body Slam',
  weight: 1,
  charge: false,          // true = telegraphed big move: on the enemy's first turn the engine calls
                          // chargeUp(ctx) and shows ⚠. On its NEXT turn it runs run(ctx), unless the
                          // player staggered it (Cleave) in between, in which case chargeCancel(ctx) runs.
  chargeUp: async (ctx) => {}, chargeCancel: async (ctx) => {},
  ranged: false,          // DISTANCE: true = used from any distance (spits, beams, breath, spells, teleports)
  run: async (ctx) => {},
}
```

### ctx, given to run / chargeUp / chooseAttack
```js
ctx.e                 // this enemy (fields: root, body, home, hp, maxHp, atk, radius, height, mats, t, busy, data:{})
ctx.THREE, ctx.scene, ctx.fx           // fx.burst(pos, color, n, speed), fx.ring(pos, r, color, life), fx.damageNumber(pos, h, text, cls)
ctx.heroHome          // Vector3 (where the hero stands)
ctx.heroPos()         // current hero root position (Vector3 copy)
ctx.enemies()         // alive enemies
ctx.wait(s), ctx.tween(dur, k => {}), ctx.nextFrame(), ctx.rand(a, b), ctx.now()
ctx.hop(to, dur, height)       // arc e.root to `to` with squash/stretch
ctx.moveTo(to, dur)            // slide e.root to `to` (ease-out)
ctx.goHome(dur = 0.5)          // hop back to e.home
ctx.hint(text)                 // big hint text, e.g. 'DODGE!', 'BLOCK!', 'BRACE!'
ctx.cue(worldPos, dur, color?) // timing ring that closes exactly `dur` seconds from now. Start it so it
                               // closes at the moment you call strike().
ctx.strike({ damage, dodge = 1, block = 1, parry = true, label })
      // Call EXACTLY at the moment of impact. The engine judges the player's DODGE/BLOCK press since the
      // attack (or the previous strike) began, applies damage and the hero's reaction, and resolves to
      // 'parry' | 'perfectDodge' | 'dodge' | 'block' | 'hit'.
      // dodge/block are window multipliers: 1 = normal, 1.5 = easy, 0.5 = hard, 0 = impossible.
      // dodge:0, block:0 = unavoidable (use it for charge attacks).
      // parry:false = it can be blocked but never parried. On 'parry' the engine has already dealt
      // riposte damage to ctx.e (you can animate a recoil, or a reflect for projectiles).
ctx.shake(amount), ctx.sfx(name)   // sfx names: see src/audio.js (punch, crit, slimeHop, charge, shoot, reflect, slam, ...)
ctx.summon(typeId)             // spawn a minion of this zone into a free slot (returns the enemy or null)
ctx.healEnemy(e, n)
```
Rules:
- The engine sets `e.busy = true` before an attack and `false` after. Your `run` should bring
  the enemy back to `e.home` (for example with `ctx.goHome()`).
- Keep everything cheap: shared geometries, no per-frame allocations in `idle`.
- Several `strike()` calls in one attack make a combo. Each one is judged separately.
