import * as THREE from 'three';

const SPHERE = new THREE.SphereGeometry(1, 8, 6);
const RING = new THREE.RingGeometry(0.85, 1, 48);
const NUM_LIFE = 1.3; // seconds a floating label stays

export class FX {
  constructor(scene, camera, container) {
    this.scene = scene;
    this.camera = camera;
    this.container = container;
    this.particles = [];
    this.rings = [];
    this.numbers = [];
    this.pool = [];
    this._v = new THREE.Vector3();
  }

  burst(pos, color, count = 10, speed = 5) {
    for (let i = 0; i < count; i++) {
      let p = this.pool.pop();
      if (!p) {
        p = new THREE.Mesh(SPHERE, new THREE.MeshBasicMaterial({ color: 0xffffff }));
        this.scene.add(p);
      }
      p.visible = true;
      p.material.color.copy(color);
      p.position.copy(pos);
      const a = Math.random() * Math.PI * 2, u = Math.random() * 0.9 + 0.1;
      p.userData.vel = new THREE.Vector3(Math.cos(a) * speed * (0.4 + Math.random() * 0.6), speed * u, Math.sin(a) * speed * (0.4 + Math.random() * 0.6));
      p.userData.life = p.userData.max = 0.4 + Math.random() * 0.4;
      p.userData.size = 0.08 + Math.random() * 0.12;
      this.particles.push(p);
    }
  }

  ring(pos, radius, color = 0xffffff, life = 0.35, opacity = 0.9) {
    const m = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.06, pos.z);
    this.scene.add(m);
    this.rings.push({ m, life, max: life, radius, kind: 'expand', opacity });
  }

  warningRing(pos, radius, life) {
    const g = new THREE.Group();
    const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0xff3040, transparent: true, opacity: 0.25, depthWrite: false }));
    const edge = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: 0xff3040, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    g.add(fill, edge);
    fill.rotation.x = edge.rotation.x = -Math.PI / 2;
    g.position.set(pos.x, 0.05, pos.z);
    g.scale.setScalar(radius);
    this.scene.add(g);
    this.rings.push({ m: g, fill, life, max: life, radius, kind: 'warn' });
  }

  spawnMarker(pos, life) {
    this.warningRing(pos, 0.9, life);
  }

  damageNumber(pos, height, value, cls = '') {
    const el = document.createElement('div');
    el.className = 'dmg ' + cls;
    if (typeof value === 'number') el.textContent = Math.round(value);
    else el.innerHTML = value; // labels may carry pixel-icon markup
    this.container.appendChild(el);
    // labels live longer (readable) and drift less; update() keeps them apart and on screen
    this.numbers.push({ el, pos: pos.clone().setY(height), life: NUM_LIFE, dx: (Math.random() - 0.5) * 16, shift: 0 });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      const d = p.userData;
      d.life -= dt;
      if (d.life <= 0) {
        p.visible = false;
        this.pool.push(p);
        this.particles.splice(i, 1);
        continue;
      }
      d.vel.y -= 18 * dt;
      p.position.addScaledVector(d.vel, dt);
      if (p.position.y < 0.05) {
        p.position.y = 0.05;
        d.vel.y *= -0.4;
      }
      p.scale.setScalar(d.size * (d.life / d.max));
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const k = 1 - r.life / r.max;
      if (r.kind === 'expand') {
        r.m.scale.setScalar(Math.max(0.01, r.radius * (0.2 + 0.8 * k)));
        r.m.material.opacity = r.opacity * (1 - k);
      } else {
        r.fill.material.opacity = 0.15 + 0.25 * k;
        r.fill.scale.setScalar(k);
      }
      if (r.life <= 0) {
        this.scene.remove(r.m);
        r.m.traverse((o) => o.material && o.material.dispose());
        this.rings.splice(i, 1);
      }
    }
    // the labels' container may have no size of its own: measure the first ancestor that has one (the game area)
    let host = this.container;
    while (host && !host.clientHeight) host = host.parentElement;
    const w = host ? host.clientWidth : innerWidth, h = host ? host.clientHeight : innerHeight;
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.life -= dt;
      if (n.life <= 0) {
        n.el.remove();
        this.numbers.splice(i, 1);
      }
    }
    // place oldest first; every newer label that would overlap an older one is pushed below it,
    // so two labels never cover each other (PERFECT DODGE / +1 EP / damage numbers...)
    const top = Math.min(170, h * 0.24); // below the HUD bars and the room label
    const placed = [];
    for (const n of this.numbers) {
      this._v.copy(n.pos).project(this.camera);
      const k = 1 - n.life / NUM_LIFE;
      const bw = n.el.offsetWidth || 80, bh = n.el.offsetHeight || 20;
      const half = bw / 2;
      const x = Math.min(w - half - 6, Math.max(half + 6, (this._v.x * 0.5 + 0.5) * w + n.dx * k));
      let y = Math.max(top + bh / 2, (-this._v.y * 0.5 + 0.5) * h - k * 28);
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (const o of placed) {
          if (Math.abs(x - o.x) < (bw + o.w) / 2 + 4 && Math.abs(y - o.y) < (bh + o.h) / 2 + 2) {
            y = o.y + (bh + o.h) / 2 + 3;
            moved = true;
          }
        }
        if (!moved) break;
      }
      // ease towards the resolved spot so a label doesn't jump when an older one fades
      n.shift = n.shift ? n.shift + (y - n.shift) * Math.min(1, dt * 14) : y;
      y = n.shift;
      placed.push({ x, y, w: bw, h: bh });
      n.el.style.left = x + 'px';
      n.el.style.top = y + 'px';
      n.el.style.opacity = Math.min(1, n.life * 3);
      n.el.style.transform = `translate(-50%,-50%) scale(${1 + (k < 0.1 ? (0.1 - k) * 5 : 0)})`;
    }
  }

  clear() {
    for (const n of this.numbers) n.el.remove();
    this.numbers = [];
    for (const r of this.rings) this.scene.remove(r.m);
    this.rings = [];
  }
}
