import * as THREE from 'three';
import { toonMat, blobShadow } from './character.js';
import { applyDaytime } from './daytime.js';

const THEMES = [
  { grass: 0x7bd36a, grass2: 0x6cc45c, rock: 0xb8b0a6, sky: 0x7ec8f0, tree: 0x3d9b4a },
  { grass: 0xe8cf8a, grass2: 0xdcc078, rock: 0xc07a4a, sky: 0xffc98a, tree: 0x6ea84a },
  { grass: 0x9ad2d8, grass2: 0x8cc6cc, rock: 0xeaf4ff, sky: 0xbfe3ff, tree: 0x4a8fa8 },
  { grass: 0x8a6fb8, grass2: 0x7d62ab, rock: 0x4a3a6a, sky: 0x2e2450, tree: 0xd04fa0 },
];

export class World {
  constructor(scene) {
    this.scene = scene;
    this.radius = 13;
    this.obstacles = [];
    this.group = new THREE.Group();
    scene.add(this.group);

    // checker-ish ground via canvas texture
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    this.groundCanvas = c;
    this.groundTex = new THREE.CanvasTexture(c);
    this.groundTex.wrapS = this.groundTex.wrapT = THREE.RepeatWrapping;
    this.groundTex.repeat.set(7, 7);
    this.groundTex.magFilter = THREE.NearestFilter;
    this.groundMat = toonMat(0xffffff, { map: this.groundTex });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(this.radius + 1.2, 64), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    this.group.add(ground);

    // cliff skirt
    this.cliffMat = toonMat(0x9a6a45);
    const cliff = new THREE.Mesh(new THREE.CylinderGeometry(this.radius + 1.2, this.radius - 2, 5, 64, 1, true), this.cliffMat);
    cliff.position.y = -2.5;
    this.group.add(cliff);

    // edge rocks (fence)
    this.rockMat = toonMat(0xb8b0a6);
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const n = 40;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = new THREE.Mesh(rockGeo, this.rockMat);
      const s = 0.6 + Math.random() * 0.5;
      r.scale.set(s, s * (0.7 + Math.random() * 0.6), s);
      r.position.set(Math.sin(a) * (this.radius + 0.9), s * 0.3, Math.cos(a) * (this.radius + 0.9));
      r.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      this.group.add(r);
    }

    // the built-in toon ground, cliff and edge rocks; hidden when a zone brings pixel-art scenery
    this.legacy = this.group.children.slice();

    this.obstacleGroup = new THREE.Group();
    this.group.add(this.obstacleGroup);
    this.treeTrunk = toonMat(0x8a5a3a);
    this.treeTop = toonMat(0x3d9b4a);
    this.setTheme(0);
  }

  setTheme(i) {
    const t = typeof i === 'object' ? i : THEMES[i % THEMES.length];
    const g = this.groundCanvas.getContext('2d');
    const col = (h) => '#' + h.toString(16).padStart(6, '0');
    g.fillStyle = col(t.grass);
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = col(t.grass2);
    g.fillRect(0, 0, 64, 64);
    g.fillRect(64, 64, 64, 64);
    this.groundTex.needsUpdate = true;
    this.rockMat.color.setHex(t.rock);
    this.treeTop.color.setHex(t.tree);
    this.sky = t.sky;
  }

  /** turn-based arena: theme object + optional decorate(group, kit) from a zone */
  setupZone(zone, kit) {
    this.setTheme(zone.theme);
    for (const o of this.obstacles) this.obstacleGroup.remove(o.mesh);
    this.obstacles = [];
    if (this.decor) this.group.remove(this.decor);
    this.decor = new THREE.Group();
    this.group.add(this.decor);
    // zone.pixelScenery: decorate() adds its own ground, sky, hills and clouds (src/zones/scenery.js)
    for (const m of this.legacy) m.visible = !zone.pixelScenery;
    if (zone.decorate) {
      try { zone.decorate(this.decor, kit); } catch (err) { console.error('zone.decorate failed', err); }
    }
    this.zone = zone;
    this.applyDaytime();
  }

  /** sky, fog, lights and sprite tints for the time of day (src/daytime.js) */
  applyDaytime() {
    if (this.zone) applyDaytime(this.scene, this, this.zone);
  }

  newRoom(room, isBoss) {
    this.setTheme(Math.floor((room - 1) / 5));
    // clear obstacles
    for (const o of this.obstacles) this.obstacleGroup.remove(o.mesh);
    this.obstacles = [];
    if (isBoss) return;
    const count = 3 + Math.floor(Math.random() * 4);
    let tries = 0;
    while (this.obstacles.length < count && tries++ < 100) {
      const a = Math.random() * Math.PI * 2;
      const d = 3.5 + Math.random() * (this.radius - 5.5);
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      const r = 0.7 + Math.random() * 0.5;
      if (this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 2.5)) continue;
      const mesh = this._makeObstacle(r);
      mesh.position.set(x, 0, z);
      this.obstacleGroup.add(mesh);
      this.obstacles.push({ x, z, r, mesh });
    }
  }

  _makeObstacle(r) {
    const g = new THREE.Group();
    if (Math.random() < 0.55) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.4, 1.6, 8), this.treeTrunk);
      trunk.position.y = 0.8;
      const top = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 1.3, 0), this.treeTop);
      top.position.y = 2.2;
      const top2 = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.9, 0), this.treeTop);
      top2.position.y = 3.1;
      g.add(trunk, top, top2);
    } else {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), this.rockMat);
      rock.position.y = r * 0.6;
      rock.rotation.set(Math.random(), Math.random() * 3, 0);
      g.add(rock);
    }
    g.add(blobShadow(r * 3));
    return g;
  }

  /** keep a circle of radius r inside the arena and out of obstacles */
  confine(pos, r) {
    const d = Math.hypot(pos.x, pos.z);
    const max = this.radius - r;
    if (d > max) {
      pos.x *= max / d;
      pos.z *= max / d;
    }
    for (const o of this.obstacles) {
      const dx = pos.x - o.x, dz = pos.z - o.z;
      const dd = Math.hypot(dx, dz);
      const min = o.r + r;
      if (dd < min && dd > 0.0001) {
        pos.x = o.x + (dx / dd) * min;
        pos.z = o.z + (dz / dd) * min;
      }
    }
  }

  randomFreePoint(avoid, minDist = 5) {
    for (let i = 0; i < 50; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * (this.radius - 1.5);
      const x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (avoid && Math.hypot(avoid.x - x, avoid.z - z) < minDist) continue;
      if (this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.2)) continue;
      return new THREE.Vector3(x, 0, z);
    }
    return new THREE.Vector3(0, 0, -this.radius * 0.7);
  }
}
