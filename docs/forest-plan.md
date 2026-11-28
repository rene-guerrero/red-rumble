# Whisper Forest — zone plan

Second zone. Unlocked by clearing the Plains. Beating its boss unlocks the **Bow**. Same run shape as the Plains: 6 battles and a boss, with a path choice after battles 1, 3 and 5 and power-ups after 2, 4 and 6.

**Feel:** deeper, darker and a bit mysterious, but still cosy. Tall trees close in, light comes down in shafts, mushrooms glow. The Forest is where **time of day matters**: some monsters change with night and day.

**New idea it teaches:** *read the tell*. Plains enemies are honest. Forest enemies feint, hide and punish the wrong defence. One monster's spikes punish blocking, one owl fakes its dive, and one armoured stump needs Lunge.

---

## Enemies (5 + boss)

| # | Name | Look | HP / ATK | Gimmick | Attacks |
|---|---|---|---|---|---|
| 1 | **Puffcap** | Squat mushroom, spotted cap (Plains code already exists, in `forest-draft.js`) | 11 / 3 | Healer: soothes allies, so kill it first | Spore Puff (dodge), Cap Bonk (block), Soothing Spores (heals an ally) |
| 2 | **Thornling** | Small spiky bramble ball with a single eye in the thorns | 7 / 2 | **Spiky:** blocking its attacks hurts you (thorns), so dodge | Spine Volley (3 quick needles, dodge only), Roll Prick (block = take 1) |
| 3 | **Nightwing** | Big-eyed owl, feathers in dusk colours | 8 / 3 | **Feints:** its dive sometimes pulls up and comes in a beat later. **Stronger at night** (+1 ATK, faster) | Feint Dive (fake then real), Talon Rake (2 hits) |
| 4 | **Stumpkin** | Living tree stump, mossy, bark armour, little twig arms | 16 / 3 | **Armour 2:** Lunge pierces it. Slow and heavy | Root Snare (roots burst under you: dodge only, telegraphed with a glow), Bark Slam (charge move: Cleave staggers it) |
| 5 | **Wisp** | Floating blue flame with tiny eyes | 6 / 2 | **Elusive:** "good" presses only graze it (half damage). It wants perfects. **Night only** (see below) | Flicker (teleports, then strikes from the other side), Pop (explodes when killed: dodge) |

**Day/night swap:** at night, Wisps join the encounter pool and Nightwings get stronger. By day, the pool leans on Thornlings and Stumpkins. The player's real clock (or the Time of day setting) decides.

### Boss: **The Antlered Warden**
A huge forest-spirit stag with moss on its back and branching antlers full of glowing runes and tiny birds' nests, standing as tall as King Gustmill. Drawn in layers like Gustmill: body, antlers (they glow and grow), head, front legs.

- **Antler Sweep:** 2-hit combo (block, then dodge).
- **Moonbeam:** a beam of light from the sky. Can't be blocked; dodge it, and a perfect dodge gives +2 EP.
- **Stampede:** charge move. It paws the ground for a turn; Cleave staggers it.
- **Call of the Grove:** summons 2 Puffcaps or Thornlings.
- **Phase 2 (50% HP), Wildfire:** the runes catch fire and the antlers burn. Attacks leave **burn** (1 damage per turn for 2 turns), Moonbeam becomes two beams, and the summons become Wisps.
- When the Warden falls, its summons poof, the same rule as the Plains boss.

### Encounters

| Battle | Options |
|---|---|
| 1 | Thornling + Puffcap · Thornling ×2 |
| 2 | Stumpkin · Nightwing + Thornling |
| 3 | Puffcap + Nightwing + Thornling · Stumpkin + Thornling |
| 4 | Stumpkin + Puffcap · Nightwing ×2 + Puffcap |
| 5 | Stumpkin + Nightwing + Thornling · Puffcap + Stumpkin + Nightwing |
| 6 | Stumpkin ×2 + Puffcap · Nightwing + Stumpkin + Thornling |
| Boss | Antlered Warden |

At night one slot per battle can become a **Wisp**.

---

## Forest power-ups (added to the pool while in the Forest)

| Name | Rarity | Effect |
|---|---|---|
| **Mushroom Snack** | common | Heal 3 HP at the start of every battle |
| **Forager** | common | +1 gold per kill |
| **Sap Shield** | rare | The first hit you take each battle is fully blocked |
| **Owl Eyes** | rare | Timing windows 25% wider at night |
| **Bramble Skin** | rare | Enemies take 1 damage whenever they hit you |
| **Wild Heart** | epic | While below half HP, your attacks deal +50% |

Hot Streak (the streak cap upgrade) also shows up here.

## Forest relics (elite fights and events)

| Name | Effect |
|---|---|
| **Acorn Charm** | Start every battle with a ×2 streak |
| **Moon Moth** | At night your crits deal ×2.5 instead of ×2 |
| **Bark Plate** | The first hit each battle deals 2 less damage |
| **Wisp Lantern** | Perfect presses also burn the enemy |

## Forest events (Mystery path)

1. **Fairy Ring:** a circle of glowing mushrooms. *Step in:* random, either full heal or a "Fairy Curse" (−3 max HP, but timing windows +10%). *Walk around.*
2. **Hermit's Hut:** an old hermit trades. *Give up your last power-up* for a random relic. *Decline.*
3. **Wounded Deer:** *Bandage it (−10 gold)*, and it returns later as a blessing: +4 max HP. *Leave it.*
4. **Mushroom Patch:** *Eat one:* a random +6 HP, −4 HP, or +2 EP and a streak of ×2. *Leave them.*

The Plains events (Shrine, Traveller, Chest) can also appear, at a lower chance.

---

## Scenery
- Tall pines and big round oaks forming a canopy at the back, with light shafts (dithered diagonal bands).
- Mid-ground: ferns, fallen mossy logs, glowing mushrooms, stumps, berry bushes, a small stream with a log bridge, mossy rocks.
- Ground: a darker mossy grass tile with leaf litter and a dirt path.
- Sky: mostly hidden by canopy, peeking through. It follows the time-of-day system. At night the mushrooms glow and fireflies are everywhere.
- Palette: deeper greens, teal shadows, warm amber light, with mushroom accents in red and violet.

## Art list (for Fable)
1. **Enemies** (one 3/4 front view facing screen-left, like the Plains set): Puffcap, Thornling, Nightwing, Stumpkin, Wisp, each with idle, attack wind-up and strike frames, and hurt.
2. **Boss:** the Antlered Warden in layers (body, head, antlers normal and burning, front legs), with Moonbeam, burn effect and debris props.
3. **Scenery:** pines, oaks, ferns, logs, mushrooms (glow versions), stumps, bushes, rocks, stream pieces, light shafts, ground tile, canopy band.
4. **Event art** (48×48): fairy ring, hermit's hut, wounded deer, mushroom patch.
5. **Icons:** zone icon refresh if needed, 6 power-up icons, 4 relic icons.

## Code plan (after the art)
- `src/zones/forest.js` built on `sprite-enemy.js`, with `ENCOUNTERS`, a day/night pool and the boss phases.
- New mechanics in `battle.js`:
  - thorns-on-block per attack (`strike` gets `thorns: n`);
  - an "elusive" flag (good presses graze);
  - burn on hero hits (boss phase 2);
  - zone-specific upgrade, relic and event pools (`zone.upgrades`, `zone.relics`, `zone.events`).
- `meta.js`: Forest no longer "soon"; the Bow stays `ready: false` until its moveset exists.
