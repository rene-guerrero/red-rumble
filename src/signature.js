// WEAPON SIGNATURES: every weapon has one big move, charged by playing the weapon's own way (src/battle.js,
// "---- SIGNATURE"). All the numbers live here so tuning happens in one place; the aim is about one per fight.
//   by     what fills the meter: 'perfect' (PERFECT attack presses), 'hurt' (damage you take), 'hit' (attack presses
//          that land, broken by getting hit), 'parry', 'dodge' (any dodge, perfect or not)
//   need   steps to fill it (Focus Charm: 1 less each level, never below SIG_MIN_NEED)
//   per    points of `by` for one step (the axe counts damage taken: 2 HP = 1 step, so 5 steps = 10 HP)
//   mult   damage of one hit, x attack (rollAtk). Every signature hit lands as a crit-coloured PERFECT blow
//   color  the meter, the glow on Miro and the move's sparks
import { t } from './i18n.js';

export const SIG = {
  sword: { by: 'perfect', need: 5, per: 1, mult: 2.2, all: true, icon: 'sig-sword', color: '#ffe08a', dark: '#b8791f' },
  axe: { by: 'hurt', need: 5, per: 2, mult: 5, all: false, stun: 1, icon: 'sig-axe', color: '#f08a6e', dark: '#8e2a2a' },
  bow: { by: 'hit', need: 4, per: 1, mult: 2, all: true, pierce: true, icon: 'sig-bow', color: '#a8d86a', dark: '#3e7a3a' },
  spear: { by: 'parry', need: 2, per: 1, mult: 3.2, all: true, pierce: true, icon: 'sig-spear', color: '#a6d8f5', dark: '#2f5a96' },
  katana: { by: 'dodge', need: 3, per: 1, mult: 4, all: false, pierce: true, exec: 0.3, icon: 'sig-katana', color: '#b79af0', dark: '#5a3a8e' },
};
export const SIG_MIN_NEED = 2;
export const SIG_ECHO = 0.5;      // Echo Stone: the second go hits for this much
export const SIG_HUNGER = 3;      // Hunger Gem: HP per signature kill
export const SIG_GOLD = 1;        // Gold Edge: gold per signature hit (paid on the pay screen)
export const SIG_SIGIL_EP = 2;    // Burning Sigil: EP cost (the meter is left half full)
export const SIG_STORM_BURN = 2;  // Storm Edge: burn damage per turn
export const SIG_POISON = [3, 1]; // Barbed Rain: [turns, damage per turn]

export const sigOf = (weapon) => SIG[weapon] || SIG.sword;
/** the signature's name, e.g. "Blade Storm" */
export const sigTitle = (weapon) => t(`sig.${SIG[weapon] ? weapon : 'sword'}.n`);
/** "Signature: Blade Storm (5 PERFECTs) hits every monster..." for the weapon picker and the collection */
export const sigLine = (weapon) => {
  const s = sigOf(weapon);
  return t('sig.line', { name: t(`sig.${weapon}.n`), how: t('sig.by.' + s.by, { n: s.need * s.per }), what: t(`sig.${weapon}.d`) });
};
