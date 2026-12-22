import type { PerkDef } from '../engine/types';

// Upgrades for the night: pick 1 of 3 at rescues 1, 5, 8, 11, 14 and at every act break.
// Six families, so a night can lean into one plan. One line each, no exceptions, and every
// one is good on its own; two from a family are better together.
export const perks: PerkDef[] = [
  // ── Fighter: stand and swing ──
  { id: 'heavy-hands', name: 'Heavy Hands', family: 'fighter', text: 'Your Hits deal +1.', traits: { hitBonus: 1 } },
  { id: 'one-two', name: 'One-Two', family: 'fighter', text: 'Hit twice a turn.', traits: { extraHits: 1 } },
  { id: 'killer-instinct', name: 'Killer Instinct', family: 'fighter', text: '+2 dice when you attack.', traits: { attackDice: 2 } },
  { id: 'payback', name: 'Payback', family: 'fighter', text: 'When {he} hurts you, your next attack deals +2.', traits: { payback: 2 } },
  { id: 'big-finish', name: 'Big Finish', family: 'fighter', text: 'In the Finale, your attacks deal +2.', traits: { finaleDamage: 2 } },
  // ── Runner: never where he is ──
  { id: 'quick-feet', name: 'Quick Feet', family: 'runner', text: '1 free step every turn.', traits: { freeSteps: 1 } },
  { id: 'hit-and-run', name: 'Hit and Run', family: 'runner', text: 'When you attack: 1 free step, and {his} next blow does 1 less.', traits: { hitStep: 1, attackGuard: 1 } },
  { id: 'head-start', name: 'Head Start', family: 'runner', text: 'End a turn away from {him}: +1 nerve next turn.', traits: { safeNerve: 1 } },
  { id: 'shadow', name: 'Shadow', family: 'runner', text: 'End a turn alone and away from {him}: you’re hidden.', traits: { autoHide: true, hideDice: 1 } },
  // ── Protector: strength in numbers ──
  { id: 'follow-me', name: 'Follow Me', family: 'protector', text: '1 more survivor can follow you, and blows do 1 less while anyone’s with you.', traits: { escortCap: 1, crowdGuard: 1 } },
  { id: 'big-heart', name: 'Big Heart', family: 'protector', text: '+2 health, and every rescue heals you 1.', traits: { rescueHeal: 1, toughness: 2 } },
  { id: 'on-a-roll', name: 'On a Roll', family: 'protector', text: 'Every rescue gives you +2 nerve.', traits: { rescueNerve: 2 } },
  { id: 'loud-voice', name: 'Loud Voice', family: 'protector', text: 'Every turn, 1 survivor next door runs to you.', traits: { callStart: 1 } },
  { id: 'for-them', name: 'For All of Them', family: 'protector', text: 'Your Hits deal +1 for every 4 people you’ve saved.', traits: { savedDamage: 1 } },
  // ── Builder: make the place fight for you ──
  { id: 'rigged', name: 'Rigged', family: 'builder', text: 'Each time {he} batters a barricade, {he} takes 3.', traits: { rigged: 3 }, onGain: [{ op: 'barricade', at: 'around', strength: 1 }] },
  { id: 'sharp-wire', name: 'Sharp Wire', family: 'builder', text: 'Your tripwires deal +4.', traits: { snareBonus: 4 }, onGain: [{ op: 'snare', n: 2 }] },
  { id: 'home-alone', name: 'Home Alone', family: 'builder', text: 'Searching a place leaves a tripwire there.', traits: { searchSnare: true } },
  { id: 'dug-in', name: 'Dug In', family: 'builder', text: 'Every turn, a barricade goes up where you stop.', traits: { autoBarricade: 2 } },
  // ── Nerve: keep your head, or don’t ──
  { id: 'nerves-of-steel', name: 'Nerves of Steel', family: 'nerve', text: '+1 nerve every turn.', traits: { nerveBonus: 1 } },
  { id: 'cool-head', name: 'Cool Head', family: 'nerve', text: 'Ignore the first horror each turn.', traits: { ignoreFirstHorror: true } },
  { id: 'ice-water', name: 'Ice Water', family: 'nerve', text: 'While horror is 2 or less, your attacks deal +1.', traits: { calmDamage: 1 }, onGain: [{ op: 'horror', n: -2 }] },
  { id: 'running-on-fear', name: 'Running on Fear', family: 'nerve', text: 'While horror is 4 or more: +2 nerve every turn.', traits: { fearNerve: 2 } },
  { id: 'push-through', name: 'Push Through', family: 'nerve', text: 'Pushing a roll costs no horror.', traits: { freePush: true } },
  { id: 'tough', name: 'Tough as Nails', family: 'nerve', text: '+3 health.', traits: { toughness: 3 } },
  // ── Finder: whatever you can carry ──
  { id: 'keen-eye', name: 'Keen Eye', family: 'finder', text: 'Searching shows 2 more items.', traits: { searchDice: 2 } },
  { id: 'both-hands', name: 'Both Hands Full', family: 'finder', text: 'Keep 1 more item every search.', traits: { keepBonus: 1 } },
  { id: 'packrat', name: 'Packrat', family: 'finder', text: 'Attacks deal +1 for every 4 items you carry.', traits: { packrat: 1 }, onGain: [{ op: 'drawItem', n: 1 }] },
  { id: 'waste-not', name: 'Waste Not', family: 'finder', text: 'Things you find work twice as often.', traits: { doubleUse: true }, onGain: [{ op: 'drawItem', n: 1 }] },
  { id: 'card-shark', name: 'Up Your Sleeve', family: 'finder', text: '1 more card to choose from every turn.', traits: { offerBonus: 1 } },
];

export const FAMILY_NAME = { fighter: 'Fighter', runner: 'Runner', protector: 'Protector', builder: 'Builder', nerve: 'Nerve', finder: 'Finder' } as const;
