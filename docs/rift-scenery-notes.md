# Red Rift scenery — notes for the zone code (from the art pass)

Art: `art/rift.px.js`, build `npm run rift` (`art/build-rift.mjs`), pxl output in `art/out-rift-zone/`. Mock-ups: `art/out-rift-zone/_preview/diorama_day.png`, `diorama_night.png`. Painting for the travel screen: `public/ui/paintings/rift.png` (looked up by zone id, so the zone id must be `rift`).

## Must know
- **Lava is not tinted at night.** Put `lava_pool_a/b`, `lava_stream`, `crack_a/b/c` and `fissure` in a `SpriteBatch` with `tint: new THREE.Color(1,1,1)`.
- **Night tint:** the shared night look is blue and turns the Rift purple. Suggested: scene `0x7a4a5c`, hills/mountain `0x5e3040`, ash clouds `0x4a2630`.
- **Sky:** own sky — `makeSky(tex)` with `rift-sky-day.png` / `rift-sky-night.png`, or these bands fed to the daytime sky (top to horizon). Day: `0x7d5560, 0xa86a5c, 0xcc8656, 0xe6a45c, 0xf2c078`. Night: `0x160812, 0x2a0c1a, 0x481220, 0x6a1a22, 0x8c2a24`.
- **Glow keys:** `0xfff0b0` = white-hot lava (glow colour `0xff8a2a`); `0xff9c8a` = runes and the mountain's eyes (glow colour `0xff3a2a`).
- Outlined props are 2 px bigger than their drawn size; sizes below are atlas sizes.

## Repeating textures and far layers (`public/sprites/`)
| File | Size | Use |
|---|---|---|
| `rift-ground.png` | 64x64 | cracked red rock, wraps; `makeGround` |
| `rift-path.png` | 64x64 | basalt paving, wraps |
| `rift-ridges.png` | 256x80 | far ridges ring, repeats sideways; `makeHills`, hill tint |
| `rift-magma.png`, `rift-magma2.png` | 256x80 | slow magma rivers (2 frames, swap ~1/s), same ring just in front of the ridges, untinted |
| `rift-ash.png` | 256x64 | ash cloud banks, a sky ring like the snow aurora, scroll slowly |
| `rift-mountain.png` | 288x136 | the mountain alone (also `mountain` in the atlas) |
| `rift-sky-day.png`, `rift-sky-night.png` | 16x160 | banded skies in the `daytime.js` layout |
| `rift-silhouette-s/m/l.png` | 20x9, 40x18, 80x36 | red silhouette for the other zones' horizons |

## Atlas `public/sprites/rift.png` + `rift.json`
1154x553, 62 frames, same layout as `snow.json`; load with `loadScenery('rift', ['ground','path','ridges','magma','magma2','ash'])`.

**Props (billboards, anchored at the feet):** `pillar_a` 34x84, `pillar_b` 30x56, `pillar_c` 42x26 (basalt columns); `cliff_a` 112x86, `cliff_b` 82x66 (far-side walls); `ruin_arch` 64x48, `ruin_wall` 54x40, `ruin_head` 48x36, `ruin_column` 52x26 (ruins with runes); `dead_tree_a` 44x62, `dead_tree_b` 30x42, `stump` 18x14; `rock_a` 24x17, `rock_b` 14x10, `boulder` 42x30, `obsidian_a` 28x32, `obsidian_b` 16x18; `vent` 32x17; `steam` 120x46 (4 frames of 30x46, place ~12 px above the vent's feet, slightly in front, ~5 fps); `ash_a` 44x11, `ash_b` 26x8.

**Glow masks (same bottom-centre anchor):** lava key — `pillar_a_glow` 46x90, `pillar_b_glow` 42x62, `pillar_c_glow` 52x31, `boulder_glow` 52x35, `vent_glow` 44x23, `dead_tree_a_glow` 54x67, `stump_glow` 28x19. Rune key — `ruin_arch_glow` 76x54, `ruin_wall_glow` 66x46, `ruin_head_glow` 60x42, `ruin_column_glow` 62x31. Light pools — `glow_pool_lava` 40x16, `glow_pool_red` 34x14, `lava_pool_glow` 64x38. Add `cliff_*` itself to the lava glow batch for its seams.

**Flat decals (mode 'flat'):** `lava_pool_a` 176x26 (4 x 44x26), `lava_pool_b` 104x16 (4 x 26x16), ~3 fps; `crack_a` 192x20 (3 x 64x20), `crack_b` 132x26 (3 x 44x26), `crack_c` 66x12 (3 x 22x12), ~3 fps pulse; `fissure` 180x24 (3 x 60x24) — the crack monsters climb out of; `lava_stream` 256x28 (4 x 64x28, tiles left-right like snow's `ice_stream`, ~2 fps); `basalt_bridge` 30x44, `lava_stones` 22x44; `path` 64x26 (tiles); `scorch` 34x18, `rubble` 24x12, `shadow` 32x14, `shadow_s` 14x7, `shadow_l` 52x18.

**Particles (no outline):** `ember_s` 1x2, `ember_m` 2x2, `ember_l` 3x3 (rising, untinted); `ash_s` 1x2, `ash_m` 2x2 (falling); `pebble` 2x2, `dust` 7x5 (tremors).

**Far background:** `mountain` 288x136 — the sleeping boss; one big billboard far down -z, behind the ridges ring (foot ~26 px below the ridge tops), fog off, hill tint. `mountain_eyes` 288x136 — eye pixels + halo; add to the rune glow batch at night. `silhouette_s/m/l` — same skyline in hazy reds (m and l have two pale eye pixels).
