import { describe, expect, it } from 'vitest';
import { buildContent, LOCATIONS } from '../src/content/registry';
import { check, dispatch, exitOpen, gateDown, haven, killerAttack, killerMoveValue, killerHeard, killerSeen, killerShownAt, newGame, npcAt, rollPool, searchLook, stepCost, traits, walkDistances, walkNeighbors, BASIC_HIT } from '../src/engine/rules';
import type { Action, Content, GameState } from '../src/engine/types';

// One block per location rule, killer gimmick, and heroine: each one has to do what its line says.
const C = (h: string, l: string, k: string) => buildContent(l, k, h);

function act(c: Content, s: GameState, a: Action): GameState {
  const n = dispatch(c, s, a);
  expect(n, `illegal: ${JSON.stringify(a)} (${check(c, s, a).why})`).not.toBe(s);
  return n;
}
/** Nobody about, no twist, no cards; her at `h`, him at `k`. */
function setup(c: Content, h: string, k: string, seed = 1): GameState {
  const s = newGame(c, seed, 'standard', 'adverse', { twist: 'none' });
  for (const n of Object.keys(s.victims)) s.victims[n] = 0;
  s.queue = [];
  s.pending = undefined;
  s.events = [];
  s.specials = [];
  s.minions = [];
  s.victimPool = 0;
  s.heroine.loc = h;
  s.killer.loc = k;
  s.heroine.hand = [];
  s.env.seen = k;
  return s;
}
const give = (s: GameState, id: string) => {
  const card = { uid: s.uid++, id };
  s.heroine.hand.push(card);
  return card.uid;
};
const calmTerror = (c: Content) => c.location.terror.find((t) => t.effects.every((e) => ['spawn', 'log', 'spawnSpecial'].includes(e.op)))!.id;
/** End her turn, take the blows, and stop at the pick. */
function hisTurn(c: Content, s: GameState): GameState {
  if (!s.killer.finale) s.terrorDeck = [calmTerror(c), ...s.terrorDeck.slice(1)];
  s = act(c, s, { type: 'endTurn' });
  while (s.pending?.kind === 'reaction') s = act(c, s, { type: 'takeHit' });
  return s;
}
const nextTurn = (c: Content, s: GameState): GameState => {
  s = hisTurn(c, s);
  while (s.pending?.kind === 'offer') s = act(c, s, { type: 'pick', i: s.pending.ids.length ? 0 : -1 });
  return s;
};
const tagged = (c: Content, tag: string) => c.location.nodes.find((n) => n.tags?.includes(tag as never))!.id;
const P = 'the-projectionist';
const loc = (rule: string) => LOCATIONS.find((l) => l.rule.kind === rule)!.id;

describe('Season 1 places', () => {
  it('Intermission: horror −1 every 5th turn', () => {
    const c = C('rosa', loc('intermission'), P);
    const s = setup(c, c.location.nodes.find((n) => n.search)!.id, c.location.lair);
    s.killer.stunned = 9;
    s.heroine.horror = 4;
    s.round = 5;
    expect(hisTurn(c, s).heroine.horror).toBe(3);
  });
  it('The Tide: a step onto the shore costs 1 more at high water', () => {
    const c = C('rosa', loc('tide'), P);
    const shore = tagged(c, 'shore');
    const from = walkNeighbors(c, setup(c, shore, c.location.lair), shore)[0];
    const s = setup(c, from, c.location.lair);
    s.heroine.freeSteps = 0;
    expect(stepCost(c, s, shore)).toBe(1);
    s.env.tideHigh = true;
    expect(stepCost(c, s, shore)).toBe(2);
  });
  it('Blackouts: searching shows 1 less and he moves 1 more', () => {
    const c = C('rosa', loc('power'), P);
    const s = setup(c, c.location.nodes.find((n) => n.search)!.id, c.location.lair);
    const [look, move] = [searchLook(c, s), killerMoveValue(c, s)];
    s.env.dark = true;
    expect([searchLook(c, s), killerMoveValue(c, s)]).toEqual([look - 1, move + 1]);
  });
  it('The cold: outdoors gets colder, a fire warms, Sunny feels nothing', () => {
    const c = C('rosa', loc('cold'), P);
    const s = setup(c, tagged(c, 'outdoor'), c.location.lair);
    s.killer.stunned = 9;
    let n = hisTurn(c, s);
    expect(n.env.cold).toBe(1);
    n.heroine.loc = tagged(c, 'warm');
    n = act(c, n, { type: 'pick', i: 0 });
    n.killer.stunned = 9;
    expect(hisTurn(c, n).env.cold).toBe(0);
    const sunny = C('sunny', loc('cold'), P);
    const t = setup(sunny, tagged(sunny, 'outdoor'), sunny.location.lair);
    t.killer.stunned = 9;
    expect(hisTurn(sunny, t).env.cold).toBe(0);
  });
  it('The Request Line: answer it, or he walks toward it', () => {
    const c = C('rosa', loc('calls'), P);
    const phone = tagged(c, 'phone');
    const s = setup(c, phone, c.location.lair);
    s.env.ringing = phone;
    const n = act(c, s, { type: 'answer' });
    expect(n.env.ringing).toBeUndefined();
    expect(n.heroine.horror).toBe(s.heroine.horror + 1);
    expect(check(C('dee', loc('calls'), P), s, { type: 'answer' }).cost).toBe(0);
  });
});

describe('The Campfire (Camp Tamarack)', () => {
  const c = C('rosa', 'camp-tamarack', P);
  const fire = tagged(c, 'fire');
  it('a lit fire keeps him out; it burns down every turn and can be stoked', () => {
    const next = walkNeighbors(c, setup(c, fire, c.location.lair), fire)[0];
    let s = setup(c, fire, next);
    s.victims[fire] = 2;
    s.killer.bloodlust = 4;
    expect(haven(c, s, fire)).toBe(true);
    s = hisTurn(c, s);
    expect(s.killer.loc).not.toBe(fire);
    expect(s.slain).toBe(0);
    expect(s.env.fuel).toBe(2);
    s = act(c, s, { type: 'pick', i: 0 });
    expect(act(c, s, { type: 'ruleAct' }).env.fuel).toBe(3);
  });
  it('an unlit fire, or the Finale, gives no shelter', () => {
    const s = setup(c, fire, c.location.lair);
    s.env.fuel = 0;
    expect(haven(c, s, fire)).toBe(false);
    s.env.fuel = 3;
    s.killer.finale = true;
    expect(haven(c, s, fire)).toBe(false);
  });
});

describe('Security Shutters (Starlite Galleria)', () => {
  const c = C('rosa', 'starlite-galleria', P);
  it('either set leaves everywhere reachable on foot', () => {
    for (const gate of [0, 1]) {
      const s = setup(c, c.location.lair, c.location.lair);
      s.env.gate = gate;
      expect(Object.keys(walkDistances(c, s, c.location.lair)).length).toBe(c.location.nodes.length);
    }
  });
  it('a closed shutter stops her, never him; the sets swap every turn; Override swaps them; Bea has the keys', () => {
    const [a, b] = c.location.rule.gates![0][0];
    const s = setup(c, a, c.location.nodes.find((n) => ![a, b].includes(n.id))!.id);
    s.env.gate = 0;
    expect(gateDown(c, s, a, b)).toBe(true);
    expect(check(c, s, { type: 'step', to: b }).ok).toBe(false);
    expect(check(C('bea', 'starlite-galleria', P), s, { type: 'step', to: b }).ok).toBe(true);
    s.killer.stunned = 9;
    expect(hisTurn(c, structuredClone(s)).env.gate).toBe(1);
    s.heroine.loc = tagged(c, 'switch');
    expect(act(c, s, { type: 'ruleAct' }).env.gate).toBe(1);
  });
});

describe('The Last Bus (Paloma Motor Court)', () => {
  const c = C('rosa', 'paloma-motor-court', P);
  it('the shelter is an exit only while the bus waits; it leaves with everyone there', () => {
    const shelter = tagged(c, 'bus');
    const s = setup(c, c.location.nodes.find((n) => n.search)!.id, c.location.lair);
    s.killer.stunned = 9;
    s.env.bus = false;
    expect(exitOpen(c, s, shelter)).toBe(false);
    s.env.bus = true;
    expect(exitOpen(c, s, shelter)).toBe(true);
    s.victims[shelter] = 3;
    s.victimPool = 0;
    const n = hisTurn(c, s);
    expect(n.saved).toBe(3);
    expect(n.env.bus).toBe(false);
  });
});

describe('The DJ’s Set (Rollerdrome)', () => {
  const c = C('margo', 'rollerdrome-skateland', P);
  it('fast song: a free step, he moves +1; skate: 1 item fewer; strobe: he hits +1; the booth skips', () => {
    const s = setup(c, tagged(c, 'booth'), c.location.lair);
    s.env.song = 1;
    const [move, atk, look] = [killerMoveValue(c, s), killerAttack(c, s), searchLook(c, s)];
    s.env.song = 0;
    expect(killerMoveValue(c, s)).toBe(move + 1);
    expect(searchLook(c, s)).toBe(look + 1);
    s.env.song = 2;
    expect(killerAttack(c, s)).toBe(atk + 1);
    expect(act(c, s, { type: 'ruleAct' }).env.song).toBe(0);
    s.killer.stunned = 9;
    s.env.song = 2;
    const n = nextTurn(c, s);
    expect(n.env.song).toBe(0);
    expect(n.heroine.freeSteps).toBe(1);
  });
});

describe('The Corn (Harrow Farm)', () => {
  const c = C('rosa', 'harrow-farm', P);
  const corn = tagged(c, 'corn');
  it('it swallows his footsteps; the pin stays where she last saw him; the lookout finds him', () => {
    const far = Object.entries(walkDistances(c, setup(c, corn, corn), corn)).find(([, d]) => d >= 2)![0];
    const s = setup(c, far, corn);
    s.env.seen = c.location.lair;
    expect(killerSeen(c, s)).toBe(false);
    expect(killerShownAt(c, s)).toBe(c.location.lair);
    expect(killerHeard(c, s)).toBeUndefined();
    s.heroine.loc = tagged(c, 'lookout');
    if (!killerSeen(c, s)) expect(killerSeen(c, act(c, s, { type: 'ruleAct' }))).toBe(true);
  });
});

describe('The Trapper', () => {
  it('leaves a trap where he was; stepping in costs 1 health; Nora springs it safely', () => {
    const c = C('rosa', 'holloway-drive-in', 'the-trapper');
    const [her, him] = [c.location.nodes[0].id, c.location.lair];
    const s = setup(c, her, him);
    s.killer.bloodlust = 4;
    const n = hisTurn(c, s);
    if (n.killer.loc !== him) expect(n.traps).toContain(him);
    const t = setup(c, her, him);
    const to = walkNeighbors(c, t, her).find((x) => x !== him)!;
    t.traps = [to];
    expect(act(c, t, { type: 'step', to }).heroine.health).toBe(t.heroine.health - 1);
    const nora = C('nora', 'holloway-drive-in', 'the-trapper');
    expect(act(nora, t, { type: 'step', to }).heroine.health).toBe(t.heroine.health);
  });
});

describe('The Window Dresser', () => {
  it('poses a mannequin, strikes there next turn; a barricade holds him out; a noise topples it', () => {
    const c = C('rosa', 'holloway-drive-in', 'the-window-dresser');
    const her = c.location.nodes.find((n) => n.search)!.id;
    const s = setup(c, her, c.location.nodes.find((n) => n.id !== her && n.id !== c.location.lair && !n.exit)!.id);
    s.killer.posed = her;
    s.heroine.nerve = 0;
    expect(hisTurn(c, structuredClone(s)).heroine.health).toBeLessThan(s.heroine.health);
    const b = structuredClone(s);
    b.barricades[her] = 2;
    expect(hisTurn(c, b).killer.loc).not.toBe(her);
    const uid = give(s, 'bottle');
    expect(act(c, s, { type: 'playCard', uid }).killer.posed).toBeUndefined();
  });
});

describe('The Night Manager', () => {
  it('takes people to her lair alive; get there in time and they’re free', () => {
    const c = C('rosa', 'holloway-drive-in', 'the-night-manager');
    const at = c.location.nodes.find((n) => n.search && n.id !== c.location.lair)!.id;
    const her = walkNeighbors(c, setup(c, c.location.lair, at), c.location.lair)[0];
    let s = setup(c, her, at);
    s.victims[at] = 1;
    s.heroine.hidden = true; // or she'd come for Rosa first
    s = hisTurn(c, s);
    expect(s.captives?.length).toBe(1);
    expect(s.slain).toBe(0);
    s = act(c, s, { type: 'pick', i: 0 });
    s.heroine.loc = her;
    s.killer.loc = at;
    s = act(c, s, { type: 'step', to: c.location.lair });
    expect(s.captives).toEqual([]);
    expect(npcAt(s, c.location.lair)).toBe(1);
  });
});

describe('The Mirrorball and the Harvestman', () => {
  it('her fear speeds him up at 5 and sharpens him at 6', () => {
    const c = C('rosa', 'holloway-drive-in', 'the-mirrorball');
    const s = setup(c, c.location.nodes[0].id, c.location.lair);
    s.heroine.horror = 4;
    const [move, atk] = [killerMoveValue(c, s), killerAttack(c, s)];
    s.heroine.horror = 5;
    expect(killerMoveValue(c, s)).toBe(move + 1);
    s.heroine.horror = 6;
    expect(killerAttack(c, s)).toBe(atk + 1);
  });
  it('the Harvestman moves as far as she walked', () => {
    const c = C('rosa', 'holloway-drive-in', 'the-harvestman');
    const s = setup(c, c.location.nodes[0].id, c.location.lair);
    expect(killerMoveValue(c, s)).toBe(1);
    s.heroine.stepsThisTurn = 3;
    expect(killerMoveValue(c, s)).toBe(3);
  });
});

describe('Heroines', () => {
  const at = (h: string) => {
    const c = C(h, 'holloway-drive-in', P);
    return { c, s: setup(c, c.location.nodes.find((n) => n.search && n.id !== c.location.lair)!.id, c.location.lair) };
  };
  it('each one’s line is true', () => {
    let { c, s } = at('june');
    expect(searchLook(c, s)).toBe(3);
    ({ c, s } = at('roxy'));
    expect(traits(c, s).hitBonus).toBe(1);
    ({ c, s } = at('sunny'));
    expect(rollPool(c, s, BASIC_HIT)).toBe(rollPool(C('june', 'holloway-drive-in', P), s, BASIC_HIT) + 1);
    ({ c, s } = at('lou'));
    const n = act(c, s, { type: 'search' });
    expect(n.pending).toMatchObject({ kind: 'search', keep: 2 });
    ({ c, s } = at('dee'));
    s.killer.loc = s.heroine.loc;
    s.heroine.nerve = 0;
    expect(s.heroine.health - hisTurn(c, s).heroine.health).toBe(Math.max(0, killerAttack(c, s) - 1));
    ({ c, s } = at('ivy'));
    s.heroine.horror = 1;
    s.killer.loc = walkNeighbors(c, s, s.heroine.loc)[0];
    s.killer.stunned = 9;
    s.killer.down = false;
    expect(hisTurn(c, s).heroine.horror).toBe(1);
  });
  it('every ability can be used once it is earned, and only once a turn', () => {
    for (const h of ['rosa', 'june', 'margo', 'tess', 'ivy', 'sunny', 'dee', 'nora', 'bea', 'lou', 'roxy', 'mae']) {
      const { c, s } = at(h);
      s.heroine.rescued = 3;
      s.heroine.health -= 3;
      s.heroine.horror = 4;
      for (const n of walkNeighbors(c, s, s.heroine.loc)) s.victims[n] = 1;
      s.killer.loc = c.heroine.ability.when === 'killerHere' ? s.heroine.loc : c.location.nodes.find((n) => n.id !== s.heroine.loc && n.id !== c.location.lair && !n.exit)!.id;
      const chk = check(c, s, { type: 'useAbility' });
      expect(chk.ok, `${h}: ${chk.why}`).toBe(true);
      let n = dispatch(c, s, { type: 'useAbility' });
      if (n.pending?.kind === 'search') n = act(c, n, { type: 'keep', picks: n.pending.drawn.map((_, i) => i).slice(0, n.pending.keep) });
      expect(n.heroine.abilityUsed).toBe(true);
      if (!n.pending) expect(check(c, n, { type: 'useAbility' }).ok).toBe(false);
    }
  });
});

describe('maps', () => {
  it('every place has two exits, item piles, and the spots its rule needs', () => {
    const need: Record<string, string> = { tide: 'shore', cold: 'warm', calls: 'phone', campfire: 'fire', shutters: 'switch', bus: 'bus', dj: 'booth', corn: 'corn' };
    for (const l of LOCATIONS) {
      expect(l.nodes.filter((n) => n.exit).length, l.id).toBe(2);
      expect(l.nodes.filter((n) => n.search).length, l.id).toBeGreaterThanOrEqual(4);
      if (need[l.rule.kind]) expect(l.nodes.some((n) => n.tags?.includes(need[l.rule.kind] as never)), `${l.id} ${l.rule.kind}`).toBe(true);
    }
  });
});

describe('the replay of his turn', () => {
  it('records each step in order, and the swing before the blow', () => {
    const c = C('rosa', 'holloway-drive-in', P);
    const her = c.location.nodes.find((n) => n.search && n.id !== c.location.lair)!.id;
    const s = setup(c, her, walkNeighbors(c, setup(c, her, c.location.lair), her).find((n) => !c.location.nodes.find((x) => x.id === n)!.exit)!);
    s.heroine.nerve = 0;
    s.killer.bloodlust = 3;
    const n = hisTurn(c, s);
    const kinds = n.fx.map((f) => f.t);
    expect(kinds.indexOf('kstep')).toBeGreaterThanOrEqual(0);
    expect(kinds.indexOf('kstrike')).toBeGreaterThan(kinds.indexOf('kstep'));
    expect(kinds.indexOf('wound')).toBeGreaterThan(kinds.indexOf('kstrike'));
  });
});
