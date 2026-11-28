---
name: pixel-art
description: Rules for making pixel-art sprites and pixel UI in code (palettes, outlines, shading, readability, animation frames, 4-direction 2.5D characters, crisp rendering in three.js and CSS). Use before drawing any sprite, sprite sheet, icon or pixel UI element for Red Rumble.
---

# Pixel art for Red Rumble

The game draws its pixel art IN CODE. Sprites are written as character-grid strings plus a palette,
rasterized once into a canvas or texture atlas, and rendered with nearest-neighbour filtering. No image
files are downloaded.

## 1. Authoring format
- One sprite frame = an array of equal-length strings. Each char is a palette key, and `.` is transparent.
- One palette object per character: `{ o: '#2a1a14', h: '#5a3624', H: '#7a4a2e', s: '#f2c39b', ... }`.
- Build frames as **layers** (body, head, hair, scarf, weapon) so they can be recomposed and reused across
  directions and frames. Offsets are applied per frame (e.g. the head bobs 1 px on a walk step).
- Generate the atlas at startup: draw every frame into one canvas (power-of-two size), create a
  `THREE.CanvasTexture` with `magFilter = minFilter = THREE.NearestFilter`, `generateMipmaps = false`
  and `colorSpace = SRGBColorSpace`.

## 2. Size and proportions
- Characters: 32×32 frames work well at the game's camera distance (hero ≈ 2.2 world units tall, so
  1 px ≈ 0.07 u). Keep a 1–2 px margin so attacks and weapons fit, or use wider frames (48×32) for
  attack poses.
- Chibi proportions: head ≈ 40–45% of the height (in pixel art a big head reads well, unlike in 3D),
  short body, 2–3 px wide legs, 2–3 px tall feet.
- Keep the same pixel scale for every character and prop. Never scale a sprite by a non-integer factor
  relative to the others. Bosses get a bigger canvas, not bigger pixels.

## 3. Palette and shading
- 3–4 tones per material: dark/outline, shadow, base, highlight. 16–24 colours total per character.
- **Hue-shift**: shadows lean cooler/purpler and more saturated, highlights warmer/yellower. Do not just
  darken to grey.
- Outline: a dark coloured outline (a very dark version of the adjacent colour, never pure black) around
  the silhouette. Use selective outlining: the inner lines are lighter, or dropped where the shapes already
  contrast.
- Light from the top-left. Put a highlight on the top-left of rounded forms and a shadow on the bottom-right.
- No pillow shading (dark rings around the edge). No banding (parallel staircases of tones). No random
  noise or dithering on small sprites.
- Use anti-aliasing only on the inside of the outline, and sparingly.

## 4. Readability
- Silhouette first: fill it with one colour; it must read instantly (spiky hair, scarf, sword).
- Faces: eyes are 1×2 or 2×2 px dark blocks. A 1 px highlight is optional. Expressions come from the eyes
  and brows (and from the scarf when the mouth is covered).
- Lines should be clean pixel lines: consistent slopes (1:1, 1:2, 2:1), no jaggies (isolated corner
  pixels that break a line), no orphan pixels.
- Test at 1× zoom. If it doesn't read at 1×, simplify.

## 5. Animation
- Frame counts: idle 2–4 (breathing, 1 px bob, scarf flutter); walk 4; run 4–6; attack: anticipation,
  smear or impact, follow-through, recover (3–5); hurt 1–2; happy 2; guard 1; dodge 1–2.
- Hold timings vary: anticipation and impact frames are held longer, in-betweens are short. Store a
  per-frame duration.
- Smears: on fast swings, draw an arc smear (a 2–3 px wide crescent in the weapon's light colour) on the
  impact frame instead of the blade. It sells speed in 1 frame.
- Secondary motion: scarf tails and hair lag 1 frame behind the body.
- Mark the exact impact frame in data so gameplay (`onImpact`) fires on it.

## 6. 4-direction characters in a 3D world (2.5D)
- Directions: **front (S), back (N), side (E)**. W is E mirrored by flipping the UVs or `scale.x = -1`.
  If something is asymmetric (the weapon hand), mirror it deliberately, or draw W separately for attacks.
- Optional 3/4 views (SE, NE) improve the turn but double the work. Start with 3 drawn directions.
- Pick the direction from the angle between the character's facing and the camera:
  `rel = facingYaw - atan2(cam.x - pos.x, cam.z - pos.z)`, normalised to (-π, π].
  |rel| < 45° → front, > 135° → back, otherwise side (sign of rel picks E or W).
- Render as a **billboard** that faces the camera on the Y axis only (cylindrical billboard), so sprites
  stay upright. Anchor at the feet (pivot at the bottom-centre).
- Use `MeshBasicMaterial({ map, transparent: false, alphaTest: 0.5 })`. A hard alpha cut keeps pixels crisp
  and sorts correctly with 3D. Add a blob shadow on the ground under the feet.
- Optional: a tint or flash via `material.color`, or a small custom shader for a white hit-flash
  (mix toward white by uniform).

## 7. Pixel UI (CSS)
- Rounded **squares**, not circles: border-radius 2–4 px or stepped corners via
  `clip-path: polygon(...)` with 2 px steps. Never `border-radius: 50%` or pill shapes.
- Chunky 2–3 px borders in a dark outline colour, plus a 2–3 px bottom "bevel" shadow (box-shadow without
  blur).
- Pixel font: draw text with a bitmap or pixel font (e.g. a local @font-face built from a small pixel font
  embedded as a data URL, or CSS `font-family: monospace` with `-webkit-font-smoothing: none` as a fallback).
  Use integer font sizes that are multiples of the font's design size.
- Icons as small pixel sprites (16×16 or 12×12) drawn on canvases or inline data-URL PNGs generated in
  code. Render them with `image-rendering: pixelated`.
- No blur, no soft gradients, no translucent glassmorphism. Flat colours with 1–2 tone steps.
