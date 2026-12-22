import type { ActionCardDef } from '../engine/types';

// Trick cards. Walking, searching and hitting are always there (1 nerve each); these are the
// extras: after his turn she picks 1 of 3, holds up to 4, and uses each one once. Every card
// is one short line, and every one does something good. The first tag is its job: the three
// on offer always do different jobs.
export const coreActions: ActionCardDef[] = [
  // ── Move ──
  { id: 'sprint', name: 'Sprint', cost: 1, kind: 'action', tags: ['move'], roll: false, always: [{ op: 'steps', n: 3 }], text: '3 free steps.', flavor: 'Lungs burning, legs pumping.', copies: 3 },
  { id: 'getaway', name: 'Run for It', cost: 1, kind: 'action', tags: ['move'], roll: false, always: [{ op: 'teleportHeroine', to: 'exit' }], text: 'Straight to the nearest exit, with everyone here.', flavor: 'Don’t look back. Don’t stop.', copies: 2 },
  { id: 'adrenaline', name: 'Adrenaline', cost: 0, kind: 'action', tags: ['nerve'], roll: false, always: [{ op: 'nerve', n: 2 }], text: '+2 nerve.', flavor: 'Heart hammering.', copies: 2 },

  // ── Fight ──
  { id: 'fullswing', name: 'Full Swing', cost: 2, kind: 'action', tags: ['attack'], roll: true, req: 'reach', great: [{ op: 'damage', n: 5 }], good: [{ op: 'damage', n: 3 }], fail: [{ op: 'damage', n: 1 }], text: 'A big hit: 1, 3 or 5 damage.', flavor: 'Plant your feet and put everything behind it.', copies: 3 },
  { id: 'cheapshot', name: 'Cheap Shot', cost: 1, kind: 'action', tags: ['attack'], roll: false, req: 'reach', always: [{ op: 'damage', n: 2 }], text: '2 damage. Can’t miss.', flavor: 'Fight dirty. {He} is.', copies: 3 },
  { id: 'kick', name: 'Kick {Him} Back', cost: 1, kind: 'action', tags: ['attack', 'lure'], roll: false, req: 'killerHere', always: [{ op: 'damage', n: 1 }, { op: 'killerMove', toward: 'lair', steps: 2 }], text: '1 damage and {he} goes 2 back.', flavor: 'Get off me!', copies: 2 },
  { id: 'throw', name: 'Throw Something', cost: 0, kind: 'action', tags: ['focus', 'attack'], roll: false, req: 'killerNear', always: [{ op: 'killerDamage', n: 2 }], text: '2 damage, from up to 1 step away.', flavor: 'A bottle. A brick. A toaster. Anything.', copies: 2 },
  { id: 'psych', name: 'Psych Up', cost: 0, kind: 'action', tags: ['focus'], roll: false, always: [{ op: 'mod', key: 'damage', n: 3 }], text: 'Your next attack this turn deals +3.', flavor: 'One. Two. Three.', copies: 2 },
  { id: 'gangup', name: 'Gang Up', cost: 1, kind: 'action', tags: ['attack'], roll: false, req: 'reach', always: [{ op: 'gangUp' }], text: '1 damage, +1 for each survivor with you.', flavor: '“There’s more of us than him!”', copies: 1 },

  // ── Defend ──
  { id: 'dodge', name: 'Dodge', cost: 0, kind: 'reaction', tags: ['reaction'], roll: false, always: [{ op: 'block', n: 99 }], text: 'When {he} attacks: {he} misses.', flavor: 'The blade bites the wall, not you.', copies: 4 },
  { id: 'counter', name: 'Counter', cost: 0, kind: 'reaction', tags: ['reaction', 'attack'], roll: false, always: [{ op: 'block', n: 1 }, { op: 'counter', n: 3 }], text: 'When {he} attacks: block 1, hit back for 3.', flavor: 'Step inside {his} swing.', copies: 3 },
  { id: 'trip', name: 'Trip {Him}', cost: 1, kind: 'action', tags: ['lure'], roll: false, req: 'killerNear', always: [{ op: 'killerStun', n: 1 }], text: '{He} loses {his} next move.', flavor: 'Down you go.', copies: 2 },
  { id: 'hide', name: 'Hide', cost: 1, kind: 'action', tags: ['hide'], roll: false, req: 'killerAway', always: [{ op: 'hide' }], text: 'Hidden for {his} turn. In the same room, {he} may still find you.', flavor: 'Under the bed. In the closet. Don’t breathe.', copies: 2 },
  { id: 'barricade', name: 'Barricade', cost: 1, kind: 'action', tags: ['barricade'], roll: false, req: 'killerAway', always: [{ op: 'barricade', at: 'here', strength: 3 }], text: 'Block this place: costs {him} 3 moves.', flavor: 'Everything that isn’t nailed down, against the door.', copies: 2 },
  { id: 'tripwire', name: 'Tripwire', cost: 1, kind: 'action', tags: ['barricade'], roll: false, always: [{ op: 'snare', n: 4 }], text: 'Set it here. Next enemy in: 4 damage, and {he} stops.', flavor: 'Fishing line, two nails and a paint can.', copies: 3 },

  // ── Recover ──
  { id: 'breather', name: 'Catch Your Breath', cost: 1, kind: 'action', tags: ['heal'], roll: false, always: [{ op: 'heal', n: 3 }], text: 'Heal 3.', flavor: 'Bind it tight. Keep going.', copies: 3 },
  { id: 'calm', name: 'Deep Breath', cost: 0, kind: 'action', tags: ['calm'], roll: false, always: [{ op: 'horror', n: -3 }], text: 'Horror −3.', flavor: 'You are still alive. Hold on to that.', copies: 2 },

  // ── People and places ──
  { id: 'overhere', name: 'Over Here!', cost: 0, kind: 'action', tags: ['rally'], roll: false, req: 'survivorsNear', always: [{ op: 'rally', n: 3 }], text: '3 survivors next door run to you.', flavor: '“This way! Come on!”', copies: 2 },
  { id: 'everybodyout', name: 'Everybody Out!', cost: 1, kind: 'action', tags: ['rally'], roll: false, always: [{ op: 'evacuate' }], text: 'Every survivor takes 1 step to an exit. Any who reach it are out.', flavor: 'Pull the alarm.', copies: 2 },
  { id: 'bottle', name: 'Make a Noise', cost: 0, kind: 'action', tags: ['lure'], roll: false, always: [{ op: 'killerMove', toward: 'lair', steps: 2 }], text: '{He} walks 2 steps back toward {his} lair.', flavor: 'Glass breaking, somewhere that isn’t here.', copies: 2 },
  { id: 'ransack', name: 'Ransack', cost: 1, kind: 'action', tags: ['search'], roll: false, req: 'searchSpace', always: [{ op: 'search', draw: 4, keep: 2 }], text: 'Look at 4 items here, keep 2.', flavor: 'Tear the place apart.', copies: 3 },
];
