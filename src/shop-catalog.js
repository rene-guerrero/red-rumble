// What the shop sells, shared by the game (src/battle.js) and the catalog page (items.html).
import { t } from './i18n.js';

// Prices here are the base ones: the game adds +30% per zone tier, power-ups +50% per level owned.

export const RARITIES = ['common', 'uncommon', 'rare', 'epic'];
export const UP_PRICE = { common: 4, uncommon: 5, rare: 7, epic: 11 };
export const CHEST_PRICE = { common: 6, rare: 10, epic: 16 };
// what comes out of a chest: % per item rarity, by the chest's rarity
export const CHEST_ODDS = {
  common: { common: 60, uncommon: 35, rare: 5 },
  rare: { common: 10, uncommon: 45, rare: 38, epic: 7 },
  epic: { uncommon: 20, rare: 50, epic: 30 },
};
/** the chest's one line: its odds, e.g. "A random item: common 60% · uncommon 35% · rare 5%" */
export const chestDesc = (rar) => t('shop.chest.d', { odds: Object.entries(CHEST_ODDS[rar]).map(([r, p]) => `${t('rarity.' + r)} ${p}%`).join(' · ') });
// new moves are sold as weapon coupons
export const MOVE_PRICE = 8, MOVE_RARITY = 'uncommon', RELIC_PRICE = 18, RELIC_CHANCE = 0.15;
export const HEAL_PRICE = 3; // then +2 every time you buy one in a run
// the premium slot, from zone tier 2 (the Desert) on: one card is an epic power-up or a relic at a higher price (a gold sink)
export const PREMIUM_FROM = 2, PREMIUM_MULT = 1.5;

// power-ups whose merch is a bottle: the permanent power-up is sold as jewelry (j-<id>),
// and the bottle (m-<id>) is a cheap potion: +1 level of that power-up for the next POTION_BATTLES battles, no slot
export const JEWEL = ['hp', 'reflex', 'energy', 'vamp', 'fire', 'adrenaline', 'juice', 'antidote', 'sap'];
export const POTION_PRICE = 3, POTION_BATTLES = 3, POTION_CHANCE = 0.5; // at most one potion per shop

// forge: weapon upgrades, leveled, price rising per level; they use no power-up slot
export const FORGE = {
  dmg: { icon: 'sharp', rarity: 'common', max: 5, base: 5, step: 3, apply: (s) => { s.atk += 1; } },
  crit: { icon: 'crit', rarity: 'uncommon', max: 3, base: 6, step: 3, apply: (s) => { s.crit += 0.1; } },
};

// the move upgrades are sold as forge items too (kept in state.levels, no slot);
// the Sharpened Blade / Keen Edge power-ups are replaced by the forge's Damage / Crit
export const FORGE_UPS = ['combo', 'heavy', 'heavyhead', 'boomerang', 'widearc', 'whirl', 'avalanche',
  'splitarrow', 'longdraw', 'arrowstorm', 'barbed']; // BOW
FORGE_UPS.push('longshaft', 'ironroot', 'impale'); // SPEAR move upgrades
FORGE_UPS.push('flowing', 'honed', 'gale'); // KATANA move upgrades
FORGE_UPS.push('stormedge', 'aftershock', 'barbedrain', 'impaler', 'seconddraw'); // SIGNATURE upgrades (one per weapon)
export const NOT_SOLD = ['sharp', 'crit'];

// relics: rule-changers that make a build. Each has build tags (shown as chips) so combos are easy to spot;
// some bridge two tags. Picked 1 of 3 after elite fights and bosses, sometimes sold in the shop.
// icon: the pixel icon to use until the relic has its own (default relic-<id>). Effects live in src/battle.js (hasRelic).
export const RELIC_TAGS = ['perfect', 'parry', 'fire', 'blood', 'gold', 'ep', 'crit', 'sig'];
export const RELICS = {
  // PERFECT: the streak
  keeper: { tags: ['perfect'] },
  acorn: { tags: ['perfect'] },
  globe: { tags: ['perfect'] },
  drum: { tags: ['perfect', 'blood'], apply: (s) => { s.streakCap = 99; } },
  lantern: { tags: ['perfect', 'fire'] },
  scarab: { tags: ['perfect', 'gold'] },
  hourglass: { tags: ['perfect', 'ep'] },
  moth: { tags: ['perfect', 'crit'] },
  // PARRY: counters
  mirror: { tags: ['parry'] },
  leech: { tags: ['parry', 'blood'] },
  bark: { tags: ['parry', 'ep'], apply: (s) => { s.noChip = true; } },
  glove: { tags: ['parry', 'crit'] },
  // FIRE: burns
  ember: { tags: ['fire'] },
  pyre: { tags: ['fire'] },
  sundisk: { tags: ['fire', 'crit'] },
  phoenix: { tags: ['fire', 'blood'] },
  // BLOOD: life on the line
  heart: { tags: ['blood'] },
  glass: { tags: ['blood'], apply: (s) => { s.dmgMult = (s.dmgMult || 1) * 2; s.halfHp = true; } },
  rose: { tags: ['blood', 'crit'] },
  // GOLD: greed
  purse: { tags: ['gold'] },
  midas: { tags: ['gold'] },
  lamp: { tags: ['gold', 'ep'] },
  // EP: moves
  aurora: { tags: ['ep'], apply: (s) => { s.maxEp *= 2; s.epRegen = 0; } },
  // SIGNATURE: the weapon's big move (src/signature.js)
  echo: { tags: ['sig'] },
  crown: { tags: ['sig'] },
  hunger: { tags: ['sig', 'blood'] },
  goldedge: { tags: ['sig', 'gold'] },
  sigil: { tags: ['sig', 'ep'] },
};
export const relicIcon = (id) => RELICS[id]?.icon || 'relic-' + id;
/** the small tag chips for a relic's tooltip */
export const relicTags = (id) => (RELICS[id]?.tags || []).map((g) => ` <span class="rar-chip tag tag-${g}">${t('tag.' + g).toUpperCase()}</span>`).join('');

// BOW: no guard, so nothing that only pays off on a block or a parry is ever offered on a bow run
// (power-ups, their potions and jewels, relics; relics tagged 'parry' are all skipped too)
export const BLOCK_UPS = ['riposte', 'wall', 'thorns', 'glacier'];
export const BLOCK_RELICS = ['mirror', 'leech', 'bark', 'glove'];
export const isBlockItem = (kind, id) => (kind === 'relic' ? BLOCK_RELICS.includes(id) || !!RELICS[id]?.tags.includes('parry') : BLOCK_UPS.includes(id));

// moves you can find for each weapon (the first two you start with)
export const WEAPON_MOVES = {
  sword: ['slash', 'lunge', 'cleave', 'whirl', 'stance'],
  axe: ['chop', 'overhead', 'throw', 'sweep', 'warcry'],
  bow: ['quickshot', 'leap', 'aimed', 'volley', 'knock'], // BOW
  spear: ['thrust', 'vault', 'spinsweep', 'brace', 'skewer'], // SPEAR
  katana: ['swift', 'iaido', 'thousand', 'wind', 'kstance'], // KATANA
};
// SUPPORT moves for every weapon (src/battle.js SUPPORT): id → [icon, {n} in its line as at the start of a run]
export const SUPPORT_MOVES = { focus2: ['focus', 0], haste: ['adrenaline', 0], sharpen: ['sharp', 1], intimidate: ['skull', 0], sandtoss: ['cloak', 0], secondwind: ['heal', 3] };

// ---- merchandise art: what each thing looks like on the stall (src/ui-icons.css .pi-m-*) ----
const MERCH = new Set(['hp', 'reflex', 'energy', 'adrenaline', 'antidote', 'vamp', 'fire', 'juice', 'sap', 'cocoa',
  'combo', 'heavy', 'heavyhead', 'boomerang', 'widearc', 'whirl', 'avalanche', 'riposte',
  'sunblade', 'guard', 'wall', 'wildheart', 'owleyes', 'hotstreak', 'bramble', 'frozenedge', 'battery', 'glacier',
  'heal', 'feet', 'thorns', 'icepick', 'scarf', 'treasure', 'miragestep', 'cloak', 'snack', 'forager']);
const FORGE_MERCH = { dmg: 'm-whetstone', crit: 'm-rune' };
/** the shop icon for an item { k, id }: { icon, badge? } (badge = a small icon drawn on top, e.g. the move on a scroll) */
export function merchIcon(k, id, fallback) {
  if (k === 'heal') return { icon: 'm-potion' };
  if (k === 'move') return { icon: 'm-scroll', badge: fallback };
  if (k === 'forge' && FORGE_MERCH[id]) return { icon: FORGE_MERCH[id] };
  if (k === 'potion') return { icon: 'm-' + id };
  if ((k === 'up' || k === 'forge') && JEWEL.includes(id)) return { icon: 'j-' + id };
  if ((k === 'up' || k === 'forge') && MERCH.has(id)) return { icon: 'm-' + id };
  return { icon: fallback };
}

// ---- stall particles: a few tiny pixel specks per card, fitted to the goods (motion in src/style.css, ".fx") ----
const FX_LIQUID = { 'm-potion': '#e0483a', 'm-hp': '#e0483a', 'm-reflex': '#3f8fe0', 'm-energy': '#e89a1c', 'm-adrenaline': '#e0483a',
  'm-antidote': '#4faa3c', 'm-vamp': '#b82a4a', 'm-juice': '#4faa3c', 'm-sap': '#e08a1c' };
const FX_FAMILY = {
  ember: ['m-fire', 'm-hotstreak', 'relic-ember', 'relic-phoenix', 'relic-lamp', 'relic-lantern', 'burn'],
  steam: ['m-cocoa'],
  mote: ['m-combo', 'm-heavy', 'm-heavyhead', 'm-boomerang', 'm-widearc', 'm-whirl', 'm-avalanche', 'm-riposte', 'm-scroll'],
  snow: ['m-frozenedge', 'm-glacier', 'm-icepick', 'relic-aurora', 'relic-yeti', 'relic-globe'],
  spark: ['m-whetstone', 'm-rune'],
  glint: ['m-sunblade', 'm-guard', 'm-wall', 'm-wildheart', 'm-owleyes', 'm-bramble', 'm-battery', 'm-treasure', 'warcry', 'wall', 'riposte', 'treasure'],
  glitter: ['chest'],
};
const FX_COUNT = { bubble: 3, ember: 4, steam: 3, mote: 3, snow: 3, spark: 4, glint: 3, sparkle: 2 };
const FX_CHEST = { common: 3, rare: 5, epic: 7 };
/** rare+ cards: little 4-point pixel sparkles popping at their own spots and times (motion in src/style.css, ".holo") */
const HOLO_SPOTS = [[18, 20, 0], [78, 14, 0.8], [84, 70, 1.6], [16, 78, 2.4], [52, 48, 1.2]];
export function holoFx(i = 0) {
  const d = (i * 0.61) % 3.3;
  return `<span class="holo">${HOLO_SPOTS.map(([x, y, t]) => `<i style="left:${x}%;top:${y}%;animation-delay:-${(d + t).toFixed(2)}s"></i>`).join('')}</span>`;
}
/** the particle layer for a shop card: icon = its .pi name, rar = the chest's rarity, i = the card's index (staggers the cards) */
export function shopFx(icon, rar, i = 0) {
  let fam = FX_LIQUID[icon] ? 'bubble' : Object.keys(FX_FAMILY).find((f) => FX_FAMILY[f].includes(icon));
  if (!fam) fam = /^(relic|j)-/.test(icon) ? 'glint' : 'sparkle'; // relics and jewelry glint
  const n = fam === 'glitter' ? FX_CHEST[rar] || 3 : FX_COUNT[fam];
  const col = FX_LIQUID[icon] ? `;--c:${FX_LIQUID[icon]}` : icon === 'm-scroll' ? ';--c:#3a9ad8' : '';
  return `<span class="fx fx-${fam}${fam === 'glitter' && rar ? ' ' + rar : ''}" style="--d:-${((i * 0.83) % 3).toFixed(2)}s${col}">${'<i></i>'.repeat(n)}</span>`;
}
