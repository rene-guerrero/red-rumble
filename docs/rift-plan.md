# The Red Rift — final zone plan

Fifth and last zone. It replaces the "Ember Volcano — coming soon" placeholder in `src/meta.js`. Unlocked by clearing Snowpeak. Same run shape as the others: 6 battles plus the boss, designed groups (`groups` in the zone file), road choice after battles 1, 3 and 5, and the seller after 2, 4 and 6. Reached from Snowpeak with **ONWARD**.

**Story in one line:** something huge and red is waking up under the world, and every step it takes makes the ground rumble. That's the **Red Rumble**, and this is where it sleeps.

**Feel:** a torn landscape of red rock split by glowing cracks. An ash sky with embers floating up, black basalt pillars, half-sunk ruins, steam vents, rivers of slow magma in the distance. The far background is a single colossal red mountain that turns out to be the boss. By day it's a dusty orange haze; at night the cracks glow brighter and the sky goes deep red.

---

## The new idea it teaches: everything you learned, under pressure

**Tremors.** Every 3rd round the ground shakes:

- The screen and the arena shake, dust falls.
- A **rock fall** happens: a rhythm chain of 2–4 falling rocks aimed at Miro (dodge only).
- During a tremor round the **timing rings wobble** (they jitter a little as they close), so perfects are harder.
- A PERFECT during a tremor round gives **+1 EP**, which rewards keeping your nerve.

Tremors get stronger as the zone goes on: battles 1–2 shake every 4th round, 3–6 every 3rd, and the boss sets its own rhythm.

**Cracks.** Some monsters come out of glowing cracks in the ground (a new entrance kind, like dig/rise). A crack stays open for the fight, and enemies standing on one get +1 ATK.

---

## Enemies (5 + boss)

| # | Name | Look | HP / ATK | Gimmick | Attacks |
|---|---|---|---|---|---|
| 1 | **Lava Slime** | A slime of molten rock (the Plains slime's jelly dome, glowing orange, a wisp of smoke on top); its skin cools into a dark crust with glowing cracks | 9 / 2 | **Cooling crust**: +1 armour each round, a PERFECT hit cracks it off (back to 0) | Ember Spit (dodge), Body Slam (block) |
| 2 | **Magma Hound** | Lean black dog with lava cracks along the back and a fire tail | 12 / 3 | **Scorch**: a blocked bite still sets Miro on fire (burn 1 for 2 turns); only a dodge or a parry avoids it | Lava Bite (block/parry), Flame Rush (dodge, fast) |
| 3 | **Fissure Worm** | Huge basalt-plated worm that lives in the cracks | 15 / 3 | Hides in a crack (can't be targeted); while hidden it **makes a small tremor** each round | Eruption (dodge, it bursts out under you), Rock Spit (block) |
| 4 | **Ruby Sentinel** | Tall golem of red crystal with a cracked core | 22 / 4 | **Guard** in groups. Non-PERFECT hits **chip off shards** that fly back (1 damage to Miro) | Crystal Slam (block), Prism Beam (charge move: Lunge/Iaido/Skewer staggers) |
| 5 | **Rumble Totem** | Stacked stone heads with glowing red eyes, humming | 10 / 0 | **Support**: while alive, tremors come every 2nd round and the others get +25% attack. Kill it first | Quake Hum (no damage; starts a tremor) |

**At night** the cracks glow: Magma Hounds and Fissure Worms show up more often, and burns last a turn longer.

### Designed groups (tiers like the other zones)

| Tier | Group | Monsters | What it asks of you |
|---|---|---|---|
| 1 | Hot Sand | Lava Slime ×2 | Perfects keep their crusts off |
| 1 | Lone Hound | Magma Hound | Dodge or parry, don't block |
| 1 | Crack in the Road | Lava Slime + Fissure Worm | Hit the slime while the worm hides |
| 2 | Hound Pack | Magma Hound ×2 (vengeful) | Wear both down, finish fast |
| 2 | The Hum | Lava Slime, Rumble Totem, Lava Slime | Kill the totem before the tremors pile up |
| 2 | Crystal Wall | Lava Slime ×2, Ruby Sentinel (guard) | Break the guard or go around it (bow / spear / wind slash) |
| 3 | Ring of Fire | Magma Hound, Rumble Totem, Magma Hound | Totem first, then survive the burns |
| 3 | Deep Rumble | Fissure Worm, Rumble Totem, Ruby Sentinel (guard) | The hardest normal fight |
| 3 | Night Furnace (night) | Magma Hound, Fissure Worm, Magma Hound | Burns and eruptions |
| boss | The Red Rumble | boss alone | — |

---

## Boss: **The Red Rumble**

The far-background mountain of the zone. When the fight starts, it **stands up**: a colossal red titan of cracked rock and molten seams, too big for the arena, so only its head, chest and two huge fists are in frame (drawn in layers like the other bosses: body, head, left fist, right fist). Two glowing eyes; when it roars, light pours out of every crack.

**Phase 1 — Waking (100–66%)**
- **Stomp:** a shockwave rolls across the arena; jump it (dodge) at the right time.
- **Fist Slam:** one fist comes down on Miro (block or dodge). The fist stays planted for a turn and can be hit for bonus damage (it's a separate target).
- **Rock Fall:** the zone's tremor, at full strength (4 rocks).

**Phase 2 — Breaking the world (66–33%)**
- The arena cracks: one of Miro's spots becomes lava for 2 turns (a "don't stand here" warning; he steps aside automatically, but dodging gets harder).
- **Double Slam:** both fists, one after the other (block the first, dodge the second).
- **Summon:** calls up 2 Lava Slimes or a Rumble Totem out of the cracks.

**Phase 3 — Red Rage (33–0%)**
- It turns bright red, every crack glows, and the screen shakes the whole time (light, pixel-snapped).
- All its attacks are faster, and the timing rings wobble every round.
- **Earthsplitter:** a long charged move (charge bar). Stagger it with a heavy hit (Cleave, Overhead, Iaido, Skewer, Aimed Shot) or take a huge hit.

**When it falls:** it slowly sinks back into the ground, the cracks close, the rumbling stops, and silence. Then the **ending**:
- A short scene: Miro walks home, the sky clears.
- Back in the house: no more rumbles. A sunrise in the window, the cat asleep.
- "THE END", short credits, and the run counts as a **win**.
- (Later: difficulty levels unlock here.)

---

## The rumble that comes before (foreshadowing)

**In the house (title screen):**
- Every 40–90 seconds, a **rumble**:
  - a low rumbling sound;
  - a small pixel-snapped camera shake (2–3 px, ~1 s);
  - dust and tiny pebbles fall from the ceiling beams;
  - the lantern swings;
  - pots and jars on the shelves jiggle;
  - the cat's ears go flat and it wakes for a second;
  - the fire flickers lower.
- It gets **stronger and more frequent with progress** (the number of zones cleared): barely noticeable after the Plains, strong after Snowpeak.
- After the Red Rumble is beaten, the rumbles stop for good (the house is calm, with an optional sunrise variant of the window).

**In the zones:**
- Now and then, while walking between fights, a short tremor: the screen shakes, birds or bats fly off, monsters in the distance run away.
- A **red silhouette on the far horizon** in every zone's far background layer: tiny in the Plains, bigger in the Forest and Desert, huge in Snowpeak. In the Rift it's the mountain itself.

---

## Red Rift power-ups (offered only in the Rift)

| Name | Rarity | Effect |
|---|---|---|
| **Steady Boots** | common | Tremors no longer make the rings wobble |
| **Cooling Salve** | common | Burns on you last 1 turn less |
| **Seismic Strike** | rare | A PERFECT during a tremor round hits every enemy for half damage |
| **Molten Core** | epic | Your burns never go out, and you take no fire damage |

Optional relic: **Rumble Stone** (tags: perfect / EP): every tremor gives +1 EP.

---

## Balance (do it alongside)

The run felt easy after the Forest. Before tuning the boss, fix the economy:
- Perfect pay: +1 gold per 2 perfects, up to +3 (was +1 each, up to +5).
- Interest: 1 per 10 gold, up to 3 (was 1 per 5, up to 5).
- Prices: +30% per zone (was +15%), and rerolls get pricier each time.
- A late gold sink: a costly epic item in every shop from zone 3 on.
- Log gold and turns per fight (dev only) to check where it breaks.

---

## Run structure: always start in the Plains

No zone selection anymore. NEW RUN only picks the weapon, and every run is the full journey: Plains → Forest → Desert → Snowpeak → Red Rift. Clearing a zone no longer "unlocks" it as a starting point; it only pushes the journey further (and unlocks weapons and pool items as today).

- **Run length:** 5 zones × 7 fights = 35 fights, which is too long for a phone session. Shorten each zone to **5 fights** (4 battles + the boss): road choice after battle 1 and 3, the seller after battle 2 and 4. 25 fights per full run, about 25–35 minutes, and CONTINUE already saves mid-run.
- The designed groups keep their tiers (tier 1 = battle 1–2, tier 2 = battle 3, tier 3 = battle 4).
- The zone list on NEW RUN goes away; the title shows how far your best run got (e.g. "Best: Snowpeak").

---

## Who does what

| Step | Who | What |
|---|---|---|
| 1 | Fable + Opus | **House rumble**: dust/pebble particles, lantern swing, shelf jiggle, cat reaction, camera shake, sound, frequency by progress |
| 2 | Fable | **Zone art**: ground, path, cracks (glowing), basalt pillars, ruins, vents, magma rivers, ash sky, the mountain silhouette; the red silhouette layer for the other 4 zones |
| 3 | Opus | **Zone code**: procedural walking land (like the other zones), tremor mechanic, crack entrance, night rules, zone power-ups |
| 4 | Fable | **5 monsters**: sprites + animations (idle, attacks, hurt), in a `rift-enemies` sheet |
| 5 | Opus | **Monster code**: attacks, gimmicks, designed groups |
| 6 | Fable | **The boss**: layered sprite (body, head, 2 fists), wake-up animation, 3 phases, rage colours, props (rocks, shockwave, lava spots) |
| 7 | Opus | **Boss code**: 3 phases, fists as targets, Earthsplitter charge, summons, ending scene |
| 8 | Opus | **Economy fix** + logging, and the **run structure**: always start in the Plains, no zone pick, 5 fights per zone |
| 9 | me | Hook everything together, test full runs, balance |

Steps 1, 2, 4, 6 and 8 can run in parallel; 3, 5 and 7 follow their art.
