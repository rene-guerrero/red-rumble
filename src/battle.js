import * as THREE from 'three';
import './pixel-fonts.js';
import './keynav.js';
import * as CH from './character.js';
import { World } from './world.js';
import { FX } from './fx.js';
import { addFace } from './battle-enemies.js';
import { UPGRADES, rollChoices, baseStats } from './battle-upgrades.js';
import { WEAPONS, ARMORS, CHARMS, ZONES, loadSave, saveSave, unlock, zoneUnlocked, ADMIN, ADMIN_ZONE, ADMIN_BATTLE } from './meta.js';
import { initAudio, playMusic, playJingle, playSfx, stopSfx } from './audio.js';
import { t, tx } from './i18n.js';
import { getDaytime } from './daytime.js';
import { rendererOptions, bindRenderer, openSettings, isSettingsOpen, closeSettings, getSettings } from './settings.js';
import { SHADOW, updateShadowLook } from './shadows.js';
import stubZone from './zone-stub.js';
import { House, fadeThrough, fadeIn } from './house.js';

const { toonMat, blobShadow } = CH;
const HeroClass = CH.Hero || CH.RedBall;

const $ = (id) => document.getElementById(id);
/** pixel icon markup; names come from art/ui.px.js */
const ico = (name) => `<i class="pi pi-${name}"></i>`;
const app = $('app');
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (t) => 1 - (1 - t) * (1 - t);

// zones: every module in src/zones/ with a default export that has an id
const ZONE_MODULES = {};
for (const mod of Object.values(import.meta.glob(['./zones/*.js', '!./zones/viewer.js', '!./zones/kit.js'], { eager: true }))) {
  if (mod.default && mod.default.id && mod.default.enemies) ZONE_MODULES[mod.default.id] = mod.default;
}
const getZone = (id) => ZONE_MODULES[id] || (id === 'plains' ? stubZone : null);

// ---------------------------------------------------------------------------
// Renderer / scene
// ---------------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true, ...rendererOptions() }); // stencil: shadows never stack darker
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
app.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7ec8f0);
scene.fog = new THREE.Fog(0x7ec8f0, 26, 50);
const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 120);
scene.add(new THREE.HemisphereLight(0xffffff, 0x7a8a6a, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.0);
sun.position.set(5, 12, 7);
scene.add(sun);

const world = new World(scene);
const fx = new FX(scene, camera, $('numbers'));
const kit = { THREE, toonMat, blobShadow, addFace };

const hero = new HeroClass();
scene.add(hero.root);
const HERO_HOME = new THREE.Vector3(-0.9, 0, 3.0);

const CAM_BATTLE = { pos: new THREE.Vector3(1.6, 5.0, 15.2), look: new THREE.Vector3(0.1, 0.0, -0.8) };
// a run opens close on the hero and pulls back to CAM_BATTLE
const CAM_INTRO = { pos: new THREE.Vector3(-0.7, 2.2, 10.5), look: new THREE.Vector3(-0.9, -0.4, 3) };
// The title screen is the hero's house (src/house.js), far from the arena. Its camera is written every
// frame by house.frame() (default framing for the aspect + the player's drag), so CAM_TITLE is live.
const house = new House(scene);
const HERO_TINT = hero.material.color; // the outdoor time-of-day tint; the house lends him its own light
const CAM_TITLE = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
const titleCam = () => { house.frame(camera, CAM_TITLE.pos, CAM_TITLE.look); return CAM_TITLE; };
let camGoal = titleCam();
const camPos = camGoal.pos.clone();
const camLook = camGoal.look.clone();
let shake = 0;
let hitStop = 0, slowMo = 0, camPunch = 0; // juice: freeze frames, slow motion, camera push-in
let paused = false;

// ---------------------------------------------------------------------------
// Scheduler: await wait(s) / tween(dur, k => ...) driven by the game loop
// ---------------------------------------------------------------------------
let now = 0;
let tasks = [];
const wait = (s) => new Promise((res) => tasks.push({ t: s, res }));
const nextFrame = () => wait(0);
const tween = (dur, fn) => new Promise((res) => tasks.push({ t: dur, dur, fn, res }));
function runTasks(dt) {
  const list = tasks;
  tasks = [];
  const keep = [];
  for (const k of list) {
    k.t -= dt;
    if (k.fn) k.fn(clamp01(1 - k.t / k.dur));
    if (k.t <= 0) k.res();
    else keep.push(k);
  }
  tasks = keep.concat(tasks);
}

// ---------------------------------------------------------------------------
// Hero adapter (works with the old ball and the new human hero)
// ---------------------------------------------------------------------------
function heroLocal(worldPoint) {
  hero.root.updateMatrixWorld();
  return hero.root.worldToLocal(worldPoint.clone());
}
/** start an attack animation; resolves at blade contact */
function heroAttack(kind, worldPoint) {
  return new Promise((res) => {
    let done = false;
    const hit = () => { if (!done) { done = true; res(); } };
    const local = worldPoint ? heroLocal(worldPoint) : null;
    const ok = hero.attack ? hero.attack(kind, local, hit) : hero.punch(local, hit);
    if (!ok) hit();
    wait(0.9).then(hit); // safety net (game clock, so a quit run never resumes)
  });
}
const heroGuard = (on) => hero.guard && hero.guard(on);
const heroCharge = (k) => hero.setCharge && hero.setCharge(k);
let dodgeSide = 1;
function heroDodge() {
  dodgeSide = -dodgeSide;
  if (hero.dodge) return hero.dodge(dodgeSide);
  // fallback for the old hero: slide sideways and back
  const base = hero.root.position.clone();
  tween(0.4, (k) => { hero.root.position.x = base.x + Math.sin(k * Math.PI) * 1.1 * dodgeSide; });
}

// ---------------------------------------------------------------------------
// Input: DODGE (left) + ATTACK/BLOCK (right), keyboard Space and Enter
// ---------------------------------------------------------------------------
const presses = [];
let actHeld = false;
let defense = null; // { e, open, used }
const btnDodge = $('btn-dodge');
const btnAct = $('btn-act');

function press(type) {
  if (paused) return;
  presses.push({ type, time: now });
  if (presses.length > 30) presses.shift();
  if (defense && !defense.used) {
    defense.used = true;
    if (type === 'dodge') heroDodge();
    else {
      heroGuard(true);
      setTimeout(() => { if (!state.stance) heroGuard(false); }, 380);
    }
  }
}
function bindBtn(btn, type) {
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btn.classList.add('pressed');
    if (type === 'act') actHeld = true;
    press(type);
  });
  const up = () => {
    btn.classList.remove('pressed');
    if (type === 'act') actHeld = false;
  };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
}
bindBtn(btnDodge, 'dodge');
bindBtn(btnAct, 'act');
// while the action buttons are up, a tap anywhere on the game screen counts as ATTACK / BLOCK (and holding
// it charges Cleave). Buttons (DODGE, ATTACK itself, settings), overlays and panels keep their own meaning.
let screenHold = false;
$('app').addEventListener('pointerdown', (e) => {
  if (!$('act-btns').classList.contains('show') || paused || isSettingsOpen()) return;
  if (e.target.closest('button, a, input, .overlay.show, .cmd-panel, .runinfo-box, #settings')) return;
  screenHold = true;
  btnAct.classList.add('pressed');
  actHeld = true;
  press('act');
});
const screenUp = () => {
  if (!screenHold) return;
  screenHold = false;
  btnAct.classList.remove('pressed');
  actHeld = false;
};
addEventListener('pointerup', screenUp);
addEventListener('pointercancel', screenUp);
// Space dodges, Enter attacks / blocks (Z and X as alternates); arrows are for menus (keynav.js)
const DODGE_KEYS = ['Space', 'KeyZ'];
const ACT_KEYS = ['Enter', 'NumpadEnter', 'KeyX'];
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (DODGE_KEYS.includes(e.code)) { btnDodge.classList.add('pressed'); press('dodge'); }
  if (ACT_KEYS.includes(e.code)) { btnAct.classList.add('pressed'); actHeld = true; press('act'); }
});
addEventListener('keyup', (e) => {
  if (DODGE_KEYS.includes(e.code)) btnDodge.classList.remove('pressed');
  if (ACT_KEYS.includes(e.code)) { btnAct.classList.remove('pressed'); actHeld = false; }
});

/** mode: 'attack' (only the right button matters) or 'defend' (both) */
function showActButtons(mode) {
  $('act-btns').classList.add('show');
  const defend = mode === 'defend';
  $('btn-act-icon').className = 'pi pi-' + (defend ? 'block' : 'attack');
  $('btn-act-label').textContent = t(defend ? 'block' : 'attack');
  btnAct.classList.toggle('block-mode', defend);
  btnDodge.classList.toggle('dim', !defend);
  btnAct.classList.toggle('cue', !defend);
  btnDodge.classList.remove('cue');
}
function hideActButtons() {
  $('act-btns').classList.remove('show');
}

/** judge an offensive timed press against contact time T */
// timing: base window (s) and the share of it that counts as PERFECT
const TIMING = 0.12, PERFECT = 0.3;
const isNight = () => { try { return !!getDaytime().night; } catch { return false; } };
/** timing reflex with Owl Eyes (wider at night) */
const reflexNow = () => state.stats.reflex * (state.stats.owlEyes && isNight() ? 1.25 : 1)
  * (1 - Math.min(state.cold || 0, 10) * 0.04); // Snowpeak frostbite: every point of Cold narrows the windows
async function judge(open, T, mult = 1) {
  const w = TIMING * reflexNow() * mult;
  await wait(w * 0.5);
  const list = presses.filter((p) => p.time >= open && p.time <= T + w * 0.5);
  // Djinn Lamp relic: once per battle a missed press counts as GOOD
  if (!list.length || list[0].type !== 'act' || list[0].time - T < -w) {
    if (hasRelic('lamp') && !state.lampUsed) { state.lampUsed = true; return 'good'; }
  }
  if (!list.length) return 'miss';
  const p = list[0];
  if (p.type !== 'act') return 'miss';
  const d = p.time - T;
  if (d < -w) return 'miss';
  return Math.abs(d) < w * PERFECT ? 'perfect' : 'good';
}

const RATING_TEXT = { perfect: 'PERFECT!', good: 'GOOD!', miss: 'MISS', parry: 'PARRY!', perfectDodge: 'PERFECT DODGE!', dodge: 'DODGE', block: 'BLOCK', hit: '' };
function rate(r, pos, height = 2.4) {
  state.lastRating = r;
  const text = RATING_TEXT[r] && t('r.' + r);
  if (text) fx.damageNumber(pos, height, text, 'rating ' + (r === 'parry' || r === 'perfectDodge' ? 'perfect' : r === 'dodge' || r === 'block' ? 'good' : r));
  if (r === 'perfect' || r === 'good' || r === 'miss') playSfx(r);
  else if (r === 'parry' || r === 'perfectDodge') playSfx('perfect');
  else if (r === 'dodge' || r === 'block') playSfx('good');
  if ((r === 'perfect' || r === 'parry' || r === 'perfectDodge') && state.stats.vamp) healHero(state.stats.vamp);
  if (r === 'perfect' || r === 'parry' || r === 'perfectDodge') {
    if (state.cold > 0) { state.cold = Math.max(0, state.cold - 1); updateCold(); }
    if (hasRelic('aurora') && isNight()) healHero(1);
    if (hasRelic('scarab')) { state.gold += 1; updateHud(); }
    bumpStreak();
    hitStop = Math.max(hitStop, 0.07); // a tiny freeze sells the perfect
  } else if (r === 'miss') breakStreak();
}

// ---------------------------------------------------------------------------
// Perfect streak: every perfect press in a row adds +10% damage, up to the streak cap
// (5, raised by the Hot Streak power-up). Every 3rd perfect gives 1 EP, also at the cap.
// A miss or a clean hit taken resets it.
// ---------------------------------------------------------------------------
const streakCap = () => state.stats?.streakCap || 5;
const streakMult = () => 1 + Math.min(state.streak || 0, streakCap()) * 0.1;
function bumpStreak() {
  state.streak = Math.min(streakCap(), (state.streak || 0) + 1);
  if (state.streak >= 5 && hasRelic('globe') && !state.globeUsed) {
    state.globeUsed = true;
    for (const o of alive()) o.frozenTurns = Math.max(o.frozenTurns || 0, 1);
    toast(`${ico('frozen')} ${t('globe')}`);
  }
  state.perfects = (state.perfects || 0) + 1;
  if (state.perfects % 3 === 0) {
    state.ep = Math.min(state.stats.maxEp, state.ep + 1);
    fx.damageNumber(hero.root.position, 3.4, `+1${ico('ep')}`, 'crit');
    updateHud();
  }
  showStreak(true);
}
function breakStreak() {
  if ((state.streak || 0) >= 2) { const el = $('streak'); el.classList.add('broke'); setTimeout(() => el.classList.remove('broke'), 400); }
  // Streak Keeper relic: a broken streak keeps half
  state.streak = hasRelic('keeper') ? Math.floor((state.streak || 0) / 2) : 0;
  state.perfects = 0;
  showStreak(false);
}
function showStreak(bump) {
  const el = $('streak'), n = state.streak || 0;
  el.classList.toggle('show', n >= 2);
  if (n < 2) return;
  const max = n >= streakCap();
  el.innerHTML = `<b>×${n}</b><small>${max ? t('streak.max') : t('streak')}</small>`;
  el.classList.toggle('hot', max);
  if (bump) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
}

// timing cue ring that closes onto a point
const cueRings = [];
const ringGeo = new THREE.RingGeometry(0.86, 1, 40);
function cueRing(pos, dur, color = 0xffffff) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, side: THREE.DoubleSide }));
  const target = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.5, depthTest: false, side: THREE.DoubleSide }));
  m.renderOrder = target.renderOrder = 10;
  m.position.copy(pos);
  target.position.copy(pos);
  scene.add(m, target);
  cueRings.push({ m, target, t: 0, dur });
  if (import.meta.env.DEV && window.__rr?.onCue) window.__rr.onCue(dur);
}
function updateCueRings(dt) {
  for (let i = cueRings.length - 1; i >= 0; i--) {
    const r = cueRings[i];
    r.t += dt;
    const k = r.t / r.dur;
    r.m.quaternion.copy(camera.quaternion);
    r.target.quaternion.copy(camera.quaternion);
    r.m.scale.setScalar(Math.max(0.55, 0.55 + 2.2 * (1 - k)));
    r.target.scale.setScalar(0.55);
    r.m.material.opacity = k < 1 ? 0.9 : Math.max(0, 1 - (k - 1) * 6);
    r.target.material.opacity = k < 1 ? 0.5 : Math.max(0, 0.5 - (k - 1) * 3);
    if (k > 1.25) {
      scene.remove(r.m, r.target);
      r.m.material.dispose();
      r.target.material.dispose();
      cueRings.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const save = loadSave();
const state = {
  mode: 'title',
  zone: null,
  battle: 0,
  stats: baseStats(),
  levels: {},
  hp: 20,
  ep: 3,
  enemies: [],
  kills: 0,
  wins: 0,
  heroMove: 0,
  heroFacing: null,
  stance: false,
};
const alive = () => state.enemies.filter((e) => e.alive);
/** enemies you can pick right now (burrowed ones hide under the sand) */
const targetable = () => alive().filter((e) => !e.burrowed);
/** real enemies: mirage decoys never keep a battle going */
const realAlive = () => alive().filter((e) => !e.decoy);
function battleWon() {
  if (realAlive().length) return false;
  for (const d of alive()) vanish(d);
  return true;
}
const facingAngleTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const heroFace = (p) => { state.heroFacing = p ? p.clone() : null; };

async function heroWalk(to, dur) {
  const from = hero.root.position.clone();
  state.heroMove = 1;
  await tween(dur, (k) => hero.root.position.lerpVectors(from, to, easeOut(k)));
  state.heroMove = 0;
}
function frontOf(e, gap = 1.0) {
  // stand to the left of the target (side view from the camera) so it stays visible
  const dir = new THREE.Vector3(-1, 0, 0.45).normalize();
  return e.home.clone().addScaledVector(dir, e.radius + gap);
}
const hitPointOf = (e) => e.home.clone().setY(Math.min(1.2, e.height * 0.5));

// ---------------------------------------------------------------------------
// Damage
// ---------------------------------------------------------------------------
function damageEnemy(e, amount, { crit = false, label = null, pierce = false } = {}) {
  if (!e.alive) return;
  // a mirage copy: the hit is wasted and the copy fades
  if (e.decoy) {
    fx.damageNumber(e.root.position, e.height + 0.4, t('mirage'), 'rating miss');
    vanish(e);
    return;
  }
  // ice armour (Frost Golem): 1 damage per hit, unless Cleave or a x3 streak shatters it
  if (e.iced) {
    if (state.curMove === 'cleave' || state.curMove === 'overhead' || (state.streak || 0) >= 3) {
      e.iced = false;
      fx.damageNumber(e.root.position, e.height + 1.2, t('shatter'), 'rating perfect');
      fx.burst(e.root.position.clone().setY(e.height * 0.6), new THREE.Color(0.75, 0.92, 1), 18, 6);
      playSfx('crit');
      e.def?.onShatter?.(e);
    } else {
      amount = 1 + (state.stats.icePick ? 2 : 0);
      pierce = true;
    }
  }
  // Frozen Edge: perfect hits may freeze the enemy for a turn
  if (state.stats.frozenEdge && state.lastRating === 'perfect' && Math.random() < 0.25) e.frozenTurns = Math.max(e.frozenTurns || 0, 1);
  // prickly enemies (Cactling) prick back when hit up close by Slash / Whirlwind
  if (e.def?.prickly && !pierce && label == null && ['slash', 'whirl', 'chop', 'sweep'].includes(state.curMove)) damageHero(e.def.prickly);
  if (crit && hasRelic('sundisk')) healHero(1);
  // elusive enemies (Wisp) only take full damage from PERFECT presses
  if (e.def?.elusive && state.lastRating !== 'perfect' && state.lastRating !== 'parry' && label == null) {
    amount *= 0.5;
    label = `${Math.max(1, Math.round(amount))}`;
  }
  // Wisp Lantern relic: perfect presses set enemies on fire
  if (hasRelic('lantern') && state.lastRating === 'perfect' && e.burnTurns <= 0) { e.burnTurns = 2; e.burnDmg = Math.max(e.burnDmg || 0, 1); }
  amount = Math.max(1, Math.round(amount - (pierce ? 0 : e.armor || 0)));
  e.hp -= amount;
  e.flash = 0.15;
  e.jolt = 0.2;
  fx.damageNumber(e.root.position, e.height + 0.4, label ?? amount, crit ? 'crit' : '');
  fx.burst(e.root.position.clone().setY(e.height * 0.5), new THREE.Color(1, 1, 0.7), crit ? 10 : 6, 5);
  shake = Math.max(shake, crit ? 0.25 : 0.12);
  if (crit) camPunch = Math.max(camPunch, 0.6);
  playSfx(crit ? 'crit' : 'enemyHit');
  if (e.hp <= 0) killEnemy(e);
}
function rollAtk(mult = 1) {
  const crit = Math.random() < state.stats.crit || (hasRelic('opening') && !state.firstHit);
  state.firstHit = true;
  const critMult = hasRelic('moth') && isNight() ? 2.5 : 2;
  const wild = state.stats.wildHeart && state.hp < state.stats.maxHp / 2 ? 1.5 : 1;
  const atk = state.stats.atk + (state.stats.sunblade && !isNight() ? 2 : 0);
  const cry = state.warcry ? 2 : 1; // War Cry: the next attack hits twice as hard
  return { dmg: atk * mult * streakMult() * wild * cry * (crit ? critMult : 1), crit };
}
function killEnemy(e) {
  e.alive = false;
  e.hp = 0;
  e.charging = null;
  state.kills++;
  // gold scales with how tough the monster was (its level is baked into maxHp)
  const gold = Math.round((e.boss ? 25 : Math.max(1, Math.round(e.maxHp / 3)) + (state.stats.forager || 0)) * (hasRelic('purse') ? 1.5 : 1) * (state.stats.treasure ? 1.25 : 1));
  state.gold += gold;
  fx.damageNumber(e.root.position, e.height + 1.0, `${ico('coin')}+${gold}`, 'gold');
  updateHud();
  playSfx('enemyDie');
  fx.burst(e.root.position.clone().setY(e.radius), e.mats[0]?.color ?? new THREE.Color(1, 1, 1), 16, 7);
  const s0 = e.root.scale.x;
  tween(0.3, (k) => e.root.scale.set(s0 * (1 + k * 0.5), s0 * Math.max(0.001, 1 - k), s0 * (1 + k * 0.5))).then(() => scene.remove(e.root));
  // beating the boss clears the zone: whatever he summoned poofs away with him
  if (e.boss) for (const o of alive()) vanish(o);
  if (!realAlive().length) { slowMo = 0.7; camPunch = 1; } // last kill of the battle
}
function vanish(e) {
  e.alive = false;
  e.charging = null;
  fx.burst(e.root.position.clone().setY(e.radius), new THREE.Color(1, 1, 1), 10, 5);
  const s0 = e.root.scale.x;
  tween(0.25, (k) => e.root.scale.setScalar(s0 * Math.max(0.001, 1 - k))).then(() => scene.remove(e.root));
}
/** a missed attack press leaves you open: the target gets a quick counter-hit */
function missCounter(e) {
  if (!e || !e.alive || e.decoy || e.burrowed) return;
  const dmg = Math.max(1, Math.ceil(e.atk * 0.5));
  fx.damageNumber(e.root.position, e.height + 1.2, t('counter'), 'rating miss');
  e.jolt = 0.3;
  damageHero(dmg);
}
function damageHero(amount) {
  amount = Math.max(1, amount - state.stats.guard - (state.stats.glacier ? 1 : 0));
  state.hp = Math.max(0, state.hp - amount);
  if (state.hp <= 0 && hasRelic('phoenix') && !state.phoenixUsed) {
    state.phoenixUsed = true;
    state.hp = 1;
    toast(t('phoenix'));
  }
  // down to 0: the K.O. animation starts right away (the run's lose screen follows when the turn ends)
  if (state.hp <= 0 && hero.ko) hero.ko();
  else hero.hurt();
  playSfx('hurt');
  shake = 0.35;
  fx.damageNumber(hero.root.position, 2.7, '-' + amount, 'player');
  updateHud();
}
function healHero(n) {
  const before = state.hp;
  state.hp = Math.min(state.stats.maxHp, state.hp + n);
  if (state.hp > before) {
    fx.damageNumber(hero.root.position, 2.9, '+' + (state.hp - before), 'heal');
    playSfx('heal');
  }
  updateHud();
}

// ---------------------------------------------------------------------------
// Enemy strike resolution (DODGE / BLOCK / PARRY)
// ---------------------------------------------------------------------------
async function strike(e, { damage, dodge = 1, block = 1, parry = true, thorns = 0, burn = 0, poison = 0, scorched = false, freezeGuard = false, cold = 0 } = {}) {
  if (state.frozenGuard) { block = 0; parry = false; } // guard frozen: only dodging works until your turn
  const T = now;
  const open = defense ? defense.open : T - 1;
  const S = state.stats;
  const base = TIMING * reflexNow();
  const wD = base * dodge * S.dodgeWin;
  const wB = base * block * S.blockWin * (state.stance ? 1.4 : 1);
  await wait(Math.max(wD, wB, 0.06) * 0.5);
  let result = 'hit';
  let pressed = false;
  if (dodge > 0 || block > 0) {
    const list = presses.filter((p) => p.time >= open && p.time <= T + Math.max(wD, wB) * 0.5);
    if (list.length) {
      pressed = true;
      const p = list[0];
      const d = p.time - T;
      if (p.type === 'dodge' && dodge > 0 && d >= -wD && d <= wD * 0.5) result = Math.abs(d) < wD * PERFECT ? 'perfectDodge' : 'dodge';
      if (p.type === 'act' && block > 0 && d >= -wB && d <= wB * 0.5) result = parry && Math.abs(d) < wB * PERFECT ? 'parry' : 'block';
    }
  }
  if (defense) { defense.open = now; defense.used = false; }
  if (state.hp <= 0) return result;

  let dmg = Math.max(1, Math.round(damage ?? e.atk));
  if (e.weakNext) { e.weakNext = false; dmg = Math.max(1, Math.round(dmg * 0.6)); }
  if (e.trait === 'enraged' && e.hp < e.maxHp / 2) dmg = Math.round(dmg * 1.5);
  // Sandstorm Cloak: each enemy's first attack in a battle may miss
  if (result === 'hit' && S.cloak && !e.cloakTried) {
    e.cloakTried = true;
    if (Math.random() < 0.5) { fx.damageNumber(HERO_HOME, 3, t('r.miss'), 'rating good'); return 'dodge'; }
  }
  if (result === 'hit') {
    if (pressed) rate('miss', HERO_HOME, 3);
    else breakStreak();
    if (S.sap && !state.sapUsed) {
      // Sap Shield: the first hit each battle is soaked up
      state.sapUsed = true;
      fx.damageNumber(HERO_HOME, 3, ico('sap'), 'good');
      return 'block';
    }
    if (hasRelic('bark') && !state.barkUsed) { state.barkUsed = true; dmg = Math.max(1, dmg - 2); }
    damageHero(dmg);
    if (burn > 0) { state.heroBurn = Math.max(state.heroBurn || 0, burn); fx.damageNumber(HERO_HOME, 3.4, ico('burn'), 'player'); }
    if (freezeGuard) { state.frozenGuard = true; fx.damageNumber(HERO_HOME, 3.6, `${ico('frozen')}${t('frozenGuard')}`, 'player'); }
    if (cold > 0 && state.zone?.id === 'snow') { state.cold = (state.cold || 0) + cold; updateCold(); }
    if (poison > 0 && !S.antidote) { state.heroPoison = Math.max(state.heroPoison || 0, poison); fx.damageNumber(HERO_HOME, 3.4, ico('poison'), 'player'); }
    if (scorched && !S.antidote && !isNight() && state.ep > 0) { state.ep--; fx.damageNumber(HERO_HOME, 3.8, `${ico('scorched')}-1${ico('ep')}`, 'player'); updateHud(); }
    if (S.bramble && e.alive) damageEnemy(e, S.bramble, { label: ico('bramble') + S.bramble, pierce: true });
    if (e.trait === 'vampiric' && e.alive) { e.hp = Math.min(e.maxHp, e.hp + dmg); fx.damageNumber(e.root.position, e.height + 0.6, '+' + dmg, 'heal'); }
  } else if (result === 'dodge' || result === 'perfectDodge') {
    rate(result, HERO_HOME, 3);
    if (result === 'perfectDodge') {
      if (S.mirageStep && e.alive) damageEnemy(e, S.atk, { label: ico('mirage-step') + S.atk, pierce: true });
      state.ep = Math.min(S.maxEp, state.ep + S.dodgeEp);
      fx.damageNumber(HERO_HOME, 3.5, `+${S.dodgeEp} EP`, 'crit');
      updateHud();
    }
  } else if (result === 'block') {
    rate('block', HERO_HOME, 3);
    if (S.glacier) healHero(1);
    const chip = S.noChip ? 0 : Math.ceil(dmg * 0.25);
    if (chip > 0) damageHero(chip);
    if (thorns > 0) damageHero(thorns); // spiky attacks punish blocking
    if (S.thorns && e.alive) damageEnemy(e, 2 * S.thorns, { label: ico('thorns') + 2 * S.thorns });
  } else if (result === 'parry') {
    hero.parry && hero.parry();
    rate('parry', HERO_HOME, 3);
    playSfx('reflect');
    if (thorns > 0) damageHero(thorns);
    if (hasRelic('leech')) healHero(2);
    if (e.alive) {
      const mult = S.counter * (state.stance ? 2 : 1);
      damageEnemy(e, S.atk * mult + (S.thorns ? 2 * S.thorns : 0), { crit: true });
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Sword moveset
// ---------------------------------------------------------------------------
const MOVES = {
  sword: [
    { id: 'slash', icon: 'slash', get name() { return t('mv.slash'); }, desc: () => t('mv.slash.d', { n: state.stats.combo }), cost: () => 0, target: true },
    { id: 'lunge', icon: 'lunge', get name() { return t('mv.lunge'); }, desc: () => t('mv.lunge.d'), cost: () => state.stats.lungeCost, target: true },
    { id: 'cleave', icon: 'cleave', get name() { return t('mv.cleave'); }, desc: () => t('mv.cleave.d'), cost: () => state.stats.cleaveCost, target: true },
    { id: 'whirl', icon: 'whirl', get name() { return t('mv.whirl'); }, desc: () => t('mv.whirl.d'), cost: () => state.stats.whirlCost, target: false },
    { id: 'stance', icon: 'stance', get name() { return t('mv.stance'); }, desc: () => t('mv.stance.d'), cost: () => 0, target: false },
  ],
  // the axe: few presses, big numbers. Holding is its thing.
  axe: [
    { id: 'chop', icon: 'chop', get name() { return t('mv.chop'); }, desc: () => t('mv.chop.d'), cost: () => 0, target: true },
    { id: 'overhead', icon: 'overhead', get name() { return t('mv.overhead'); }, desc: () => t('mv.overhead.d'), cost: () => state.stats.overheadCost, target: true },
    { id: 'throw', icon: 'throw', get name() { return t('mv.throw'); }, desc: () => t('mv.throw.d'), cost: () => state.stats.throwCost, target: true },
    { id: 'sweep', icon: 'sweep', get name() { return t('mv.sweep'); }, desc: () => t('mv.sweep.d'), cost: () => state.stats.sweepCost, target: false },
    { id: 'warcry', icon: 'warcry', get name() { return t('mv.warcry'); }, desc: () => t('mv.warcry.d'), cost: () => 0, target: false },
  ],
};

// a run starts with two simple moves; the rest are found along the way (power-up picks, the seller)
const START_MOVES = { sword: ['slash', 'lunge'], axe: ['chop', 'overhead'] };
const lockedMoves = () => (MOVES[state.weapon] || MOVES.sword).filter((m) => !state.moves.has(m.id));
const moveCard = (m) => ({
  id: 'move-' + m.id, move: m.id, icon: m.icon, rarity: 'rare', isMove: true,
  get name() { return m.name; }, desc: () => t('choice.newMove'),
  apply: () => { state.moves.add(m.id); },
});

let cmdRedraw = null; // re-renders the open command menu after a language switch
let cmdMain = false; // the main move list is showing (taps on the hero / a monster open their close-up)
function chooseCommand() {
  return new Promise((resolve) => {
    const panel = $('cmd-panel');
    const grid = $('cmd-grid');
    const moves = (MOVES[save.equipped.weapon] || MOVES.sword).filter((m) => state.moves.has(m.id));
    const showMain = () => {
      camGoal = CAM_BATTLE;
      cmdRedraw = showMain;
      cmdMain = true;
      $('cmd-title').textContent = t('cmd.turn');
      grid.innerHTML = '';
      setTargets(null);
      for (const c of moves) {
        const cost = c.cost();
        const b = document.createElement('button');
        const reach = !c.target || c.id === 'lunge' || targetable().some((x) => !x.high); // flyers above are out of a sword's reach
        b.className = 'cmd' + (cost > state.ep || !reach ? ' disabled' : '');
        b.innerHTML = `<span class="ic">${ico(c.icon)}</span><span class="tx"><div class="nm">${c.name}</div></span>${cost ? `<span class="cost">${cost}${ico('ep')}</span>` : ''}`;
        b.onclick = () => (c.target ? showTargets(c) : done({ cmd: c }));
        grid.appendChild(b);
      }
    };
    const showTargets = (c) => {
      const list = targetable().filter((x) => !(x.high && ['slash', 'cleave', 'chop', 'overhead'].includes(c.id)));
      if (!list.length) return done({ cmd: null });
      if (list.length === 1) return done({ cmd: c, target: list[0] });
      cmdRedraw = () => showTargets(c);
      cmdMain = false;
      $('cmd-title').innerHTML = `${ico(c.icon)}${t('cmd.pick', { move: c.name })}`;
      grid.innerHTML = '';
      for (const e of list) {
        const b = document.createElement('button');
        b.className = 'cmd';
        b.innerHTML = `<span class="ic">${ico(e.charging ? 'warn' : 'target')}</span><span class="tx"><div class="nm">${e.hideBar || state.weather === 'blizzard' ? '???' : tx(e.name)}</div></span>`;
        b.onpointerenter = b.onfocus = () => { setTargets(e); camGoal = targetCam([e]); };
        b.onclick = () => done({ cmd: c, target: e });
        grid.appendChild(b);
      }
      const back = document.createElement('button');
      back.className = 'cmd back';
      back.innerHTML = `<span class="ic">${ico('back')}</span><span class="tx"><div class="nm">${t('cmd.back')}</div></span>`;
      back.onclick = showMain;
      grid.appendChild(back);
      setTargets(list);
      camGoal = targetCam(list); // cinematic close-up on the enemies while choosing
    };
    const done = (choice) => {
      camGoal = CAM_BATTLE;
      panel.classList.remove('show');
      setTargets(null);
      cmdRedraw = null;
      cmdMain = false;
      resolve(choice);
    };
    showMain();
    panel.classList.add('show');
  });
}

function applyBurn(tgt) {
  if (state.stats.burn && tgt.alive) {
    tgt.burnTurns = 2;
    tgt.burnDmg = state.stats.burn;
  }
}

async function doSlash(tgt) {
  state.curMove = 'slash';
  showActButtons('attack');
  await heroWalk(frontOf(tgt), 0.4);
  heroFace(tgt.home);
  // the free move: steady hits (x0.8 each, no ramp-up). The finisher only comes with the Flurry power-up.
  let hits = 0;
  const hp = hitPointOf(tgt);
  while (tgt.alive) {
    const open = now;
    cueRing(hp, 0.4);
    await wait(0.3);
    await heroAttack('slash', hp);
    hits++;
    const { dmg, crit } = rollAtk(0.8);
    damageEnemy(tgt, dmg, { crit });
    applyBurn(tgt);
    const r = await judge(open, now);
    rate(r, tgt.root.position, tgt.height + 1.2);
    if (r === 'miss') missCounter(tgt);
    if (r === 'miss' || !tgt.alive) break;
    if (hits >= state.stats.combo) {
      if (state.stats.finisher) {
        await wait(0.08);
        await heroAttack('thrust', hp);
        damageEnemy(tgt, rollAtk(r === 'perfect' ? 1.5 : 1).dmg, { crit: true });
        fx.damageNumber(tgt.root.position, tgt.height + 1.8, t('finisher'), 'rating perfect');
      }
      break;
    }
  }
  hideActButtons();
  await wait(0.25);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}

async function doLunge(tgt) {
  state.curMove = 'lunge';
  state.ep -= state.stats.lungeCost;
  updateHud();
  showActButtons('attack');
  await heroWalk(frontOf(tgt, 2.2), 0.35);
  heroFace(tgt.home);
  const hp = hitPointOf(tgt);
  const open = now;
  const dur = 0.7;
  cueRing(hp, dur);
  heroCharge(0.4);
  await wait(dur);
  const r = await judge(open, now);
  heroCharge(0);
  rate(r, tgt.root.position, tgt.height + 1.2);
  // dash in and stab
  const from = hero.root.position.clone();
  const to = frontOf(tgt, 0.7);
  tween(0.12, (k) => hero.root.position.lerpVectors(from, to, k));
  await heroAttack('thrust', hp);
  const mult = r === 'perfect' ? 4 : r === 'good' ? 2.2 : 0.6;
  if (r === 'perfect' && tgt.alive) tgt.weakNext = true; // knocked back: its next attack is weaker
  if (r === 'miss') missCounter(tgt);
  const { dmg, crit } = rollAtk(mult);
  damageEnemy(tgt, dmg, { crit: crit || r === 'perfect', pierce: true });
  hideActButtons();
  await wait(0.3);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}

/** hold ATTACK, let go while the meter is full: returns 0..1 (1 = let go in the full window) */
async function holdCharge(fillTime) {
  const meter = $('meter'), fill = $('meter-fill');
  meter.classList.add('show');
  const start = now;
  while (!actHeld && now - start < 4) await nextFrame();
  if (actHeld) playSfx('charge', { dur: fillTime });
  let charge = 0, full = 0, last = now;
  const fullWindow = 0.38 * state.stats.reflex;
  while (actHeld) {
    await nextFrame();
    const dt = now - last;
    last = now;
    if (charge < 1) charge = Math.min(1, charge + dt / fillTime);
    else {
      full += dt;
      if (full > fullWindow) {
        charge = 0;
        full = 0;
        fx.damageNumber(hero.root.position, 2.9, t('tooLong'), 'rating miss');
      }
    }
    fill.style.width = charge * 100 + '%';
    meter.classList.toggle('full', charge >= 1);
    heroCharge(charge);
  }
  stopSfx('charge');
  meter.classList.remove('show', 'full');
  fill.style.width = '0%';
  return charge;
}
/** a heavy blow that stops a charging enemy's big move */
async function staggerCheck(tgt) {
  if (tgt.alive && tgt.charging) {
    const atk = tgt.charging;
    tgt.charging = null;
    fx.damageNumber(tgt.root.position, tgt.height + 1.8, t('stagger'), 'rating perfect');
    try { await atk.chargeCancel?.(tgt.ctx); } catch (err) { console.error(err); }
  }
}

// ============================== AXE ==============================
/** Chop (free): one heavy swing, one press */
async function doChop(tgt) {
  state.curMove = 'chop';
  showActButtons('attack');
  await heroWalk(frontOf(tgt), 0.4);
  heroFace(tgt.home);
  const hp = hitPointOf(tgt);
  const open = now;
  cueRing(hp, 0.55);
  heroCharge(0.5); // the axe goes back...
  await wait(0.45);
  heroCharge(0);
  await heroAttack('slash', hp); // ...and comes down
  const r = await judge(open, open + 0.55);
  rate(r, tgt.root.position, tgt.height + 1.2);
  const { dmg, crit } = rollAtk(r === 'perfect' ? 2.5 : r === 'good' ? 1.5 : 0.6);
  damageEnemy(tgt, dmg, { crit });
  if (r !== 'miss') applyBurn(tgt);
  if (r === 'perfect') shake = Math.max(shake, 0.3);
  if (r === 'miss') missCounter(tgt);
  hideActButtons();
  await wait(0.3);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}
/** Overhead: hold, let go when full. Through armour, breaks ice, stops a charging enemy */
async function doOverhead(tgt) {
  state.curMove = 'overhead';
  state.ep -= state.stats.overheadCost;
  updateHud();
  showActButtons('attack');
  await heroWalk(frontOf(tgt, 1.1), 0.4);
  heroFace(tgt.home);
  hero.setExpression('determined', 10);
  const charge = await holdCharge(0.9);
  const perfect = charge >= 1;
  rate(perfect ? 'perfect' : charge > 0.6 ? 'good' : 'miss', hero.root.position, 2.9);
  hero.setExpression('angry', 0.6);
  await heroAttack('overhead', hitPointOf(tgt));
  heroCharge(0);
  const { dmg, crit } = rollAtk(perfect ? 4 + state.stats.overheadBonus : 0.6 + charge * 2);
  damageEnemy(tgt, dmg, { crit: crit || perfect, pierce: true });
  if (perfect) shake = 0.5;
  await staggerCheck(tgt);
  hideActButtons();
  await wait(0.35);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}
// the thrown axe: the weapon frames from the hero atlas, spinning
let axeFrames = null;
const axeTex = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'sprites/hero.png', (tx) => { tx.magFilter = tx.minFilter = THREE.NearestFilter; });
axeTex.colorSpace = THREE.SRGBColorSpace;
fetch(import.meta.env.BASE_URL + 'sprites/hero.json').then((r) => r.json()).then((m) => { axeFrames = m; }).catch(() => {});
function flyingAxe() {
  const tex = axeTex.clone();
  const m = axeFrames;
  const f = m?.frames?.weapon_axe_0;
  if (f && tex.image) {
    const W = tex.image.width, H = tex.image.height;
    tex.repeat.set(f.w / W, f.h / H);
    tex.offset.set(f.x / W, 1 - (f.y + f.h) / H);
  }
  tex.needsUpdate = true;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.setScalar(44 * (2.2 / 32)); // hero pixel size
  s.renderOrder = 5;
  scene.add(s);
  return s;
}
async function axeFly(axe, from, to, dur, arc = 0.8) {
  await tween(dur, (k) => {
    axe.position.lerpVectors(from, to, k);
    axe.position.y += Math.sin(k * Math.PI) * arc;
    axe.material.rotation = -k * Math.PI * 4 * dur; // spins as it flies
  });
}
/** Throw: reaches anything, flyers too. It spins back: press again to catch it */
async function doThrow(tgt) {
  state.curMove = 'throw';
  state.ep -= state.stats.throwCost;
  updateHud();
  showActButtons('attack');
  heroFace(tgt.home);
  const hp = hitPointOf(tgt);
  if (tgt.high) hp.y = tgt.body.position.y + tgt.height * 0.4;
  heroCharge(0.6);
  await wait(0.25);
  heroCharge(0);
  await heroAttack('thrust', hp);
  hero.setWeapon(null);
  const hand = hero.root.position.clone().setY(1.4);
  const axe = flyingAxe();
  const dur = 0.55, open = now;
  cueRing(hp, dur);
  await axeFly(axe, hand, hp, dur);
  const r = await judge(open, open + dur);
  rate(r, tgt.root.position, tgt.height + 1.2);
  const mult = r === 'perfect' ? 2.5 : r === 'good' ? 1.5 : 0.5;
  let { dmg, crit } = rollAtk(mult);
  damageEnemy(tgt, dmg, { crit });
  let last = hp;
  // Boomerang: it bounces on to a second enemy for half damage
  const other = state.stats.throwBounce && targetable().find((x) => x !== tgt);
  if (other && r !== 'miss') {
    const hp2 = hitPointOf(other);
    if (other.high) hp2.y = other.body.position.y + other.height * 0.4;
    await axeFly(axe, hp, hp2, 0.3, 0.4);
    ({ dmg, crit } = rollAtk(mult * 0.5));
    damageEnemy(other, dmg, { crit });
    last = hp2;
  }
  // the catch
  const back = 0.6, open2 = now;
  cueRing(hand, back);
  await axeFly(axe, last, hand, back, 0.6);
  const c = await judge(open2, open2 + back);
  scene.remove(axe);
  axe.material.map.dispose();
  axe.material.dispose();
  hero.setWeapon('axe');
  if (c === 'perfect') {
    state.ep = Math.min(state.stats.maxEp, state.ep + 1);
    fx.damageNumber(hero.root.position, 2.6, '+1 EP', 'heal');
    rate('perfect', hero.root.position, 3.2);
  } else if (c === 'miss') {
    fx.damageNumber(hero.root.position, 3.2, t('ouch'), 'rating miss');
    damageHero(1); // the handle bonks him
  } else rate('good', hero.root.position, 3.2);
  updateHud();
  hideActButtons();
  await wait(0.3);
  heroFace(null);
}
/** Sweep: hold, let go when full; hits everyone */
async function doSweep() {
  state.curMove = 'sweep';
  state.ep -= state.stats.sweepCost;
  updateHud();
  showActButtons('attack');
  const targets = targetable();
  if (!targets.length) return;
  const center = targets.reduce((a, e) => a.add(e.home), new THREE.Vector3()).multiplyScalar(1 / targets.length);
  const spot = HERO_HOME.clone().lerp(center, 0.55);
  await heroWalk(spot, 0.4);
  const charge = await holdCharge(1.0);
  const perfect = charge >= 1;
  rate(perfect ? 'perfect' : charge > 0.6 ? 'good' : 'miss', spot, 3);
  await heroAttack('spin', null);
  heroCharge(0);
  fx.ring(spot, 4.5, 0xffffff, 0.35);
  const mult = perfect ? 2.2 : 0.5 + charge * 1.2;
  for (const e of targetable()) {
    const { dmg, crit } = rollAtk(mult);
    damageEnemy(e, dmg, { crit });
  }
  if (perfect) shake = Math.max(shake, 0.35);
  hideActButtons();
  await wait(0.3);
  await heroWalk(HERO_HOME, 0.4);
}
/** War Cry (free): +1 EP and the next attack hits x2 */
async function doWarcry() {
  state.warcry = true;
  state.ep = Math.min(state.stats.maxEp, state.ep + 1);
  hero.attack?.('overhead', null);
  hero.setExpression('angry', 1.2);
  shake = Math.max(shake, 0.25);
  fx.ring(hero.root.position.clone().setY(1.2), 3, 0xff6a3a, 0.4);
  fx.damageNumber(hero.root.position, 3.2, t('warcry'), 'crit');
  fx.damageNumber(hero.root.position, 2.6, '+1 EP', 'heal');
  playSfx('crit');
  updateHud();
  await wait(0.9);
}

async function doCleave(tgt) {
  state.curMove = 'cleave';
  state.ep -= state.stats.cleaveCost;
  updateHud();
  showActButtons('attack');
  await heroWalk(frontOf(tgt, 1.1), 0.4);
  heroFace(tgt.home);
  hero.setExpression('determined', 10);
  const charge = await holdCharge(1.1);
  const perfect = charge >= 1;
  // full charge = the big hit; letting go early still scales up to x3
  const mult = perfect ? 4.5 + (state.stats.cleaveBonus || 0) : 0.7 + charge * 2.3;
  rate(perfect ? 'perfect' : charge > 0.6 ? 'good' : 'miss', hero.root.position, 2.9);
  hero.setExpression('angry', 0.6);
  await heroAttack('overhead', hitPointOf(tgt));
  heroCharge(0);
  const { dmg, crit } = rollAtk(mult);
  damageEnemy(tgt, dmg, { crit: crit || perfect, pierce: true }); // a heavy blow: goes through armour
  if (perfect) shake = 0.5;
  await staggerCheck(tgt);
  hideActButtons();
  await wait(0.35);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}

async function doWhirl() {
  state.curMove = 'whirl';
  state.ep -= state.stats.whirlCost;
  updateHud();
  showActButtons('attack');
  const targets = targetable();
  if (!targets.length) return;
  const center = targets.reduce((a, e) => a.add(e.home), new THREE.Vector3()).multiplyScalar(1 / targets.length);
  const spot = HERO_HOME.clone().lerp(center, 0.55);
  await heroWalk(spot, 0.4);
  for (let h = 0; h < state.stats.whirlHits; h++) {
    const open = now;
    cueRing(spot.clone().setY(1.1), 0.6);
    await wait(0.6);
    const r = await judge(open, now);
    rate(r, spot, 3);
    await heroAttack('spin', null);
    fx.ring(spot, 4.5, 0xffffff, 0.35);
    const mult = r === 'perfect' ? 2 : r === 'good' ? 1 : 0.5;
    for (const e of targetable()) {
      const { dmg, crit } = rollAtk(mult);
      damageEnemy(e, dmg, { crit });
    }
    if (!alive().length) break;
    await wait(0.15);
  }
  hideActButtons();
  await wait(0.3);
  await heroWalk(HERO_HOME, 0.4);
}

async function doStance() {
  state.stance = true;
  state.ep = Math.min(state.stats.maxEp, state.ep + 2);
  heroGuard(true);
  hero.setExpression('determined', 1.2);
  fx.damageNumber(hero.root.position, 3.2, t('stance'), 'crit');
  fx.damageNumber(hero.root.position, 2.6, '+2 EP', 'heal');
  updateHud();
  await wait(0.9);
}

async function playerTurn(first) {
  if (state.zone?.id === 'snow') {
    // frostbite: Cold builds every round (2 in the Wyrm's blizzard, every other round under the aurora)
    state.round = (state.round || 0) + 1;
    let add = state.weather === 'blizzard' ? 2 : isNight() && state.round % 2 ? 0 : 1;
    if (state.stats.scarf && state.round <= 3) add = 0;
    if (state.stats.cocoa) { state.coldPart = (state.coldPart || 0) + add / 2; add = Math.floor(state.coldPart); state.coldPart -= add; }
    if (!first && add) state.cold = Math.min(hasRelic('locket') ? 3 : 10, (state.cold || 0) + add);
    updateCold();
  }
  state.frozenGuard = false;
  if (state.stats.juice && state.hp < state.stats.maxHp) healHero(state.stats.juice);
  if (state.heroPoison > 0) {
    // venom (Dunestinger): 1 damage at the start of each turn
    state.heroPoison--;
    damageHero(1);
    fx.damageNumber(HERO_HOME, 3.4, ico('poison'), 'player');
    await wait(0.4);
    if (state.hp <= 0) return;
  }
  if (state.heroBurn > 0) {
    // burning (Warden's Wildfire): 1 damage at the start of each turn
    state.heroBurn--;
    damageHero(1);
    await wait(0.4);
    if (state.hp <= 0) return;
  }
  if (state.stance) {
    state.stance = false;
    heroGuard(false);
  }
  if (!first) state.ep = Math.min(state.stats.maxEp, state.ep + state.stats.epRegen);
  updateHud();
  hero.setExpression('determined');
  const { cmd, target } = await chooseCommand();
  if (!cmd) return; // nothing left to fight
  if (cmd.id === 'slash') await doSlash(target);
  else if (cmd.id === 'lunge') await doLunge(target);
  else if (cmd.id === 'cleave') await doCleave(target);
  else if (cmd.id === 'whirl') await doWhirl();
  else if (cmd.id === 'stance') await doStance();
  else if (cmd.id === 'chop') await doChop(target);
  else if (cmd.id === 'overhead') await doOverhead(target);
  else if (cmd.id === 'throw') await doThrow(target);
  else if (cmd.id === 'sweep') await doSweep();
  if (cmd.id === 'warcry') await doWarcry();
  else state.warcry = false; // the shout lasts for one attack
}

// ---------------------------------------------------------------------------
// Enemies (zone definitions → instances)
// ---------------------------------------------------------------------------
let hintTimer = null;
function hint(text) {
  const h = $('hint');
  h.innerHTML = tx(text).replace('⚠', ico('warn')); // zone scripts still pass a ⚠ glyph
  h.classList.add('show');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => h.classList.remove('show'), 1000);
}

async function enemyHop(e, to, dur, height) {
  const from = e.root.position.clone();
  playSfx('slimeHop');
  await tween(dur, (k) => {
    e.root.position.lerpVectors(from, to, k);
    e.root.position.y = from.y + (to.y - from.y) * k + Math.sin(k * Math.PI) * height;
    const s = 1 + Math.sin(k * Math.PI) * 0.15;
    e.body.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
  });
  e.root.position.copy(to);
  e.body.scale.set(1, 1, 1);
}
async function enemyMove(e, to, dur) {
  const from = e.root.position.clone();
  await tween(dur, (k) => e.root.position.lerpVectors(from, to, easeOut(k)));
}

function makeCtx(e) {
  return {
    e, THREE, scene, fx,
    heroHome: HERO_HOME,
    heroPos: () => hero.root.position.clone(),
    enemies: alive,
    wait: (s) => wait(s * (e.tempo || 1)),
    tween: (d, fn) => tween(d * (e.tempo || 1), fn),
    nextFrame, rand,
    now: () => now,
    hop: (to, dur, h = 1) => enemyHop(e, to, dur, h),
    moveTo: (to, dur = 0.4) => enemyMove(e, to, dur),
    goHome: (dur = 0.5) => enemyHop(e, e.home, dur, 1.2),
    hint,
    // from the Forest on, some attacks show no ring: read the animation instead
    cue: (pos, dur, col) => (e.noRing
      ? (import.meta.env.DEV && window.__rr?.onCue ? window.__rr.onCue(dur * (e.tempo || 1)) : null)
      : cueRing(pos, dur * (e.tempo || 1), col)),
    strike: (o) => strike(e, o),
    shake: (a = 0.3) => { shake = Math.max(shake, a); },
    sfx: (name, opt) => playSfx(name, opt),
    summon: (id) => summon(id),
    /** a mirage copy of this enemy (identical look, poofs when hit, never acts) */
    decoy: (home) => {
      if (!home) {
        const free = SLOTS[3].filter((sl) => !alive().some((x) => x.home.distanceTo(sl) < (x.boss ? 2.2 : 1.2)));
        if (alive().length >= 5) return null;
        // a free arena slot, or else a spot beside the original
        home = free.length ? free[Math.floor(Math.random() * free.length)]
          : e.home.clone().add(new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 0.6), 0, (Math.random() - 0.5) * 1.6));
      }
      const d = spawnEnemy(e.typeId, home, battleLevel());
      if (!d) return null;
      d.decoy = true;
      d.mirrorOf = e;
      d.maxHp = e.maxHp;
      d.hp = e.hp;
      buildEnemyHud();
      return d;
    },
    /** show the boss riddle: e.g. ['block', 'dodge', 'block'] (null hides); mark(i) highlights the current symbol */
    riddle: (list) => showRiddle(list),
    riddleMark: (i) => markRiddle(i),
    /** screen weather overlay: 'sandstorm' or null */
    weather: (kind) => setWeather(kind),
    healEnemy: (x, n) => {
      x.hp = Math.min(x.maxHp, x.hp + n);
      fx.damageNumber(x.root.position, x.height + 0.6, '+' + n, 'heal');
    },
  };
}

/** 0 = Plains, 1 = Forest, 2 = Desert... */
const zoneTier = () => Math.max(0, ZONES.findIndex((z) => z.id === state.zone?.id));
const battleLevel = () => (1 + (state.battle - 1) * 0.2) * (1 + zoneTier() * 0.35);

function spawnEnemy(typeId, home, lvl = battleLevel()) {
  const def = state.zone.enemies[typeId];
  if (!def) { console.error('unknown enemy', typeId); return null; }
  const e = {
    typeId, def,
    name: def.name,
    maxHp: Math.round(def.hp * lvl),
    hp: Math.round(def.hp * lvl),
    atk: Math.max(1, Math.round(def.atk * (1 + (lvl - 1) * 0.45))),
    radius: def.radius ?? 0.7,
    height: def.height ?? 1.4,
    boss: !!def.boss,
    armor: def.armor || 0,
    alive: true,
    busy: false,
    charging: null,
    burnTurns: 0, burnDmg: 0,
    flash: 0, jolt: 0,
    t: Math.random() * 10,
    root: new THREE.Group(),
    body: new THREE.Group(),
    home: home.clone(),
    mats: [],
    data: {},
  };
  e.root.add(e.body);
  e.shadow = blobShadow(e.radius * 2.8);
  e.root.add(e.shadow);
  try { def.build(e, kit); } catch (err) { console.error('build failed', typeId, err); }
  e.ctx = makeCtx(e);
  e.root.position.copy(home);
  e.root.rotation.y = facingAngleTo(home, HERO_HOME);
  e.root.scale.setScalar(0.01);
  scene.add(e.root);
  state.enemies.push(e);
  tween(0.35, (k) => e.root.scale.setScalar(Math.max(0.01, easeOut(k))));
  buildEnemyHud();
  return e;
}

const SLOTS = {
  1: [new THREE.Vector3(0.9, 0, -2.2)],
  2: [new THREE.Vector3(-0.9, 0, -2.6), new THREE.Vector3(2.3, 0, -1.4)],
  3: [new THREE.Vector3(-2.0, 0, -2.6), new THREE.Vector3(0.7, 0, -2.9), new THREE.Vector3(2.9, 0, -1.0)],
};
const BOSS_SLOT = new THREE.Vector3(0.8, 0, -3.2);

function summon(typeId) {
  const free = SLOTS[3].filter((s) => !alive().some((x) => x.home.distanceTo(s) < (x.boss ? 2.2 : 1.2)));
  if (!free.length || alive().length >= 4) return null;
  return spawnEnemy(typeId, free[0]);
}

function pickAttack(e) {
  const def = e.def;
  if (def.chooseAttack) {
    const a = def.chooseAttack(e, e.ctx);
    if (a) return a;
  }
  const list = def.attacks || [];
  const total = list.reduce((s, a) => s + (a.weight ?? 1), 0);
  let r = Math.random() * total;
  for (const a of list) {
    r -= a.weight ?? 1;
    if (r <= 0) return a;
  }
  return list[0];
}

async function enemyTurn(e) {
  if (e.burnTurns > 0) {
    e.burnTurns--;
    damageEnemy(e, e.burnDmg, { label: ico('burn') + e.burnDmg, pierce: true });
    fx.burst(e.root.position.clone().setY(e.height * 0.6), new THREE.Color(1, 0.5, 0.1), 8, 3);
    await wait(0.45);
    if (!e.alive) return;
  }
  hero.setExpression('determined');
  heroFace(e.home);
  e.busy = true;
  defense = { e, open: now, used: false };
  showActButtons('defend');
  try {
    if (e.charging) {
      const atk = e.charging;
      e.charging = null;
      await atk.run(e.ctx);
    } else {
      // every attack gets its own tempo (faster or slower wind-up), and later zones hide some rings
      e.tempo = e.boss ? 0.9 + Math.random() * 0.2 : 0.8 + Math.random() * 0.45;
      e.noRing = !e.boss && zoneTier() >= 1 && Math.random() < 0.25 + zoneTier() * 0.05;
      const atk = pickAttack(e);
      if (atk && atk.charge) {
        await atk.chargeUp?.(e.ctx);
        e.charging = atk;
        hint(`${ico('warn')} ${t('charging', { enemy: tx(e.name), move: atk.name ? tx(atk.name) : t('bigMove') })}`);
        await wait(0.6);
      } else if (atk) {
        await atk.run(e.ctx);
      }
    }
  } catch (err) {
    console.error('enemy attack failed', err);
  }
  defense = null;
  hideActButtons();
  if (e.alive && e.root.position.distanceTo(e.home) > 0.05) await enemyMove(e, e.home, 0.3);
  e.busy = false;
  heroFace(null);
  await wait(0.3);
}

// ---------------------------------------------------------------------------
// Battles and runs
// ---------------------------------------------------------------------------
function clearEnemies() {
  for (const e of state.enemies) scene.remove(e.root);
  state.enemies = [];
  buildEnemyHud();
}

/** which monsters this battle has; picked once and stored with the saved run */
function pickEncounter(n) {
  const z = state.zone;
  if (n > z.battles) return [z.boss];
  let ids = [];
  try { ids = z.encounter(n) || []; } catch (err) { console.error(err); }
  ids = ids.slice(0, 3).filter((id) => z.enemies[id]);
  if (!ids.length) ids = [Object.keys(z.enemies)[0]];
  // the last two battles often bring a third monster
  if (n >= z.battles - 1 && ids.length < 3 && Math.random() < 0.6) ids.push(ids[Math.floor(Math.random() * ids.length)]);
  return ids;
}
/** elite monsters get one random trait, shown as an icon next to their name */
const TRAITS = ['armored', 'swift', 'vampiric', 'enraged'];
const TRAIT_ICON = { armored: 'block', swift: 'feet', vampiric: 'vamp', enraged: 'fire' };
function giveTrait(e) {
  e.trait = TRAITS[Math.floor(Math.random() * TRAITS.length)];
  if (e.trait === 'armored') e.armor += 2;
  if (e.trait === 'swift') e.quick = true;
}
function setupBattle(n) {
  clearEnemies();
  hero.root.position.copy(HERO_HOME);
  const z = state.zone;
  if (n > z.battles) {
    spawnEnemy(z.boss, BOSS_SLOT, (1.15 + (z.battles - 1) * 0.05) * (1 + zoneTier() * 0.15));
    toast(t('toast.boss'));
  } else {
    const ids = state.encounter;
    const elite = state.eliteBattle === n; // chosen on the path: tougher monsters, relic after
    ids.forEach((id, i) => {
      const e = spawnEnemy(id, SLOTS[ids.length][i], battleLevel() * (elite ? 1.4 : 1));
      if (e && elite) giveTrait(e);
    });
    if (elite) buildEnemyHud();
    toast(elite ? t('toast.elite') : t('toast.battle', { n }));
  }
  state.firstHit = false;
  state.sapUsed = false;
  state.barkUsed = false;
  state.lampUsed = false;
  state.heroBurn = 0;
  state.heroPoison = 0;
  state.cold = 0;
  state.round = 0;
  state.frozenGuard = false;
  state.globeUsed = false;
  updateCold();
  setWeather(null);
  showRiddle(null);
  if (hasRelic('ember')) state.ep = Math.min(state.stats.maxEp, state.ep + 2);
  if (state.stats.snack) state.hp = Math.min(state.stats.maxHp, state.hp + state.stats.snack);
  if (hasRelic('acorn')) { state.streak = Math.max(state.streak || 0, 2); showStreak(true); }
  updateHud();
}

async function battleLoop() {
  let first = true;
  await wait(1.1);
  while (true) {
    if (battleWon()) return 'win';
    await playerTurn(first);
    first = false;
    if (state.hp <= 0) return 'lose';
    await wait(0.3);
    if (battleWon()) return 'win';
    for (const e of [...alive()]) {
      if (!e.alive || e.decoy) continue;
      if (e.frozenTurns > 0) {
        e.frozenTurns--;
        fx.damageNumber(e.root.position, e.height + 0.8, `${ico('frozen')}${t('frozenEnemy')}`, 'rating good');
        await wait(0.5);
        continue;
      }
      await enemyTurn(e);
      if ((e.def.quick || e.quick) && e.alive && state.hp > 0 && (e.quickTurn = !e.quickTurn)) await enemyTurn(e);
      if (state.hp <= 0) return 'lose';
      if (battleWon()) return 'win';
    }
  }
}

function newUnlock(kind, id) {
  const item = unlock(save, kind, id);
  if (item) {
    saveSave(save);
    toast(t('toast.unlocked', { item: ico(item.icon) + item.name }));
  }
  return item;
}

// ---------------------------------------------------------------------------
// Saved run: written at the start of every battle, so leaving mid-fight resumes that fight
// ---------------------------------------------------------------------------
const RUN_KEY = 'rr-run-v1';
function saveRun() {
  if (ADMIN) return; // test mode never touches the saved run
  try {
    localStorage.setItem(RUN_KEY, JSON.stringify({
      zone: state.zone.id, battle: state.battle, weapon: state.weapon, stats: state.stats, levels: state.levels,
      moves: [...state.moves], hp: state.hp, ep: state.ep, gold: state.gold, kills: state.kills, wins: state.wins,
      sellerAfter: state.sellerAfter, encounter: state.encounter, relics: state.relics, eliteBattle: state.eliteBattle, phoenixUsed: state.phoenixUsed, eliteNoRelic: state.eliteNoRelic,
      post: state.post || null, // the pick / shop / event screen after a win, so CONTINUE lands right there
    }));
  } catch {}
}
function loadRun() {
  if (ADMIN) return null;
  try {
    const r = JSON.parse(localStorage.getItem(RUN_KEY));
    return r && getZone(r.zone) ? r : null;
  } catch { return null; }
}
const clearRun = () => { if (ADMIN) return; try { localStorage.removeItem(RUN_KEY); } catch {} };

/** older saves stored Cleave's multiplier itself (x3 base); now it is a fixed x4.5 plus a bonus from upgrades */
function migrateStats(s) {
  if (s.cleaveBonus == null) s.cleaveBonus = Math.max(0, (s.cleaveMult || 3) - 3);
  delete s.cleaveMult;
  return s;
}
async function run(zone, resume = null) {
  state.zone = zone;
  state.post = null;
  if (resume) {
    Object.assign(state, {
      weapon: resume.weapon, stats: { ...baseStats(), ...migrateStats({ ...resume.stats }) }, levels: resume.levels, moves: new Set(resume.moves),
      gold: resume.gold, sellerAfter: resume.sellerAfter, relics: resume.relics || [], eliteBattle: resume.eliteBattle || 0, phoenixUsed: !!resume.phoenixUsed, eliteNoRelic: !!resume.eliteNoRelic, hp: resume.hp, ep: resume.ep, kills: resume.kills, wins: resume.wins,
    });
  } else {
    state.weapon = save.equipped.weapon;
    state.stats = baseStats();
    ARMORS.find((a) => a.id === save.equipped.armor)?.apply?.(state.stats);
    CHARMS.find((c) => c.id === save.equipped.charm)?.apply?.(state.stats);
    state.levels = {};
    state.moves = new Set(START_MOVES[state.weapon] || START_MOVES.sword);
    state.gold = 0;
    state.relics = [];
    state.eliteBattle = 0;
    state.phoenixUsed = false;
    // the seller turns up in some runs only, at most once, after a random battle
    state.sellerAfter = Math.random() < 0.5 ? 2 + Math.floor(Math.random() * (zone.battles - 1)) : 0;
    state.hp = state.stats.maxHp;
    state.ep = 3;
    state.kills = 0;
    state.wins = 0;
  }
  hero.reset?.();
  hero.noLeft = false; // the camera can orbit: every side of him may show
  hero.noFront = true; // ...except his front: in battle the side drawing is used instead
  hero.setWeapon && hero.setWeapon(state.weapon);
  renderRelics();
  state.stance = false;
  state.warcry = false;
  state.streak = 0;
  showStreak(false);
  state.mode = 'battle';
  $('menu-btn').style.display = '';
  hero.dirOverride = null;
  leaveHouse();
  camGoal = CAM_BATTLE;
  $('pstats').style.display = '';
  // a run goes zone after zone: clearing one carries the hero (and everything he found) into the next
  let adminStart = true;
  for (;;) {
  state.zone = zone;
  world.setupZone(zone, kit);
  scene.background.setHex(zone.theme.sky);
  scene.fog.color.setHex(zone.theme.sky);
  world.applyDaytime(); // time of day repaints sky + fog (src/daytime.js)
  const total = zone.battles + 1;
  const first = resume ? resume.battle : ADMIN && adminStart ? Math.min(ADMIN_BATTLE, total) : 1;
  adminStart = false; // the admin battle jump only applies to the first zone
  let cleared = false;
  for (let n = first; n <= total; n++) {
    state.battle = n;
    if (resume?.post && n === resume.battle) {
      // quit on a pick / shop / event screen: that fight is already won, go back to the screen
      clearEnemies();
      updateHud();
      playMusic(zoneMusic(zone, false));
      await afterBattle(n, zone, resume.post);
      continue;
    }
    state.encounter = resume && n === resume.battle && resume.encounter ? resume.encounter : pickEncounter(n);
    saveRun();
    setupBattle(n);
    playMusic(zoneMusic(zone, n > zone.battles));
    const result = await battleLoop();
    setWeather(null);
    showRiddle(null);
    hideActButtons();
    heroGuard(false);
    if (result === 'lose') {
      hero.setExpression('sad');
      const down = hero.ko ? hero.ko() : null; // collapse animation (character.js)
      playJingle('gameover');
      playMusic('title');
      recordBest();
      clearRun();
      await Promise.race([down || Promise.resolve(), wait(2.5)]);
      await wait(1.0);
      showGameOver();
      return;
    }
    state.wins++;
    save.wins = (save.wins || 0) + 1;
    saveSave(save);
    if (zone.id === 'plains' && n >= 3) newUnlock('armors', 'vest');
    if (save.wins >= 5) newUnlock('charms', 'clover');
    hero.celebrate(1.8);
    playJingle('victory');
    if (n === total) {
      toast(t('toast.clear'));
      await wait(2.2);
      cleared = true;
      break;
    }
    toast(t('toast.victory'));
    await wait(1.0);
    healHero(Math.ceil(state.stats.maxHp * state.stats.postHeal));
    if (hasRelic('rose')) { state.stats.maxHp += 2; state.hp += 2; updateHud(); }
    await wait(1.0);
    await afterBattle(n, zone);
    playMusic(zoneMusic(zone, false));
  }
  if (!cleared) return;
  const next = await zoneCleared(zone);
  if (!next) return;
  // onward: new zone, same hero; a breather heal on the way
  zone = next;
  resume = null;
  $('zoneclear').classList.remove('show');
  $('menu-btn').style.display = '';
  healHero(Math.ceil(state.stats.maxHp * 0.3));
  }
}
/**
 * The screens after a won battle. Each one saves the run (with what it shows) when it opens,
 * so going to the main menu there and pressing CONTINUE comes back to that exact screen.
 * p = the saved screen to resume from.
 */
const POST_ORDER = ['up', 'relic', 'path', 'camp', 'shop', 'ev', 'done'];
async function afterBattle(n, zone, p = null) {
  const from = p?.s || 'up';
  const past = (s) => POST_ORDER.indexOf(from) > POST_ORDER.indexOf(s);
  // a power-up after every other battle (2, 4, 6...), so each pick counts
  if (!past('up') && n % 2 === 0) await chooseUpgrade(from === 'up' ? p?.ids : null);
  if (!past('relic') && state.eliteBattle === n && !state.eliteNoRelic) await relicReward(from === 'relic' ? p.id : undefined);
  if (state.eliteBattle === n) state.eliteNoRelic = false;
  // after battles 1, 3, 5: pick the road to the next fight (elite, campfire, seller, mystery)
  if (n % 2 === 1 && n < zone.battles) {
    if (from === 'camp') { postAt('camp'); await campfire(); }
    else if (from === 'shop') await visitSeller(p.offers);
    else if (from === 'ev') await mysteryEvent(p.ev);
    else if (!past('path')) await choosePath(n, from === 'path' ? p.opts : null);
  }
  state.post = null;
}
/** remember which screen is open (plus what it shows) and save */
function postAt(s, extra = {}) {
  state.post = { s, ...extra };
  saveRun();
}

/** each zone has its own song (src/audio.js falls back to the generic ones) */
function zoneMusic(zone, boss) {
  if (zone.id === 'plains') return boss ? 'boss' : 'battle';
  return boss ? zone.id + '-boss' : zone.id;
}

function recordBest() {
  const id = state.zone.id;
  save.best[id] = Math.max(save.best[id] || 0, state.battle);
  saveSave(save);
}

const ZONE_REWARDS = {
  plains: [['weapons', 'axe'], ['armors', 'gel'], ['charms', 'feather']],
  forest: [['weapons', 'bow']],
  desert: [['weapons', 'katana']],
  snow: [['weapons', 'spear']],
};

function zoneCleared(zone) {
  clearRun();
  $('menu-btn').style.display = 'none';
  recordBest();
  const firstClear = !save.cleared.includes(zone.id);
  if (firstClear) save.cleared.push(zone.id);
  const got = [];
  for (const [kind, id] of ZONE_REWARDS[zone.id] || []) {
    const item = unlock(save, kind, id);
    if (item) got.push(item);
  }
  saveSave(save);
  const next = ZONES.find((z) => z.requires === zone.id);
  $('clear-stats').innerHTML = t('clear.stats', { zone: tx(zone.name), ko: t('ko', { n: state.kills }) });
  $('rewards').innerHTML =
    got.map((i) => `<div class="reward">${ico(i.icon)}<span>${t('clear.unlocked', { item: i.name })}${i.ready === false ? t('soon') : ''}</span></div>`).join('') +
    (firstClear && next ? `<div class="reward">${ico(next.icon)}<span>${t('clear.found', { zone: next.name })}${next.soon ? t('soon') : ''}</span></div>` : '');
  const nextZone = next && !next.soon && getZone(next.id);
  const btn = $('clear-btn');
  btn.textContent = nextZone ? t('clear.onward', { zone: tx(next.name) }) : t('mainMenu');
  $('zoneclear').classList.add('show');
  playMusic('title');
  return new Promise((resolve) => {
    btn.onclick = () => {
      playSfx('menu');
      if (nextZone) resolve(nextZone);
      else { resolve(null); toTitle(); }
    };
  });
}

let cardsRedraw = null, shopRedraw = null;
const moveById = (id) => (MOVES[state.weapon] || MOVES.sword).find((m) => m.id === id);
function chooseUpgrade(ids = null) {
  return new Promise((resolve) => {
    let choices = ids && ids.map((id) => (id.startsWith('move-') ? moveById(id.slice(5)) && moveCard(moveById(id.slice(5))) : UPGRADES.find((u) => u.id === id))).filter(Boolean);
    if (!choices?.length) {
      choices = rollChoices(state.levels, 3, Math.random, state.moves, state.zone?.id);
      // a new move shows up for sure after battle 2, then now and then
      const locked = lockedMoves();
      if (locked.length && (state.battle === 2 || state.battle === 4 || Math.random() < 0.4)) {
        choices[choices.length - 1] = moveCard(locked[Math.floor(Math.random() * locked.length)]);
      }
    }
    postAt('up', { ids: choices.map((u) => u.id) });
    const cards = $('cards');
    // drawn by a function so a language switch mid-pick can redraw the cards
    cardsRedraw = () => {
    cards.innerHTML = '';
    for (const u of choices) {
      const lvl = state.levels[u.id] || 0;
      const b = document.createElement('button');
      b.className = `card ${u.rarity}`;
      // rarity tab on the top-left edge, "1→2" chip on the top-right corner (only for upgrades you own)
      b.innerHTML = `${u.rarity !== 'common' ? `<span class="rar">${t('rarity.' + u.rarity)}</span>` : ''}${
        lvl ? `<span class="lv"><span class="now">${lvl}</span>→${lvl + 1}</span>` : ''}
        <div class="icon">${ico(u.icon)}</div><div class="txt"><div class="name">${u.name}</div><div class="desc">${u.desc(lvl)}</div></div>`;
      b.onclick = () => {
        cardsRedraw = null;
        if (!u.isMove) state.levels[u.id] = lvl + 1;
        u.apply(state.stats, state);
        $('choice').classList.remove('show');
        hero.setExpression('happy', 0.8);
        playJingle('levelup');
        updateHud();
        resolve();
      };
      cards.appendChild(b);
    }
    };
    cardsRedraw();
    $('choice').classList.add('show');
  });
}

// ---------------------------------------------------------------------------
// Nomad seller: sometimes waits after a battle with three things to buy for gold
// ---------------------------------------------------------------------------
const SellerMod = Object.values(import.meta.glob('./seller.js', { eager: true }))[0];
SellerMod?.loadSellerSprites?.();
let seller = null;
const PRICE = { common: 10, rare: 15, epic: 22, move: 18, potion: 8 };

async function visitSeller(saved = null) {
  if (SellerMod?.Seller) {
    seller = new SellerMod.Seller();
    seller.root.position.set(9, 0, 1.6);
    scene.add(seller.root);
    state.heroFacing = seller.root.position;
    await seller.walkTo(new THREE.Vector3(2.0, 0, 1.6));
    if (!seller) return; // run was quit while he walked in
    seller.face?.(hero.root.position);
    seller.greet?.();
    await wait(0.4);
  }
  // three offers: a potion, a power-up, and a new move when one is left (else another power-up)
  // each offer is kept as { k, id, sold } so a resumed run shows the same stall
  let list = saved;
  if (!list) {
    const ups = rollChoices(state.levels, 2, Math.random, state.moves, state.zone?.id);
    const locked = lockedMoves();
    list = [{ k: 'potion' }, ...ups.slice(0, locked.length ? 1 : 2).map((u) => ({ k: 'up', id: u.id }))];
    if (locked.length) list.push({ k: 'move', id: locked[Math.floor(Math.random() * locked.length)].id });
  }
  const offers = list.map((d) => {
    if (d.k === 'potion') return { d, icon: 'potion', get name() { return t('shop.potion'); }, price: PRICE.potion, cls: '', buy: () => healHero(Math.ceil(state.stats.maxHp * 0.5)) };
    if (d.k === 'up') {
      const u = UPGRADES.find((x) => x.id === d.id);
      return u && { d, icon: u.icon, get name() { return u.name; }, price: PRICE[u.rarity], cls: u.rarity,
        buy: () => { state.levels[u.id] = (state.levels[u.id] || 0) + 1; u.apply(state.stats, state); } };
    }
    const m = moveById(d.id);
    return m && { d, icon: m.icon, get name() { return m.name; }, price: PRICE.move, cls: 'rare', buy: () => state.moves.add(m.id) };
  }).filter(Boolean);
  offers.forEach((o) => { o.sold = !!o.d.sold; });
  const saveStall = () => postAt('shop', { offers: offers.map((o) => ({ ...o.d, sold: o.sold })) });
  saveStall();
  await new Promise((resolve) => {
    const render = () => {
      $('shop-gold').innerHTML = `${ico('coin')}${state.gold}`;
      $('offers').innerHTML = '';
      for (const o of offers) {
        const b = document.createElement('button');
        b.className = `offer ${o.cls} ${o.sold ? 'sold' : state.gold < o.price ? 'poor' : ''}`;
        b.innerHTML = `<span class="icon">${ico(o.icon)}</span><span class="name">${o.name}</span><span class="price">${o.sold ? ico('check') : `${ico('coin')}${o.price}`}</span>`;
        b.onclick = () => {
          if (o.sold) return;
          if (state.gold < o.price) { playSfx('menu'); b.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160, easing: 'steps(3)' }); return; }
          state.gold -= o.price;
          o.sold = true;
          o.buy();
          saveStall();
          playJingle('levelup');
          hero.setExpression('happy', 0.8);
          updateHud();
          render();
        };
        $('offers').appendChild(b);
      }
    };
    render();
    shopRedraw = render;
    $('shop-leave').onclick = () => { playSfx('menu'); shopRedraw = null; $('shop').classList.remove('show'); resolve(); };
    $('shop').classList.add('show');
  });
  state.heroFacing = null;
  if (seller) {
    const s0 = seller;
    s0.greet?.();
    await wait(0.4);
    // he wanders off while the next fight starts
    s0.walkTo(new THREE.Vector3(11, 0, 1.6)).then(() => {
      s0.dispose ? s0.dispose() : scene.remove(s0.root);
      if (seller === s0) seller = null;
    });
  }
}

// ---------------------------------------------------------------------------
// Relics: rare rule-changers from elite fights and events
// ---------------------------------------------------------------------------
const RELICS = {
  opening: {},
  leech: {},
  ember: {},
  purse: {},
  phoenix: {},
  hourglass: { apply: (s) => { s.reflex *= 1.15; } },
  keeper: {},
  heart: { apply: (s, st) => { s.maxHp += 8; st.hp += 8; } },
  // Snowpeak relics
  locket: { zone: 'snow' },
  aurora: { zone: 'snow' },
  yeti: { zone: 'snow', apply: (s, st) => { s.maxHp += 6; st.hp += 6; } },
  globe: { zone: 'snow' },
  // Sunscorch Desert relics
  scarab: { zone: 'desert' },
  sundisk: { zone: 'desert' },
  rose: { zone: 'desert' },
  lamp: { zone: 'desert' },
  // Whisper Forest relics (only found there)
  acorn: { zone: 'forest' },
  moth: { zone: 'forest' },
  bark: { zone: 'forest' },
  lantern: { zone: 'forest' },
};
function showRiddle(list) {
  const el = $('riddle');
  if (!el) return;
  el.innerHTML = list ? list.map((k) => `<span class="sym ${k}">${ico(k === 'block' ? 'block' : 'dodge')}</span>`).join('') : '';
  el.classList.toggle('show', !!list);
}
function markRiddle(i) {
  $('riddle')?.querySelectorAll('.sym').forEach((s, j) => { s.classList.toggle('now', j === i); s.classList.toggle('done', j < i); });
}
/** the snowflake Cold counter next to the stats (Snowpeak only) */
function updateCold() {
  const el = $('cold');
  if (!el) return;
  const n = state.cold || 0;
  el.classList.toggle('show', state.zone?.id === 'snow' && n > 0);
  el.innerHTML = `${ico('cold')}${n}`;
}
function setWeather(kind) {
  state.weather = kind || null;
  const el = $('weather');
  if (el) el.className = 'weather' + (kind ? ' ' + kind : '');
}
function hasRelic(id) { return !!state.relics && state.relics.includes(id); }
function randomRelic() {
  const left = Object.keys(RELICS).filter((id) => !hasRelic(id) && (!RELICS[id].zone || RELICS[id].zone === state.zone?.id));
  return left.length ? left[Math.floor(Math.random() * left.length)] : null;
}
function addRelic(id) {
  if (!id || hasRelic(id)) return;
  state.relics.push(id);
  RELICS[id].apply?.(state.stats, state);
  renderRelics();
  updateHud();
}
/** small squares under the stats; tap one to read it */
function renderRelics() {
  const box = $('relics');
  if (!box) return; // relics show in the run status panel (tap the hero)
  box.innerHTML = (state.relics || []).map((id) => `<button class="relic-chip" data-id="${id}">${ico('relic-' + id)}</button>`).join('');
  box.querySelectorAll('.relic-chip').forEach((b) => {
    b.onclick = () => { playSfx('menu'); toast(`${t('relic.' + b.dataset.id + '.n')}<small>${t('relic.' + b.dataset.id + '.d')}</small>`); b.blur(); };
  });
}
function relicReward(id = randomRelic()) {
  if (!id) return Promise.resolve();
  postAt('relic', { id });
  return new Promise((resolve) => {
    relicRedraw = () => {
      $('relic-card').innerHTML = `${ico('relic-' + id)}<span class="nm">${t('relic.' + id + '.n')}</span><span class="ds">${t('relic.' + id + '.d')}</span>`;
    };
    relicRedraw();
    playJingle('levelup');
    $('relic-take').onclick = () => {
      playSfx('menu');
      relicRedraw = null;
      addRelic(id);
      hero.setExpression('happy', 0.8);
      $('relic').classList.remove('show');
      resolve();
    };
    $('relic').classList.add('show');
  });
}
let relicRedraw = null, pathRedraw = null, eventRedraw = null;

// ---------------------------------------------------------------------------
// Paths: after battles 1, 3, 5 pick one of two roads
// ---------------------------------------------------------------------------
const PATHS = {
  elite: { icon: 'path-elite', cls: 'elite', reward: 'star', weight: 3 },
  camp: { icon: 'path-camp', cls: 'rest', reward: 'heart', weight: 3 },
  shop: { icon: 'path-shop', cls: '', reward: 'coin', weight: 2 },
  mystery: { icon: 'path-mystery', cls: 'mystery', reward: null, weight: 3 },
};
function rollPaths() {
  const out = [];
  while (out.length < 2) {
    const left = Object.keys(PATHS).filter((k) => !out.includes(k));
    let r = Math.random() * left.reduce((a, k) => a + PATHS[k].weight, 0);
    out.push(left.find((x) => (r -= PATHS[x].weight) <= 0) || left[0]);
  }
  return out;
}
function routeStrip(n) {
  const total = state.zone.battles + 1;
  let h = '';
  for (let i = 1; i <= total; i++) {
    const cls = i <= n ? 'done' : i === n + 1 ? 'here' : '';
    const icon = i === total ? 'route-boss' : i === n + 1 ? 'route-here' : 'route-battle';
    h += `${i > 1 ? '<span class="l"></span>' : ''}<span class="n ${cls}">${ico(icon)}</span>`;
  }
  return h;
}
function choosePath(n, saved = null) {
  const opts = saved || rollPaths();
  postAt('path', { opts });
  return new Promise((resolve) => {
    pathRedraw = () => {
      $('route').innerHTML = routeStrip(n);
      $('path-list').innerHTML = opts.map((k) => {
        const P = PATHS[k];
        return `<button class="path ${P.cls}" data-k="${k}">${k === 'elite' ? `<span class="tag">${t('path.eliteTag')}</span>` : ''}
          <span class="big">${ico(P.icon)}</span><span class="nm">${t('path.' + k)}</span>
          <span class="rw">${P.reward ? ico(P.reward) : ''}${t('path.' + k + 'R')}</span></button>`;
      }).join('');
      $('path-list').querySelectorAll('.path').forEach((b) => {
        b.onclick = async () => {
          playSfx('menu');
          pathRedraw = null;
          $('paths').classList.remove('show');
          const k = b.dataset.k;
          if (k === 'elite') { state.eliteBattle = n + 1; postAt('done'); }
          else if (k === 'camp') { postAt('camp'); await campfire(); }
          else if (k === 'shop') await visitSeller();
          else await mysteryEvent();
          resolve();
        };
      });
    };
    pathRedraw();
    $('paths').classList.add('show');
  });
}

// ---------------------------------------------------------------------------
// Events: a short scene with a couple of choices; rewards stay a surprise
// ---------------------------------------------------------------------------
/** choices = [{ key, icon, cost?, ok?: () => bool, leave?, run: () => resultHtml | null }] */
function showEvent(art, key, choices) {
  return new Promise((resolve) => {
    let result = null;
    const close = () => { eventRedraw = null; $('event').classList.remove('show'); resolve(); };
    eventRedraw = () => {
      $('event-art').src = `${import.meta.env.BASE_URL}ui/events/${art}.png`;
      $('event-title').textContent = t(key + '.title');
      $('event-text').innerHTML = result ?? t(key + '.text');
      const box = $('event-choices');
      box.innerHTML = '';
      const list = result != null ? [{ key: 'ev.ok', icon: 'check', leave: true }] : choices;
      for (const c of list) {
        const b = document.createElement('button');
        const can = !c.ok || c.ok();
        b.className = `choice${c.leave ? ' leave' : ''}${can ? '' : ' poor'}`;
        b.innerHTML = `${ico(c.icon)}<span>${t(c.key)}</span>${c.cost ? `<span class="cost">${c.cost}</span>` : ''}`;
        b.onclick = () => {
          playSfx('menu');
          if (c.leave) return close();
          if (!can) return;
          result = c.run() ?? null;
          if (state.post) postAt('done'); // its effect is in the save now; CONTINUE moves on
          updateHud();
          if (result == null) return close();
          eventRedraw();
        };
        box.appendChild(b);
      }
    };
    eventRedraw();
    $('event').classList.add('show');
  });
}
function campfire() {
  const amt = Math.ceil(state.stats.maxHp * 0.4);
  return showEvent('camp', 'camp', [
    { key: 'camp.rest', icon: 'heart', cost: `+${amt}${ico('heart')}`, run: () => { healHero(amt); hero.setExpression('happy', 0.8); return null; } },
  ]);
}
function randomUpgrade(rarities) {
  const pool = rollChoices(state.levels, 6, Math.random, state.moves, state.zone?.id);
  const u = pool.find((x) => !rarities || rarities.includes(x.rarity)) || pool[0];
  if (!u) return null;
  state.levels[u.id] = (state.levels[u.id] || 0) + 1;
  u.apply(state.stats, state);
  return u;
}
// Snowpeak events
const SNOW_EVENTS = {
  hotspring: () => showEvent('hotspring', 'spring', [
    { key: 'spring.soak', icon: 'heart', cost: `+60%${ico('heart')}`, run: () => { healHero(Math.ceil(state.stats.maxHp * 0.6)); return null; } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  frozen: () => showEvent('frozen', 'frozenev', [
    { key: 'frozenev.thaw', icon: 'heart', cost: `-8${ico('heart')}`, ok: () => state.hp > 8 && !!randomRelic(), run: () => {
      state.hp -= 8;
      const r = randomRelic();
      addRelic(r);
      playJingle('levelup');
      return t('frozenev.got', { name: `${ico('relic-' + r)}${t('relic.' + r + '.n')}` });
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  monastery: () => showEvent('monastery', 'monk', [
    { key: 'monk.meditate', icon: 'coin', cost: `-20${ico('coin')}`, ok: () => state.gold >= 20, run: () => {
      state.gold -= 20;
      state.stats.reflex *= 1.1;
      playJingle('levelup');
      return t('monk.done');
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  icecave: () => showEvent('icecave', 'cave', [
    { key: 'cave.explore', icon: 'star', run: () => {
      if (Math.random() < 0.5) { state.gold += 30; playSfx('heal'); return t('cave.gold'); }
      const d = Math.min(6, state.hp - 1);
      if (d > 0) damageHero(d);
      return t('cave.icicles', { n: Math.max(0, d) });
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
};

// Sunscorch Desert events
const DESERT_EVENTS = {
  oasis: () => showEvent('oasis', 'oasis', [
    { key: 'oasis.drink', icon: 'heart', cost: `+50%${ico('heart')}`, run: () => { healHero(Math.ceil(state.stats.maxHp * 0.5)); return null; } },
    { key: 'oasis.bathe', icon: 'star', run: () => {
      healHero(state.stats.maxHp);
      state.eliteBattle = state.battle + 1; // the noise draws something big
      state.eliteNoRelic = true;
      return t('oasis.bathed');
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  ruins: () => showEvent('ruins', 'ruins', [
    { key: 'ruins.dig', icon: 'star', run: () => {
      const r = randomRelic();
      if (r && Math.random() < 0.6) { addRelic(r); playJingle('levelup'); return t('ruins.found', { name: `${ico('relic-' + r)}${t('relic.' + r + '.n')}` }); }
      const d = Math.min(5, state.hp - 1);
      if (d > 0) damageHero(d);
      return t('ruins.ambush', { n: Math.max(0, d) });
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  caravan: () => showEvent('caravan', 'caravan', [
    { key: 'caravan.buy', icon: 'coin', cost: `-25${ico('coin')}`, ok: () => state.gold >= 25, run: () => {
      state.gold -= 25;
      const a = randomUpgrade(null), b = randomUpgrade(null);
      playJingle('levelup');
      return t('caravan.got', { a: a ? `${ico(a.icon)}${a.name}` : '', b: b ? `${ico(b.icon)}${b.name}` : '' });
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  chests: () => {
    const win = Math.floor(Math.random() * 3);
    const pick = (i) => () => {
      if (i === win) { state.gold += 40; playSfx('heal'); return t('chests.win'); }
      return t('chests.fade');
    };
    return showEvent('chests', 'chests', [
      { key: 'chests.left', icon: 'star', run: pick(0) },
      { key: 'chests.mid', icon: 'star', run: pick(1) },
      { key: 'chests.right', icon: 'star', run: pick(2) },
    ]);
  },
};

// Whisper Forest events
const FOREST_EVENTS = {
  fairy: () => showEvent('fairy-ring', 'fairy', [
    { key: 'fairy.step', icon: 'star', run: () => {
      if (Math.random() < 0.55) { healHero(state.stats.maxHp); return t('fairy.heal'); }
      state.stats.maxHp = Math.max(8, state.stats.maxHp - 3);
      state.hp = Math.min(state.hp, state.stats.maxHp);
      state.stats.reflex *= 1.1;
      return t('fairy.curse');
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  // the hermit trades a bit of your strength (max HP) for a relic
  hermit: () => showEvent('hermit', 'hermit', [
    { key: 'hermit.trade', icon: 'heart', cost: `-5${ico('heart')}`, ok: () => state.stats.maxHp > 12 && !!randomRelic(), run: () => {
      state.stats.maxHp -= 5;
      state.hp = Math.min(state.hp, state.stats.maxHp);
      const r = randomRelic();
      addRelic(r);
      playJingle('levelup');
      return t('hermit.got', { name: `${ico('relic-' + r)}${t('relic.' + r + '.n')}` });
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  deer: () => showEvent('deer', 'deer', [
    { key: 'deer.help', icon: 'coin', cost: `-10${ico('coin')}`, ok: () => state.gold >= 10, run: () => {
      state.gold -= 10;
      state.stats.maxHp += 4;
      state.hp += 4;
      playJingle('levelup');
      return t('deer.thanks');
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  mushrooms: () => showEvent('mushrooms', 'mush', [
    { key: 'mush.eat', icon: 'snack', run: () => {
      const roll = Math.random();
      if (roll < 0.4) { healHero(6); return t('mush.good'); }
      if (roll < 0.7) { const d = Math.min(4, state.hp - 1); if (d > 0) damageHero(d); return t('mush.bad'); }
      state.ep = Math.min(state.stats.maxEp, state.ep + 2);
      state.streak = Math.max(state.streak || 0, 2);
      return t('mush.zap');
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
};

function mysteryEvent(ev = null) {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const z = state.zone?.id;
  const own = z === 'snow' ? SNOW_EVENTS : z === 'desert' ? DESERT_EVENTS : null;
  if (!ev) ev = own ? pick(Object.keys(own)) : pick(z === 'forest' ? ['fairy', 'hermit', 'deer', 'mushrooms', 'fairy', 'hermit', 'deer', 'mushrooms', 'shrine', 'traveller', 'chest'] : ['shrine', 'traveller', 'chest']);
  postAt('ev', { ev });
  if (own?.[ev]) return own[ev]();
  if (FOREST_EVENTS[ev]) return FOREST_EVENTS[ev]();
  if (ev === 'shrine') {
    const gift = (rar) => { const u = randomUpgrade(rar); playJingle('levelup'); return t('shrine.got', { name: u ? `${ico(u.icon)}${u.name}` : '' }); };
    return showEvent('shrine', 'shrine', [
      { key: 'shrine.blood', icon: 'heart', cost: `-6${ico('heart')}`, ok: () => state.hp > 6, run: () => { state.hp -= 6; return gift(['rare', 'epic']); } },
      { key: 'shrine.gold', icon: 'coin', cost: `-15${ico('coin')}`, ok: () => state.gold >= 15, run: () => { state.gold -= 15; return gift(null); } },
      { key: 'ev.leave', icon: 'back', leave: true },
    ]);
  }
  if (ev === 'traveller') {
    return showEvent('traveller', 'trav', [
      { key: 'trav.give', icon: 'coin', cost: `-20${ico('coin')}`, ok: () => state.gold >= 20, run: () => {
        state.gold -= 20;
        const id = randomRelic();
        if (!id) { healHero(state.stats.maxHp); return t('trav.heal'); }
        addRelic(id);
        playJingle('levelup');
        return t('trav.got', { name: `${ico('relic-' + id)}${t('relic.' + id + '.n')}` });
      } },
      { key: 'ev.leave', icon: 'back', leave: true },
    ]);
  }
  return showEvent('chest', 'chest', [
    { key: 'chest.open', icon: 'star', run: () => {
      if (Math.random() < 0.65) {
        const g = 20 + Math.floor(Math.random() * 11);
        state.gold += g;
        playSfx('heal');
        return t('chest.gold', { n: g });
      }
      const d = Math.min(5, state.hp - 1);
      if (d > 0) damageHero(d);
      return t('chest.mimic', { n: Math.max(d, 0) });
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]);
}

// ---------------------------------------------------------------------------
// Run status panel: tap the hero on your turn -> close-up + what he carries this run
// ---------------------------------------------------------------------------
const isLandscape = () => app.clientWidth > app.clientHeight;
function heroCam() {
  const c = hero.root.position;
  const side = isLandscape() ? 1.6 : 0; // landscape: the panel is on the right, Miro stays on the left
  return { pos: c.clone().add(new THREE.Vector3(0.8 + side, 2.6, 7.2)), look: c.clone().add(new THREE.Vector3(0.3 + side, 0.2, 0)) };
}
function enemyCam(e) {
  // the target-picking close-up, nudged so the panel doesn't cover the monster
  const cam = targetCam([e]);
  const fly = Math.max(0, e.body.position.y - 0.5); // flyers hover above their root
  const side = isLandscape() ? 1.2 + e.radius : 0; // landscape: panel on the right, monster on the left
  const up = isLandscape() ? 0 : -0.8;             // portrait: panel at the bottom, monster higher
  const shift = new THREE.Vector3(side, fly + up, 0);
  cam.pos.add(shift).add(new THREE.Vector3(2.4, 0.8, 3.0)); // seen from its right, so Miro (on the left) stays out of the shot
  cam.look.add(shift);
  return cam;
}
/** what a monster is and what is on it: [icon, name, desc, count] */
function enemyTraits(e) {
  const out = [];
  if (e.iced) out.push(['frozen', t('ei.ice'), t('ei.ice.d')]);
  if (e.armor > 0) out.push(['block', t('ei.armor', { n: e.armor }), t('ei.armor.d', { n: e.armor }), e.armor]);
  if (e.high) out.push(['feather', t('ei.fly'), t('ei.fly.d')]);
  if (e.def?.elusive) out.push(['reflex', t('ei.elusive'), t('ei.elusive.d')]);
  if (e.def?.prickly) out.push(['thorns', t('ei.prickly'), t('ei.prickly.d')]);
  if (e.trait) out.push([TRAIT_ICON[e.trait], t('ei.' + e.trait), t('ei.' + e.trait + '.d')]);
  else if (e.def?.quick) out.push(['feet', t('ei.swift'), t('ei.quick.d')]);
  // what's on it right now (purple)
  if (e.charging) out.push(['warn', t('ei.charging'), t('ei.charging.d'), 0, true]);
  if (e.burnTurns > 0) out.push(['burn', t('ei.burn'), t('ei.burn.d', { n: e.burnDmg || 1 }), e.burnTurns, true]);
  if (e.frozenTurns > 0) out.push(['cold', t('ei.frozen'), t('ei.frozen.d'), 0, true]);
  if (e.weakNext) out.push(['down', t('ei.weak'), t('ei.weak.d'), 0, true]);
  return out;
}
/** tap a monster on your turn: close-up + what it is */
function showEnemyInfo(e) {
  const box = $('runinfo-box');
  $('runinfo-zone').textContent = '';
  const hidden = e.hideBar || state.weather === 'blizzard';
  const list = hidden ? [] : enemyTraits(e);
  const pct = Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100));
  box.innerHTML = `<div class="ename${e.trait && !hidden ? ' elite' : ''}">${hidden ? '???' : tx(e.name)}</div>
    <div class="ehp${hidden ? ' hidden' : ''}"><i class="pi pi-heart badge"></i><div class="fill" style="width:${hidden ? 100 : pct}%"></div><span class="num">${hidden ? '??' : `${Math.max(0, Math.ceil(e.hp))}/${e.maxHp}`}</span></div>
    ${list.length ? `<div class="row">${list.map((x, i) => `<button class="slot${x[4] ? ' bad' : ''}" data-i="${i}">${ico(x[0])}${x[3] ? `<b>${x[3]}</b>` : ''}</button>`).join('')}</div>` : ''}
    <div class="desc" id="runinfo-desc"></div>
    <button class="back" id="runinfo-back">${ico('back')}</button>`;
  const desc = $('runinfo-desc');
  const show = (x) => { desc.innerHTML = `${ico(x[0])}<div class="txt"><div class="nm">${x[1]}</div><div class="ds">${x[2]}</div></div>`; };
  if (hidden) show(['warn', t('ei.unknown'), t('ei.unknown.d')]);
  else if (!list.length) show(['target', tx(e.name), t('ei.plain')]);
  box.querySelectorAll('.slot').forEach((b) => {
    const x = list[+b.dataset.i];
    b.onmouseenter = b.onfocus = () => { box.querySelectorAll('.slot.sel').forEach((y) => y.classList.remove('sel')); b.classList.add('sel'); show(x); };
    b.onclick = (ev) => { ev.stopPropagation(); b.onfocus(); };
  });
  if (list.length) { show(list[0]); box.querySelector('.slot').classList.add('sel'); }
  $('runinfo-back').onclick = (ev) => { ev.stopPropagation(); playSfx('menu'); hideRunInfo(); };
  box.onclick = (ev) => ev.stopPropagation();
  $('runinfo').classList.add('show', 'enemy');
  $('cmd-panel').classList.remove('show');
  setTargets(e);
  camGoal = enemyCam(e);
}
function showRunInfo() {
  // every item is a button: hover / arrow-key focus shows its name + one line in the strip at the bottom
  const items = [];
  const slot = (icon, name, desc, lvl = 0) => {
    items.push({ icon, name, desc, lvl });
    return `<button class="slot" data-i="${items.length - 1}">${ico(icon)}${lvl > 1 ? `<b>${lvl}</b>` : ''}</button>`;
  };
  const sec = (key, list) => `<div><h4>${t(key)}</h4><div class="row">${list.length ? list.join('') : `<span class="none">${t('info.none')}</span>`}</div></div>`;
  const w = WEAPONS.find((x) => x.id === state.weapon);
  const a = ARMORS.find((x) => x.id === save.equipped.armor);
  const c = CHARMS.find((x) => x.id === save.equipped.charm);
  const gear = [w, a, c].filter((x) => x && x.id).map((x) => slot(x.icon, x.name, x.desc));
  const moves = (MOVES[state.weapon] || MOVES.sword).filter((m) => state.moves.has(m.id)).map((m) => slot(m.icon, m.name, m.desc()));
  const ups = Object.entries(state.levels).filter(([id, l]) => l > 0 && UPGRADES.some((u) => u.id === id))
    .map(([id, l]) => { const u = UPGRADES.find((x) => x.id === id); return slot(u.icon, u.name, u.desc(l - 1), l); });
  const relics = (state.relics || []).map((id) => slot('relic-' + id, t('relic.' + id + '.n'), t('relic.' + id + '.d')));
  const box = $('runinfo-box');
  const z = state.zone;
  $('runinfo-zone').textContent = z ? t('hud.where', { zone: tx(z.name).toUpperCase(), n: state.battle > z.battles ? t('hud.boss') : state.battle }) : '';
  box.innerHTML = `<div class="pair">${sec('info.gear', gear)}${sec('info.moves', moves)}</div>
    <div class="pair">${sec('info.ups', ups)}${sec('info.relics', relics)}</div>
    <div class="desc" id="runinfo-desc"></div>
    <button class="back" id="runinfo-back">${ico('back')}</button>`;
  const desc = $('runinfo-desc');
  const show = (it) => {
    const plain = String(it?.desc ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(); // icons never inside the text
    desc.innerHTML = it ? `${ico(it.icon)}<div class="txt"><div class="nm">${it.name}${it.lvl > 1 ? ` · Lv ${it.lvl}` : ''}</div><div class="ds">${plain}</div></div>` : '';
  };
  box.querySelectorAll('.slot').forEach((b) => {
    const it = items[+b.dataset.i];
    b.onmouseenter = b.onfocus = () => { box.querySelectorAll('.slot.sel').forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); show(it); };
    b.onclick = (ev) => { ev.stopPropagation(); b.onfocus(); };
  });
  $('runinfo-back').onclick = (ev) => { ev.stopPropagation(); playSfx('menu'); hideRunInfo(); };
  box.onclick = (ev) => ev.stopPropagation(); // taps inside the panel don't close it
  show(items[0]);
  box.querySelector('.slot')?.classList.add('sel');
  $('runinfo').classList.add('show');
  $('runinfo').classList.remove('enemy');
  $('cmd-panel').classList.remove('show');
  camGoal = heroCam();
  hero.dirOverride = 'E'; // he keeps facing right, as in battle
}
function hideRunInfo() {
  if (!$('runinfo').classList.contains('show')) return;
  $('runinfo').classList.remove('show', 'enemy');
  setTargets(null);
  camGoal = CAM_BATTLE;
  hero.dirOverride = null;
  if (cmdRedraw) $('cmd-panel').classList.add('show');
}
// a tap outside the panel closes it
$('runinfo').addEventListener('click', () => { playSfx('menu'); hideRunInfo(); });
// arrow keys move focus (src/keynav.js): mirror it into the highlight + description
addEventListener('keyup', () => {
  const el = document.activeElement;
  if ($('runinfo').classList.contains('show') && el?.classList.contains('slot') && !el.classList.contains('sel')) el.onfocus?.();
});
addEventListener('keydown', (e) => { if (e.code === 'Escape' && $('runinfo').classList.contains('show')) { e.stopImmediatePropagation(); hideRunInfo(); } }, true);
// a tap on the hero while choosing a move (the command panel is up) opens the panel
renderer.domElement.addEventListener('click', (ev) => {
  if (state.mode !== 'battle' || paused || !cmdMain || !$('cmd-panel').classList.contains('show')) return;
  if (camDragged) { camDragged = false; return; } // that was a camera drag
  const r = renderer.domElement.getBoundingClientRect();
  const toScreen = (v) => { const p = v.project(camera); return [r.left + (p.x * 0.5 + 0.5) * r.width, r.top + (-p.y * 0.5 + 0.5) * r.height]; };
  const [x, y] = toScreen(hero.root.position.clone().setY(1.1));
  if (Math.abs(ev.clientX - x) < 48 && Math.abs(ev.clientY - y) < 70) { playSfx('menu'); showRunInfo(); return; }
  // a monster: the nearest one whose body is under the tap
  let best = null, bestD = Infinity;
  for (const e of alive()) {
    const base = e.root.position.clone();
    if (e.high) base.y = e.body.position.y - e.height * 0.3;
    const [lx, ly] = toScreen(base.clone());
    const [, ty] = toScreen(base.clone().setY(base.y + e.height));
    const h = Math.max(40, ly - ty), w = Math.max(40, h * 0.8);
    const cx = lx, cy = (ly + ty) / 2;
    if (Math.abs(ev.clientX - cx) < w / 2 + 10 && Math.abs(ev.clientY - cy) < h / 2 + 10) {
      const d = Math.hypot(ev.clientX - cx, ev.clientY - cy);
      if (d < bestD) { bestD = d; best = e; }
    }
  }
  if (best) { playSfx('menu'); showEnemyInfo(best); }
});

function showGameOver() {
  $('menu-btn').style.display = 'none';
  const ups = Object.entries(state.levels)
    .filter(([id]) => UPGRADES.some((x) => x.id === id))
    .map(([id, l]) => `${ico(UPGRADES.find((x) => x.id === id).icon)}${l > 1 ? '×' + l : ''}`)
    .join(' ');
  const n = state.battle > state.zone.battles ? t('hud.boss') : state.battle;
  $('final-stats').innerHTML = `${t('over.reached', { zone: tx(state.zone.name), n })}${ups ? `<div class="over-ups">${ups}</div>` : ''}`;
  $('gameover').classList.add('show');
}

// ---------------------------------------------------------------------------
// Main menu: loadout, gear, zones
// ---------------------------------------------------------------------------
/** the house replaces the arena: the hero sits on his stool, lit by the room */
function enterHouse() {
  world.group.visible = false;
  house.show(save);
  hero.root.position.copy(house.seat);
  hero.root.rotation.y = 0;
  hero.sit?.(true);
  hero.dirOverride = house.heroDir;
  hero.material.color = house.heroTint;
  hero.shadow.visible = false;
  camGoal = titleCam();
  camPos.copy(camGoal.pos);
  camLook.copy(camGoal.look);
  viewShift = house.viewShift(camera.aspect);
  applyViewShift();
}
function leaveHouse() {
  if (!house.group.visible) return;
  house.hide();
  world.group.visible = true;
  hero.sit?.(false);
  hero.material.color = HERO_TINT;
  hero.shadow.visible = true;
  camPos.copy(CAM_INTRO.pos);
  camLook.copy(CAM_INTRO.look);
  viewShift = app.clientHeight > app.clientWidth ? 0.04 : 0;
  applyViewShift();
}
/** NEW RUN / CONTINUE: black out, swap the house for the zone, come back */
function startRun(zone, resume = null) {
  fadeThrough(() => {
    $('zones').classList.remove('show');
    $('title').classList.remove('show');
    run(zone, resume);
  });
}
house.bindDrag($('title'));

function toTitle() {
  state.mode = 'title';
  state.battle = 0;
  clearEnemies();
  fadeIn(house.ready);
  hero.reset?.();
  enterHouse();
  hero.setExpression('neutral');
  heroGuard(false);
  hero.setWeapon && hero.setWeapon(null); // no sword at home: it hangs on the rack
  hero.noLeft = false;
  hero.noFront = false;
  camYaw = 0;
  camPitch = 0;
  camZoom = 1;
  state.streak = 0;
  showStreak(false);
  state.cold = 0;
  updateCold();
  $('pstats').style.display = 'none';
  $('menu-btn').style.display = 'none';
  setWeather(null);
  showRiddle(null);
  ['gameover', 'zoneclear', 'gear', 'zones', 'choice', 'shop', 'paths', 'event', 'relic'].forEach((id) => $(id).classList.remove('show'));
  $('title').classList.add('show');
  renderTitleButtons();
  updateHud();
}


function renderGear() {
  const sec = (title, kind, list, slot) => {
    // only what the player already owns: the rest stays a surprise
    const items = list.filter((it) => save.unlocked[kind].includes(it.id) && it.ready !== false).map((it) => {
      const unlocked = true;
      const usable = unlocked && it.ready !== false;
      const equipped = save.equipped[slot] === it.id;
      const cls = ['gear-item', equipped ? 'equipped' : '', !unlocked ? 'locked' : '', it.ready === false ? 'soon' : ''].join(' ');
      const desc = unlocked ? it.desc : `${ico('lock')}${it.unlock}`;
      return `<button class="${cls}" data-kind="${slot}" data-id="${it.id}" ${usable ? '' : 'disabled'}>
        <div class="gi">${ico(it.icon)}</div><div class="gn">${it.name}</div><div class="gd">${desc}</div></button>`;
    });
    return `<div class="gear-sec"><h3>${title}</h3><div class="gear-row">${items.join('')}</div></div>`;
  };
  $('gear-sections').innerHTML = sec(t('gear.weapon'), 'weapons', WEAPONS, 'weapon') + sec(t('gear.armor'), 'armors', ARMORS, 'armor') + sec(t('gear.charm'), 'charms', CHARMS, 'charm');
  $('gear-sections').querySelectorAll('.gear-item:not([disabled])').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.id === 'null' ? null : b.dataset.id;
      save.equipped[b.dataset.kind] = id;
      saveSave(save);
      playSfx('menu');
      // the equipped weapon leaves the rack (house.setGear); he never holds it at home
      house.setGear(save); // the rack hides the weapon he now holds
      renderGear();
    };
  });
}

function renderZones() {
  $('zone-list').innerHTML = ZONES.filter((z) => zoneUnlocked(save, z) && !z.soon && getZone(z.id)).map((z) => {
    const open = zoneUnlocked(save, z) && !z.soon && getZone(z.id);
    const req = z.requires ? ZONES.find((x) => x.id === z.requires) : null;
    const desc = open ? z.desc : z.soon && zoneUnlocked(save, z) ? t('zones.soon') : `${ico('lock')} ${t('zones.clear', { zone: req?.name })}`;
    const best = save.cleared.includes(z.id) ? t('zones.cleared') : save.best[z.id] ? t('zones.best', { n: save.best[z.id] }) : '';
    return `<button class="zone ${open ? '' : 'locked'}" data-id="${z.id}"><span class="zi">${ico(z.icon)}</span>
      <span><div class="zn">${z.name}</div><div class="zd">${desc}</div>${best ? `<div class="zb">${best}</div>` : ''}</span></button>`;
  }).join('');
  $('zone-list').querySelectorAll('.zone:not(.locked)').forEach((b) => {
    b.onclick = () => {
      initAudio();
      playSfx('menu');
      startRun(getZone(b.dataset.id));
    };
  });
}

function startNewRun() {
  // only one zone open: skip the picker and go straight in
  const open = ZONES.filter((z) => zoneUnlocked(save, z) && !z.soon && getZone(z.id));
  if (open.length === 1) {
    startRun(getZone(open[0].id));
    return;
  }
  renderZones();
  $('zones').classList.add('show');
}
$('play-btn').onclick = () => {
  initAudio();
  playSfx('menu');
  // a saved run would be lost: ask first
  if (loadRun()) $('confirm-new').classList.add('show');
  else startNewRun();
};
$('confirm-yes').onclick = () => { playSfx('menu'); clearRun(); $('confirm-new').classList.remove('show'); renderTitleButtons(); startNewRun(); };
$('confirm-no').onclick = () => { playSfx('menu'); $('confirm-new').classList.remove('show'); };
$('continue-btn').onclick = () => {
  const r = loadRun();
  if (!r) return renderTitleButtons();
  initAudio();
  playSfx('menu');
  startRun(getZone(r.zone), r);
};
/** CONTINUE is the big button when a run is saved; NEW RUN steps down to a smaller one */
function renderTitleButtons() {
  const has = !!loadRun();
  $('continue-btn').style.display = has ? '' : 'none';
  $('play-btn').className = has ? 'mid-btn' : 'big-btn';
}
$('zones-back').onclick = () => $('zones').classList.remove('show');
$('gear-btn').onclick = () => {
  initAudio();
  playSfx('menu');
  renderGear();
  $('gear').classList.add('show');
};
$('gear-back').onclick = () => {
  $('gear').classList.remove('show');
};
$('retry-btn').onclick = toTitle;
$('clear-btn').onclick = toTitle; // replaced per clear by zoneCleared()

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
let toastTimer = 0;
function toast(text) {
  $('toast').innerHTML = text;
  $('toast').classList.add('show');
  toastTimer = 1.5;
}
function updateHud() {
  const s = state.stats;
  $('hp-fill').style.width = (state.hp / s.maxHp) * 100 + '%';
  $('hp-text').textContent = `${state.hp}/${s.maxHp}`;
  // energy: a smaller bar split into one segment per point
  $('ep-fill').style.width = (state.ep / s.maxEp) * 100 + '%';
  $('ep-ticks').style.setProperty('--seg', 100 / s.maxEp + '%');
  $('gold').innerHTML = `${ico('coin')}${state.gold || 0}`;
  const z = state.zone;
  $('room-label').innerHTML = state.battle && z
    ? t('hud.where', { zone: tx(z.name).toUpperCase(), n: state.battle > z.battles ? t('hud.boss') : state.battle })
    : '';
}
let targetSet = null;
/** low, close camera framing the given enemies (picking a target) */
function targetCam(list) {
  if (!list.length) return CAM_BATTLE;
  const c = new THREE.Vector3();
  for (const e of list) c.add(e.root.position);
  c.divideScalar(list.length);
  const one = list.length === 1;
  return {
    pos: c.clone().add(new THREE.Vector3(one ? 1.6 : 2.0, one ? 2.0 : 2.6, one ? 5.2 : 7.0)),
    look: c.clone().add(new THREE.Vector3(0, one ? 1.0 : 0.8, 0)),
  };
}
function setTargets(list) {
  targetSet = list ? (Array.isArray(list) ? list : [list]) : null;
}
function buildEnemyHud() {
  const box = $('ehp');
  box.innerHTML = '';
  for (const e of state.enemies) {
    const d = document.createElement('div');
    d.className = 'ehp-item';
    d.innerHTML = `<div class="nm"></div><div class="b"><div></div></div>`;
    box.appendChild(d);
    e.hud = d;
    e.hudNm = d.querySelector('.nm');
    e.hudBar = d.querySelector('.b div');
  }
}
const _p = new THREE.Vector3();
function updateEnemyHud() {
  const w = app.clientWidth, h = app.clientHeight;
  for (const e of state.enemies) {
    if (!e.hud) continue;
    e.hud.style.display = e.alive ? '' : 'none';
    if (!e.alive) continue;
    _p.copy(e.root.position).setY(e.root.position.y + e.height + 0.25).project(camera);
    e.hud.style.left = (_p.x * 0.5 + 0.5) * w + 'px';
    e.hud.style.top = (-_p.y * 0.5 + 0.5) * h + 'px';
    const hidden = e.hideBar || state.weather === 'blizzard'; // whiteout: no name, no bar
    e.hud.classList.toggle('whiteout', hidden);
    e.hud.classList.toggle('elite', !!e.trait);
    const nm = hidden ? '???' : `${e.charging ? '<i class="pi pi-warn warn"></i> ' : ''}${e.trait ? `<i class="pi pi-${TRAIT_ICON[e.trait]}"></i>` : ''}${tx(e.name)}${e.burnTurns > 0 ? ' <i class="pi pi-burn burn"></i>' : ''}`;
    if (e.hudNm.innerHTML !== nm) e.hudNm.innerHTML = nm;
    const shown = e.mirrorOf && e.mirrorOf.alive ? e.mirrorOf : e; // mirage copies show the real one's HP
    e.hudBar.style.width = (shown.hp / shown.maxHp) * 100 + '%';
    e.hud.classList.toggle('target', !!targetSet && targetSet.includes(e) && targetSet.length === 1);
  }
}

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------
let viewShift = 0;
// ---- battle camera: drag to orbit / tilt, wheel or pinch to zoom -----------------------------------
// Enemies are drawn from one side only, so the orbit is limited to where their sprite still reads right;
// the tilt never goes under the ground or too high, the zoom has a near and a far stop.
const CAM_YAW_MAX = 1.2;                        // ~70 degrees each way
const CAM_PITCH_MIN = -0.22, CAM_PITCH_MAX = 0.3; // lower / higher than the normal angle (radians)
const CAM_ZOOM_MIN = 0.55, CAM_ZOOM_MAX = 1.45;   // distance factor: closer / farther
let camYaw = 0, camPitch = 0, camZoom = 1, camDrag = null, camDragged = false;
const _orbit = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _side = new THREE.Vector3();
const camPointers = new Map(); // pointerId -> {x, y}, for the two-finger pinch
let pinch = null;
const clampCam = () => {
  camYaw = Math.max(-CAM_YAW_MAX, Math.min(CAM_YAW_MAX, camYaw));
  camPitch = Math.max(CAM_PITCH_MIN, Math.min(CAM_PITCH_MAX, camPitch));
  camZoom = Math.max(CAM_ZOOM_MIN, Math.min(CAM_ZOOM_MAX, camZoom));
};
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'battle' || paused) return;
  camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (camPointers.size === 2) {
    const [a, b] = [...camPointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: camZoom };
    camDrag = null;
    camDragged = true;
    return;
  }
  if ($('act-btns').classList.contains('show')) return; // one-finger taps there are ATTACK/BLOCK
  camDrag = { x: e.clientX, y: e.clientY, yaw: camYaw, pitch: camPitch };
  camDragged = false;
});
addEventListener('pointermove', (e) => {
  if (camPointers.has(e.pointerId)) camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && camPointers.size === 2) {
    const [a, b] = [...camPointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d > 10) { camZoom = pinch.zoom * (pinch.d / d); clampCam(); }
    return;
  }
  if (!camDrag) return;
  const dx = e.clientX - camDrag.x, dy = e.clientY - camDrag.y;
  if (Math.abs(dx) + Math.abs(dy) > 6) camDragged = true;
  camYaw = camDrag.yaw - dx * 0.006;
  camPitch = camDrag.pitch + dy * 0.004;
  clampCam();
});
const camRelease = (e) => {
  camPointers.delete(e.pointerId);
  if (camPointers.size < 2) pinch = null;
  if (!camPointers.size) camDrag = null;
};
addEventListener('pointerup', camRelease);
addEventListener('pointercancel', camRelease);
renderer.domElement.addEventListener('wheel', (e) => {
  if (state.mode !== 'battle' || paused) return;
  e.preventDefault();
  camZoom *= Math.exp(e.deltaY * 0.0012);
  clampCam();
}, { passive: false });
// Miro's drawing in battle comes from how far the camera has turned behind him, in four even steps:
// right side, right three-quarter, left three-quarter, left side (never his front or straight back)
const VIEW_STEPS = ['E', 'NE', 'NW', 'W'];
let viewStep = 0;
function battleViewDir() {
  const u = Math.max(0, Math.min(1, -camYaw / CAM_YAW_MAX)) * VIEW_STEPS.length; // 0 .. 4
  if (u > viewStep + 1.08 || u < viewStep - 0.08) viewStep = Math.min(VIEW_STEPS.length - 1, Math.floor(u)); // a little hysteresis
  return VIEW_STEPS[viewStep];
}
function resize() {
  const w = app.clientWidth, h = app.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = THREE.MathUtils.clamp(46 * (0.5625 / camera.aspect) ** 0.6, 40, 64);
  applyViewShift();
  if (state.mode === 'title') camGoal = titleCam();
}
function applyViewShift() {
  const w = app.clientWidth, h = app.clientHeight;
  camera.setViewOffset(w, h, 0, h * viewShift, w, h);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
bindRenderer(renderer, resize); // graphics quality from the settings screen

// audio + settings (gear button; a battle stays frozen while the modal is open)
addEventListener('pointerdown', () => { initAudio(); if (state.mode === 'title') playMusic('title'); }, { once: true });
$('settings-btn').onclick = () => {
  initAudio();
  playSfx('menu');
  $('settings-btn').blur();
  // the modal is open (or was just closed by this same tap reaching its backdrop): the button only closes it
  if (isSettingsOpen()) { closeSettings(); return; }
  if (performance.now() - settingsClosedAt < 400) return;
  openGameSettings();
};
// language switch: redraw whatever dynamic text is on screen (static labels use data-i18n)
addEventListener('rr-lang', () => {
  updateHud();
  if ($('gear').classList.contains('show')) renderGear();
  if ($('zones').classList.contains('show')) renderZones();
  if (cmdRedraw) cmdRedraw();
  if (cardsRedraw) cardsRedraw();
  if (shopRedraw) shopRedraw();
  if (pathRedraw) pathRedraw();
  if (eventRedraw) eventRedraw();
  if (relicRedraw) relicRedraw();
  $('btn-act-label').textContent = t(btnAct.classList.contains('block-mode') ? 'block' : 'attack');
});
$('cmd-grid').addEventListener('click', (e) => { if (e.target.closest('.cmd')) playSfx('menu'); });

world.setupZone(getZone('plains') || stubZone, kit);
toTitle();
if (ADMIN) {
  // small badge so test mode is never mistaken for the real game
  const b = document.createElement('div');
  b.className = 'admin-badge';
  b.textContent = 'ADMIN';
  document.getElementById('app').appendChild(b);
  if (ADMIN_ZONE && getZone(ADMIN_ZONE)) setTimeout(() => startRun(getZone(ADMIN_ZONE)), 300);
}

// ---------------------------------------------------------------------------
// Pause menu + quit run (all progress of the run is lost)
// ---------------------------------------------------------------------------
const baseline = new Set(scene.children);
function setPaused(on) {
  paused = on;
  $('pause').classList.toggle('show', on);
}
function abortRun() {
  // Every step of a run waits on the game clock or a button, so dropping the
  // pending tasks and the menu buttons freezes the old run for good.
  tasks = [];
  defense = null;
  presses.length = 0;
  actHeld = false;
  hideActButtons();
  $('cmd-panel').classList.remove('show');
  $('cmd-grid').innerHTML = '';
  $('cards').innerHTML = '';
  $('meter').classList.remove('show', 'full');
  $('hint').classList.remove('show');
  stopSfx('charge');
  for (const r of cueRings) scene.remove(r.m, r.target);
  cueRings.length = 0;
  fx.clear();
  // projectiles and props that enemy scripts added to the scene
  const keep = new Set([...fx.pool, ...fx.particles]);
  for (const o of [...scene.children]) if (!baseline.has(o) && !keep.has(o)) scene.remove(o);
  heroGuard(false);
  heroCharge(0);
  if (seller) { seller.dispose ? seller.dispose() : scene.remove(seller.root); seller = null; }
  hero.root.rotation.y = 0;
  state.stance = false;
  state.heroMove = 0;
  state.heroFacing = null;
  setPaused(false);
  playMusic('title');
  toTitle();
}
$('menu-btn').onclick = () => { playSfx('menu'); setPaused(true); };
$('resume-btn').onclick = () => { playSfx('menu'); setPaused(false); };
$('quit-btn').onclick = () => { playSfx('menu'); abortRun(); };
/** the one settings button: on the title it is plain settings; in a run it pauses and offers RESUME / MAIN MENU */
let settingsClosedAt = 0;
function openGameSettings() {
  if (isSettingsOpen()) return;
  const inGame = state.mode === 'battle';
  const wasPaused = paused;
  if (inGame) paused = true;
  openSettings({
    inGame,
    onClose: () => { paused = wasPaused; settingsClosedAt = performance.now(); },
    onResume: () => { paused = wasPaused; },
    onQuit: () => { paused = false; abortRun(); },
  });
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && state.mode === 'battle' && !isSettingsOpen() && !$('runinfo').classList.contains('show')) openGameSettings();
});

// shadows follow the time of day and the zone (src/shadows.js); silhouettes only in battle and not on Low
let shadowLookAt = -1;
function tickShadows(t) {
  SHADOW.cast = state.mode === 'battle' && getSettings().quality !== 'low';
  if (t - shadowLookAt < 1) return;
  shadowLookAt = t;
  const d = getDaytime();
  updateShadowLook(d.hour, state.zone?.id, d.night);
}
const clock = new THREE.Clock();
const _look = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const real = Math.min(clock.getDelta(), 0.05);
  if (paused) { renderer.render(scene, camera); return; }
  let dt = real;
  if (hitStop > 0) { hitStop -= real; dt = 0; } // freeze frame
  else if (slowMo > 0) { slowMo -= real; dt *= 0.3; }
  if (camPunch > 0) camPunch = Math.max(0, camPunch - real * 3);
  now += dt;
  tickShadows(performance.now() / 1000);
  runTasks(dt);

  // hero facing
  let want;
  if (state.heroFacing) want = facingAngleTo(hero.root.position, state.heroFacing);
  else if (state.mode === 'title') want = 0.15;
  else {
    const toCam = facingAngleTo(hero.root.position, camPos);
    const list = alive();
    const toEnemy = list.length ? facingAngleTo(hero.root.position, list[0].home) : Math.PI;
    let d = toEnemy - toCam;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    want = toCam + d * 0.55;
  }
  let d = want - hero.root.rotation.y;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  hero.root.rotation.y += d * (1 - Math.exp(-12 * dt));
  hero.update(dt, state.heroMove);
  if (seller) seller.update(dt);

  for (const e of state.enemies) {
    e.t += dt;
    e.flash = Math.max(0, e.flash - dt);
    const f = e.flash / 0.15;
    for (const m of e.mats) {
      if (!m.emissive) continue;
      if (e.burnTurns > 0) m.emissive.setRGB(0.3 + f, 0.08 + f, f);
      else m.emissive.setRGB(f, f, f);
    }
    if (!e.busy && e.alive) {
      try { e.def.idle && e.def.idle(e, dt); } catch (err) { console.error(err); e.def.idle = null; }
      e.jolt = Math.max(0, e.jolt - dt);
      e.root.position.set(e.home.x + Math.sin(now * 80) * e.jolt * 0.4, 0, e.home.z);
      const wantE = facingAngleTo(e.root.position, hero.root.position);
      let de = wantE - e.root.rotation.y;
      de = Math.atan2(Math.sin(de), Math.cos(de));
      e.root.rotation.y += de * (1 - Math.exp(-6 * dt));
    }
  }

  if (state.mode === 'title') {
    // the house eases its own camera (drag to look around, calm return)
    house.update(real);
    camGoal = titleCam();
    camPos.copy(camGoal.pos);
    camLook.copy(camGoal.look);
  } else {
    camPos.lerp(camGoal.pos, 1 - Math.exp(-3 * dt));
    camLook.lerp(camGoal.look, 1 - Math.exp(-3 * dt));
  }
  camera.position.copy(camPos);
  hero.viewDir = state.mode === 'battle' ? battleViewDir() : null;
  if (state.mode === 'battle' && (camYaw || camPitch || camZoom !== 1)) {
    // orbit (yaw), tilt (pitch) and zoom around what the camera looks at; limits are applied when input arrives
    _orbit.copy(camera.position).sub(camLook);
    _orbit.applyAxisAngle(_up, camYaw);
    _side.crossVectors(_orbit, _up).normalize();
    _orbit.applyAxisAngle(_side, camPitch).multiplyScalar(camZoom);
    camera.position.copy(camLook).add(_orbit);
    if (camera.position.y < 1.2) camera.position.y = 1.2; // never into the ground
  }
  // camera punch: a quick push toward what the camera looks at
  if (camPunch > 0) camera.position.lerp(camLook, camPunch * camPunch * 0.12);
  if (shake > 0) {
    shake -= dt;
    camera.position.x += (Math.random() - 0.5) * shake * 0.6;
    camera.position.y += (Math.random() - 0.5) * shake * 0.6;
  }
  camera.lookAt(_look.copy(camLook));
  // portrait battles: the move menu covers the bottom, so slide the picture up (keeps the low camera angle)
  const shiftGoal = state.mode === 'title' ? house.viewShift(camera.aspect) : app.clientHeight > app.clientWidth ? 0.04 : 0;
  if (Math.abs(viewShift - shiftGoal) > 1e-4) {
    if (state.mode === 'title') viewShift = shiftGoal; // the house never slides: its framing is exact
    viewShift += (shiftGoal - viewShift) * (1 - Math.exp(-3 * dt));
    if (Math.abs(viewShift - shiftGoal) < 1e-3) viewShift = shiftGoal;
    applyViewShift();
  }

  updateCueRings(dt);
  fx.update(dt);
  updateEnemyHud();
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) $('toast').classList.remove('show');
  }
  renderer.render(scene, camera);
});

// dev-only hook for quick testing in the console
if (import.meta.env.DEV) window.__rr = { scene, hero, renderer, showEnemyInfo: (e) => showEnemyInfo(e), showRunInfo: () => showRunInfo(), house, state, alive, save, damageEnemy, visitSeller: () => visitSeller(), chooseUpgrade: () => chooseUpgrade(), spawnEnemy, SLOTS, choosePath, relicReward, mysteryEvent, campfire, showEvent };
