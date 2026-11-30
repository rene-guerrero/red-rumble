// Settings screen: graphics quality, fullscreen, music/sfx volume, language, about.
// Persisted in localStorage 'rr-settings-v1' and applied on import (so import this before
// building the renderer and before any UI text is rendered).
//
//   getSettings()                 -> { quality, music, sfx, lang, daytime }
//   rendererOptions()             -> extra WebGLRenderer options for the saved quality
//   bindRenderer(renderer, onResize)  live pixel-ratio changes
//   openSettings({ inGame, onResume, onQuit, onClose }) / closeSettings() / isSettingsOpen()
import './settings.css';
import { version } from '../package.json';
import { t, setLang, getLang, LANGS, applyI18n } from './i18n.js';
import { setMusicVolume, setSfxVolume, isMuted, setMuted, playSfx } from './audio.js';
import { setDaytimeOverride } from './daytime.js';

const KEY = 'rr-settings-v1';
const QUALITIES = ['low', 'medium', 'high'];
const DAYTIMES = ['auto', 'day', 'night']; // auto follows the device clock (src/daytime.js)

function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage unavailable */ }
  const def = {
    quality: 'high',
    music: 1,
    sfx: 1,
    lang: (navigator.language || '').toLowerCase().startsWith('es') ? 'es' : 'en',
    daytime: 'auto',
  };
  if (!s) {
    // fold the old mute toggle into the volumes (there is no mute button any more)
    if (isMuted()) { def.music = 0; def.sfx = 0; setMuted(false); }
    return def;
  }
  return {
    quality: QUALITIES.includes(s.quality) ? s.quality : def.quality,
    music: Number.isFinite(s.music) ? s.music : def.music,
    sfx: Number.isFinite(s.sfx) ? s.sfx : def.sfx,
    lang: LANGS.some(([k]) => k === s.lang) ? s.lang : def.lang,
    daytime: DAYTIMES.includes(s.daytime) ? s.daytime : def.daytime,
  };
}
const settings = load();
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* ignore */ } };

setLang(settings.lang);
setMusicVolume(settings.music);
setSfxVolume(settings.sfx);
setDaytimeOverride(settings.daytime, true); // true: a ?time= preview in the URL still wins

export const getSettings = () => ({ ...settings });

// ---------------------------------------------------------------------------
// Graphics: render resolution live; antialias is fixed at renderer creation
// ---------------------------------------------------------------------------
let renderer = null, onResize = null;
export const rendererOptions = () => ({ antialias: settings.quality !== 'low' });
function pixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  return settings.quality === 'low' ? 0.5 : settings.quality === 'medium' ? Math.min(dpr, 1) : Math.min(dpr, 2);
}
function applyQuality() {
  if (!renderer) return;
  renderer.setPixelRatio(pixelRatio());
  // low renders at half resolution: keep its pixels crisp instead of blurry
  renderer.domElement.style.imageRendering = settings.quality === 'low' ? 'pixelated' : '';
  onResize && onResize();
}
export function bindRenderer(r, resize) {
  renderer = r;
  onResize = resize;
  applyQuality();
}

// ---------------------------------------------------------------------------
// Fullscreen (not persisted: browsers need a gesture to enter it)
// ---------------------------------------------------------------------------
const doc = document;
const fsSupported = !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
const fsElement = () => doc.fullscreenElement || doc.webkitFullscreenElement;
function setFullscreen(on) {
  if (!fsSupported || !!fsElement() === on) return;
  const el = doc.documentElement;
  const p = on
    ? (el.requestFullscreen || el.webkitRequestFullscreen).call(el)
    : (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
  if (p && p.catch) p.catch(() => {});
}
const toggleFullscreen = () => setFullscreen(!fsElement());
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(ev, () => render());
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const a = doc.activeElement;
  const typing = a && (a.isContentEditable || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' ||
    (a.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(a.type)));
  if (!typing) toggleFullscreen();
});

// ---------------------------------------------------------------------------
// Modal: label on the left, control on the right. Graphics / time / language are
// pixel dropdowns, fullscreen a switch, music and sound are icon rows with sliders.
// ---------------------------------------------------------------------------
const OPTIONS = {
  quality: QUALITIES.map((v) => [v, `set.${v}`]),
  daytime: DAYTIMES.map((v) => [v, `set.time.${v}`]),
  lang: LANGS.map(([k, name]) => [k, null, name]),
};
const DD_LABEL = { quality: 'set.graphics', daytime: 'set.daytime', lang: 'set.lang' };
const dropdown = (k) => `
      <div class="dd" data-k="${k}">
        <button class="dd-btn" aria-haspopup="listbox" aria-expanded="false" data-i18n-aria="${DD_LABEL[k]}"><span class="dd-val"></span><i class="dd-chev"></i></button>
        <div class="dd-list" role="listbox">${OPTIONS[k].map(([v, key, name]) =>
          `<button role="option" data-v="${v}"${key ? ` data-i18n="${key}"` : ''}>${name || ''}</button>`).join('')}</div>
      </div>`;
const root = doc.createElement('div');
root.className = 'overlay settings-overlay';
root.id = 'settings';
root.innerHTML = `
  <div class="set-panel" role="dialog" aria-modal="true">
    <h2 data-i18n="set.title"></h2>
    <div class="set-row"><div class="set-lbl" data-i18n="set.graphics"></div>${dropdown('quality')}</div>
    <div class="set-row"><div class="set-lbl" data-i18n="set.daytime"></div>${dropdown('daytime')}</div>
    <div class="set-row"><div class="set-lbl" data-i18n="set.lang"></div>${dropdown('lang')}</div>
    <div class="set-row" id="set-fs-row"><div class="set-lbl" data-i18n="set.fullscreen"></div>
      <button class="px-switch" role="switch" data-i18n-aria="set.fullscreen"><b class="sw-track"><span></span></b></button></div>
    <div class="set-row"><div class="set-lbl"><button class="set-mute" data-k="music" data-i18n-aria="set.music"><i class="pi pi-music"></i></button></div>
      <input type="range" class="px-range" data-k="music" min="0" max="1" step="0.05" data-i18n-aria="set.music" /></div>
    <div class="set-row"><div class="set-lbl"><button class="set-mute" data-k="sfx" data-i18n-aria="set.sfx"><i class="pi pi-sound-on"></i></button></div>
      <input type="range" class="px-range" data-k="sfx" min="0" max="1" step="0.05" data-i18n-aria="set.sfx" /></div>
    <div class="set-about set-title-only"><b>RED RUMBLE</b> v${version}<br /><span data-i18n="set.about"></span></div>
    <button class="big-btn set-title-only" id="settings-done" data-i18n="gear.done"></button>
    <div class="set-btns set-game-only">
      <button class="big-btn" id="settings-resume" data-i18n="set.resume"></button>
      <button class="mid-btn" id="settings-quit" data-i18n="set.menu"></button>
      <div class="set-saved" data-i18n="pause.text"></div>
    </div>
  </div>`;
(doc.getElementById('app') || doc.body).appendChild(root);
const q = (sel) => root.querySelector(sel);
if (!fsSupported) q('#set-fs-row').remove();
applyI18n(root);

function render() {
  const cur = { quality: settings.quality, daytime: settings.daytime, lang: getLang() };
  root.querySelectorAll('.dd').forEach((dd) => {
    let label = '';
    dd.querySelectorAll('.dd-list button').forEach((b) => {
      const on = b.dataset.v === cur[dd.dataset.k];
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
      if (on) label = b.textContent;
    });
    dd.querySelector('.dd-val').textContent = label;
  });
  const sw = q('.px-switch');
  if (sw) { sw.classList.toggle('on', !!fsElement()); sw.setAttribute('aria-checked', !!fsElement()); }
  root.querySelectorAll('.px-range').forEach((r) => {
    if (doc.activeElement !== r) r.value = settings[r.dataset.k];
    r.style.setProperty('--v', r.value);
  });
  // the icon shows when it's muted (sound: its own crossed-out icon; music: a red slash)
  root.querySelectorAll('.set-mute').forEach((b) => {
    const off = !(settings[b.dataset.k] > 0);
    b.classList.toggle('muted', off);
    if (b.dataset.k === 'sfx') b.querySelector('.pi').className = `pi pi-sound-${off ? 'off' : 'on'}`;
  });
}
addEventListener('rr-lang', () => render()); // dropdown labels follow the language

// --- dropdowns -------------------------------------------------------------
let openDd = null;
function closeDropdown(refocus) {
  if (!openDd) return;
  const dd = openDd;
  openDd = null;
  dd.classList.remove('open', 'up');
  dd.querySelector('.dd-btn').setAttribute('aria-expanded', 'false');
  if (refocus) dd.querySelector('.dd-btn').focus();
}
function openDropdown(dd) {
  closeDropdown(false);
  openDd = dd;
  dd.classList.add('open');
  dd.querySelector('.dd-btn').setAttribute('aria-expanded', 'true');
  // open upwards when the panel has no room below
  const list = dd.querySelector('.dd-list'), panel = q('.set-panel');
  if (list.getBoundingClientRect().bottom > panel.getBoundingClientRect().bottom) dd.classList.add('up');
  (list.querySelector('button.on') || list.querySelector('button')).focus();
}
root.querySelectorAll('.dd').forEach((dd) => {
  dd.querySelector('.dd-btn').onclick = () => {
    playSfx('menu');
    if (openDd === dd) closeDropdown(true); else openDropdown(dd);
  };
  dd.querySelectorAll('.dd-list button').forEach((b) => {
    b.onclick = () => {
      const k = dd.dataset.k, v = b.dataset.v;
      playSfx('menu');
      closeDropdown(true);
      settings[k] = v;
      store();
      if (k === 'quality') applyQuality();
      if (k === 'lang') setLang(v);
      if (k === 'daytime') setDaytimeOverride(v);
      render();
    };
  });
});
// a tap anywhere outside the open list closes it
root.addEventListener('pointerdown', (e) => { if (openDd && !openDd.contains(e.target)) closeDropdown(false); }, true);

// --- switch + sliders --------------------------------------------------------
if (fsSupported) q('.px-switch').onclick = () => { playSfx('menu'); toggleFullscreen(); };
root.querySelectorAll('.px-range').forEach((r) => {
  r.oninput = () => {
    const v = +r.value;
    settings[r.dataset.k] = v;
    r.style.setProperty('--v', v);
    if (r.dataset.k === 'music') setMusicVolume(v);
    else setSfxVolume(v);
  };
  r.onchange = () => {
    store();
    if (r.dataset.k === 'sfx') playSfx('menu'); // let the player hear the new level
    render();
  };
});
// tap the music / sound icon: mute, tap again: back to the level it had
const lastVol = { music: 1, sfx: 1 };
root.querySelectorAll('.set-mute').forEach((b) => {
  b.onclick = () => {
    const k = b.dataset.k;
    if (settings[k] > 0) { lastVol[k] = settings[k]; settings[k] = 0; } else settings[k] = lastVol[k] || 1;
    if (k === 'music') setMusicVolume(settings[k]); else setSfxVolume(settings[k]);
    store();
    render();
    if (k === 'sfx' && settings[k] > 0) playSfx('menu');
  };
});

// --- open / close ------------------------------------------------------------
// openSettings({ inGame, onResume, onQuit, onClose }) or openSettings(onClose).
// In-game: RESUME (also Esc / backdrop) calls onResume, MAIN MENU calls onQuit; then the
// modal closes and onClose runs. On the title screen: About + DONE, as before.
let opts = {};
export const isSettingsOpen = () => root.classList.contains('show');
export function openSettings(o = {}) {
  opts = typeof o === 'function' ? { onClose: o } : { ...(o || {}) };
  root.classList.toggle('in-game', !!opts.inGame);
  closeDropdown(false);
  render();
  root.classList.add('show');
}
function finish(action) {
  if (!isSettingsOpen()) return;
  const o = opts;
  opts = {};
  closeDropdown(false);
  if (o.inGame && action && o[action]) o[action]();
  root.classList.remove('show', 'in-game');
  o.onClose && o.onClose();
}
/** close without RESUME / MAIN MENU (onClose still runs) */
export const closeSettings = () => finish(null);
const resume = () => finish('onResume');
q('#settings-done').onclick = () => { playSfx('menu'); resume(); };
q('#settings-resume').onclick = () => { playSfx('menu'); resume(); };
q('#settings-quit').onclick = () => { playSfx('menu'); finish('onQuit'); };
root.addEventListener('pointerdown', (e) => { if (e.target === root) resume(); });
// Esc closes an open dropdown first, then the modal (in-game: RESUME). Capture, so the
// battle's own Esc handling never sees it.
addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || !isSettingsOpen()) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if (openDd) closeDropdown(true); else resume();
}, true);
