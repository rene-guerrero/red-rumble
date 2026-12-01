# THE RED RUMBLE — notes for the boss code (from the art pass)

Art: `art/boss-rumble.px.js`, build `npm run rumble` (`art/build-rumble.mjs`, own atlas packer). Output `public/sprites/rumble.png` (1392x1226, 104 frames) + `rumble.json`, plus `public/sprites/rumble-mountain.png` (dormant titan assembled). Previews in `art/out-rumble/_preview/` (`rumble_assembled.png`, `rumble_wake.png`, `rumble_moves.png`, `rumble_death.png`, `rumble_faces.png`, contact sheets).

## Must know
- Scale: hero scale (bodyPx 32 = 2.2 units), `facing: "front"`. ~150 px ground to crown, 216 px across the shoulders.
- Draw order `["body","head","fistL","fistR"]`.
- Fists are complete objects (forearm out of the ground + rubble), no joint to the body: a planted fist works as its own target.
- Fist depth: body points `fistL`/`fistR` are on the body's ground line; place the fists ~10 px lower on screen (in front of the body).
- Head joins the chest without a seam (neck outline removed below the pivot).
- Death: `head_death_2/3` are pre-cut at the ground row to match `body_death_2/3`; keep the death anims in sync via `sequences.death`.
- Rage (phase 3) is a full alternate frame set: `sets: { normal, rage }` per layer, rage frames `<layer>_rg_<pose>`, rage anims suffixed `_p3`.
- Dormant matches the far mountain in `art/rift.px.js` in palette and composition but not pixel-identically; the scenery can use `rumble-mountain.png` for an exact match.
- `sequences` is a new json key for multi-layer moves: `[{ layer, anim, at ms }]` (the existing loader ignores it; read it from `meta.raw`).

## Layers
| Layer | Cell | Anchor / pivot | Attach | Points per frame |
|---|---|---|---|---|
| body | 216x136 | anchor [108,126] (ground under chest) | — | `neck`, `chest` (molten core), `shoulderL`, `shoulderR` (crags; rock-fall spawn), `fistL` [24,126], `fistR` [191,126], `top` |
| head | 76x104 | pivot [38,80] (skull base) | body `neck` | `eyeL`, `eyeR`, `mouth`, `crown` |
| fistL | 116x140 | anchor [64,130] | body `fistL` | `hit` (centre), `top`, `ground` (landing point) |
| fistR | 116x140 | anchor [51,130] | body `fistR` | `hit`, `top`, `ground` |

Examples: `body_idle_0` neck [108,56], chest [108,76]; `head_idle_0` eyes [26,52]/[50,52], mouth [38,65]; `head_roar_1` mouth [38,68]; `fistL_planted` hit [64,108], top [64,81]; `fistL_raise` hit [64,30].

## Frames
- body normal (15): dormant, wake_0..2, idle_0/1, stomp_0/1, roar, glow, hurt, death_0..3
- body rage (10): rg_idle_0/1, rg_stomp_0/1, rg_roar, rg_glow, rg_hurt, rg_charge_0/1, rg_release
- head normal (13): dormant, wake_0..2, idle_0/1, roar_0/1, hurt, death_0..3
- head rage (8): rg_idle_0/1, rg_roar_0/1, rg_hurt, rg_charge_0/1, rg_release
- each fist normal (11): dormant, wake, rest_0/1, lift, raise, slam, planted, planted_hit, death_0/1
- each fist rage (9): rg_rest_0/1, rg_lift, rg_raise, rg_slam, rg_planted, rg_planted_hit, rg_charge_0/1

## Anims (frames, ms, events) — `_p3` versions ~0.75x time, same events
Body: `dormant` loop · `wake` 5 [700,520,460,460,360] ev 1 `rumble`, 2+3 `rocks` · `idle` [800,800] loop, `idle_p3` [420,420] · `stomp` 4 [160,480,260,260] impact 2 (shockwave) · `roar` 4 [200,520,480,260] · `summon` 5 [200,360,160,420,240] ev 3 `summon` · `hurt` [320] · `charge_p3` 2 [140,140] loop (earthsplitter wind-up) · `release_p3` 4 [120,200,360,300] impact 1 · `death` 4 [520,700,700,800] ev 0 `rumble`, 3 `closed`.
Head: `head_dormant` · `head_wake` 5 (body ms) ev 3 `ignite` · `head_idle`/`head_idle_p3` · `head_roar` 6 [120,120,480,480,120,220] ev 2 `roar` · `head_hurt` · `head_charge_p3` loop · `head_release_p3` 4 · `head_death` 4 (body ms).
Fists (`fistL_` / `fistR_`): `dormant` · `wake` 5 / `death` 4 (body ms) · `rest` [800,800] loop · `raise` 3 [140,200,520] ev 2 `up` (ends held high) · `slam` 3 [160,90,420] impact 2 (ends planted) · `planted` loop · `planted_hit` 2 [220,160] · `lift` 3 [200,280,240] ev 1 `free` · `fistslam` 5 [140,200,560,90,420] `up` at 2, impact 4 · `charge_p3` loop [140,140] · `release_p3` 4 [120,200,360,300] impact 2.
Props anims: `shock` 4 loop, `lava` 2 loop [260,260], `crack_open` 3, `crack_close` 3, `dust` 3.
Sequences: `wake`, `death`, `roar`, `roar_p3`, `doubleSlam` (fistL 0, fistR 520 ms), `doubleSlam_p3` (0 / 390), `earthsplitterCharge`, `earthsplitterRelease`.

## Props (size, anchor)
Rocks `rock_l` 26x23, `rock_m` 18x16, `rock_s` 12x11 (centre) · debris `debris_0..3` 6–9 px (centre) · shockwave `shock_0..2` 56x34 rolls left, anchor [28,31] · lava spot `lava_0/1` 52x20 flat floor ellipse (centre) · floor cracks `crack_0..2` 64x18 hairline/ember/wide (centre) · dust `dust_0..2` (bottom centre).

Glow palette: molten `#fff6c0`, `#ffc640`, `#ff7d1e`, `#dc3c16`; eyes `#fff2b0` / `#ffa51e`.
