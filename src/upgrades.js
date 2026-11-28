// Upgrade cards offered between rooms. `apply` mutates the player stats.
export const UPGRADES = [
  { id: 'iron', icon: '🥊', name: 'Iron Gloves', rarity: 'common', max: 8,
    desc: (l) => `+25% punch damage`, apply: (s) => { s.damage *= 1.25; } },
  { id: 'jab', icon: '⚡', name: 'Quick Jabs', rarity: 'common', max: 6,
    desc: () => `Punch 18% faster`, apply: (s) => { s.attackCooldown *= 0.82; } },
  { id: 'reach', icon: '📏', name: 'Long Arms', rarity: 'common', max: 5,
    desc: () => `+20% punch reach`, apply: (s) => { s.range *= 1.2; } },
  { id: 'speed', icon: '👟', name: 'Bouncy Rubber', rarity: 'common', max: 5,
    desc: () => `+12% move speed`, apply: (s) => { s.speed *= 1.12; } },
  { id: 'hp', icon: '❤️', name: 'Thick Skin', rarity: 'common', max: 6,
    desc: () => `+1 max heart and heal fully`, apply: (s, p) => { s.maxHp += 1; p.hp = s.maxHp; } },
  { id: 'crit', icon: '🎯', name: 'Lucky Knuckles', rarity: 'common', max: 5,
    desc: () => `+12% critical chance (x2 dmg)`, apply: (s) => { s.crit += 0.12; } },
  { id: 'knock', icon: '💨', name: 'Haymaker', rarity: 'common', max: 4,
    desc: () => `Knock enemies much further`, apply: (s) => { s.knockback *= 1.5; } },
  { id: 'shock', icon: '💥', name: 'Shockwave', rarity: 'rare', max: 4,
    desc: (l) => l === 0 ? `Punches explode, hitting nearby enemies` : `Bigger, stronger shockwaves`,
    apply: (s) => { s.shockwave += 1; } },
  { id: 'double', icon: '✌️', name: 'Double Tap', rarity: 'rare', max: 3,
    desc: () => `+30% chance to punch twice`, apply: (s) => { s.doublePunch += 0.3; } },
  { id: 'fire', icon: '🔥', name: 'Fire Fists', rarity: 'rare', max: 4,
    desc: (l) => l === 0 ? `Punches set enemies on fire` : `Fire burns hotter`,
    apply: (s) => { s.burn += 1; } },
  { id: 'dash', icon: '🌀', name: 'Spin Dash', rarity: 'rare', max: 3,
    desc: (l) => l === 0 ? `Dashing damages enemies you touch` : `Dash hits harder, recharges faster`,
    apply: (s) => { s.dashDamage += 1; s.dashCooldown *= 0.85; } },
  { id: 'vamp', icon: '🧛', name: 'Vampire Kiss', rarity: 'rare', max: 3,
    desc: () => `Heal 1 heart every ${'{n}'} knockouts`.replace('{n}', ''), apply: (s) => { s.lifesteal += 1; } },
  { id: 'orbit', icon: '🪐', name: 'Orbiting Glove', rarity: 'epic', max: 4,
    desc: (l) => `A spare glove circles you, smacking enemies`, apply: (s) => { s.orbit += 1; } },
  { id: 'thorns', icon: '🌵', name: 'Spiky Rubber', rarity: 'epic', max: 3,
    desc: () => `Enemies that touch you take big damage`, apply: (s) => { s.thorns += 1; } },
  { id: 'giant', icon: '🦍', name: 'Mega Punch', rarity: 'epic', max: 2,
    desc: () => `Every 5th punch deals x4 damage`, apply: (s) => { s.megaPunch += 1; } },
];

// nicer text for vampire
UPGRADES.find((u) => u.id === 'vamp').desc = (l) => `Heal 1 heart every ${Math.max(4, 12 - (l + 1) * 3)} knockouts`;

const WEIGHT = { common: 10, rare: 5, epic: 2 };

export function rollChoices(levels, count = 3, rng = Math.random) {
  const pool = UPGRADES.filter((u) => (levels[u.id] || 0) < u.max);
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
    maxHp: 5,
    speed: 6,
    damage: 10,
    attackCooldown: 0.5,
    range: 2.6,
    crit: 0.05,
    knockback: 5,
    shockwave: 0,
    doublePunch: 0,
    burn: 0,
    dashDamage: 0,
    dashCooldown: 1.6,
    lifesteal: 0,
    orbit: 0,
    thorns: 0,
    megaPunch: 0,
  };
}
