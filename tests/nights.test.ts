import { describe, expect, it } from 'vitest';
import { buildContent, FIRST_NIGHT, HEROINES, KILLERS, LOCATIONS } from '../src/content/registry';
import { check, dispatch, HAND_LIMIT, legalActions, newGame } from '../src/engine/rules';
import { botAction, currentGoal, simulate, think } from '../src/engine/bot';
import type { Action, Content, GameState } from '../src/engine/types';

// Whole nights, played to the end. Slow on purpose, and in its own file so it runs beside the rest.
const C = (h = 'june', l = 'holloway-drive-in', k = 'the-projectionist') => buildContent(l, k, h);

function play(heroine: string, seed: number, loc = 'holloway-drive-in', killer = 'the-projectionist') {
  const c = C(heroine, loc, killer);
  return simulate(c, newGame(c, seed), dispatch);
}
function act(c: Content, s: GameState, a: Action): GameState {
  const n = dispatch(c, s, a);
  expect(n, `illegal: ${JSON.stringify(a)} (${check(c, s, a).why})`).not.toBe(s);
  return n;
}

describe('a whole night', () => {
  it('is deterministic for a seed', () => {
    expect(play('rosa', 42).log).toEqual(play('rosa', 42).log);
  });

  // Its seed is fixed, so a rule change can quietly turn it into a loss. If this fails, pick a new seed.
  it('First Night is won by following the glow', () => {
    const c = C(FIRST_NIGHT.heroine, FIRST_NIGHT.feature.location, FIRST_NIGHT.feature.killer);
    const s = newGame(c, FIRST_NIGHT.seed, FIRST_NIGHT.difficulty, 'adverse', { twist: 'none' });
    s.staged = true;
    expect(simulate(c, s, dispatch).outcome).toBe('slain');
  });

  it('ends, for every heroine', () => {
    for (const h of HEROINES)
      for (let seed = 1; seed <= 8; seed++) {
        const s = play(h.id, seed * 7919);
        expect(s.outcome).toBeDefined();
        expect(s.heroine.health).toBeGreaterThanOrEqual(0);
        expect(s.round).toBeLessThan(60);
      }
  });

  it('random tapping never gets stuck, and every lit action really does something', () => {
    LOCATIONS.forEach((l, li) => {
      const c = C(HEROINES[li].id, l.id, KILLERS[(li * 3) % KILLERS.length].id);
      let s = newGame(c, 99 + li, 'story');
      let x = 7 + li;
      for (let i = 0; i < 900 && !s.outcome; i++) {
        const lit = legalActions(c, s);
        expect(lit.length, `nothing to tap at turn ${s.round} in ${l.id}`).toBeGreaterThan(0);
        x = (x * 16807) % 2147483647;
        s = act(c, s, lit[x % lit.length]);
        expect(s.heroine.nerve).toBeGreaterThanOrEqual(0);
        expect(s.heroine.hand.length).toBeLessThanOrEqual(HAND_LIMIT + 3);
      }
      expect(s.outcome, l.id).toBeDefined();
    });
  });

  it('the guide always has a goal, a reason, and a legal next tap', () => {
    LOCATIONS.forEach((l, li) => {
      const c = C(HEROINES[(li + 4) % 12].id, l.id, KILLERS[(li + 5) % 10].id);
      let s = newGame(c, 500 + li);
      for (let i = 0; i < 200 && !s.outcome; i++) {
        const t = think(c, s);
        expect(check(c, s, t.action).ok, JSON.stringify(t.action)).toBe(true);
        expect(t.why.length).toBeGreaterThan(3);
        expect(currentGoal(c, s).title.length).toBeGreaterThan(3);
        s = act(c, s, botAction(c, s));
      }
    });
  });
});
