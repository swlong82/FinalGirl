// ─────────────────────────────────────────────────────────────────────────────
// LAST LIGHT — engine types (v2.0 rules).
// Content (killers, locations, heroines, cards) is pure data; the engine
// interprets Effect ops through one ordered effect queue. New "features"
// (expansions) = new packs, no engine edits.
// ─────────────────────────────────────────────────────────────────────────────

export type NodeId = string;

/** Who a killer behavior instruction goes after. */
export type Who = 'npc' | 'heroine' | 'any';

/** Atomic, data-driven effect operations used by every card, item, track and rule. */
export type Effect =
  // ── board & survivors
  | { op: 'spawn'; at: NodeId | 'random' | 'farFromKiller' | 'nearKiller' | 'awayFromKiller'; n: number }
  | { op: 'rally'; n: number } // pull up to n survivors from adjacent locations into hers
  | { op: 'panic'; at: 'killer' | 'heroine' } // survivors there panic right now
  | { op: 'spawnSpecial'; id: string; at: NodeId | 'random' | 'farFromKiller' | 'nearKiller' } // a named survivor joins the board
  | { op: 'spawnMinion'; at: 'killer' | 'lair' | 'nearKiller' | 'nearHeroine' | 'random'; n: number } // up to the minion limit
  | { op: 'minionsAct' } // every minion takes its behavior now
  | { op: 'enemiesAct' } // minions, then the killer, take their behavior now
  // ── the heroine
  | { op: 'steps'; n: number } // n free steps this turn (walking otherwise costs 1 nerve a step)
  | { op: 'search'; draw: number; keep: number } // look at `draw` items from this location's pile, keep `keep`
  | { op: 'horror'; n: number }
  | { op: 'heal'; n: number }
  | { op: 'wound'; n: number } // direct health loss: never an attack, so reactions can't stop it
  | { op: 'nerve'; n: number } // outside her turn: added to next turn's nerve
  | { op: 'hide' } // hidden until his turn is over, or until she attacks
  | { op: 'snare'; n: number } // a tripwire where she stands: the first enemy to step in takes n and stops
  | { op: 'evacuate' } // every survivor walks 1 toward the nearest open exit, around him
  | { op: 'barricade'; at: 'here' | 'around' | NodeId; strength: number } // around: every location next to her
  | { op: 'teleportHeroine'; to: NodeId | 'exit' } // every survivor with her comes too
  | { op: 'drawItem'; n: number } // from the spare pile (items not dealt to search piles)
  | { op: 'perk' } // pick 1 of 3 upgrades
  | { op: 'mod'; key: ModKey; n: number } // until his next turn is done
  | { op: 'warm' }
  // ── Season 2 location rules (each is a no-op where its rule isn't in play)
  | { op: 'fuel'; n: number } // The Campfire: feed the fire (fuel is capped at 3)
  | { op: 'gates' } // Security Shutters: swap which set is down
  | { op: 'bus' } // The Last Bus: the bus stops at the shelter this turn
  | { op: 'song' } // The DJ's Set: skip to the next song
  | { op: 'reveal' } // The Corn: she can see the killer until the end of the turn
  // ── Season 2 killer gimmicks
  | { op: 'trap'; at: 'nearHeroine' | 'killer' } // a steel trap is set there
  | { op: 'pose'; who: Who } // a mannequin marks where he strikes next
  | { op: 'strikePose' } // he appears at his mannequin and attacks (or hunts, if none is posed)
  // ── attacks & defense
  | { op: 'damage'; n: number } // her attack. A Hit adds her weapon, his secrets and upgrades; a card deals what it says
  | { op: 'graze' } // a Hit that rolled nothing: 1 damage, flat
  | { op: 'gangUp' } // her attack: 1, +1 for every survivor with her (4 at most)
  | { op: 'killerDamage'; n: number } // flat damage to the killer (items, tripwires); no modifiers
  | { op: 'counter'; n: number } // reaction: flat damage to whoever is attacking her
  | { op: 'block'; n: number } // reaction: reduce the incoming attack by n (99 = cancel it)
  // ── the killer
  | { op: 'bloodlust'; n: number }
  | { op: 'killerHeal'; n: number }
  | { op: 'killerStun'; n: number } // he skips that many behavior steps
  | { op: 'killerMove'; toward: 'heroine' | 'lair' | NodeId; steps: number }
  | { op: 'killerTeleport'; to: 'lair' | 'random' | 'heroine' | NodeId }
  | { op: 'target'; who: Who } // pick his target (closest; ties → most survivors → tie-break policy)
  | { op: 'hunt'; extra?: number } // move his Movement Value toward the target; stops on arrival
  | { op: 'attack'; n?: number; who?: 'heroine' } // n separate attacks on someone in his location
  | { op: 'revealPower' }
  | { op: 'event' } // reveal the next location Event card (ongoing)
  | { op: 'if'; cond: Condition; then: Effect[]; else?: Effect[] }
  | { op: 'log'; text: string }
  // ── internal sequencing (never used by content)
  | { op: '_strike'; who?: 'heroine' | 'npc' | 'any'; by?: number } // by = minion uid
  | { op: '_minion'; uid: number }
  | { op: '_minionsAll' }
  | { op: '_reactDone' }
  | { op: '_clearMods' }
  | { op: '_terror' }
  | { op: '_phase'; to: 'panic' | 'upkeep' }
  | { op: '_behavior' }
  | { op: '_actCheck' }
  | { op: '_offer' }
  | { op: '_rule'; when: 'upkeep' };

export type Condition =
  | { c: 'killerHere' }
  | { c: 'killerAdjacent' }
  | { c: 'heroineAt'; node: NodeId }
  | { c: 'alone' } // no survivors with her
  | { c: 'survivorsHere' }
  | { c: 'finale' }
  | { c: 'hurt' }
  | { c: 'horrorAtLeast'; n: number };

/** Temporary modifiers. Cleared once the killer's behavior has resolved each turn. */
export type ModKey =
  | 'rollDice' // every roll she makes
  | 'searchDice' // Search shows her n more items
  | 'attackDice'
  | 'hideDice' // he is n worse at finding her while she hides
  | 'damage' // +n to her next attack that deals at least 1
  | 'killerAttack'
  | 'killerMove';

export type NodeTag =
  | 'outdoor'
  | 'warm'
  | 'shore'
  | 'phone'
  // Season 2
  | 'fire' // The Campfire: a haven while it burns
  | 'switch' // Security Shutters: the override panel
  | 'bus' // The Last Bus: an exit only while the bus waits
  | 'booth' // The DJ's Set: skip the song here
  | 'corn' // The Corn: he can't be seen here from more than 1 step away
  | 'lookout'; // The Corn: look out over the maze here

/** One signature rule per location, interpreted by the engine. */
export interface LocationRule {
  kind: 'intermission' | 'tide' | 'power' | 'cold' | 'calls' | 'campfire' | 'shutters' | 'bus' | 'dj' | 'corn';
  name: string;
  text: string;
  period?: number;
  /** Security Shutters: two sets of edges; the set at env.gate is down. */
  gates?: [NodeId, NodeId][][];
}

export interface NodeDef {
  id: NodeId;
  name: string;
  x: number; // map coords (0..1000)
  y: number; // map coords (0..640)
  icon: string; // art key
  flavor: string;
  search?: boolean; // has an item pile
  exit?: boolean; // survivors here with her are rescued
  /** Panic table: die face 1–6 → the neighbor a panicking survivor runs to (null = freezes). Derived from the edges when omitted. */
  panic?: (NodeId | null)[];
  tags?: NodeTag[];
}

/** A named survivor with an exception to the normal survivor rules (spec §16). */
export interface SpecialDef {
  id: string;
  name: string;
  flavor: string;
  text: string; // the exception, as printed
  /** toExit: walks 1 toward the nearest exit each Upkeep. heavy: counts as 2 when following.
   *  still: never panics. loud: each Upkeep he's not with her, the killer's next target is him.
   *  wander: each Upkeep she's not with him, he wanders to a neighbor (never into the killer).
   *  medic: each Upkeep she is with them, she heals 1. brave: when an enemy attacks where he
   *  stands, he hits it first for 1. */
  trait: 'toExit' | 'heavy' | 'still' | 'loud' | 'wander' | 'medic' | 'brave';
  rescue: Effect[]; // extra reward when rescued (on top of the rescue slot)
  death: Effect[]; // consequence when eliminated (on top of bloodlust +1)
}

/** Subordinate enemies (spec §17). */
export interface MinionDef {
  name: string; // singular
  plural: string;
  text: string;
  health: number;
  move: number;
  attack: number;
  max: number; // tokens available; extra spawns are ignored
  who: Who; // what each one targets
  order: 'before' | 'after'; // relative to the killer's behavior in the Killer phase
  frozenWhenSeen?: boolean; // one in her location or next to it can't move or attack
}

/** Season 2: one signature mechanic per killer. It never names a location's nodes. */
export type Gimmick =
  | { kind: 'traps'; name: string; text: string; max: number } // leaves a trap where he was each time he moves
  | { kind: 'pose'; name: string; text: string } // telegraphs his next strike with a mannequin
  | { kind: 'captives'; name: string; text: string; max: number; timer: number } // takes survivors to {his} lair alive
  | { kind: 'fear'; name: string; text: string } // her horror powers him
  | { kind: 'stalk'; name: string; text: string; max: number }; // moves as far as she walked

export interface SetupCard {
  heroine: NodeId;
  killer: NodeId;
  npcs: NodeId[];
}

export interface LocationPack {
  id: string;
  name: string;
  tagline: string;
  era: string;
  lore: string[];
  nodes: NodeDef[];
  edges: [NodeId, NodeId][];
  lair: NodeId; // where the killer returns
  setups: SetupCard[]; // one is picked at random
  terror: EventDef[]; // location Terror cards (shuffled with the killer's)
  events: EventDef[]; // ongoing Event cards: one is revealed at setup
  specials: SpecialDef[]; // named survivors, brought in by the location's cards
  items: ItemDef[];
  palette: { sky: string; glow: string; accent: string };
  art: 'drivein' | 'coast' | 'hospital' | 'snow' | 'radio' | 'camp' | 'mall' | 'motel' | 'rink' | 'farm';
  rule: LocationRule;
}

export interface BloodlustLevel {
  move: number;
  attack: number;
  name?: string;
  text?: string;
  effects?: Effect[]; // resolved the moment this level is reached
}

export interface Behavior {
  text: string;
  effects: Effect[];
}

export interface KillerPack {
  id: string;
  name: string;
  epithet: string;
  lore: string[];
  health: number; // his health: each act's bar is a share of it (rules.ts BARS)
  horror: number; // the heroine's starting Horror Level
  bloodlust: { levels: BloodlustLevel[]; revealAt: number; max: { text: string; effects: Effect[] } };
  behavior: Behavior; // initial behavior instruction
  power: { name: string; text: string; health: number; attack?: number; move?: number; effects?: Effect[]; upkeep?: Effect[] };
  finale: { name: string; text: string; effects: Effect[]; behavior: Behavior; attack?: number; move?: number; upkeep?: Effect[] };
  revive: { name: string; text: string; effects: Effect[] }; // when she empties one of his bars before the Finale
  terror: EventDef[]; // killer Terror cards (shuffled with the location's)
  minions?: MinionDef;
  art: 'projectionist' | 'tidewife' | 'anesthetist' | 'snowblind' | 'caller' | 'trapper' | 'dresser' | 'manager' | 'mirrorball' | 'harvestman';
  gimmick?: Gimmick;
  weakness: { text: string };
  items: ItemDef[]; // lore items, always dealt into the search piles
  quotes: string[];
  pronoun?: 'he' | 'she'; // fills {he}/{him}/{his} in shared text (default he)
}

export type Difficulty = 'story' | 'standard' | 'nightmare';
export type TieBreak = 'adverse' | 'plausible' | 'comedic' | 'random';

/** What a heroine, an upgrade or a twist changes. Numbers add up, flags switch on. */
export interface Traits {
  // moving and hiding
  freeSteps?: number; // free steps at the start of every turn
  hitStep?: number; // each attack gives n free steps
  hideDice?: number; // he is n worse at finding her while she hides
  autoHide?: boolean; // ends her turn alone and away from him: she's hidden
  coldImmune?: boolean;
  trapSense?: boolean; // traps never hurt her
  gateKeys?: boolean; // shutters never stop her or the survivors with her
  sight?: number; // she sees him from this many steps away (everyone: 1)
  // fighting
  attackDice?: number;
  hitBonus?: number; // the basic Hit deals +n
  damageBonus?: number; // everything she attacks with deals +n
  finaleDamage?: number; // Hits deal +n in the Finale
  calmDamage?: number; // Hits deal +n while horror is 2 or less
  extraHits?: number; // n more Hits a turn (normally 1)
  payback?: number; // when he hurts her, her next attack deals +n
  savedDamage?: number; // Hits deal +n for every 4 people she has saved
  attackGuard?: number; // on turns she attacked, blows do n less
  packrat?: number; // Hits deal +n for every 4 items she carries
  durableWeapons?: boolean; // weapons never run out
  // staying alive
  guard?: number; // every attack on her deals n less
  crowdGuard?: number; // ...while survivors are with her
  toughness?: number; // +n maximum health (healed on the spot)
  // nerve and horror
  nerveBonus?: number; // +n nerve every turn
  fearNerve?: number; // +n nerve a turn while horror is 4 or more
  safeNerve?: number; // +n nerve next turn when she ends her turn not next to him
  ignoreFirstHorror?: boolean; // the first horror each turn doesn't count
  freePush?: boolean; // pushing a roll costs no horror
  // survivors
  escortCap?: number; // +n survivors can follow her
  rallyBonus?: number; // calls bring n more
  callStart?: number; // at the start of her turn, n survivors next door run to her
  rescueHeal?: number; // each rescue heals n
  rescueNerve?: number; // each rescue gives n nerve
  freeAnswer?: boolean;
  // building
  barricadeStrength?: number; // barricades hold n more
  snareBonus?: number; // tripwires deal n more
  rigged?: number; // each time he batters a barricade he takes n
  searchSnare?: boolean; // searching leaves a tripwire behind
  autoBarricade?: number; // ends her turn away from him: a barricade of n where she stands
  // finding things
  searchDice?: number; // Search shows n more items
  keepBonus?: number; // Search keeps n more
  doubleUse?: boolean; // one-use items work twice
  offerBonus?: number; // n more cards to choose from every turn
}
export type HeroineTraits = Traits;

export type PerkFamily = 'fighter' | 'runner' | 'protector' | 'builder' | 'nerve' | 'finder';

/** A permanent upgrade for the night: pick 1 of 3 at rescues and act breaks. */
export interface PerkDef {
  id: string;
  name: string;
  family: PerkFamily;
  text: string; // one line
  traits: Traits;
  onGain?: Effect[];
}

/** Tonight's twist: one changed rule, drawn at the start of every night. */
export interface TwistDef {
  id: string;
  name: string;
  text: string; // one line
  traits?: Traits; // changes for her
  ongoing?: Partial<Record<ModKey, number>>; // like an Event in play all night
  setup?: Effect[]; // once, at the start
  special?: 'oneWayOut' | 'company' | 'earlyShow' | 'deepDark' | 'snares' | 'boards' | 'oldWound' | 'fullHouse' | 'slowBurn' | 'pockets';
  unlock?: string; // goal id that puts it in the draw (none: from the start)
}

export interface HeroineDef {
  id: string;
  name: string;
  title: string;
  bio: string;
  health: number;
  difficulty: 'Easy' | 'Normal' | 'Hard';
  passive: { name: string; text: string };
  traits: Traits;
  start: string[]; // the cards she starts the night with
  loves: PerkFamily; // the upgrade family she's offered a little more often
  rescue: { text: string; effects: Effect[] }; // what every ordinary rescue gives her
  ability: { name: string; text: string; effects: Effect[]; when?: 'killerHere' };
  look: PortraitLook;
}

export interface PortraitLook {
  skin: string;
  hair: string;
  hairStyle: 'bob' | 'ponytail' | 'curls' | 'long' | 'pixie';
  accent: string;
  prop: 'apron' | 'ticket' | 'wrench' | 'whistle' | 'camera' | 'goggles' | 'headphones';
}

export interface EventDef {
  id: string;
  name: string;
  text: string;
  effects: Effect[];
  tone: 'dread' | 'calm' | 'killer' | 'victim';
  copies?: number;
  ongoing?: Partial<Record<ModKey, number>>; // Event cards: permanent modifiers
  upkeep?: Effect[]; // Event cards: resolved every upkeep
}

export interface ItemDef {
  id: string;
  name: string;
  kind: 'weapon' | 'tool' | 'consumable' | 'lore';
  text: string;
  uses?: number; // undefined = permanent
  damage?: number; // weapons: her Hit deals +n (the best one she carries is used)
  range?: number[]; // weapons: distances it reaches (default [0])
  searchDice?: number; // tools: Search shows n more items
  use?: { when: 'anytime' | 'killerHere' | 'killerNear' | 'atNode'; node?: NodeId; effects: Effect[]; label: string };
  onGain?: Effect[];
  lore?: string;
  copies?: number;
}

export type CardTag = 'move' | 'search' | 'attack' | 'hide' | 'heal' | 'calm' | 'barricade' | 'nerve' | 'lure' | 'rally' | 'focus' | 'reaction';

/** A trick card: picked 1 of 3 after his turn, used once. */
export interface ActionCardDef {
  id: string;
  name: string;
  cost: number;
  kind: 'action' | 'reaction';
  tags: CardTag[];
  roll: boolean; // false: resolve `always`, no dice
  dice?: number; // bonus dice
  req?: 'killerHere' | 'killerAway' | 'killerNear' | 'searchSpace' | 'reach' | 'survivorsNear' | 'survivorsHere';
  great?: Effect[]; // two or more hits
  good?: Effect[]; // exactly one hit
  fail?: Effect[];
  always?: Effect[];
  text: string; // one short line: what it does
  flavor: string;
  copies: number; // in the deck the picks are dealt from
}

// ── Runtime state ────────────────────────────────────────────────────────────

export type Phase = 'action' | 'hunter' | 'panic' | 'upkeep' | 'over';
export type Act = 1 | 2 | 3;
export type Outcome = 'slain' | 'died';

export interface HeldItem {
  uid: number;
  id: string;
  usesLeft?: number;
}

export interface Card {
  uid: number;
  id: string;
}

export interface DiceRoll {
  id: number;
  label: string;
  dice: number[];
  converted: number[]; // indices of almosts (3–4) pushed into hits
  successes: number;
  partials: number;
  band: 'great' | 'good' | 'fail';
  rerolled?: boolean;
  parts?: [string, number][]; // where the dice came from
}

export type Pending =
  | { kind: 'roll'; card: string; reaction: boolean } // an almost she could push
  | { kind: 'search'; node: NodeId; drawn: string[]; keep: number }
  | { kind: 'reaction' }
  | { kind: 'offer'; of: 'card' | 'perk'; ids: string[]; why: 'turn' | 'rescue' | 'act' | 'start' }; // pick 1

export type Fx =
  | { t: 'killerAppears' }
  | { t: 'minion'; n: number }
  | { t: 'wound'; n: number }
  | { t: 'victimSlain'; at: NodeId }
  | { t: 'saved'; n: number }
  | { t: 'dice' }
  | { t: 'card' }
  | { t: 'hit'; n: number }
  | { t: 'damage'; parts: [string, number][]; light: boolean } // how her hit on him added up
  | { t: 'act'; act: Act } // the next act begins (3 = the Finale)
  | { t: 'knockdown' } // she emptied one of his bars
  | { t: 'snare'; at: NodeId } // a tripwire went off
  | { t: 'guard'; n: number } // leftover nerve took n off the blow
  | { t: 'item' }
  | { t: 'move' }
  | { t: 'hide' }
  | { t: 'win' }
  | { t: 'lose' }
  | { t: 'horror'; n: number }
  | { t: 'stun' }
  | { t: 'terror'; id: string }
  | { t: 'event'; id: string }
  | { t: 'power' }
  | { t: 'revive'; who: 'heroine' | 'killer'; n: number }
  | { t: 'bloodlust'; level: number }
  | { t: 'unlock' }
  // The killer's movement, in order, so the board can replay his turn step by step.
  | { t: 'kstep'; at: NodeId; seen: boolean; jump?: boolean }
  | { t: 'kstrike' } // he swings at her (a beat of silence first)
  | { t: 'nearMiss'; text: string } // he passed her hiding place, or the blow missed entirely
  | { t: 'env'; text: string; src?: 'killer'; msg?: string }; // src: the killer's mechanic, not the location's rule; msg: a full sentence for the toast

export interface LogEntry {
  round: number;
  text: string;
  tone?: 'bad' | 'good' | 'killer' | 'info';
}

export interface Pile {
  cards: string[]; // index 0 = top
}

export interface GameState {
  version: 3;
  seed: number;
  rng: number;
  uid: number;
  packs: { location: string; killer: string; heroine: string };
  difficulty: Difficulty;
  tiebreak: TieBreak;
  twist?: string;
  daily?: string; // the date of the Daily Night this is
  round: number; // the current turn
  act: Act;
  actTurn: number; // turns finished in this act
  phase: Phase;
  outcome?: Outcome;

  heroine: {
    loc: NodeId;
    health: number;
    maxHealth: number;
    lives: number; // last breaths left: she gets back up that many times
    horror: number;
    nerve: number;
    nerveNext: number; // nerve gained outside her turn, paid out when her turn starts
    freeSteps: number; // steps left this turn that cost nothing
    hits: number; // Hits left this turn
    searched: boolean; // she has searched this turn
    hand: Card[]; // trick cards, used once each
    items: HeldItem[]; // everything she carries
    perks: string[]; // upgrades for the night
    hidden: boolean;
    rescued: number; // rescues so far (upgrades and her ability come at set counts)
    abilityUsed: boolean;
    horrorTakenThisTurn: number;
    overflowRound?: number; // the turn her horror last spilled over into his bloodlust (once a turn)
    payback: number; // extra damage on her next attack
    attacked: boolean; // she attacked this turn
    hurtTonight: number; // health lost all night (goals)
    breathsUsed: number;
    stepsThisTurn: number; // steps walked this turn (the Harvestman moves that far)
  };
  killer: {
    loc: NodeId;
    health: number;
    maxHealth: number;
    down: boolean; // knocked down: gone for one quiet turn, then back up with a fresh bar
    downTurn?: number; // the turn it happened
    knocks: number; // times she has knocked him down (he's tougher and angrier every time)
    knockedThisAct: boolean; // the first one each act earns an upgrade
    bloodlust: number;
    stunned: number;
    finale: boolean;
    power: 'hidden' | 'active' | 'spent';
    powerHealth: number;
    attackBonus: number;
    target?: NodeId;
    lured?: NodeId;
    posed?: NodeId; // the Window Dresser's mannequin: where he strikes next
  };
  victims: Record<NodeId, number>; // ordinary survivors
  specials: { id: string; at: NodeId }[]; // named survivors on the board
  specialsGone: { id: string; how: 'rescued' | 'dead' }[];
  minions: { uid: number; loc: NodeId; health: number }[];
  barricades: Record<NodeId, number>;
  saved: number;
  slain: number;
  slainThisTurn: number;
  victimPool: number;
  mods: Partial<Record<ModKey, number>>;

  cardDeck: string[]; // trick cards still to be offered (top first)
  perkDeck: string[];
  owed: number; // upgrades she still gets to pick
  terrorDeck: string[]; // this act's Terror cards
  terrorNext: string[]; // Act II's
  terrorDiscard: string[];
  eventDeck: string[];
  events: string[]; // ongoing Events in play
  piles: Record<NodeId, Pile>;
  spare: string[];

  queue: Effect[];
  pending?: Pending;
  attack?: { damage: number; by?: number };
  rolling?: { dice: number[]; converted: number[]; card: string; reaction: boolean; range: number; at: 'killer' | 'minion' };
  snares: { at: NodeId; n: number }[]; // her tripwires: where, and how much they hurt
  lockedExit?: NodeId; // One Way Out: shut until Act II
  env: {
    tideHigh: boolean;
    dark: boolean;
    ringing?: NodeId;
    cold: number;
    // Season 2
    fuel?: number; // The Campfire: 0–3
    gate?: number; // Security Shutters: which set is down (index into rule.gates)
    bus?: boolean; // The Last Bus: the bus is waiting this turn
    song?: number; // The DJ's Set: 0 fast, 1 couples skate, 2 strobe
    seen?: NodeId; // where she last saw him; '' once she knows he has moved on
    could?: NodeId[]; // the places he could be, from what she has seen and heard
    revealed?: number; // The Corn: the turn she looked out (she sees him all that turn)
    ruleTurn?: number; // the turn she last used the location's action
  };
  traps?: NodeId[]; // the Trapper's traps
  captives?: { id?: string; timer: number; taken: number }[]; // held in the killer's lair (id = a named survivor; timer = her Action phases left)

  down?: { heroine?: boolean; killer?: boolean }; // deaths in the current resolution
  attacks: number; // attacks that landed tonight (goals)
  marks: { cleanActOne?: boolean; knockActOne?: boolean }; // for the goals: Act One without a scratch, or with him on the floor
  lastRoll?: DiceRoll;
  lastTerror?: string;
  foundLore: string[];
  log: LogEntry[];
  fx: Fx[];
  /** The guided first night. */
  staged?: boolean;
}

export type Action =
  | { type: 'step'; to: NodeId } // walk next door (1 nerve, or a free step)
  | { type: 'hit'; at?: 'killer' | 'minion' } // the basic attack (1 nerve)
  | { type: 'search' } // look through this location's pile (1 nerve)
  | { type: 'playCard'; uid: number }
  | { type: 'push'; die: number } // an almost counts as a hit, for 1 horror
  | { type: 'resolveRoll' }
  | { type: 'keep'; picks: number[] }
  | { type: 'react'; uid: number }
  | { type: 'takeHit' }
  | { type: 'useItem'; uid: number }
  | { type: 'useAbility' }
  | { type: 'answer' }
  | { type: 'ruleAct' } // the location's own action (stoke, override, skip the song, look out)
  | { type: 'pick'; i: number } // 1 of the cards or upgrades on offer
  | { type: 'endTurn' };

export interface Content {
  location: LocationPack;
  killer: KillerPack;
  heroine: HeroineDef;
  actions: ActionCardDef[];
  perks: PerkDef[];
  twists: TwistDef[];
}
