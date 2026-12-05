// Monster sprite gallery (monsters.html): every enemy sheet, each sprite's animations looping
// and a strip of all its frames by name, so broken frames are easy to spot and name.
// Sheets go through the game's own loader (src/zones/sprite-enemy.js), so what you see is what the game gets.
// Layered bosses (gustmill, warden, sphinx, wyrm, rumble) show as one assembled sprite, put together the way the
// game does it (src/zones/boss-rig.js), with a button per pose / multi-layer move; their props go in one card.
import { loadSpriteSheet } from './zones/sprite-enemy.js';
import { bossPuppet } from './zones/boss-rig.js';

const SHEETS = [
  ['Plains', ['plains-enemies', 'wolf', 'gustmill']],
  ['Whisper Forest', ['forest-enemies', 'warden']],
  ['Sunscorch Desert', ['desert-enemies', 'sphinx']],
  ['Snowpeak', ['snow-enemies', 'wyrm']],
  ['Red Rift', ['rift-enemies', 'rumble']],
  ['Town', ['seller']],
];
const BGS = ['grass', 'sand', 'snow', 'dark', 'check'];
const $ = (id) => document.getElementById(id);
let zoom = innerWidth < 700 ? 2 : 3;
const players = []; // { cv, img, sp, anim, i, t } · a boss: { boss: puppet, cv, p, hold }

function bar(el, items, on, pick) {
  el.innerHTML = items.map((x) => `<button data-v="${x}" class="${String(x) === String(on) ? 'on' : ''}">${typeof x === 'number' ? x + '×' : x}</button>`).join('');
  el.onclick = (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    pick(b.dataset.v);
  };
}
bar($('bar'), BGS, 'grass', (v) => { document.body.className = 'bg-' + v; });
bar($('zoom'), [1, 2, 3, 4, 6], zoom, (v) => { zoom = +v; render(); });

/** a canvas showing one frame of a sprite at the current zoom */
function frameCanvas(img, sp, name) {
  const [w, h] = sp.cell;
  const cv = document.createElement('canvas');
  cv.width = w * zoom;
  cv.height = h * zoom;
  drawFrame(cv, img, sp, name);
  return cv;
}
function drawFrame(cv, img, sp, name) {
  const g = cv.getContext('2d'), [w, h] = sp.cell, at = sp.frames[name];
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, cv.width, cv.height);
  if (at) g.drawImage(img, at[0], at[1], w, h, 0, 0, w * zoom, h * zoom);
  // the anchor (where it stands) as a small red mark
  if (sp.anchor) { g.fillStyle = 'rgba(255,60,60,0.8)'; g.fillRect(sp.anchor[0] * zoom - 1, sp.anchor[1] * zoom, zoom + 2, Math.max(2, zoom / 2)); }
}

let sheets = [];
async function load() {
  sheets = await Promise.all(SHEETS.map(async ([zone, names]) => [zone, await Promise.all(names.map(async (n) => [n, await loadSpriteSheet(n)]))]));
  render();
}
function render() {
  players.length = 0;
  const out = $('out');
  out.innerHTML = '';
  for (const [zone, list] of sheets) {
    const h2 = document.createElement('h2');
    h2.textContent = zone;
    out.appendChild(h2);
    for (const [sheet, s] of list) {
      if (!s) { out.insertAdjacentHTML('beforeend', `<div class="mx-card"><h3>${sheet} <small>failed to load</small></h3></div>`); continue; }
      const img = s.texture.image;
      // one-frame bits with no animation (projectiles, breath, debris...) go together in one small card
      const isProp = (sp) => Object.keys(sp.frames).length === 1 && !Object.keys(sp.anims || {}).length;
      const props = Object.entries(s.meta.sprites).filter(([, sp]) => isProp(sp));
      const pup = bossPuppet(s, sheet);
      if (pup) out.appendChild(bossCard(sheet, pup));
      for (const [name, sp] of Object.entries(s.meta.sprites)) {
        if (isProp(sp) || (pup && pup.layers[name])) continue;
        const card = document.createElement('div');
        card.className = 'mx-card';
        const nf = Object.keys(sp.frames).length;
        card.innerHTML = `<h3>${name}<small>${sheet}.png · ${sp.cell[0]}×${sp.cell[1]} · ${nf} frame${nf === 1 ? '' : 's'}</small></h3>`;
        const anims = document.createElement('div');
        anims.className = 'mx-anims';
        for (const [an, a] of Object.entries(sp.anims || {})) {
          const box = document.createElement('div');
          box.className = 'mx-anim';
          const cv = frameCanvas(img, sp, a.frames[0]);
          box.append(cv, Object.assign(document.createElement('span'), { textContent: an }));
          anims.appendChild(box);
          players.push({ cv, img, sp, anim: a, i: 0, t: 0 });
        }
        if (anims.children.length) card.appendChild(anims);
        const strip = document.createElement('div');
        strip.className = 'mx-strip';
        for (const fn of Object.keys(sp.frames)) {
          const fr = document.createElement('div');
          fr.className = 'mx-fr';
          fr.append(frameCanvas(img, sp, fn), Object.assign(document.createElement('span'), { textContent: fn }));
          strip.appendChild(fr);
        }
        card.appendChild(strip);
        out.appendChild(card);
      }
      if (props.length) {
        const card = document.createElement('div');
        card.className = 'mx-card props';
        card.innerHTML = `<h3>effects<small>${sheet}.png · ${props.length} pieces</small></h3>`;
        const strip = document.createElement('div');
        strip.className = 'mx-strip';
        for (const [name, sp] of props) {
          const fr = document.createElement('div');
          fr.className = 'mx-fr';
          fr.append(frameCanvas(img, sp, Object.keys(sp.frames)[0]), Object.assign(document.createElement('span'), { textContent: name }));
          strip.appendChild(fr);
        }
        card.appendChild(strip);
        out.appendChild(card);
      }
    }
  }
}

/** one card for a layered boss: the assembled sprite and a button per pose (idle, each move, each sequence) */
function bossCard(sheet, pup) {
  const card = document.createElement('div');
  card.className = 'mx-card';
  const names = Object.keys(pup.layers);
  card.innerHTML = `<h3>${sheet}<small>${sheet}.png · assembled from ${names.join(' + ')} · ${pup.poses.length} poses</small></h3>`;
  const [x0, y0, x1, y1] = pup.bounds;
  const cv = document.createElement('canvas');
  cv.width = (x1 - x0) * zoom;
  cv.height = (y1 - y0) * zoom;
  const pl = { boss: pup, cv, p: pup.poses[0], hold: 0, x0, y0 };
  const bar = document.createElement('div');
  bar.className = 'mx-bar mx-poses';
  bar.innerHTML = pup.poses.map((p, i) => `<button data-i="${i}" class="${i ? '' : 'on'}" title="${Object.entries(p.set).map(([l, a]) => `${l}: ${typeof a === 'string' ? a : a.frame}`).join('&#10;')}">${p.label}${p.seq ? ' ⧉' : ''}</button>`).join('');
  bar.onclick = (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    bar.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    pl.p = pup.poses[+b.dataset.i];
    pl.hold = 0;
    pup.pose(pl.p);
    drawBoss(pl);
  };
  const box = document.createElement('div');
  box.className = 'mx-anim';
  box.appendChild(cv);
  card.append(bar, box);
  pup.pose(pl.p);
  drawBoss(pl);
  players.push(pl);
  return card;
}
function drawBoss(pl) {
  const g = pl.cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, pl.cv.width, pl.cv.height);
  const ax = -pl.x0 * zoom, ay = -pl.y0 * zoom;
  pl.boss.draw(g, ax, ay, zoom);
  // the main sprite's anchor (where it stands) as a small red mark
  g.fillStyle = 'rgba(255,60,60,0.8)';
  g.fillRect(ax - 1, ay, zoom + 2, Math.max(2, zoom / 2));
}

// play every animation; one-shot ones pause a moment and start over
let last = performance.now();
function tick(now) {
  const dt = now - last;
  last = now;
  for (const p of players) {
    if (p.boss) {
      // a one-shot pose holds its end a moment and starts over
      if (p.boss.done) { p.hold += dt; if (p.hold > 600) { p.hold = 0; p.boss.pose(p.p); } } else p.boss.update(Math.min(dt, 250));
      drawBoss(p);
      continue;
    }
    const a = p.anim, n = a.frames.length;
    p.t += dt;
    const ms = (i) => (Array.isArray(a.ms) ? a.ms[i] : a.ms) || 150;
    const hold = !a.loop && p.i === n - 1 ? 500 : 0;
    if (p.t >= ms(p.i) + hold) {
      p.t = 0;
      p.i = (p.i + 1) % n;
      drawFrame(p.cv, p.img, p.sp, a.frames[p.i]);
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
load();
