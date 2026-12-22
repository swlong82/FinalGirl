import type { Effect, TwistDef } from '../engine/types';

// Tonight's twist: every night draws one. One line, and it changes the plan.
// `unlock` names the goal (src/meta/goals.ts) that adds it to the draw.
export const twists: TwistDef[] = [
  { id: 'blood-moon', name: 'Blood Moon', text: 'Everyone hits harder: you +1, {him} +1.', traits: { damageBonus: 1 }, ongoing: { killerAttack: 1 } },
  { id: 'full-house', name: 'Full House', text: '4 more people are here tonight.', special: 'fullHouse' },
  { id: 'slow-burn', name: 'Slow Burn', text: '{He} moves 1 slower, but {his} blood is already up.', ongoing: { killerMove: -1 }, special: 'slowBurn' },
  { id: 'garage-sale', name: 'Garage Sale', text: 'Searching shows 2 more items.', ongoing: { searchDice: 2 } },
  { id: 'wide-awake', name: 'Wide Awake', text: '+1 nerve every turn, and you start out scared.', traits: { nerveBonus: 1 }, setup: [{ op: 'horror', n: 3 }] },
  { id: 'early-show', name: 'Early Show', text: 'Acts One and Two are a turn shorter. Start with an upgrade.', special: 'earlyShow' },
  { id: 'one-way-out', name: 'One Way Out', text: 'One exit is locked until Act Two.', special: 'oneWayOut', unlock: 'save-5' },
  { id: 'boarded-up', name: 'Boarded Up', text: 'Three places are already barricaded.', special: 'boards', unlock: 'first-win' },
  { id: 'home-movies', name: 'Somebody Got Here First', text: 'Three tripwires are already set.', special: 'snares', unlock: 'knockdown-early' },
  { id: 'bad-company', name: 'Bad Company', text: 'Every act, {he} brings a friend. Start with an upgrade.', special: 'company', unlock: 'win-midnight' },
  { id: 'old-wound', name: 'Old Wound', text: '{He} starts 5 health down. You start 1 down.', special: 'oldWound', unlock: 'three-killers' },
  { id: 'full-pockets', name: 'Full Pockets', text: 'Start with 2 more cards.', special: 'pockets', unlock: 'finale-3' },
  { id: 'lights-out', name: 'Lights Out', text: 'You can’t hear {him} coming: no footsteps to go by.', special: 'deepDark', unlock: 'win-nightmare' },
];

/** A keepsake: one small thing she brings along. The first is hers from the start; goals add the rest. */
export interface Keepsake {
  id: string;
  name: string;
  text: string;
  effects?: Effect[];
  cards?: string[];
  unlock?: string;
}
export const KEEPSAKES: Keepsake[] = [
  { id: 'none', name: 'Nothing', text: 'Just you.' },
  { id: 'photo', name: 'Old Photo', text: 'Start calm: horror −1.', effects: [{ op: 'horror', n: -1 }] },
  { id: 'pocketknife', name: 'Pocket Knife', text: 'Start with a Cheap Shot.', cards: ['cheapshot'], unlock: 'first-win' },
  { id: 'fishing-line', name: 'Fishing Line', text: 'Start with a Tripwire.', cards: ['tripwire'], unlock: 'save-10' },
  { id: 'sneakers', name: 'Good Sneakers', text: 'Start with a Sprint.', cards: ['sprint'], unlock: 'save-8' },
  { id: 'lucky-coin', name: 'Lucky Coin', text: 'Start with a Dodge.', cards: ['dodge'], unlock: 'unhurt-act' },
  { id: 'backpack', name: 'Packed Bag', text: 'Start with an item.', effects: [{ op: 'drawItem', n: 1 }], unlock: 'one-family' },
];
