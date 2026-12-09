// Dev-only zone viewer: /zone-viewer.html?zone=plains            → all enemies idling in a row
//                       /zone-viewer.html?e=gustmill&a=0&r=hit    → one enemy looping attack #a against a
//                         dummy hero; r = strike result (hit | block | parry | dodge)
// Uses a tiny mock of the battle ctx (CONTRACT.md §2). Not part of the game.
import * as THREE from 'three';
import { toonMat, blobShadow } from '../character.js';
import { addFace } from '../battle-enemies.js';

const q = new URLSearchParams(location.search);
const zone = (await import(`./${q.get('zone') || 'plains'}.js`)).default;
const kit = { THREE, toonMat, blobShadow, addFace };

const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.style.margin = '0';
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(zone.theme.sky);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
scene.add(new THREE.HemisphereLight(0xffffff, 0x99aa88, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(4, 10, 6);
scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(14, 48), toonMat(zone.theme.grass));
ground.rotation.x = -Math.PI / 2;
ground.visible = !zone.pixelScenery; // pixel-art zones bring their own ground
scene.add(ground);
const decor = new THREE.Group();
scene.add(decor);
zone.decorate?.(decor, kit);

const heroHome = new THREE.Vector3(-1.4, 0, 3); // as HERO_BASE in src/battle.js
const tweens = [];
let time = 0;
const tween = (dur, fn) => new Promise((res) => tweens.push({ t: 0, dur, fn, res }));
const label = document.createElement('div');
label.style.cssText = 'position:fixed;left:8px;top:8px;font:14px sans-serif;color:#123;white-space:pre';
document.body.appendChild(label);
const hintEl = document.createElement('div');
hintEl.style.cssText = 'position:fixed;left:0;right:0;top:18%;text-align:center;font:bold 28px sans-serif;color:#fff;text-shadow:0 2px 4px #000';
document.body.appendChild(hintEl);

function spawn(id, home) {
  const T = zone.enemies[id];
  const e = { type: id, def: T, name: T.name, hp: T.hp, maxHp: T.hp, atk: T.atk, radius: T.radius, height: T.height,
    root: new THREE.Group(), body: new THREE.Group(), home: home.clone(), mats: [], t: Math.random() * 5, busy: false, data: {} };
  e.root.add(e.body, blobShadow(T.radius * 2.8));
  e.root.position.copy(home);
  e.root.rotation.y = Math.atan2(heroHome.x - home.x, heroHome.z - home.z);
  T.build(e, kit);
  scene.add(e.root);
  return e;
}

const all = [];
const one = q.get('e');
if (one) {
  camera.position.set(1.6, 8.6, 15.5);
  camera.lookAt(0.1, -1.6, -0.6);
  const hero = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.1, 4, 10), toonMat(0xe5484d));
  hero.position.copy(heroHome).setY(1.05);
  scene.add(hero);
  const e = spawn(one, zone.enemies[one].boss ? new THREE.Vector3(1.1, 0, -4.2) : new THREE.Vector3(1.2, 0, -1.6));
  all.push(e);
  const result = q.get('r') || 'hit';
  const ringGeo = new THREE.RingGeometry(0.9, 1, 32);
  const ctx = {
    e, THREE, scene, heroHome,
    fx: {
      burst(pos, color, n = 8) {
        for (let i = 0; i < Math.min(n, 6); i++) {
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ color }));
          const v = new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(3);
          m.position.copy(pos);
          scene.add(m);
          tween(0.4, (k) => m.position.addScaledVector(v, 0.016)).then(() => scene.remove(m));
        }
      },
      ring(pos, r, color = 0xffffff, life = 0.35) {
        const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(pos.x, 0.06, pos.z);
        scene.add(m);
        tween(life, (k) => m.scale.setScalar(0.2 + r * k)).then(() => scene.remove(m));
      },
      damageNumber() {},
    },
    heroPos: () => heroHome.clone(),
    enemies: () => all,
    wait: (s) => tween(Math.max(s, 0.001), () => {}),
    tween, nextFrame: () => tween(0.001, () => {}),
    rand: (a, b) => a + Math.random() * (b - a), now: () => time,
    hop(to, dur, h = 1) {
      const from = e.root.position.clone();
      return tween(dur, (k) => { e.root.position.lerpVectors(from, to, k); e.root.position.y = Math.sin(k * Math.PI) * h; });
    },
    moveTo(to, dur) { const from = e.root.position.clone(); return tween(dur, (k) => e.root.position.lerpVectors(from, to, 1 - (1 - k) ** 3)); },
    goHome(dur = 0.5) { return this.hop(e.home, dur, 1); },
    hint(text) { hintEl.textContent = text; setTimeout(() => { hintEl.textContent = ''; }, 900); },
    cue(pos, dur, color = 0xffffff) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false }));
      m.position.copy(pos);
      scene.add(m);
      tween(dur, (k) => { m.scale.setScalar(2.2 - 1.8 * k); m.quaternion.copy(camera.quaternion); }).then(() => scene.remove(m));
    },
    async strike(o) {
      hero.material.color.setHex(0xffffff);
      setTimeout(() => hero.material.color.setHex(0xe5484d), 90);
      label.textContent += `\n  strike ${o.label ?? ''} dmg ${o.damage} dodge ${o.dodge ?? 1} block ${o.block ?? 1}`;
      return o.dodge === 0 && o.block === 0 ? 'hit' : result;
    },
    shake() {}, sfx() {},
    summon(id) { const m = spawn(id, new THREE.Vector3(-2 + all.length * 1.6, 0, -1)); all.push(m); return m; },
    healEnemy(t, n) { t.hp = Math.min(t.maxHp, t.hp + n); },
  };
  (async () => {
    const T = e.def;
    for (;;) {
      await ctx.wait(1.2);
      const a = T.attacks[+(q.get('a') || 0) % T.attacks.length];
      label.textContent = `${T.name} – ${a.name}${a.charge ? ' (charge)' : ''}`;
      if (a.charge) { e.busy = true; await a.chargeUp(ctx); e.busy = false; await ctx.wait(1.5); }
      e.busy = true;
      await a.run(ctx);
      e.busy = false;
    }
  })();
} else {
  camera.position.set(0, 4.5, 13);
  camera.lookAt(0, 1.3, 0);
  const ids = Object.keys(zone.enemies);
  let x = -6.2;
  for (const id of ids) {
    const T = zone.enemies[id];
    x += T.radius + 0.35;
    all.push(spawn(id, new THREE.Vector3(x, 0, T.boss ? -1.5 : 1.5)));
    all[all.length - 1].root.rotation.y = 0.25;
    x += T.radius + 0.35;
  }
  label.textContent = ids.map((id) => `${id}: ${zone.enemies[id].name}`).join('\n');
}

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur);
    tw.fn(k);
    if (k >= 1) { tweens.splice(i, 1); tw.res(); }
  }
  for (const e of all) {
    e.t += dt;
    if (!e.busy) e.def.idle(e, dt);
  }
  renderer.render(scene, camera);
});
