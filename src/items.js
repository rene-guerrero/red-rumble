// Shop catalog page (items.html): every thing the shop can sell, as shop cards with the game's tooltip.
// Data comes from the same modules the game uses (src/shop-catalog.js, src/battle-upgrades.js, src/i18n.js).
import './pixel-fonts.js';
import { UPGRADES } from './battle-upgrades.js';
import { RELICS, RELIC_TAGS, relicIcon, relicTags, FORGE, FORGE_UPS, NOT_SOLD, UP_PRICE, CHEST_PRICE, chestDesc, MOVE_PRICE, MOVE_RARITY, RELIC_PRICE, HEAL_PRICE, WEAPON_MOVES, SUPPORT_MOVES, JEWEL, POTION_PRICE, POTION_BATTLES, merchIcon, shopFx, holoFx } from './shop-catalog.js';
import { t, setLang, getLang } from './i18n.js';

const $ = (id) => document.getElementById(id);
const ico = (n) => `<i class="pi pi-${n}"></i>`;
const ZONES = ['plains', 'forest', 'desert', 'snow'];
const zoneName = (z) => t('cat.z.' + z);
const up = (id) => UPGRADES.find((u) => u.id === id);

// the language the game uses (saved by the settings screen)
try { const s = JSON.parse(localStorage.getItem('rr-settings-v1')); if (s?.lang) setLang(s.lang); } catch { /* default */ }

function groups() {
  const G = [];
  G.push({ title: t('cat.chests'), note: t('cat.chests.n'), items: ['common', 'rare', 'epic'].map((r) => ({
    icon: 'chest', chest: true, price: CHEST_PRICE[r], name: t('shop.chest.' + r), rar: r, desc: chestDesc(r), tag: t('rarity.' + r) })) });
  G.push({ title: t('cat.heal'), note: t('cat.heal.n'), items: [{ icon: 'm-potion', price: HEAL_PRICE, name: t('shop.heal'), rar: 'common', desc: t('shop.heal.d') }] });
  G.push({ title: t('cat.potions'), note: t('cat.potions.n', { n: POTION_BATTLES }), items: JEWEL.map(up).filter(Boolean).map((u) => ({
    icon: merchIcon('potion', u.id).icon, price: POTION_PRICE, name: t('potion.' + u.id), rar: 'common',
    desc: `${u.desc(0)} · ${t('potion.lasts', { n: POTION_BATTLES })}`, tag: u.zone ? zoneName(u.zone) : '' })) });
  const forge = Object.entries(FORGE).map(([id, f]) => ({ icon: merchIcon('forge', id, f.icon).icon, price: f.base, name: t('forge.' + id), rar: f.rarity, desc: t('forge.' + id + '.d'), tag: `Lv 1–${f.max}` }));
  for (const id of FORGE_UPS) {
    const u = up(id);
    if (u) forge.push({ icon: merchIcon('forge', id, u.icon).icon, price: UP_PRICE[u.rarity] + 2, name: u.name, rar: u.rarity, desc: u.desc(0), tag: u.needs ? t('mv.' + u.needs) : u.weapon ? t('cat.w.' + u.weapon) : '' });
  }
  G.push({ title: t('cat.forge'), note: t('cat.forge.n'), items: forge });
  for (const [w, ids] of Object.entries(WEAPON_MOVES)) {
    G.push({ title: `${t('cat.moves')} · ${t('cat.w.' + w)}`, note: t('cat.moves.n'),
      items: ids.slice(2).map((id) => ({ icon: 'm-scroll', badge: id, price: MOVE_PRICE, name: t('mv.' + id), rar: MOVE_RARITY, desc: t('mv.' + id + '.d', { n: 3 }) })) });
  }
  // SUPPORT: the set-up moves every weapon can find
  G.push({ title: `${t('cat.moves')} · ${t('cat.w.any')}`, note: t('cat.support.n'),
    items: Object.entries(SUPPORT_MOVES).map(([id, [icon, n]]) => ({ icon: 'm-scroll', badge: icon, price: MOVE_PRICE, name: t('mv.' + id), rar: MOVE_RARITY, desc: t('mv.' + id + '.d', { n }) })) });
  const sold = UPGRADES.filter((u) => !FORGE_UPS.includes(u.id) && !NOT_SOLD.includes(u.id));
  const card = (u) => ({ icon: merchIcon('up', u.id, u.icon).icon, price: UP_PRICE[u.rarity], name: u.name, rar: u.rarity, desc: u.desc(0), tag: u.max > 1 ? `Lv 1–${u.max}` : '' });
  G.push({ title: t('cat.ups'), note: t('cat.ups.n'), items: sold.filter((u) => !u.zone).map(card) });
  for (const z of ZONES) {
    const list = sold.filter((u) => u.zone === z);
    if (list.length) G.push({ title: `${t('cat.ups')} · ${zoneName(z)}`, note: t('cat.zone.n'), items: list.map(card) });
  }
  // relics, grouped by their main build tag (the tooltip shows every tag)
  const relic = (id) => ({ icon: relicIcon(id), price: RELIC_PRICE, name: t('relic.' + id + '.n'), rar: 'epic', relic: id, desc: t('relic.' + id + '.d'),
    tag: RELICS[id].tags.slice(1).map((g) => t('tag.' + g)).join(' ') });
  RELIC_TAGS.forEach((g, i) => {
    const list = Object.keys(RELICS).filter((id) => RELICS[id].tags[0] === g);
    if (list.length) G.push({ title: `${t('cat.relics')} · ${t('tag.' + g).toUpperCase()}`, note: i ? '' : t('cat.relics.n'), items: list.map(relic) });
  });
  return G;
}

let all = [];
function render() {
  document.documentElement.lang = getLang();
  $('title').textContent = t('cat.title');
  $('sub').innerHTML = `${t('cat.sub')} · <a href="./">${t('cat.back')}</a>`;
  document.querySelectorAll('.langs button').forEach((b) => b.classList.toggle('on', b.dataset.l === getLang()));
  all = [];
  $('groups').innerHTML = groups().map((g) => `<div class="group"><h2>${g.title}</h2><div class="gnote">${g.note}</div><div class="tray">${
    g.items.map((it) => { all.push(it); const i = all.length - 1;
      return `<div class="shop-slot${it.chest ? ' chesttile' : ''}${['rare', 'epic', 'legendary'].includes(it.rar) ? ' r-' + it.rar : ''}"><button class="shop-item" data-i="${i}">${ico(it.icon)}${it.badge ? `<i class="pi pi-${it.badge} mbadge"></i>` : ''}<span class="price">${ico('coin')}${it.price}</span>${['rare', 'epic', 'legendary'].includes(it.rar) ? holoFx(i) : ''}</button>${shopFx(it.icon, it.chest ? it.rar : '', i)}${it.tag ? `<span class="tag">${it.tag}</span>` : ''}</div>`; }).join('')
  }</div></div>`).join('');
  document.querySelectorAll('.tray .shop-item').forEach((b) => {
    const it = all[+b.dataset.i];
    b.onpointerenter = (ev) => { if (ev.pointerType === 'mouse') showTip(b, it); };
    b.onpointerleave = (ev) => { if (ev.pointerType === 'mouse') hideTip(); };
    b.onclick = (ev) => { ev.stopPropagation(); showTip(b, it); };
  });
}
const hideTip = () => document.querySelectorAll('.shop-tip').forEach((x) => x.remove());
/** the game's tooltip: beside the card (right, else left, else above), never on top of it */
function showTip(card, it) {
  hideTip();
  const tip = document.createElement('div');
  tip.className = 'shop-tip';
  tip.style.position = 'fixed';
  tip.innerHTML = `<div class="nm">${it.name}</div><span class="rar-chip ${it.rar}">${t('rarity.' + it.rar).toUpperCase()}</span>${it.relic ? ` <span class="rar-chip relic">${t('rarity.relic').toUpperCase()}</span>${relicTags(it.relic)}` : ''}<div class="ds">${it.desc}</div>`;
  document.body.appendChild(tip);
  const r = card.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight, W = innerWidth, GAP = 4;
  let x = r.right + GAP, y = r.top;
  if (x + tw > W - 4) x = r.left - tw - GAP;
  if (x < 4) { x = Math.min(Math.max(4, r.left + r.width / 2 - tw / 2), W - tw - 4); y = r.top - th - 26; }
  tip.style.left = x + 'px';
  tip.style.top = Math.max(4, y) + 'px';
}
addEventListener('click', hideTip);
addEventListener('scroll', hideTip, { passive: true });
document.querySelectorAll('.langs button').forEach((b) => { b.onclick = () => { setLang(b.dataset.l); render(); }; });
render();
