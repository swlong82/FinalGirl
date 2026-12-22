import { describe, expect, it } from 'vitest';
import { buildContent, HEROINES, KILLERS, LOCATIONS } from '../src/content/registry';
import { check, dispatch, distances, foresee, inHisReach, killerGuess, killerHeard, killerMoveValue, killerSeen, killerShownAt, newGame, predictTarget } from '../src/engine/rules';
import { botAction } from '../src/engine/bot';
import type { Action, Content, GameState, NodeId } from '../src/engine/types';

// He slips out of sight, he comes for her when he can, and what she's told about him is never a lie.
const C = (h = 'rosa', l = 'holloway-drive-in', k = 'the-projectionist') => buildContent(l, k, h);
function act(c: Content, s: GameState, a: Action): GameState {
  const n = dispatch(c, s, a);
  expect(n, `illegal: ${JSON.stringify(a)} (${check(c, s, a).why})`).not.toBe(s);
  return n;
}
/** Nobody about, no twist, no cards; the two of them `steps` apart. */
function apart(c: Content, steps: number): GameState {
  const s = newGame(c, 1, 'standard', 'adverse', { twist: 'none' });
  for (const n of Object.keys(s.victims)) s.victims[n] = 0;
  s.queue = [];
  s.pending = undefined;
  s.events = [];
  s.specials = [];
  s.victimPool = 0;
  s.heroine.hand = [];
  for (const a of c.location.nodes) {
    const d = distances(c, a.id);
    const b = c.location.nodes.find((n) => !n.exit && d[n.id] === steps && (n.id !== c.location.lair || steps === 0));
    if (a.exit || a.id === c.location.lair || !b) continue;
    s.heroine.loc = a.id;
    s.killer.loc = b.id;
    s.env.seen = b.id;
    s.env.could = [b.id];
    return s;
  }
  throw new Error(`nowhere ${steps} apart`);
}
const at = (c: Content, from: NodeId, steps: number) => c.location.nodes.filter((n) => distances(c, from)[n.id] === steps).map((n) => n.id);

describe('He slips away', () => {
  it('she sees him next door, hears him close at 2 steps, and far off past that', () => {
    const c = C();
    expect([0, 1].map((n) => killerSeen(c, apart(c, n)))).toEqual([true, true]);
    expect([2, 3].map((n) => killerSeen(c, apart(c, n)))).toEqual([false, false]);
    expect([2, 3].map((n) => killerHeard(c, apart(c, n)))).toEqual(['close', 'far']);
  });

  it('Mae sees him from 2 steps away', () => {
    const c = C('mae');
    expect([2, 3].map((n) => killerSeen(c, apart(c, n)))).toEqual([true, false]);
  });

  it('the pin stays where she last saw him, and goes once she can see he has left', () => {
    const c = C();
    let s = apart(c, 3);
    const old = at(c, s.heroine.loc, 2)[0];
    s.env.seen = old;
    expect(killerShownAt(c, s)).toBe(old);
    const to = at(c, s.heroine.loc, 1).find((n) => distances(c, n)[old] === 1 && distances(c, n)[s.killer.loc] > 1);
    expect(to).toBeDefined();
    s = act(c, s, { type: 'step', to: to! });
    expect(killerShownAt(c, s)).toBe('');
  });

  it('a kill gives him away', () => {
    const c = C();
    const s = apart(c, 3);
    s.killer.bloodlust = 0;
    const there = s.killer.loc;
    s.victims[there] = 1;
    s.env.seen = '';
    s.env.could = c.location.nodes.map((n) => n.id);
    s.terrorDeck = [c.location.terror.find((t) => t.effects.every((e) => ['spawn', 'log', 'spawnSpecial'].includes(e.op)))!.id];
    const n = act(c, s, { type: 'endTurn' });
    expect(n.slain).toBe(1);
    expect(n.env.seen).toBe(there);
  });

  it('what she has seen and heard never rules out where he really is', () => {
    LOCATIONS.forEach((l, li) => {
      for (const ki of [li, li + 4, li + 7]) {
        const c = C(HEROINES[(li + ki) % HEROINES.length].id, l.id, KILLERS[ki % KILLERS.length].id);
        let s = newGame(c, 31 * li + ki, 'story');
        for (let i = 0; i < 900 && !s.outcome; i++) {
          s = dispatch(c, s, botAction(c, s));
          if (!s.killer.down) expect(s.env.could, `turn ${s.round} in ${l.id}, ${c.killer.id}`).toContain(s.killer.loc);
          expect(s.env.could).toContain(killerGuess(c, s));
        }
      }
    });
  });
});

describe('He bites early', () => {
  it('if he can reach her he comes for her, even with somebody closer', () => {
    const c = C();
    const s = apart(c, 2);
    const nearer = at(c, s.killer.loc, 1)[0];
    s.victims[nearer] = 2;
    expect(killerMoveValue(c, s)).toBe(2); // from the first turn
    expect(inHisReach(c, s)).toBe(true);
    expect(predictTarget(c, s)).toBe(s.heroine.loc);
    const far = apart(c, 3);
    far.victims[at(c, far.killer.loc, 1)[0]] = 2;
    expect(inHisReach(c, far)).toBe(false);
    expect(predictTarget(c, far)).not.toBe(far.heroine.loc);
  });

  it('she is told he’s coming only when she could know', () => {
    const c = C();
    const s = apart(c, 2);
    expect(foresee(c, s)).toBe(s.heroine.loc); // every place he could be is in reach
    s.env.could = [...at(c, s.heroine.loc, 2), ...at(c, s.heroine.loc, 3)];
    expect(foresee(c, s)).toBe('maybe');
    s.env.could = at(c, s.heroine.loc, 3);
    expect(foresee(c, s)).toBeUndefined();
  });

  it('hiding with nobody else left makes him come looking, not stand still', () => {
    const c = C();
    const s = apart(c, 3);
    s.heroine.hidden = true;
    expect(predictTarget(c, s)).toBe(s.heroine.loc);
    s.victims[at(c, s.killer.loc, 1)[0]] = 1;
    expect(predictTarget(c, s)).not.toBe(s.heroine.loc);
  });
});
