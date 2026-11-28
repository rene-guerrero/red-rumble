// Minimal contract-conformant zone used only as a fallback while src/zones/ is empty.
const slimeBuild = (color) => (e, { THREE, toonMat, addFace }) => {
  const r = e.radius;
  const m = toonMat(color, { emissive: 0 });
  e.mats.push(m);
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), m);
  s.scale.set(r, r * 0.8, r);
  s.position.y = r * 0.8;
  e.body.add(s);
  const face = new THREE.Group();
  face.position.y = r * 0.9;
  face.scale.setScalar(r);
  addFace(face, { y: 0.1, z: 0.95, size: 0.26, spread: 0.36 });
  e.body.add(face);
};
const slimeIdle = (e) => {
  const s = 1 + Math.sin(e.t * 4) * 0.05;
  e.body.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
};

const bodySlam = {
  id: 'slam', name: 'Body Slam', weight: 2,
  run: async (ctx) => {
    const { e } = ctx;
    const H = ctx.heroHome.clone();
    ctx.hint('DODGE!');
    await ctx.hop(e.home.clone().lerp(H, 0.45), 0.4, 0.8);
    await ctx.wait(ctx.rand(0, 0.4));
    const dur = ctx.rand(0.5, 0.8);
    ctx.cue(H.clone().setY(1), dur);
    await ctx.hop(H.clone().lerp(e.home, 0.2), dur, 2.5);
    await ctx.strike({ damage: e.atk, dodge: 1.3, block: 0.5 });
    await ctx.goHome();
  },
};
const spit = {
  id: 'spit', name: 'Goo Spit', weight: 1,
  run: async (ctx) => {
    const { e, THREE } = ctx;
    ctx.hint('BLOCK!');
    await ctx.wait(ctx.rand(0.3, 0.7));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshBasicMaterial({ color: 0x8dff6a }));
    const from = e.root.position.clone().setY(0.8);
    const to = ctx.heroHome.clone().setY(1).lerp(from, 0.12);
    ctx.scene.add(ball);
    const dur = ctx.rand(0.5, 0.8);
    ctx.cue(to, dur);
    await ctx.tween(dur, (k) => ball.position.lerpVectors(from, to, k));
    const r = await ctx.strike({ damage: e.atk, dodge: 0.7, block: 1.4 });
    if (r === 'parry') await ctx.tween(0.25, (k) => ball.position.lerpVectors(to, from, k));
    ctx.scene.remove(ball);
  },
};
const megaSlam = {
  id: 'mega', name: 'Mega Slam', weight: 1, charge: true,
  chargeUp: async (ctx) => {
    ctx.hint('⚠ Charging! Stagger it with Cleave');
    await ctx.tween(0.8, (k) => ctx.e.body.scale.set(1 + k * 0.2, 1 - k * 0.25, 1 + k * 0.2));
  },
  chargeCancel: async (ctx) => { ctx.e.body.scale.set(1, 1, 1); },
  run: async (ctx) => {
    const { e } = ctx;
    ctx.hint('BRACE!');
    const H = ctx.heroHome.clone();
    ctx.cue(H.clone().setY(1), 0.9);
    await ctx.hop(H.clone().lerp(e.home, 0.2), 0.9, 4);
    ctx.shake(0.5);
    await ctx.strike({ damage: Math.round(e.atk * 1.8), dodge: 0, block: 0 });
    await ctx.goHome(0.6);
  },
};

export default {
  id: 'plains',
  name: 'Plains (stub)',
  theme: { grass: 0x7bd36a, grass2: 0x6cc45c, rock: 0xb8b0a6, tree: 0x3d9b4a, sky: 0x7ec8f0 },
  battles: 4,
  encounter: (n) => (n === 1 ? ['slime'] : n === 2 ? ['slime', 'spitter'] : ['slime', 'spitter', 'slime']),
  boss: 'king',
  enemies: {
    slime: { name: 'Slime', hp: 10, atk: 3, radius: 0.75, height: 1.3, build: slimeBuild(0x5fd35a), idle: slimeIdle, attacks: [bodySlam] },
    spitter: { name: 'Spitter', hp: 8, atk: 3, radius: 0.6, height: 1.1, build: slimeBuild(0x3fb8ff), idle: slimeIdle, attacks: [spit] },
    king: { name: 'King Slime', hp: 60, atk: 5, radius: 1.8, height: 3.2, boss: true, build: slimeBuild(0x3fbf4a), idle: slimeIdle, attacks: [bodySlam, megaSlam] },
  },
};
