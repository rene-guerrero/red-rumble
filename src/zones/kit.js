// Shared helpers for zone files (models + attack scripting). Zone-agnostic: no engine imports.
import * as THREE from 'three';

// ---- shared geometries (never dispose) ---------------------------------------------------------
export const GEO = {
  sphere: new THREE.SphereGeometry(1, 18, 12),
  ball: new THREE.SphereGeometry(1, 10, 8),
  dome: new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  gem: new THREE.IcosahedronGeometry(1, 0),
  cone: new THREE.ConeGeometry(1, 1, 8),
  spike: new THREE.ConeGeometry(1, 1, 4),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  torus: new THREE.TorusGeometry(1, 0.16, 6, 16),
};

// ---- shared unlit materials (not flashed on hit) -----------------------------------------------
export const INK = new THREE.MeshBasicMaterial({ color: 0x151515 });
export const GLOSS = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false });
export const BLUSH = new THREE.MeshBasicMaterial({ color: 0xff8fa3 });

// ---- model building ----------------------------------------------------------------------------
/** mesh with scale s (number | [x,y,z]), position p, rotation r, added to parent */
export function part(parent, geo, mat, s, p, r) {
  const m = new THREE.Mesh(geo, mat);
  if (typeof s === 'number') m.scale.setScalar(s);
  else if (s) m.scale.set(s[0], s[1], s[2]);
  if (p) m.position.set(p[0], p[1], p[2]);
  if (r) m.rotation.set(r[0], r[1], r[2]);
  parent.add(m);
  return m;
}

export function pivot(parent, p, r) {
  const g = new THREE.Group();
  if (p) g.position.set(p[0], p[1], p[2]);
  if (r) g.rotation.set(r[0], r[1], r[2]);
  parent.add(g);
  return g;
}

/** returns mat(color, extra): a toon material registered in e.mats for the engine's hit flash */
export function matFactory(e, kit) {
  if (!e.data) e.data = {};
  if (!e.mats) e.mats = [];
  return (color, extra) => {
    const m = kit.toonMat(color, { emissive: 0x000000, ...extra });
    e.mats.push(m);
    return m;
  };
}

/** two pink cheeks at (±x, y, z) */
export function cheeks(parent, x, y, z, s = 0.1) {
  for (const side of [-1, 1]) part(parent, GEO.ball, BLUSH, [s, s * 0.6, s * 0.4], [side * x, y, z], [0, side * 0.5, 0]);
}

// ---- easing ------------------------------------------------------------------------------------
export const ease = {
  in: (k) => k * k * k,
  out: (k) => 1 - (1 - k) ** 3,
  inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2),
  back: (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2, // overshoots, ends at 1
};
export const lerp = (a, b, k) => a + (b - a) * k;

// ---- pose helpers ------------------------------------------------------------------------------
/** volume-preserving squash (s < 1) / stretch (s > 1) of e.body */
export function squash(e, s) {
  const w = 1 / Math.sqrt(s);
  e.body.scale.set(w, s, w);
}

/** reset the body transform after a scripted attack */
export function settle(e) {
  e.body.position.set(0, 0, 0);
  e.body.rotation.set(0, 0, 0);
  e.body.scale.set(1, 1, 1);
}

// ---- positions ---------------------------------------------------------------------------------
/**
 * ground point `gap` units from the hero where a monster strikes him: always on his screen-RIGHT and a little
 * towards the camera (FRONT_DIR), whatever slot it came from, so the attacker is never hidden behind him or pushed
 * off the left edge of the screen. A negative gap is the same line past him (dashing through, to his left).
 */
export const FRONT_DIR = new THREE.Vector3(1, 0, 0.22).normalize();
const FRONT_BODY = 0.55; // side by side, the gaps count from his flank (half his width), not his centre
export function front(ctx, gap) {
  const h = ctx.heroHome;
  const s = gap < 0 ? gap * 0.85 - FRONT_BODY : gap * 0.85 + FRONT_BODY;
  return new THREE.Vector3(h.x + FRONT_DIR.x * s, 0, h.z + FRONT_DIR.z * s);
}

/** hero chest (good cue / projectile target) */
export function chest(ctx, y = 1.0) {
  const p = ctx.heroPos();
  p.y = y;
  return p;
}

// ---- motion ------------------------------------------------------------------------------------
/** ctx.tween that also runs the enemy's per-frame `data.tick` (wings, sails…) while it is busy */
export function anim(ctx, dur, fn) {
  const e = ctx.e;
  return ctx.tween(dur, (k) => {
    if (e.data.tick) e.data.tick(e);
    if (fn) fn(k);
  });
}

/** move e.root to `to` in `dur` with an easing function */
const GALLOP = 6.5; // units/s: as GALLOP in src/battle.js (the battle's gait)
export function rootTo(ctx, to, dur, fn = ease.out, each) {
  const e = ctx.e;
  const from = e.root.position.clone();
  if (e.inPlace) to = from; // a ranged attack from afar (bow distance): it stays on its spot
  // a monster with a run anim that runs over the ground (its sprite idle: the battle's gait plays its run) goes at a
  // readable gallop at most; an attack that plays its own anim on the way (a lunge, a rush) keeps its timing
  const sp = e.sprite;
  if (sp?.def?.anims?.run && ['idle', 'walk', 'run'].includes(sp.anim) && !e.high && Math.abs(to.y || 0) < 0.01) dur = Math.max(dur, from.distanceTo(to) / GALLOP / (e.tempo || 1));
  return anim(ctx, dur, (k) => {
    e.root.position.lerpVectors(from, to, fn(k));
    if (each) each(k);
  });
}

/** small backwards stagger after being parried */
export async function recoil(ctx, gap = 2.6) {
  const e = ctx.e;
  const to = front(ctx, Math.max(gap, e.radius + 1.6));
  const from = e.root.position.clone();
  await anim(ctx, 0.32, (k) => {
    e.root.position.lerpVectors(from, to, ease.out(k));
    e.root.position.y = Math.sin(k * Math.PI) * 0.5;
    e.body.rotation.x = -0.5 * Math.sin(k * Math.PI);
  });
  e.root.position.y = 0;
  e.body.rotation.x = 0;
}

/**
 * Fly `mesh` from `from` to `to`, call strike() on arrival and play the reaction
 * (parry = reflected back into the shooter). Resolves to the strike result.
 * opts: { dur, arc, spin, strike, color (THREE.Color), cue = true, cueColor }
 */
export async function fire(ctx, mesh, from, to, opts) {
  const { arc = 0, spin = 0, strike, color, cue = true, cueColor } = opts;
  const e = ctx.e;
  // fired from afar (a bow run's distance, e.inPlace): the shot flies the whole real way, so it takes longer
  // (and its ring with it), up to x1.8
  const dur = e.inPlace ? opts.dur * Math.min(1.8, Math.max(1, from.distanceTo(to) / 6)) : opts.dur;
  mesh.position.copy(from);
  ctx.scene.add(mesh);
  if (cue) ctx.cue(to, dur, cueColor);
  await anim(ctx, dur, (k) => {
    mesh.position.lerpVectors(from, to, k);
    mesh.position.y += Math.sin(k * Math.PI) * arc;
    if (spin) mesh.rotation.x = k * spin;
  });
  const res = await ctx.strike(strike);
  const p0 = mesh.position.clone();
  if (res === 'parry') {
    ctx.sfx('reflect');
    const back = e.root.position.clone();
    back.y = e.body.position.y > 0.5 ? e.body.position.y : e.height * 0.45;
    await anim(ctx, Math.min(0.3, dur * 0.6), (k) => {
      mesh.position.lerpVectors(p0, back, k);
      mesh.rotation.x -= 0.5;
    });
    ctx.fx.burst(back, color, 10, 5);
    ctx.scene.remove(mesh);
    await anim(ctx, 0.3, (k) => {
      e.body.rotation.x = -0.45 * Math.sin(k * Math.PI);
    });
    e.body.rotation.x = 0;
  } else if (res === 'block') {
    // bounces off the guard, up and away
    await anim(ctx, 0.3, (k) => {
      mesh.position.set(p0.x + k * 0.9, p0.y + Math.sin(k * Math.PI) * 0.9 - k * 0.6, p0.z + k * 0.5);
      mesh.rotation.x += 0.4;
    });
    ctx.scene.remove(mesh);
  } else if (res === 'hit') {
    ctx.fx.burst(p0, color, 8, 4);
    ctx.scene.remove(mesh);
  } else {
    // dodged: keeps flying past the hero
    const dir = to.clone().sub(from).setY(0).normalize();
    await anim(ctx, 0.25, (k) => {
      mesh.position.set(p0.x + dir.x * k * 3, Math.max(0.1, p0.y - k * 0.8), p0.z + dir.z * k * 3);
      mesh.rotation.x += 0.4;
    });
    ctx.scene.remove(mesh);
  }
  return res;
}

/** weighted random pick from a list of AttackDefs (one with minBattle waits for the zone's battle n: ctx.battle()) */
export function pick(ctx, list) {
  const n = ctx.battle ? ctx.battle() : Infinity;
  list = list.filter((a) => !(a.minBattle > n));
  if (!list.length) return null;
  let total = 0;
  for (const a of list) total += a.weight ?? 1;
  let r = ctx.rand(0, total);
  for (const a of list) {
    r -= a.weight ?? 1;
    if (r <= 0) return a;
  }
  return list[list.length - 1];
}

/** tiny deterministic RNG for decoration layouts */
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
