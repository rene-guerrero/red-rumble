// The unlock pool: a run only offers the BASE power-ups and relics plus the ones a milestone has unlocked.
// Unlocks add variety, never power: an unlocked item just joins the pool with its normal odds.
// Keys: 'up:<id>' (src/battle-upgrades.js) and 'relic:<id>' (src/shop-catalog.js RELICS); anything not in LOCKED is base.
// The meta save keeps: save.stats (milestone counters), save.pool (unlocked keys), save.seen (keys met in a run).
// Admin mode (?admin) treats everything as unlocked and saves nothing.
import { t } from './i18n.js';
import { ADMIN, ZONES } from './meta.js';
import { UPGRADES } from './battle-upgrades.js';
import { relicIcon, merchIcon } from './shop-catalog.js';

// key: [milestone, value]. Milestones (read from the meta save):
//   clear zone · reach [zone, battle] · streak n (best perfect streak) · elites n · kills n · gold n (held at once)
//   relics n (in one run) · wins n · shiny n · tag t (3 relics of tag t in one run) · noheal (a zone cleared without buying a heal)
export const LOCKED = {
  // power-ups
  'up:hotstreak': ['streak', 5],
  'up:battery': ['elites', 1],
  'up:guard': ['clear', 'plains'],
  'up:thorns': ['wins', 10],
  'up:heavyhead': ['kills', 60],
  'up:wildheart': ['clear', 'forest'],
  'up:owleyes': ['reach', ['forest', 4]],
  'up:bramble': ['relics', 3],
  'up:cloak': ['clear', 'desert'],
  'up:miragestep': ['elites', 3],
  'up:treasure': ['gold', 50],
  'up:sunblade': ['shiny', 1],
  'up:glacier': ['clear', 'snow'],
  'up:frozenedge': ['streak', 7],
  'up:scarf': ['reach', ['snow', 4]],
  'up:seismic': ['reach', ['rift', 3]],
  'up:moltencore': ['streak', 8],
  // relics
  'relic:drum': ['tag', 'perfect'],
  'relic:mirror': ['tag', 'parry'],
  'relic:phoenix': ['tag', 'fire'],
  'relic:globe': ['noheal', true],
  'relic:glass': ['wins', 25],
  'relic:midas': ['gold', 100],
  'relic:rose': ['kills', 150],
  'relic:hourglass': ['reach', ['desert', 4]],
  'relic:lamp': ['relics', 5],
};

const STATS = { elites: 0, streak: 0, kills: 0, gold: 0, relics: 0, tags: [], noheal: false };
/** fills in the unlock fields of a save (old saves have none) */
export function ensureMeta(save) {
  save.stats = { ...STATS, ...(save.stats || {}) };
  if (!Array.isArray(save.stats.tags)) save.stats.tags = [];
  if (!Array.isArray(save.pool)) save.pool = [];
  if (!Array.isArray(save.seen)) save.seen = [];
  return save;
}

/** can this item turn up in a run? */
export const isOpen = (save, key) => ADMIN || !LOCKED[key] || save.pool.includes(key);

function met(save, [kind, v]) {
  const s = save.stats;
  switch (kind) {
    case 'clear': return save.cleared.includes(v);
    case 'reach': return (save.best[v[0]] || 0) >= v[1];
    case 'wins': return (save.wins || 0) >= v;
    case 'shiny': return (save.shinies || []).length >= v;
    case 'tag': return s.tags.includes(v);
    case 'noheal': return !!s.noheal;
    default: return (s[kind] || 0) >= v;
  }
}

/** unlocks every item whose milestone is met; returns the keys that are new (admin: none, nothing changes) */
export function checkUnlocks(save) {
  if (ADMIN) return [];
  const got = Object.keys(LOCKED).filter((k) => !save.pool.includes(k) && met(save, LOCKED[k]));
  save.pool.push(...got);
  return got;
}

/** the one line that says how to unlock an item */
export function condText(key) {
  const [kind, v] = LOCKED[key] || [];
  if (!kind) return '';
  const zone = (id) => ZONES.find((z) => z.id === id)?.name || id;
  if (kind === 'clear') return t('unl.clear', { zone: zone(v) });
  if (kind === 'reach') return t('unl.reach', { zone: zone(v[0]), n: v[1] });
  if (kind === 'tag') return t('unl.tag', { tag: t('tag.' + v).toUpperCase() });
  if (kind === 'noheal') return t('unl.noheal');
  return t((kind === 'elites' || kind === 'shiny') && v === 1 ? `unl.${kind}1` : 'unl.' + kind, { n: v });
}

/** met in a run (offered or taken): the collection shows it as discovered. Returns true when it's new */
export function markSeen(save, key) {
  if (ADMIN || save.seen.includes(key)) return false;
  save.seen.push(key);
  return true;
}

/** icon + name for a key (the toast, the collection) */
export function itemInfo(key) {
  const [k, id] = key.split(':');
  if (k === 'relic') return { icon: relicIcon(id), name: t('relic.' + id + '.n') };
  const u = UPGRADES.find((x) => x.id === id);
  return { icon: merchIcon('up', id, u?.icon).icon, name: u?.name || id };
}
