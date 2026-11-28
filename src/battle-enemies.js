import * as THREE from 'three';
import { toonMat, blobShadow } from './character.js';

const SPHERE = new THREE.SphereGeometry(1, 22, 16);
const CONE = new THREE.ConeGeometry(1, 1, 8);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const white = toonMat(0xffffff);
const black = new THREE.MeshBasicMaterial({ color: 0x151515 });

export function addFace(group, { y = 0, z = 1, spread = 0.32, size = 0.22, angry = true } = {}) {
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

const TYPES = {
  slime:   { name: 'Slime',      hp: 10, atk: 3, radius: 0.75, height: 1.3 },
  mini:    { name: 'Slimelet',   hp: 5,  atk: 2, radius: 0.5,  height: 0.9 },
  spiker:  { name: 'Spiker',     hp: 9,  atk: 4, radius: 0.7,  height: 1.7, spiky: true },
  shooter: { name: 'Blaster',    hp: 8,  atk: 3, radius: 0.65, height: 2.0 },
  boss:    { name: 'King Slime', hp: 55, atk: 5, radius: 1.8,  height: 3.4, boss: true },
};

export function makeEnemy(type, lvl = 1) {
  const T = TYPES[type];
  const e = {
    type,
    name: T.name,
    maxHp: Math.round(T.hp * lvl),
    hp: Math.round(T.hp * lvl),
    atk: Math.max(1, Math.round(T.atk * (1 + (lvl - 1) * 0.6))),
    radius: T.radius,
    height: T.height,
    spiky: !!T.spiky,
    boss: !!T.boss,
    alive: true,
    burnTurns: 0,
    burnDmg: 0,
    flash: 0,
    t: Math.random() * 10,
    root: new THREE.Group(),
    body: new THREE.Group(),
    home: new THREE.Vector3(),
    mats: [],
    squash: 0,
    busy: false, // true while scripted animation drives the body
  };
  e.root.add(e.body);
  e.shadow = blobShadow(e.radius * 2.8);
  e.root.add(e.shadow);
  const mat = (c) => {
    const m = toonMat(c, { emissive: 0x000000 });
    e.mats.push(m);
    return m;
  };

  if (type === 'slime' || type === 'mini' || type === 'boss') {
    const r = e.radius;
    const color = type === 'mini' ? 0x9cf06a : type === 'boss' ? 0x3fbf4a : 0x5fd35a;
    const m = new THREE.Mesh(SPHERE, mat(color));
    m.scale.set(r, r * 0.8, r);
    m.position.y = r * 0.8;
    e.body.add(m);
    const face = new THREE.Group();
    face.position.y = r * 0.88;
    face.scale.setScalar(r);
    addFace(face, { y: 0.1, z: 0.95, size: 0.26, spread: 0.36 });
    e.body.add(face);
    if (type === 'boss') {
      const gold = mat(0xffd23f);
      gold.side = THREE.DoubleSide;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.42, 16, 1, true), gold);
      band.position.y = r * 1.55;
      e.body.add(band);
      for (let i = 0; i < 6; i++) {
        const c = new THREE.Mesh(CONE, gold);
        const a = (i / 6) * Math.PI * 2;
        c.scale.set(0.2, 0.45, 0.2);
        c.position.set(Math.sin(a) * 0.85, r * 1.55 + 0.42, Math.cos(a) * 0.85);
        e.body.add(c);
      }
    }
  } else if (type === 'spiker') {
    const r = e.radius;
    e.coreMat = mat(0x9a4dde);
    const core = new THREE.Mesh(SPHERE, e.coreMat);
    core.scale.setScalar(r);
    core.position.y = r + 0.1;
    e.body.add(core);
    const spikeMat = mat(0xf2e6ff);
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Mesh(CONE, spikeMat);
      const a = (i / 10) * Math.PI * 2;
      const tilt = i % 2 ? 0.5 : -0.2;
      const dir = new THREE.Vector3(Math.sin(a) * Math.cos(tilt), Math.sin(tilt), Math.cos(a) * Math.cos(tilt));
      sp.scale.set(0.16, 0.42, 0.16);
      sp.position.copy(dir).multiplyScalar(r * 1.05).add(new THREE.Vector3(0, r + 0.1, 0));
      sp.quaternion.setFromUnitVectors(up, dir);
      e.body.add(sp);
    }
    const top = new THREE.Mesh(CONE, spikeMat);
    top.scale.set(0.18, 0.5, 0.18);
    top.position.y = r * 2 + 0.3;
    e.body.add(top);
    const face = new THREE.Group();
    face.position.y = r + 0.15;
    face.scale.setScalar(r);
    addFace(face, { y: 0.05, z: 1, size: 0.24, spread: 0.34 });
    e.body.add(face);
  } else if (type === 'shooter') {
    const cube = new THREE.Mesh(BOX, mat(0x3f8cff));
    cube.position.y = 1.25;
    e.cube = cube;
    e.body.add(cube);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 10), mat(0x2a5fb8));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 1.0, 0.65);
    e.body.add(barrel);
    const face = new THREE.Group();
    face.position.set(0, 1.42, 0);
    face.scale.setScalar(0.55);
    addFace(face, { y: 0, z: 1, size: 0.3, spread: 0.4 });
    e.body.add(face);
    const prop = new THREE.Mesh(BOX, mat(0xffd23f));
    prop.scale.set(1.3, 0.06, 0.18);
    prop.position.y = 1.95;
    e.prop = prop;
    e.body.add(prop);
  }
  return e;
}

/** idle animation when not driven by an attack script */
export function idleEnemy(e, dt) {
  e.t += dt;
  if (e.prop) e.prop.rotation.y += dt * 25;
  e.flash = Math.max(0, e.flash - dt);
  const f = e.flash / 0.15;
  for (const m of e.mats) {
    if (e.burnTurns > 0) m.emissive.setRGB(0.3 + f, 0.08 + f, f);
    else m.emissive.setRGB(f, f, f);
  }
  e.squash = Math.max(0, e.squash - dt * 4);
  if (e.busy) return;
  const s = Math.sin(e.t * (e.boss ? 2.5 : 4));
  if (e.type === 'shooter') {
    e.body.position.y = s * 0.15;
    e.body.scale.setScalar(1);
  } else {
    const sq = 1 + s * 0.05 - e.squash * 0.35;
    e.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    e.body.position.y = 0;
  }
}
