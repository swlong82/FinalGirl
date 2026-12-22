import { describe, expect, it } from 'vitest';
import { buildContent, HEROINES, KILLERS, LOCATIONS } from '../src/content/registry';
import { KEEPSAKES } from '../src/content/twists';
import {
  ABILITY_AT, ACT_TURNS, attackParts, barSize, BASIC_HIT, cardEffects, check, DIFFICULTY, dispatch, distances, does, guardNow, HAND_LIMIT, isExit,
  itemDef, killerAttack, MAX_HORROR, neighbors, newGame, nodeName, npcAt, OFFER, panicTable, PERK_AT, PILE_SIZE, predictTarget, searchLook, SEARCH_LOOK, SETUP_SURVIVORS, stepCost, traits,
} from '../src/engine/rules';
import { simulate } from '../src/engine/bot';
import type { Action, Content, GameState } from '../src/engine/types';

const C = (h = 'june', l = 'holloway-drive-in', k = 'the-projectionist') => buildContent(l, k, h);

/** Dispatch and insist the action was legal. */
function act(c: Content, s: GameState, a: Action): GameState {
  const n = dispatch(c, s, a);
  expect(n, `illegal: ${JSON.stringify(a)} (${check(c, s, a).why})`).not.toBe(s);
  return n;
}

/** A calm, controlled board: nobody around, no twist, no cards, the killer parked as far off as it gets. */
function quiet(c: Content, seed = 1, difficulty: GameState['difficulty'] = 'standard'): GameState {
  const s = newGame(c, seed, difficulty, 'adverse', { twist: 'none' });
  for (const k of Object.keys(s.victims)) s.victims[k] = 0;
  s.victimPool = 0;
  s.queue = [];
  s.pending = undefined;
  s.events = [];
  s.heroine.hand = [];
  s.heroine.freeSteps = 0;
  const d = distances(c, s.heroine.loc);
  s.killer.loc = Object.keys(d).sort((a, b) => d[b] - d[a])[0];
  return s;
}
/** Him in the room with her. */
const together = (c: Content, seed = 1, difficulty: GameState['difficulty'] = 'standard') => {
  const s = quiet(c, seed, difficulty);
  s.killer.loc = s.heroine.loc = c.location.nodes.find((n) => !n.exit && n.id !== c.location.lair)!.id;
  return s;
};
const give = (s: GameState, id: string) => {
  const card = { uid: s.uid++, id };
  s.heroine.hand.push(card);
  return card.uid;
};
const perk = (s: GameState, id: string) => {
  s.heroine.perks = [...s.heroine.perks, id];
  return s;
};
/** A location Terror card with no effect on her or him, so a turn can be read on its own. */
const calmTerror = (c: Content) => c.location.terror.find((t) => t.effects.every((e) => ['spawn', 'log', 'spawnSpecial'].includes(e.op)))!.id;
/** End her turn; take every blow; stop at the next pick. */
function endTurn(c: Content, s: GameState, calm = true): GameState {
  if (calm && !s.killer.finale) s.terrorDeck = [calmTerror(c), ...s.terrorDeck.slice(1)];
  s = act(c, s, { type: 'endTurn' });
  while (s.pending?.kind === 'reaction') s = act(c, s, { type: 'takeHit' });
  return s;
}
/** ...and through the pick, to her next turn. */
function nextTurn(c: Content, s: GameState): GameState {
  s = endTurn(c, s);
  while (s.pending?.kind === 'offer' && !s.outcome) s = act(c, s, { type: 'pick', i: s.pending.ids.length ? 0 : -1 });
  return s;
}

describe('content', () => {
  it('references are valid', () => {
    for (const l of LOCATIONS) {
      const ids = new Set(l.nodes.map((n) => n.id));
      for (const [a, b] of l.edges) expect(ids.has(a) && ids.has(b), `${l.id} edge ${a}-${b}`).toBe(true);
      expect(ids.has(l.lair)).toBe(true);
      expect(l.nodes.some((n) => n.exit), `${l.id} needs an exit`).toBe(true);
      expect(l.nodes.some((n) => n.search), `${l.id} needs a search location`).toBe(true);
      expect(l.events.length).toBeGreaterThan(0);
      for (const st of l.setups) for (const id of [st.heroine, st.killer, ...st.npcs]) expect(ids.has(id), `${l.id} setup ${id}`).toBe(true);
      const json = JSON.stringify([l.terror, l.events, l.items]);
      for (const m of json.matchAll(/"(?:at|node|toward|to)":"([a-zA-Z]+)"/g))
        if (!['random', 'farFromKiller', 'nearKiller', 'nearHeroine', 'awayFromKiller', 'around', 'heroine', 'killer', 'lair', 'here', 'exit'].includes(m[1])) expect(ids.has(m[1]), `${l.id} ref ${m[1]}`).toBe(true);
    }
  });

  it('killer packs never name a place, so any killer works anywhere', () => {
    const generic = ['random', 'farFromKiller', 'nearKiller', 'nearHeroine', 'awayFromKiller', 'around', 'killer', 'heroine', 'lair', 'here', 'exit'];
    for (const k of KILLERS)
      for (const m of JSON.stringify([k.terror, k.items, k.finale, k.bloodlust, k.power, k.behavior, k.revive]).matchAll(/"(?:at|node|toward|to)":"([a-zA-Z]+)"/g))
        expect(generic, `${k.id} refs ${m[1]}`).toContain(m[1]);
  });

  it('every place has a panic table that points next door', () => {
    for (const l of LOCATIONS) {
      const c = C('june', l.id);
      for (const n of l.nodes) {
        const t = panicTable(c, n.id);
        expect(t.length).toBe(6);
        for (const to of t) if (to) expect(neighbors(c, n.id), `${l.id} ${n.id}→${to}`).toContain(to);
      }
    }
  });

  it('cards and upgrades say it in one short line', () => {
    const c = C();
    const words = (t: string) => t.trim().split(/\s+/).length;
    for (const a of c.actions) expect(words(a.text), a.id).toBeLessThanOrEqual(14);
    for (const p of c.perks) expect(words(p.text), p.id).toBeLessThanOrEqual(16);
    for (const t of c.twists) expect(words(t.text), t.id).toBeLessThanOrEqual(14);
    for (const h of HEROINES) {
      expect(words(h.passive.text), `${h.id} passive`).toBeLessThanOrEqual(16);
      expect(words(h.ability.text), `${h.id} ability`).toBeLessThanOrEqual(18);
      for (const id of h.start) expect(c.actions.some((a) => a.id === id), `${h.id} starts with ${id}`).toBe(true);
      expect(c.perks.some((p) => p.family === h.loves)).toBe(true);
    }
  });

  it('what a card says is what it does', () => {
    const c = C();
    for (const a of c.actions) {
      const n = Math.max(0, ...cardEffects(a).map((e) => (e.op === 'damage' ? e.n : 0)));
      if (n) expect(a.text, a.id).toContain(String(n));
      for (const e of cardEffects(a)) if (e.op === 'heal') expect(a.text).toContain(`Heal ${e.n}`);
    }
  });
});

describe('setup', () => {
  it('starts simple: her two cards, full nerve, her health, people to save', () => {
    const c = C('rosa');
    const s = newGame(c, 5, 'standard', 'adverse', { twist: 'none' });
    expect(s.log[0].text).toMatch(/^The feature begins\./);
    expect(s.heroine.hand.map((x) => x.id)).toEqual(c.heroine.start);
    expect(s.heroine.nerve).toBe(DIFFICULTY.standard.nerve);
    expect(s.heroine.lives).toBe(1);
    expect(s.terrorDeck.length).toBe(ACT_TURNS[0]);
    expect(s.terrorNext.length).toBe(ACT_TURNS[1]);
    expect(s.events.length).toBe(0); // Events wait for Act Two
    expect(s.killer.health).toBe(barSize(c, 'standard', 1, 0));
    const set = c.location.setups.find((x) => x.heroine === s.heroine.loc && x.killer === s.killer.loc)!;
    for (const at of set.npcs) expect(s.victims[at]).toBeGreaterThanOrEqual(SETUP_SURVIVORS);
    for (const n of c.location.nodes.filter((x) => x.search)) expect(s.piles[n.id].cards.length).toBe(PILE_SIZE);
    const dealt = Object.values(s.piles).flatMap((p) => p.cards);
    for (const lore of c.killer.items) expect(dealt).toContain(lore.id);
  });

  it('refuses illegal actions without changing anything', () => {
    const c = C();
    const s = newGame(c, 1, 'standard', 'adverse', { twist: 'none' });
    expect(dispatch(c, s, { type: 'playCard', uid: -1 })).toBe(s);
    expect(dispatch(c, s, { type: 'pick', i: 0 })).toBe(s);
    expect(dispatch(c, s, { type: 'takeHit' })).toBe(s);
  });
});

describe('her turn', () => {
  it('a step costs 1 nerve, a free step nothing, and only next door', () => {
    const c = C();
    let s = quiet(c);
    const to = neighbors(c, s.heroine.loc)[0];
    const n = s.heroine.nerve;
    expect(stepCost(c, s, to)).toBe(1);
    s = act(c, s, { type: 'step', to });
    expect(s.heroine.nerve).toBe(n - 1);
    s.heroine.freeSteps = 1;
    const back = neighbors(c, s.heroine.loc)[0];
    s = act(c, s, { type: 'step', to: back });
    expect(s.heroine.nerve).toBe(n - 1);
    expect(s.heroine.freeSteps).toBe(0);
    const far = c.location.nodes.find((x) => x.id !== s.heroine.loc && !neighbors(c, s.heroine.loc).includes(x.id))!;
    expect(check(c, s, { type: 'step', to: far.id }).ok).toBe(false);
  });

  it('one Search and one Hit a turn', () => {
    const c = C();
    let s = quiet(c);
    s.heroine.loc = c.location.nodes.find((n) => n.search && n.id !== s.killer.loc)!.id;
    s = act(c, s, { type: 'search' });
    expect(s.pending?.kind).toBe('search');
    s = act(c, s, { type: 'keep', picks: [0] });
    expect(check(c, s, { type: 'search' }).why).toBe('Once a turn');

    let t = together(c);
    t.killer.health = t.killer.maxHealth = 99;
    t = act(c, t, { type: 'hit', at: 'killer' });
    if (t.pending?.kind === 'roll') t = act(c, t, { type: 'resolveRoll' });
    expect(check(c, t, { type: 'hit', at: 'killer' }).why).toBe('Once a turn');
    t = perk(together(c), 'one-two');
    t.heroine.hits = 2;
    t.killer.health = t.killer.maxHealth = 99;
    for (let i = 0; i < 2; i++) {
      t = act(c, t, { type: 'hit', at: 'killer' });
      if (t.pending?.kind === 'roll') t = act(c, t, { type: 'resolveRoll' });
    }
    expect(check(c, t, { type: 'hit', at: 'killer' }).ok).toBe(false);
  });

  it('a Search shows 2, she keeps 1, the other goes to the bottom of the pile', () => {
    const c = C('margo');
    let s = quiet(c);
    s.heroine.loc = c.location.nodes.find((n) => n.search && n.id !== s.killer.loc)!.id;
    const pile = [...s.piles[s.heroine.loc].cards];
    const look = searchLook(c, s);
    expect(look).toBe(SEARCH_LOOK);
    s = act(c, s, { type: 'search' });
    expect(s.pending).toMatchObject({ kind: 'search', drawn: pile.slice(0, look), keep: 1 });
    s = act(c, s, { type: 'keep', picks: [1] });
    expect(s.heroine.items.map((i) => i.id)).toContain(pile[1]);
    expect(s.piles[s.heroine.loc].cards).toEqual([...pile.slice(2), pile[0]]);
  });

  it('a used card is gone from her hand and goes back in the deck', () => {
    const c = C();
    const s0 = quiet(c);
    const uid = give(s0, 'sprint');
    const n = s0.cardDeck.length;
    const s = act(c, s0, { type: 'playCard', uid });
    expect(s.heroine.hand.length).toBe(0);
    expect(s.cardDeck.length).toBe(n + 1);
    expect(s.heroine.freeSteps).toBe(3);
  });

  it('nothing pointless ever lights up', () => {
    const c = C();
    const s = quiet(c);
    s.heroine.horror = 0;
    for (const id of ['breather', 'calm', 'overhere', 'cheapshot', 'trip', 'dodge']) {
      const uid = give(s, id);
      expect(check(c, s, { type: 'playCard', uid }).ok, id).toBe(false);
    }
    s.heroine.health -= 2;
    expect(does(c, s, [{ op: 'heal', n: 3 }])).toBe(true);
  });
});

describe('hitting him', () => {
  const rig = (c: Content, dice: number[], horror = 0) => {
    // Try seeds until the roll comes out as wanted: the dice are the engine's own.
    for (let seed = 1; seed < 6000; seed++) {
      const s = together(c, 1);
      s.rng = seed;
      s.heroine.horror = horror;
      s.killer.health = s.killer.maxHealth = 99;
      const n = dispatch(c, s, { type: 'hit', at: 'killer' });
      if (JSON.stringify(n.lastRoll?.dice.slice(0, dice.length)) === JSON.stringify(dice) && n.lastRoll!.dice.slice(dice.length).every((v) => v < 3)) return { s, n };
    }
    throw new Error('no seed');
  };

  it('no hits 1, one hit 2, two hits 3', () => {
    const c = C('june');
    expect(99 - rig(c, [1, 1, 2]).n.killer.health).toBe(1);
    expect(99 - rig(c, [5, 6, 1]).n.killer.health).toBe(3);
    expect(99 - act(c, rig(c, [5, 1, 3]).n, { type: 'resolveRoll' }).killer.health).toBe(2);
  });

  it('an almost can be pushed for 1 horror; a 1 or 2 cannot', () => {
    const c = C('june');
    const { n } = rig(c, [5, 1, 3]);
    expect(n.pending?.kind).toBe('roll');
    expect(check(c, n, { type: 'push', die: 1 }).ok).toBe(false);
    const p = act(c, n, { type: 'push', die: 2 });
    expect(99 - p.killer.health).toBe(3);
    expect(p.heroine.horror).toBe(1);
    expect(p.pending).toBeUndefined();
  });

  it('at full horror there is nothing left to push with, unless pushing is free', () => {
    const c = C('june');
    const s = together(c);
    s.heroine.horror = MAX_HORROR;
    s.rolling = { dice: [3, 1], converted: [], card: 'hit', reaction: false, range: 0, at: 'killer' };
    s.pending = { kind: 'roll', card: 'hit', reaction: false };
    expect(check(c, s, { type: 'push', die: 0 }).ok).toBe(false);
    expect(check(c, perk(structuredClone(s), 'push-through'), { type: 'push', die: 0 }).ok).toBe(true);
  });

  it('weapon, secrets and upgrades add to her Hit; a card does only what it says', () => {
    const c = C();
    const s = together(c);
    const w = c.location.items.find((i) => i.damage && (i.range ?? [0]).includes(0))!;
    s.heroine.items.push({ uid: s.uid++, id: w.id });
    s.foundLore = [c.killer.items[0].id];
    perk(s, 'heavy-hands');
    const sum = (id: string, base: number) => attackParts(c, s, id === 'hit' ? BASIC_HIT : c.actions.find((a) => a.id === id)!, base, 0).reduce((n, [, v]) => n + v, 0);
    expect(sum('hit', 2)).toBe(2 + w.damage! + 1 + 1);
    expect(sum('cheapshot', 2)).toBe(2);
  });
});

describe('his turn', () => {
  it('kills people before it touches her, and a turn of killing feeds bloodlust once', () => {
    const c = C();
    const s = together(c);
    s.victims[s.heroine.loc] = 2;
    const lust = s.killer.bloodlust;
    const hp = s.heroine.health;
    const n = endTurn(c, s);
    expect(n.slain).toBeGreaterThanOrEqual(1);
    expect(n.killer.bloodlust).toBe(lust + 1);
    expect(n.heroine.health).toBe(hp);
  });

  it('leftover nerve softens a blow, 1 each and 2 at most, but it always lands for 1', () => {
    const c = C();
    const s = together(c);
    s.heroine.nerve = 3;
    expect(guardNow(c, s).nerve).toBe(2);
    const dmg = killerAttack(c, s);
    const n = endTurn(c, s);
    expect(s.heroine.health - n.heroine.health).toBe(Math.max(1, dmg - 2));
  });

  it('Dodge makes him miss; Counter blocks 1 and hits back for 3', () => {
    const c = C();
    for (const [id, block, back] of [['dodge', 99, 0], ['counter', 1, 3]] as const) {
      const s = together(c);
      s.heroine.nerve = 0;
      s.killer.health = s.killer.maxHealth = 60;
      s.killer.attackBonus = 2;
      const uid = give(s, id);
      s.terrorDeck[0] = calmTerror(c);
      let n = act(c, s, { type: 'endTurn' });
      expect(n.pending?.kind).toBe('reaction');
      const dmg = n.attack!.damage;
      n = act(c, n, { type: 'react', uid });
      expect(s.heroine.health - n.heroine.health).toBe(Math.max(0, dmg - block));
      expect(60 - n.killer.health).toBe(back);
    }
  });

  it('a tripwire hurts and stops him; a barricade costs him moves', () => {
    const c = C();
    const s = quiet(c);
    s.killer.health = s.killer.maxHealth = 60;
    s.killer.bloodlust = 6;
    const path = neighbors(c, s.killer.loc);
    s.snares = path.map((at) => ({ at, n: 4 }));
    let n = endTurn(c, structuredClone(s));
    expect(60 - n.killer.health).toBe(4);
    expect(path).toContain(n.killer.loc);
    s.snares = [];
    for (const at of path) s.barricades[at] = 5;
    n = endTurn(c, s);
    expect(n.killer.loc).toBe(s.killer.loc);
  });

  it('ends with 3 different jobs to pick from, and the pick starts her next turn', () => {
    const c = C();
    let s = endTurn(c, quiet(c));
    expect(s.pending).toMatchObject({ kind: 'offer', of: 'card', why: 'turn' });
    const ids = s.pending!.kind === 'offer' ? s.pending!.ids : [];
    expect(ids.length).toBe(OFFER);
    expect(new Set(ids.map((id) => c.actions.find((a) => a.id === id)!.tags[0])).size).toBe(OFFER);
    s = act(c, s, { type: 'pick', i: 1 });
    expect(s.heroine.hand.map((x) => x.id)).toEqual([ids[1]]);
    expect(s.round).toBe(2);
    expect(s.phase).toBe('action');
    expect(s.heroine.nerve).toBe(DIFFICULTY.standard.nerve);
  });

  it('a full hand gets +1 nerve instead', () => {
    const c = C();
    let s = quiet(c);
    for (let i = 0; i < HAND_LIMIT; i++) give(s, 'sprint');
    s = endTurn(c, s);
    expect(s.pending).toMatchObject({ kind: 'offer', ids: [] });
    s = act(c, s, { type: 'pick', i: -1 });
    expect(s.heroine.nerve).toBe(DIFFICULTY.standard.nerve + 1);
  });
});

describe('three acts', () => {
  it('Act Two after 6 turns, the Finale after 7 more: an upgrade, a breath, and him at his worst', () => {
    const c = C();
    let s = quiet(c, 3);
    s.heroine.health = s.heroine.maxHealth = 99;
    const seen: Record<number, number> = {};
    for (let i = 0; i < 16 && s.act < 3; i++) {
      s.killer.loc = c.location.lair;
      s.heroine.health = 90;
      const before = s.act;
      s = endTurn(c, s, false);
      if (s.act !== before) {
        seen[s.act] = s.round;
        expect(s.pending).toMatchObject({ kind: 'offer', of: 'perk', why: 'act' });
        expect(s.fx.some((f) => f.t === 'act' && f.act === s.act)).toBe(true);
        expect(s.killer.health).toBe(barSize(c, 'standard', s.act, s.killer.knocks));
      }
      while (s.pending?.kind === 'offer') s = act(c, s, { type: 'pick', i: s.pending.ids.length ? 0 : -1 });
    }
    expect(seen).toEqual({ 2: ACT_TURNS[0], 3: ACT_TURNS[0] + ACT_TURNS[1] });
    expect(s.killer.finale).toBe(true);
    expect(s.events.length).toBe(1);
  });

  it('emptying his bar in Act One knocks him down: an upgrade, one quiet turn, then he’s back, tougher', () => {
    const c = C();
    let s = together(c);
    s.killer.health = 1;
    const uid = give(s, 'cheapshot');
    s = act(c, s, { type: 'playCard', uid });
    expect(s.outcome).toBeUndefined();
    expect(s.killer.down).toBe(true);
    expect(s.pending).toMatchObject({ kind: 'offer', of: 'perk' });
    s = act(c, s, { type: 'pick', i: 0 });
    expect(predictTarget(c, s)).toBe('');
    const hp = s.heroine.health;
    s = nextTurn(c, s);
    expect(s.killer.down).toBe(true); // the quiet turn
    expect(s.heroine.health).toBe(hp);
    s = nextTurn(c, s);
    expect(s.killer.down).toBe(false);
    expect(s.killer.loc).toBe(c.location.lair);
    expect(s.killer.health).toBe(barSize(c, 'standard', 1, 1));
    expect(s.killer.maxHealth).toBeGreaterThan(barSize(c, 'standard', 1, 0));
  });

  it('in the Finale he stays down, and she wins', () => {
    const c = C();
    let s = together(c);
    s.act = 3;
    s.killer.finale = true;
    s.killer.health = 1;
    s = act(c, s, { type: 'playCard', uid: give(s, 'cheapshot') });
    expect(s.outcome).toBe('slain');
  });
});

describe('her last breath', () => {
  it('she gets up, hits him back, and he is thrown off; the next time is the last', () => {
    const c = C();
    let s = together(c);
    s.heroine.nerve = 0;
    s.heroine.health = 1;
    s.killer.health = s.killer.maxHealth = 60;
    s = endTurn(c, s);
    expect(s.outcome).toBeUndefined();
    expect(s.heroine.lives).toBe(0);
    expect(s.heroine.breathsUsed).toBe(1);
    expect(s.heroine.health).toBe(DIFFICULTY.standard.breath);
    expect(60 - s.killer.health).toBe(DIFFICULTY.standard.breathHit);
    expect(s.killer.loc).not.toBe(s.heroine.loc);
    while (s.pending?.kind === 'offer') s = act(c, s, { type: 'pick', i: 0 });
    s.heroine.health = 1;
    s.heroine.nerve = 0;
    s.killer.loc = s.heroine.loc;
    s.heroine.hand = [];
    s = endTurn(c, s);
    expect(s.outcome).toBe('died');
  });
});

describe('saving people', () => {
  it('2 follow her, never into a room with him in it, and an exit saves them', () => {
    const c = C();
    const exit = c.location.nodes.find((n) => n.exit)!.id;
    const near = neighbors(c, exit).find((n) => !isExit(c, n))!;
    let s = quiet(c);
    s.heroine.loc = near;
    s.victims[near] = 3;
    const into = structuredClone(s);
    into.killer.loc = exit;
    expect(act(c, into, { type: 'step', to: exit }).victims[near]).toBe(3);
    s.killer.loc = c.location.nodes.find((n) => n.id !== near && n.id !== exit && !n.exit)!.id;
    s = act(c, s, { type: 'step', to: exit });
    expect(s.saved).toBe(2);
    expect(s.victims[near]).toBe(1);
  });

  it(`upgrades at ${PERK_AT.join(', ')} saved, her ability at ${ABILITY_AT}`, () => {
    const c = C();
    const exit = c.location.nodes.find((n) => n.exit)!.id;
    let s = quiet(c);
    s.heroine.loc = neighbors(c, exit)[0];
    s.killer.loc = c.location.lair;
    s.victims[exit] = 4;
    expect(check(c, s, { type: 'useAbility' }).ok).toBe(false);
    s = act(c, s, { type: 'step', to: exit });
    expect(s.saved).toBe(4);
    let picks = 0;
    while (s.pending?.kind === 'offer') {
      expect(s.pending.of).toBe('perk');
      expect(new Set(s.pending.ids).size).toBe(OFFER);
      s = act(c, s, { type: 'pick', i: 0 });
      picks++;
    }
    expect(picks).toBe(2);
    expect(s.heroine.perks.length).toBe(2);
    expect(check(c, s, { type: 'useAbility' }).why ?? '').not.toMatch(/Rescue/);
  });
});

describe('upgrades and twists', () => {
  it('every upgrade and every twist changes something and never breaks a night', () => {
    const c = C('june');
    for (const p of c.perks) {
      const s = quiet(c);
      s.pending = { kind: 'offer', of: 'perk', ids: [p.id], why: 'rescue' };
      const n = act(c, s, { type: 'pick', i: 0 });
      expect(n.heroine.perks).toContain(p.id);
      const plain = JSON.stringify(traits(c, s));
      expect(JSON.stringify(traits(c, n)), p.id).not.toBe(plain);
      expect(simulate(c, n, dispatch).outcome, p.id).toBeDefined();
    }
    for (const t of c.twists) {
      const s = newGame(c, 77, 'standard', 'adverse', { twist: t.id });
      expect(s.twist).toBe(t.id);
      const same = newGame(c, 77, 'standard', 'adverse', { twist: 'none' });
      const strip = (x: GameState) => JSON.stringify({ ...x, twist: 0, log: 0, uid: 0, rng: 0 });
      const passive = !!(t.traits || t.ongoing) || t.special === 'deepDark';
      if (!passive) expect(strip(s), t.id).not.toBe(strip(same));
      expect(simulate(c, s, dispatch).outcome, t.id).toBeDefined();
    }
  });

  it('one of the 3 upgrades on offer always goes with what she has', () => {
    const c = C('june');
    for (let seed = 1; seed <= 25; seed++) {
      const s = quiet(c, seed);
      perk(s, 'rigged');
      s.owed = 1;
      const n = act(c, s, { type: 'step', to: neighbors(c, s.heroine.loc)[0] });
      const ids = n.pending?.kind === 'offer' ? n.pending.ids : [];
      const fam = ids.map((id) => c.perks.find((p) => p.id === id)!.family);
      expect(fam.some((f) => f === 'builder' || f === c.heroine.loves), `seed ${seed}: ${fam}`).toBe(true);
      expect(new Set(fam).size).toBe(OFFER);
    }
  });

  it('twists that need a goal are never drawn on their own', () => {
    const c = C();
    const locked = new Set(c.twists.filter((t) => t.unlock).map((t) => t.id));
    for (let seed = 1; seed <= 60; seed++) expect(locked.has(newGame(c, seed).twist!)).toBe(false);
  });

  it('every keepsake does what it says from the first turn', () => {
    const c = C();
    const plain = newGame(c, 9, 'standard', 'adverse', { twist: 'none' });
    for (const k of KEEPSAKES.filter((x) => x.id !== 'none')) {
      const s = newGame(c, 9, 'standard', 'adverse', { twist: 'none', start: k });
      if (k.cards) expect(s.heroine.hand.length, k.id).toBe(plain.heroine.hand.length + 1);
      else if (k.id === 'backpack') expect(s.heroine.items.length).toBe(1);
      else expect(s.heroine.horror).toBe(Math.max(0, plain.heroine.horror - 1));
    }
  });
});

describe('named survivors, minions and ties', () => {
  it('a heavy survivor fills both places beside her', () => {
    for (const l of LOCATIONS)
      for (const d of l.specials.filter((x) => x.trait === 'heavy')) {
        const c = C('june', l.id);
        const s = quiet(c);
        s.specials = [{ id: d.id, at: s.heroine.loc }];
        s.victims[s.heroine.loc] = 2;
        const to = neighbors(c, s.heroine.loc).find((n) => !isExit(c, n) && n !== s.killer.loc && check(c, s, { type: 'step', to: n }).ok)!;
        const n = act(c, s, { type: 'step', to });
        expect(npcAt(n, to), d.id).toBe(1);
      }
  });

  it('minions stop at their limit, and her Hit takes the weakest first', () => {
    const k = KILLERS.find((x) => x.minions)!;
    const c = C('june', 'holloway-drive-in', k.id);
    let s = quiet(c);
    s.queue = [{ op: 'spawnMinion', at: 'lair', n: 20 }];
    s = act(c, s, { type: 'step', to: neighbors(c, s.heroine.loc)[0] });
    expect(s.minions.length).toBe(k.minions!.max);
    for (const m of s.minions) m.loc = s.heroine.loc;
    s.killer.loc = c.location.nodes.find((n) => n.id !== s.heroine.loc)!.id;
    const total = s.minions.reduce((n, m) => n + m.health, 0);
    s = act(c, s, { type: 'hit', at: 'minion' });
    if (s.pending?.kind === 'roll') s = act(c, s, { type: 'resolveRoll' });
    expect(s.minions.reduce((n, m) => n + m.health, 0)).toBeLessThan(total);
  });

  it('player-adverse ties go to her; random ones replay the same', () => {
    const c = C();
    const s = quiet(c);
    const mid = c.location.nodes.find((n) => neighbors(c, n.id).filter((x) => !isExit(c, x)).length >= 2)!.id;
    const [a, b] = neighbors(c, mid).filter((x) => !isExit(c, x));
    s.killer.loc = mid;
    s.heroine.loc = a;
    s.victims[b] = 1;
    s.victims[a] = 1;
    expect(predictTarget(c, s)).toBe(a);
    s.tiebreak = 'random';
    expect(predictTarget(c, s)).toBe(predictTarget(c, s));
    expect(nodeName(c, a).length).toBeGreaterThan(0);
  });
});

describe('items', () => {
  it('every usable item can be used where it says, and does something', () => {
    for (const l of LOCATIONS)
      for (const d of l.items.filter((i) => i.use)) {
        const c = C('june', l.id);
        const s = quiet(c);
        if (d.use!.when === 'atNode') s.heroine.loc = d.use!.node!;
        if (d.use!.when === 'killerHere' || d.use!.when === 'killerNear') s.killer.loc = s.heroine.loc;
        else if (d.use!.effects.some((e) => e.op === 'killerMove')) s.killer.loc = c.location.nodes.find((n) => n.id !== c.location.lair && n.id !== s.heroine.loc)!.id;
        s.heroine.health -= 3;
        s.heroine.horror = 5;
        s.env.cold = 2;
        s.env.fuel = 1;
        s.heroine.items = [{ uid: 9001, id: d.id, usesLeft: d.uses }];
        for (const n of neighbors(c, s.heroine.loc)) s.victims[n] = 1;
        const chk = check(c, s, { type: 'useItem', uid: 9001 });
        expect(chk.ok, `${l.id} ${d.id}: ${chk.why}`).toBe(true);
        expect(dispatch(c, s, { type: 'useItem', uid: 9001 })).not.toBe(s);
        expect(itemDef(c, d.id).text.length).toBeGreaterThan(3);
      }
  });
});
