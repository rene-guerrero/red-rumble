// Persistent meta-progression: unlocked gear, equipped loadout, cleared zones.
// `icon` is a pixel-icon name from art/ui.px.js (rendered as <i class="pi pi-NAME">).
import { localize } from './i18n.js';

const KEY = 'rr-save-v1';

// Admin / test mode: open the game with ?admin to try every zone and all gear.
// Nothing is saved while it's on (the real save and saved run stay untouched).
//   ?admin                     all zones + gear unlocked
//   ?admin&zone=desert         jump straight into a zone
//   ?admin&zone=forest&battle=7  start at a given battle (7 = the boss)
//   ?admin&shiny               the first normal monster of every fight is shiny (random ability)
//   ?admin&shiny=mirror        ...with that ability (gilded, mirror, swift, lucky)
//   ?admin&death=shatter       every monster dies that way (shatter | dissolve; normally 50/50)
const PARAMS = new URLSearchParams(location.search);
export const ADMIN = PARAMS.has('admin');
export const ADMIN_ZONE = ADMIN ? PARAMS.get('zone') : null;
export const ADMIN_BATTLE = ADMIN ? Math.max(1, parseInt(PARAMS.get('battle') || '1', 10) || 1) : 1;
export const ADMIN_SHINY = ADMIN && PARAMS.has('shiny') ? PARAMS.get('shiny') || 'any' : null;
export const ADMIN_DEATH = ADMIN && ['shatter', 'dissolve'].includes(PARAMS.get('death')) ? PARAMS.get('death') : null;

export const WEAPONS = [
  { id: 'sword', icon: 'sword', name: 'Sword', desc: 'Balanced and quick.', ready: true },
  { id: 'axe', icon: 'axe', name: 'Axe', desc: 'Slow and heavy.', ready: true, unlock: 'Defeat the Plains boss' },
  { id: 'bow', icon: 'bow', name: 'Bow', desc: 'Strikes from afar.', ready: false, unlock: 'Defeat the Forest boss' },
  { id: 'katana', icon: 'katana', name: 'Katana', desc: 'Fast and precise.', ready: false, unlock: 'Defeat the Desert boss' },
  { id: 'spear', icon: 'spear', name: 'Spear', desc: 'Long reach.', ready: false, unlock: 'Defeat the Snowpeak boss' },
];

export const ARMORS = [
  { id: null, icon: 'tunic', name: 'Traveler Tunic', desc: 'No bonus.' },
  { id: 'vest', icon: 'vest', name: 'Leather Vest', desc: '+4 max HP.', unlock: 'Reach battle 4 in the Plains',
    apply: (s) => { s.maxHp += 4; } },
  { id: 'gel', icon: 'gel', name: 'Gel Guard', desc: 'Painless blocks.', unlock: 'Defeat the Plains boss',
    apply: (s) => { s.noChip = true; } },
];

export const CHARMS = [
  { id: null, icon: 'nocharm', name: 'No charm', desc: 'No bonus.' },
  { id: 'clover', icon: 'clover', name: 'Lucky Clover', desc: '+10% crits.', unlock: 'Win 5 battles in total',
    apply: (s) => { s.crit += 0.1; } },
  { id: 'feather', icon: 'feather', name: 'Swift Feather', desc: 'Easier dodges.', unlock: 'Defeat the Plains boss',
    apply: (s) => { s.dodgeWin *= 1.2; } },
];

export const ZONES = [
  { id: 'plains', name: 'Plains', icon: 'zone-plains', desc: 'Sunny fields full of slimes.', requires: null },
  { id: 'forest', name: 'Whisper Forest', icon: 'zone-forest', desc: 'Deep woods where the night bites back.', requires: 'plains' },
  { id: 'desert', name: 'Sunscorch Desert', icon: 'zone-desert', desc: 'Endless dunes, mirages and venom.', requires: 'forest' },
  { id: 'snow', name: 'Snowpeak', icon: 'zone-snow', desc: 'A frozen pass where the cold bites.', requires: 'desert' },
  { id: 'volcano', name: 'Ember Volcano', icon: 'zone-volcano', desc: 'Coming soon.', requires: 'snow', soon: true },
];

// names/descriptions follow the language setting (Spanish lives in i18n.js)
localize(WEAPONS, 'weapon');
localize(ARMORS, 'armor');
localize(CHARMS, 'charm');
localize(ZONES, 'zone');

const DEFAULT = {
  unlocked: { weapons: ['sword'], armors: [null], charms: [null] },
  equipped: { weapon: 'sword', armor: null, charm: null },
  cleared: [],
  best: {},
  wins: 0,
  shinies: [], // shiny monsters beaten at least once: 'zone:typeId' (a later feature may unlock cosmetics)
};

const ADMIN_KEY = 'rr-admin-gear-v1';
export function loadSave() {
  if (ADMIN) {
    const s = structuredClone(DEFAULT);
    s.unlocked = { weapons: WEAPONS.map((w) => w.id), armors: ARMORS.map((a) => a.id), charms: CHARMS.map((c) => c.id) };
    s.cleared = ZONES.map((z) => z.id);
    // admin keeps its own gear choice (never the real save)
    try { Object.assign(s.equipped, JSON.parse(localStorage.getItem(ADMIN_KEY)) || {}); } catch {}
    return s;
  }
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.unlocked) return { ...structuredClone(DEFAULT), ...s };
  } catch {}
  return structuredClone(DEFAULT);
}

export function saveSave(s) {
  if (ADMIN) { try { localStorage.setItem(ADMIN_KEY, JSON.stringify(s.equipped)); } catch {} return; }
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

/** returns list of newly unlocked items: [{icon, name, kind}] */
export function unlock(save, kind, id) {
  const list = save.unlocked[kind];
  if (list.includes(id)) return null;
  list.push(id);
  const cat = kind === 'weapons' ? WEAPONS : kind === 'armors' ? ARMORS : CHARMS;
  return cat.find((x) => x.id === id);
}

export function zoneUnlocked(save, z) {
  if (ADMIN) return true;
  return !z.requires || save.cleared.includes(z.requires);
}
