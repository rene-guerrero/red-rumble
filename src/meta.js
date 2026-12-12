// Persistent meta-progression: unlocked weapons, the weapon picked last, cleared zones, the unlock pool (src/unlocks.js).
// `icon` is a pixel-icon name from art/ui.px.js (rendered as <i class="pi pi-NAME">).
import { localize } from './i18n.js';
import { sigLine } from './signature.js';
import { PETS } from './pets.js';

const KEY = 'rr-save-v1';

// Admin / test mode: open the game with ?admin to try every zone, weapon and item.
// Nothing is saved while it's on (the real save and saved run stay untouched).
//   ?admin                     all zones, weapons, power-ups and relics unlocked
//   ?admin&zone=desert         jump straight into a zone
//   ?admin&zone=forest&battle=5  start at a given battle (5 = the boss)
//   ?admin&shiny               the first normal monster of every fight is shiny (random ability)
//   ?admin&shiny=mirror        ...with that ability (gilded, mirror, swift, lucky)
//   ?admin&death=shatter       every monster dies that way (shatter | dissolve; normally 50/50)
//   ?admin&lowhp               every fight starts at 25% HP (the low-HP warning; src/lowhp.js, read in src/battle.js)
//   ?admin&pet=hawk            every admin run takes that pet (cat | dog | hawk | tortoise | capybara | none; src/pets.js)
const PARAMS = new URLSearchParams(location.search);
export const ADMIN = PARAMS.has('admin');
export const ADMIN_ZONE = ADMIN ? PARAMS.get('zone') : null;
export const ADMIN_BATTLE = ADMIN ? Math.max(1, parseInt(PARAMS.get('battle') || '1', 10) || 1) : 1;
export const ADMIN_SHINY = ADMIN && PARAMS.has('shiny') ? PARAMS.get('shiny') || 'any' : null;
export const ADMIN_DEATH = ADMIN && ['shatter', 'dissolve'].includes(PARAMS.get('death')) ? PARAMS.get('death') : null;
export const ADMIN_PET = ADMIN && PARAMS.has('pet') ? (PETS.some((p) => p.id === PARAMS.get('pet')) ? PARAMS.get('pet') : 'none') : null;

export const WEAPONS = [
  { id: 'sword', icon: 'sword', name: 'Sword', desc: 'Balanced and quick.', ready: true },
  { id: 'axe', icon: 'axe', name: 'Axe', desc: 'Slow and heavy.', ready: true, unlock: 'Defeat the Plains boss' },
  { id: 'bow', icon: 'bow', name: 'Bow', desc: 'Keeps monsters at a distance. No blocking: dodge only.', ready: true, unlock: 'Defeat the Forest boss' },
  { id: 'katana', icon: 'katana', name: 'Katana', desc: 'Fast and precise.', ready: true, unlock: 'Defeat the Desert boss' },
  { id: 'spear', icon: 'spear', name: 'Spear', desc: 'Long reach: hits monsters a step away.', ready: true, unlock: 'Defeat the Snowpeak boss' },
];

export const ZONES = [
  { id: 'plains', name: 'Plains', icon: 'zone-plains', desc: 'Sunny fields full of slimes.', requires: null },
  { id: 'forest', name: 'Whisper Forest', icon: 'zone-forest', desc: 'Deep woods where the night bites back.', requires: 'plains' },
  { id: 'desert', name: 'Sunscorch Desert', icon: 'zone-desert', desc: 'Endless dunes, mirages and venom.', requires: 'forest' },
  { id: 'snow', name: 'Snowpeak', icon: 'zone-snow', desc: 'A frozen pass where the cold bites.', requires: 'desert' },
  // the last zone: the run travels on into it from Snowpeak (src/battle.js zoneCleared).
  { id: 'rift', name: 'The Red Rift', icon: 'zone-rift', desc: 'Torn red rock and glowing cracks. Something huge is waking.', requires: 'snow' },
];

// names/descriptions follow the language setting (Spanish lives in i18n.js)
localize(WEAPONS, 'weapon');
localize(ZONES, 'zone');
// SIGNATURE: the weapon's full signature line (name, how it charges, what it does) for detail views (collection,
// run info, the picker's line under the grid); the cards themselves only show its name (src/signature.js)
for (const w of WEAPONS) Object.defineProperty(w, 'sig', { get: () => sigLine(w.id), enumerable: false, configurable: true });

const DEFAULT = {
  unlocked: { weapons: ['sword'], pets: [] }, // PETS: unlocked when their zone's boss is first beaten (unlockPet)
  equipped: { weapon: 'sword', pet: null }, // the weapon (and PET) picked last: preselected on the next NEW RUN
  cleared: [],
  best: {},
  wins: 0,
  shinies: [], // shiny monsters beaten at least once: 'zone:typeId' (shown in the collection)
  // stats / pool / seen: the unlock pool, filled in by src/unlocks.js ensureMeta()
};

const ADMIN_KEY = 'rr-admin-gear-v1'; // admin's own weapon pick
export function loadSave() {
  if (ADMIN) {
    const s = structuredClone(DEFAULT);
    s.unlocked = { weapons: WEAPONS.map((w) => w.id), pets: PETS.map((p) => p.id) };
    s.cleared = ZONES.map((z) => z.id);
    // admin keeps its own weapon choice (never the real save)
    try { const g = JSON.parse(localStorage.getItem(ADMIN_KEY)); s.equipped.weapon = g?.weapon || 'sword'; s.equipped.pet = g?.pet || null; } catch {}
    return s;
  }
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    // saves from before the collection also carry armour / charm fields: they are simply ignored
    if (s && s.unlocked) {
      const out = { ...structuredClone(DEFAULT), ...s, unlocked: { weapons: s.unlocked.weapons || ['sword'], pets: s.unlocked.pets || [] } };
      out.equipped = { ...structuredClone(DEFAULT.equipped), ...s.equipped };
      // PETS: a save from before pets already has the pets of every zone it has beaten (no toast for those)
      for (const p of PETS) if (!out.unlocked.pets.includes(p.id) && out.cleared.includes(p.zone)) out.unlocked.pets.push(p.id);
      return out;
    }
  } catch {}
  return structuredClone(DEFAULT);
}

export function saveSave(s) {
  if (ADMIN) { try { localStorage.setItem(ADMIN_KEY, JSON.stringify(s.equipped)); } catch {} return; }
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

/** unlocks a weapon; returns it when it's new */
export function unlockWeapon(save, id) {
  const list = save.unlocked.weapons;
  if (list.includes(id)) return null;
  list.push(id);
  return WEAPONS.find((x) => x.id === id);
}

/** PETS: `zoneId`'s boss is beaten: unlocks that zone's pet; returns it when it's new */
export function unlockPet(save, zoneId) {
  const p = PETS.find((x) => x.zone === zoneId);
  if (!p || save.unlocked.pets.includes(p.id)) return null;
  save.unlocked.pets.push(p.id);
  return p;
}

/** the furthest zone a run has reached (every run starts in the Plains): { zone, cleared } or null */
export function bestProgress(save) {
  const z = [...ZONES].reverse().find((x) => save.cleared.includes(x.id) || save.best[x.id]);
  return z ? { zone: z, cleared: save.cleared.includes(z.id) } : null;
}

export function zoneUnlocked(save, z) {
  if (ADMIN) return true;
  return !z.requires || save.cleared.includes(z.requires);
}
