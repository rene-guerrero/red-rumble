# Red Rift monsters — notes for the monster code (from the art pass)

Art: `art/rift-enemies.px.js`, build `npm run rift-enemies`. Output `public/sprites/rift-enemies.png` + `.json` (9 sprites, 65 frames, 642x500). Previews: `art/out-rift/_preview/re_lineup.png` and per-monster strips (`re_cindermite.png`, `re_hound.png`, `re_worm.png`, `re_sentinel.png`, `re_totem.png`, `re_props.png`, `re_beam.png`).

- Format: the snow-enemies layout, px = 2.2/32, all art faces screen-left.
- `points` is an extra per-frame field (cell pixels); `sp.point()` / `sp.worldPoint()` read it.
- Projectile launch = the `impact` event (one event per anim index).
- Sentinel: screen-right arm in front of the body, screen-left arm behind, every frame.
- Hound dash frames lift the body (gallop); `dash_1` is the clearer frame.

## `cindermite` — cell 34x28, anchor [18,26], pivot [18,17]
Normal set + `hard_*` set (darker, thicker shell, sealed seams).
- `idle` loop: idle_0, idle_1 (360 each)
- `spit`: spit_0, spit_1, idle_0 (340, 160, 180), impact 1 (ember leaves)
- `bash`: bash_0, bash_1, idle_0 (320, 170, 200), impact 1
- `hurt`: hurt (320)
- `idle_hard`, `spit_hard`, `bash_hard`, `hurt_hard`: same with `hard_` frames
- `harden`: idle_1, harden, hard_idle_0 (120, 160, 200), `hard` at 2
- `soften`: hard_hurt, crack, hurt (140, 180, 220), `soft` at 1
- Points: `mouth` on `spit_1`, `hard_spit_1`

## `hound` — cell 68x46, anchor [32,43], pivot [32,27]
- `idle` loop: idle_0, idle_1 (300 each)
- `bite`: bite_0, bite_1, idle_0 (340, 170, 200), impact 1
- `crouch`: idle_1, crouch (120, 300) — holds the crouch (rush wind-up)
- `dash` loop: dash_0, dash_1 (70 each) — while it travels
- `rush`: crouch, dash_0, dash_1, dash_0, skid, idle_0 (300, 60, 60, 60, 220, 180), `go` at 1, impact 4
- `skid`: skid, idle_0 (220, 180), impact 0
- `hurt`: hurt (320)

## `worm` — cell 68x80, anchor [34,69] (middle of the crack), pivot [34,44]
The glowing crack is part of every frame.
- `hidden` loop: hidden_0, hidden_1 (520 each) — crack only
- `tremor`: hidden_1, tremor_0, tremor_1, tremor_0, hidden_0 (120, 110, 110, 110, 200), `tremor` at 1
- `emerge`: hidden_1, emerge_0, emerge_1, idle_0 (140, 160, 140, 220), `shown` at 2
- `erupt`: emerge_0, emerge_1, burst, idle_0 (260, 90, 280, 220), `shown` at 1, impact 2
- `idle` loop: idle_0, idle_1 (460 each)
- `spit`: spit_0, spit_1, idle_0 (380, 180, 220), impact 1 (rock leaves)
- `retreat`: idle_0, retreat, emerge_0, hidden_1 (140, 170, 130, 200), `hidden` at 3
- `hurt`: hurt (340)
- Points: `mouth` on every frame where it's out

## `sentinel` — cell 80x84, anchor [40,81], pivot [40,44]
- `idle` loop: idle_0, idle_1 (520 each)
- `slam`: slam_0, slam_1, idle_0 (420, 220, 240), impact 1
- `charge`: idle_1, charge_0, charge_1, charge_2 (140, 260, 260, 260), `charge` at 1; ends holding charge_2
- `charged` loop: charge_1, charge_2 (130 each) — the stagger window
- `beam`: charge_2, beam, beam, idle_1 (100, 180, 260, 260), impact 1 (start the beam prop)
- `hurt`: hurt (340) — also for a chipped shard / staggered charge
- Points: `core` on all 9 frames

## `totem` — cell 62x68, anchor [30,65], pivot [30,42]
- `idle` loop: idle_0, idle_1, idle_2, idle_1 (260 each) — eyes pulse
- `hum`: idle_2, hum_0, hum_1, hum_0, hum_1, hum_0, hum_1, idle_2 (160, then 90 x6, 200), `hum` at 1, `quake` at 5
- `hum_loop` loop: hum_0, hum_1 (90 each)
- `hurt`: hurt (320)
- `crumble`: hurt, crumble_0..3 (120, 140, 150, 170, 500), `crumbled` at 3; ends on rubble

## Props
| Sprite | Cell | Anchor | Anims |
|---|---|---|---|
| `ember` | 16x9 | [4,4] | `fly` loop 0,1 at 80 ms; flies left |
| `rock` | 13x12 | [6,6] | single frame; spin with `sp.rot` |
| `rubyshard` | 17x9 | [8,4] | `fly` loop 0,1 at 90 ms; points left (towards the hero) |
| `prismbeam` | 96x17 | [89,8] (right end, place on the sentinel's `core`) | `fire`: 0,1,2,1,2,0 at 60,90,80,80,80,70, impact 1; `hold` loop 1,2 at 80 ms; left end cut square to extend |
