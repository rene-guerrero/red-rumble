import * as THREE from 'three';
import './pixel-fonts.js';
import { preloadAll } from './preload.js';
preloadAll(); // loading screen: every sprite and UI image up front
import './keynav.js';
import * as CH from './character.js';
import { World } from './world.js';
import { FX } from './fx.js';
import { addFace } from './battle-enemies.js';
import { UPGRADES, baseStats } from './battle-upgrades.js';
import { isBlockItem, RELICS, RELIC_TAGS, relicIcon, relicTags, FORGE, FORGE_UPS, NOT_SOLD, UP_PRICE, CHEST_PRICE, CHEST_ODDS, chestDesc, MOVE_PRICE, MOVE_RARITY, RELIC_PRICE, RELIC_CHANCE, JEWEL, POTION_PRICE, POTION_BATTLES, POTION_CHANCE, PREMIUM_FROM, PREMIUM_MULT, merchIcon, shopFx, holoFx } from './shop-catalog.js';
import { WEAPONS, ZONES, loadSave, saveSave, unlockWeapon, unlockPet, bestProgress, ADMIN, ADMIN_ZONE, ADMIN_BATTLE, ADMIN_SHINY, ADMIN_DEATH, ADMIN_PET } from './meta.js';
import { PETS, PET_TREATS, TREAT_PRICE, PetRig, petDef, petName, petLines, petIcon, petStats, treatView } from './pets.js'; // PETS
import { ensureMeta, isOpen, checkUnlocks, markSeen, itemInfo } from './unlocks.js';
import { openCollection } from './collection.js';
import { initAudio, playMusic, playJingle, playSfx, stopSfx } from './audio.js';
import { t, tx } from './i18n.js';
import { getDaytime, daytimeWalk } from './daytime.js';
import { rendererOptions, bindRenderer, openSettings, isSettingsOpen, closeSettings, getSettings } from './settings.js';
import { SHADOW, updateShadowLook } from './shadows.js';
import stubZone from './zone-stub.js';
import { House, fadeThrough, fadeIn } from './house.js';
import { EnemyHud } from './enemy-hud.js';
import { SIG, sigOf, sigTitle, SIG_MIN_NEED, SIG_ECHO, SIG_HUNGER, SIG_GOLD, SIG_SIGIL_EP, SIG_STORM_BURN, SIG_POISON } from './signature.js'; // SIGNATURE
import { Spotlight } from './spotlight.js'; // SPOTLIGHT
import { LowHp } from './lowhp.js'; // LOW HP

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
// where the hero stands in a fight. On bow runs Leap Shot moves it back towards the camera (heroSteps, see
// "DISTANCE"); HERO_HOME is that live spot (everything that aims at the hero uses it), HERO_BASE the normal one
// (x -1.4, was -0.9: together with the slot row below moved back and right, a monster in the back-left slot is
// no longer hidden behind him from the battle camera, on a wide screen or a phone held upright)
const HERO_BASE = new THREE.Vector3(-1.4, 0, 3.0);
const HERO_HOME = HERO_BASE.clone();

const CAM_BATTLE = { pos: new THREE.Vector3(1.6, 5.0, 15.2), look: new THREE.Vector3(0.1, 0.0, -0.8) };
// the normal framing; on bow runs CAM_BATTLE is shifted back with the hero after a Leap Shot (camToHero)
const CAM_HOME = { pos: CAM_BATTLE.pos.clone(), look: CAM_BATTLE.look.clone() };
// a run opens close on the hero and pulls back to CAM_BATTLE
const CAM_INTRO = { pos: new THREE.Vector3(-1.2, 2.2, 10.5), look: new THREE.Vector3(-1.4, -0.4, 3) }; // (follows HERO_BASE)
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
let emberT = 0; const _ember = new THREE.Vector3(), _emberV = new THREE.Vector3(), EMBER = new THREE.Color(1, 0.45, 0.12), EMBER_HOT = new THREE.Color(1, 0.9, 0.4); // max-streak embers
let hitStop = 0, slowMo = 0, camPunch = 0; // juice: freeze frames, slow motion, camera push-in
// ---- SPOTLIGHT / LOW HP (src/spotlight.js, src/lowhp.js): the cinematic beat on big moments, the low-health HUD.
// Admin: ?admin&lowhp starts every fight at 25% HP; the spotlight is tuned (or switched off) in SPOTLIGHT.
const spot = new Spotlight($('hud'));
const lowHp = new LowHp($('hud'));
const ADMIN_LOWHP = ADMIN && new URLSearchParams(location.search).has('lowhp');
let luckyCrit = false; // the last rollAtk crit came from the dice (not a relic or a katana PERFECT): spotlight-worthy
/** spotlight on Miro + these monsters (signature: hold = Infinity, released when the move ends) */
const spotOn = (list, opts) => spot.start(list, hero.root.position, opts);
// ---- /SPOTLIGHT / LOW HP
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

// PETS: this run's companion in the world (src/pets.js); the game logic is under "PETS" further down
const pet = new PetRig(scene, camera, { tween, wait });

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
  if (type === 'act' && defense && noBlock()) type = 'dodge'; // BOW: no guard at all, ATTACK (or a tap) dodges too
  presses.push({ type, time: now });
  if (presses.length > 30) presses.shift();
  if (defense && !defense.used) {
    defense.used = true;
    // HERO STATUS: stuck in goo, the dodge goes nowhere (the press still counts, as a miss)
    if (type === 'dodge' && state.heroSticky > 0 && !noBlock()) { fx.damageNumber(HERO_HOME, 3.2, `${ico('gel')}${t('st.stuck')}`, 'rating miss'); }
    else if (type === 'dodge') heroDodge();
    else {
      heroGuard(true);
      setTimeout(() => { if (!state.stance && !state.kStance) heroGuard(false); }, 380);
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
  btnAct.style.visibility = defend && noBlock() ? 'hidden' : ''; // BOW: no BLOCK button, only DODGE
  btnDodge.classList.toggle('dim', !defend);
  btnAct.classList.toggle('cue', !defend);
  btnDodge.classList.remove('cue');
}
function hideActButtons() {
  $('act-btns').classList.remove('show');
}

/** judge an offensive timed press against contact time T */
// timing: base window (s) and the share of it that counts as PERFECT
const TIMING = 0.12, PERFECT = 0.4, LATE = 0.75; // PERFECT ±48 ms; the late side reaches 90 ms (phone touch delay), the early side 120 ms
const isNight = () => { try { return !!getDaytime().night; } catch { return false; } };
/** timing reflex with Owl Eyes (wider at night) */
// a softer start: wider windows in the first zones while new players learn the rings
const ZONE_EASE = { plains: 1.25, forest: 1.1 };
const reflexNow = () => state.stats.reflex * (ZONE_EASE[state.zone?.id] || 1) * (state.stats.owlEyes && isNight() ? 1.25 : 1)
  * (1 - Math.min(state.cold || 0, 10) * 0.04); // Snowpeak frostbite: every point of Cold narrows the windows
async function judge(open, T, mult = 1) {
  const w = TIMING * reflexNow() * mult * (state.heroSlow > 0 ? SLOW_WIN : 1) * focusWin(); // (HERO STATUS: slowed; SUPPORT: Focus)
  await wait(w * LATE);
  const list = presses.filter((p) => p.time >= open && p.time <= T + w * LATE);
  missWhy = null;
  if (!list.length) { missWhy = { late: T + w * LATE }; return 'miss'; } // nothing yet: a press right after counts as LATE
  const p = list[0];
  if (p.type !== 'act') return 'miss';
  const d = p.time - T;
  if (d < -w) { missWhy = 'early'; return 'miss'; }
  return Math.abs(d) < w * PERFECT ? 'perfect' : 'good';
}

const RATING_TEXT = { perfect: 'PERFECT!', good: 'GOOD!', miss: 'MISS', parry: 'PARRY!', perfectDodge: 'PERFECT DODGE!', dodge: 'DODGE', block: 'BLOCK', hit: '' };
/** why the last timed press missed (judge / strike): 'early', 'late', { late: t } (no press yet), or null */
let missWhy = null;
/** no press inside the window: if one comes just after it, it was LATE (shown a moment later, nothing waits on it) */
function lateCheck(after, pos, height) {
  wait(0.3).then(() => {
    if (presses.some((p) => p.time > after && p.time <= after + 0.3)) fx.damageNumber(pos, height, t('r.late'), 'rating miss');
  });
}
function rate(r, pos, height = 2.4) {
  state.lastRating = r;
  let text = RATING_TEXT[r] && t('r.' + r);
  if (r === 'miss' && missWhy) { // tell new players why: too early or too late
    if (missWhy === 'early' || missWhy === 'late') text = t('r.' + missWhy);
    else if (missWhy.late) lateCheck(missWhy.late, pos, height + 0.6);
  }
  missWhy = null; // used once: any rating clears it
  if (text) fx.damageNumber(pos, height, text, 'rating ' + (r === 'parry' || r === 'perfectDodge' ? 'perfect' : r === 'dodge' || r === 'block' ? 'good' : r));
  const climb = { step: Math.min(streakCap(), (state.streak || 0) + 1) * 2 - 2 }; // the perfect sound goes up the scale with the streak
  if (r === 'perfect') playSfx(r, climb);
  else if (r === 'good' || r === 'miss') playSfx(r);
  else if (r === 'parry' || r === 'perfectDodge') playSfx('perfect', climb);
  else if (r === 'dodge' || r === 'block') playSfx('good');
  if ((r === 'perfect' || r === 'parry' || r === 'perfectDodge') && state.stats.vamp) healHero(state.stats.vamp);
  if (r === 'perfect' || r === 'parry' || r === 'perfectDodge') {
    if (state.cold > 0) { state.cold = Math.max(0, state.cold - 1); updateCold(); }
    if (state.tremor) tremorPerfect(); // RED RIFT: keeping your nerve in a tremor round pays
    // Old Hourglass relic: the first PERFECT in a move that cost EP gives 1 back
    if (hasRelic('hourglass') && state.epMove) { state.epMove = false; state.ep = Math.min(state.stats.maxEp, state.ep + 1); fx.damageNumber(hero.root.position, 3.0, `+1${ico('ep')}`, 'ep'); updateHud(); }
    state.perfects = (state.perfects || 0) + 1; // counted for the pay screen (and the Scarab)
    bumpStreak();
    hitStop = Math.max(hitStop, 0.07 + 0.012 * Math.min(state.streak, 6)); // a tiny freeze sells the perfect, a bit longer as the streak climbs
  } else if (r === 'miss') breakStreak();
  sigRate(r); // SIGNATURE: the meter
}

// ---------------------------------------------------------------------------
// Perfect streak: every perfect press in a row adds +10% damage, up to the streak cap
// (5, raised by the Hot Streak power-up). With Hot Streak, every 3rd perfect also gives 1 EP.
// A miss or a clean hit taken resets it.
// ---------------------------------------------------------------------------
const streakCap = () => state.stats?.streakCap || 5;
const streakMult = () => 1 + Math.min(state.streak || 0, streakCap()) * 0.1;
function bumpStreak() {
  state.streak = Math.min(streakCap(), (state.streak || 0) + 1);
  save.stats.streak = Math.max(save.stats.streak, state.streak); // milestone (src/unlocks.js), saved after the fight
  if (state.streak >= 5 && hasRelic('globe') && !state.globeUsed) {
    state.globeUsed = true;
    for (const o of alive()) o.frozenTurns = Math.max(o.frozenTurns || 0, 1);
    toast(`${ico('frozen')} ${t('globe')}`);
  }
  state.perfects = (state.perfects || 0) + 1;
  if (state.stats.streakEp && state.perfects % 3 === 0) { // Hot Streak power-up
    state.ep = Math.min(state.stats.maxEp, state.ep + 1);
    fx.damageNumber(hero.root.position, 3.4, `+1${ico('ep')}`, 'ep');
    updateHud();
  }
  showStreak(true);
}
function breakStreak() {
  if ((state.streak || 0) >= 2) { const el = $('streak'); el.classList.add('broke'); setTimeout(() => el.classList.remove('broke'), 400); }
  // Streak Keeper relic: a broken streak keeps half
  const before = state.streak || 0;
  state.streak = hasRelic('keeper') ? Math.floor(before / 2) : 0;
  // War Drum relic: no cap, but a broken streak bites back (1 HP per 2 stacks lost)
  const bite = hasRelic('drum') ? Math.floor((before - state.streak) / 2) : 0;
  if (bite > 0 && state.hp > 0) { fx.damageNumber(hero.root.position, 3.6, t('drum'), 'rating miss'); damageHero(bite); }
  state.perfects = 0;
  showStreak(false);
}
function showStreak(bump) {
  const el = $('streak'), n = state.streak || 0;
  el.classList.toggle('show', n >= 2);
  if (n < 2) return;
  const max = n >= streakCap();
  el.innerHTML = `${ico('star')}<b>×${n}</b>${max ? `<small>${t('streak.max')}</small>` : ''}`;
  el.classList.toggle('hot', max);
  if (bump) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
}

// timing cue ring that closes onto a point
const cueRings = [];
const ringGeo = new THREE.RingGeometry(0.86, 1, 40);
const fillGeo = new THREE.CircleGeometry(0.86, 40);
const RING_GOLD = new THREE.Color(0xffd23f), RING_WHITE = new THREE.Color(0xffffff);
function cueRing(pos, dur, color = 0xffffff) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, side: THREE.DoubleSide }));
  const target = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.5, depthTest: false, side: THREE.DoubleSide }));
  // the target fills up with gold as the ring closes: full = now (easier to read for new players)
  const fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.2, depthTest: false, side: THREE.DoubleSide }));
  m.renderOrder = target.renderOrder = 10;
  fill.renderOrder = 9;
  m.position.copy(pos);
  target.position.copy(pos);
  fill.position.copy(pos);
  fill.scale.setScalar(0.001);
  scene.add(m, target, fill);
  cueRings.push({ m, target, fill, t: 0, dur, pos: pos.clone(), wobble: (!!state.tremor || alive().some((x) => x.wobble)) && !state.stats?.steady }); // RED RIFT: tremors (and the raging Red Rumble, e.wobble) shake the rings (Steady Boots: not)
  if (import.meta.env.DEV && window.__rr?.onCue) window.__rr.onCue(dur);
}
function updateCueRings(dt) {
  for (let i = cueRings.length - 1; i >= 0; i--) {
    const r = cueRings[i];
    r.t += dt;
    const k = r.t / r.dur;
    r.m.quaternion.copy(camera.quaternion);
    r.target.quaternion.copy(camera.quaternion);
    r.fill.quaternion.copy(camera.quaternion);
    // the gold fill grows with the ring; inside the PERFECT window the target flashes white
    const perfectNow = Math.abs(r.t - r.dur) < TIMING * reflexNow() * PERFECT;
    r.fill.scale.setScalar(0.55 * Math.max(0.001, Math.min(1, k)));
    r.fill.material.opacity = k < 1 ? 0.18 + 0.5 * k : Math.max(0, 0.68 - (k - 1) * 4);
    r.target.material.color.copy(perfectNow ? RING_WHITE : RING_GOLD);
    r.m.scale.setScalar(Math.max(0.55, 0.55 + 2.2 * (1 - k)));
    if (r.wobble && k < 1) { // a tremor round: the closing ring jitters, so perfects are harder to judge
      r.m.position.set(r.pos.x + Math.sin(r.t * 41) * 0.09, r.pos.y + Math.cos(r.t * 33) * 0.09, r.pos.z);
      r.m.scale.multiplyScalar(1 + Math.sin(r.t * 27) * 0.06);
    }
    r.target.scale.setScalar(0.55);
    r.m.material.opacity = k < 1 ? 0.9 : Math.max(0, 1 - (k - 1) * 6);
    r.target.material.opacity = perfectNow ? 1 : k < 1 ? 0.5 : Math.max(0, 0.5 - (k - 1) * 3);
    if (k > 1.25) {
      scene.remove(r.m, r.target, r.fill);
      r.m.material.dispose();
      r.target.material.dispose();
      r.fill.material.dispose();
      cueRings.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const save = ensureMeta(loadSave());
checkUnlocks(save); // milestones an older save already met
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
  heroSteps: 0, // BOW: leaps back the hero's spot has taken this fight (HERO_HOME)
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
const _faceH = new THREE.Vector3(), _faceE = new THREE.Vector3();
const FACE_DEAD = 0.04; // monster facing: how far past the hero (screen units) before it turns round
const heroFace = (p) => { state.heroFacing = p ? p.clone() : null; };

// the run from his spot over to a monster: 1.5x slower and at an even pace (not a dash)
const HERO_APPROACH_SLOW = 1.5;
async function heroWalk(to, dur) {
  const from = hero.root.position.clone();
  const approach = from.distanceTo(HERO_HOME) < 0.3 && to.distanceTo(HERO_HOME) > 0.5;
  if (approach) dur *= HERO_APPROACH_SLOW;
  state.heroMove = 1;
  // approach: even pace, easing only in the last stretch, so the legs match the ground he covers
  const ease = approach ? (k) => (k < 0.8 ? k * 1.1 : 0.88 + (1 - (1 - (k - 0.8) / 0.2) ** 2) * 0.12) : easeOut;
  await tween(dur, (k) => hero.root.position.lerpVectors(from, to, ease(k)));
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
function damageEnemy(e, amount, { crit = false, label = null, pierce = false, linked = false } = {}) {
  if (!e.alive) return;
  // LANTERN LINK (Wisps, ctx.link): a blow on one of two linked monsters is split, its partner takes half (rounded
  // down; a blow too small to split lands on either one, 50/50). Each part then goes through its own armour, elusive
  // rule and so on.
  const mate = !linked && !e.decoy && e.linkedTo?.alive ? e.linkedTo : null;
  if (mate && amount < 2 && Math.random() < 0.5) return damageEnemy(mate, amount, { crit, label, pierce, linked: true });
  if (mate && amount >= 2) {
    const half = Math.floor(amount / 2);
    amount -= half;
    damageEnemy(mate, half, { crit: false, label: label == null ? null : `${half}`, pierce, linked: true });
    if (!e.alive) return;
  }
  // a stand-in target (the Red Rumble's planted fist, e.proxyOf): it flashes, the blow lands on its owner (x proxyMult)
  if (e.proxyOf) {
    e.flash = 0.15;
    e.jolt = 0.2;
    if (e.proxyOf.alive) damageEnemy(e.proxyOf, amount * (e.proxyMult || 1), { crit, label, pierce });
    return;
  }
  // zone hook for the hero's own blows (src/zones/rift.js: the Lava Slime's crust cracks on a PERFECT, the Ruby
  // Sentinel chips a shard back on anything less)
  if (e.def?.onHeroHit && label == null && !e.decoy) {
    const perfect = state.lastRating === 'perfect' || state.lastRating === 'parry' || state.lastRating === 'perfectDodge';
    try { e.def.onHeroHit(e, { perfect, hurtHero: (n) => damageHero(n), heroPos: hero.root.position }); } catch (err) { console.error(err); }
  }
  // a mirage copy: the hit is wasted and the copy fades
  if (e.decoy) {
    fx.damageNumber(e.root.position, e.height + 0.4, t('mirage'), 'rating miss');
    vanish(e);
    return;
  }
  // ice armour (Frost Golem): 1 damage per hit, unless Cleave or a x3 streak shatters it
  if (e.iced) {
    if (state.curMove === 'cleave' || state.curMove === 'overhead' || (state.streak || 0) >= 3
      || state.curMove === 'skewer' // SPEAR: Skewer drives through ice
      || (state.curMove === 'iaido' && state.lastRating === 'perfect') // KATANA: a perfect Iaido cuts through ice
      || state.curMove === 'sig') { // SIGNATURE: the big move breaks it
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
  if (e.def?.prickly && !pierce && label == null && ['slash', 'whirl', 'chop', 'sweep', 'swift', 'thousand'].includes(state.curMove)) damageHero(e.def.prickly);
  // Sun Disk relic: crits set the enemy on fire; Moon Moth relic: crits feed the streak
  if (crit && hasRelic('sundisk')) ignite(e);
  if (crit && hasRelic('moth') && label == null) { state.streak = Math.min(streakCap(), (state.streak || 0) + 1); showStreak(true); }
  // shiny abilities only judge the hero's own blows (burns, thorns, bramble... pass a label)
  if (e.shiny && label == null) {
    const perfectHit = state.lastRating === 'perfect' || state.lastRating === 'parry' || state.lastRating === 'perfectDodge';
    if (e.shiny === 'lucky' && !perfectHit && Math.random() < 0.5) {
      fx.damageNumber(e.root.position, e.height + 0.4, t('shiny.lucky'), 'rating miss');
      e.jolt = 0.2;
      playSfx('miss');
      return;
    }
    if (e.shiny === 'mirror' && !perfectHit) {
      // the blow bounces back: a third of it (at least 1) hits the hero, the monster takes nothing
      fx.damageNumber(e.root.position, e.height + 0.4, t('shiny.mirror'), 'rating miss');
      fx.burst(e.root.position.clone().setY(e.height * 0.5), new THREE.Color(0.8, 0.95, 1), 6, 4);
      e.jolt = 0.2;
      playSfx('reflect');
      damageHero(Math.max(1, Math.round(amount / 3)));
      return;
    }
    if (e.shiny === 'gilded' && perfectHit) {
      amount *= 2;
      crit = true;
      fx.damageNumber(e.root.position, e.height + 1.0, t('shiny.gilded'), 'shiny');
    }
  }
  // elusive enemies (Wisp) only take full damage from PERFECT presses
  if (e.def?.elusive && state.lastRating !== 'perfect' && state.lastRating !== 'parry' && label == null) {
    amount *= 0.5;
    label = `${Math.max(1, Math.round(amount))}`;
  }
  // Wisp Lantern relic: perfect presses set enemies on fire
  if (hasRelic('lantern') && state.lastRating === 'perfect' && label == null) ignite(e);
  amount = Math.max(1, Math.round(amount - (pierce ? 0 : (e.armor || 0) + hideCut(e)))); // (ENEMY PASSIVES: Thick Hide; pierce goes through both)
  if (label == null) spikyHit(e); // ENEMY PASSIVES: Spiky
  e.hp -= amount;
  e.hitSince = true; // (def.afterTurn: the Stumpkin's Regrow only heals a turn nobody hit it)
  e.flash = 0.15;
  e.jolt = 0.2;
  const st = label == null && (state.streak || 0) >= 2 ? ` st${Math.min(5, state.streak)}` : ''; // the hero's own blows grow with the streak
  const pf = label == null && (state.lastRating === 'perfect' || state.lastRating === 'parry' || state.lastRating === 'perfectDodge') ? ' pf' : ''; // a perfect-timed blow flashes gold
  fx.damageNumber(e.root.position, e.height + 0.4, label ?? amount, (crit ? 'crit' : '') + st + pf);
  if (crit && label == null) hitStop = Math.max(hitStop, 0.05); // crits land with a short freeze
  fx.burst(e.root.position.clone().setY(e.height * 0.5), new THREE.Color(1, 1, 0.7), crit ? 10 : 6, 5);
  shake = Math.max(shake, crit ? 0.25 : 0.12);
  if (crit) camPunch = Math.max(camPunch, 0.6);
  if (crit && luckyCrit && label == null && state.lastRating === 'perfect' && state.curMove !== 'sig' && !supportNow()) spotOn([e]); // SPOTLIGHT: a PERFECT crit
  luckyCrit = false;
  playSfx(crit ? 'crit' : 'enemyHit');
  if (e.hp <= 0) killEnemy(e);
  else {
    rageCheck(e); // LOW-HP RAGE
    if (e.def?.onHurt && !e.decoy) try { e.def.onHurt(e, amount, e.ctx); } catch (err) { console.error(err); } // (the Puffcap's Spore Seedling)
  }
}
function rollAtk(mult = 1) {
  const low = state.hp < state.stats.maxHp / 2;
  // relics: Duelist's Glove (the move after a parry crits), Blood Rose (below half HP everything crits)
  luckyCrit = Math.random() < state.stats.crit; // SPOTLIGHT: only a rolled crit counts as a big moment
  const crit = luckyCrit || !!state.gloveCrit || (low && hasRelic('rose'));
  const critMult = 2;
  const wild = state.stats.wildHeart && low ? 1.5 : 1;
  const atk = state.stats.atk + (state.stats.sunblade && !isNight() ? 2 : 0)
    + (hasRelic('midas') ? Math.floor((state.gold || 0) / 20) : 0) // Midas Knuckles relic: gold is damage
    + (state.buff?.sharpen > 0 ? SHARPEN_ATK : 0); // SUPPORT: Sharpen
  const cry = state.warcry ? 2 : 1; // War Cry: the next attack hits twice as hard
  return { dmg: atk * mult * streakMult() * wild * cry * (state.stats.dmgMult || 1) * (crit ? critMult : 1), crit };
}
const _coinTo = new THREE.Vector3();
/** +n EP (capped) with a little label: over the hero, or at pos/height (e.g. over the monster you just killed) */
function gainEp(n, pos = HERO_HOME, height = 3.5) {
  if (state.ep >= state.stats.maxEp) return;
  state.ep = Math.min(state.stats.maxEp, state.ep + n);
  fx.damageNumber(pos, height, `+${n}${ico('ep')}`, 'ep');
  updateHud();
}
function killEnemy(e) {
  if (!e.decoy) seen(`mon:${state.zone.id}:${e.typeId}`); // the collection's bestiary
  if (!e.decoy && !e.summoned) gainEp(1, e.root.position, e.height + 1.2); // every kill pays 1 EP (summons and mirages don't)
  e.alive = false;
  e.hp = 0;
  e.charging = null;
  if (!e.decoy) { hitStop = Math.max(hitStop, e.boss ? 0.16 : 0.06); shake = Math.max(shake, e.boss ? 0.45 : 0.18); } // a kill lands heavier
  if (!e.decoy && !e.summoned && (e.boss || e.trait)) spotOn([e], { force: e.boss }); // SPOTLIGHT: the elite / boss falls
  state.kills++;
  save.stats.kills++;
  state.fightKills = (state.fightKills || 0) + 1;
  // Pyre Ash relic: a burning enemy's fire jumps to everyone else
  if (hasRelic('pyre') && e.burnTurns > 0 && !e.decoy) {
    const others = alive().filter((o) => !o.decoy);
    for (const o of others) ignite(o, e.burnDmg);
    if (others.length) fx.damageNumber(e.root.position, e.height + 1.4, `${ico('burn')}${t('pyre')}`, 'rating perfect');
  }
  // monsters drop nothing: the pay screen after the fight hands out the gold.
  // a shiny is the exception: its big pile is shown here and paid on that screen
  if (e.shiny) {
    const pile = SHINY_GOLD[0] + Math.floor(Math.random() * (SHINY_GOLD[1] - SHINY_GOLD[0] + 1));
    state.fightShiny = (state.fightShiny || 0) + pile;
    fx.damageNumber(e.root.position, e.height + 1.0, `${ico('coin')}+${pile}`, 'gold');
    shinyBeaten(e);
  }
  updateHud();
  playSfx('enemyDie');
  deathFx(e);
  // coins spill out and the hero picks them up (just the show: the pay screen still pays the fight)
  if (!e.decoy) {
    const n = e.boss ? 14 : (e.trait || state.eliteBattle === state.battle ? 7 : 4) + (state.lastRating === 'perfect' ? 2 : 0) + (e.shiny ? 8 : 0);
    fx.coins(e.root.position.clone().setY(Math.min(1.4, e.height * 0.5)), n, () => _coinTo.copy(hero.root.position).setY(1.1), (i) => playSfx('coin', { step: Math.min(i, 9) }));
  }
  for (const o of alive()) if (o.hiding === e) unhide(o); // HIDE: its cover is gone
  // beating the boss clears the zone: whatever he summoned poofs away with him
  if (e.boss) for (const o of alive()) vanish(o);
  else groupDeath(e); // group hooks: a fallen guard opens its wards, a vengeful one enrages the rest
  if (!e.boss) splitOnDeath(e); // ENEMY PASSIVES: a big slime falls apart into two small ones
  if (e.linkedTo) { if (e.linkedTo.linkedTo === e) e.linkedTo.linkedTo = null; e.linkedTo = null; } // LANTERN LINK: the thread snaps
  if (e.def?.onDeath && !e.decoy) try { e.def.onDeath(e, e.ctx); } catch (err) { console.error(err); } // its own last gasp (the Puffcap's Spore Burst)
  if (!realAlive().length) { slowMo = 0.7; camPunch = 1; } // last kill of the battle
}

// ---- how a monster goes -------------------------------------------------------------------------------
// A white hit-stop on its hurt frame, then one of two deaths, picked at random:
//   shatter   the sprite breaks into chunks of its own picture (fx.shatter)
//   dissolve  it is eaten away from the top in pixel blocks, a few of its pixels drift up
// Bosses get the long version: layers break one after the other / a slower dissolve. Nothing waits for it.
// (?admin&death=shatter|dissolve forces one.)
const DEATH_STOP = 0.07;
const _dCol = new THREE.Color(), _dPos = new THREE.Vector3(), _dVel = new THREE.Vector3();
function deathFx(e) {
  // a monster with its own death (src/zones/rift.js: the Red Rumble sinks into the ground, the totem crumbles);
  // it removes its root itself when it is done
  if (e.def?.death && !e.decoy) {
    e.flash = 0.15 + DEATH_STOP;
    Promise.resolve().then(() => e.def.death(e, e.ctx)).catch((err) => { console.error(err); scene.remove(e.root); });
    return;
  }
  const color = e.mats[0]?.color ?? new THREE.Color(1, 1, 1);
  const sprites = (e.sprite ? [e.sprite, ...Object.values(e.layers || {})] : []).filter((sp) => sp && sp.ready && sp.mesh.visible);
  if (!sprites.length) {
    // not a pixel sprite: the old squash
    fx.burst(e.root.position.clone().setY(e.radius), color, 16, 7);
    const s0 = e.root.scale.x;
    tween(0.3, (k) => e.root.scale.set(s0 * (1 + k * 0.5), s0 * Math.max(0.001, 1 - k), s0 * (1 + k * 0.5))).then(() => scene.remove(e.root));
    return;
  }
  // whatever it was doing (an attack's frames) stops: the death holds the frame it fell on (play() is now refused)
  for (const sp of sprites) sp.freeze();
  const kind = ADMIN_DEATH || (Math.random() < 0.5 ? 'shatter' : 'dissolve');
  const boss = !!e.boss;
  e.flash = 0.15 + DEATH_STOP; // all white for the hit-stop (the hurt frame shows while it flashes)
  if (e.shiny) for (let i = 0; i < 8; i++) wait(rand(0.08, 0.55)).then(() => sparkleAround(e, 0.3));
  const hideShadow = () => { if (e.shadow) e.shadow.visible = false; };

  if (kind === 'shatter') {
    const breakOne = (sp) => {
      const snap = sp.snapshot();
      if (!snap) return;
      // pieces fly away from the hero: which way is that along the picture?
      const m = snap.matrix.elements, hp = hero.root.position, p = e.root.position;
      const push = (p.x - hp.x) * m[0] + (p.z - hp.z) * m[2] >= 0 ? 1 : -1;
      fx.shatter(snap, { push, color, power: boss ? 1.35 : 1, life: boss ? 0.15 : 0 });
      sp.mesh.visible = false; // (its silhouette shadow goes with it)
    };
    if (!boss) {
      wait(DEATH_STOP).then(() => {
        e.flash = 0;
        for (const sp of sprites) breakOne(sp);
        wait(0.15).then(hideShadow);
        wait(1.2).then(() => scene.remove(e.root));
      });
      return;
    }
    // boss: it shakes and flashes while the layers break off one by one, the main body last
    const parts = sprites.filter((sp) => sp !== e.sprite).sort((a, b) => a.layer - b.layer);
    const main = sprites.includes(e.sprite) ? e.sprite : parts.pop();
    const last = Math.max(0.5, 0.2 + parts.length * 0.12 + 0.06);
    const bx = e.body.position.x;
    let pulse = -1, broke = 0;
    tween(last, (k) => {
      const tt = k * last;
      if (Math.floor(tt / 0.15) > pulse && k < 1) {
        pulse = Math.floor(tt / 0.15);
        e.flash = 0.2;
        fx.sparkle(_dPos.set(e.root.position.x + rand(-0.6, 0.6) * e.radius, e.body.position.y + rand(0.2, 0.9) * e.height, e.root.position.z + 0.3), 0.34, true);
      }
      e.body.position.x = bx + (k < 1 ? (Math.floor(tt / 0.04) % 2 ? 1 : -1) * 0.07 : 0);
      while (broke < parts.length && tt >= 0.2 + broke * 0.12) breakOne(parts[broke++]);
    }).then(() => {
      e.flash = 0;
      breakOne(main);
      shake = Math.max(shake, 0.35);
      wait(0.15).then(hideShadow);
      wait(1.4).then(() => scene.remove(e.root));
    });
    return;
  }

  // dissolve
  const dur = boss ? 0.8 : 0.36, bits = boss ? 70 : 24;
  wait(DEATH_STOP).then(() => {
    e.flash = 0;
    const snaps = [];
    for (const sp of sprites) {
      sp.show(sp.shown); // hold the frame it died on
      if (sp.castShadow) sp.castShadow.visible = false;
      const snap = sp.snapshot();
      if (snap) snaps.push(snap);
    }
    let made = 0;
    tween(dur, (k) => {
      for (const sp of sprites) sp.dissolve = Math.max(0.001, k);
      if (k > 0.85) hideShadow();
      for (; snaps.length && made < k * bits; made++) risePixel(snaps[Math.floor(Math.random() * snaps.length)], k);
    }).then(() => {
      for (const sp of sprites) sp.mesh.visible = false;
      hideShadow();
      wait(0.5).then(() => scene.remove(e.root));
    });
  });
}
/** one of the monster's own pixels lets go at the dissolve's edge and drifts up */
function risePixel(snap, k) {
  const [W, H] = snap.size, m = snap.matrix.elements;
  for (let tries = 0; tries < 6; tries++) {
    // the row the edge is at for this block's noise (see uDissolve in src/zones/sprite-enemy.js)
    const yn = clamp01((k / 0.9 - 0.38 * Math.random()) / 0.62);
    const i = Math.floor(Math.random() * W), j = Math.min(H - 1, Math.floor(yn * H));
    if (!snap.pixel(i, j, _dCol)) continue;
    const u = (i + 0.5) / W - 0.5, v = 0.5 - (j + 0.5) / H;
    _dPos.set(m[12] + m[0] * u + m[4] * v + m[8] * 0.03, m[13] + m[1] * u + m[5] * v + m[9] * 0.03, m[14] + m[2] * u + m[6] * v + m[10] * 0.03);
    fx.pixel(_dPos, _dCol, _dVel.set(rand(-0.25, 0.25), rand(1.5, 3), 0), rand(0.22, 0.34), 2);
    return;
  }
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
  if (ZONE_EASE[state.zone?.id]) return; // a softer start: no counter-hit in the first zones (a miss only hits weaker)
  const dmg = Math.max(1, Math.ceil(e.atk * 0.5));
  fx.damageNumber(e.root.position, e.height + 1.2, t('counter'), 'rating miss');
  e.jolt = 0.3;
  damageHero(dmg);
}
function damageHero(amount) {
  amount = Math.max(1, amount - state.stats.guard - (state.stats.glacier ? 1 : 0));
  state.hp = Math.max(0, state.hp - amount);
  sigHurt(amount); // SIGNATURE: the axe feeds on it, the bow's run of hits breaks
  if (state.hp <= 0 && hasRelic('phoenix') && !state.phoenixUsed) {
    state.phoenixUsed = true;
    state.hp = 1;
    toast(t('phoenix'));
    for (const o of alive()) ignite(o, 2); // ...and everything around goes up in flames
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
  // Giant's Heart relic: healing past full grows max HP (3 per battle at most)
  const over = hasRelic('heart') ? Math.min(before + n - state.stats.maxHp, 3 - (state.heartGain || 0)) : 0;
  if (over > 0) { state.heartGain = (state.heartGain || 0) + over; addMaxHp(over); }
  state.hp = Math.min(state.stats.maxHp, state.hp + n);
  if (state.hp > before) {
    fx.damageNumber(hero.root.position, 2.9, '+' + (state.hp - before), 'heal');
    playSfx('heal');
  }
  updateHud();
}

// ---------------------------------------------------------------------------
// HERO STATUS: what a monster's blow leaves on Miro, with an icon and its turns left in the status row
// (renderHeroStatus). Poison and burn tick 1 damage at the start of his turn (state.heroPoison / heroBurn, set by
// strike { poison, burn }); these two last through the next monsters' round (2 = the rest of this round, his turn,
// and the next round; they wear off when his turn after that starts):
//   sticky (strike { sticky }, Dewdrop Slime's Sticky Glob): stuck in goo, he can't dodge, only block
//   slow   (strike { slow }, Snowpeak's Yeti Cub): numb with cold, every timing window is tighter (SLOW_WIN)
//   blind  (strike { blind }, Scarecrow's straw dust, Puffcap's spores): no timing rings for his defence (ctx.cue,
//          like e.noRing) and a dark vignette: read the monster instead. Once per monster a battle, not in battle 1
// ---------------------------------------------------------------------------
const SLOW_WIN = 0.7;
const HERO_STATUS = { sticky: ['heroSticky', 'gel', 'st.sticky'], slow: ['heroSlow', 'cold', 'st.slow'], blind: ['heroBlind', 'owl-eyes', 'st.blind'] };
function heroStatus(kind) {
  const [key, icon, text] = HERO_STATUS[kind];
  state[key] = 2;
  fx.damageNumber(HERO_HOME, 3.6, `${ico(icon)}${t(text)}`, 'player');
  hint(t(text + '.hint'));
}
/** start of his turn: one step off each of them */
function heroStatusTick() {
  for (const [key] of Object.values(HERO_STATUS)) if (state[key] > 0) state[key]--;
}
function heroStatusClear() {
  for (const [key] of Object.values(HERO_STATUS)) state[key] = 0;
}

// ---------------------------------------------------------------------------
// Enemy strike resolution (DODGE / BLOCK / PARRY)
// ---------------------------------------------------------------------------
/** strike { leech }: the monster heals what its blow took from Miro (a green +N on it) */
function leechHeal(e, n) {
  n = Math.min(n, e.maxHp - e.hp);
  if (!e.alive || n <= 0) return;
  e.hp += n;
  fx.damageNumber(e.root.position, e.height + 0.6, '+' + n, 'heal');
  fx.burst(e.root.position.clone().setY(Math.max(0.6, e.body.position.y)), new THREE.Color(0.5, 1, 0.6), 8, 3);
}
async function strike(e, { damage, dodge = 1, block = 1, parry = true, thorns = 0, burn = 0, burnBlock = false, poison = 0, scorched = false, freezeGuard = false, cold = 0, sticky = false, slow = false, blind = false, leech = false } = {}) {
  if (state.frozenGuard) { block = 0; parry = false; } // guard frozen: only dodging works until your turn
  // BOW: no block and no parry. What could only be blocked can be dodged instead, with the block's window
  if (noBlock()) { dodge = Math.max(dodge, block); block = 0; parry = false; }
  // HERO STATUS: stuck in goo, no dodging (the bow, which can only dodge, gets a tighter dodge instead); slowed by
  // the cold, every window is tighter
  if (state.heroSticky > 0) dodge = noBlock() ? dodge * 0.6 : 0;
  if (state.heroSlow > 0) { dodge *= SLOW_WIN; block *= SLOW_WIN; }
  dodge *= focusWin(); block *= focusWin(); // SUPPORT: Focus, wider the other way
  if (e.rushNow) { dodge *= 0.9; block *= 0.9; } // Sugar Rush (Buzzlet): a hair less time to react, on top of its faster tempo
  // SPEAR: Brace meets the first attacker before its blow lands; if it survives, the blow lands at half
  if (state.brace && e.alive && !e.decoy) {
    if (braceCounter(e)) { if (defense) defense.open = now; return 'parry'; }
    damage = Math.max(1, Math.round((damage ?? e.atk) * 0.5));
  }
  const T = now;
  const open = defense ? defense.open : T - 1;
  const S = state.stats;
  const base = TIMING * reflexNow();
  const wD = base * dodge * S.dodgeWin;
  const wB = base * block * S.blockWin * (state.stance ? 1.4 : 1);
  await wait(Math.max(wD, wB, 0.06) * LATE);
  let result = 'hit';
  let pressed = false;
  missWhy = null;
  if (dodge > 0 || block > 0) {
    const list = presses.filter((p) => p.time >= open && p.time <= T + Math.max(wD, wB) * LATE);
    if (!list.length) missWhy = { late: T + Math.max(wD, wB) * LATE };
    if (list.length) {
      pressed = true;
      const p = list[0];
      const d = p.time - T;
      missWhy = d < 0 ? 'early' : 'late';
      if (p.type === 'dodge' && dodge > 0 && d >= -wD && d <= wD * LATE) result = Math.abs(d) < wD * PERFECT ? 'perfectDodge' : 'dodge';
      if (p.type === 'act' && block > 0 && d >= -wB && d <= wB * LATE) result = parry && (Math.abs(d) < wB * PERFECT || state.kStance) ? 'parry' : 'block'; // KATANA Parry Stance: any block is a parry
    }
  }
  if (defense) { defense.open = now; defense.used = false; }
  if (state.hp <= 0) return result;

  let dmg = Math.max(1, Math.round(damage ?? e.atk)) + packBonus(e) + (e.rageNow ? RAGE_BONUS : 0); // (ENEMY PASSIVES: Pack Leader; LOW-HP RAGE)
  if (e.weakNext) { e.weakNext = false; dmg = Math.max(1, Math.round(dmg * 0.6)); }
  if (e.intimTurns > 0) dmg = Math.max(1, dmg - 1); // SUPPORT: Intimidate (every blow, at least 1)
  if (e.trait === 'enraged' && e.hp < e.maxHp / 2) dmg = Math.round(dmg * 1.5);
  // Sandstorm Cloak: each enemy's first attack in a battle may miss
  if (result === 'hit' && S.cloak && !e.cloakTried) {
    e.cloakTried = true;
    if (Math.random() < 0.5) { fx.damageNumber(HERO_HOME, 3, t('r.miss'), 'rating good'); return 'dodge'; }
  }
  // HERO STATUS: dust / spores in the eyes (a guard doesn't keep them out). Once per monster a battle, never in battle 1
  if (blind && (result === 'hit' || result === 'block') && !e.blinded && state.battle >= 2) { e.blinded = true; heroStatus('blind'); }
  if (result === 'hit') {
    if (pressed) rate('miss', HERO_HOME, 3);
    else { breakStreak(); if (missWhy?.late) lateCheck(missWhy.late, HERO_HOME, 3.4); }
    missWhy = null;
    if (petShell()) return 'block'; // PETS: Tank's Shell takes the first hit(s) of the battle
    if (S.sap && !state.sapUsed) {
      // Sap Shield: the first hit each battle is soaked up
      state.sapUsed = true;
      fx.damageNumber(HERO_HOME, 3, ico('sap'), 'good');
      return 'block';
    }
    damageHero(dmg);
    // RED RIFT: burns last a turn longer at night; Cooling Salve: 1 turn less; Molten Core: they never hurt you
    if (burn > 0 && state.zone?.id === 'rift') burn = burn + (isNight() ? 1 : 0) - (S.salve ? 1 : 0);
    if (burn > 0 && !S.moltenCore) { state.heroBurn = Math.max(state.heroBurn || 0, burn); fx.damageNumber(HERO_HOME, 3.4, ico('burn'), 'player'); }
    if (freezeGuard) { state.frozenGuard = true; fx.damageNumber(HERO_HOME, 3.6, `${ico('frozen')}${t('frozenGuard')}`, 'player'); }
    if (cold > 0 && state.zone?.id === 'snow') { state.cold = (state.cold || 0) + cold; updateCold(); }
    if (poison > 0 && !S.antidote) { state.heroPoison = Math.max(state.heroPoison || 0, poison); fx.damageNumber(HERO_HOME, 3.4, ico('poison'), 'player'); }
    if (sticky) heroStatus('sticky');
    if (slow) heroStatus('slow');
    if (scorched && !S.antidote && !isNight() && state.ep > 0) { state.ep--; fx.damageNumber(HERO_HOME, 3.8, `${ico('scorched')}-1${ico('ep')}`, 'player'); updateHud(); }
    if (S.bramble && e.alive) damageEnemy(e, S.bramble, { label: ico('bramble') + S.bramble, pierce: true });
    if (e.trait === 'vampiric' && e.alive) { e.hp = Math.min(e.maxHp, e.hp + dmg); fx.damageNumber(e.root.position, e.height + 0.6, '+' + dmg, 'heal'); }
    if (leech) leechHeal(e, dmg); // strike { leech }: the Nightwing's Leech Bite drinks what it took
  } else if (result === 'dodge' || result === 'perfectDodge') {
    rate(result, HERO_HOME, 3);
    if (result === 'perfectDodge') {
      if (S.mirageStep && e.alive) damageEnemy(e, S.atk, { label: ico('mirage-step') + S.atk, pierce: true });
      if (S.dodgeEp > 0) { // Adrenaline power-up
        state.ep = Math.min(S.maxEp, state.ep + S.dodgeEp);
        fx.damageNumber(HERO_HOME, 3.5, `+${S.dodgeEp} EP`, 'crit');
        updateHud();
      }
    }
  } else if (result === 'block') {
    rate('block', HERO_HOME, 3);
    if (S.glacier) healHero(1);
    const chip = S.noChip ? 0 : Math.ceil(dmg * 0.25);
    if (chip > 0) damageHero(chip);
    if (leech && chip > 0) leechHeal(e, chip);
    if (thorns > 0) damageHero(thorns); // spiky attacks punish blocking
    // RED RIFT scorch (Magma Hound): a blocked bite still sets you on fire (a dodge or a parry doesn't)
    if (burnBlock && burn > 0) {
      burn = burn + (isNight() ? 1 : 0) - (S.salve ? 1 : 0);
      if (burn > 0 && !S.moltenCore) { state.heroBurn = Math.max(state.heroBurn || 0, burn); fx.damageNumber(HERO_HOME, 3.4, ico('burn'), 'player'); }
    }
    if (S.thorns && e.alive) damageEnemy(e, 2 * S.thorns, { label: ico('thorns') + 2 * S.thorns });
  } else if (result === 'parry') {
    hero.parry && hero.parry();
    rate('parry', HERO_HOME, 3);
    playSfx('reflect');
    playSfx('clang');
    hitStop = Math.max(hitStop, 0.11); // the parry is the hardest press: the longest freeze, a jolt and a push-in
    shake = Math.max(shake, 0.22);
    camPunch = Math.max(camPunch, 0.5);
    if (thorns > 0) damageHero(thorns);
    if (hasRelic('leech')) healHero(2);
    gainEp(state.kStance ? 2 : 1); // a parry is the hardest press: it always pays 1 EP (2 in the katana's Parry Stance)
    // relics: Bark Plate (+1 more EP), Duelist's Glove (the next move crits), Mirror Shield (the counter hits everyone)
    if (hasRelic('bark')) { state.ep = Math.min(S.maxEp, state.ep + 1); fx.damageNumber(HERO_HOME, 3.5, `+1${ico('ep')}`, 'ep'); updateHud(); }
    if (hasRelic('glove')) state.gloveCrit = true;
    const mult = S.counter * (state.stance ? 2 : 1) * (state.kStance ? 2 : 1);
    const counter = (S.atk * mult + (S.thorns ? 2 * S.thorns : 0)) * (S.dmgMult || 1);
    for (const o of hasRelic('mirror') ? [e, ...targetable().filter((x) => x !== e)] : [e]) if (o.alive) damageEnemy(o, counter, { crit: true });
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
  // ---- KATANA: fast and precise. Tight windows; PERFECT presses are true crits, GOOD ones are weak ----
  katana: [
    { id: 'swift', icon: 'swift', get name() { return t('mv.swift'); }, desc: () => t('mv.swift.d', { n: 2 + (state.stats.swiftHits || 0) }), cost: () => 0, target: true },
    { id: 'iaido', icon: 'iaido', get name() { return t('mv.iaido'); }, desc: () => t('mv.iaido.d'), cost: () => state.stats.iaidoCost, target: true },
    { id: 'thousand', icon: 'thousand', get name() { return t('mv.thousand'); }, desc: () => t('mv.thousand.d'), cost: () => state.stats.thousandCost, target: true },
    { id: 'wind', icon: 'wind', get name() { return t('mv.wind'); }, desc: () => t('mv.wind.d'), cost: () => state.stats.windCost, target: false },
    { id: 'kstance', icon: 'kstance', get name() { return t('mv.kstance'); }, desc: () => t('mv.kstance.d'), cost: () => 0, target: false },
  ],
  // ---- /KATANA ----
};

// a run starts with two simple moves; the rest are found along the way (power-up picks, the seller)
const START_MOVES = { sword: ['slash', 'lunge'], axe: ['chop', 'overhead'] };
// ---- SPEAR: reach and control. Strikes from a step away, pierces the one behind, stops wind-ups ----
MOVES.spear = [
  { id: 'thrust', icon: 'thrust', get name() { return t('mv.thrust'); }, desc: () => t('mv.thrust.d'), cost: () => 0, target: true },
  { id: 'vault', icon: 'vault', get name() { return t('mv.vault'); }, desc: () => t('mv.vault.d'), cost: () => state.stats.vaultCost, target: true },
  { id: 'spinsweep', icon: 'spinsweep', get name() { return t('mv.spinsweep'); }, desc: () => t('mv.spinsweep.d'), cost: () => state.stats.spinCost, target: false },
  { id: 'brace', icon: 'brace', get name() { return t('mv.brace'); }, desc: () => t('mv.brace.d'), cost: () => 0, target: false },
  { id: 'skewer', icon: 'skewer', get name() { return t('mv.skewer'); }, desc: () => t('mv.skewer.d'), cost: () => state.stats.skewerCost, target: true },
];
START_MOVES.spear = ['thrust', 'vault'];
// ---- /SPEAR ----
START_MOVES.katana = ['swift', 'iaido']; // KATANA
// ---- BOW: ranged, and played on DISTANCE (see "DISTANCE" below). Miro shoots from his spot; arrows reach flyers
// and the back row; monsters right up close (distance 0) take less. No guard: dodge only. Timing is on the release ----
MOVES.bow = [
  { id: 'quickshot', icon: 'quickshot', get name() { return t('mv.quickshot'); }, desc: () => t('mv.quickshot.d', { n: state.stats.shots }), cost: () => 0, target: true },
  { id: 'leap', icon: 'feet', get name() { return t('mv.leap'); }, desc: () => t('mv.leap.d'), cost: () => state.stats.leapCost, target: true },
  { id: 'aimed', icon: 'aimed', get name() { return t('mv.aimed'); }, desc: () => t('mv.aimed.d'), cost: () => state.stats.aimedCost, target: true },
  { id: 'volley', icon: 'volley', get name() { return t('mv.volley'); }, desc: () => t('mv.volley.d'), cost: () => state.stats.volleyCost, target: false },
  { id: 'knock', icon: 'pin', get name() { return t('mv.knock'); }, desc: () => t('mv.knock.d', { n: state.stats.knockPush }), cost: () => state.stats.knockCost, target: true },
];
START_MOVES.bow = ['quickshot', 'leap'];
const BOW_OLD_MOVES = { pin: 'knock', focus: 'leap' }; // a run saved before the distance rework keeps a move in their place
const BOW_PIERCE = ['aimed']; // shots that fly past a group's guard
// ---- /BOW ----
// ---- SUPPORT: set-up moves that work with every weapon (little or no damage; they help Miro or hinder the monsters).
// Found like the weapon moves (the seller's coupons, SUPPORT_TICKET), never at the start. Their buffs live in
// state.buff (turns left, see supportTick) and on the monsters (e.intimTurns, e.sandNext); all of it ends with the fight.
// They never fill the signature meter or call the spotlight (supportNow). 'focus2': the bow's old 'focus' id is taken ----
const FOCUS_WIN = 1.5;      // Focus: every timing window this much wider until the end of his next turn
const SHARPEN_ATK = 1, SHARPEN_TURNS = 3, SHARPEN_HIT = 0.5; // Sharpen: +atk for his next turns; the light hit's multiplier
const INTIM_TURNS = 2;      // Intimidate: -1 damage per blow for this many of each monster's turns
const SAND_TEMPO = 1.35;    // Sand Toss: that monster's next attack runs this much slower (e.tempo)
const WIND_HEAL = 0.15, WIND_MIN = 2; // Second Wind: share of max HP healed (at least WIND_MIN)
const SUPPORT_TICKET = 0.35; // chance a shop's coupons may offer one support move (one at most, among the weapon moves)
const SUPPORT = [
  { id: 'focus2', icon: 'focus', get name() { return t('mv.focus2'); }, desc: () => t('mv.focus2.d'), cost: () => 0, target: false },
  { id: 'haste', icon: 'adrenaline', get name() { return t('mv.haste'); }, desc: () => t('mv.haste.d'), cost: () => 3, target: false },
  { id: 'sharpen', icon: 'sharp', get name() { return t('mv.sharpen'); }, desc: () => t('mv.sharpen.d', { n: SHARPEN_ATK }), cost: () => 2, target: true },
  { id: 'intimidate', icon: 'skull', get name() { return t('mv.intimidate'); }, desc: () => t('mv.intimidate.d'), cost: () => 2, target: false },
  { id: 'sandtoss', icon: 'cloak', get name() { return t('mv.sandtoss'); }, desc: () => t('mv.sandtoss.d'), cost: () => 1, target: true },
  { id: 'secondwind', icon: 'heal', get name() { return t('mv.secondwind'); }, desc: () => t('mv.secondwind.d', { n: windHeal() }), cost: () => 2, target: false },
];
const SUPPORT_IDS = new Set(SUPPORT.map((m) => m.id));
/** a support move is being played (no signature meter, no spotlight) */
const supportNow = () => SUPPORT_IDS.has(state.curMove);
const windHeal = () => Math.max(WIND_MIN, Math.ceil((state.stats?.maxHp || 20) * WIND_HEAL));
/** the weapon's moves, then the support moves */
const allMoves = () => [...(MOVES[state.weapon] || MOVES.sword), ...SUPPORT];
// ---- /SUPPORT ----
const lockedMoves = () => (MOVES[state.weapon] || MOVES.sword).filter((m) => !state.moves.has(m.id));
const moveCard = (m) => ({
  id: 'move-' + m.id, move: m.id, icon: m.icon, rarity: MOVE_RARITY, isMove: true,
  get name() { return m.name; }, desc: () => t('choice.newMove'),
  apply: () => { state.moves.add(m.id); },
});

let cmdRedraw = null; // re-renders the open command menu after a language switch
let cmdMain = false; // the main move list is showing (taps on the hero / a monster open their close-up)
let targetPick = null; // { list, pick(e) } while choosing a target: a tap on one of those monsters picks it
let cmdAbort = null; // closes the open move menu with no move (admin "Win fight")
/** the monsters a single-target move can be aimed at */
function pickable(id) {
  if (id === 'sig') return sigTargets(); // SIGNATURE
  if (SPEAR_PICK[id]) return SPEAR_PICK[id](); // SPEAR
  if (id === 'sandtoss') return targetable(); // SUPPORT: a handful of sand reaches anyone
  // SUPPORT: Sharpen's light hit reaches what the weapon's free attack reaches (sword, axe and katana: not flyers)
  if (id === 'sharpen' && state.weapon === 'spear') return groundOpen();
  if (id === 'sharpen' && state.weapon !== 'bow') id = 'slash';
  let list = targetable().filter((x) => !(x.high && ['slash', 'cleave', 'chop', 'overhead', 'swift', 'thousand'].includes(id)));
  if (id === 'knock') { list = list.filter((x) => !isFar(x)); if (!list.length) return list; } // BOW: Knockback Shot only reaches monsters right up close
  // a group's guard shields the others from single-target moves (the thrown axe flies over it)
  const open = list.filter((x) => id === 'throw' || BOW_PIERCE.includes(id) || !guarded(x));
  return open.length ? open : list;
}
function chooseCommand() {
  return new Promise((resolve) => {
    const panel = $('cmd-panel');
    const grid = $('cmd-grid');
    const moves = allMoves().filter((m) => state.moves.has(m.id));
    const showMain = () => {
      camGoal = CAM_BATTLE;
      cmdRedraw = showMain;
      cmdMain = true;
      targetPick = null;
      $('cmd-title').textContent = t('cmd.turn');
      grid.innerHTML = '';
      setTargets(null);
      for (const c of sigMoves(moves)) { // SIGNATURE: a full meter turns the free attack into the signature
        const cost = c.cost();
        const b = document.createElement('button');
        const why = c.id === 'leap' ? leapBlocked() : null; // BOW: no Leap Shot when a monster is already 2 steps off
        const reach = c.id === 'leap' ? !why : c.id === 'knock' ? pickable('knock').length > 0 // BOW: someone has to be right up close
          : c.id === 'haste' ? !state.hasteTurn && !(state.buff?.haste > 0) // SUPPORT: no Haste inside a hasted turn (no endless turns)
          : c.id === 'sharpen' || c.id === 'sandtoss' ? pickable(c.id).length > 0 // SUPPORT
          : !c.target || c.sig || c.id === 'lunge' || c.id === 'iaido' || state.weapon === 'bow' || c.id === 'vault' || targetable().some((x) => !x.high); // flyers above are out of a sword's reach
        b.className = 'cmd' + (cost > state.ep || !reach ? ' disabled' : '');
        b.innerHTML = `<span class="ic">${ico(c.icon)}</span><span class="tx"><div class="nm">${c.name}</div>${why ? `<div class="ds">${t(why)}</div>` : ''}</span>${cost ? `<span class="cost">${cost}${ico('ep')}</span>` : ''}`;
        if (why) b.title = t(why);
        if (c.sig) sigDress(b); // SIGNATURE
        b.onclick = () => (c.target ? showTargets(c) : done({ cmd: c }));
        grid.appendChild(b);
      }
    };
    const showTargets = (c) => {
      const list = pickable(c.id);
      if (!list.length) return done({ cmd: null });
      if (list.length === 1) return done({ cmd: c, target: list[0] });
      cmdRedraw = () => showTargets(c);
      cmdMain = false;
      $('cmd-title').innerHTML = `${ico(c.icon)}${t('cmd.pick', { move: c.name })}`;
      grid.innerHTML = '';
      for (const e of list) {
        const b = document.createElement('button');
        b.className = 'cmd';
        b.innerHTML = `<span class="ic">${ico(e.charging ? 'warn' : 'target')}</span><span class="tx"><div class="nm">${e.hideBar || state.weather === 'blizzard' ? '???' : tx(e.name)}</div></span><span class="ok">${t('cmd.ok')}</span>`; // plain name on the paper button: gold is unreadable there
        b.onpointerenter = b.onfocus = () => setTargets(e);
        // touch screens have no hover: the first tap marks the target (outline in the scene + an OK on the button),
        // a second tap on the same button confirms. Mouse / keyboard pick straight away.
        b.onclick = () => {
          if (!NO_HOVER.matches || b.classList.contains('armed')) return done({ cmd: c, target: e });
          grid.querySelectorAll('.cmd.armed').forEach((x) => x.classList.remove('armed'));
          b.classList.add('armed');
          setTargets(e);
          playSfx('menu');
        };
        grid.appendChild(b);
      }
      const back = document.createElement('button');
      back.className = 'cmd back';
      back.innerHTML = `<span class="ic">${ico('back')}</span><span class="tx"><div class="nm">${t('cmd.back')}</div></span>`;
      back.onclick = showMain;
      grid.appendChild(back);
      setTargets(list);
      targetPick = { list, pick: (e) => done({ cmd: c, target: e }) };
    };
    const done = (choice) => {
      camGoal = CAM_BATTLE;
      panel.classList.remove('show');
      setTargets(null);
      cmdRedraw = null;
      cmdMain = false;
      targetPick = null;
      cmdAbort = null;
      // coming out of the target close-up: glide back to the battle view first, then the move starts
      if (choice.cmd && camPos.distanceTo(CAM_BATTLE.pos) > 0.6) camGlide(CAM_BATTLE, CAM_GLIDE, () => resolve(choice));
      else resolve(choice);
    };
    cmdAbort = () => done({ cmd: null });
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
/** relic fire (Wisp Lantern, Sun Disk, Pyre Ash, Phoenix): sets an enemy burning, as hot as Flame Blade or at least `dmg` */
function ignite(e, dmg = 1) {
  if (!e.alive || e.decoy) return;
  e.burnTurns = Math.max(e.burnTurns || 0, 2);
  e.burnDmg = Math.max(e.burnDmg || 0, state.stats.burn || 0, dmg);
}

async function doSlash(tgt) {
  state.curMove = 'slash';
  showActButtons('attack');
  let hp = hitPointOf(tgt);
  await heroWalk(frontOf(tgt), 0.4);
  heroFace(tgt.home);
  // the free move: steady hits (x0.8 each, no ramp-up). The finisher only comes with the Flurry power-up.
  let hits = 0;
  while (tgt.alive) {
    const open = now;
    cueRing(hp, 0.4);
    await wait(0.3);
    await heroAttack('slash', hp);
    hits++;
    // judged first, so the damage knows this press's rating (elusive, shiny abilities, Frozen Edge)
    const r = await judge(open, now);
    rate(r, tgt.root.position, tgt.height + 1.2);
    const { dmg, crit } = rollAtk(0.8);
    damageEnemy(tgt, dmg, { crit });
    applyBurn(tgt);
    if (r === 'miss') missCounter(tgt);
    if (r === 'miss') break;
    if (!tgt.alive) {
      // hits left: step over to the nearest monster still in reach and keep going
      const dead = tgt;
      tgt = hits < state.stats.combo && !battleWon() && pickable('slash').sort((a, b) => a.home.distanceTo(dead.home) - b.home.distanceTo(dead.home))[0];
      if (!tgt) break;
      await wait(0.15);
      await heroWalk(frontOf(tgt), 0.3);
      heroFace(tgt.home);
      hp = hitPointOf(tgt);
      continue;
    }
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
  const hp = hitPointOf(tgt);
  await heroWalk(frontOf(tgt, 2.2), 0.35);
  heroFace(tgt.home);
  const open = now;
  const dur = 0.7;
  cueRing(tgt.high ? aimPoint(tgt) : hp, dur); // a flyer: the ring sits on it, as the target marker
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
  if (r !== 'miss' && tgt.def?.staggerBy?.includes('lunge')) await staggerCheck(tgt); // RED RIFT: a Lunge breaks some wind-ups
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
  const fullWindow = 0.38 * state.stats.reflex * focusWin(); // (SUPPORT: Focus)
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
  const hp = hitPointOf(tgt);
  await heroWalk(frontOf(tgt), 0.4);
  heroFace(tgt.home);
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
  if (tgt.high) hp.y = tgt.body.position.y - tgt.height * 0.3; // as the target marker (see aimPoint)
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
    if (other.high) hp2.y = other.body.position.y - other.height * 0.3; // as the target marker (see aimPoint)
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
  playSfx('warcry');
  updateHud();
  await wait(0.9);
}

// ============================== SUPPORT ==============================
// Miro's buffs: state.buff = { focus, haste, sharpen } (his turns left, shown in the status row). Set during his turn,
// they count down at the end of each of his turns after that one (state.buffNew: set this turn, not counted yet).
const focusWin = () => (state.buff?.focus > 0 ? FOCUS_WIN : 1);
function buffSet(key, turns) {
  state.buff = state.buff || {};
  state.buff[key] = turns;
  (state.buffNew = state.buffNew || new Set()).add(key);
}
/** the end of his turn: one off every buff that wasn't set this turn */
function supportTick() {
  for (const key of Object.keys(state.buff || {})) if (!state.buffNew?.has(key) && state.buff[key] > 0) state.buff[key]--;
  state.buffNew?.clear();
}
/** a fight starts or ends: no buffs, no hasted turn (the monsters' marks go with the monsters) */
function supportClear() {
  state.buff = {};
  state.buffNew = new Set();
  state.hasteNow = state.hasteTurn = false;
}
/** a little colour around Miro as a buff lands */
function supportFx(color, n = 6) {
  fx.ring(hero.root.position.clone().setY(1.2), 2.4, color, 0.4);
  for (let i = 0; i < n; i++) fx.sparkle(hero.root.position.clone().add(new THREE.Vector3(rand(-0.7, 0.7), rand(0.4, 2.2), 0)), 0.2, i % 2 === 0);
}
/** Focus (free): +1 EP, and every timing window is FOCUS_WIN wider until the end of his next turn */
async function doFocus() {
  state.curMove = 'focus2';
  buffSet('focus', 1);
  hero.setExpression('determined', 1.2);
  supportFx(0x8fd8ff);
  fx.damageNumber(hero.root.position, 3.2, `${ico('focus')}${t('sup.focus')}`, 'crit');
  gainEp(1, hero.root.position, 2.6);
  playSfx('magic');
  await wait(0.8);
}
/** Haste: his next turn has two moves (never inside a hasted turn: see chooseCommand) */
async function doHaste() {
  state.curMove = 'haste';
  state.ep -= 3;
  updateHud();
  buffSet('haste', 1);
  hero.setExpression('determined', 1.2);
  supportFx(0xffe08a, 8);
  fx.damageNumber(hero.root.position, 3.2, `${ico('adrenaline')}${t('sup.haste')}`, 'crit');
  playSfx('powerUp');
  await wait(0.8);
}
/** Sharpen: whets the weapon, a light hit (SHARPEN_HIT, one press), then +SHARPEN_ATK attack for SHARPEN_TURNS turns */
async function doSharpen(tgt) {
  state.curMove = 'sharpen';
  state.ep -= 2;
  updateHud();
  playSfx('clang');
  supportFx(0xfffaf0, 4);
  await wait(0.35);
  showActButtons('attack');
  if (state.weapon === 'bow') {
    heroFace(tgt.home);
    const { r, flight } = await drawAndLoose(aimPoint(tgt), 0.45, undefined, { quick: true, fly: 0.16 });
    rate(r, tgt.root.position, tgt.height + 1.2);
    await flight;
    bowHit(tgt, SHARPEN_HIT * (r === 'miss' ? 0.5 : 1), { burn: r !== 'miss' });
  } else {
    // a melee weapon steps up for its free attack's swing (the spear's poke from a step away)
    const spear = state.weapon === 'spear', hp = hitPointOf(tgt);
    await heroWalk(spear ? spearSpot(tgt) : frontOf(tgt), 0.4);
    heroFace(tgt.home);
    const open = now;
    cueRing(hp, 0.4);
    await wait(0.3);
    await heroAttack(spear ? 'spear_thrust' : 'slash', hp);
    const r = await judge(open, now);
    rate(r, tgt.root.position, tgt.height + 1.2);
    const { dmg, crit } = rollAtk(SHARPEN_HIT * (r === 'miss' ? 0.5 : 1));
    damageEnemy(tgt, dmg, { crit });
    if (r !== 'miss') applyBurn(tgt);
    else missCounter(tgt);
  }
  hideActButtons();
  buffSet('sharpen', SHARPEN_TURNS); // after the hit: the light hit itself isn't sharpened
  fx.damageNumber(hero.root.position, 3.2, `${ico('sharp')}${t('sup.sharpen')} +${SHARPEN_ATK}`, 'crit');
  playSfx('grow');
  await wait(0.3);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}
/** Intimidate: every monster (bosses too) hits for 1 less, at least 1, on its next INTIM_TURNS turns */
async function doIntimidate() {
  state.curMove = 'intimidate';
  state.ep -= 2;
  updateHud();
  hero.setExpression('angry', 1.2);
  shake = Math.max(shake, 0.25);
  fx.ring(hero.root.position.clone().setY(1.2), 3.2, 0xc8463a, 0.45);
  playSfx('warcry');
  for (const e of alive()) {
    e.intimTurns = INTIM_TURNS;
    e.jolt = 0.25;
    fx.damageNumber(e.root.position, e.height + 0.8, `${ico('skull')}-1`, 'rating miss');
  }
  fx.damageNumber(hero.root.position, 3.2, t('sup.intim'), 'crit');
  await wait(0.9);
}
/** Sand Toss: a fistful of sand at one monster: its next attack runs SAND_TEMPO slower */
async function doSandToss(tgt) {
  state.curMove = 'sandtoss';
  state.ep -= 1;
  updateHud();
  heroFace(tgt.home);
  playSfx('whoosh');
  const from = hero.root.position.clone().setY(1.1), to = hitPointOf(tgt), sand = new THREE.Color(0.9, 0.78, 0.5);
  await tween(0.25, (k) => fx.burst(from.clone().lerp(to, k), sand, 1, 0.8, true));
  fx.burst(to, sand, 12, 3);
  playSfx('poof');
  tgt.sandNext = true;
  tgt.jolt = 0.2;
  fx.damageNumber(tgt.root.position, tgt.height + 0.8, `${ico('cloak')}${t('sup.sand')}`, 'rating good');
  await wait(0.6);
  heroFace(null);
}
/** Second Wind (2 EP; free it was an endless heal): heals windHeal() and shakes off poison, burn, goo, slow and blindness */
async function doSecondWind() {
  state.curMove = 'secondwind';
  state.ep -= 2;
  updateHud();
  state.heroPoison = 0;
  state.heroBurn = 0;
  heroStatusClear();
  hero.setExpression('happy', 1.2);
  supportFx(0x9df0b4);
  fx.damageNumber(hero.root.position, 3.4, t('sup.wind'), 'crit');
  healHero(windHeal()); // (its own heal sound)
  await wait(0.8);
}
/** enemyTurn, just before an attack runs: sand in its eyes makes this one slower (used up) */
async function sandSlow(e) {
  if (!e.sandNext) return;
  e.sandNext = false;
  e.tempo = (e.tempo || 1) * SAND_TEMPO;
  fx.damageNumber(e.root.position, e.height + 0.8, `${ico('cloak')}${t('sup.sand')}`, 'rating good');
  await wait(0.3);
}
/** battleLoop, after each of a monster's turns: Intimidate wears off */
function intimTick(e) {
  if (e.intimTurns > 0) e.intimTurns--;
}
const SUPPORT_DO = { focus2: doFocus, haste: doHaste, sharpen: doSharpen, intimidate: doIntimidate, sandtoss: doSandToss, secondwind: doSecondWind };
// ============================== /SUPPORT ==============================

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

// ============================== KATANA ==============================
// Fast and precise: tighter timing windows than any other weapon; a PERFECT press is always a real crit
// (x2 on top of the move), a GOOD one is weak. Defence: Parry Stance turns every block into a parry.
const KAT_WIN = 0.85; // the katana's windows are 15% tighter
/** a katana blow: a PERFECT always crits for real (rollAtk only doubles on a rolled crit) */
function katanaRoll(mult, r) {
  const a = rollAtk(mult);
  if (r === 'perfect' && !a.crit) { a.dmg *= 2; a.crit = true; }
  return a;
}
/** where the blade meets a monster (flyers: up at the body) */
function katanaPoint(e) {
  const p = hitPointOf(e);
  if (e.high) p.y = e.body.position.y - e.height * 0.3; // as the target marker (see aimPoint)
  return p;
}
/** Swift Cut / Thousand Cuts: `cuts` quick presses of `ring` s each; a kill carries the rest on to the nearest monster */
async function katanaFlurry(tgt, cuts, ring, mult) {
  const id = state.curMove;
  showActButtons('attack');
  let hp = hitPointOf(tgt);
  await heroWalk(frontOf(tgt), 0.3);
  heroFace(tgt.home);
  for (let i = 0; i < cuts; i++) {
    const open = now;
    cueRing(hp, ring);
    await wait(ring * 0.7);
    await heroAttack(i % 3 === 2 ? 'thrust' : 'slash', hp);
    const r = await judge(open, open + ring, KAT_WIN);
    rate(r, tgt.root.position, tgt.height + 1.2);
    const { dmg, crit } = katanaRoll(mult * (r === 'perfect' ? 1 : r === 'good' ? 0.7 : 0.3), r);
    damageEnemy(tgt, dmg, { crit });
    applyBurn(tgt);
    if (r === 'miss') { missCounter(tgt); break; }
    if (!tgt.alive) {
      const dead = tgt;
      tgt = i + 1 < cuts && !battleWon() && pickable(id).sort((a, b) => a.home.distanceTo(dead.home) - b.home.distanceTo(dead.home))[0];
      if (!tgt) break;
      await heroWalk(frontOf(tgt), 0.2);
      heroFace(tgt.home);
      hp = hitPointOf(tgt);
    }
  }
  hideActButtons();
  await wait(0.25);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}
/** Swift Cut (free): 2 very fast cuts (+1 per Flowing Blade) */
async function doSwift(tgt) {
  state.curMove = 'swift';
  await katanaFlurry(tgt, 2 + (state.stats.swiftHits || 0), 0.32, 1);
}
/** Thousand Cuts: a long flurry of 6 fast cuts */
async function doThousand(tgt) {
  state.curMove = 'thousand';
  state.ep -= state.stats.thousandCost;
  updateHud();
  await katanaFlurry(tgt, 6, 0.28, 0.7);
}
/** Iaido: one draw with a very tight window. PERFECT = x3 true crit through armour, staggers; otherwise weak */
async function doIaido(tgt) {
  state.curMove = 'iaido';
  state.ep -= state.stats.iaidoCost;
  updateHud();
  showActButtons('attack');
  const hp = katanaPoint(tgt);
  await heroWalk(frontOf(tgt, 2.4), 0.35);
  heroFace(tgt.home);
  hero.setExpression('determined', 10);
  const open = now, dur = 0.9;
  cueRing(hp, dur);
  heroCharge(0.3);
  await wait(dur);
  const r = await judge(open, open + dur, 0.65);
  heroCharge(0);
  rate(r, tgt.root.position, tgt.height + 1.2);
  const from = hero.root.position.clone();
  const to = frontOf(tgt, 0.6);
  tween(0.08, (k) => hero.root.position.lerpVectors(from, to, k));
  await heroAttack('slash', hp);
  const perfect = r === 'perfect';
  if (perfect) fx.damageNumber(tgt.root.position, tgt.height + 1.9, t('iaido'), 'rating perfect');
  if (r === 'miss') missCounter(tgt);
  const { dmg, crit } = katanaRoll(perfect ? 3 + (state.stats.iaidoBonus || 0) : r === 'good' ? 1 : 0.4, r);
  damageEnemy(tgt, dmg, { crit, pierce: true });
  if (perfect) { shake = Math.max(shake, 0.4); await staggerCheck(tgt); }
  hideActButtons();
  await wait(0.35);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}
/** Wind Slash: a cutting wave from afar. Hits ALL (flyers too, over any guard); Gale = a second wave */
async function doWind() {
  state.curMove = 'wind';
  state.ep -= state.stats.windCost;
  updateHud();
  showActButtons('attack');
  const at = hero.root.position.clone().setY(1.1);
  for (let w = 0; w < (state.stats.windWaves || 1); w++) {
    const targets = targetable();
    if (!targets.length) break;
    const center = targets.reduce((a, e) => a.add(e.home), new THREE.Vector3()).multiplyScalar(1 / targets.length);
    heroFace(center);
    const open = now, ring = 0.5;
    cueRing(at, ring);
    await wait(ring * 0.7);
    await heroAttack('slash', center.clone().setY(1.1));
    const r = await judge(open, open + ring, KAT_WIN);
    rate(r, hero.root.position, 3);
    // the wave: a line of pale specks flying out to every monster
    const ends = targets.map((e) => katanaPoint(e));
    const col = new THREE.Color(0.8, 0.95, 1);
    await tween(0.2, (k) => { for (const p of ends) fx.burst(at.clone().lerp(p, k), col, 1, 1, true); });
    const mult = r === 'perfect' ? 1.5 : r === 'good' ? 0.7 : 0.3;
    for (const e of targetable()) {
      const { dmg, crit } = katanaRoll(mult, r);
      damageEnemy(e, dmg, { crit });
    }
    if (battleWon()) break;
    await wait(0.2);
  }
  hideActButtons();
  await wait(0.3);
  heroFace(null);
}
/** Parry Stance (free): +1 EP; until your next turn every block is a parry, and parries counter x2 and pay 2 EP */
async function doKStance() {
  state.kStance = true;
  heroGuard(true);
  hero.setExpression('determined', 1.2);
  fx.damageNumber(hero.root.position, 3.2, t('kstance'), 'crit');
  gainEp(1, hero.root.position, 2.6);
  await wait(0.9);
}
const KATANA_DO = { swift: doSwift, iaido: doIaido, thousand: doThousand, wind: doWind, kstance: doKStance };
// ============================ /KATANA ============================

// ============================== SPEAR ==============================
// reach and control: he strikes from a step away (prickly monsters can't prick him), Thrust pierces to the
// one behind, Vault reaches flyers and leaps the guard, Spin Sweep and Skewer stop wind-ups, Brace punishes attackers.
// DISTANCE: spear runs use the distance system with monsters at most 1 step away. The long shaft hits distance 0
// and 1 alike (no damage change): he never walks up to a monster a step away, he thrusts from his short step in.
// Spin Sweep pushes monsters right up close back to 1; Brace also meets a monster as it steps in (stepCloser).
const SPEAR_GAP = 2.0; // a step further back than the sword
/** where he stands to strike tgt: a step away from it. A monster a step back (distance 1) gets a short lunge from
 *  his spot (half way to where he would stand if it were close): the shaft and its reach cover the rest */
function spearSpot(tgt, gap = SPEAR_GAP) {
  const at = (isFar(tgt) ? distHome(tgt, 0) : tgt.home.clone()).addScaledVector(new THREE.Vector3(-1, 0, 0.45).normalize(), tgt.radius + gap); // (a copy: never move the monster's own home)
  return isFar(tgt) ? HERO_HOME.clone().lerp(at, 0.5) : at;
}
/** a long reach: a quick streak of light from the spear's point out to a monster a step back */
function reachFx(tgt, hp) {
  if (!isFar(tgt)) return;
  const from = hero.root.position.clone().setY(hp.y).lerp(hp, 0.25);
  tween(0.1, (k) => fx.burst(from.clone().lerp(hp, k), new THREE.Color(1, 1, 0.85), 1, 0.6, true));
}
/** the next monster in line behind tgt (seen from the hero): the nearest other ground one in reach */
function behindOf(tgt) {
  const dir = tgt.home.clone().sub(HERO_HOME).setY(0).normalize();
  return targetable().filter((x) => x !== tgt && !x.high && x.home.distanceTo(tgt.home) < 4.2 && x.home.clone().sub(tgt.home).dot(dir) > -0.5)
    .sort((a, b) => a.home.distanceTo(tgt.home) - b.home.distanceTo(tgt.home))[0] || null;
}
/** the whole row: every ground monster (a long thrust goes through the guard) */
const spearRow = () => targetable().filter((x) => !x.high);
/** who each spear move can aim at: Thrust / Skewer need a ground target past the guard, Vault reaches anyone */
const groundOpen = () => { const l = spearRow(), o = l.filter((x) => !guarded(x)); return o.length ? o : l; };
const SPEAR_PICK = { thrust: groundOpen, skewer: groundOpen, vault: () => targetable() };
/** a monster shoved back a little (it comes home on its own turn) */
function shoveBack(e) {
  if (!e.alive) return;
  const to = e.home.clone().add(e.home.clone().sub(HERO_HOME).setY(0).normalize().multiplyScalar(0.6));
  enemyMove(e, to, 0.12).then(() => e.alive && !e.busy && enemyMove(e, e.home, 0.35));
}
/** Thrust (free): pokes from a step away, one ring each; every poke also hits the one behind for 60% */
async function doThrust(tgt) {
  state.curMove = 'thrust';
  showActButtons('attack');
  let hp = hitPointOf(tgt);
  await heroWalk(spearSpot(tgt), 0.4);
  heroFace(tgt.home);
  for (let h = 0; h < state.stats.thrustHits; h++) {
    const open = now, ring = 0.45;
    cueRing(hp, ring);
    heroCharge(0.4);
    await wait(0.33);
    heroCharge(0);
    const poke = heroAttack('spear_thrust', hp); // the poke lands on its impact frame (110 ms in), as the ring closes
    wait(0.08).then(() => reachFx(tgt, hp));
    await poke;
    await wait(Math.max(0, open + ring - now)); // judged once the ring has closed
    const r = await judge(open, open + ring);
    rate(r, tgt.root.position, tgt.height + 1.2);
    const mult = r === 'perfect' ? 1.4 : r === 'good' ? 1 : 0.5;
    const back = r !== 'miss' ? behindOf(tgt) : null; // picked before the hit (the target may fall)
    let { dmg, crit } = rollAtk(mult);
    damageEnemy(tgt, dmg, { crit });
    applyBurn(tgt);
    if (back) { ({ dmg, crit } = rollAtk(mult * 0.6)); damageEnemy(back, dmg, { crit }); }
    if (r === 'miss') { missCounter(tgt); break; }
    if (!tgt.alive) {
      // pokes left: on to the nearest monster still in reach
      const dead = tgt;
      tgt = h + 1 < state.stats.thrustHits && !battleWon() && pickable('thrust').sort((a, b) => a.home.distanceTo(dead.home) - b.home.distanceTo(dead.home))[0];
      if (!tgt) break;
      await wait(0.15);
      await heroWalk(spearSpot(tgt), 0.3);
      heroFace(tgt.home);
      hp = hitPointOf(tgt);
      continue;
    }
    await wait(0.1);
  }
  hideActButtons();
  await wait(0.25);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}
/** Vault Strike: a pole-vault and a blow from above; reaches flyers and leaps over the guard */
async function doVault(tgt) {
  state.curMove = 'vault';
  state.ep -= state.stats.vaultCost;
  updateHud();
  showActButtons('attack');
  const hp = hitPointOf(tgt);
  if (tgt.high) hp.y = tgt.body.position.y - tgt.height * 0.3; // as the target marker (see aimPoint)
  await heroWalk(spearSpot(tgt, 1.8), 0.35);
  heroFace(tgt.home);
  const ring = 0.8, open = now;
  cueRing(hp, ring);
  heroCharge(0.6);
  const VAULT_HIT = 0.38, VAULT_UP = 0.12; // spear_vault: off the ground 120-380 ms, the blow lands at 380 ms
  await wait(ring - VAULT_HIT); // started so the blow lands as the ring closes
  heroCharge(0);
  // the jump: the animation lifts him on its own arc; the root carries him over (and higher for flyers)
  const from = hero.root.position.clone(), to = frontOf(tgt, 0.7), extra = Math.max(0.5, hp.y - 0.9) + (isFar(tgt) ? 0.6 : 0);
  const blow = heroAttack('spear_vault', hp);
  const jump = wait(VAULT_UP).then(() => tween(VAULT_HIT - VAULT_UP, (k) => {
    hero.root.position.lerpVectors(from, to, k);
    hero.root.position.y = from.y + Math.sin(k * Math.PI) * extra;
  }));
  await blow;
  await wait(Math.max(0, open + ring - now));
  const r = await judge(open, open + ring);
  rate(r, tgt.root.position, tgt.height + 1.2);
  const { dmg, crit } = rollAtk(r === 'perfect' ? 3.5 : r === 'good' ? 2 : 0.6);
  damageEnemy(tgt, dmg, { crit: crit || r === 'perfect', pierce: r === 'perfect' });
  if (r !== 'miss') applyBurn(tgt);
  if (r === 'perfect') shake = Math.max(shake, 0.35);
  await jump;
  hero.root.position.y = from.y;
  if (r === 'miss') missCounter(tgt);
  hideActButtons();
  await wait(0.3);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}
/** Spin Sweep: one wide spin from a step back, hits everyone, shoves them and breaks their wind-ups */
async function doSpinSweep() {
  state.curMove = 'spinsweep';
  state.ep -= state.stats.spinCost;
  updateHud();
  const targets = targetable();
  if (!targets.length) return;
  showActButtons('attack');
  const center = targets.reduce((a, e) => a.add(isFar(e) ? distHome(e, 0) : e.home), new THREE.Vector3()).multiplyScalar(1 / targets.length);
  const spot = HERO_HOME.clone().lerp(center, 0.4); // the long shaft: no need to step in close
  await heroWalk(spot, 0.4);
  const ring = 0.6, open = now;
  cueRing(spot.clone().setY(1.1), ring);
  heroCharge(0.5);
  await wait(ring - 0.2); // spear_spin sweeps through on its impact frame (200 ms in), as the ring closes
  heroCharge(0);
  await heroAttack('spear_spin', null);
  await wait(Math.max(0, open + ring - now));
  const r = await judge(open, open + ring);
  rate(r, spot, 3);
  fx.ring(spot, 5.5, 0xffffff, 0.35);
  const mult = r === 'perfect' ? 1.8 : r === 'good' ? 1.1 : 0.5;
  const hit = targetable();
  const pushed = [];
  for (const e of hit) {
    const { dmg, crit } = rollAtk(mult);
    damageEnemy(e, dmg, { crit });
    if (r === 'miss') continue;
    // DISTANCE: the sweep drives monsters right up close back a step (once until each strikes again, like the bow's
    // Knockback Shot: e.braced), so they spend a turn stepping back in
    if (hasDist(e) && e.dist === 0 && e.alive && !e.braced && e.dist < distMax()) pushed.push(e);
    else shoveBack(e);
  }
  for (const e of pushed) {
    e.braced = true;
    fx.damageNumber(e.root.position, e.height + 1.6, `+1 ${t('dist.step')}`, 'rating good');
    setDist(e, 1, 'push');
  }
  for (const e of hit) if (r !== 'miss' && e.alive && hasDist(e) && e.dist === 0 && e.braced && !pushed.includes(e)) fx.damageNumber(e.root.position, e.height + 1.6, t('dist.steady'), 'rating miss');
  if (r !== 'miss') for (const e of hit) await staggerCheck(e);
  if (r === 'perfect') shake = Math.max(shake, 0.3);
  hideActButtons();
  await wait(0.3);
  await heroWalk(HERO_HOME, 0.4);
}
/** Brace (free): +EP; the next monster that attacks him eats a counter-thrust before its blow lands */
async function doBrace() {
  state.brace = true;
  hero.attack?.('spear_brace'); // held until the counter fires or his next turn (stopAction)
  hero.setExpression('determined', 1.2);
  fx.damageNumber(hero.root.position, 3.2, t('brace'), 'crit');
  gainEp(state.stats.braceEp, hero.root.position, 2.6);
  updateHud();
  await wait(0.9);
}
/** called by strike(): the braced spear meets the attacker; true = it fell before it could hit */
function braceCounter(e, stepIn = false) {
  state.brace = false;
  hero.attack?.('spear_thrust', heroLocal(hitPointOf(e))); // replaces the held brace
  sigGain('parry'); // SIGNATURE: a Brace counter is the spear's parry
  state.lastRating = 'parry'; // a clean counter (shinies judge it as a perfect blow)
  fx.damageNumber(HERO_HOME, 3.4, t(stepIn ? 'bracedIn' : 'braced'), 'rating perfect');
  playSfx('reflect');
  const { dmg } = rollAtk(state.stats.braceMult);
  damageEnemy(e, dmg, { crit: true, pierce: true });
  return !e.alive;
}
/** Skewer: hold, let go when full. A full charge runs the whole row through and pins the target (skips a turn) */
async function doSkewer(tgt) {
  state.curMove = 'skewer';
  state.ep -= state.stats.skewerCost;
  updateHud();
  showActButtons('attack');
  await heroWalk(spearSpot(tgt), 0.4);
  heroFace(tgt.home);
  hero.setExpression('determined', 10);
  const charge = await holdCharge(1.0);
  const perfect = charge >= 1;
  rate(perfect ? 'perfect' : charge > 0.6 ? 'good' : 'miss', hero.root.position, 2.9);
  hero.setExpression('angry', 0.6);
  const hp = hitPointOf(tgt);
  // full: everyone on the ground; partial: the target and the one behind
  const row = perfect ? [tgt, ...spearRow().filter((x) => x !== tgt)] : [tgt, charge > 0.6 && behindOf(tgt)].filter(Boolean);
  const from = hero.root.position.clone();
  // a monster a step back: a short lunge, the shaft does the rest
  const to = isFar(tgt) ? from.clone().add(frontOf(tgt, 0.8).sub(from).setY(0).normalize().multiplyScalar(1.0)) : frontOf(tgt, 0.8);
  if (isFar(tgt)) wait(0.36).then(() => reachFx(tgt, hp));
  // the hold showed the wind-up (charge frames = spear_skewer_0/1); on release spear_skewer drives through, impact at 400 ms
  heroCharge(0);
  const blow = heroAttack('spear_skewer', hp);
  wait(0.4 - 0.12).then(() => tween(0.12, (k) => hero.root.position.lerpVectors(from, to, k))); // the lunge through, onto the impact
  await blow;
  const mult = perfect ? 3.5 + state.stats.skewerBonus : 0.6 + charge * 2;
  for (const e of row) {
    const { dmg, crit } = rollAtk(e === tgt ? mult : mult * 0.75);
    damageEnemy(e, dmg, { crit: crit || perfect, pierce: true });
  }
  if (perfect) {
    shake = 0.5;
    const end = row.reduce((a, e) => (e.home.distanceTo(HERO_HOME) > a.distanceTo(HERO_HOME) ? e.home : a), tgt.home);
    await tween(0.18, (k) => fx.burst(hp.clone().lerp(end.clone().setY(hp.y), k), new THREE.Color(1, 1, 0.8), 1, 1, true));
  }
  if (charge > 0.6) for (const e of row) await staggerCheck(e);
  if (perfect && tgt.alive && !tgt.boss) {
    tgt.pinTurns = Math.max(tgt.pinTurns || 0, 1); // pinned like the bow's arrow: it loses its next turn
    fx.damageNumber(tgt.root.position, tgt.height + 1.4, `${ico('lock')}${t('pinned')}`, 'rating perfect');
  }
  if (!perfect && charge <= 0.6) missCounter(tgt);
  hideActButtons();
  await wait(0.35);
  heroFace(null);
  await heroWalk(HERO_HOME, 0.4);
}
const SPEAR_DO = { thrust: doThrust, vault: doVault, spinsweep: doSpinSweep, brace: doBrace, skewer: doSkewer };
// ============================== /SPEAR ==============================

// ============================== BOW ==============================
// Miro shoots from where he stands. A tiny pixel arrow (16x5, "arrow" in art/ui.px.js -> public/ui/arrow.png) flies to the target.
let arrowTex = null;
function arrowSprite() {
  if (!arrowTex) {
    arrowTex = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'ui/arrow.png');
    arrowTex.magFilter = arrowTex.minFilter = THREE.NearestFilter;
    arrowTex.generateMipmaps = false;
    arrowTex.colorSpace = THREE.SRGBColorSpace;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: arrowTex, transparent: true, depthWrite: false }));
  const u = 2.2 / 32; // hero pixel size
  s.scale.set(16 * u, 5 * u, 1);
  s.renderOrder = 5;
  scene.add(s);
  return s;
}
const _arA = new THREE.Vector3(), _arB = new THREE.Vector3();
/** the on-screen angle of a flight from a to b (sprites turn in screen space) */
function screenAngle(a, b) {
  _arA.copy(a).project(camera);
  _arB.copy(b).project(camera);
  return Math.atan2(_arB.y - _arA.y, (_arB.x - _arA.x) * camera.aspect);
}
async function arrowFly(from, to, dur, arc = 0.2) {
  const s = arrowSprite();
  const prev = from.clone();
  s.position.copy(from);
  s.material.rotation = screenAngle(from, to);
  await tween(dur, (k) => {
    prev.copy(s.position);
    s.position.lerpVectors(from, to, k);
    s.position.y += Math.sin(k * Math.PI) * arc;
    if (s.position.distanceToSquared(prev) > 1e-6) s.material.rotation = screenAngle(prev, s.position);
  });
  scene.remove(s);
  s.material.dispose();
}
/** where an arrow leaves the bow, a little towards `to` */
const bowHand = (to) => hero.root.position.clone().setY(1.25).add(_arA.subVectors(to, hero.root.position).setY(0).normalize().multiplyScalar(0.35));
/** where an arrow hits: flyers are hit up in the air */
function aimPoint(e) {
  const p = hitPointOf(e);
  if (e.high) p.y = e.body.position.y - e.height * 0.3; // as the target marker (a hanging flyer's anchor is its top)
  return p;
}
/** BOW damage on distance: monsters right up close (distance 0) take BOW_CLOSE of an arrow; Aimed Shot at distance 2 x BOW_FAR */
const BOW_CLOSE = 0.85, BOW_FAR = 1.35;
/** an arrow lands. close: false = no point-blank cut (Knockback Shot is made for it). Arrows always pierce:
 *  small hits would lose most of their damage to armour and Thick Hide */
function bowHit(e, mult, { crit: force = false, burn = true, close = true } = {}) {
  if (!e.alive) return;
  let { dmg, crit } = rollAtk(mult);
  if (force && !crit) { dmg *= 2; crit = true; }
  if (close && hasDist(e) && e.dist === 0) dmg *= BOW_CLOSE;
  damageEnemy(e, dmg, { crit, pierce: true });
  if (burn) applyBurn(e);
}
/** the nearest monster a shot can still be aimed at (an arrow left over after a kill flies on) */
const nextShotTarget = (id, dead) => (battleWon() ? null : pickable(id).sort((a, b) => a.home.distanceTo(dead.home) - b.home.distanceTo(dead.home))[0] || null);
/**
 * draw while the ring closes, loose on it. quick: one snap shot (bow_quick, loosed 150 ms in); else bow_draw,
 * held at full draw, then bow_release (loosed 50 ms in). The arrow leaves on the release frame, as the ring closes.
 * Returns the press rating and the arrow's flight (await it before the hit).
 */
async function drawAndLoose(hp, dur, color, { quick = false, fly = 0.16, arc = 0.2 } = {}) {
  const open = now;
  cueRing(hp, dur, color);
  if (quick) {
    await wait(Math.max(0, dur - 0.15));
    await heroAttack('bow_quick', hp);
  } else {
    hero.attack?.('bow_draw');
    await wait(Math.max(0, dur - 0.05));
    await heroAttack('bow_release', hp);
  }
  const flight = arrowFly(bowHand(hp), hp, fly, arc);
  return { r: await judge(open, open + dur), flight };
}

/** Quick Shot (free): a few quick arrows, one press each. A kill sends the next arrow to the nearest monster */
async function doQuickShot(tgt) {
  state.curMove = 'quickshot';
  showActButtons('attack');
  for (let shot = 0; shot < state.stats.shots && tgt; shot++) {
    heroFace(tgt.home);
    const hp = aimPoint(tgt);
    const { r, flight } = await drawAndLoose(hp, shot ? 0.38 : 0.45, undefined, { quick: true, fly: 0.16 });
    rate(r, tgt.root.position, tgt.height + 1.2);
    await flight;
    bowHit(tgt, r === 'perfect' ? 1 : r === 'good' ? 0.75 : 0.3, { burn: r !== 'miss' });
    // a miss only grazes (x0.3) but the volley goes on
    if (!tgt.alive) tgt = nextShotTarget('quickshot', tgt);
    await wait(0.08);
  }
  hideActButtons();
  await wait(0.25);
  heroFace(null);
}
/** Leap Shot: one snap shot, then Miro hops back: every monster is one step further away (DIST_MAX at most) */
async function doLeap(tgt) {
  state.curMove = 'leap';
  state.ep -= state.stats.leapCost;
  updateHud();
  showActButtons('attack');
  heroFace(tgt.home);
  const hp = aimPoint(tgt);
  const { r, flight } = await drawAndLoose(hp, 0.5, undefined, { quick: true, fly: 0.16 });
  rate(r, tgt.root.position, tgt.height + 1.2);
  await flight;
  bowHit(tgt, r === 'perfect' ? 0.9 : r === 'good' ? 0.7 : 0.3, { burn: r !== 'miss' });
  hideActButtons();
  await wait(0.12);
  await leapBack();
  heroFace(null);
}
/** admin: a free Leap Shot, only while the move menu is up (it runs inside your turn, then the menu comes back) */
let adminLeaping = false;
async function adminLeap() {
  if (adminLeaping || !cmdMain || !$('cmd-panel').classList.contains('show') || leapBlocked()) return; // same rule as the move
  const tgt = pickable('leap')[0];
  if (!tgt) return;
  adminLeaping = true;
  $('cmd-panel').classList.remove('show');
  state.ep += state.stats.leapCost; // free: doLeap takes it straight back
  try { await doLeap(tgt); } finally {
    adminLeaping = false;
    if (state.mode === 'battle' && !battleWon()) { $('cmd-panel').classList.add('show'); cmdRedraw?.(); }
  }
}
/** the leap back: Miro jumps straight back towards the camera (keeping his facing and pose) and stays there: his
 *  spot (HERO_HOME) moves one step back. The camera holds still while he flies, so he is seen travelling back;
 *  once he has landed it eases back by the same amount. The monsters never move: the leap IS the +1 for each of
 *  them (only allowed while every one of them is closer than DIST_MAX, see leapBlocked) */
async function leapBack() {
  const r = hero.root, from = r.position.clone(), rot = r.rotation.y;
  const facing = state.heroFacing ? state.heroFacing.clone() : null;
  const list = alive().filter(hasDist);
  for (const e of list) fx.damageNumber(e.root.position, e.height + 0.7, `+1 ${t('dist.step')}`, 'rating good');
  setHeroSteps(Math.min(HERO_STEPS_MAX, state.heroSteps + 1));
  const to = HERO_HOME.clone();
  // they stay where they stand: the gap grew because he moved (their spot is kept as is until they walk again)
  for (const e of list) { e.dist = Math.min(DIST_MAX, e.dist + 1); e.home.copy(e.root.position).setY(0); }
  playSfx('jump');
  state.heroFacing = null;
  state.leapRot = rot; // the loop keeps his facing exactly as it was (no turn while he flies back)
  await tween(0.5, (k) => { r.position.lerpVectors(from, to, easeOut(k)); r.position.y = Math.sin(k * Math.PI) * 0.8; });
  r.position.copy(to);
  shake = Math.max(shake, 0.08);
  fx.burst(to.clone().setY(0.15), DUST, 6, 2.5);
  await wait(0.3);
  camToHero(); // landed: now the camera follows him back (eased by the loop)
  state.leapRot = null;
  state.heroFacing = facing;
  await wait(0.5);
}
/** after a won fight: back to the normal spot (a short walk) */
async function heroToBase() {
  if (!state.heroSteps) return;
  setHeroSteps(0);
  camToHero(); // the camera comes back with him
  await heroWalk(HERO_HOME.clone(), 0.9);
}
/** Aimed Shot: hold to draw, let go when full. Pierces armour and flies past guards; hits harder at distance 2 */
async function doAimed(tgt) {
  state.curMove = 'aimed';
  state.ep -= state.stats.aimedCost;
  updateHud();
  showActButtons('attack');
  heroFace(tgt.home);
  hero.setExpression('determined', 10);
  // he draws as the press starts (bow_draw, 360 ms) and holds the aim (bow_aim) until he lets go
  let drawing = true;
  (async () => {
    while (drawing && !actHeld) await nextFrame();
    if (!drawing) return;
    hero.attack?.('bow_draw');
    const t0 = now;
    while (drawing && actHeld && now - t0 < 0.36) await nextFrame();
    if (drawing && actHeld) hero.attack?.('bow_aim');
  })();
  const charge = await holdCharge(1.0);
  drawing = false;
  const perfect = charge >= 1;
  rate(perfect ? 'perfect' : charge > 0.6 ? 'good' : 'miss', hero.root.position, 2.9);
  const hp = aimPoint(tgt);
  heroCharge(0);
  await heroAttack('bow_release', hp); // the arrow leaves on the release frame
  await arrowFly(bowHand(hp), hp, 0.12, 0.04);
  const far = hasDist(tgt) && tgt.dist >= DIST_MAX; // a long shot: the arrow has room to fly
  if (far && tgt.alive) fx.damageNumber(tgt.root.position, tgt.height + 1.9, t('dist.long'), 'rating perfect');
  bowHit(tgt, (perfect ? 3 + state.stats.aimedBonus : 0.5 + charge * 1.5) * (far ? BOW_FAR : 1), { pierce: true, crit: perfect });
  if (perfect) shake = Math.max(shake, 0.4);
  if (perfect && tgt.def?.staggerBy?.includes('aimed')) await staggerCheck(tgt); // RED RIFT: a full Aimed Shot breaks some wind-ups
  hideActButtons();
  await wait(0.35);
  heroFace(null);
}
/** Volley: arrows go up, then rain on everyone (flyers too). Tap as the ring closes */
async function doVolley() {
  state.curMove = 'volley';
  state.ep -= state.stats.volleyCost;
  updateHud();
  showActButtons('attack');
  for (let w = 0; w < state.stats.volleyWaves; w++) {
    const list = targetable();
    if (!list.length) break;
    const center = list.reduce((a, e) => a.add(aimPoint(e)), new THREE.Vector3()).multiplyScalar(1 / list.length);
    heroFace(center);
    const sky = hero.root.position.clone().add(new THREE.Vector3(1.5, 7, -1.5));
    await wait(0.05); // bow_volley looses 300 ms in: the arrows go up at the same moment as before
    await heroAttack('bow_volley', sky);
    for (let i = 0; i < 3; i++) arrowFly(bowHand(center), sky.clone().add(new THREE.Vector3(i * 0.5 - 0.5, 0, 0)), 0.3, 0);
    await wait(0.2);
    // ...and down they come
    const dur = 0.6, open = now;
    cueRing(center, dur);
    for (const e of list) {
      const p = aimPoint(e);
      for (let i = 0; i < 2; i++) arrowFly(p.clone().add(new THREE.Vector3(-1.2 + i * 0.6, 6, 0.3 * i)), p.clone().setX(p.x + (i - 0.5) * 0.3), dur, 0);
    }
    await wait(dur);
    const r = await judge(open, open + dur);
    rate(r, center, 3);
    const mult = r === 'perfect' ? 1.3 : r === 'good' ? 0.8 : 0.3;
    for (const e of list) if (e.alive && !e.burrowed) bowHit(e, mult, { burn: r !== 'miss' });
    if (r === 'perfect') shake = Math.max(shake, 0.3);
    if (!realAlive().length) break;
    await wait(0.25);
  }
  hideActButtons();
  await wait(0.3);
  heroFace(null);
}
/** Knockback Shot: a heavy shot point-blank at a monster right up close (no close-range cut). It breaks a
 *  wind-up and knocks the monster back (1 step, 2 with Heavy Arrows); bosses don't budge */
async function doKnock(tgt) {
  state.curMove = 'knock';
  state.ep -= state.stats.knockCost;
  updateHud();
  showActButtons('attack');
  heroFace(tgt.home);
  const hp = aimPoint(tgt);
  const { r, flight } = await drawAndLoose(hp, 0.55, undefined, { fly: 0.1, arc: 0.04 });
  rate(r, tgt.root.position, tgt.height + 1.2);
  await flight;
  bowHit(tgt, r === 'perfect' ? 1.2 : r === 'good' ? 0.9 : 0.4, { burn: r !== 'miss', close: false });
  if (r !== 'miss' && tgt.alive && !tgt.decoy) {
    shake = Math.max(shake, 0.25);
    await staggerCheck(tgt); // a wind-up is broken
    // a monster is knocked back once, then it digs in (e.braced) until it has struck again: no endless knock-back loop
    if (hasDist(tgt) && tgt.braced) fx.damageNumber(tgt.root.position, tgt.height + 1.6, t('dist.steady'), 'rating miss');
    else if (hasDist(tgt) && tgt.dist < DIST_MAX) {
      tgt.braced = true;
      fx.damageNumber(tgt.root.position, tgt.height + 1.6, `+${Math.min(state.stats.knockPush, DIST_MAX - tgt.dist)} ${t('dist.step')}`, 'rating good');
      await setDist(tgt, tgt.dist + state.stats.knockPush, 'push');
    }
  }
  hideActButtons();
  await wait(0.3);
  heroFace(null);
}
const BOW_DO = { quickshot: doQuickShot, leap: doLeap, aimed: doAimed, volley: doVolley, knock: doKnock };
// ============================== /BOW ==============================

// ============================== SIGNATURE ==============================
// Every weapon's big move (numbers: src/signature.js SIG). The thin meter under the HP/EP bars fills from the
// weapon's own way of playing (sigGain: hooked into rate(), damageHero() and the spear's Brace). Full: Miro glows and
// the free attack on the move menu turns into the signature (gold, sparkles): no ring, every hit lands.
// The meter starts empty every fight (sigReset in setupBattle): carried over, a fight could open with the big move
// before anything happened, and once a fight is the target. Battle Hymn is the way to start ahead.
// Test: ?admin&sig = full meter at the start of every fight; ?admin&sig=echo,crown,stormedge also hands out those
// relics / power-ups when the first fight starts.
const ADMIN_SIG = ADMIN ? new URLSearchParams(location.search).get('sig') : null;
const sigDef = () => sigOf(state.weapon);
const sigNeed = () => Math.max(SIG_MIN_NEED, sigDef().need - (state.stats.sigFocus || 0));
const sigCap = () => sigNeed() * (hasRelic('crown') ? 2 : 1); // Overflow Crown: room for a second charge
const sigReady = () => !!state.sigFight && (state.sigN || 0) >= sigNeed();
const sigCost = () => (hasRelic('sigil') ? SIG_SIGIL_EP : 0); // Burning Sigil
const sigName = () => t(`sig.${SIG[state.weapon] ? state.weapon : 'sword'}.n`);
/** the meter (and Miro's glow): one notch per step in the weapon's colour; hidden between fights */
function renderSig() {
  const row = $('sig-row');
  if (!row) return;
  const def = sigDef(), need = sigNeed(), ready = sigReady();
  row.classList.toggle('off', !state.sigFight);
  row.classList.toggle('ready', ready);
  row.style.setProperty('--sc', def.color);
  row.style.setProperty('--sd', def.dark);
  row.style.setProperty('--n', need);
  $('sig-fill').style.width = (Math.min(state.sigN || 0, need) / need) * 100 + '%';
  const icon = ico(def.icon) + ((state.sigN || 0) >= need * 2 ? '<b>×2</b>' : ''); // Overflow Crown: a banked second charge
  if ($('sig-ico').innerHTML !== icon) $('sig-ico').innerHTML = icon;
  hero.setGlow?.(ready ? def.color : null);
}
/** a fight starts: the meter keeps what it had from the last fight (Battle Hymn: at least a step or two filled) */
function sigReset() {
  if (ADMIN_SIG && !state.sigAdminDone) { // admin: hand out the listed boosts once
    state.sigAdminDone = true;
    for (const id of ADMIN_SIG.split(',')) if (RELICS[id]) addRelic(id); else if (UPGRADES.some((u) => u.id === id)) gainUpgrade(UPGRADES.find((u) => u.id === id));
  }
  state.sigFight = true;
  state.sigPart = 0;
  state.fightSigGold = 0;
  state.sigN = ADMIN_SIG != null ? sigNeed() : Math.min(sigCap(), Math.max(state.sigN || 0, state.stats.sigStart || 0)); // carried over
  renderSig();
}
/** the fight is over: the meter goes away and so does the glow */
function sigEnd() {
  state.sigFight = false;
  renderSig();
}
/** `by` happened `amount` times (see SIG.by); only the weapon's own deed fills its meter */
function sigGain(by, amount = 1) {
  const def = sigDef();
  if (def.by !== by || !state.sigFight || state.curMove === 'sig' || supportNow() || state.hp <= 0) return; // (SUPPORT moves don't count)
  const was = sigReady();
  state.sigPart = (state.sigPart || 0) + amount;
  const steps = Math.floor(state.sigPart / def.per);
  state.sigPart -= steps * def.per;
  if (!steps || (state.sigN || 0) >= sigCap()) return;
  state.sigN = Math.min(sigCap(), (state.sigN || 0) + steps);
  renderSig();
  if (!was && sigReady()) {
    fx.damageNumber(hero.root.position, 3.9, `${ico(def.icon)}${t('sig.ready')}`, 'rating perfect');
    playSfx('sigReady');
    for (let i = 0; i < 6; i++) fx.sparkle(hero.root.position.clone().add(new THREE.Vector3(rand(-0.7, 0.7), rand(0.4, 2.2), 0)), 0.22, i % 2 === 0);
  }
}
/** rate() hook: PERFECTs (sword), landed presses (bow), parries (spear), dodges (katana) */
function sigRate(r) {
  if (r === 'perfect' || r === 'good') sigGain('hit');
  if (r === 'perfect') sigGain('perfect');
  else if (r === 'parry') sigGain('parry');
  else if (r === 'dodge' || r === 'perfectDodge') sigGain('dodge');
}
/** damageHero() hook: the axe feeds on the hurt; the bow's run of hits is broken (unless it is already full) */
function sigHurt(n) {
  sigGain('hurt', n);
  if (sigDef().by === 'hit' && state.sigFight && !sigReady() && (state.sigN || state.sigPart)) { state.sigN = 0; state.sigPart = 0; renderSig(); }
}
/** the move menu: with the meter full, the free attack (the first move) becomes the signature.
 *  Not while Burning Sigil's EP can't be paid: the free attack stays, so there is always something to do */
function sigMoves(moves) {
  if (!sigReady() || sigCost() > state.ep) return moves;
  const def = sigDef();
  const cmd = { id: 'sig', sig: true, icon: def.icon, get name() { return sigName(); }, desc: () => t('sig.cmd'), cost: sigCost, target: !def.all };
  return [cmd, ...moves.slice(1)];
}
/** the signature's button: gold frame, holo sparkles, a pulse */
function sigDress(b) {
  b.classList.add('sig');
  b.title = t('sig.cmd');
  b.insertAdjacentHTML('beforeend', holoFx(0));
}
/** single-target signatures can pick anyone (flyers too); a group's guard still shields the others */
function sigTargets() {
  const list = targetable(), open = list.filter((x) => !guarded(x));
  return open.length ? open : list;
}
/** the white screen flash as it lands */
function sigFlash() {
  let el = $('sig-flash');
  if (!el) { el = document.createElement('div'); el.id = 'sig-flash'; el.className = 'sig-flash'; $('hud').appendChild(el); }
  el.classList.remove('go');
  void el.offsetWidth;
  el.classList.add('go');
}
/** the big landing: a long freeze, a heavy shake, the camera punches in */
function sigImpact() {
  hitStop = Math.max(hitStop, 0.15);
  shake = Math.max(shake, 0.6);
  camPunch = Math.max(camPunch, 1);
  playSfx('boom');
}
const _sigR = new THREE.Vector3(), _sigU = new THREE.Vector3();
/** a slash streak across a point: a diagonal line of pixels (in screen space) that bursts apart. tilt flips it */
function sigStreak(p, color, tilt = 1, len = 1.1) {
  _sigR.setFromMatrixColumn(camera.matrixWorld, 0);
  _sigU.setFromMatrixColumn(camera.matrixWorld, 1);
  const dir = _sigR.clone().multiplyScalar(len).addScaledVector(_sigU, 0.6 * len * tilt);
  const white = new THREE.Color(1, 1, 0.94);
  for (let i = 0; i <= 12; i++) {
    const k = i / 12 - 0.5, at = p.clone().addScaledVector(dir, k * 2);
    fx.pixel(at, i % 3 ? white : color, dir.clone().multiplyScalar(1.5 + Math.random()), 0.22 + Math.random() * 0.1, Math.abs(k) < 0.3 ? 3 : 2);
  }
}
/** one signature hit: it always lands (judged as a PERFECT blow, crit-coloured), and carries the boosts.
 *  exec: the katana's execute (the monster's HP, through its armour) */
function sigHit(e, mult, { exec = false } = {}) {
  if (!e?.alive) return;
  const def = sigDef(), S = state.stats;
  state.lastRating = 'perfect'; // shinies, wisps and the rest judge it as a perfect blow
  const dmg = exec ? e.hp + (e.armor || 0) : rollAtk(mult).dmg;
  damageEnemy(e, dmg, { crit: true, pierce: exec || !!def.pierce });
  if (state.weapon === 'sword' && S.sigBurn) ignite(e, SIG_STORM_BURN); // Storm Edge
  if (state.weapon === 'bow' && S.sigPoison && e.alive) { e.poisonTurns = Math.max(e.poisonTurns || 0, SIG_POISON[0]); e.poisonDmg = SIG_POISON[1]; } // Barbed Rain
  if (state.weapon === 'spear' && S.sigHeal) healHero(S.sigHeal); // Impaler
  if (hasRelic('goldedge') && !e.decoy) { // Gold Edge: paid on the pay screen, the coins fly now
    state.fightSigGold = (state.fightSigGold || 0) + SIG_GOLD;
    fx.coins(hitPointOf(e), 3, () => _coinTo.copy(hero.root.position).setY(1.1), (i) => playSfx('coin', { step: i }));
  }
  if (!e.alive && !e.decoy && hasRelic('hunger')) healHero(SIG_HUNGER); // Hunger Gem
}
const SIG_GLOW = (def) => new THREE.Color(def.color);
const centerOf = (list) => list.reduce((a, e) => a.add(e.home), new THREE.Vector3()).multiplyScalar(1 / list.length);

/** Blade Storm (sword): a wind-up, two spins, and every monster is cut */
async function sigSword(_tgt, mult) {
  const list = targetable(), col = SIG_GLOW(sigDef());
  if (!list.length) return;
  const spot = HERO_HOME.clone().lerp(centerOf(list), 0.55);
  await heroWalk(spot, 0.3);
  heroCharge(1);
  playSfx('powerUp', { dur: 0.45 });
  await wait(0.45);
  heroCharge(0);
  for (let s = 0; s < 2; s++) {
    await heroAttack('spin', null);
    fx.ring(spot, 3 + s * 2.5, s ? 0xffffff : 0xffe08a, 0.4);
    shake = Math.max(shake, 0.3);
  }
  sigFlash();
  list.forEach((e, i) => sigStreak(hitPointOf(e), col, i % 2 ? -1 : 1));
  for (const e of list) { sigHit(e, mult); fx.burst(hitPointOf(e), col, 12, 6); }
  sigImpact();
  await wait(0.4);
}
/** Earthsplitter (axe): a long trembling wind-up, then one ground-cracking blow that stuns */
async function sigAxe(tgt, mult) {
  const hp = hitPointOf(tgt), col = SIG_GLOW(sigDef());
  await heroWalk(frontOf(tgt, 1.1), 0.35);
  heroFace(tgt.home);
  hero.setExpression('angry', 2);
  heroCharge(1);
  playSfx('powerUp', { dur: 0.6 });
  await wait(0.6);
  await heroAttack('overhead', hp);
  heroCharge(0);
  sigFlash();
  playSfx('slam');
  fx.ring(tgt.home, 4.5, 0xf08a6e, 0.5);
  fx.ring(tgt.home, 2.2, 0xffffff, 0.3);
  fx.burst(tgt.home.clone().setY(0.2), new THREE.Color(...(DIRT[state.zone?.id] || DIRT.plains)), 26, 8);
  fx.burst(hp, col, 14, 6);
  sigHit(tgt, mult);
  const turns = state.stats.sigStun || sigDef().stun; // Aftershock: 2
  if (tgt.alive) {
    tgt.stunTurns = Math.max(tgt.stunTurns || 0, turns);
    fx.damageNumber(tgt.root.position, tgt.height + 1.4, `${ico('star')}${t('sig.stun')}`, 'rating perfect');
  }
  sigImpact();
  await wait(0.45);
}
/** Sky Rain (bow): a fistful of arrows up, a downpour on everyone (through armour) */
async function sigBow(_tgt, mult) {
  const list = targetable();
  if (!list.length) return;
  const center = list.reduce((a, e) => a.add(aimPoint(e)), new THREE.Vector3()).multiplyScalar(1 / list.length);
  heroFace(center);
  const sky = hero.root.position.clone().add(new THREE.Vector3(1.5, 7, -1.5));
  hero.attack?.('bow_draw');
  playSfx('powerUp', { dur: 0.45 });
  await wait(0.45);
  await heroAttack('bow_volley', sky);
  for (let i = 0; i < 5; i++) arrowFly(bowHand(center), sky.clone().add(new THREE.Vector3(i * 0.4 - 0.8, 0, 0)), 0.3, 0);
  await wait(0.3);
  const dur = 0.45;
  for (const e of list) {
    const p = aimPoint(e);
    for (let i = 0; i < 5; i++) wait(i * 0.05).then(() => arrowFly(p.clone().add(new THREE.Vector3(-1.4 + i * 0.6, 6, 0.25 * (i % 2))), p.clone().setX(p.x + (i - 2) * 0.15), dur, 0));
  }
  await wait(dur + 0.2);
  sigFlash();
  const col = SIG_GLOW(sigDef());
  for (const e of list) if (e.alive && !e.burrowed) { sigHit(e, mult); fx.burst(aimPoint(e), col, 10, 5); }
  sigImpact();
  await wait(0.4);
  heroFace(null);
}
/** Dragon Lance (spear): wound up at the front of the row, one drive that runs every monster through */
async function sigSpear(_tgt, mult) {
  const row = targetable().sort((a, b) => a.home.distanceTo(HERO_HOME) - b.home.distanceTo(HERO_HOME));
  if (!row.length) return;
  const first = row[0], hp = hitPointOf(first), col = SIG_GLOW(sigDef());
  await heroWalk(spearSpot(first), 0.35);
  heroFace(first.home);
  hero.setExpression('angry', 2);
  heroCharge(1);
  playSfx('powerUp', { dur: 0.55 });
  await wait(0.55);
  heroCharge(0);
  const from = hero.root.position.clone(), to = frontOf(first, 0.8);
  const blow = heroAttack('spear_skewer', hp);
  wait(0.4 - 0.12).then(() => tween(0.12, (k) => hero.root.position.lerpVectors(from, to, k)));
  await blow;
  sigFlash();
  // the dragon: a long streak of blue and gold from the spear tip through the farthest one
  const end = hitPointOf(row[row.length - 1]).add(row[row.length - 1].home.clone().sub(HERO_HOME).setY(0).normalize().multiplyScalar(1.5));
  const gold = new THREE.Color(1, 0.88, 0.54);
  tween(0.2, (k) => { const p = hp.clone().lerp(end, k); fx.burst(p, col, 2, 1.5, true); fx.burst(p, gold, 1, 1, true); });
  for (const e of row) { sigHit(e, mult); fx.burst(hitPointOf(e), col, 10, 5); await wait(0.05); }
  sigImpact();
  await wait(0.4);
}
/** Iaido Flash (katana): one draw. Under 30% HP the monster is finished (not bosses: they take the big cut) */
async function sigKatana(tgt, mult) {
  const hp = katanaPoint(tgt), def = sigDef(), col = SIG_GLOW(def);
  await heroWalk(frontOf(tgt, 2.4), 0.35);
  heroFace(tgt.home);
  hero.setExpression('determined', 10);
  heroCharge(0.6);
  playSfx('powerUp', { dur: 0.6 });
  await wait(0.6);
  heroCharge(0);
  sigFlash();
  const from = hero.root.position.clone(), to = frontOf(tgt, 0.6);
  tween(0.06, (k) => hero.root.position.lerpVectors(from, to, k));
  await heroAttack('slash', hp);
  sigStreak(hp, col, 1, 1.3);
  sigStreak(hp, col, -1, 0.9);
  await wait(0.22); // the beat before the cut opens
  const exec = !tgt.boss && tgt.hp <= tgt.maxHp * def.exec;
  sigHit(tgt, mult, { exec });
  if (exec) {
    fx.damageNumber(tgt.root.position, tgt.height + 1.9, t('sig.execute'), 'rating perfect');
    if (state.stats.sigRedraw) state.sigRedrawNow = true; // Second Draw: the meter refills (after it is spent)
  }
  sigImpact();
  await wait(0.4);
}
const SIG_DO = { sword: sigSword, axe: sigAxe, bow: sigBow, spear: sigSpear, katana: sigKatana };
async function doSignature(tgt) {
  const def = sigDef(), need = sigNeed();
  state.curMove = 'sig';
  if (sigCost()) { state.ep -= sigCost(); updateHud(); }
  // spent: Overflow Crown keeps a banked charge, Burning Sigil leaves half
  state.sigN = Math.max(0, (state.sigN || 0) - need);
  if (hasRelic('sigil')) state.sigN = Math.max(state.sigN, Math.floor(need / 2));
  state.sigPart = 0;
  state.sigRedrawNow = false;
  renderSig();
  hero.setGlow?.(def.color); // he keeps glowing through the move
  toast(`${ico(def.icon)} ${sigName()}`);
  const go = SIG_DO[state.weapon] || sigSword;
  spotOn(def.all || !tgt ? targetable() : [tgt], { hold: Infinity, force: true }); // SPOTLIGHT: held through the move
  try { await go(tgt, def.mult); } finally { spot.release(); }
  // Echo Stone: it strikes again at half strength (a fallen target hands it to the nearest one)
  if (hasRelic('echo') && !battleWon()) {
    await wait(0.2);
    fx.damageNumber(hero.root.position, 3.6, t('sig.echo'), 'rating perfect');
    const list = def.all ? targetable() : [tgt?.alive ? tgt : sigTargets().sort((a, b) => a.home.distanceTo(hero.root.position) - b.home.distanceTo(hero.root.position))[0]].filter(Boolean);
    sigFlash();
    list.forEach((e, i) => { sigStreak(hitPointOf(e), SIG_GLOW(def), i % 2 ? 1 : -1); sigHit(e, def.mult * SIG_ECHO); });
    if (list.length) sigImpact();
    await wait(0.35);
  }
  if (state.sigRedrawNow) state.sigN = Math.max(state.sigN, need); // Second Draw
  state.sigRedrawNow = false;
  state.curMove = null;
  renderSig();
  heroFace(null);
  if (hero.root.position.distanceTo(HERO_HOME) > 0.1) await heroWalk(HERO_HOME, 0.4);
}
/** a stunned monster (Earthsplitter) loses its turn; true = it was stunned */
async function sigStunned(e) {
  if (!(e.stunTurns > 0)) return false;
  e.stunTurns--;
  fx.damageNumber(e.root.position, e.height + 0.8, `${ico('star')}${t('sig.stun')}`, 'rating good');
  await wait(0.5);
  return true;
}
/** Barbed Rain's poison ticks at the start of the monster's turn; true = it died of it */
async function sigPoisonTick(e) {
  if (!(e.poisonTurns > 0)) return false;
  e.poisonTurns--;
  damageEnemy(e, e.poisonDmg || 1, { label: ico('poison') + (e.poisonDmg || 1), pierce: true });
  fx.burst(e.root.position.clone().setY(e.height * 0.6), new THREE.Color(0.65, 0.88, 0.35), 8, 3);
  await wait(0.4);
  return !e.alive;
}
// ============================== /SIGNATURE ==============================

// ---------------------------------------------------------------------------
// RED RIFT tremors (src/zones/rift.js: zone.tremorEvery, zone.tremor). Every n-th round the ground shakes: a
// warning, then the zone's rock fall (dodge only), and for the rest of the round the timing rings wobble
// (cueRing) and every PERFECT pays +1 EP (tremorPerfect). A living monster's def.tremorEvery (the Rumble
// Totem, the boss) makes them come more often.
// ---------------------------------------------------------------------------
function tremorEvery() {
  const z = state.zone;
  let n = typeof z?.tremorEvery === 'function' ? z.tremorEvery(state.battle) : z?.tremorEvery || 0;
  for (const e of alive()) {
    const v = typeof e.def?.tremorEvery === 'function' ? e.def.tremorEvery(e) : e.def?.tremorEvery;
    if (v > 0) n = n ? Math.min(n, v) : v;
  }
  return n;
}
async function tremorRound() {
  state.tremorRound = (state.tremorRound || 0) + 1;
  const every = tremorEvery();
  state.tremor = every > 0 && state.tremorRound % every === 0;
  if (!state.tremor || !alive().length) return;
  hint(`${ico('warn')} ${t('tremor.warn')}`);
  playSfx('rumble', { gain: 0.8 });
  await tween(0.8, () => { shake = Math.max(shake, 0.08); }); // a low rumble first
  // the rocks come from an invisible "quake" (it can't be hit, it never counts as a monster)
  const foes = alive().filter((x) => !x.decoy);
  const atk = foes.length ? Math.max(1, Math.round(foes.reduce((s, x) => s + x.atk, 0) / foes.length) - 1) : 2;
  const e = { name: 'Tremor', atk, alive: false, home: HERO_HOME.clone().add(new THREE.Vector3(0, 0, -4)), root: new THREE.Group(), body: new THREE.Group(), data: { battle: state.battle, boss: foes.some((x) => x.boss) }, radius: 0.5, height: 1 };
  e.ctx = makeCtx(e);
  heroFace(e.home);
  defense = { e, open: now, used: false };
  showActButtons('defend');
  try { await state.zone.tremor(e.ctx); } catch (err) { console.error('tremor failed', err); }
  defense = null;
  hideActButtons();
  heroFace(null);
  await wait(0.3);
}
/** a PERFECT (hit, parry or perfect dodge) during a tremor round: +1 EP; Seismic Strike also hits everyone */
function tremorPerfect() {
  gainEp(1, hero.root.position, 3.3);
  if (!state.stats.seismic) return;
  const dmg = Math.max(1, Math.round(state.stats.atk * 0.5));
  for (const o of targetable()) if (o.alive) damageEnemy(o, dmg, { label: ico('avalanche') + dmg, pierce: true });
  shake = Math.max(shake, 0.25);
}

async function playerTurn(first) {
  state.fightTurns = (state.fightTurns || 0) + 1; // for the dev balance log (payDay)
  if (state.zone?.id === 'snow') {
    // frostbite: Cold builds every round (2 in the Wyrm's blizzard, every other round under the aurora)
    state.round = (state.round || 0) + 1;
    let add = state.weather === 'blizzard' ? 2 : isNight() && state.round % 2 ? 0 : 1;
    if (state.stats.scarf && state.round <= 3) add = 0;
    if (state.stats.cocoa) { state.coldPart = (state.coldPart || 0) + add / 2; add = Math.floor(state.coldPart); state.coldPart -= add; }
    if (!first && add) state.cold = Math.min(10, (state.cold || 0) + add);
    updateCold();
  }
  state.frozenGuard = false;
  heroStatusTick(); // HERO STATUS: goo and slow wear off
  for (const o of alive()) if (o.hiding && !o.hiding.alive) unhide(o); // HIDE: its cover is gone (however it went)
  // WIND PUSH: blown back, a melee weapon walks back to his spot first (on a distance run he keeps the gap)
  if (state.heroSteps > 0 && !distMode()) await heroToBase();
  if (state.stats.juice && state.hp < state.stats.maxHp) healHero(state.stats.juice);
  if (state.heroPoison > 0) {
    // venom (Dunestinger): 1 damage at the start of each turn
    state.heroPoison--;
    damageHero(1);
    fx.damageNumber(HERO_HOME, 3.4, ico('poison'), 'player');
    await wait(0.4);
    if (state.hp <= 0) return;
  }
  if (state.heroBurn > 0 && state.stats.moltenCore) state.heroBurn = 0; // Molten Core: fire can't hurt you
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
  if (state.kStance) { state.kStance = false; heroGuard(false); } // KATANA Parry Stance ends
  if (state.brace) { state.brace = false; hero.stopAction?.(); } // SPEAR: an unused Brace ends
  if (state.zone?.tremor) { await tremorRound(); if (state.hp <= 0) return; } // RED RIFT: does the ground shake this round?
  if (!first) state.ep = Math.min(state.stats.maxEp, state.ep + state.stats.epRegen);
  updateHud();
  hero.setExpression('determined');
  // SUPPORT: Haste (used last turn) turns this one into two moves
  // (state.hasteTurn: no Haste in either of its moves, so it never chains into endless double turns)
  if (state.buff?.haste > 0) { state.buff.haste = 0; state.hasteNow = state.hasteTurn = true; }
  await heroMove();
  if (state.hasteNow && state.hp > 0 && !battleWon()) {
    state.hasteNow = false;
    fx.damageNumber(hero.root.position, 3.4, `${ico('adrenaline')}${t('sup.again')}`, 'rating perfect');
    playSfx('powerUp');
    await wait(0.4);
    await heroMove();
  }
  state.hasteNow = state.hasteTurn = false;
  if (state.hp > 0 && realAlive().length) await petTurn(); // PETS: once per player turn (a Haste double turn too)
  supportTick(); // SUPPORT: buffs count down at the end of his turn
}
/** one move: the menu, then the move */
async function heroMove() {
  let { cmd, target } = await chooseCommand();
  if (!cmd) return; // nothing left to fight
  state.moveSeq = (state.moveSeq || 0) + 1; // ENEMY PASSIVES: Spiky pricks once per move
  target = coverRedirect(cmd, target); // ENEMY PASSIVES: a step-up defender takes the blow
  target = lureRedirect(cmd, target); // WILL-O'-LURE: a Wisp that swapped places sends the blow to its ally
  state.petTarget = target || null; // PETS: the pet goes for the monster he went for
  state.epMove = cmd.cost() > 0; // Old Hourglass relic: a PERFECT in this move refunds 1 EP
  if (cmd.id === 'sig') await doSignature(target); // SIGNATURE
  else if (cmd.id === 'slash') await doSlash(target);
  else if (cmd.id === 'lunge') await doLunge(target);
  else if (cmd.id === 'cleave') await doCleave(target);
  else if (cmd.id === 'whirl') await doWhirl();
  else if (cmd.id === 'stance') await doStance();
  else if (cmd.id === 'chop') await doChop(target);
  else if (cmd.id === 'overhead') await doOverhead(target);
  else if (cmd.id === 'throw') await doThrow(target);
  else if (cmd.id === 'sweep') await doSweep();
  else if (KATANA_DO[cmd.id]) await KATANA_DO[cmd.id](target); // KATANA
  if (BOW_DO[cmd.id]) await BOW_DO[cmd.id](target); // BOW
  if (SPEAR_DO[cmd.id]) await SPEAR_DO[cmd.id](target); // SPEAR
  if (SUPPORT_DO[cmd.id]) await SUPPORT_DO[cmd.id](target); // SUPPORT
  const setup = SUPPORT_IDS.has(cmd.id) && cmd.id !== 'sharpen'; // SUPPORT: no attack in it, the War Cry / Glove wait
  if (cmd.id === 'warcry') await doWarcry();
  else if (!setup) state.warcry = false; // the shout lasts for one attack
  state.epMove = false;
  if (cmd.id !== 'warcry' && cmd.id !== 'stance' && cmd.id !== 'kstance' && cmd.id !== 'brace' && !setup) state.gloveCrit = false; // Duelist's Glove: one whole attack
  if (supportNow()) state.curMove = null; // SUPPORT: the monsters' turn counts for the meter again
}

// ---------------------------------------------------------------------------
// Enemies (zone definitions → instances)
// ---------------------------------------------------------------------------
let hintTimer = null;
// BOW: the zones' BLOCK cues read as DODGE (there is no guard with a bow)
const BOW_HINT = { 'BLOCK!': 'DODGE!', 'BLOCK or DODGE!': 'DODGE!', 'BLOCK, then DODGE!': 'DODGE!', 'DODGE or PARRY!': 'DODGE!', 'Crows! BLOCK each one!': 'Crows! DODGE each one!', 'Poison spores! BLOCK or DODGE!': 'Poison spores! DODGE!', "WAIT FOR IT… don't press early!": "WAIT FOR IT… don't dodge early!" };
function hint(text) {
  if (noBlock() && BOW_HINT[text]) text = BOW_HINT[text];
  const h = $('hint');
  h.innerHTML = tx(text).replace('⚠', ico('warn')); // zone scripts still pass a ⚠ glyph
  h.classList.add('show');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => h.classList.remove('show'), 1000);
}

// a monster with its own death animation (def.death) that falls mid-move stops moving: its death takes over
// each monster's own voice: def.sfx maps the shared names its moves call to its own sounds; monsters never
// use Miro's charge beep (that one means "hold the button")
const ENEMY_SFX = { charge: 'windup' };
const enemySfx = (e, n) => e.def?.sfx?.[n] || ENEMY_SFX[n] || n;
const deathOwnsIt = (e) => !e.alive && !!e.def?.death;
async function enemyHop(e, to, dur, height) {
  if (deathOwnsIt(e)) return;
  const from = e.root.position.clone();
  playSfx('slimeHop');
  await tween(dur, (k) => {
    if (deathOwnsIt(e)) return;
    e.root.position.lerpVectors(from, to, k);
    e.root.position.y = from.y + (to.y - from.y) * k + Math.sin(k * Math.PI) * height;
    const s = 1 + Math.sin(k * Math.PI) * 0.15;
    e.body.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
  });
  if (deathOwnsIt(e)) return;
  e.root.position.copy(to);
  e.body.scale.set(1, 1, 1);
}
async function enemyMove(e, to, dur) {
  if (deathOwnsIt(e)) return;
  const from = e.root.position.clone();
  await tween(dur, (k) => { if (!deathOwnsIt(e)) e.root.position.lerpVectors(from, to, easeOut(k)); });
}

/** GAIT: a walker goes home on foot (its sprite back to idle first, so the walk / run can take over) */
async function walkHome(e, dur) {
  if (deathOwnsIt(e)) return;
  const from = e.root.position.clone(), d = from.distanceTo(e.home);
  if (e.sprite && e.sprite.anim !== 'run' && e.sprite.anim !== 'walk') e.sprite.play('idle');
  const t = Math.max(dur, d / (e.def.fast ? GAIT_RUN : GAIT_WALK * 1.3));
  await tween(t, (k) => {
    if (deathOwnsIt(e)) return;
    const m = k < 0.85 ? k / 0.85 * 0.92 : 0.92 + (1 - (1 - (k - 0.85) / 0.15) ** 2) * 0.08; // steady, then slows into place
    e.root.position.lerpVectors(from, e.home, m);
    e.root.position.y = from.y * (1 - Math.min(1, k * 4));
  });
  if (!deathOwnsIt(e)) e.root.position.copy(e.home);
}
// ---------------------------------------------------------------------------
// GAIT: monsters whose sprite has a `walk` (and maybe `run`) anim play it whenever they travel on the ground,
// whoever moves them (entrances, closing in, going to the strike spot, going home): the battle loop reads how
// fast e.root moves (updateGait). It only takes over from `idle` (or its own walk / run), so an attack's own
// anims during a move (the Magma Hound's dash) are left alone. The cadence follows the speed. Monsters without
// these anims keep their hops.
// ---------------------------------------------------------------------------
// legs never go faster than this: the sheets say walk 100 ms / run 80 ms a frame, played here at x0.8 (walk 125 ms,
// run 100 ms a frame at the matching speed); a faster move does not speed the legs up much past that (caps below)
const GAIT_RATE = 0.8;
const GAIT_WALK = 2.2, GAIT_RUN = 6.5;      // ground speed (units/s) the walk / run art matches (at GAIT_RATE)
const GAIT_CAP = { walk: 1.2, run: 1.0 };   // most the cadence may follow a faster move (x GAIT_RATE)
const GALLOP = GAIT_RUN;                    // how fast fast monsters close in (setDist 'dash', walk-ins)
const GAIT_ON = 0.6, GAIT_OFF = 0.3;        // start / stop moving (units/s)
const gaitAnims = (e) => e.sprite?.def?.anims || null;
/** true when its sprite can walk: entrances and steps then skip the little hops */
const hasGait = (e) => !!gaitAnims(e)?.walk;
function updateGait(e, dt) {
  const sp = e.sprite, anims = gaitAnims(e);
  if (!anims?.walk || !(dt > 0)) return;
  const p = e.root.position;
  if (!e._gaitLast) { e._gaitLast = p.clone(); e._gaitV = 0; e._gaitStill = 0; return; }
  // standing in its place (the idle loop pins it there, a hit's jolt shakes it): not travelling
  let inst = !e.busy && !e.entering ? 0 : Math.hypot(p.x - e._gaitLast.x, p.z - e._gaitLast.z) / dt;
  e._gaitLast.copy(p);
  if (e._rideRel) { // riding the land in (walk-on): only its own way over the ground counts
    inst = e._rideLast ? e._rideRel.distanceTo(e._rideLast) / dt : 0;
    (e._rideLast || (e._rideLast = new THREE.Vector2())).copy(e._rideRel);
  } else e._rideLast = null;
  e._gaitV = inst < GAIT_OFF * 0.5 ? Math.min(e._gaitV, inst * 2) : e._gaitV + (inst - e._gaitV) * (1 - Math.exp(-20 * dt));
  const v = e._gaitV;
  if (e._gait && sp.anim !== e._gait) e._gait = null; // something else took over (an attack's own anim)
  const free = sp.anim === 'idle' || (e._gait && sp.anim === e._gait);
  if (!free || !e.alive) return;
  const moving = p.y < 0.4 && (e._gait ? v > GAIT_OFF : v > GAIT_ON && inst > GAIT_ON);
  if (moving) {
    e._gaitStill = 0;
    const run = !!anims.run && (v > 3.2 || (e.def.fast && v > 1.6));
    const name = run ? 'run' : 'walk';
    const speed = GAIT_RATE * Math.min(GAIT_CAP[name], Math.max(0.6, v / (run ? GAIT_RUN : GAIT_WALK)));
    if (sp.anim !== name) sp.play(name, { speed });
    else sp.speed = speed;
    e._gait = name;
  } else if (e._gait && (e._gaitStill += dt) > 0.08) {
    e._gait = null;
    sp.play('idle');
  }
}

// ---------------------------------------------------------------------------
// DISTANCE (the bow; generic, so another weapon could use it later): on a distance run every monster has
// e.dist = 0, 1 or 2 (DIST_MAX, a hard cap). e.dist null = no distance: bosses, rooted monsters (def.rooted),
// stand-ins, and every run with another weapon. e.slot is the monster's place in the arena; e.home is that
// place pushed back DIST_STEP per step. A far monster spends its turn walking 1 step closer instead of
// attacking; fast ones (def.fast) dash all the way in and attack in the same turn; ranged attacks
// (attack.ranged) are used from any distance. The bow also has no guard: NO_BLOCK_WEAPONS.
// SPEAR: same system, but monsters are never further than distance 1 (DIST_MAX_OF), and it keeps its guard.
// ---------------------------------------------------------------------------
const DIST_WEAPONS = ['bow', 'spear'];
const NO_BLOCK_WEAPONS = ['bow'];
const DIST_MAX = 2, DIST_STEP = 3.6; // world units per step: a real walk from 2 to 0
const DIST_WALK = 2.6; // closing-in walk speed (units per second)
const DIST_MAX_OF = { bow: 2, spear: 1 }; // how far back monsters can be, per weapon (never past DIST_MAX)
function distMode() { return DIST_WEAPONS.includes(state.weapon); }
function distMax() { return Math.min(DIST_MAX, DIST_MAX_OF[state.weapon] ?? DIST_MAX); }
function noBlock() { return NO_BLOCK_WEAPONS.includes(state.weapon); }
const hasDist = (e) => typeof e?.dist === 'number';
const isFar = (e) => hasDist(e) && e.dist > 0;
const _dh = new THREE.Vector3();
const DUST = new THREE.Color(0.85, 0.75, 0.55);
/** where a monster stands at distance d: its slot, pushed back down the field (a little towards the middle, so
 *  the far row still fits a phone held upright) */
const DIST_VANISH = new THREE.Vector3(0.6, 0, -30);
function distHome(e, d) {
  const slot = e.slot || e.home;
  _dh.subVectors(DIST_VANISH, slot).setY(0).normalize();
  // the gap counts from the hero's spot: d steps back from the slot, then moved along with him
  return slot.clone().addScaledVector(_dh, d * DIST_STEP).add(_hOff.subVectors(HERO_HOME, HERO_BASE));
}
const _hOff = new THREE.Vector3();
/** HERO_BACK: the way the hero leaps back (towards the camera, along the ground) */
const HERO_BACK = new THREE.Vector3().subVectors(CAM_BATTLE.pos, HERO_BASE).setY(0).normalize();
const HERO_STEPS_MAX = 2; // how far back his spot can go (one DIST_STEP per leap)
const HERO_LEAP = DIST_STEP; // how far back one leap carries him: one monster step
/** the hero's spot n leaps back (HERO_HOME). The camera is moved separately (camToHero), once he has landed */
function setHeroSteps(n) {
  state.heroSteps = n;
  HERO_HOME.copy(HERO_BASE).addScaledVector(HERO_BACK, n * HERO_LEAP);
}
/** the battle camera re-centres on the hero's spot: same height and angle, shifted along with him (the loop eases it) */
function camToHero() {
  _hOff.subVectors(HERO_HOME, HERO_BASE);
  CAM_BATTLE.pos.copy(CAM_HOME.pos).add(_hOff);
  CAM_BATTLE.look.copy(CAM_HOME.look).add(_hOff);
}
/** why Leap Shot can't be used right now (null = it can): a monster is already as far as it gets, or he has no room */
function leapBlocked() {
  if (alive().some((e) => hasDist(e) && e.dist >= distMax())) return 'dist.tooFar';
  if (state.heroSteps >= HERO_STEPS_MAX) return 'dist.noRoom';
  return null;
}
/** a monster that just spawned: d steps away on a distance run (bosses, rooted monsters and stand-ins get none) */
function initDist(e, d) {
  if (!e) return e;
  e.slot = e.home.clone();
  if (!distMode() || e.boss || e.def?.rooted || e.proxyOf || e.def?.boss) { e.dist = null; return e; }
  e.dist = Math.max(0, Math.min(distMax(), d));
  e.home.copy(distHome(e, e.dist));
  e.root.position.copy(e.home);
  return e;
}
/** move a monster to distance d (0..DIST_MAX). how: 'push' (knocked / left behind), 'step' (walks 1 closer), 'dash' (rushes in) */
async function setDist(e, d, how = 'push', relocate = false) {
  if (!hasDist(e) || !e.alive) return;
  d = Math.max(0, Math.min(distMax(), d));
  if (d === e.dist && !relocate) return; // (relocate: same gap, but the hero's spot moved: follow him)
  e.dist = d;
  const r = e.root, from = r.position.clone(), to = distHome(e, d);
  e.home.copy(to);
  e.entering = true; // the idle loop leaves its position alone while it moves
  if (how === 'push') {
    await tween(0.5, (k) => { if (!deathOwnsIt(e)) { r.position.lerpVectors(from, to, easeOut(k)); r.position.y = Math.sin(k * Math.PI) * 0.45; } });
  } else if (how === 'dash') {
    fx.burst(from.clone().setY(0.2), DUST, 6, 3);
    playSfx('slimeHop');
    // a gallop at GALLOP units/s (a step's dash ~0.6 s): a quick start, steady, then into its spot; the attack
    // (and its ring) only starts once it has arrived
    await tween(Math.max(0.45, from.distanceTo(to) / GALLOP), (k) => {
      if (deathOwnsIt(e)) return;
      const m = k < 0.15 ? k * k / 0.3 : k > 0.9 ? 0.825 + 0.05 * (1 - (1 - (k - 0.9) / 0.1) ** 2) : k - 0.075; // 0..0.875
      r.position.lerpVectors(from, to, m / 0.875);
      r.position.y = hasGait(e) ? 0 : Math.abs(Math.sin(k * Math.PI * 4)) * 0.15;
    });
  } else {
    // a real walk at walking speed: a trot of little hops (the same bob as the walk-in entrance), a squash on each step
    const dur = Math.max(0.6, from.distanceTo(to) / DIST_WALK), steps = Math.max(3, Math.round(dur * 3.2));
    const fly = e.high || e.def?.entrance === 'fly', gait = hasGait(e) && !fly; // walkers: their walk anim instead of hops
    await tween(dur, (k) => {
      if (deathOwnsIt(e)) return;
      const m = (k < 0.12 ? k * k / 0.24 : k > 0.88 ? 0.88 - (1 - k) * (1 - k) / 0.24 : k - 0.06) / 0.88; // ease in / out, steady in between
      r.position.lerpVectors(from, to, m);
      const b = Math.abs(Math.sin(k * Math.PI * steps));
      r.position.y = fly ? Math.sin(k * Math.PI * steps) * 0.12 : gait ? 0 : b * 0.22;
      if (!fly && !gait) { const q = 1 - 0.08 * (1 - b); e.body.scale.set(1 / Math.sqrt(q), q, 1 / Math.sqrt(q)); }
    });
    e.body.scale.set(1, 1, 1);
  }
  if (!deathOwnsIt(e)) r.position.copy(to);
  e.entering = false;
}
/** a far monster's turn without an attack: it walks one step closer */
async function stepCloser(e) {
  fx.damageNumber(e.root.position, e.height + 0.7, `${ico('feet')}${t('dist.closer')}`, 'rating good');
  await setDist(e, e.dist - 1, 'step');
  // SPEAR: set against the charge. A braced spear meets a monster as it steps in (Brace is used up)
  if (state.brace && e.alive && !e.decoy) {
    heroFace(e.home);
    braceCounter(e, true);
    await wait(0.5);
  }
  await wait(0.15);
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
    /** the zone's battle number (1..battles, then the boss fight): new moves can wait for the later fights */
    battle: () => state.battle,
    /** HIDE: duck behind the biggest living ally (untargetable for 1-2 of its turns); resolves to that ally or null */
    hide: () => hideBehind(e),
    /** WIND PUSH: blow Miro one step back; resolves false when he already stands as far back as he can */
    pushHero: () => pushHero(),
    /** JOIN: another of its kind runs in (once per battle, whoever asks); canJoin() says whether that is still open */
    join: () => joinFight(e),
    canJoin: () => canJoin() && !!newcomerSpot(e.typeId, e.slot || e.home), // (no room: the howl would be a wasted turn)
    /** a random hang before a blow lands (DELAYED HITS): call it before the ring starts, never during */
    hang: (min = 0.15, max = 0.6) => wait(rand(min, max) * (e.tempo || 1)),
    // a ranged attack from afar (e.inPlace) never walks up to the hero: the moves keep it on its spot (a hop in place)
    hop: (to, dur, h = 1) => enemyHop(e, e.inPlace ? e.root.position.clone().setY(0) : to, dur, e.inPlace ? Math.min(h, 0.3) : h),
    moveTo: (to, dur = 0.4) => (e.inPlace ? wait(dur) : enemyMove(e, to, dur)),
    goHome: (dur = 0.5) => (e.inPlace && e.root.position.distanceTo(e.home) < 0.05 ? wait(dur * 0.5)
      : hasGait(e) ? walkHome(e, dur) : enemyHop(e, e.home, dur, 1.2)),
    hint,
    // from the Forest on, some attacks show no ring: read the animation instead
    cue: (pos, dur, col) => (e.noRing || state.heroBlind > 0 // (HERO STATUS: blinded)
      ? (import.meta.env.DEV && window.__rr?.onCue ? window.__rr.onCue(dur * (e.tempo || 1)) : null)
      : cueRing(pos, dur * (e.tempo || 1), col)),
    strike: (o) => strike(e, o),
    shake: (a = 0.3) => { shake = Math.max(shake, a); },
    sfx: (name, opt) => playSfx(enemySfx(e, name), opt),
    // what a monster calls in: at the fight's level, or (def.summonBattle = n) at the level of the zone's battle n,
    // so a boss's adds are not as tanky as the boss fight itself (the Red Rumble's Lava Slimes)
    summon: (id) => summon(id, e.def.summonBattle ? battleLevel(Math.min(state.battle, e.def.summonBattle)) : battleLevel()),
    /** a mirage copy of this enemy (identical look, poofs when hit, never acts) */
    decoy: (home) => {
      if (!home) {
        const free = SLOTS[3].filter((sl) => !alive().some((x) => (x.slot || x.home).distanceTo(sl) < (x.boss ? 2.2 : 1.2)));
        if (alive().length >= 5) return null;
        // a free arena slot, or else a spot beside the original
        home = free.length ? free[Math.floor(Math.random() * free.length)]
          : e.home.clone().add(new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 0.6), 0, (Math.random() - 0.5) * 1.6));
      }
      const d = spawnEnemy(e.typeId, home, battleLevel());
      if (!d) return null;
      d.decoy = true;
      d.mirrorOf = e;
      initDist(d, hasDist(e) ? e.dist : 0); // DISTANCE: as far as the real one
      if (e.shinyLook) shinyLook(d); // a shiny's copy looks shiny too (but has no ability)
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
    /** this fight's own notes for the zone's once-per-battle rules (an empty object at the start of every battle) */
    fight: () => state.fightData || (state.fightData = {}),
    /** CALL IN: one more monster of `typeId` comes in near this one (see callIn); canCall says whether there is room */
    callIn: (typeId, opts) => callIn(e, typeId, opts),
    canCall: (typeId) => callRoom() > 0 && !!newcomerSpot(typeId, e.slot || e.home),
    /** LANTERN LINK: tie this monster to `other` (a thread between them; blows on either are shared) */
    link: (other) => linkUp(e, other),
    /** SWAP: trade places with an ally (both move); WILL-O'-LURE: lure(ally) sends Miro's next blow on it to that ally */
    swap: (other) => swapPlaces(e, other),
    lure: (other) => { e.lureTo = other || null; },
    /** HERO STATUS without a blow (the Puffcap's Spore Burst): poisoned for n turns; false when it can't take */
    poisonHero: (n) => {
      if (state.stats.antidote || state.hp <= 0) return false;
      state.heroPoison = Math.max(state.heroPoison || 0, n);
      fx.damageNumber(hero.root.position, 3.4, ico('poison'), 'player');
      updateHud();
      return true;
    },
    /** DISTANCE: how far it stands on a bow / spear run (null on a melee run) */
    dist: () => (hasDist(e) ? e.dist : null),
  };
}

/** 0 = Plains, 1 = Forest, 2 = Desert... */
const zoneTier = () => Math.max(0, ZONES.findIndex((z) => z.id === state.zone?.id));
const battleLevel = (n = state.battle) => (1 + (n - 1) * 0.2) * (1 + zoneTier() * 0.35);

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

// the arena row (and the boss's spot) sits 1 back and 0.3 right of where it was, with the same gaps, so that from
// the battle camera the back-left slot is not hidden behind the hero (HERO_BASE); keep the gaps when moving it
const SLOTS = {
  1: [new THREE.Vector3(1.2, 0, -3.2)],
  2: [new THREE.Vector3(-0.6, 0, -3.6), new THREE.Vector3(2.6, 0, -2.4)],
  3: [new THREE.Vector3(-1.7, 0, -3.6), new THREE.Vector3(1.0, 0, -3.9), new THREE.Vector3(3.2, 0, -2.0)],
  // ENEMY PASSIVES: 4 small monsters, back row 2 + front row 2, spread across the whole field (back-left, back-right,
  // front-left, front-right). The front row stands well forward so the two rows of name bars don't overlap on a
  // phone held upright (375 px wide: the back-left one clears the hero's head, the front-right bar the edge)
  4: [new THREE.Vector3(-1.6, 0, -5.0), new THREE.Vector3(1.8, 0, -5.4), new THREE.Vector3(0.1, 0, 0.3), new THREE.Vector3(2.5, 0, 0.1)],
};
const FOUR_HP = 0.85; // a 4-monster group: each a little less tough
/** which slot each of a group's monsters takes. 3 or fewer: in order. 4: the two tallest (their name bars sit
 *  highest) take the back row and the two shortest the front, each pair left to right in the group's order, so a
 *  front monster's bar never lands on the bar of the one behind it */
function slotOrder(ids, z) {
  if (ids.length !== 4) return ids.map((_, i) => i);
  const h = (i) => z.enemies[ids[i]]?.height ?? 1.4;
  const byH = [0, 1, 2, 3].sort((a, b) => h(b) - h(a) || a - b);
  const back = byH.slice(0, 2).sort((a, b) => a - b), front = byH.slice(2).sort((a, b) => a - b);
  const at = [];
  back.forEach((i, k) => { at[i] = k; });
  front.forEach((i, k) => { at[i] = 2 + k; });
  return at;
}
const BOSS_SLOT = new THREE.Vector3(1.1, 0, -4.2);

/** where a newcomer stands: a boss's summon takes a free arena slot first; a joiner (near = its caller) the nearest
 *  free spot on the field (FIELD: fieldSpots), so a crowded field still gets a clear one */
function newcomerSpot(typeId, near = null) {
  const free = SLOTS[3].filter((s) => !alive().some((x) => (x.slot || x.home).distanceTo(s) < (x.boss ? 2.2 : 1.2)));
  if (free.length && !near) return free[0];
  const def = state.zone.enemies[typeId];
  return fieldSpots(near || SLOTS[3][1], def?.height ?? 1.4, 1, def?.radius ?? 0.7)[0] || free[0] || null;
}
// a boss's helpers: still 4 on the field at most (the boss fights are balanced on it)
function summon(typeId, lvl = battleLevel()) {
  if (alive().length >= 4) return null;
  const home = newcomerSpot(typeId);
  if (!home) return null;
  const e = spawnEnemy(typeId, home, lvl);
  if (e) e.summoned = true; // summons give no EP when killed
  initDist(e, 1); // DISTANCE: summons come in a step away
  return e;
}
// JOIN (ctx.join, Ragfang's Howl): another of its kind runs in from off the screen's right edge and joins the fight.
// Once per battle, whoever calls (state.joined); up to FIELD_MAX on the field. No EP for beating it.
const canJoin = () => !state.joined && realAlive().length < FIELD_MAX;
async function joinFight(src) {
  if (!canJoin()) return null;
  const home = newcomerSpot(src.typeId, src.slot || src.home);
  if (!home) return null;
  state.joined = true;
  const j = spawnEnemy(src.typeId, home, battleLevel());
  if (!j) return null;
  j.summoned = true;
  initDist(j, hasDist(src) ? Math.max(1, src.dist) : 1); // DISTANCE: it comes in a step away
  j.entering = true;
  j.root.position.copy(j.home).add(new THREE.Vector3(14, 0, 1.5));
  fx.damageNumber(j.home, j.height + 0.9, t('join.in'), 'rating perfect');
  await walkHome(j, 0.8);
  j.entering = false;
  return j;
}
// CALL IN (ctx.callIn, the Forest's summons: Call of the Night, Sprout, Spore Seedling, Kindle): one more monster
// comes in near its caller with its own entrance (flies in, digs up), or pops out of `from` in a hop (like a split).
// Up to FIELD_MAX on the field (4 in a boss fight, as the boss's summons); how often is the zone's rule (ctx.fight).
// No EP for beating it. opts: { from (a point it pops out of), hp (its max HP instead of the def's) }
const callRoom = () => (alive().some((o) => o.boss && !o.decoy) ? 4 - alive().length : FIELD_MAX - realAlive().length);
async function callIn(src, typeId, { from = null, hp = null } = {}) {
  if (callRoom() <= 0 || !state.zone.enemies[typeId]) return null;
  const home = newcomerSpot(typeId, src.slot || src.home);
  if (!home) return null;
  const j = spawnEnemy(typeId, home, battleLevel());
  if (!j) return null;
  j.summoned = true;
  if (hp) j.maxHp = j.hp = Math.max(1, Math.round(hp));
  initDist(j, hasDist(src) ? Math.max(1, src.dist) : 1); // DISTANCE: it comes in a step away
  buildEnemyHud();
  fx.damageNumber(j.home, j.height + 0.9, t('join.in'), 'rating perfect');
  if (!from) { await enemyEntrance(j, 0); return j; }
  const goal = j.home.clone(), r = j.root, p0 = from.clone();
  j.entering = true;
  r.position.copy(p0);
  await tween(0.5, (k) => { r.position.lerpVectors(p0, goal, k); r.position.y = p0.y * (1 - k) + Math.sin(k * Math.PI) * 1.2; });
  r.position.copy(goal);
  j.entering = false;
  return j;
}

// LANTERN LINK (ctx.link, the Wisp's move): two monsters share what hits them (damageEnemy) while both stand; a
// light thread hangs between them (updated every frame in the loop: linkThreads). Killing either one snaps it.
const LINK_COL = 0x9fe0ff;
function linkUp(a, b) {
  if (!a?.alive || !b?.alive || a === b || a.linkedTo || b.linkedTo) return false;
  a.linkedTo = b;
  b.linkedTo = a;
  // a string of square light pixels (a constant size on screen, like the pixel art) on a faint line
  const geo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 25 }, () => new THREE.Vector3()));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: LINK_COL, transparent: true, opacity: 0.85, depthWrite: false }));
  line.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xd8f6ff, size: 4 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, transparent: true, opacity: 0.95, depthWrite: false })));
  line.frustumCulled = line.children[0].frustumCulled = false;
  line.renderOrder = line.children[0].renderOrder = 5;
  scene.add(line);
  (state.links ||= []).push({ a, b, line, t: 0 });
  buildEnemyHud();
  return true;
}
const _lA = new THREE.Vector3(), _lB = new THREE.Vector3(), _lP = new THREE.Vector3();
function linkThreads(dt) {
  const list = state.links;
  if (!list?.length) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const L = list[i];
    if (!(L.a.alive && L.b.alive && L.a.linkedTo === L.b) || state.mode !== 'battle') {
      dropThread(L);
      list.splice(i, 1);
      continue;
    }
    L.t += dt;
    L.a.body.getWorldPosition(_lA);
    L.b.body.getWorldPosition(_lB);
    const pos = L.line.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const f = k / (pos.count - 1);
      _lP.lerpVectors(_lA, _lB, f);
      _lP.y -= Math.sin(f * Math.PI) * (0.35 + 0.08 * Math.sin(L.t * 3)); // it sags and sways a little
      pos.setXYZ(k, _lP.x, _lP.y, _lP.z);
    }
    pos.needsUpdate = true;
    L.line.material.opacity = 0.6 + 0.3 * Math.sin(L.t * 7);
    L.line.children[0].material.opacity = 0.75 + 0.25 * Math.sin(L.t * 7 + 1);
    if (Math.random() < dt * 5) { // little lights run along it
      const f = Math.random();
      _lP.lerpVectors(_lA, _lB, f);
      _lP.y -= Math.sin(f * Math.PI) * 0.35;
      fx.sparkle(_lP, 0.16, true);
    }
  }
}
function dropThread(L) {
  scene.remove(L.line);
  L.line.geometry.dispose();
  L.line.material.dispose();
  L.line.children[0].material.dispose();
}
function clearLinks() {
  for (const L of state.links || []) dropThread(L);
  state.links = [];
}

// SWAP (ctx.swap, the Wisp's Will-o'-Lure): two monsters trade places (and DISTANCE steps) in a crossing arc.
async function swapPlaces(e, o) {
  if (!e.alive || !o?.alive || o === e || o.burrowed || o.hiding || o.entering) return false;
  const pe = e.root.position.clone().setY(0), po = o.root.position.clone().setY(0);
  [e.home, o.home] = [o.home.clone(), e.home.clone()];
  [e.slot, o.slot] = [o.slot, e.slot];
  if (hasDist(e) && hasDist(o)) [e.dist, o.dist] = [o.dist, e.dist];
  o.entering = true;
  const to = e.home.clone(), back = o.home.clone();
  await tween(0.6, (k) => {
    const m = easeOut(k);
    e.root.position.lerpVectors(pe, to, m);
    e.root.position.y = Math.sin(k * Math.PI) * 1.1; // over the top
    if (o.alive) { o.root.position.lerpVectors(po, back, m); o.root.position.y = Math.sin(k * Math.PI) * 0.25; }
  });
  e.root.position.copy(e.home);
  if (o.alive) o.root.position.copy(o.home);
  o.entering = false;
  return true;
}
/** WILL-O'-LURE: Miro's single-target blow on a luring monster lands on the ally it swapped with (once) */
function lureRedirect(cmd, target) {
  const to = target?.lureTo;
  if (!to) return target;
  target.lureTo = null;
  if (!cmd?.target || !to.alive || !pickable(cmd.id).includes(to)) return target; // (that move couldn't reach it anyway)
  fx.damageNumber(target.root.position, target.height + 0.9, `${ico('mirage-step')}${t('lure.hit')}`, 'rating miss');
  hint(t('lure.hint', { enemy: tx(target.name) }));
  playSfx('magic');
  return to;
}

/** an attack with minBattle only comes up from the zone's battle n on (so the first fights stay simple) */
const atkOpen = (a) => !(a.minBattle > state.battle);
function pickAttack(e) {
  const def = e.def;
  // a group's opener (zones/*.js groups) winds up its big move on its very first turn
  if (e.opener) {
    e.opener = false;
    const a = def.opener || (def.attacks || []).find((x) => x.charge);
    if (a) return a;
  }
  if (def.chooseAttack) {
    const a = def.chooseAttack(e, e.ctx);
    if (a) return a;
  }
  const list = (def.attacks || []).filter(atkOpen);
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
    if (!hasRelic('ember') && !state.stats.moltenCore) e.burnTurns--; // Ember Stone relic / Molten Core: burns never go out
    damageEnemy(e, e.burnDmg, { label: ico('burn') + e.burnDmg, pierce: true });
    fx.burst(e.root.position.clone().setY(e.height * 0.6), new THREE.Color(1, 0.5, 0.1), 8, 3);
    await wait(0.45);
    if (!e.alive) return;
  }
  if (await sigPoisonTick(e)) return; // SIGNATURE: Barbed Rain
  if (e.hiding) { // HIDE: it stays behind its ally, or comes out and attacks
    if (e.hiding.alive && --e.hideTurns > 0) {
      fx.damageNumber(e.root.position, e.height + 0.8, `${ico('lock')}${t('hide.still')}`, 'rating good');
      await wait(0.5);
      return;
    }
    await unhide(e);
  }
  if (await tryStepUp(e)) return; // ENEMY PASSIVES: a defender covers a hurt ally instead of attacking
  hero.setExpression('determined');
  heroFace(e.home);
  e.busy = true;
  // DISTANCE: a far monster walks one step closer instead of attacking (no defence needed). A fast one dashes
  // in and attacks; a ranged attack is used from where it stands. A held wind-up waits until it is close.
  let atk = null;
  if (isFar(e) && !e.def.fast) {
    if (e.charging && !e.charging.ranged) {
      await stepCloser(e);
      e.busy = false;
      heroFace(null);
      await wait(0.2);
      return;
    }
    if (!e.charging) {
      const opener = e.opener;
      atk = pickAttack(e);
      if (atk && !atk.ranged) {
        const far = (e.def.attacks || []).filter((a) => a.ranged && (a.weight ?? 1) > 0 && atkOpen(a));
        atk = far.length && Math.random() < 0.5 ? far[Math.floor(Math.random() * far.length)] : null;
      }
      if (!atk) {
        e.opener = opener; // a group's opener still opens once it is close
        await stepCloser(e);
        e.busy = false;
        heroFace(null);
        await wait(0.2);
        return;
      }
    }
  }
  defense = { e, open: now, used: false };
  showActButtons('defend');
  e.braced = false; // it strikes: Knockback Shot can knock it back again
  try {
    if (e.charging) {
      const atk = e.charging;
      e.charging = null;
      if (isFar(e) && !atk.ranged) await setDist(e, 0, 'dash'); // (only a fast one gets here: it rushes in)
      e.inPlace = isFar(e) && !!atk.ranged; // DISTANCE: fired from where it stands
      await sandSlow(e); // SUPPORT: Sand Toss
      await atk.run(e.ctx);
    } else {
      // every attack gets its own tempo (faster or slower wind-up), and later zones hide some rings
      e.tempo = e.boss ? 0.9 + Math.random() * 0.2 : 0.8 + Math.random() * 0.45;
      e.noRing = !e.boss && zoneTier() >= 1 && Math.random() < 0.25 + zoneTier() * 0.05;
      // Sugar Rush (Buzzlet, e.rush = attacks left): a faster tempo and slightly tighter windows (strike)
      if (e.rush > 0) { e.rush--; e.rushNow = true; e.tempo *= RUSH_TEMPO; }
      // LOW-HP RAGE: the turn after it flared up, this one move hits harder and comes a little faster
      if (e.rage === 'ready') {
        e.rage = 'used';
        e.rageNow = true;
        e.tempo *= 0.9; // (silent too)
      }
      atk = atk || pickAttack(e);
      if (atk && !atk.charge) await sandSlow(e); // SUPPORT: Sand Toss (a wind-up keeps it for the blow itself)
      // DISTANCE: a fast monster rushes in for a melee attack; a ranged one is fired from where it stands
      // (e.inPlace: ctx.hop / moveTo / goHome keep it on its spot, kit fire() flies the whole way, its ring slower to match)
      if (atk && isFar(e) && !atk.ranged) await setDist(e, 0, 'dash');
      e.inPlace = !!atk && isFar(e) && !!atk.ranged;
      if (atk && atk.charge) {
        await atk.chargeUp?.(e.ctx);
        e.charging = atk;
        hint(`${ico('warn')} ${t('charging', { enemy: tx(e.name), move: atk.name ? tx(atk.name) : t('bigMove') })}`);
        await wait(0.6);
        if (state.pet === 'dog') await petBark(); // PETS: Bruno warns about the big one
      } else if (atk) {
        await atk.run(e.ctx);
      }
    }
  } catch (err) {
    console.error('enemy attack failed', err);
  }
  e.inPlace = false;
  e.rushNow = false;
  e.rageNow = false;
  defense = null;
  hideActButtons();
  if (e.alive && e.root.position.distanceTo(e.home) > 0.05) await enemyMove(e, e.home, 0.3);
  e.busy = false;
  heroFace(null);
  await wait(0.3);
}

// ---------------------------------------------------------------------------
// PETS (src/pets.js; numbers in PET_TUNE). After Miro's move, once per player turn, his pet attacks: the monster he
// just went for, or the nearest one it can reach when that one has fallen (Talon reaches flyers too). Its blows
// pierce armour and carry a label, and run with no rating / move of his on the books, so none of the hero's own
// hooks (signature meter, spotlight crits, streaks, shiny checks, Frozen Edge, ice breakers) see them.
//   Mango  Luck: + crit chance (recomputeStats)        Bruno  Gold: digs up coins after a win (petDig), barks
//   Talon  Hunter: finishes a monster under huntHp       Tank   Shell: the first hit of every battle (strike)
//   Coco   Calm: heals every calmEvery turns, once per battle washes off poison / burn / slow
// PET TREATS bought in the shop (state.petLv) change those numbers: petStats() in src/pets.js has them all; Frenzy
// gives the pet a chance of a second attack in the same turn (petTurn).
// ---------------------------------------------------------------------------
const petReach = (e) => e.alive && !e.decoy && !e.burrowed && !e.entering && (pet.def?.flies || !e.high);
/** who the pet goes for: { e, hunt } or null (nothing it can reach) */
function petPick() {
  if (state.pet === 'hawk') { // Talon's Hunter: the weakest monster under huntHp, never a boss
    const hunt = petStats(state.pet, state.petLv).hunt;
    const prey = alive().filter((e) => petReach(e) && !e.boss && e.hp < hunt).sort((a, b) => a.hp - b.hp)[0];
    if (prey) return { e: prey, hunt: true };
  }
  const last = state.petTarget;
  if (last && petReach(last)) return { e: last, hunt: false };
  const p = pet.root.position;
  const near = targetable().filter(petReach).sort((a, b) => a.root.position.distanceTo(p) - b.root.position.distanceTo(p))[0];
  return near ? { e: near, hunt: false } : null;
}
/** the pet's blow lands: pierces armour, labelled (no hero hooks), with his rating / move set aside meanwhile */
function petHit(e, hunt) {
  if (!e.alive) return;
  let dmg = petStats(state.pet, state.petLv).dmg; // Sharper Teeth on top
  if (hunt) {
    dmg = Math.max(1, Math.ceil(e.hp));
    e.iced = false; // (talons go through ice)
    fx.damageNumber(e.root.position, e.height + 1.0, t('pet.hunt'), 'rating perfect');
  }
  const keep = [state.lastRating, state.curMove];
  state.lastRating = null;
  state.curMove = 'pet';
  damageEnemy(e, dmg, { label: `${ico('feet')}${dmg}`, pierce: true });
  [state.lastRating, state.curMove] = keep;
}
async function petTurn() {
  if (!pet.def || state.mode !== 'battle') return;
  state.petTurns = (state.petTurns || 0) + 1;
  const strike = async (pick) => {
    const e = pick.e;
    const point = pet.def.flies ? aimPoint(e) : e.root.position.clone();
    await pet.attack(e, point, { onHit: () => petHit(e, pick.hunt), sfx: (n) => playSfx(n) });
  };
  const pick = petPick();
  if (pick) {
    await strike(pick);
    // Frenzy (treat): now and then a second full attack, on the same monster or, if it fell, the nearest one
    if (Math.random() < petStats(state.pet, state.petLv).twice && state.hp > 0 && state.mode === 'battle' && realAlive().length) {
      const again = petReach(pick.e) && !pick.hunt ? { e: pick.e, hunt: false } : petPick();
      if (again) {
        fx.damageNumber(pet.root.position, 1.9, t('pet.frenzy'), 'rating good');
        await strike(again);
      }
    }
  }
  if (state.pet === 'capybara' && state.hp > 0) await petCalm();
}
/** Coco's Calm: a little heal every calmEvery turns; once per battle poison, burn and slow are washed off
 *  (her Hot Spring treat: a bigger heal, every turn, then a wash every cleanseEvery turns) */
async function petCalm() {
  const S = petStats('capybara', state.petLv);
  const bad = state.heroPoison > 0 || state.heroBurn > 0 || state.heroSlow > 0;
  const cleanse = bad && (S.cleanseEvery ? !(state.petCalmAt > 0) || state.petTurns - state.petCalmAt >= S.cleanseEvery : !state.petCalmUsed);
  const heal = state.petTurns % S.calmEvery === 0 && state.hp < state.stats.maxHp;
  if (!cleanse && !heal) return;
  pet.act(); // the heal glow
  await wait(0.25);
  if (cleanse) {
    state.petCalmUsed = true;
    state.petCalmAt = state.petTurns;
    state.heroPoison = state.heroBurn = state.heroSlow = 0;
    fx.damageNumber(HERO_HOME, 3.6, `${ico('heal')}${t('pet.calm')}`, 'rating good');
    if (!heal) playSfx('heal');
  }
  if (heal) healHero(S.calmHeal);
  updateHud();
  await wait(0.3);
}
/** Tank's Shell (strike, on a hit): true when he takes this one (the first hit of the battle; more with Thick Shell) */
function petShell() {
  if (state.pet !== 'tortoise' || (state.petBlocks || 0) >= petStats('tortoise', state.petLv).blocks || state.mode !== 'battle') return false;
  state.petBlocks = (state.petBlocks || 0) + 1;
  pet.shell();
  fx.damageNumber(HERO_HOME, 3, `${ico('guard')}${t('pet.block', { pet: petName('tortoise') })}`, 'rating good');
  playSfx('thud');
  playSfx('clang');
  return true;
}
/** Bruno's bark: a monster has just started winding up a charged attack */
async function petBark() {
  if (!pet.def) return;
  pet.bark();
  playSfx('alert');
  fx.damageNumber(pet.root.position, 1.9, t('pet.woof'), 'rating good');
  hint(`${ico('warn')} ${t('pet.bark', { pet: petName('dog') })}`);
  await wait(0.5);
}
/** Bruno's Gold: after every won battle he digs up a few coins (Truffle Nose: more) */
async function petDig() {
  if (state.pet !== 'dog' || !pet.def) return;
  const [lo, hi] = petStats('dog', state.petLv).dig;
  const n = lo + Math.floor(Math.random() * (hi - lo + 1));
  state.gold = (state.gold || 0) + n;
  pet.act(); // digging
  await wait(0.35);
  fx.damageNumber(pet.root.position, 1.7, `${ico('coin')}+${n}`, 'gold');
  for (let i = 0; i < n; i++) playSfx('coin', { step: i });
  updateHud();
  await wait(0.4);
}

// ---------------------------------------------------------------------------
// Battles and runs
// ---------------------------------------------------------------------------
function clearEnemies() {
  for (const e of state.enemies) scene.remove(e.root);
  state.enemies = [];
  for (const c of state.cracks || []) { scene.remove(c); c.userData.dispose?.(); } // RED RIFT: the cracks close
  state.cracks = [];
  buildEnemyHud();
}

/**
 * which monsters this battle has: one of the zone's hand-made groups (zones/*.js `groups`), picked once and
 * stored with the saved run as { zone, group, ids, seen } (seen: the groups already met in this zone, so a run
 * never meets one twice). Tier 1 = battles 1-2, 2 = battle 3, 3 = battle 4, 'boss' = the boss fight.
 * Admin: ?admin&group=<id> forces a group (when it is in the zone).
 */
const ADMIN_GROUP = ADMIN ? new URLSearchParams(location.search).get('group') : null;
const groupTier = (n, z) => (n > z.battles ? 'boss' : n <= 2 ? 1 : n === 3 ? 2 : 3);
const zoneGroup = (z, id) => (id && z.groups?.find((g) => g.id === id)) || null;
function pickEncounter(n) {
  const z = state.zone;
  const prev = state.encounter;
  const seen = n > 1 && prev?.zone === z.id && Array.isArray(prev.seen) ? [...prev.seen] : [];
  const tier = groupTier(n, z);
  let night = false;
  try { night = getDaytime().night > 0.5; } catch {}
  const fits = (g) => g.tier === tier && g.ids.every((id) => z.enemies[id]) && (tier !== 'boss' || g.ids.includes(z.boss))
    && !(g.night && !night) && !(g.day && night)
    && !(g.ids.length > 3 && (tier === 1 || tier === 'boss')); // 4-monster groups: never in a zone's first 2 fights
  let list = (z.groups || []).filter((g) => fits(g) && !seen.includes(g.id));
  if (!list.length) list = (z.groups || []).filter(fits); // all met already: a repeat is fine
  // night-only groups come out more at night (twice the chance)
  list = list.flatMap((g) => (g.night ? [g, g] : [g]));
  const forced = ADMIN_GROUP && zoneGroup(z, ADMIN_GROUP);
  const g = forced && fits({ ...forced, night: false, day: false }) ? forced : list[Math.floor(Math.random() * list.length)];
  if (g) return { zone: z.id, group: g.id, ids: g.ids.slice(0, 4), seen: [...seen, g.id] };
  // a zone without groups: its encounter(n), or the boss alone
  if (n > z.battles) return { zone: z.id, group: null, ids: [z.boss], seen };
  let ids = [];
  try { ids = z.encounter?.(n) || []; } catch (err) { console.error(err); }
  ids = ids.slice(0, 3).filter((id) => z.enemies[id]);
  if (!ids.length) ids = [Object.keys(z.enemies)[0]];
  return { zone: z.id, group: null, ids, seen };
}
/** group hooks on the spawned monsters (same order as the group's ids) */
function applyGroup(g, mons) {
  if (!g) return;
  const guard = mons[g.guard];
  if (guard) for (const m of mons) if (m && m !== guard && !m.boss) m.guardedBy = guard;
  for (const i of g.vengeful || []) if (mons[i]) mons[i].vengeful = true;
  for (const i of g.opener || []) if (mons[i]) mons[i].opener = true;
}
/** guarded: while its guard stands, single-target moves can't pick it (Throw, Whirlwind and Sweep still reach) */
const guarded = (e) => !!(e.guardedBy && e.guardedBy.alive);
/** a group monster went down: its wards are open now, and a vengeful one enrages the others */
function groupDeath(e) {
  if (e.decoy) return;
  let rage = false;
  for (const o of alive()) {
    if (o.guardedBy === e) fx.damageNumber(o.root.position, o.height + 0.8, `${ico('target')}${t('grp.open')}`, 'rating good');
    if (e.vengeful && !o.decoy && !o.boss) {
      rage = true;
      o.atk += Math.max(1, Math.round(o.atk * 0.25));
      if (!o.trait) o.trait = 'enraged'; // the fire icon; it also hits harder below half health (silent: no label or flash)
    }
  }
  if (rage) buildEnemyHud();
}
/** elite monsters get one random trait, shown as an icon next to their name */
const TRAITS = ['armored', 'swift', 'vampiric', 'enraged'];
const TRAIT_ICON = { armored: 'block', swift: 'feet', vampiric: 'vamp', enraged: 'fire' };
function giveTrait(e) {
  e.trait = TRAITS[Math.floor(Math.random() * TRAITS.length)];
  if (e.trait === 'armored') e.armor += 2;
  if (e.trait === 'swift') e.quick = true;
}

// ---- ENEMY PASSIVES -------------------------------------------------------------------------------------
// Always-on abilities a kind of monster has (zones/*.js def.passives), shown as an icon by its name and in its
// close-up: 'pack' Pack Leader (the others hit +1 while it lives; leaders don't stack), 'hide' Thick Hide (1 less
// per hit, at least 1), 'grows' (+1 attack every 2 of its own turns), 'spiky' (a melee blow costs Miro 1 HP).
// Also here: STEP UP (def.stepUp: a defender covers its weakest ally for a turn) and SPLIT (def.splitInto: a big
// monster falls apart into two small ones).
const PASSIVE_ICON = { pack: 'route-boss', hide: 'vest', grows: 'relic-acorn', spiky: 'thorns', regrow: 'heal', spores: 'poison' }; // (regrow, spores: the Forest's Stumpkin and Puffcap, their rules in zones/forest.js)
const passivesOf = (e) => (e && !e.decoy && e.def?.passives) || [];
const hasPassive = (e, p) => passivesOf(e).includes(p);
/** Pack Leader: +1 to every blow while another monster that leads the pack still stands */
const packBonus = (e) => (alive().some((o) => o !== e && hasPassive(o, 'pack')) ? 1 : 0);
/** Thick Hide: what a hit loses on it */
const hideCut = (e) => (hasPassive(e, 'hide') ? 1 : 0);
// Spiky: a melee blow costs Miro 1 HP, once per move (the bow, the spear's reach, the thrown axe and the katana's
// wind slash hit from afar). Prickly monsters (Cactling) have their own rule and don't prick twice.
const SPIKY_FAR = ['throw', 'wind'];
function spikyHit(e) {
  if (!hasPassive(e, 'spiky') || e.def.prickly || state.weapon === 'bow' || state.weapon === 'spear' || SPIKY_FAR.includes(state.curMove)) return;
  if (state.spikySeq === state.moveSeq) return;
  state.spikySeq = state.moveSeq;
  fx.damageNumber(e.root.position, e.height + 1.0, `${ico('thorns')}${t('ps.spiky.hit')}`, 'rating miss');
  damageHero(1);
}
/** a monster's own end-of-turn rule (def.afterTurn(e, ctx), may be async: the Stumpkin's Regrow) */
async function afterTurn(e) {
  if (!e.alive || !e.def?.afterTurn || state.hp <= 0) return;
  try { await e.def.afterTurn(e, e.ctx); } catch (err) { console.error(err); }
}
/** Grows: called after each of its turns */
function growTurn(e) {
  if (!e.alive || !hasPassive(e, 'grows')) return;
  e.growTurns = (e.growTurns || 0) + 1;
  if (e.growTurns % 2) return;
  e.atk += 1;
  e.grown = (e.grown || 0) + 1;
  fx.damageNumber(e.root.position, e.height + 0.9, `${ico('relic-acorn')}${t('ps.grows.up')}`, 'shiny');
  fx.burst(e.root.position.clone().setY(e.height * 0.6), new THREE.Color(0.6, 1, 0.45), 10, 3);
  playSfx('grow');
}

// STEP UP: on its turn, sometimes (not two turns running), a defender dashes in front of its weakest ally below
// half health instead of attacking. Until its next turn single-target blows aimed at that ally hit the defender
// (Throw, Skewer and every bow shot still reach; Whirlwind / Sweep / Volley hit everyone anyway).
const STEP_UP_CHANCE = 0.55;
const COVER_PASS = ['throw', 'skewer'];
const covered = (e) => !!(e?.protectedBy && e.protectedBy.alive && e.protectedBy.protecting === e);
function endStepUp(e) {
  const w = e.protecting;
  if (w && w.protectedBy === e) w.protectedBy = null;
  e.protecting = null;
}
// GUARD THE BOSS: in a boss fight any minion (stepUp or not) sometimes jumps in front of the boss instead, at any
// boss health: the boss can't be hit directly until the minion's next turn (same cover rule, same moves pass)
const BOSS_GUARD_CHANCE = 0.25;
async function tryStepUp(e) {
  endStepUp(e); // last turn's cover ends when its next turn starts
  if (e.boss || e.decoy || e.charging || e.burrowed || isFar(e)) return false; // (a burrowed one stays under: it bursts up)
  if (e.stepRest) { e.stepRest = false; return false; }
  const boss = alive().find((o) => o.boss && !o.decoy && !o.burrowed && !covered(o));
  let weak = boss && Math.random() < BOSS_GUARD_CHANCE ? boss : null;
  if (!weak) {
    if (!e.def?.stepUp) return false;
    weak = alive().filter((o) => o !== e && !o.decoy && !o.boss && !o.burrowed && !covered(o) && o.hp / o.maxHp < 0.5)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (!weak || Math.random() > STEP_UP_CHANCE) return false;
  }
  e.busy = true;
  e.stepRest = true;
  weak.protectedBy = e;
  e.protecting = weak;
  fx.damageNumber(e.root.position, e.height + 0.9, `${ico('guard')}${t('ps.stepUp', { enemy: tx(e.name) })}`, 'shiny');
  playSfx('alert');
  // a short dash to just in front of the ally (on Miro's side), a gold ring at its feet, then back to its place
  const to = weak.root.position.clone().setY(0);
  const dir = _cov.subVectors(HERO_HOME, to).setY(0).normalize();
  to.addScaledVector(dir, weak.radius + e.radius * 0.6 + 0.2);
  if (hasGait(e)) await enemyMove(e, to, 0.3); else await enemyHop(e, to, 0.32, 0.6);
  fx.ring(weak.root.position, 1.4, 0xffd34a, 0.45);
  fx.burst(weak.root.position.clone().setY(weak.height * 0.5), new THREE.Color(1, 0.85, 0.3), 10, 3);
  playSfx('clang');
  await wait(0.45);
  if (e.alive) await e.ctx.goHome(0.45);
  e.busy = false;
  await wait(0.2);
  return true;
}
const _cov = new THREE.Vector3();
/** the hero's single-target move aimed at a covered ally lands on its defender instead */
function coverRedirect(cmd, target) {
  if (!cmd || !target || !covered(target) || state.weapon === 'bow' || COVER_PASS.includes(cmd.id)) return target;
  const d = target.protectedBy;
  fx.damageNumber(d.root.position, d.height + 0.9, `${ico('guard')}${t('ps.cover', { enemy: tx(d.name) })}`, 'shiny');
  return d;
}

// HIDE (ctx.hide, the Slimelet's move): a small monster ducks behind the biggest living ally, on the far side from
// Miro. While it hides it is e.burrowed (no move can pick it, like a worm under the sand) and e.hiding = that ally;
// it comes out after 1-2 of its own turns (enemyTurn), or at once when the ally falls (killEnemy / playerTurn).
const HIDE_BIGGER = 1.25; // the ally must be this much taller
const _hide = new THREE.Vector3();
async function hideBehind(e) {
  if (isFar(e) || e.hiding) return null;
  const ally = alive().filter((o) => o !== e && !o.decoy && !o.burrowed && !o.hiding && !o.high && o.def?.entrance !== 'fly' && o.height >= e.height * HIDE_BIGGER) // (fliers are no cover)
    .sort((a, b) => b.height - a.height)[0];
  if (!ally) return null;
  const spot = ally.home.clone().setY(0);
  _hide.subVectors(spot, HERO_HOME).setY(0).normalize();
  spot.addScaledVector(_hide, ally.radius + e.radius * 0.8 + 0.2);
  e.hideHome = e.home.clone();
  await enemyHop(e, spot, 0.45, 1.1);
  if (!e.alive) return null;
  e.home.copy(spot);
  if (!ally.alive) { await unhide(e); return null; } // it fell while we hopped
  e.hiding = ally;
  e.burrowed = true;
  e.hideTurns = Math.random() < 0.5 ? 1 : 2; // counted down at the start of its turns: out (and attacking) at 0
  fx.damageNumber(e.root.position, e.height + 0.8, `${ico('lock')}${t('hide.in', { enemy: tx(ally.name) })}`, 'rating good');
  return ally;
}
/** out of hiding: a hop back to its own place (on a distance run: its slot at its distance) */
async function unhide(e) {
  if (!e.hiding && !e.burrowed) return;
  e.hiding = null;
  e.burrowed = false;
  if (!e.alive) return;
  e.home.copy(hasDist(e) ? distHome(e, e.dist) : e.hideHome || e.home);
  fx.damageNumber(e.root.position, e.height + 0.8, t('hide.out'), 'rating');
  e.entering = true; // the idle loop leaves its position alone while it hops
  await enemyHop(e, e.home, 0.4, 0.9);
  e.entering = false;
}

// LOW-HP RAGE: a normal monster (no boss, no mirage) that drops to RAGE_AT of its health flares up once: a red
// (silent) and its next attack hits RAGE_BONUS harder per blow and a little faster (enemyTurn). It glows red
// until then. Not in the Plains' first two fights.
const RAGE_AT = 0.3, RAGE_BONUS = 1;
function rageCheck(e) {
  if (e.rage || e.boss || e.decoy || e.proxyOf || e.hp > e.maxHp * RAGE_AT) return;
  if (zoneTier() === 0 && state.battle <= 2) return;
  e.rage = 'ready'; // silent: no label, flash, hint or sound (the user's call); it only shows in its close-up
  buildEnemyHud();
}
const RUSH_TEMPO = 0.72; // Sugar Rush: how much faster its attacks run (e.tempo)

// WIND PUSH (ctx.pushHero, King Gustmill's gust): Miro is blown one step back. His spot (HERO_HOME) moves back like
// the bow's leap: on a distance run (bow, spear) every monster is a step further off (the bow likes that); a melee
// weapon simply walks back to his normal spot at the start of his turn (playerTurn).
async function pushHero() {
  if (state.heroSteps >= HERO_STEPS_MAX || state.hp <= 0) return false;
  const r = hero.root, from = r.position.clone();
  setHeroSteps(state.heroSteps + 1);
  for (const e of alive().filter(hasDist)) {
    if (e.dist < distMax()) { // it stays where it stands: the gap grew because he moved
      e.dist++;
      e.home.copy(e.root.position).setY(0);
      fx.damageNumber(e.root.position, e.height + 0.7, `+1 ${t('dist.step')}`, 'rating good');
    } else setDist(e, e.dist, 'step', true); // already as far as it gets: it follows him
  }
  const to = HERO_HOME.clone();
  fx.damageNumber(from, 3.4, `${ico('wind')}${t('push.hit')}`, 'player');
  await tween(0.45, (k) => { r.position.lerpVectors(from, to, easeOut(k)); r.position.y = Math.sin(k * Math.PI) * 0.3; });
  r.position.copy(to);
  fx.burst(to.clone().setY(0.15), DUST, 8, 3);
  shake = Math.max(shake, 0.12);
  camToHero(); // the camera follows him back (eased by the loop)
  return true;
}

// SPLIT: a monster with def.splitInto falls apart into two small ones (about half its max HP each) where it fell.
// They hop out to the nearest free spots (fieldSpots); never more than FIELD_MAX monsters on the field.
// FIELD: a battle starts with 4 monsters at most (SLOTS), but splits and joiners (ctx.join) may fill the field up to
// FIELD_MAX. fieldSpots finds the nearest spots where the name bars stay clear of everyone else's on a phone held
// upright (the tightest screen; checked with a stand-in phone camera at the battle view); on a field too crowded for
// that, the nearest spots where nobody stands.
const FIELD_MAX = 6;
const _splitCam = new THREE.PerspectiveCamera(46, 375 / 812, 0.1, 500), _sb = new THREE.Vector3();
_splitCam.fov = THREE.MathUtils.clamp(46 * (0.5625 / _splitCam.aspect) ** 0.6, 40, 64);
_splitCam.updateProjectionMatrix();
function phoneBar(p, h) { // where a monster's name bar sits on that 375 x 812 screen (px)
  _splitCam.position.copy(CAM_HOME.pos);
  _splitCam.lookAt(CAM_HOME.look);
  _splitCam.updateMatrixWorld();
  _sb.set(p.x, h + 0.25, p.z).project(_splitCam);
  return { x: (_sb.x * 0.5 + 0.5) * 375, y: (0.5 - _sb.y * 0.5) * 812 };
}
/** up to n ground spots near `base` for new monsters of height h and radius r (nearest first) */
function fieldSpots(base, h, n, r = 0.6) {
  const bars = alive().map((x) => phoneBar(x.slot || x.home, x.height));
  const clear = (b) => b.x > 110 && b.x < 318 && !(b.x < 170 && b.y > 318) /* (Miro's head) */ && bars.every((q) => Math.abs(q.x - b.x) > 108 || Math.abs(q.y - b.y) > 36);
  const cands = [];
  for (let x = -2; x <= 3.01; x += 0.5) for (const z of [-5.4, -4.6, -3.6, -2.6, -1.4, 0.2]) cands.push(new THREE.Vector3(x, 0, z));
  cands.sort((a, b) => a.distanceTo(base) - b.distanceTo(base));
  const spots = [];
  const roomy = (p) => alive().every((x) => (x.slot || x.home).distanceTo(p) > x.radius + r + 0.35) && spots.every((s) => s.distanceTo(p) > r * 2 + 0.35);
  for (const p of cands) {
    if (spots.length >= n) break;
    const b = phoneBar(p, h);
    if (clear(b) && roomy(p)) { spots.push(p); bars.push(b); }
  }
  // crowded: the nearest spots where nobody stands (bars may overlap a little; whatever is in front hides the bar)
  for (const p of cands) {
    if (spots.length >= n) break;
    if (!spots.includes(p) && roomy(p)) spots.push(p);
  }
  return spots;
}
function splitOnDeath(e) {
  const id = e.def?.splitInto, def = state.zone.enemies[id];
  if (!id || e.decoy || e.split || !def) return;
  const room = FIELD_MAX - realAlive().length;
  if (room <= 0) return;
  const spots = fieldSpots(e.slot || e.home, def.height ?? 1, Math.min(2, room), def.radius ?? 0.6);
  const from = e.root.position.clone().setY(0);
  const hp = Math.max(1, Math.round(e.maxHp / 2));
  for (const p of spots) {
    const s = spawnEnemy(id, p, battleLevel());
    if (!s) continue;
    s.split = true;
    s.summoned = true; // the kill already paid its EP
    s.maxHp = s.hp = hp;
    initDist(s, hasDist(e) ? e.dist : 0);
    // out of the puddle: a hop from where the big one fell to its own spot
    const goal = s.home.clone(), r = s.root;
    s.entering = true;
    r.position.copy(from);
    tween(0.45, (k) => { r.position.lerpVectors(from, goal, k); r.position.y = Math.sin(k * Math.PI) * 1.1; })
      .then(() => { r.position.copy(goal); s.entering = false; });
  }
  if (spots.length) {
    fx.damageNumber(e.root.position, e.height + 1.2, t('ps.split'), 'rating');
    playSfx('squish');
  }
}
// ---- /ENEMY PASSIVES ----

// ---- shiny monsters: rare recoloured normal monsters with one special ability; they flee after a few rounds ----
const SHINY_CHANCE = 1 / 40;     // per normal monster in a battle (never bosses or summons)
const SHINY_FLEE_ROUNDS = 3;     // it runs away at the end of its turn in this round
const SHINY_GOLD = [25, 40];     // the pile it drops (before gold bonuses)
const SHINY_ABILITIES = ['gilded', 'mirror', 'swift', 'lucky'];
const SHINY_ICON = { gilded: 'coin', mirror: 'riposte', swift: 'feet', lucky: 'clover' };
const SHINY_NAME = { gilded: 'gilded', mirror: 'mirror', swift: 'shinySwift', lucky: 'lucky' }; // ei.<key> texts
// every kind of monster always gets the same shiny colours: a hue turn plus a light tint (so white monsters change too)
const SHINY_PALETTES = [[0.5, 0.13], [0.25, 0.85], [0.75, 0.5]]; // [hue turn, tint hue]
function shinyLook(e) {
  let h = 7;
  for (const c of `${state.zone?.id}:${e.typeId}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [turn, tintHue] = SHINY_PALETTES[h % SHINY_PALETTES.length];
  const tint = new THREE.Color().setHSL(tintHue, 0.8, 0.82);
  for (const sp of [e.sprite, ...Object.values(e.layers || {})]) {
    if (!sp) continue;
    if ('hue' in sp) sp.hue = turn * Math.PI * 2;
    sp.tint?.copy(tint);
  }
  e.shinyLook = true;
}
/** ability: one of SHINY_ABILITIES (anything else = random) */
function makeShiny(e, ability = null) {
  e.shiny = SHINY_ABILITIES.includes(ability) ? ability : SHINY_ABILITIES[Math.floor(Math.random() * SHINY_ABILITIES.length)];
  e.shinyRounds = 0;
  if (e.shiny === 'gilded') e.armor += 2;
  shinyLook(e);
  return e;
}
const sparkleAround = (e, size = 0.22) => {
  const p = e.root.position;
  fx.sparkle(_spk.set(p.x + rand(-1, 1) * e.radius, e.body.position.y + rand(0.15, e.height + 0.2), p.z + rand(-0.4, 0.4)), size, Math.random() < 0.35);
};
const _spk = new THREE.Vector3();
/** not beaten in time: a puff of sparkles and it's gone (no reward) */
async function shinyFlee(e) {
  e.alive = false;
  e.fled = true;
  e.charging = null;
  fx.damageNumber(e.root.position, e.height + 0.8, t('shiny.fled'), 'shiny');
  for (let i = 0; i < 10; i++) sparkleAround(e, 0.3);
  fx.ring(e.root.position, 1.6, 0xffe066, 0.45);
  playSfx('poof');
  const r = e.root, y0 = r.position.y, s0 = r.scale.x;
  await tween(0.45, (k) => { r.position.y = y0 + k * k * 2.5; r.scale.setScalar(s0 * Math.max(0.001, 1 - k)); });
  scene.remove(r);
  await wait(0.3);
}
/** beaten: a big pile of gold (paid on the pay screen), and the first of each kind goes into the collection (meta save) */
function shinyBeaten(e) {
  for (let i = 0; i < 12; i++) sparkleAround(e, 0.32);
  const key = `${state.zone?.id}:${e.typeId}`;
  if (!Array.isArray(save.shinies)) save.shinies = [];
  if (!save.shinies.includes(key)) {
    save.shinies.push(key);
    saveSave(save); // admin mode never writes the real save (meta.js)
    fx.damageNumber(e.root.position, e.height + 1.6, `${ico('star')}${t('shiny.new')}`, 'shiny');
  }
}

function setupBattle(n) {
  clearEnemies();
  setHeroSteps(0); // every fight starts from the normal spot
  camToHero();
  hero.root.position.copy(HERO_HOME);
  const z = state.zone;
  // a run saved before groups stored just the ids
  if (Array.isArray(state.encounter)) state.encounter = { zone: z.id, group: null, ids: state.encounter, seen: [] };
  if (!state.encounter?.ids?.length) state.encounter = pickEncounter(n);
  const group = zoneGroup(z, state.encounter.group);
  const ids = state.encounter.ids;
  // the group's name under the battle toast, e.g. BATTLE 3 / Bee Escort
  const named = (text) => (group ? `${text}<small>${t(`grp.${z.id}.${group.id}`)}</small>` : text);
  const mons = [];
  if (n > z.battles) {
    mons.push(spawnEnemy(z.boss, BOSS_SLOT, 1.4 * (1 + zoneTier() * 0.15))); // (as strong as with the old 6-battle zones)
    // a boss escort stands on both sides of the boss (the back-left and front-right slots)
    const escort = [...ids];
    escort.splice(escort.indexOf(z.boss), 1);
    escort.slice(0, 2).forEach((id, i) => mons.push(spawnEnemy(id, SLOTS[3][i ? 2 : 0], battleLevel())));
    toast(named(t('toast.boss')));
  } else {
    const elite = state.eliteBattle === n; // chosen on the path: tougher monsters, double pay
    const at = slotOrder(ids, z); // ENEMY PASSIVES: a 4-group puts its two tallest in the back row
    ids.forEach((id, i) => {
      const e = spawnEnemy(id, SLOTS[ids.length][at[i]], battleLevel() * (elite ? 1.4 : 1) * (ids.length > 3 ? FOUR_HP : 1));
      mons.push(e);
      // a rare shiny (admin: ?admin&shiny[=ability] makes the first one shiny every fight); shinies get no elite trait
      if (e && !e.boss && (Math.random() < SHINY_CHANCE || (ADMIN_SHINY && i === 0))) makeShiny(e, ADMIN_SHINY);
      else if (e && elite) giveTrait(e);
    });
    toast(named(elite ? t('toast.elite') : t('toast.battle', { n })));
  }
  if (n <= z.battles) applyGroup(group, mons); // (boss groups have no hooks)
  for (const e of mons) initDist(e, state.stats.startDist || 1); // DISTANCE: everyone starts a step away (Eagle Eye: two)
  buildEnemyHud();
  state.firstHit = false;
  state.perfects = 0; // this fight's tally for the pay screen
  state.fightTurns = 0;
  state.fightKills = 0;
  state.fightShiny = 0;
  state.sapUsed = false;
  state.petBlocks = 0; // PETS: Tank's Shell, Coco's cleanse and turn count start over
  state.petCalmUsed = false;
  state.petCalmAt = 0;
  state.petTurns = 0;
  state.petTarget = null;
  state.gloveCrit = false;
  state.heartGain = 0;
  state.heroBurn = 0;
  state.heroPoison = 0;
  state.heroSticky = 0; // HERO STATUS
  state.heroSlow = 0;
  state.heroBlind = 0;
  supportClear(); // SUPPORT: no buffs carried in
  state.joined = false; // JOIN: a howl can call one more wolf per battle
  state.fightData = {}; // ctx.fight(): the zones' once-per-battle notes (the Forest's summons)
  clearLinks(); // LANTERN LINK
  state.cold = 0;
  state.round = 0;
  state.tremorRound = 0; // RED RIFT tremors count rounds from the start of every fight
  state.tremor = false;
  state.frozenGuard = false;
  state.globeUsed = false;
  updateCold();
  setWeather(null);
  showRiddle(null);
  if (state.stats.snack) state.hp = Math.min(state.stats.maxHp, state.hp + state.stats.snack);
  if (ADMIN_LOWHP) state.hp = Math.max(1, Math.floor(state.stats.maxHp * 0.25)); // LOW HP: admin test
  sigReset(); // SIGNATURE: a fresh meter every fight
  if (hasRelic('acorn')) { state.streak = Math.max(state.streak || 0, 3); showStreak(true); }
  updateHud();
}

// ---- walking on between fights, and how the monsters show up ------------------------------------------
const smooth01 = (k) => k * k * (3 - 2 * k);
async function walkOn(zone, withEnemies = false) {
  const tr = zone.travel;
  if (!tr?.ready?.()) return;
  hero.root.position.copy(HERO_HOME);
  tr.start();
  state.heroFacing = HERO_HOME.clone().add(new THREE.Vector3(0, 0, -20));
  state.heroMove = 0.5; // a walk (not a run) on the spot while the land comes towards the camera
  state.landWalk = true; // PETS: the pet hops along beside him
  // the monsters of the next fight are already out there: far up the road, off to the right side, they
  // come out onto the road and ride the land in, standing in their places as the walk ends.
  // Burrowers and bosses keep their own entrance (rising / dropping in) once the walk is over.
  const DIST = (tr.distance || 32);
  const riders = [], later = [];
  if (withEnemies) {
    state.enemies.filter((e) => e.alive).forEach((e, i) => {
      const kind = e.def?.entrance || (e.high ? 'fly' : e.def?.boss ? 'drop' : 'walk');
      e.entering = true;
      // where they come from: out of the woods on the right, on the left, or straight down the road ahead
      const from = ['right', 'left', 'ahead'][Math.floor(Math.random() * 3)];
      // walkers with legs (GAIT) come from nearer, so their own walk / run over the moving land stays a readable pace
      const g = kind === 'walk' && hasGait(e);
      const far = g ? 12 + i * 3 : 34 + i * 5;
      const side = from === 'right' ? far : from === 'left' ? -far : (i - 1) * 2;
      const back = from === 'ahead' ? (g ? 10 + i * 2 : 30 + i * 4) : g ? 8 : 22;
      if (kind === 'walk' || kind === 'fly') riders.push({ e, side, back, up: kind === 'fly' ? 8 : 0, lag: i * 0.06 }); // deep in the haze
      else { later.push(e); e.root.position.set(e.home.x, -50, e.home.z); } // out of sight until its turn
    });
    for (const r of riders) r.e.root.position.copy(r.e.home).add(new THREE.Vector3(r.side, r.up, -DIST - r.back));
  }
  await tween(4.2, (k) => {
    const m = smooth01(k);
    tr.step(m);
    daytimeWalk(DIST * m); // fireflies stay put in the world (src/daytime.js)
    for (const r of riders) {
      // come in from the side during the first two thirds, ride the land the whole way
      const across = smooth01(Math.min(1, Math.max(0, (k - r.lag) / 0.8)));
      const h = r.e.home, root = r.e.root;
      root.position.set(h.x + r.side * (1 - across), h.y + r.up * (1 - across), h.z - DIST * (1 - m) - r.back * (1 - across));
      // GAIT: its legs follow its own way over the land, not the land's ride towards the camera
      (r.e._rideRel || (r.e._rideRel = new THREE.Vector2())).set(r.side * (1 - across), r.back * (1 - across));
      if (!r.up) root.position.y = hasGait(r.e) ? 0 : Math.abs(Math.sin(k * 30 + r.lag * 9)) * 0.2 * (1 - across); // a trot (walkers: their walk)
    }
  });
  tr.end();
  daytimeWalk(null); // ...and blink in again around the new spot
  for (const r of riders) { r.e.root.position.copy(r.e.home); r.e.entering = false; r.e._rideRel = null; }
  state.heroMove = 0;
  state.landWalk = false;
  state.heroFacing = null;
  if (later.length) await Promise.all(later.map((e, i) => enemyEntrance(e, i * 0.22)));
}
/** walkers come in from the right, flyers swoop down, burrowers rise from the ground, big ones drop in */
function enemyEntrances() {
  const list = state.enemies.filter((e) => e.alive);
  return Promise.all(list.map((e, i) => enemyEntrance(e, i * 0.22)));
}
async function enemyEntrance(e, delay) {
  if (e.def?.enter) {
    // its own entrance (src/zones/rift.js: the Red Rumble is already there, a sleeping mountain, and wakes up)
    e.entering = true;
    e.root.position.copy(e.home);
    if (delay) await wait(delay);
    try { await e.def.enter(e, e.ctx); } catch (err) { console.error(err); }
    e.root.position.copy(e.home);
    e.entering = false;
    return;
  }
  const kind = e.def?.entrance || (e.high ? 'fly' : e.def?.boss ? 'drop' : 'walk');
  const home = e.home.clone(), r = e.root;
  // walkers start well outside the view (right side, any screen shape) and walk in; flyers come from high up
  const ahead = Math.random() < 0.4; // some walk in from far up ahead, the rest from the right
  const gait = kind === 'walk' && hasGait(e); // walkers / runners: their own legs, at their own pace (no hops)
  const from = gait ? home.clone().add(ahead ? new THREE.Vector3(0, 0, -16 - delay * 5) : new THREE.Vector3(13 + delay * 4, 0, -2))
    : kind === 'walk' ? home.clone().add(ahead ? new THREE.Vector3(0, 0, -26 - delay * 8) : new THREE.Vector3(22 + delay * 6, 0, -3))
    : kind === 'fly' ? home.clone().add(new THREE.Vector3(8, 15, -4))
    : kind === 'rise' || kind === 'dig' || kind === 'crack' ? home.clone().add(new THREE.Vector3(0, -(e.height + 0.6), 0))
    : home.clone().add(new THREE.Vector3(0, 14, 0));
  e.entering = true; // the idle loop leaves its position alone until it has arrived
  r.position.copy(from); // set before the first frame: nobody pops in at home
  if (delay) await wait(delay);
  if (gait) {
    const d = from.distanceTo(home), sp = e.def.fast ? GALLOP : GAIT_WALK * 1.2;
    e.sprite?.play('idle'); // the gait takes it from idle
    await tween(d / sp * 1.06, (k) => r.position.lerpVectors(from, home, k < 0.88 ? k / 0.88 * 0.94 : 0.94 + (1 - (1 - (k - 0.88) / 0.12) ** 2) * 0.06));
  } else if (kind === 'walk') {
    await tween(1.6, (k) => { r.position.lerpVectors(from, home, 1 - (1 - k) ** 2); r.position.y = hasGait(e) ? 0 : Math.abs(Math.sin(k * Math.PI * 6)) * 0.25 * (1 - k * k); });
  } else if (kind === 'fly') {
    await tween(1.2, (k) => { r.position.lerpVectors(from, home, 1 - (1 - k) ** 3); });
  } else if (kind === 'dig') {
    await digOut(e, home, from);
  } else if (kind === 'crack') {
    await crackOut(e, home, from);
  } else if (kind === 'rise') {
    fx.burst(home.clone().setY(0.3), new THREE.Color(0.75, 0.62, 0.45), 16, 5);
    shake = Math.max(shake, 0.3);
    await tween(0.8, (k) => { r.position.lerpVectors(from, home, 1 - (1 - k) ** 2); r.position.x = home.x + Math.sin(k * 40) * 0.05 * (1 - k); });
  } else {
    await tween(0.55, (k) => { r.position.lerpVectors(from, home, k * k); });
    shake = Math.max(shake, 0.5);
    fx.ring(home.clone().setY(0.05), 4, 0xffffff, 0.35);
    fx.burst(home.clone().setY(0.3), new THREE.Color(0.8, 0.75, 0.65), 18, 6);
    playSfx('crit');
  }
  r.position.copy(home);
  e.entering = false;
}

// soil colour for dirt sprays, per zone
const DIRT = { plains: [0.55, 0.38, 0.22], forest: [0.36, 0.25, 0.16], desert: [0.86, 0.7, 0.45], snow: [0.92, 0.95, 1], rift: [0.5, 0.24, 0.18] };
/** RED RIFT: a glowing crack splits the ground (the zone's fissure decal, zone.openCrack) and the monster climbs
 *  out of it. The crack stays open for the fight, and the monster standing on it gets +1 ATK. */
async function crackOut(e, home, from) {
  const r = e.root;
  const lava = new THREE.Color(1, 0.55, 0.15), rock = new THREE.Color(...DIRT.rift);
  let crack = null;
  try { crack = state.zone.openCrack?.(home, Math.max(0.6, e.radius * 0.95)) || null; } catch (err) { console.error(err); }
  if (crack) { crack.scale.set(0.01, 1, 0.01); scene.add(crack); (state.cracks ||= []).push(crack); }
  playSfx('slam');
  // 1) the ground splits open, glowing
  await tween(0.5, (k) => {
    if (crack) crack.scale.set(Math.max(0.01, k), 1, Math.max(0.01, k));
    shake = Math.max(shake, 0.14);
  });
  fx.burst(home.clone().setY(0.2), lava, 12, 5);
  fx.burst(home.clone().setY(0.2), rock, 8, 4);
  // 2) it climbs out, embers and grit spraying
  await tween(0.65, (k) => {
    r.position.lerpVectors(from, home, 1 - (1 - k) ** 2);
    r.position.x = home.x + Math.sin(k * 50) * 0.05 * (1 - k);
    if (Math.random() < 0.25) fx.burst(home.clone().setY(0.1), lava, 2, 3, true);
  });
  // 3) a hop onto the edge of the crack
  await tween(0.3, (k) => r.position.set(home.x, home.y + Math.sin(k * Math.PI) * 0.5, home.z));
  shake = Math.max(shake, 0.2);
  e.onCrack = true;
  e.atk += 1;
  fx.damageNumber(home, e.height + 1.1, `${ico('fire')}${t('crack.atk')}`, 'rating miss');
}
/** digging out of the ground: rumble, a hole opens, dirt sprays, it claws up in steps, then hops out */
async function digOut(e, home, from) {
  const r = e.root;
  const dirt = new THREE.Color(...(DIRT[state.zone?.id] || DIRT.plains));
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 10), new THREE.MeshBasicMaterial({ color: dirt.clone().multiplyScalar(0.35), transparent: true, opacity: 0, depthWrite: false }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.copy(home).setY(0.03);
  hole.renderOrder = -1;
  scene.add(hole);
  const size = Math.max(0.6, e.radius * 1.3);
  // 1) the ground rumbles and a hole opens
  await tween(0.45, (k) => {
    hole.scale.set(size * k, size * k * 0.8, 1);
    hole.material.opacity = 0.85 * k;
    shake = Math.max(shake, 0.12);
  });
  fx.burst(home.clone().setY(0.2), dirt, 10, 4);
  // 2) it claws its way up in steps, spraying dirt
  const steps = 5;
  for (let i = 1; i <= steps; i++) {
    const y0 = from.y + ((home.y - from.y) * (i - 1)) / steps, y1 = from.y + ((home.y - from.y) * i) / steps;
    await tween(0.09, (k) => { r.position.set(home.x + (i % 2 ? 0.06 : -0.06) * (1 - k), y0 + (y1 - y0) * k, home.z); });
    fx.burst(home.clone().setY(0.25), dirt, 5, 3.5);
    if (i < steps) await wait(0.05);
  }
  // 3) a little hop out of the hole, a squash on landing, and the hole closes behind it
  const sy = e.body.scale.y;
  await tween(0.32, (k) => {
    r.position.set(home.x, home.y + Math.sin(k * Math.PI) * 0.55, home.z);
    hole.material.opacity = 0.85 * (1 - k);
  });
  fx.burst(home.clone().setY(0.15), dirt, 12, 4.5);
  shake = Math.max(shake, 0.2);
  await tween(0.16, (k) => { e.body.scale.y = sy * (1 - 0.18 * Math.sin(k * Math.PI)); });
  e.body.scale.y = sy;
  scene.remove(hole);
  hole.geometry.dispose();
  hole.material.dispose();
}

async function battleLoop() {
  let first = true;
  await wait(0.5);
  while (true) {
    if (battleWon()) return 'win';
    await playerTurn(first);
    first = false;
    if (state.hp <= 0) return 'lose';
    await wait(0.3);
    if (battleWon()) return 'win';
    for (const e of [...alive()]) {
      if (!e.alive || e.decoy) continue;
      if (e.pinTurns > 0) { // BOW: pinned by an arrow, it loses this turn
        e.pinTurns--;
        fx.damageNumber(e.root.position, e.height + 0.8, `${ico('lock')}${t('pinned')}`, 'rating good');
        await wait(0.5);
      } else if (await sigStunned(e)) { // SIGNATURE: Earthsplitter
      } else if (e.frozenTurns > 0) {
        e.frozenTurns--;
        fx.damageNumber(e.root.position, e.height + 0.8, `${ico('frozen')}${t('frozenEnemy')}`, 'rating good');
        await wait(0.5);
      } else {
        await enemyTurn(e);
        intimTick(e); // SUPPORT: Intimidate
        growTurn(e); // ENEMY PASSIVES: Grows
        await afterTurn(e); // its own end-of-turn rule (def.afterTurn: the Stumpkin's Regrow)
        // quick monsters act twice every other round, a Swift shiny every round
        if (e.alive && state.hp > 0 && (e.shiny === 'swift' || ((e.def.quick || e.quick) && (e.quickTurn = !e.quickTurn)))) { await enemyTurn(e); intimTick(e); }
      }
      if (state.hp <= 0) return 'lose';
      // a shiny that isn't beaten in time runs away (a battle left with nobody else counts as won)
      if (e.shiny && e.alive && ++e.shinyRounds >= SHINY_FLEE_ROUNDS) await shinyFlee(e);
      if (battleWon()) return 'win';
    }
  }
}

/** notes this run's milestones, unlocks what they earned (src/unlocks.js) and saves; returns the new items ({ icon, name }) */
function newUnlocks() {
  const st = save.stats, relics = state.relics || [];
  st.relics = Math.max(st.relics, relics.length);
  for (const g of RELIC_TAGS) if (!st.tags.includes(g) && relics.filter((id) => RELICS[id]?.tags.includes(g)).length >= 3) st.tags.push(g);
  const got = checkUnlocks(save);
  saveSave(save);
  return got.map(itemInfo);
}
/** after a won fight: one "New in your runs" toast per newly unlocked item */
async function announceUnlocks() {
  for (const i of newUnlocks()) {
    toast(t('toast.newItem', { item: ico(i.icon) + i.name }));
    playSfx('unlock');
    await wait(1.8);
  }
}
/** an item counts as discovered in the collection only once you GET it (gainUpgrade / addRelic), not when it's offered */
function seen(key) {
  if (markSeen(save, key)) saveSave(save);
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
      moves: [...state.moves], hp: state.hp, ep: state.ep, sigN: state.sigN || 0, gold: state.gold, kills: state.kills, wins: state.wins,
      sellerAfter: state.sellerAfter, encounter: state.encounter, relics: state.relics, eliteBattle: state.eliteBattle, phoenixUsed: state.phoenixUsed,
      forge: state.forge, extra: state.extra, healBuys: state.healBuys, zoneHeal: state.zoneHeal, potions: state.potions, // stats are rebuilt from these (recomputeStats)
      post: state.post || null, // the pay / road / shop / event screen after a win, so CONTINUE lands right there
      pet: state.pet || null, petLv: state.petLv || {}, // PETS (+ the treats bought)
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

/**
 * Rebuilds state.stats from scratch: base + every power-up level + relics + forge levels
 * + permanent event changes (state.extra). Selling a power-up just drops its level and calls this.
 * The apply() functions also heal / refill on their second argument: here that goes to a throwaway object.
 */
/** power-ups you can see on the hero: power-up id -> gear layer (src/character.js GEAR_IDS) */
const GEAR_OF = { guard: 'plate', scarf: 'furscarf', thorns: 'pauldrons' };
function recomputeStats() {
  const s = baseStats();
  const scratch = { hp: 0, ep: 0 };
  for (const u of UPGRADES) for (let i = 0; i < upLevel(u.id); i++) u.apply(s, scratch);
  for (const id of state.relics || []) RELICS[id]?.apply?.(s, scratch);
  for (const [id, f] of Object.entries(FORGE)) for (let i = 0; i < (state.forge?.[id] || 0); i++) f.apply(s);
  if (state.pet === 'cat') s.crit += petStats('cat', state.petLv).crit; // PETS: Mango's Luck (+ Lucky Bell)
  if (s.halfHp) s.maxHp = Math.ceil(s.maxHp / 2); // Glass Fang relic
  s.maxHp = Math.max(8, s.maxHp + (state.extra?.maxHp || 0));
  state.stats = s;
  state.hp = Math.min(state.hp ?? s.maxHp, s.maxHp);
  state.ep = Math.min(state.ep ?? 0, s.maxEp);
  hero.setGear?.(Object.keys(GEAR_OF).filter((id) => upLevel(id) > 0).map((id) => GEAR_OF[id])); // what he owns shows on him
  return s;
}
/** a power-up's working level: the levels owned + 1 while its potion lasts (state.potions = { id: battles left }) */
const upLevel = (id) => (state.levels?.[id] || 0) + (state.potions?.[id] > 0 ? 1 : 0);
/** a potion: its power-up one level up for the next POTION_BATTLES battles; buying it again refills the count */
function drinkPotion(id) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u) return;
  if (!(state.potions[id] > 0)) u.apply({ ...state.stats }, state); // its heal / EP refill, only when it starts
  state.potions[id] = POTION_BATTLES;
  recomputeStats();
}
/** after each won battle: one battle less on every potion; empty ones are gone */
function tickPotions() {
  for (const id of Object.keys(state.potions || {})) if (--state.potions[id] <= 0) delete state.potions[id];
  recomputeStats();
  updateHud();
}
/** every way of getting a power-up goes through here, so recomputeStats() always agrees */
function gainUpgrade(u) {
  state.levels[u.id] = (state.levels[u.id] || 0) + 1;
  seen('up:' + u.id);
  u.apply({ ...state.stats }, state); // its heal / EP refill on the hero (the stats themselves are rebuilt below)
  recomputeStats();
}
/** permanent max HP changes from events and the Desert Rose */
function addMaxHp(n) {
  state.extra.maxHp += n;
  recomputeStats();
  if (n > 0) state.hp = Math.min(state.stats.maxHp, state.hp + n);
}
async function run(zone, resume = null) {
  state.zone = zone;
  state.post = null;
  if (resume) {
    Object.assign(state, {
      weapon: resume.weapon, levels: resume.levels || {}, moves: new Set((resume.moves || []).map((id) => (resume.weapon === 'bow' && BOW_OLD_MOVES[id]) || id)),
      gold: resume.gold, sellerAfter: resume.sellerAfter, relics: (resume.relics || []).filter((id) => RELICS[id]), eliteBattle: resume.eliteBattle || 0, phoenixUsed: !!resume.phoenixUsed, hp: resume.hp, ep: resume.ep, sigN: resume.sigN || 0, kills: resume.kills, wins: resume.wins,
      forge: resume.forge || {}, extra: resume.extra || { maxHp: 0 }, healBuys: resume.healBuys || 0, zoneHeal: resume.zoneHeal ?? -1, potions: resume.potions || {},
      pet: petDef(resume.pet) ? resume.pet : null, petLv: resume.petLv || {}, // PETS (+ the treats bought)
    });
    recomputeStats();
    // a save from before stats were rebuilt: keep the max HP that events had changed
    if (!resume.extra && resume.stats?.maxHp) { state.extra.maxHp = resume.stats.maxHp - state.stats.maxHp; state.hp = resume.hp; recomputeStats(); }
  } else {
    state.weapon = save.equipped.weapon; // picked on the NEW RUN screen
    // PETS: picked there too (admin: ?admin&pet=<id> forces one, pet=none none)
    const petId = ADMIN_PET ?? save.equipped.pet;
    state.pet = petDef(petId) && save.unlocked.pets.includes(petId) ? petId : null;
    state.petLv = {}; // its treats, bought in the shop (src/pets.js PET_TREATS)
    state.levels = {};
    state.forge = {};
    state.extra = { maxHp: 0 };
    state.healBuys = 0;
    state.potions = {};
    state.moves = new Set(START_MOVES[state.weapon] || START_MOVES.sword);
    state.gold = 0;
    state.relics = [];
    state.eliteBattle = 0;
    state.phoenixUsed = false;
    state.sigN = 0; // SIGNATURE: a new run starts with an empty meter (it carries over from fight to fight after that)
    state.hp = null;
    recomputeStats();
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
  pet.set(state.pet); // PETS
  renderRelics();
  state.stance = false;
  state.kStance = false; // KATANA
  state.warcry = false;
  state.streak = 0;
  showStreak(false);
  state.mode = 'battle';
  $('menu-btn').style.display = '';
  hero.dirOverride = null;
  leaveHouse();
  setHeroSteps(0);
  camToHero();
  camGoal = CAM_BATTLE;
  $('pstats').style.display = '';
  // a run goes zone after zone: clearing one carries the hero (and everything he found) into the next
  let adminStart = true;
  for (;;) {
  state.zone = zone;
  if (!resume) state.zoneHeal = state.healBuys; // milestone: clear a zone without buying a heal
  world.setupZone(zone, kit);
  [scene.fog.near, scene.fog.far] = zone.fog || [26, 50]; // zones may see further
  zone.newLand?.(Math.random() * 2 ** 32); // procedural zones: a new land every run
  scene.background.setHex(zone.theme.sky);
  scene.fog.color.setHex(zone.theme.sky);
  world.applyDaytime(); // time of day repaints sky + fog (src/daytime.js)
  const total = zone.battles + 1;
  // a run saved when zones were longer (6 battles + the boss): its boss is battle `total` now, its later fights battle 4
  if (resume && resume.battle > zone.battles) {
    const ids = resume.encounter?.ids || resume.encounter || [];
    resume = { ...resume, battle: !resume.encounter || ids.includes?.(zone.boss) ? total : zone.battles };
  }
  const first = resume ? resume.battle : ADMIN && adminStart ? Math.min(ADMIN_BATTLE, total) : 1;
  adminStart = false; // the admin battle jump only applies to the first zone
  let cleared = false;
  for (let n = first; n <= total; n++) {
    state.battle = n;
    if (resume?.post && n === resume.battle) {
      // quit on a pick / shop / event screen: that fight is already won, go back to the screen
      clearEnemies();
      hero.root.position.copy(HERO_HOME); // he's still on the house stool otherwise (setupBattle is skipped here)
      hero.root.rotation.y = 0;
      closeTravel();
      updateHud();
      playMusic(zoneMusic(zone, false));
      await afterBattle(n, zone, resume.post);
      continue;
    }
    state.encounter = resume && n === resume.battle && resume.encounter ? resume.encounter : pickEncounter(n);
    saveRun();
    setupBattle(n);
    closeTravel(); // coming from another zone: the black screen lifts on the new place
    playMusic(zoneMusic(zone, n > zone.battles)); // before the entrances: the title theme must not carry into the zone
    // after the first fight the hero walks on, and the next monsters come out ahead of him on the way
    if (n > first && zone.travel?.ready?.()) await walkOn(zone, true);
    else await enemyEntrances();
    const result = await battleLoop();
    sigEnd(); // SIGNATURE: the meter and the glow go away
    heroStatusClear(); // HERO STATUS: goo, slow and blindness end with the fight
    supportClear(); // SUPPORT: and so do Focus, Haste and Sharpen
    if (result !== 'lose') await heroToBase(); // BOW: a leap back moved his spot for this fight only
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
    state.fightHp = state.hp; // HP left at the end of the fight (before the post-fight heal), for the balance log
    tickPotions();
    save.wins = (save.wins || 0) + 1;
    if (state.eliteBattle === n) save.stats.elites++;
    save.best[zone.id] = Math.max(save.best[zone.id] || 0, n);
    saveSave(save);
    hero.celebrate(1.8);
    playJingle('victory');
    await petDig(); // PETS: Bruno's Gold
    if (n === total) {
      toast(t('toast.clear'));
      await wait(1.6);
      await payDay(n, zone); // the boss pays a big lump
      if (ZONES.some((z) => z.requires === zone.id)) await relicPick(null, false); // ...and leaves a relic (pick 1 of 3) to carry into the next zone (the last boss: the end)
      cleared = true;
      break;
    }
    toast(t('toast.victory'));
    await wait(1.0);
    await announceUnlocks(); // "New in your runs: ..."
    healHero(Math.ceil(state.stats.maxHp * state.stats.postHeal));
    await wait(1.0);
    await afterBattle(n, zone);
    playMusic(zoneMusic(zone, false));
  }
  if (!cleared) return;
  const next = await zoneCleared(zone);
  if (!next) return;
  // onward: a quick black screen where he walks out of a painting of this zone into one of the next
  await zoneTravel(zone, next);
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
const POST_ORDER = ['pay', 'relic', 'path', 'ev', 'shop', 'done'];
async function afterBattle(n, zone, p = null) {
  let from = p?.s || 'pay';
  if (!POST_ORDER.includes(from)) from = 'path'; // a screen from an older version (pick, camp): carry on from the road
  const past = (s) => POST_ORDER.indexOf(from) > POST_ORDER.indexOf(s);
  // the pay screen: gold for the fight (monsters drop nothing)
  if (from === 'pay') await payDay(n, zone, p?.rows);
  // an elite fight won: pick 1 of 3 relics
  if (from === 'relic') await relicPick(p.ids);
  else if (state.eliteBattle === n && !past('relic')) await relicPick();
  // after battles 1 and 3: pick the road to the next fight (normal, elite)
  if (n % 2 === 1 && n < zone.battles) {
    if (from === 'ev') await mysteryEvent(p.ev);
    else if (!past('path')) await choosePath(n);
  }
  // after battles 2 and 4 (the last one right before the boss): the travelling seller's shop
  if (from === 'shop') await visitSeller(p.shop || null);
  else if (n % 2 === 0 && n <= zone.battles && !past('shop')) await visitSeller();
  state.post = null;
}
/** remember which screen is open (plus what it shows) and save */
function postAt(s, extra = {}) {
  state.post = { s, ...extra };
  saveRun();
}

// ---- zone to zone: a black screen, two paintings, the hero walking from one into the other --------------
let travelEl = null;
const PAINT_W = 192, PAINT_H = 96;
function zoneTravel(from, to) {
  return new Promise((resolve) => {
    const app = $('app');
    const el = document.createElement('div');
    el.className = 'zone-travel';
    // painting scale: whole pixels, two paintings fit side by side on wide screens, one on narrow ones
    const k = Math.max(1, Math.floor(Math.min(app.clientWidth * 0.86 / PAINT_W, app.clientHeight * 0.42 / PAINT_H)));
    const gap = 12 * k;
    const pw = PAINT_W * k, ph = PAINT_H * k;
    const paint = (z) => `<div class="zt-paint" style="width:${pw}px;height:${ph}px;background-image:url(${import.meta.env.BASE_URL}ui/paintings/${z.id}.png), linear-gradient(#${(z.theme?.sky ?? 0x88bbee).toString(16).padStart(6, '0')} 60%, #${(z.theme?.grass ?? 0x6fbf5a).toString(16).padStart(6, '0')} 60%)"></div>`;
    el.innerHTML = `<div class="zt-strip">${paint(from)}${paint(to)}</div><div class="zt-hero"></div><div class="zt-name">${tx(to.name).toUpperCase()}</div>`;
    app.appendChild(el);
    travelEl = el;
    const strip = el.querySelector('.zt-strip'), heroEl = el.querySelector('.zt-hero'), nameEl = el.querySelector('.zt-name');
    strip.style.gap = gap + 'px';
    // the walking hero: his right-facing walk frames from the hero sheet
    const meta = axeFrames, hs = Math.max(1, Math.round(k * 0.7));
    const walk = meta && meta.anims && meta.anims.walk;
    const frames = walk ? walk.frames.map((n) => meta.frames[`E_${n}`]).filter(Boolean) : [];
    const stepMs = (walk && walk.ms[0]) || 80;
    if (frames.length) {
      heroEl.style.cssText = `width:${frames[0].w * hs}px;height:${frames[0].h * hs}px;background-image:url(${import.meta.env.BASE_URL}sprites/hero.png);background-size:${meta.size[0] * hs}px ${meta.size[1] * hs}px;`;
    }
    const groundY = ph * (89 / PAINT_H); // where his feet go: the paintings share a path at rows 83-92
    const total = pw * 2 + gap;
    const t0 = performance.now(), D = 2600;
    requestAnimationFrame(() => el.classList.add('show'));
    const tick = () => {
      const t = performance.now() - t0, k01 = Math.min(1, t / D);
      // he walks from the first painting's left side to the second one's right side; the view follows him
      const hx = total * (0.08 + 0.84 * k01);
      const W = app.clientWidth;
      const offX = total <= W ? (W - total) / 2 : Math.min(0, Math.max(W - total, W / 2 - hx)); // both fit: still; else pan
      const top = (app.clientHeight - ph) / 2;
      strip.style.transform = `translate(${Math.round(offX)}px, ${Math.round(top)}px)`;
      if (frames.length) {
        const f = frames[Math.floor(t / stepMs) % frames.length];
        heroEl.style.backgroundPosition = `${-f.x * hs}px ${-f.y * hs}px`;
        heroEl.style.transform = `translate(${Math.round(offX + hx - (f.w * hs) / 2)}px, ${Math.round(top + groundY - f.h * hs)}px)`;
      }
      nameEl.classList.toggle('on', k01 > 0.55);
      if (t < D) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
}
/** lift the travel screen (called once the new zone is set up behind it) */
function closeTravel() {
  const el = travelEl;
  if (!el) return;
  travelEl = null;
  el.classList.remove('show');
  setTimeout(() => el.remove(), 500);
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

const ZONE_REWARDS = { plains: 'axe', forest: 'bow', desert: 'katana', snow: 'spear' }; // the weapon each boss unlocks

function zoneCleared(zone) {
  clearRun();
  $('menu-btn').style.display = 'none';
  recordBest();
  const firstClear = !save.cleared.includes(zone.id);
  if (firstClear) save.cleared.push(zone.id);
  if (state.zoneHeal === state.healBuys) save.stats.noheal = true; // milestone: no heal bought in this zone
  const next = ZONES.find((z) => z.requires === zone.id);
  if (!next) save.runsWon = (save.runsWon || 0) + 1; // the last boss is down: the whole journey is won
  const weapon = ZONE_REWARDS[zone.id] && unlockWeapon(save, ZONE_REWARDS[zone.id]);
  const newPet = unlockPet(save, zone.id); // PETS: beating a zone's boss unlocks its pet (Plains: Mango)
  const items = newUnlocks(); // saves
  $('clear-stats').innerHTML = t('clear.stats', { zone: tx(zone.name), ko: t('ko', { n: state.kills }) });
  $('rewards').innerHTML =
    (weapon ? `<div class="reward">${ico(weapon.icon)}<span>${t('clear.unlocked', { item: weapon.name })}${weapon.ready === false ? t('soon') : ''}</span></div>` : '') +
    (newPet ? `<div class="reward">${petIcon(newPet.id)}<span>${t('toast.newPet', { pet: petName(newPet.id) })}</span></div>` : '') +
    items.map((i) => `<div class="reward">${ico(i.icon)}<span>${t('toast.newItem', { item: i.name })}</span></div>`).join('') +
    (firstClear && next ? `<div class="reward">${ico(next.icon)}<span>${t('clear.found', { zone: next.name })}${next.soon && !getZone(next.id) ? t('soon') : ''}</span></div>` : '');
  // the run goes on into the next zone once its zone file exists (Snowpeak -> The Red Rift); else it is won here
  const nextZone = next && getZone(next.id);
  const btn = $('clear-btn');
  btn.textContent = nextZone ? t('clear.onward', { zone: tx(next.name) }) : !next ? t('end.go') : t('mainMenu');
  $('zoneclear').classList.add('show');
  playMusic('title');
  return new Promise((resolve) => {
    btn.onclick = () => {
      playSfx('menu');
      if (nextZone) resolve(nextZone);
      else if (!next) { resolve(null); theEnd(zone); } // the Red Rumble is beaten: the ending
      else { resolve(null); toTitle(); }
    };
  });
}

/** THE END: he walks home out of the last zone's painting, the house is calm (src/house.js: no more rumbles once
 *  save.cleared has 'rift'), then "THE END" and the credits over it; a tap goes to the title */
async function theEnd(zone) {
  $('zoneclear').classList.remove('show');
  await zoneTravel(zone, { id: 'plains', name: t('end.home'), theme: getZone('plains')?.theme });
  toTitle();
  $('title').classList.remove('show');
  closeTravel();
  const el = document.createElement('div');
  el.className = 'the-end';
  el.innerHTML = `<h1>${t('end.title')}</h1><div class="end-credits">${t('end.credits', { n: save.runsWon || 1 })}</div><div class="end-tap">${t('end.tap')}</div>`;
  $('app').appendChild(el);
  await wait(0.6);
  el.classList.add('show');
  await new Promise((res) => setTimeout(() => { el.classList.add('ready'); el.onclick = res; }, 3000));
  playSfx('menu');
  el.classList.remove('show');
  setTimeout(() => el.remove(), 700);
  $('title').classList.add('show');
}

const moveById = (id) => allMoves().find((m) => m.id === id); // (SUPPORT moves too)

// ---------------------------------------------------------------------------
// Pay screen: monsters drop nothing; after every won fight a quick tally pays the gold
// ---------------------------------------------------------------------------
let payRedraw = null;
const PAY_HOLD = 1.6; // seconds on screen (a tap moves on sooner)
const PAY_FIGHT = 4, PAY_BOSS = 20, PAY_PERFECT_MAX = 3, PAY_INTEREST_MAX = 3; // perfects: +1 per 2; interest: +1 per 10 gold held
function rollPay(n, zone) {
  const tier = zoneTier();
  const boss = n > zone.battles;
  const fight = boss ? PAY_BOSS + 5 * tier : PAY_FIGHT + tier;
  const rows = [{ k: boss ? 'boss' : 'fight', v: fight }];
  if (!boss && state.eliteBattle === n) rows.push({ k: 'elite', v: fight }); // elites pay double
  const perf = state.perfects || 0; // PERFECT presses this fight (parries and perfect dodges count)
  if (perf >= 2) rows.push({ k: 'perfect', n: perf, v: Math.min(PAY_PERFECT_MAX, Math.floor(perf / 2)) });
  const fullInterest = Math.floor((state.gold || 0) / 10);
  const interest = Math.min(PAY_INTEREST_MAX, fullInterest);
  if (interest) rows.push({ k: 'interest', v: interest });
  if (hasRelic('purse') && fullInterest > interest) rows.push({ k: 'relic:purse', v: fullInterest - interest }); // Lucky Purse: no cap
  // Djinn Lamp relic: the EP left over is cashed in
  if (hasRelic('lamp') && state.ep > 0) { rows.push({ k: 'relic:lamp', v: state.ep * 2 }); state.ep = 0; }
  if (state.fightShiny) rows.push({ k: 'shiny', v: state.fightShiny });
  if (state.stats.forager && state.fightKills) rows.push({ k: 'up:forager', v: state.stats.forager * state.fightKills });
  if (state.fightSigGold) rows.push({ k: 'relic:goldedge', v: state.fightSigGold }); // SIGNATURE: Gold Edge
  if (hasRelic('scarab') && perf) rows.push({ k: 'relic:scarab', v: perf });
  const sub = rows.reduce((a, r) => a + r.v, 0);
  if (state.stats.treasure) rows.push({ k: 'up:treasure', v: Math.round(sub * 0.25) });
  return rows;
}
/** dev builds / ?admin: one console line per won fight, to check the balance (gold, turns, HP) */
function balanceLog(n, zone, before, rows) {
  if (!import.meta.env.DEV && !ADMIN) return;
  const fight = n > zone.battles ? 'boss' : `b${n}${state.eliteBattle === n ? ' elite' : ''}`;
  const pay = rows.map((r) => `${r.k}${r.n ? '×' + r.n : ''}+${r.v}`).join(' ');
  console.log(`[balance] ${zone.id} ${fight} | turns ${state.fightTurns || 0} | gold ${before}→${state.gold} (${pay}) | hp ${state.fightHp ?? state.hp}/${state.stats.maxHp}`);
}
function payLabel(r) {
  if (r.k.startsWith('up:')) { const u = UPGRADES.find((x) => x.id === r.k.slice(3)); return u ? `${ico(u.icon)}${u.name}` : ''; }
  if (r.k.startsWith('relic:')) { const id = r.k.slice(6); return RELICS[id] ? `${ico(relicIcon(id))}${t('relic.' + id + '.n')}` : ''; }
  return t('pay.' + r.k, { n: r.n });
}
/** rows = the saved tally when resuming (already paid then) */
function payDay(n, zone, rows = null) {
  if (!rows) {
    rows = rollPay(n, zone);
    const before = state.gold;
    state.gold += rows.reduce((a, r) => a + r.v, 0);
    balanceLog(n, zone, before, rows);
    if (n <= zone.battles) postAt('pay', { rows }); // paid: CONTINUE shows the same tally without paying twice
  }
  updateHud();
  playSfx('heal');
  return new Promise((resolve) => {
    const total = rows.reduce((a, r) => a + r.v, 0);
    payRedraw = () => {
      $('pay-box').innerHTML = `<div class="pay-title">${t('pay.title')}</div>`
        + rows.map((r, i) => `<div class="pay-row" style="animation-delay:${i * 80}ms"><span class="l">${payLabel(r)}</span><span class="v">+${r.v}</span></div>`).join('')
        + `<div class="pay-row total" style="animation-delay:${rows.length * 80}ms"><span class="l">${t('pay.total')}</span><span class="v">${ico('coin')}${total}</span></div>`;
    };
    payRedraw();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      payRedraw = null;
      $('pay').classList.remove('show');
      $('pay').onclick = null;
      resolve();
    };
    $('pay').onclick = () => { playSfx('menu'); finish(); };
    $('pay').classList.add('show');
    wait(PAY_HOLD + rows.length * 0.08).then(finish);
  });
}

// ---------------------------------------------------------------------------
// The shop: after fights 2 and 4 the travelling seller walks in and opens his stall.
// It is the only way to get stronger in a run: 4 random items + the Mystery Chest, reroll,
// and your power-ups on top (5 slots): drag one onto the shop to sell it for half its price.
// ---------------------------------------------------------------------------
const SellerMod = Object.values(import.meta.glob('./seller.js', { eager: true }))[0];
SellerMod?.loadSellerSprites?.();
let seller = null;
let shopRedraw = null;
const SHOP_ITEMS = 3; // things for sale per shop, plus the Mystery Chest
const UP_SLOTS = 5;                                   // different power-ups you can own (levels share a slot)
const RAR_WEIGHT = { common: 10, uncommon: 7, rare: 4, epic: 2 };
const HOLO = ['rare', 'epic', 'legendary']; // only these shine on the stall (common / uncommon cards stay plain)
const price = (n) => Math.max(1, Math.round(n * (1 + zoneTier() * 0.3))); // +30% per zone tier
const healPrice = () => 3 + 2 * (state.healBuys || 0); // 3, 5, 7... over the whole run
const rerollPrice = (n) => price(2 + 2 * n);           // per shop, pricier each time: 2, 4, 6, 8... (+30% per zone)
// forge: weapon upgrades, leveled, price rising per level; they use no slot
// the move upgrades are sold as forge items too (kept in state.levels, no slot);
// the Sharpened Blade / Keen Edge power-ups are replaced by the forge's Damage / Crit
const upById = (id) => UPGRADES.find((u) => u.id === id);
const slotUps = () => Object.keys(state.levels || {}).filter((id) => state.levels[id] > 0 && upById(id) && !FORGE_UPS.includes(id));
const upPrice = (u) => price(UP_PRICE[u.rarity] * (1 + 0.5 * (state.levels[u.id] || 0)));
const sellValue = (id) => Math.max(1, Math.floor((price(UP_PRICE[upById(id).rarity]) * (state.levels[id] || 1)) / 2));
// ...and only what's in the unlock pool (src/unlocks.js: the base set + what milestones unlocked)
const upFits = (u) => (!u.needs || state.moves.has(u.needs)) && (!u.zone || u.zone === state.zone?.id) && isOpen(save, 'up:' + u.id)
  && (!u.weapon || u.weapon === state.weapon) // weapon-only power-ups (the bow's Eagle Eye)
  && !(noBlock() && isBlockItem('up', u.id)); // BOW: nothing for blocking or parrying

function upOptions() {
  return UPGRADES.filter((u) => !FORGE_UPS.includes(u.id) && !NOT_SOLD.includes(u.id) && (state.levels[u.id] || 0) < u.max && upFits(u))
    .map((u) => ({ k: 'up', id: u.id, rar: u.rarity, price: upPrice(u) }));
}
function forgeOptions() {
  const out = [];
  for (const [id, f] of Object.entries(FORGE)) {
    const l = state.forge[id] || 0;
    if (l < f.max) out.push({ k: 'forge', id, rar: f.rarity, price: price(f.base + f.step * l) });
  }
  for (const u of UPGRADES) {
    const l = state.levels[u.id] || 0;
    if (FORGE_UPS.includes(u.id) && l < u.max && upFits(u)) out.push({ k: 'forge', id: u.id, rar: u.rarity, price: price(UP_PRICE[u.rarity] + 2 + 3 * l) });
  }
  return out;
}
/** PET TREATS (src/pets.js PET_TREATS): only with a pet along; leveled like the forge, run-only (state.petLv) */
function treatOptions() {
  if (!petDef(state.pet)) return [];
  const out = [];
  for (const [id, tr] of Object.entries(PET_TREATS)) {
    const l = state.petLv?.[id] || 0;
    if (l < tr.max) out.push({ k: 'pet', id, rar: tr.rarity, price: price(TREAT_PRICE.base + TREAT_PRICE.step * l) });
  }
  return out;
}
function takeWeighted(list) {
  let r = Math.random() * list.reduce((a, d) => a + RAR_WEIGHT[d.rar], 0);
  const i = list.findIndex((d) => (r -= RAR_WEIGHT[d.rar]) <= 0);
  return list.splice(i < 0 ? list.length - 1 : i, 1)[0];
}
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
/** the 3 random items: maybe a relic, often a heal, the rest power-ups (new moves and forge items are the coupons) */
function rollShopItems() {
  const out = [];
  const prem = premiumItem(); // from the Desert on: the first card is a costly epic power-up or relic
  const cards = SHOP_ITEMS - (prem ? 1 : 0);
  if (Math.random() < RELIC_CHANCE) { const r = randomRelic(prem ? [prem.id] : []); if (r) out.push({ k: 'relic', id: r, rar: 'epic', price: price(RELIC_PRICE) }); }
  if (Math.random() < 0.6) out.push({ k: 'heal', rar: 'common' });
  const pots = JEWEL.filter((id) => upById(id) && upFits(upById(id)));
  if (pots.length && Math.random() < POTION_CHANCE) out.push({ k: 'potion', id: pots[Math.floor(Math.random() * pots.length)], rar: 'common', price: price(POTION_PRICE) });
  const ups = upOptions().filter((d) => d.id !== prem?.id);
  while (out.length < cards && ups.length) out.push(takeWeighted(ups));
  if (out.length < cards && !out.some((d) => d.k === 'heal')) out.push({ k: 'heal', rar: 'common' });
  const items = [...(prem ? [prem] : []), ...shuffle(out).slice(0, cards), ...rollTickets()];
  return items;
}
/** the premium card (zone tier PREMIUM_FROM on): an epic power-up or a relic, PREMIUM_MULT times the price */
function premiumItem() {
  if (zoneTier() < PREMIUM_FROM) return null;
  const epics = upOptions().filter((d) => d.rar === 'epic');
  const r = !epics.length || Math.random() < 0.5 ? randomRelic() : null;
  if (r) return { k: 'relic', id: r, rar: 'epic', price: price(RELIC_PRICE * PREMIUM_MULT), premium: true };
  const d = epics[Math.floor(Math.random() * epics.length)];
  return d ? { ...d, price: Math.round(d.price * PREMIUM_MULT), premium: true } : null;
}
/** the 2 weapon-upgrade tickets under the cards (the forge: Damage, Crit, move upgrades; and new moves for the weapon),
 *  + with a pet along, a third one: one of its treats it can still take (treatOptions) */
const SHOP_TICKETS = 2;
function rollTickets() {
  const forge = [...forgeOptions(), ...lockedMoves().map((m) => ({ k: 'move', id: m.id, rar: MOVE_RARITY, price: price(MOVE_PRICE) }))], out = [];
  // SUPPORT: now and then one support move the hero hasn't got joins the pool (as likely as one weapon move)
  const sup = SUPPORT.filter((m) => !state.moves.has(m.id));
  if (sup.length && Math.random() < SUPPORT_TICKET) forge.push({ k: 'move', id: sup[Math.floor(Math.random() * sup.length)].id, rar: MOVE_RARITY, price: price(MOVE_PRICE) });
  while (out.length < SHOP_TICKETS && forge.length) out.push({ ...takeWeighted(forge), ticket: true });
  const treats = treatOptions(); // PETS
  if (treats.length) out.push({ ...treats[Math.floor(Math.random() * treats.length)], ticket: true });
  return out;
}
/** the chest's rarity, rolled when the shop opens: mostly common early, better later in the run and in later zones */
function rollChestRarity() {
  const score = zoneTier() + Math.max(0, (state.battle || 1) - 1) / (state.zone?.battles || 4);
  const epic = Math.min(0.4, 0.04 + 0.12 * score), rare = Math.min(0.5, 0.2 + 0.15 * score);
  const r = Math.random();
  return r < epic ? 'epic' : r < epic + rare ? 'rare' : 'common';
}
/** name / icon / rarity / one line for a shop item (follows the language); shown as merchandise on the stall */
function itemView(d) {
  const v = itemViewRaw(d);
  if (v && d.k !== 'chest' && d.k !== 'relic') Object.assign(v, merchIcon(d.k, d.id, v.icon));
  return v;
}
function itemViewRaw(d) {
  const weapon = WEAPONS.find((w) => w.id === state.weapon)?.name || '';
  if (d.k === 'up') {
    const u = upById(d.id);
    if (!u) return null;
    const l = state.levels[u.id] || 0;
    return { icon: u.icon, name: u.name, desc: u.desc(l), rar: u.rarity, lvl: l + 1 };
  }
  if (d.k === 'forge') {
    const f = FORGE[d.id];
    if (f) return { icon: f.icon, name: `${weapon}: ${t('forge.' + d.id)}`, desc: t('forge.' + d.id + '.d'), rar: f.rarity, lvl: (state.forge[d.id] || 0) + 1 };
    const u = upById(d.id);
    if (!u) return null;
    const l = state.levels[u.id] || 0;
    return { icon: u.icon, name: `${(u.needs && moveById(u.needs)?.name) || weapon}: ${u.name}`, desc: u.desc(l), rar: u.rarity, lvl: l + 1 };
  }
  if (d.k === 'move') { const m = moveById(d.id); return m && { icon: m.icon, name: m.name, desc: `${t('choice.newMove')} · ${m.desc()}`, rar: MOVE_RARITY }; }
  if (d.k === 'pet') return treatView(state.pet, d.id, (state.petLv?.[d.id] || 0) + 1); // PETS: a treat
  if (d.k === 'heal') return { icon: 'heart', name: t('shop.heal'), desc: t('shop.heal.d'), rar: 'common' };
  if (d.k === 'potion') return potionView(d.id, t('potion.lasts', { n: POTION_BATTLES }));
  if (d.k === 'relic') return RELICS[d.id] ? relicView(d.id) : null;
  if (d.k === 'chest') return { icon: 'chest', name: t('shop.chest.' + d.rar), desc: chestDesc(d.rar), rar: d.rar };
  return null;
}
/** a potion's name / bottle / effect (the next level of its power-up) + a last line (how long it lasts) */
function potionView(id, last) {
  const u = upById(id);
  return u && { icon: 'm-' + id, name: t('potion.' + id), desc: `${u.desc(state.levels[id] || 0)} · ${last}`, rar: 'common' };
}
const potionLeft = (n) => (n === 1 ? t('potion.left1') : t('potion.left', { n }));
const itemPrice = (d) => (d.k === 'heal' ? healPrice() : d.price);
function giveItem(d) {
  if (d.k === 'up' || (d.k === 'forge' && !FORGE[d.id])) gainUpgrade(upById(d.id));
  else if (d.k === 'forge') { state.forge[d.id] = (state.forge[d.id] || 0) + 1; recomputeStats(); }
  else if (d.k === 'move') state.moves.add(d.id);
  else if (d.k === 'pet') { state.petLv = { ...state.petLv, [d.id]: (state.petLv?.[d.id] || 0) + 1 }; recomputeStats(); } // PETS
  else if (d.k === 'heal') healHero(Math.ceil(state.stats.maxHp * 0.25));
  else if (d.k === 'potion') drinkPotion(d.id);
  else if (d.k === 'relic') addRelic(d.id);
}
/** the Mystery Chest: a random power-up or forge item, its rarity rolled on the chest's odds (CHEST_ODDS; rarities
 *  with nothing left to sell are skipped). Not given yet: the card turns into it */
function rollChestItem(rar) {
  const pool = [...upOptions(), ...forgeOptions()];
  const odds = Object.entries(CHEST_ODDS[rar] || CHEST_ODDS.common).filter(([r]) => pool.some((d) => d.rar === r));
  if (!odds.length) return pool.length ? takeWeighted(pool) : { k: 'heal', rar: 'common' };
  let r = Math.random() * odds.reduce((a, [, p]) => a + p, 0);
  const got = (odds.find(([, p]) => (r -= p) <= 0) || odds[odds.length - 1])[0];
  const list = pool.filter((d) => d.rar === got);
  return list[Math.floor(Math.random() * list.length)];
}
const needsSlot = (d) => d.k === 'up' && !state.levels[d.id] && slotUps().length >= UP_SLOTS;

/** saved = the open shop from the run save ({ items, rerolls }) so CONTINUE shows the same stall */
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
  const shop = saved?.items ? saved : {
    items: [...rollShopItems(), (() => { const rar = rollChestRarity(); return { k: 'chest', rar, price: price(CHEST_PRICE[rar]) }; })()],
    rerolls: 0,
  };
  const saveShop = () => postAt('shop', { shop });
  saveShop();
  await new Promise((resolve) => {
    let sel = -1; // the card whose details + BUY are open (touch)
    let lastPointer = 'mouse';
    const main = $('shop-main');
    const flash = (html) => {
      const el = $('shop-flash');
      el.innerHTML = html;
      el.classList.remove('show');
      void el.offsetWidth; // restart the fade
      el.classList.add('show');
    };
    const shake = (el) => el?.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160, easing: 'steps(3)' });
    const hideTip = () => document.querySelectorAll('#shop .shop-tip').forEach((x) => x.remove());
    /** the details box beside an element (inside host), plus a BUY button under it for touch */
    const placeTip = (host, anchor, v, onBuy = null, cost = 0) => {
      hideTip();
      const hr = host.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
      const tip = document.createElement('div');
      tip.className = 'shop-tip';
      tip.innerHTML = `<div class="nm">${v.name}${v.lvl > 1 ? ` · ${t('shop.lv', { n: v.lvl })}` : ''}</div>${v.rar ? `<span class="rar-chip ${v.rar}">${t('rarity.' + v.rar).toUpperCase()}</span>` : ''}${v.relic ? ` <span class="rar-chip relic">${t('rarity.relic').toUpperCase()}</span>${relicTags(v.relic)}` : ''}${v.premium ? ` <span class="rar-chip premium">${t('shop.premium').toUpperCase()}</span>` : ''}<div class="ds">${v.desc}</div>`;
      host.appendChild(tip);
      const GAP = 4, tw = tip.offsetWidth, th = tip.offsetHeight;
      const bl = host.clientLeft, bt = host.clientTop; // positions count from inside the panel's frame border
      const right = ar.right - hr.left + GAP, left = ar.left - hr.left - tw - GAP;
      const appR = $('app').getBoundingClientRect();
      const room = appR.right - hr.left - 4; // it may hang out of the panel, never off the game screen
      if (right + tw <= room) { tip.style.left = right - bl + 'px'; tip.style.top = Math.round(ar.top - hr.top - bt) + 'px'; }
      else if (left + hr.left >= appR.left + 4) { tip.style.left = left - bl + 'px'; tip.style.top = Math.round(ar.top - hr.top - bt) + 'px'; }
      else { // no room either side: just above the card
        tip.style.left = Math.round(Math.min(Math.max(appR.left + 4 - hr.left, ar.left - hr.left + ar.width / 2 - tw / 2), appR.right - hr.left - tw - 4) - bl) + 'px';
        tip.style.top = Math.round(ar.top - hr.top - th - 26 - bt) + 'px'; // above its price tag
      }
    };
    const cardAt = (i) => $('shop-items').querySelector(`.shop-item[data-i="${i}"]`);
    const showTip = (i) => {
      const d = shop.items[i], v = d && !d.sold && itemView(d), card = cardAt(i);
      if (v && card) placeTip(main, card, d.premium ? { ...v, premium: true } : v);
    };
    const buy = (i) => {
      const d = shop.items[i];
      if (!d || d.sold) return;
      const cost = itemPrice(d);
      if (state.gold < cost) { playSfx('menu'); shake(cardAt(i)); flash(t('shop.poor')); return; }
      if (d.k !== 'chest' && needsSlot(d)) { playSfx('menu'); shake(cardAt(i)); flash(t('shop.full')); return; }
      state.gold -= cost;
      sel = -1;
      if (d.k === 'chest') {
        // the chest card turns into what was inside; it goes to Yours if there's room, otherwise it waits here (free)
        const got = rollChestItem(d.rar), v = itemView(got);
        Object.assign(d, got, { price: 0, chestSlot: true });
        flash(`${ico(v.icon)}${v.name}!`);
        if (needsSlot(d)) { flash(`${ico(v.icon)}${v.name}! ${t('shop.full')}`); saveShop(); playJingle('levelup'); updateHud(); render(); return; }
      }
      d.sold = true;
      if (d.k === 'heal') state.healBuys = (state.healBuys || 0) + 1;
      giveItem(d);
      saveShop();
      playJingle('levelup');
      hero.setExpression('happy', 0.8);
      updateHud();
      render();
    };
    const sell = (id) => {
      const value = sellValue(id);
      delete state.levels[id];
      recomputeStats(); // its effect goes with it
      state.gold += value;
      saveShop();
      playSfx('heal');
      updateHud();
      flash(t('shop.sold', { n: `${ico('coin')}${value}` }));
    };
    // drag a card from the stall onto Yours to buy it; a plain tap / click selects it (BUY tab under it)
    const dragBuy = (ev, i, el) => {
      const x0 = ev.clientX, y0 = ev.clientY, d = shop.items[i], v = itemView(d);
      const ownPanel = $('shop-own-panel');
      let ghost = null;
      const over = (e) => { const r = ownPanel.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };
      const move = (e) => {
        if (!ghost && Math.hypot(e.clientX - x0, e.clientY - y0) < 8) return;
        if (!ghost) {
          hideTip();
          ghost = document.createElement('div');
          ghost.className = 'shop-ghost big';
          ghost.innerHTML = ico(v.icon);
          document.body.appendChild(ghost);
          el.classList.add('lift');
        }
        ghost.style.left = e.clientX + 'px';
        ghost.style.top = e.clientY + 'px';
        ownPanel.classList.toggle('drop', over(e));
      };
      const up = (e) => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        ownPanel.classList.remove('drop');
        if (!ghost) return; // a plain tap: the click handler selects it
        dragged = true;
        ghost.remove();
        el.classList.remove('lift');
        if (e.type === 'pointerup' && over(e)) buy(i);
        else render();
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    };
    let dragged = false; // the click right after a drag is not a tap
    // drag one of yours onto the shop panel to sell it; a plain tap shows what it is
    const dragOwn = (ev, id, el) => {
      ev.preventDefault();
      ev.stopPropagation();
      const x0 = ev.clientX, y0 = ev.clientY, u = upById(id), value = sellValue(id);
      let ghost = null;
      const over = (e) => { const r = main.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };
      const move = (e) => {
        if (!ghost && Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return;
        if (!ghost) {
          hideTip();
          sel = -1;
          ghost = document.createElement('div');
          ghost.className = 'shop-ghost';
          ghost.innerHTML = ico(u.icon);
          document.body.appendChild(ghost);
          el.classList.add('lift');
          $('shop-sellbar').innerHTML = t('shop.sellFor', { n: `${ico('coin')}${value}` });
        }
        ghost.style.left = e.clientX + 'px';
        ghost.style.top = e.clientY + 'px';
        main.classList.toggle('drop', over(e));
      };
      const up = (e) => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        main.classList.remove('drop');
        if (!ghost) {
          if (e.type === 'pointerup') placeTip($('shop-own-panel'), el, { icon: u.icon, name: u.name, desc: u.desc((state.levels[id] || 1) - 1), rar: u.rarity, lvl: state.levels[id] });
          return;
        }
        ghost.remove();
        el.classList.remove('lift');
        if (e.type === 'pointerup' && over(e)) sell(id);
        render();
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    };
    const render = () => {
      const focusI = document.activeElement?.closest?.('#shop-items .shop-item')?.dataset.i;
      hideTip();
      $('shop-gold').innerHTML = `${ico('coin')}${state.gold}`;
      const owned = slotUps();
      $('shop-owned').innerHTML = Array.from({ length: Math.max(UP_SLOTS, owned.length) }, (_, i) => {
        const id = owned[i], u = id && upById(id);
        return u ? `<div class="shop-own" data-id="${id}">${ico(merchIcon('up', id, u.icon).icon)}${state.levels[id] > 1 ? `<b>${state.levels[id]}</b>` : ''}</div>` : '<div class="shop-own empty"></div>';
      }).join('');
      // the rest of what you carry (not sellable): weapon upgrades, moves you found, relics
      const extras = [];
      const weapon = WEAPONS.find((w) => w.id === state.weapon)?.name || '';
      for (const [id, l] of Object.entries(state.forge || {})) if (l > 0 && FORGE[id]) extras.push({ icon: FORGE[id].icon, lvl: l, name: `${weapon}: ${t('forge.' + id)}`, desc: t('forge.' + id + '.d'), rar: FORGE[id].rarity });
      for (const id of FORGE_UPS) { const l = state.levels[id] || 0, u = upById(id); if (l > 0 && u) extras.push({ icon: u.icon, lvl: l, name: u.name, desc: u.desc(l - 1), rar: u.rarity }); }
      for (const id of Object.keys(PET_TREATS)) { const l = state.petLv?.[id] || 0, v = l > 0 && treatView(state.pet, id, l, true); if (v) extras.push(v); } // PETS
      for (const m of allMoves()) if (state.moves.has(m.id) && !(START_MOVES[state.weapon] || START_MOVES.sword).includes(m.id)) extras.push({ icon: m.icon, name: m.name, desc: m.desc(), rar: MOVE_RARITY });
      for (const id of state.relics || []) extras.push(relicView(id));
      for (const [id, n] of Object.entries(state.potions || {})) { const v = potionView(id, potionLeft(n)); if (v) extras.push({ ...v, left: n }); }
      $('shop-extras').innerHTML = extras.map((x, i) => `<div class="shop-extra" data-x="${i}">${ico(x.icon)}${x.left ? `<b>${x.left}</b>` : x.lvl > 1 ? `<b>${x.lvl}</b>` : ''}</div>`).join('');
      $('shop-extras').style.display = extras.length ? '' : 'none';
      $('shop-extras').querySelectorAll('.shop-extra').forEach((el) => {
        const x = extras[+el.dataset.x];
        el.onpointerenter = (ev) => { if (ev.pointerType === 'mouse') placeTip($('shop-own-panel'), el, x); };
        el.onpointerleave = (ev) => { if (ev.pointerType === 'mouse') hideTip(); };
        el.onclick = (ev) => { ev.stopPropagation(); placeTip($('shop-own-panel'), el, x); };
      });
      $('shop-items').innerHTML = shop.items.map((d, i) => {
        const v = itemView(d);
        if (!v) return '';
        const cost = itemPrice(d);
        const cls = `${i === sel ? ' sel' : ''}${d.sold ? ' sold' : state.gold < cost ? ' poor' : ''}${d.k === 'chest' || d.chestSlot ? ' chest' : ''}${d.k === 'chest' ? ' chesttile' : ''}${d.ticket ? ' ticket' : ''}${d.premium ? ' premium' : ''}${HOLO.includes(v.rar) ? ' r-' + v.rar : ''}`; // rare+ items (chests too) get a holographic shine
        // coupons (weapon upgrades): a plain half-width card with the price on top like the others; details in the tooltip
        return `<div class="shop-slot${cls}"><button class="shop-item" data-i="${i}">${d.ticket ? (d.k === 'pet' ? petIcon(state.pet, false, 'tk-pet') : `<i class="pi pi-w-${state.weapon || 'sword'} tk-wpn"></i>`) : ''}${d.ticket && v.badge ? `<span class="tk-scroll">${ico(v.icon)}<i class="pi pi-${v.badge} mbadge"></i></span>` : ico(v.icon)}${v.badge && !d.ticket ? `<i class="pi pi-${v.badge} mbadge"></i>` : ''}<span class="price">${ico('coin')}${cost}</span>${HOLO.includes(v.rar) && !d.sold ? holoFx(i) : ''}</button>${d.sold ? '' : shopFx(v.icon, d.k === 'chest' ? d.rar : '', i)}`
          + (i === sel ? `<button class="shop-buy" data-buy="${i}">${t('shop.buy')}</button>` : '') + '</div>';
      }).map((html, i, all) => {
        // the coupons go together, side by side, under the first card
        const tk = shop.items.map((d, j) => (d.ticket ? j : -1)).filter((j) => j >= 0);
        if (!tk.includes(i)) return html;
        return i === tk[0] ? `<div class="shop-coupons${tk.length > 2 ? ' wide' : ''}">${tk.map((j) => all[j]).join('')}</div>` : '';
      }).join('');
      const rp = rerollPrice(shop.rerolls);
      $('shop-reroll').classList.toggle('poor', state.gold < rp);
      $('shop-reroll').innerHTML = `${t('shop.reroll')}<span class="cost">${ico('coin')}${rp}</span>`;
      $('shop-leave').innerHTML = t('shop.leave');
      $('shop-items').querySelectorAll('.shop-buy').forEach((b) => { b.onclick = (ev) => { ev.stopPropagation(); buy(+b.dataset.buy); }; });
      $('shop-items').querySelectorAll('.shop-item').forEach((b) => {
        const i = +b.dataset.i;
        b.onpointerenter = (ev) => { if (ev.pointerType === 'mouse' && sel < 0) showTip(i); };
        b.onpointerleave = (ev) => { if (ev.pointerType === 'mouse' && sel < 0) hideTip(); };
        b.onfocus = () => { if (sel < 0) showTip(i); }; // arrow keys (src/keynav.js)
        b.onpointerdown = (ev) => { lastPointer = ev.pointerType; dragged = false; if (!shop.items[i].sold) dragBuy(ev, i, b); };
        b.onclick = (ev) => {
          ev.stopPropagation();
          if (dragged) { dragged = false; return; }
          // a tap / click picks the card: it lifts and the BUY tab slides out under it (Enter on a picked card buys)
          if (ev.detail === 0 && sel === i) return buy(i);
          playSfx('menu');
          sel = sel === i ? -1 : i;
          render();
          if (ev.detail === 0) cardAt(i)?.focus({ preventScroll: true });
        };
      });
      $('shop-owned').querySelectorAll('.shop-own[data-id]').forEach((el) => {
        const id = el.dataset.id, u = upById(id);
        el.onpointerdown = (ev) => dragOwn(ev, id, el);
        el.onclick = (ev) => ev.stopPropagation();
        el.onpointerenter = (ev) => { if (ev.pointerType === 'mouse' && !document.querySelector('.shop-ghost')) placeTip($('shop-own-panel'), el, { icon: u.icon, name: u.name, desc: u.desc((state.levels[id] || 1) - 1), rar: u.rarity, lvl: state.levels[id] }); };
        el.onpointerleave = (ev) => { if (ev.pointerType === 'mouse' && sel < 0) hideTip(); };
      });
      if (focusI != null && !shop.items[focusI]?.sold) cardAt(focusI)?.focus({ preventScroll: true });
      if (sel >= 0) showTip(sel);
    };
    $('shop-reroll').onclick = (ev) => {
      ev.stopPropagation();
      const rp = rerollPrice(shop.rerolls);
      if (state.gold < rp) { playSfx('menu'); shake($('shop-reroll')); flash(t('shop.poor')); return; }
      state.gold -= rp;
      shop.rerolls++;
      shop.items = [...rollShopItems(), ...shop.items.filter((d) => d.k === 'chest' || d.chestSlot)]; // new cards and tickets; the chest (or what came out of it) stays
      sel = -1;
      playSfx('menu');
      saveShop();
      updateHud();
      render();
      // the new cards are dealt in one by one: they spin in from above and land with a little bounce
      $('shop-items').querySelectorAll('.shop-slot:not(.chest)').forEach((el, k) => {
        el.style.animationDelay = `${k * 110}ms`;
        el.classList.add('deal');
        setTimeout(() => playSfx('menu'), k * 110 + 160);
        el.addEventListener('animationend', () => { el.classList.remove('deal'); el.style.animationDelay = ''; }, { once: true });
      });
    };
    $('shop-leave').onclick = (ev) => {
      ev.stopPropagation();
      playSfx('menu');
      shopRedraw = null;
      hideTip();
      $('shop').onclick = null;
      $('shop').classList.remove('show');
      resolve();
    };
    // a tap anywhere else closes the details
    $('shop').onclick = () => { if (sel >= 0) { sel = -1; render(); } else hideTip(); };
    render();
    shopRedraw = render;
    $('shop').classList.add('show');
  });
  state.heroFacing = null;
  if (seller) {
    const s0 = seller;
    s0.greet?.();
    await wait(0.4);
    // he walks off; the hero waits until he is completely off the screen (any screen shape) before moving on
    await s0.walkTo(new THREE.Vector3(18, 0, 1.6), 4.5); // brisk: just past the edge of a wide screen
    s0.dispose ? s0.dispose() : scene.remove(s0.root);
    if (seller === s0) seller = null;
  }
}

// ---------------------------------------------------------------------------
// Relics: rare rule-changers, sold now and then in the shop
// ---------------------------------------------------------------------------
function showRiddle(list) {
  const el = $('riddle');
  if (!el) return;
  if (list && noBlock()) list = list.map(() => 'dodge'); // BOW: every answer is a dodge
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
/** what's on Miro, after gold and streak in the status row: poison, burn, goo and slow with their turns left */
function renderHeroStatus() {
  const el = $('hstatus');
  if (!el) return;
  let html = '';
  if (state.heroPoison > 0) html += `<span class="poison">${ico('poison')}${state.heroPoison}</span>`;
  if (state.heroBurn > 0) html += `<span class="burn">${ico('burn')}${state.heroBurn}</span>`;
  if (state.heroSticky > 0) html += `<span class="sticky" title="${t('st.sticky')}">${ico('gel')}${state.heroSticky}</span>`; // HERO STATUS
  if (state.heroSlow > 0) html += `<span class="slow" title="${t('st.slow')}">${ico('cold')}${state.heroSlow}</span>`;
  if (state.heroBlind > 0) html += `<span class="blind" title="${t('st.blind')}">${ico('owl-eyes')}${state.heroBlind}</span>`;
  // SUPPORT: his buffs, with his turns left
  const b = state.buff || {};
  if (b.focus > 0) html += `<span class="buff" title="${t('st.focus')}">${ico('focus')}${b.focus}</span>`;
  if (b.haste > 0 || state.hasteNow) html += `<span class="buff" title="${t('st.haste')}">${ico('adrenaline')}${b.haste || 1}</span>`;
  if (b.sharpen > 0) html += `<span class="buff" title="${t('st.sharpen', { n: SHARPEN_ATK })}">${ico('sharp')}${b.sharpen}</span>`;
  $('app').classList.toggle('blind', state.heroBlind > 0 && state.mode === 'battle'); // the dark vignette
  if (el.innerHTML !== html) el.innerHTML = html;
}
/** the heart and bolt next to the bars: 10x10 pixel art, drawn once into the icons' backgrounds */
const STAT_ICONS = {
  'hp-ico': { rows: ['.###..###.', '#hhr##rrr#', '#hrrrrrrr#', '#rrrrrrrr#', '#rrrrrrrr#', '#rrrrrrrr#', '.#rrrrrr#.', '..#rrrr#..', '...#rr#...', '....##....'],
    cols: { '#': '#000', r: '#c8463a', h: '#f08a6e' } },
  'ep-ico': { rows: ['..........', '......hbb.', '.....hbb..', '....hbb...', '...hbbbbb.', '......bb..', '.....bb...', '....bb....', '....b.....', '..........'],
    cols: { '#': '#000', b: '#4f8fd0', h: '#a6d8f5' }, outline: true },
};
function statIcons() {
  if (statIcons.done) return;
  statIcons.done = true;
  for (const [id, { rows, cols, outline }] of Object.entries(STAT_ICONS)) {
    const c = document.createElement('canvas'); c.width = c.height = 10;
    const g = c.getContext('2d');
    const at = (x, y) => (rows[y] || '')[x] || '.';
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      let col = ch !== '.' ? cols[ch] : null;
      // outline: an empty pixel next to a filled one turns black
      if (!col && outline && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) !== '.')) col = '#000';
      if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }));
    const el = $(id);
    if (el) el.style.backgroundImage = `url(${c.toDataURL()})`;
  }
}
function setWeather(kind) {
  state.weather = kind || null;
  const el = $('weather');
  if (el) el.className = 'weather' + (kind ? ' ' + kind : '');
}
function hasRelic(id) { return !!state.relics && state.relics.includes(id); }
/** a relic you don't have yet; ones that share a tag with your relics come up more often, so builds come together */
function randomRelic(skip = []) {
  const left = Object.keys(RELICS).filter((id) => !hasRelic(id) && !skip.includes(id) && isOpen(save, 'relic:' + id) // the unlock pool
    && !(noBlock() && isBlockItem('relic', id))); // BOW: no parry relics
  if (!left.length) return null;
  const mine = (state.relics || []).flatMap((id) => RELICS[id]?.tags || []);
  const weight = (id) => 1 + 2 * RELICS[id].tags.filter((g) => mine.includes(g)).length;
  let r = Math.random() * left.reduce((a, id) => a + weight(id), 0);
  for (const id of left) if ((r -= weight(id)) <= 0) return id;
  return left[left.length - 1];
}
/** how a relic shows up in the shop / tooltips (relic = its id, for the tag chips) */
const relicView = (id) => ({ icon: relicIcon(id), name: t('relic.' + id + '.n'), desc: t('relic.' + id + '.d'), rar: 'epic', relic: id });
/** after an elite fight or a boss: pick 1 of 3 relics. ids = the saved offer when resuming; keep = save the screen */
function relicPick(ids = null, keep = true) {
  if (!ids) { ids = []; for (let i = 0; i < 3; i++) { const id = randomRelic(ids); if (id) ids.push(id); } }
  ids = ids.filter((id) => RELICS[id] && !hasRelic(id) && !(noBlock() && isBlockItem('relic', id)));
  if (!ids.length) return Promise.resolve();
  if (keep) postAt('relic', { ids });
  playJingle('levelup');
  return new Promise((resolve) => {
    relicRedraw = () => {
      $('relic-list').innerHTML = ids.map((id) => `<button class="relic-card" data-id="${id}"><span class="big">${ico(relicIcon(id))}</span>
        <span class="txt"><span class="nm">${t('relic.' + id + '.n')}</span><span class="chips">${relicTags(id)}</span><span class="ds">${t('relic.' + id + '.d')}</span></span></button>`).join('');
      $('relic-list').querySelectorAll('.relic-card').forEach((b) => {
        b.onclick = () => {
          playSfx('menu');
          relicRedraw = null;
          $('relic').classList.remove('show');
          addRelic(b.dataset.id);
          toast(`${ico(relicIcon(b.dataset.id))} ${t('relic.' + b.dataset.id + '.n')}`);
          if (keep) postAt('path'); // taken: CONTINUE goes on to what comes next
          resolve();
        };
      });
    };
    relicRedraw();
    $('relic').classList.add('show');
  });
}
function addRelic(id) {
  if (!id || hasRelic(id)) return;
  state.relics.push(id);
  seen('relic:' + id);
  RELICS[id].apply?.({ ...state.stats }, state); // its heal on the hero; the stats are rebuilt (recomputeStats)
  recomputeStats();
  renderRelics();
  updateHud();
}
/** small squares under the stats; tap one to read it */
function renderRelics() {
  const box = $('relics');
  if (!box) return; // relics show in the run status panel (tap the hero)
  box.innerHTML = (state.relics || []).map((id) => `<button class="relic-chip" data-id="${id}">${ico(relicIcon(id))}</button>`).join('');
  box.querySelectorAll('.relic-chip').forEach((b) => {
    b.onclick = () => { playSfx('menu'); toast(`${t('relic.' + b.dataset.id + '.n')}<small>${t('relic.' + b.dataset.id + '.d')}</small>`); b.blur(); };
  });
}
let relicRedraw = null, pathRedraw = null, eventRedraw = null;

// ---------------------------------------------------------------------------
// Paths: after battles 1 and 3 pick a road: normal or elite (tougher, double pay)
// ---------------------------------------------------------------------------
const PATHS = {
  normal: { icon: 'route-battle', cls: '', reward: 'coin' },
  elite: { icon: 'path-elite', cls: 'elite', reward: 'coin' },
  // (no mystery road: every reward and every heal comes from the shop)
};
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
function choosePath(n) {
  const opts = Object.keys(PATHS); // always the same two roads: the usual fight or a tough one for double pay
  postAt('path');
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
          else if (k === 'normal') postAt('done');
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
// Snowpeak events
const SNOW_EVENTS = {
  hotspring: () => showEvent('hotspring', 'spring', [
    { key: 'spring.soak', icon: 'heart', cost: `+60%${ico('heart')}`, run: () => { healHero(Math.ceil(state.stats.maxHp * 0.6)); return null; } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  frozen: () => showEvent('frozen', 'frozenev', [
    { key: 'frozenev.thaw', icon: 'heart', cost: `-8${ico('heart')}`, ok: () => state.hp > 8, run: () => {
      state.hp -= 8;
      state.gold += 25;
      playSfx('heal');
      return t('frozenev.got', { n: 25 });
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  monastery: () => showEvent('monastery', 'monk', [
    { key: 'monk.meditate', icon: 'coin', cost: `-8${ico('coin')}`, ok: () => state.gold >= 8, run: () => {
      state.gold -= 8;
      healHero(state.stats.maxHp);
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
      state.eliteBattle = state.battle + 1; // the noise draws something big (it pays double, like any elite)
      return t('oasis.bathed');
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  ruins: () => showEvent('ruins', 'ruins', [
    { key: 'ruins.dig', icon: 'star', run: () => {
      if (Math.random() < 0.6) { state.gold += 25; playSfx('heal'); return t('ruins.found', { n: 25 }); }
      const d = Math.min(5, state.hp - 1);
      if (d > 0) damageHero(d);
      return t('ruins.ambush', { n: Math.max(0, d) });
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  caravan: () => showEvent('caravan', 'caravan', [
    { key: 'caravan.buy', icon: 'heart', cost: `-5${ico('heart')}`, ok: () => state.hp > 5, run: () => {
      state.hp -= 5;
      state.gold += 20;
      playSfx('heal');
      return t('caravan.got', { n: 20 });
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
      addMaxHp(-3);
      return t('fairy.curse');
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  // the hermit trades a bit of your strength (max HP) for a pouch of gold
  hermit: () => showEvent('hermit', 'hermit', [
    { key: 'hermit.trade', icon: 'heart', cost: `-4${ico('heart')}`, ok: () => state.stats.maxHp > 12, run: () => {
      addMaxHp(-4);
      state.gold += 30;
      playSfx('heal');
      return t('hermit.got', { n: 30 });
    } },
    { key: 'ev.leave', icon: 'back', leave: true },
  ]),
  deer: () => showEvent('deer', 'deer', [
    { key: 'deer.help', icon: 'coin', cost: `-10${ico('coin')}`, ok: () => state.gold >= 10, run: () => {
      state.gold -= 10;
      addMaxHp(4);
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
    // blood for gold, or gold for health
    return showEvent('shrine', 'shrine', [
      { key: 'shrine.blood', icon: 'heart', cost: `-6${ico('heart')}`, ok: () => state.hp > 6, run: () => { state.hp -= 6; state.gold += 20; playSfx('heal'); return t('shrine.coins', { n: 20 }); } },
      { key: 'shrine.gold', icon: 'coin', cost: `-10${ico('coin')}`, ok: () => state.gold >= 10, run: () => {
        state.gold -= 10;
        const n = Math.ceil(state.stats.maxHp * 0.5);
        healHero(n);
        playJingle('levelup');
        return t('shrine.healed', { n });
      } },
      { key: 'ev.leave', icon: 'back', leave: true },
    ]);
  }
  if (ev === 'traveller') {
    return showEvent('traveller', 'trav', [
      { key: 'trav.give', icon: 'coin', cost: `-12${ico('coin')}`, ok: () => state.gold >= 12, run: () => {
        state.gold -= 12;
        healHero(state.stats.maxHp);
        playJingle('levelup');
        return t('trav.heal');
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
  // shiny: its ability, then how many rounds before it runs away (a mirage copy shows the real one's)
  const sh = e.mirrorOf || e;
  if (sh.shiny) {
    const left = Math.max(1, SHINY_FLEE_ROUNDS - (sh.shinyRounds || 0));
    out.push([SHINY_ICON[sh.shiny], t('ei.' + SHINY_NAME[sh.shiny]), t('ei.' + SHINY_NAME[sh.shiny] + '.d')]);
    out.push(['star', t('ei.flee', { n: left }), t('ei.flee.d'), left]);
  }
  if (e.iced) out.push(['frozen', t('ei.ice'), t('ei.ice.d')]);
  if (e.armor > 0) out.push(['block', t('ei.armor', { n: e.armor }), t('ei.armor.d', { n: e.armor }), e.armor]);
  if (e.high) out.push(['feather', t('ei.fly'), t('ei.fly.d')]);
  if (e.def?.elusive) out.push(['reflex', t('ei.elusive'), t('ei.elusive.d')]);
  if (e.def?.prickly) out.push(['thorns', t('ei.prickly'), t('ei.prickly.d')]);
  if (guarded(e)) out.push(['block', t('ei.guarded'), t('ei.guarded.d', { enemy: tx(e.guardedBy.name) })]);
  if (e.vengeful && e.alive) out.push(['fire', t('ei.vengeful'), t('ei.vengeful.d')]);
  // ENEMY PASSIVES: what it always does, then who it covers / is covered by
  for (const p of passivesOf(e)) out.push([PASSIVE_ICON[p], t('ps.' + p), t('ps.' + p + '.d'), p === 'grows' ? e.grown || 0 : 0]);
  if (e.def?.stepUp && !e.decoy) out.push(['guard', t('ps.stepper'), t('ps.stepper.d')]);
  if (e.def?.splitInto && !e.decoy) out.push(['sap', t('ps.splits'), t('ps.splits.d')]); // (a drop: it falls apart into Little Dewdrops)
  if (covered(e)) out.push(['guard', t('ps.covered'), t('ps.covered.d', { enemy: tx(e.protectedBy.name) }), 0, true]);
  if (e.trait) out.push([TRAIT_ICON[e.trait], t('ei.' + e.trait), t('ei.' + e.trait + '.d')]);
  else if (e.def?.quick) out.push(['feet', t('ei.swift'), t('ei.quick.d')]);
  // what's on it right now (purple)
  if (e.charging) out.push(['warn', t('ei.charging'), t('ei.charging.d'), 0, true]);
  if (e.burnTurns > 0) out.push(['burn', t('ei.burn'), t('ei.burn.d', { n: e.burnDmg || 1 }), e.burnTurns, true]);
  if (e.stunTurns > 0) out.push(['star', t('ei.stun'), t('ei.stun.d'), e.stunTurns, true]); // SIGNATURE
  if (e.poisonTurns > 0) out.push(['poison', t('ei.poison'), t('ei.poison.d', { n: e.poisonDmg || 1 }), e.poisonTurns, true]); // SIGNATURE
  if (e.frozenTurns > 0) out.push(['cold', t('ei.frozen'), t('ei.frozen.d'), 0, true]);
  if (e.weakNext) out.push(['down', t('ei.weak'), t('ei.weak.d'), 0, true]);
  if (e.pinTurns > 0) out.push(['lock', t('ei.pinned'), t('ei.pinned.d'), e.pinTurns, true]); // BOW
  if (e.hiding) out.push(['lock', t('ei.hiding'), t('ei.hiding.d', { enemy: tx(e.hiding.name) }), 0, true]); // HIDE
  if (e.linkedTo?.alive) out.push(['relic-lantern', t('ei.linked'), t('ei.linked.d', { enemy: tx(e.linkedTo.name) }), 0, true]); // LANTERN LINK
  if (e.lureTo?.alive) out.push(['mirage-step', t('ei.lure'), t('ei.lure.d', { enemy: tx(e.lureTo.name) }), 0, true]); // WILL-O'-LURE
  if (e.acorn) out.push(['relic-acorn', t('ei.acorn'), t('ei.acorn.d'), 0, true]); // Acorn Toss (Stumpkin): +1 armour
  if (e.rush > 0) out.push(['swift', t('ei.rush'), t('ei.rush.d'), e.rush, true]); // Sugar Rush
  if (e.rage === 'ready') out.push(['fire', t('ei.rage'), t('ei.rage.d'), 0, true]); // LOW-HP RAGE
  if (e.intimTurns > 0) out.push(['skull', t('ei.intim'), t('ei.intim.d'), e.intimTurns, true]); // SUPPORT: Intimidate
  if (e.sandNext) out.push(['cloak', t('ei.sand'), t('ei.sand.d'), 0, true]); // SUPPORT: Sand Toss
  // DISTANCE (bow and spear runs): how far it is, and whether it rushes in
  if (hasDist(e)) out.push(['target', t('ei.dist', { n: e.dist }), t(e.dist ? 'ei.dist.far' : noBlock() ? 'ei.dist.close.bow' : 'ei.dist.close'), e.dist, true]);
  if (hasDist(e) && e.def?.fast) out.push(['feet', t('ei.fast'), t('ei.fast.d')]);
  if (hasDist(e) && e.braced) out.push(['lock', t('ei.steady'), t('ei.steady.d'), 0, true]);
  return out;
}
/** tap a monster on your turn: close-up + what it is */
function showEnemyInfo(e) {
  const box = $('runinfo-box');
  $('runinfo-zone').textContent = '';
  const hidden = e.hideBar || state.weather === 'blizzard';
  const list = hidden ? [] : enemyTraits(e);
  const pct = Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100));
  // ◀ ▶ step through every monster, left to right as they stand
  const all = alive().slice().sort((a, b) => a.home.x - b.home.x);
  const at = all.indexOf(e);
  const nav = all.length > 1;
  box.innerHTML = `<div class="ehead">${nav ? `<button class="enav" id="enav-prev">${ico('back')}</button>` : ''}<div class="ename${e.trait && !hidden ? ' elite' : ''}${e.shinyLook && !hidden ? ' shiny' : ''}">${hidden ? '???' : `${e.shinyLook ? ico('star') : ''}${tx(e.name)}`}</div>${nav ? `<button class="enav next" id="enav-next">${ico('back')}</button>` : ''}</div>
    <div class="ehp${hidden ? ' hidden' : ''}"><i class="pi pi-heart badge"></i><div class="fill" style="width:${hidden ? 100 : pct}%"></div><span class="num">${hidden ? '??' : `${Math.max(0, Math.ceil(e.hp))}/${e.maxHp}`}</span></div>
    ${list.length ? `<div class="row">${list.map((x, i) => `<button class="slot${x[4] ? ' bad' : ''}" data-i="${i}">${ico(x[0])}${x[3] ? `<b>${x[3]}</b>` : ''}</button>`).join('')}</div>` : ''}
    <div class="desc" id="runinfo-desc"></div>`; // no back button here: a tap outside (or Esc) closes it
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
  if (nav) {
    const go = (d) => (ev) => { ev.stopPropagation(); playSfx('menu'); showEnemyInfo(all[(at + d + all.length) % all.length]); };
    $('enav-prev').onclick = go(-1);
    $('enav-next').onclick = go(1);
  }
  box.onclick = (ev) => ev.stopPropagation();
  $('runinfo').classList.add('show', 'enemy');
  $('cmd-panel').classList.remove('show');
  setTargets(e);
  camGoal = enemyCam(e);
}
/** PETS: tap the pet on your turn: close-up + its attack and ability, in the monster panel's look */
function petCam() {
  const c = pet.root.position.clone();
  const fly = Math.max(0, pet.body.position.y - 0.3); // Talon hovers above his spot
  const side = isLandscape() ? 1.1 : 0, up = isLandscape() ? 0 : -0.5;
  const look = c.clone().add(new THREE.Vector3(side, fly + up + 0.4, 0));
  return { pos: look.clone().add(new THREE.Vector3(0.5, 1.6, 4.6)), look };
}
function showPetInfo() {
  if (!pet.def) return;
  const L = petLines(state.pet, state.petLv); // its numbers with the treats bought
  const box = $('runinfo-box');
  $('runinfo-zone').textContent = '';
  const items = [['feet', t('pet.info.atk'), L.attack], [pet.def.icon, t('pet.info.ab'), L.ability]];
  // the treats bought for it (x[3]: the level)
  for (const id of Object.keys(PET_TREATS)) {
    const l = state.petLv?.[id] || 0, v = l > 0 && treatView(state.pet, id, l, true);
    if (v) items.push([v.icon, v.name, v.desc, l]);
  }
  box.innerHTML = `<div class="ehead"><div class="ename">${petIcon(state.pet)}${petName(state.pet)}</div></div>
    <div class="row">${items.map((x, i) => `<button class="slot" data-i="${i}">${ico(x[0])}${x[3] > 1 ? `<b>${x[3]}</b>` : ''}</button>`).join('')}</div>
    <div class="desc" id="runinfo-desc"></div>`;
  const desc = $('runinfo-desc');
  const show = (x) => { desc.innerHTML = `${ico(x[0])}<div class="txt"><div class="nm">${x[1]}${x[3] ? ` · ${t('shop.lv', { n: x[3] })}` : ''}</div><div class="ds">${x[2]}</div></div>`; };
  box.querySelectorAll('.slot').forEach((b) => {
    const x = items[+b.dataset.i];
    b.onmouseenter = b.onfocus = () => { box.querySelectorAll('.slot.sel').forEach((y) => y.classList.remove('sel')); b.classList.add('sel'); show(x); };
    b.onclick = (ev) => { ev.stopPropagation(); b.onfocus(); };
  });
  show(items[0]);
  box.querySelector('.slot').classList.add('sel');
  box.onclick = (ev) => ev.stopPropagation();
  $('runinfo').classList.add('show', 'enemy');
  $('cmd-panel').classList.remove('show');
  setTargets(null);
  camGoal = petCam();
}
function showRunInfo() {
  // every item is a button: hover / arrow-key focus shows its name + one line in the strip at the bottom
  const items = [];
  // (pic: other markup than a pixel icon, e.g. the pet's picture)
  const slot = (icon, name, desc, lvl = 0, pic = null) => {
    items.push({ icon, name, desc, lvl, pic });
    return `<button class="slot" data-i="${items.length - 1}">${pic || ico(icon)}${lvl > 1 ? `<b>${lvl}</b>` : ''}</button>`;
  };
  const sec = (key, list) => `<div><h4>${t(key)}</h4><div class="row">${list.length ? list.join('') : `<span class="none">${t('info.none')}</span>`}</div></div>`;
  const w = WEAPONS.find((x) => x.id === state.weapon);
  const gear = w ? [slot(w.icon, w.name, `${w.desc} · ${w.sig}`)] : []; // SIGNATURE: spelled out in the run info
  // forge levels bought in the shop sit with the weapon
  for (const [id, f] of Object.entries(FORGE)) if (state.forge?.[id]) gear.push(slot(f.icon, `${w?.name || ''}: ${t('forge.' + id)}`, t('forge.' + id + '.d'), state.forge[id]));
  // PETS: this run's pet sits with the weapon
  if (petDef(state.pet)) {
    const L = petLines(state.pet, state.petLv);
    gear.push(slot(null, petName(state.pet), `${L.attack} ${L.ability}`, 0, petIcon(state.pet)));
    // ...and the treats bought for it
    for (const id of Object.keys(PET_TREATS)) {
      const l = state.petLv?.[id] || 0, v = l > 0 && treatView(state.pet, id, l, true);
      if (v) gear.push(slot(v.icon, v.name, v.desc, l));
    }
  }
  const moves = allMoves().filter((m) => state.moves.has(m.id)).map((m) => slot(m.icon, m.name, m.desc()));
  const ups = Object.entries(state.levels).filter(([id, l]) => l > 0 && UPGRADES.some((u) => u.id === id))
    .map(([id, l]) => { const u = UPGRADES.find((x) => x.id === id); return slot(u.icon, u.name, u.desc(l - 1), l); });
  const relics = (state.relics || []).map((id) => slot(relicIcon(id), t('relic.' + id + '.n'), t('relic.' + id + '.d')));
  const box = $('runinfo-box');
  const z = state.zone;
  $('runinfo-zone').textContent = z ? t('hud.where', { zone: tx(z.name).toUpperCase(), n: state.battle > z.battles ? t('hud.boss') : state.battle }) : '';
  box.innerHTML = `<div class="pair">${sec(petDef(state.pet) ? 'info.gearPet' : 'info.gear', gear)}${sec('info.moves', moves)}</div>
    <div class="pair">${sec('info.ups', ups)}${sec('info.relics', relics)}</div>
    <div class="desc" id="runinfo-desc"></div>
    <button class="back" id="runinfo-back">${ico('back')}</button>`;
  const desc = $('runinfo-desc');
  const show = (it) => {
    const plain = String(it?.desc ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(); // icons never inside the text
    desc.innerHTML = it ? `${it.pic || ico(it.icon)}<div class="txt"><div class="nm">${it.name}${it.lvl > 1 ? ` · Lv ${it.lvl}` : ''}</div><div class="ds">${plain}</div></div>` : '';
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
// what's under a tap on the battle view: Miro, or the nearest monster whose body is there
function tapToScreen(v) {
  const r = renderer.domElement.getBoundingClientRect();
  const p = v.project(camera);
  return [r.left + (p.x * 0.5 + 0.5) * r.width, r.top + (-p.y * 0.5 + 0.5) * r.height];
}
function heroAt(cx, cy) {
  const [x, y] = tapToScreen(hero.root.position.clone().setY(1.1));
  return Math.abs(cx - x) < 48 && Math.abs(cy - y) < 70;
}
function petAt(cx, cy) { // PETS: a small box round the pet (Talon's up in the air)
  if (!pet.def || !pet.root.visible) return false;
  const [x, y] = tapToScreen(pet.root.position.clone().setY(pet.body.position.y + 0.5));
  return Math.abs(cx - x) < 40 && Math.abs(cy - y) < 40;
}
function enemyAt(cx, cy, list = alive()) {
  let best = null, bestD = Infinity;
  for (const e of list) {
    const base = e.root.position.clone();
    if (e.high) base.y = e.body.position.y - e.height * 0.3;
    const [lx, ly] = tapToScreen(base.clone());
    const [, ty] = tapToScreen(base.clone().setY(base.y + e.height));
    const h = Math.max(40, ly - ty), w = Math.max(40, h * 0.8);
    const mx = lx, my = (ly + ty) / 2;
    if (Math.abs(cx - mx) < w / 2 + 10 && Math.abs(cy - my) < h / 2 + 10) {
      const d = Math.hypot(cx - mx, cy - my);
      if (d < bestD) { bestD = d; best = e; }
    }
  }
  return best;
}
// a tap outside the panel: on another monster (or Miro) switches to it, anywhere else closes it
$('runinfo').addEventListener('click', (ev) => {
  playSfx('menu');
  if (petAt(ev.clientX, ev.clientY)) return showPetInfo();
  const e = enemyAt(ev.clientX, ev.clientY);
  if (e) return showEnemyInfo(e);
  if (heroAt(ev.clientX, ev.clientY) && $('runinfo').classList.contains('enemy')) return showRunInfo();
  hideRunInfo();
});
// arrow keys move focus (src/keynav.js): mirror it into the highlight + description
addEventListener('keyup', () => {
  const el = document.activeElement;
  if ($('runinfo').classList.contains('show') && el?.classList.contains('slot') && !el.classList.contains('sel')) el.onfocus?.();
});
addEventListener('keydown', (e) => { if (e.code === 'Escape' && $('runinfo').classList.contains('show')) { e.stopImmediatePropagation(); hideRunInfo(); } }, true);
// a tap on the hero while choosing a move (the command panel is up) opens the panel
renderer.domElement.addEventListener('click', (ev) => {
  if (state.mode !== 'battle' || paused || !$('cmd-panel').classList.contains('show')) return;
  if (camDragged) { camDragged = false; return; } // that was a camera drag
  // choosing a target: tap the monster itself
  if (targetPick) {
    const e = enemyAt(ev.clientX, ev.clientY, targetPick.list);
    if (e) { playSfx('menu'); targetPick.pick(e); }
    return;
  }
  if (!cmdMain) return;
  if (petAt(ev.clientX, ev.clientY)) { playSfx('menu'); showPetInfo(); return; } // PETS: before Miro, it stands in front of him
  if (heroAt(ev.clientX, ev.clientY)) { playSfx('menu'); showRunInfo(); return; }
  const best = enemyAt(ev.clientX, ev.clientY);
  if (best) { playSfx('menu'); showEnemyInfo(best); }
});

function showGameOver() {
  $('menu-btn').style.display = 'none';
  const ups = Object.entries(state.levels)
    .filter(([id]) => UPGRADES.some((x) => x.id === id))
    .map(([id, l]) => `${ico(UPGRADES.find((x) => x.id === id).icon)}${l > 1 ? '×' + l : ''}`)
    .join(' ');
  const n = state.battle > state.zone.battles ? t('hud.boss') : state.battle;
  // what this run unlocked for the next ones
  const got = newUnlocks().map((i) => `<div class="reward">${ico(i.icon)}<span>${t('toast.newItem', { item: i.name })}</span></div>`).join('');
  $('final-stats').innerHTML = `${t('over.reached', { zone: tx(state.zone.name), n })}${ups ? `<div class="over-ups">${ups}</div>` : ''}${got ? `<div class="rewards over-new">${got}</div>` : ''}`;
  $('gameover').classList.add('show');
}

// ---------------------------------------------------------------------------
// Main menu: new run (weapon + zone), collection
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
  house.lightHero?.(hero); // the fire's rim light on him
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
  house.lightHero?.(hero, false);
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
  ['gameover', 'zoneclear', 'collection', 'zones', 'choice', 'shop', 'pay', 'paths', 'event', 'relic'].forEach((id) => $(id).classList.remove('show'));
  $('title').classList.add('show');
  renderTitleButtons();
  updateHud();
}


/** the weapons he can take on a run (unlocked by bosses, and finished) */
const runWeapons = () => WEAPONS.filter((w) => save.unlocked.weapons.includes(w.id) && w.ready !== false);
/** NEW RUN: the weapon (the only choice before a run; the last one is preselected); the run always starts in the Plains */
function renderZones() {
  const weapons = runWeapons();
  if (!weapons.some((w) => w.id === save.equipped.weapon)) save.equipped.weapon = weapons[0]?.id || 'sword';
  $('run-weapons').innerHTML = weapons.map((w) => `<button class="run-wpn${w.id === save.equipped.weapon ? ' on' : ''}" data-id="${w.id}">
    ${ico(w.icon)}<span class="wn">${w.name}</span></button>`).join('');
  // the cards stay small and even (icon + name); the picked weapon's description and its SIGNATURE are spelled out under them
  const picked = weapons.find((w) => w.id === save.equipped.weapon);
  $('run-sig').innerHTML = picked ? `<span class="rs-d">${picked.desc}</span><span class="rs-s">${ico(sigOf(picked.id).icon)}<span>${picked.sig}</span></span>` : '';
  $('run-weapons').querySelectorAll('.run-wpn').forEach((b) => {
    b.onclick = () => {
      playSfx('menu');
      save.equipped.weapon = b.dataset.id;
      saveSave(save);
      renderZones();
    };
  });
  renderPetPicker();
  $('run-best').innerHTML = bestText();
}
/** PETS: the pet row (No pet + every pet; locked ones show where they are met), its two lines under it */
function renderPetPicker() {
  const has = (id) => save.unlocked.pets.includes(id);
  if (save.equipped.pet && !has(save.equipped.pet)) save.equipped.pet = null;
  const eq = save.equipped.pet || null;
  const none = `<button class="run-wpn run-pet${eq ? '' : ' on'}" data-id="">${ico('nocharm')}<span class="wn">${t('pet.none')}</span></button>`;
  $('run-pets').innerHTML = none + PETS.map((p) => (has(p.id)
    ? `<button class="run-wpn run-pet${p.id === eq ? ' on' : ''}" data-id="${p.id}">${petIcon(p.id)}<span class="wn">${petName(p.id)}</span></button>`
    : `<button class="run-wpn run-pet locked" data-id="${p.id}" data-locked="1">${petIcon(p.id, true)}<span class="wn">${ico('lock')}???</span>`
      + `<span class="wd">${t('pet.unlock', { zone: tx(ZONES.find((z) => z.id === p.zone)?.name || p.zone) })}</span></button>`)).join('');
  const L = eq && petLines(eq);
  $('run-pet-sig').innerHTML = eq
    ? `<span class="rs-d"><b>${petName(eq)}</b> · ${L.attack}</span><span class="rs-s">${ico(petDef(eq).icon)}<span>${L.ability}</span></span>`
    : `<span class="rs-d">${t('pet.none.d')}</span>`;
  $('run-pets').querySelectorAll('.run-pet').forEach((b) => {
    b.onclick = () => {
      if (b.dataset.locked) return;
      playSfx('menu');
      save.equipped.pet = b.dataset.id || null;
      saveSave(save);
      renderPetPicker();
    };
  });
}
/** how far the best run got, e.g. "Best: Snowpeak" (admin: nothing, everything counts as cleared there) */
function bestText() {
  const b = !ADMIN && bestProgress(save);
  return b ? t(b.cleared ? 'run.bestClear' : 'run.best', { zone: tx(b.zone.name) }) : '';
}
/** every run starts in the Plains and goes zone after zone */
const firstZone = () => getZone(ZONES[0].id);
$('run-go').onclick = () => {
  initAudio();
  playSfx('menu');
  startRun(firstZone());
};

function startNewRun() {
  // one weapon and no pet met yet: nothing to choose, go straight in
  const weapons = runWeapons();
  if (weapons.length <= 1 && !save.unlocked.pets.length) {
    save.equipped.weapon = weapons[0]?.id || 'sword';
    startRun(firstZone());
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
  $('title-best').innerHTML = bestText();
}
$('zones-back').onclick = () => $('zones').classList.remove('show');
$('collection-btn').onclick = () => {
  initAudio();
  playSfx('menu');
  openCollection(save, ZONE_MODULES);
  $('collection').classList.add('show');
};
$('collection-back').onclick = () => {
  playSfx('menu');
  $('collection').classList.remove('show');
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
  $('ep-text').textContent = `${state.ep}/${s.maxEp}`;
  $('gold').innerHTML = `${ico('coin')}${state.gold || 0}`;
  statIcons();
  renderHeroStatus();
  if (state.mode !== 'title' && state.gold > save.stats.gold) save.stats.gold = state.gold; // milestone: gold held at once
  renderPotions();
  const z = state.zone;
  $('room-label').innerHTML = state.battle && z
    ? t('hud.where', { zone: tx(z.name).toUpperCase(), n: state.battle > z.battles ? t('hud.boss') : state.battle })
    : '';
}
/** active potions under the bars: the bottle + battles left; tap one to read it */
function renderPotions() {
  const box = $('potions');
  const list = Object.entries(state.potions || {}).filter(([, n]) => n > 0);
  const html = list.map(([id, n]) => `<button class="potion-chip" data-id="${id}">${ico('m-' + id)}<b>${n}</b></button>`).join('');
  if (box.innerHTML === html) return;
  box.innerHTML = html;
  box.querySelectorAll('.potion-chip').forEach((b) => {
    b.onclick = () => { const v = potionView(b.dataset.id, potionLeft(state.potions[b.dataset.id])); playSfx('menu'); if (v) toast(`${v.name}<small>${v.desc}</small>`); b.blur(); };
  });
}
let targetSet = null;
/** a timed, eased camera move (used after picking a target, so the view doesn't snap back) */
const CAM_GLIDE = 0.55;
let camTween = null;
function camGlide(to, dur, cb) {
  camGoal = to;
  camTween = { fromPos: camPos.clone(), fromLook: camLook.clone(), to, dur, t0: performance.now(), cb };
}
/** low, close camera framing the given enemies (picking a target) */
const NO_HOVER = matchMedia('(hover: none)');
function targetCam(list) {
  if (!list.length) return CAM_BATTLE;
  const c = new THREE.Vector3();
  for (const e of list) c.add(e.root.position);
  c.divideScalar(list.length);
  const one = list.length === 1;
  // portrait screens are narrow: back the close-up off so the monster doesn't fill the whole phone
  const f = camera.aspect < 1 ? Math.min(2, 1 + (1 - camera.aspect) * 2) : 1;
  return {
    pos: c.clone().add(new THREE.Vector3((one ? 1.6 : 2.0) * f, (one ? 2.0 : 2.6) * f, (one ? 5.2 : 7.0) * f)),
    look: c.clone().add(new THREE.Vector3(0, one ? 1.0 : 0.8, 0)),
  };
}
function setTargets(list) {
  targetSet = list ? (Array.isArray(list) ? list : [list]) : null;
}
// enemy name + HP bar live in the 3D scene (src/enemy-hud.js): whatever stands in front of a monster hides its bar
function hud3d() { return (hud3d.h ??= new EnemyHud(scene, renderer)); }
function buildEnemyHud() {
  hud3d().build(state.enemies);
}
const _p = new THREE.Vector3();
function updateEnemyHud() {
  const t = performance.now() / 1000;
  const enemyHud = hud3d();
  enemyHud.begin(camera);
  for (const e of state.enemies) {
    if (!e.alive) continue;
    _p.copy(e.root.position).setY(e.root.position.y + e.height + 0.25);
    const hidden = !!e.hideBar || state.weather === 'blizzard'; // whiteout: no name, no bar
    const icons = [];
    if (e.charging) icons.push('warn');
    if (guarded(e)) icons.push('block');
    if (e.trait) icons.push(TRAIT_ICON[e.trait]);
    for (const p of passivesOf(e)) icons.push(PASSIVE_ICON[p]); // ENEMY PASSIVES
    if (covered(e)) icons.push('guard'); // ENEMY PASSIVES: a defender stepped up for it
    if (e.hiding) icons.push('lock'); // HIDE
    if (e.linkedTo?.alive) icons.push('relic-lantern'); // LANTERN LINK
    if (e.lureTo?.alive) icons.push('mirage-step'); // WILL-O'-LURE
    if (e.acorn) icons.push('relic-acorn'); // Acorn Toss
    if (e.rush > 0) icons.push('swift'); // Sugar Rush
    if (e.rage === 'ready') icons.push('fire'); // LOW-HP RAGE
    if (e.intimTurns > 0) icons.push('skull'); // SUPPORT: Intimidate
    if (e.sandNext) icons.push('cloak'); // SUPPORT: Sand Toss
    if (e.shinyLook) icons.push('star');
    const shown = e.mirrorOf && e.mirrorOf.alive ? e.mirrorOf : e; // mirage copies show the real one's HP
    enemyHud.place(e, _p, {
      hidden, icons, warn: !!e.charging, burn: e.burnTurns > 0,
      name: String(tx(e.name)).replace(/<[^>]*>/g, ''),
      frac: shown.hp / shown.maxHp,
      elite: !!e.trait, shiny: !!e.shinyLook,
      dist: hasDist(e) ? [e.dist, distMax()] : null, // DISTANCE: pips under the bar
      target: !!targetSet && targetSet.includes(e) && targetSet.length === 1,
    }, camera, t, e.root);
    // the highlighted target gets a pulsing gold outline round its sprite (the camera stays where it is)
    const u = e.sprite?.material?.uniforms?.uOutline;
    // (ENEMY PASSIVES: an ally a defender stepped up for keeps a steady, dimmer gold outline)
    if (u) u.value = targetSet && targetSet.length === 1 && targetSet[0] === e ? 0.5 + 0.5 * Math.sin(t * 7) : covered(e) ? 0.15 : 0;
  }
  enemyHud.end();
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
let camTouched = 0; // last time the player turned / tilted / zoomed the camera
const clampCam = () => {
  camTouched = performance.now();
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
  if ($('collection').classList.contains('show')) openCollection(save, ZONE_MODULES);
  if ($('zones').classList.contains('show')) renderZones();
  $('title-best').innerHTML = bestText();
  if (cmdRedraw) cmdRedraw();
  if (payRedraw) payRedraw();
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
  // test buttons, bottom right, no game styling on purpose
  const bar = document.createElement('div');
  bar.style.cssText = 'position:absolute;right:4px;bottom:170px;z-index:50;display:flex;flex-direction:column;gap:3px;font:12px/1.2 monospace;';
  const inBattle = () => state.mode === 'battle';
  const tools = [
    ['Walk', () => { if (inBattle() && state.zone) walkOn(state.zone); }],
    ['New land', () => { if (state.zone?.newLand) state.zone.newLand(Math.random() * 2 ** 32); }],
    ['Win fight', () => { if (!inBattle()) return; for (const e of alive()) killEnemy(e); cmdAbort?.(); }],
    ['Heal', () => { state.hp = state.stats.maxHp; updateHud(); }],
    ['Full EP', () => { state.ep = state.stats.maxEp; updateHud(); cmdRedraw?.(); }],
    ['Gold +100', () => { state.gold = (state.gold || 0) + 100; updateHud(); shopRedraw?.(); }],
    ['Shop', () => { if (inBattle() && !$('shop').classList.contains('show')) visitSeller(); }],
    // DISTANCE (bow runs only): move every monster to a distance, animated; and a free Leap Shot on your turn
    ...[0, 1, 2].map((d) => [`Dist ${d}`, () => { if (inBattle()) for (const e of alive()) if (hasDist(e) && e.dist !== d) setDist(e, d, d < e.dist ? 'step' : 'push'); }, () => distMode() && d <= distMax()]),
    ['Leap Shot', () => adminLeap(), () => state.weapon === 'bow'],
    // PETS: the next pet in line (no pet → Mango → … → Coco → no pet), live, mid-fight
    ['Next pet', () => {
      const ids = [null, ...PETS.map((p) => p.id)];
      state.pet = ids[(ids.indexOf(state.pet || null) + 1) % ids.length];
      state.petBlocks = 0;
      state.petLv = {}; // the treats were for the last one
      pet.set(state.pet);
      recomputeStats();
      updateHud();
      toast(state.pet ? `${petIcon(state.pet)} ${petName(state.pet)}` : t('pet.none'));
    }],
  ];
  const only = []; // [button, shown()] for the weapon-only tools
  for (const [label, fn, shown] of tools) {
    const btn = document.createElement('button');
    if (shown) only.push([btn, shown]);
    btn.textContent = label;
    btn.style.cssText = 'font:inherit;padding:3px 6px;background:#fff;color:#000;border:1px solid #000;cursor:pointer;';
    btn.onclick = (ev) => { ev.stopPropagation(); fn(); };
    btn.onpointerdown = (ev) => ev.stopPropagation(); // never counts as an ATTACK tap
    bar.appendChild(btn);
  }
  document.getElementById('app').appendChild(bar);
  // only during a run, never on the title / house screens
  setInterval(() => {
    bar.style.display = state.mode === 'battle' ? 'flex' : 'none';
    for (const [btn, shown] of only) btn.style.display = shown() ? '' : 'none';
  }, 250);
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
  for (const r of cueRings) scene.remove(r.m, r.target, r.fill);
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
  state.kStance = false; // KATANA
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
  if (state.leapRot != null) want = state.leapRot; // BOW Leap Shot: he keeps facing the way he was while he flies back
  else if (state.heroFacing) want = facingAngleTo(hero.root.position, state.heroFacing);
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
  pet.update(dt, HERO_HOME, !!state.landWalk, state.mode === 'battle' && hero.root.visible); // PETS
  // PETS facing: waiting at its spot it looks at the monsters on screen (the art faces right), so a camera turned
  // round mirrors it the way monsters mirror to face Miro; its attack does its own facing (pet.face)
  if (pet.sp && !pet.busy && state.mode === 'battle') {
    const live = alive();
    if (live.length) {
      let mx = 0;
      for (const e of live) mx += _faceE.copy(e.root.position).project(camera).x;
      const dx = (mx / live.length - _faceE.copy(pet.root.position).project(camera).x) * camera.aspect;
      if (dx < -FACE_DEAD) pet.sp.flip = true;
      else if (dx > FACE_DEAD) pet.sp.flip = false;
    }
  }
  if (seller) seller.update(dt);

  // FACING: every monster looks at the hero on screen. The art faces screen-left; one standing (or moving) to his
  // screen-left is mirrored (sprite faceFlip). A small dead zone stops it flicking while it passes him. Bosses
  // (layered, and always on his right) keep their art as drawn.
  if (state.mode === 'battle') {
    _faceH.copy(hero.root.position).project(camera);
    for (const e of state.enemies) {
      const sp = e.sprite;
      if (!sp || e.boss || e.layers || !e.alive) continue;
      _faceE.copy(e.root.position).project(camera);
      // its screen motion, smoothed (a walker that travels sideways looks where it goes)
      const k = 1 - Math.exp(-10 * dt);
      e._svx = (e._svx || 0) + ((_faceE.x - (e._faceX ?? _faceE.x)) * camera.aspect / Math.max(dt, 1e-3) - (e._svx || 0)) * k;
      e._svy = (e._svy || 0) + ((_faceE.y - (e._faceY ?? _faceE.y)) / Math.max(dt, 1e-3) - (e._svy || 0)) * k;
      e._faceX = _faceE.x; e._faceY = _faceE.y;
      if (e._gait) {
        // walking / running: sideways on screen it looks where it goes (home to the right = facing right);
        // straight down the road or straight back it keeps the way it was looking
        if (Math.abs(e._svx) > 0.05 && Math.abs(e._svx) > Math.abs(e._svy) * 0.5) sp.faceFlip = e._svx > 0;
        continue;
      }
      const dx = (_faceE.x - _faceH.x) * camera.aspect; // screen units, the same left-right scale on a phone
      if (dx < -FACE_DEAD) sp.faceFlip = true;
      else if (dx > FACE_DEAD) sp.faceFlip = false;
    }
  }
  linkThreads(dt); // LANTERN LINK: the light threads follow their wisps
  for (const e of state.enemies) {
    e.t += dt;
    // shiny monsters: a light, steady trickle of pixel sparkles (about 8 a second)
    if (e.shinyLook && e.alive && Math.random() < dt * 8) sparkleAround(e);
    e.flash = Math.max(0, e.flash - dt);
    const f = e.flash / 0.15;
    const red = e.alive && (e.rush > 0 || e.rushNow) ? 0.22 + 0.12 * Math.sin(e.t * 9) : 0; // Sugar Rush: a red pulse (LOW-HP RAGE shows nothing)
    for (const m of e.mats) {
      if (!m.emissive) continue;
      if (red) m.emissive.setRGB(red + f, f, f);
      else if (e.burnTurns > 0) m.emissive.setRGB(0.3 + f, 0.08 + f, f);
      else m.emissive.setRGB(f, f, f);
    }
    updateGait(e, dt);
    if (!e.busy && e.alive) {
      if (!e._gait) try { e.def.idle && e.def.idle(e, dt); } catch (err) { console.error(err); e.def.idle = null; } // (walking: the walk owns the sprite)
      e.jolt = Math.max(0, e.jolt - dt);
      if (!e.entering) e.root.position.set(e.home.x + Math.sin(now * 80) * e.jolt * 0.4, 0, e.home.z); // (entrances move it themselves)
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
  } else if (camTween) {
    const k = Math.min(1, (performance.now() - camTween.t0) / (camTween.dur * 1000));
    const e = k * k * (3 - 2 * k); // smooth start and stop
    camPos.lerpVectors(camTween.fromPos, camTween.to.pos, e);
    camLook.lerpVectors(camTween.fromLook, camTween.to.look, e);
    if (k >= 1) { const cb = camTween.cb; camTween = null; cb?.(); }
  } else {
    camPos.lerp(camGoal.pos, 1 - Math.exp(-3 * dt));
    camLook.lerp(camGoal.look, 1 - Math.exp(-3 * dt));
  }
  camera.position.copy(camPos);
  // once the player lets go, the camera drifts gently back to its normal view (like the title screen)
  if (!camDrag && !pinch && performance.now() - camTouched > 250 && (camYaw || camPitch || camZoom !== 1)) {
    const k = 1 - Math.exp(-2.4 * real);
    camYaw += (0 - camYaw) * k; camPitch += (0 - camPitch) * k; camZoom += (1 - camZoom) * k;
    if (Math.abs(camYaw) < 1e-3 && Math.abs(camPitch) < 1e-3 && Math.abs(camZoom - 1) < 1e-3) { camYaw = 0; camPitch = 0; camZoom = 1; }
  }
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
  _look.copy(camLook);
  spot.frame(real, state.mode === 'battle', camera, _look, hero.root.position); // SPOTLIGHT: zoom in + re-frame (an offset)
  camera.lookAt(_look);
  // portrait battles: the move menu covers the bottom, so slide the picture up (keeps the low camera angle)
  const shiftGoal = state.mode === 'title' ? house.viewShift(camera.aspect) : app.clientHeight > app.clientWidth ? 0.04 : 0;
  if (Math.abs(viewShift - shiftGoal) > 1e-4) {
    if (state.mode === 'title') viewShift = shiftGoal; // the house never slides: its framing is exact
    viewShift += (shiftGoal - viewShift) * (1 - Math.exp(-3 * dt));
    if (Math.abs(viewShift - shiftGoal) < 1e-3) viewShift = shiftGoal;
    applyViewShift();
  }

  updateCueRings(dt);
  if (state.mode === 'battle' && (state.streak || 0) >= streakCap() && hero.root.visible) {
    emberT -= dt;
    if (emberT <= 0) {
      emberT = 0.05;
      const p = hero.root.position;
      _ember.set(p.x + rand(-0.35, 0.35), rand(0.2, 1.5), p.z + rand(-0.15, 0.15));
      fx.pixel(_ember, Math.random() < 0.3 ? EMBER_HOT : EMBER, _emberV.set(rand(-0.3, 0.3), rand(1.2, 2.2), 0), rand(0.35, 0.6), Math.random() < 0.5 ? 1 : 2);
    }
  }
  fx.update(dt);
  updateEnemyHud();
  renderHeroStatus(); // poison / burn turns in the status row (only rewrites when they change)
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) $('toast').classList.remove('show');
  }
  lowHp.tick(state.hp ?? 0, state.stats?.maxHp || 1, state.mode === 'battle', state.mode === 'battle' && realAlive().length > 0, hero); // LOW HP
  renderer.render(scene, camera);
  // SPOTLIGHT: dim everything, then draw Miro, the spotlit monsters and the effects again on top
  spot.render(renderer, scene, camera, () => [world.group, ...(state.cracks || []), ...state.enemies.filter((o) => !spot.includes(o)).flatMap((o) => [o.root, hud3d().map.get(o)?.mesh])].filter(Boolean));
});

// dev-only hook for quick testing in the console
if (import.meta.env.DEV) window.__rr = { scene, hero, renderer, camYaw: (y) => { camYaw = y; camTouched = performance.now(); }, showEnemyInfo: (e) => showEnemyInfo(e), showRunInfo: () => showRunInfo(), house, state, alive, save, damageEnemy, visitSeller: () => visitSeller(), spawnEnemy, SLOTS, choosePath, mysteryEvent, showEvent, makeShiny, recomputeStats, pickEncounter, payDay: () => payDay(state.battle, state.zone),
  addRelic, relicPick: (ids) => relicPick(ids, false), setDist, rollAtk, rollPay: () => rollPay(state.battle, state.zone), healHero, killEnemy, breakStreak };
if (import.meta.env.DEV) Object.assign(window.__rr, { spot, spotOn, camera }); // SPOTLIGHT: try it from the console
if (import.meta.env.DEV) Object.assign(window.__rr, { pet, petTurn, petBark, petDig }); // PETS
