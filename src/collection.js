// The collection (title screen): every weapon, relic, power-up, monster (the bestiary) and pet, and how far you've got.
//   discovered (met in a run) = full colour · unlocked but not met yet = dimmed · locked = dark silhouette + how to unlock
// Tapping a tile shows it in the box under the grid (the shop tooltip's look).
import { t, tx } from './i18n.js';
import { WEAPONS, ZONES, ADMIN } from './meta.js';
import { UPGRADES } from './battle-upgrades.js';
import { RELICS, NOT_SOLD, relicIcon, relicTags, merchIcon } from './shop-catalog.js';
import { isOpen, condText } from './unlocks.js';
import { loadSpriteSheet } from './zones/sprite-enemy.js';
import { bossPuppet } from './zones/boss-rig.js';
import { PETS, PET_SHEET, petName, petLines } from './pets.js';

// bestiary portraits: zone:id -> [sheet, sprite]; layered bosses show whole, assembled like in the game
// (src/zones/boss-rig.js, keyed by the sheet); the sprite named here is only a fallback
const SHEET_OF = { plains: 'plains-enemies', forest: 'forest-enemies', desert: 'desert-enemies', snow: 'snow-enemies', rift: 'rift-enemies' };
const PORTRAIT = { 'plains:wolf': ['wolf', 'wolf'], 'plains:gustmill': ['gustmill', 'tower'], 'forest:warden': ['warden', 'head'],
  'desert:sphinx': ['sphinx', 'head'], 'snow:wyrm': ['wyrm', 'head'], 'rift:rumble': ['rumble', 'head'],
  'rift:magmahound': ['rift-enemies', 'hound'], 'rift:fissureworm': ['rift-enemies', 'worm'], 'rift:rubysentinel': ['rift-enemies', 'sentinel'],
  'rift:rumbletotem': ['rift-enemies', 'totem'] };
const portraitOf = (zone, id) => PORTRAIT[`${zone}:${id}`] || [SHEET_OF[zone], id];

const $ = (id) => document.getElementById(id);
const ico = (name) => `<i class="pi pi-${name}"></i>`;
const TABS = [['weapons', 'sword'], ['relics', 'relic-keeper'], ['ups', 'j-hp'], ['monsters', 'skull'], ['pets', 'feet']];
const PORTRAIT_TABS = ['monsters', 'pets']; // tiles drawn from a sprite sheet (portrait)
let tab = 'weapons', pick = -1;

/** found = met in a run · open = in the pool, not met yet · locked */
const stateOf = (save, key) => (save.seen.includes(key) ? 'found' : isOpen(save, key) ? 'open' : 'locked');
const zoneName = (id) => ZONES.find((z) => z.id === id)?.name || id;

function entries(save, zones) {
  if (tab === 'weapons') {
    return WEAPONS.map((w) => ({
      icon: w.icon, state: ADMIN || save.unlocked.weapons.includes(w.id) ? 'found' : 'locked',
      name: w.name, desc: w.desc + (w.ready === false ? t('soon') : '') + '<br>' + w.sig, lock: w.unlock, // SIGNATURE: its line
    }));
  }
  if (tab === 'relics') {
    return Object.keys(RELICS).map((id) => ({
      icon: relicIcon(id), state: stateOf(save, 'relic:' + id), name: t('relic.' + id + '.n'), desc: t('relic.' + id + '.d'),
      chips: `<span class="rar-chip relic">${t('rarity.relic').toUpperCase()}</span>${relicTags(id)}`, lock: condText('relic:' + id),
    }));
  }
  if (tab === 'ups') {
    return UPGRADES.filter((u) => !NOT_SOLD.includes(u.id)).map((u) => ({
      icon: merchIcon('up', u.id, u.icon).icon, state: stateOf(save, 'up:' + u.id), name: u.name,
      desc: u.desc(0) + (u.zone ? ` · ${t('col.only', { zone: zoneName(u.zone) })}` : ''),
      chips: `<span class="rar-chip ${u.rarity}">${t('rarity.' + u.rarity).toUpperCase()}</span>`, lock: condText('up:' + u.id),
    }));
  }
  // PETS (src/pets.js): met = unlocked (a run reached its zone)
  if (tab === 'pets') {
    return PETS.map((p) => {
      const L = petLines(p.id), zone = zoneName(p.zone);
      return { mon: [PET_SHEET, p.id], state: ADMIN || (save.unlocked.pets || []).includes(p.id) ? 'found' : 'locked', name: petName(p.id),
        desc: `${L.attack}<br>${ico(p.icon)} ${L.ability}`, chips: `<span class="rar-chip common">${zone}</span>`, lock: t('col.petHow', { zone }) };
    });
  }
  // monsters: every monster of every zone, bosses last; found = beaten once (a beaten shiny counts too and gets a star)
  const out = [];
  for (const z of ZONES) {
    const list = Object.entries(zones[z.id]?.enemies || {}).filter(([, d]) => !d.hidden).sort(([, a], [, b]) => (a.boss ? 1 : 0) - (b.boss ? 1 : 0));
    for (const [id, def] of list) {
      const shiny = (save.shinies || []).includes(`${z.id}:${id}`);
      // beaten once (recorded since the bestiary exists) — older saves: a cleared zone counts for all its monsters,
      // and getting past its first fight counts for its normal monsters
      const found = ADMIN || shiny || save.seen.includes(`mon:${z.id}:${id}`) || (save.cleared || []).includes(z.id)
        || (!def.boss && (save.best?.[z.id] || 0) >= 2);
      out.push({ mon: portraitOf(z.id, id), shiny: shiny && !def.boss ? `${z.id}:${id}` : null, state: found ? 'found' : 'locked', name: tx(def.name),
        desc: t(`mon.${z.id}.${id}`), chips: `<span class="rar-chip ${def.boss ? 'epic' : 'common'}">${def.boss ? t('col.boss') : z.name}</span>${shiny ? `<span class="rar-chip legendary">${t('col.shiny')}</span>` : ''}`,
        lock: t(def.boss ? 'col.bossHow' : 'col.monHow', { zone: z.name }) });
    }
  }
  return out;
}

/** fills the open collection screen (call again after a language switch) */
export function openCollection(save, zones) {
  const list = entries(save, zones);
  $('col-tabs').innerHTML = TABS.map(([id, icon]) => `<button class="col-tab${id === tab ? ' on' : ''}" data-tab="${id}">${ico(icon)}<span>${t('col.' + id)}</span></button>`).join('');
  $('col-count').textContent = t('col.count', { n: list.filter((e) => e.state === 'found').length, total: list.length });
  $('col-grid').className = 'col-grid' + (PORTRAIT_TABS.includes(tab) ? ' mons' : '');
  $('col-grid').innerHTML = list.map((e, i) => `<button class="col-item ${e.state}${i === pick ? ' sel' : ''}" data-i="${i}">${e.mon ? '<canvas></canvas>' : ico(e.icon)}${e.shiny ? `<i class="pi pi-star col-star"></i>` : ''}</button>`).join('');
  if (PORTRAIT_TABS.includes(tab)) $('col-grid').querySelectorAll('canvas').forEach((cv, i) => portrait(cv, list[i], 3));
  const e = list[pick];
  const text = (e) => `<div class="nm">${e.name}</div>${e.chips || ''}<div class="ds">${e.desc}</div>${e.state === 'open' ? `<div class="ds col-new">${t('col.notYet')}</div>` : ''}`;
  $('col-tip').innerHTML = !e ? `<div class="ds">${t('col.tap')}</div>`
    : e.state === 'locked' ? `<div class="nm">???</div><div class="ds">${ico('lock')} ${e.lock}</div>`
    : e.mon ? `<div class="col-mon"><div class="col-pic"><canvas></canvas></div><div class="col-txt">${text(e)}</div></div>`
    : text(e);
  if (e?.mon && e.state !== 'locked') portrait($('col-tip').querySelector('canvas'), e, 4, true);
  $('col-tabs').querySelectorAll('.col-tab').forEach((b) => {
    b.onclick = () => { tab = b.dataset.tab; pick = -1; openCollection(save, zones); $('col-grid').parentElement.scrollTop = 0; };
  });
  $('col-grid').querySelectorAll('.col-item').forEach((b) => {
    b.onclick = () => { pick = +b.dataset.i; openCollection(save, zones); };
  });
}

/** the same shiny colours the game gives this kind of monster (src/battle.js shinyLook): a hue turn + a light tint */
const SHINY_PALETTES = [[0.5, 0.13], [0.25, 0.85], [0.75, 0.5]];
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
function hsl(h, s, l) {
  const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}
function shinyPixels(data, key) {
  let h = 7;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [turn, tintHue] = SHINY_PALETTES[h % SHINY_PALETTES.length];
  const tint = hsl(tintHue, 0.8, 0.82).map(lin), a = turn * Math.PI * 2, ch = Math.cos(a), sh = Math.sin(a), k = 0.57735;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = lin(data[i] / 255), g = lin(data[i + 1] / 255), b = lin(data[i + 2] / 255), d = k * (r + g + b) * (1 - ch);
    // rotate around the grey axis: v*cos + (k x v)*sin + k*(k.v)*(1-cos)
    const out = [r * ch + k * (b - g) * sh + k * d, g * ch + k * (r - b) * sh + k * d, b * ch + k * (g - r) * sh + k * d];
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(255 * srgb(Math.min(1, Math.max(0, out[c]) * tint[c])));
  }
}

let anim = 0; // the detail panel's idle loop (a new portrait call stops the old one)
/** draws a monster cropped to its pixels and scaled by whole pixels to fit its box: its idle animation in the detail
 *  panel (play), its first idle frame in the grid. locked = a dark silhouette, a beaten shiny = its shiny colours */
async function portrait(cv, e, maxScale, play = false) {
  const token = play ? ++anim : 0;
  const [sheet, name] = e.mon;
  const s = await loadSpriteSheet(sheet);
  const pup = bossPuppet(s, sheet);
  if (pup) return bossPortrait(cv, e, pup, maxScale, play, token);
  const sp = s?.meta.sprites[name];
  if (!sp || !cv.isConnected) return;
  // its resting loop: idle, or a boss head's idle, or how flyers rest (bee, nightwing, icicle bat fly); never a hurt frame
  const A = sp.anims || {};
  const idle = A.idle || A.head_idle || A.fly || Object.values(A).find((x) => x.loop);
  const names = play && idle ? idle.frames : [idle?.frames[0] || Object.keys(sp.frames)[0]];
  const [w, h] = sp.cell;
  // every frame recoloured once, and one crop box that fits them all (so the loop doesn't wobble)
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  const frames = names.map((fn) => {
    const at = sp.frames[fn], c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(s.texture.image, at[0], at[1], w, h, 0, 0, w, h);
    const img = g.getImageData(0, 0, w, h), px = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
    if (e.state === 'locked') for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = 0;
    else if (e.shiny) shinyPixels(px, e.shiny);
    g.putImageData(img, 0, 0);
    return c;
  });
  if (x1 <= x0) return;
  const cw = x1 - x0, ch = y1 - y0, box = cv.parentElement;
  const k = Math.max(1, Math.min(maxScale, Math.floor(Math.min((box.clientWidth || 64) - 8, (box.clientHeight || 64) - 8) / Math.max(cw, ch))));
  cv.width = cw * k; cv.height = ch * k;
  cv.style.width = cw * k + 'px'; cv.style.height = ch * k + 'px';
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  const draw = (i) => { g.clearRect(0, 0, cv.width, cv.height); g.drawImage(frames[i], x0, y0, cw, ch, 0, 0, cw * k, ch * k); };
  draw(0);
  if (!play || frames.length < 2) return;
  const ms = (i) => (Array.isArray(idle.ms) ? idle.ms[i] : idle.ms) || 200;
  let i = 0;
  const step = () => {
    if (token !== anim || !cv.isConnected) return; // another monster was picked, or the screen closed
    i = (i + 1) % frames.length;
    draw(i);
    setTimeout(step, ms(i));
  };
  setTimeout(step, ms(0));
}

/** a layered boss's portrait: every layer on its idle, put together like in the game; the crop fits its whole idle */
function bossPortrait(cv, e, pup, maxScale, play, token) {
  if (!cv.isConnected) return;
  const [bx0, by0, bx1, by1] = pup.bounds, w = bx1 - bx0, h = by1 - by0;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const cg = c.getContext('2d', { willReadFrequently: true });
  const render = () => {
    cg.clearRect(0, 0, w, h);
    pup.draw(cg, -bx0, -by0, 1);
    if (e.state === 'locked') { cg.globalCompositeOperation = 'source-in'; cg.fillStyle = '#000'; cg.fillRect(0, 0, w, h); cg.globalCompositeOperation = 'source-over'; }
  };
  // one crop box for the whole idle (so the loop doesn't wobble): a few seconds of it, sampled
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let t = 0; t <= (play ? 4000 : 0); t += 50) {
    if (t) pup.update(50);
    render();
    const px = cg.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
  }
  if (x1 <= x0) return;
  pup.pose(pup.poses[0]);
  const cw = x1 - x0, ch = y1 - y0, box = cv.parentElement;
  // whole pixels when it fits; a big boss (the Red Rumble is 216 px across) is shrunk smoothly to fit its box instead
  const fit = Math.min((box.clientWidth || 64) - 8, (box.clientHeight || 64) - 8) / Math.max(cw, ch);
  const k = fit >= 1 ? Math.min(maxScale, Math.floor(fit)) : fit;
  cv.width = Math.round(cw * k); cv.height = Math.round(ch * k);
  cv.style.width = cv.width + 'px'; cv.style.height = cv.height + 'px';
  if (k < 1) cv.style.imageRendering = 'auto';
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = k < 1;
  g.imageSmoothingQuality = 'high';
  const draw = () => { render(); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(c, x0, y0, cw, ch, 0, 0, cv.width, cv.height); };
  draw();
  if (!play) return;
  let last = performance.now();
  const step = () => {
    if (token !== anim || !cv.isConnected) return; // another monster was picked, or the screen closed
    const now = performance.now();
    pup.update(Math.min(250, now - last));
    last = now;
    draw();
    setTimeout(step, 50);
  };
  setTimeout(step, 50);
}
