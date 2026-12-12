// Roguelike power-ups offered after each battle (sword moveset).
// `icon` is a pixel-icon name from art/ui.px.js (rendered as <i class="pi pi-NAME">).
import { localize } from './i18n.js';

export const UPGRADES = [
  { id: 'sharp', icon: 'sharp', name: 'Sharpened Blade', rarity: 'common', max: 6,
    desc: () => '+1 damage on every attack', apply: (s) => { s.atk += 1; } },
  { id: 'hp', icon: 'hp', name: 'Tough Hide', rarity: 'common', max: 6,
    desc: () => '+6 max HP and heal 6', apply: (s, p) => { s.maxHp += 6; p.hp = Math.min(s.maxHp, p.hp + 6); } },
  { id: 'reflex', icon: 'reflex', name: 'Sharp Eyes', rarity: 'common', max: 3,
    desc: () => 'All timing windows 20% wider', apply: (s) => { s.reflex *= 1.2; } },
  { id: 'combo', icon: 'combo', name: 'Flurry', rarity: 'common', max: 3, needs: 'slash',
    desc: (l) => (l ? 'Slash chains +1 hit' : 'Slash ends with a finisher'),
    apply: (s) => { if (s.finisher) s.combo += 1; else s.finisher = true; } },
  { id: 'crit', icon: 'crit', name: 'Keen Edge', rarity: 'common', max: 4,
    desc: () => '+10% critical chance (x2 dmg)', apply: (s) => { s.crit += 0.1; } },
  { id: 'energy', icon: 'energy', name: 'Deep Breath', rarity: 'common', max: 3,
    desc: () => '+2 max EP and refill EP', apply: (s, p) => { s.maxEp += 2; p.ep = s.maxEp; } },
  { id: 'heal', icon: 'heal', name: 'Second Wind', rarity: 'common', max: 3,
    desc: () => 'Heal 10% more after each battle', apply: (s) => { s.postHeal += 0.1; } },
  { id: 'feet', icon: 'feet', name: 'Light Feet', rarity: 'common', max: 3,
    desc: () => 'Dodge windows 25% wider', apply: (s) => { s.dodgeWin *= 1.25; } },
  { id: 'riposte', icon: 'riposte', name: 'Riposte', rarity: 'uncommon', max: 3,
    desc: () => 'Parry counters deal +75% damage', apply: (s) => { s.counter += 0.75; } },
  { id: 'wall', icon: 'wall', name: 'Steady Guard', rarity: 'uncommon', max: 2,
    desc: (l) => (l ? 'Parry window even wider' : 'Block & parry windows 30% wider'), apply: (s) => { s.blockWin *= 1.3; } },
  { id: 'vamp', icon: 'vamp', name: 'Thirsty Blade', rarity: 'rare', max: 3,
    desc: () => 'Heal 1 HP on every PERFECT', apply: (s) => { s.vamp += 1; } },
  { id: 'fire', icon: 'fire', name: 'Flame Blade', rarity: 'rare', max: 3,
    desc: (l) => (l ? 'Burns deal +1 damage per turn' : 'Slashes set enemies on fire'), apply: (s) => { s.burn += 1; } },
  { id: 'thorns', icon: 'thorns', name: 'Spiked Pauldrons', rarity: 'uncommon', max: 3,
    desc: () => 'Enemies you block or parry take 2 damage', apply: (s) => { s.thorns += 1; } },
  { id: 'adrenaline', icon: 'adrenaline', name: 'Adrenaline', rarity: 'uncommon', max: 2,
    desc: () => 'Perfect dodges give +1 EP', apply: (s) => { s.dodgeEp += 1; } },
  // Snowpeak power-ups (offered only in Snowpeak)
  { id: 'cocoa', icon: 'cocoa', name: 'Hot Cocoa', rarity: 'common', max: 1, zone: 'snow',
    desc: () => 'Cold builds half as fast', apply: (s) => { s.cocoa = true; } },
  { id: 'icepick', icon: 'icepick', name: 'Ice Pick', rarity: 'common', max: 1, zone: 'snow',
    desc: () => '+2 damage against ice armour', apply: (s) => { s.icePick = true; } },
  { id: 'scarf', icon: 'scarf', name: 'Thermal Scarf', rarity: 'uncommon', max: 1, zone: 'snow',
    desc: () => 'No Cold for the first 3 rounds of a battle', apply: (s) => { s.scarf = true; } },
  { id: 'frozenedge', icon: 'frozen-edge', name: 'Frozen Edge', rarity: 'rare', max: 1, zone: 'snow',
    desc: () => 'Perfect hits may freeze the enemy', apply: (s) => { s.frozenEdge = true; } },
  { id: 'avalanche', icon: 'avalanche', name: 'Avalanche', rarity: 'rare', max: 1, zone: 'snow', needs: 'whirl',
    desc: () => 'Whirlwind hits one extra time', apply: (s) => { s.whirlHits += 1; } },
  { id: 'glacier', icon: 'glacier-heart', name: 'Glacier Heart', rarity: 'epic', max: 1, zone: 'snow',
    desc: () => 'Blocks heal 1 HP and you take 1 less damage', apply: (s) => { s.glacier = true; } },
  // Red Rift power-ups (offered only in the Rift; tremors and burns: src/battle.js tremorRound / strike)
  { id: 'steadyboots', icon: 'feet', name: 'Steady Boots', rarity: 'common', max: 1, zone: 'rift',
    desc: () => 'Tremors no longer make the rings wobble', apply: (s) => { s.steady = true; } },
  { id: 'salve', icon: 'antidote', name: 'Cooling Salve', rarity: 'common', max: 1, zone: 'rift',
    desc: () => 'Burns on you last 1 turn less', apply: (s) => { s.salve = true; } },
  { id: 'seismic', icon: 'avalanche', name: 'Seismic Strike', rarity: 'rare', max: 1, zone: 'rift',
    desc: () => 'A PERFECT in a tremor round hits every enemy for half damage', apply: (s) => { s.seismic = true; } },
  { id: 'moltencore', icon: 'burn', name: 'Molten Core', rarity: 'epic', max: 1, zone: 'rift',
    desc: () => 'Your burns never go out, and fire never hurts you', apply: (s) => { s.moltenCore = true; } },
  // Sunscorch Desert power-ups (offered only in the Desert)
  { id: 'juice', icon: 'juice', name: 'Cactus Juice', rarity: 'common', max: 2, zone: 'desert',
    desc: () => 'Heal 1 HP at the start of each of your turns', apply: (s) => { s.juice = (s.juice || 0) + 1; } },
  { id: 'treasure', icon: 'treasure', name: 'Treasure Hunter', rarity: 'common', max: 1, zone: 'desert',
    desc: () => '+25% gold', apply: (s) => { s.treasure = true; } },
  { id: 'sunblade', icon: 'sunblade', name: 'Sunblade', rarity: 'rare', max: 1, zone: 'desert',
    desc: () => '+2 damage during the day', apply: (s) => { s.sunblade = true; } },
  { id: 'miragestep', icon: 'mirage-step', name: 'Mirage Step', rarity: 'rare', max: 1, zone: 'desert',
    desc: () => 'Perfect dodges strike back', apply: (s) => { s.mirageStep = true; } },
  { id: 'antidote', icon: 'antidote', name: 'Antidote', rarity: 'uncommon', max: 1, zone: 'desert',
    desc: () => 'Immune to poison and scorching', apply: (s) => { s.antidote = true; } },
  { id: 'cloak', icon: 'cloak', name: 'Sandstorm Cloak', rarity: 'epic', max: 1, zone: 'desert',
    desc: () => "Each enemy's first attack may miss", apply: (s) => { s.cloak = true; } },
  // Whisper Forest power-ups (offered only in the Forest)
  { id: 'snack', icon: 'snack', name: 'Mushroom Snack', rarity: 'common', max: 2, zone: 'forest',
    desc: () => 'Heal 3 HP at the start of every battle', apply: (s) => { s.snack = (s.snack || 0) + 3; } },
  { id: 'forager', icon: 'forager', name: 'Forager', rarity: 'common', max: 3, zone: 'forest',
    desc: () => '+1 gold per knockout', apply: (s) => { s.forager = (s.forager || 0) + 1; } },
  { id: 'sap', icon: 'sap', name: 'Sap Shield', rarity: 'uncommon', max: 1, zone: 'forest',
    desc: () => 'The first hit you take each battle is blocked', apply: (s) => { s.sap = true; } },
  { id: 'owleyes', icon: 'owl-eyes', name: 'Owl Eyes', rarity: 'uncommon', max: 1, zone: 'forest',
    desc: () => 'Timing windows 25% wider at night', apply: (s) => { s.owlEyes = true; } },
  { id: 'bramble', icon: 'bramble', name: 'Bramble Skin', rarity: 'uncommon', max: 2, zone: 'forest',
    desc: () => 'Enemies take 1 damage when they hit you', apply: (s) => { s.bramble = (s.bramble || 0) + 1; } },
  { id: 'wildheart', icon: 'wild-heart', name: 'Wild Heart', rarity: 'epic', max: 1, zone: 'forest',
    desc: () => 'Below half HP your attacks deal +50%', apply: (s) => { s.wildHeart = true; } },
  { id: 'hotstreak', icon: 'hotstreak', name: 'Hot Streak', rarity: 'rare', max: 2,
    desc: () => 'Streak can go 2 higher; every 3rd perfect gives 1 EP', apply: (s) => { s.streakCap += 2; s.streakEp = true; } },
  { id: 'battery', icon: 'battery', name: 'Second Heart', rarity: 'epic', max: 2,
    desc: () => '+1 EP regen every turn', apply: (s) => { s.epRegen += 1; } },
  { id: 'guard', icon: 'guard', name: 'Iron Skin', rarity: 'epic', max: 2,
    desc: () => 'Take 1 less damage from every hit', apply: (s) => { s.guard += 1; } },
  { id: 'heavy', icon: 'heavy', name: 'Giant\'s Grip', rarity: 'epic', max: 2, needs: 'cleave',
    desc: () => 'Cleave costs 1 less EP and hits harder', apply: (s) => { s.cleaveCost = Math.max(1, s.cleaveCost - 1); s.cleaveBonus += 1; } },
  // axe power-ups (only once you have the move)
  { id: 'heavyhead', icon: 'heavyhead', name: 'Heavy Head', rarity: 'epic', max: 2, needs: 'overhead',
    desc: () => 'Overhead costs 1 less EP and hits harder', apply: (s) => { s.overheadCost = Math.max(1, s.overheadCost - 1); s.overheadBonus += 1; } },
  { id: 'boomerang', icon: 'boomerang', name: 'Boomerang', rarity: 'rare', max: 1, needs: 'throw',
    desc: () => 'Throw bounces to a second enemy', apply: (s) => { s.throwBounce = 1; } },
  { id: 'widearc', icon: 'widearc', name: 'Wide Arc', rarity: 'uncommon', max: 2, needs: 'sweep',
    desc: () => 'Sweep costs 1 less EP', apply: (s) => { s.sweepCost = Math.max(1, s.sweepCost - 1); } },
  // SPEAR power-ups (only once you have the move)
  { id: 'longshaft', icon: 'longshaft', name: 'Long Shaft', rarity: 'uncommon', max: 2, needs: 'thrust',
    desc: () => 'Thrust pokes one more time', apply: (s) => { s.thrustHits += 1; } },
  { id: 'ironroot', icon: 'ironroot', name: 'Iron Root', rarity: 'rare', max: 1, needs: 'brace',
    desc: () => 'Brace counters harder and gives +1 more EP', apply: (s) => { s.braceMult += 1.5; s.braceEp += 1; } },
  { id: 'impale', icon: 'impale', name: 'Impale', rarity: 'epic', max: 2, needs: 'skewer',
    desc: () => 'Skewer costs 1 less EP and hits harder', apply: (s) => { s.skewerCost = Math.max(1, s.skewerCost - 1); s.skewerBonus += 1; } },
  // /SPEAR
  { id: 'whirl', icon: 'cyclone', name: 'Cyclone', rarity: 'epic', max: 2, needs: 'whirl',
    desc: () => 'Whirlwind costs 1 less EP and hits twice', apply: (s) => { s.whirlCost = Math.max(1, s.whirlCost - 1); s.whirlHits += 1; } },
  // ---- BOW power-ups (only once you have the move) ----
  { id: 'splitarrow', icon: 'splitarrow', name: 'Split Arrow', rarity: 'uncommon', max: 2, needs: 'quickshot',
    desc: () => 'Quick Shot looses one more arrow', apply: (s) => { s.shots += 1; } },
  { id: 'longdraw', icon: 'longdraw', name: 'Long Draw', rarity: 'epic', max: 2, needs: 'aimed',
    desc: () => 'Aimed Shot costs 1 less EP and hits harder', apply: (s) => { s.aimedCost = Math.max(1, s.aimedCost - 1); s.aimedBonus += 1; } },
  { id: 'arrowstorm', icon: 'arrowstorm', name: 'Arrow Storm', rarity: 'rare', max: 1, needs: 'volley',
    desc: () => 'Volley rains down a second time', apply: (s) => { s.volleyWaves += 1; } },
  { id: 'barbed', icon: 'barbed', name: 'Heavy Arrows', rarity: 'uncommon', max: 1, needs: 'knock',
    desc: () => 'Knockback Shot knocks monsters 2 steps back', apply: (s) => { s.knockPush = 2; } },
  // bow-only (weapon: offered only on a bow run): the distance game starts further out
  { id: 'longrange', icon: 'focus', name: 'Eagle Eye', rarity: 'rare', max: 1, weapon: 'bow',
    desc: () => 'Monsters start every battle 2 steps away', apply: (s) => { s.startDist = 2; } },
  // ---- end BOW ----
  // KATANA power-ups (only once you have the move)
  { id: 'flowing', icon: 'flowing', name: 'Flowing Blade', rarity: 'uncommon', max: 2, needs: 'swift',
    desc: () => 'Swift Cut cuts +1 time', apply: (s) => { s.swiftHits += 1; } },
  { id: 'honed', icon: 'honed', name: 'Honed Draw', rarity: 'epic', max: 2, needs: 'iaido',
    desc: () => 'Iaido PERFECT hits +1x harder', apply: (s) => { s.iaidoBonus += 1; } },
  { id: 'gale', icon: 'gale', name: 'Gale', rarity: 'rare', max: 1, needs: 'wind',
    desc: () => 'Wind Slash sends a second wave', apply: (s) => { s.windWaves += 1; } },
  // /KATANA
  // ---- SIGNATURE power-ups (src/signature.js; effects in src/battle.js "---- SIGNATURE") ----
  { id: 'focuscharm', icon: 'focuscharm', name: 'Focus Charm', rarity: 'common', max: 2,
    desc: () => 'Your signature needs 1 less step', apply: (s) => { s.sigFocus = (s.sigFocus || 0) + 1; } },
  { id: 'battlehymn', icon: 'battlehymn', name: 'Battle Hymn', rarity: 'common', max: 2,
    desc: () => 'Start every fight with 1 signature step filled', apply: (s) => { s.sigStart = (s.sigStart || 0) + 1; } },
  // one per weapon, sold at the forge like the move upgrades (weapon: only on that weapon's runs)
  { id: 'stormedge', icon: 'stormedge', name: 'Storm Edge', rarity: 'rare', max: 1, weapon: 'sword',
    desc: () => 'Blade Storm also sets monsters on fire', apply: (s) => { s.sigBurn = true; } },
  { id: 'aftershock', icon: 'aftershock', name: 'Aftershock', rarity: 'rare', max: 1, weapon: 'axe',
    desc: () => 'Earthsplitter stuns for 2 turns', apply: (s) => { s.sigStun = 2; } },
  { id: 'barbedrain', icon: 'barbedrain', name: 'Barbed Rain', rarity: 'rare', max: 1, weapon: 'bow',
    desc: () => 'Sky Rain also poisons', apply: (s) => { s.sigPoison = true; } },
  { id: 'impaler', icon: 'impaler', name: 'Impaler', rarity: 'rare', max: 1, weapon: 'spear',
    desc: () => 'Dragon Lance heals 1 HP per monster hit', apply: (s) => { s.sigHeal = 1; } },
  { id: 'seconddraw', icon: 'seconddraw', name: 'Second Draw', rarity: 'rare', max: 1, weapon: 'katana',
    desc: () => 'An Iaido Flash execute refills the meter at once', apply: (s) => { s.sigRedraw = true; } },
  // ---- /SIGNATURE ----
];

localize(UPGRADES, 'up'); // name/desc follow the language setting

const WEIGHT = { common: 10, uncommon: 7, rare: 4, epic: 2 };

/** `moves`: the moves the hero has this run; upgrades for a move he hasn't found yet are skipped.
 *  `rarities`: only offer these (e.g. ['rare', 'epic'] after a shiny monster) */
export function rollChoices(levels, count = 3, rng = Math.random, moves = null, zone = null, rarities = null, weapon = null) {
  const pool = UPGRADES.filter((u) => (levels[u.id] || 0) < u.max && (!u.needs || !moves || moves.has(u.needs)) && (!u.zone || u.zone === zone)
    && (!u.weapon || u.weapon === weapon)
    && (!rarities || rarities.includes(u.rarity)));
  const picks = [];
  while (picks.length < count && pool.length) {
    const total = pool.reduce((a, u) => a + WEIGHT[u.rarity], 0);
    let r = rng() * total;
    let i = 0;
    for (; i < pool.length; i++) {
      r -= WEIGHT[pool[i].rarity];
      if (r <= 0) break;
    }
    picks.push(pool.splice(Math.min(i, pool.length - 1), 1)[0]);
  }
  return picks;
}

export function baseStats() {
  return {
    maxHp: 20,
    atk: 3,
    maxEp: 5,
    epRegen: 1,
    reflex: 1,
    dodgeWin: 1,
    blockWin: 1,
    combo: 3,
    crit: 0.05,
    counter: 1,
    vamp: 0,
    burn: 0,
    thorns: 0,
    guard: 0,
    dodgeEp: 0, // perfect dodges give EP only with the Adrenaline power-up
    noChip: false,
    lungeCost: 2,
    cleaveCost: 3,
    cleaveBonus: 0, // Cleave full charge = x4.5 + this
    finisher: false,
    overheadCost: 2,
    overheadBonus: 0, // Overhead full charge = x4 + this
    throwCost: 2,
    throwBounce: 0,
    sweepCost: 3,
    whirlCost: 4,
    whirlHits: 1,
    // SPEAR
    thrustHits: 2, // Thrust pokes
    vaultCost: 2,
    spinCost: 3, // Spin Sweep
    braceMult: 2.5, // Brace counter = atk x this
    braceEp: 1,
    skewerCost: 3,
    skewerBonus: 0, // Skewer full charge = x3.5 + this
    // /SPEAR
    // BOW
    shots: 3, // Quick Shot arrows (the sword's Slash hits 3 times too)
    aimedCost: 2,
    aimedBonus: 0, // Aimed Shot full draw = x3.5 + this
    volleyCost: 3,
    volleyWaves: 1,
    leapCost: 2, // Leap Shot (every monster +1 distance)
    knockCost: 1, // Knockback Shot
    knockPush: 1, // steps it knocks back (Heavy Arrows: 2)
    startDist: 1, // DISTANCE: the steps away monsters start at (Eagle Eye: 2; never more than 2)
    postHeal: 0.08, // small patch-up after each battle; real healing comes from campfires, potions, relics
    streakCap: 5,
    // KATANA
    iaidoCost: 2,
    iaidoBonus: 0, // Iaido PERFECT = x3 + this (then x2 crit)
    thousandCost: 3,
    windCost: 3,
    windWaves: 1,
    swiftHits: 0, // Swift Cut = 2 cuts + this
    // /KATANA
  };
}
