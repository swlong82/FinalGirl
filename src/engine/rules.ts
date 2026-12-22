import { nextRand, pick, rollD6, shuffle } from './rng';
import type {
  Act,
  Action,
  ActionCardDef,
  Condition,
  Content,
  Difficulty,
  DiceRoll,
  Effect,
  EventDef,
  GameState,
  HeldItem,
  ItemDef,
  LogEntry,
  Gimmick,
  ModKey,
  NodeId,
  NodeTag,
  PerkDef,
  TieBreak,
  Traits,
  TwistDef,
} from './types';

// ─────────────────────────────────────────────────────────────────────────────
// LAST LIGHT v2.0 rules engine.
// Her turn: walk, search, hit (1 nerve each), trick cards, items. Then his turn,
// panic and upkeep run on their own, and she picks 1 of 3 cards for the next turn.
// Three acts: each has its own share of his health; the last one is the Finale.
// Every effect runs through one ordered queue; a player decision (push a roll,
// pick a find, react, pick 1 of 3) pauses the queue as `pending`.
// ─────────────────────────────────────────────────────────────────────────────

// ── Tunables ────────────────────────────────────────────────────────────────
export const HAND_LIMIT = 4; // trick cards she can hold
export const OFFER = 3; // cards or upgrades to pick from
export const MAX_HORROR = 6;
export const DEFAULT_ESCORT = 2;
export const VICTIM_POOL = 15;
export const SETUP_SURVIVORS = 2; // survivors on each setup-card spot at the start
export const UPKEEP_ARRIVALS = 1; // survivors who wander in every Upkeep, until the supply runs out
export const ACT_TURNS = [6, 7]; // turns in Acts I and II; the Finale runs until one of them is dead
export const BARS = [0.36, 0.55, 1.4]; // his health bar in each act, as a share of his printed health
export const ACT_BLOODLUST = [1, 2, 4]; // bloodlust is at least this when the act begins
export const PILE_SIZE = 4;
export const SEARCH_LOOK = 2; // items a Search shows her
export const MAX_GUARD = 2; // leftover nerve that can soften a blow
export const SIGHT = 1; // steps away she can still see him; past that she only hears him
export const CLOSE = 2; // steps away his footsteps sound close
export const ABILITY_AT = 3; // rescues that unlock her ability
export const PERK_AT = [1, 4, 8, 12]; // rescues that let her pick an upgrade

export interface DifficultyDef {
  label: string;
  text: string;
  nerve: number; // nerve every turn starts with
  track: number[]; // horror 0..6 → dice in a roll
  lives: number; // last breaths
  breath: number; // health she gets back up with
  breathHit: number; // ...and the damage she does him on the way up
  actHeal: number; // health she recovers between acts
  killerHp: number; // his bars, scaled
  knock: number[]; // health added to each act's bar for every time he has got back up: he keeps pace with a good player
  attack: number[]; // he hits harder every act (on top of bloodlust, and of the Finale's own bonus)
}

export const DIFFICULTY: Record<Difficulty, DifficultyDef> = {
  story: {
    label: 'Matinee',
    text: 'For a first night, or a relaxed one: 4 nerve a turn, kinder dice, 3 last breaths.',
    nerve: 4,
    track: [5, 5, 4, 4, 3, 3, 3],
    lives: 3,
    breath: 6,
    breathHit: 22,
    actHeal: 4,
    killerHp: 1.2,
    knock: [8, 12, 45],
    attack: [0, 1, 2],
  },
  standard: {
    label: 'Midnight Show',
    text: 'The real thing: 3 nerve a turn, 1 last breath.',
    nerve: 3,
    track: [4, 4, 4, 3, 3, 2, 2],
    lives: 1,
    breath: 3,
    breathHit: 12,
    actHeal: 4,
    killerHp: 0.96,
    knock: [3, 3, 9],
    attack: [0, 0, 1],
  },
  nightmare: {
    label: 'Nightmare',
    text: 'For people who know him well: harsh dice, a tougher killer, no last breath.',
    nerve: 3,
    track: [4, 3, 3, 3, 2, 2, 1],
    lives: 0,
    breath: 0,
    breathHit: 0,
    actHeal: 3,
    killerHp: 0.95,
    knock: [3, 3, 9],
    attack: [0, 0, 1],
  },
};

/** The basic attack, as a card, so it rolls and adds up like every other attack. */
export const BASIC_HIT: ActionCardDef = { id: 'hit', name: 'Hit', cost: 1, kind: 'action', tags: ['attack'], roll: true, req: 'reach', great: [{ op: 'damage', n: 3 }], good: [{ op: 'damage', n: 2 }], fail: [{ op: 'graze' }], text: 'Hit {him}.', flavor: '', copies: 0 };

export const TIEBREAK: Record<TieBreak, { label: string; text: string }> = {
  adverse: { label: 'Player-adverse', text: 'When the rules leave a genuine tie, the outcome least favorable to you happens: {he} goes for you, takes the route toward you, kills the named survivor first.' },
  plausible: { label: 'Most plausible', text: 'Ties go to what fits the story: {he} keeps after the target {he} was already chasing, stays on familiar ground near {his} lair, and cuts down the anonymous crowd before the people with names.' },
  comedic: { label: 'Comedic', text: 'Ties go to the funniest outcome: {he} wanders after the farthest option, takes the long way round, and always gets the guy who was two days from retirement. Every tie comes with a pratfall in the Script.' },
  random: { label: 'Unpredictable', text: 'Genuine ties are settled by a seeded coin flip (still replayable).' },
};

const GAGS = [
  '{He} stops, looks both ways, and flips an imaginary coin.',
  '{He} walks face-first into a hanging sign, recovers, and pretends that was the plan.',
  '{He} stands perfectly still for a full ten seconds, deciding. Somewhere, a cricket chirps.',
  '{He} trips over a garden hose that was definitely not there before.',
  '{He} pauses to adjust {his} mask in a reflection. It takes a while.',
  '{He} starts one way, stops, sighs audibly, and turns around.',
];

/** Order tied options by the tie-break policy (most preferred first). */
function tieOrder(c: Content, s: GameState, opts: NodeId[], kind: 'target' | 'path'): NodeId[] {
  const h = s.heroine;
  const sorted = [...opts].sort();
  switch (s.tiebreak) {
    case 'random':
      return [pick(s, sorted)];
    case 'adverse': {
      const dh = distances(c, h.loc);
      return sorted.sort((a, b) => Number(b === h.loc) - Number(a === h.loc) || (dh[a] ?? 99) - (dh[b] ?? 99));
    }
    case 'plausible': {
      const dl = distances(c, c.location.lair);
      const prev = s.killer.target;
      return sorted.sort((a, b) => (kind === 'target' ? Number(b === prev) - Number(a === prev) : 0) || (dl[a] ?? 99) - (dl[b] ?? 99));
    }
    case 'comedic': {
      const dh = distances(c, h.loc);
      return sorted.sort((a, b) => Number(a === h.loc) - Number(b === h.loc) || (dh[b] ?? 99) - (dh[a] ?? 99));
    }
  }
}

function logTieBreak(s: GameState, what: string) {
  // Plain words: players never need the setting's name to follow what happened.
  const cap = what.charAt(0).toUpperCase() + what.slice(1);
  if (s.tiebreak === 'comedic') log(s, `${pick(s, GAGS)} Then ${what}.`, 'info');
  else if (s.tiebreak === 'random') log(s, `A coin flip: ${what}.`, 'info');
  else log(s, `Too close to call. ${cap}.`, 'info');
}

// ── Lookups ─────────────────────────────────────────────────────────────────
export function allItems(c: Content): ItemDef[] {
  return [...c.location.items, ...c.killer.items];
}
export function itemDef(c: Content, id: string): ItemDef {
  const d = allItems(c).find((i) => i.id === id);
  if (!d) throw new Error(`Unknown item ${id}`);
  return d;
}
export function actionDef(c: Content, id: string): ActionCardDef {
  if (id === BASIC_HIT.id) return BASIC_HIT;
  const d = c.actions.find((a) => a.id === id);
  if (!d) throw new Error(`Unknown action card ${id}`);
  return d;
}
export function allTerror(c: Content): EventDef[] {
  return [...c.location.terror, ...c.killer.terror];
}
export function terrorDef(c: Content, id: string): EventDef {
  const d = allTerror(c).find((e) => e.id === id);
  if (!d) throw new Error(`Unknown terror card ${id}`);
  return d;
}
export function eventDef(c: Content, id: string): EventDef {
  const d = c.location.events.find((e) => e.id === id);
  if (!d) throw new Error(`Unknown event ${id}`);
  return d;
}
export function perkDef(c: Content, id: string): PerkDef {
  const d = c.perks.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown upgrade ${id}`);
  return d;
}
export function twistDef(c: Content, s: GameState): TwistDef | undefined {
  return s.twist ? c.twists.find((x) => x.id === s.twist) : undefined;
}

const TRAIT_CACHE = new Map<string, Traits>();
/** Everything that changes her right now: who she is, her upgrades, tonight's twist. */
export function traits(c: Content, s: GameState): Traits {
  const key = `${c.heroine.id}|${s.twist ?? ''}|${s.heroine.perks.join()}`;
  let t = TRAIT_CACHE.get(key);
  if (!t) {
    const sum: Record<string, number | boolean> = {};
    for (const src of [c.heroine.traits, twistDef(c, s)?.traits ?? {}, ...s.heroine.perks.map((id) => perkDef(c, id).traits)])
      for (const [k, v] of Object.entries(src)) sum[k] = typeof v === 'number' ? ((sum[k] as number | undefined) ?? 0) + v : !!sum[k] || !!v;
    t = sum as Traits;
    TRAIT_CACHE.set(key, t);
  }
  return t;
}

export function nodeName(c: Content, id: NodeId): string {
  return c.location.nodes.find((n) => n.id === id)?.name ?? id;
}
export function nodeDef(c: Content, id: NodeId) {
  return c.location.nodes.find((n) => n.id === id)!;
}
export function hasTag(c: Content, node: NodeId, tag: NodeTag) {
  return !!nodeDef(c, node)?.tags?.includes(tag);
}
export function isExit(c: Content, node: NodeId) {
  return !!nodeDef(c, node)?.exit;
}
export function exits(c: Content): NodeId[] {
  return c.location.nodes.filter((n) => n.exit).map((n) => n.id);
}
export function isSearch(c: Content, node: NodeId) {
  return !!nodeDef(c, node)?.search;
}
export function isFlooded(c: Content, s: GameState, node: NodeId) {
  return c.location.rule.kind === 'tide' && s.env.tideHigh && hasTag(c, node, 'shore');
}

// ── Season 2 rules & gimmicks: lookups shared by the engine, the bot and the UI ──
/** The killer's signature mechanic, if it is the given kind. */
export function gimmick<K extends Gimmick['kind']>(c: Content, kind: K): Extract<Gimmick, { kind: K }> | undefined {
  const g = c.killer.gimmick;
  return g && g.kind === kind ? (g as Extract<Gimmick, { kind: K }>) : undefined;
}

/** An exit that works right now (the Last Bus shelter only while the bus waits). */
export function exitOpen(c: Content, s: GameState, node: NodeId) {
  if (!isExit(c, node) || s.lockedExit === node) return false;
  return !(c.location.rule.kind === 'bus' && hasTag(c, node, 'bus') && !s.env.bus);
}
export function openExits(c: Content, s: GameState): NodeId[] {
  return exits(c).filter((n) => exitOpen(c, s, n));
}

/** Security Shutters: is the passage between a and b shut right now? */
export function gateDown(c: Content, s: GameState, a: NodeId, b: NodeId) {
  const g = c.location.rule.kind === 'shutters' ? c.location.rule.gates?.[s.env.gate ?? 0] : undefined;
  return !!g?.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}
/** Which colour of shutter is down (index into the rule's gate sets). */
export const GATE_NAMES = ['red', 'blue'];

/** Where she (and the survivors) can step from `id`: shutters stop them unless she has the keys. */
export function walkNeighbors(c: Content, s: GameState, id: NodeId, keys = !!traits(c, s).gateKeys): NodeId[] {
  return keys ? neighbors(c, id) : neighbors(c, id).filter((n) => !gateDown(c, s, id, n));
}
/** BFS distances on foot, around closed shutters. */
export function walkDistances(c: Content, s: GameState, from: NodeId, keys = !!traits(c, s).gateKeys): Record<NodeId, number> {
  if (c.location.rule.kind !== 'shutters' || keys) return distances(c, from);
  const d: Record<NodeId, number> = { [from]: 0 };
  const q = [from];
  while (q.length) {
    const cur = q.shift()!;
    for (const n of walkNeighbors(c, s, cur, keys)) {
      if (d[n] === undefined) {
        d[n] = d[cur] + 1;
        q.push(n);
      }
    }
  }
  return d;
}

/** The Campfire: a lit fire no enemy can step into. */
export function haven(c: Content, s: GameState, node: NodeId) {
  return c.location.rule.kind === 'campfire' && !s.killer.finale && (s.env.fuel ?? 0) > 0 && hasTag(c, node, 'fire');
}

/** The Corn: can she see him right now? */
export function killerSeen(c: Content, s: GameState): boolean {
  if (s.killer.down || s.env.revealed === s.round) return true;
  return (distances(c, s.heroine.loc)[s.killer.loc] ?? 99) <= (traits(c, s).sight ?? SIGHT);
}
/** Where she last saw him while he's out of sight ('' once she has looked and he's gone), or where he is. */
export function killerShownAt(c: Content, s: GameState): NodeId {
  return killerSeen(c, s) ? s.killer.loc : s.env.seen ?? '';
}
/** What she hears while he's out of sight: close, or far off. Undefined: the corn, or a Lights Out night, swallows his footsteps. */
export function killerHeard(c: Content, s: GameState): 'close' | 'far' | undefined {
  if (twistDef(c, s)?.special === 'deepDark' || (c.location.rule.kind === 'corn' && hasTag(c, s.killer.loc, 'corn'))) return undefined;
  return (distances(c, s.heroine.loc)[s.killer.loc] ?? 99) <= CLOSE ? 'close' : 'far';
}
/** Her best guess at where he is: of the places he could be, the one nearest to where she last saw him. */
export function killerGuess(c: Content, s: GameState): NodeId {
  if (killerSeen(c, s)) return s.killer.loc;
  const last = distances(c, s.env.seen || c.location.lair);
  return [...(s.env.could ?? [])].sort((a, b) => (last[a] ?? 99) - (last[b] ?? 99) || a.localeCompare(b))[0] ?? c.location.lair;
}
/**
 * What she knows about where he is. She sees him close by; otherwise each footstep she hears widens
 * the places he could be, and how far off he sounds narrows them again, as does every step she takes.
 */
function updateSeen(c: Content, s: GameState, moved?: 'step' | 'jump') {
  const e = s.env;
  if (killerSeen(c, s)) {
    e.seen = s.killer.loc;
    e.could = [s.killer.loc];
    return;
  }
  const all = c.location.nodes.map((n) => n.id);
  const could = moved === 'jump' ? all : e.could ?? all;
  if (moved === 'step') {
    e.could = [...new Set(could.flatMap((n) => [n, ...neighbors(c, n)]))]; // she listens when he stops
    return;
  }
  const d = distances(c, s.heroine.loc);
  const near = traits(c, s).sight ?? SIGHT;
  const heard = killerHeard(c, s);
  const fits = (n: NodeId) => (d[n] ?? 99) > near && (heard === undefined || (d[n] ?? 99) <= CLOSE === (heard === 'close'));
  e.could = could.filter(fits);
  if (!e.could.length) e.could = all.filter(fits);
  if (e.seen && (d[e.seen] ?? 99) <= near) e.seen = ''; // she can see he isn't there any more
}
/** Something gives him away: a scream, a tripwire, a barricade. */
function givenAway(s: GameState, at: NodeId) {
  s.env.seen = at;
  s.env.could = [at];
}

/** The DJ's Set. */
export const SONGS = [
  { name: 'Fast Song', text: 'Your first step each turn is free; {he} moves +1.', short: '1 free step, {he} moves +1' },
  { name: 'Couples Skate', text: 'Lights down: hiding is safer, and a Search shows 1 item fewer.', short: 'good for hiding' },
  { name: 'Strobe', text: 'Dazzled: {he} hits +1.', short: '{he} hits +1, skip it' },
];
export function song(c: Content, s: GameState): number | undefined {
  return c.location.rule.kind === 'dj' ? (s.env.song ?? 0) : undefined;
}

/** The location's own action, where it has one (the Request Line uses Answer instead). */
export function ruleAction(c: Content): { tag: NodeTag; cost: number; label: string; text: string; effects: Effect[] } | undefined {
  switch (c.location.rule.kind) {
    case 'campfire':
      return { tag: 'fire', cost: 1, label: 'Stoke', text: 'Stoke the fire: +2 fuel (3 at most)', effects: [{ op: 'fuel', n: 2 }] };
    case 'shutters':
      return { tag: 'switch', cost: 1, label: 'Override', text: 'Swap which shutters are down', effects: [{ op: 'gates' }] };
    case 'dj':
      return { tag: 'booth', cost: 1, label: 'Skip song', text: 'Make the DJ skip to the next song', effects: [{ op: 'song' }] };
    case 'corn':
      return { tag: 'lookout', cost: 0, label: 'Look out', text: 'Climb up and watch the maze: you see {him} until the turn ends', effects: [{ op: 'reveal' }] };
    default:
      return undefined;
  }
}

// ── Graph ───────────────────────────────────────────────────────────────────
export function neighbors(c: Content, id: NodeId): NodeId[] {
  const out: NodeId[] = [];
  for (const [a, b] of c.location.edges) {
    if (a === id) out.push(b);
    else if (b === id) out.push(a);
  }
  return out;
}

/** BFS distances from a node. */
export function distances(c: Content, from: NodeId): Record<NodeId, number> {
  const d: Record<NodeId, number> = { [from]: 0 };
  const q = [from];
  while (q.length) {
    const cur = q.shift()!;
    for (const n of neighbors(c, cur)) {
      if (d[n] === undefined) {
        d[n] = d[cur] + 1;
        q.push(n);
      }
    }
  }
  return d;
}

/** Panic table for a location: die face 1–6 → neighbor (null = the survivor freezes). */
export function panicTable(c: Content, node: NodeId): (NodeId | null)[] {
  const def = nodeDef(c, node);
  if (def.panic) return def.panic;
  const nb = neighbors(c, node).sort();
  if (!nb.length) return [null, null, null, null, null, null];
  return [null, ...Array.from({ length: 5 }, (_, i) => nb[i % nb.length])];
}

// ── Setup ───────────────────────────────────────────────────────────────────
function expand<T extends { id: string; copies?: number }>(defs: T[]): string[] {
  return defs.flatMap((d) => Array(d.copies ?? 1).fill(d.id));
}

export interface NightOptions {
  /** A twist's id, 'none', or leave it out to draw one from `twists`. */
  twist?: string;
  /** Twists in tonight's draw (default: every one that needs no unlocking). */
  twists?: string[];
  daily?: string;
  /** A keepsake: something she starts the night with. */
  start?: { effects?: Effect[]; cards?: string[] };
}

/** His health bar this act. He can be knocked down in Acts I and II, but only the Finale is for keeps. */
export function barSize(c: Content, difficulty: Difficulty, act: Act, knocks: number): number {
  return Math.max(3, Math.round(c.killer.health * DIFFICULTY[difficulty].killerHp * BARS[act - 1]) + knocks * DIFFICULTY[difficulty].knock[act - 1]);
}

export function newGame(c: Content, seed: number, difficulty: Difficulty = 'standard', tiebreak: TieBreak = 'adverse', opts: NightOptions = {}): GameState {
  const dm = DIFFICULTY[difficulty];
  const kHp = barSize(c, difficulty, 1, 0);
  const s: GameState = {
    version: 3,
    seed,
    rng: seed >>> 0,
    uid: 1,
    packs: { location: c.location.id, killer: c.killer.id, heroine: c.heroine.id },
    difficulty,
    tiebreak,
    daily: opts.daily,
    round: 1,
    act: 1,
    actTurn: 0,
    phase: 'action',
    heroine: {
      loc: c.location.setups[0].heroine,
      health: c.heroine.health,
      maxHealth: c.heroine.health,
      lives: dm.lives,
      horror: c.killer.horror,
      nerve: 0,
      nerveNext: 0,
      freeSteps: 0,
      hits: 1,
      searched: false,
      hand: [],
      items: [],
      perks: [],
      hidden: false,
      rescued: 0,
      abilityUsed: false,
      horrorTakenThisTurn: 0,
      payback: 0,
      attacked: false,
      hurtTonight: 0,
      breathsUsed: 0,
      stepsThisTurn: 0,
    },
    killer: {
      loc: c.location.lair,
      health: kHp,
      maxHealth: kHp,
      down: false,
      knocks: 0,
      knockedThisAct: false,
      bloodlust: ACT_BLOODLUST[0],
      stunned: 0,
      finale: false,
      power: 'hidden',
      powerHealth: 0,
      attackBonus: 0,
    },
    victims: Object.fromEntries(c.location.nodes.map((n) => [n.id, 0])),
    specials: [],
    specialsGone: [],
    minions: [],
    barricades: Object.fromEntries(c.location.nodes.map((n) => [n.id, 0])),
    saved: 0,
    slain: 0,
    slainThisTurn: 0,
    victimPool: VICTIM_POOL,
    mods: {},
    cardDeck: [],
    perkDeck: [],
    owed: 0,
    terrorDeck: [],
    terrorNext: [],
    terrorDiscard: [],
    eventDeck: [],
    events: [],
    piles: {},
    spare: [],
    queue: [],
    snares: [],
    env: { tideHigh: false, dark: false, cold: 0 },
    traps: [],
    captives: [],
    attacks: 0,
    marks: {},
    foundLore: [],
    log: [],
    fx: [],
  };
  const setup = pick(s, c.location.setups);
  s.heroine.loc = setup.heroine;
  s.killer.loc = setup.killer;
  // Tonight's twist.
  const pool = opts.twists ?? c.twists.filter((x) => !x.unlock).map((x) => x.id);
  if (opts.twist !== 'none') s.twist = opts.twist ?? (pool.length ? pick(s, pool) : undefined);
  const special = twistDef(c, s)?.special;
  // Trick cards: hers to start with, the rest shuffled for the picks.
  const cards = expand(c.actions);
  for (const id of [...c.heroine.start, ...(opts.start?.cards ?? [])]) {
    const i = cards.indexOf(id);
    if (i >= 0) cards.splice(i, 1);
    s.heroine.hand.push({ uid: s.uid++, id });
  }
  s.cardDeck = shuffle(s, cards);
  s.perkDeck = shuffle(s, c.perks.map((x) => x.id));
  // Terror cards: Act I leans on the place, Act II on him.
  const place = shuffle(s, expand(c.location.terror));
  const his = shuffle(s, expand(c.killer.terror));
  const [a1, a2] = ACT_TURNS.map((n) => n - (special === 'earlyShow' ? 1 : 0));
  const k1 = 1;
  const k2 = a2 - 2;
  s.terrorDeck = shuffle(s, [...place.splice(0, a1 - k1), ...his.splice(0, k1)]);
  s.terrorNext = shuffle(s, [...place.splice(0, a2 - k2), ...his.splice(0, k2)]);
  // Item piles: one per search location, lore always included.
  const searchNodes = c.location.nodes.filter((n) => n.search).map((n) => n.id);
  const lore = expand(c.killer.items);
  const items = shuffle(s, expand(c.location.items));
  const room = Math.max(0, searchNodes.length * PILE_SIZE - lore.length);
  const dealt = shuffle(s, [...items.slice(0, room), ...lore]);
  s.spare = items.slice(room);
  searchNodes.forEach((n, i) => (s.piles[n] = { cards: dealt.filter((_, j) => j % searchNodes.length === i) }));
  log(s, `The feature begins. ${c.heroine.name} is at ${nodeName(c, s.heroine.loc)}. ${c.killer.name} is out there somewhere.`, 'info');
  for (const at of setup.npcs) placeVictims(c, s, at, SETUP_SURVIVORS);
  ruleSetup(c, s);
  s.eventDeck = shuffle(s, expand(c.location.events));
  if (s.twist) twistSetup(c, s);
  startNerve(c, s);
  if (opts.start?.effects) pushFront(s, opts.start.effects);
  drain(c, s);
  updateSeen(c, s);
  s.fx = [];
  return s;
}

/** Set up tonight's twist. */
function twistSetup(c: Content, s: GameState) {
  const tw = twistDef(c, s)!;
  const h = s.heroine;
  const k = s.killer;
  log(s, `TONIGHT: ${tw.name}. ${tw.text}`, 'info');
  const inner = shuffle(s, c.location.nodes.map((n) => n.id).filter((id) => !isExit(c, id) && id !== h.loc && id !== k.loc));
  switch (tw.special) {
    case 'oneWayOut':
      s.lockedExit = pick(s, exits(c).filter((e) => !hasTag(c, e, 'bus')).sort());
      break;
    case 'earlyShow':
    case 'company':
      s.owed++;
      break;
    case 'snares':
      s.snares = inner.slice(0, 3).map((at) => ({ at, n: 3 }));
      break;
    case 'boards':
      for (const at of inner.slice(0, 3)) s.barricades[at] = 2;
      break;
    case 'oldWound':
      k.health = Math.max(1, k.health - 5);
      h.maxHealth -= 1;
      h.health = h.maxHealth;
      break;
    case 'fullHouse':
      for (const at of inner.slice(0, 2)) placeVictims(c, s, at, 2);
      break;
    case 'slowBurn':
      k.bloodlust = 2;
      break;
    case 'pockets':
      for (let i = 0; i < 2; i++) h.hand.push({ uid: s.uid++, id: s.cardDeck.shift()! });
      break;
  }
  if (tw.setup) pushFront(s, tw.setup);
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function log(s: GameState, text: string, tone?: LogEntry['tone']) {
  s.log.push({ round: s.round, text, tone });
  if (s.log.length > 240) s.log.splice(0, s.log.length - 240);
}

function placeVictims(c: Content, s: GameState, at: NodeId, n: number): number {
  const k = Math.min(n, s.victimPool);
  if (k <= 0) return 0;
  s.victimPool -= k;
  s.victims[at] = (s.victims[at] ?? 0) + k;
  log(s, `${k === 1 ? 'A survivor stumbles' : `${k} survivors stumble`} into ${nodeName(c, at)}.`, 'info');
  return k;
}

export function mod(c: Content, s: GameState, key: ModKey): number {
  let n = s.mods[key] ?? 0;
  for (const id of s.events) n += eventDef(c, id).ongoing?.[key] ?? 0;
  n += twistDef(c, s)?.ongoing?.[key] ?? 0;
  return n;
}

function pushFront(s: GameState, effs: Effect[]) {
  if (effs.length) s.queue.unshift(...effs);
}

export function canAct(s: GameState) {
  return s.phase === 'action' && !s.outcome && !s.pending;
}

export function escortCap(c: Content, s: GameState) {
  return DEFAULT_ESCORT + (traits(c, s).escortCap ?? 0);
}

export function abilityUnlocked(_c: Content, s: GameState) {
  return s.heroine.rescued >= ABILITY_AT;
}

// ── Items ───────────────────────────────────────────────────────────────────
function gainItem(c: Content, s: GameState, id: string) {
  const d = itemDef(c, id);
  const uses = d.uses !== undefined && traits(c, s).doubleUse ? d.uses * 2 : d.uses;
  s.heroine.items.push({ uid: s.uid++, id, usesLeft: uses });
  log(s, `Found: ${d.name}.`, 'good');
  s.fx.push({ t: 'item' });
  if (d.lore && !s.foundLore.includes(d.id)) s.foundLore.push(d.id);
  if (d.onGain) pushFront(s, d.onGain);
}

/** How many items a Search shows her here and now. */
export function searchLook(c: Content, s: GameState, base = SEARCH_LOOK): number {
  const tool = Math.max(0, ...s.heroine.items.map((i) => itemDef(c, i.id).searchDice ?? 0));
  return Math.max(1, base + tool + (traits(c, s).searchDice ?? 0) + mod(c, s, 'searchDice') - (s.env.dark ? 1 : 0) - (song(c, s) === 1 ? 1 : 0));
}

function spendUse(c: Content, s: GameState, it: HeldItem) {
  if (it.usesLeft === undefined) return;
  it.usesLeft--;
  if (it.usesLeft <= 0) {
    s.heroine.items = s.heroine.items.filter((x) => x.uid !== it.uid);
    log(s, `${itemDef(c, it.id).name} is used up.`);
  }
}

/** The best weapon she carries that reaches `range`: always the one she swings. */
export function bestWeapon(c: Content, s: GameState, range: number): HeldItem | undefined {
  return s.heroine.items
    .filter((i) => {
      const d = itemDef(c, i.id);
      return d.damage && (d.range ?? [0]).includes(range) && (i.usesLeft === undefined || i.usesLeft > 0);
    })
    .sort((a, b) => (itemDef(c, b.id).damage ?? 0) - (itemDef(c, a.id).damage ?? 0) || (a.usesLeft ?? 99) - (b.usesLeft ?? 99))[0];
}

export function loreBonus(c: Content, s: GameState) {
  return c.killer.items.filter((i) => s.foundLore.includes(i.id)).length;
}

// ── Horror Rolls ────────────────────────────────────────────────────────────
export function horrorDice(s: GameState): number {
  const track = DIFFICULTY[s.difficulty].track;
  return track[Math.max(0, Math.min(track.length - 1, s.heroine.horror))];
}

/** Where every die in a roll comes from (for the roll and for the UI). */
export function rollBreakdown(c: Content, s: GameState, d: ActionCardDef): { total: number; parts: [string, number][] } {
  const parts: [string, number][] = [[`horror ${s.heroine.horror}`, horrorDice(s)]];
  const add = (label: string, n: number) => {
    if (n) parts.push([label, n]);
  };
  /** A modifier split into its named sources: Events, tonight's twist, this turn's effects. */
  const addMod = (key: ModKey) => {
    for (const id of s.events) add(eventDef(c, id).name, eventDef(c, id).ongoing?.[key] ?? 0);
    add(twistDef(c, s)?.name ?? '', twistDef(c, s)?.ongoing?.[key] ?? 0);
    add('this turn', s.mods[key] ?? 0);
  };
  add('card', d.dice ?? 0);
  addMod('rollDice');
  if (d.tags.includes('attack')) {
    add('upgrades', traits(c, s).attackDice ?? 0);
    addMod('attackDice');
  }
  return { total: Math.max(1, parts.reduce((n, [, v]) => n + v, 0)), parts };
}

export function rollPool(c: Content, s: GameState, d: ActionCardDef): number {
  return rollBreakdown(c, s, d).total;
}

function summarize(s: GameState, label: string, dice: number[], converted: number[]): DiceRoll {
  const successes = dice.filter((d) => d >= 5).length + converted.length;
  const partials = dice.filter((d, i) => d >= 3 && d <= 4 && !converted.includes(i)).length;
  const band = successes >= 2 ? 'great' : successes === 1 ? 'good' : 'fail';
  return { id: s.uid++, label, dice, converted, successes, partials, band };
}

/** Would one more hit change the result? Only an almost (3–4) can be pushed, once a roll, and not when she's already terrified. */
export function canPush(c: Content, s: GameState): boolean {
  const r = s.rolling;
  if (!r || r.converted.length) return false;
  if (s.heroine.horror >= MAX_HORROR && !traits(c, s).freePush) return false;
  const hits = r.dice.filter((v) => v >= 5).length;
  return hits < 2 && r.dice.some((v) => v === 3 || v === 4);
}

function startRoll(c: Content, s: GameState, d: ActionCardDef, reaction: boolean, at: 'killer' | 'minion') {
  const n = rollPool(c, s, d);
  const dice = Array.from({ length: n }, () => rollD6(s));
  s.rolling = { dice, converted: [], card: d.id, reaction, range: rangeTo(c, s), at };
  s.lastRoll = { ...summarize(s, d.name, dice, []), parts: rollBreakdown(c, s, d).parts };
  s.fx.push({ t: 'dice' });
  if (canPush(c, s)) s.pending = { kind: 'roll', card: d.id, reaction };
  else finishRoll(c, s);
}

/** Steps between her and him. */
export function rangeTo(c: Content, s: GameState): number {
  return s.heroine.loc === s.killer.loc ? 0 : (distances(c, s.heroine.loc)[s.killer.loc] ?? 99);
}

function finishRoll(c: Content, s: GameState) {
  const r = s.rolling!;
  const d = actionDef(c, r.card);
  const roll = { ...summarize(s, d.name, r.dice, r.converted), parts: s.lastRoll?.parts };
  s.lastRoll = roll;
  s.pending = undefined;
  const effs = d[roll.band] ?? [];
  log(s, `${d.name}: ${roll.successes ? `${roll.successes} hit${roll.successes === 1 ? '' : 's'}` : 'no hits'}${r.converted.length ? ' (one pushed)' : ''}.`, roll.band === 'fail' ? 'bad' : 'info');
  pushFront(s, [...effs, ...(r.reaction ? [{ op: '_reactDone' } as Effect] : [])]);
  // Keep the range for damage resolution until the card's effects are done.
}

// ── Horror, health, damage ──────────────────────────────────────────────────
export function addHorror(c: Content, s: GameState, n: number) {
  const h = s.heroine;
  if (n > 0 && traits(c, s).ignoreFirstHorror && h.horrorTakenThisTurn === 0) {
    h.horrorTakenThisTurn++;
    n -= 1;
    log(s, `${c.heroine.name} steadies herself. She's seen this movie before.`, 'good');
    if (n <= 0) return;
  }
  if (n > 0) h.horrorTakenThisTurn++;
  const before = h.horror;
  const raw = h.horror + n;
  h.horror = Math.max(0, Math.min(MAX_HORROR, raw));
  if (h.horror !== before) s.fx.push({ t: 'horror', n: h.horror - before });
  if (raw > MAX_HORROR) {
    // Spill-over feeds him at most once a turn: with fewer dice, maxed horror is common,
    // and letting every overflow raise bloodlust snowballed the night.
    if (h.overflowRound === s.round) log(s, 'Her horror is maxed out. ({He} has already fed on it this turn.)', 'info');
    else {
      h.overflowRound = s.round;
      log(s, 'Her terror spills over, and {he} feeds on it. (Bloodlust +1, once a turn.)', 'killer');
      addBloodlust(c, s, 1);
    }
  }
}

function hurtHeroine(c: Content, s: GameState, n: number) {
  const h = s.heroine;
  if (n <= 0) return;
  h.health -= n;
  h.hurtTonight += n;
  h.payback = Math.max(h.payback, traits(c, s).payback ?? 0);
  s.fx.push({ t: 'wound', n });
  if (h.health > 0) return;
  h.health = 0;
  if (h.lives <= 0) {
    s.down = { ...s.down, heroine: true };
    return;
  }
  h.lives--;
  h.breathsUsed++;
  const dm = DIFFICULTY[s.difficulty];
  h.health = Math.min(h.maxHealth, dm.breath);
  log(s, `LAST BREATH. She should be dead. She gets up anyway, on ${h.health} health, and lands one on {him}.${h.lives ? '' : ' Next time she stays down.'}`, 'good');
  s.fx.push({ t: 'revive', who: 'heroine', n: h.health });
  hurtKiller(c, s, dm.breathHit);
  // The blow is over and so is the rest of his turn: he's thrown back toward {his} lair.
  if (s.phase === 'hunter') {
    s.attack = undefined;
    s.pending = undefined;
    s.rolling = undefined;
    const i = s.queue.findIndex((q) => q.op === '_phase');
    s.queue = i >= 0 ? s.queue.slice(i) : [];
    pushFront(s, [{ op: 'killerMove', toward: 'lair', steps: 2 }]);
  }
}

function hurtKiller(c: Content, s: GameState, n: number) {
  const k = s.killer;
  if (n <= 0 || k.down) return;
  if (k.power === 'active' && k.powerHealth > 0) {
    const a = Math.min(n, k.powerHealth);
    k.powerHealth -= a;
    n -= a;
    log(s, `${c.killer.power.name} absorbs ${a}.`, 'info');
    if (k.powerHealth <= 0) {
      k.power = 'spent';
      log(s, `${c.killer.power.name} is broken. {He} loses that power.`, 'good');
    }
    s.fx.push({ t: 'hit', n: a });
    if (n <= 0) return;
  }
  k.health = Math.max(0, k.health - n);
  s.fx.push({ t: 'hit', n });
  log(s, `${c.killer.name} takes ${n} damage.`, 'good');
  if (k.health > 0) return;
  if (s.act === 3) {
    s.down = { ...s.down, killer: true };
    return;
  }
  // Knocked down: gone for one quiet turn. He gets back up. They always do.
  k.down = true;
  k.downTurn = s.round;
  k.knocks++;
  k.loc = '';
  k.stunned = 0;
  k.posed = undefined;
  k.lured = undefined;
  s.minions = [];
  log(s, `${c.killer.name} goes down. When she looks again, {he} is gone. One quiet turn, then {he}’s back.`, 'good');
  s.fx.push({ t: 'knockdown' });
  if (!k.knockedThisAct) s.owed++;
  else pushFront(s, [{ op: 'drawItem', n: 1 }]);
  k.knockedThisAct = true;
}

/** He gets back up at his lair, tougher and angrier. */
function getUp(c: Content, s: GameState) {
  const k = s.killer;
  k.down = false;
  k.loc = c.location.lair;
  givenAway(s, k.loc);
  k.maxHealth = barSize(c, s.difficulty, s.act, k.knocks);
  k.health = k.maxHealth;
  log(s, `${c.killer.revive.name.toUpperCase()}: ${c.killer.revive.text}`, 'killer');
  s.fx.push({ t: 'revive', who: 'killer', n: k.health });
  s.fx.push({ t: 'kstep', at: k.loc, seen: killerSeen(c, s), jump: true });
  addBloodlust(c, s, 1);
}

/**
 * What an attack adds up to, part by part (the UI shows it before she swings, too). A card does
 * what it says; her Hit is the one that grows, with her weapon, his secrets and her upgrades.
 */
export function attackParts(c: Content, s: GameState, d: ActionCardDef, base: number, range: number, at: 'killer' | 'minion' = 'killer'): [string, number][] {
  const h = s.heroine;
  const t = traits(c, s);
  const parts: [string, number][] = [[d.name, base]];
  const add = (label: string, n: number) => {
    if (n) parts.push([label, n]);
  };
  if (d.id === BASIC_HIT.id) {
    const w = bestWeapon(c, s, range);
    if (w) add(itemDef(c, w.id).name, itemDef(c, w.id).damage ?? 0);
    if (at === 'killer') add(loreBonus(c, s) > 1 ? `${loreBonus(c, s)} secrets` : 'a secret', loreBonus(c, s));
    add('upgrades', (t.hitBonus ?? 0) + (s.killer.finale ? t.finaleDamage ?? 0 : 0) + (h.horror <= 2 ? t.calmDamage ?? 0 : 0) + (t.packrat ?? 0) * Math.floor(h.items.length / 4) + (t.savedDamage ?? 0) * Math.floor(s.saved / 4));
  }
  add(twistDef(c, s)?.name ?? 'upgrades', t.damageBonus ?? 0);
  add('payback', h.payback);
  add('psyched up', s.mods.damage ?? 0);
  return parts;
}

/** Her attack lands. */
function heroineAttack(c: Content, s: GameState, base: number) {
  const h = s.heroine;
  const r = s.rolling;
  const d = r ? actionDef(c, r.card) : BASIC_HIT;
  if (base <= 0) return;
  const at = r?.at ?? 'killer';
  const range = r?.range ?? rangeTo(c, s);
  const w = bestWeapon(c, s, at === 'minion' ? 0 : range);
  const parts = attackParts(c, s, d, base, at === 'minion' ? 0 : range, at);
  const total = parts.reduce((n, [, v]) => n + v, 0);
  if (w && d.id === BASIC_HIT.id && !traits(c, s).durableWeapons) spendUse(c, s, w);
  h.payback = 0;
  s.mods.damage = 0;
  s.attacks++;
  if (parts.length > 1) log(s, `Damage ${total} = ${parts.map(([l, v]) => `${l} ${v}`).join(' + ')}.`, 'info');
  s.fx.push({ t: 'damage', parts, light: false });
  if (at === 'killer') hurtKiller(c, s, total);
  else hitMinions(c, s, total);
}

const SEQUENCING = new Set<Effect['op']>(['_strike', '_reactDone', '_clearMods', '_terror', '_phase', '_behavior', '_actCheck', '_offer', '_rule', '_minion', '_minionsAll', 'minionsAct', 'enemiesAct', 'target', 'hunt', 'attack', 'search']);

function settle(c: Content, s: GameState) {
  if (!s.down || s.outcome) return;
  if (s.down.heroine && !s.down.killer) {
    // She is down, but the rest of the card or effect she is in still resolves:
    // if it takes him down too, both fell in the same resolution and she wins.
    s.pending = undefined;
    let guard = 0;
    while (s.queue.length && !SEQUENCING.has(s.queue[0].op) && !s.down.killer && guard++ < 50) exec(c, s, s.queue.shift()!);
  }
  endGame(c, s, s.down.killer ? 'slain' : 'died');
}

function endGame(c: Content, s: GameState, o: GameState['outcome']) {
  if (s.outcome) return;
  s.outcome = o;
  s.phase = 'over';
  s.pending = undefined;
  s.queue = [];
  if (o === 'died') {
    log(s, `${c.heroine.name} has fallen. The credits roll in silence.`, 'bad');
    s.fx.push({ t: 'lose' });
  } else {
    log(s, `${c.killer.name} is finished. It's over.`, 'good');
    s.fx.push({ t: 'win' });
  }
}

// ── Killer stats ────────────────────────────────────────────────────────────
export function bloodlustLevel(c: Content, s: GameState) {
  const lv = c.killer.bloodlust.levels;
  return lv[Math.max(0, Math.min(lv.length - 1, s.killer.bloodlust))];
}
export function killerAttack(c: Content, s: GameState) {
  const k = s.killer;
  return Math.max(
    0,
    bloodlustLevel(c, s).attack +
      DIFFICULTY[s.difficulty].attack[s.act - 1] +
      (k.finale ? c.killer.finale.attack ?? 0 : 0) +
      (k.power === 'active' ? c.killer.power.attack ?? 0 : 0) +
      mod(c, s, 'killerAttack') +
      k.attackBonus +
      (song(c, s) === 2 ? 1 : 0) +
      (gimmick(c, 'fear') && s.heroine.horror >= 6 ? 1 : 0),
  );
}
/** His base move: the bloodlust track, or, for the Harvestman, how far she walked this turn. */
export function killerBaseMove(c: Content, s: GameState) {
  const st = gimmick(c, 'stalk');
  return st ? Math.max(1, Math.min(st.max, s.heroine.stepsThisTurn ?? 0)) : bloodlustLevel(c, s).move;
}
export function killerMoveValue(c: Content, s: GameState) {
  const k = s.killer;
  const sg = song(c, s);
  return Math.max(
    1,
    killerBaseMove(c, s) +
      (k.finale ? c.killer.finale.move ?? 0 : 0) +
      (k.power === 'active' ? c.killer.power.move ?? 0 : 0) +
      mod(c, s, 'killerMove') +
      (s.env.dark ? 1 : 0) +
      (sg === 0 ? 1 : 0) +
      (gimmick(c, 'fear') && s.heroine.horror >= 5 ? 1 : 0),
  );
}

function addBloodlust(c: Content, s: GameState, n: number) {
  const k = s.killer;
  const tr = c.killer.bloodlust;
  const effs: Effect[] = [];
  if (n < 0) {
    k.bloodlust = Math.max(0, k.bloodlust + n);
    return;
  }
  for (let i = 0; i < n; i++) {
    if (k.bloodlust < tr.levels.length - 1) {
      k.bloodlust++;
      const lv = tr.levels[k.bloodlust];
      s.fx.push({ t: 'bloodlust', level: k.bloodlust });
      log(s, `Bloodlust ${k.bloodlust}${lv.name ? `: ${lv.name}` : ''}. ${lv.text ?? ''} (Move ${lv.move}, attack ${lv.attack}.)`, 'killer');
      effs.push(...(lv.effects ?? []));
      if (k.bloodlust === tr.revealAt && k.power === 'hidden') effs.push({ op: 'revealPower' });
    } else {
      log(s, `{His} bloodlust is already at its peak. ${tr.max.text}`, 'killer');
      effs.push(...tr.max.effects);
    }
  }
  pushFront(s, effs);
}

function revealEvent(c: Content, s: GameState) {
  const id = s.eventDeck.shift();
  if (!id) return;
  const ev = eventDef(c, id);
  s.events.push(id);
  log(s, `EVENT: ${ev.name}. ${ev.text}`, ev.tone === 'calm' ? 'good' : 'killer');
  s.fx.push({ t: 'event', id });
  pushFront(s, ev.effects);
}

// ── Survivors ───────────────────────────────────────────────────────────────
// Survivors = ordinary survivors (a count per location) + named special survivors.
export function specialDef(c: Content, id: string) {
  const d = c.location.specials.find((x) => x.id === id);
  if (!d) throw new Error(`Unknown special survivor ${id}`);
  return d;
}
export function specialsAt(s: GameState, node: NodeId) {
  return s.specials.filter((x) => x.at === node);
}
export function npcAt(s: GameState, node: NodeId) {
  return (s.victims[node] ?? 0) + specialsAt(s, node).length;
}
export function npcNodes(s: GameState): NodeId[] {
  const out = new Set(Object.entries(s.victims).filter(([, n]) => n > 0).map(([id]) => id));
  for (const x of s.specials) out.add(x.at);
  return [...out];
}
export function minionsAt(s: GameState, node: NodeId) {
  return s.minions.filter((m) => m.loc === node);
}
/** Where any enemy (the killer or a minion) stands. */
export function enemyNodes(s: GameState): NodeId[] {
  return [...new Set([s.killer.loc, ...s.minions.map((m) => m.loc)])];
}

/** Who an attack on survivors at `at` reaches first: a named survivor's id, or null for the crowd. */
function pickVictim(c: Content, s: GameState, at: NodeId, by: string): string | null {
  const regular = s.victims[at] ?? 0;
  const named = specialsAt(s, at);
  // Who is reached first when a named survivor stands with the crowd is a genuine tie.
  if (named.length && !regular) return named[0].id;
  if (!named.length) return null;
  const pickNamed = s.tiebreak === 'adverse' || s.tiebreak === 'comedic' || (s.tiebreak === 'random' && nextRand(s) < 0.5);
  logTieBreak(s, pickNamed ? `${specialDef(c, named[0].id).name} is the one ${by} reaches first` : `${by} reaches someone in the crowd before ${specialDef(c, named[0].id).name}`);
  return pickNamed ? named[0].id : null;
}

/** Room 13: she takes a survivor to her lair alive instead of killing them. */
function capture(c: Content, s: GameState, at: NodeId, timer: number) {
  const victim = pickVictim(c, s, at, c.killer.name);
  if (victim) s.specials = s.specials.filter((x) => x.id !== victim);
  else s.victims[at]--;
  (s.captives ??= []).push({ id: victim ?? undefined, timer, taken: s.round });
  givenAway(s, at);
  const who = victim ? specialDef(c, victim).name : 'a survivor';
  log(s, `${c.killer.name} drags ${who} away from ${nodeName(c, at)} to ${nodeName(c, c.location.lair)}, alive. (${timer} turns to get there.)`, 'killer');
  s.fx.push({ t: 'env', text: 'Taken', src: 'killer', msg: `${who === 'a survivor' ? 'A survivor was' : `${who} was`} dragged off to ${nodeName(c, c.location.lair)}, alive. Get there in ${timer} turns to free them.` });
  if (s.heroine.loc === at) pushFront(s, [{ op: 'horror', n: 1 }]);
  if (s.slainThisTurn++ === 0) addBloodlust(c, s, 1);
}

/** A captive's time runs out. */
function captiveDies(c: Content, s: GameState, cap: { id?: string }) {
  s.slain++;
  s.fx.push({ t: 'victimSlain', at: c.location.lair });
  if (cap.id) {
    const d = specialDef(c, cap.id);
    s.specialsGone.push({ id: cap.id, how: 'dead' });
    log(s, `A scream from ${nodeName(c, c.location.lair)}, then silence. ${d.name} is gone.`, 'killer');
    pushFront(s, d.death);
  } else log(s, `A scream from ${nodeName(c, c.location.lair)}, then silence. A captive is gone.`, 'killer');
  pushFront(s, [{ op: 'horror', n: 1 }]);
}

/** She reaches the lair: every captive is cut loose, and now they need getting out. */
function freeCaptives(c: Content, s: GameState) {
  const h = s.heroine;
  const caps = s.captives ?? [];
  if (s.phase !== 'action' || s.outcome || !caps.length || h.loc !== c.location.lair) return;
  for (const x of caps) {
    if (x.id) s.specials.push({ id: x.id, at: h.loc });
    else s.victims[h.loc] = (s.victims[h.loc] ?? 0) + 1;
  }
  log(s, `She gets into ${nodeName(c, h.loc)} and cuts ${caps.length === 1 ? 'the captive' : `all ${caps.length} captives`} loose. Now get them out.`, 'good');
  s.fx.push({ t: 'env', text: 'Captives freed', src: 'killer', msg: 'You cut the captives loose. Now lead them to an exit.' });
  s.captives = [];
}

function eliminate(c: Content, s: GameState, at: NodeId, by = c.killer.name) {
  const regular = s.victims[at] ?? 0;
  const named = specialsAt(s, at);
  if (regular + named.length <= 0) return;
  const victim = pickVictim(c, s, at, by);
  s.slain++;
  s.slainThisTurn++;
  s.fx.push({ t: 'victimSlain', at });
  if (by === c.killer.name) givenAway(s, at); // the scream
  if (s.heroine.loc === at) pushFront(s, [{ op: 'horror', n: 1 }]);
  if (victim) {
    const d = specialDef(c, victim);
    s.specials = s.specials.filter((x) => x.id !== victim);
    s.specialsGone.push({ id: victim, how: 'dead' });
    log(s, `${by} kills ${d.name} at ${nodeName(c, at)}.`, 'killer');
    pushFront(s, d.death);
  } else {
    s.victims[at]--;
    log(s, `${by} kills a survivor at ${nodeName(c, at)}.`, 'killer');
  }
  if (s.slainThisTurn === 1) addBloodlust(c, s, 1); // once a turn, however many die
}

/** On an exit during the Action phase: everyone there with her is rescued. */
function checkRescue(c: Content, s: GameState) {
  const h = s.heroine;
  if (s.phase !== 'action' || s.outcome || !exitOpen(c, s, h.loc)) return;
  rescueAt(c, s, h.loc);
}

/** Everyone at `at` gets out. Each one pays her back: a small lift, her ability, or an upgrade to pick. */
function rescueAt(c: Content, s: GameState, at: NodeId, how = `out through ${nodeName(c, at)}`) {
  const h = s.heroine;
  const t = traits(c, s);
  const named = specialsAt(s, at);
  const n = (s.victims[at] ?? 0) + named.length;
  if (n <= 0) return;
  s.victims[at] = 0;
  s.specials = s.specials.filter((x) => x.at !== at);
  s.saved += n;
  log(s, `${n === 1 ? 'A survivor gets' : `${n} survivors get`} ${how}. Rescued!`, 'good');
  s.fx.push({ t: 'saved', n });
  const effs: Effect[] = [];
  for (const x of named) {
    const d = specialDef(c, x.id);
    s.specialsGone.push({ id: x.id, how: 'rescued' });
    log(s, `${d.name} makes it out.`, 'good');
    effs.push(...d.rescue);
  }
  // Her own lift comes once a trip; upgrades and her ability count every person.
  effs.push(...c.heroine.rescue.effects);
  if (t.rescueHeal) effs.push({ op: 'heal', n: t.rescueHeal });
  if (t.rescueNerve) effs.push({ op: 'nerve', n: t.rescueNerve });
  for (let i = 0; i < n; i++) {
    h.rescued++;
    if (PERK_AT.includes(h.rescued)) s.owed++;
    if (h.rescued === ABILITY_AT) {
      log(s, `${c.heroine.ability.name} is unlocked: ${c.heroine.ability.text}`, 'good');
      s.fx.push({ t: 'unlock' });
    }
  }
  runNow(c, s, effs);
}

function panicAt(c: Content, s: GameState, at: NodeId) {
  const table = panicTable(c, at);
  const roll = (who: string) => {
    const r = rollD6(s);
    let to = table[r - 1];
    if (to && gateDown(c, s, at, to)) {
      log(s, `${who} runs for ${nodeName(c, to)}, hits a closed shutter and freezes there (rolled ${r}).`, 'info');
      to = null;
    } else if (!to) log(s, `${who} at ${nodeName(c, at)} freezes in terror (rolled ${r}).`, 'info');
    else log(s, `${who} panics (rolled ${r}) and runs from ${nodeName(c, at)} to ${nodeName(c, to)}.`, 'bad');
    return to;
  };
  const n = s.victims[at] ?? 0;
  for (let i = 0; i < n; i++) {
    const to = roll('A survivor');
    if (!to) continue;
    s.victims[at]--;
    s.victims[to] = (s.victims[to] ?? 0) + 1;
  }
  for (const x of specialsAt(s, at)) {
    const d = specialDef(c, x.id);
    if (d.trait === 'still') {
      log(s, `${d.name} doesn't panic. ${d.text}`, 'info');
      continue;
    }
    const to = roll(d.name);
    if (to) x.at = to;
  }
}

/** Who would come with her from `from` to `to`: named survivors first, then the crowd, up to her limit. */
export function followPlan(c: Content, s: GameState, from: NodeId, to: NodeId): { specials: string[]; regular: number; count: number } {
  if (to === s.killer.loc) return { specials: [], regular: 0, count: 0 }; // they won't walk into him
  let room = escortCap(c, s);
  const specials: string[] = [];
  for (const x of specialsAt(s, from)) {
    const w = specialDef(c, x.id).trait === 'heavy' ? 2 : 1;
    if (w <= room) {
      specials.push(x.id);
      room -= w;
    }
  }
  const regular = Math.min(room, s.victims[from] ?? 0);
  return { specials, regular, count: specials.length + regular };
}

/** How many survivors would come with her from `from` to `to`. */
export function followers(c: Content, s: GameState, from: NodeId, to: NodeId) {
  return followPlan(c, s, from, to).count;
}

function moveHeroine(c: Content, s: GameState, to: NodeId, everyone = false) {
  const h = s.heroine;
  const from = h.loc;
  const plan = everyone ? { specials: specialsAt(s, from).map((x) => x.id), regular: s.victims[from] ?? 0 } : followPlan(c, s, from, to);
  s.victims[from] -= plan.regular;
  s.victims[to] = (s.victims[to] ?? 0) + plan.regular;
  for (const x of s.specials) if (plan.specials.includes(x.id)) x.at = to;
  h.loc = to;
  s.fx.push({ t: 'move' });
  const names = plan.specials.map((id) => specialDef(c, id).name);
  const who = [...names, ...(plan.regular ? [`${plan.regular} survivor${plan.regular > 1 ? 's' : ''}`] : [])].join(' and ');
  log(s, `Moved to ${nodeName(c, to)}${who ? ` with ${who}` : ''}.`);
  if (s.killer.loc === to) {
    s.fx.push({ t: 'killerAppears' });
    log(s, `${c.killer.name} is HERE.`, 'killer');
  }
}

/** Trapline: a trap where she steps. Returns true if it caught her (her move ends). */
function springTrap(c: Content, s: GameState, at: NodeId): boolean {
  if (!s.traps?.includes(at)) return false;
  s.traps = s.traps.filter((t) => t !== at);
  if (traits(c, s).trapSense) {
    log(s, `She spots the trap at ${nodeName(c, at)} and springs it with a stick.`, 'good');
    return false;
  }
  log(s, `SNAP. A steel trap at ${nodeName(c, at)} bites her leg: 1 damage.`, 'bad');
  s.fx.push({ t: 'env', text: 'Trap!', src: 'killer', msg: 'SNAP. A steel trap: 1 damage.' });
  hurtHeroine(c, s, 1);
  return true;
}

function placeTrap(c: Content, s: GameState, at: NodeId | undefined, max: number) {
  if (!at || isExit(c, at) || at === s.heroine.loc || haven(c, s, at) || s.traps?.includes(at)) return;
  s.traps = [...(s.traps ?? []), at];
  if (s.traps.length > max) s.traps.shift();
  log(s, `A steel trap is set at ${nodeName(c, at)}.`, 'killer');
}

/** Upkeep: named survivors' standing exceptions. */
function specialsUpkeep(c: Content, s: GameState) {
  const h = s.heroine;
  for (const x of [...s.specials]) {
    const d = specialDef(c, x.id);
    if (x.at === h.loc) {
      if (d.trait === 'medic' && h.health < h.maxHealth) {
        log(s, `${d.name} patches her up.`, 'good');
        pushFront(s, [{ op: 'heal', n: 1 }]);
      }
      continue; // with her, they stay with her
    }
    if (d.trait === 'toExit') {
      if (isExit(c, x.at)) continue;
      const dist = (n: NodeId) => Math.min(...exits(c).map((e) => walkDistances(c, s, n, false)[e] ?? 99));
      const next = walkNeighbors(c, s, x.at, false)
        .filter((n) => n !== s.killer.loc && dist(n) < dist(x.at))
        .sort()[0];
      if (next) {
        x.at = next;
        log(s, `${d.name} heads for the exit: now at ${nodeName(c, next)}.`, 'info');
      }
    } else if (d.trait === 'wander') {
      const opts = walkNeighbors(c, s, x.at, false).filter((n) => n !== s.killer.loc);
      if (opts.length) {
        x.at = pick(s, opts.sort());
        log(s, `${d.name} wanders off to ${nodeName(c, x.at)}.`, 'info');
      }
    } else if (d.trait === 'loud') {
      log(s, `${d.name} is making a racket at ${nodeName(c, x.at)}. ${c.killer.name} will go for the noise.`, 'killer');
      s.killer.lured = x.at;
    }
  }
}

/** Resolve a spawn location keyword. */
function spawnSpot(c: Content, s: GameState, at: NodeId | 'random' | 'farFromKiller' | 'nearKiller' | 'awayFromKiller'): NodeId {
  const k = { loc: s.killer.loc || c.location.lair };
  const h = s.heroine;
  const ex = exits(c);
  let spot = at;
  if (spot === 'random') spot = pick(s, c.location.nodes.map((n) => n.id).filter((id) => id !== k.loc && !ex.includes(id)));
  else if (spot === 'awayFromKiller') {
    // Somewhere at least 2 steps from him, not an exit and not where she stands.
    const d = distances(c, k.loc);
    const opts = c.location.nodes.map((n) => n.id).filter((id) => (d[id] ?? 0) >= 2 && !ex.includes(id) && id !== h.loc);
    spot = opts.length ? pick(s, opts) : spawnSpot(c, s, 'farFromKiller');
  } else if (spot === 'nearKiller') {
    const opts = neighbors(c, k.loc).filter((id) => !ex.includes(id) && id !== h.loc);
    spot = opts.length ? pick(s, opts) : k.loc;
  } else if (spot === 'farFromKiller') {
    const d = distances(c, k.loc);
    spot = c.location.nodes
      .map((n) => n.id)
      .filter((id) => !ex.includes(id))
      .sort((a, b) => (d[b] ?? 0) - (d[a] ?? 0) || a.localeCompare(b))[0];
  }
  if (spot === k.loc) {
    const opts = neighbors(c, spot).filter((n) => !ex.includes(n));
    if (opts.length) spot = pick(s, opts);
  }
  return spot;
}

// ── Minions (subordinate enemies) ───────────────────────────────────────────
function spawnMinions(c: Content, s: GameState, at: Extract<Effect, { op: 'spawnMinion' }>['at'], n: number) {
  const def = c.killer.minions;
  if (!def) return;
  const k = s.killer;
  const h = s.heroine;
  for (let i = 0; i < n; i++) {
    if (s.minions.length >= def.max) {
      log(s, `No more ${def.plural} to come (limit ${def.max}).`, 'info');
      return;
    }
    let loc: NodeId;
    if (at === 'killer') loc = k.loc;
    else if (at === 'lair') loc = c.location.lair;
    else if (at === 'nearKiller') loc = pick(s, neighbors(c, k.loc).sort());
    else if (at === 'nearHeroine') {
      const opts = neighbors(c, h.loc).filter((x) => !isExit(c, x)).sort();
      loc = opts.length ? pick(s, opts) : k.loc;
    } else loc = pick(s, c.location.nodes.map((x) => x.id).filter((x) => !isExit(c, x) && x !== h.loc));
    s.minions.push({ uid: s.uid++, loc, health: def.health });
    log(s, `${def.name} appears at ${nodeName(c, loc)}.`, 'killer');
    s.fx.push({ t: 'minion', n: 1 });
  }
}

function minionStep(c: Content, s: GameState, m: { loc: NodeId }, to: NodeId) {
  if (to === m.loc || haven(c, s, to)) return;
  if ((s.barricades[to] ?? 0) > 0) {
    s.barricades[to]--;
    log(s, `${c.killer.minions!.name} claws at the barricade at ${nodeName(c, to)}.`, 'killer');
    return;
  }
  m.loc = to;
  if (tripSnare(c, s, to, c.killer.minions!.name)) s.minions = s.minions.filter((x) => x !== m);
}

/** Her attack on the minions where she stands: the weakest go down first; what's left over is lost. */
function hitMinions(c: Content, s: GameState, total: number) {
  const def = c.killer.minions!;
  let left = total;
  let killed = 0;
  for (const m of minionsAt(s, s.heroine.loc).sort((a, b) => a.health - b.health || a.uid - b.uid)) {
    const a = Math.min(left, m.health);
    m.health -= a;
    left -= a;
    if (a > 0 && m.health <= 0) killed++;
  }
  s.minions = s.minions.filter((m) => m.health > 0);
  s.fx.push({ t: 'hit', n: total });
  log(s, killed ? `${killed} ${killed === 1 ? def.name : def.plural} destroyed.` : `The ${def.plural} take ${total} damage and keep coming.`, 'good');
}

/** One of her tripwires goes off under an enemy. Returns true if there was one. */
function tripSnare(c: Content, s: GameState, at: NodeId, who: string): boolean {
  const i = s.snares.findIndex((x) => x.at === at);
  if (i < 0) return false;
  const [sn] = s.snares.splice(i, 1);
  log(s, `${who} walks into her tripwire at ${nodeName(c, at)}.`, 'good');
  s.fx.push({ t: 'snare', at });
  if (who === c.killer.name) {
    givenAway(s, at);
    hurtKiller(c, s, sn.n);
  }
  return true;
}

// ── Effect queue ────────────────────────────────────────────────────────────
/** Run effects right now, ahead of anything queued (rescue rewards). */
function runNow(c: Content, s: GameState, effs: Effect[]) {
  const savedQ = s.queue;
  const savedP = s.pending;
  s.queue = [...effs];
  s.pending = undefined;
  let guard = 0;
  while (!s.outcome && !s.pending && s.queue.length && guard++ < 200) {
    exec(c, s, s.queue.shift()!);
    settle(c, s);
  }
  s.queue = [...s.queue, ...savedQ];
  if (!s.pending) s.pending = savedP;
}

export function drain(c: Content, s: GameState) {
  let guard = 0;
  while (!s.outcome && !s.pending && s.queue.length && guard++ < 1000) {
    exec(c, s, s.queue.shift()!);
    settle(c, s);
  }
  if (s.outcome || s.pending) return;
  if (s.queue.length === 0) s.rolling = undefined;
  if (s.phase === 'action') {
    freeCaptives(c, s);
    checkRescue(c, s);
  }
  if (!s.pending && s.owed > 0 && !s.outcome) offerPerk(c, s, s.phase === 'action' ? (s.round === 1 && !s.heroine.rescued ? 'start' : 'rescue') : s.actTurn === 0 ? 'act' : 'rescue');
}

// ── Picks: 1 of 3 ───────────────────────────────────────────────────────────
/** Take `n` ids off the top of a deck, all different, skipping any `no` refuses (those stay in the deck). */
function deal(deck: string[], n: number, no: (id: string, got: string[]) => boolean): string[] {
  const got: string[] = [];
  for (let i = 0; i < deck.length && got.length < n; ) {
    if (got.includes(deck[i]) || no(deck[i], got)) i++;
    else got.push(...deck.splice(i, 1));
  }
  return got;
}

/** After his turn: 3 trick cards that do different jobs. */
function offerCard(c: Content, s: GameState) {
  const h = s.heroine;
  const n = OFFER + (traits(c, s).offerBonus ?? 0);
  let ids: string[] = [];
  if (h.hand.length < HAND_LIMIT) {
    const job = (id: string) => actionDef(c, id).tags[0];
    ids = deal(s.cardDeck, n, (id, got) => got.some((x) => job(x) === job(id)) || (s.killer.finale && job(id) === 'rally'));
    if (ids.length < n) ids.push(...deal(s.cardDeck, n - ids.length, (id) => ids.includes(id)));
  }
  s.pending = { kind: 'offer', of: 'card', ids, why: 'turn' };
}

/** An upgrade to pick: at least one that goes with what she already has, so a build comes together. */
function offerPerk(c: Content, s: GameState, why: 'rescue' | 'act' | 'start') {
  const h = s.heroine;
  s.owed--;
  const n = OFFER;
  const fam = (id: string) => perkDef(c, id).family;
  const mine = new Set([c.heroine.loves, ...h.perks.map(fam)]);
  const ids = deal(s.perkDeck, 1, (id) => !mine.has(fam(id)));
  ids.push(...deal(s.perkDeck, n - ids.length, (id, got) => [...ids, ...got].some((x) => fam(x) === fam(id))));
  if (ids.length < n) ids.push(...deal(s.perkDeck, n - ids.length, (id) => ids.includes(id)));
  if (ids.length) s.pending = { kind: 'offer', of: 'perk', ids: shuffle(s, ids), why };
}

function checkCond(c: Content, s: GameState, cond: Condition): boolean {
  const h = s.heroine;
  switch (cond.c) {
    case 'killerHere':
      return s.killer.loc === h.loc;
    case 'killerAdjacent':
      return neighbors(c, h.loc).includes(s.killer.loc);
    case 'heroineAt':
      return h.loc === cond.node;
    case 'alone':
      return npcAt(s, h.loc) === 0;
    case 'survivorsHere':
      return npcAt(s, h.loc) > 0;
    case 'finale':
      return s.killer.finale;
    case 'hurt':
      return h.health < h.maxHealth;
    case 'horrorAtLeast':
      return h.horror >= cond.n;
  }
}

/** A condition in words. */
export function condName(c: Content | null, cond: Condition): string {
  switch (cond.c) {
    case 'killerHere':
      return '{he}’s here';
    case 'killerAdjacent':
      return '{he}’s next door';
    case 'heroineAt':
      return `you’re at ${c ? nodeName(c, cond.node) : cond.node}`;
    case 'alone':
      return 'you’re alone';
    case 'survivorsHere':
      return 'survivors are with you';
    case 'finale':
      return 'it’s the Finale';
    case 'hurt':
      return 'you’re hurt';
    case 'horrorAtLeast':
      return `horror is ${cond.n} or more`;
  }
}

/** One movement point: a step, or 1 off the barricade in his way. */
function killerStep(c: Content, s: GameState, to: NodeId) {
  if (s.killer.down || to === s.killer.loc) return true;
  if (haven(c, s, to)) {
    const line = `${c.killer.name} circles the edge of the firelight at ${nodeName(c, to)}, and can’t come in.`;
    if (s.log[s.log.length - 1]?.text !== line) log(s, line, 'info');
    return false;
  }
  if ((s.barricades[to] ?? 0) > 0) {
    s.barricades[to]--;
    givenAway(s, s.killer.loc);
    log(s, `${c.killer.name} batters the barricade at ${nodeName(c, to)}.`, 'killer');
    const bite = traits(c, s).rigged ?? 0;
    if (bite) {
      log(s, 'It was rigged.', 'good');
      hurtKiller(c, s, bite);
    }
    return false;
  }
  s.killer.loc = to;
  updateSeen(c, s, 'step');
  s.fx.push({ t: 'kstep', at: to, seen: killerSeen(c, s) });
  if (tripSnare(c, s, to, c.killer.name)) return false;
  return true;
}

/** Walk him along a path, one point at a time; a tripwire stops him where he stands. */
function killerWalk(c: Content, s: GameState, target: NodeId, steps: number) {
  for (let i = 0; i < steps && s.killer.loc !== target && !s.killer.down && !s.down?.killer; i++) {
    const wires = s.snares.length;
    killerStep(c, s, stepToward(c, s, s.killer.loc, target));
    if (s.snares.length < wires) break;
  }
}

/** Enemy distances to `to`, routed around any haven (a lit campfire). */
function enemyDistances(c: Content, s: GameState, to: NodeId): Record<NodeId, number> {
  if (c.location.rule.kind !== 'campfire') return distances(c, to);
  const d: Record<NodeId, number> = { [to]: 0 };
  const q = [to];
  while (q.length) {
    const cur = q.shift()!;
    for (const n of neighbors(c, cur)) {
      if (d[n] === undefined && !haven(c, s, n)) {
        d[n] = d[cur] + 1;
        q.push(n);
      }
    }
  }
  return d;
}

/** Shortest-path step for an enemy; ties broken by the tie-break policy. */
function stepToward(c: Content, s: GameState, from: NodeId, to: NodeId): NodeId {
  if (from === to) return from;
  const d = enemyDistances(c, s, to);
  const df = d[from] ?? 99;
  const opts = neighbors(c, from)
    .filter((n) => d[n] !== undefined && d[n] < df)
    .sort();
  if (opts.length <= 1) return opts[0] ?? from;
  return tieOrder(c, s, opts, 'path')[0];
}

/** Closest valid target from `from`; ties → most survivors → tie-break policy. */
function selectTarget(c: Content, s: GameState, who: 'npc' | 'heroine' | 'any', logTie = true, from = s.killer.loc, actor = c.killer.name): NodeId {
  const h = s.heroine;
  const d = distances(c, from);
  // Nobody in a haven can be reached.
  const npcs = npcNodes(s).filter((n) => !haven(c, s, n));
  const heroine = h.hidden || haven(c, s, h.loc) ? [] : [h.loc];
  let cands: NodeId[];
  if (who === 'npc') cands = npcs.length ? npcs : heroine;
  else if (who === 'heroine') cands = heroine.length ? heroine : npcs;
  else cands = [...new Set([...npcs, ...heroine])];
  if (!cands.length) return h.hidden && actor === c.killer.name && !haven(c, s, h.loc) ? h.loc : from; // nobody else left: he searches for her
  const best = Math.min(...cands.map((n) => d[n] ?? 99));
  let tied = cands.filter((n) => (d[n] ?? 99) === best);
  if (tied.length > 1) {
    const most = Math.max(...tied.map((n) => npcAt(s, n)));
    tied = tied.filter((n) => npcAt(s, n) === most);
  }
  if (tied.length === 1) return tied[0];
  const chosen = tieOrder(c, s, tied, 'target')[0];
  if (logTie && (actor !== c.killer.name || killerSeen(c, s))) logTieBreak(s, `${actor} goes for ${chosen === h.loc ? 'her' : nodeName(c, chosen)}`);
  return chosen;
}

/** If he can get to her this turn, he comes for her, whoever else is closer. */
export function inHisReach(c: Content, s: GameState, extra = 0): boolean {
  if (s.killer.down || s.heroine.hidden || haven(c, s, s.heroine.loc)) return false;
  return (enemyDistances(c, s, s.heroine.loc)[s.killer.loc] ?? 99) <= killerMoveValue(c, s) + extra;
}
const killerTarget = (c: Content, s: GameState, who: 'npc' | 'heroine' | 'any', logTie = true): NodeId => (inHisReach(c, s) ? s.heroine.loc : selectTarget(c, s, who, logTie));

/** What she can tell about who he comes for next: a place, 'maybe' her, or undefined: somebody else. */
export function foresee(c: Content, s: GameState): NodeId | 'maybe' | undefined {
  const k = s.killer;
  const h = s.heroine;
  if (k.down || k.posed || k.lured || killerSeen(c, s)) return predictTarget(c, s);
  if (haven(c, s, h.loc)) return undefined;
  if (h.hidden) return npcNodes(s).length ? undefined : 'maybe';
  if ((k.finale ? c.killer.finale.behavior : c.killer.behavior).effects.some((e) => e.op === 'target' && e.who === 'heroine')) return h.loc;
  const d = enemyDistances(c, s, h.loc);
  const mv = killerMoveValue(c, s);
  const could = s.env.could ?? [];
  const n = could.filter((x) => (d[x] ?? 99) <= mv).length;
  return !n ? undefined : n === could.length ? h.loc : 'maybe';
}

/** Where he is heading next. */
export function predictTarget(c: Content, s: GameState): NodeId {
  if (s.killer.down) return '';
  if (s.killer.posed) return s.killer.posed;
  if (s.killer.lured) return s.killer.lured;
  const beh = (s.killer.finale ? c.killer.finale.behavior : c.killer.behavior).effects;
  const t = beh.find((e) => e.op === 'target') as (Effect & { op: 'target' }) | undefined;
  const probe = structuredClone(s);
  return killerTarget(c, probe, t?.who ?? 'any', false);
}

function exec(c: Content, s: GameState, e: Effect) {
  const h = s.heroine;
  const k = s.killer;
  switch (e.op) {
    // ── board
    case 'spawn':
      placeVictims(c, s, spawnSpot(c, s, e.at), e.n);
      if (s.phase === 'action') checkRescue(c, s);
      break;
    case 'spawnSpecial': {
      const d = specialDef(c, e.id);
      if (s.specials.some((x) => x.id === e.id) || s.specialsGone.some((x) => x.id === e.id)) {
        log(s, `(${d.name} has already been tonight.)`, 'info');
        break;
      }
      const at = spawnSpot(c, s, e.at);
      s.specials.push({ id: e.id, at });
      log(s, `${d.name} is at ${nodeName(c, at)}. ${d.text}`, 'info');
      if (s.phase === 'action') checkRescue(c, s);
      break;
    }
    case 'spawnMinion':
      spawnMinions(c, s, e.at, e.n);
      break;
    case 'minionsAct':
    case '_minionsAll':
      pushFront(s, s.minions.map((m) => ({ op: '_minion', uid: m.uid }) as Effect));
      break;
    case 'enemiesAct':
      // Unless told otherwise, minions act before the killer.
      pushFront(s, [{ op: '_minionsAll' }, { op: '_behavior' }]);
      break;
    case '_minion': {
      const def = c.killer.minions;
      const m = s.minions.find((x) => x.uid === e.uid);
      if (!def || !m) break;
      if (def.frozenWhenSeen && (m.loc === h.loc || neighbors(c, h.loc).includes(m.loc))) {
        log(s, `${def.name} at ${nodeName(c, m.loc)} holds perfectly still while she can see it.`, 'info');
        break;
      }
      const target = selectTarget(c, s, def.who, true, m.loc, def.name);
      const start = m.loc;
      for (let i = 0; i < def.move && m.loc !== target; i++) minionStep(c, s, m, stepToward(c, s, m.loc, target));
      if (m.loc !== start) log(s, `${def.name} shambles to ${nodeName(c, m.loc)}.`, 'killer');
      pushFront(s, [{ op: '_strike', who: def.who, by: m.uid }]);
      break;
    }
    case 'rally': {
      if (h.loc === k.loc) {
        log(s, 'Nobody will come into a room with {him} in it.', 'bad');
        break;
      }
      const n0 = e.n + (traits(c, s).rallyBonus ?? 0);
      let left = n0;
      const from = walkNeighbors(c, s, h.loc).sort((a, b) => npcAt(s, b) - npcAt(s, a));
      for (const n of from) {
        for (const x of specialsAt(s, n)) {
          const d = specialDef(c, x.id);
          const w = d.trait === 'heavy' ? 2 : 1;
          if (w > left) continue;
          x.at = h.loc;
          left -= w;
          log(s, `"Over here!" ${d.name} comes to her from ${nodeName(c, n)}.`, 'good');
        }
        const m = Math.min(left, s.victims[n] ?? 0);
        if (m <= 0) continue;
        s.victims[n] -= m;
        s.victims[h.loc] += m;
        left -= m;
        log(s, `"Over here!" ${m} survivor${m > 1 ? 's' : ''} run${m > 1 ? '' : 's'} to her from ${nodeName(c, n)}.`, 'good');
      }
      if (left === n0) log(s, 'Nobody close enough to hear her.');
      if (s.phase === 'action') checkRescue(c, s);
      break;
    }
    case 'panic':
      panicAt(c, s, e.at === 'killer' ? k.loc : h.loc);
      break;
    // ── heroine
    case 'steps':
      h.freeSteps += e.n;
      log(s, `${e.n} free step${e.n > 1 ? 's' : ''}: go.`, 'good');
      break;
    case 'search': {
      const pile = s.piles[h.loc];
      if (!pile?.cards.length) {
        log(s, 'Nothing left to find here.');
        break;
      }
      const drawn = pile.cards.splice(0, Math.min(searchLook(c, s, e.draw), pile.cards.length));
      const keep = Math.min(e.keep + (traits(c, s).keepBonus ?? 0), drawn.length);
      s.pending = { kind: 'search', node: h.loc, drawn, keep };
      break;
    }
    case 'perk':
      s.owed++;
      break;
    case 'snare': {
      const n = e.n + (traits(c, s).snareBonus ?? 0);
      s.snares = [...s.snares.filter((x) => x.at !== h.loc), { at: h.loc, n }];
      log(s, `A tripwire goes up at ${nodeName(c, h.loc)} (${n} damage).`, 'good');
      break;
    }
    case 'evacuate': {
      const d = (n: NodeId) => Math.min(99, ...openExits(c, s).map((x) => walkDistances(c, s, n, false)[x] ?? 99));
      const next = (n: NodeId) =>
        walkNeighbors(c, s, n, false)
          .filter((x) => x !== k.loc && d(x) < d(n))
          .sort((a, b) => d(a) - d(b) || a.localeCompare(b))[0];
      // Everyone moves at once: work out where first, then move them.
      const crowd = Object.entries(s.victims).filter(([id, n]) => n > 0 && !exitOpen(c, s, id)).map(([id, n]) => ({ from: id, to: next(id), n }));
      const named = s.specials.map((x) => ({ x, to: next(x.at) }));
      for (const g of crowd) if (g.to) s.victims[g.from] -= g.n;
      for (const g of crowd) if (g.to) s.victims[g.to] = (s.victims[g.to] ?? 0) + g.n;
      for (const g of named) if (g.to) g.x.at = g.to;
      log(s, '"Everybody out! Go!" Everyone runs for the exits.', 'good');
      for (const ex of openExits(c, s)) rescueAt(c, s, ex);
      break;
    }
    case 'horror':
      addHorror(c, s, e.n);
      break;
    case 'heal': {
      const before = h.health;
      h.health = Math.min(h.maxHealth, h.health + e.n);
      if (h.health > before) log(s, `Recovered ${h.health - before} health.`, 'good');
      break;
    }
    case 'wound':
      log(s, `She loses ${e.n} health.`, 'bad');
      hurtHeroine(c, s, e.n);
      break;
    case 'nerve':
      if (s.phase === 'action') h.nerve = Math.max(0, h.nerve + e.n);
      else h.nerveNext += e.n;
      if (e.n) log(s, `${e.n > 0 ? '+' : ''}${e.n} nerve${s.phase === 'action' ? '' : ' next turn'}.`, e.n > 0 ? 'good' : 'bad');
      break;
    case 'hide':
      h.hidden = true;
      s.fx.push({ t: 'hide' });
      log(s, 'She slips out of sight. Hidden until {he} has passed.', 'good');
      break;
    case 'barricade': {
      if (e.at === 'around') {
        const str = e.strength + (traits(c, s).barricadeStrength ?? 0);
        const spots = neighbors(c, h.loc).filter((n) => !isExit(c, n) && n !== k.loc);
        for (const n of spots) s.barricades[n] = Math.max(s.barricades[n] ?? 0, str);
        log(s, spots.length ? `Barricades go up at ${spots.map((n) => nodeName(c, n)).join(', ')} (each holds ${str}).` : 'Nowhere next door to barricade.', 'good');
        break;
      }
      const at = e.at === 'here' ? h.loc : e.at;
      if (isExit(c, at)) {
        log(s, 'You cannot barricade an exit.');
        break;
      }
      // Barricades don't stack: a new one only replaces a weaker one.
      const str = e.strength + (traits(c, s).barricadeStrength ?? 0);
      s.barricades[at] = Math.max(s.barricades[at] ?? 0, str);
      log(s, `Barricade raised at ${nodeName(c, at)} (holds ${s.barricades[at]}).`, 'good');
      break;
    }
    case 'teleportHeroine': {
      let to = e.to;
      if (to === 'exit') {
        const d = distances(c, h.loc);
        to = (openExits(c, s).length ? openExits(c, s) : exits(c)).sort((a, b) => (d[a] ?? 99) - (d[b] ?? 99))[0];
      }
      moveHeroine(c, s, to, true);
      springTrap(c, s, to);
      if (s.phase === 'action') checkRescue(c, s);
      break;
    }
    case 'drawItem':
      for (let i = 0; i < e.n; i++) {
        const id = s.spare.shift();
        if (id) gainItem(c, s, id);
        else log(s, 'There is nothing more to hand her.');
      }
      break;
    case 'mod':
      s.mods[e.key] = (s.mods[e.key] ?? 0) + e.n;
      break;
    case 'warm':
      if (s.env.cold > 0) log(s, 'Warmth floods back into her hands.', 'good');
      s.env.cold = 0;
      break;
    // ── Season 2 location rules
    case 'fuel': {
      if (c.location.rule.kind !== 'campfire') break;
      if (k.finale) {
        log(s, 'The rain has drowned the fire. It won’t catch again.', 'bad');
        break;
      }
      s.env.fuel = Math.min(3, (s.env.fuel ?? 0) + e.n);
      log(s, `The campfire roars up (fuel ${s.env.fuel}/3).`, 'good');
      s.fx.push({ t: 'env', text: 'Fire stoked' });
      const fire = c.location.nodes.find((n) => n.tags?.includes('fire'));
      if (fire && k.loc === fire.id) {
        const out = neighbors(c, fire.id).filter((n) => !isExit(c, n)).sort()[0];
        if (out) {
          k.loc = out;
          updateSeen(c, s, 'step');
          s.fx.push({ t: 'kstep', at: out, seen: killerSeen(c, s) });
          log(s, `${c.killer.name} backs out of the flames to ${nodeName(c, out)}.`, 'good');
        }
      }
      break;
    }
    case 'gates':
      if (c.location.rule.kind !== 'shutters') break;
      s.env.gate = ((s.env.gate ?? 0) + 1) % (c.location.rule.gates?.length || 2);
      log(s, `Shutters override: the ${GATE_NAMES[s.env.gate] ?? 'other'} shutters roll down, the others roll up.`, 'good');
      s.fx.push({ t: 'env', text: 'Shutters' });
      break;
    case 'bus':
      if (c.location.rule.kind !== 'bus') break;
      s.env.bus = true;
      log(s, '🚌 The night bus pulls in to the shelter and waits, engine running.', 'good');
      s.fx.push({ t: 'env', text: 'Bus is here' });
      break;
    case 'song':
      if (c.location.rule.kind !== 'dj') break;
      s.env.song = ((s.env.song ?? 0) + 1) % SONGS.length;
      log(s, `♫ The DJ cuts to the next record: ${SONGS[s.env.song].name}. ${SONGS[s.env.song].text}`, 'info');
      s.fx.push({ t: 'env', text: SONGS[s.env.song].name });
      break;
    case 'reveal':
      if (c.location.rule.kind !== 'corn') break;
      s.env.revealed = s.round;
      updateSeen(c, s);
      log(s, `She can see the whole maze. {He} is at ${nodeName(c, k.loc)}, and she can follow {him} until the turn ends.`, 'good');
      s.fx.push({ t: 'env', text: 'Look out' });
      break;
    // ── Season 2 killer gimmicks
    case 'trap': {
      const max = gimmick(c, 'traps')?.max ?? 3;
      if (k.down) break;
      if (e.at === 'killer') placeTrap(c, s, k.loc, max);
      else {
        const opts = neighbors(c, h.loc).filter((n) => !isExit(c, n) && n !== k.loc && !s.traps?.includes(n) && !haven(c, s, n)).sort();
        if (opts.length) placeTrap(c, s, pick(s, opts), max);
      }
      break;
    }
    case 'pose': {
      if (k.down) break;
      const at = killerTarget(c, s, e.who);
      k.posed = at;
      log(s, `A mannequin now stands at ${nodeName(c, at)}, arranged just so. That is where {he} will strike next.`, 'killer');
      s.fx.push({ t: 'env', text: 'Posed', src: 'killer', msg: `A mannequin now stands at ${nodeName(c, at)}. {He} strikes there next turn.` });
      break;
    }
    case 'strikePose': {
      const to = k.posed;
      if (!to) {
        pushFront(s, [{ op: 'target', who: 'any' }, { op: 'hunt' }, { op: 'attack' }]);
        break;
      }
      k.posed = undefined;
      if (to !== k.loc) {
        if ((s.barricades[to] ?? 0) > 0) {
          s.barricades[to]--;
          log(s, `The barricade at ${nodeName(c, to)} keeps ${c.killer.name} out of {his} scene.`, 'good');
        } else {
          const dest = haven(c, s, to) ? neighbors(c, to).filter((n) => !haven(c, s, n)).sort()[0] ?? k.loc : to;
          k.loc = dest;
          givenAway(s, dest); // everyone knows where the mannequin stood
          updateSeen(c, s);
          s.fx.push({ t: 'kstep', at: dest, seen: killerSeen(c, s), jump: true });
          if (tripSnare(c, s, dest, c.killer.name)) break;
          log(s, `${c.killer.name} is suddenly standing beside {his} mannequin at ${nodeName(c, dest)}.`, 'killer');
          if (dest === h.loc && !h.hidden) {
            s.fx.push({ t: 'killerAppears' });
            pushFront(s, [{ op: 'attack' }, { op: 'horror', n: 1 }]);
            break;
          }
        }
      }
      // Nobody waiting in {his} scene: {he} goes looking for them instead.
      if (npcAt(s, k.loc) === 0 && h.loc !== k.loc) {
        log(s, `{His} scene is empty. ${c.killer.name} goes looking for {his} models.`, 'killer');
        pushFront(s, [{ op: 'target', who: 'any' }, { op: 'hunt' }, { op: 'attack' }]);
      } else pushFront(s, [{ op: 'attack' }]);
      break;
    }
    // ── attacks
    case 'damage':
      heroineAttack(c, s, e.n);
      break;
    case 'graze':
      // No hits is still a graze: 1 damage, with nothing added to it.
      log(s, 'Barely a scratch: 1 damage.', 'info');
      if (s.rolling?.at === 'minion') hitMinions(c, s, 1);
      else hurtKiller(c, s, 1);
      break;
    case 'gangUp':
      heroineAttack(c, s, Math.min(4, 1 + npcAt(s, h.loc)));
      break;
    case 'killerDamage':
      hurtKiller(c, s, e.n);
      break;
    case 'counter': {
      const by = s.attack?.by;
      if (by === undefined) {
        hurtKiller(c, s, e.n);
        break;
      }
      const m = s.minions.find((x) => x.uid === by);
      if (m) {
        m.health -= e.n;
        if (m.health <= 0) {
          s.minions = s.minions.filter((x) => x.uid !== by);
          log(s, `She drops the ${c.killer.minions!.name.replace(/^(A|An|The) /, '').toLowerCase()} that came at her.`, 'good');
        }
      }
      break;
    }
    case 'block':
      if (s.attack) {
        const before = s.attack.damage;
        s.attack.damage = Math.max(0, before - e.n);
        log(s, s.attack.damage === 0 ? 'She avoids the blow completely.' : `She softens the blow (${before} → ${s.attack.damage}).`, 'good');
        if (s.attack.damage === 0 && before > 0) s.fx.push({ t: 'nearMiss', text: 'Missed' });
      }
      break;
    // ── killer
    case 'bloodlust':
      addBloodlust(c, s, e.n);
      break;
    case 'killerHeal': {
      const before = k.health;
      if (k.down) break;
      k.health = Math.min(k.maxHealth, k.health + e.n);
      if (k.health > before) log(s, `${c.killer.name} recovers ${k.health - before}.`, 'killer');
      break;
    }
    case 'killerStun':
      if (k.down) break;
      k.stunned += e.n;
      s.fx.push({ t: 'stun' });
      log(s, `${c.killer.name} is stunned. {He} will lose {his} next move.`, 'good');
      break;
    case 'killerMove': {
      if (k.down) break;
      knockOverPose(c, s);
      killerWalk(c, s, e.toward === 'heroine' ? h.loc : e.toward === 'lair' ? c.location.lair : e.toward, e.steps);
      if (k.down) break;
      log(s, killerSeen(c, s) ? `${c.killer.name} moves to ${nodeName(c, k.loc)}.` : 'Something moves, out of sight.', 'killer');
      if (k.loc === h.loc) s.fx.push({ t: 'killerAppears' });
      break;
    }
    case 'killerTeleport': {
      if (k.down) break;
      knockOverPose(c, s);
      let to = e.to;
      if (to === 'lair') to = c.location.lair;
      else if (to === 'heroine') to = h.loc;
      else if (to === 'random') to = pick(s, c.location.nodes.map((n) => n.id).filter((id) => !isExit(c, id) && !haven(c, s, id)));
      if (haven(c, s, to)) to = neighbors(c, to).filter((n) => !haven(c, s, n) && !isExit(c, n)).sort()[0] ?? k.loc;
      k.loc = to;
      updateSeen(c, s, 'jump');
      s.fx.push({ t: 'kstep', at: to, seen: killerSeen(c, s), jump: true });
      tripSnare(c, s, to, c.killer.name);
      if (k.down) break;
      log(s, killerSeen(c, s) ? `${c.killer.name} vanishes… and is now at ${nodeName(c, to)}.` : `${c.killer.name} vanishes into the dark.`, 'killer');
      if (k.loc === h.loc) s.fx.push({ t: 'killerAppears' });
      break;
    }
    case 'target': {
      if (k.lured) {
        k.target = k.lured;
        log(s, `${c.killer.name} heads for the ringing at ${nodeName(c, k.lured)}.`, 'killer');
        k.lured = undefined;
      } else k.target = killerTarget(c, s, e.who);
      break;
    }
    case 'hunt': {
      const target = k.target ?? k.loc;
      const steps = killerMoveValue(c, s) + (e.extra ?? 0);
      const start = k.loc;
      // Each movement point either takes a step or knocks 1 off a barricade.
      killerWalk(c, s, target, steps);
      if (k.down) break;
      if (k.loc !== start) log(s, killerSeen(c, s) ? `${c.killer.name} prowls to ${nodeName(c, k.loc)}.` : 'Footsteps, somewhere out of sight.', 'killer');
      const tg = gimmick(c, 'traps');
      if (tg && k.loc !== start) placeTrap(c, s, start, tg.max);
      if (k.loc === h.loc && start !== h.loc && !h.hidden) {
        s.fx.push({ t: 'killerAppears' });
        log(s, `{He}'s found her.`, 'killer');
        pushFront(s, [{ op: 'horror', n: 1 }]);
      }
      break;
    }
    case 'attack':
      pushFront(s, Array.from({ length: e.n ?? 1 }, () => ({ op: '_strike', who: e.who }) as Effect));
      break;
    case '_strike': {
      if (e.by === undefined && k.down) break;
      const minion = e.by !== undefined ? s.minions.find((m) => m.uid === e.by) : undefined;
      if (e.by !== undefined && !minion) break; // destroyed before it could strike
      const actor = minion ? c.killer.minions!.name : c.killer.name;
      const here = minion ? minion.loc : k.loc;
      const npcs = npcAt(s, here);
      const herHere = h.loc === here;
      if (npcs > 0 && (e.who !== 'heroine' || !herHere)) {
        // A brave named survivor swings first.
        const brave = specialsAt(s, here).find((x) => specialDef(c, x.id).trait === 'brave');
        if (brave) {
          log(s, `${specialDef(c, brave.id).name} swings first and connects.`, 'good');
          if (minion) {
            minion.health -= 1;
            if (minion.health <= 0) {
              s.minions = s.minions.filter((m) => m.uid !== minion.uid);
              log(s, `${actor} goes down before it can strike.`, 'good');
              break;
            }
          } else {
            hurtKiller(c, s, 1);
            if (s.down?.killer || k.down) break;
          }
        }
        const cg = gimmick(c, 'captives');
        if (!minion && cg && (s.captives?.length ?? 0) < cg.max) capture(c, s, here, cg.timer);
        else eliminate(c, s, here, actor);
        break;
      }
      if (!herHere) break;
      if (minion) {
        if (h.hidden) {
          log(s, `${actor} shuffles right past her hiding place.`, 'good');
          break;
        }
        startAttack(c, s, c.killer.minions!.attack, minion.uid, actor);
        break;
      }
      if (h.hidden) {
        const need = findNeed(c, s);
        const r = rollD6(s);
        if (r < need) {
          log(s, `${c.killer.name} stands inches away… and passes her by. (Searched: ${r}, needed ${need}+.)`, 'good');
          s.fx.push({ t: 'nearMiss', text: '{He} passes you by' });
          break;
        }
        h.hidden = false;
        log(s, `${c.killer.name} tears the room apart… and finds her. (Searched: ${r}.)`, 'killer');
      }
      s.fx.push({ t: 'kstrike' });
      startAttack(c, s, killerAttack(c, s), undefined, c.killer.name);
      break;
    }
    case '_reactDone':
      if (!s.attack) break;
      if (s.attack.damage <= 0) s.attack = undefined;
      else if (canReact(c, s)) s.pending = { kind: 'reaction' };
      else takeAttack(c, s);
      break;
    case 'revealPower':
      if (k.power !== 'hidden') break;
      k.power = 'active';
      k.powerHealth = c.killer.power.health;
      log(s, `POWER: ${c.killer.power.name}. ${c.killer.power.text}`, 'killer');
      s.fx.push({ t: 'power' });
      pushFront(s, c.killer.power.effects ?? []);
      break;
    case 'event':
      revealEvent(c, s);
      break;
    case 'if':
      pushFront(s, checkCond(c, s, e.cond) ? e.then : e.else ?? []);
      break;
    case 'log':
      log(s, e.text, 'info');
      break;
    // ── sequencing
    case '_behavior': {
      if (k.down) {
        log(s, 'It is quiet. For now.', 'good');
        break;
      }
      if (k.stunned > 0) {
        k.stunned--;
        log(s, `${c.killer.name} staggers, dazed. {He} loses {his} move.`, 'good');
        break;
      }
      pushFront(s, (k.finale ? c.killer.finale.behavior : c.killer.behavior).effects);
      break;
    }
    case '_clearMods':
      s.mods = {};
      break;
    case '_terror': {
      if (k.finale) break;
      const id = s.terrorDeck.shift();
      if (!id) break;
      const t = terrorDef(c, id);
      if (k.down && t.tone === 'killer') break; // {his} cards mean nothing while {he}'s down
      s.lastTerror = id;
      s.terrorDiscard.push(id);
      log(s, `TERROR: ${t.name}. ${t.text}`, 'killer');
      s.fx.push({ t: 'terror', id });
      pushFront(s, t.effects);
      break;
    }
    case '_phase':
      if (e.to === 'panic') {
        s.phase = 'panic';
        h.hidden = false;
        const scared = enemyNodes(s).filter((n) => npcAt(s, n) > 0);
        if (s.slainThisTurn > 0 && scared.length) {
          log(s, 'Blood has been spilled tonight. Survivors near the killer panic.', 'killer');
          for (const n of scared) panicAt(c, s, n);
        }
        pushFront(s, [{ op: '_phase', to: 'upkeep' }]);
      } else {
        s.phase = 'upkeep';
        const ups: Effect[] = [{ op: '_rule', when: 'upkeep' }];
        if (s.victimPool > 0 && !k.finale) ups.push({ op: 'spawn', at: 'awayFromKiller', n: UPKEEP_ARRIVALS });
        for (const id of s.events) ups.push(...(eventDef(c, id).upkeep ?? []));
        if (k.power === 'active' && !k.down) ups.push(...(c.killer.power.upkeep ?? []));
        if (k.finale) ups.push(...(c.killer.finale.upkeep ?? []));
        ups.push({ op: '_actCheck' }, { op: '_offer' });
        pushFront(s, ups);
      }
      break;
    case '_actCheck':
      s.actTurn++;
      if (s.act < 3 && !s.terrorDeck.length) nextAct(c, s);
      else if (k.down && s.round > (k.downTurn ?? 0)) getUp(c, s);
      break;
    case '_offer':
      // A new act pays an upgrade instead (drain offers it).
      if (s.actTurn > 0) offerCard(c, s);
      break;
    case '_rule':
      ruleUpkeep(c, s);
      specialsUpkeep(c, s);
      gimmickUpkeep(c, s);
      break;
  }
}

/** The next act: he gets back up, worse than before, and she gets her breath back and an upgrade. */
function nextAct(c: Content, s: GameState) {
  const h = s.heroine;
  const k = s.killer;
  if (s.act === 1) s.marks = { cleanActOne: h.hurtTonight === 0, knockActOne: k.knocks > 0 };
  s.act = (s.act + 1) as Act;
  s.actTurn = 0;
  s.owed++;
  s.lockedExit = undefined;
  // A new act, a new bar.
  if (k.down) getUp(c, s);
  else k.maxHealth = barSize(c, s.difficulty, s.act, k.knocks);
  k.health = k.maxHealth;
  k.knockedThisAct = false;
  const floor = ACT_BLOODLUST[s.act - 1];
  if (k.bloodlust < floor) k.bloodlust = floor;
  const heal = Math.min(h.maxHealth - h.health, DIFFICULTY[s.difficulty].actHeal);
  h.health += heal;
  addHorror(c, s, -2);
  log(s, `── ACT ${s.act === 2 ? 'TWO' : 'THREE'} ── She gets her breath back${heal ? ` (+${heal} health, horror −2)` : ' (horror −2)'}.`, 'good');
  s.fx.push({ t: 'act', act: s.act });
  const effs: Effect[] = [];
  if (s.act === 2) {
    s.terrorDeck = s.terrorNext;
    s.terrorNext = [];
    effs.push({ op: 'event' });
  } else {
    k.finale = true;
    s.terrorDeck = [];
    log(s, `FINALE: ${c.killer.finale.name}. ${c.killer.finale.text}`, 'killer');
    effs.push(...c.killer.finale.effects);
  }
  if (k.power === 'hidden') effs.push({ op: 'revealPower' });
  if (twistDef(c, s)?.special === 'company') effs.push({ op: 'spawnMinion', at: 'lair', n: 1 });
  pushFront(s, effs);
}

/** A lure or a teleport knocks the Window Dresser's mannequin over. */
function knockOverPose(c: Content, s: GameState) {
  if (!s.killer.posed) return;
  log(s, `The mannequin at ${nodeName(c, s.killer.posed)} topples over. {His} scene is ruined.`, 'good');
  s.killer.posed = undefined;
}

/** What he needs on a d6 to find her where she hides. */
export function findNeed(c: Content, s: GameState): number {
  const easier = s.killer.finale ? 4 : 5;
  return easier + (traits(c, s).hideDice ?? 0) + mod(c, s, 'hideDice') + (s.env.dark ? 1 : 0) + (song(c, s) === 1 ? 1 : 0) + (c.location.rule.kind === 'corn' && hasTag(c, s.heroine.loc, 'corn') ? 1 : 0);
}

/** What leftover nerve and upgrades take off the next blow. His blows always land for at least 1: only a card stops one cold. */
export function guardNow(c: Content, s: GameState): { nerve: number; always: number } {
  const t = traits(c, s);
  return { nerve: Math.max(0, Math.min(MAX_GUARD, s.heroine.nerve)), always: (t.guard ?? 0) + (s.heroine.attacked ? t.attackGuard ?? 0 : 0) + (npcAt(s, s.heroine.loc) > 0 ? t.crowdGuard ?? 0 : 0) };
}

/** Someone swings at her: upgrades and leftover nerve soften it, then she may react, then it lands. */
function startAttack(c: Content, s: GameState, dmg: number, by: number | undefined, actor: string) {
  const h = s.heroine;
  const g = guardNow(c, s);
  const most = by === undefined ? dmg - 1 : dmg;
  const always = Math.min(most, g.always);
  const nerve = Math.min(most - always, g.nerve);
  h.nerve -= nerve;
  const left = dmg - always - nerve;
  log(s, `${actor} attacks her (${dmg} damage).`, 'killer');
  if (always + nerve > 0) {
    log(s, left ? `She rolls with it: −${always + nerve}.` : 'She twists out of the way.', 'good');
    s.fx.push({ t: 'guard', n: always + nerve });
  }
  if (left <= 0) {
    s.fx.push({ t: 'nearMiss', text: 'Missed' });
    return;
  }
  s.attack = { damage: left, by };
  if (canReact(c, s)) s.pending = { kind: 'reaction' };
  else takeAttack(c, s);
}

/** Upkeep: the killer's signature mechanic. */
function gimmickUpkeep(c: Content, s: GameState) {
  const h = s.heroine;
  if (gimmick(c, 'fear') && h.horror >= 6) {
    log(s, `${c.killer.name} drinks in her fear (horror ${h.horror}) and heals 1.`, 'killer');
    pushFront(s, [{ op: 'killerHeal', n: 1 }]);
  }
  if (s.captives?.length) {
    const keep: NonNullable<GameState['captives']> = [];
    for (const x of s.captives) {
      if (x.taken < s.round) x.timer--;
      if (x.timer <= 0) captiveDies(c, s, x);
      else keep.push(x);
    }
    s.captives = keep;
    if (keep.length) log(s, `${keep.length} held at ${nodeName(c, c.location.lair)}. The next one dies ${Math.min(...keep.map((x) => x.timer)) <= 1 ? 'at the end of next turn' : `in ${Math.min(...keep.map((x) => x.timer))} turns`}.`, 'killer');
  }
}

function takeAttack(c: Content, s: GameState) {
  const dmg = s.attack?.damage ?? 0;
  s.attack = undefined;
  s.pending = undefined;
  if (dmg > 0) {
    log(s, `The blow lands: ${dmg} damage.`, 'bad');
    hurtHeroine(c, s, dmg);
  }
}

// ── Location rules ──────────────────────────────────────────────────────────
function ruleSetup(c: Content, s: GameState) {
  const r = c.location.rule;
  if (r.kind === 'calls') ringPhone(c, s);
  if (r.kind === 'campfire') s.env.fuel = 3;
  if (r.kind === 'shutters') s.env.gate = 0;
  if (r.kind === 'bus') s.env.bus = 1 % (r.period ?? 3) === 0;
  if (r.kind === 'dj') s.env.song = 0;
}

function ringPhone(c: Content, s: GameState) {
  const phones = c.location.nodes.filter((n) => n.tags?.includes('phone') && n.id !== s.heroine.loc).map((n) => n.id);
  s.env.ringing = phones.length ? pick(s, phones) : undefined;
  if (s.env.ringing) {
    log(s, `☎ The phone is ringing at ${nodeName(c, s.env.ringing)}.`, 'killer');
    s.fx.push({ t: 'env', text: 'Phone ringing' });
  }
}

/** Upkeep: the location's signature rule sets up next turn. */
function ruleUpkeep(c: Content, s: GameState) {
  const r = c.location.rule;
  const env = s.env;
  const h = s.heroine;
  const next = s.round + 1;
  const period = r.period ?? 3;
  switch (r.kind) {
    case 'intermission':
      if (s.round % period === 0) {
        log(s, `${r.name}: the projector stops and the lot breathes out. Horror −1.`, 'good');
        s.fx.push({ t: 'env', text: r.name });
        addHorror(c, s, -1);
      }
      break;
    case 'tide': {
      const high = Math.floor((next - 1) / period) % 2 === 1;
      if (high !== env.tideHigh) {
        env.tideHigh = high;
        log(s, high ? 'HIGH TIDE: the shore floods. Moving into it costs +1 nerve.' : 'Low tide: the water draws back.', high ? 'killer' : 'good');
        s.fx.push({ t: 'env', text: high ? 'High Tide' : 'Low Tide' });
      }
      break;
    }
    case 'power': {
      const dark = next % 3 === 0;
      if (dark !== env.dark) {
        env.dark = dark;
        log(s, dark ? 'BLACKOUT: the power fails. Searching shows less, hiding is safer, and {he} moves +1.' : 'The lights stutter back on.', dark ? 'killer' : 'good');
        s.fx.push({ t: 'env', text: dark ? 'Blackout' : 'Power Restored' });
      }
      break;
    }
    case 'cold':
      if (traits(c, s).coldImmune) break;
      if (hasTag(c, h.loc, 'warm')) {
        if (env.cold > 0) log(s, 'She thaws out by the fire.', 'good');
        env.cold = 0;
      } else if (hasTag(c, h.loc, 'outdoor')) {
        env.cold++;
        log(s, `The cold bites. Cold ${env.cold}/3.`, 'bad');
        if (env.cold >= 3) {
          env.cold = 0;
          log(s, 'Frostbite.', 'bad');
          hurtHeroine(c, s, 1);
        }
      }
      if (env.cold >= 2) {
        h.nerveNext -= 1;
        log(s, 'Numb fingers, slow thoughts. −1 nerve next turn from the cold.', 'bad');
      }
      break;
    case 'calls':
      ringPhone(c, s);
      break;
    case 'campfire': {
      if (s.killer.finale) {
        if ((env.fuel ?? 0) > 0) {
          env.fuel = 0;
          log(s, 'The rain hisses the campfire out. There is no safe place left.', 'killer');
          s.fx.push({ t: 'env', text: 'Fire out' });
        }
        break;
      }
      if ((env.fuel ?? 0) <= 0) break;
      env.fuel = (env.fuel ?? 0) - 1;
      log(s, env.fuel > 0 ? `The campfire burns down (fuel ${env.fuel}/3).` : 'The campfire gutters out. Nothing keeps {him} away from it now.', env.fuel > 0 ? 'info' : 'killer');
      if (env.fuel === 0) s.fx.push({ t: 'env', text: 'Fire out' });
      break;
    }
    case 'shutters': {
      env.gate = ((env.gate ?? 0) + 1) % (r.gates?.length || 2);
      log(s, `Shutters: the ${GATE_NAMES[env.gate] ?? 'other'} shutters rattle down, and the others roll up.`, 'info');
      s.fx.push({ t: 'env', text: 'Shutters' });
      break;
    }
    case 'bus': {
      const due = next % (r.period ?? 3) === 0;
      env.bus = due;
      if (due) {
        log(s, '🚌 Headlights on the highway: the night bus pulls in to the shelter. It leaves when you end your next turn, with everyone waiting there.', 'good');
        s.fx.push({ t: 'env', text: 'Bus is here' });
      }
      break;
    }
    case 'dj': {
      env.song = ((env.song ?? 0) + 1) % SONGS.length;
      log(s, `♫ Next song: ${SONGS[env.song].name}. ${SONGS[env.song].text}`, 'info');
      s.fx.push({ t: 'env', text: SONGS[env.song].name });
      break;
    }
    case 'corn':
      break;
  }
}

/** She ends her turn: the location settles up, then it is his turn, all the way to her next pick. */
function endTurn(c: Content, s: GameState) {
  const env = s.env;
  const h = s.heroine;
  const k = s.killer;
  const t = traits(c, s);
  if (c.location.rule.kind === 'calls' && env.ringing) {
    const at = env.ringing;
    env.ringing = undefined;
    log(s, `Nobody answered at ${nodeName(c, at)}. Someone else picks up, and ${c.killer.name} is on the line.`, 'killer');
    if (at !== k.loc) placeVictims(c, s, at, 1);
    if (!k.down) {
      knockOverPose(c, s);
      killerWalk(c, s, at, 2);
    }
  }
  if (c.location.rule.kind === 'bus' && env.bus) {
    // Everyone waiting at the shelter climbs aboard, with her or without her.
    for (const n of c.location.nodes.filter((x) => x.tags?.includes('bus'))) rescueAt(c, s, n.id, 'onto the night bus');
    env.bus = false;
    log(s, '🚌 The bus pulls out and its taillights shrink down the highway.', 'info');
  }
  const near = !k.down && rangeTo(c, s) <= 1;
  if (t.safeNerve && !near) h.nerveNext += t.safeNerve;
  if (t.autoHide && !near && npcAt(s, h.loc) === 0 && !h.hidden) {
    h.hidden = true;
    log(s, 'She melts into the shadows.', 'good');
  }
  if (t.autoBarricade && !isExit(c, h.loc) && h.loc !== k.loc) s.barricades[h.loc] = Math.max(s.barricades[h.loc] ?? 0, t.autoBarricade + (t.barricadeStrength ?? 0));
  h.freeSteps = 0;
  s.phase = 'hunter';
  log(s, `${c.killer.name}'s turn.`, 'killer');
  const him: Effect[] = !c.killer.minions ? [{ op: '_behavior' }] : c.killer.minions.order === 'before' ? [{ op: '_minionsAll' }, { op: '_behavior' }] : [{ op: '_behavior' }, { op: '_minionsAll' }];
  s.queue = [...him, { op: '_clearMods' }, { op: '_terror' }, { op: '_phase', to: 'panic' }];
}

function startNerve(c: Content, s: GameState) {
  const h = s.heroine;
  const t = traits(c, s);
  h.nerve = Math.max(1, DIFFICULTY[s.difficulty].nerve + (t.nerveBonus ?? 0) + (h.horror >= 4 ? t.fearNerve ?? 0 : 0) + h.nerveNext);
  h.nerveNext = 0;
  h.freeSteps = (t.freeSteps ?? 0) + (song(c, s) === 0 ? 1 : 0);
  h.hits = 1 + (t.extraHits ?? 0);
  h.searched = false;
}

function startTurn(c: Content, s: GameState) {
  const h = s.heroine;
  s.round++;
  s.phase = 'action';
  s.slainThisTurn = 0;
  h.abilityUsed = false;
  h.attacked = false;
  h.stepsThisTurn = 0;
  h.horrorTakenThisTurn = 0;
  startNerve(c, s);
  log(s, `── Turn ${s.round} ──`, 'info');
  const call = traits(c, s).callStart ?? 0;
  if (call && h.loc !== s.killer.loc && walkNeighbors(c, s, h.loc).some((n) => npcAt(s, n) > 0)) pushFront(s, [{ op: 'rally', n: call }]);
}

// ── Legality (also used by the UI: only what is legal lights up) ────────────
export interface Check {
  ok: boolean;
  why?: string;
  cost: number;
}

/** Is he in reach of an attack from here (in the same place, or a ranged weapon next door)? */
export function canReach(c: Content, s: GameState): boolean {
  if (s.killer.down) return false;
  const d = rangeTo(c, s);
  return d === 0 || !!bestWeapon(c, s, d);
}

/** What a step costs her: a free step if she has one, 1 nerve otherwise; +1 through high water. */
export function stepCost(c: Content, s: GameState, to: NodeId): number {
  return (s.heroine.freeSteps > 0 ? 0 : 1) + (isFlooded(c, s, to) ? 1 : 0);
}

/** Would these effects do anything right now? Nothing pointless ever lights up. */
export function does(c: Content, s: GameState, effs: Effect[]): boolean {
  const h = s.heroine;
  const k = s.killer;
  return effs.some((e) => {
    switch (e.op) {
      case 'heal':
        return h.health < h.maxHealth;
      case 'horror':
        return e.n < 0 && h.horror > 0;
      case 'hide':
        return !h.hidden;
      case 'warm':
        return s.env.cold > 0;
      case 'rally':
        return h.loc !== k.loc && walkNeighbors(c, s, h.loc).some((n) => npcAt(s, n) > 0);
      case 'barricade':
        return e.at !== 'here' || (!isExit(c, h.loc) && (s.barricades[h.loc] ?? 0) < e.strength + (traits(c, s).barricadeStrength ?? 0));
      case 'snare':
        return !s.snares.some((x) => x.at === h.loc);
      case 'killerMove':
        return !k.down && k.loc !== (e.toward === 'heroine' ? h.loc : e.toward === 'lair' ? c.location.lair : e.toward);
      case 'killerStun':
      case 'killerDamage':
        return !k.down;
      case 'damage':
      case 'gangUp':
      case 'graze':
        return canReach(c, s) || minionsAt(s, h.loc).length > 0;
      case 'teleportHeroine':
        return e.to === 'exit' ? !exitOpen(c, s, h.loc) && openExits(c, s).length > 0 : e.to !== h.loc;
      case 'search':
        return (s.piles[h.loc]?.cards.length ?? 0) > 0;
      case 'evacuate':
        return npcNodes(s).length > 0;
      case 'fuel':
        return c.location.rule.kind === 'campfire' && !k.finale && (s.env.fuel ?? 0) < 3;
      case 'bus':
        return c.location.rule.kind === 'bus' && !s.env.bus;
      case 'reveal':
        return !killerSeen(c, s);
      case 'bloodlust':
      case 'wound':
      case 'log':
        return false;
      case 'if':
        return does(c, s, checkCond(c, s, e.cond) ? e.then : e.else ?? []);
      default:
        return true;
    }
  });
}

/** Everything a card could do, whatever the dice say. */
export function cardEffects(d: ActionCardDef): Effect[] {
  return d.roll ? [...(d.great ?? []), ...(d.good ?? [])] : d.always ?? [];
}

export function reqCheck(c: Content, s: GameState, d: ActionCardDef): { ok: boolean; why?: string } {
  const h = s.heroine;
  const away = s.killer.down || s.killer.loc !== h.loc;
  switch (d.req) {
    case 'killerHere':
      return !away ? { ok: true } : { ok: false, why: '{He} has to be here' };
    case 'killerAway':
      return away ? { ok: true } : { ok: false, why: 'Not with {him} in the room' };
    case 'killerNear':
      return !s.killer.down && rangeTo(c, s) <= 1 ? { ok: true } : { ok: false, why: '{He} has to be here or next door' };
    case 'searchSpace':
      if (!isSearch(c, h.loc)) return { ok: false, why: 'Nothing to search here' };
      if (!s.piles[h.loc]?.cards.length) return { ok: false, why: 'Nothing left to find here' };
      return away ? { ok: true } : { ok: false, why: 'Not with {him} in the room' };
    case 'reach':
      return canReach(c, s) || minionsAt(s, h.loc).length ? { ok: true } : { ok: false, why: s.killer.down ? '{He}’s down. Get ready.' : '{He}’s out of reach' };
    case 'survivorsNear':
      if (!away) return { ok: false, why: 'Nobody will come into a room with {him} in it' };
      return walkNeighbors(c, s, h.loc).some((n) => npcAt(s, n) > 0) ? { ok: true } : { ok: false, why: 'Nobody next door to call' };
    case 'survivorsHere':
      return npcAt(s, h.loc) > 0 ? { ok: true } : { ok: false, why: 'Nobody is with you' };
    default:
      return { ok: true };
  }
}

export function canReact(c: Content, s: GameState): boolean {
  return !!s.attack && s.attack.damage > 0 && s.heroine.hand.some((x) => actionDef(c, x.id).kind === 'reaction');
}

function itemUsable(c: Content, s: GameState, it: HeldItem): { ok: boolean; why?: string } {
  const d = itemDef(c, it.id);
  const h = s.heroine;
  if (!d.use) return { ok: false, why: d.kind === 'weapon' ? 'Used on its own when you attack' : 'Always working' };
  const dist = s.killer.down ? 99 : rangeTo(c, s);
  if (d.use.when === 'killerHere' && dist !== 0) return { ok: false, why: '{He} has to be here' };
  if (d.use.when === 'killerNear' && dist > 1) return { ok: false, why: '{He} has to be here or next door' };
  if (d.use.when === 'atNode' && h.loc !== d.use.node) return { ok: false, why: `Only at ${nodeName(c, d.use.node!)}` };
  return does(c, s, d.use.effects) ? { ok: true } : { ok: false, why: 'It wouldn’t do anything right now' };
}

export function check(c: Content, s: GameState, a: Action): Check {
  const h = s.heroine;
  const no = (why: string, cost = 0): Check => ({ ok: false, why, cost });
  const yes = (cost = 0): Check => ({ ok: true, cost });
  if (s.outcome) return no('The night is over');
  const p = s.pending;
  /** One of her actions: her turn, nothing waiting on her, and the nerve to pay for it. */
  const act = (cost: number): Check | undefined => (!canAct(s) ? no(p ? 'Finish this first' : 'Not your turn', cost) : h.nerve < cost ? no(`Needs ${cost} nerve`, cost) : undefined);
  switch (a.type) {
    case 'step': {
      const cost = stepCost(c, s, a.to);
      if (!neighbors(c, h.loc).includes(a.to)) return no('Too far: walk one place at a time', cost);
      if (!walkNeighbors(c, s, h.loc).includes(a.to)) return no(`The ${GATE_NAMES[s.env.gate ?? 0]} shutter is down`, cost);
      return act(cost) ?? yes(cost);
    }
    case 'hit': {
      const cost = 1;
      const him = canReach(c, s);
      const mins = minionsAt(s, h.loc).length > 0;
      if (a.at === 'killer' && !him) return no('{He}’s out of reach', cost);
      if (a.at === 'minion' && !mins) return no('Nobody here to hit', cost);
      const r = reqCheck(c, s, BASIC_HIT);
      if (r.ok && h.hits <= 0) return no('Once a turn', cost);
      return r.ok ? act(cost) ?? yes(cost) : no(r.why!, cost);
    }
    case 'search': {
      const r = reqCheck(c, s, { ...BASIC_HIT, req: 'searchSpace' });
      if (r.ok && h.searched) return no('Once a turn', 1);
      return r.ok ? act(1) ?? yes(1) : no(r.why!, 1);
    }
    case 'playCard': {
      const card = h.hand.find((x) => x.uid === a.uid);
      if (!card) return no('Not in hand');
      const d = actionDef(c, card.id);
      if (d.kind === 'reaction') return no('Play it when {he} attacks you', d.cost);
      const r = reqCheck(c, s, d);
      if (!r.ok) return no(r.why!, d.cost);
      if (!does(c, s, cardEffects(d))) return no('It wouldn’t do anything right now', d.cost);
      return act(d.cost) ?? yes(d.cost);
    }
    case 'push': {
      if (p?.kind !== 'roll' || !s.rolling) return no('No roll to push');
      const v = s.rolling.dice[a.die];
      return (v === 3 || v === 4) && canPush(c, s) ? yes() : no('Only an almost (3 or 4) can be pushed');
    }
    case 'resolveRoll':
      return p?.kind === 'roll' ? yes() : no('No roll');
    case 'keep': {
      if (p?.kind !== 'search') return no('Not searching');
      const ok = a.picks.length <= p.keep && new Set(a.picks).size === a.picks.length && a.picks.every((i) => i >= 0 && i < p.drawn.length);
      return ok ? yes() : no(`Keep up to ${p.keep}`);
    }
    case 'react': {
      if (p?.kind !== 'reaction') return no('Only when {he} attacks you');
      const card = h.hand.find((x) => x.uid === a.uid);
      return card && actionDef(c, card.id).kind === 'reaction' ? yes() : no('That won’t stop {him}');
    }
    case 'takeHit':
      return p?.kind === 'reaction' ? yes() : no('Nothing to take');
    case 'useItem': {
      const it = h.items.find((i) => i.uid === a.uid);
      if (!it) return no('You don’t have it');
      const u = itemUsable(c, s, it);
      return u.ok ? act(0) ?? yes() : no(u.why!);
    }
    case 'useAbility': {
      if (!abilityUnlocked(c, s)) return no(`Rescue ${ABILITY_AT} survivors to unlock it`);
      if (h.abilityUsed) return no('Once a turn');
      if (c.heroine.ability.when === 'killerHere' && (s.killer.down || s.killer.loc !== h.loc)) return no('{He} has to be here');
      return does(c, s, c.heroine.ability.effects) ? act(0) ?? yes() : no('It wouldn’t do anything right now');
    }
    case 'answer': {
      const cost = traits(c, s).freeAnswer ? 0 : 1;
      return s.env.ringing === h.loc ? act(cost) ?? yes(cost) : no('No phone ringing here', cost);
    }
    case 'ruleAct': {
      const ra = ruleAction(c);
      if (!ra) return no('Nothing to do here');
      if (!hasTag(c, h.loc, ra.tag)) return no(`Only at ${c.location.nodes.filter((n) => n.tags?.includes(ra.tag)).map((n) => n.name).join(' or ')}`, ra.cost);
      if (s.env.ruleTurn === s.round) return no('Once a turn', ra.cost);
      if (c.location.rule.kind === 'campfire' && s.killer.finale) return no('The rain put the fire out for good', ra.cost);
      if (c.location.rule.kind === 'campfire' && s.killer.loc === h.loc) return no('Not with {him} here', ra.cost);
      return does(c, s, ra.effects) ? act(ra.cost) ?? yes(ra.cost) : no('It wouldn’t do anything right now', ra.cost);
    }
    case 'pick':
      if (p?.kind !== 'offer') return no('Nothing to pick');
      if (a.i === -1) return p.of === 'card' ? yes() : no('Pick one');
      return a.i >= 0 && a.i < p.ids.length ? yes() : no('Pick one');
    case 'endTurn':
      return act(0) ?? yes();
  }
}

/** Every legal move right now: exactly what the screen lights up. */
export function legalActions(c: Content, s: GameState): Action[] {
  const h = s.heroine;
  const p = s.pending;
  const out: Action[] = [];
  const add = (a: Action) => check(c, s, a).ok && out.push(a);
  if (p?.kind === 'roll') {
    const i = s.rolling?.dice.findIndex((v) => v === 3 || v === 4) ?? -1;
    if (i >= 0) add({ type: 'push', die: i });
    add({ type: 'resolveRoll' });
  } else if (p?.kind === 'search') {
    if (p.keep >= p.drawn.length) add({ type: 'keep', picks: p.drawn.map((_, i) => i) });
    else if (p.keep === 1) p.drawn.forEach((_, i) => add({ type: 'keep', picks: [i] }));
    else p.drawn.forEach((_, i) => add({ type: 'keep', picks: p.drawn.map((_, j) => j).filter((j) => j !== i).slice(0, p.keep) }));
  } else if (p?.kind === 'reaction') {
    for (const x of h.hand) add({ type: 'react', uid: x.uid });
    add({ type: 'takeHit' });
  } else if (p?.kind === 'offer') {
    p.ids.forEach((_, i) => add({ type: 'pick', i }));
    if (!p.ids.length) add({ type: 'pick', i: -1 });
  } else if (s.phase === 'action') {
    for (const to of neighbors(c, h.loc)) add({ type: 'step', to });
    if (canReach(c, s)) add({ type: 'hit', at: 'killer' });
    if (minionsAt(s, h.loc).length) add({ type: 'hit', at: 'minion' });
    add({ type: 'search' });
    for (const x of h.hand) add({ type: 'playCard', uid: x.uid });
    for (const x of h.items) add({ type: 'useItem', uid: x.uid });
    add({ type: 'useAbility' });
    add({ type: 'ruleAct' });
    add({ type: 'answer' });
    add({ type: 'endTurn' });
  }
  return out;
}

// ── Reducer ─────────────────────────────────────────────────────────────────
export function dispatch(c: Content, prev: GameState, a: Action): GameState {
  const chk = check(c, prev, a);
  if (!chk.ok) return prev;
  const s: GameState = structuredClone(prev);
  s.fx = [];
  s.down = undefined;
  const h = s.heroine;
  /** A used card goes to the bottom of the deck: it can come back later in the night. */
  const spend = (uid: number) => {
    const i = h.hand.findIndex((x) => x.uid === uid);
    const [card] = h.hand.splice(i, 1);
    s.cardDeck.push(card.id);
    return actionDef(c, card.id);
  };
  const isAttack = (d: ActionCardDef) => d.tags.includes('attack');
  const attacking = () => {
    h.hidden = false;
    h.attacked = true;
    h.freeSteps += traits(c, s).hitStep ?? 0;
  };

  switch (a.type) {
    case 'step': {
      h.nerve -= chk.cost;
      if (h.freeSteps > 0) h.freeSteps--;
      moveHeroine(c, s, a.to);
      h.stepsThisTurn++;
      springTrap(c, s, a.to);
      break;
    }
    case 'hit': {
      h.hits--;
      h.nerve -= 1;
      const at = a.at ?? (canReach(c, s) ? 'killer' : 'minion');
      attacking();
      startRoll(c, s, BASIC_HIT, false, at);
      break;
    }
    case 'search':
      h.nerve -= 1;
      h.searched = true;
      pushFront(s, [{ op: 'search', draw: SEARCH_LOOK, keep: 1 }]);
      break;
    case 'playCard': {
      const d = spend(a.uid);
      h.nerve -= d.cost;
      log(s, `Played ${d.name}.`);
      const at = canReach(c, s) ? 'killer' : 'minion';
      if (isAttack(d)) attacking();
      if (d.roll) startRoll(c, s, d, false, at);
      else {
        s.rolling = { dice: [], converted: [], card: d.id, reaction: false, range: rangeTo(c, s), at };
        pushFront(s, d.always ?? []);
      }
      break;
    }
    case 'push':
      s.rolling!.converted.push(a.die);
      s.pending = undefined;
      if (!traits(c, s).freePush) addHorror(c, s, 1);
      finishRoll(c, s);
      break;
    case 'resolveRoll':
      finishRoll(c, s);
      break;
    case 'keep': {
      const p = s.pending as { kind: 'search'; node: NodeId; drawn: string[]; keep: number };
      s.pending = undefined;
      // What she leaves goes to the bottom: the next Search shows something new.
      s.piles[p.node].cards.push(...p.drawn.filter((_, i) => !a.picks.includes(i)));
      if (!a.picks.length) log(s, 'She leaves it all where it was.');
      for (const i of a.picks) gainItem(c, s, p.drawn[i]);
      if (traits(c, s).searchSnare) pushFront(s, [{ op: 'snare', n: 3 }]);
      break;
    }
    case 'react': {
      const d = spend(a.uid);
      s.pending = undefined;
      log(s, `Reaction: ${d.name}.`);
      if (d.roll) startRoll(c, s, d, true, 'killer');
      else pushFront(s, [...(d.always ?? []), { op: '_reactDone' }]);
      break;
    }
    case 'takeHit':
      takeAttack(c, s);
      break;
    case 'useItem': {
      const it = h.items.find((i) => i.uid === a.uid)!;
      const d = itemDef(c, it.id);
      log(s, `Used ${d.name}.`, 'good');
      spendUse(c, s, it);
      pushFront(s, d.use!.effects);
      break;
    }
    case 'useAbility':
      h.abilityUsed = true;
      log(s, `${c.heroine.ability.name}.`, 'good');
      pushFront(s, c.heroine.ability.effects);
      break;
    case 'answer':
      h.nerve -= chk.cost;
      s.env.ringing = undefined;
      log(s, '☎ She answers. Breathing… then a calm voice says her name. She hangs up first.', 'good');
      pushFront(s, [{ op: 'horror', n: 1 }]);
      break;
    case 'ruleAct': {
      const ra = ruleAction(c)!;
      h.nerve -= ra.cost;
      s.env.ruleTurn = s.round;
      log(s, `${ra.label}${ra.cost ? ` (${ra.cost} nerve)` : ''}.`);
      pushFront(s, ra.effects);
      break;
    }
    case 'pick': {
      const p = s.pending as { kind: 'offer'; of: 'card' | 'perk'; ids: string[] };
      s.pending = undefined;
      const id = p.ids[a.i];
      if (p.of === 'card') {
        s.cardDeck.push(...p.ids.filter((x) => x !== id));
        if (id) {
          h.hand.push({ uid: s.uid++, id });
          log(s, `Picked ${actionDef(c, id).name}.`);
        } else {
          h.nerveNext += 1;
          log(s, '+1 nerve next turn.', 'good');
        }
      } else {
        s.perkDeck.push(...p.ids.filter((x) => x !== id));
        const d = perkDef(c, id);
        h.perks.push(id);
        log(s, `Upgrade: ${d.name}. ${d.text}`, 'good');
        if (d.traits.toughness) {
          h.maxHealth += d.traits.toughness;
          h.health += d.traits.toughness;
        }
        if (s.phase === 'action') {
          // It works from now on, this turn included.
          h.nerve += d.traits.nerveBonus ?? 0;
          h.freeSteps += d.traits.freeSteps ?? 0;
          h.hits += d.traits.extraHits ?? 0;
        }
        if (d.onGain) pushFront(s, d.onGain);
      }
      break;
    }
    case 'endTurn':
      endTurn(c, s);
      break;
  }
  drain(c, s);
  if (a.type === 'pick' && s.phase === 'upkeep' && !s.pending && !s.outcome) {
    startTurn(c, s);
    drain(c, s);
  }
  settle(c, s);
  updateSeen(c, s);
  return s;
}

// ── Scoring ─────────────────────────────────────────────────────────────────
export function score(s: GameState) {
  const people = s.saved * 15 - s.slain * 5;
  if (s.outcome !== 'slain') return Math.max(0, people + (s.act - 1) * 20);
  return Math.max(0, 100 + people + s.heroine.health * 5 + s.heroine.lives * 20 + Math.max(0, 18 - s.round) * 5);
}

export function rating(s: GameState): { stars: number; blurb: string } {
  const sc = score(s);
  if (s.outcome === 'died') return { stars: 1, blurb: s.act === 3 ? 'So close. The sequel writes itself.' : 'Straight to video.' };
  if (sc >= 260) return { stars: 5, blurb: 'A midnight-movie legend.' };
  if (sc >= 220) return { stars: 4, blurb: 'Cult classic.' };
  if (sc >= 180) return { stars: 3, blurb: 'Solid double feature.' };
  return { stars: 2, blurb: 'She got {him}. Barely.' };
}
