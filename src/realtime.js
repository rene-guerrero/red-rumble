import * as THREE from 'three';
import { RedBall, toonMat } from './character.js';
import { World } from './world.js';
import { FX } from './fx.js';
import { Input } from './input.js';
import { Slime, Spiker, Shooter, KingSlime } from './enemies.js';
import { UPGRADES, rollChoices, baseStats } from './upgrades.js';

const $ = (id) => document.getElementById(id);
const app = $('app');

// ---------------------------------------------------------------------------
// Renderer / scene
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
app.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7ec8f0);
scene.fog = new THREE.Fog(0x7ec8f0, 28, 55);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 120);
const CAM_OFFSET = new THREE.Vector3(0, 17, 11);
const TITLE_OFFSET = new THREE.Vector3(0, 3.2, 8.5);

scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8a6a, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.0);
sun.position.set(5, 12, 7);
scene.add(sun);

const world = new World(scene);
const fx = new FX(scene, camera, $('numbers'));
const input = new Input(app, $('dash-btn'));

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------
const hero = new RedBall();
scene.add(hero.root);

const game = {
  scene, world, fx,
  state: 'title',
  room: 0,
  enemies: [],
  projectiles: [],
  pickups: [],
  spawnQueue: [],
  pendingSpawns: [],
  spawnTimer: 0,
  stateTimer: 0,
  shake: 0,
  boss: null,
  kills: 0,
  player: null,
  addEnemy(e) { this.enemies.push(e); },
  spawnProjectile,
  onEnemyKilled,
  bossSlam,
};

function newPlayer() {
  return {
    pos: new THREE.Vector3(0, 0, 0),
    stats: baseStats(),
    levels: {},
    hp: 5,
    facing: 0,
    attackTimer: 0,
    dashTimer: 0,
    dashing: 0,
    dashDir: new THREE.Vector3(0, 0, 1),
    invuln: 0,
    punchCount: 0,
    vampCounter: 0,
    orbitAngle: 0,
  };
}
game.player = newPlayer();

// orbiting gloves
const orbitGloves = [];
const orbitMat = toonMat(0xffd23f);
function syncOrbitGloves() {
  const n = game.player.stats.orbit;
  while (orbitGloves.length < n) {
    const g = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), orbitMat);
    g.scale.set(1, 0.9, 1.15);
    scene.add(g);
    orbitGloves.push(g);
  }
  while (orbitGloves.length > n) scene.remove(orbitGloves.pop());
}

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------
const isBossRoom = (n) => n % 5 === 0;

function startRun() {
  for (const e of game.enemies) scene.remove(e.root);
  for (const p of game.projectiles) scene.remove(p.mesh);
  for (const p of game.pickups) scene.remove(p.mesh);
  game.enemies = [];
  game.projectiles = [];
  game.pickups = [];
  game.kills = 0;
  game.room = 0;
  game.player = newPlayer();
  game.player.hp = game.player.stats.maxHp;
  syncOrbitGloves();
  fx.clear();
  hero.reach = game.player.stats.range;
  hero.setExpression('determined');
  $('title').classList.remove('show');
  $('gameover').classList.remove('show');
  $('dash-btn').style.display = 'flex';
  input.enabled = true;
  nextRoom();
}

function nextRoom() {
  game.room++;
  const n = game.room;
  const boss = isBossRoom(n);
  world.newRoom(n, boss);
  scene.background.setHex(world.sky);
  scene.fog.color.setHex(world.sky);
  game.player.pos.set(0, 0, 3);
  game.state = 'play';
  game.spawnQueue = [];
  game.pendingSpawns = [];
  game.boss = null;
  const lvl = 1 + (n - 1) * 0.16;
  if (boss) {
    game.spawnQueue.push((x, z) => new KingSlime(game, x, z, lvl * 0.8 + (n / 5 - 1) * 0.4));
    for (let i = 0; i < 2; i++) game.spawnQueue.push((x, z) => new Slime(game, x, z, lvl));
    toast(`BOSS ROOM`);
  } else {
    const total = 4 + Math.floor(n * 1.7);
    for (let i = 0; i < total; i++) {
      const r = Math.random();
      let make;
      if (n >= 3 && r < 0.25) make = (x, z) => new Shooter(game, x, z, lvl);
      else if (n >= 2 && r < 0.55) make = (x, z) => new Spiker(game, x, z, lvl);
      else make = (x, z) => new Slime(game, x, z, lvl);
      game.spawnQueue.push(make);
    }
    toast(`ROOM ${n}`);
  }
  game.maxAlive = boss ? 3 : Math.min(3 + Math.floor(n * 0.8), 10);
  game.spawnTimer = 0.8;
  updateHud();
}

function updateSpawning(dt) {
  game.spawnTimer -= dt;
  const alive = game.enemies.filter((e) => !e.dead).length + game.pendingSpawns.length;
  if (game.spawnQueue.length && game.spawnTimer <= 0 && alive < game.maxAlive) {
    game.spawnTimer = 0.45 + Math.random() * 0.5;
    const make = game.spawnQueue.shift();
    const p = world.randomFreePoint(game.player.pos, 6);
    fx.spawnMarker(p, 0.8);
    game.pendingSpawns.push({ make, p, t: 0.8 });
  }
  for (let i = game.pendingSpawns.length - 1; i >= 0; i--) {
    const s = game.pendingSpawns[i];
    s.t -= dt;
    if (s.t <= 0) {
      const e = s.make(s.p.x, s.p.z);
      game.addEnemy(e);
      if (e.isBoss) game.boss = e;
      game.pendingSpawns.splice(i, 1);
    }
  }
  if (!game.spawnQueue.length && !game.pendingSpawns.length && !game.enemies.some((e) => !e.dead)) {
    roomCleared();
  }
}

function roomCleared() {
  game.state = 'cleared';
  game.stateTimer = 1.8;
  hero.celebrate(1.6);
  toast(isBossRoom(game.room) ? 'BOSS DOWN!' : 'CLEAR!');
  for (const p of game.projectiles) scene.remove(p.mesh);
  game.projectiles = [];
  if (isBossRoom(game.room)) {
    game.player.hp = Math.min(game.player.stats.maxHp, game.player.hp + 2);
    updateHud();
  }
}

function showChoices() {
  game.state = 'choice';
  input.reset();
  const choices = rollChoices(game.player.levels);
  const cards = $('cards');
  cards.innerHTML = '';
  for (const u of choices) {
    const lvl = game.player.levels[u.id] || 0;
    const b = document.createElement('button');
    b.className = `card ${u.rarity}`;
    b.innerHTML = `<div class="icon">${u.icon}</div><div>
      ${u.rarity !== 'common' ? `<div class="tag">${u.rarity}</div>` : ''}
      <div class="name">${u.name}</div><div class="desc">${u.desc(lvl)}</div>
      <div class="lvl">${lvl ? `level ${lvl} → ${lvl + 1}` : 'new'}</div></div>`;
    b.onclick = () => pickUpgrade(u);
    cards.appendChild(b);
  }
  $('choice').classList.add('show');
}

function pickUpgrade(u) {
  const p = game.player;
  p.levels[u.id] = (p.levels[u.id] || 0) + 1;
  u.apply(p.stats, p);
  hero.reach = p.stats.range;
  syncOrbitGloves();
  $('choice').classList.remove('show');
  hero.setExpression('happy', 0.8);
  nextRoom();
}

function gameOver() {
  game.state = 'dead';
  game.stateTimer = 1.4;
  hero.setExpression('sad');
  input.enabled = false;
  input.reset();
  $('dash-btn').style.display = 'none';
}

function showGameOver() {
  const p = game.player;
  const ups = Object.entries(p.levels)
    .map(([id, l]) => {
      const u = UPGRADES.find((x) => x.id === id);
      return `${u.icon}${l > 1 ? '×' + l : ''}`;
    })
    .join(' ');
  $('final-stats').innerHTML = `Reached <b>room ${game.room}</b><br>${game.kills} knockouts<br>${ups || 'no power-ups'}`;
  $('gameover').classList.add('show');
  game.state = 'over';
}

// ---------------------------------------------------------------------------
// Combat
// ---------------------------------------------------------------------------
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

function nearestEnemy(maxDist) {
  let best = null, bd = Infinity;
  for (const e of game.enemies) {
    if (e.dead || e.spawnT < 0.6) continue;
    const d = e.pos.distanceTo(game.player.pos) - e.radius;
    if (d < maxDist && d < bd) { bd = d; best = e; }
  }
  return best;
}

function tryAttack() {
  const p = game.player;
  if (p.attackTimer > 0 || p.dashing > 0) return;
  const target = nearestEnemy(p.stats.range);
  if (!target) return;
  p.attackTimer = p.stats.attackCooldown;
  doPunch(target);
  if (Math.random() < p.stats.doublePunch) {
    setTimeout(() => { if (!target.dead && game.state === 'play') doPunch(target, true); }, 120);
  }
}

function doPunch(target, bonus = false) {
  const p = game.player;
  hero.root.updateMatrixWorld();
  _v.set(target.pos.x, Math.min(1.2, target.radius + 0.4), target.pos.z);
  const local = hero.root.worldToLocal(_v.clone());
  hero.punch(local, () => {
    if (target.dead) return;
    const reach = target.pos.distanceTo(p.pos) - target.radius;
    if (reach > p.stats.range + 0.8) return; // whiff
    p.punchCount++;
    let dmg = p.stats.damage * (0.9 + Math.random() * 0.2);
    let crit = Math.random() < p.stats.crit;
    if (crit) dmg *= 2;
    if (p.stats.megaPunch && p.punchCount % 5 === 0) {
      dmg *= 2 + 2 * p.stats.megaPunch;
      crit = true;
      game.shake = Math.max(game.shake, 0.3);
    }
    const knock = _w.subVectors(target.pos, p.pos).setY(0).normalize().multiplyScalar(p.stats.knockback * (crit ? 1.6 : 1));
    target.takeDamage(Math.round(dmg), { crit, knock: knock.clone() });
    if (p.stats.burn) {
      target.burnTimer = 3;
      target.burnDps = p.stats.damage * 0.35 * p.stats.burn;
    }
    const hitPos = target.pos.clone().setY(target.radius);
    fx.burst(hitPos, new THREE.Color(1, 1, 0.7), crit ? 10 : 5, 5);
    if (p.stats.shockwave) {
      const r = 1.6 + 0.5 * p.stats.shockwave;
      fx.ring(target.pos, r, 0xffd23f, 0.3);
      for (const e of game.enemies) {
        if (e === target || e.dead) continue;
        if (e.pos.distanceTo(target.pos) < r + e.radius) {
          const k = _w.subVectors(e.pos, target.pos).setY(0).normalize().multiplyScalar(p.stats.knockback);
          e.takeDamage(Math.round(dmg * (0.3 + 0.15 * p.stats.shockwave)), { knock: k.clone() });
        }
      }
    }
    game.shake = Math.max(game.shake, crit ? 0.18 : 0.08);
  });
}

function onEnemyKilled(e) {
  game.kills++;
  const p = game.player;
  if (p.stats.lifesteal) {
    p.vampCounter++;
    const need = Math.max(4, 12 - p.stats.lifesteal * 3);
    if (p.vampCounter >= need) {
      p.vampCounter = 0;
      healPlayer(1);
    }
  }
  const drops = e.isBoss ? 2 : Math.random() < 0.07 ? 1 : 0;
  for (let i = 0; i < drops; i++) spawnHeart(e.pos.x + (Math.random() - 0.5) * 2, e.pos.z + (Math.random() - 0.5) * 2);
  if (e === game.boss) {
    game.shake = 0.5;
    // knock out the remaining minions too
    for (const o of game.enemies) if (!o.dead) o.die();
    game.spawnQueue = [];
  }
}

function healPlayer(n) {
  const p = game.player;
  if (p.hp >= p.stats.maxHp) return;
  p.hp = Math.min(p.stats.maxHp, p.hp + n);
  fx.damageNumber(p.pos, 2.6, '+' + n + '❤', 'heal');
  updateHud();
}

function damagePlayer(n = 1) {
  const p = game.player;
  if (p.invuln > 0 || p.dashing > 0 || game.state !== 'play') return false;
  p.hp -= n;
  p.invuln = 1.0;
  hero.hurt();
  game.shake = 0.35;
  fx.damageNumber(p.pos, 2.6, '-' + n, 'player');
  updateHud();
  if (p.hp <= 0) gameOver();
  return true;
}

const heartGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.1, -0.35, -0.55, -0.1, -0.5, 0.15);
  s.bezierCurveTo(-0.45, 0.45, -0.1, 0.45, 0, 0.25);
  s.bezierCurveTo(0.1, 0.45, 0.45, 0.45, 0.5, 0.15);
  s.bezierCurveTo(0.55, -0.1, 0.1, -0.35, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
  g.center();
  return g;
})();
const heartMat = toonMat(0xff3b5c);

function spawnHeart(x, z) {
  const mesh = new THREE.Mesh(heartGeo, heartMat);
  mesh.scale.setScalar(0.8);
  scene.add(mesh);
  const pos = new THREE.Vector3(x, 0, z);
  world.confine(pos, 0.5);
  game.pickups.push({ mesh, pos, t: Math.random() * 6 });
}

const projGeo = new THREE.SphereGeometry(0.28, 12, 8);
const projMat = new THREE.MeshBasicMaterial({ color: 0xff8a1f });
function spawnProjectile(pos, vel) {
  const mesh = new THREE.Mesh(projGeo, projMat);
  mesh.position.copy(pos);
  scene.add(mesh);
  game.projectiles.push({ mesh, vel, life: 4 });
}

function bossSlam(pos, radius) {
  fx.ring(pos, radius, 0x6bff6b, 0.45);
  fx.burst(pos.clone().setY(0.3), new THREE.Color(0.4, 0.9, 0.3), 20, 9);
  game.shake = 0.5;
  if (game.player.pos.distanceTo(pos) < radius) damagePlayer(1);
}

// ---------------------------------------------------------------------------
// Update
// ---------------------------------------------------------------------------
function updatePlayer(dt) {
  const p = game.player;
  const s = p.stats;
  const mv = input.read();
  const moving = Math.hypot(mv.x, mv.y);
  p.attackTimer -= dt;
  p.dashTimer -= dt;
  p.invuln -= dt;

  if (input.consumeDash() && p.dashTimer <= 0 && game.state === 'play') {
    p.dashTimer = s.dashCooldown;
    p.dashing = 0.22;
    if (moving > 0) p.dashDir.set(mv.x, 0, mv.y).normalize();
    else p.dashDir.set(Math.sin(p.facing), 0, Math.cos(p.facing));
    fx.ring(p.pos, 1.4, 0xffffff, 0.25, 0.6);
    for (const e of game.enemies) e.dashHitCd = 0;
  }

  if (p.dashing > 0) {
    p.dashing -= dt;
    p.pos.addScaledVector(p.dashDir, 19 * dt);
    if (Math.random() < 0.7) fx.burst(p.pos.clone().setY(0.6), new THREE.Color(1, 0.6, 0.6), 1, 1.5);
    if (s.dashDamage) {
      for (const e of game.enemies) {
        if (e.dead || e.dashHitCd > 0) continue;
        if (e.pos.distanceTo(p.pos) < e.radius + 1.2) {
          e.dashHitCd = 0.5;
          e.takeDamage(Math.round(s.damage * (1 + 0.6 * s.dashDamage)), { knock: p.dashDir.clone().multiplyScalar(s.knockback * 1.5) });
        }
      }
    }
  } else if (game.state === 'play' || game.state === 'cleared') {
    p.pos.x += mv.x * s.speed * dt;
    p.pos.z += mv.y * s.speed * dt;
  }
  world.confine(p.pos, 0.9);

  // facing: toward attack target if fighting, else movement direction
  const target = game.state === 'play' ? nearestEnemy(s.range + 1.5) : null;
  let want = p.facing;
  if (target) want = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
  else if (moving > 0) want = Math.atan2(mv.x, mv.y);
  else if (game.state === 'cleared') want = 0;
  let d = want - p.facing;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  p.facing += d * (1 - Math.exp(-14 * dt));

  hero.root.position.copy(p.pos);
  hero.root.rotation.y = p.facing;
  hero.root.visible = !(p.invuln > 0 && p.dashing <= 0 && Math.sin(p.invuln * 40) > 0.3);
  hero.update(dt, p.dashing > 0 ? 1 : moving);

  if (game.state === 'play') tryAttack();

  // orbiting gloves
  if (orbitGloves.length) {
    p.orbitAngle += dt * 3.2;
    orbitGloves.forEach((g, i) => {
      const a = p.orbitAngle + (i / orbitGloves.length) * Math.PI * 2;
      g.position.set(p.pos.x + Math.sin(a) * 2.3, 1 + Math.sin(a * 2) * 0.15, p.pos.z + Math.cos(a) * 2.3);
      g.rotation.y = a + Math.PI / 2;
      for (const e of game.enemies) {
        if (e.dead) continue;
        e.orbitCd = (e.orbitCd || 0) - dt / orbitGloves.length;
        if (e.orbitCd <= 0 && Math.hypot(e.pos.x - g.position.x, e.pos.z - g.position.z) < e.radius + 0.4) {
          e.orbitCd = 0.45;
          const k = _w.subVectors(e.pos, p.pos).setY(0).normalize().multiplyScalar(s.knockback * 0.7);
          e.takeDamage(Math.round(s.damage * 0.6), { knock: k.clone() });
        }
      }
    });
  }
}

function updateEnemies(dt) {
  const p = game.player;
  for (let i = game.enemies.length - 1; i >= 0; i--) {
    const e = game.enemies[i];
    if (!e.update(dt)) {
      scene.remove(e.root);
      game.enemies.splice(i, 1);
      continue;
    }
    if (e.dead) continue;
    // separation
    for (let j = i - 1; j >= 0; j--) {
      const o = game.enemies[j];
      if (o.dead) continue;
      const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z;
      const d = Math.hypot(dx, dz), min = e.radius + o.radius;
      if (d < min && d > 0.001) {
        const push = (min - d) / 2;
        const wa = o.mass / (e.mass + o.mass), wb = e.mass / (e.mass + o.mass);
        e.pos.x += (dx / d) * push * 2 * wa; e.pos.z += (dz / d) * push * 2 * wa;
        o.pos.x -= (dx / d) * push * 2 * wb; o.pos.z -= (dz / d) * push * 2 * wb;
      }
    }
    // contact with player
    const d = e.pos.distanceTo(p.pos);
    if (d < e.radius + 0.85 && e.spawnT >= 1 && !(e.isBoss && e.state === 'jump')) {
      if (p.stats.thorns && e.thornCd <= 0) {
        e.thornCd = 0.5;
        const k = _w.subVectors(e.pos, p.pos).setY(0).normalize().multiplyScalar(8);
        e.takeDamage(Math.round(p.stats.damage * 1.5 * p.stats.thorns), { knock: k.clone() });
      }
      if (damagePlayer(e.contactDamage)) {
        // push the enemy back a little so it is not stuck on you
        const k = _w.subVectors(e.pos, p.pos).setY(0).normalize().multiplyScalar(6);
        e.vel.addScaledVector(k, 1 / e.mass);
      }
    }
  }
}

function updateProjectiles(dt) {
  const p = game.player;
  for (let i = game.projectiles.length - 1; i >= 0; i--) {
    const pr = game.projectiles[i];
    pr.life -= dt;
    pr.mesh.position.addScaledVector(pr.vel, dt);
    pr.mesh.scale.setScalar(1 + Math.sin(pr.life * 30) * 0.12);
    const pos = pr.mesh.position;
    let gone = pr.life <= 0 || Math.hypot(pos.x, pos.z) > world.radius;
    if (!gone && world.obstacles.some((o) => Math.hypot(o.x - pos.x, o.z - pos.z) < o.r + 0.2)) gone = true;
    if (!gone && Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < 1.1) {
      if (damagePlayer(1) || p.dashing <= 0) gone = true;
    }
    if (gone) {
      fx.burst(pos.clone(), new THREE.Color(1, 0.55, 0.1), 5, 3);
      scene.remove(pr.mesh);
      game.projectiles.splice(i, 1);
    }
  }
}

function updatePickups(dt) {
  const p = game.player;
  for (let i = game.pickups.length - 1; i >= 0; i--) {
    const h = game.pickups[i];
    h.t += dt;
    const d = h.pos.distanceTo(p.pos);
    if (d < 3 && p.hp < p.stats.maxHp) h.pos.lerp(p.pos, 1 - Math.exp(-6 * dt));
    h.mesh.position.set(h.pos.x, 0.8 + Math.sin(h.t * 3) * 0.15, h.pos.z);
    h.mesh.rotation.y = h.t * 2;
    if (d < 1.1 && p.hp < p.stats.maxHp) {
      healPlayer(1);
      scene.remove(h.mesh);
      game.pickups.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
let toastTimer = 0;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  toastTimer = 1.3;
}

function updateHud() {
  const p = game.player;
  const hearts = $('hearts');
  let html = '';
  for (let i = 0; i < p.stats.maxHp; i++) html += `<span class="heart ${i < p.hp ? '' : 'empty'}">❤️</span>`;
  hearts.innerHTML = game.state === 'title' ? '' : html;
  $('room-label').innerHTML = game.room ? `ROOM ${game.room}<small>${game.kills} KOs</small>` : '';
}

function updateHudFrame(dt) {
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) $('toast').classList.remove('show');
  }
  const bar = $('boss-bar');
  const b = game.boss;
  bar.classList.toggle('show', !!b && !b.dead && game.state === 'play');
  if (b) bar.firstElementChild.style.width = Math.max(0, (b.hp / b.maxHp) * 100) + '%';
  const cd = Math.max(0, game.player.dashTimer / game.player.stats.dashCooldown);
  $('dash-btn').firstElementChild.style.height = cd * 100 + '%';
  if (game.state === 'play' || game.state === 'cleared') {
    const label = $('room-label').querySelector('small');
    if (label) label.textContent = `${game.kills} KOs`;
  }
}

// ---------------------------------------------------------------------------
// Camera / loop
// ---------------------------------------------------------------------------
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3(0, 4, 10);

function updateCamera(dt) {
  const p = game.player.pos;
  const title = game.state === 'title';
  const offset = title ? TITLE_OFFSET : CAM_OFFSET;
  const lookAt = _v.set(p.x, title ? 1.3 : 0.5, p.z - (title ? 0 : 1.5));
  camTarget.lerp(lookAt, 1 - Math.exp(-6 * dt));
  camPos.lerp(_w.copy(p).add(offset), 1 - Math.exp(-(title ? 3 : 5) * dt));
  camera.position.copy(camPos);
  if (game.shake > 0) {
    game.shake -= dt;
    const s = game.shake * 0.6;
    camera.position.x += (Math.random() - 0.5) * s;
    camera.position.y += (Math.random() - 0.5) * s;
  }
  camera.lookAt(camTarget);
}

function resize() {
  const w = app.clientWidth, h = app.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // keep roughly the same horizontal view on narrow portrait screens
  camera.fov = THREE.MathUtils.clamp(48 * (0.5625 / camera.aspect) ** 0.5, 42, 62);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

$('play-btn').onclick = startRun;
$('retry-btn').onclick = startRun;

// title screen: hero says hi
world.newRoom(1, true);
hero.setExpression('neutral');
hero.talking = false;
updateHud();

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  switch (game.state) {
    case 'title':
      hero.root.rotation.y = Math.sin(clock.elapsedTime * 0.6) * 0.4;
      hero.update(dt, 0);
      break;
    case 'play':
      updatePlayer(dt);
      updateSpawning(dt);
      updateEnemies(dt);
      updateProjectiles(dt);
      updatePickups(dt);
      break;
    case 'cleared':
      updatePlayer(dt);
      updateEnemies(dt);
      updatePickups(dt);
      game.stateTimer -= dt;
      if (game.stateTimer <= 0) showChoices();
      break;
    case 'choice':
      hero.update(dt, 0);
      break;
    case 'dead':
      hero.update(dt, 0);
      updateEnemies(dt);
      game.stateTimer -= dt;
      if (game.stateTimer <= 0) showGameOver();
      break;
    case 'over':
      hero.update(dt, 0);
      break;
  }
  fx.update(dt);
  updateCamera(dt);
  updateHudFrame(dt);
  renderer.render(scene, camera);
});
