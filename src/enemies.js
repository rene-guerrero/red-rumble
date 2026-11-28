import * as THREE from 'three';
import { toonMat, blobShadow } from './character.js';

const SPHERE = new THREE.SphereGeometry(1, 20, 14);
const CONE = new THREE.ConeGeometry(1, 1, 8);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const white = toonMat(0xffffff);
const black = new THREE.MeshBasicMaterial({ color: 0x111111 });

function addFace(group, { y = 0, z = 1, spread = 0.32, size = 0.22, angry = true } = {}) {
  for (const side of [-1, 1]) {
    const e = new THREE.Mesh(SPHERE, white);
    e.scale.set(size, size * 1.15, size * 0.6);
    e.position.set(side * spread, y, z * 0.92);
    const p = new THREE.Mesh(SPHERE, black);
    p.scale.set(size * 0.5, size * 0.6, size * 0.3);
    p.position.set(side * spread * 0.95, y - size * 0.1, z * 0.92 + size * 0.5);
    group.add(e, p);
    if (angry) {
      const b = new THREE.Mesh(BOX, black);
      b.scale.set(size * 1.4, size * 0.28, size * 0.3);
      b.position.set(side * spread, y + size * 1.25, z * 0.9);
      b.rotation.z = side * 0.45;
      group.add(b);
    }
  }
}

export class Enemy {
  constructor(game, x, z, opts) {
    this.game = game;
    this.pos = new THREE.Vector3(x, 0, z);
    this.vel = new THREE.Vector3();
    this.radius = opts.radius;
    this.maxHp = this.hp = opts.hp;
    this.speed = opts.speed;
    this.contactDamage = opts.contactDamage ?? 1;
    this.mass = opts.mass ?? 1;
    this.dead = false;
    this.dying = 0;
    this.flash = 0;
    this.burnTimer = 0;
    this.burnDps = 0;
    this.burnTick = 0;
    this.thornCd = 0;
    this.dashHitCd = 0;
    this.t = Math.random() * 10;
    this.spawnT = 0;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.shadow = blobShadow(this.radius * 2.6);
    this.root.add(this.shadow);
    this.mats = [];
    this.root.position.copy(this.pos);
    game.scene.add(this.root);
  }

  mat(color) {
    const m = toonMat(color, { emissive: 0x000000 });
    this.mats.push(m);
    return m;
  }

  faceTowards(target, dt, rate = 8) {
    const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
    const want = Math.atan2(dx, dz);
    let d = want - this.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += d * (1 - Math.exp(-rate * dt));
  }

  takeDamage(amount, { crit = false, knock = null, silent = false } = {}) {
    if (this.dead) return;
    this.hp -= amount;
    this.flash = 0.12;
    if (knock) this.vel.addScaledVector(knock, 1 / this.mass);
    if (!silent) this.game.fx.damageNumber(this.pos, this.radius * 2 + 0.3, amount, crit ? 'crit' : '');
    if (this.hp <= 0) this.die();
  }

  die() {
    this.dead = true;
    this.dying = 0.25;
    this.game.onEnemyKilled(this);
    this.game.fx.burst(this.pos.clone().setY(this.radius), this.mats[0]?.color ?? new THREE.Color(1, 1, 1), 14, this.radius * 6);
  }

  // shared per-frame movement, separation, knockback and effects
  baseUpdate(dt) {
    this.t += dt;
    if (this.spawnT < 1) {
      this.spawnT = Math.min(1, this.spawnT + dt * 3);
      const s = 1 - Math.pow(1 - this.spawnT, 3);
      this.root.scale.setScalar(s);
    }
    if (this.dead) {
      this.dying -= dt;
      const s = Math.max(0, this.dying / 0.25);
      this.root.scale.set(1 + (1 - s) * 0.6, s, 1 + (1 - s) * 0.6);
      return this.dying > 0;
    }
    // knockback friction
    this.pos.addScaledVector(this.vel, dt);
    this.vel.multiplyScalar(Math.exp(-7 * dt));
    this.game.world.confine(this.pos, this.radius);

    // burn
    if (this.burnTimer > 0) {
      this.burnTimer -= dt;
      this.burnTick -= dt;
      if (this.burnTick <= 0) {
        this.burnTick = 0.4;
        this.takeDamage(Math.round(this.burnDps * 0.4), { silent: false });
        this.game.fx.burst(this.pos.clone().setY(this.radius * 1.5), new THREE.Color(1, 0.5, 0.1), 3, 2);
      }
    }
    if (this.thornCd > 0) this.thornCd -= dt;
    if (this.dashHitCd > 0) this.dashHitCd -= dt;

    // flash
    this.flash -= dt;
    const f = Math.max(0, this.flash / 0.12);
    for (const m of this.mats) {
      if (this.burnTimer > 0) m.emissive.setRGB(0.35 + f, 0.1 + f, f);
      else m.emissive.setRGB(f, f, f);
    }
    this.root.position.copy(this.pos);
    return true;
  }

  moveTowards(target, speed, dt) {
    const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    this.pos.x += (dx / d) * speed * dt;
    this.pos.z += (dz / d) * speed * dt;
    return d;
  }
}

// ---------------------------------------------------------------------------
export class Slime extends Enemy {
  constructor(game, x, z, lvl = 1, mini = false) {
    const r = mini ? 0.45 : 0.7;
    super(game, x, z, { radius: r, hp: (mini ? 14 : 28) * lvl, speed: mini ? 3.4 : 2.6 + Math.random() * 0.6 });
    this.color = mini ? 0x9cf06a : 0x5fd35a;
    const m = new THREE.Mesh(SPHERE, this.mat(this.color));
    m.scale.set(r, r * 0.8, r);
    m.position.y = r * 0.8;
    this.body.add(m);
    const face = new THREE.Group();
    face.position.y = r * 0.85;
    face.scale.setScalar(r);
    addFace(face, { y: 0.1, z: 0.95, size: 0.26, spread: 0.36 });
    this.body.add(face);
    this.hop = Math.random() * Math.PI;
  }
  update(dt) {
    if (!this.baseUpdate(dt)) return false;
    if (this.dead) return true;
    const p = this.game.player.pos;
    this.hop += dt * 7;
    const s = Math.sin(this.hop);
    const air = Math.max(0, s);
    if (s > 0) this.moveTowards(p, this.speed * 1.6, dt);
    this.body.position.y = air * 0.5 * this.radius;
    const sq = s > 0 ? 1 + air * 0.15 : 1 + s * 0.2;
    this.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    this.faceTowards(p, dt);
    return true;
  }
}

// ---------------------------------------------------------------------------
export class Spiker extends Enemy {
  constructor(game, x, z, lvl = 1) {
    super(game, x, z, { radius: 0.65, hp: 24 * lvl, speed: 2.2 });
    const r = this.radius;
    this.bodyMat = this.mat(0x9a4dde);
    const core = new THREE.Mesh(SPHERE, this.bodyMat);
    core.scale.setScalar(r);
    core.position.y = r + 0.1;
    this.body.add(core);
    const spikeMat = this.mat(0xf2e6ff);
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Mesh(CONE, spikeMat);
      const a = (i / 10) * Math.PI * 2;
      const tilt = i % 2 ? 0.5 : -0.2;
      const dir = new THREE.Vector3(Math.sin(a) * Math.cos(tilt), Math.sin(tilt), Math.cos(a) * Math.cos(tilt));
      sp.scale.set(0.16, 0.42, 0.16);
      sp.position.copy(dir).multiplyScalar(r * 1.05).add(new THREE.Vector3(0, r + 0.1, 0));
      sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      this.body.add(sp);
    }
    const top = new THREE.Mesh(CONE, spikeMat);
    top.scale.set(0.18, 0.5, 0.18);
    top.position.y = r * 2 + 0.3;
    this.body.add(top);
    const face = new THREE.Group();
    face.position.y = r + 0.15;
    face.scale.setScalar(r);
    addFace(face, { y: 0.05, z: 1, size: 0.24, spread: 0.34 });
    this.body.add(face);
    this.state = 'approach';
    this.timer = 1 + Math.random();
    this.chargeDir = new THREE.Vector3();
  }
  update(dt) {
    if (!this.baseUpdate(dt)) return false;
    if (this.dead) return true;
    const p = this.game.player.pos;
    this.timer -= dt;
    this.body.position.x = 0;
    this.body.rotation.y += dt * (this.state === 'charge' ? 20 : 1.5);
    if (this.state === 'approach') {
      const d = this.pos.distanceTo(p);
      if (d > 4) this.moveTowards(p, this.speed, dt);
      this.faceTowards(p, dt);
      if (this.timer <= 0 && d < 9) {
        this.state = 'windup';
        this.timer = 0.7;
      }
    } else if (this.state === 'windup') {
      this.body.position.x = Math.sin(this.t * 70) * 0.08;
      this.bodyMat.color.setHex(Math.sin(this.t * 30) > 0 ? 0xff4d6d : 0x9a4dde);
      this.faceTowards(p, dt, 14);
      if (this.timer <= 0) {
        this.state = 'charge';
        this.timer = 0.55;
        this.chargeDir.set(p.x - this.pos.x, 0, p.z - this.pos.z).normalize();
        this.bodyMat.color.setHex(0x9a4dde);
      }
    } else if (this.state === 'charge') {
      this.pos.addScaledVector(this.chargeDir, 15 * dt);
      if (this.timer <= 0) {
        this.state = 'approach';
        this.timer = 1.6 + Math.random();
      }
    }
    return true;
  }
}

// ---------------------------------------------------------------------------
export class Shooter extends Enemy {
  constructor(game, x, z, lvl = 1) {
    super(game, x, z, { radius: 0.6, hp: 18 * lvl, speed: 2.4 });
    const body = new THREE.Mesh(BOX, this.mat(0x3f8cff));
    body.scale.setScalar(1.05);
    body.position.y = 1.2;
    this.cube = body;
    this.body.add(body);
    const face = new THREE.Group();
    face.position.set(0, 1.25, 0);
    face.scale.setScalar(0.55);
    addFace(face, { y: 0, z: 1, size: 0.3, spread: 0.4, angry: true });
    this.body.add(face);
    const prop = new THREE.Mesh(BOX, this.mat(0xffd23f));
    prop.scale.set(1.3, 0.06, 0.18);
    prop.position.y = 1.9;
    this.prop = prop;
    this.body.add(prop);
    this.cool = 1.5 + Math.random() * 1.5;
    this.strafe = Math.random() < 0.5 ? 1 : -1;
  }
  update(dt) {
    if (!this.baseUpdate(dt)) return false;
    if (this.dead) return true;
    const p = this.game.player.pos;
    this.prop.rotation.y += dt * 25;
    this.body.position.y = Math.sin(this.t * 3) * 0.15;
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const want = 7;
    const radial = d > want + 1 ? 1 : d < want - 1 ? -1 : 0;
    this.pos.x += ((dx / d) * radial + (-dz / d) * this.strafe * 0.5) * this.speed * dt;
    this.pos.z += ((dz / d) * radial + (dx / d) * this.strafe * 0.5) * this.speed * dt;
    this.faceTowards(p, dt);
    this.cool -= dt;
    if (this.cool < 0.4) this.cube.scale.setScalar(1.05 + Math.sin(this.t * 40) * 0.06);
    if (this.cool <= 0) {
      this.cool = 2.4 + Math.random();
      this.cube.scale.setScalar(1.05);
      this.game.spawnProjectile(this.pos.clone().setY(1.2), new THREE.Vector3(dx / d, 0, dz / d).multiplyScalar(6.5));
      if (Math.random() < 0.3) this.strafe *= -1;
    }
    return true;
  }
}

// ---------------------------------------------------------------------------
export class KingSlime extends Enemy {
  constructor(game, x, z, lvl = 1) {
    super(game, x, z, { radius: 2, hp: 420 * lvl, speed: 2.2, mass: 6, contactDamage: 1 });
    const r = this.radius;
    const m = new THREE.Mesh(SPHERE, this.mat(0x3fbf4a));
    m.scale.set(r, r * 0.8, r);
    m.position.y = r * 0.8;
    this.body.add(m);
    const face = new THREE.Group();
    face.position.y = r * 0.9;
    face.scale.setScalar(r);
    addFace(face, { y: 0.1, z: 0.95, size: 0.24, spread: 0.34 });
    this.body.add(face);
    // crown
    const gold = this.mat(0xffd23f);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.45, 16, 1, true), gold);
    band.material.side = THREE.DoubleSide;
    band.position.y = r * 1.55;
    this.body.add(band);
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(CONE, gold);
      const a = (i / 6) * Math.PI * 2;
      c.scale.set(0.22, 0.5, 0.22);
      c.position.set(Math.sin(a) * 0.9, r * 1.55 + 0.45, Math.cos(a) * 0.9);
      this.body.add(c);
    }
    this.state = 'walk';
    this.timer = 3;
    this.summonTimer = 5;
    this.jumpFrom = new THREE.Vector3();
    this.jumpTo = new THREE.Vector3();
    this.isBoss = true;
  }
  update(dt) {
    if (!this.baseUpdate(dt)) return false;
    if (this.dead) return true;
    const p = this.game.player.pos;
    this.timer -= dt;
    this.summonTimer -= dt;
    this.faceTowards(p, dt, 3);
    if (this.state === 'walk') {
      this.moveTowards(p, this.speed, dt);
      const s = Math.sin(this.t * 4);
      this.body.scale.set(1 - s * 0.04, 1 + s * 0.06, 1 - s * 0.04);
      this.body.position.y = 0;
      if (this.timer <= 0) {
        this.state = 'crouch';
        this.timer = 0.6;
      }
      if (this.summonTimer <= 0) {
        this.summonTimer = 7;
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2;
          this.game.addEnemy(new Slime(this.game, this.pos.x + Math.sin(a) * 2.5, this.pos.z + Math.cos(a) * 2.5, 1, true));
        }
      }
    } else if (this.state === 'crouch') {
      const k = 1 - this.timer / 0.6;
      this.body.scale.set(1 + k * 0.2, 1 - k * 0.3, 1 + k * 0.2);
      if (this.timer <= 0) {
        this.state = 'jump';
        this.timer = 0.9;
        this.jumpFrom.copy(this.pos);
        this.jumpTo.copy(p);
        this.game.fx.warningRing(this.jumpTo, 4.2, 0.9);
      }
    } else if (this.state === 'jump') {
      const k = 1 - this.timer / 0.9;
      this.pos.lerpVectors(this.jumpFrom, this.jumpTo, k);
      this.body.position.y = Math.sin(k * Math.PI) * 5;
      this.body.scale.set(0.9, 1.2, 0.9);
      if (this.timer <= 0) {
        this.state = 'land';
        this.timer = 0.4;
        this.body.position.y = 0;
        this.game.bossSlam(this.pos, 4.2);
      }
    } else if (this.state === 'land') {
      const k = this.timer / 0.4;
      this.body.scale.set(1 + k * 0.3, 1 - k * 0.35, 1 + k * 0.3);
      if (this.timer <= 0) {
        this.state = 'walk';
        this.timer = 3 + Math.random() * 2;
      }
    }
    return true;
  }
}
