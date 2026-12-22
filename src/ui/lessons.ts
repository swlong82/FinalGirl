// What the game teaches, one line at a time. There are no pop-ups: the voice line above the
// buttons says the lesson the first time its moment comes, and the next good tap glows.
// A lesson is spent once the player has acted on it. 22 words or fewer (a test checks).
import { canReach, gimmick, isSearch, inHisReach, killerHeard, killerSeen, npcAt, ruleAction, hasTag, PERK_AT } from '../engine/rules';
import type { Action, Content, GameState } from '../engine/types';

export interface Lesson {
  id: string;
  text: string;
  when: (c: Content, s: GameState) => boolean;
  /** Only when this is what the guide would do next, so the words and the glow always agree. */
  about?: Action['type'];
  /** About this map or this killer: even veterans see it once. */
  mechanic?: boolean;
}

const calm = (s: GameState) => s.phase === 'action' && !s.pending && !s.outcome;
const at = (c: Content, s: GameState, kind: string) => calm(s) && c.location.rule.kind === kind;
const atSpot = (c: Content, s: GameState) => {
  const ra = ruleAction(c);
  return !!ra && hasTag(c, s.heroine.loc, ra.tag);
};

export const LESSONS: Lesson[] = [
  // ── Only true right now ──
  { id: 'rule-bus-here', mechanic: true, text: 'The bus is here. Anyone at the shelter when you end your turn gets out.', when: (c, s) => at(c, s, 'bus') && !!s.env.bus },
  { id: 'rule-stoke', about: 'ruleAct', mechanic: true, text: 'The fire is low. Stoke it from here to keep {him} out.', when: (c, s) => at(c, s, 'campfire') && (s.env.fuel ?? 0) <= 1 && atSpot(c, s) && !s.killer.finale },
  { id: 'rule-override', mechanic: true, text: 'This is the override: 1 nerve here swaps which shutters are down.', when: (c, s) => at(c, s, 'shutters') && atSpot(c, s) },
  // ── The basics, in the order a night brings them up ──
  { id: 'walk', about: 'step', text: 'Tap a glowing place to walk there. The tag on it shows what the step costs.', when: (_c, s) => calm(s) && s.round <= 2 },
  { id: 'follow', about: 'step', text: 'They’re with you now. Walk to a green EXIT and they’re saved.', when: (_c, s) => calm(s) && npcAt(s, s.heroine.loc) > 0 && s.killer.loc !== s.heroine.loc },
  { id: 'search', about: 'search', text: 'You can search here. A weapon makes every Hit stronger.', when: (c, s) => calm(s) && isSearch(c, s.heroine.loc) && !s.heroine.searched && s.heroine.nerve > 0 },
  { id: 'end', text: 'Nerve you don’t spend softens {his} hit, 1 each. Only a card like Dodge stops it.', when: (_c, s) => calm(s) && s.heroine.nerve === 1 },
  { id: 'cards', text: 'Cards at the bottom are one-time tricks. They do exactly what they say.', when: (_c, s) => calm(s) && s.round === 2 },
  { id: 'reach', text: 'If {he} can reach you, {he} comes for you. Get further away, or be ready.', when: (c, s) => calm(s) && !s.killer.down && s.round >= 2 && inHisReach(c, s) },
  { id: 'unseen', text: 'You only see {him} next door. Red rings: where the footsteps could be.', when: (c, s) => calm(s) && !s.killer.down && !killerSeen(c, s) && killerHeard(c, s) === 'close' },
  { id: 'hit', about: 'hit', text: '{He}’s in reach. Hit {him} once a turn, and empty {his} bar to knock {him} down.', when: (c, s) => calm(s) && canReach(c, s) },
  { id: 'saved', text: `Saving people makes you stronger: ${PERK_AT.slice(0, 3).join(', ')} saved, and you pick an upgrade.`, when: (_c, s) => calm(s) && s.saved > 0 },
  { id: 'horror', text: 'The eye is horror. The higher it climbs, the fewer dice you roll.', when: (_c, s) => calm(s) && s.heroine.horror >= 4 },
  { id: 'down', text: '{He}’s down, not dead. One quiet turn: use it. Only the Finale is for keeps.', when: (_c, s) => calm(s) && s.killer.down },
  { id: 'acttwo', text: 'Act Two: {he} hits harder. Keep a Dodge or some nerve for {his} turn.', when: (_c, s) => calm(s) && s.act === 2 },
  { id: 'finale', text: 'The Finale. {He} hunts only you, and this time {he} stays down. Empty that bar.', when: (_c, s) => calm(s) && s.act === 3 },
  // ── This map's rule ──
  { id: 'rule-intermission', mechanic: true, text: 'Every 5th turn the projector stops, and your horror drops by 1.', when: (c, s) => at(c, s, 'intermission') && s.round >= 3 },
  { id: 'rule-tide', mechanic: true, text: 'High tide: every step onto the shore costs 1 more nerve.', when: (c, s) => at(c, s, 'tide') && s.env.tideHigh },
  { id: 'rule-power', mechanic: true, text: 'Blackout: searching shows less, hiding is safer, and {he} moves farther.', when: (c, s) => at(c, s, 'power') && s.env.dark },
  { id: 'rule-cold', mechanic: true, text: 'End a turn outdoors (❄) and you get colder. A fire warms you up.', when: (c, s) => at(c, s, 'cold') && s.round >= 2 },
  { id: 'rule-calls', mechanic: true, text: 'A phone is ringing. Answer it there, or {he} walks toward it.', when: (c, s) => at(c, s, 'calls') && !!s.env.ringing && s.round >= 2 },
  { id: 'rule-campfire', mechanic: true, text: 'While the campfire burns, nobody can hurt anyone standing in it.', when: (c, s) => at(c, s, 'campfire') && s.round >= 2 },
  { id: 'rule-shutters', mechanic: true, text: 'Red and blue shutters take turns coming down. They stop you, never {him}.', when: (c, s) => at(c, s, 'shutters') && s.round >= 2 },
  { id: 'rule-bus', mechanic: true, text: 'The bus stops every 3rd turn. Bring people to the shelter and it takes them.', when: (c, s) => at(c, s, 'bus') && s.round >= 2 },
  { id: 'rule-dj', mechanic: true, text: 'A new song every turn. The chip at the top says what it does.', when: (c, s) => at(c, s, 'dj') && s.round >= 2 },
  { id: 'rule-corn', mechanic: true, text: '{He}’s in the corn, and you can’t hear {him}. The Grain Silo shows you where.', when: (c, s) => at(c, s, 'corn') && !killerSeen(c, s) },
  // ── This killer's mechanic ──
  { id: 'gim-traps', mechanic: true, text: '{He} leaves traps where {he} walks. Go around them, or lose 1 health.', when: (c, s) => calm(s) && !!gimmick(c, 'traps') && (s.traps?.length ?? 0) > 0 },
  { id: 'gim-pose', mechanic: true, text: 'The mannequin marks where {he} strikes next. Don’t be there.', when: (_c, s) => calm(s) && !!s.killer.posed },
  { id: 'gim-captives', mechanic: true, text: '{He} took someone alive to {his} lair. Get there in time and they’re free.', when: (_c, s) => calm(s) && (s.captives?.length ?? 0) > 0 },
  { id: 'gim-fear', mechanic: true, text: 'Your fear feeds {him}: from horror 5 {he}’s faster, at 6 {he} hits harder.', when: (c, s) => calm(s) && !!gimmick(c, 'fear') && s.heroine.horror >= 4 },
  { id: 'gim-stalk', mechanic: true, text: '{He} moves exactly as far as you walk. Walk less, and {he} only creeps.', when: (c, s) => calm(s) && !!gimmick(c, 'stalk') && s.round >= 2 },
];

/** The lesson due right now, if there is one the player hasn't had. */
export function dueLesson(c: Content, s: GameState, seen: Set<string>, next: Action): Lesson | undefined {
  return LESSONS.find((l) => !seen.has(l.id) && (!l.about || l.about === next.type) && l.when(c, s));
}
