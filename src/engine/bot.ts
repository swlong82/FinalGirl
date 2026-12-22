// One careful player. It plays the balance simulations, and it is also the guide: whatever it
// would do next is what glows on screen, with its reason in one line. It reads cards, items and
// upgrades by what their effects do, so it works with any content pack.
import {
  abilityUnlocked,
  actionDef,
  attackParts,
  BASIC_HIT,
  bestWeapon,
  canReach,
  cardEffects,
  check,
  distances,
  escortCap,
  exitOpen,
  exits,
  followPlan,
  hasTag,
  haven,
  isExit,
  isFlooded,
  isSearch,
  itemDef,
  killerAttack,
  killerMoveValue,
  killerSeen,
  legalActions,
  minionsAt,
  neighbors,
  nodeName,
  npcAt,
  npcNodes,
  perkDef,
  predictTarget,
  rangeTo,
  ruleAction,
  traits,
  walkDistances,
  walkNeighbors,
} from './rules';
import type { Action, Card, Content, Effect, GameState, HeldItem, NodeId, PerkFamily } from './types';

/** What she's after right now: the goal line. */
export interface Goal {
  kind: 'rescue' | 'escort' | 'fight' | 'search' | 'captives' | 'safe' | 'end';
  node?: NodeId;
  title: string;
}
export interface Thought {
  action: Action;
  why: string;
}

const hasOp = (effs: Effect[], op: Effect['op']): boolean => effs.some((e) => e.op === op || (e.op === 'if' && (hasOp(e.then, op) || hasOp(e.else ?? [], op))));
const sum = (effs: Effect[], op: 'heal' | 'nerve' | 'steps' | 'horror') => effs.reduce((n, e) => n + (e.op === op ? e.n : 0), 0);

// ── Getting around ──────────────────────────────────────────────────────────
/** What stepping into a location costs her on top of the step: danger, floods, traps, his next scene. */
function danger(c: Content, s: GameState, brave: boolean): (n: NodeId) => number {
  const kAt = seenAt(c, s);
  const kn = new Set(neighbors(c, kAt));
  const mins = new Set(s.minions.map((m) => m.loc));
  const traps = traits(c, s).trapSense ? new Set<NodeId>() : new Set(s.traps ?? []);
  return (n) =>
    (brave ? 0 : n === kAt ? 4 : kn.has(n) && s.killer.stunned === 0 && !haven(c, s, n) ? 0.5 : 0) +
    (mins.has(n) ? 1 : 0) +
    (isFlooded(c, s, n) ? 1 : 0) +
    (traps.has(n) ? 2.5 : 0) +
    (!brave && s.killer.posed === n ? 1 : 0);
}

/** Route cost from every location to `target` on foot, around shutters, him and his traps. */
function costTo(c: Content, s: GameState, target: NodeId, brave = false): Record<NodeId, number> {
  const pen = danger(c, s, brave);
  const d: Record<NodeId, number> = { [target]: 0 };
  const open = new Set<NodeId>([target]);
  const done = new Set<NodeId>();
  while (open.size) {
    let u = '';
    for (const n of open) if (!u || d[n] < d[u] || (d[n] === d[u] && n < u)) u = n;
    open.delete(u);
    done.add(u);
    for (const v of walkNeighbors(c, s, u)) {
      if (done.has(v)) continue;
      const nd = d[u] + 1 + pen(u);
      if (d[v] === undefined || nd < d[v]) {
        d[v] = nd;
        open.add(v);
      }
    }
  }
  return d;
}

/** Where she believes he is (the corn, or Lights Out, can hide him). */
function seenAt(c: Content, s: GameState): NodeId {
  return killerSeen(c, s) ? s.killer.loc : s.env.seen ?? s.killer.loc;
}

/** Exits she could lead survivors to: open now, or the bus shelter when the bus comes next turn. */
function usableExits(c: Content, s: GameState): NodeId[] {
  const r = c.location.rule;
  const busNext = r.kind === 'bus' && (s.round + 1) % (r.period ?? 3) === 0;
  return exits(c).filter((e) => exitOpen(c, s, e) || (busNext && hasTag(c, e, 'bus')));
}

function closest(c: Content, s: GameState, nodes: NodeId[], brave = false): NodeId | undefined {
  const at = (n: NodeId) => costTo(c, s, n, brave)[s.heroine.loc] ?? 99;
  return nodes.map((n) => ({ n, d: at(n) })).sort((a, b) => a.d - b.d || a.n.localeCompare(b.n))[0]?.n;
}

function stepToward(c: Content, s: GameState, to: NodeId, brave: boolean): Action | undefined {
  const h = s.heroine;
  if (to === h.loc) return undefined;
  const d = costTo(c, s, to, brave);
  const pen = danger(c, s, brave);
  const next = walkNeighbors(c, s, h.loc)
    .filter((n) => d[n] !== undefined && check(c, s, { type: 'step', to: n }).ok)
    .sort((a, b) => 1 + pen(a) + d[a] - (1 + pen(b) + d[b]) || a.localeCompare(b))[0];
  // Survivors never follow her into his room, and she doesn't stroll in by accident.
  if (!next || (next === seenAt(c, s) && !s.killer.down && !brave)) return undefined;
  return { type: 'step', to: next };
}

// ── Judging things ──────────────────────────────────────────────────────────
const armed = (c: Content, s: GameState) => !!bestWeapon(c, s, 0) || s.foundLore.length > 0;

/** Average damage of one basic Hit right now. */
function hitPower(c: Content, s: GameState): number {
  return attackParts(c, s, BASIC_HIT, 2, 0).reduce((n, [, v]) => n + v, 0);
}
/** What's left of his bar (his shield counts). */
export function barLeft(s: GameState): number {
  return s.killer.health + (s.killer.power === 'active' ? s.killer.powerHealth : 0);
}

/** Damage he'll likely do to her where she stands, before any guard. */
export function threat(c: Content, s: GameState): number {
  const k = s.killer;
  const h = s.heroine;
  if (k.down || k.stunned > 0 || h.hidden || haven(c, s, h.loc)) return 0;
  const near = (distances(c, seenAt(c, s))[h.loc] ?? 99) - (s.barricades[h.loc] ? -s.barricades[h.loc] : 0) <= killerMoveValue(c, s);
  if (!near || npcAt(s, h.loc) > 0) return 0;
  if (k.posed) return k.posed === h.loc ? killerAttack(c, s) : 0;
  const t = predictTarget(c, s);
  return t === h.loc ? killerAttack(c, s) : 0;
}

export function itemValue(c: Content, s: GameState, id: string): number {
  const d = itemDef(c, id);
  const best = bestWeapon(c, s, 0);
  if (d.kind === 'lore') return 9;
  if (d.damage) return 3 + Math.max(0, d.damage - (best ? itemDef(c, best.id).damage ?? 0 : 0)) * 4 + ((d.range ?? [0]).length > 1 ? 1 : 0) - (d.uses ? 1 : 0);
  if (d.use && hasOp(d.use.effects, 'killerDamage')) return 7;
  if (d.use && hasOp(d.use.effects, 'heal')) return 5 + (s.heroine.maxHealth - s.heroine.health);
  if (d.use && hasOp(d.use.effects, 'killerStun')) return 5;
  if (d.use && hasOp(d.use.effects, 'teleportHeroine')) return 4;
  return 3;
}

const CARD_VALUE: Record<string, number> = { fullswing: 7, cheapshot: 7, psych: 5, throw: 6, kick: 5, gangup: 4, counter: 8, dodge: 7, sprint: 6, getaway: 6, adrenaline: 6, trip: 5, hide: 4, barricade: 3, tripwire: 6, breather: 3, calm: 2, overhere: 4, everybodyout: 4, bottle: 3, ransack: 4 };
export function cardValue(c: Content, s: GameState, id: string): number {
  const h = s.heroine;
  let v = CARD_VALUE[id] ?? 4;
  const have = h.hand.filter((x) => x.id === id).length;
  v -= have * 2;
  const people = npcNodes(s).reduce((n, x) => n + npcAt(s, x), 0);
  if (id === 'breather') v += (h.maxHealth - h.health) * 1.3;
  if (id === 'calm') v += h.horror * 0.9;
  if (id === 'dodge' || id === 'counter') v += (s.killer.finale ? 2 : 0) + (h.health <= 3 ? 1 : 0);
  if (id === 'everybodyout') v += people >= 4 ? 3 : 0;
  if (id === 'getaway' || id === 'overhere') v += people ? 0 : -4;
  if (id === 'ransack') v += armed(c, s) ? -1 : 3;
  if (s.killer.finale && ['fullswing', 'cheapshot', 'throw', 'psych'].includes(id)) v += 2;
  if (id === 'tripwire' && (traits(c, s).snareBonus || traits(c, s).searchSnare)) v += 2;
  if (id === 'barricade' && traits(c, s).rigged) v += 3;
  return v;
}

const PERK_VALUE: Record<string, number> = { 'heavy-hands': 8, 'one-two': 9, 'killer-instinct': 7, payback: 5, 'big-finish': 6, 'quick-feet': 7, 'hit-and-run': 6, 'head-start': 7, shadow: 4, 'follow-me': 5, 'big-heart': 6, 'on-a-roll': 6, 'loud-voice': 4, 'for-them': 7, rigged: 5, 'sharp-wire': 5, 'home-alone': 5, 'dug-in': 5, 'nerves-of-steel': 10, 'cool-head': 5, 'ice-water': 6, 'running-on-fear': 5, 'push-through': 5, tough: 7, 'keen-eye': 4, 'both-hands': 6, packrat: 5, 'waste-not': 4, 'card-shark': 5 };
export function perkValue(c: Content, s: GameState, id: string): number {
  const fams: PerkFamily[] = [c.heroine.loves, ...s.heroine.perks.map((x) => perkDef(c, x).family)];
  let v = PERK_VALUE[id] ?? 5;
  if (fams.includes(perkDef(c, id).family)) v += 1.5;
  if (s.act === 3 && perkDef(c, id).family === 'finder') v -= 3;
  if (s.act === 3 && perkDef(c, id).family === 'protector') v -= 2;
  if (s.act === 3 && id === 'big-finish') v += 2;
  if (id === 'tough' && s.heroine.health <= 4) v += 2;
  if (id === 'for-them') v += Math.min(3, s.saved / 4) - 1;
  if (id === 'rigged' && traits(c, s).autoBarricade) v += 4;
  if (id === 'dug-in' && traits(c, s).rigged) v += 4;
  return v;
}

// ── The plan ────────────────────────────────────────────────────────────────
const here = (c: Content, s: GameState) => !s.killer.down && rangeTo(c, s) === 0;

/** Is now the time to go for him? */
function wantsFight(c: Content, s: GameState): boolean {
  const h = s.heroine;
  const k = s.killer;
  if (k.down) return false;
  const kills = hitPower(c, s) * Math.max(1, h.nerve - 1) >= barLeft(s) - 1;
  if (kills && h.health + h.lives >= 2) return true;
  if (k.finale) return h.health + h.lives * 2 >= 3 || npcNodes(s).length === 0;
  return armed(c, s) && h.health >= 5 && h.horror <= 4;
}

/** Where she wants to be, and why. */
export function currentGoal(c: Content, s: GameState): Goal {
  const h = s.heroine;
  const k = s.killer;
  const kAt = seenAt(c, s);
  const him = '{him}';
  const withHer = npcAt(s, h.loc);
  if (here(c, s) && wantsFight(c, s)) return { kind: 'fight', node: h.loc, title: s.act < 3 ? 'Knock {him} down' : 'Finish {him}' };
  if (withHer > 0 && !exitOpen(c, s, h.loc)) {
    const ex = closest(c, s, usableExits(c, s));
    if (ex) return { kind: 'escort', node: ex, title: `Get ${withHer > 1 ? 'them' : 'your survivor'} out` };
  }
  const lair = c.location.lair;
  if (s.captives?.length && h.loc !== lair && (kAt !== lair || wantsFight(c, s))) return { kind: 'captives', node: lair, title: 'Free the captives' };
  const free = npcNodes(s).filter((n) => n !== kAt && !(exitOpen(c, s, n) && isExit(c, n)));
  const victim = closest(c, s, free);
  const reach = (n: NodeId, brave = false) => costTo(c, s, n, brave)[h.loc] ?? 99;
  if (wantsFight(c, s) && kAt && (k.finale || !victim || reach(kAt, true) <= 2 || h.rescued >= 3)) return { kind: 'fight', node: kAt, title: k.finale ? 'Finish {him}' : `Go after ${him}` };
  const pile = closest(c, s, c.location.nodes.map((n) => n.id).filter((n) => isSearch(c, n) && (s.piles[n]?.cards.length ?? 0) > 0 && n !== kAt));
  if (pile && !armed(c, s) && reach(pile) + 1 < (victim ? reach(victim) : 99)) return { kind: 'search', node: pile, title: 'Find a weapon' };
  if (victim) return { kind: 'rescue', node: victim, title: npcAt(s, victim) > 1 ? `Reach ${npcAt(s, victim)} survivors` : 'Reach a survivor' };
  if (pile) return { kind: 'search', node: pile, title: armed(c, s) ? 'Search for supplies' : 'Find a weapon' };
  if (kAt && !k.down) return { kind: 'fight', node: kAt, title: `Go after ${him}` };
  return { kind: 'safe', title: 'Get ready for {him}' };
}

/** The next thing to do, and one short reason. Always legal. */
export function think(c: Content, s: GameState): Thought {
  const t = plan(c, s);
  if (check(c, s, t.action).ok) return t;
  const any = legalActions(c, s);
  return { action: any[any.length - 1] ?? { type: 'endTurn' }, why: 'Keep going.' };
}

function plan(c: Content, s: GameState): Thought {
  const h = s.heroine;
  const k = s.killer;
  const p = s.pending;
  const t = traits(c, s);
  const go = (action: Action, why: string): Thought => ({ action, why });

  // ── Answering a question ──
  if (p?.kind === 'offer') {
    if (!p.ids.length) return go({ type: 'pick', i: -1 }, 'Your hand is full: take the nerve.');
    const v = p.of === 'card' ? cardValue : perkValue;
    const i = p.ids.map((id, n) => ({ n, v: v(c, s, id) })).sort((a, b) => b.v - a.v)[0].n;
    return go({ type: 'pick', i }, p.of === 'card' ? 'A good one to have next.' : 'This one fits you.');
  }
  if (p?.kind === 'roll' && s.rolling) {
    const d = actionDef(c, s.rolling.card);
    const hits = s.rolling.dice.filter((v) => v >= 5).length;
    const die = s.rolling.dice.findIndex((v) => v === 3 || v === 4);
    const up = (d.great?.length ?? 0) > 0 && (hits === 0 || h.horror <= 3 || !!t.freePush);
    return up && die >= 0 && (h.horror <= 4 || hits === 0 || !!t.freePush) ? go({ type: 'push', die }, 'So close: push it.') : go({ type: 'resolveRoll' }, 'Good enough.');
  }
  if (p?.kind === 'search') {
    const order = p.drawn.map((id, i) => ({ i, v: itemValue(c, s, id) })).sort((a, b) => b.v - a.v);
    return go({ type: 'keep', picks: order.slice(0, p.keep).map((x) => x.i) }, `Take the ${itemDef(c, p.drawn[order[0].i]).name}.`);
  }
  if (p?.kind === 'reaction') {
    const dmg = s.attack?.damage ?? 0;
    const cards = h.hand.filter((x) => actionDef(c, x.id).kind === 'reaction');
    const counter = cards.find((x) => hasOp(cardEffects(actionDef(c, x.id)), 'counter'));
    const dodge = cards.find((x) => !hasOp(cardEffects(actionDef(c, x.id)), 'counter'));
    if (counter && dmg - 1 < h.health) return go({ type: 'react', uid: counter.uid }, 'Hit back.');
    if (dodge && (dmg >= 2 || h.health <= 3 || !counter)) return go({ type: 'react', uid: dodge.uid }, 'Get out of the way.');
    if (cards.length) return go({ type: 'react', uid: cards[0].uid }, 'Block it.');
    return go({ type: 'takeHit' }, 'Nothing to stop it with.');
  }

  // ── Her turn ──
  const isHere = here(c, s);
  const card = (pred: (effs: Effect[], x: Card) => boolean) => h.hand.find((x) => check(c, s, { type: 'playCard', uid: x.uid }).ok && pred(cardEffects(actionDef(c, x.id)), x));
  const item = (pred: (effs: Effect[], x: HeldItem) => boolean) => h.items.find((x) => check(c, s, { type: 'useItem', uid: x.uid }).ok && pred(itemDef(c, x.id).use!.effects, x));
  const play = (x: Card, why: string) => go({ type: 'playCard', uid: x.uid }, why);
  const use = (x: HeldItem, why: string) => go({ type: 'useItem', uid: x.uid }, why);
  const nm = (x: Card) => actionDef(c, x.id).name;
  const missing = h.maxHealth - h.health;
  const reachHim = canReach(c, s);
  const fight = wantsFight(c, s);
  const goal = currentGoal(c, s);
  const guard = Math.min(2, h.nerve) + (t.guard ?? 0);
  const inDanger = threat(c, s) - guard;

  // Free help first.
  if (abilityUnlocked(c, s) && check(c, s, { type: 'useAbility' }).ok) {
    const e = c.heroine.ability.effects;
    const lure = hasOp(e, 'killerMove');
    const hide = hasOp(e, 'hide');
    const calm = !hasOp(e, 'nerve') && !hasOp(e, 'rally') && hasOp(e, 'horror');
    const build = hasOp(e, 'barricade') || hasOp(e, 'snare');
    const steps = hasOp(e, 'steps') && !(goal.node && goal.node !== h.loc);
    if (!(lure && (fight || rangeTo(c, s) > 2)) && !(hide && (h.nerve > 0 || threat(c, s) === 0)) && !(calm && h.horror < 1) && !(build && h.nerve > 1) && !steps) return go({ type: 'useAbility' }, `${c.heroine.ability.name} is free, once a turn.`);
  }
  if (missing >= 2) {
    const heal = item((e) => hasOp(e, 'heal') && sum(e, 'heal') <= missing);
    if (heal) return use(heal, 'Patch yourself up: it’s free.');
  }
  if (h.horror >= 4) {
    const calm = item((e) => sum(e, 'horror') < 0) ;
    if (calm) return use(calm, 'Calm down: you roll more dice.');
    const cc = card((e) => sum(e, 'horror') < 0);
    if (cc) return play(cc, 'Calm down: you roll more dice.');
  }
  // He's in reach: is this the moment?
  if (reachHim && (fight || isHere)) {
    const flare = item((e) => hasOp(e, 'killerDamage'));
    if (flare) return use(flare, 'Hurt {him}: it’s free.');
    const attacks = h.hand.filter((x) => actionDef(c, x.id).tags.includes('attack') && check(c, s, { type: 'playCard', uid: x.uid }).ok);
    const leave = !fight && npcAt(s, h.loc) === 0 && h.health <= 3;
    if (!leave) {
      const psych = card((e) => e.some((x) => x.op === 'mod' && x.key === 'damage'));
      if (psych && h.nerve >= 1) return play(psych, 'Next attack hits harder.');
      const gang = attacks.find((x) => x.id === 'gangup' && npcAt(s, h.loc) >= 2);
      const best = gang ?? attacks.find((x) => x.id === 'throw') ?? attacks.find((x) => x.id === 'fullswing') ?? attacks.find((x) => x.id === 'cheapshot') ?? (fight ? undefined : attacks.find((x) => x.id === 'kick'));
      if (best) return play(best, `${nm(best)}: {he}’s in reach.`);
      const save = threat(c, s) > 0 && h.health <= 3 && h.nerve <= 1 && barLeft(s) > hitPower(c, s) + 1;
      if (check(c, s, { type: 'hit', at: 'killer' }).ok && !save) return go({ type: 'hit', at: 'killer' }, `Hit {him}: ${barLeft(s)} more and ${s.act < 3 ? '{he} goes down' : 'it’s over'}.`);
    }
  }
  const thrown = !isHere && card((_, x) => x.id === 'throw');
  if (thrown) return play(thrown, '{He}’s close enough to hit.');
  if (minionsAt(s, h.loc).length && check(c, s, { type: 'hit', at: 'minion' }).ok) return go({ type: 'hit', at: 'minion' }, `Get rid of ${c.killer.minions?.name.toLowerCase() ?? 'it'}.`);

  // The location's own action.
  if (check(c, s, { type: 'answer' }).ok && h.horror <= 4) return go({ type: 'answer' }, 'Pick up, or {he} comes to the ringing.');
  const ra = ruleAction(c);
  if (ra && check(c, s, { type: 'ruleAct' }).ok) {
    const kind = c.location.rule.kind;
    if (kind === 'corn' || (kind === 'campfire' && (s.env.fuel ?? 0) <= 1) || (kind === 'dj' && s.env.song === 2 && threat(c, s) > 0) || (kind === 'shutters' && gatesHelp(c, s, goal))) return go({ type: 'ruleAct' }, `${ra.label}: ${ra.text.charAt(0).toLowerCase()}${ra.text.slice(1)}.`);
  }

  // People next door, people with her.
  if (npcAt(s, h.loc) < escortCap(c, s) && !exitOpen(c, s, h.loc)) {
    const call = card((e) => hasOp(e, 'rally'));
    if (call) return play(call, 'Call them over: walking there costs more.');
  }
  if (exitOpen(c, s, h.loc)) {
    const call = card((e) => hasOp(e, 'rally'));
    if (call) return play(call, 'You’re at the exit: call them straight out.');
  }
  const out = card((e) => hasOp(e, 'evacuate'));
  if (out && npcNodes(s).filter((n) => Math.min(...exits(c).filter((e) => exitOpen(c, s, e)).map((e) => walkDistances(c, s, n, false)[e] ?? 99)) <= 1).reduce((n, x) => n + npcAt(s, x), 0) >= 2) return play(out, 'Some of them are one step from an exit.');
  if (npcAt(s, h.loc) >= 1 && goal.kind === 'escort') {
    const run = card((e) => hasOp(e, 'teleportHeroine')) ;
    if (run && (npcAt(s, h.loc) >= 2 || (costTo(c, s, goal.node!)[h.loc] ?? 0) >= 2)) return play(run, 'Straight to the exit, all of you.');
    const van = item((e) => hasOp(e, 'teleportHeroine'));
    if (van) return use(van, 'Straight to the exit, all of you.');
  }

  // Search while standing on a pile.
  const canSearch = check(c, s, { type: 'search' }).ok;
  const wantLoot = canSearch && (!armed(c, s) || (goal.kind !== 'escort' && h.nerve >= 2) || goal.kind === 'search');
  if (wantLoot && inDanger < h.health) {
    const ransack = card((e) => hasOp(e, 'search'));
    if (ransack) return play(ransack, 'Something here can help you.');
    return go({ type: 'search' }, armed(c, s) ? 'Something here can help you.' : 'You need a weapon.');
  }

  // Walk.
  if (goal.node && goal.node !== h.loc) {
    const brave = goal.kind === 'fight' || goal.node === seenAt(c, s);
    const step = stepToward(c, s, goal.node, brave);
    const far = costTo(c, s, goal.node, brave)[h.loc] ?? 99;
    if (far >= 2 && h.freeSteps === 0) {
      const run = card((e) => hasOp(e, 'steps'));
      if (run && far >= 3) return play(run, 'It’s a long way: run.');
      if (run && step === undefined && h.nerve > 0) return play(run, 'It’s a long way: run.');
    }
    // The last of her nerve is worth more as a guard when he's about to swing at someone weak.
    const spare = !(threat(c, s) > 0 && h.health <= 3 && h.nerve <= 1 && h.freeSteps === 0 && goal.kind !== 'fight');
    if (step && step.type === 'step' && spare) {
      const f = followPlan(c, s, h.loc, step.to).count;
      const place = nodeName(c, step.to);
      const why =
        goal.kind === 'escort' ? `${f ? `Lead ${f > 1 ? 'them' : 'them'} to` : 'Head for'} ${goal.node === step.to ? 'the exit' : `the exit at ${nodeName(c, goal.node)}`}.`
        : goal.kind === 'rescue' ? (goal.node === step.to ? `${npcAt(s, goal.node) > 1 ? `${npcAt(s, goal.node)} survivors are` : 'A survivor is'} waiting there.` : `Survivors at ${nodeName(c, goal.node)}.`)
        : goal.kind === 'captives' ? 'They’re running out of time.'
        : goal.kind === 'fight' ? (goal.node === step.to ? '{He}’s in there. You’re ready.' : 'Close in on {him}.')
        : goal.node === step.to ? 'There are things to find there.' : `Things to find at ${nodeName(c, goal.node)}.`;
      return go(step, why || place);
    }
  }
  if (canSearch && h.nerve >= 2) return go({ type: 'search' }, 'Something here can help you.');

  // Nothing left to chase: get ready for his turn.
  const near = !k.down && rangeTo(c, s) <= killerMoveValue(c, s) + 1;
  if (missing >= 2) {
    const rest = card((e) => hasOp(e, 'heal'));
    if (rest) return play(rest, 'Catch your breath while you can.');
  }
  if (h.nerve === 0 || !goal.node || goal.node === h.loc) {
    const juice = card((e) => sum(e, 'nerve') > 0) ;
    if (juice && (isHere || goal.kind === 'escort')) return play(juice, 'Keep going.');
    const drink = item((e) => sum(e, 'nerve') > 0);
    if (drink && (isHere || goal.kind === 'escort' || goal.kind === 'fight')) return use(drink, 'Keep going.');
  }
  if (near) {
    const stun = item((e) => hasOp(e, 'killerStun')) ;
    if (stun && threat(c, s) > 0) return use(stun, 'Stop {him} for a turn.');
    const trip = card((_, x) => x.id === 'trip');
    if (trip && (threat(c, s) > 0 || npcAt(s, h.loc) > 0)) return play(trip, '{He} loses {his} next move.');
    const wire = card((e) => hasOp(e, 'snare'));
    if (wire && !isHere) return play(wire, '{He}’s on {his} way: leave {him} something.');
    const kick = isHere && !fight && card((_, x) => x.id === 'kick');
    if (kick) return play(kick, 'Get {him} away from you.');
    const noise = card((e) => hasOp(e, 'killerMove') && !hasOp(e, 'damage'));
    if (noise && (npcAt(s, h.loc) > 0 || threat(c, s) >= 2)) return play(noise, 'Send {him} the other way.');
    const lure = item((e) => hasOp(e, 'killerMove'));
    if (lure && (npcAt(s, h.loc) > 0 || threat(c, s) >= 2)) return use(lure, 'Send {him} the other way.');
    const hide = card((e) => hasOp(e, 'hide'));
    if (hide && threat(c, s) > 0 && npcAt(s, h.loc) === 0) return play(hide, '{He}’ll walk right past.');
    const wall = card((e) => hasOp(e, 'barricade')) ;
    if (wall && !isHere && (threat(c, s) > 0 || npcAt(s, h.loc) > 0)) return play(wall, 'Keep {him} out.');
    const wall2 = item((e) => hasOp(e, 'barricade'));
    if (wall2 && !isHere) return use(wall2, 'Keep {him} out.');
  }
  if (h.horror >= 3) {
    const cc = card((e) => sum(e, 'horror') < 0) ?? undefined;
    if (cc) return play(cc, 'Calm down: you roll more dice.');
  }
  return go({ type: 'endTurn' }, h.nerve > 0 ? `End your turn. ${Math.min(2, h.nerve)} nerve left softens {his} next blow.` : 'That’s all you can do. {His} turn.');
}

/** Would swapping the shutters shorten her way to where she's going? */
function gatesHelp(c: Content, s: GameState, g: Goal): boolean {
  if (c.location.rule.kind !== 'shutters' || traits(c, s).gateKeys || !g.node || g.node === s.heroine.loc) return false;
  const now = costTo(c, s, g.node)[s.heroine.loc] ?? 99;
  const flipped: GameState = { ...s, env: { ...s.env, gate: ((s.env.gate ?? 0) + 1) % (c.location.rule.gates?.length || 2) } };
  return (costTo(c, flipped, g.node)[s.heroine.loc] ?? 99) + 1 < now;
}

export const botAction = (c: Content, s: GameState): Action => think(c, s).action;

/** Play one full night with the bot. */
export function simulate(c: Content, s: GameState, dispatch: (c: Content, s: GameState, a: Action) => GameState, maxSteps = 3000): GameState {
  for (let i = 0; i < maxSteps && !s.outcome; i++) {
    const a = botAction(c, s);
    const next = dispatch(c, s, a);
    if (next === s) throw new Error(`Stalled: phase ${s.phase}, pending ${s.pending?.kind}, action ${a.type}`);
    s = next;
  }
  return s;
}
